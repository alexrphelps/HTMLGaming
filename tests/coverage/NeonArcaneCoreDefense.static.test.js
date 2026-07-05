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
  'js/systems/talents.js',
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
      <b id="shardsText"></b>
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
      <button class="starterCard selected" type="button" data-starter-weapon="railgun" aria-pressed="true"></button>
      <button class="starterCard" type="button" data-starter-weapon="chakram" aria-pressed="false"></button>
      <button class="starterCard" type="button" data-starter-weapon="laser" aria-pressed="false"></button>
      <button class="starterCard" type="button" data-starter-weapon="drones" aria-pressed="false"></button>
      <button id="startBtn" data-starter-weapon="railgun"></button>
      <button id="howBtn"></button>
      <p id="howText"></p>
    </div>
    <div id="upgradeOverlay" class="overlay"><div id="cards"></div><div id="talentPanel"></div></div>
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
    expect(html).toContain('id="shardsText"');
    expect(html).toContain('id="talentPanel"');
    expect(html).toContain('class="starterGrid"');
    expect(html.match(/data-starter-weapon="/g)).toHaveLength(5);
    expect(html).toContain('Start With Railgun');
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
          libraryList: 'polished'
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
      'burstOdin',
      'nebulaCloud',
      'nPulse',
      'chakram',
      'blades',
      'mortar',
      'aegis'
    ]));
    expect(acd.UPGRADES.map(upgrade => upgrade.id)).not.toEqual(expect.arrayContaining(['bulletSpeed', 'magnet']));
    expect(acd.hasFamily(state, 'railgun')).toBe(true);
    expect(acd.hasFamily(state, 'laser')).toBe(false);
    expect(acd.STARTER_WEAPONS.map(starter => starter.id)).toEqual(['railgun', 'chakram', 'laser', 'drones']);
    expect(Object.keys(acd.ENEMY_TYPES)).toEqual(expect.arrayContaining(['sparkcaster', 'sunSpitter', 'prismAcolyte']));
  });

  test('start screen choices stay aligned with starter weapon config', () => {
    const acd = loadRuntime();
    const html = fs.readFileSync(gamePath, 'utf8');
    const starterCardIds = [...html.matchAll(/<button class="starterCard[^"]*"[^>]*data-starter-weapon="([^"]+)"/g)]
      .map(match => match[1]);

    expect(starterCardIds).toEqual(acd.STARTER_WEAPONS.map(starter => starter.id));
    acd.STARTER_WEAPONS.forEach(starter => {
      expect(html).toContain(starter.name);
      expect(html).toContain(starter.role);
    });
  });

  test('starting weapon choices initialize only the selected opener', () => {
    const acd = loadRuntime();
    const expectations = {
      railgun: state => {
        expect(acd.hasFamily(state, 'railgun')).toBe(true);
        expect(state.tower.projectiles).toBe(1);
      },
      chakram: state => {
        expect(acd.hasFamily(state, 'chakram')).toBe(true);
        expect(state.tower.chakram).toBeGreaterThanOrEqual(1);
        expect(state.tower.chakramTimer).toBe(0);
      },
      laser: state => {
        expect(acd.hasFamily(state, 'laser')).toBe(true);
        expect(state.tower.laser).toBeGreaterThanOrEqual(4);
      },
      drones: state => {
        expect(acd.hasFamily(state, 'drones')).toBe(true);
        expect(state.tower.droneCount).toBe(2);
        expect(state.drones).toHaveLength(2);
      }
    };

    Object.keys(expectations).forEach(starterId => {
      const state = acd.createRun(4242, { width: 960, height: 640 }, starterId);
      const owned = Object.keys(state.weaponFamilies).filter(family => state.weaponFamilies[family].owned);
      expect(owned).toEqual([acd.starterWeaponConfig(starterId).family]);
      expect(state.startingWeapon).toBe(starterId);
      expect(state.activeTalentFamily).toBe(acd.starterWeaponConfig(starterId).family);
      expectations[starterId](state);
    });
  });

  test('railgun becomes a level-up weapon option when it was not the opener', () => {
    const acd = loadRuntime();
    const laserStart = acd.createRun(5151, { width: 960, height: 640 }, 'laser');
    const railgunUnlock = acd.UPGRADES.find(upgrade => upgrade.id === 'railgunUnlock');

    expect(acd.hasFamily(laserStart, 'railgun')).toBe(false);
    expect(acd.isUpgradeUseful(laserStart, railgunUnlock)).toBe(true);
    expect(acd.applyUpgrade(laserStart, 'railgunUnlock', 'common')).toBe(true);
    expect(acd.hasFamily(laserStart, 'railgun')).toBe(true);
    expect(acd.isUpgradeUseful(laserStart, railgunUnlock)).toBe(false);

    const railgunStart = acd.createRun(5151, { width: 960, height: 640 }, 'railgun');
    expect(acd.isUpgradeUseful(railgunStart, railgunUnlock)).toBe(false);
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

  test('weapon talent trees expose three branches, four finite ranks, and infinite repeats', () => {
    const acd = loadRuntime();
    const state = acd.createRun(2626);

    expect(Object.keys(acd.WEAPON_TALENT_TREES).sort()).toEqual(Object.keys(acd.WEAPON_FAMILIES).sort());
    Object.keys(acd.WEAPON_TALENT_TREES).forEach(familyId => {
      const tree = acd.WEAPON_TALENT_TREES[familyId];
      expect(tree.branches).toHaveLength(3);
      tree.branches.forEach(branch => {
        expect(branch.maxRank).toBe(4);
        expect(branch.infinite).toEqual(expect.objectContaining({ cost: 15, costStep: 5 }));
        for (let rank = 1; rank <= 5; rank++) {
          expect(acd.talentStatLine(state, familyId, branch.id, rank)).not.toBe('');
        }
      });
    });

    expect(acd.getUnlockedTalentFamilies(state)).toEqual(['railgun']);
    expect(acd.getTalentTree(state, 'railgun').branches.map(branch => branch.id)).toEqual(['fireRate', 'damage', 'projectiles']);
    expect(acd.WEAPON_TALENT_TREES.burstOdin.branches.map(branch => branch.id)).toEqual(['damage', 'fireRate', 'range']);
    expect(acd.WEAPON_TALENT_TREES.nebulaCloud.branches.map(branch => branch.id)).toEqual(['radius', 'dps', 'fireRate']);
    expect(acd.WEAPON_TALENT_TREES.nPulse.branches.map(branch => branch.id)).toEqual(['radius', 'fireRate', 'count']);
    expect(acd.getTalentTree(state, 'laser')).toBeNull();
    acd.applyUpgrade(state, 'droneUnlock', 'common');
    expect(acd.getUnlockedTalentFamilies(state)).toEqual(expect.arrayContaining(['railgun', 'drones']));
  });

  test('arcane shard talent purchases spend currency and alter weapon output', () => {
    const acd = loadRuntime();
    const state = acd.createRun(2727, { width: 960, height: 640 });
    state.mode = 'levelUp';
    state.tower.arcaneShards = 20;
    const damageBefore = state.tower.damage;
    const outputBefore = acd.familyOutputStats(state, 'railgun');

    expect(acd.canPurchaseTalent(state, 'railgun', 'damage')).toBe(true);
    expect(acd.purchaseTalent(state, 'railgun', 'damage')).toBe(true);
    expect(acd.talentRank(state, 'railgun', 'damage')).toBe(1);
    expect(state.tower.arcaneShards).toBe(17);
    expect(state.tower.damage).toBeGreaterThan(damageBefore);
    expect(acd.familyOutputStats(state, 'railgun')).not.toBe(outputBefore);

    state.tower.arcaneShards = 0;
    expect(acd.canPurchaseTalent(state, 'railgun', 'damage')).toBe(false);
    expect(acd.purchaseTalent(state, 'railgun', 'damage')).toBe(false);
  });

  test('infinite talent ranks unlock after rank four and grow more expensive', () => {
    const acd = loadRuntime();
    const state = acd.createRun(2828, { width: 960, height: 640 });
    state.mode = 'levelUp';
    state.tower.arcaneShards = 80;

    for (let i = 0; i < 4; i++) {
      expect(acd.purchaseTalent(state, 'railgun', 'damage')).toBe(true);
    }

    const afterFiniteDamage = state.tower.damage;
    const afterFiniteShards = state.tower.arcaneShards;
    expect(acd.talentCost('railgun', 'damage', 5)).toBe(15);
    expect(acd.talentCost('railgun', 'damage', 6)).toBe(20);
    expect(acd.talentCost('railgun', 'damage', 7)).toBe(25);
    expect(acd.canPurchaseTalent(state, 'railgun', 'damage')).toBe(true);
    expect(acd.purchaseTalent(state, 'railgun', 'damage')).toBe(true);
    expect(acd.purchaseTalent(state, 'railgun', 'damage')).toBe(true);
    expect(acd.talentRank(state, 'railgun', 'damage')).toBe(6);
    expect(state.tower.arcaneShards).toBe(afterFiniteShards - 35);
    expect(state.tower.damage - afterFiniteDamage).toBeLessThan(4);
    expect(state.tower.damage).toBeGreaterThan(afterFiniteDamage);
    expect(acd.talentStatLine(state, 'railgun', 'damage', 6)).toContain('+');
  });

  test('weapon output formulas are shared by handlers and HUD helpers', () => {
    const acd = loadRuntime();
    const state = acd.createRun(1919, { width: 960, height: 640 });

    ['laserUnlock', 'droneUnlock', 'mineUnlock', 'auraUnlock', 'sniperUnlock', 'stormUnlock', 'burstOdinUnlock', 'nebulaCloudUnlock', 'nPulseUnlock', 'chakramUnlock', 'bladeUnlock', 'mortarUnlock', 'aegisUnlock'].forEach(id => {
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

  test('weapon handler timer ownership is declared by handlers', () => {
    const acd = loadRuntime();
    const state = acd.createRun(2024, { width: 960, height: 640 });
    const timerFields = Object.values(acd.WEAPON_HANDLERS)
      .map(handler => handler.timerField)
      .filter(Boolean)
      .sort();

    expect(timerFields).toEqual([
      'aegisTimer',
      'burstOdinTimer',
      'chakramTimer',
      'fireTimer',
      'mineTimer',
      'mortarTimer',
      'nPulseTimer',
      'nebulaTimer',
      'sniperTimer',
      'stormTimer'
    ].sort());

    timerFields.forEach(field => {
      state.tower[field] = 10;
    });
    state.spawnTimer = 999;
    state.bossTimer = 999;
    state.mutationTimer = 999;

    acd.updateCombat(state, 0.05);

    timerFields.forEach(field => {
      expect(state.tower[field]).toBeCloseTo(9.95, 5);
    });
  });

  test('renderer has explicit visuals for every weapon family', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;

    expect(Object.keys(acd.FAMILY_VISUALS).sort()).toEqual(Object.keys(acd.WEAPON_FAMILIES).sort());
    Object.values(acd.FAMILY_VISUALS).forEach(visual => {
      expect(typeof visual.color).toBe('string');
      expect(Number.isFinite(visual.angle)).toBe(true);
      expect(Number.isFinite(visual.sides)).toBe(true);
      expect(visual.sides).toBeGreaterThanOrEqual(3);
    });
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

  test('opening combat starts with one non-piercing railgun shot and a separated muzzle flash', () => {
    const acd = loadRuntime();
    const state = acd.createRun(5252, { width: 960, height: 640 });
    state.spawnTimer = 999;
    state.mutationTimer = 999;
    state.bossTimer = 999;
    state.tower.fireTimer = 0;
    acd.spawnEnemy(state, 'basic', { x: 240, y: 0 });

    acd.updateCombat(state, 0.05);

    expect(Object.keys(state.weaponFamilies).filter(family => state.weaponFamilies[family].owned)).toEqual(['railgun']);
    expect(state.tower.projectiles).toBe(1);
    expect(state.tower.pierce).toBe(0);
    expect(state.bullets).toHaveLength(1);
    expect(state.bullets[0]).toEqual(expect.objectContaining({
      family: 'railgun',
      pierce: 0,
      ricochet: 0,
      color: acd.PALETTE.player.blue
    }));
    expect(state.beams).toHaveLength(1);
    expect(Math.hypot(state.beams[0].x2 - state.bullets[0].x, state.beams[0].y2 - state.bullets[0].y)).toBeGreaterThan(state.bullets[0].radius);

    acd.bulletTrail(state, state.bullets[0]);
    const trail = state.particles.find(particle => particle.type === 'trail');
    expect(trail).toEqual(expect.objectContaining({
      x: state.bullets[0].x,
      y: state.bullets[0].y,
      color: acd.PALETTE.player.blue
    }));
    expect(trail.vx).toBeUndefined();
    expect(trail.vy).toBeUndefined();
  });

  test('railgun ignores old projectile counters while Storm Conduit fires a separate chain orb', () => {
    const acd = loadRuntime();
    const state = acd.createRun(5353, { width: 960, height: 640 });
    state.time = acd.OPENING.protectedSeconds + 1;
    state.spawnTimer = 999;
    state.mutationTimer = 999;
    state.bossTimer = 999;
    state.tower.fireTimer = 0;
    state.tower.projectiles = 9;
    state.tower.pierce = 0;
    expect(acd.applyUpgrade(state, 'stormUnlock', 'common')).toBe(true);
    state.tower.stormTimer = 0;
    acd.spawnEnemy(state, 'tank', { x: 240, y: 0 });
    acd.spawnEnemy(state, 'basic', { x: 265, y: 24 });

    acd.updateCombat(state, 0.05);

    const railgunBullets = state.bullets.filter(bullet => bullet.family === 'railgun');
    const stormBullets = state.bullets.filter(bullet => bullet.family === 'storm');
    expect(railgunBullets).toHaveLength(1);
    expect(railgunBullets[0].pierce).toBe(0);
    expect(railgunBullets[0].chain).toBe(0);
    expect(stormBullets).toHaveLength(1);
    expect(stormBullets[0]).toEqual(expect.objectContaining({
      effect: 'stormConduit',
      chain: state.tower.chain
    }));

    expect(acd.applyUpgrade(state, 'railgunPierce', 'common')).toBe(true);
    state.bullets = [];
    state.tower.fireTimer = 0;
    acd.updateCombat(state, 0.05);
    expect(state.bullets.find(bullet => bullet.family === 'railgun').pierce).toBeGreaterThan(0);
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

  test('level-up drafts use weapons, modules, relics, and passives instead of talent tree stat cards', () => {
    const acd = loadRuntime();
    const state = acd.createRun(9292);

    for (let i = 0; i < 16; i++) {
      state.tower.level = i + 2;
      const choices = acd.generateUpgradeChoices(state);
      expect(choices.some(choice => acd.isWeaponScalingUpgrade(choice))).toBe(false);
      expect(choices.every(choice => choice.kind === 'unlock' || choice.kind === 'evolution' || choice.kind === 'relic' || ['survival', 'economy'].includes(choice.family))).toBe(true);
      expect(acd.applyUpgrade(state, choices[0].id, choices[0].rarityKey)).toBe(true);
    }

    const utilityState = acd.createRun(9494);
    const utilityPool = acd.UPGRADES
      .filter(upgrade => upgrade.kind !== 'relic' && upgrade.draft !== false && !acd.isWeaponScalingUpgrade(upgrade) && acd.isUpgradeUseful(utilityState, upgrade));
    expect(utilityPool.some(upgrade => acd.isWeaponScalingUpgrade(upgrade))).toBe(false);
    expect(acd.UPGRADES.filter(upgrade => acd.isWeaponScalingUpgrade(upgrade)).map(upgrade => upgrade.id)).toEqual(expect.arrayContaining([
      'railgunPierce',
      'railgunRicochet',
      'targetingRange',
      'laserReach',
      'mineRadius',
      'nebulaRadius',
      'nPulseRadius',
      'auraReach',
      'mortarRadius'
    ]));

    const passiveState = acd.createRun(9393);
    expect(acd.applyUpgrade(passiveState, 'critChance', 'rare')).toBe(true);
    expect(acd.applyUpgrade(passiveState, 'critMultiplier', 'rare')).toBe(true);
    expect(passiveState.tower.shield).toBe(0);
    expect(passiveState.tower.maxShield).toBe(0);
    expect(acd.isUpgradeUseful(passiveState, acd.UPGRADES.find(upgrade => upgrade.id === 'shieldCapacitor'))).toBe(false);
    expect(acd.applyUpgrade(passiveState, 'shieldMatrix', 'rare')).toBe(true);
    expect(acd.applyUpgrade(passiveState, 'shieldCapacitor', 'common')).toBe(true);
    expect(acd.applyUpgrade(passiveState, 'shieldRecharger', 'common')).toBe(true);
    expect(passiveState.tower.critChance).toBeGreaterThan(0.05);
    expect(passiveState.tower.critMult).toBeGreaterThan(2);
    expect(passiveState.tower.shield).toBeGreaterThan(65);
    expect(passiveState.tower.maxShield).toBeGreaterThan(passiveState.tower.shield - 1);
    expect(passiveState.tower.shieldRegen).toBeGreaterThan(0);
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
    expect(relicChoices.every(choice => choice.mult < acd.RARITIES.find(rarity => rarity.key === 'rare').mult)).toBe(true);
    expect(acd.applyUpgrade(relicState, relicChoices[0].id, relicChoices[0].rarityKey)).toBe(true);
    expect(relicState.tower.relics).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: relicChoices[0].id, powerScale: acd.relicPowerScale(relicState) })
    ]));

    const laterRelicState = acd.createRun(2525);
    laterRelicState.tower.level = 15;
    expect(acd.generateUpgradeChoices(laterRelicState).every(choice => choice.mult === acd.RARITIES.find(rarity => rarity.key === 'rare').mult)).toBe(true);

    const exhaustedRelicState = acd.createRun(2625);
    exhaustedRelicState.tower.level = 10;
    exhaustedRelicState.tower.relics = acd.RELICS.map(relic => ({ id: relic.id, name: relic.name, desc: relic.desc }));
    const fallbackChoices = acd.generateUpgradeChoices(exhaustedRelicState);
    expect(fallbackChoices).toHaveLength(3);
    expect(fallbackChoices.every(choice => choice.kind !== 'relic')).toBe(true);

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

    ['laserUnlock', 'droneUnlock', 'mineUnlock', 'auraUnlock', 'sniperUnlock', 'stormUnlock', 'burstOdinUnlock', 'nebulaCloudUnlock', 'nPulseUnlock', 'chakramUnlock', 'bladeUnlock', 'mortarUnlock', 'aegisUnlock'].forEach(id => {
      expect(acd.applyUpgrade(state, id, 'rare')).toBe(true);
    });

    acd.spawnEnemy(state, 'tank', { x: 180, y: 0 });
    acd.spawnEnemy(state, 'basic', { x: 210, y: 20 });
    acd.spawnEnemy(state, 'basic', { x: 230, y: -20 });
    state.pressure = 10;
    acd.updateCombat(state, 0.05);

    expect(state.beams.length).toBeGreaterThan(0);
    expect(state.bullets.some(bullet => ['drones', 'chakram', 'railgun', 'storm', 'burstOdin', 'nebulaCloud'].includes(bullet.family))).toBe(true);
    expect(state.bullets.some(bullet => bullet.family === 'storm' && bullet.effect === 'stormConduit')).toBe(true);
    expect(state.bullets.some(bullet => bullet.family === 'nebulaCloud' && bullet.effect === 'nebulaCloud')).toBe(true);
    expect(state.mines.length).toBeGreaterThan(0);
    expect(state.mines.some(mine => mine.family === 'nPulse' && mine.activeProjectile)).toBe(true);
    expect(acd.deriveBuildName(state)).not.toBe('Awakening Core');
  });

  test('Burst Odin fires three straight shots in a row instead of a wide spread', () => {
    const acd = loadRuntime();
    const state = acd.createRun(1212, { width: 960, height: 640 }, 'laser');
    state.time = acd.OPENING.protectedSeconds + 1;
    state.spawnTimer = 999;
    state.mutationTimer = 999;
    state.bossTimer = 999;
    expect(acd.applyUpgrade(state, 'burstOdinUnlock', 'common')).toBe(true);
    state.tower.burstOdinTimer = 0;
    acd.spawnEnemy(state, 'tank', { x: 240, y: 80 });

    acd.updateCombat(state, 0.05);

    const odinShots = state.bullets.filter(bullet => bullet.family === 'burstOdin');
    expect(odinShots).toHaveLength(3);

    const base = odinShots[0];
    odinShots.forEach(shot => {
      const velocityCross = base.vx * shot.vy - base.vy * shot.vx;
      const positionCross = base.vx * (shot.y - state.center.y) - base.vy * (shot.x - state.center.x);
      expect(Math.abs(velocityCross)).toBeLessThan(0.00001);
      expect(Math.abs(positionCross)).toBeLessThan(0.00001);
      expect(base.vx * shot.vx + base.vy * shot.vy).toBeGreaterThan(0);
    });
  });

  test('N-Pulse projectile mines keep moving outward after launch', () => {
    const acd = loadRuntime();
    const state = acd.createRun(1313, { width: 960, height: 640 }, 'laser');
    state.time = acd.OPENING.protectedSeconds + 1;
    state.spawnTimer = 999;
    state.mutationTimer = 999;
    state.bossTimer = 999;
    expect(acd.applyUpgrade(state, 'nPulseUnlock', 'common')).toBe(true);
    state.tower.nPulseTimer = 0;

    acd.updateCombat(state, 0.05);

    const mine = state.mines.find(item => item.family === 'nPulse' && item.activeProjectile);
    expect(mine).toEqual(expect.objectContaining({
      outwardX: expect.any(Number),
      outwardY: expect.any(Number),
      projectileSpeed: expect.any(Number)
    }));

    let previousDistance = Math.hypot(mine.x - state.center.x, mine.y - state.center.y);
    for (let i = 0; i < 12; i++) {
      acd.updateCombat(state, 0.05);
      const distance = Math.hypot(mine.x - state.center.x, mine.y - state.center.y);
      expect(distance).toBeGreaterThan(previousDistance);
      expect(Math.hypot(mine.vx, mine.vy)).toBeGreaterThanOrEqual(mine.minProjectileSpeed);
      previousDistance = distance;
    }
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

  test('railgun never fires extra bullets above its fire rate and recovers invalid timers', () => {
    const acd = loadRuntime();
    const state = acd.createRun(6363, { width: 960, height: 640 });
    state.time = acd.OPENING.protectedSeconds + 1;
    state.spawnTimer = 999;
    state.mutationTimer = 999;
    state.bossTimer = 999;
    state.tower.fireRate = 1000;
    state.tower.fireTimer = -0.05;
    expect(acd.applyUpgrade(state, 'railgunPierce', 'common')).toBe(true);
    acd.spawnEnemy(state, 'boss', { x: 220, y: 0 });

    acd.updateCombat(state, 0.05);

    const railgunBullets = state.bullets.filter(bullet => bullet.family === 'railgun');
    expect(railgunBullets).toHaveLength(1);
    expect(railgunBullets[0].pierce).toBeGreaterThan(0);
    expect(Number.isFinite(state.tower.fireTimer)).toBe(true);
    expect(state.tower.fireTimer).toBeGreaterThan(0);
    expect(state.tower.fireRate).toBe(acd.MAX_RAILGUN_FIRE_RATE);

    acd.updateCombat(state, 0.01);
    expect(state.bullets.filter(bullet => bullet.family === 'railgun')).toHaveLength(1);

    state.bullets = [];
    state.tower.fireRate = NaN;
    state.tower.fireTimer = NaN;

    acd.updateCombat(state, 0.05);

    expect(state.bullets.filter(bullet => bullet.family === 'railgun')).toHaveLength(1);
    expect(Number.isFinite(state.tower.fireRate)).toBe(true);
    expect(Number.isFinite(state.tower.fireTimer)).toBe(true);
    expect(state.tower.fireTimer).toBeGreaterThan(0);
  });

  test('railgun fire-rate talents clamp stale cooldowns and keep shooting through infinite ranks', () => {
    const acd = loadRuntime();
    const state = acd.createRun(6464, { width: 960, height: 640 });
    state.mode = 'levelUp';
    state.tower.arcaneShards = 1000000;
    state.tower.fireTimer = 4;

    for (let i = 0; i < 120; i++) {
      expect(acd.purchaseTalent(state, 'railgun', 'fireRate')).toBe(true);
      expect(Number.isFinite(state.tower.fireRate)).toBe(true);
      expect(Number.isFinite(state.tower.fireTimer)).toBe(true);
      expect(state.tower.fireTimer).toBeLessThanOrEqual(acd.railgunCooldown(state));
    }

    expect(acd.talentRank(state, 'railgun', 'fireRate')).toBe(120);
    expect(state.tower.fireRate).toBeLessThanOrEqual(acd.MAX_RAILGUN_FIRE_RATE);
    expect(state.tower.fireTimer).toBeLessThanOrEqual(acd.railgunCooldown(state));

    state.mode = 'playing';
    state.time = acd.OPENING.protectedSeconds + 1;
    state.spawnTimer = 999;
    state.mutationTimer = 999;
    state.bossTimer = 999;
    state.tower.fireTimer = 0;
    acd.spawnEnemy(state, 'boss', { x: 220, y: 0 });

    acd.updateCombat(state, 0.05);

    expect(state.bullets.some(bullet => bullet.family === 'railgun')).toBe(true);
    expect(Number.isFinite(state.tower.fireTimer)).toBe(true);
    expect(state.tower.fireRate).toBeLessThanOrEqual(acd.MAX_RAILGUN_FIRE_RATE);
  });

  test('null moth suppression cannot silence the only owned railgun', () => {
    const acd = loadRuntime();
    const state = acd.createRun(6565, { width: 960, height: 640 });
    state.time = acd.OPENING.protectedSeconds + 1;
    state.spawnTimer = 999;
    state.mutationTimer = 999;
    state.bossTimer = 999;
    const moth = acd.spawnEnemy(state, 'nullMoth', { x: 260, y: 0 });
    moth.suppressedFamily = 'railgun';
    acd.updateEnemies(state, 0.05);

    expect(state.suppressedFamilies.has('railgun')).toBe(false);

    acd.spawnEnemy(state, 'boss', { x: 220, y: 0 });
    acd.updateCombat(state, 0.05);

    expect(state.bullets.some(bullet => bullet.family === 'railgun')).toBe(true);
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

    const hpAfterHit = state.tower.hp;
    state.enemyShots.push({
      x: 460,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 5,
      damage: 99,
      color: acd.PALETTE.enemy.red,
      life: 0.01,
      source: 'expired-test'
    });
    acd.updateEnemyShots(state, 0.05);

    expect(state.enemyShots).toHaveLength(0);
    expect(state.tower.hp).toBe(hpAfterHit);
  });

  test('enemy resistance fields reduce matching family damage paths', () => {
    const acd = loadRuntime();
    const state = acd.createRun(6161, { width: 960, height: 640 });
    state.time = 140;
    const normal = acd.spawnEnemy(state, 'basic', { x: 120, y: 0 });
    const hexproof = acd.spawnEnemy(state, 'hexproof', { x: 140, y: 0 });
    normal.hp = 100;
    normal.maxHp = 100;
    hexproof.hp = 100;
    hexproof.maxHp = 100;

    acd.damageEnemy(state, normal, 20, { family: 'aura', noText: true });
    acd.damageEnemy(state, hexproof, 20, { family: 'aura', noText: true });

    expect(normal.hp).toBe(80);
    expect(hexproof.hp).toBe(91);

    const adaptive = acd.spawnEnemy(state, 'basic', { x: 160, y: 0 });
    adaptive.hp = 100;
    adaptive.maxHp = 100;
    adaptive.adaptiveResist = 0.25;
    state.familyDamageDealt = { railgun: 300, laser: 20 };
    expect(acd.dominantDamageFamily(state)).toBe('railgun');

    acd.damageEnemy(state, adaptive, 40, { family: 'railgun', noText: true });
    expect(adaptive.hp).toBe(70);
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
    expect(state.shardOrbs.reduce((sum, orb) => sum + orb.value, 0)).toBeGreaterThan(0);
    expect(state.tower.arcaneShards).toBe(0);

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

  test('arcane shard drops spawn collectible orbs and scale with threat', () => {
    const acd = loadRuntime();
    const low = acd.createRun(4747, { width: 960, height: 640 });
    const high = acd.createRun(4747, { width: 960, height: 640 });
    high.threat = 9;
    const lowBoss = acd.spawnEnemy(low, 'boss', { x: 120, y: 0 });
    const highBoss = acd.spawnEnemy(high, 'boss', { x: 120, y: 0 });

    const lowAmount = acd.maybeDropArcaneShards(low, lowBoss);
    const highAmount = acd.maybeDropArcaneShards(high, highBoss);
    expect(lowAmount).toBeGreaterThan(0);
    expect(highAmount).toBeGreaterThan(lowAmount);
    expect(low.tower.arcaneShards).toBe(0);
    expect(high.tower.arcaneShards).toBe(0);
    expect(low.shardOrbs.reduce((sum, orb) => sum + orb.value, 0)).toBe(lowAmount);
    expect(high.shardOrbs.reduce((sum, orb) => sum + orb.value, 0)).toBe(highAmount);

    low.shardOrbs.forEach(orb => {
      orb.x = 0;
      orb.y = 0;
    });
    acd.updateShardOrbs(low, 0.05);
    expect(low.tower.arcaneShards).toBe(lowAmount);
    expect(low.shardOrbs).toHaveLength(0);

    const repeat = acd.createRun(4747, { width: 960, height: 640 });
    const repeatBoss = acd.spawnEnemy(repeat, 'boss', { x: 120, y: 0 });
    expect(acd.maybeDropArcaneShards(repeat, repeatBoss)).toBe(lowAmount);
  });

  test('arcane shard pity prevents long early dry streaks', () => {
    const acd = loadRuntime();
    const state = acd.createRun(4848, { width: 960, height: 640 });
    const originalRandom = state.rng.random;
    state.rng.random = () => 1;
    const enemy = { type: 'basic', x: 0, y: 0, radius: 10 };

    for (let i = 0; i < 9; i++) {
      expect(acd.maybeDropArcaneShards(state, enemy)).toBe(0);
    }

    const guaranteed = acd.maybeDropArcaneShards(state, enemy);
    expect(guaranteed).toBeGreaterThan(0);
    expect(state.tower.arcaneShards).toBe(0);
    expect(state.shardOrbs.reduce((sum, orb) => sum + orb.value, 0)).toBe(guaranteed);
    expect(state.tower.shardPity).toBe(0);
    state.rng.random = originalRandom;
  });

  test('late-game build pressure scales enemies only after a strong build comes online', () => {
    const acd = loadRuntime();
    const baseline = acd.createRun(4949, { width: 960, height: 640 });
    const strong = acd.createRun(4949, { width: 960, height: 640 });

    baseline.time = 160;
    strong.time = 160;
    Object.keys(strong.weaponFamilies).forEach(familyId => {
      strong.weaponFamilies[familyId].owned = true;
      strong.weaponFamilies[familyId].level = 5;
    });
    strong.weaponTalents = {
      railgun: { damage: 6, fireRate: 5, projectiles: 4 },
      laser: { focus: 4, range: 4 },
      blades: { count: 4 }
    };
    strong.tower.relics = [{ id: 'testRelic' }, { id: 'testRelic2' }];

    expect(acd.buildPressureScale(baseline)).toBe(1);
    expect(acd.buildPressureScale(strong)).toBeGreaterThan(1);

    const normalEnemy = acd.spawnEnemy(baseline, 'tank', { x: 120, y: 0 });
    const scaledEnemy = acd.spawnEnemy(strong, 'tank', { x: 120, y: 0 });
    expect(scaledEnemy.maxHp).toBeGreaterThan(normalEnemy.maxHp);
    expect(scaledEnemy.damage).toBeGreaterThan(normalEnemy.damage);

    const protectedState = acd.createRun(5050, { width: 960, height: 640 });
    protectedState.time = acd.OPENING.protectedSeconds - 1;
    protectedState.weaponFamilies.railgun.level = 99;
    expect(acd.buildPressureScale(protectedState)).toBe(1);
  });

  test('total damage dealt is tracked and displayed in the top HUD', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const app = acd.bootstrap(context.document, context.window);
    app.startRun(4545);
    app.state.time = acd.OPENING.protectedSeconds + 1;
    expect(app.state.tower.shield).toBe(0);
    expect(app.state.tower.maxShield).toBe(0);

    const enemy = acd.spawnEnemy(app.state, 'tank', { x: 120, y: 0 });
    enemy.shield = 5;
    const expectedDamage = enemy.hp + enemy.shield;
    acd.damageEnemy(app.state, enemy, 999, { family: 'test' });
    acd.updateHud(app.state, app.hud);

    expect(app.state.totalDamageDealt).toBeCloseTo(expectedDamage, 5);
    expect(app.hud.damageText.textContent).toBe(String(Math.floor(expectedDamage)));
    expect(app.hud.hpText.textContent).toBe(`${Math.ceil(app.state.tower.hp)} / ${Math.ceil(app.state.tower.maxHp)}`);
    expect(app.hud.vitalityPanel.classList.contains('shield-active')).toBe(false);

    acd.applyUpgrade(app.state, 'shieldMatrix', 'common');
    acd.updateHud(app.state, app.hud);
    expect(app.hud.shieldText.textContent).toBe(`${Math.ceil(app.state.tower.shield)} / ${Math.ceil(app.state.tower.maxShield)}`);
    expect(app.hud.vitalityPanel.classList.contains('shield-active')).toBe(true);

    app.state.tower.shield = 0;
    acd.updateHud(app.state, app.hud);
    expect(app.hud.vitalityPanel.classList.contains('shield-active')).toBe(false);
  });

  test('start menu selection launches the chosen starter and restart returns to selection', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const app = acd.bootstrap(context.document, context.window);
    const laserCard = app.dom.starterCards.find(card => card.dataset.starterWeapon === 'laser');

    expect(app.dom.startBtn.textContent).toBe('Start With Railgun');
    laserCard.click();
    expect(app.dom.startBtn.textContent).toBe('Start With Laser');
    expect(laserCard.classList.contains('selected')).toBe(true);

    app.dom.startBtn.click();
    expect(acd.hasFamily(app.state, 'laser')).toBe(true);
    expect(acd.hasFamily(app.state, 'railgun')).toBe(false);
    expect(app.dom.startOverlay.classList.contains('show')).toBe(false);

    app.state.mode = 'gameOver';
    app.dom.gameOverOverlay.classList.add('show');
    app.dom.restartBtn.click();
    expect(app.dom.startOverlay.classList.contains('show')).toBe(true);
    expect(app.dom.gameOverOverlay.classList.contains('show')).toBe(false);
    expect(app.state.mode).toBe('gameOver');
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

  test('tower side panel treats weapon and relic copy as text content', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const app = acd.bootstrap(context.document, context.window);
    app.startRun(1010);

    acd.WEAPON_FAMILIES.railgun.name = '<img src=x onerror=alert(1)>';
    app.state.tower.relics.push({
      id: '<script>bad()</script>',
      name: '<strong>Not markup</strong>',
      desc: '<script>nope()</script>'
    });
    acd.updateHud(app.state, app.hud);

    expect(app.hud.towerStatsList.querySelector('img')).toBeNull();
    expect(app.hud.relicStatsList.querySelector('strong')).toBeNull();
    expect(app.hud.relicStatsList.querySelector('script')).toBeNull();
    expect(app.hud.towerStatsList.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(app.hud.relicStatsList.textContent).toContain('<strong>Not markup</strong>');
    expect(app.hud.relicStatsList.textContent).toContain('<script>nope()</script>');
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

  test('talent tree rendering uses text nodes and reflects shard affordability', () => {
    const context = loadBootstrapContext();
    const acd = context.window.NeonArcaneCoreDefense;
    const dom = acd.getOverlayDom(context.document);
    const state = acd.createRun(7474, { width: 960, height: 640 });
    state.mode = 'levelUp';
    state.tower.arcaneShards = 20.00000004;
    acd.WEAPON_FAMILIES.railgun.name = '<img src=x onerror=alert(1)>';
    acd.WEAPON_TALENT_TREES.railgun.branches[0].name = '<strong>Bad</strong>';
    acd.WEAPON_TALENT_TREES.railgun.branches[0].desc = '<script>nope()</script>';

    acd.renderUpgradeOverlay(state, dom, jest.fn(), jest.fn());

    expect(dom.talentPanel.querySelector('img')).toBeNull();
    expect(dom.talentPanel.querySelector('strong')).toBeNull();
    expect(dom.talentPanel.querySelector('script')).toBeNull();
    expect(dom.talentPanel.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(dom.talentPanel.textContent).toContain('<strong>Bad</strong>');
    expect(dom.talentPanel.textContent).toContain('<script>nope()</script>');
    expect(dom.talentPanel.textContent).toContain('Arcane Shards: 20');
    expect(dom.talentPanel.textContent).not.toContain('20.00000004');
    expect(dom.talentPanel.querySelector('.talentRank.affordable')).not.toBeNull();
    expect(dom.talentPanel.querySelectorAll('.talentBranch')[0].querySelectorAll('.talentRank')).toHaveLength(5);
    expect(dom.talentPanel.querySelector('.talentStatLine').textContent).not.toBe('');
    expect(dom.talentPanel.textContent).toContain('Inf 1');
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
