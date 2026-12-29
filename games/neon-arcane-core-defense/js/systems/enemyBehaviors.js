(function installNeonArcaneCoreDefenseEnemyBehaviors(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function hasType(...types) {
    return enemy => types.includes(enemy.type);
  }

  function hasFlag(flag) {
    return enemy => Boolean(enemy[flag]);
  }

  function addSuppressionSources(state) {
    const families = state.weaponFamilies || {};
    let activeCount = 0;
    let onlyActive = null;
    for (const family in families) {
      if (acd.hasFamily(state, family)) {
        activeCount++;
        onlyActive = family;
      }
    }

    const enemies = state.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (enemy.type === 'nullMoth' && enemy.suppressedFamily) {
        if (activeCount <= 1 && onlyActive === enemy.suppressedFamily) continue;
        state.suppressedFamilies.add(enemy.suppressedFamily);
      }
    }
    if (acd.mutationLevel(state, 'jammedLeylines')) state.suppressedFamilies.add('laser');
    state.droneStatic = !!acd.mutationLevel(state, 'droneStatic');
  }

  function fireEnemyVolley(state, enemy, center) {
    const baseAngle = Math.atan2(center.y - enemy.y, center.x - enemy.x);
    const count = enemy.shotCount || 1;
    const spread = enemy.shotSpread || 0;

    for (let s = 0; s < count; s++) {
      const offset = count === 1 ? 0 : -spread / 2 + spread * (s / (count - 1));
      const angle = baseAngle + offset;
      state.enemyShots.push({
        x: enemy.x,
        y: enemy.y,
        vx: Math.cos(angle) * enemy.shotSpeed,
        vy: Math.sin(angle) * enemy.shotSpeed,
        radius: enemy.shotRadius,
        damage: enemy.damage * enemy.shotDamageMult,
        color: enemy.color,
        life: enemy.shotLife,
        source: enemy.type
      });
    }

    enemy.shotTimer = enemy.shotCooldown;
  }

  const isSupportShield = hasType('warden', 'shieldbearer');
  const isHealerType = hasType('healer');
  const isHealerFlag = hasFlag('healer');
  const isBlinker = hasType('phaser', 'blink');
  const isLeecher = hasType('leecher');
  const isRanged = hasFlag('ranged');
  const isBossSpawner = hasType('boss', 'harbinger');

  const SUPPORT_RANGE_SQ = 145 * 145;
  const HEAL_RANGE_SQ = 150 * 150;

  const behaviors = {
    supportShield: {
      applies: isSupportShield,
      update(state, enemy, dt) {
        enemy.supportTimer -= dt;
        if (enemy.supportTimer > 0) return;
        const enemies = state.enemies;
        for (let i = 0; i < enemies.length; i++) {
          const ally = enemies[i];
          if (ally.id === enemy.id) continue;
          const dx = ally.x - enemy.x;
          const dy = ally.y - enemy.y;
          if (dx * dx + dy * dy < SUPPORT_RANGE_SQ) {
            ally.shield = Math.max(ally.shield || 0, ally.maxHp * 0.2);
          }
        }
        enemy.supportTimer = 2.2;
      }
    },
    healer: {
      applies: enemy => isHealerType(enemy) || isHealerFlag(enemy),
      update(state, enemy, dt) {
        const enemies = state.enemies;
        let wounded = null;
        let lowestRatio = 1;
        for (let i = 0; i < enemies.length; i++) {
          const ally = enemies[i];
          if (ally.id === enemy.id || ally.hp >= ally.maxHp) continue;
          const dx = ally.x - enemy.x;
          const dy = ally.y - enemy.y;
          if (dx * dx + dy * dy < HEAL_RANGE_SQ) {
            const ratio = ally.hp / ally.maxHp;
            if (ratio < lowestRatio) {
              lowestRatio = ratio;
              wounded = ally;
            }
          }
        }
        if (wounded) wounded.hp = Math.min(wounded.maxHp, wounded.hp + (7 + state.threat) * dt);
      }
    },
    blink: {
      applies: isBlinker,
      update(state, enemy, dt, context) {
        enemy.blinkTimer -= dt;
        if (enemy.blinkTimer > 0 || context.distance <= 120) return;
        const jump = Math.min(120, context.distance - 95);
        enemy.x += (context.dx / context.distance) * jump;
        enemy.y += (context.dy / context.distance) * jump;
        acd.addFloatText(state, enemy.x, enemy.y - 18, 'BLINK', acd.PALETTE.enemy.orange, 11);
        enemy.blinkTimer = acd.mutationLevel(state, 'blinkFever') ? 2.1 : 3.6;
      }
    },
    leeching: {
      applies: isLeecher,
      update(state, enemy, dt, context) {
        if (context.distance >= 118 || state.tower.shield <= 0) return;
        const drained = Math.min(state.tower.shield, (4 + state.threat * 0.25) * dt);
        state.tower.shield -= drained;
        enemy.shield = Math.min(enemy.maxHp * 0.35, (enemy.shield || 0) + drained);
      }
    },
    rangedVolley: {
      applies: isRanged,
      wantsMovement: (state, enemy, context) => context.distance >= enemy.shotRange,
      update(state, enemy, dt, context) {
        if (context.distance >= enemy.shotRange) return;
        enemy.shotTimer -= dt;
        if (enemy.shotTimer <= 0) fireEnemyVolley(state, enemy, context.center);
      }
    },
    bossSpawner: {
      applies: isBossSpawner,
      update(state, enemy, dt) {
        enemy.spawnTimer -= dt;
        if (enemy.spawnTimer > 0) return;
        const spawnCount = 2 + Math.floor(state.threat / 4);
        for (let s = 0; s < spawnCount; s++) {
          acd.spawnEnemy(state, state.rng.random() < 0.6 ? 'swarm' : 'basic', {
            x: enemy.x + state.rng.range(26, -26),
            y: enemy.y + state.rng.range(26, -26)
          });
        }
        enemy.spawnTimer = enemy.type === 'harbinger' ? 3.7 : 4.4;
      }
    }
  };

  const behaviorList = Object.values(behaviors);
  const movementBehaviors = behaviorList.filter(behavior => typeof behavior.wantsMovement === 'function');

  function movementAllowed(state, enemy, context) {
    for (let i = 0; i < movementBehaviors.length; i++) {
      const behavior = movementBehaviors[i];
      if (behavior.applies(enemy) && !behavior.wantsMovement(state, enemy, context)) {
        return false;
      }
    }
    return true;
  }

  function updateEnemyBehaviors(state, enemy, dt, context) {
    for (let i = 0; i < behaviorList.length; i++) {
      const behavior = behaviorList[i];
      if (behavior.applies(enemy)) behavior.update(state, enemy, dt, context);
    }
  }

  acd.ENEMY_BEHAVIORS = behaviors;
  acd.addSuppressionSources = addSuppressionSources;
  acd.fireEnemyVolley = fireEnemyVolley;
  acd.enemyMovementAllowed = movementAllowed;
  acd.updateEnemyBehaviors = updateEnemyBehaviors;
})(typeof window !== 'undefined' ? window : globalThis);
