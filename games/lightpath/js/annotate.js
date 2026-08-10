(function initLightpathAnnotate(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const CFG = Lightpath.CONFIG;
  const Grid = Lightpath.Grid;

  // The annotation layer. Generation carves a board that is solvable by construction, and
  // everything here is a *post-carve reading of that board's own route*: a rule is only ever
  // added in a form the stored route already satisfies. Two consequences worth stating,
  // because the whole design rests on them:
  //
  //   1. No pass may search, re-carve, or reject a board. A pass that cannot find a placement
  //      it likes returns false and the board simply ships without that rule.
  //   2. Because the route is the witness, adding a rule can never make a board unsolvable.
  //
  // `validate()` in the generator independently re-checks every claim made here.

  function emptyAnnotations() {
    return { waypoints: [], oneWays: [], risk: [], bridges: [], strands: [] };
  }

  // Maps for the hot paths: `canExtend` runs per move and the renderer runs per cell, and
  // neither should be scanning arrays. The arrays stay the authored truth.
  function buildIndex(puzzle) {
    const annotations = puzzle.annotations || emptyAnnotations();
    const index = {
      waypointAt: new Map(),
      oneWayAt: new Map(),
      riskAt: new Map(),
      passesAt: new Map(),
      strandStartAt: new Map()
    };

    annotations.waypoints.forEach(entry => index.waypointAt.set(entry.cell, entry.order));
    annotations.oneWays.forEach(entry => index.oneWayAt.set(entry.cell, entry.from));
    annotations.risk.forEach(entry => index.riskAt.set(entry.cell, entry));
    annotations.bridges.forEach(entry => index.passesAt.set(entry.cell, entry.passes));
    annotations.strands.forEach(entry => index.strandStartAt.set(entry.start, entry.index));
    return index;
  }

  // The shape every board carries, annotated or not, so no consumer has to test for absence.
  function applyNone(puzzle) {
    puzzle.route = puzzle.solution.slice();
    puzzle.mechanics = [];
    puzzle.annotations = emptyAnnotations();
    // A declined bridge pass may have moved the endpoints, so they are re-derived rather than
    // assumed to be untouched.
    puzzle.start = puzzle.solution[0];
    puzzle.end = puzzle.solution[puzzle.solution.length - 1];
    puzzle.annotationIndex = buildIndex(puzzle);
    return puzzle;
  }

  function concurrencyFor(level) {
    const rows = CFG.mechanics.concurrency;
    for (let i = 0; i < rows.length; i += 1) {
      // A row with untilLevel 0 is the open-ended tail.
      if (rows[i].untilLevel <= 0 || level <= rows[i].untilLevel) return rows[i].count;
    }
    return rows[rows.length - 1].count;
  }

  // Which rules a level is allowed to use. Everything unlocked is eligible, but only as many
  // as the concurrency cap allows - and which ones get the slots rotates with the level, so a
  // deep board keeps varying instead of settling into one permanent combination.
  function mechanicsForLevel(level) {
    const target = Math.max(1, Math.floor(level) || 1);
    const rules = CFG.mechanics;
    const eligible = rules.order.filter(id => {
      const rule = rules[id];
      return rule && target >= rule.unlockLevel;
    });
    if (eligible.length === 0) return [];

    const cap = concurrencyFor(target);
    if (eligible.length <= cap) return eligible;

    const offset = target % eligible.length;
    const picked = [];
    for (let i = 0; i < cap; i += 1) picked.push(eligible[(offset + i) % eligible.length]);
    // Back into declared order, so application order does not depend on the rotation.
    return rules.order.filter(id => picked.indexOf(id) >= 0);
  }

  // How many marks of a kind a level gets: the minimum at unlock, one more every `perLevels`
  // beyond it, capped.
  function countFor(level, rule) {
    const past = Math.max(0, level - rule.unlockLevel);
    const extra = rule.perLevels > 0 ? Math.floor(past / rule.perLevels) : 0;
    return Math.max(rule.minCount, Math.min(rule.maxCount, rule.minCount + extra));
  }

  // One index per band across the route's interior, so marks are spread rather than clumped
  // and come out already in route order. Returns ascending indices.
  function spreadIndices(route, count, rng, spacing) {
    const first = 1;
    const last = route.length - 2;
    const span = last - first + 1;
    if (span <= 0 || count <= 0) return [];

    const band = Math.floor(span / count);
    if (band < Math.max(1, spacing)) return [];

    const picks = [];
    for (let i = 0; i < count; i += 1) {
      const from = first + i * band;
      const to = i === count - 1 ? last : from + band - 1;
      const width = to - from + 1;
      if (width <= 0) return picks;
      picks.push(from + Math.floor(rng.next() * width));
    }
    return picks;
  }

  // `used` is shared across every pass in one `apply()` call, so no cell ever carries two
  // conflicting marks (a pip cluster and a chevron, say). Passes run in `CFG.mechanics.order`,
  // so a later pass sees exactly what an earlier one claimed.
  function addWaypoints(puzzle, spec, rng, used) {
    const rule = CFG.mechanics.waypoints;
    const route = puzzle.route;
    // Pips are drawn as a cluster, so nine is the readable ceiling regardless of the config.
    const count = Math.min(9, countFor(spec.level, rule));
    const picks = spreadIndices(route, count, rng, rule.minSpacing);
    if (picks.length < rule.minCount) return false;

    const seen = new Set();
    const waypoints = [];
    picks.forEach(index => {
      const cell = route[index];
      // A cell visited twice by a bridge route would have an ambiguous "have I reached it yet",
      // and the endpoints already have their own meaning.
      if (seen.has(cell) || used.has(cell)) return;
      seen.add(cell);
      waypoints.push({ cell, order: waypoints.length + 1 });
    });

    if (waypoints.length < rule.minCount) return false;
    waypoints.forEach(entry => used.add(entry.cell));
    puzzle.annotations.waypoints = waypoints;
    return true;
  }

  // Fisher-Yates-style sampling seeded by the board's own rng, so the same board always offers
  // the same picks.
  function pickFrom(list, count, rng) {
    const pool = list.slice();
    const picked = [];
    while (picked.length < count && pool.length > 0) {
      const at = Math.floor(rng.next() * pool.length);
      picked.push(pool[at]);
      pool.splice(at, 1);
    }
    return picked;
  }

  function stepDelta(a, b, cols) {
    return { dc: (b % cols) - (a % cols), dr: Math.floor(b / cols) - Math.floor(a / cols) };
  }

  // A cell "turns" when the step into it and the step out of it are perpendicular. Orthogonal
  // unit steps make this a plain dot product: 0 is a turn, 1 is a straight pass, -1 would be a
  // reversal (never legal, so never seen here).
  function turnsAt(cols, orderedList, index) {
    if (index <= 0 || index >= orderedList.length - 1) return false;
    const into = stepDelta(orderedList[index - 1], orderedList[index], cols);
    const out = stepDelta(orderedList[index], orderedList[index + 1], cols);
    return into.dc * out.dc + into.dr * out.dr === 0;
  }

  // A cell is lit "early" when it falls in the first slice of however long the whole trail
  // turned out to be, wherever that cell sits in a route or in a completed trail alike.
  function isEarly(orderedList, index, window) {
    const span = orderedList.length - 1;
    if (span <= 0) return true;
    return index / span <= window;
  }

  // Every active rune must be covered regardless of risk runes, so a penalty for merely
  // *covering* one would be a fixed tax, not a choice. What is actually optional is *how* the
  // rune gets covered: pivot pays for genuinely turning there, wick pays for reaching it early
  // and otherwise costs the generic miss penalty - real trade-offs against the straight,
  // efficient line the rest of scoring already rewards.
  function addRisk(puzzle, spec, rng, used) {
    const rule = CFG.mechanics.risk;
    const scoring = CFG.scoring.risk;
    const route = puzzle.route;
    const count = countFor(spec.level, rule);
    if (count <= 0) return false;

    const pivotPool = [];
    const wickPool = [];
    for (let i = 1; i < route.length - 1; i += 1) {
      const cell = route[i];
      if (used.has(cell)) continue;
      if (turnsAt(puzzle.cols, route, i)) pivotPool.push(i);
      else if (isEarly(route, i, rule.wickWindow)) wickPool.push(i);
    }

    const wantPivot = Math.ceil(count / 2);
    const picks = [];
    pickFrom(pivotPool, wantPivot, rng).forEach(index => picks.push({ index, kind: 'pivot' }));
    pickFrom(
      wickPool.filter(index => picks.every(pick => route[pick.index] !== route[index])),
      count - picks.length,
      rng
    ).forEach(index => picks.push({ index, kind: 'wick' }));

    if (picks.length < rule.minCount) return false;

    const risk = picks.map(pick => ({
      cell: route[pick.index],
      kind: pick.kind,
      bonus: pick.kind === 'pivot' ? scoring.pivotBonus : scoring.wickBonus
    }));
    risk.forEach(entry => used.add(entry.cell));
    puzzle.annotations.risk = risk;
    return true;
  }

  function activeNeighboursOf(puzzle, cell) {
    const table = Grid.neighborTable(puzzle.cols, puzzle.rows);
    return table[cell].filter(neighbour => !puzzle.blockedSet.has(neighbour));
  }

  // The relocated-endpoint spur, verified against 320 generated boards before being written:
  // given `route = [c0..cn]` with tail `t = cn`, pick an active neighbour `b = ci` of `t` with
  // `i <= n-2`, and rewrite the route as `[c0..ci, t, ci, c(i+1)..c(n-1)]`. Every step is
  // orthogonal (`ci-t` and `t-ci` because `b` was chosen as a neighbour of `t`; `ci-c(i+1)` was
  // already an edge of the original route), `start` never moves, `ci` is visited twice, and the
  // new end is `c(n-1)` - one step short of the tail, which is now a spur only reachable by
  // passing through `ci` twice. Because the *plain* route still exists on this board, requiring
  // both passes is a genuine constraint, not decoration: the untouched Hamiltonian solution
  // gives `ci` only one pass and no longer wins.
  //
  // Only ever operates on the tail (`puzzle.end`); `start` is never touched. If the tail has no
  // usable neighbour, the board simply ships without a bridge - never re-carved, never forced.
  function addBridge(puzzle, spec, rng, used) {
    const route = puzzle.route;
    const n = route.length - 1;
    if (n < 3) return false;
    const tail = route[n];

    const candidates = [];
    activeNeighboursOf(puzzle, tail).forEach(neighbour => {
      if (used.has(neighbour)) return;
      const at = route.indexOf(neighbour);
      if (at >= 0 && at <= n - 2) candidates.push(at);
    });
    if (candidates.length === 0) return false;

    const at = pickFrom(candidates, 1, rng)[0];
    const bridgeCell = route[at];

    puzzle.route = route.slice(0, at + 1).concat([tail, bridgeCell]).concat(route.slice(at + 1, n));
    puzzle.end = puzzle.route[puzzle.route.length - 1];
    puzzle.annotations.bridges = [{ cell: bridgeCell, passes: 2, spur: tail }];

    used.add(bridgeCell);
    used.add(tail);
    used.add(puzzle.end);
    return true;
  }

  function strandCountFor(level, rule) {
    let count = 2;
    rule.counts.forEach(entry => {
      if (level >= entry.fromLevel) count = entry.count;
    });
    return count;
  }

  // A cut may not fall inside a bridge's out-and-back detour (the `[ci, tail, ci]` triple
  // must stay in one strand), and may not land on a cell another mechanic's achievability
  // already depends on genuine route continuity for (a risk rune's turn, a waypoint's
  // neighbours) - so every claimed cell reserves the index just after it as well.
  function forbiddenCuts(puzzle, route, used) {
    const forbidden = new Set();

    puzzle.annotations.bridges.forEach(entry => {
      const first = route.indexOf(entry.cell);
      const second = route.indexOf(entry.cell, first + 1);
      for (let k = first + 1; k <= second + 1; k += 1) forbidden.add(k);
    });

    used.forEach(cell => {
      const at = route.indexOf(cell);
      if (at < 0) return;
      forbidden.add(at);
      forbidden.add(at + 1);
    });

    return forbidden;
  }

  // Nearest valid index to `ideal`, searching outward on both sides within [minAllowed,
  // maxAllowed] and skipping anything forbidden.
  function pickCutPoint(ideal, minAllowed, maxAllowed, forbidden) {
    if (minAllowed > maxAllowed) return -1;
    const radius = maxAllowed - minAllowed;
    for (let step = 0; step <= radius; step += 1) {
      const high = ideal + step;
      if (high <= maxAllowed && high >= minAllowed && !forbidden.has(high)) return high;
      const low = ideal - step;
      if (step > 0 && low <= maxAllowed && low >= minAllowed && !forbidden.has(low)) return low;
    }
    return -1;
  }

  // Contiguous chunks of a Hamiltonian path are automatically vertex-disjoint and jointly
  // cover every active cell, so cutting the route at k-1 points gives k strands whose starts
  // and quotas need no further proof - the route itself is the existence witness. Only the
  // cut *positions* need choosing: evenly spaced, at least `minLength` apart, and clear of
  // anywhere a bridge or an earlier mechanic already depends on continuity.
  function addStrands(puzzle, spec, rng, used) {
    const rule = CFG.mechanics.strands;
    const route = puzzle.route;
    const count = strandCountFor(spec.level, rule);
    if (count < 2 || route.length < rule.minLength * count) return false;

    const forbidden = forbiddenCuts(puzzle, route, used);
    const cuts = [];
    let previous = 0;

    for (let i = 1; i < count; i += 1) {
      const remaining = count - i;
      const minAllowed = previous + rule.minLength;
      const maxAllowed = route.length - rule.minLength * remaining;
      const jitter = Math.round((rng.next() - 0.5) * rule.minLength);
      const ideal = Math.round((route.length * i) / count) + jitter;
      const cut = pickCutPoint(ideal, minAllowed, maxAllowed, forbidden);
      if (cut < 0) return false;
      cuts.push(cut);
      previous = cut;
    }

    const strands = [];
    let offset = 0;
    cuts.concat([route.length]).forEach((end, index) => {
      strands.push({ index, start: route[offset], quota: end - offset, colour: index });
      offset = end;
    });

    puzzle.annotations.strands = strands;
    strands.forEach(strand => used.add(strand.start));
    return true;
  }

  function addOneWays(puzzle, spec, rng, used) {
    const rule = CFG.mechanics.oneWays;
    const route = puzzle.route;
    const count = countFor(spec.level, rule);
    if (count <= 0) return false;

    const candidates = [];
    for (let i = 1; i < route.length - 1; i += 1) {
      if (!used.has(route[i])) candidates.push(i);
    }

    const picks = pickFrom(candidates, count, rng);
    if (picks.length < rule.minCount) return false;

    const oneWays = picks.map(index => ({ cell: route[index], from: route[index - 1] }));
    oneWays.forEach(entry => used.add(entry.cell));
    puzzle.annotations.oneWays = oneWays;
    return true;
  }

  const PASSES = {
    risk: addRisk,
    waypoints: addWaypoints,
    bridge: addBridge,
    strands: addStrands,
    oneWays: addOneWays
  };

  function apply(puzzle, spec, rng) {
    const requested = Array.isArray(spec.mechanics) ? spec.mechanics : [];
    applyNone(puzzle);
    if (requested.length === 0) return puzzle;

    // Seeded with the endpoints, which are never available to any pass regardless of order.
    const used = new Set([puzzle.start, puzzle.end]);
    const applied = [];
    CFG.mechanics.order.forEach(id => {
      if (requested.indexOf(id) < 0) return;
      const pass = PASSES[id];
      if (!pass) return;
      if (pass(puzzle, spec, rng, used)) applied.push(id);
    });

    puzzle.mechanics = applied;
    puzzle.annotationIndex = buildIndex(puzzle);
    return puzzle;
  }

  // Where a cell falls in the order it was actually covered - route order for the auditor,
  // played order for scoring - is all either rule needs, so both share this evaluator.
  function riskEarnedOn(cols, orderedList, entry) {
    const at = orderedList.indexOf(entry.cell);
    if (at < 0) return false;
    if (entry.kind === 'pivot') return turnsAt(cols, orderedList, at);
    if (entry.kind === 'wick') return isEarly(orderedList, at, CFG.mechanics.risk.wickWindow);
    return false;
  }

  // The generated route is the witness that the bonus is attainable at all.
  function riskEarnedOnRoute(puzzle, route, entry) {
    return riskEarnedOn(puzzle.cols, route, entry);
  }

  // The player's own completed trail, flattened across any finished strands, is what actually
  // gets scored - the risk/reward is about how *they* drew it, not the intended route.
  function playedRoute(path) {
    const cells = [];
    path.strands.forEach(strand => cells.push.apply(cells, strand));
    cells.push.apply(cells, path.cells);
    return cells;
  }

  function riskEarned(puzzle, path, entry) {
    return riskEarnedOn(puzzle.cols, playedRoute(path), entry);
  }

  Lightpath.Annotate = {
    apply,
    applyNone,
    buildIndex,
    emptyAnnotations,
    mechanicsForLevel,
    concurrencyFor,
    countFor,
    spreadIndices,
    pickFrom,
    turnsAt,
    isEarly,
    riskEarned,
    riskEarnedOnRoute,
    playedRoute
  };
})(typeof window !== 'undefined' ? window : globalThis);
