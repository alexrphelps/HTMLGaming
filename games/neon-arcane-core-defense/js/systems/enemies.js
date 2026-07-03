(function installNeonArcaneCoreDefenseEnemies(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function mutationLevel(state, id) {
    return state.activeMutations.filter(mutation => mutation.id === id).length;
  }

  function syncDrones(state) {
    while (state.drones.length < state.tower.droneCount) {
      state.drones.push({
        angle: state.rng.range(acd.TAU),
        radius: 58 + state.drones.length * 14,
        cooldown: state.rng.range(0.5)
      });
    }
  }

  function visibleWorldBounds(state, margin) {
    const pad = margin || 0;
    const halfWidth = state.bounds.width / 2;
    const halfHeight = state.bounds.height / 2;
    return {
      left: -halfWidth - pad,
      right: halfWidth + pad,
      top: -halfHeight - pad,
      bottom: halfHeight + pad
    };
  }

  function pickWeightedType(state) {
    const time = state.time;
    const weights = [['basic', time < acd.OPENING.protectedSeconds ? 94 : 70]];

    if (time > 16) weights.push(['swarm', 3 + time / 42]);
    if (time > 28) weights.push(['fast', 3 + time / 34]);
    if (time > 60) weights.push(['glider', Math.max(0, (time - 48) / 24)]);
    if (time > 68) weights.push(['tank', Math.max(0, (time - 58) / 24)]);
    if (time > 76) weights.push(['warden', Math.max(0, (time - 70) / 32)]);
    if (time > 82) weights.push(['splitter', Math.max(0, (time - 72) / 30)]);
    if (time > 88 || mutationLevel(state, 'blinkFever')) weights.push(['phaser', Math.max(2, (time - 80) / 34)]);
    if (time > 96) weights.push(['leecher', Math.max(0, (time - 88) / 36)]);
    if (time > 108) weights.push(['artillery', Math.max(0, (time - 98) / 40)]);
    if (time > 116) weights.push(['nullMoth', Math.max(0, (time - 108) / 45)]);
    if (time > 135) weights.push(['harbinger', Math.max(0, (time - 126) / 90)]);
    if (time > 102 && mutationLevel(state, 'shields')) weights.push(['shieldbearer', 10]);
    if (time > 108 && mutationLevel(state, 'regen')) weights.push(['healer', 9]);
    if (time > 116) weights.push(['blink', Math.max(0, (time - 106) / 36)]);
    if (time > 120 && mutationLevel(state, 'hexproofStrain')) weights.push(['hexproof', 12]);
    if (time > 96 && mutationLevel(state, 'fractureBloom')) weights.push(['carrier', 12]);
    if (mutationLevel(state, 'splitters') && time > 70) weights.push(['splitter', 14]);
    if (mutationLevel(state, 'shieldChoir') && time > 95) weights.push(['warden', 12]);

    const total = weights.reduce((sum, weight) => sum + weight[1], 0);
    let roll = state.rng.range(total);

    for (const [type, weight] of weights) {
      roll -= weight;
      if (roll <= 0) return type;
    }

    return 'basic';
  }

  function spawnEnemy(state, type, opts) {
    const spawnType = type || pickWeightedType(state);
    const options = opts || {};
    if (state.time < acd.OPENING.protectedSeconds && acd.OPENING.forbiddenEnemies.includes(spawnType)) {
      return spawnEnemy(state, 'basic', options);
    }
    const margin = 36;
    const bounds = visibleWorldBounds(state, margin);
    const side = state.rng.int(4);
    let x;
    let y;

    if (side === 0) {
      x = state.rng.range(bounds.right, bounds.left);
      y = bounds.top;
    } else if (side === 1) {
      x = bounds.right;
      y = state.rng.range(bounds.bottom, bounds.top);
    } else if (side === 2) {
      x = state.rng.range(bounds.right, bounds.left);
      y = bounds.bottom;
    } else {
      x = bounds.left;
      y = state.rng.range(bounds.bottom, bounds.top);
    }

    if (options.x !== undefined) {
      x = options.x;
      y = options.y;
    }

    const base = acd.ENEMY_TYPES[spawnType] || acd.ENEMY_TYPES.basic;
    const earlyEase = state.time < acd.OPENING.protectedSeconds ? 0.55 + state.time / 300 : 1;
    const difficulty = (0.74 + Math.max(0, state.time - 45) / 135 + state.threat * 0.05) * earlyEase;
    const packBonus = mutationLevel(state, 'coordinatedPack') ? 1.08 : 1;
    const haste = mutationLevel(state, 'haste') ? 1.14 : 1;
    const armor = mutationLevel(state, 'armor') ? 1.17 : 1;
    const shielded = (mutationLevel(state, 'shields') || mutationLevel(state, 'shieldChoir')) && state.time > acd.OPENING.protectedSeconds ? 0.25 : 0;
    const enemy = {
      id: state.rng.id('enemy'),
      type: spawnType,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: base.radius,
      speed: base.speed * haste * packBonus,
      hp: base.hp * difficulty * armor,
      maxHp: base.hp * difficulty * armor,
      damage: base.damage + state.threat * (base.boss ? 1.5 : spawnType === 'tank' ? 0.9 : spawnType === 'splitter' ? 0.75 : spawnType === 'swarm' ? 0.4 : 0.65),
      xp: base.xp,
      color: base.color,
      shape: base.shape,
      shield: 0,
      regen: mutationLevel(state, 'regen') ? 0.6 + state.threat * 0.04 : 0,
      slowImmune: Boolean(base.slowImmune),
      auraResist: base.auraResist || 0,
      orbit: Boolean(base.orbit),
      healer: Boolean(base.healer),
      carrier: Boolean(base.carrier),
      elite: state.time > acd.OPENING.protectedSeconds && (options.elite || (mutationLevel(state, 'eliteGeometry') && state.rng.random() < 0.1)),
      adaptiveResist: mutationLevel(state, 'adaptive') ? 0.08 : 0,
      touchTimer: 0,
      supportTimer: 0,
      shotTimer: state.rng.range(2.8, 1.2),
      blinkTimer: spawnType === 'phaser' || base.blink ? state.rng.range(2.8, 1.1) : 0,
      suppressedFamily: null,
      counterFamily: null,
      spawnTimer: state.rng.range(1.2, 0.4),
      explodeOnDeath: mutationLevel(state, 'exploders') > 0
    };

    if (enemy.elite) {
      enemy.hp *= 1.7;
      enemy.maxHp *= 1.7;
      enemy.damage *= 1.25;
      enemy.xp *= 1.7;
      enemy.color = '#ffffff';
    }

    if (spawnType === 'boss' || spawnType === 'harbinger') {
      enemy.regen = 0.8 + state.threat * 0.06;
    }
    if (spawnType === 'nullMoth') {
      const active = Object.keys(state.weaponFamilies).filter(family => acd.hasFamily(state, family));
      enemy.suppressedFamily = active.length ? state.rng.pick(active) : 'railgun';
    }
    if (spawnType === 'harbinger') {
      const active = Object.keys(state.weaponFamilies).filter(family => acd.hasFamily(state, family));
      enemy.counterFamily = active.length ? state.rng.pick(active) : 'railgun';
    }
    if (shielded) enemy.shield = enemy.maxHp * shielded;

    state.enemies.push(enemy);
    return enemy;
  }

  function damageTower(state, amount) {
    let remaining = amount;
    const tower = state.tower;

    if (state.time < acd.OPENING.invulnerableSeconds) {
      if (state.rng.random() < 0.38) {
        acd.addFloatText(state, state.center.x + state.rng.range(42, -42), state.center.y - 52 + state.rng.range(16, -16), 'AEGIS', '#68f5ff', 12);
      }
      return;
    }

    if (state.time < acd.OPENING.protectedSeconds) remaining *= 0.28;
    if (mutationLevel(state, 'brittleRunes') && tower.shield <= 0) remaining *= 1.18;

    if (tower.shield > 0) {
      const absorbed = Math.min(tower.shield, remaining);
      tower.shield -= absorbed;
      remaining -= absorbed;
      if (acd.hasEvolution(state, 'aegis', 'radiantBastion')) {
        tower.aegisTimer = Math.min(tower.aegisTimer, 0.1);
      }
    }

    if (remaining > 0) tower.hp -= remaining;
    if (state.time < acd.OPENING.protectedSeconds && tower.hp < acd.OPENING.safeHpFloor) {
      tower.hp = acd.OPENING.safeHpFloor;
      if (acd.triggerSafetyPulse) acd.triggerSafetyPulse(state, 'OPENING AEGIS');
    }
    state.shakePower = Math.max(state.shakePower || 0, 4 + remaining * 0.06);
  }

  function updateEnemyShots(state, dt) {
    for (let i = state.enemyShots.length - 1; i >= 0; i--) {
      const shot = state.enemyShots[i];
      shot.life -= dt;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;

      if (Math.hypot(shot.x - state.center.x, shot.y - state.center.y) < 42 || shot.life <= 0) {
        damageTower(state, shot.damage);
        acd.addFloatText(state, state.center.x, state.center.y - 44, `-${Math.round(shot.damage)}`, '#ff9f4d', 12);
        state.enemyShots.splice(i, 1);
      }
    }
  }

  function updateEnemies(state, dt) {
    const center = state.center;
    let pressure = 0;
    state.suppressedFamilies = new Set();

    for (const enemy of state.enemies) {
      if (enemy.type === 'nullMoth' && enemy.suppressedFamily) {
        state.suppressedFamilies.add(enemy.suppressedFamily);
      }
    }
    if (mutationLevel(state, 'jammedLeylines')) {
      state.suppressedFamilies.add('laser');
    }
    if (mutationLevel(state, 'droneStatic')) {
      state.droneStatic = true;
    } else {
      state.droneStatic = false;
    }

    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const enemy = state.enemies[i];
      const dx = center.x - enemy.x;
      const dy = center.y - enemy.y;
      const distance = Math.hypot(dx, dy) || 1;
      let slow = 1;

      enemy.slowTimer = Math.max(0, (enemy.slowTimer || 0) - dt);
      enemy.stormMarked = Math.max(0, (enemy.stormMarked || 0) - dt);

      if (!enemy.slowImmune && state.tower.slowField > 0 && distance < 170 + state.tower.slowField * 170) slow = 1 - state.tower.slowField;
      if (!enemy.slowImmune && enemy.slowTimer > 0) slow = Math.min(slow, 0.62);
      if (enemy.orbit && distance < 260) {
        enemy.x += (-dy / distance) * enemy.speed * 0.55 * dt;
        enemy.y += (dx / distance) * enemy.speed * 0.55 * dt;
      }

      if (enemy.type === 'warden' || enemy.type === 'shieldbearer') {
        enemy.supportTimer -= dt;
        if (enemy.supportTimer <= 0) {
          for (const ally of state.enemies) {
            if (ally.id !== enemy.id && Math.hypot(ally.x - enemy.x, ally.y - enemy.y) < 145) {
              ally.shield = Math.max(ally.shield || 0, ally.maxHp * 0.2);
            }
          }
          enemy.supportTimer = 2.2;
        }
      }

      if (enemy.type === 'healer' || enemy.healer) {
        const wounded = state.enemies
          .filter(ally => ally.id !== enemy.id && ally.hp < ally.maxHp && Math.hypot(ally.x - enemy.x, ally.y - enemy.y) < 150)
          .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
        if (wounded) wounded.hp = Math.min(wounded.maxHp, wounded.hp + (7 + state.threat) * dt);
      }

      if (enemy.type === 'phaser' || enemy.type === 'blink') {
        enemy.blinkTimer -= dt;
        if (enemy.blinkTimer <= 0 && distance > 120) {
          const jump = Math.min(120, distance - 95);
          enemy.x += (dx / distance) * jump;
          enemy.y += (dy / distance) * jump;
          acd.addFloatText(state, enemy.x, enemy.y - 18, 'BLINK', '#d78bff', 11);
          enemy.blinkTimer = mutationLevel(state, 'blinkFever') ? 2.1 : 3.6;
        }
      }

      if (enemy.type === 'leecher' && distance < 118 && state.tower.shield > 0) {
        const drained = Math.min(state.tower.shield, (4 + state.threat * 0.25) * dt);
        state.tower.shield -= drained;
        enemy.shield = Math.min(enemy.maxHp * 0.35, (enemy.shield || 0) + drained);
      }

      if (enemy.type === 'artillery' && distance < 330) {
        enemy.shotTimer -= dt;
        if (enemy.shotTimer <= 0) {
          const angle = Math.atan2(center.y - enemy.y, center.x - enemy.x);
          state.enemyShots.push({
            x: enemy.x,
            y: enemy.y,
            vx: Math.cos(angle) * 145,
            vy: Math.sin(angle) * 145,
            radius: 5,
            damage: enemy.damage * 1.1,
            color: '#ff9f4d',
            life: 4.2
          });
          enemy.shotTimer = 3.2;
        }
      } else {
        enemy.x += (dx / distance) * enemy.speed * slow * dt;
        enemy.y += (dy / distance) * enemy.speed * slow * dt;
      }

      if (enemy.regen > 0 && enemy.hp > 0) {
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + enemy.regen * dt);
      }

      if (enemy.type === 'boss' || enemy.type === 'harbinger') {
        enemy.spawnTimer -= dt;
        if (enemy.spawnTimer <= 0) {
          for (let s = 0; s < 2 + Math.floor(state.threat / 4); s++) {
            spawnEnemy(state, state.rng.random() < 0.6 ? 'swarm' : 'basic', {
              x: enemy.x + state.rng.range(26, -26),
              y: enemy.y + state.rng.range(26, -26)
            });
          }
          enemy.spawnTimer = enemy.type === 'harbinger' ? 3.7 : 4.4;
        }
      }

      if (distance < 210) pressure += 1;
      if (distance < 125) pressure += 2;

      if (distance < 62 + enemy.radius) {
        pressure += 4;
        enemy.touchTimer -= dt;
        if (enemy.touchTimer <= 0) {
          damageTower(state, enemy.damage);
          enemy.touchTimer = 0.55;
          acd.addFloatText(state, center.x + state.rng.range(38, -38), center.y + state.rng.range(38, -38), `-${Math.round(enemy.damage)}`, '#ff4d7d', 13);

          if (mutationLevel(state, 'exploders') && !acd.ENEMY_TYPES[enemy.type].boss && state.rng.random() < 0.15) {
            acd.explode(state, enemy.x, enemy.y, 46, enemy.damage * 1.4, '#ff4d7d', true);
            acd.killEnemy(state, enemy, false);
          }
        }
      }
    }

    updateEnemyShots(state, dt);
    state.pressure = pressure;
  }

  acd.mutationLevel = mutationLevel;
  acd.syncDrones = syncDrones;
  acd.visibleWorldBounds = visibleWorldBounds;
  acd.pickWeightedType = pickWeightedType;
  acd.spawnEnemy = spawnEnemy;
  acd.damageTower = damageTower;
  acd.updateEnemyShots = updateEnemyShots;
  acd.updateEnemies = updateEnemies;
})(typeof window !== 'undefined' ? window : globalThis);
