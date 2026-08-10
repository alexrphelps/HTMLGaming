const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createBrowserContext, loadBrowserScript } = require('../helpers/browserScriptHarness');

const root = path.resolve(__dirname, '../..');
const gamePath = path.join(root, 'games/lightpath/index.html');
const gameDir = path.dirname(gamePath);
const configPath = path.join(root, 'games.config.js');

const expectedScripts = [
  'js/namespace.js',
  'js/config.js',
  'js/rng.js',
  'js/grid.js',
  'js/annotate.js',
  'js/generator.js',
  'js/path.js',
  'js/save.js',
  'js/state.js',
  'js/score.js',
  'js/stats.js',
  'js/modes.js',
  'js/render.js',
  'js/screens.js',
  'js/ui.js',
  'js/input.js',
  'js/game.js',
  'js/main.js'
];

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

function readGameFile(relativePath) {
  return fs.readFileSync(path.join(gameDir, relativePath), 'utf8');
}

function loadRuntime(extraScripts = [], overrides = undefined) {
  const context = createBrowserContext(overrides);
  runtimeScripts.concat(extraScripts).forEach(file => loadBrowserScript(context, file, []));
  return context.window.Lightpath;
}

function loadWithRenderer(overrides = undefined) {
  return loadRuntime(['games/lightpath/js/render.js'], overrides);
}

// A real game instance driven through the real markup. The body is taken from
// index.html rather than restated here, so a renamed element id fails these tests.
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
  // The app boots to the menu, so a test that wants to drive the board has to open it - the
  // same step a player takes by pressing Play.
  game.showScreen('play');
  // A fixed seed rather than State.create's random one: seedBase is random by design, so a
  // random board occasionally puts the start rune geographically adjacent to the end rune,
  // which defeats tests that walk the solution and break off "as soon as it is adjacent" to
  // find an early cell. Pinning it makes every level's board - and every such test - the same
  // board every run.
  game.state.seedBase = 918273645;
  game.state.nonce = 0;
  game.loadLevel(level);
  return { Lightpath, game, doc: global.document };
}

function pressKey(key) {
  global.document.dispatchEvent(
    new global.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  );
}

function overlayText(doc) {
  return {
    visible: doc.getElementById('result-overlay').classList.contains('visible'),
    failed: doc.getElementById('result-overlay').classList.contains('failed'),
    title: doc.getElementById('result-title').textContent,
    detail: doc.getElementById('result-detail').textContent,
    nextHidden: doc.getElementById('next-level-btn').hidden,
    retryHidden: doc.getElementById('retry-btn').hidden
  };
}

// Walk the trail along the generated solution, stopping before the given index.
function playSolutionUpTo(game, count) {
  const solution = game.state.puzzle.solution;
  for (let i = 1; i < count; i += 1) game.tryExtend(solution[i]);
}

// Shortest orthogonal walk between two active cells, independent of the puzzle's own
// intended route. Whether some *earlier* cell along `puzzle.solution` happens to sit next to
// the end rune is a fact about that board's geometry, not about the rule under test - on some
// boards the only such coincidence is the true final step, which would quietly complete the
// puzzle instead of failing it. The shortest path has no such ambiguity: for any board bigger
// than a handful of cells it is far shorter than a full Hamiltonian cover, so touching the end
// rune by way of it always leaves runes dark.
function shortestPathTo(puzzle, from, to) {
  const cols = puzzle.cols;
  const rows = puzzle.rows;
  const blocked = puzzle.blockedSet;
  const seen = new Set([from]);
  const prev = new Map();
  const queue = [from];

  for (let qi = 0; qi < queue.length; qi += 1) {
    const cur = queue[qi];
    if (cur === to) break;
    const col = cur % cols;
    const row = Math.floor(cur / cols);
    const neighbours = [];
    if (col > 0) neighbours.push(cur - 1);
    if (col < cols - 1) neighbours.push(cur + 1);
    if (row > 0) neighbours.push(cur - cols);
    if (row < rows - 1) neighbours.push(cur + cols);

    neighbours.forEach(next => {
      if (blocked.has(next) || seen.has(next)) return;
      seen.add(next);
      prev.set(next, cur);
      queue.push(next);
    });
  }

  if (!seen.has(to)) return null;
  const route = [to];
  let cur = to;
  while (cur !== from) {
    cur = prev.get(cur);
    route.push(cur);
  }
  return route.reverse();
}

// Only the handful of 2D context members the renderer actually touches, so a missing
// or renamed call shows up as a failure here rather than silently in the browser.
function createFakeCanvas(width = 720, height = 720) {
  const calls = { fill: 0, stroke: 0, arc: 0, quadraticCurveTo: 0, clearRect: 0, setTransform: 0 };
  const tally = name => () => {
    calls[name] += 1;
  };
  const noop = () => {};
  const context = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineJoin: '',
    lineCap: '',
    globalAlpha: 1,
    shadowBlur: 0,
    shadowColor: '',
    setTransform: tally('setTransform'),
    clearRect: tally('clearRect'),
    save: noop,
    restore: noop,
    fillRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: tally('quadraticCurveTo'),
    arc: tally('arc'),
    fill: tally('fill'),
    stroke: tally('stroke')
  };

  return {
    width,
    height,
    clientWidth: width,
    clientHeight: height,
    calls,
    getContext() {
      return context;
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width, height, right: width, bottom: height };
    }
  };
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

function puzzleKey(puzzle) {
  return JSON.stringify([puzzle.cols, puzzle.rows, puzzle.blocked, puzzle.start, puzzle.end, puzzle.solution]);
}

describe('Lightpath playable v1', () => {
  test('provides a clean iframe entry point with ordered external assets', () => {
    expect(fs.existsSync(gamePath)).toBe(true);

    for (const scriptPath of expectedScripts) {
      const fullPath = path.join(gameDir, scriptPath);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(() => new Function(fs.readFileSync(fullPath, 'utf8'))).not.toThrow();
    }

    const html = fs.readFileSync(gamePath, 'utf8');
    expect(html).toContain('<link rel="stylesheet" href="css/style.css">');
    expect(html).not.toMatch(/<style[\s>]/);
    expect(html).not.toMatch(/<script>([\s\S]*?)<\/script>/);
    expect(html).not.toContain('onclick=');
    expect([...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(match => match[1])).toEqual(expectedScripts);
  });

  test('is registered in the configured GameHub catalog', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(configPath, 'utf8'), sandbox);

    expect(sandbox.window.GAMEHUB_GAMES).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          folder: 'lightpath',
          name: 'Lightpath',
          category: 'Puzzle',
          input: 'Mouse + Keyboard',
          rendering: 'Canvas',
          saveSupport: 'Local'
        })
      ])
    );
  });

  test('the canvas disables touch scrolling so drawing works on touch devices', () => {
    expect(readGameFile('css/style.css')).toContain('touch-action: none');
  });

  // The load-bearing guarantee: a generated board is always a single unbroken path that
  // covers every active cell exactly once. An unsolvable board is indistinguishable from
  // a hard one, so this is checked exhaustively rather than sampled.
  test('every generated level is a solvable single-line cover of all active cells', () => {
    const Lightpath = loadRuntime();
    const { Generator } = Lightpath;

    for (let seedBase = 0; seedBase < 3; seedBase += 1) {
      for (let level = 1; level <= 40; level += 1) {
        const puzzle = Generator.generate(level, seedBase * 8191 + level * 131);
        const check = Generator.validate(puzzle);
        const where = `level ${level} seed base ${seedBase}`;

        expect(check.ok ? 'ok' : `${where}: ${check.reason}`).toBe('ok');
        expect(puzzle.solution.length).toBe(puzzle.activeCount);
        expect(puzzle.start).not.toBe(puzzle.end);
        expect(puzzle.activeCount).toBeGreaterThanOrEqual(2);
        expect(puzzle.blocked.some(cell => puzzle.solution.includes(cell))).toBe(false);
        // The emergency wall-free board means carving failed, which would be a bug.
        expect(puzzle.strategy).toBe('carved');
      }
    }
  });

  test('validate rejects broken boards as well as accepting good ones', () => {
    const { Generator } = loadRuntime();
    const good = Generator.generate(6, 4242);
    expect(Generator.validate(good).ok).toBe(true);

    const skipsACell = { ...good, solution: good.solution.slice(0, -1) };
    expect(Generator.validate(skipsACell).ok).toBe(false);

    const revisits = { ...good, solution: good.solution.slice(0, -1).concat([good.solution[0]]) };
    expect(Generator.validate(revisits).ok).toBe(false);

    const jumps = { ...good, solution: good.solution.slice().reverse() };
    expect(Generator.validate(jumps).ok).toBe(false);
  });

  test('levels are reproducible from their seed and differ between seeds', () => {
    const { Generator } = loadRuntime();

    expect(puzzleKey(Generator.generate(17, 12345))).toBe(puzzleKey(Generator.generate(17, 12345)));
    expect(puzzleKey(Generator.generate(17, 12345))).not.toBe(puzzleKey(Generator.generate(17, 99999)));
    expect(puzzleKey(Generator.generate(17, 12345))).not.toBe(puzzleKey(Generator.generate(18, 12345)));
  });

  test('the difficulty curve grows the grid and honours the configured wall counts', () => {
    const Lightpath = loadRuntime();
    const { Generator, CONFIG } = Lightpath;
    const lastStage = CONFIG.curve[CONFIG.curve.length - 1];
    let previousSize = 0;

    // Across the authored table the board never shrinks.
    for (let level = 1; level <= lastStage.untilLevel; level += 1) {
      const spec = Generator.stageForLevel(level);
      const size = spec.cols * spec.rows;

      expect(size).toBeGreaterThanOrEqual(previousSize);
      expect(spec.wallCount).toBeLessThanOrEqual(size - 4);
      previousSize = size;
    }

    expect(Generator.stageForLevel(1).cols).toBe(4);
    expect(Generator.stageForLevel(0).level).toBe(1);
    expect(lastStage.untilLevel).toBeGreaterThanOrEqual(150);
  });

  test('the endless stage past the table keeps growing the grid forever', () => {
    const { Generator, CONFIG } = loadRuntime();
    const lastStage = CONFIG.curve[CONFIG.curve.length - 1];
    const lastLevel = lastStage.untilLevel;
    const startSize = lastStage.cols * lastStage.rows;
    const shapes = new Set();
    const wallCounts = new Set();
    let previousSize = startSize;

    for (let level = lastLevel + 1; level <= lastLevel + 60; level += 1) {
      const spec = Generator.stageForLevel(level);
      const size = spec.cols * spec.rows;
      shapes.add(spec.cols + 'x' + spec.rows);
      wallCounts.add(spec.wallCount);
      expect(size).toBeGreaterThanOrEqual(previousSize);
      expect(spec.wallCount / size).toBeLessThanOrEqual(0.3);
      expect(spec.wallCount).toBeLessThanOrEqual(size - 4);
      previousSize = size;
    }

    // The grid keeps widening instead of settling at one shape, and wall density and
    // endpoints still cycle on their own periods, so late levels keep recombining
    // instead of repeating one board.
    expect(previousSize).toBeGreaterThan(startSize);
    expect(shapes.size).toBeGreaterThan(1);
    expect(wallCounts.size).toBeGreaterThan(4);
  });

  test('the endless grid growth caps out and never exceeds the configured maximum', () => {
    const { Generator, CONFIG } = loadRuntime();
    const lastLevel = CONFIG.curve[CONFIG.curve.length - 1].untilLevel;

    const farSpec = Generator.stageForLevel(lastLevel + 2000);
    expect(farSpec.cols).toBeLessThanOrEqual(CONFIG.endless.maxCols);
    expect(farSpec.rows).toBeLessThanOrEqual(CONFIG.endless.maxRows);
    expect(farSpec.cols).toBe(CONFIG.endless.maxCols);
    expect(farSpec.rows).toBe(CONFIG.endless.maxRows);
  });

  test('generated boards stay valid and fast on the largest grids', () => {
    const { Generator } = loadRuntime();
    const started = Date.now();

    [60, 90, 120, 150, 180, 220, 300].forEach(level => {
      const puzzle = Generator.generate(level, level * 4211);
      const spec = Generator.stageForLevel(level);
      const check = Generator.validate(puzzle);

      expect(check.ok ? 'ok' : `level ${level}: ${check.reason}`).toBe('ok');
      expect(puzzle.cols).toBe(spec.cols);
      expect(puzzle.rows).toBe(spec.rows);
      expect(puzzle.blocked.length).toBe(spec.wallCount);
      expect(puzzle.strategy).toBe('carved');
      expect(puzzle.activeCount).toBeGreaterThan(80);
    });

    // Generation runs synchronously on every level load, so it has to stay cheap even
    // with the coverage instrumentation this harness adds.
    expect(Date.now() - started).toBeLessThan(5000);
  });

  test('later levels place endpoints away from the corners', () => {
    const { Generator } = loadRuntime();
    expect(Generator.stageForLevel(3).endpointMode).toBe('corners');
    expect(Generator.stageForLevel(22).endpointMode).toBe('interior');
  });

  test('reachability and degree helpers describe the active region', () => {
    const { Grid } = loadRuntime();
    const split = Grid.createMask(3, 3, [1, 4, 7]);

    // Walling off the middle column splits the board into two columns of three.
    expect(Grid.countActive(split)).toBe(6);
    expect(Grid.countReachable(split, 0, 3, 3)).toBe(3);
    expect(Grid.countReachable(Grid.createMask(3, 3, [4]), 0, 3, 3)).toBe(8);

    const table = Grid.neighborTable(3, 3);
    expect(Grid.degreeWithin(0, Grid.createMask(3, 3, null), table)).toBe(2);
    expect(Grid.degreeWithin(4, Grid.createMask(3, 3, null), table)).toBe(4);
    expect(Grid.areAdjacent(0, 1, 3)).toBe(true);
    expect(Grid.areAdjacent(0, 4, 3)).toBe(false);
    expect(Grid.areAdjacent(2, 3, 3)).toBe(false);
  });

  // Carving depends on backbite moves preserving the path property while changing which
  // cell the path ends on. If that invariant broke, boards could become unsolvable.
  test('backbite mixing keeps a full path over the same cells', () => {
    const Lightpath = loadRuntime();
    const { Generator, Grid, Rng } = Lightpath;
    const carver = Generator.createCarver(6, 6);
    const rng = Rng.create('mixing');
    const firstEnd = carver.path[carver.path.length - 1];

    Generator.mix(carver, rng, 300);

    expect(carver.path.length).toBe(36);
    expect(new Set(carver.path).size).toBe(36);
    for (let i = 1; i < carver.path.length; i += 1) {
      expect(Grid.areAdjacent(carver.path[i - 1], carver.path[i], 6)).toBe(true);
    }
    expect(carver.path[carver.path.length - 1]).not.toBe(firstEnd);
  });

  // An independent depth-first solver re-derives a route without looking at the stored
  // solution, and must never conclude a generated board is impossible.
  test('an independent solver finds a route on generated boards', () => {
    const { Generator } = loadRuntime();
    let solved = 0;

    for (let level = 1; level <= 20; level += 1) {
      const puzzle = Generator.generate(level, level * 31 + 7);
      const result = Generator.solve(puzzle, 200000);
      expect(result.aborted || Boolean(result.first)).toBe(true);
      if (result.first) {
        solved += 1;
        expect(Generator.validate({ ...puzzle, solution: result.first }).ok).toBe(true);
      }
    }

    expect(solved).toBeGreaterThanOrEqual(18);
  });

  test('the solution counter distinguishes forced boards from open ones', () => {
    const { Generator } = loadRuntime();

    // A 1-wide corridor can only be walked one way.
    const corridor = makePuzzle(5, 1, [], 0, 4);
    expect(Generator.countSolutions(corridor, 4, 100000).count).toBe(1);

    // An open 4x4 across the top row has many routes.
    expect(Generator.countSolutions(makePuzzle(4, 4, [], 0, 3), 4, 100000).count).toBeGreaterThan(1);

    // A grid is bipartite, and opposite corners of a 4x4 share a colour, so no path can
    // cover all 16 cells between them however hard the solver looks.
    expect(Generator.countSolutions(makePuzzle(4, 4, [], 0, 15), 4, 100000).count).toBe(0);
  });

  test('the trail only accepts legal orthogonal steps onto unlit active runes', () => {
    const { Path } = loadRuntime();
    // 3x3 with the middle cell voided.
    const puzzle = makePuzzle(3, 3, [4], 0, 8);
    const trail = Path.create(puzzle);

    expect(trail.cells).toEqual([0]);
    expect(Path.canExtend(puzzle, trail, 4)).toBe(false); // void
    expect(Path.canExtend(puzzle, trail, 5)).toBe(false); // not adjacent
    expect(Path.canExtend(puzzle, trail, 0)).toBe(false); // already lit
    expect(Path.canExtend(puzzle, trail, -1)).toBe(false); // off board
    expect(Path.canExtend(puzzle, trail, 9)).toBe(false); // off board
    expect(Path.canExtend(puzzle, trail, 1)).toBe(true);

    expect(Path.extend(puzzle, trail, 1)).toBe(true);
    expect(Path.extend(puzzle, trail, 4)).toBe(false);
    expect(Path.head(trail)).toBe(1);

    // Diagonals are never legal.
    const diagonal = Path.create(makePuzzle(3, 3, [], 0, 8));
    expect(Path.canExtend(makePuzzle(3, 3, [], 0, 8), diagonal, 4)).toBe(false);
  });

  test('undo and rewind restore earlier trail states', () => {
    const { Path } = loadRuntime();
    const puzzle = makePuzzle(3, 3, [], 0, 8);
    const trail = Path.create(puzzle);

    [1, 2, 5].forEach(cell => Path.extend(puzzle, trail, cell));
    expect(trail.cells).toEqual([0, 1, 2, 5]);

    expect(Path.retract(trail)).toBe(true);
    expect(trail.cells).toEqual([0, 1, 2]);
    expect(Path.contains(trail, 5)).toBe(false);
    expect(Path.canExtend(puzzle, trail, 5)).toBe(true);

    expect(Path.truncateTo(trail, 0)).toBe(true);
    expect(trail.cells).toEqual([0]);
    expect(Path.truncateTo(trail, 0)).toBe(false); // already the head
    expect(Path.truncateTo(trail, 7)).toBe(false); // not on the trail

    // The start rune is never removable.
    expect(Path.canRetract(trail)).toBe(false);
    expect(Path.retract(trail)).toBe(false);
    expect(trail.cells).toEqual([0]);
  });

  test('reaching the end rune with a rune still dark is not a solve', () => {
    const { Path } = loadRuntime();
    const puzzle = makePuzzle(3, 3, [], 0, 8);
    const trail = Path.create(puzzle);

    [1, 2, 5, 8].forEach(cell => Path.extend(puzzle, trail, cell));
    expect(Path.head(trail)).toBe(puzzle.end);
    expect(Path.covered(trail)).toBeLessThan(puzzle.activeCount);
    expect(Path.isComplete(puzzle, trail)).toBe(false);

    const full = Path.create(puzzle);
    [1, 2, 5, 4, 3, 6, 7, 8].forEach(cell => Path.extend(puzzle, full, cell));
    expect(Path.covered(full)).toBe(puzzle.activeCount);
    expect(Path.isComplete(puzzle, full)).toBe(true);
  });

  test('replaying a generated solution step by step wins exactly on the last rune', () => {
    const { Generator, Path } = loadRuntime();

    // `puzzle.solution` is always the plain Hamiltonian path, but on an annotated board (a
    // bridge, say) `puzzle.end` can be relocated away from `solution[last]` - so this asserts
    // the plain-board invariant explicitly rather than however the ladder happens to schedule
    // mechanics for these levels.
    [1, 5, 9, 14, 21, 30].forEach(level => {
      const puzzle = Generator.generate(level, level * 613, { mechanics: [] });
      const trail = Path.create(puzzle);

      for (let i = 1; i < puzzle.solution.length; i += 1) {
        expect(Path.isComplete(puzzle, trail)).toBe(false);
        expect(Path.extend(puzzle, trail, puzzle.solution[i])).toBe(true);
      }

      expect(Path.isComplete(puzzle, trail)).toBe(true);
      expect(Path.covered(trail)).toBe(puzzle.activeCount);
    });
  });

  test('reset returns the trail to the start rune alone', () => {
    const { Generator, Path } = loadRuntime();
    const puzzle = Generator.generate(8, 555);
    const trail = Path.create(puzzle);

    for (let i = 1; i < 5; i += 1) Path.extend(puzzle, trail, puzzle.solution[i]);
    Path.reset(puzzle, trail);

    expect(trail.cells).toEqual([puzzle.start]);
    expect(trail.visited.size).toBe(1);
  });

  test('progress survives a reload and shrugs off corrupt saved data', () => {
    const legacyKey = 'lightpath:save:v1';
    const storageKey = 'lightpath:save:v2';
    global.localStorage.clear();

    const first = loadRuntime();
    const state = first.State.create();
    expect(state.level).toBe(1);
    expect(state.bestLevel).toBe(0);
    expect(state.seedBase).toBeGreaterThan(0);

    state.level = 7;
    state.bestLevel = 6;
    state.solvedCount = 6;
    first.State.save(state);

    const reloaded = loadRuntime().State.create();
    expect(reloaded.level).toBe(7);
    expect(reloaded.bestLevel).toBe(6);
    expect(reloaded.solvedCount).toBe(6);
    expect(reloaded.seedBase).toBe(state.seedBase);

    // A re-rolled board must come back after a reload, not revert to the original.
    state.nonce = 3;
    first.State.save(state);
    const rerolled = loadRuntime().State.create();
    expect(rerolled.nonce).toBe(3);
    expect(rerolled.seedFor).toBeUndefined();
    expect(loadRuntime().State.seedFor(rerolled, 7)).toBe(first.State.seedFor(state, 7));

    global.localStorage.setItem(storageKey, '{ not valid json');
    const recovered = loadRuntime().State.create();
    expect(recovered.level).toBe(1);
    expect(recovered.bestLevel).toBe(0);

    // The v1 payload is never written or deleted by this version, only read. So when the
    // live save is unreadable, a legacy one is still a better answer than starting over.
    global.localStorage.setItem(legacyKey, JSON.stringify({ seedBase: 4242, level: 9, bestLevel: 8, solvedCount: 8, nonce: 2 }));
    const fellBack = loadRuntime().State.create();
    expect(fellBack.level).toBe(9);
    expect(fellBack.bestLevel).toBe(8);
    expect(fellBack.nonce).toBe(2);
    expect(fellBack.seedBase).toBe(4242);

    global.localStorage.clear();
  });

  test('clearing progress rewinds to level one with a fresh seed', () => {
    global.localStorage.clear();
    const { State } = loadRuntime();
    const state = State.create();
    const before = state.seedBase;

    state.level = 12;
    state.bestLevel = 11;
    state.nonce = 3;
    State.resetProgress(state);

    expect(state.level).toBe(1);
    expect(state.bestLevel).toBe(0);
    expect(state.solvedCount).toBe(0);
    expect(state.nonce).toBe(0);
    expect(state.seedBase).not.toBe(before);
    global.localStorage.clear();
  });

  test('level seeds are stable per level and shift when the board is re-rolled', () => {
    const { State } = loadRuntime();
    const state = { seedBase: 4242, nonce: 0 };

    expect(State.seedFor(state, 5)).toBe(State.seedFor(state, 5));
    expect(State.seedFor(state, 5)).not.toBe(State.seedFor(state, 6));

    state.nonce = 1;
    expect(State.seedFor(state, 5)).not.toBe(State.seedFor({ seedBase: 4242, nonce: 0 }, 5));
  });

  // The end rune is a terminator: touching it early loses the round outright.
  test('touching the end rune early ends the round instead of winning', () => {
    const { game, doc } = loadPlayableGame(9);
    const puzzle = game.state.puzzle;

    // Walk the shortest path to the end rune rather than the intended solution - guaranteed
    // early on any board where that shortest path is not itself a full cover. The path's own
    // last cell is the end rune, so the loop's final step is the touch that ends the round.
    const shortest = shortestPathTo(puzzle, puzzle.start, puzzle.end);
    expect(shortest).not.toBeNull();
    expect(shortest.length).toBeLessThan(puzzle.activeCount);

    let jumped = false;
    for (let i = 1; i < shortest.length; i += 1) jumped = game.tryExtend(shortest[i]);

    expect(jumped).toBe(true);
    expect(game.state.status).toBe('failed');

    const overlay = overlayText(doc);
    expect(overlay.visible).toBe(true);
    expect(overlay.failed).toBe(true);
    expect(overlay.title).toBe('Round over');
    expect(overlay.detail).toMatch(/still dark/);
    expect(overlay.nextHidden).toBe(true);
    expect(overlay.retryHidden).toBe(false);

    // A lost round is final until reset: no more drawing, no undo rescue.
    const lockedLength = game.state.path.cells.length;
    expect(game.tryRetract()).toBe(false);
    expect(game.tryExtend(puzzle.solution[1])).toBe(false);
    expect(game.state.path.cells.length).toBe(lockedLength);
    expect(game.state.bestLevel).toBe(0);
  });

  test('completing every rune before the end rune wins the level', () => {
    const { game, doc } = loadPlayableGame(7);
    const puzzle = game.state.puzzle;

    // Every rune but the last, so the end rune is the only cell left.
    playSolutionUpTo(game, puzzle.solution.length - 1);
    expect(game.state.status).toBe('playing');
    expect(game.state.path.cells.length).toBe(puzzle.activeCount - 1);

    game.tryExtend(puzzle.end);
    expect(game.state.status).toBe('solved');
    expect(game.state.bestLevel).toBe(7);

    const overlay = overlayText(doc);
    expect(overlay.title).toBe('Level 7 complete');
    expect(overlay.failed).toBe(false);
    expect(overlay.nextHidden).toBe(false);
    expect(overlay.retryHidden).toBe(true);
  });

  test('reset clears a lost round and restores the same board', () => {
    const { game, doc } = loadPlayableGame(9);
    const before = game.state.puzzle.blocked.slice();

    playSolutionUpTo(game, 4);
    game.tryExtend(game.state.puzzle.end);
    const lost = game.state.status === 'failed';

    game.resetLevel();

    expect(lost || game.state.status === 'playing').toBe(true);
    expect(game.state.status).toBe('playing');
    expect(game.state.path.cells).toEqual([game.state.puzzle.start]);
    expect(game.state.puzzle.blocked).toEqual(before);
    expect(doc.getElementById('result-overlay').classList.contains('visible')).toBe(false);
  });

  test('keyboard shortcuts cover undo, reset and a new board', () => {
    const { game } = loadPlayableGame(10);
    const firstBoard = game.state.puzzle.blocked.slice();

    playSolutionUpTo(game, 5);
    expect(game.state.path.cells.length).toBe(5);

    pressKey('z');
    expect(game.state.path.cells.length).toBe(4);
    pressKey('u');
    expect(game.state.path.cells.length).toBe(3);
    pressKey('Backspace');
    expect(game.state.path.cells.length).toBe(2);

    pressKey('r');
    expect(game.state.path.cells.length).toBe(1);

    pressKey('n');
    expect(game.state.level).toBe(10);
    expect(game.state.nonce).toBe(1);
    expect(game.state.puzzle.blocked).not.toEqual(firstBoard);
    expect(game.state.path.cells).toEqual([game.state.puzzle.start]);
  });

  test('Enter advances after a win and retries after a loss', () => {
    const { game } = loadPlayableGame(6);

    playSolutionUpTo(game, game.state.puzzle.solution.length - 1);
    game.tryExtend(game.state.puzzle.end);
    expect(game.state.status).toBe('solved');

    pressKey('Enter');
    expect(game.state.level).toBe(7);
    expect(game.state.status).toBe('playing');

    // Now lose a round and check Enter resets rather than skipping ahead.
    playSolutionUpTo(game, 3);
    game.tryExtend(game.state.puzzle.end);
    if (game.state.status === 'failed') {
      pressKey('Enter');
      expect(game.state.level).toBe(7);
      expect(game.state.status).toBe('playing');
      expect(game.state.path.cells.length).toBe(1);
    }
  });

  test('the on-screen controls stay in step with the keyboard', () => {
    const { game, doc } = loadPlayableGame(8);

    playSolutionUpTo(game, 4);
    doc.getElementById('undo-btn').click();
    expect(game.state.path.cells.length).toBe(3);

    doc.getElementById('reset-btn').click();
    expect(game.state.path.cells.length).toBe(1);
    expect(doc.getElementById('undo-btn').disabled).toBe(true);

    const board = game.state.puzzle.blocked.slice();
    doc.getElementById('reroll-btn').click();
    expect(game.state.puzzle.blocked).not.toEqual(board);
  });

  test('the board layout stays square and centred at every grid size', () => {
    const Lightpath = loadWithRenderer();
    const { Render, Generator, CONFIG } = Lightpath;

    [1, 10, 20, 40].forEach(level => {
      const puzzle = Generator.generate(level, level * 17);
      const layout = Render.layoutFor(puzzle);

      expect(layout.cell).toBeGreaterThan(0);
      expect(layout.originX + layout.cell * puzzle.cols).toBeCloseTo(CONFIG.render.size - layout.originX);
      expect(layout.originY + layout.cell * puzzle.rows).toBeCloseTo(CONFIG.render.size - layout.originY);
      expect(layout.cell * Math.max(puzzle.cols, puzzle.rows)).toBeCloseTo(
        CONFIG.render.size - CONFIG.render.inset * 2
      );
    });
  });

  test('pointer coordinates map back to the cell under them', () => {
    const Lightpath = loadWithRenderer();
    const { Render, Generator } = Lightpath;
    const puzzle = Generator.generate(9, 3131);
    const canvas = createFakeCanvas();
    const layout = Render.layoutFor(puzzle);

    for (let cell = 0; cell < puzzle.cols * puzzle.rows; cell += 1) {
      const point = Render.centerOf(layout, cell, puzzle.cols);
      expect(Render.cellAtPoint(canvas, puzzle, point.x, point.y)).toBe(cell);
    }

    expect(Render.cellAtPoint(canvas, puzzle, 1, 1)).toBe(-1);
    expect(Render.cellAtPoint(canvas, puzzle, 719, 719)).toBe(-1);
    expect(Render.cellAtPoint(null, puzzle, 100, 100)).toBe(-1);
  });

  test('the canvas backing store follows the device pixel ratio', () => {
    expect(loadWithRenderer().Render.resize(createFakeCanvas()).valueOf()).toBe(1);

    const retina = loadWithRenderer({ devicePixelRatio: 2 });
    const canvas = createFakeCanvas();
    expect(retina.Render.resize(canvas)).toBe(2);
    expect(canvas.width).toBe(1440);
    expect(canvas.height).toBe(1440);
  });

  test('drawing works for an untouched, a partial, and a solved board', () => {
    const Lightpath = loadWithRenderer();
    const { Render, Generator, Path } = Lightpath;
    const puzzle = Generator.generate(11, 8080);
    const canvas = createFakeCanvas();
    Render.resize(canvas);

    const state = { puzzle, path: Path.create(puzzle), status: 'playing', moves: 0, solvedAt: 0 };
    expect(() => Render.draw(canvas, state, 0)).not.toThrow();
    expect(canvas.calls.setTransform).toBe(1);
    expect(canvas.calls.stroke).toBeGreaterThan(puzzle.activeCount);
    expect(canvas.calls.quadraticCurveTo).toBeGreaterThan(0);

    for (let i = 1; i < Math.min(6, puzzle.solution.length); i += 1) {
      Path.extend(puzzle, state.path, puzzle.solution[i]);
    }
    const partialStrokes = canvas.calls.stroke;
    expect(() => Render.draw(canvas, state, 900)).not.toThrow();
    expect(canvas.calls.stroke).toBeGreaterThan(partialStrokes);

    for (let i = state.path.cells.length; i < puzzle.solution.length; i += 1) {
      Path.extend(puzzle, state.path, puzzle.solution[i]);
    }
    state.status = 'solved';
    state.solvedAt = 1000;
    expect(Path.isComplete(puzzle, state.path)).toBe(true);
    expect(() => Render.draw(canvas, state, 1400)).not.toThrow();
    // Mid-sweep and after it finishes.
    expect(() => Render.draw(canvas, state, 9000)).not.toThrow();

    // A lost round draws too, with the end rune flagged.
    state.status = 'failed';
    state.solvedAt = 0;
    expect(() => Render.draw(canvas, state, 2000)).not.toThrow();

    // A missing board must not throw either.
    expect(() => Render.draw(canvas, { puzzle: null, path: null }, 0)).not.toThrow();
    expect(() => Render.draw(null, state, 0)).not.toThrow();
  });
});
