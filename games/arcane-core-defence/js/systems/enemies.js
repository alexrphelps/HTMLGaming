(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;
  const CONFIG = acd.CONFIG;

  function activeMutationCount(state, id) {
    return state.mutations.filter(mutation => mutation.id === id).length;
  }

  function mutationMultiplier(state, id, perStack) {
    return 1 + activeMutationCount(state, id) * perStack;
  }

  function enemyScale(state) {
    return 1 + state.time * 0.012 + Math.max(0, state.level - 1) * 0.075;
  }

  function createEnemy(state, type, point, bonusScale) {
    const data = acd.ENEMY_TYPES[type] || acd.ENEMY_TYPES.basic;
    const scale = (bonusScale || enemyScale(state));
    const shielded = activeMutationCount(state, 'voidShields') > 0 && state.rng.next() < 0.22;
    const enemy = {
      id: state.nextId++,
      type,
      name: data.name,
      x: point.x,
      y: point.y,
      vx: 0,
      vy: 0,
      hp: Math.ceil(data.hp * scale * mutationMultiplier(state, 'crystalCarapace', 0.28)),
      maxHp: 0,
      shield: shielded ? Math.ceil(data.hp * 0.45) : 0,
      speed: data.speed * mutationMultiplier(state, 'quickenedHorde', 0.16),
      damage: data.damage,
      radius: data.radius,
      xp: data.xp,
      color: data.color,
      sides: data.sides,
      splits: data.splits || 0,
      regen: activeMutationCount(state, 'regrowthSignal') * 1.7,
      volatile: activeMutationCount(state, 'volatileShells') > 0 && state.rng.next() < 0.18,
      splitOnDeath: type === 'splitter' || (activeMutationCount(state, 'fractureSpores') > 0 && state.rng.next() < 0.16),
      slowTimer: 0,
      burnTimer: 0,
      boss: type === 'boss'
    };
    enemy.maxHp = enemy.hp;
    return enemy;
  }

  function spawnPoint(state) {
    const side = state.rng.int(0, 3);
    const pad = CONFIG.arena.edgePadding;
    if (side === 0) return { x: state.rng.range(0, CONFIG.arena.width), y: -pad };
    if (side === 1) return { x: CONFIG.arena.width + pad, y: state.rng.range(0, CONFIG.arena.height) };
    if (side === 2) return { x: state.rng.range(0, CONFIG.arena.width), y: CONFIG.arena.height + pad };
    return { x: -pad, y: state.rng.range(0, CONFIG.arena.height) };
  }

  function weightedEnemyType(state) {
    const minutes = state.time / 60;
    const pool = Object.keys(acd.ENEMY_TYPES)
      .filter(type => type !== 'boss')
      .map(type => ({ type, data: acd.ENEMY_TYPES[type] }));
    return state.rng.weighted(pool, entry => {
      let weight = entry.data.weight;
      if (entry.type === 'tank') weight += minutes * 0.08;
      if (entry.type === 'fast') weight += minutes * 0.05;
      if (entry.type === 'splitter') weight += Math.max(0, minutes - 0.6) * 0.07;
      if (entry.type === 'swarm' && activeMutationCount(state, 'swarmMandate') > 0) weight += 0.45;
      return weight;
    }).type;
  }

  function spawnEnemy(state, type, point, bonusScale) {
    if (state.enemies.length >= CONFIG.caps.enemies) return null;
    const enemy = createEnemy(state, type || weightedEnemyType(state), point || spawnPoint(state), bonusScale);
    state.enemies.push(enemy);
    return enemy;
  }

  function spawnWave(state, count, forcedType) {
    const spawned = [];
    for (let i = 0; i < count; i++) {
      const enemy = spawnEnemy(state, forcedType);
      if (enemy) spawned.push(enemy);
    }
    return spawned;
  }

  function spawnBoss(state) {
    const boss = spawnEnemy(state, 'boss', spawnPoint(state), 1 + state.time * 0.014 + state.bossesDefeated * 0.35);
    if (boss) {
      acd.pushLog(state, 'Boss arrival: a corrupted sigil enters the void.');
      if (activeMutationCount(state, 'escortProtocol') > 0) {
        spawnWave(state, 4 + activeMutationCount(state, 'escortProtocol') * 2, 'fast');
      }
    }
    return boss;
  }

  function updateSpawning(state, dt) {
    state.spawnClock -= dt;
    const interval = Math.max(
      CONFIG.spawn.minimumInterval,
      CONFIG.spawn.baseInterval - state.time * CONFIG.spawn.pressureRamp
    );
    if (state.spawnClock <= 0) {
      const swarm = activeMutationCount(state, 'swarmMandate');
      const count = 1 + Math.floor(state.time / 75) + (swarm && state.rng.next() < 0.42 ? 3 : 0);
      spawnWave(state, count);
      state.spawnClock = interval * state.rng.range(0.74, 1.2);
    }

    state.bossClock -= dt;
    if (state.bossClock <= 0) {
      spawnBoss(state);
      state.bossClock = Math.max(32, CONFIG.spawn.bossInterval - state.bossesDefeated * 4);
    }
  }

  acd.activeMutationCount = activeMutationCount;
  acd.createEnemy = createEnemy;
  acd.spawnEnemy = spawnEnemy;
  acd.spawnWave = spawnWave;
  acd.spawnBoss = spawnBoss;
  acd.updateSpawning = updateSpawning;
})(typeof window !== 'undefined' ? window : globalThis);
