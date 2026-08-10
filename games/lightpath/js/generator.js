(function initLightpathGenerator(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const CFG = Lightpath.CONFIG;
  const Grid = Lightpath.Grid;

  // `standard` is the identity transform, because the curve is authored against it. An
  // unknown tier resolves to standard rather than skipping the lookup, so a corrupted setting
  // cannot silently produce a board shape no tier asks for.
  function tierRules(tier) {
    const tiers = CFG.tiers;
    if (!tiers) return { wallScale: 1, sizeShift: 0 };
    return tiers[tier] || tiers.standard;
  }

  // A tier can move the board a whole stage up or down the curve. The wall count still comes
  // from the level's own stage, scaled - so a gentle board is smaller *and* sparser, and the
  // makeSpec clamp keeps the count legal for whichever grid it landed on.
  function shiftedStage(index, shift) {
    const curve = CFG.curve;
    const at = Math.min(curve.length - 1, Math.max(0, index + shift));
    return curve[at];
  }

  // Grows whichever side is smaller (cols first when tied) by one per step, capping each
  // axis independently - the same alternating cols/rows growth the authored curve table
  // uses, continued indefinitely instead of stopping at the table's last entry.
  function growGrid(baseCols, baseRows, steps, maxCols, maxRows) {
    let cols = baseCols;
    let rows = baseRows;
    for (let i = 0; i < steps; i += 1) {
      if (cols <= rows && cols < maxCols) cols += 1;
      else if (rows < maxRows) rows += 1;
      else if (cols < maxCols) cols += 1;
      else break;
    }
    return { cols, rows };
  }

  // Levels resolve to a spec through the config curve, so the ramp stays data.
  function stageForLevel(level, tier) {
    const target = Math.max(1, Math.floor(level) || 1);
    const curve = CFG.curve;
    const rules = tierRules(tier);
    let stageStart = 1;

    for (let i = 0; i < curve.length; i += 1) {
      const stage = curve[i];
      if (target <= stage.untilLevel) {
        const span = Math.max(1, stage.untilLevel - stageStart);
        const progress = Math.min(1, (target - stageStart) / span);
        const walls = Math.round(stage.minWalls + progress * (stage.maxWalls - stage.minWalls));
        const shaped = shiftedStage(i, rules.sizeShift);
        return makeSpec(
          target,
          shaped.cols,
          shaped.rows,
          Math.round(walls * rules.wallScale),
          shaped.endpointMode
        );
      }
      stageStart = stage.untilLevel + 1;
    }

    // Past the curve the grid keeps growing rather than holding at the table's last shape,
    // so shifting the tier still matters out here - a tier's sizeShift already landed on the
    // last authored stage above, and only the wall scale needs applying to this tail.
    const endless = CFG.endless;
    const step = target - stageStart;
    const lastStage = curve[curve.length - 1];
    const steps = Math.floor(step / endless.growEveryLevels);
    const grid = growGrid(lastStage.cols, lastStage.rows, steps, endless.maxCols, endless.maxRows);
    const ratio = endless.wallRatios[step % endless.wallRatios.length];
    const mode = endless.endpointModes[step % endless.endpointModes.length];
    const walls = Math.round(grid.cols * grid.rows * ratio * rules.wallScale);
    return makeSpec(target, grid.cols, grid.rows, walls, mode);
  }

  function makeSpec(level, cols, rows, wallCount, endpointMode) {
    const size = cols * rows;
    return {
      level,
      cols,
      rows,
      wallCount: Math.max(0, Math.min(wallCount, size - 4)),
      endpointMode
    };
  }

  function filterByMode(cells, mode, cols, rows) {
    if (mode === 'corners') return cells.filter(cell => Grid.isCornerCell(cell, cols, rows));
    if (mode === 'edges') return cells.filter(cell => Grid.isEdgeCell(cell, cols, rows));
    if (mode === 'interior') return cells.filter(cell => !Grid.isEdgeCell(cell, cols, rows));
    return cells;
  }

  // Reject a wall that would complete a fully blocked 2x2 block. Holes stay legible as
  // gaps to route around instead of merging into large shapeless blobs.
  function completesBlockedSquare(index, mask, cols, rows) {
    const col = Grid.colOf(index, cols);
    const row = Grid.rowOf(index, cols);

    for (let dc = -1; dc <= 0; dc += 1) {
      for (let dr = -1; dr <= 0; dr += 1) {
        const left = col + dc;
        const top = row + dr;
        if (left < 0 || top < 0 || left + 1 >= cols || top + 1 >= rows) continue;
        const a = Grid.indexAt(left, top, cols);
        const b = Grid.indexAt(left + 1, top, cols);
        const c = Grid.indexAt(left, top + 1, cols);
        const d = Grid.indexAt(left + 1, top + 1, cols);
        if (!mask[a] && !mask[b] && !mask[c] && !mask[d]) return true;
      }
    }

    return false;
  }

  // Boustrophedon sweep - the one Hamiltonian path every full rectangle is guaranteed
  // to have. Generation starts here and randomises from it.
  function snakePath(cols, rows) {
    const path = [];
    for (let row = 0; row < rows; row += 1) {
      for (let step = 0; step < cols; step += 1) {
        const col = row % 2 === 0 ? step : cols - 1 - step;
        path.push(Grid.indexAt(col, row, cols));
      }
    }
    return path;
  }

  function rebuildPositions(carver) {
    carver.pos.fill(-1);
    for (let i = 0; i < carver.path.length; i += 1) {
      carver.pos[carver.path[i]] = i;
    }
    return carver;
  }

  function createCarver(cols, rows) {
    return rebuildPositions({
      cols,
      rows,
      table: Grid.neighborTable(cols, rows),
      mask: Grid.createMask(cols, rows, null),
      path: snakePath(cols, rows),
      pos: new Int32Array(cols * rows)
    });
  }

  function reverseAll(carver) {
    carver.path.reverse();
    rebuildPositions(carver);
  }

  // One "backbite" move: step from the current tail onto any adjacent cell already in
  // the path and reverse everything after it. The vertex set is untouched, so the result
  // is still a Hamiltonian path over the same cells - only its shape and its endpoint
  // change. Repeating this is a cheap way to wander the space of valid paths.
  function backbite(carver, rng) {
    if (rng.next() < 0.5) reverseAll(carver);

    const path = carver.path;
    const last = path.length - 1;
    if (last < 2) return false;

    const neighbors = carver.table[path[last]];
    const options = [];
    for (let i = 0; i < neighbors.length; i += 1) {
      if (carver.mask[neighbors[i]]) options.push(neighbors[i]);
    }
    if (options.length === 0) return false;

    const pivot = options[rng.int(options.length)];
    const at = carver.pos[pivot];
    // Biting the tail's own predecessor would rebuild the same path.
    if (at < 0 || at >= last - 1) return false;

    let low = at + 1;
    let high = last;
    while (low < high) {
      const swap = path[low];
      path[low] = path[high];
      path[high] = swap;
      carver.pos[path[low]] = low;
      carver.pos[path[high]] = high;
      low += 1;
      high -= 1;
    }
    if (low === high) carver.pos[path[low]] = low;

    return true;
  }

  function mix(carver, rng, moves) {
    for (let i = 0; i < moves; i += 1) backbite(carver, rng);
  }

  function endpointScore(path, pool) {
    let score = 0;
    if (pool.has(path[0])) score += 1;
    if (pool.has(path[path.length - 1])) score += 1;
    return score;
  }

  // Nudge the finished path so its ends land where this level wants them. Parity and
  // wall layout may make the ideal placement impossible, so keep the best found.
  function polishEndpoints(carver, spec, rng) {
    const active = Grid.activeCells(carver.mask);
    const preferred = filterByMode(active, spec.endpointMode, spec.cols, spec.rows);
    if (preferred.length === 0) return;

    const pool = new Set(preferred);
    let best = carver.path.slice();
    let bestScore = endpointScore(best, pool);

    for (let i = 0; i < CFG.generation.polishMoves && bestScore < 2; i += 1) {
      backbite(carver, rng);
      const score = endpointScore(carver.path, pool);
      if (score > bestScore) {
        bestScore = score;
        best = carver.path.slice();
      }
    }

    carver.path = best;
    rebuildPositions(carver);
  }

  function blockedFromMask(mask) {
    const blocked = [];
    for (let i = 0; i < mask.length; i += 1) {
      if (!mask[i]) blocked.push(i);
    }
    return blocked;
  }

  function buildPuzzle(spec, mask, solution, strategy, seed) {
    const blocked = blockedFromMask(mask);
    return {
      level: spec.level,
      seed: seed === undefined ? 0 : seed,
      cols: spec.cols,
      rows: spec.rows,
      blocked,
      blockedSet: new Set(blocked),
      activeCount: Grid.countActive(mask),
      start: solution[0],
      end: solution[solution.length - 1],
      solution: solution.slice(),
      strategy
    };
  }

  // The core generator. Start from a full-grid path, randomise it, then repeatedly wall
  // off whichever cell the path currently ends on. Dropping an endpoint always leaves a
  // valid path behind, so the board is solvable at every step by construction - no
  // search, no possibility of an unsolvable board, and the re-randomisation between
  // removals scatters the walls across the grid instead of clumping them.
  function carve(spec, rng, seed) {
    const carver = createCarver(spec.cols, spec.rows);
    const gen = CFG.generation;
    const size = spec.cols * spec.rows;
    mix(carver, rng, size * gen.mixMultiplier);

    let removed = 0;
    let attempts = 0;
    const maxAttempts = spec.wallCount * gen.carveRetries + 32;
    // Dense levels can run out of endpoints that avoid a solid 2x2 block, so the rule is
    // a preference rather than a hard constraint: hold to it while there is room to be
    // choosy, then relax so the level still gets the wall count its difficulty asks for.
    const strictUntil = Math.max(8, spec.wallCount * gen.strictBlobAttempts);

    while (removed < spec.wallCount && attempts < maxAttempts) {
      attempts += 1;
      mix(carver, rng, gen.mixPerRemoval);
      if (carver.path.length <= 4) break;

      const candidate = carver.path[carver.path.length - 1];
      carver.mask[candidate] = 0;
      if (attempts <= strictUntil && completesBlockedSquare(candidate, carver.mask, spec.cols, spec.rows)) {
        carver.mask[candidate] = 1;
        continue;
      }

      carver.path.pop();
      carver.pos[candidate] = -1;
      removed += 1;
    }

    polishEndpoints(carver, spec, rng);

    return buildPuzzle(spec, carver.mask, carver.path, 'carved', seed);
  }

  // Guaranteed-valid board of last resort. Only reachable if carving somehow produced
  // something that fails validation, which would be a bug rather than bad luck.
  function snakePuzzle(spec, seed) {
    const mask = Grid.createMask(spec.cols, spec.rows, null);
    return buildPuzzle(spec, mask, snakePath(spec.cols, spec.rows), 'snake', seed);
  }

  // Warnsdorff ordering: try the most constrained continuation first.
  function orderByWarnsdorff(options, available, table, rng) {
    const scored = options.map(cell => ({
      cell,
      degree: Grid.degreeWithin(cell, available, table),
      jitter: rng ? rng.next() : 0
    }));
    scored.sort((a, b) => a.degree - b.degree || a.jitter - b.jitter);
    for (let i = 0; i < scored.length; i += 1) options[i] = scored[i].cell;
    return options;
  }

  // Independent depth-first solver over an arbitrary board. Generation does not need it
  // - carving already guarantees a solution - but it backs the optional uniqueness gate
  // and lets the tests verify solvability without trusting the generator.
  // `cap` of 1 stops at the first solution; higher counts solutions. `budget` bounds the
  // search so a hard board aborts rather than hanging.
  function explore(cols, rows, mask, start, end, options) {
    const settings = options || {};
    const cap = Math.max(1, settings.cap || 1);
    const budget = settings.budget || CFG.generation.nodeBudget;
    const rng = settings.rng || null;
    const table = Grid.neighborTable(cols, rows);
    const total = Grid.countActive(mask);

    if (total === 0 || !mask[start] || !mask[end]) return { count: 0, first: null, aborted: false };
    if (total === 1) {
      if (start === end) return { count: 1, first: [start], aborted: false };
      return { count: 0, first: null, aborted: false };
    }
    if (start === end) return { count: 0, first: null, aborted: false };

    const activeList = Grid.activeCells(mask);
    const available = Uint8Array.from(mask);
    const scratch = new Uint8Array(cols * rows);
    const path = new Array(total);
    let nodes = 0;
    let aborted = false;
    let count = 0;
    let first = null;

    // Two prunes, both of which only ever reject genuinely dead positions: everything
    // left to fill must stay reachable from the head as one connected region, and every
    // remaining cell other than the head and the end needs at least two available
    // neighbours because it will be an interior cell of the path.
    function remainingFeasible(head, remaining) {
      available[head] = 1;

      if (Grid.countReachable(available, head, cols, rows, scratch) !== remaining + 1) {
        available[head] = 0;
        return false;
      }

      for (let i = 0; i < activeList.length; i += 1) {
        const cell = activeList[i];
        if (!available[cell] || cell === head || cell === end) continue;
        if (Grid.degreeWithin(cell, available, table) < 2) {
          available[head] = 0;
          return false;
        }
      }

      available[head] = 0;
      return true;
    }

    function dfs(cell, depth) {
      nodes += 1;
      if (nodes > budget) {
        aborted = true;
        return true;
      }

      path[depth] = cell;
      available[cell] = 0;
      const remaining = total - depth - 1;

      if (remaining === 0) {
        let stop = false;
        if (cell === end) {
          count += 1;
          if (!first) first = path.slice(0, total);
          stop = count >= cap;
        }
        available[cell] = 1;
        return stop;
      }

      if (!remainingFeasible(cell, remaining)) {
        available[cell] = 1;
        return false;
      }

      const neighbors = table[cell];
      const candidates = [];
      for (let i = 0; i < neighbors.length; i += 1) {
        const next = neighbors[i];
        if (!available[next]) continue;
        // The end cell has to be the very last one filled.
        if (next === end && remaining > 1) continue;
        candidates.push(next);
      }

      if (candidates.length > 1) orderByWarnsdorff(candidates, available, table, rng);

      for (let i = 0; i < candidates.length; i += 1) {
        if (dfs(candidates[i], depth + 1)) {
          available[cell] = 1;
          return true;
        }
      }

      available[cell] = 1;
      return false;
    }

    dfs(start, 0);
    return { count, first, aborted, nodes };
  }

  function solve(puzzle, budget) {
    const mask = Grid.createMask(puzzle.cols, puzzle.rows, puzzle.blocked);
    return explore(puzzle.cols, puzzle.rows, mask, puzzle.start, puzzle.end, {
      cap: 1,
      budget: budget || CFG.generation.nodeBudget
    });
  }

  function countSolutions(puzzle, cap, budget) {
    const mask = Grid.createMask(puzzle.cols, puzzle.rows, puzzle.blocked);
    const result = explore(puzzle.cols, puzzle.rows, mask, puzzle.start, puzzle.end, {
      cap: Math.max(1, cap || 2),
      budget: budget || CFG.generation.nodeBudget * 4
    });
    return { count: result.count, aborted: result.aborted };
  }

  function fail(reason) {
    return { ok: false, reason };
  }

  // Independent audit of every claim the annotation layer makes. Each rule is checked against
  // the stored route, so "the route satisfies this rule" is verified rather than trusted -
  // which is what makes it safe for a pass to add a rule without any search.
  function validateAnnotations(puzzle) {
    const annotations = puzzle.annotations;
    const route = puzzle.route;
    if (!annotations) return fail('annotated puzzle has no annotations');
    if (!Array.isArray(route) || route.length < 2) return fail('annotated puzzle has no route');

    const size = puzzle.cols * puzzle.rows;
    const bridgePasses = new Map();
    annotations.bridges.forEach(entry => bridgePasses.set(entry.cell, entry.passes));

    // Pass counts: a bridge exactly as many times as it demands, everything else exactly once.
    const counts = new Map();
    for (let i = 0; i < route.length; i += 1) {
      const cell = route[i];
      if (!Number.isInteger(cell) || cell < 0 || cell >= size) return fail('route leaves the board');
      if (puzzle.blockedSet.has(cell)) return fail('route crosses a blocked cell');
      counts.set(cell, (counts.get(cell) || 0) + 1);
    }

    if (counts.size !== puzzle.activeCount) return fail('route does not cover every active cell');

    let expectedLength = puzzle.activeCount;
    let mismatch = '';
    counts.forEach((used, cell) => {
      const allowed = bridgePasses.has(cell) ? bridgePasses.get(cell) : 1;
      if (used !== allowed) mismatch = 'route uses a cell ' + used + ' times where ' + allowed + ' is allowed';
    });
    if (mismatch) return fail(mismatch);
    bridgePasses.forEach(passes => {
      expectedLength += passes - 1;
    });
    if (route.length !== expectedLength) return fail('route length does not match its pass counts');

    // Steps are orthogonal, except across a strand boundary where the trail legitimately
    // restarts somewhere else.
    const boundaries = new Set();
    let offset = 0;
    for (let i = 0; i < annotations.strands.length; i += 1) {
      const strand = annotations.strands[i];
      if (route[offset] !== strand.start) return fail('strand ' + i + ' does not begin at its start cell');
      if (strand.index !== i) return fail('strand ' + i + ' is misnumbered');
      if (strand.quota < 1) return fail('strand ' + i + ' has no quota');
      if (i > 0) boundaries.add(offset);
      offset += strand.quota;
    }
    if (annotations.strands.length > 0) {
      if (offset !== route.length) return fail('strand quotas do not sum to the route length');
      const finalStrand = annotations.strands[annotations.strands.length - 1];
      if (route[route.length - 1] !== puzzle.end) return fail('the final strand does not end at the end cell');
      if (finalStrand.quota < 1) return fail('the final strand has no quota');
    }

    for (let i = 1; i < route.length; i += 1) {
      if (boundaries.has(i)) continue;
      if (!Grid.areAdjacent(route[i - 1], route[i], puzzle.cols)) return fail('route step is not orthogonal');
    }

    if (route[0] !== puzzle.start) return fail('route does not begin at the start cell');
    if (route[route.length - 1] !== puzzle.end) return fail('route does not end at the end cell');

    // Waypoint numbers must ascend in the order the route actually reaches them, or the rule
    // would be unsatisfiable by the very route that is supposed to witness it.
    const waypoints = annotations.waypoints;
    let previousIndex = -1;
    for (let i = 0; i < waypoints.length; i += 1) {
      const entry = waypoints[i];
      if (entry.order !== i + 1) return fail('waypoint ' + i + ' is misnumbered');
      if (entry.cell === puzzle.start || entry.cell === puzzle.end) return fail('a waypoint sits on an endpoint');
      const at = route.indexOf(entry.cell);
      if (at < 0) return fail('a waypoint is not on the route');
      if (at <= previousIndex) return fail('waypoint order does not match route order');
      previousIndex = at;
    }

    // A one-way must record the direction the route genuinely enters it from.
    for (let i = 0; i < annotations.oneWays.length; i += 1) {
      const entry = annotations.oneWays[i];
      if (entry.cell === puzzle.start) return fail('a one-way sits on the start cell');
      if (entry.cell === puzzle.end) return fail('a one-way sits on the end cell');
      if (bridgePasses.has(entry.cell)) return fail('a one-way sits on a bridge');
      const at = route.indexOf(entry.cell);
      if (at <= 0) return fail('a one-way is not entered by the route');
      if (route[at - 1] !== entry.from) return fail('a one-way records the wrong entry cell');
      if (!Grid.areAdjacent(entry.from, entry.cell, puzzle.cols)) return fail('a one-way entry is not adjacent');
    }

    // Every risk bonus has to be attainable, and the route is the proof that it is.
    const annotate = Lightpath.Annotate;
    if (annotate && typeof annotate.riskEarnedOnRoute === 'function') {
      for (let i = 0; i < annotations.risk.length; i += 1) {
        const entry = annotations.risk[i];
        if (route.indexOf(entry.cell) < 0) return fail('a risk rune is not on the route');
        if (!annotate.riskEarnedOnRoute(puzzle, route, entry)) return fail('a risk rune claims a bonus its own route cannot earn');
      }
    }

    return { ok: true, reason: '' };
  }

  // Independent check that a puzzle really is a single unbroken path covering every
  // active cell exactly once. Run on every generated puzzle, and reused by the tests.
  // Boards carrying extra rules are additionally audited against those rules; a board without
  // them takes exactly the path it always did.
  function validate(puzzle) {
    if (!puzzle) return fail('missing puzzle');

    const size = puzzle.cols * puzzle.rows;
    const solution = puzzle.solution;
    if (!Array.isArray(solution) || solution.length < 2) return fail('solution too short');

    const blockedSet = new Set(puzzle.blocked);
    const activeCount = size - blockedSet.size;
    if (activeCount !== solution.length) return fail('solution does not cover every active cell');
    if (puzzle.activeCount !== activeCount) return fail('activeCount does not match the board');

    const seen = new Set();
    for (let i = 0; i < solution.length; i += 1) {
      const cell = solution[i];
      if (!Number.isInteger(cell) || cell < 0 || cell >= size) return fail('solution leaves the board');
      if (blockedSet.has(cell)) return fail('solution crosses a blocked cell');
      if (seen.has(cell)) return fail('solution revisits a cell');
      seen.add(cell);
      if (i > 0 && !Grid.areAdjacent(solution[i - 1], cell, puzzle.cols)) {
        return fail('solution step is not orthogonal');
      }
    }

    if (solution[0] !== puzzle.start) return fail('solution does not begin at the start cell');

    const mechanics = puzzle.mechanics || [];
    if (mechanics.length === 0) {
      // The plain board: the solution *is* the route, so the endpoints are checked against it
      // exactly as before.
      if (solution[solution.length - 1] !== puzzle.end) return fail('solution does not end at the end cell');
      return { ok: true, reason: '' };
    }

    // A bridge relocates the end rune, so the solution's own last cell is no longer expected
    // to be it. The route carries that check instead.
    return validateAnnotations(puzzle);
  }

  function isUniqueEnough(puzzle, gen) {
    if (!gen.enforceUnique || puzzle.activeCount > gen.uniqueMaxCells) return true;
    const counted = countSolutions(puzzle, gen.solutionCap, gen.nodeBudget * 4);
    return counted.aborted || counted.count < gen.solutionCap;
  }

  // Annotation is resolved here rather than captured at module load, so a runtime assembled
  // without annotate.js still produces plain, valid boards instead of throwing.
  function decorate(puzzle, spec, rng, settings) {
    const annotate = Lightpath.Annotate;
    if (!annotate) return puzzle;

    const mechanics = settings.mechanics !== undefined
      ? settings.mechanics
      : annotate.mechanicsForLevel(spec.level);

    if (!mechanics || mechanics.length === 0) return annotate.applyNone(puzzle);

    annotate.apply(puzzle, { level: spec.level, cols: spec.cols, rows: spec.rows, mechanics }, rng);
    if (validate(puzzle).ok) return puzzle;

    // An annotation the auditor rejects is a bug in a pass, not bad luck. Shipping the plain
    // board loses a mechanic; shipping an unauditable one could lose the solvability guarantee.
    return annotate.applyNone(puzzle);
  }

  function generate(level, seed, options) {
    const settings = options || {};
    const spec = stageForLevel(level, settings.tier);
    const rng = Lightpath.Rng.create(seed === undefined ? level : seed);
    const seedValue = rng.seed;
    const gen = CFG.generation;
    let candidate = null;

    for (let attempt = 0; attempt < gen.maxAttempts; attempt += 1) {
      const puzzle = carve(spec, rng, seedValue);
      if (!validate(puzzle).ok) continue;
      if (!candidate) candidate = puzzle;
      if (isUniqueEnough(puzzle, gen)) {
        candidate = puzzle;
        break;
      }
    }

    return decorate(candidate || snakePuzzle(spec, seedValue), spec, rng, settings);
  }

  Lightpath.Generator = {
    stageForLevel,
    tierRules,
    growGrid,
    snakePath,
    snakePuzzle,
    createCarver,
    backbite,
    mix,
    carve,
    explore,
    solve,
    countSolutions,
    validate,
    validateAnnotations,
    generate
  };
})(typeof window !== 'undefined' ? window : globalThis);
