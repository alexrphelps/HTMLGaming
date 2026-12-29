(function installNeonArcaneCoreDefenseWeapons(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;
  const MAX_RAILGUN_FIRE_RATE = 24;
  const handlers = {};

  function registerWeaponHandler(id, handler) {
    handlers[id] = Object.assign({ id }, handler);
  }

  function withTarget(handler) {
    return state => acd.isFamilyActive(state, handler.id) && handler.canFire(state);
  }

  function fireRailgun(state, target) {
    if (acd.mutationLevel(state, 'jammedLeylines') && state.rng.random() < 0.18) return false;

    const tower = state.tower;
    const overcharged = tower.turretModes.railgun === 'overchargedRail';
    const baseAngle = Math.atan2(target.y - state.center.y, target.x - state.center.x);

    acd.fireBullet(state, state.center.x, state.center.y, target, tower.damage * (overcharged ? 1.35 : 1), {
      speed: tower.bulletSpeed * (overcharged ? 0.9 : 1),
      color: overcharged ? acd.PALETTE.player.teal : acd.PALETTE.player.blue,
      radius: overcharged ? 5.4 : 4.2,
      pierce: tower.pierce,
      ricochet: tower.ricochet,
      family: 'railgun',
      explosive: acd.hasEvolution(state, 'railgun', 'starSplitter') ? Math.max(34, tower.explosiveRadius * 0.72) : 0,
      explosiveDamage: acd.hasEvolution(state, 'railgun', 'starSplitter') ? tower.damage * 0.45 : 0
    });

    acd.muzzleFlash(state, baseAngle);
    return true;
  }

  function fireLineBurst(state, family, origin, target, count, damage, options) {
    const angle = Math.atan2(target.y - origin.y, target.x - origin.x);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const spacing = options && options.spacing ? options.spacing : 13;

    for (let i = 0; i < count; i++) {
      const shotOrigin = {
        x: origin.x - dx * spacing * i,
        y: origin.y - dy * spacing * i
      };
      const shotTarget = {
        x: shotOrigin.x + dx * 100,
        y: shotOrigin.y + dy * 100
      };
      acd.fireBullet(state, shotOrigin.x, shotOrigin.y, shotTarget, damage, Object.assign({ family }, options || {}));
    }
  }

  function railgunCooldown(state) {
    const rate = Number(state.tower.fireRate);
    const safeRate = Number.isFinite(rate) && rate > 0 ? Math.min(rate, MAX_RAILGUN_FIRE_RATE) : 0.82;
    return 1 / safeRate;
  }

  function clampRailgunFireTimer(state) {
    if (!state || !state.tower) return 0;
    const rate = Number(state.tower.fireRate);
    if (!Number.isFinite(rate) || rate <= 0) {
      state.tower.fireRate = 0.82;
    } else if (rate > MAX_RAILGUN_FIRE_RATE) {
      state.tower.fireRate = MAX_RAILGUN_FIRE_RATE;
    }
    const cooldown = railgunCooldown(state);
    if (!Number.isFinite(state.tower.fireTimer) || state.tower.fireTimer > cooldown) {
      state.tower.fireTimer = cooldown;
    }
    return state.tower.fireTimer;
  }

  registerWeaponHandler('railgun', {
    timerField: 'fireTimer',
    canFire: state => !Number.isFinite(state.tower.fireTimer) || state.tower.fireTimer <= 0,
    update(state) {
      const target = acd.findTarget(state, state.tower.range);
      if (!target) return;
      if (!Number.isFinite(state.tower.fireTimer)) state.tower.fireTimer = 0;
      clampRailgunFireTimer(state);
      const cooldown = railgunCooldown(state);
      if (state.tower.fireTimer <= 0) {
        const fired = fireRailgun(state, target);
        state.tower.fireTimer = fired ? cooldown : cooldown * 0.35;
      }
    },
    getOutputStats(state, helpers) {
      return `Damage ${helpers.formatNumber(state.tower.damage, 1)} / ${helpers.formatNumber(state.tower.fireRate, 2)} shots per sec${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('mines', {
    timerField: 'mineTimer',
    canFire: state => state.tower.mineLayer > 0 && state.tower.mineTimer <= 0,
    update(state) {
      const tower = state.tower;
      for (let i = 0; i < acd.mineCount(state); i++) {
        const angle = state.rng.range(acd.TAU);
        const radius = state.rng.range(185, 78);
        state.mines.push({
          x: state.center.x + Math.cos(angle) * radius,
          y: state.center.y + Math.sin(angle) * radius,
          radius: 10,
          arm: 0.5,
          life: 16,
          power: acd.mineDamage(state),
          pull: acd.hasEvolution(state, 'mines', 'singularityMines')
        });
      }
      tower.mineTimer = acd.mineCooldown(state);
    },
    getOutputStats(state, helpers) {
      return `${helpers.formatNumber(state.tower.mineLayer, 1)} layers / blast ${helpers.formatNumber(acd.mineDamage(state), 1)}${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('sniper', {
    timerField: 'sniperTimer',
    canFire: state => state.tower.sniper > 0 && state.tower.sniperTimer <= 0,
    update(state) {
      const target = acd.strongestEnemy(state);
      const tower = state.tower;
      if (target) {
        const sniperMode = tower.turretModes.sniper === 'oracleSniper';
        state.beams.push({ x1: state.center.x, y1: state.center.y, x2: target.x, y2: target.y, life: 0.22, maxLife: 0.22, color: sniperMode ? acd.PALETTE.player.violet : acd.PALETTE.player.teal, width: sniperMode ? 6 : 5 });
        acd.playSound(state, 'beam', sniperMode ? 1.45 : 1.2);
        acd.damageEnemy(state, target, acd.sniperDamage(state), { crit: true, explosive: tower.explosiveRadius * 1.25, source: 'sniper', family: 'sniper' });
        if (acd.hasEvolution(state, 'sniper', 'glassStar')) {
          acd.explode(state, target.x, target.y, 58, tower.damage * 1.2, acd.PALETTE.player.purple, false, target.id);
        }
        acd.addFloatText(state, target.x, target.y - 28, sniperMode ? 'ORACLE STAR' : 'NINTH STAR', acd.PALETTE.player.violet, 15);
      }
      tower.sniperTimer = Math.max(3.0, 8.2 - tower.sniper * 0.45);
    },
    getOutputStats(state, helpers) {
      return `Star shot ${helpers.formatNumber(acd.sniperDamage(state), 1)}${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('laser', {
    canFire: state => state.tower.laser > 0,
    update(state, dt) {
      const tower = state.tower;
      const target = acd.findTarget(state, tower.range * 0.78);
      if (!target) return;
      state.beams.push({ x1: state.center.x, y1: state.center.y, x2: target.x, y2: target.y, life: 0.08, maxLife: 0.08, color: acd.PALETTE.player.purple, width: 2 + tower.laser * 0.12 });
      acd.playSound(state, 'beam', 0.55);
      acd.damageEnemy(state, target, (tower.laser + tower.damage * 0.08) * dt, { noText: true, source: 'laser', family: 'laser' });
      if (acd.hasEvolution(state, 'laser', 'splitBeam') || tower.turretModes.laser === 'latticeLaser') {
        const next = acd.nearestEnemy(state, target, 220, new Set([target.id]));
        if (next) {
          state.beams.push({ x1: target.x, y1: target.y, x2: next.x, y2: next.y, life: 0.08, maxLife: 0.08, color: acd.PALETTE.player.violet, width: 2 });
          acd.damageEnemy(state, next, tower.laser * (tower.turretModes.laser === 'latticeLaser' ? 0.8 : 0.65) * dt, { noText: true, source: 'splitBeam', family: 'laser' });
        }
      }
    },
    getOutputStats(state, helpers) {
      return `Beam ${helpers.formatNumber(state.tower.laser + state.tower.damage * 0.08, 1)} DPS${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('aura', {
    canFire: state => state.tower.flameRing > 0,
    update(state, dt) {
      const tower = state.tower;
      const ringRadius = 96 + tower.flameRing * 2.6;
      const cx = state.center.x;
      const cy = state.center.y;
      const dps = (tower.flameRing + tower.damage * 0.06) * dt;
      const isCryo = tower.turretModes.aura === 'cryoAura';
      const sparkColor = isCryo ? acd.PALETTE.player.blue : acd.PALETTE.player.purple;
      const enemies = state.enemies;
      for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        if (!enemy) continue;
        const dx = enemy.x - cx;
        const dy = enemy.y - cy;
        const hitR = ringRadius + enemy.radius;
        if (dx * dx + dy * dy < hitR * hitR) {
          acd.damageEnemy(state, enemy, dps, { noText: true, source: 'flame', family: 'aura' });
          if (enemy.hp <= 0) continue;
          if (isCryo) enemy.slowTimer = Math.max(enemy.slowTimer || 0, 0.5);
          if (state.rng.random() < 0.12) acd.sparkle(state, enemy.x, enemy.y, sparkColor);
        }
      }
    },
    getOutputStats(state, helpers) {
      return `Ring ${helpers.formatNumber(state.tower.flameRing + state.tower.damage * 0.06, 1)} DPS / slow ${helpers.formatNumber(state.tower.slowField * 100, 0)}%${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('drones', {
    canFire: state => state.drones.length > 0,
    update(state, dt) {
      const tower = state.tower;
      const cooldownScalar = state.droneStatic ? 1.5 : 1;
      for (const drone of state.drones) {
        drone.angle += dt * (1.3 + state.drones.length * 0.04);
        drone.cooldown -= dt;
        if (drone.cooldown <= 0) {
          const position = acd.dronePos(state, drone);
          const target = acd.findTarget(state, tower.range * 0.65, position);
          if (target) {
            acd.fireBullet(state, position.x, position.y, target, tower.damage * 0.62, {
              speed: tower.bulletSpeed * 0.95,
              color: acd.PALETTE.player.green,
              radius: 3.5,
              pierce: Math.max(0, tower.pierce - 1),
              ricochet: tower.ricochet,
              family: 'drones'
            });
          }
          if (tower.turretModes.drones === 'medicDrones') tower.shield = Math.min(Math.max(tower.maxShield || 0, tower.shield), tower.shield + 0.55);
          drone.cooldown = Math.max(0.22, 1.0 - tower.fireRate * 0.05) * cooldownScalar;
        }
      }
    },
    getOutputStats(state, helpers) {
      return `${state.tower.droneCount} familiar${state.tower.droneCount === 1 ? '' : 's'} / drone damage ${helpers.formatNumber(state.tower.damage * 0.62, 1)}${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('storm', {
    timerField: 'stormTimer',
    canFire: state => state.tower.chain > 0 && state.tower.stormTimer <= 0,
    update(state) {
      const tower = state.tower;
      const target = acd.findTarget(state, tower.range * 0.88);
      if (target) {
        acd.fireBullet(state, state.center.x, state.center.y, target, tower.damage * 0.78, {
          speed: tower.bulletSpeed * 0.48,
          color: acd.PALETTE.player.teal,
          radius: tower.turretModes.storm === 'stormCapacitor' ? 7.2 : 6.2,
          family: 'storm',
          effect: 'stormConduit',
          chain: tower.chain + (acd.hasEvolution(state, 'storm', 'thunderWeb') ? 2 : 0) + (tower.turretModes.storm === 'stormCapacitor' ? 2 : 0),
          life: 3.1
        });
      }
      tower.stormTimer = tower.turretModes.storm === 'stormCapacitor' ? 0.95 : acd.hasEvolution(state, 'storm', 'thunderWeb') ? 1.2 : 2.2;
    },
    getOutputStats(state, helpers) {
      return `Orb ${helpers.formatNumber(state.tower.damage * 0.78, 1)} / ${helpers.formatNumber(state.tower.chain, 0)} chain jumps${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('burstOdin', {
    timerField: 'burstOdinTimer',
    canFire: state => state.tower.burstOdin > 0 && state.tower.burstOdinTimer <= 0,
    update(state) {
      const tower = state.tower;
      const target = acd.findTarget(state, tower.range * 0.9);
      if (target) {
        const count = acd.burstOdinCount(state);
        fireLineBurst(state, 'burstOdin', state.center, target, count, acd.burstOdinDamage(state), {
          speed: tower.bulletSpeed * 0.92,
          color: acd.PALETTE.player.violet,
          radius: 3.6,
          pierce: 0,
          life: 2.1,
          spacing: tower.turretModes.burstOdin === 'odinOverdrive' ? 10 : 13
        });
        acd.muzzleFlash(state, Math.atan2(target.y - state.center.y, target.x - state.center.x));
      }
      tower.burstOdinTimer = acd.burstOdinCooldown(state);
    },
    getOutputStats(state, helpers) {
      return `${acd.burstOdinCount(state)} shots / damage ${helpers.formatNumber(acd.burstOdinDamage(state), 1)}${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('nebulaCloud', {
    timerField: 'nebulaTimer',
    canFire: state => state.tower.nebulaCloud > 0 && state.tower.nebulaTimer <= 0,
    update(state) {
      const tower = state.tower;
      const target = acd.findTarget(state, tower.range * 0.72);
      if (target) {
        acd.fireBullet(state, state.center.x, state.center.y, target, acd.nebulaDamage(state), {
          speed: tower.bulletSpeed * 0.24,
          color: acd.PALETTE.player.purple,
          radius: 10,
          family: 'nebulaCloud',
          effect: 'nebulaCloud',
          auraRadius: acd.nebulaRadius(state),
          dps: acd.nebulaDamage(state),
          slowStrength: tower.turretModes.nebulaCloud === 'nebulaBloom' ? 0.46 : 0.38,
          noCollision: true,
          life: acd.hasEvolution(state, 'nebulaCloud', 'lingeringNebula') ? 5.2 : 3.9
        });
      }
      tower.nebulaTimer = acd.nebulaCooldown(state);
    },
    getOutputStats(state, helpers) {
      return `Cloud ${helpers.formatNumber(acd.nebulaDamage(state), 1)} DPS / radius ${helpers.formatNumber(acd.nebulaRadius(state), 0)}${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('nPulse', {
    timerField: 'nPulseTimer',
    canFire: state => state.tower.nPulse > 0 && state.tower.nPulseTimer <= 0,
    update(state) {
      const tower = state.tower;
      const count = acd.nPulseCount(state);
      for (let i = 0; i < count; i++) {
        const angle = state.rng.range(acd.TAU);
        const speed = state.rng.range(250, 170);
        const outwardX = Math.cos(angle);
        const outwardY = Math.sin(angle);
        state.mines.push({
          x: state.center.x,
          y: state.center.y,
          vx: outwardX * speed,
          vy: outwardY * speed,
          outwardX,
          outwardY,
          projectileSpeed: speed,
          minProjectileSpeed: 170,
          radius: 7.5,
          arm: 0.05,
          life: 2.4,
          power: acd.nPulseDamage(state),
          blastRadius: acd.nPulseRadius(state),
          activeProjectile: true,
          family: 'nPulse',
          color: acd.PALETTE.player.teal
        });
      }
      tower.nPulseTimer = acd.nPulseCooldown(state);
    },
    getOutputStats(state, helpers) {
      return `${acd.nPulseCount(state)} thrown mines / blast ${helpers.formatNumber(acd.nPulseDamage(state), 1)}${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('chakram', {
    timerField: 'chakramTimer',
    canFire: state => state.tower.chakram > 0 && state.tower.chakramTimer <= 0,
    update(state) {
      const tower = state.tower;
      const target = acd.findTarget(state, tower.range * 0.92);
      if (target) {
        acd.fireBullet(state, state.center.x, state.center.y, target, tower.damage * (1.1 + tower.chakram * 0.25), {
          speed: tower.bulletSpeed * 0.62,
          color: acd.PALETTE.player.violet,
          radius: 7,
          pierce: acd.hasEvolution(state, 'chakram', 'blackMoon') ? 2 : 1,
          ricochet: acd.chakramRicochet(state),
          family: 'chakram',
          life: acd.chakramLife(state)
        });
      }
      tower.chakramTimer = Math.max(1.1, 3.4 - tower.chakram * 0.3);
    },
    getOutputStats(state, helpers) {
      return `Disc power ${helpers.formatNumber(state.tower.chakram, 1)} / ricochet ${acd.chakramRicochet(state)}${helpers.modeSuffix}`;
    }
  });

  function orbitBladePositions(state) {
    const runtime = state.weaponRuntime.blades || { angle: 0 };
    const count = acd.bladeCount(state);
    const radius = acd.bladeOrbitRadius(state);
    const positions = [];

    for (let i = 0; i < count; i++) {
      const angle = runtime.angle + i * acd.TAU / count;
      positions.push({
        angle,
        x: state.center.x + Math.cos(angle) * radius,
        y: state.center.y + Math.sin(angle) * radius
      });
    }

    return positions;
  }

  registerWeaponHandler('blades', {
    canFire: state => state.tower.blades > 0,
    update(state, dt) {
      const tower = state.tower;
      const runtime = state.weaponRuntime.blades || { angle: state.rng.range(acd.TAU), sparkTimer: 0 };
      state.weaponRuntime.blades = runtime;

      const spin = 1.45 + tower.blades * 0.16 + (tower.turretModes.blades === 'razorHalo' ? 0.48 : 0);
      runtime.angle += dt * spin;
      runtime.sparkTimer = Math.max(0, runtime.sparkTimer - dt);

      const hitRadius = acd.bladeHitRadius(state);
      const damage = acd.bladeDamage(state) * dt;
      const positions = orbitBladePositions(state);
      const enemies = state.enemies;
      const hasInferno = tower.bladeBurn > 0 || acd.hasEvolution(state, 'blades', 'infernoHoning');
      const sparkColor = tower.bladeBurn > 0 ? acd.PALETTE.enemy.orange : acd.PALETTE.player.violet;

      for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        if (!enemy || enemy.hp <= 0) continue;
        const reach = enemy.radius + hitRadius;
        const reachSq = reach * reach;
        for (let b = 0; b < positions.length; b++) {
          const blade = positions[b];
          const dx = enemy.x - blade.x;
          const dy = enemy.y - blade.y;
          if (dx * dx + dy * dy > reachSq) continue;

          acd.damageEnemy(state, enemy, damage, { noText: true, source: 'blades', family: 'blades' });
          if (enemy.hp <= 0) break;
          if (tower.bladeSlow > 0 && !enemy.slowImmune) {
            enemy.slowTimer = Math.max(enemy.slowTimer || 0, 0.42 + tower.bladeSlow * 0.8);
            enemy.bladeSlowStrength = Math.max(enemy.bladeSlowStrength || 0, tower.bladeSlow);
          }
          if (hasInferno) {
            enemy.burnTimer = Math.max(enemy.burnTimer || 0, 2.4);
            enemy.burnDps = Math.max(enemy.burnDps || 0, tower.bladeBurn || tower.damage * 0.18);
          }
          if (runtime.sparkTimer <= 0) {
            acd.sparkle(state, blade.x, blade.y, sparkColor, 0.9);
            runtime.sparkTimer = 0.04;
          }
          break;
        }
      }
    },
    getOutputStats(state, helpers) {
      const tower = state.tower;
      const modules = [];
      if (tower.bladeSlow > 0) modules.push(`slow ${helpers.formatNumber(tower.bladeSlow * 100, 0)}%`);
      if (tower.bladeBurn > 0) modules.push(`burn ${helpers.formatNumber(tower.bladeBurn, 1)} DPS`);
      return `${acd.bladeCount(state)} blades / orbit ${helpers.formatNumber(acd.bladeOrbitRadius(state), 0)} / ${helpers.formatNumber(acd.bladeDamage(state), 1)} DPS${modules.length ? ` / ${modules.join(' / ')}` : ''}${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('mortar', {
    timerField: 'mortarTimer',
    canFire: state => state.tower.mortar > 0 && state.tower.mortarTimer <= 0,
    update(state) {
      const target = acd.strongestEnemy(state);
      const tower = state.tower;
      if (target) {
        const mortarMode = tower.turretModes.mortar === 'nebulaMortar';
        state.beams.push({ x1: state.center.x, y1: state.center.y, x2: target.x, y2: target.y, life: 0.18, maxLife: 0.18, color: mortarMode ? acd.PALETTE.player.violet : acd.PALETTE.player.blue, width: 3 });
        acd.playSound(state, 'beam', mortarMode ? 1.25 : 1);
        acd.explode(state, target.x, target.y, acd.mortarRadius(state), acd.mortarDamage(state), mortarMode ? acd.PALETTE.player.purple : acd.PALETTE.player.blue, false);
        if (acd.hasEvolution(state, 'mortar', 'prismCataclysm')) {
          state.particles.push({ type: 'ring', x: target.x, y: target.y, r: 2, max: tower.explosiveRadius + 46, life: 0.8, maxLife: 0.8, color: acd.PALETTE.player.teal });
        }
      }
      tower.mortarTimer = Math.max(2.4, 5.8 - tower.mortar * 0.55);
    },
    getOutputStats(state, helpers) {
      return `Blast ${helpers.formatNumber(acd.mortarDamage(state), 1)} / radius ${helpers.formatNumber(acd.mortarRadius(state), 0)}${helpers.modeSuffix}`;
    }
  });

  registerWeaponHandler('aegis', {
    timerField: 'aegisTimer',
    canFire: state => state.tower.aegisLance > 0 && state.tower.aegisTimer <= 0 && (state.pressure >= 5 || state.tower.shield > 12),
    update(state) {
      const tower = state.tower;
      const target = acd.findTarget(state, tower.range * 0.72);
      if (target) {
        const shieldSpend = Math.min(tower.shield, 6 + tower.aegisLance * 2);
        tower.shield -= shieldSpend;
        state.beams.push({ x1: state.center.x, y1: state.center.y, x2: target.x, y2: target.y, life: 0.16, maxLife: 0.16, color: acd.PALETTE.player.blue, width: 4 });
        acd.playSound(state, 'pulse', 0.9);
        acd.damageEnemy(state, target, (tower.damage * tower.aegisLance * 1.08 + shieldSpend * 1.25) * (tower.turretModes.aegis === 'mirrorAegis' ? 1.25 : 1), { noText: true, source: 'aegisLance', family: 'aegis' });
      }
      tower.aegisTimer = Math.max(1.25, 4.3 - tower.aegisLance * 0.36);
    },
    getOutputStats(state, helpers) {
      return `Shield ${helpers.formatNumber(state.tower.shield, 0)} / lance ${helpers.formatNumber(state.tower.aegisLance, 1)}${helpers.modeSuffix}`;
    }
  });

  acd.WEAPON_HANDLERS = handlers;
  acd.MAX_RAILGUN_FIRE_RATE = MAX_RAILGUN_FIRE_RATE;
  acd.registerWeaponHandler = registerWeaponHandler;
  acd.canUpdateWeapon = withTarget;
  acd.fireRailgun = fireRailgun;
  acd.railgunCooldown = railgunCooldown;
  acd.clampRailgunFireTimer = clampRailgunFireTimer;
  acd.orbitBladePositions = orbitBladePositions;
})(typeof window !== 'undefined' ? window : globalThis);
