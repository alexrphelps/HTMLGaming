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
    for (const enemy of state.enemies) {
      if (enemy.type === 'nullMoth' && enemy.suppressedFamily) {
        const activeFamilies = Object.keys(state.weaponFamilies || {}).filter(family => acd.hasFamily(state, family));
        if (activeFamilies.length <= 1 && activeFamilies[0] === enemy.suppressedFamily) continue;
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

  const behaviors = {
    supportShield: {
      applies: enemy => hasType('warden', 'shieldbearer')(enemy),
      update(state, enemy, dt) {
        enemy.supportTimer -= dt;
        if (enemy.supportTimer > 0) return;
        for (const ally of state.enemies) {
          if (ally.id !== enemy.id && Math.hypot(ally.x - enemy.x, ally.y - enemy.y) < 145) {
            ally.shield = Math.max(ally.shield || 0, ally.maxHp * 0.2);
          }
        }
        enemy.supportTimer = 2.2;
      }
    },
    healer: {
      applies: enemy => hasType('healer')(enemy) || hasFlag('healer')(enemy),
      update(state, enemy, dt) {
        const wounded = state.enemies
          .filter(ally => ally.id !== enemy.id && ally.hp < ally.maxHp && Math.hypot(ally.x - enemy.x, ally.y - enemy.y) < 150)
          .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
        if (wounded) wounded.hp = Math.min(wounded.maxHp, wounded.hp + (7 + state.threat) * dt);
      }
    },
    blink: {
      applies: enemy => hasType('phaser', 'blink')(enemy),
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
      applies: hasType('leecher'),
      update(state, enemy, dt, context) {
        if (context.distance >= 118 || state.tower.shield <= 0) return;
        const drained = Math.min(state.tower.shield, (4 + state.threat * 0.25) * dt);
        state.tower.shield -= drained;
        enemy.shield = Math.min(enemy.maxHp * 0.35, (enemy.shield || 0) + drained);
      }
    },
    rangedVolley: {
      applies: hasFlag('ranged'),
      wantsMovement: (state, enemy, context) => context.distance >= enemy.shotRange,
      update(state, enemy, dt, context) {
        if (context.distance >= enemy.shotRange) return;
        enemy.shotTimer -= dt;
        if (enemy.shotTimer <= 0) fireEnemyVolley(state, enemy, context.center);
      }
    },
    bossSpawner: {
      applies: hasType('boss', 'harbinger'),
      update(state, enemy, dt) {
        enemy.spawnTimer -= dt;
        if (enemy.spawnTimer > 0) return;
        for (let s = 0; s < 2 + Math.floor(state.threat / 4); s++) {
          acd.spawnEnemy(state, state.rng.random() < 0.6 ? 'swarm' : 'basic', {
            x: enemy.x + state.rng.range(26, -26),
            y: enemy.y + state.rng.range(26, -26)
          });
        }
        enemy.spawnTimer = enemy.type === 'harbinger' ? 3.7 : 4.4;
      }
    }
  };

  function movementAllowed(state, enemy, context) {
    return Object.values(behaviors)
      .filter(behavior => behavior.applies(enemy) && behavior.wantsMovement)
      .every(behavior => behavior.wantsMovement(state, enemy, context));
  }

  function updateEnemyBehaviors(state, enemy, dt, context) {
    Object.values(behaviors).forEach(behavior => {
      if (behavior.applies(enemy)) behavior.update(state, enemy, dt, context);
    });
  }

  acd.ENEMY_BEHAVIORS = behaviors;
  acd.addSuppressionSources = addSuppressionSources;
  acd.fireEnemyVolley = fireEnemyVolley;
  acd.enemyMovementAllowed = movementAllowed;
  acd.updateEnemyBehaviors = updateEnemyBehaviors;
})(typeof window !== 'undefined' ? window : globalThis);
