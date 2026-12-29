(function installNeonArcaneCoreDefenseCombat(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;
  const MAX_PARTICLES = 280;
  const MAX_TRAIL_THRESHOLD = 210;
  const MAX_FLOAT_TEXTS = 44;
  const MAX_BEAMS = 64;
  const MAX_XP_ORBS = 110;
  const MAX_SHARD_ORBS = 60;

  function addFloatText(state, x, y, text, color, size) {
    const fontSize = size || 12;
    const list = state.floatTexts;
    if (list.length >= MAX_FLOAT_TEXTS) {
      if (fontSize < 14) return;
      let replaceIdx = 0;
      for (let i = 0; i < list.length; i++) {
        if (list[i].size < 14) {
          replaceIdx = i;
          break;
        }
      }
      list[replaceIdx] = { x, y, text, color, size: fontSize, life: 1.1, maxLife: 1.1 };
      return;
    }
    list.push({ x, y, text, color, size: fontSize, life: 1.1, maxLife: 1.1 });
  }

  function pushBeam(state, beam) {
    if (state.beams.length >= MAX_BEAMS) {
      state.beams[0] = beam;
      return;
    }
    state.beams.push(beam);
  }

  function sparkle(state, x, y, color, scale) {
    if (state.particles.length >= MAX_PARTICLES) return;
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
    if (state.particles.length >= MAX_PARTICLES) return;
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
    if (state.particles.length >= MAX_TRAIL_THRESHOLD) return;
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
    const remaining = MAX_PARTICLES - state.particles.length;
    if (remaining <= 0) return;
    const actualCount = Math.min(count, remaining);
    const burstScale = scale || 1;
    for (let i = 0; i < actualCount; i++) {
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
    let bestDistSq = targetRange * targetRange;
    const px = point.x;
    const py = point.y;
    const enemies = state.enemies;

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      const dx = enemy.x - px;
      const dy = enemy.y - py;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        best = enemy;
        bestDistSq = distSq;
      }
    }

    return best;
  }

  function strongestEnemy(state) {
    let best = null;
    let hp = -1;
    const enemies = state.enemies;

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      const effectiveHp = enemy.hp + enemy.shield;
      if (effectiveHp > hp) {
        best = enemy;
        hp = effectiveHp;
      }
    }

    return best;
  }

  function nearestEnemy(state, from, range, excludeSet) {
    const excluded = excludeSet || null;
    let best = null;
    let bestDistSq = range * range;
    const fx = from.x;
    const fy = from.y;
    const enemies = state.enemies;

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (excluded && excluded.has(enemy.id)) continue;
      const dx = enemy.x - fx;
      const dy = enemy.y - fy;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        best = enemy;
        bestDistSq = distSq;
      }
    }

    return best;
  }

  function fireBullet(state, x, y, target, damage, opts) {
    const options = opts || {};
    const angle = Math.atan2(target.y - y, target.x - x);
    const speed = options.speed || state.tower.bulletSpeed;

    state.bullets.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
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
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = state.center.x + cos * 18;
    const y = state.center.y + sin * 18;
    muzzleSpark(state, x, y, angle, acd.PALETTE.player.blue);
    pushBeam(state, {
      x1: state.center.x + cos * 8,
      y1: state.center.y + sin * 8,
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

    const weaponHandlers = acd.WEAPON_HANDLERS || {};
    for (const familyId in weaponHandlers) {
      const handler = weaponHandlers[familyId];
      if (handler.timerField && Number.isFinite(tower[handler.timerField])) {
        tower[handler.timerField] -= dt;
      }
      if (acd.isFamilyActive(state, familyId) && (!handler.canFire || handler.canFire(state))) {
        handler.update(state, dt);
      }
    }
  }

  function triggerSafetyPulse(state, label) {
    const enemies = state.enemies;
    const cx = state.center.x;
    const cy = state.center.y;
    const baseRadius = acd.OPENING.safetyPulseRadius;
    const pulseDmg = acd.OPENING.safetyPulseDamage + state.tower.damage * 1.15;

    for (let i = enemies.length - 1; i >= 0; i--) {
      const enemy = enemies[i];
      if (!enemy) continue;
      const dx = enemy.x - cx;
      const dy = enemy.y - cy;
      const reach = baseRadius + enemy.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq < reach * reach) {
        const distance = Math.sqrt(distSq) || 1;
        damageEnemy(state, enemy, pulseDmg, { noText: true, source: 'aegis', family: 'aegis' });
        if (enemy.hp > 0) {
          enemy.x += (dx / distance) * 34;
          enemy.y += (dy / distance) * 34;
        }
      }
    }

    addFloatText(state, cx, cy - 112, label || 'AEGIS PULSE', '#68f5ff', 16);
    pushBeam(state, { x1: cx - 85, y1: cy, x2: cx + 85, y2: cy, life: 0.22, maxLife: 0.22, color: '#68f5ff', width: 5 });
    burst(state, cx, cy, 32, '#68f5ff', 1.2);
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
    const bullets = state.bullets;
    const enemies = state.enemies;

    for (let i = bullets.length - 1; i >= 0; i--) {
      const bullet = bullets[i];
      bullet.life -= dt;
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (state.rng.random() < 0.25) bulletTrail(state, bullet);

      if (bullet.effect === 'nebulaCloud' && bullet.auraRadius > 0) {
        const auraR = bullet.auraRadius;
        const cloudDmg = (bullet.dps || bullet.damage) * dt;
        const slowStr = bullet.slowStrength || 0.38;
        for (let j = enemies.length - 1; j >= 0; j--) {
          const enemy = enemies[j];
          if (!enemy) continue;
          const dx = bullet.x - enemy.x;
          const dy = bullet.y - enemy.y;
          const reach = auraR + enemy.radius;
          if (dx * dx + dy * dy < reach * reach) {
            damageEnemy(state, enemy, cloudDmg, { noText: true, source: 'nebulaCloud', family: 'nebulaCloud' });
            if (enemy.hp <= 0) continue;
            if (!enemy.slowImmune) {
              enemy.slowTimer = Math.max(enemy.slowTimer || 0, 0.45);
              enemy.bladeSlowStrength = Math.max(enemy.bladeSlowStrength || 0, slowStr);
            }
            if (state.rng.random() < 0.08) sparkle(state, enemy.x, enemy.y, acd.PALETTE.player.purple, 0.8);
          }
        }
      }

      let remove = bullet.life <= 0 || bullet.x < bounds.left || bullet.x > bounds.right || bullet.y < bounds.top || bullet.y > bounds.bottom;
      if (bullet.noCollision) {
        if (remove) {
          bullets[i] = bullets[bullets.length - 1];
          bullets.pop();
        }
        continue;
      }

      for (let j = 0; j < enemies.length; j++) {
        const enemy = enemies[j];
        if (bullet.hit.has(enemy.id)) continue;
        const dx = bullet.x - enemy.x;
        const dy = bullet.y - enemy.y;
        const reach = bullet.radius + enemy.radius;
        if (dx * dx + dy * dy < reach * reach) {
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

      if (remove) {
        bullets[i] = bullets[bullets.length - 1];
        bullets.pop();
      }
    }
  }

  function dominantDamageFamily(state) {
    const totals = state.familyDamageDealt;
    if (!totals) return null;
    if (state._dominantRef === totals && state._dominantTotal === state.totalDamageDealt && state._dominantFamily !== undefined) {
      return state._dominantFamily;
    }

    let bestFamily = null;
    let bestAmount = 0;

    for (const family in totals) {
      if (totals[family] > bestAmount) {
        bestFamily = family;
        bestAmount = totals[family];
      }
    }

    state._dominantRef = totals;
    state._dominantTotal = state.totalDamageDealt;
    state._dominantFamily = bestFamily;
    state._dominantAmount = bestAmount;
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
    if (!state.familyDamageDealt) state.familyDamageDealt = {};
    const nextVal = (state.familyDamageDealt[family] || 0) + amount;
    state.familyDamageDealt[family] = nextVal;
    if (state._dominantRef === state.familyDamageDealt && nextVal > (state._dominantAmount || 0)) {
      state._dominantFamily = family;
      state._dominantAmount = nextVal;
      state._dominantTotal = state.totalDamageDealt;
    } else {
      state._dominantRef = null;
    }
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
    const jumpRange = 170 + acd.familyLevel(state, 'storm') * 8;
    const jumpDmg = state.tower.damage * 0.42;

    for (let i = 0; i < jumps; i++) {
      const next = nearestEnemy(state, current, jumpRange, used);
      if (!next) break;
      used.add(next.id);
      pushBeam(state, { x1: current.x, y1: current.y, x2: next.x, y2: next.y, life: 0.14, maxLife: 0.14, color: '#68f5ff', width: 2 });
      acd.playSound(state, 'beam', 0.75);
      damageEnemy(state, next, jumpDmg, { noText: true, source: 'chain', family: 'storm' });
      current = next;
    }
  }

  function explode(state, x, y, radius, damage, color, harmsTower, ignoreId, family) {
    state.particles.push({ type: 'ring', x, y, r: 2, max: radius, life: 0.35, maxLife: 0.35, color });
    burst(state, x, y, 16, color, 1.7);
    acd.playSound(state, 'blast', radius > 58 ? 1.45 : 1);

    const enemies = state.enemies;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const enemy = enemies[i];
      if (!enemy || enemy.id === ignoreId || enemy.hp <= 0) continue;
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const reach = radius + enemy.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq < reach * reach) {
        const distance = Math.sqrt(distSq);
        damageEnemy(state, enemy, damage * (1 - distance / reach) + damage * 0.25, { noText: true, source: 'explosion', family: family || 'mortar' });
      }
    }

    if (harmsTower) {
      const dx = state.center.x - x;
      const dy = state.center.y - y;
      const towerReach = radius + 52;
      if (dx * dx + dy * dy < towerReach * towerReach) acd.damageTower(state, damage * 0.9);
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
    const mines = state.mines;
    const enemies = state.enemies;
    const PULL_RANGE_SQ = 110 * 110;

    for (let i = mines.length - 1; i >= 0; i--) {
      const mine = mines[i];
      mine.life -= dt;
      mine.arm -= dt;
      if (mine.activeProjectile) {
        updateActiveMineProjectile(state, mine, dt);
      }

      if (mine.pull && mine.arm <= 0) {
        for (let j = 0; j < enemies.length; j++) {
          const enemy = enemies[j];
          const dx = mine.x - enemy.x;
          const dy = mine.y - enemy.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < PULL_RANGE_SQ) {
            const distance = Math.sqrt(distSq) || 1;
            enemy.x += (dx / distance) * 44 * dt;
            enemy.y += (dy / distance) * 44 * dt;
          }
        }
      }

      if (mine.life <= 0) {
        mines[i] = mines[mines.length - 1];
        mines.pop();
        continue;
      }

      if (mine.arm <= 0) {
        const triggerExtra = mine.activeProjectile ? mine.radius + 4 : 18;
        for (let j = 0; j < enemies.length; j++) {
          const enemy = enemies[j];
          const dx = enemy.x - mine.x;
          const dy = enemy.y - mine.y;
          const reach = enemy.radius + triggerExtra;
          if (dx * dx + dy * dy < reach * reach) {
            explode(state, mine.x, mine.y, mine.blastRadius || 70, mine.power, mine.color || '#b36cff', false, undefined, mine.family);
            mines[i] = mines[mines.length - 1];
            mines.pop();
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

    const isBoss = Boolean(acd.ENEMY_TYPES[enemy.type] && acd.ENEMY_TYPES[enemy.type].boss);
    if (enemy.explodeOnDeath && shouldReward) explode(state, enemy.x, enemy.y, 42, enemy.damage * 1.1, '#ff4d7d', true, enemy.id);
    burst(state, enemy.x, enemy.y, isBoss ? 48 : 14, enemy.color, isBoss ? 2.4 : 1.2);

    if (shouldReward) {
      state.kills++;
      if (isBoss) state.bossesDefeated = (state.bossesDefeated || 0) + 1;
      acd.playSound(state, 'enemyDestroyed', isBoss ? 2.2 : 1);
      if (acd.maybeDropArcaneShards) acd.maybeDropArcaneShards(state, enemy);
      dropXp(state, enemy.x, enemy.y, enemy.xp * state.tower.xpGain);
    }
  }

  function dropXp(state, x, y, value) {
    const xpValue = acd.mutationLevel(state, 'unstableXp') ? value * 1.3 : value;
    const orbs = state.xpOrbs;
    if (orbs.length >= MAX_XP_ORBS) {
      orbs[orbs.length - 1].value += xpValue;
      return;
    }

    const chunks = Math.min(6, Math.max(1, Math.round(xpValue / 6)));
    const perChunk = xpValue / chunks;
    const life = acd.mutationLevel(state, 'unstableXp') ? 8 : 12;

    for (let i = 0; i < chunks; i++) {
      const orbX = x + state.rng.range(14, -14);
      const orbY = y + state.rng.range(14, -14);
      const dx = state.center.x - orbX;
      const dy = state.center.y - orbY;
      const distance = Math.hypot(dx, dy) || 1;
      const tangent = state.rng.range(22, -22);
      const inwardSpeed = state.rng.range(125, 85);

      orbs.push({
        x: orbX,
        y: orbY,
        value: perChunk,
        vx: (dx / distance) * inwardSpeed + (-dy / distance) * tangent,
        vy: (dy / distance) * inwardSpeed + (dx / distance) * tangent,
        life
      });
    }
  }

  function dropShardOrbs(state, x, y, amount) {
    const orbs = state.shardOrbs;
    if (orbs.length >= MAX_SHARD_ORBS) {
      orbs[orbs.length - 1].value += amount;
      return;
    }

    const count = Math.min(5, Math.max(1, Math.round(amount / 4)));
    const perOrb = amount / count;
    for (let i = 0; i < count; i++) {
      const orbX = x + state.rng.range(16, -16);
      const orbY = y + state.rng.range(16, -16);
      const dx = state.center.x - orbX;
      const dy = state.center.y - orbY;
      const distance = Math.hypot(dx, dy) || 1;
      const tangent = state.rng.range(28, -28);
      const inwardSpeed = state.rng.range(118, 78);

      orbs.push({
        x: orbX,
        y: orbY,
        value: perOrb,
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
    const orbs = state.xpOrbs;
    const cx = state.center.x;
    const cy = state.center.y;

    for (let i = orbs.length - 1; i >= 0; i--) {
      const orb = orbs[i];
      orb.life -= dt;
      const dx = cx - orb.x;
      const dy = cy - orb.y;
      const distSq = dx * dx + dy * dy;
      const distance = Math.sqrt(distSq) || 1;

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
        sparkle(state, cx + state.rng.range(28, -28), cy + state.rng.range(28, -28), '#5dff9f', 1.1);
        orbs[i] = orbs[orbs.length - 1];
        orbs.pop();
      }
    }
  }

  function updateShardOrbs(state, dt) {
    const orbs = state.shardOrbs;
    const cx = state.center.x;
    const cy = state.center.y;

    for (let i = orbs.length - 1; i >= 0; i--) {
      const orb = orbs[i];
      orb.life -= dt;
      const dx = cx - orb.x;
      const dy = cy - orb.y;
      const distSq = dx * dx + dy * dy;
      const distance = Math.sqrt(distSq) || 1;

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
        sparkle(state, cx + state.rng.range(28, -28), cy + state.rng.range(28, -28), acd.PALETTE.player.teal, 1);
        orbs[i] = orbs[orbs.length - 1];
        orbs.pop();
      }
    }
  }

  function updateParticles(state, dt) {
    const particles = state.particles;
    for (let i = particles.length - 1; i >= 0; i--) {
      const particle = particles[i];
      particle.life -= dt;
      if (particle.life <= 0) {
        particles[i] = particles[particles.length - 1];
        particles.pop();
        continue;
      }
      if (particle.type === 'spark') {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vx *= 0.95;
        particle.vy *= 0.95;
      } else if (particle.type === 'trail') {
        particle.size *= 0.94;
      } else if (particle.type === 'ring') {
        particle.r += (particle.max - particle.r) * 7 * dt;
      }
    }

    const beams = state.beams;
    for (let i = beams.length - 1; i >= 0; i--) {
      beams[i].life -= dt;
      if (beams[i].life <= 0) {
        beams[i] = beams[beams.length - 1];
        beams.pop();
      }
    }
  }

  function updateFloatTexts(state, dt) {
    const texts = state.floatTexts;
    for (let i = texts.length - 1; i >= 0; i--) {
      const floatText = texts[i];
      floatText.life -= dt;
      if (floatText.life <= 0) {
        texts[i] = texts[texts.length - 1];
        texts.pop();
        continue;
      }
      floatText.y -= 28 * dt;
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

  acd.MAX_PARTICLES = MAX_PARTICLES;
  acd.MAX_FLOAT_TEXTS = MAX_FLOAT_TEXTS;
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
