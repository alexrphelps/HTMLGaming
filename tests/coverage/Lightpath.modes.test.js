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

function loadRuntime(extraScripts = [], overrides = undefined) {
  const context = createBrowserContext(overrides);
  runtimeScripts.concat(extraScripts).forEach(file => loadBrowserScript(context, file, []));
  return context.window.Lightpath;
}

function loadApp(options = {}) {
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
  if (options.screen) game.showScreen(options.screen);
  else Lightpath.Screens.refresh(global.document, game.state);
  // Pinned rather than State.create's random seed - see the identical note in
  // Lightpath.static.test.js's loadPlayableGame.
  game.state.seedBase = 918273645;
  game.state.nonce = 0;
  game.loadLevel(options.level || 1);
  return { Lightpath, game, doc: global.document };
}

function visibleScreens(doc) {
  return Array.from(doc.querySelectorAll('.screen'))
    .filter(section => section.classList.contains('visible'))
    .map(section => section.id);
}

function pressKey(key) {
  global.document.dispatchEvent(
    new global.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  );
}

function clickIt(element) {
  element.dispatchEvent(new global.window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

describe('Lightpath modes, tiers and screens', () => {
  beforeEach(() => {
    global.localStorage.clear();
  });

  describe('difficulty tiers', () => {
    // The curve is authored against standard, so this is the lock that keeps every existing
    // board and every existing best exactly where it was.
    test('standard is an exact identity transform at every level', () => {
      const { Generator } = loadRuntime();
      for (let level = 1; level <= 260; level += 1) {
        expect(Generator.stageForLevel(level, 'standard')).toEqual(Generator.stageForLevel(level));
      }
    });

    test('an unknown or missing tier resolves to standard rather than to nothing', () => {
      const { Generator } = loadRuntime();
      const reference = Generator.stageForLevel(40);
      expect(Generator.stageForLevel(40, 'nonsense')).toEqual(reference);
      expect(Generator.stageForLevel(40, undefined)).toEqual(reference);
      expect(Generator.stageForLevel(40, null)).toEqual(reference);
    });

    test('gentle never asks for more walls than harsh, and both stay legal', () => {
      const { Generator } = loadRuntime();

      for (let level = 1; level <= 260; level += 5) {
        const gentle = Generator.stageForLevel(level, 'gentle');
        const standard = Generator.stageForLevel(level, 'standard');
        const harsh = Generator.stageForLevel(level, 'harsh');

        [gentle, standard, harsh].forEach(spec => {
          expect(spec.wallCount).toBeGreaterThanOrEqual(0);
          expect(spec.wallCount).toBeLessThanOrEqual(spec.cols * spec.rows - 4);
        });

        // Gentle shifts a stage down, so its board is never larger than standard's.
        expect(gentle.cols * gentle.rows).toBeLessThanOrEqual(standard.cols * standard.rows);
        expect(harsh.cols * harsh.rows).toBeGreaterThanOrEqual(standard.cols * standard.rows);
      }
    });

    test('gentle boards really are sparser than harsh ones at the same level', () => {
      const { Generator } = loadRuntime();
      const density = spec => spec.wallCount / (spec.cols * spec.rows);

      for (let level = 20; level <= 160; level += 20) {
        const gentle = density(Generator.stageForLevel(level, 'gentle'));
        const harsh = density(Generator.stageForLevel(level, 'harsh'));
        expect(gentle).toBeLessThan(harsh);
      }
    });

    test('the size shift cannot walk off either end of the curve', () => {
      const { Generator, CONFIG } = loadRuntime();
      const first = CONFIG.curve[0];
      const last = CONFIG.curve[CONFIG.curve.length - 1];

      // Level 1 is already the smallest stage, so gentle has nowhere lower to go.
      const gentleFloor = Generator.stageForLevel(1, 'gentle');
      expect(gentleFloor.cols).toBe(first.cols);
      // The last authored stage is already the largest, so harsh has nowhere higher to go.
      const harshCeiling = Generator.stageForLevel(last.untilLevel, 'harsh');
      expect(harshCeiling.cols).toBe(last.cols);
    });

    test('every tier still generates boards that pass validation', () => {
      const { Generator } = loadRuntime();

      ['gentle', 'standard', 'harsh'].forEach(tier => {
        [1, 6, 15, 30, 55, 90, 140, 200].forEach(level => {
          const puzzle = Generator.generate(level, level * 31 + 7, { tier });
          const check = Generator.validate(puzzle);
          expect(check.ok).toBe(true);
          expect(puzzle.strategy).toBe('carved');
          expect(puzzle.solution.length).toBe(puzzle.activeCount);
        });
      });
    });

    test('the tier scales the score', () => {
      const { Generator, Score, Modes } = loadRuntime();
      const puzzle = Generator.generate(20, 1234);
      const context = {
        level: 20, mode: 'endless', tier: 'standard', outcome: 'solved',
        moves: 60, steps: 60, undos: 0, elapsedMs: 20000, combo: 0, at: 0
      };

      const gentle = Score.forRound(puzzle, null, Object.assign({}, context, { tierMultiplier: Modes.scoreMultiplier({ tier: 'gentle' }) }));
      const harsh = Score.forRound(puzzle, null, Object.assign({}, context, { tierMultiplier: Modes.scoreMultiplier({ tier: 'harsh' }) }));
      expect(gentle.total).toBeLessThan(harsh.total);
    });
  });

  describe('the mode table', () => {
    test('the shipped config passes its own linter', () => {
      const { Modes } = loadRuntime();
      expect(Modes.validateDefinitions()).toEqual([]);
    });

    test('the linter catches a table that has drifted from its id list', () => {
      const { Modes, CONFIG } = loadRuntime();

      CONFIG.modeIds.push('ghost');
      expect(Modes.validateDefinitions()).toContain('mode id "ghost" has no definition');
      CONFIG.modeIds.pop();

      CONFIG.modes.orphan = { id: 'orphan', label: 'Orphan', blurb: 'x', ladder: 'curve' };
      expect(Modes.validateDefinitions()).toContain('mode "orphan" is defined but not listed in modeIds');
      delete CONFIG.modes.orphan;

      CONFIG.tiers.standard.wallScale = 2;
      expect(Modes.validateDefinitions()).toContain('tier "standard" must be an exact identity transform');
      CONFIG.tiers.standard.wallScale = 1;

      expect(Modes.validateDefinitions()).toEqual([]);
    });

    test('only modes whose behaviour exists are offered', () => {
      const { Modes, CONFIG } = loadRuntime();
      const offered = Modes.availableModes().map(mode => mode.id);

      expect(offered).toContain('endless');
      offered.forEach(id => expect(CONFIG.modes[id].available).toBe(true));
      // Every id is still defined, available or not - the picker filters, config does not.
      CONFIG.modeIds.forEach(id => expect(CONFIG.modes[id]).toBeDefined());
    });

    test('whitelists ids and falls back to the defaults', () => {
      const { Modes } = loadRuntime();

      expect(Modes.isModeId('endless')).toBe(true);
      expect(Modes.isModeId('sandbox')).toBe(false);
      expect(Modes.isTierId('harsh')).toBe(true);
      expect(Modes.isTierId('brutal')).toBe(false);

      expect(Modes.rulesFor({ mode: 'sandbox' }).id).toBe('endless');
      expect(Modes.tierRulesFor({ tier: 'brutal' }).id).toBe('standard');
      expect(Modes.rulesFor(null).id).toBe('endless');
      expect(Modes.scoreMultiplier({ tier: 'brutal' })).toBe(1);
    });

    test('reports which controls a mode offers', () => {
      const { Modes } = loadRuntime();

      expect(Modes.allows({ mode: 'endless' }, 'undo')).toBe(true);
      expect(Modes.allows({ mode: 'endless' }, 'reroll')).toBe(true);
      expect(Modes.allows({ mode: 'noMistakes' }, 'undo')).toBe(false);
      expect(Modes.allows({ mode: 'noMistakes' }, 'reset')).toBe(false);
      expect(Modes.allows({ mode: 'timeAttack' }, 'reroll')).toBe(false);
      // Anything unrecognised is permitted, so a new control is not silently blocked.
      expect(Modes.allows({ mode: 'endless' }, 'whatever')).toBe(true);
    });
  });

  describe('screens', () => {
    test('boot shows the menu and exactly one screen is ever visible', () => {
      const { doc, game, Lightpath } = loadApp();
      expect(visibleScreens(doc)).toEqual(['mode-screen']);

      ['play', 'stats', 'mode'].forEach(name => {
        game.showScreen(name);
        expect(visibleScreens(doc)).toEqual([name + '-screen']);
        expect(Lightpath.Screens.current(doc)).toBe(name);
      });
    });

    test('an unknown screen id lands on the menu rather than on nothing', () => {
      const { doc, game } = loadApp();
      game.showScreen('play');
      game.showScreen('elsewhere');
      expect(visibleScreens(doc)).toEqual(['mode-screen']);
      expect(game.screen()).toBe('mode');
    });

    test('the mode and tier pickers are generated from config and mark the selection', () => {
      const { doc, game, Lightpath } = loadApp();

      const modeButtons = doc.querySelectorAll('#mode-list [data-mode-id]');
      expect(modeButtons.length).toBe(Lightpath.Modes.availableModes().length);
      expect(modeButtons.length).toBeGreaterThan(0);

      const tierButtons = Array.from(doc.querySelectorAll('#tier-list [data-tier-id]'));
      expect(tierButtons.map(button => button.getAttribute('data-tier-id'))).toEqual(['gentle', 'standard', 'harsh']);

      const selected = tierButtons.filter(button => button.classList.contains('selected'));
      expect(selected).toHaveLength(1);
      expect(selected[0].getAttribute('data-tier-id')).toBe(game.state.tier);
      expect(selected[0].getAttribute('aria-pressed')).toBe('true');
    });

    // No inline handlers are allowed, so the picker is wired by delegation on the list.
    test('clicking a tier button reshapes the board and re-marks the picker', () => {
      const { doc, game } = loadApp({ level: 20 });
      const before = { cols: game.state.puzzle.cols, blocked: game.state.puzzle.blocked.slice() };

      const harsh = doc.querySelector('#tier-list [data-tier-id="harsh"]');
      clickIt(harsh);

      expect(game.state.tier).toBe('harsh');
      // Harsh shifts a whole stage up the curve, so the grid itself grows.
      expect(game.state.puzzle.cols).toBeGreaterThan(before.cols);
      expect(game.state.puzzle.blocked).not.toEqual(before.blocked);
      expect(doc.querySelector('#tier-list [data-tier-id="harsh"]').classList.contains('selected')).toBe(true);
      expect(doc.querySelector('#tier-list [data-tier-id="standard"]').classList.contains('selected')).toBe(false);
    });

    test('a data-screen button navigates from wherever it lives', () => {
      const { doc, game } = loadApp();

      clickIt(doc.getElementById('stats-btn'));
      expect(game.screen()).toBe('stats');

      clickIt(doc.getElementById('stats-back-btn'));
      expect(game.screen()).toBe('mode');

      clickIt(doc.getElementById('play-btn'));
      expect(game.screen()).toBe('play');

      clickIt(doc.getElementById('menu-btn'));
      expect(game.screen()).toBe('mode');
    });

    test('escape toggles between the board and the menu', () => {
      const { game } = loadApp({ screen: 'play' });

      pressKey('Escape');
      expect(game.screen()).toBe('mode');
      pressKey('Escape');
      expect(game.screen()).toBe('play');
    });

    test('board keys do nothing while a menu is up', () => {
      const { game } = loadApp();
      const solution = game.state.puzzle.solution;
      game.showScreen('play');
      game.tryExtend(solution[1]);
      game.tryExtend(solution[2]);
      const length = game.state.path.cells.length;

      game.showScreen('mode');
      pressKey('z');
      pressKey('r');
      pressKey('n');
      pressKey('ArrowRight');

      expect(game.state.path.cells.length).toBe(length);
      expect(game.state.nonce).toBe(0);
    });
  });

  describe('mode and tier switching', () => {
    test('switching tier breaks the streak', () => {
      const { game } = loadApp({ screen: 'play' });
      game.state.combo = 4;

      expect(game.setTier('gentle')).toBe(true);
      expect(game.state.combo).toBe(0);
      expect(game.state.tier).toBe('gentle');
    });

    test('re-selecting the current tier is a no-op', () => {
      const { game } = loadApp({ screen: 'play' });
      game.state.combo = 3;

      expect(game.setTier('standard')).toBe(false);
      expect(game.state.combo).toBe(3);
    });

    test('an unavailable or unknown mode is refused', () => {
      const { game } = loadApp();

      expect(game.setMode('timeAttack')).toBe(false);
      expect(game.setMode('sandbox')).toBe(false);
      expect(game.state.mode).toBe('endless');
    });

    test('the chosen tier survives a reload and rebuilds the same board', () => {
      const { game, Lightpath } = loadApp({ screen: 'play' });
      game.setTier('harsh');
      const blocked = game.state.puzzle.blocked.slice();
      const level = game.state.level;

      const reloaded = loadRuntime().State.create();
      expect(reloaded.tier).toBe('harsh');

      const rebuilt = Lightpath.Generator.generate(level, Lightpath.State.seedFor(reloaded, level), { tier: reloaded.tier });
      expect(rebuilt.blocked).toEqual(blocked);
    });

    test('a mode that removes a control removes its button and its shortcut', () => {
      const { doc, game, Lightpath } = loadApp({ screen: 'play' });
      const solution = game.state.puzzle.solution;
      game.tryExtend(solution[1]);
      game.tryExtend(solution[2]);
      const length = game.state.path.cells.length;

      // Reached directly rather than through setMode, which refuses an unavailable mode.
      game.state.mode = 'noMistakes';
      Lightpath.Ui.renderHud(doc, game.state);

      expect(doc.getElementById('undo-btn').hidden).toBe(true);
      expect(doc.getElementById('reset-btn').hidden).toBe(true);
      expect(doc.getElementById('reroll-btn').hidden).toBe(false);

      expect(game.tryRetract()).toBe(false);
      pressKey('z');
      game.resetLevel();
      expect(game.state.path.cells.length).toBe(length);
    });
  });

  describe('the statistics dashboard', () => {
    test('renders an empty save without throwing and says so', () => {
      const { doc, game } = loadApp();
      game.showScreen('stats');

      const body = doc.getElementById('stats-body');
      expect(body.querySelectorAll('.stat-tile').length).toBeGreaterThan(0);
      expect(body.querySelector('.stat-empty')).not.toBeNull();
      expect(body.querySelectorAll('.stat-table').length).toBe(0);
      expect(body.textContent).toContain('Rounds');
    });

    test('renders real numbers once rounds have been played', () => {
      const { doc, game } = loadApp({ screen: 'play' });
      const solution = game.state.puzzle.solution;
      for (let i = 1; i < solution.length; i += 1) game.tryExtend(solution[i]);
      expect(game.state.status).toBe('solved');

      game.showScreen('stats');
      const body = doc.getElementById('stats-body');

      expect(body.querySelector('.stat-empty')).toBeNull();
      // By difficulty, and recent rounds.
      expect(body.querySelectorAll('.stat-table').length).toBe(2);
      expect(body.textContent).toContain('Standard');
      expect(body.textContent).toContain('Solved');
      expect(body.textContent).toContain('Time played');
    });

    test('the tier table covers every tier even when only one has been played', () => {
      const { doc, game } = loadApp({ screen: 'play' });
      const solution = game.state.puzzle.solution;
      for (let i = 1; i < solution.length; i += 1) game.tryExtend(solution[i]);

      game.showScreen('stats');
      const rows = doc.querySelectorAll('#stats-body .stat-table tbody tr');
      const text = Array.from(rows).map(row => row.textContent);

      expect(text.some(row => row.includes('Gentle'))).toBe(true);
      expect(text.some(row => row.includes('Standard'))).toBe(true);
      expect(text.some(row => row.includes('Harsh'))).toBe(true);
    });

    test('nothing user-controlled is injected as markup', () => {
      const { doc, game } = loadApp({ screen: 'play' });
      game.state.stats.byGrid['<img src=x>'] = 4;
      game.showScreen('stats');

      const body = doc.getElementById('stats-body');
      expect(body.querySelector('img')).toBeNull();
    });
  });
});
