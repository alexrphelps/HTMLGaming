const fs = require('fs');
const path = require('path');
const { createBrowserContext, loadBrowserScript } = require('../helpers/browserScriptHarness');

const root = path.resolve(__dirname, '../..');
const gamePath = path.join(root, 'games/lightpath/index.html');

const runtimeScripts = [
  'games/lightpath/js/namespace.js',
  'games/lightpath/js/config.js',
  'games/lightpath/js/rng.js',
  'games/lightpath/js/grid.js',
  'games/lightpath/js/annotate.js',
  'games/lightpath/js/generator.js',
  'games/lightpath/js/path.js',
  'games/lightpath/js/save.js',
  'games/lightpath/js/state.js',
  'games/lightpath/js/score.js',
  'games/lightpath/js/stats.js',
  'games/lightpath/js/modes.js'
];

// Deliberately omits annotate.js, to prove the generator degrades to plain valid boards rather
// than throwing when the annotation layer is not loaded at all.
const minimalScripts = runtimeScripts.filter(file => !file.endsWith('annotate.js'));

function loadFrom(scripts, extraScripts = []) {
  const context = createBrowserContext();
  scripts.concat(extraScripts).forEach(file => loadBrowserScript(context, file, []));
  return context.window.Lightpath;
}

function loadRuntime(extraScripts = []) {
  return loadFrom(runtimeScripts, extraScripts);
}

function loadPlayableGame(level = 1) {
  global.localStorage.clear();
  const html = fs.readFileSync(gamePath, 'utf8');
  const body = html.split('<body>')[1].split('<script')[0];
  global.document.body.innerHTML = body;

  const Lightpath = loadRuntime([
    'games/lightpath/js/render.js',
    'games/lightpath/js/screens.js',
    'games/lightpath/js/ui.js',
    'games/lightpath/js/input.js',
    'games/lightpath/js/game.js'
  ]);

  const game = Lightpath.createGame(global.document);
  Lightpath.Input.wireControls(global.document, game);
  game.showScreen('play');
  // Pinned rather than State.create's random seed - see the identical note in
  // Lightpath.static.test.js's loadPlayableGame.
  game.state.seedBase = 918273645;
  game.state.nonce = 0;
  game.loadLevel(level);
  return { Lightpath, game, doc: global.document };
}

// Replay a board's own intended route through the real rule engine - the same `Path` the player
// drives. Written to handle every mechanic (multi-pass bridges, strand boundaries) so it does
// not need revisiting as more land.
function replayRoute(Lightpath, puzzle) {
  const Path = Lightpath.Path;
  const trail = Path.create(puzzle);
  const route = puzzle.route;

  if (route[0] !== trail.cells[0]) {
    return { ok: false, reason: 'route does not start where the trail does', trail };
  }

  let i = 1;
  let guard = 0;
  while (i < route.length && guard < route.length * 2 + 8) {
    guard += 1;

    // A strand boundary: the current strand has met its quota and the next route cell is the
    // next strand's own start rune, placed by advancing rather than by extending.
    if (Path.strandFilled(puzzle, trail) && Path.hasNextStrand(puzzle, trail)) {
      if (!Path.advanceStrand(puzzle, trail)) {
        return { ok: false, reason: 'could not advance strand at ' + i, trail };
      }
      if (trail.cells[0] !== route[i]) {
        return { ok: false, reason: 'strand start disagrees with the route at ' + i, trail };
      }
      i += 1;
      continue;
    }

    if (!Path.extend(puzzle, trail, route[i])) {
      return { ok: false, reason: 'the board rejected its own route at step ' + i, trail };
    }
    i += 1;
  }

  if (i < route.length) return { ok: false, reason: 'replay stalled at ' + i, trail };
  if (!Path.isComplete(puzzle, trail)) return { ok: false, reason: 'route did not complete the board', trail };
  return { ok: true, reason: '', trail };
}

function signature(puzzle) {
  return JSON.stringify([
    puzzle.cols,
    puzzle.rows,
    puzzle.blocked,
    puzzle.start,
    puzzle.end,
    puzzle.route,
    puzzle.mechanics,
    puzzle.annotations
  ]);
}

function passTotals(puzzle) {
  const counts = new Map();
  puzzle.route.forEach(cell => counts.set(cell, (counts.get(cell) || 0) + 1));
  let extra = 0;
  counts.forEach(used => {
    extra += used - 1;
  });
  return { distinct: counts.size, extra };
}

function makePuzzle(cols, rows, blocked, start, end) {
  return {
    cols,
    rows,
    blocked,
    blockedSet: new Set(blocked),
    activeCount: cols * rows - blocked.length,
    start,
    end,
    solution: []
  };
}

describe('Lightpath annotations, rules and the generalized trail', () => {
  describe('the solvability guarantee', () => {
    // The load-bearing test of the whole design. Every board is generated, then its own
    // intended route is replayed through the real rule engine. If any annotation pass ever
    // adds a rule the board's own route cannot satisfy, this fails.
    test('every generated board can still be solved by replaying its own route', () => {
      const Lightpath = loadRuntime();
      const failures = [];

      for (let seedBase = 1; seedBase <= 2; seedBase += 1) {
        for (let level = 1; level <= 120; level += 1) {
          const puzzle = Lightpath.Generator.generate(level, seedBase * 7919 + level * 131);
          const check = Lightpath.Generator.validate(puzzle);
          if (!check.ok) {
            failures.push('level ' + level + ' seed ' + seedBase + ': ' + check.reason);
            continue;
          }
          const replay = replayRoute(Lightpath, puzzle);
          if (!replay.ok) failures.push('level ' + level + ' seed ' + seedBase + ': ' + replay.reason);
        }
      }

      expect(failures).toEqual([]);
    });

    test('deep boards past the authored curve hold the same guarantee', () => {
      const Lightpath = loadRuntime();
      const failures = [];

      [150, 181, 200, 240, 275, 300].forEach(level => {
        const puzzle = Lightpath.Generator.generate(level, level * 977 + 5);
        const check = Lightpath.Generator.validate(puzzle);
        if (!check.ok) failures.push('level ' + level + ': ' + check.reason);
        else if (!replayRoute(Lightpath, puzzle).ok) failures.push('level ' + level + ': replay failed');
      });

      expect(failures).toEqual([]);
    });

    test('the route covers every active cell, plus one step per extra pass', () => {
      const { Generator } = loadRuntime();

      for (let level = 1; level <= 130; level += 7) {
        const puzzle = Generator.generate(level, level * 313 + 11);
        const totals = passTotals(puzzle);
        expect(totals.distinct).toBe(puzzle.activeCount);
        expect(puzzle.route.length).toBe(puzzle.activeCount + totals.extra);
        // The plain Hamiltonian path is always kept alongside the route.
        expect(puzzle.solution.length).toBe(puzzle.activeCount);
      }
    });

    test('annotation is deterministic for a given seed', () => {
      const { Generator } = loadRuntime();

      [10, 20, 35, 60, 95, 140].forEach(level => {
        const first = Generator.generate(level, 4242);
        const second = Generator.generate(level, 4242);
        expect(signature(second)).toBe(signature(first));
        expect(Generator.generate(level, 4243).seed).not.toBe(first.seed);
      });
    });

    test('generation of annotated deep boards stays well inside budget', () => {
      const { Generator } = loadRuntime();
      const started = Date.now();
      [60, 90, 120, 150, 180, 220, 300].forEach(level => Generator.generate(level, level * 17 + 3));
      expect(Date.now() - started).toBeLessThan(5000);
    });

    test('a runtime without the annotation layer still produces plain valid boards', () => {
      const Lightpath = loadFrom(minimalScripts);
      expect(Lightpath.Annotate).toBeUndefined();

      [1, 20, 50, 120].forEach(level => {
        const puzzle = Lightpath.Generator.generate(level, level * 71 + 2);
        expect(Lightpath.Generator.validate(puzzle).ok).toBe(true);
        expect(puzzle.mechanics).toBeUndefined();
        expect(puzzle.solution.length).toBe(puzzle.activeCount);
      });
    });

    test('an explicit empty mechanic list forces a plain board at any level', () => {
      const { Generator } = loadRuntime();

      [20, 45, 80, 150].forEach(level => {
        const puzzle = Generator.generate(level, level * 53 + 9, { mechanics: [] });
        expect(puzzle.mechanics).toEqual([]);
        expect(puzzle.route).toEqual(puzzle.solution);
        expect(puzzle.annotations.waypoints).toEqual([]);
        expect(Generator.validate(puzzle).ok).toBe(true);
      });
    });
  });

  describe('unlock scheduling', () => {
    test('nothing is annotated before the first unlock level', () => {
      const { Annotate, Generator } = loadRuntime();

      for (let level = 1; level < 8; level += 1) {
        expect(Annotate.mechanicsForLevel(level)).toEqual([]);
        expect(Generator.generate(level, level * 41).mechanics).toEqual([]);
      }
    });

    test('each rule becomes eligible at its own unlock level', () => {
      const { Annotate, CONFIG } = loadRuntime();

      Object.keys(CONFIG.mechanics).forEach(id => {
        const rule = CONFIG.mechanics[id];
        if (!rule || !rule.unlockLevel) return;
        // Eligible from its unlock level on: whether it gets a slot depends on the cap.
        const before = Annotate.mechanicsForLevel(rule.unlockLevel - 1);
        expect(before).not.toContain(id);
      });

      expect(Annotate.mechanicsForLevel(14)).toContain('waypoints');
    });

    test('never more rules on one board than the concurrency cap allows', () => {
      const { Annotate } = loadRuntime();

      for (let level = 1; level <= 300; level += 1) {
        const active = Annotate.mechanicsForLevel(level);
        expect(active.length).toBeLessThanOrEqual(Annotate.concurrencyFor(level));
        // No duplicates, and declared order is preserved.
        expect(new Set(active).size).toBe(active.length);
      }
    });

    test('which rules get the slots rotates, so deep boards keep varying', () => {
      const { Annotate } = loadRuntime();
      const seen = new Set();
      for (let level = 120; level < 160; level += 1) seen.add(Annotate.mechanicsForLevel(level).join(','));
      expect(seen.size).toBeGreaterThan(1);
    });

    test('the mark count grows with the level and then caps', () => {
      const { Annotate, CONFIG } = loadRuntime();
      const rule = CONFIG.mechanics.waypoints;

      expect(Annotate.countFor(rule.unlockLevel, rule)).toBe(rule.minCount);
      expect(Annotate.countFor(rule.unlockLevel + rule.perLevels, rule)).toBe(rule.minCount + 1);
      expect(Annotate.countFor(100000, rule)).toBe(rule.maxCount);
    });
  });

  describe('waypoints', () => {
    function findWaypointBoard(Generator, from = 14) {
      for (let level = from; level < from + 60; level += 1) {
        for (let seed = 1; seed < 12; seed += 1) {
          const puzzle = Generator.generate(level, level * 101 + seed);
          if (puzzle.annotations.waypoints.length >= 2) return puzzle;
        }
      }
      return null;
    }

    test('boards at the unlock level really do carry numbered runes', () => {
      const { Generator } = loadRuntime();
      const puzzle = findWaypointBoard(Generator);
      expect(puzzle).not.toBeNull();
      expect(puzzle.mechanics).toContain('waypoints');
    });

    test('numbers ascend in route order and never sit on an endpoint', () => {
      const { Generator } = loadRuntime();

      for (let level = 14; level <= 60; level += 3) {
        const puzzle = Generator.generate(level, level * 199 + 7);
        const waypoints = puzzle.annotations.waypoints;
        let previous = -1;

        waypoints.forEach((entry, i) => {
          expect(entry.order).toBe(i + 1);
          expect(entry.cell).not.toBe(puzzle.start);
          expect(entry.cell).not.toBe(puzzle.end);
          const at = puzzle.route.indexOf(entry.cell);
          expect(at).toBeGreaterThan(previous);
          previous = at;
        });
      }
    });

    test('a later waypoint cannot be entered before an earlier one', () => {
      const { Generator, Path } = loadRuntime();
      const puzzle = findWaypointBoard(Generator);
      const waypoints = puzzle.annotations.waypoints;
      const trail = Path.create(puzzle);

      // Walk the route up to just before the first waypoint, then check the second is refused
      // from wherever the trail is, while the first is not refused on rule grounds.
      const firstIndex = puzzle.route.indexOf(waypoints[0].cell);
      for (let i = 1; i < firstIndex; i += 1) Path.extend(puzzle, trail, puzzle.route[i]);

      const second = waypoints[1].cell;
      // Whether or not it is adjacent, the ordering rule alone must reject it.
      expect(Path.canExtend(puzzle, trail, second)).toBe(false);

      // The first waypoint is next in the route, so it is legal.
      expect(Path.canExtend(puzzle, trail, waypoints[0].cell)).toBe(true);
      Path.extend(puzzle, trail, waypoints[0].cell);
      expect(trail.visited.has(waypoints[0].cell)).toBe(true);
    });

    test('an out-of-order waypoint blocks even a legal adjacent step', () => {
      const { Path, Annotate } = loadRuntime();
      // A 1x4 corridor: 0-1-2-3, with waypoint 2 numbered before waypoint 1 in cell order.
      const puzzle = makePuzzle(4, 1, [], 0, 3);
      puzzle.solution = [0, 1, 2, 3];
      puzzle.route = [0, 1, 2, 3];
      puzzle.mechanics = ['waypoints'];
      puzzle.annotations = Annotate.emptyAnnotations();
      puzzle.annotations.waypoints = [{ cell: 2, order: 1 }, { cell: 1, order: 2 }];
      puzzle.annotationIndex = Annotate.buildIndex(puzzle);

      const trail = Path.create(puzzle);
      // Cell 1 is adjacent and unlit, but it is waypoint 2 and waypoint 1 is still dark.
      expect(Path.canExtend(puzzle, trail, 1)).toBe(false);
    });
  });

  describe('one-way cells', () => {
    function findOneWayBoard(Generator, from = 22) {
      for (let level = from; level < from + 60; level += 1) {
        for (let seed = 1; seed < 12; seed += 1) {
          const puzzle = Generator.generate(level, level * 293 + seed);
          if (puzzle.annotations.oneWays.length >= 1) return puzzle;
        }
      }
      return null;
    }

    test('boards at the unlock level really do carry one-way runes', () => {
      const { Generator } = loadRuntime();
      const puzzle = findOneWayBoard(Generator);
      expect(puzzle).not.toBeNull();
      expect(puzzle.mechanics).toContain('oneWays');
    });

    test('never on the start or end cell, and always facing the route\'s own entry side', () => {
      const { Generator } = loadRuntime();

      for (let level = 22; level <= 80; level += 4) {
        const puzzle = Generator.generate(level, level * 401 + 3);
        puzzle.annotations.oneWays.forEach(entry => {
          expect(entry.cell).not.toBe(puzzle.start);
          expect(entry.cell).not.toBe(puzzle.end);
          const at = puzzle.route.indexOf(entry.cell);
          expect(at).toBeGreaterThan(0);
          expect(puzzle.route[at - 1]).toBe(entry.from);
        });
      }
    });

    test('entering from the recorded side is legal, any other side is not', () => {
      const { Generator, Path, Grid } = loadRuntime();
      const puzzle = findOneWayBoard(Generator);
      const entry = puzzle.annotations.oneWays[0];
      const table = Grid.neighborTable(puzzle.cols, puzzle.rows);
      const neighbours = table[entry.cell].filter(cell => Path.isActive(puzzle, cell));

      const wrongSide = neighbours.find(cell => cell !== entry.from);

      const legalTrail = Path.create(puzzle);
      legalTrail.cells = [entry.from];
      legalTrail.visited = new Set([entry.from]);
      expect(Path.canExtend(puzzle, legalTrail, entry.cell)).toBe(true);

      if (wrongSide !== undefined) {
        const illegalTrail = Path.create(puzzle);
        illegalTrail.cells = [wrongSide];
        illegalTrail.visited = new Set([wrongSide]);
        expect(Path.canExtend(puzzle, illegalTrail, entry.cell)).toBe(false);
      }
    });

    test('a one-way entered from the wrong side blocks even an otherwise legal step', () => {
      const { Path, Annotate } = loadRuntime();
      // A 1x4 corridor: 0-1-2-3. Cell 2 only admits entry from cell 3 (backwards from how the
      // route actually reaches it), so approaching from 1 must be refused.
      const puzzle = makePuzzle(4, 1, [], 0, 3);
      puzzle.solution = [0, 1, 2, 3];
      puzzle.route = [0, 1, 2, 3];
      puzzle.mechanics = ['oneWays'];
      puzzle.annotations = Annotate.emptyAnnotations();
      puzzle.annotations.oneWays = [{ cell: 2, from: 3 }];
      puzzle.annotationIndex = Annotate.buildIndex(puzzle);

      const trail = Path.create(puzzle);
      Path.extend(puzzle, trail, 1);
      expect(Path.canExtend(puzzle, trail, 2)).toBe(false);
    });
  });

  describe('risk runes', () => {
    function findRiskBoard(Generator, kind, from = 8) {
      for (let level = from; level < from + 80; level += 1) {
        for (let seed = 1; seed < 12; seed += 1) {
          const puzzle = Generator.generate(level, level * 149 + seed);
          if (puzzle.annotations.risk.some(entry => entry.kind === kind)) return puzzle;
        }
      }
      return null;
    }

    test('boards past the unlock level really do carry risk runes', () => {
      const { Generator } = loadRuntime();
      const anyRisk = findRiskBoard(Generator, 'pivot') || findRiskBoard(Generator, 'wick');
      expect(anyRisk).not.toBeNull();
      expect(anyRisk.mechanics).toContain('risk');
    });

    test('every risk rune the generator ships is achievable by its own route', () => {
      const { Generator, Annotate } = loadRuntime();

      for (let level = 8; level <= 140; level += 5) {
        const puzzle = Generator.generate(level, level * 271 + 13);
        puzzle.annotations.risk.forEach(entry => {
          expect(Annotate.riskEarnedOnRoute(puzzle, puzzle.route, entry)).toBe(true);
        });
      }
    });

    test('a pivot rune pays only when the played trail actually turns there', () => {
      const { Generator, Score, Path } = loadRuntime();
      const puzzle = findRiskBoard(Generator, 'pivot');
      expect(puzzle).not.toBeNull();
      const entry = puzzle.annotations.risk.find(item => item.kind === 'pivot');

      // Replaying the generated route earns it - that is the achievability guarantee.
      const trail = Path.create(puzzle);
      for (let i = 1; i < puzzle.route.length; i += 1) Path.extend(puzzle, trail, puzzle.route[i]);
      const earned = Score.forRound(puzzle, trail, {
        level: puzzle.level, mode: 'endless', tier: 'standard', outcome: 'solved',
        moves: trail.cells.length, steps: trail.cells.length, undos: 0, elapsedMs: 1000, combo: 0, at: 0
      });
      expect(earned.riskBonus).toBeGreaterThan(0);
      expect(earned.riskPenalty).toBe(0);
    });

    test('a wick rune pays for being lit early and costs the miss penalty otherwise', () => {
      const { Generator, Annotate, CONFIG } = loadRuntime();
      const puzzle = findRiskBoard(Generator, 'wick');
      expect(puzzle).not.toBeNull();
      const entry = puzzle.annotations.risk.find(item => item.kind === 'wick');

      // Earned when reached early, as the route does.
      expect(Annotate.riskEarned(puzzle, { strands: [], cells: puzzle.route }, entry)).toBe(true);

      // Not earned - and therefore penalised - when the same cell is the very last one
      // reached instead.
      const late = puzzle.route.filter(cell => cell !== entry.cell).concat(entry.cell);
      expect(Annotate.riskEarned(puzzle, { strands: [], cells: late }, entry)).toBe(false);
      expect(CONFIG.scoring.risk.missPenalty).toBeLessThan(0);
    });

    test('scoring never invents a risk bonus on a board with no risk runes', () => {
      const { Generator, Score } = loadRuntime();
      const puzzle = Generator.generate(1, 5);
      expect(puzzle.annotations.risk).toEqual([]);

      const record = Score.forRound(puzzle, { strands: [], cells: puzzle.solution }, {
        level: 1, mode: 'endless', tier: 'standard', outcome: 'solved',
        moves: puzzle.solution.length - 1, steps: puzzle.solution.length - 1, undos: 0,
        elapsedMs: 1000, combo: 0, at: 0
      });
      expect(record.riskBonus).toBe(0);
      expect(record.riskPenalty).toBe(0);
    });
  });

  describe('bridge cells', () => {
    function countActive(puzzle, cell) {
      let count = 0;
      puzzle.route.forEach(item => {
        if (item === cell) count += 1;
      });
      return count;
    }

    test('boards past the unlock level really do carry a bridge', () => {
      const { Generator } = loadRuntime();
      let found = null;
      for (let level = 30; level < 90 && !found; level += 1) {
        for (let seed = 1; seed < 8 && !found; seed += 1) {
          const puzzle = Generator.generate(level, level * 337 + seed);
          if (puzzle.annotations.bridges.length > 0) found = puzzle;
        }
      }
      expect(found).not.toBeNull();
      expect(found.mechanics).toContain('bridge');
    });

    test('the construction is exactly right wherever it lands', () => {
      const { Generator } = loadRuntime();
      let checked = 0;

      for (let level = 30; level <= 90; level += 1) {
        for (let seed = 1; seed <= 4; seed += 1) {
          const puzzle = Generator.generate(level, level * 991 + seed * 131);
          if (puzzle.annotations.bridges.length === 0) continue;
          checked += 1;

          const bridge = puzzle.annotations.bridges[0];
          expect(bridge.passes).toBe(2);
          expect(countActive(puzzle, bridge.cell)).toBe(2);
          expect(countActive(puzzle, bridge.spur)).toBe(1);
          expect(puzzle.route.length).toBe(puzzle.activeCount + 1);
          // `start` is never touched by the construction - only `end` relocates.
          expect(puzzle.start).toBe(puzzle.solution[0]);
          expect(puzzle.end).not.toBe(puzzle.solution[puzzle.solution.length - 1]);
          expect(Generator.validate(puzzle).ok).toBe(true);
        }
      }

      // A floor rather than an exact count: this just confirms the scan actually exercised
      // the construction rather than only ever hitting boards that decline it.
      expect(checked).toBeGreaterThan(20);
    });

    test('declines cleanly when the tail has no usable neighbour, rather than forcing one', () => {
      const { Annotate, Generator } = loadRuntime();
      // A 1x4 corridor: 0-1-2-3. The tail (3)'s only active neighbour is 2, which sits at
      // route index 2 - past the `i <= n-2 = 1` limit the construction requires, so there is
      // no legal splice point at all.
      const puzzle = makePuzzle(4, 1, [], 0, 3);
      puzzle.solution = [0, 1, 2, 3];
      puzzle.route = [0, 1, 2, 3];
      puzzle.mechanics = [];
      puzzle.annotations = Annotate.emptyAnnotations();
      puzzle.annotationIndex = Annotate.buildIndex(puzzle);

      const before = JSON.stringify(puzzle.route);
      Annotate.apply(puzzle, { level: 30, mechanics: ['bridge'] }, { next: () => 0.5 });

      expect(puzzle.mechanics).toEqual([]);
      expect(JSON.stringify(puzzle.route)).toBe(before);
      expect(puzzle.end).toBe(3);
      expect(Generator.validate(puzzle).ok).toBe(true);
    });

    // Not a hard guarantee - the construction is probabilistic garnish, not mandatory content -
    // but a regression that quietly kills most spur candidates should still be caught here
    // rather than discovered by players never seeing a bridge.
    test('most boards past the unlock level can host one', () => {
      const { Generator } = loadRuntime();
      let offered = 0;
      let total = 0;

      for (let level = 30; level <= 90; level += 1) {
        for (let seed = 1; seed <= 4; seed += 1) {
          total += 1;
          const puzzle = Generator.generate(level, level * 773 + seed * 211, { mechanics: ['bridge'] });
          if (puzzle.mechanics.indexOf('bridge') >= 0) offered += 1;
        }
      }

      expect(offered / total).toBeGreaterThan(0.6);
    });

    test('the trail crosses a bridge cell twice via its real route, and a third pass is refused', () => {
      const { Path, Annotate } = loadRuntime();
      // A 4x2 grid. Plain Hamiltonian path 0-4-5-1-2-6-7-3 (cols=4: 0,1,2,3 / 4,5,6,7 below).
      // Splicing the tail (3) onto its earlier neighbour (2, at route index 4) gives route
      // [0,4,5,1,2,3,2,6,7]: cell 2 is crossed twice, and the relocated end is 7.
      const puzzle = makePuzzle(4, 2, [], 0, 7);
      puzzle.solution = [0, 4, 5, 1, 2, 6, 7, 3];
      puzzle.route = [0, 4, 5, 1, 2, 3, 2, 6, 7];
      puzzle.mechanics = ['bridge'];
      puzzle.annotations = Annotate.emptyAnnotations();
      puzzle.annotations.bridges = [{ cell: 2, passes: 2, spur: 3 }];
      puzzle.annotationIndex = Annotate.buildIndex(puzzle);
      expect(Path.passesAllowed(puzzle, 2)).toBe(2);

      // Replaying the board's own route legitimately crosses the bridge cell twice.
      const trail = Path.create(puzzle);
      for (let i = 1; i < puzzle.route.length; i += 1) {
        expect(Path.extend(puzzle, trail, puzzle.route[i])).toBe(true);
      }
      expect(Path.passesUsed(trail, 2)).toBe(2);
      expect(Path.isComplete(puzzle, trail)).toBe(true);

      // Once both passes are spent, a third entry is refused purely on the pass count - the
      // head (6) is adjacent to the bridge cell, so adjacency is not what is stopping it.
      trail.cells = [0, 4, 5, 1, 2, 3, 2, 6];
      trail.visited = new Set([0, 4, 5, 1, 2, 3, 6]);
      trail.passes = new Map([[2, 2]]);
      expect(Path.passesUsed(trail, 2)).toBe(2);
      expect(Path.canExtend(puzzle, trail, 2)).toBe(false);
    });

    test('the annotation auditor rejects a bridge whose route never takes the second pass', () => {
      const { Generator, Annotate } = loadRuntime();
      const puzzle = makePuzzle(4, 1, [], 0, 3);
      puzzle.solution = [0, 1, 2, 3];
      puzzle.route = [0, 1, 2, 3];
      puzzle.mechanics = ['bridge'];
      puzzle.annotations = Annotate.emptyAnnotations();
      puzzle.annotations.bridges = [{ cell: 1, passes: 2, spur: 2 }];
      puzzle.annotationIndex = Annotate.buildIndex(puzzle);

      const check = Generator.validate(puzzle);
      expect(check.ok).toBe(false);
      expect(check.reason).toMatch(/times where/);
    });
  });

  describe('split trails', () => {
    function findStrandBoard(Generator, from = 40, wantCount) {
      for (let level = from; level < from + 90; level += 1) {
        for (let seed = 1; seed < 8; seed += 1) {
          const puzzle = Generator.generate(level, level * 449 + seed);
          const strands = puzzle.annotations.strands;
          if (strands.length > 0 && (!wantCount || strands.length === wantCount)) return puzzle;
        }
      }
      return null;
    }

    test('boards past the unlock level really do carry more than one trail', () => {
      const { Generator } = loadRuntime();
      const puzzle = findStrandBoard(Generator);
      expect(puzzle).not.toBeNull();
      expect(puzzle.mechanics).toContain('strands');
      expect(puzzle.annotations.strands.length).toBeGreaterThanOrEqual(2);
    });

    test('the strand count grows with the ladder: 2 at 40, 3 at 70, 4 at 110', () => {
      const { Generator } = loadRuntime();
      expect(findStrandBoard(Generator, 40, 2)).not.toBeNull();
      expect(findStrandBoard(Generator, 70, 3)).not.toBeNull();
      expect(findStrandBoard(Generator, 110, 4)).not.toBeNull();
    });

    test('every strand starts exactly where the route says and quotas sum to the whole route', () => {
      const { Generator } = loadRuntime();
      let checked = 0;

      for (let level = 40; level <= 130; level += 1) {
        for (let seed = 1; seed <= 3; seed += 1) {
          const puzzle = Generator.generate(level, level * 587 + seed * 97);
          const strands = puzzle.annotations.strands;
          if (strands.length === 0) continue;
          checked += 1;

          let offset = 0;
          strands.forEach((strand, index) => {
            expect(strand.index).toBe(index);
            expect(strand.quota).toBeGreaterThanOrEqual(4);
            expect(puzzle.route[offset]).toBe(strand.start);
            offset += strand.quota;
          });
          expect(offset).toBe(puzzle.route.length);
          expect(puzzle.route[puzzle.route.length - 1]).toBe(puzzle.end);
          expect(Generator.validate(puzzle).ok).toBe(true);
        }
      }

      expect(checked).toBeGreaterThan(15);
    });

    test('the diamond is refused before the final strand even when genuinely adjacent, and accepted on the final one', () => {
      const { Path, Annotate } = loadRuntime();
      // A 3x2 grid: 0 1 2 / 3 4 5. Route 0-1-2-5-4-3 splits into two strands of three. The
      // end rune (3) is adjacent to the very first cell (0) - a case ordinary adjacency alone
      // would accept - so this isolates the strand lock specifically, not mere distance.
      const puzzle = makePuzzle(3, 2, [], 0, 3);
      puzzle.solution = [0, 1, 2, 5, 4, 3];
      puzzle.route = [0, 1, 2, 5, 4, 3];
      puzzle.mechanics = ['strands'];
      puzzle.annotations = Annotate.emptyAnnotations();
      puzzle.annotations.strands = [
        { index: 0, start: 0, quota: 3, colour: 0 },
        { index: 1, start: 5, quota: 3, colour: 1 }
      ];
      puzzle.annotationIndex = Annotate.buildIndex(puzzle);

      const trail = Path.create(puzzle);
      // Genuinely adjacent (0 and 3 share a column), but this is strand 0 of 2 - refused.
      expect(Path.canExtend(puzzle, trail, 3)).toBe(false);

      Path.extend(puzzle, trail, 1);
      Path.extend(puzzle, trail, 2);
      expect(Path.strandFilled(puzzle, trail)).toBe(true);
      Path.advanceStrand(puzzle, trail);
      expect(trail.strand).toBe(1);
      expect(trail.cells).toEqual([5]);

      Path.extend(puzzle, trail, 4);
      // Now on the final strand and genuinely adjacent - legal.
      expect(Path.canExtend(puzzle, trail, 3)).toBe(true);
      expect(Path.extend(puzzle, trail, 3)).toBe(true);
      expect(Path.isComplete(puzzle, trail)).toBe(true);
    });

    test('replaying the authored partition strand by strand reaches a solve', () => {
      const { Generator } = loadRuntime();
      const puzzle = findStrandBoard(Generator);
      const replay = replayRoute(loadRuntime(), puzzle);
      expect(replay.ok).toBe(true);
    });

    test('auto-advance fires the moment a quota is met, and the diamond stays locked until the last trail', () => {
      const { game } = loadPlayableGame(1);
      let puzzle = null;
      for (let level = 40; level < 130 && !puzzle; level += 1) {
        game.loadLevel(level);
        if (game.state.puzzle.annotations.strands.length > 0) puzzle = game.state.puzzle;
      }
      expect(puzzle).not.toBeNull();

      const strands = puzzle.annotations.strands;
      let offset = 0;
      for (let s = 0; s < strands.length - 1; s += 1) {
        // The strand's own start already counts as one of its quota cells, so `quota - 2`
        // more extends leaves it exactly one cell short of filled.
        for (let i = 1; i < strands[s].quota - 1; i += 1) game.tryExtend(puzzle.route[offset + i]);
        expect(game.state.path.strand).toBe(s);
        // The last step of a strand both fills its quota and auto-advances in one action.
        expect(game.tryExtend(puzzle.route[offset + strands[s].quota - 1])).toBe(true);
        expect(game.state.path.strand).toBe(s + 1);
        expect(game.state.path.cells).toEqual([strands[s + 1].start]);
        offset += strands[s].quota;
      }

      expect(game.state.status).toBe('playing');
    });

    test('undo across a strand boundary restores the previous strand exactly', () => {
      const { game } = loadPlayableGame(1);
      let puzzle = null;
      for (let level = 40; level < 130 && !puzzle; level += 1) {
        game.loadLevel(level);
        if (game.state.puzzle.annotations.strands.length > 1) puzzle = game.state.puzzle;
      }
      expect(puzzle).not.toBeNull();

      const first = puzzle.annotations.strands[0];
      for (let i = 1; i < first.quota - 1; i += 1) game.tryExtend(puzzle.route[i]);
      const beforeAdvance = game.state.path.cells.slice();
      game.tryExtend(puzzle.route[first.quota - 1]);
      expect(game.state.path.strand).toBe(1);

      // Stepping back off the second strand's own first cell un-commits the transition: it
      // restores the first strand exactly as it stood when it was completed - the full
      // strand, not one step short of it - since that is genuinely where play was a moment
      // ago and a further undo from there should still be possible.
      const completedFirstStrand = beforeAdvance.concat([puzzle.route[first.quota - 1]]);
      game.tryRetract();
      expect(game.state.path.strand).toBe(0);
      expect(game.state.path.cells).toEqual(completedFirstStrand);
      // Not `completedFirstStrand.length` outright: this strand may itself contain a bridge
      // cell's second pass, in which case fewer cells are actually *unique*.
      expect(game.state.path.visited.size).toBe(new Set(completedFirstStrand).size);
    });

    test('the annotation auditor rejects overlapping strands, a quota mismatch, and a final strand off the diamond', () => {
      const { Generator, Annotate } = loadRuntime();

      function baseStrandPuzzle() {
        // Route [0,4,5,1,2,6,7,3] actually ends at cell 3, so `end` must match that.
        const puzzle = makePuzzle(4, 2, [], 0, 3);
        puzzle.solution = [0, 4, 5, 1, 2, 6, 7, 3];
        puzzle.route = [0, 4, 5, 1, 2, 6, 7, 3];
        puzzle.mechanics = ['strands'];
        puzzle.annotations = Annotate.emptyAnnotations();
        return puzzle;
      }

      const good = baseStrandPuzzle();
      good.annotations.strands = [
        { index: 0, start: 0, quota: 4, colour: 0 },
        { index: 1, start: 2, quota: 4, colour: 1 }
      ];
      good.annotationIndex = Annotate.buildIndex(good);
      expect(Generator.validate(good)).toEqual({ ok: true, reason: '' });

      const overlapping = baseStrandPuzzle();
      overlapping.annotations.strands = [
        { index: 0, start: 0, quota: 5, colour: 0 },
        { index: 1, start: 2, quota: 4, colour: 1 }
      ];
      overlapping.annotationIndex = Annotate.buildIndex(overlapping);
      expect(Generator.validate(overlapping).reason).toMatch(/does not begin at its start cell|quotas do not sum/);

      const mismatched = baseStrandPuzzle();
      mismatched.annotations.strands = [
        { index: 0, start: 0, quota: 3, colour: 0 },
        { index: 1, start: 1, quota: 4, colour: 1 }
      ];
      mismatched.annotationIndex = Annotate.buildIndex(mismatched);
      expect(Generator.validate(mismatched).reason).toMatch(/quotas do not sum/);

      const wrongEnd = baseStrandPuzzle();
      wrongEnd.route = [0, 4, 5, 1, 2, 6, 3, 7];
      wrongEnd.end = 3;
      wrongEnd.annotations.strands = [
        { index: 0, start: 0, quota: 4, colour: 0 },
        { index: 1, start: 2, quota: 4, colour: 1 }
      ];
      wrongEnd.annotationIndex = Annotate.buildIndex(wrongEnd);
      expect(Generator.validate(wrongEnd).reason).toMatch(/final strand does not end/);
    });

    test('the trail behaves exactly as a single strand does when there are no strands at all', () => {
      const { Path } = loadRuntime();
      const puzzle = makePuzzle(3, 3, [4], 0, 8);
      const trail = Path.create(puzzle);

      expect(Path.strandQuota(puzzle, trail)).toBe(0);
      expect(Path.strandFilled(puzzle, trail)).toBe(false);
      expect(Path.hasNextStrand(puzzle, trail)).toBe(false);
      expect(Path.advanceStrand(puzzle, trail)).toBe(false);
    });
  });

  describe('one cell never carries two conflicting marks', () => {
    test('waypoints, risk runes, one-ways, the bridge cell and every strand start never land on the same cell', () => {
      const { Generator } = loadRuntime();

      for (let level = 1; level <= 200; level += 3) {
        const puzzle = Generator.generate(level, level * 617 + 9);
        const claimed = []
          .concat(puzzle.annotations.waypoints.map(entry => entry.cell))
          .concat(puzzle.annotations.risk.map(entry => entry.cell))
          .concat(puzzle.annotations.oneWays.map(entry => entry.cell))
          .concat(puzzle.annotations.bridges.map(entry => entry.cell))
          .concat(puzzle.annotations.strands.map(entry => entry.start));

        expect(new Set(claimed).size).toBe(claimed.length);
      }
    });
  });

  describe('the annotation auditor', () => {
    function annotated(Annotate) {
      const puzzle = makePuzzle(4, 1, [], 0, 3);
      puzzle.solution = [0, 1, 2, 3];
      puzzle.route = [0, 1, 2, 3];
      puzzle.mechanics = ['waypoints'];
      puzzle.annotations = Annotate.emptyAnnotations();
      puzzle.annotations.waypoints = [{ cell: 1, order: 1 }, { cell: 2, order: 2 }];
      puzzle.annotationIndex = Annotate.buildIndex(puzzle);
      return puzzle;
    }

    test('accepts a well-formed annotated board', () => {
      const { Generator, Annotate } = loadRuntime();
      expect(Generator.validate(annotated(Annotate))).toEqual({ ok: true, reason: '' });
    });

    test('rejects a misnumbered waypoint', () => {
      const { Generator, Annotate } = loadRuntime();
      const puzzle = annotated(Annotate);
      puzzle.annotations.waypoints[1].order = 5;
      expect(Generator.validate(puzzle).ok).toBe(false);
    });

    test('rejects waypoint numbers that disagree with route order', () => {
      const { Generator, Annotate } = loadRuntime();
      const puzzle = annotated(Annotate);
      puzzle.annotations.waypoints = [{ cell: 2, order: 1 }, { cell: 1, order: 2 }];
      const check = Generator.validate(puzzle);
      expect(check.ok).toBe(false);
      expect(check.reason).toMatch(/route order/);
    });

    test('rejects a waypoint on an endpoint or off the route', () => {
      const { Generator, Annotate } = loadRuntime();

      const onEnd = annotated(Annotate);
      onEnd.annotations.waypoints = [{ cell: 3, order: 1 }];
      expect(Generator.validate(onEnd).reason).toMatch(/endpoint/);

      const offRoute = annotated(Annotate);
      offRoute.annotations.waypoints = [{ cell: 99, order: 1 }];
      expect(Generator.validate(offRoute).ok).toBe(false);
    });

    test('rejects a route that misses a cell or steps non-orthogonally', () => {
      const { Generator, Annotate } = loadRuntime();

      const short = annotated(Annotate);
      short.route = [0, 1, 2];
      expect(Generator.validate(short).reason).toMatch(/cover every active cell/);

      const jump = annotated(Annotate);
      jump.route = [0, 2, 1, 3];
      expect(Generator.validate(jump).reason).toMatch(/orthogonal/);
    });

    test('rejects a pass count that does not match the bridge it claims', () => {
      const { Generator, Annotate } = loadRuntime();

      const doubled = annotated(Annotate);
      doubled.route = [0, 1, 2, 1, 3];
      // No bridge declared, so cell 1 is used once too often.
      expect(Generator.validate(doubled).reason).toMatch(/times where/);

      const declared = annotated(Annotate);
      declared.annotations.bridges = [{ cell: 1, passes: 2, spur: 0 }];
      declared.annotationIndex = Annotate.buildIndex(declared);
      // Declared as a bridge but the route never takes the second pass.
      expect(Generator.validate(declared).reason).toMatch(/times where/);
    });

    test('rejects strand quotas that do not sum to the route', () => {
      const { Generator, Annotate } = loadRuntime();
      const puzzle = annotated(Annotate);
      puzzle.annotations.strands = [
        { index: 0, start: 0, quota: 2, colour: 0 },
        { index: 1, start: 2, quota: 5, colour: 1 }
      ];
      puzzle.annotationIndex = Annotate.buildIndex(puzzle);
      expect(Generator.validate(puzzle).reason).toMatch(/quotas do not sum/);
    });

    test('rejects a one-way that records the wrong entry side', () => {
      const { Generator, Annotate } = loadRuntime();

      const wrong = annotated(Annotate);
      wrong.annotations.oneWays = [{ cell: 2, from: 3 }];
      wrong.annotationIndex = Annotate.buildIndex(wrong);
      // The route enters cell 2 from cell 1, not from cell 3.
      expect(Generator.validate(wrong).reason).toMatch(/wrong entry cell/);

      const onStart = annotated(Annotate);
      onStart.annotations.oneWays = [{ cell: 0, from: 1 }];
      onStart.annotationIndex = Annotate.buildIndex(onStart);
      expect(Generator.validate(onStart).reason).toMatch(/start cell/);
    });

    test('a board whose annotations fail the audit falls back to a plain board', () => {
      const { Generator, Annotate } = loadRuntime();
      const original = Annotate.apply;

      // A deliberately broken pass: claims a waypoint on a cell that is not on the route.
      Annotate.apply = puzzle => {
        Annotate.applyNone(puzzle);
        puzzle.mechanics = ['waypoints'];
        puzzle.annotations.waypoints = [{ cell: -5, order: 1 }];
        puzzle.annotationIndex = Annotate.buildIndex(puzzle);
        return puzzle;
      };

      const puzzle = Generator.generate(20, 555, { mechanics: ['waypoints'] });
      expect(Generator.validate(puzzle).ok).toBe(true);
      expect(puzzle.mechanics).toEqual([]);
      expect(puzzle.annotations.waypoints).toEqual([]);

      Annotate.apply = original;
    });
  });

  describe('the generalized trail on a plain board', () => {
    test('behaves exactly as the single-strand trail always did', () => {
      const { Path } = loadRuntime();
      const puzzle = makePuzzle(3, 3, [4], 0, 8);
      const trail = Path.create(puzzle);

      expect(trail.cells).toEqual([0]);
      expect(trail.visited.size).toBe(1);
      expect(trail.strands).toEqual([]);
      expect(trail.strand).toBe(0);
      expect(trail.passes.size).toBe(0);
      expect(Path.covered(trail)).toBe(1);

      expect(Path.canExtend(puzzle, trail, 4)).toBe(false);
      expect(Path.canExtend(puzzle, trail, 2)).toBe(false);
      expect(Path.canExtend(puzzle, trail, -1)).toBe(false);
      expect(Path.canExtend(puzzle, trail, 9)).toBe(false);
      expect(Path.canExtend(puzzle, trail, 1)).toBe(true);

      Path.extend(puzzle, trail, 1);
      expect(Path.canExtend(puzzle, trail, 0)).toBe(false);
      expect(Path.covered(trail)).toBe(2);

      expect(Path.canRetract(trail)).toBe(true);
      Path.retract(trail);
      expect(trail.cells).toEqual([0]);
      expect(Path.canRetract(trail)).toBe(false);
      expect(Path.retract(trail)).toBe(false);
    });

    test('rewinding never leaves the lit set out of step with the trail', () => {
      const { Path } = loadRuntime();
      const puzzle = makePuzzle(4, 1, [], 0, 3);
      const trail = Path.create(puzzle);

      Path.extend(puzzle, trail, 1);
      Path.extend(puzzle, trail, 2);
      Path.extend(puzzle, trail, 3);
      expect(trail.visited.size).toBe(4);

      Path.truncateTo(trail, 1);
      expect(trail.cells).toEqual([0, 1]);
      expect(Array.from(trail.visited).sort()).toEqual([0, 1]);
      expect(trail.passes.size).toBe(0);

      // Truncating to the head, or to a cell no longer on the trail, is a no-op.
      expect(Path.truncateTo(trail, 1)).toBe(false);
      expect(Path.truncateTo(trail, 3)).toBe(false);
      expect(trail.cells).toEqual([0, 1]);
    });

    test('a completed board is only complete on the end rune with everything lit', () => {
      const { Path } = loadRuntime();
      const puzzle = makePuzzle(4, 1, [], 0, 3);
      const trail = Path.create(puzzle);

      Path.extend(puzzle, trail, 1);
      Path.extend(puzzle, trail, 2);
      expect(Path.isComplete(puzzle, trail)).toBe(false);
      Path.extend(puzzle, trail, 3);
      expect(Path.isComplete(puzzle, trail)).toBe(true);
    });

    test('the revision counter moves on every mutation and only on mutations', () => {
      const { Path } = loadRuntime();
      const puzzle = makePuzzle(4, 1, [], 0, 3);
      const trail = Path.create(puzzle);

      const start = trail.revision;
      expect(Path.canExtend(puzzle, trail, 1)).toBe(true);
      expect(trail.revision).toBe(start);

      Path.extend(puzzle, trail, 1);
      expect(trail.revision).toBeGreaterThan(start);

      const afterExtend = trail.revision;
      expect(Path.extend(puzzle, trail, 3)).toBe(false);
      expect(trail.revision).toBe(afterExtend);

      Path.retract(trail);
      expect(trail.revision).toBeGreaterThan(afterExtend);
    });
  });

  describe('introducing a new rule', () => {
    test('a mechanic announces itself once and the save remembers it', () => {
      const { game, doc } = loadPlayableGame(1);
      const toast = doc.getElementById('toast');

      // Risk unlocks before waypoints (level 8 vs 14) and a board can carry both, in which
      // case risk - earlier in mechanic order - is the one still unseen and gets announced.
      // Marking it seen up front isolates the waypoints introduction this test is about.
      game.state.seenMechanics.push('risk');

      // Find a level whose board actually carries waypoints.
      let announced = '';
      for (let level = 14; level < 40 && !announced; level += 1) {
        game.loadLevel(level);
        if ((game.state.puzzle.mechanics || []).indexOf('waypoints') >= 0) announced = toast.textContent;
      }

      expect(announced).toMatch(/numbered runes/);
      expect(game.state.seenMechanics).toContain('waypoints');

      // Loading another waypoint board must not announce it a second time.
      toast.textContent = '';
      for (let level = 14; level < 40; level += 1) {
        game.loadLevel(level);
        if ((game.state.puzzle.mechanics || []).indexOf('waypoints') >= 0) break;
      }
      expect(toast.textContent).toBe('');
    });

    test('what has been seen survives a reload', () => {
      const { game, Lightpath } = loadPlayableGame(1);
      game.state.seenMechanics.push('waypoints');
      Lightpath.State.save(game.state);

      expect(loadRuntime().State.create().seenMechanics).toContain('waypoints');
    });
  });

  describe('rendering the new marks', () => {
    test('draws a waypoint board without throwing, in both cached and direct modes', () => {
      const { Lightpath, game } = loadPlayableGame(1);
      let found = false;
      for (let level = 14; level < 40 && !found; level += 1) {
        game.loadLevel(level);
        found = (game.state.puzzle.mechanics || []).indexOf('waypoints') >= 0;
      }
      expect(found).toBe(true);

      [true, false].forEach(cache => {
        Lightpath.CONFIG.render.cacheBoardLayer = cache;
        Lightpath.Render.invalidate();
        expect(() => Lightpath.Render.draw(game.canvas, game.state, 100)).not.toThrow();
      });
      Lightpath.CONFIG.render.cacheBoardLayer = true;
    });

    test('draws a bridge board mid-crossing without throwing, in both cached and direct modes', () => {
      const { Lightpath, game } = loadPlayableGame(1);
      let found = false;
      for (let level = 30; level < 90 && !found; level += 1) {
        game.loadLevel(level);
        found = (game.state.puzzle.mechanics || []).indexOf('bridge') >= 0;
      }
      expect(found).toBe(true);

      // Walk to just after the bridge cell's second pass, so the trail's perpendicular
      // offset for a repeated cell actually gets exercised.
      const puzzle = game.state.puzzle;
      const bridge = puzzle.annotations.bridges[0];
      const second = puzzle.route.indexOf(bridge.cell, puzzle.route.indexOf(bridge.cell) + 1);
      for (let i = 1; i <= second; i += 1) game.tryExtend(puzzle.route[i]);
      expect(game.state.path.passes.get(bridge.cell)).toBe(2);

      [true, false].forEach(cache => {
        Lightpath.CONFIG.render.cacheBoardLayer = cache;
        Lightpath.Render.invalidate();
        expect(() => Lightpath.Render.draw(game.canvas, game.state, 100)).not.toThrow();
      });
      Lightpath.CONFIG.render.cacheBoardLayer = true;
    });

    test('every pip layout up to nine is defined and has that many pips', () => {
      const { CONFIG } = loadRuntime();
      expect(CONFIG.waypointPips).toHaveLength(9);
      CONFIG.waypointPips.forEach((layout, index) => {
        expect(layout).toHaveLength(index + 1);
        layout.forEach(pip => {
          expect(pip[0]).toBeGreaterThan(0);
          expect(pip[0]).toBeLessThan(1);
          expect(pip[1]).toBeGreaterThan(0);
          expect(pip[1]).toBeLessThan(1);
        });
      });
    });
  });
});
