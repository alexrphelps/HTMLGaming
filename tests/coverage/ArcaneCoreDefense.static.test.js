const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createBrowserContext, loadBrowserScript } = require('../helpers/browserScriptHarness');

const root = path.resolve(__dirname, '../..');
const gameDir = path.join(root, 'games/arcane-core-defence');
const gamePath = path.join(gameDir, 'index.html');
const configPath = path.join(root, 'games.config.js');

const expectedScripts = [
  'js/core/namespace.js',
  'js/config.js',
  'js/core/rng.js',
  'js/state.js',
  'js/systems/upgrades.js',
  'js/systems/enemies.js',
  'js/systems/mutations.js',
  'js/systems/combat.js',
  'js/audio.js',
  'js/ui/hud.js',
  'js/ui/overlay.js',
  'js/renderer.js',
  'js/input.js',
  'js/game.js',
  'js/main.js'
];

const runtimeScripts = expectedScripts.filter(script => (
  !script.startsWith('js/ui/') &&
  !['js/audio.js', 'js/renderer.js', 'js/input.js', 'js/game.js', 'js/main.js'].includes(script)
));

function readGameFile(relativePath) {
  return fs.readFileSync(path.join(gameDir, relativePath), 'utf8');
}

function loadRuntime() {
  const context = createBrowserContext();
  runtimeScripts.forEach(script => loadBrowserScript(context, `games/arcane-core-defence/${script}`, []));
  return context.window.ArcaneCoreDefense;
}

function createCanvasContext() {
  const noop = jest.fn();
  return {
    setTransform: noop,
    fillRect: noop,
    clearRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    createLinearGradient: jest.fn(() => ({ addColorStop: jest.fn() }))
  };
}

function loadBootstrapContext() {
  document.body.innerHTML = `
    <canvas id="game"></canvas>
    <section id="hud">
      <p id="buildTitle"></p>
      <div class="meter"><span id="hpMeter"></span></div>
      <div class="meter"><span id="shieldMeter"></span></div>
      <div class="meter"><span id="xpMeter"></span></div>
      <div id="runStats"></div>
      <div id="mutationStrip"></div>
    </section>
    <div id="overlay">
      <h2 id="overlayTitle"></h2>
      <p id="overlayText"></p>
      <div id="overlayStats"></div>
      <div id="upgradeCards"></div>
      <button id="primaryBtn"></button>
      <button id="secondaryBtn"></button>
    </div>
  `;
  document.getElementById('game').getContext = jest.fn(() => createCanvasContext());

  const context = createBrowserContext({
    document,
    AudioContext: null,
    requestAnimationFrame: jest.fn(() => 1),
    cancelAnimationFrame: jest.fn(),
    innerWidth: 960,
    innerHeight: 640,
    devicePixelRatio: 1
  });
  context.window.document = document;
  context.window.addEventListener = jest.fn();
  context.window.removeEventListener = jest.fn();
  expectedScripts.forEach(script => loadBrowserScript(context, `games/arcane-core-defence/${script}`, []));
  return context;
}

describe('Arcane Core Defense Core V1', () => {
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
    expect(html).toContain('id="upgradeCards"');
    expect(html).toContain('<kbd>Space</kbd>');
    expect([...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(match => match[1])).toEqual(expectedScripts);
  });

  test('is registered in the configured GameHub catalog', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(configPath, 'utf8'), sandbox);

    expect(sandbox.window.GAMEHUB_GAMES).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          folder: 'arcane-core-defence',
          name: 'Arcane Core Defense',
          category: 'Strategy',
          difficulty: 'Medium',
          input: 'Keyboard + Mouse',
          rendering: 'Canvas',
          saveSupport: 'None',
          libraryList: 'ai-slope'
        })
      ])
    );
  });

  test('exports deterministic core helpers under one namespace', () => {
    const acd = loadRuntime();
    const first = acd.createRun(4242);
    const second = acd.createRun(4242);

    first.mode = 'playing';
    second.mode = 'playing';

    expect(Object.keys(acd.ENEMY_TYPES)).toEqual(expect.arrayContaining(['basic', 'fast', 'tank', 'swarm', 'splitter', 'boss']));
    expect(acd.generateUpgradeChoices(first).map(upgrade => upgrade.id)).toEqual(
      acd.generateUpgradeChoices(second).map(upgrade => upgrade.id)
    );
    expect(typeof acd.applyUpgrade).toBe('function');
    expect(typeof acd.spawnWave).toBe('function');
    expect(typeof acd.applyMutation).toBe('function');
    expect(typeof acd.updateCombat).toBe('function');
    expect(typeof acd.deriveBuildTitle).toBe('function');
  });

  test('early combat is forgiving and kills the first invader before core damage', () => {
    const acd = loadRuntime();
    const state = acd.createRun(8181);
    state.mode = 'playing';
    state.spawnClock = 99;
    state.mutationClock = 99;
    state.bossClock = 99;

    acd.spawnEnemy(state, 'basic', { x: state.center.x + 320, y: state.center.y }, 1);
    for (let i = 0; i < 180 && state.kills === 0; i++) {
      acd.updateCombat(state, 1 / 60);
    }

    expect(state.kills).toBeGreaterThan(0);
    expect(state.tower.hp).toBe(state.tower.maxHp);
  });

  test('XP level-up pauses action, prunes volatile effects, and upgrade choice resumes play', () => {
    const acd = loadRuntime();
    const state = acd.createRun(9191);
    state.mode = 'playing';
    acd.collectXP(state, state.xpToNext);

    expect(state.mode).toBe('levelUp');
    expect(state.pendingUpgrades).toHaveLength(3);

    state.particles.push({ x: 0, y: 0, vx: 0, vy: 0, ttl: 0.1, life: 0, color: '#fff' });
    const timeBefore = state.time;
    acd.updateCombat(state, 0.05);
    acd.updateCombat(state, 0.05);
    acd.updateCombat(state, 0.05);
    expect(state.time).toBe(timeBefore);
    expect(state.particles).toHaveLength(0);

    const chosen = state.pendingUpgrades[0];
    expect(acd.chooseUpgrade(state, chosen.id)).toBe(true);
    expect(state.mode).toBe('playing');
    expect(state.upgrades[chosen.id]).toBe(1);
  });

  test('upgrades shape build identity and combat stats', () => {
    const acd = loadRuntime();
    const state = acd.createRun(1111);
    const baseRate = state.tower.fireRate;
    const baseShield = state.tower.maxShield;

    expect(acd.applyUpgrade(state, 'runeBarrel')).toBe(true);
    expect(acd.applyUpgrade(state, 'familiarCircuit')).toBe(true);
    expect(acd.applyUpgrade(state, 'aegisReformation')).toBe(true);

    expect(state.tower.fireRate).toBeGreaterThan(baseRate);
    expect(state.tower.droneCount).toBe(1);
    expect(state.tower.maxShield).toBeGreaterThan(baseShield);
    expect(acd.deriveBuildTitle(state)).not.toBe('Unshaped Core');
  });

  test('mutation scheduling applies readable global pressure', () => {
    const acd = loadRuntime();
    const state = acd.createRun(2222);
    state.mode = 'playing';
    state.mutationClock = 0;

    const mutation = acd.updateMutations(state, 0.1);

    expect(mutation).toBeTruthy();
    expect(state.mutations).toHaveLength(1);
    expect(state.currentMutation.name).toBe(mutation.name);
    expect(state.log[0]).toContain('Mutation:');
  });

  test('splitters, boss rewards, and shield-first tower damage resolve correctly', () => {
    const acd = loadRuntime();
    const state = acd.createRun(3333);
    state.mode = 'playing';

    const splitter = acd.spawnEnemy(state, 'splitter', { x: state.center.x + 100, y: state.center.y }, 1);
    acd.damageEnemy(state, splitter, 999, 'test');
    expect(state.enemies.some(enemy => enemy.type === 'swarm')).toBe(true);

    const boss = acd.spawnEnemy(state, 'boss', { x: state.center.x + 120, y: state.center.y }, 1);
    acd.damageEnemy(state, boss, 9999, 'test');
    expect(state.bossesDefeated).toBe(1);
    expect(state.xpOrbs.some(orb => orb.value >= acd.ENEMY_TYPES.boss.xp)).toBe(true);

    const hpBefore = state.tower.hp;
    state.tower.shield = 10;
    acd.damageTower(state, 8, 'test shard');
    expect(state.tower.shield).toBe(2);
    expect(state.tower.hp).toBe(hpBefore);
  });

  test('bootstrap is idempotent and card selection resumes the loop', () => {
    const context = loadBootstrapContext();
    const acd = context.window.ArcaneCoreDefense;
    const first = acd.bootstrap(context.document, context.window);
    const second = acd.bootstrap(context.document, context.window);

    expect(second).toBe(first);
    expect(context.window.requestAnimationFrame).toHaveBeenCalledTimes(1);
    expect(context.window.ArcaneCoreDefenseApp).toBe(first);

    first.startRun(7777);
    acd.collectXP(first.state, first.state.xpToNext);
    acd.renderOverlay(first);
    const firstCard = first.dom.upgradeCards.querySelector('[data-upgrade-id]');
    expect(firstCard).not.toBeNull();

    firstCard.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(first.state.mode).toBe('playing');
    expect(first.state.upgradeCount).toBe(1);
  });
});
