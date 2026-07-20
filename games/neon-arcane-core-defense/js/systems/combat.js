(function installNeonArcaneCoreDefenseCombat(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function addFloatText(state, x, y, text, color, size) {
    state.floatTexts.push({ x, y, text, color, size: size || 12, life: 1.1, maxLife: 1.1 });
  }

  function sparkle(state, x, y, color, scale) {
    const particleScale = scale || 1;
    state.particles.push({
      type: 'spark',
      x,
      y,
      vx: state.rng.range(60, -60) * particleScale,
      vy: state.rng.range(60, -60) * particleScale,
      life: state.rng.range(0.36, 0.14),
      maxLife: 0.36,
      color: color || '#68f5ff',
      size: state.rng.range(2.2, 0.8) * particleScale
    });
  }

  function muzzleSpark(state, x, y, angle, color) {
    state.particles.push({
      type: 'spark',
      x,
      y,
      vx: state.rng.range(10, -10),
      vy: state.rng.range(10, -10),
      life: 0.16,
      maxLife: 0.16,
      color: color || acd.PALETTE.player.blue,
      size: state.rng.range(1.8, 0.7)
    });
  }

  function bulletTrail(state, bullet) {
    state.particles.push({
      type: 'trail',
      x: bullet.x,
      y: bullet.y,
      life: 0.12,
      maxLife: 0.12,
      color: bullet.color,
      size: Math.max(1.2, bullet.radius * 0.42)
    });
  }

  function burst(state, x, y, count, color, scale) {
    const burstScale = scale || 1;
    for (let i = 0; i < count; i++) {
      const angle = state.rng.range(acd.TAU);
      const speed = state.rng.range(150, 25) * burstScale;
      state.particles.push({
        type: 'spark',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: state.rng.range(0.7, 0.22),
        maxLife: 0.7,
        color,
        size: state.rng.range(3.2, 1) * burstScale
      });
    }
  }

  function dronePos(state, drone) {
    return {
      x: state.center.x + Math.cos(drone.angle) * drone.radius,
      y: state.center.y + Math.sin(drone.angle) * drone.radius
    };
  }

  function effectiveRange(state, range) {
    return acd.mutationLevel(state, 'arcaneFog') ? range * 0.84 : range;
  }

  function findTarget(state, range, origin) {
    const point = origin || state.center;
    const targetRange = effectiveRange(state, range);
    let best = null;
    let bestDistance = Infinity;

    for (const enemy of state.enemies) {
      const distance = Math.hypot(enemy.x - point.x, enemy.y - point.y);
      if (distance < targetRange && distance < bestDistance) {
        best = enemy;
        bestDistance = distance;
      }
    }

    return best;
  }

  function strongestEnemy(state) {
    let best = null;
    let hp = -1;

    for (const enemy of state.enemies) {
      const effectiveHp = enemy.hp + enemy.shield;
      if (effectiveHp > hp) {
        best = enemy;
        hp = effectiveHp;
      }
    }

    return best;
  }

  function nearestEnemy(state, from, range, excludeSet) {
    const excluded = excludeSet || new Set();
    let best = null;
    let bestDistance = Infinity;

    for (const enemy of state.enemies) {
      if (excluded.has(enemy.id)) continue;
      const distance = Math.hypot(enemy.x - from.x, enemy.y - from.y);
      if (distance < range && distance < bestDistance) {
        best = enemy;
        bestDistance = distance;
      }
    }

    return best;
  }

  function fireBullet(state, x, y, target, damage, opts) {
    const options = opts || {};
    const angle = Math.atan2(target.y - y, target.x - x);

    state.bullets.push({
      x,
      y,
      vx: Math.cos(angle) * (options.speed || state.tower.bulletSpeed),
      vy: Math.sin(angle) * (options.speed || state.tower.bulletSpeed),
      radius: options.radius || 4,
      damage,
      color: options.color || acd.PALETTE.player.blue,
      life: options.life || 2.4,
      pierce: options.pierce || 0,
      ricochet: options.ricochet || 0,
      family: options.family || 'railgun',
      effect: options.effect || null,
      chain: options.chain || 0,
      auraRadius: options.auraRadius || 0,
      dps: options.dps || 0,
      slowStrength: options.slowStrength || 0,
      noCollision: !!options.noCollision,
      explosive: options.explosive || 0,
      explosiveDamage: options.explosiveDamage || 0,
      hit: new Set()
    });
    acd.playSound(state, 'shot', options.family === 'chakram' ? 1.35 : 1);
  }

  function muzzleFlash(state, angle) {
    const x = state.center.x + Math.cos(angle) * 18;
    const y = state.center.y + Math.sin(angle) * 18;
    muzzleSpark(state, x, y, angle, acd.PALETTE.player.blue);
    state.beams.push({
      x1: state.center.x + Math.cos(angle) * 8,
      y1: state.center.y + Math.sin(angle) * 8,
      x2: x,
      y2: y,
      life: 0.08,
      maxLife: 0.08,
      color: acd.PALETTE.player.blue,
      width: 2
    });
  }

  function updateTower(state, dt) {
    const tower = state.tower;

    if (tower.regen > 0) tower.hp = Math.min(tower.maxHp, tower.hp + tower.regen * dt);
    if (tower.maxShield > 0 && tower.shieldRegen > 0) tower.shield = Math.min(tower.maxShield, tower.shield + tower.shieldRegen * dt);
    if (acd.hasEvolution(state, 'drones', 'guardianSwarm') && state.drones.length > 0) {
      tower.shield = Math.min(Math.max(tower.maxShield || 0, tower.shield), tower.shield + state.drones.length * 0.45 * dt);
    }
    if (acd.hasEvolution(state, 'aura', 'arcaneFortress') && state.pressure > 8) {
      tower.shield = Math.min(Math.max(tower.maxShield || 0, tower.shield), tower.shield + 2.2 * dt);
    }

    Object.keys(acd.WEAPON_HANDLERS || {}).forEach(familyId => {
      const handler = acd.WEAPON_HANDLERS[familyId];
      if (handler.timerField && Number.isFinite(tower[handler.timerField])) {
        tower[handler.timerField] -= dt;
      }
      if (acd.isFamilyActive(state, familyId) && (!handler.canFire || handler.canFire(state))) {
        handler.update(state, dt);
      }
    });
  }

  function triggerSafetyPulse(state, label) {
    for (const enemy of [...state.enemies]) {
      const dx = enemy.x - state.center.x;
      const dy = enemy.y - state.center.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance < acd.OPENING.safetyPulseRadius + enemy.radius) {
        damageEnemy(state, enemy, acd.OPENING.safetyPulseDamage + state.tower.damage * 1.15, { noText: true, source: 'aegis', family: 'aegis' });
        enemy.x += (dx / distance) * 34;
        enemy.y += (dy / distance) * 34;
      }
    }

    addFloatText(state, state.center.x, state.center.y - 112, label || 'AEGIS PULSE', '#68f5ff', 16);
    state.beams.push({ x1: state.center.x - 85, y1: state.center.y, x2: state.center.x + 85, y2: state.center.y, life: 0.22, maxLife: 0.22, color: '#68f5ff', width: 5 });
    burst(state, state.center.x, state.center.y, 32, '#68f5ff', 1.2);
    acd.playSound(state, 'pulse', 1.7);
    state.safetyPulseTimer = acd.OPENING.safetyPulseCooldown;
  }

  function updateEarlySafety(state, dt) {
    if (state.time >= acd.OPENING.protectedSeconds) return;

    state.safetyPulseTimer -= dt;

    if ((state.pressure || 0) >= 8 && state.safetyPulseTimer <= 0) {
      triggerSafetyPulse(state, 'AEGIS PULSE');
    }
  }

  function updateBullets(state, dt) {
    const bounds = acd.visibleWorldBounds(state, 120);
    for (let i = state.bullets.length - 1; i >= 0; i--) {
      const bullet = state.bullets[i];
      bullet.life -= dt;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (state.rng.random() < 0.25) bulletTrail(state, bullet);

      if (bullet.effect === 'nebulaCloud' && bullet.auraRadius > 0) {
        for (const enemy of state.enemies) {
          const distance = Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y);
          if (distance < bullet.auraRadius + enemy.radius) {
            damageEnemy(state, enemy, (bullet.dps || bullet.damage) * dt, { noText: true, source: 'nebulaCloud', family: 'nebulaCloud' });
            if (!enemy.slowImmune) {
              enemy.slowTimer = Math.max(enemy.slowTimer || 0, 0.45);
              enemy.bladeSlowStrength = Math.max(enemy.bladeSlowStrength || 0, bullet.slowStrength || 0.38);
            }
            if (state.rng.random() < 0.08) sparkle(state, enemy.x, enemy.y, acd.PALETTE.player.purple, 0.8);
          }
        }
      }

      let remove = bullet.life <= 0 || bullet.x < bounds.left || bullet.x > bounds.right || bullet.y < bounds.top || bullet.y > bounds.bottom;
      if (bullet.noCollision) {
        if (remove) state.bullets.splice(i, 1);
        continue;
      }

      for (const enemy of state.enemies) {
        if (bullet.hit.has(enemy.id)) continue;
        const distance = Math.hypot(bullet.x - enemy.x, bullet.y - enemy.y);
        if (distance < bullet.radius + enemy.radius) {
          bullet.hit.add(enemy.id);
          let damage = bullet.damage;
          const crit = state.rng.random() < state.tower.critChance;
          if (crit) damage *= state.tower.critMult;

          damageEnemy(state, enemy, damage, {
            crit,
            explosive: bullet.explosive || 0,
            explosiveDamage: bullet.explosiveDamage,
            family: bullet.family
          });

          if (bullet.effect === 'stormConduit') {
            chainLightning(state, enemy, bullet.chain || 0);
          }

          if (bullet.pierce > 0) {
            bullet.pierce--;
          } else if (bullet.ricochet > 0) {
            const next = nearestEnemy(state, enemy, 240, bullet.hit);
            if (next) {
              const angle = Math.atan2(next.y - bullet.y, next.x - bullet.x);
              const speed = Math.hypot(bullet.vx, bullet.vy);
              bullet.vx = Math.cos(angle) * speed;
              bullet.vy = Math.sin(angle) * speed;
              bullet.ricochet--;
            } else {
              remove = true;
            }
          } else {
            remove = true;
          }
          break;
        }
      }

      if (remove) state.bullets.splice(i, 1);
    }
  }

  function dominantDamageFamily(state) {
    const totals = state.familyDamageDealt || {};
    let bestFamily = null;
    let bestAmount = 0;

    Object.keys(totals).forEach(family => {
      if (totals[family] > bestAmount) {
        bestFamily = family;
        bestAmount = totals[family];
      }
    });

    return bestFamily;
  }

  function effectiveEnemyDamage(state, enemy, amount, options) {
    let result = amount;
    const family = options.family;

    if (family === 'aura' && enemy.auraResist > 0) {
      result *= 1 - acd.clamp(enemy.auraResist, 0, 0.95);
    }
    if (family && enemy.adaptiveResist > 0 && dominantDamageFamily(state) === family) {
      result *= 1 - acd.clamp(enemy.adaptiveResist, 0, 0.95);
    }

    return result;
  }

  function recordFamilyDamage(state, family, amount) {
    if (!family || amount <= 0) return;
    state.familyDamageDealt = state.familyDamageDealt || {};
    state.familyDamageDealt[family] = (state.familyDamageDealt[family] || 0) + amount;
  }

  function damageEnemy(state, enemy, amount, opts) {
    const options = opts || {};
    let remaining = amount;
    let dealt = 0;

    if (!enemy || enemy.hp <= 0) return;

    remaining = effectiveEnemyDamage(state, enemy, remaining, options);

    if (enemy.type === 'harbinger' && enemy.counterFamily && options.family === enemy.counterFamily) {
      remaining *= 0.65;
      enemy.counteredHits = (enemy.counteredHits || 0) + 1;
    }

    if (enemy.shield > 0) {
      const shieldPierce = acd.hasEvolution(state, 'railgun', 'phaseLance') && options.family === 'railgun' ? 0.45 : 0;
      const pierceDamage = remaining * shieldPierce;
      const absorbed = Math.min(enemy.shield, remaining - pierceDamage);
      enemy.shield -= absorbed;
      remaining -= absorbed;
      dealt += absorbed;
      if (pierceDamage > 0) {
        const hpBeforePierce = Math.max(0, enemy.hp);
        enemy.hp -= pierceDamage;
        dealt += Math.min(hpBeforePierce, pierceDamage);
      }
      if (absorbed > 0) sparkle(state, enemy.x, enemy.y, '#68f5ff', 1.3);
    }

    if (remaining > 0) {
      const hpBefore = Math.max(0, enemy.hp);
      enemy.hp -= remaining;
      dealt += Math.min(hpBefore, remaining);
    }
    state.totalDamageDealt = (state.totalDamageDealt || 0) + Math.max(0, dealt);
    recordFamilyDamage(state, options.family, Math.max(0, dealt));
    if (!options.noText) {
      addFloatText(state, enemy.x, enemy.y - enemy.radius - 12, options.crit ? 'CRIT' : Math.round(remaining), options.crit ? '#d9a6ff' : '#eafcff', options.crit ? 15 : 11);
    }
    if (options.explosive) {
      explode(state, enemy.x, enemy.y, options.explosive, options.explosiveDamage || state.tower.damage * state.tower.explosive, '#b36cff', false, enemy.id, options.family);
    }
    if (options.chain) chainLightning(state, enemy, options.chain);
    if (enemy.hp <= 0) killEnemy(state, enemy, true);
  }

  function chainLightning(state, source, jumps) {
    let current = source;
    const used = new Set([source.id]);

    for (let i = 0; i < jumps; i++) {
      const next = nearestEnemy(state, current, 170 + acd.familyLevel(state, 'storm') * 8, used);
      if (!next) break;
      used.add(next.id);
      state.beams.push({ x1: current.x, y1: current.y, x2: next.x, y2: next.y, life: 0.14, maxLife: 0.14, color: '#68f5ff', width: 2 });
      acd.playSound(state, 'beam', 0.75);
      damageEnemy(state, next, state.tower.damage * 0.42, { noText: true, source: 'chain', family: 'storm' });
      current = next;
    }
  }

  function explode(state, x, y, radius, damage, color, harmsTower, ignoreId, family) {
    state.particles.push({ type: 'ring', x, y, r: 2, max: radius, life: 0.35, maxLife: 0.35, color });
    burst(state, x, y, 18, color, 1.8);
    acd.playSound(state, 'blast', radius > 58 ? 1.45 : 1);

    for (const enemy of [...state.enemies]) {
      if (enemy.id === ignoreId) continue;
      const distance = Math.hypot(enemy.x - x, enemy.y - y);
      if (distance < radius + enemy.radius) {
        damageEnemy(state, enemy, damage * (1 - distance / (radius + enemy.radius)) + damage * 0.25, { noText: true, source: 'explosion', family: family || 'mortar' });
      }
    }

    if (harmsTower) {
      const distance = Math.hypot(state.center.x - x, state.center.y - y);
      if (distance < radius + 52) acd.damageTower(state, damage * 0.9);
    }
  }

  function updateActiveMineProjectile(state, mine, dt) {
    const outwardX = Number.isFinite(mine.outwardX) ? mine.outwardX : (mine.vx || 0);
    const outwardY = Number.isFinite(mine.outwardY) ? mine.outwardY : (mine.vy || 0);
    const magnitude = Math.hypot(outwardX, outwardY) || 1;
    const directionX = outwardX / magnitude;
    const directionY = outwardY / magnitude;
    const currentSpeed = Math.hypot(mine.vx || 0, mine.vy || 0);
    const speed = Math.max(mine.minProjectileSpeed || 0, mine.projectileSpeed || 0, currentSpeed);

    mine.outwardX = directionX;
    mine.outwardY = directionY;
    mine.projectileSpeed = speed;
    mine.vx = directionX * speed;
    mine.vy = directionY * speed;
    mine.x += mine.vx * dt;
    mine.y += mine.vy * dt;
    if (state.rng.random() < 0.3) sparkle(state, mine.x, mine.y, mine.color || acd.PALETTE.player.teal, 0.65);
  }

  function updateMines(state, dt) {
    for (let i = state.mines.length - 1; i >= 0; i--) {
      const mine = state.mines[i];
      mine.life -= dt;
      mine.arm -= dt;
      if (mine.activeProjectile) {
        updateActiveMineProjectile(state, mine, dt);
      }

      if (mine.pull && mine.arm <= 0) {
        for (const enemy of state.enemies) {
          const dx = mine.x - enemy.x;
          const dy = mine.y - enemy.y;
          const distance = Math.hypot(dx, dy) || 1;
          if (distance < 110) {
            enemy.x += (dx / distance) * 44 * dt;
            enemy.y += (dy / distance) * 44 * dt;
          }
        }
      }

      if (mine.life <= 0) {
        state.mines.splice(i, 1);
        continue;
      }

      if (mine.arm <= 0) {
        for (const enemy of state.enemies) {
          if (Math.hypot(enemy.x - mine.x, enemy.y - mine.y) < enemy.radius + (mine.activeProjectile ? mine.radius + 4 : 18)) {
            explode(state, mine.x, mine.y, mine.blastRadius || 70, mine.power, mine.color || '#b36cff', false, undefined, mine.family);
            state.mines.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  function killEnemy(state, enemy, reward) {
    const shouldReward = reward !== false;
    const index = state.enemies.indexOf(enemy);
    if (index !== -1) state.enemies.splice(index, 1);

    if (enemy.type === 'splitter') {
      for (let i = 0; i < 3; i++) {
        acd.spawnEnemy(state, 'swarm', { x: enemy.x + state.rng.range(20, -20), y: enemy.y + state.rng.range(20, -20) });
      }
    }

    if (enemy.type === 'carrier') {
      for (let i = 0; i < 2; i++) {
        acd.spawnEnemy(state, 'basic', { x: enemy.x + state.rng.range(24, -24), y: enemy.y + state.rng.range(24, -24) });
      }
    }

    if (enemy.explodeOnDeath && shouldReward) explode(state, enemy.x, enemy.y, 42, enemy.damage * 1.1, '#ff4d7d', true, enemy.id);
    burst(state, enemy.x, enemy.y, acd.ENEMY_TYPES[enemy.type] && acd.ENEMY_TYPES[enemy.type].boss ? 70 : 18, enemy.color, acd.ENEMY_TYPES[enemy.type] && acd.ENEMY_TYPES[enemy.type].boss ? 2.6 : 1.3);

    if (shouldReward) {
      state.kills++;
      if (acd.ENEMY_TYPES[enemy.type] && acd.ENEMY_TYPES[enemy.type].boss) state.bossesDefeated = (state.bossesDefeated || 0) + 1;
      acd.playSound(state, 'enemyDestroyed', acd.ENEMY_TYPES[enemy.type] && acd.ENEMY_TYPES[enemy.type].boss ? 2.2 : 1);
      if (acd.maybeDropArcaneShards) acd.maybeDropArcaneShards(state, enemy);
      dropXp(state, enemy.x, enemy.y, enemy.xp * state.tower.xpGain);
    }
  }

  function dropXp(state, x, y, value) {
    const xpValue = acd.mutationLevel(state, 'unstableXp') ? value * 1.3 : value;
    const chunks = Math.min(6, Math.max(1, Math.round(xpValue / 6)));
    for (let i = 0; i < chunks; i++) {
      const orbX = x + state.rng.range(14, -14);
      const orbY = y + state.rng.range(14, -14);
      const dx = state.center.x - orbX;
      const dy = state.center.y - orbY;
      const distance = Math.hypot(dx, dy) || 1;
      const tangent = state.rng.range(22, -22);
      const inwardSpeed = state.rng.range(125, 85);

      state.xpOrbs.push({
        x: orbX,
        y: orbY,
        value: xpValue / chunks,
        vx: (dx / distance) * inwardSpeed + (-dy / distance) * tangent,
        vy: (dy / distance) * inwardSpeed + (dx / distance) * tangent,
        life: acd.mutationLevel(state, 'unstableXp') ? 8 : 12
      });
    }
  }

  function dropShardOrbs(state, x, y, amount) {
    const count = Math.min(5, Math.max(1, Math.round(amount / 4)));
    for (let i = 0; i < count; i++) {
      const orbX = x + state.rng.range(16, -16);
      const orbY = y + state.rng.range(16, -16);
      const dx = state.center.x - orbX;
      const dy = state.center.y - orbY;
      const distance = Math.hypot(dx, dy) || 1;
      const tangent = state.rng.range(28, -28);
      const inwardSpeed = state.rng.range(118, 78);

      state.shardOrbs.push({
        x: orbX,
        y: orbY,
        value: amount / count,
        vx: (dx / distance) * inwardSpeed + (-dy / distance) * tangent,
        vy: (dy / distance) * inwardSpeed + (dx / distance) * tangent,
        life: 13
      });
    }
  }

  function collectXP(state, amount) {
    const tower = state.tower;
    tower.xp += amount;

    while (tower.xp >= tower.xpNext && state.mode === 'playing') {
      tower.xp -= tower.xpNext;
      tower.level++;
      tower.xpNext = Math.floor(tower.xpNext * 1.18 + 8);
      acd.generateUpgradeChoices(state);
      acd.playSound(state, 'levelUp', 1.8);
      state.mode = 'levelUp';
    }
  }

  function updateXp(state, dt) {
    for (let i = state.xpOrbs.length - 1; i >= 0; i--) {
      const orb = state.xpOrbs[i];
      orb.life -= dt;
      const dx = state.center.x - orb.x;
      const dy = state.center.y - orb.y;
      const distance = Math.hypot(dx, dy) || 1;

      const pull = distance < 70 || orb.life < 3 ? 300 : 190;
      orb.vx += (dx / distance) * pull * dt;
      orb.vy += (dy / distance) * pull * dt;

      orb.vx *= 0.98;
      orb.vy *= 0.98;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;

      if (distance < 34 || orb.life <= 0) {
        collectXP(state, orb.value);
        acd.playSound(state, 'xp', Math.min(1.4, 0.75 + orb.value / 14));
        sparkle(state, state.center.x + state.rng.range(28, -28), state.center.y + state.rng.range(28, -28), '#5dff9f', 1.1);
        state.xpOrbs.splice(i, 1);
      }
    }
  }

  function updateShardOrbs(state, dt) {
    for (let i = state.shardOrbs.length - 1; i >= 0; i--) {
      const orb = state.shardOrbs[i];
      orb.life -= dt;
      const dx = state.center.x - orb.x;
      const dy = state.center.y - orb.y;
      const distance = Math.hypot(dx, dy) || 1;

      const pull = distance < 76 || orb.life < 3 ? 330 : 205;
      orb.vx += (dx / distance) * pull * dt;
      orb.vy += (dy / distance) * pull * dt;

      orb.vx *= 0.98;
      orb.vy *= 0.98;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;

      if (distance < 34 || orb.life <= 0) {
        state.tower.arcaneShards = (state.tower.arcaneShards || 0) + orb.value;
        acd.playSound(state, 'xp', Math.min(1.35, 0.85 + orb.value / 10));
        sparkle(state, state.center.x + state.rng.range(28, -28), state.center.y + state.rng.range(28, -28), acd.PALETTE.player.teal, 1);
        state.shardOrbs.splice(i, 1);
      }
    }
  }

  function updateParticles(state, dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const particle = state.particles[i];
      particle.life -= dt;
      if (particle.type === 'spark') {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vx *= 0.95;
        particle.vy *= 0.95;
      }
      if (particle.type === 'trail') {
        particle.size *= 0.94;
      }
      if (particle.type === 'ring') particle.r += (particle.max - particle.r) * 7 * dt;
      if (particle.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.beams.length - 1; i >= 0; i--) {
      state.beams[i].life -= dt;
      if (state.beams[i].life <= 0) state.beams.splice(i, 1);
    }
  }

  function updateFloatTexts(state, dt) {
    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const floatText = state.floatTexts[i];
      floatText.life -= dt;
      floatText.y -= 28 * dt;
      if (floatText.life <= 0) state.floatTexts.splice(i, 1);
    }
  }

  function spawnWave(state, count) {
    const spawnCount = count || (1 + (state.time > 75 ? Math.floor(state.threat / 3) : 0) + (state.time > 55 ? acd.mutationLevel(state, 'swarm') : 0));

    if (spawnCount > 1 && acd.mutationLevel(state, 'portalBloom') && acd.pickEdgePoint) {
      const cluster = acd.pickEdgePoint(state, 36);
      for (let i = 0; i < spawnCount; i++) {
        acd.spawnEnemy(state, undefined, { x: cluster.x + state.rng.range(60, -60), y: cluster.y + state.rng.range(60, -60) });
      }
      return;
    }

    for (let i = 0; i < spawnCount; i++) acd.spawnEnemy(state);
  }

  function updateCombat(state, dt) {
    const step = Math.min(dt, 0.05);

    if (!state || state.mode !== 'playing') {
      if (state) {
        updateShardOrbs(state, step);
        updateParticles(state, step);
        updateFloatTexts(state, step);
      }
      return;
    }

    state.time += step;
    acd.updateCameraProgression(state, step);
    state.spawnTimer -= step;
    state.bossTimer -= step;

    acd.updateMutations(state, step);

    if (state.time >= acd.OPENING.firstBossAt && state.bossTimer <= 0) {
      acd.spawnEnemy(state, state.time > 135 ? 'harbinger' : 'boss');
      state.bossTimer = Math.max(48, 82 - state.threat * 1.7);
    }

    const openingRamp = acd.openingDifficultyRamp(state);
    const openingFactor = state.time < 75 ? (2.0 - state.time / 210) * (1 - openingRamp) + openingRamp : 1;
    const buildPressure = acd.buildPressureScale ? acd.buildPressureScale(state) : 1;
    const spawnInterval = Math.max(0.34, (1.55 - Math.max(0, state.time - 35) * 0.0024 - state.threat * 0.014) * openingFactor / Math.min(1.12, buildPressure));
    if (state.spawnTimer <= 0) {
      spawnWave(state, state.time < acd.OPENING.protectedSeconds ? acd.OPENING.spawnCap : undefined);
      state.spawnTimer = spawnInterval;
    }

    updateTower(state, step);
    acd.updateEnemies(state, step);
    updateEarlySafety(state, step);
    updateBullets(state, step);
    updateMines(state, step);
    updateShardOrbs(state, step);
    updateXp(state, step);
    updateParticles(state, step);
    updateFloatTexts(state, step);

    if (state.tower.hp <= 0) state.mode = 'gameOver';
  }

  acd.addFloatText = addFloatText;
  acd.sparkle = sparkle;
  acd.bulletTrail = bulletTrail;
  acd.burst = burst;
  acd.dronePos = dronePos;
  acd.findTarget = findTarget;
  acd.nearestEnemy = nearestEnemy;
  acd.strongestEnemy = strongestEnemy;
  acd.fireBullet = fireBullet;
  acd.muzzleFlash = muzzleFlash;
  acd.dominantDamageFamily = dominantDamageFamily;
  acd.effectiveEnemyDamage = effectiveEnemyDamage;
  acd.recordFamilyDamage = recordFamilyDamage;
  acd.damageEnemy = damageEnemy;
  acd.chainLightning = chainLightning;
  acd.explode = explode;
  acd.updateActiveMineProjectile = updateActiveMineProjectile;
  acd.killEnemy = killEnemy;
  acd.dropXp = dropXp;
  acd.dropShardOrbs = dropShardOrbs;
  acd.collectXP = collectXP;
  acd.updateShardOrbs = updateShardOrbs;
  acd.triggerSafetyPulse = triggerSafetyPulse;
  acd.updateParticles = updateParticles;
  acd.updateFloatTexts = updateFloatTexts;
  acd.spawnWave = spawnWave;
  acd.updateCombat = updateCombat;
})(typeof window !== 'undefined' ? window : globalThis);
