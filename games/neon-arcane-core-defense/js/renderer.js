(function installNeonArcaneCoreDefenseRenderer(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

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
      return {
        x: width / 2 + point.x,
        y: height / 2 + point.y
      };
    }

    function screenToWorld(state, point) {
      return {
        x: point.x - width / 2,
        y: point.y - height / 2
      };
    }

    function resize(state) {
      measureViewport();
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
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

      drawBackground(state, state.time);
      ctx.save();
      ctx.translate(width / 2 + dx, height / 2 + dy);
      drawPressureRings(state);
      drawMines(state);
      drawXpOrbs(state);
      drawEnemyShots(state);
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
      const colors = ['rgba(104,245,255,.26)', 'rgba(255,209,102,.28)', 'rgba(255,77,125,.34)'];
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
      const pulse = 1 + Math.sin(state.time * 4) * 0.04;

      ctx.save();
      ctx.translate(state.center.x, state.center.y);

      if (tower.flameRing > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 88 + tower.flameRing * 2.2, 0, acd.TAU);
        ctx.strokeStyle = 'rgba(255,159,77,.35)';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#ff9f4d';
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

      ctx.rotate(state.time * 0.35);
      drawPolygon(0, 0, 42 * pulse, 8, '#101a36', 'rgba(104,245,255,.85)', 2);
      ctx.rotate(-state.time * 0.85);
      drawPolygon(0, 0, 27 * pulse, 4, '#23103a', 'rgba(179,108,255,.9)', 2);
      ctx.beginPath();
      ctx.arc(0, 0, 14 * pulse, 0, acd.TAU);
      ctx.fillStyle = '#68f5ff';
      ctx.shadowColor = '#68f5ff';
      ctx.shadowBlur = 26;
      ctx.fill();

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
      for (const enemy of state.enemies) {
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.rotate(state.time * 0.8 + enemy.radius);
        drawPolygon(0, 0, enemy.radius, enemy.shape, 'rgba(9, 12, 24, .9)', enemy.color, 2);
        if (enemy.shield > 0) {
          ctx.beginPath();
          ctx.arc(0, 0, enemy.radius + 5, 0, acd.TAU);
          ctx.strokeStyle = 'rgba(104,245,255,.62)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();

        const pct = acd.clamp(enemy.hp / enemy.maxHp, 0, 1);
        if (pct < 0.96 || enemy.type === 'boss' || enemy.type === 'harbinger') {
          ctx.fillStyle = 'rgba(0,0,0,.45)';
          ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 10, enemy.radius * 2, 4);
          ctx.fillStyle = enemy.type === 'boss' ? '#ffd166' : '#ff4d7d';
          ctx.fillRect(enemy.x - enemy.radius, enemy.y - enemy.radius - 10, enemy.radius * 2 * pct, 4);
        }
      }
    }

    function drawBullets(state) {
      for (const bullet of state.bullets) {
        ctx.save();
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
        ctx.fillStyle = shot.color || '#ff9f4d';
        ctx.shadowColor = shot.color || '#ff9f4d';
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.restore();
      }
    }

    function drawMines(state) {
      for (const mine of state.mines) {
        ctx.save();
        ctx.translate(mine.x, mine.y);
        ctx.rotate(state.time * 1.2);
        drawPolygon(0, 0, mine.radius, 4, 'rgba(20,8,35,.8)', mine.arm > 0 ? 'rgba(141,167,184,.65)' : '#b36cff', 2);
        ctx.restore();
      }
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
        if (particle.type === 'spark') {
          ctx.fillStyle = particle.color;
          ctx.shadowColor = particle.color;
          ctx.shadowBlur = 10;
          ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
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

  acd.createRenderer = createRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
