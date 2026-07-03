(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;
  const CONFIG = acd.CONFIG;

  function xpForLevel(level) {
    return Math.floor(CONFIG.leveling.base + Math.pow(level, CONFIG.leveling.power) * CONFIG.leveling.scale);
  }

  function createRun(seed) {
    const rng = new acd.Rng(seed || Date.now());
    return {
      seed: rng.seed,
      rng,
      mode: 'menu',
      time: 0,
      level: 1,
      xp: 0,
      xpToNext: xpForLevel(1),
      kills: 0,
      bossesDefeated: 0,
      upgradeCount: 0,
      shotCount: 0,
      spawnClock: CONFIG.spawn.firstDelay,
      mutationClock: CONFIG.mutation.firstAt,
      bossClock: CONFIG.spawn.bossInterval,
      nextId: 1,
      pendingUpgrades: [],
      currentMutation: null,
      finalStats: null,
      center: { x: CONFIG.arena.width / 2, y: CONFIG.arena.height / 2 },
      tower: createTower(),
      buildTags: {},
      upgrades: {},
      enemies: [],
      projectiles: [],
      xpOrbs: [],
      particles: [],
      beams: [],
      effects: [],
      mutations: [],
      log: ['Reality breach contained by one newborn core.']
    };
  }

  function createTower() {
    return {
      hp: CONFIG.tower.maxHp,
      maxHp: CONFIG.tower.maxHp,
      shield: CONFIG.tower.maxShield,
      maxShield: CONFIG.tower.maxShield,
      shieldDelay: 0,
      damage: CONFIG.tower.damage,
      fireRate: CONFIG.tower.fireRate,
      fireCooldown: 0,
      projectileSpeed: CONFIG.tower.projectileSpeed,
      range: CONFIG.tower.range,
      projectiles: 1,
      pierce: 0,
      splitChance: 0,
      explosionRadius: 0,
      chainChance: 0,
      critChance: CONFIG.tower.critChance,
      critMultiplier: CONFIG.tower.critMultiplier,
      beamEvery: 0,
      droneCount: 0,
      droneDamage: 9,
      droneCooldown: 0,
      auraRadius: 0,
      auraDamage: 0,
      slowAura: 0,
      regen: 0,
      xpGain: 1,
      magnetRadius: CONFIG.xp.magnetRadius,
      magnetSpeed: CONFIG.xp.magnetSpeed,
      damagePerKill: 0
    };
  }

  function pushLog(state, text) {
    state.log.unshift(text);
    state.log = state.log.slice(0, 5);
  }

  function collectXP(state, amount) {
    state.xp += amount * state.tower.xpGain;
    while (state.xp >= state.xpToNext && state.mode === 'playing') {
      state.xp -= state.xpToNext;
      state.level += 1;
      state.xpToNext = xpForLevel(state.level);
      state.mode = 'levelUp';
      state.pendingUpgrades = acd.generateUpgradeChoices(state);
      pushLog(state, `Level ${state.level}: the core demands a new pattern.`);
    }
  }

  function damageTower(state, amount, source) {
    const tower = state.tower;
    tower.shieldDelay = CONFIG.tower.shieldRegenDelay;
    if (tower.shield > 0) {
      const blocked = Math.min(tower.shield, amount);
      tower.shield -= blocked;
      amount -= blocked;
      state.lastHitSource = source || 'the horde';
    }
    if (amount > 0) {
      tower.hp = Math.max(0, tower.hp - amount);
      state.lastHitSource = source || 'the horde';
    }
    if (tower.hp <= 0 && state.mode !== 'gameOver') {
      endRun(state);
    }
  }

  function endRun(state) {
    state.mode = 'gameOver';
    state.finalStats = {
      time: state.time,
      level: state.level,
      kills: state.kills,
      bossesDefeated: state.bossesDefeated,
      upgrades: state.upgradeCount,
      title: acd.deriveBuildTitle(state),
      reason: state.lastHitSource || 'the horde'
    };
    pushLog(state, `${state.finalStats.title} fell after ${Math.floor(state.time)} seconds.`);
  }

  acd.createRun = createRun;
  acd.createTower = createTower;
  acd.xpForLevel = xpForLevel;
  acd.collectXP = collectXP;
  acd.damageTower = damageTower;
  acd.endRun = endRun;
  acd.pushLog = pushLog;
})(typeof window !== 'undefined' ? window : globalThis);
