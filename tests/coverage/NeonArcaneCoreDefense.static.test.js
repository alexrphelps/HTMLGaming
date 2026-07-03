const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createBrowserContext, loadBrowserScript } = require('../helpers/browserScriptHarness');

const root = path.resolve(__dirname, '../..');
const gameDir = path.join(root, 'games/neon-arcane-core-defense');
const gamePath = path.join(gameDir, 'index.html');
const legacyPath = path.join(root, 'games/neon-arcane-core-defence/neon_arcane_core_defense.html');
const configPath = path.join(root, 'games.config.js');

const expectedScripts = [
  'js/core/namespace.js',
  'js/core/utils.js',
  'js/core/rng.js',
  'js/config.js',
  'js/state.js',
  'js/audio.js',
  'js/systems/formulas.js',
  'js/systems/enemyBehaviors.js',
  'js/systems/enemies.js',
  'js/systems/upgrades.js',
  'js/systems/mutations.js',
  'js/systems/weapons.js',
  'js/systems/combat.js',
  'js/renderer.js',
  'js/ui/hud.js',
  'js/ui/overlay.js',
  'js/input.js',
  'js/game.js',
  'js/main.js'
];

const runtimeScripts = expectedScripts.filter(script => (
  ![
    'js/renderer.js',
    'js/ui/hud.js',
    'js/ui/overlay.js',
    'js/input.js',
    'js/game.js',
    'js/main.js'
  ].includes(script)
));

function loadRuntime() {
  const context = createBrowserContext();
  runtimeScripts.forEach(script => loadBrowserScript(context, `games/neon-arcane-core-defense/${script}`, []));
  return context.window.NeonArcaneCoreDefense;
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
    scale: noop,
    rotate: noop,
    setLineDash: noop,
    fillText: noop,
    createRadialGradient: jest.fn(() => ({ addColorStop: jest.fn() }))
  };
}

function installDom() {
  document.body.innerHTML = `
    <canvas id="game"></canvas>
    <div class="hud">
      <i id="xpBar"></i>
      <b id="levelText"></b>
      <b id="killsText"></b>
      <b id="damageText"></b>
      <b id="timeText"></b>
      <b id="threatText"></b>
      <b id="pressureText"></b>
      <span id="buildText"></span>
      <span id="mutationText"></span>
      <input id="volumeSlider" type="range" value="55">
    </div>
    <div class="vitalityPanel">
      <i id="hpBar"></i>
      <b id="hpText"></b>
      <div id="shieldRow"><i id="shieldBar"></i><b id="shieldText"></b></div>
    </div>
    <div id="startOverlay" class="overlay show">
      <button id="startBtn"></button>
      <button id="howBtn"></button>
      <p id="howText"></p>
    </div>
    <div id="upgradeOverlay" class="overlay"><div id="cards"></div></div>
    <h2 id="upgradeTitle"></h2>
    <p id="upgradeIntro"></p>
    <aside id="towerStatsPanel">
      <div id="towerStatsList"></div>
      <div id="relicStatsList"></div>
    </aside>
    <div id="gameOverOverlay" class="overlay">
      <p id="deathLine"></p>
      <b id="summaryTime"></b>
      <b id="summaryKills"></b>
      <b id="summaryLevel"></b>
      <b id="summaryMutations"></b>
      <p id="summaryBuild"></p>
      <button id="restartBtn"></button>
    </div>
  `;
  const canvas = document.getElementById('game');
  canvas.getContext = jest.fn(() => createCanvasContext());
  canvas.getBoundingClientRect = jest.fn(() => ({ width: 960, height: 640, left: 0, top: 0, right: 960, bottom: 640 }));
  return canvas;
}

function loadBootstrapContext() {
  installDom();
  const context = createBrowserContext({
    document,
    requestAnimationFrame: jest.fn(() => 1),
    cancelAnimationFrame: jest.fn(),
    innerWidth: 960,
    innerHeight: 640,
    devicePixelRatio: 1
  });
  context.window.document = document;
  context.window.addEventListener = jest.fn();
  context.window.removeEventListener = jest.fn();
  expectedScripts.forEach(script => loadBrowserScript(context, `games/neon-arcane-core-defense/${script}`, []));
  return context;
}

describe('Neon Arcane Core Defense expansion runtime', () => {
  test('provides a canonical static shell with ordered external assets', () => {
    expect(fs.existsSync(gamePath)).toBe(true);

    for (const scriptPath of expectedScripts) {
      const fullPath = path.join(gameDir, scriptPath);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(() => new Function(fs.readFileSync(fullPath, 'utf8'))).not.toThrow();
    }

    const html = fs.readFileSync(gamePath, 'utf8');
    expect(html).toContain('<link rel="stylesheet" href="css/style.css">');
    expect(html).toContain('class="game-shell"');
    expect(html).toContain('class="panel vitalityPanel"');
    expect(html).toContain('id="shieldBar"');
    expect(html).toContain('id="towerStatsPanel"');
    expect(html).toContain('id="volumeSlider"');
    expect(html).not.toMatch(/<style[\s>]/);
    expect(html).not.toMatch(/<script>([\s\S]*?)<\/script>/);
    expect([...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(match => match[1])).toEqual(expectedScripts);
    expect(fs.readFileSync(legacyPath, 'utf8')).toContain('../neon-arcane-core-defense/index.html');
  });

  test('is registered in the configured GameHub catalog', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(configPath, 'utf8'), sandbox);

    expect(sandbox.window.GAMEHUB_GAMES).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          folder: 'neon-arcane-core-defense',
          name: 'Neon Arcane Core Defense',
          category: 'Strategy',
          input: 'Keyboard + Mouse',
          rendering: 'Canvas',
          saveSupport: 'None',
          libraryList: 'ai-slope'
        })
      ])
    );
  });

  test('exports weapon families and removes weak standalone upgrades', () => {
    const acd = loadRuntime();
    const state = acd.createRun(4242);

    expect(Object.keys(acd.WEAPON_FAMILIES)).toEqual(expect.arrayContaining([
      'railgun',
      'laser',
      'drones',
      'mines',
      'aura',
      'sniper',
      'storm',
      'chakram',
      'blades',
      'mortar',
      'aegis'
    ]));
    expect(acd.UPGRADES.map(upgrade => upgrade.id)).not.toEqual(expect.arrayContaining(['bulletSpeed', 'magnet']));
    expect(acd.hasFamily(state, 'railgun')).toBe(true);
    expect(acd.hasFamily(state, 'laser')).toBe(false);
    expect(Object.keys(acd.ENEMY_TYPES)).toEqual(expect.arrayContaining(['sparkcaster', 'sunSpitter', 'prismAcolyte']));
  });

  test('each weapon family has unlock, scaling, and evolution paths', () => {
    const acd = loadRuntime();

    expect(Object.keys(acd.WEAPON_HANDLERS).sort()).toEqual(Object.keys(acd.WEAPON_FAMILIES).sort());
    expect(acd.validateContentDefinitions()).toEqual({ valid: true, errors: [] });

    Object.keys(acd.WEAPON_FAMILIES).forEach(family => {
      const upgrades = acd.UPGRADES.filter(upgrade => upgrade.family === family);
      expect(upgrades.some(upgrade => upgrade.kind === 'scaling' || (family === 'railgun' && upgrade.kind === 'scaling'))).toBe(true);
      expect(upgrades.some(upgrade => upgrade.kind === 'evolution')).toBe(true);
      expect(upgrades.some(upgrade => upgrade.role === 'turret')).toBe(true);
      if (!acd.WEAPON_FAMILIES[family].startsOwned) {
        expect(upgrades.some(upgrade => upgrade.kind === 'unlock')).toBe(true);
      }
    });
  });

  test('weapon output formulas are shared by handlers and HUD helpers', () => {
    const acd = loadRuntime();
    const state = acd.createRun(1919, { width: 960, height: 640 });

    ['laserUnlock', 'droneUnlock', 'mineUnlock', 'auraUnlock', 'sniperUnlock', 'stormUnlock', 'chakramUnlock', 'bladeUnlock', 'mortarUnlock', 'aegisUnlock'].forEach(id => {
      expect(acd.applyUpgrade(state, id, 'common')).toBe(true);
    });
    state.tower.level = 3;
    state.weaponFamilies.railgun.level = 3;
    expect(acd.applyUpgrade(state, 'overchargedRail', 'rare')).toBe(true);

    Object.keys(acd.WEAPON_HANDLERS).forEach(family => {
      expect(acd.familyOutputStats(state, family)).toBe(
        acd.WEAPON_HANDLERS[family].getOutputStats(state, {
          formatNumber: acd.formatNumber,
          modeSuffix: state.tower.turretModes[family] ? ` / ${acd.TURRET_MODES[state.tower.turretModes[family]].name}` : ''
        })
      );
    });
    expect(acd.familyOutputStats(state, 'mines')).toContain(acd.formatNumber(acd.mineDamage(state), 1));
    expect(acd.familyOutputStats(state, 'mortar')).toContain(acd.formatNumber(acd.mortarRadius(state), 0));
    expect(acd.familyOutputStats(state, 'chakram')).toContain(String(acd.chakramRicochet(state)));
    expect(acd.familyOutputStats(state, 'blades')).toContain(`${acd.bladeCount(state)} blades`);
  });

  test('enemy and player palette roles stay visually separated', () => {
    const acd = loadRuntime();
    const enemyColors = new Set(Object.values(acd.PALETTE.enemy));
    const playerColors = new Set(Object.values(acd.PALETTE.player));

    Object.values(acd.ENEMY_TYPES).forEach(enemy => {
      expect(enemyColors.has(enemy.color)).toBe(true);
      expect(playerColors.has(enemy.color)).toBe(false);
    });

    const state = acd.createRun(5151, { width: 960, height: 640 });
    const target = acd.spawnEnemy(state, 'basic', { x: 100, y: 0 });
    acd.fireBullet(state, 0, 0, target, 10);
    expect(playerColors.has(state.bullets[0].color)).toBe(true);
    expect(enemyColors.has(state.bullets[0].color)).toBe(false);
  });

  test('drafts are deterministic and never include ineligible cards', () => {
    const acd = loadRuntime();
    const first = acd.createRun(9191);
    const second = acd.createRun(9191);

    expect(acd.generateUpgradeChoices(first).map(upgrade => upgrade.id)).toEqual(
      acd.generateUpgradeChoices(second).map(upgrade => upgrade.id)
    );

    for (let i = 0; i < 8; i++) {
      const choices = acd.generateUpgradeChoices(first);
      expect(choices).toHaveLength(3);
      expect(new Set(choices.map(choice => choice.id)).size).toBe(3);
      choices.forEach(choice => {
        const definition = acd.UPGRADES.find(upgrade => upgrade.id === choice.id);
        expect(acd.isUpgradeUseful(first, definition)).toBe(true);
      });
      expect(acd.applyUpgrade(first, choices[0].id, choices[0].rarityKey)).toBe(true);
      first.mode = 'playing';
    }
  });

  test('locked weapon families do not draft scaling, evolution, or turret upgrades', () => {
    const acd = loadRuntime();
    const state = acd.createRun(1212);

    expect(acd.hasFamily(state, 'laser')).toBe(false);
    ['laserFocus', 'laserPrism', 'latticeLaser'].forEach(id => {
      const definition = acd.UPGRADES.find(upgrade => upgrade.id === id);
      expect(acd.isUpgradeUseful(state, definition)).toBe(false);
    });

    expect(acd.applyUpgrade(state, 'laserUnlock', 'common')).toBe(true);
    expect(acd.isUpgradeUseful(state, acd.UPGRADES.find(upgrade => upgrade.id === 'laserFocus'))).toBe(true);
    state.tower.level = 3;
    state.weaponFamilies.laser.level = 3;
    expect(acd.isUpgradeUseful(state, acd.UPGRADES.find(upgrade => upgrade.id === 'laserPrism'))).toBe(true);
    expect(acd.isUpgradeUseful(state, acd.UPGRADES.find(upgrade => upgrade.id === 'latticeLaser'))).toBe(true);
  });

  test('every fifth level uses a three-card rare relic draft', () => {
    const acd = loadRuntime();
    const relicState = acd.createRun(2323);
    relicState.tower.level = 5;

    expect(acd.isRelicLevel(relicState)).toBe(true);
    const relicChoices = acd.generateUpgradeChoices(relicState);
    expect(relicChoices).toHaveLength(3);
    expect(relicChoices.every(choice => choice.kind === 'relic')).toBe(true);
    expect(relicChoices.every(choice => choice.rarityKey === 'rare')).toBe(true);
    expect(acd.applyUpgrade(relicState, relicChoices[0].id, relicChoices[0].rarityKey)).toBe(true);
    expect(relicState.tower.relics).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: relicChoices[0].id })
    ]));

    const normalState = acd.createRun(2424);
    normalState.tower.level = 6;
    expect(acd.generateUpgradeChoices(normalState).every(choice => choice.kind !== 'relic')).toBe(true);
  });

  test('family upgrades create distinct combat output', () => {
    const acd = loadRuntime();
    const state = acd.createRun(1111, { width: 960, height: 640 });
    state.time = acd.OPENING.protectedSeconds + 1;
    state.spawnTimer = 999;
    state.mutationTimer = 999;
    state.bossTimer = 999;

    ['laserUnlock', 'droneUnlock', 'mineUnlock', 'auraUnlock', 'sniperUnlock', 'stormUnlock', 'chakramUnlock', 'bladeUnlock', 'mortarUnlock', 'aegisUnlock'].forEach(id => {
      expect(acd.applyUpgrade(state, id, 'rare')).toBe(true);
    });

    acd.spawnEnemy(state, 'tank', { x: 180, y: 0 });
    acd.spawnEnemy(state, 'basic', { x: 210, y: 20 });
    acd.spawnEnemy(state, 'basic', { x: 230, y: -20 });
    state.pressure = 10;
    acd.updateCombat(state, 0.05);

    expect(state.beams.length).toBeGreaterThan(0);
    expect(state.bullets.some(bullet => ['drones', 'chakram', 'railgun'].includes(bullet.family))).toBe(true);
    expect(state.mines.length).toBeGreaterThan(0);
    expect(acd.deriveBuildName(state)).not.toBe('Awakening Core');
  });

  test('orbiting Blades of Death damage, slow, and burn enemies around the tower', () => {
    const acd = loadRuntime();
    const state = acd.createRun(1717, { width: 960, height: 640 });
    state.time = acd.OPENING.protectedSeconds + 1;
    state.spawnTimer = 999;
    state.mutationTimer = 999;
    state.bossTimer = 999;

    expect(acd.applyUpgrade(state, 'bladeUnlock', 'rare')).toBe(true);
    expect(acd.bladeCount(state)).toBe(1);
    expect(acd.bladeOrbitRadius(state)).toBeGreaterThan(150);
    state.tower.level = 3;
    state.weaponFamilies.blades.level = 3;
    expect(acd.applyUpgrade(state, 'cryoSerrations', 'rare')).toBe(true);
    expect(acd.applyUpgrade(state, 'infernoHoning', 'rare')).toBe(true);
    expect(acd.applyUpgrade(state, 'razorHalo', 'rare')).toBe(true);

    state.weaponRuntime.blades = { angle: 0, sparkTimer: 1 };
    const blade = acd.orbitBladePositions(state)[0];
    const target = acd.spawnEnemy(state, 'tank', { x: blade.x, y: blade.y });
    const hpBefore = target.hp;

    acd.updateCombat(state, 0.05);

    expect(target.hp).toBeLessThan(hpBefore);
    expect(target.slowTimer).toBeGreaterThan(0);
    expect(target.burnTimer).toBeGreaterThan(0);
    expect(target.burnDps).toBeGreaterThan(0);
    expect(acd.familyOutputStats(state, 'blades')).toContain('Razor Halo Engine');
    expect(acd.deriveBuildName(state)).toContain('Deathwheel Halo');
  });

  test('turret transformations change owned weapon behavior', () => {
    const acd = loadRuntime();
    const state = acd.createRun(6161, { width: 960, height: 640 });
    state.time = acd.OPENING.protectedSeconds + 1;
    state.tower.level = 3;
    state.tower.fireTimer = 0;
    state.weaponFamilies.railgun.level = 3;
    acd.applyUpgrade(state, 'overchargedRail', 'rare');

    acd.spawnEnemy(state, 'tank', { x: 180, y: 0 });
    acd.updateCombat(state, 0.05);

    expect(state.tower.turretModes.railgun).toBe('overchargedRail');
    expect(state.bullets.some(bullet => bullet.family === 'railgun' && bullet.radius > 4.2 && bullet.color === acd.PALETTE.player.teal)).toBe(true);
  });

  test('tower visual profile grows with weapon ranks, turret modules, and relics', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const state = acd.createRun(6262, { width: 960, height: 640 });
    const base = acd.towerVisualProfile(state);

    state.tower.level = 5;
    state.weaponFamilies.railgun.level = 6;
    acd.applyUpgrade(state, 'laserUnlock', 'rare');
    state.weaponFamilies.laser.level = 4;
    acd.applyUpgrade(state, 'overchargedRail', 'rare');
    acd.applyUpgrade(state, 'relicEmeraldHeart', 'rare');
    const upgraded = acd.towerVisualProfile(state);

    expect(upgraded.activeFamilies.map(family => family.id)).toEqual(expect.arrayContaining(['railgun', 'laser']));
    expect(upgraded.activeFamilies.find(family => family.id === 'railgun').mode).toBe('overchargedRail');
    expect(upgraded.coreRadius).toBeGreaterThan(base.coreRadius);
    expect(upgraded.shellRadius).toBeGreaterThan(base.shellRadius);
    expect(upgraded.relicCount).toBe(1);
    expect(upgraded.totalRank).toBeGreaterThan(base.totalRank);
  });

  test('new enemies expose their special behaviors', () => {
    const acd = loadRuntime();
    const state = acd.createRun(3333, { width: 960, height: 640 });
    state.time = acd.OPENING.protectedSeconds + 1;

    expect(Object.keys(acd.ENEMY_BEHAVIORS)).toEqual(expect.arrayContaining([
      'supportShield',
      'healer',
      'blink',
      'leeching',
      'rangedVolley',
      'bossSpawner'
    ]));

    const warden = acd.spawnEnemy(state, 'warden', { x: 90, y: 0 });
    const ally = acd.spawnEnemy(state, 'basic', { x: 105, y: 0 });
    warden.supportTimer = 0;
    acd.updateEnemies(state, 0.1);
    expect(ally.shield).toBeGreaterThan(0);

    const phaser = acd.spawnEnemy(state, 'phaser', { x: 260, y: 0 });
    phaser.blinkTimer = 0;
    acd.updateEnemies(state, 0.1);
    expect(phaser.x).toBeLessThan(260);

    state.tower.shield = 30;
    const leecher = acd.spawnEnemy(state, 'leecher', { x: 80, y: 0 });
    acd.updateEnemies(state, 0.5);
    expect(state.tower.shield).toBeLessThan(30);
    expect(leecher.shield).toBeGreaterThan(0);

    const artillery = acd.spawnEnemy(state, 'artillery', { x: 250, y: 0 });
    artillery.shotTimer = 0;
    acd.updateEnemies(state, 0.1);
    expect(state.enemyShots.length).toBeGreaterThan(0);

    state.enemyShots = [];
    const sparkcaster = acd.spawnEnemy(state, 'sparkcaster', { x: 260, y: 0 });
    sparkcaster.shotTimer = 0;
    acd.updateEnemies(state, 0.1);
    expect(state.enemyShots).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: 'sparkcaster', color: acd.PALETTE.enemy.yellow })
    ]));

    state.enemyShots = [];
    const sunSpitter = acd.spawnEnemy(state, 'sunSpitter', { x: 275, y: 0 });
    sunSpitter.shotTimer = 0;
    acd.updateEnemies(state, 0.1);
    expect(state.enemyShots.filter(shot => shot.source === 'sunSpitter')).toHaveLength(3);

    state.enemyShots = [];
    const prismAcolyte = acd.spawnEnemy(state, 'prismAcolyte', { x: 300, y: 0 });
    prismAcolyte.shotTimer = 0;
    acd.updateEnemies(state, 0.1);
    expect(state.enemyShots[0]).toEqual(expect.objectContaining({
      source: 'prismAcolyte',
      radius: acd.ENEMY_TYPES.prismAcolyte.shotRadius
    }));

    acd.applyUpgrade(state, 'laserUnlock', 'common');
    const moth = acd.spawnEnemy(state, 'nullMoth', { x: 120, y: 0 });
    moth.suppressedFamily = 'laser';
    acd.updateEnemies(state, 0.1);
    expect(state.suppressedFamilies.has('laser')).toBe(true);

    const harbinger = acd.spawnEnemy(state, 'harbinger', { x: 140, y: 0 });
    harbinger.counterFamily = 'railgun';
    acd.damageEnemy(state, harbinger, 20, { family: 'railgun' });
    expect(harbinger.counteredHits).toBe(1);
  });

  test('new ranged enemies enter the wave pool and make health matter from shots', () => {
    const acd = loadRuntime();
    const state = acd.createRun(5656, { width: 960, height: 640 });
    state.time = 130;
    state.tower.shield = 0;
    const hpBefore = state.tower.hp;

    const weightedTypes = new Set();
    for (let i = 0; i < 300; i++) weightedTypes.add(acd.pickWeightedType(state));
    expect([...weightedTypes]).toEqual(expect.arrayContaining(['sparkcaster', 'sunSpitter', 'prismAcolyte']));

    const protectedState = acd.createRun(5757, { width: 960, height: 640 });
    protectedState.time = 20;
    expect(acd.spawnEnemy(protectedState, 'sparkcaster', { x: 120, y: 0 }).type).toBe('basic');

    state.enemyShots.push({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 5,
      damage: 9,
      color: acd.PALETTE.enemy.red,
      life: 1,
      source: 'test'
    });
    acd.updateEnemyShots(state, 0.05);

    expect(state.tower.hp).toBeLessThan(hpBefore);
  });

  test('mutations alter combat state and write readable log entries', () => {
    const acd = loadRuntime();
    const state = acd.createRun(2222, { width: 960, height: 640 });
    state.time = 140;

    const mutation = acd.addMutation(state);
    expect(mutation).toBeTruthy();
    expect(state.activeMutations).toHaveLength(1);
    expect(state.log[0]).toContain('Mutation:');

    state.activeMutations.push({ id: 'jammedLeylines', name: 'Jammed Leylines' });
    acd.applyUpgrade(state, 'laserUnlock', 'common');
    acd.updateEnemies(state, 0.1);
    expect(state.suppressedFamilies.has('laser')).toBe(true);

    state.activeMutations.push({ id: 'unstableXp', name: 'Unstable XP' });
    acd.dropXp(state, 0, 0, 10);
    expect(state.xpOrbs.reduce((sum, orb) => sum + orb.value, 0)).toBeGreaterThan(10);
  });

  test('splitters, boss rewards, shields, mines, and XP pickup resolve correctly', () => {
    const acd = loadRuntime();
    const state = acd.createRun(4444, { width: 960, height: 640 });
    state.time = acd.OPENING.protectedSeconds + 1;

    const splitter = acd.spawnEnemy(state, 'splitter', { x: 100, y: 0 });
    acd.damageEnemy(state, splitter, 999, { family: 'test' });
    expect(state.enemies.some(enemy => enemy.type === 'swarm')).toBe(true);

    const boss = acd.spawnEnemy(state, 'boss', { x: 120, y: 0 });
    acd.damageEnemy(state, boss, 9999, { family: 'test' });
    expect(state.bossesDefeated).toBe(1);
    expect(state.xpOrbs.some(orb => orb.value >= acd.ENEMY_TYPES.boss.xp / 6)).toBe(true);

    state.xpOrbs = [];
    acd.dropXp(state, 220, 0, 6);
    const droppedOrb = state.xpOrbs[0];
    const distanceBefore = Math.hypot(droppedOrb.x - state.center.x, droppedOrb.y - state.center.y);
    const inwardVelocity = (state.center.x - droppedOrb.x) * droppedOrb.vx + (state.center.y - droppedOrb.y) * droppedOrb.vy;
    expect(inwardVelocity).toBeGreaterThan(0);
    acd.updateCombat(state, 0.05);
    expect(Math.hypot(droppedOrb.x - state.center.x, droppedOrb.y - state.center.y)).toBeLessThan(distanceBefore);

    const hpBefore = state.tower.hp;
    state.tower.shield = 10;
    acd.damageTower(state, 8);
    expect(state.tower.shield).toBe(2);
    expect(state.tower.hp).toBe(hpBefore);

    acd.applyUpgrade(state, 'mineUnlock', 'common');
    state.tower.mineTimer = 0;
    acd.updateCombat(state, 0.05);
    expect(state.mines.length).toBeGreaterThan(0);

    state.xpOrbs.push({ x: 0, y: 0, value: 1, vx: 0, vy: 0, life: 1 });
    const xpBefore = state.tower.xp;
    acd.updateCombat(state, 0.05);
    expect(state.tower.xp).toBeGreaterThan(xpBefore);
  });

  test('total damage dealt is tracked and displayed in the top HUD', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const app = acd.bootstrap(context.document, context.window);
    app.startRun(4545);
    app.state.time = acd.OPENING.protectedSeconds + 1;

    const enemy = acd.spawnEnemy(app.state, 'tank', { x: 120, y: 0 });
    enemy.shield = 5;
    const expectedDamage = enemy.hp + enemy.shield;
    acd.damageEnemy(app.state, enemy, 999, { family: 'test' });
    acd.updateHud(app.state, app.hud);

    expect(app.state.totalDamageDealt).toBeCloseTo(expectedDamage, 5);
    expect(app.hud.damageText.textContent).toBe(String(Math.floor(expectedDamage)));
    expect(app.hud.hpText.textContent).toBe(`${Math.ceil(app.state.tower.hp)} / ${Math.ceil(app.state.tower.maxHp)}`);
    expect(app.hud.shieldText.textContent).toBe(`${Math.ceil(app.state.tower.shield)} / ${Math.ceil(Math.max(65, app.state.tower.shield, app.state.tower.maxHp * 0.35))}`);
    expect(app.hud.vitalityPanel.classList.contains('shield-active')).toBe(true);

    app.state.tower.shield = 0;
    acd.updateHud(app.state, app.hud);
    expect(app.hud.vitalityPanel.classList.contains('shield-active')).toBe(false);
  });

  test('renderer keeps logical core stable across browser zoom style resizes', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const app = acd.bootstrap(context.document, context.window);
    app.startRun(7777);

    const enemy = acd.spawnEnemy(app.state, 'basic', { x: 160, y: 0 });
    const coreBefore = { ...app.state.core };
    const enemyDistanceBefore = Math.hypot(enemy.x - app.state.core.x, enemy.y - app.state.core.y);
    expect(app.renderer.worldToScreen(app.state, app.state.core)).toEqual({ x: 480, y: 320 });

    context.window.devicePixelRatio = 1.75;
    app.canvas.getBoundingClientRect = jest.fn(() => ({ width: 720, height: 480, left: 0, top: 0, right: 720, bottom: 480 }));
    app.renderer.resize(app.state);

    expect(app.state.core).toEqual(coreBefore);
    expect(Math.hypot(enemy.x - app.state.core.x, enemy.y - app.state.core.y)).toBe(enemyDistanceBefore);
    expect(app.renderer.worldToScreen(app.state, app.state.core)).toEqual({ x: 360, y: 240 });
    expect(app.renderer.screenToWorld(app.state, { x: 360, y: 240 })).toEqual(app.state.core);
    expect(app.canvas.style.width).toBe('');
    expect(app.canvas.style.height).toBe('');
    expect(app.canvas.width).toBe(1260);
    expect(app.canvas.height).toBe(840);
  });

  test('mid and late game camera progression expands visible world while enemies remain readable', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const app = acd.bootstrap(context.document, context.window);
    app.startRun(7878);

    expect(acd.cameraProgressionTargets(app.state)).toEqual({
      progress: 0,
      zoom: 1,
      enemyVisualScale: 1
    });
    expect(acd.visibleWorldBounds(app.state, 0)).toEqual({
      left: -480,
      right: 480,
      top: -320,
      bottom: 320
    });

    app.state.time = 190;
    app.state.tower.level = 16;
    app.state.threat = 13;
    const targets = acd.cameraProgressionTargets(app.state);
    acd.updateCameraProgression(app.state);

    expect(targets.progress).toBe(1);
    expect(app.state.camera.zoom).toBeCloseTo(0.74, 5);
    expect(app.state.camera.enemyVisualScale).toBeCloseTo(1.18, 5);
    expect(acd.visibleWorldBounds(app.state, 0).right).toBeGreaterThan(640);
    expect(app.renderer.worldToScreen(app.state, { x: 100, y: 0 })).toEqual({ x: 554, y: 320 });
    expect(app.renderer.screenToWorld(app.state, { x: 554, y: 320 })).toEqual({ x: 100, y: 0 });
  });

  test('tower side panel renders unlocked weapons, turret modes, and relics', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const app = acd.bootstrap(context.document, context.window);
    app.startRun(9999);

    app.state.tower.level = 3;
    app.state.weaponFamilies.railgun.level = 3;
    acd.applyUpgrade(app.state, 'overchargedRail', 'rare');
    acd.applyUpgrade(app.state, 'relicEmeraldHeart', 'rare');
    acd.updateHud(app.state, app.hud);

    expect(app.hud.towerStatsList.textContent).toContain('Railgun');
    expect(app.hud.towerStatsList.textContent).toContain(acd.familyOutputStats(app.state, 'railgun'));
    expect(app.hud.towerStatsList.textContent).toContain('Overcharged Rail');
    expect(app.hud.towerStatsList.querySelector('[data-family="laser"]')).toBeNull();
    expect(app.hud.towerStatsList.textContent).not.toContain('LOCKED');
    expect(app.hud.relicStatsList.textContent).toContain('Emerald Heart Relic');
  });

  test('upgrade card rendering treats card copy as text content', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const dom = acd.getOverlayDom(context.document);
    const state = acd.createRun(7373, { width: 960, height: 640 });
    state.pendingUpgrades = [{
      id: 'unsafeTest',
      family: '<img src=x onerror=alert(1)>',
      role: 'power',
      kind: 'scaling',
      name: '<img src=x onerror=alert(1)>',
      desc: '<strong>Not markup</strong>',
      flavour: '<script>nope()</script>',
      rarity: { label: '<Rare>' },
      rarityKey: 'rare',
      mult: 1.35,
      tags: [],
      statLines: []
    }];

    acd.renderUpgradeOverlay(state, dom, jest.fn());

    expect(dom.cards.querySelector('img')).toBeNull();
    expect(dom.cards.querySelector('strong')).toBeNull();
    expect(dom.cards.querySelector('script')).toBeNull();
    expect(dom.cards.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(dom.cards.textContent).toContain('<strong>Not markup</strong>');
    expect(dom.cards.textContent).toContain('<script>nope()</script>');
  });

  test('bootstrap is idempotent and card selection resumes the loop', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const first = acd.bootstrap(context.document, context.window);
    const second = acd.bootstrap(context.document, context.window);

    expect(second).toBe(first);
    expect(context.window.requestAnimationFrame).toHaveBeenCalledTimes(1);
    expect(context.window.NeonArcaneCoreDefenseApp).toBe(first);

    first.startRun(8888);
    acd.collectXP(first.state, first.state.tower.xpNext);
    first.handleModeChange();
    const firstCard = first.dom.cards.querySelector('[data-upgrade-id]');
    expect(firstCard).not.toBeNull();

    firstCard.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(first.state.mode).toBe('playing');
    expect(first.state.upgradeCount).toBe(1);
  });
});
