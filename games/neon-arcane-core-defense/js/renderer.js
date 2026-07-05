(function installNeonArcaneCoreDefenseRenderer(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  const FAMILY_VISUALS = {
    railgun: { color: '#68f5ff', angle: -Math.PI / 2, sides: 3 },
    laser: { color: '#b36cff', angle: -Math.PI / 6, sides: 4 },
    drones: { color: '#5dff9f', angle: Math.PI / 6, sides: 5 },
    mines: { color: '#d9a6ff', angle: Math.PI / 2, sides: 4 },
    aura: { color: '#9bf6ff', angle: 5 * Math.PI / 6, sides: 8 },
    sniper: { color: '#68f5ff', angle: 7 * Math.PI / 6, sides: 3 },
    storm: { color: '#5dff9f', angle: -5 * Math.PI / 6, sides: 6 },
    burstOdin: { color: '#ffd166', angle: -2 * Math.PI / 3, sides: 3 },
    nebulaCloud: { color: '#b36cff', angle: 2 * Math.PI / 3, sides: 8 },
    nPulse: { color: '#9bf6ff', angle: Math.PI / 4, sides: 4 },
    chakram: { color: '#b36cff', angle: -Math.PI / 3, sides: 7 },
    blades: { color: '#d9a6ff', angle: 0, sides: 4 },
    mortar: { color: '#9bf6ff', angle: Math.PI / 3, sides: 5 },
    aegis: { color: '#68f5ff', angle: Math.PI, sides: 6 }
  };

  function towerVisualProfile(state) {
    const tower = state && state.tower ? state.tower : {};
    const families = state && state.weaponFamilies ? state.weaponFamilies : {};
    const activeFamilies = Object.keys(acd.WEAPON_FAMILIES || {})
      .filter(id => families[id] && families[id].owned)
      .map(id => {
        const family = families[id];
        const rank = Math.max(1, family.level || 1);
        const potency = acd.clamp(rank / 8, 0.14, 1.6);
        const mode = tower.turretModes && tower.turretModes[id];
        return {
          id,
          rank,
          potency,
          evolutions: family.evolutions || [],
          mode,
          color: FAMILY_VISUALS[id] ? FAMILY_VISUALS[id].color : '#68f5ff',
          angle: FAMILY_VISUALS[id] ? FAMILY_VISUALS[id].angle : 0,
          sides: FAMILY_VISUALS[id] ? FAMILY_VISUALS[id].sides : 5
        };
      });

    const totalRank = activeFamilies.reduce((sum, family) => sum + family.rank, 0);
    const relicCount = tower.relics ? tower.relics.length : 0;

    return {
      activeFamilies,
      totalRank,
      relicCount,
      coreRadius: 14 + Math.min(10, totalRank * 0.45) + relicCount * 1.4,
      shellRadius: 36 + Math.min(22, totalRank * 0.8) + relicCount * 2.2,
      armorRadius: 48 + Math.min(28, totalRank * 0.92) + relicCount * 2.8,
      ringCount: Math.min(5, 1 + relicCount + Math.floor(activeFamilies.length / 3)),
      spokeCount: Math.max(8, 8 + activeFamilies.length * 2 + relicCount)
    };
  }

  function createRenderer(canvas, hostWindow) {
    const ctx = canvas.getContext('2d');
    const win = hostWindow || global;
    let width = 0;
    let height = 0;
    let dpr = 1;

    function measureViewport() {
      const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      dpr = Math.min(2, win.devicePixelRatio || 1);
      width = Math.floor((rect && rect.width) || win.innerWidth || 960);
      height = Math.floor((rect && rect.height) || win.innerHeight || 640);
      return { width, height, dpr };
    }

    function worldToScreen(state, point) {
      const zoom = state && state.camera ? state.camera.zoom || 1 : 1;
      return {
        x: width / 2 + point.x * zoom,
        y: height / 2 + point.y * zoom
      };
    }

    function screenToWorld(state, point) {
      const zoom = state && state.camera ? state.camera.zoom || 1 : 1;
      return {
        x: (point.x - width / 2) / zoom,
        y: (point.y - height / 2) / zoom
      };
    }

    function resize(state) {
      measureViewport();
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (state) {
        state.bounds.width = width;
        state.bounds.height = height;
      }
    }

    function draw(state) {
      if (!state) {
        drawBackground(null, 0);
        return;
      }

      const shakePower = state.shakePower || 0;
      const dx = shakePower ? state.rng.range(shakePower, -shakePower) : 0;
      const dy = shakePower ? state.rng.range(shakePower, -shakePower) : 0;
      state.shakePower = shakePower * 0.86;
      if (state.shakePower < 0.1) state.shakePower = 0;

      const zoom = state.camera ? state.camera.zoom || 1 : 1;

      drawBackground(state, state.time);
      ctx.save();
      ctx.translate(width / 2 + dx, height / 2 + dy);
      ctx.scale(zoom, zoom);
      drawPressureRings(state);
      drawMines(state);
      drawXpOrbs(state);
      drawShardOrbs(state);
      drawEnemyShots(state);
      drawOrbitingBlades(state);
      drawEnemies(state);
      drawBullets(state);
      drawBeams(state);
      drawParticles(state);
      drawTower(state);
      drawFloatTexts(state);
      ctx.restore();
    }

    function drawBackground(state, time) {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#03040a';
      ctx.fillRect(0, 0, width, height);

      const center = { x: width / 2, y: height / 2 };
      const gradient = ctx.createRadialGradient(center.x, center.y, 20, center.x, center.y, Math.max(width, height) * 0.66);
      gradient.addColorStop(0, 'rgba(35, 21, 70, 0.46)');
      gradient.addColorStop(0.32, 'rgba(7, 21, 48, 0.28)');
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.strokeStyle = 'rgba(104,245,255,.09)';
      ctx.lineWidth = 1;
      const grid = 42;
      const offset = (time * 10) % grid;
      for (let x = -grid + offset; x < width + grid; x += grid) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = -grid + offset; y < height + grid; y += grid) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.6;
      for (let i = 0; i < 80; i++) {
        const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * width;
        const y = (Math.sin(i * 37.3 + 2) * 0.5 + 0.5) * height;
        const twinkle = 0.45 + 0.55 * Math.sin(time * 1.7 + i);
        ctx.fillStyle = `rgba(190, 244, 255, ${0.08 + twinkle * 0.16})`;
        ctx.fillRect(x, y, 1.4, 1.4);
      }
      ctx.restore();
    }

    function drawPressureRings(state) {
      const rings = [210, 125, 62];
      const colors = ['rgba(255,209,102,.24)', 'rgba(255,138,61,.28)', 'rgba(255,51,92,.34)'];
      ctx.save();
      if (acd.mutationLevel(state, 'rotatingPressure')) ctx.rotate(state.time * 0.16);
      rings.forEach((ring, index) => {
        ctx.beginPath();
        ctx.arc(state.center.x, state.center.y, ring + Math.sin(state.time * 2 + index) * 2, 0, acd.TAU);
        ctx.strokeStyle = colors[index];
        ctx.lineWidth = index + 1;
        ctx.shadowColor = colors[index];
        ctx.shadowBlur = 10 + (state.pressure || 0) * 0.7;
        ctx.stroke();
      });
      ctx.restore();
    }

    function drawTower(state) {
      const tower = state.tower;
      const profile = towerVisualProfile(state);
      const pulse = 1 + Math.sin(state.time * 4) * 0.04;

      ctx.save();
      ctx.translate(state.center.x, state.center.y);

      drawTowerAuras(state, profile, pulse);
      drawTowerFamilyMotifs(state, profile, pulse);

      if (tower.flameRing > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 88 + tower.flameRing * 2.2, 0, acd.TAU);
        ctx.strokeStyle = 'rgba(179,108,255,.35)';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#b36cff';
        ctx.shadowBlur = 18;
        ctx.stroke();
      }

      if (tower.slowField > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 170 + tower.slowField * 170, 0, acd.TAU);
        ctx.strokeStyle = 'rgba(104,245,255,.18)';
        if (ctx.setLineDash) ctx.setLineDash([8, 12]);
        ctx.lineWidth = 2;
        ctx.stroke();
        if (ctx.setLineDash) ctx.setLineDash([]);
      }

      ctx.rotate(state.time * 0.24);
      drawPolygon(0, 0, profile.armorRadius * pulse, profile.spokeCount, '#101a36', 'rgba(104,245,255,.65)', 1.6 + profile.activeFamilies.length * 0.12);
      ctx.rotate(-state.time * 0.58);
      drawPolygon(0, 0, profile.shellRadius * pulse, Math.max(4, 4 + profile.relicCount), '#23103a', 'rgba(179,108,255,.9)', 2 + profile.relicCount * 0.2);
      ctx.beginPath();
      ctx.arc(0, 0, profile.coreRadius * pulse, 0, acd.TAU);
      ctx.fillStyle = '#68f5ff';
      ctx.shadowColor = '#68f5ff';
      ctx.shadowBlur = 26 + profile.totalRank * 1.2 + profile.relicCount * 5;
      ctx.fill();

      drawTowerRelics(state, profile, pulse);

      if (state.time < acd.OPENING.protectedSeconds) {
        ctx.beginPath();
        ctx.arc(0, 0, 72 + Math.sin(state.time * 5) * 3, 0, acd.TAU);
        ctx.strokeStyle = 'rgba(104,245,255,.28)';
        ctx.lineWidth = 2;
        if (ctx.setLineDash) ctx.setLineDash([5, 9]);
        ctx.stroke();
        if (ctx.setLineDash) ctx.setLineDash([]);
      }

      if (tower.shield > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 52 + Math.sin(state.time * 6) * 2, 0, acd.TAU);
        ctx.strokeStyle = 'rgba(104,245,255,.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      for (const drone of state.drones) {
        const position = acd.dronePos(state, drone);
        ctx.beginPath();
        ctx.arc(position.x, position.y, 7, 0, acd.TAU);
        ctx.fillStyle = '#5dff9f';
        ctx.shadowColor = '#5dff9f';
        ctx.shadowBlur = 15;
        ctx.fill();
        ctx.strokeStyle = 'rgba(93,255,159,.55)';
        ctx.beginPath();
        ctx.arc(state.center.x, state.center.y, drone.radius, 0, acd.TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawTowerAuras(state, profile, pulse) {
      if (profile.relicCount <= 0 && profile.activeFamilies.length <= 1) return;

      ctx.save();
      for (let i = 0; i < profile.ringCount; i++) {
        const radius = profile.armorRadius + 12 + i * 13 + Math.sin(state.time * 2.2 + i) * 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius * pulse, 0, acd.TAU);
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(93,255,159,.18)' : 'rgba(179,108,255,.18)';
        ctx.lineWidth = 1.4 + profile.relicCount * 0.25;
        ctx.shadowColor = i % 2 === 0 ? '#5dff9f' : '#b36cff';
        ctx.shadowBlur = 10 + profile.relicCount * 3;
        if (ctx.setLineDash) ctx.setLineDash(i % 2 === 0 ? [8, 10] : [3, 9]);
        ctx.stroke();
      }
      if (ctx.setLineDash) ctx.setLineDash([]);
      ctx.restore();
    }

    function drawTowerFamilyMotifs(state, profile, pulse) {
      ctx.save();
      for (const family of profile.activeFamilies) {
        const rankScale = 1 + family.potency * 0.55;
        const mountRadius = profile.shellRadius + 11 + family.potency * 8;
        const x = Math.cos(family.angle) * mountRadius;
        const y = Math.sin(family.angle) * mountRadius;
        const nodeRadius = 5 + family.potency * 5;
        const barrelLength = 18 + family.rank * 2.1 + (family.mode ? 10 : 0);
        const barrelWidth = 2 + family.potency * 2.8 + (family.mode ? 1.5 : 0);

        ctx.save();
        ctx.rotate(family.angle);
        ctx.beginPath();
        ctx.moveTo(profile.coreRadius + 8, 0);
        ctx.lineTo(mountRadius + barrelLength, 0);
        ctx.strokeStyle = family.color;
        ctx.lineWidth = barrelWidth;
        ctx.shadowColor = family.color;
        ctx.shadowBlur = 10 + family.rank * 1.4 + (family.mode ? 8 : 0);
        ctx.stroke();

        if (family.rank >= 4) {
          ctx.beginPath();
          ctx.moveTo(mountRadius - 4, -barrelWidth * 2);
          ctx.lineTo(mountRadius + barrelLength * 0.72, -barrelWidth * 1.1);
          ctx.moveTo(mountRadius - 4, barrelWidth * 2);
          ctx.lineTo(mountRadius + barrelLength * 0.72, barrelWidth * 1.1);
          ctx.strokeStyle = family.color;
          ctx.lineWidth = 1.2 + family.potency;
          ctx.stroke();
        }

        if (family.mode) {
          ctx.beginPath();
          ctx.arc(mountRadius + barrelLength + 3, 0, 4 + family.potency * 3, 0, acd.TAU);
          ctx.fillStyle = family.color;
          ctx.shadowBlur += 8;
          ctx.fill();
        }
        ctx.restore();

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(state.time * (0.32 + family.potency * 0.08));
        drawPolygon(0, 0, nodeRadius * rankScale, family.sides, 'rgba(8,14,35,.86)', family.color, 1.6 + family.potency);
        if (family.evolutions.length) {
          ctx.beginPath();
          ctx.arc(0, 0, nodeRadius * rankScale + 5, 0, acd.TAU);
          ctx.strokeStyle = family.color;
          ctx.lineWidth = 1.2 + Math.min(2.5, family.evolutions.length * 0.6);
          ctx.shadowColor = family.color;
          ctx.shadowBlur = 13 + family.evolutions.length * 4;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    function drawTowerRelics(state, profile, pulse) {
      if (profile.relicCount <= 0) return;

      ctx.save();
      for (let i = 0; i < profile.relicCount; i++) {
        const angle = state.time * 0.42 + i * acd.TAU / profile.relicCount;
        const radius = profile.armorRadius + 28 + Math.sin(state.time * 2 + i) * 3;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        const color = i % 3 === 0 ? '#5dff9f' : i % 3 === 1 ? '#68f5ff' : '#b36cff';
        ctx.beginPath();
        ctx.arc(x, y, (5 + profile.relicCount) * pulse, 0, acd.TAU);
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.fill();
      }
      ctx.restore();
    }

    function drawPolygon(x, y, radius, sides, fill, stroke, lineWidth, rotation) {
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const angle = (rotation || 0) - Math.PI / 2 + i * acd.TAU / sides;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth || 1;
      ctx.shadowColor = stroke;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    function drawEnemies(state) {
      const visualScale = state.camera ? state.camera.enemyVisualScale || 1 : 1;
      for (const enemy of state.enemies) {
        const visualRadius = enemy.radius * visualScale;
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.rotate(state.time * 0.8 + enemy.radius);
        drawPolygon(0, 0, visualRadius, enemy.shape, 'rgba(9, 12, 24, .9)', enemy.color, 2);
        if (enemy.shield > 0) {
          ctx.beginPath();
          ctx.arc(0, 0, visualRadius + 5, 0, acd.TAU);
          ctx.strokeStyle = 'rgba(255,241,118,.62)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();

        const pct = acd.clamp(enemy.hp / enemy.maxHp, 0, 1);
        if (pct < 0.96 || enemy.type === 'boss' || enemy.type === 'harbinger') {
          ctx.fillStyle = 'rgba(0,0,0,.45)';
          ctx.fillRect(enemy.x - visualRadius, enemy.y - visualRadius - 10, visualRadius * 2, 4);
          ctx.fillStyle = enemy.type === 'boss' ? '#ffffff' : '#ff335c';
          ctx.fillRect(enemy.x - visualRadius, enemy.y - visualRadius - 10, visualRadius * 2 * pct, 4);
        }
      }
    }

    function drawBullets(state) {
      for (const bullet of state.bullets) {
        ctx.save();
        if (bullet.effect === 'nebulaCloud' && bullet.auraRadius) {
          ctx.beginPath();
          ctx.arc(bullet.x, bullet.y, bullet.auraRadius, 0, acd.TAU);
          ctx.fillStyle = 'rgba(179,108,255,.12)';
          ctx.strokeStyle = 'rgba(217,166,255,.28)';
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, bullet.radius, 0, acd.TAU);
        ctx.fillStyle = bullet.color;
        ctx.shadowColor = bullet.color;
        ctx.shadowBlur = 16;
        ctx.fill();
        ctx.restore();
      }
    }

    function drawEnemyShots(state) {
      for (const shot of state.enemyShots || []) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(shot.x, shot.y, shot.radius || 5, 0, acd.TAU);
        ctx.fillStyle = shot.color || '#ff8a3d';
        ctx.shadowColor = shot.color || '#ff8a3d';
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.restore();
      }
    }

    function drawMines(state) {
      for (const mine of state.mines) {
        ctx.save();
        ctx.translate(mine.x, mine.y);
        ctx.rotate(state.time * (mine.activeProjectile ? 4.4 : 1.2));
        drawPolygon(0, 0, mine.radius, 4, 'rgba(20,8,35,.8)', mine.arm > 0 ? 'rgba(141,167,184,.65)' : (mine.color || '#b36cff'), 2);
        ctx.restore();
      }
    }

    function drawOrbitingBlades(state) {
      if (!acd.isFamilyActive(state, 'blades') || !state.tower.blades || !acd.orbitBladePositions) return;

      const radius = acd.bladeOrbitRadius(state);
      const hitRadius = acd.bladeHitRadius(state);
      const burn = state.tower.bladeBurn > 0;
      const color = burn ? acd.PALETTE.enemy.orange : acd.PALETTE.player.violet;

      ctx.save();
      ctx.beginPath();
      ctx.arc(state.center.x, state.center.y, radius, 0, acd.TAU);
      ctx.strokeStyle = burn ? 'rgba(255,138,61,.24)' : 'rgba(217,166,255,.24)';
      ctx.lineWidth = 2;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      if (ctx.setLineDash) ctx.setLineDash([10, 14]);
      ctx.stroke();
      if (ctx.setLineDash) ctx.setLineDash([]);

      for (const blade of acd.orbitBladePositions(state)) {
        ctx.save();
        ctx.translate(blade.x, blade.y);
        ctx.rotate(blade.angle + state.time * 8);
        ctx.beginPath();
        ctx.moveTo(0, -hitRadius * 1.15);
        ctx.lineTo(hitRadius * 0.45, -hitRadius * 0.2);
        ctx.lineTo(hitRadius * 1.35, 0);
        ctx.lineTo(hitRadius * 0.45, hitRadius * 0.2);
        ctx.lineTo(0, hitRadius * 1.15);
        ctx.lineTo(-hitRadius * 0.45, hitRadius * 0.2);
        ctx.lineTo(-hitRadius * 1.35, 0);
        ctx.lineTo(-hitRadius * 0.45, -hitRadius * 0.2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(9, 12, 24, .86)';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;
        ctx.shadowColor = color;
        ctx.shadowBlur = 18;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawXpOrbs(state) {
      for (const orb of state.xpOrbs) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, 3.5, 0, acd.TAU);
        ctx.fillStyle = '#5dff9f';
        ctx.shadowColor = '#5dff9f';
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.restore();
      }
    }

    function drawShardOrbs(state) {
      for (const orb of state.shardOrbs || []) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, 4.2, 0, acd.TAU);
        ctx.fillStyle = acd.PALETTE.player.teal;
        ctx.shadowColor = acd.PALETTE.player.teal;
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, 7, 0, acd.TAU);
        ctx.strokeStyle = 'rgba(155,246,255,.36)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawBeams(state) {
      for (const beam of state.beams) {
        const alpha = acd.clamp(beam.life / beam.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = beam.color;
        ctx.lineWidth = beam.width;
        ctx.shadowColor = beam.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(beam.x1, beam.y1);
        ctx.lineTo(beam.x2, beam.y2);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawParticles(state) {
      for (const particle of state.particles) {
        const alpha = acd.clamp(particle.life / particle.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (particle.type === 'spark' || particle.type === 'trail') {
          ctx.fillStyle = particle.color;
          ctx.shadowColor = particle.color;
          ctx.shadowBlur = particle.type === 'trail' ? 5 : 10;
          if (particle.type === 'trail') {
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, particle.size, 0, acd.TAU);
            ctx.fill();
          } else {
            ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
          }
        } else if (particle.type === 'ring') {
          ctx.beginPath();
          ctx.arc(particle.x, particle.y, particle.r, 0, acd.TAU);
          ctx.strokeStyle = particle.color;
          ctx.lineWidth = 3;
          ctx.shadowColor = particle.color;
          ctx.shadowBlur = 20;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawFloatTexts(state) {
      ctx.save();
      ctx.textAlign = 'center';
      for (const text of state.floatTexts) {
        const alpha = acd.clamp(text.life / text.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = text.color;
        ctx.shadowColor = text.color;
        ctx.shadowBlur = 10;
        ctx.font = `800 ${text.size}px ui-monospace, monospace`;
        ctx.fillText(text.text, text.x, text.y);
      }
      ctx.restore();
    }

    return { measureViewport, resize, draw, worldToScreen, screenToWorld };
  }

  acd.FAMILY_VISUALS = FAMILY_VISUALS;
  acd.towerVisualProfile = towerVisualProfile;
  acd.createRenderer = createRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
