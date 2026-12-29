(function () {
  'use strict';

  const em = window.EchoMaze || {};

  function drawHalo(ctx, radius, color, alpha) {
    ctx.fillStyle = em.alphaColor(color, alpha || 0.22);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawItems(ctx, state, minX, maxX, minY, maxY, camX, camY) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!state.revealed.has(em.keyOf(x, y))) continue;
        const item = em.itemForCell(state, x, y);
        if (item) drawItem(ctx, state, x, y, item, camX, camY);
      }
    }
  }

  function drawItem(ctx, state, x, y, item, camX, camY) {
    const lit = em.isLitCell(state, x, y);
    const cx = x * em.CONFIG.cell + em.CONFIG.cell / 2 - camX;
    const cy = y * em.CONFIG.cell + em.CONFIG.cell / 2 - camY;
    const wobble = Math.sin(state.time * 4 + em.hash32(state, x, y, 111) * 0.001) * 2;
    const color = item.data.color;

    ctx.save();
    ctx.globalAlpha = lit ? 1 : 0.42;
    ctx.translate(cx, cy + wobble);
    if (lit) drawHalo(ctx, 18, color, 0.18);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;

    const renderType = item.data.renderType || item.type;

    if (renderType === 'lantern') {
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, 0);
      ctx.moveTo(0, -12);
      ctx.lineTo(0, 12);
      ctx.stroke();
    } else if (renderType === 'boots') {
      ctx.beginPath();
      ctx.moveTo(-8, -8);
      ctx.lineTo(12, 0);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
    } else if (renderType === 'phase') {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-7, -7, 14, 14);
    } else if (renderType === 'compass') {
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(5, 5);
      ctx.lineTo(0, 2);
      ctx.lineTo(-5, 5);
      ctx.closePath();
      ctx.fill();
    } else if (renderType === 'map') {
      ctx.strokeRect(-9, -8, 18, 16);
      ctx.beginPath();
      ctx.moveTo(-3, -8);
      ctx.lineTo(-3, 8);
      ctx.moveTo(4, -8);
      ctx.lineTo(4, 8);
      ctx.stroke();
    } else if (renderType === 'shield') {
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(10, -6);
      ctx.lineTo(7, 9);
      ctx.lineTo(0, 13);
      ctx.lineTo(-7, 9);
      ctx.lineTo(-10, -6);
      ctx.closePath();
      ctx.fill();
    } else if (renderType === 'battery') {
      ctx.fillRect(-7, -11, 14, 22);
      ctx.fillRect(-3, -15, 6, 4);
    } else {
      drawStar(ctx, 0, 0, 6, 13, 5);
    }

    ctx.restore();
  }

  function drawObjective(ctx, state, camX, camY) {
    const objectives = state.objectives && state.objectives.length ? state.objectives : (state.objective ? [state.objective] : []);
    for (const obj of objectives) drawObjectiveMarker(ctx, state, obj, camX, camY);
  }

  function drawObjectiveMarker(ctx, state, obj, camX, camY) {
    if (!obj || !state.revealed.has(em.keyOf(obj.x, obj.y))) return;

    const cx = obj.x * em.CONFIG.cell + em.CONFIG.cell / 2 - camX;
    const cy = obj.y * em.CONFIG.cell + em.CONFIG.cell / 2 - camY;
    const lit = em.isLitCell(state, obj.x, obj.y);
    const pulse = 1 + Math.sin(state.time * 3.5) * 0.08;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse);
    ctx.globalAlpha = lit ? 1 : 0.58;
    drawHalo(ctx, lit ? 28 : 20, '#ffe27a', lit ? 0.22 : 0.12);
    ctx.strokeStyle = '#ffe27a';
    ctx.fillStyle = 'rgba(255, 226, 122, 0.16)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe27a';
    ctx.fillRect(-4, -15, 8, 30);
    ctx.fillRect(-15, -4, 30, 8);
    ctx.restore();
  }

  function drawExitPortal(ctx, state, camX, camY) {
    const obj = state.exitPortal;
    if (!obj || !state.revealed.has(em.keyOf(obj.x, obj.y))) return;

    const cx = obj.x * em.CONFIG.cell + em.CONFIG.cell / 2 - camX;
    const cy = obj.y * em.CONFIG.cell + em.CONFIG.cell / 2 - camY;
    const spin = state.time * 1.8;

    ctx.save();
    ctx.translate(cx, cy);
    drawHalo(ctx, 30, '#8ef7a2', 0.22);
    ctx.rotate(spin);
    ctx.strokeStyle = '#8ef7a2';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(-spin * 1.8);
    ctx.strokeStyle = '#7df9ff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawWarden(ctx, state, camX, camY) {
    const w = state.warden;
    if (!w) return;

    const wc = em.cellOfWorld(w.x, w.y);
    const revealed = state.revealed.has(em.keyOf(wc.x, wc.y));
    const nearDist = em.CONFIG.cell * 7;
    const dx = w.x - state.player.x;
    const dy = w.y - state.player.y;
    const near = dx * dx + dy * dy < nearDist * nearDist;
    if (!revealed && !near) return;

    const sx = w.x - camX;
    const sy = w.y - camY;
    const wakeAlpha = w.wake > 0 ? 0.45 : 1;
    const pulse = 1 + Math.sin(state.time * 5) * 0.08;

    ctx.save();
    ctx.globalAlpha = wakeAlpha;
    ctx.translate(sx, sy);
    ctx.scale(pulse, pulse);
    drawHalo(ctx, 28, '#ff4e38', 0.26);
    ctx.fillStyle = 'rgba(255, 78, 56, 0.85)';
    ctx.strokeStyle = '#ffd8c2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#21040d';
    ctx.beginPath();
    ctx.arc(-5, -3, 3, 0, Math.PI * 2);
    ctx.arc(5, -3, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEnemies(ctx, state, camX, camY) {
    if (!state.enemies) return;
    const nearDist = em.CONFIG.cell * (4 + state.player.compassDanger);
    const nearDistSq = nearDist * nearDist;

    for (const enemy of state.enemies) {
      const ec = em.cellOfWorld(enemy.x, enemy.y);
      const revealed = state.revealed.has(em.keyOf(ec.x, ec.y));
      const dx = enemy.x - state.player.x;
      const dy = enemy.y - state.player.y;
      const near = dx * dx + dy * dy < nearDistSq;
      if (!revealed && !near) continue;

      if (enemy.type === 'mimic' && !enemy.awake) {
        drawDormantMimic(ctx, state, enemy, camX, camY);
      } else {
        drawEnemyShape(ctx, state, enemy, camX, camY);
      }
    }
  }

  function drawDormantMimic(ctx, state, enemy, camX, camY) {
    const sx = enemy.x - camX;
    const sy = enemy.y - camY + Math.sin(enemy.patrolSeed + state.time * 4) * 1.5;

    ctx.save();
    ctx.translate(sx, sy);
    drawHalo(ctx, 16, enemy.color, 0.18);
    ctx.fillStyle = enemy.color;
    drawStar(ctx, 0, 0, 5, 11, 5);
    ctx.restore();
  }

  function drawEnemyShape(ctx, state, enemy, camX, camY) {
    const sx = enemy.x - camX;
    const sy = enemy.y - camY;
    const pulse = 1 + Math.sin(state.time * 5 + enemy.patrolSeed) * 0.08;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(pulse, pulse);
    drawHalo(ctx, enemy.alert > 0 ? 25 : 19, enemy.color, enemy.alert > 0 ? 0.24 : 0.18);
    ctx.strokeStyle = '#f7fbff';
    ctx.fillStyle = em.alphaColor(enemy.color, enemy.type === 'sentry' ? 0.76 : 0.82);
    ctx.lineWidth = 2;

    if (enemy.type === 'shadow') {
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 18, Math.sin(state.time * 2) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (enemy.type === 'crawler') {
      ctx.beginPath();
      ctx.moveTo(-14, -5);
      ctx.lineTo(0, -12);
      ctx.lineTo(14, -5);
      ctx.lineTo(10, 9);
      ctx.lineTo(-10, 9);
      ctx.closePath();
      ctx.fill();
    } else if (enemy.type === 'sentry') {
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#12040b';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      drawStar(ctx, 0, 0, 7, 14, 6);
    }

    if (enemy.alert > 0) {
      ctx.strokeStyle = enemy.color;
      ctx.beginPath();
      ctx.arc(0, 0, enemy.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPlayer(ctx, state, sx, sy) {
    const p = state.player;
    const phased = p.phaseTimer > 0;
    const glowColor = phased ? '#bd8cff' : '#7df9ff';

    ctx.save();
    ctx.translate(sx, sy);
    drawHalo(ctx, phased ? p.r + 14 : p.r + 10, glowColor, 0.24);
    ctx.rotate(p.angle);
    ctx.fillStyle = phased ? 'rgba(189, 140, 255, 0.95)' : 'rgba(216, 243, 255, 0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = phased ? '#ffffff' : '#03111a';
    ctx.beginPath();
    ctx.moveTo(p.r + 9, 0);
    ctx.lineTo(p.r - 1, -5);
    ctx.lineTo(p.r - 1, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (phased) {
      ctx.strokeStyle = 'rgba(189, 140, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, p.r + 8 + Math.sin(state.time * 15) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawMinimapSignal(ctx, state, obj, pc, x0, y0, range, cell, color) {
    if (!obj || !em.isKnownSignal(state, obj)) return;
    drawMinimapDot(ctx, obj.x - pc.x, obj.y - pc.y, x0, y0, range, cell, color, 5);
  }

  function drawMinimapDot(ctx, dx, dy, x0, y0, range, cell, color, radius) {
    if (Math.abs(dx) > range || Math.abs(dy) > range) return;

    const ox = x0 + (dx + range + 0.5) * cell;
    const oy = y0 + (dy + range + 0.5) * cell;
    const r = Math.max(radius, cell * 0.9);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawStar(ctx, cx, cy, inner, outer, points) {
    ctx.beginPath();

    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + (i * Math.PI) / points;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.closePath();
    ctx.fill();
  }

  Object.assign(em, {
    drawItems,
    drawItem,
    drawObjective,
    drawObjectiveMarker,
    drawExitPortal,
    drawWarden,
    drawEnemies,
    drawDormantMimic,
    drawEnemyShape,
    drawPlayer,
    drawMinimapSignal,
    drawMinimapDot,
    drawStar
  });

  window.EchoMaze = em;
})();
