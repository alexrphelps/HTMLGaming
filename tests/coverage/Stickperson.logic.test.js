const { createBrowserContext, loadBrowserScript } = require('../helpers/browserScriptHarness');

function loadStick(context, relativePath, exports) {
  return loadBrowserScript(context, `games/stickperson/js/${relativePath}`, exports);
}

function stickContext() {
  const context = createBrowserContext();
  const { GAME_CONSTANTS } = loadStick(context, 'constants.js', ['GAME_CONSTANTS']);
  context.GAME_CONSTANTS = GAME_CONSTANTS;
  return context;
}

function storageMock(initial = {}) {
  const data = { ...initial };
  return {
    getItem: jest.fn(key => data[key] || null),
    setItem: jest.fn((key, value) => {
      data[key] = String(value);
    }),
    removeItem: jest.fn(key => {
      delete data[key];
    })
  };
}

function player(overrides = {}) {
  return {
    worldX: 100,
    y: 300,
    width: 30,
    normalHeight: 60,
    crouchHeight: 30,
    crouchTransition: 0,
    ...overrides
  };
}

// Behaviour under test: Stickperson camera and score maintain simple deterministic state.
describe('Stickperson camera and score', () => {
  test('camera converts coordinates and visibility after position changes', () => {
    const context = stickContext();
    const { Camera } = loadStick(context, 'camera.js', ['Camera']);
    const camera = new Camera();
    camera.setPosition(100);
    expect([camera.worldToScreen(150, 20), camera.screenToWorld(50, 20), camera.isVisible(120, 10), camera.getBounds().left]).toEqual([
      { x: 50, y: 20 },
      { x: 150, y: 20 },
      true,
      100
    ]);
  });

  test('score adds explicit and default points then resets', () => {
    const context = stickContext();
    const { Score } = loadStick(context, 'score.js', ['Score']);
    const score = new Score();
    score.addPoints(7);
    score.addPoints();
    const beforeReset = score.getScore();
    score.reset();
    expect([beforeReset, score.getScore()]).toEqual([7 + context.GAME_CONSTANTS.COLLECTIBLES.SCORE_VALUE, 0]);
  });
});

// Behaviour under test: Stickperson objects expose non-rendering collision, lifecycle, and bounds behavior.
describe('Stickperson object logic', () => {
  afterEach(() => jest.restoreAllMocks());

  test('shared geometry exposes feet-based player bounds', () => {
    const context = stickContext();
    const bounds = context.StickpersonGeometry.getPlayerBounds(player({
      worldX: 50,
      y: 200,
      width: 40,
      normalHeight: 100,
      crouchHeight: 50,
      crouchTransition: 0.5
    }));
    expect(bounds).toEqual({
      left: 30,
      right: 70,
      top: 125,
      bottom: 200,
      centerX: 50,
      centerY: 162.5,
      width: 40,
      height: 75
    });
  });

  test('obstacles detect collision direction and standability', () => {
    const context = stickContext();
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const { Obstacle } = loadStick(context, 'obstacle.js', ['Obstacle']);
    const obstacle = new Obstacle(80, 'platform');
    const collision = obstacle.checkCollision(player({ worldX: 100, y: obstacle.y + 5 }));
    expect([collision.direction, obstacle.canStandOn(player({ worldX: 100, y: obstacle.y })), obstacle.isDangerous(), obstacle.getCenter()])
      .toEqual(['top', true, false, expect.any(Object)]);
  });

  test('bomb updates, collides, explodes, and reports active state', () => {
    const context = stickContext();
    const { Bomb } = loadStick(context, 'bomb.js', ['Bomb']);
    const bomb = new Bomb(100, 300);
    bomb.update();
    const hit = bomb.checkCollision(player());
    bomb.explode();
    expect([hit, bomb.isActive()]).toEqual([true, false]);
  });

  test('moving platforms, hazards, and powerups use player bottom coordinates consistently', () => {
    const context = stickContext();
    const { MovingPlatform } = loadStick(context, 'movingPlatform.js', ['MovingPlatform']);
    const { Hazard } = loadStick(context, 'hazard.js', ['Hazard']);
    const { PowerUp } = loadStick(context, 'powerUp.js', ['PowerUp']);
    const platformPlayer = player({ worldX: 100, y: 250, width: 30, normalHeight: 60 });
    const platform = new MovingPlatform(80, 250, 'horizontal', { player: platformPlayer });
    platform.playerOnPlatform = true;
    platform.update(context.GAME_CONSTANTS.PERFORMANCE.FRAME_TIME);
    const quicksand = new Hazard(80, 300, 'quicksand', {});
    const wind = new Hazard(40, 200, 'wind', {});
    wind.isActive = true;
    const powerUp = new PowerUp(100, 270, 'speed', {});

    expect([
      platform.canStandOn(platformPlayer),
      platformPlayer.worldX,
      quicksand.checkCollision(player({ worldX: 100, y: 300, normalHeight: 60 })).type,
      wind.checkCollision(player({ worldX: 100, y: 260, normalHeight: 60 })).type,
      powerUp.checkCollision(player({ worldX: 100, y: 300, normalHeight: 60 }))
    ]).toEqual([true, 101, 'quicksand', 'wind', true]);
  });

  test('collectibles and world collectibles collect once and cleanup behind player', () => {
    const context = stickContext();
    const { Collectible } = loadStick(context, 'collectible.js', ['Collectible']);
    const { WorldCollectible } = loadStick(context, 'worldCollectible.js', ['WorldCollectible']);
    const score = { addPoints: jest.fn() };
    const collectible = new Collectible({ canvas: { width: 500, height: 500 } });
    collectible.x = 100;
    collectible.y = 300;
    const worldCollectible = new WorldCollectible(100, 300);
    const hit = collectible.checkCollision({ x: 100, y: 300, width: 10, normalHeight: 10, crouchHeight: 10, crouchTransition: 0 });
    const worldHit = worldCollectible.checkCollision(player());
    collectible.collect(score);
    worldCollectible.collect(score);
    expect([hit, worldHit, score.addPoints.mock.calls.length, worldCollectible.shouldCleanup(10000)]).toEqual([true, true, 2, true]);
  });

  test('ash piles animate particles and eventually deactivate', () => {
    const context = stickContext();
    const { AshPile } = loadStick(context, 'ashPile.js', ['AshPile']);
    const pile = new AshPile(0, 0);
    pile.particles.forEach(particle => { particle.life = 0; });
    pile.update();
    expect(pile.isActive()).toBe(false);
  });
});

// Behaviour under test: Stickperson world bookkeeping can be tested with constructor collaborators mocked.
describe('Stickperson world logic', () => {
  test('world tracks generated chunks, cleanup, spawn chance, lookup, and removal', () => {
    const context = stickContext();
    context.Obstacle = class Obstacle { constructor(x) { this.x = x; this.y = 200; this.width = 100; } };
    context.WorldCollectible = { createRandomApple: (x, y) => ({ x, y }) };
    context.Hazard = { createRandomHazard: (x, y) => ({ x, y }) };
    context.MovingPlatform = { createRandomMovingPlatform: (x, y) => ({ x, y, width: 50 }) };
    context.PowerUp = { createRandomPowerUp: (x, y) => ({ x, y }) };
    context.UFO = { createRandomUFO: (x, y) => ({ x, y, width: 100 }) };
    context.Bomb = class Bomb { constructor(x, y) { this.x = x; this.y = y; } };
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const { World } = loadStick(context, 'world.js', ['World']);
    const world = new World({}, { player: { worldX: 0 } });
    world.generateChunk(0);
    const chunkCount = world.generatedChunks.size;
    world.collectibles.push({ x: -10000 });
    world.cleanupDistantContent(1000);
    world.obstacles.push({ x: 100, y: 200, width: 100, type: 'platform' });
    const platform = world.findNearbyPlatform(110);
    const collectible = { id: 1 };
    world.collectibles.push(collectible);
    world.removeCollectible(collectible);
    expect([chunkCount, world.collectibles.includes(collectible), Boolean(platform), world.calculateUFOSpawnChance(100000) > world.calculateUFOSpawnChance(0)])
      .toEqual([1, false, true, true]);
  });

  test('run director profiles scale hazard and reward pacing over distance', () => {
    const context = stickContext();
    const { StickpersonRunDirector } = loadStick(context, 'world.js', ['StickpersonRunDirector']);
    const director = new StickpersonRunDirector();
    const near = director.getProfile(0);
    const far = director.getProfile(context.GAME_CONSTANTS.DIRECTOR.MAX_INTENSITY_DISTANCE);

    expect([
      near.hazardMultiplier < far.hazardMultiplier,
      near.rewardMultiplier < far.rewardMultiplier,
      ['meadow', 'windfield', 'scrapyard'].includes(far.biome)
    ]).toEqual([true, true, true]);
  });

  test('spawn exclusion rejects overlapping reward and hazard content', () => {
    const context = stickContext();
    const { World } = loadStick(context, 'world.js', ['World']);
    const world = new World({}, { player: { worldX: 0 } });
    world.hazards.push({ x: 200, y: 300, width: 50, height: 30 });

    const blocked = world.addEntityIfClear('collectibles', { x: 220, y: 310, radius: 10 }, 100);
    const added = world.addEntityIfClear('collectibles', { x: 500, y: 310, radius: 10 }, 100);

    expect([blocked, added, world.collectibles.length]).toEqual([false, true, 1]);
  });
});

describe('Stickperson arcade runner systems', () => {
  test('run stats persist best score, distance, missions, and combo scoring', () => {
    const context = stickContext();
    const mockStorage = storageMock();
    context.localStorage = mockStorage;
    context.window.localStorage = mockStorage;
    const { StickpersonRunStats } = loadStick(context, 'runStats.js', ['StickpersonRunStats']);
    const stats = new StickpersonRunStats(mockStorage);

    const first = stats.recordPickup('normal', 2);
    const second = stats.recordPickup('star', 4, { comboBonus: 2 });
    stats.update(16, context.GAME_CONSTANTS.PLAYER.INITIAL_X + 950);
    stats.recordMissionCompletion(2);
    stats.finalizeRun();

    expect([
      first,
      second > 4,
      stats.combo,
      stats.best.bestScore,
      stats.best.bestDistance,
      stats.best.completedMissions,
      mockStorage.setItem.mock.calls.length > 0
    ]).toEqual([2, true, 3, stats.score, 9, 2, true]);
  });

  test('mission system progresses, completes, fails, and rotates from best count', () => {
    const context = stickContext();
    const { StickpersonRunStats } = loadStick(context, 'runStats.js', ['StickpersonRunStats']);
    const { StickpersonMissionSystem } = loadStick(context, 'missionSystem.js', ['StickpersonMissionSystem']);
    const stats = new StickpersonRunStats(storageMock());
    stats.best.completedMissions = 3;
    const missions = new StickpersonMissionSystem(stats);

    expect(missions.getMissions()[0].id).toBe(context.GAME_CONSTANTS.MISSIONS.DEFINITIONS[3].id);

    missions.recordEvent('collect', { variant: 'rotten' });
    missions.recordEvent('distance', { distance: 700 });
    missions.recordEvent('powerup', { powerUpType: 'shield' });
    missions.recordEvent('biome', { biome: 'windfield' });

    const active = missions.getMissions();
    expect([
      active[0].failed,
      active.some(mission => mission.completed),
      stats.best.completedMissions > 3
    ]).toEqual([true, true, true]);
  });

  test('new collectibles expose score, combo, symbol, and cleanup behavior', () => {
    const context = stickContext();
    const { WorldCollectible } = loadStick(context, 'worldCollectible.js', ['WorldCollectible']);
    const star = new WorldCollectible(100, 300, 'star');
    const clock = new WorldCollectible(200, 300, 'clock');
    const mystery = WorldCollectible.createRandomItem(300, 300, { biome: 'scrapyard' });

    expect([
      star.scoreValue,
      star.comboBonus,
      star.symbol,
      clock.effect,
      Boolean(mystery.variant),
      star.shouldCleanup(10000)
    ]).toEqual([3, 2, '*', 'slow', true, true]);
  });

  test('new player power-ups reset cleanly between runs', () => {
    const context = stickContext();
    const { Player } = loadStick(context, 'player.js', ['Player']);
    const playerEntity = new Player({});
    playerEntity.applyPowerUp('shield');
    playerEntity.applyPowerUp('glide');
    playerEntity.applyPowerUp('doubler');
    playerEntity.applyPowerUp('dash');

    const beforeReset = [
      playerEntity.shieldActive,
      playerEntity.glideActive,
      playerEntity.scoreDoublerActive,
      playerEntity.dashCharges
    ];
    playerEntity.resetForRun(300);

    expect([
      beforeReset,
      playerEntity.shieldActive,
      playerEntity.glideActive,
      playerEntity.scoreDoublerActive,
      playerEntity.dashCharges,
      playerEntity.powerUpTimers.shield
    ]).toEqual([[true, true, true, 2], false, false, false, 0, 0]);
  });

  test('responsive canvas scale keeps fixed canvas inside smaller viewports', () => {
    const context = stickContext();
    const { StickpersonResponsiveCanvas } = loadStick(context, 'responsiveCanvas.js', ['StickpersonResponsiveCanvas']);

    const small = StickpersonResponsiveCanvas.calculateScale(700, 500);
    const large = StickpersonResponsiveCanvas.calculateScale(1920, 1080);

    expect([
      small < 1,
      large,
      Math.round(context.GAME_CONSTANTS.CANVAS.WIDTH * small) <= 668,
      Math.round(context.GAME_CONSTANTS.CANVAS.HEIGHT * small) <= 468
    ]).toEqual([true, 1, true, true]);
  });
});

describe('Stickperson lifecycle helpers', () => {
  test('input handler removes the exact listeners it registered', () => {
    const listeners = {};
    const windowStub = {
      addEventListener: jest.fn((eventName, handler) => {
        listeners[eventName] = handler;
      }),
      removeEventListener: jest.fn()
    };
    const context = createBrowserContext({ window: windowStub });
    const { InputHandler } = loadStick(context, 'inputHandler.js', ['InputHandler']);
    const input = new InputHandler();

    listeners.keydown({ key: 'a' });
    listeners.keyup({ key: 'a' });
    input.destroy();

    expect([
      input.keys,
      windowStub.removeEventListener.mock.calls[0][0],
      windowStub.removeEventListener.mock.calls[1][0],
      windowStub.removeEventListener.mock.calls[0][1] === listeners.keydown,
      windowStub.removeEventListener.mock.calls[1][1] === listeners.keyup
    ]).toEqual([{}, 'keydown', 'keyup', true, true]);
  });
});
