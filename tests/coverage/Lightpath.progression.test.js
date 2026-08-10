const fs = require('fs');
const path = require('path');
const { createBrowserContext, loadBrowserScript } = require('../helpers/browserScriptHarness');

const root = path.resolve(__dirname, '../..');
const gamePath = path.join(root, 'games/lightpath/index.html');

const LEGACY_KEY = 'lightpath:save:v1';
const SAVE_KEY = 'lightpath:save:v2';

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

function loadRuntime(extraScripts = [], overrides = undefined) {
  const context = createBrowserContext(overrides);
  runtimeScripts.concat(extraScripts).forEach(file => loadBrowserScript(context, file, []));
  return context.window.Lightpath;
}

// A real game instance driven through the real markup, matching the static suite so a
// renamed element id fails here too.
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

// Replay the whole generated solution, which lands on the end rune as the final step.
function solveLevel(game) {
  const solution = game.state.puzzle.solution;
  for (let i = 1; i < solution.length; i += 1) game.tryExtend(solution[i]);
}

// Shortest orthogonal walk between two active cells, ignoring the puzzle's own intended
// route entirely. Whether some *earlier* cell in `puzzle.solution` happens to sit next to the
// end rune is a fact about that board's geometry, not about the rule under test - on some
// boards the only such coincidence is the true final step, which would make "walk the
// solution and break at the first adjacency" quietly complete the puzzle instead of failing
// it. The shortest path has no such ambiguity: for any board bigger than a handful of cells it
// is far shorter than a full Hamiltonian cover, so arriving via it always leaves runes dark.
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

// Walk the shortest path from the start rune to the end rune and touch it - guaranteed to
// leave runes dark on any board where that shortest path is not itself a full cover.
function failLevel(game) {
  const puzzle = game.state.puzzle;
  const shortest = shortestPathTo(puzzle, puzzle.start, puzzle.end);
  if (!shortest || shortest.length >= puzzle.activeCount) return false;

  for (let i = 1; i < shortest.length; i += 1) game.tryExtend(shortest[i]);
  return true;
}

// Like the static suite's fake canvas, but with drawImage, so the cached board layer is
// exercised rather than silently falling back to the direct per-cell loop.
function createCachingCanvas(width = 720) {
  const calls = { quadraticCurveTo: 0, stroke: 0, drawImage: 0, setTransform: 0, clearRect: 0 };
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
    drawImage: tally('drawImage'),
    save: noop,
    restore: noop,
    fillRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: tally('quadraticCurveTo'),
    arc: noop,
    fill: noop,
    stroke: tally('stroke')
  };

  return {
    width,
    height: width,
    calls,
    getContext() {
      return context;
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width, height: width, right: width, bottom: width };
    }
  };
}

function scoreContext(overrides) {
  return Object.assign(
    {
      level: 5,
      mode: 'endless',
      tier: 'standard',
      outcome: 'solved',
      moves: 24,
      steps: 24,
      undos: 0,
      elapsedMs: 30000,
      combo: 0,
      tierMultiplier: 1,
      at: 0
    },
    overrides
  );
}

describe('Lightpath progression, scoring and stats', () => {
  beforeEach(() => {
    global.localStorage.clear();
  });

  describe('save v2', () => {
    test('migrates a v1 payload without losing ladder position or the old key', () => {
      global.localStorage.setItem(
        LEGACY_KEY,
        JSON.stringify({ seedBase: 987654, level: 23, bestLevel: 22, solvedCount: 40, nonce: 5 })
      );

      const { State } = loadRuntime();
      const state = State.create();

      expect(state.level).toBe(23);
      expect(state.bestLevel).toBe(22);
      expect(state.solvedCount).toBe(40);
      expect(state.nonce).toBe(5);
      expect(state.seedBase).toBe(987654);
      // Everything the v1 schema never had starts at its default.
      expect(state.tier).toBe('standard');
      expect(state.mode).toBe('endless');
      expect(state.combo).toBe(0);
      expect(state.stats.solves).toBe(0);

      // Migration must not consume the legacy payload: an older build has to still find it.
      State.save(state);
      expect(global.localStorage.getItem(LEGACY_KEY)).toBeTruthy();
      expect(JSON.parse(global.localStorage.getItem(SAVE_KEY)).version).toBe(2);
    });

    test('the board a save produces is unchanged by the migration', () => {
      const legacy = { seedBase: 555111, level: 12, bestLevel: 11, solvedCount: 11, nonce: 2 };
      global.localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy));

      const { State, Generator } = loadRuntime();
      const migrated = State.create();

      // seedFor is pure over the flat progress fields, so the v1 numbers must still derive
      // the identical seed - and therefore the identical board.
      expect(State.seedFor(migrated, 12)).toBe(State.seedFor(legacy, 12));
      const fromMigrated = Generator.generate(12, State.seedFor(migrated, 12));
      const fromLegacy = Generator.generate(12, State.seedFor(legacy, 12));
      expect(fromMigrated.blocked).toEqual(fromLegacy.blocked);
      expect(fromMigrated.solution).toEqual(fromLegacy.solution);
    });

    test('rejects a payload from a newer build instead of half-reading it', () => {
      global.localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ version: 99, progress: { seedBase: 1, level: 60, bestLevel: 59 } })
      );

      const state = loadRuntime().State.create();
      expect(state.level).toBe(1);
      expect(state.bestLevel).toBe(0);
    });

    test('re-validates every stored field and whitelists mode and tier', () => {
      global.localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          version: 2,
          progress: { seedBase: -4, level: 'nine', bestLevel: 3.7, solvedCount: null, nonce: -2, seenMechanics: ['waypoints', 7, 'waypoints'] },
          settings: { tier: 'impossible', mode: 'sandbox' },
          meta: { combo: -1, comboBest: 'x', totalScore: 1200, bestScore: 300, undoCarry: 2 },
          modes: { endless: { bestLevel: 14, bestScore: -5 }, nonsense: { bestLevel: 900 } },
          stats: { totalPlayMs: -10, solves: 4, fails: 'two', byTier: {}, byGrid: {}, byMechanic: {}, recent: 'nope' }
        })
      );

      const state = loadRuntime().State.create();

      expect(state.seedBase).toBeGreaterThan(0);
      expect(state.level).toBe(1);
      expect(state.bestLevel).toBe(3);
      expect(state.solvedCount).toBe(0);
      expect(state.nonce).toBe(0);
      expect(state.seenMechanics).toEqual(['waypoints']);
      expect(state.tier).toBe('standard');
      expect(state.mode).toBe('endless');
      expect(state.combo).toBe(0);
      expect(state.comboBest).toBe(0);
      expect(state.totalScore).toBe(1200);
      expect(state.modes.endless.bestLevel).toBe(14);
      expect(state.modes.endless.bestScore).toBe(0);
      expect(state.modes.nonsense).toBeUndefined();
      expect(state.stats.fails).toBe(0);
      expect(state.stats.recent).toEqual([]);
    });

    test('the recent list is capped on write and on read', () => {
      const { Stats, Save, CONFIG } = loadRuntime();
      const stats = Stats.create();
      const puzzle = { cols: 5, rows: 5, mechanics: [] };

      for (let i = 0; i < 50; i += 1) {
        Stats.record(stats, { level: i + 1, mode: 'endless', tier: 'standard', cells: 20, moves: 20, elapsedMs: 1000, total: 100, outcome: 'solved', at: i }, puzzle);
      }
      expect(stats.recent.length).toBe(CONFIG.stats.recentLimit);
      // Newest first, so the cap drops the oldest rounds rather than the newest.
      expect(stats.recent[0].level).toBe(50);

      const overlong = { version: 2, stats: { recent: stats.recent.concat(stats.recent) } };
      expect(Save.normalize(overlong).stats.recent.length).toBe(CONFIG.stats.recentLimit);
    });

    test('clearing progress wipes the live key and every derived total', () => {
      const { State } = loadRuntime();
      const state = State.create();
      state.level = 30;
      state.totalScore = 5000;
      state.comboBest = 9;
      state.stats.solves = 25;
      State.save(state);

      State.resetProgress(state);

      expect(state.level).toBe(1);
      expect(state.totalScore).toBe(0);
      expect(state.comboBest).toBe(0);
      expect(state.stats.solves).toBe(0);
      expect(state.modes.endless.bestScore).toBe(0);
      expect(global.localStorage.getItem(SAVE_KEY)).toBeNull();
    });
  });

  describe('scoring', () => {
    test('is deterministic for a given board, route and context', () => {
      const { Generator, Score } = loadRuntime();
      const puzzle = Generator.generate(9, 24680);

      const first = Score.forRound(puzzle, null, scoreContext());
      const second = Score.forRound(puzzle, null, scoreContext());
      expect(first).toEqual(second);
      expect(first.total).toBeGreaterThan(0);
    });

    test('a lost round scores nothing at all', () => {
      const { Generator, Score } = loadRuntime();
      const puzzle = Generator.generate(9, 24680);

      const record = Score.forRound(puzzle, null, scoreContext({ outcome: 'failed' }));
      expect(record.total).toBe(0);
      expect(record.base).toBe(0);
      expect(record.outcome).toBe('failed');
    });

    test('retracing costs points and only a clean solve earns the bonus', () => {
      const { Generator, Score, CONFIG } = loadRuntime();
      const puzzle = Generator.generate(9, 24680);
      const par = Score.parSteps(puzzle);

      const clean = Score.forRound(puzzle, null, scoreContext({ steps: par, undos: 0 }));
      const messy = Score.forRound(puzzle, null, scoreContext({ steps: par + 10, undos: 4 }));

      expect(clean.efficiency).toBe(CONFIG.scoring.efficiency.perfectBonus);
      expect(messy.efficiency).toBe(10 * CONFIG.scoring.efficiency.perExtraStep);
      expect(messy.total).toBeLessThan(clean.total);
    });

    test('the efficiency penalty has a floor so a messy solve is still worth finishing', () => {
      const { Generator, Score, CONFIG } = loadRuntime();
      const puzzle = Generator.generate(9, 24680);

      const disastrous = Score.forRound(puzzle, null, scoreContext({ steps: 100000, undos: 500 }));
      expect(disastrous.efficiency).toBe(CONFIG.scoring.efficiency.minPoints);
      expect(disastrous.total).toBeGreaterThanOrEqual(CONFIG.scoring.minTotal);
    });

    test('speed pays only inside par and never goes negative', () => {
      const { Generator, Score, CONFIG } = loadRuntime();
      const puzzle = Generator.generate(9, 24680);
      const par = CONFIG.scoring.speed.parMsPerCell * puzzle.activeCount;

      expect(Score.forRound(puzzle, null, scoreContext({ elapsedMs: 1 })).speed).toBeGreaterThan(0);
      expect(Score.forRound(puzzle, null, scoreContext({ elapsedMs: par })).speed).toBe(0);
      expect(Score.forRound(puzzle, null, scoreContext({ elapsedMs: par * 4 })).speed).toBe(0);
    });

    test('the combo multiplier grows a step at a time and then caps', () => {
      const { Score, CONFIG } = loadRuntime();
      const rules = CONFIG.scoring.combo;

      expect(Score.comboMultiplier(0)).toBe(1);
      expect(Score.comboMultiplier(1)).toBeCloseTo(1 + rules.step);
      expect(Score.comboMultiplier(5)).toBeCloseTo(1 + 5 * rules.step);
      expect(Score.comboMultiplier(1000)).toBe(rules.max);
      expect(Score.comboMultiplier(-4)).toBe(1);
    });

    test('a tier multiplier scales the whole round', () => {
      const { Generator, Score } = loadRuntime();
      const puzzle = Generator.generate(9, 24680);

      const plain = Score.forRound(puzzle, null, scoreContext());
      const harsh = Score.forRound(puzzle, null, scoreContext({ tierMultiplier: 1.2 }));
      expect(harsh.total).toBeGreaterThan(plain.total);
    });

    test('boards with no annotations contribute no risk or mechanic points', () => {
      const { Generator, Score } = loadRuntime();
      const puzzle = Generator.generate(9, 24680);

      const record = Score.forRound(puzzle, null, scoreContext());
      expect(record.riskBonus).toBe(0);
      expect(record.riskPenalty).toBe(0);
      expect(record.mechanicBonus).toBe(0);
    });
  });

  describe('stats', () => {
    test('aggregates by tier, grid and mechanic', () => {
      const { Stats } = loadRuntime();
      const stats = Stats.create();
      const puzzle = { cols: 9, rows: 9, mechanics: ['waypoints'] };

      Stats.record(stats, { level: 20, mode: 'endless', tier: 'standard', cells: 70, moves: 80, elapsedMs: 40000, total: 900, outcome: 'solved', at: 1 }, puzzle);
      Stats.record(stats, { level: 21, mode: 'endless', tier: 'standard', cells: 70, moves: 90, elapsedMs: 50000, total: 0, outcome: 'failed', at: 2 }, puzzle);

      expect(stats.solves).toBe(1);
      expect(stats.fails).toBe(1);
      expect(stats.byTier.standard.moves).toBe(170);
      expect(stats.byTier.standard.cells).toBe(140);
      // No `par` on these hand-built records, so it falls back to cells - 1 per round.
      expect(stats.byTier.standard.par).toBe(138);
      expect(stats.byTier.standard.bestScore).toBe(900);
      expect(stats.byGrid['9x9']).toBe(2);
      expect(stats.byMechanic.waypoints).toEqual({ solves: 1, fails: 1 });
    });

    test('summarises solve rate, par ratio and favourite grid', () => {
      const { Stats } = loadRuntime();
      const stats = Stats.create();

      Stats.record(stats, { level: 1, mode: 'endless', tier: 'standard', cells: 16, par: 15, moves: 15, elapsedMs: 5000, total: 300, outcome: 'solved', at: 0 }, { cols: 4, rows: 4, mechanics: [] });
      Stats.record(stats, { level: 2, mode: 'endless', tier: 'standard', cells: 16, par: 15, moves: 25, elapsedMs: 6000, total: 200, outcome: 'solved', at: 0 }, { cols: 4, rows: 4, mechanics: [] });
      Stats.record(stats, { level: 8, mode: 'endless', tier: 'gentle', cells: 25, par: 24, moves: 30, elapsedMs: 9000, total: 0, outcome: 'failed', at: 0 }, { cols: 5, rows: 5, mechanics: [] });

      const summary = Stats.summary(stats, { bestScore: 300, totalScore: 500, comboBest: 2, bestLevel: 2 });
      expect(summary.rounds).toBe(3);
      expect(summary.solveRate).toBeCloseTo(2 / 3);
      expect(summary.favouriteGrid).toBe('4x4');
      expect(summary.bestScore).toBe(300);

      const standard = summary.byTier.find(entry => entry.tier === 'standard');
      expect(standard.solveRate).toBe(1);
      expect(standard.avgMoves).toBe(20);
      // 40 moves against a combined par of 30: a third more than the boards needed. A clean
      // run would read as exactly 1.0.
      expect(standard.parRatio).toBeCloseTo(40 / 30);

      const harsh = summary.byTier.find(entry => entry.tier === 'harsh');
      expect(harsh.rounds).toBe(0);
      expect(harsh.solveRate).toBe(0);
    });

    // The whole point of reporting against par rather than against a cell count: a solve that
    // never retraced has to read as exactly 1.0, or the number is not interpretable.
    test('a clean solve reads as exactly par', () => {
      const { game, Lightpath } = loadPlayableGame(8);
      const solution = game.state.puzzle.solution;
      for (let i = 1; i < solution.length; i += 1) game.tryExtend(solution[i]);

      expect(game.state.undos).toBe(0);
      expect(game.state.lastRound.moves).toBe(game.state.lastRound.par);

      const summary = Lightpath.Stats.summary(game.state.stats, game.state);
      const standard = summary.byTier.find(entry => entry.tier === 'standard');
      expect(standard.parRatio).toBe(1);
    });

    test('summarises an empty stats blob without throwing', () => {
      const { Stats } = loadRuntime();
      const summary = Stats.summary(Stats.create(), null);

      expect(summary.rounds).toBe(0);
      expect(summary.solveRate).toBe(0);
      expect(summary.favouriteGrid).toBe('');
      expect(summary.recent).toEqual([]);
      expect(summary.byTier).toHaveLength(3);
    });

    test('formats durations as mm:ss below an hour and h:mm:ss above it', () => {
      const { Stats } = loadRuntime();
      expect(Stats.formatDuration(0)).toBe('0:00');
      expect(Stats.formatDuration(9000)).toBe('0:09');
      expect(Stats.formatDuration(605000)).toBe('10:05');
      expect(Stats.formatDuration(3661000)).toBe('1:01:01');
      expect(Stats.formatDuration(-500)).toBe('0:00');
    });

    test('ignores non-positive play time deltas', () => {
      const { Stats } = loadRuntime();
      const stats = Stats.create();

      Stats.addPlayTime(stats, 1200);
      Stats.addPlayTime(stats, -50);
      Stats.addPlayTime(stats, NaN);
      expect(stats.totalPlayMs).toBe(1200);
    });
  });

  describe('combo streaks through real play', () => {
    test('a solve extends the streak and pays the multiplier', () => {
      const { game } = loadPlayableGame(4);

      solveLevel(game);
      expect(game.state.status).toBe('solved');
      expect(game.state.combo).toBe(1);
      expect(game.state.comboBest).toBe(1);
      expect(game.state.lastRound.total).toBeGreaterThan(0);
      expect(game.state.totalScore).toBe(game.state.lastRound.total);

      const firstTotal = game.state.lastRound.total;
      game.nextLevel();
      solveLevel(game);
      expect(game.state.combo).toBe(2);
      expect(game.state.lastRound.multiplier).toBeGreaterThan(1);
      expect(game.state.totalScore).toBe(firstTotal + game.state.lastRound.total);
    });

    test('a lost round breaks the streak and banks no points', () => {
      const { game } = loadPlayableGame(4);

      solveLevel(game);
      game.nextLevel();
      expect(game.state.combo).toBe(1);

      expect(failLevel(game)).toBe(true);
      expect(game.state.status).toBe('failed');
      expect(game.state.combo).toBe(0);
      expect(game.state.comboBest).toBe(1);
      expect(game.state.lastRound.total).toBe(0);
      expect(game.state.stats.fails).toBe(1);
    });

    test('trading the board for a fresh one breaks the streak', () => {
      const { game } = loadPlayableGame(4);

      solveLevel(game);
      game.nextLevel();
      expect(game.state.combo).toBe(1);

      game.rerollLevel();
      expect(game.state.combo).toBe(0);
      expect(game.state.nonce).toBe(1);
    });

    test('resetting the same board is replanning and keeps the streak', () => {
      const { game } = loadPlayableGame(4);

      solveLevel(game);
      game.nextLevel();
      game.tryExtend(game.state.puzzle.solution[1]);
      game.resetLevel();

      expect(game.state.combo).toBe(1);
      expect(game.state.moves).toBe(0);
      expect(game.state.steps).toBe(0);
      expect(game.state.undos).toBe(0);
    });

    test('the streak survives a reload', () => {
      const { game } = loadPlayableGame(4);
      solveLevel(game);
      solveLevel(game);

      const reloaded = loadRuntime().State.create();
      expect(reloaded.combo).toBe(game.state.combo);
      expect(reloaded.totalScore).toBe(game.state.totalScore);
      expect(reloaded.stats.solves).toBe(game.state.stats.solves);
    });
  });

  describe('action counters', () => {
    test('separate forward steps from rewinds', () => {
      const { game } = loadPlayableGame(6);
      const solution = game.state.puzzle.solution;

      game.tryExtend(solution[1]);
      game.tryExtend(solution[2]);
      game.tryExtend(solution[3]);
      expect(game.state.steps).toBe(3);
      expect(game.state.undos).toBe(0);
      expect(game.state.moves).toBe(3);

      game.tryRetract();
      expect(game.state.steps).toBe(3);
      expect(game.state.undos).toBe(1);
      // The HUD counter keeps counting every action, rewinds included.
      expect(game.state.moves).toBe(4);

      // One rewind is one action however many runes it gives back.
      game.truncateTo(solution[1]);
      expect(game.state.undos).toBe(2);
      expect(game.state.path.cells.length).toBe(2);
    });
  });

  describe('the play clock', () => {
    test('advances only while a round is in play', () => {
      const { game } = loadPlayableGame(4);

      const frames = [0, 16, 32, 48];
      frames.forEach(stamp => game.tick(stamp));
      expect(game.state.elapsedMs).toBe(48);

      solveLevel(game);
      const settled = game.state.elapsedMs;
      game.tick(200);
      game.tick(216);
      expect(game.state.elapsedMs).toBe(settled);
    });

    test('discards the huge gap a backgrounded tab produces', () => {
      const { game, Lightpath } = loadPlayableGame(4);
      const limit = Lightpath.CONFIG.persistence.maxFrameDeltaMs;

      game.tick(0);
      game.tick(16);
      game.tick(16 + limit * 30);
      game.tick(16 + limit * 30 + 16);

      expect(game.state.elapsedMs).toBe(32);
    });
  });

  describe('the cached board layer', () => {
    test('blits an unchanged board instead of rebuilding every cell', () => {
      const { Lightpath, game } = loadPlayableGame(10);
      const canvas = createCachingCanvas();
      Lightpath.Render.invalidate();

      Lightpath.Render.draw(canvas, game.state, 0);
      const firstQuadratics = canvas.calls.quadraticCurveTo;
      const firstStrokes = canvas.calls.stroke;
      expect(firstQuadratics).toBe(0);
      expect(canvas.calls.drawImage).toBe(1);
      expect(firstStrokes).toBeGreaterThan(0);

      // A second identical frame still animates the trail and the head, but the board layer
      // is reused rather than redrawn.
      Lightpath.Render.draw(canvas, game.state, 16);
      expect(canvas.calls.drawImage).toBe(2);
      expect(canvas.calls.quadraticCurveTo).toBe(0);
      expect(canvas.calls.stroke).toBeGreaterThan(firstStrokes);

      // One setTransform per frame, cached or not.
      expect(canvas.calls.setTransform).toBe(2);
    });

    test('a move invalidates the layer without any explicit bookkeeping', () => {
      const { Lightpath, game } = loadPlayableGame(10);
      const canvas = createCachingCanvas();
      Lightpath.Render.invalidate();

      Lightpath.Render.draw(canvas, game.state, 0);
      const before = game.state.path.revision;

      game.tryExtend(game.state.puzzle.solution[1]);
      expect(game.state.path.revision).toBeGreaterThan(before);

      Lightpath.Render.draw(canvas, game.state, 16);
      expect(canvas.calls.drawImage).toBe(2);
    });

    test('falls back to the direct per-cell loop when caching is off', () => {
      const { Lightpath, game } = loadPlayableGame(10);
      Lightpath.CONFIG.render.cacheBoardLayer = false;
      Lightpath.Render.invalidate();

      const canvas = createCachingCanvas();
      Lightpath.Render.draw(canvas, game.state, 0);

      expect(canvas.calls.drawImage).toBe(0);
      expect(canvas.calls.quadraticCurveTo).toBeGreaterThan(0);
      expect(canvas.calls.setTransform).toBe(1);

      Lightpath.CONFIG.render.cacheBoardLayer = true;
    });
  });
});
