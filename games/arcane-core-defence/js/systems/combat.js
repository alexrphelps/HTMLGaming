(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;
  const CONFIG = acd.CONFIG;

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function addParticle(state, x, y, color, count, speed) {
    for (let i = 0; i < count && state.particles.length < CONFIG.caps.particles; i++) {
      const angle = state.rng.range(0, Math.PI * 2);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * state.rng.range(speed * 0.3, speed),
        vy: Math.sin(angle) * state.rng.range(speed * 0.3, speed),
        ttl: state.rng.range(0.18, 0.62),
        life: 0,
        color
      });
    }
  }

  function addBeam(state, from, to, color, ttl) {
    if (state.beams.length >= CONFIG.caps.beams) state.beams.shift();
    state.beams.push({ from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, color, ttl: ttl || 0.12, life: 0 });
  }

  function nearestEnemy(state, from, range) {
    let best = null;
    let bestDistance = range;
    state.enemies.forEach(enemy => {
      const d = distance(from, enemy);
      if (d < bestDistance) {
        best = enemy;
        bestDistance = d;
      }
    });
    return best;
  }

  function enemiesNear(state, point, radius, excludeId) {
    return state.enemies.filter(enemy => enemy.id !== excludeId && distance(enemy, point) <= radius);
  }

  function spawnXP(state, enemy) {
    if (state.xpOrbs.length >= CONFIG.caps.xpOrbs) state.xpOrbs.shift();
    state.xpOrbs.push({
      x: enemy.x,
      y: enemy.y,
      value: enemy.xp,
      radius: Math.max(5, Math.min(14, enemy.xp / 3 + 4)),
      color: enemy.boss ? '#ffffff' : '#7affd7'
    });
  }

  function splitEnemy(state, enemy) {
    const splitCount = enemy.splits || 2;
    for (let i = 0; i < splitCount; i++) {
      const angle = (Math.PI * 2 * i) / splitCount + state.rng.range(-0.35, 0.35);
      const child = acd.spawnEnemy(state, 'swarm', {
        x: enemy.x + Math.cos(angle) * enemy.radius,
        y: enemy.y + Math.sin(angle) * enemy.radius
      }, 0.85);
      if (child) {
        child.vx = Math.cos(angle) * 80;
        child.vy = Math.sin(angle) * 80;
      }
    }
  }

  function damageEnemy(state, enemy, amount, kind) {
    if (!enemy || enemy.hp <= 0) return false;
    if (enemy.shield > 0) {
      const blocked = Math.min(enemy.shield, amount);
      enemy.shield -= blocked;
      amount -= blocked;
    }
    if (amount > 0) enemy.hp -= amount;
    if (kind === 'storm') {
      enemy.slowTimer = Math.max(enemy.slowTimer, 0.55);
    }
    if (enemy.hp <= 0) {
      killEnemy(state, enemy);
      return true;
    }
    return false;
  }

  function killEnemy(state, enemy) {
    if (enemy.dead) return;
    enemy.dead = true;
    state.kills += 1;
    state.tower.damage += state.tower.damagePerKill;
    if (enemy.boss) {
      state.bossesDefeated += 1;
      acd.pushLog(state, 'Boss destroyed. Reality stabilizes for a breath.');
    }
    spawnXP(state, enemy);
    if (enemy.splitOnDeath && state.enemies.length < CONFIG.caps.enemies - 5) splitEnemy(state, enemy);
    if (enemy.volatile) {
      enemiesNear(state, enemy, enemy.radius + 52, enemy.id).forEach(target => damageEnemy(state, target, enemy.damage * 0.8, 'blast'));
      if (distance(enemy, state.center) < enemy.radius + CONFIG.arena.coreRadius + 72) {
        acd.damageTower(state, enemy.damage * 0.6, enemy.name);
      }
    }
    addParticle(state, enemy.x, enemy.y, enemy.color, enemy.boss ? 34 : 10, enemy.boss ? 220 : 130);
  }

  function fireProjectile(state, origin, target, angleOffset, source) {
    if (state.projectiles.length >= CONFIG.caps.projectiles) state.projectiles.shift();
    const tower = state.tower;
    const angle = Math.atan2(target.y - origin.y, target.x - origin.x) + (angleOffset || 0);
    const crit = state.rng.next() < tower.critChance;
    const damage = tower.damage * (crit ? tower.critMultiplier : 1) * (source === 'drone' ? 0.62 : 1);
    state.projectiles.push({
      x: origin.x,
      y: origin.y,
      vx: Math.cos(angle) * tower.projectileSpeed,
      vy: Math.sin(angle) * tower.projectileSpeed,
      damage,
      pierce: tower.pierce,
      radius: source === 'drone' ? 4 : 5.5,
      ttl: tower.range / tower.projectileSpeed,
      hit: {},
      crit,
      source: source || 'core'
    });
  }

  function fireTower(state) {
    const tower = state.tower;
    const target = nearestEnemy(state, state.center, tower.range);
    if (!target) return false;

    state.shotCount += 1;
    const spread = Math.min(0.48, 0.08 * (tower.projectiles - 1));
    for (let i = 0; i < tower.projectiles; i++) {
      const offset = tower.projectiles === 1 ? 0 : -spread / 2 + (spread * i) / (tower.projectiles - 1);
      fireProjectile(state, state.center, target, offset, 'core');
    }

    if (tower.beamEvery && state.shotCount % tower.beamEvery === 0) {
      fireBeam(state, target);
    }
    return true;
  }

  function fireBeam(state, target) {
    const tower = state.tower;
    addBeam(state, state.center, target, '#f8ffbf', 0.22);
    const beamAngle = Math.atan2(target.y - state.center.y, target.x - state.center.x);
    state.enemies.forEach(enemy => {
      const dx = enemy.x - state.center.x;
      const dy = enemy.y - state.center.y;
      const along = Math.cos(beamAngle) * dx + Math.sin(beamAngle) * dy;
      const side = Math.abs(Math.sin(beamAngle) * dx - Math.cos(beamAngle) * dy);
      if (along > 0 && along < tower.range + 140 && side < 34) {
        damageEnemy(state, enemy, tower.damage * 3.4, 'beam');
      }
    });
  }

  function chainLightning(state, enemy, baseDamage, jumps) {
    let current = enemy;
    for (let i = 0; i < jumps; i++) {
      const next = enemiesNear(state, current, 165, current.id)
        .sort((a, b) => distance(a, current) - distance(b, current))[0];
      if (!next) return;
      addBeam(state, current, next, '#8cf7ff', 0.15);
      damageEnemy(state, next, baseDamage * Math.pow(0.72, i + 1), 'storm');
      current = next;
    }
  }

  function explode(state, point, radius, damage) {
    if (radius <= 0) return;
    state.effects.push({ x: point.x, y: point.y, radius, ttl: 0.28, life: 0, color: '#ffb85c' });
    enemiesNear(state, point, radius, null).forEach(enemy => damageEnemy(state, enemy, damage, 'blast'));
  }

  function splitShot(state, projectile, enemy) {
    if (state.tower.splitChance <= 0 || state.rng.next() > state.tower.splitChance) return;
    for (let i = -1; i <= 1; i += 2) {
      fireProjectile(state, { x: projectile.x, y: projectile.y }, enemy, i * 0.82, 'shard');
    }
  }

  function updateProjectiles(state, dt) {
    state.projectiles.forEach(projectile => {
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.ttl -= dt;
      for (const enemy of state.enemies) {
        if (projectile.hit[enemy.id] || enemy.dead) continue;
        if (distance(projectile, enemy) <= projectile.radius + enemy.radius) {
          projectile.hit[enemy.id] = true;
          const killed = damageEnemy(state, enemy, projectile.damage, projectile.crit ? 'storm' : 'bolt');
          if (state.tower.explosionRadius > 0) explode(state, enemy, state.tower.explosionRadius, projectile.damage * 0.58);
          if (state.tower.chainChance > 0 && (projectile.crit || state.rng.next() < state.tower.chainChance)) {
            chainLightning(state, enemy, projectile.damage, 2 + Math.floor(state.tower.chainChance * 4));
          }
          splitShot(state, projectile, enemy);
          if (!killed) addParticle(state, enemy.x, enemy.y, projectile.crit ? '#8cf7ff' : '#9bf8ff', 3, 90);
          projectile.pierce -= 1;
          if (projectile.pierce < 0) {
            projectile.ttl = 0;
            break;
          }
        }
      }
    });
    state.projectiles = state.projectiles.filter(projectile => projectile.ttl > 0);
  }

  function updateEnemies(state, dt) {
    const coreRadius = CONFIG.arena.coreRadius;
    state.enemies.forEach(enemy => {
      if (enemy.dead) return;
      if (enemy.regen > 0 && enemy.hp < enemy.maxHp) enemy.hp = Math.min(enemy.maxHp, enemy.hp + enemy.regen * dt);
      const dx = state.center.x - enemy.x;
      const dy = state.center.y - enemy.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const auraSlow = state.tower.auraRadius > 0 && d < state.tower.auraRadius ? state.tower.slowAura : 0;
      const hitSlow = enemy.slowTimer > 0 ? 0.35 : 0;
      enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
      const speed = enemy.speed * Math.max(0.18, 1 - auraSlow - hitSlow);
      enemy.x += (dx / d) * speed * dt + enemy.vx * dt;
      enemy.y += (dy / d) * speed * dt + enemy.vy * dt;
      enemy.vx *= Math.pow(0.06, dt);
      enemy.vy *= Math.pow(0.06, dt);
      if (d <= coreRadius + enemy.radius) {
        acd.damageTower(state, enemy.damage, enemy.name);
        enemy.dead = true;
        addParticle(state, enemy.x, enemy.y, enemy.color, 12, 140);
      }
    });
    state.enemies = state.enemies.filter(enemy => !enemy.dead);
  }

  function updateAura(state, dt) {
    if (state.tower.auraDamage <= 0 || state.tower.auraRadius <= 0) return;
    state.enemies.forEach(enemy => {
      if (distance(enemy, state.center) <= state.tower.auraRadius) {
        damageEnemy(state, enemy, state.tower.auraDamage * dt, 'aura');
      }
    });
  }

  function updateDrones(state, dt) {
    const tower = state.tower;
    if (tower.droneCount <= 0) return;
    tower.droneCooldown -= dt;
    if (tower.droneCooldown > 0) return;
    tower.droneCooldown = Math.max(0.16, 0.72 - tower.droneCount * 0.045);
    for (let i = 0; i < tower.droneCount; i++) {
      const angle = state.time * 1.6 + (Math.PI * 2 * i) / tower.droneCount;
      const origin = {
        x: state.center.x + Math.cos(angle) * 76,
        y: state.center.y + Math.sin(angle) * 76
      };
      const target = nearestEnemy(state, origin, tower.range * 0.88);
      if (target) {
        fireProjectile(state, origin, target, 0, 'drone');
      }
    }
  }

  function updateTowerTimers(state, dt) {
    const tower = state.tower;
    tower.fireCooldown -= dt;
    if (tower.fireCooldown <= 0) {
      if (fireTower(state)) tower.fireCooldown = 1 / tower.fireRate;
      else tower.fireCooldown = Math.min(0.2, 1 / tower.fireRate);
    }

    tower.shieldDelay = Math.max(0, tower.shieldDelay - dt);
    if (tower.shieldDelay <= 0) {
      tower.shield = Math.min(tower.maxShield, tower.shield + CONFIG.tower.shieldRegen * dt + tower.regen * dt);
    }
    if (tower.regen > 0) {
      tower.hp = Math.min(tower.maxHp, tower.hp + tower.regen * 0.25 * dt);
    }
  }

  function updateXP(state, dt) {
    state.xpOrbs.forEach(orb => {
      const dx = state.center.x - orb.x;
      const dy = state.center.y - orb.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      if (d < state.tower.magnetRadius) {
        const speed = state.tower.magnetSpeed * (1 + (1 - d / state.tower.magnetRadius) * 1.8);
        orb.x += (dx / d) * speed * dt;
        orb.y += (dy / d) * speed * dt;
      }
      if (d < CONFIG.xp.collectRadius) {
        orb.collected = true;
        acd.collectXP(state, orb.value);
      }
    });
    state.xpOrbs = state.xpOrbs.filter(orb => !orb.collected);
  }

  function pruneVolatile(state, dt) {
    state.particles.forEach(particle => {
      particle.life += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    });
    state.beams.forEach(beam => { beam.life += dt; });
    state.effects.forEach(effect => { effect.life += dt; });
    state.particles = state.particles.filter(particle => particle.life < particle.ttl).slice(-CONFIG.caps.particles);
    state.beams = state.beams.filter(beam => beam.life < beam.ttl).slice(-CONFIG.caps.beams);
    state.effects = state.effects.filter(effect => effect.life < effect.ttl).slice(-CONFIG.caps.effects);
  }

  function updateCombat(state, dt) {
    dt = Math.min(CONFIG.dtMax, Math.max(0, dt || 0));
    pruneVolatile(state, dt);
    if (state.mode !== 'playing') return state;

    state.time += dt;
    acd.updateSpawning(state, dt);
    acd.updateMutations(state, dt);
    updateTowerTimers(state, dt);
    updateDrones(state, dt);
    updateAura(state, dt);
    updateEnemies(state, dt);
    updateProjectiles(state, dt);
    updateXP(state, dt);
    return state;
  }

  acd.distance = distance;
  acd.nearestEnemy = nearestEnemy;
  acd.damageEnemy = damageEnemy;
  acd.killEnemy = killEnemy;
  acd.updateCombat = updateCombat;
  acd.pruneVolatile = pruneVolatile;
})(typeof window !== 'undefined' ? window : globalThis);
