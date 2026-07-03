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
      color: options.color || '#68f5ff',
      life: options.life || 2.4,
      pierce: options.pierce || 0,
      ricochet: options.ricochet || 0,
      family: options.family || 'railgun',
      hit: new Set()
    });
  }

  function muzzleFlash(state, angle) {
    burst(state, state.center.x + Math.cos(angle) * 34, state.center.y + Math.sin(angle) * 34, 3, '#68f5ff', 0.65);
  }

  function fireRailgun(state, target) {
    if (!acd.isFamilyActive(state, 'railgun')) return;
    if (acd.mutationLevel(state, 'jammedLeylines') && state.rng.random() < 0.18) return;

    const tower = state.tower;
    const baseAngle = Math.atan2(target.y - state.center.y, target.x - state.center.x);
    const bonus = acd.hasEvolution(state, 'railgun', 'starSplitter') ? 1 : 0;
    const count = tower.projectiles + bonus;
    const spread = Math.min(0.95, 0.12 * (count - 1));

    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : -spread / 2 + spread * (i / (count - 1));
      const fakeTarget = {
        x: state.center.x + Math.cos(baseAngle + offset) * 100,
        y: state.center.y + Math.sin(baseAngle + offset) * 100
      };
      fireBullet(state, state.center.x, state.center.y, fakeTarget, tower.damage, {
        speed: tower.bulletSpeed,
        color: '#68f5ff',
        radius: 4.2,
        pierce: tower.pierce,
        ricochet: tower.ricochet,
        family: 'railgun'
      });
    }

    muzzleFlash(state, baseAngle);
  }

  function updateTower(state, dt) {
    const tower = state.tower;

    if (tower.regen > 0) tower.hp = Math.min(tower.maxHp, tower.hp + tower.regen * dt);
    if (acd.hasEvolution(state, 'drones', 'guardianSwarm') && state.drones.length > 0) {
      tower.shield += state.drones.length * 0.45 * dt;
    }
    if (acd.hasEvolution(state, 'aura', 'arcaneFortress') && state.pressure > 8) {
      tower.shield += 2.2 * dt;
    }

    tower.fireTimer -= dt;
    tower.mineTimer -= dt;
    tower.sniperTimer -= dt;
    tower.stormTimer -= dt;
    tower.chakramTimer -= dt;
    tower.mortarTimer -= dt;
    tower.aegisTimer -= dt;

    if (acd.isFamilyActive(state, 'railgun') && tower.fireTimer <= 0) {
      const target = findTarget(state, tower.range);
      if (target) {
        fireRailgun(state, target);
        tower.fireTimer = 1 / tower.fireRate;
      }
    }

    if (acd.isFamilyActive(state, 'mines') && tower.mineLayer > 0 && tower.mineTimer <= 0) {
      const count = Math.max(1, Math.round(tower.mineLayer));
      for (let i = 0; i < count; i++) {
        const angle = state.rng.range(acd.TAU);
        const radius = state.rng.range(185, 78);
        state.mines.push({
          x: state.center.x + Math.cos(angle) * radius,
          y: state.center.y + Math.sin(angle) * radius,
          radius: 10,
          arm: 0.5,
          life: 16,
          power: tower.damage * (1.5 + tower.mineLayer * 0.2),
          pull: acd.hasEvolution(state, 'mines', 'singularityMines')
        });
      }
      tower.mineTimer = Math.max(1.4, 4.2 - tower.mineLayer * 0.2);
    }

    if (acd.isFamilyActive(state, 'sniper') && tower.sniper > 0 && tower.sniperTimer <= 0) {
      const target = strongestEnemy(state);
      if (target) {
        const damage = tower.damage * (7 + tower.sniper * 2);
        state.beams.push({ x1: state.center.x, y1: state.center.y, x2: target.x, y2: target.y, life: 0.22, maxLife: 0.22, color: '#ffd166', width: 5 });
        damageEnemy(state, target, damage, { crit: true, explosive: tower.explosiveRadius * 1.25, source: 'sniper', family: 'sniper' });
        if (acd.hasEvolution(state, 'sniper', 'glassStar')) {
          explode(state, target.x, target.y, 58, tower.damage * 1.2, '#ffd166', false, target.id);
        }
        addFloatText(state, target.x, target.y - 28, 'NINTH STAR', '#ffd166', 15);
      }
      tower.sniperTimer = Math.max(3.0, 8.2 - tower.sniper * 0.45);
    }

    if (acd.isFamilyActive(state, 'laser') && tower.laser > 0) {
      const target = findTarget(state, tower.range * 0.78);
      if (target) {
        state.beams.push({ x1: state.center.x, y1: state.center.y, x2: target.x, y2: target.y, life: 0.08, maxLife: 0.08, color: '#b36cff', width: 2 + tower.laser * 0.12 });
        damageEnemy(state, target, tower.laser * dt, { noText: true, source: 'laser', family: 'laser' });
        if (acd.hasEvolution(state, 'laser', 'splitBeam')) {
          const next = nearestEnemy(state, target, 220, new Set([target.id]));
          if (next) {
            state.beams.push({ x1: target.x, y1: target.y, x2: next.x, y2: next.y, life: 0.08, maxLife: 0.08, color: '#d9a6ff', width: 2 });
            damageEnemy(state, next, tower.laser * 0.65 * dt, { noText: true, source: 'splitBeam', family: 'laser' });
          }
        }
      }
    }

    if (acd.isFamilyActive(state, 'aura') && tower.flameRing > 0) {
      const ringRadius = 88 + tower.flameRing * 2.2;
      for (const enemy of state.enemies) {
        const distance = Math.hypot(enemy.x - state.center.x, enemy.y - state.center.y);
        if (distance < ringRadius + enemy.radius) {
          damageEnemy(state, enemy, tower.flameRing * dt, { noText: true, source: 'flame', family: 'aura' });
          if (state.rng.random() < 0.12) sparkle(state, enemy.x, enemy.y, '#ff9f4d');
        }
      }
    }

    if (acd.isFamilyActive(state, 'drones')) {
      const cooldownScalar = state.droneStatic ? 1.5 : 1;
      for (const drone of state.drones) {
        drone.angle += dt * (1.3 + state.drones.length * 0.04);
        drone.cooldown -= dt;
        if (drone.cooldown <= 0) {
          const position = dronePos(state, drone);
          const target = findTarget(state, tower.range * 0.65, position);
          if (target) {
            fireBullet(state, position.x, position.y, target, tower.damage * 0.62, {
              speed: tower.bulletSpeed * 0.95,
              color: '#5dff9f',
              radius: 3.5,
              pierce: Math.max(0, tower.pierce - 1),
              ricochet: tower.ricochet,
              family: 'drones'
            });
          }
          drone.cooldown = Math.max(0.22, 1.0 - tower.fireRate * 0.05) * cooldownScalar;
        }
      }
    }

    if (acd.isFamilyActive(state, 'storm') && tower.chain > 0 && tower.stormTimer <= 0) {
      const target = findTarget(state, tower.range * 0.88);
      if (target) {
        chainLightning(state, target, tower.chain + (acd.hasEvolution(state, 'storm', 'thunderWeb') ? 2 : 0));
      }
      tower.stormTimer = acd.hasEvolution(state, 'storm', 'thunderWeb') ? 1.2 : 2.2;
    }

    if (acd.isFamilyActive(state, 'chakram') && tower.chakram > 0 && tower.chakramTimer <= 0) {
      const target = findTarget(state, tower.range * 0.92);
      if (target) {
        fireBullet(state, state.center.x, state.center.y, target, tower.damage * (1.1 + tower.chakram * 0.25), {
          speed: tower.bulletSpeed * 0.62,
          color: '#c3d6de',
          radius: 7,
          pierce: acd.hasEvolution(state, 'chakram', 'blackMoon') ? 2 : 1,
          ricochet: 2 + Math.floor(tower.chakram),
          family: 'chakram',
          life: acd.hasEvolution(state, 'chakram', 'blackMoon') ? 4 : 3
        });
      }
      tower.chakramTimer = Math.max(1.1, 3.4 - tower.chakram * 0.3);
    }

    if (acd.isFamilyActive(state, 'mortar') && tower.mortar > 0 && tower.mortarTimer <= 0) {
      const target = strongestEnemy(state);
      if (target) {
        state.beams.push({ x1: state.center.x, y1: state.center.y, x2: target.x, y2: target.y, life: 0.18, maxLife: 0.18, color: '#ff9f4d', width: 3 });
        explode(state, target.x, target.y, tower.explosiveRadius + 22, tower.damage * (1.1 + tower.mortar * 0.3), '#ff9f4d', false);
        if (acd.hasEvolution(state, 'mortar', 'prismCataclysm')) {
          state.particles.push({ type: 'ring', x: target.x, y: target.y, r: 2, max: tower.explosiveRadius + 46, life: 0.8, maxLife: 0.8, color: '#ffd166' });
        }
      }
      tower.mortarTimer = Math.max(2.4, 5.8 - tower.mortar * 0.55);
    }

    if (acd.isFamilyActive(state, 'aegis') && tower.aegisLance > 0 && tower.aegisTimer <= 0 && (state.pressure >= 6 || tower.shield > 20)) {
      const target = findTarget(state, tower.range * 0.72);
      if (target) {
        const shieldSpend = Math.min(tower.shield, 6 + tower.aegisLance * 2);
        tower.shield -= shieldSpend;
        state.beams.push({ x1: state.center.x, y1: state.center.y, x2: target.x, y2: target.y, life: 0.16, maxLife: 0.16, color: '#68f5ff', width: 4 });
        damageEnemy(state, target, tower.damage * tower.aegisLance + shieldSpend * 1.2, { noText: true, source: 'aegisLance', family: 'aegis' });
      }
      tower.aegisTimer = Math.max(1.4, 4.5 - tower.aegisLance * 0.35);
    }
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
    state.safetyPulseTimer = acd.OPENING.safetyPulseCooldown;
  }

  function updateEarlySafety(state, dt) {
    if (state.time >= acd.OPENING.protectedSeconds) return;

    const remaining = acd.OPENING.protectedSeconds - state.time;
    state.tower.shield = Math.max(state.tower.shield, remaining * 0.45);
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
      if (state.rng.random() < 0.25) sparkle(state, bullet.x, bullet.y, bullet.color, 0.55);

      let remove = bullet.life <= 0 || bullet.x < bounds.left || bullet.x > bounds.right || bullet.y < bounds.top || bullet.y > bounds.bottom;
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
            explosive: state.tower.explosive > 0 ? state.tower.explosiveRadius : 0,
            chain: acd.isFamilyActive(state, 'storm') ? state.tower.chain : 0,
            family: bullet.family
          });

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

  function damageEnemy(state, enemy, amount, opts) {
    const options = opts || {};
    let remaining = amount;

    if (!enemy || enemy.hp <= 0) return;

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
      if (pierceDamage > 0) enemy.hp -= pierceDamage;
      if (absorbed > 0) sparkle(state, enemy.x, enemy.y, '#68f5ff', 1.3);
    }

    if (remaining > 0) enemy.hp -= remaining;
    if (!options.noText && (options.crit || remaining > state.tower.damage * 2.2)) {
      addFloatText(state, enemy.x, enemy.y - enemy.radius - 12, options.crit ? 'CRIT' : Math.round(remaining), options.crit ? '#ffd166' : '#eafcff', options.crit ? 15 : 11);
    }
    if (options.explosive) explode(state, enemy.x, enemy.y, options.explosive, state.tower.damage * state.tower.explosive, '#ff9f4d', false, enemy.id);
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
      damageEnemy(state, next, state.tower.damage * 0.42, { noText: true, source: 'chain', family: 'storm' });
      current = next;
    }
  }

  function explode(state, x, y, radius, damage, color, harmsTower, ignoreId) {
    state.particles.push({ type: 'ring', x, y, r: 2, max: radius, life: 0.35, maxLife: 0.35, color });
    burst(state, x, y, 18, color, 1.8);

    for (const enemy of [...state.enemies]) {
      if (enemy.id === ignoreId) continue;
      const distance = Math.hypot(enemy.x - x, enemy.y - y);
      if (distance < radius + enemy.radius) {
        damageEnemy(state, enemy, damage * (1 - distance / (radius + enemy.radius)) + damage * 0.25, { noText: true, source: 'explosion', family: 'mortar' });
      }
    }

    if (harmsTower) {
      const distance = Math.hypot(state.center.x - x, state.center.y - y);
      if (distance < radius + 52) acd.damageTower(state, damage * 0.9);
    }
  }

  function updateMines(state, dt) {
    for (let i = state.mines.length - 1; i >= 0; i--) {
      const mine = state.mines[i];
      mine.life -= dt;
      mine.arm -= dt;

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
          if (Math.hypot(enemy.x - mine.x, enemy.y - mine.y) < enemy.radius + 18) {
            explode(state, mine.x, mine.y, 70, mine.power, '#b36cff');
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

    if (enemy.explodeOnDeath && shouldReward) explode(state, enemy.x, enemy.y, 42, enemy.damage * 1.1, '#ff4d7d', true, enemy.id);
    burst(state, enemy.x, enemy.y, acd.ENEMY_TYPES[enemy.type] && acd.ENEMY_TYPES[enemy.type].boss ? 70 : 18, enemy.color, acd.ENEMY_TYPES[enemy.type] && acd.ENEMY_TYPES[enemy.type].boss ? 2.6 : 1.3);

    if (shouldReward) {
      state.kills++;
      if (acd.ENEMY_TYPES[enemy.type] && acd.ENEMY_TYPES[enemy.type].boss) state.bossesDefeated = (state.bossesDefeated || 0) + 1;
      dropXp(state, enemy.x, enemy.y, enemy.xp * state.tower.xpGain);
    }
  }

  function dropXp(state, x, y, value) {
    const xpValue = acd.mutationLevel(state, 'unstableXp') ? value * 1.3 : value;
    const chunks = Math.min(6, Math.max(1, Math.round(xpValue / 6)));
    for (let i = 0; i < chunks; i++) {
      state.xpOrbs.push({
        x: x + state.rng.range(14, -14),
        y: y + state.rng.range(14, -14),
        value: xpValue / chunks,
        vx: state.rng.range(60, -60),
        vy: state.rng.range(60, -60),
        life: acd.mutationLevel(state, 'unstableXp') ? 8 : 12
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

      if (distance < 70 || orb.life < 3) {
        const pull = 300;
        orb.vx += (dx / distance) * pull * dt;
        orb.vy += (dy / distance) * pull * dt;
      }

      orb.vx *= 0.98;
      orb.vy *= 0.98;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;

      if (distance < 34 || orb.life <= 0) {
        collectXP(state, orb.value);
        sparkle(state, state.center.x + state.rng.range(28, -28), state.center.y + state.rng.range(28, -28), '#5dff9f', 1.1);
        state.xpOrbs.splice(i, 1);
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
    for (let i = 0; i < spawnCount; i++) acd.spawnEnemy(state);
  }

  function updateCombat(state, dt) {
    const step = Math.min(dt, 0.05);

    if (!state || state.mode !== 'playing') {
      if (state) {
        updateParticles(state, step);
        updateFloatTexts(state, step);
      }
      return;
    }

    state.time += step;
    state.spawnTimer -= step;
    state.bossTimer -= step;

    acd.updateMutations(state, step);

    if (state.time >= acd.OPENING.firstBossAt && state.bossTimer <= 0) {
      acd.spawnEnemy(state, state.time > 135 ? 'harbinger' : 'boss');
      state.bossTimer = Math.max(48, 82 - state.threat * 1.7);
    }

    const openingFactor = state.time < acd.OPENING.protectedSeconds ? 2.0 - state.time / 210 : 1;
    const spawnInterval = Math.max(0.34, (1.55 - Math.max(0, state.time - 35) * 0.0024 - state.threat * 0.014) * openingFactor);
    if (state.spawnTimer <= 0) {
      spawnWave(state, state.time < acd.OPENING.protectedSeconds ? acd.OPENING.spawnCap : undefined);
      state.spawnTimer = spawnInterval;
    }

    updateTower(state, step);
    acd.updateEnemies(state, step);
    updateEarlySafety(state, step);
    updateBullets(state, step);
    updateMines(state, step);
    updateXp(state, step);
    updateParticles(state, step);
    updateFloatTexts(state, step);

    if (state.tower.hp <= 0) state.mode = 'gameOver';
  }

  acd.addFloatText = addFloatText;
  acd.sparkle = sparkle;
  acd.burst = burst;
  acd.dronePos = dronePos;
  acd.findTarget = findTarget;
  acd.strongestEnemy = strongestEnemy;
  acd.fireBullet = fireBullet;
  acd.damageEnemy = damageEnemy;
  acd.chainLightning = chainLightning;
  acd.explode = explode;
  acd.killEnemy = killEnemy;
  acd.dropXp = dropXp;
  acd.collectXP = collectXP;
  acd.triggerSafetyPulse = triggerSafetyPulse;
  acd.updateParticles = updateParticles;
  acd.updateFloatTexts = updateFloatTexts;
  acd.spawnWave = spawnWave;
  acd.updateCombat = updateCombat;
})(typeof window !== 'undefined' ? window : globalThis);
