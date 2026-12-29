(function () {
  'use strict';

  const em = window.EchoMaze || {};

  let cachedVoidCtx = null;
  let cachedVoidW = 0;
  let cachedVoidH = 0;
  let cachedVoidGrad = null;

  let cachedFogCtx = null;
  let cachedFogW = 0;
  let cachedFogH = 0;
  let cachedFogGrad = null;

  function drawVoid(ctx, w, h) {
    if (cachedVoidCtx !== ctx || cachedVoidW !== w || cachedVoidH !== h || !cachedVoidGrad) {
      const grd = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.78);
      grd.addColorStop(0, '#07121b');
      grd.addColorStop(0.72, '#02050a');
      grd.addColorStop(1, '#000000');
      cachedVoidCtx = ctx;
      cachedVoidW = w;
      cachedVoidH = h;
      cachedVoidGrad = grd;
    }
    ctx.fillStyle = cachedVoidGrad;
    ctx.fillRect(0, 0, w, h);
  }

  function drawNoExitVoid(ctx, state, camX, camY) {
    const v = state.void;
    if (!v || !v.active || v.radius <= 0) return;

    const sx = v.x - camX;
    const sy = v.y - camY;
    const pulse = 1 + Math.sin(state.time * 4.2) * 0.018;
    const r = v.radius * pulse;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    // Soft outer halo instead of heavy shadowBlur = 28
    ctx.strokeStyle = 'rgba(255, 78, 56, 0.20)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.94)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255, 78, 56, 0.86)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 159, 28, 0.64)';
    ctx.beginPath();
    ctx.arc(sx, sy, r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawCellFloor(ctx, state, x, y, camX, camY) {
    const cell = em.CONFIG.cell;
    const sx = x * cell - camX;
    const sy = y * cell - camY;
    const lit = em.isLitCell(state, x, y);
    const d = em.distanceToPlayerCell(state, x, y);
    const lightFade = Math.max(0, 1 - d / (state.player.vision + 1.5));
    const biome = em.biomeForCell ? em.biomeForCell(state, x, y) : null;
    const litFloor = biome ? biome.floor : [18, 34, 45];
    const darkFloor = biome ? biome.darkFloor : [8, 13, 18];

    ctx.fillStyle = lit
      ? em.rgbaFrom(litFloor, 0.50 + lightFade * 0.38)
      : em.rgbaFrom(darkFloor, 0.72);
    ctx.fillRect(sx, sy, cell, cell);

    ctx.strokeStyle = lit ? 'rgba(125, 249, 255, 0.045)' : 'rgba(125, 249, 255, 0.018)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, cell - 1, cell - 1);

    if (lit && em.rand01(state, x, y, 9090) < (biome ? biome.moteRate : 0.12)) {
      ctx.fillStyle = em.alphaColor(biome ? biome.accent : '#7df9ff', 0.05 + em.rand01(state, x, y, 9093) * 0.12);
      ctx.fillRect(
        sx + cell * em.rand01(state, x, y, 9091) - 1,
        sy + cell * em.rand01(state, x, y, 9092) - 1,
        2.2,
        2.2
      );
    }
  }

  function drawCellWalls(ctx, state, x, y, camX, camY) {
    const cell = em.CONFIG.cell;
    const sx = x * cell - camX;
    const sy = y * cell - camY;
    const lit = em.isLitCell(state, x, y);
    const alpha = lit ? 0.94 : 0.35;
    const biome = em.biomeForCell ? em.biomeForCell(state, x, y) : null;
    const wall = biome ? biome.wall : [140, 210, 230];

    ctx.lineCap = 'square';
    ctx.beginPath();

    if (em.isBlockedBetween(state, x, y, x, y - 1)) {
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + cell, sy);
    }

    if (em.isBlockedBetween(state, x, y, x, y + 1)) {
      ctx.moveTo(sx, sy + cell);
      ctx.lineTo(sx + cell, sy + cell);
    }

    if (em.isBlockedBetween(state, x, y, x - 1, y)) {
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy + cell);
    }

    if (em.isBlockedBetween(state, x, y, x + 1, y)) {
      ctx.moveTo(sx + cell, sy);
      ctx.lineTo(sx + cell, sy + cell);
    }

    if (lit) {
      ctx.lineWidth = 9;
      ctx.strokeStyle = em.alphaColor(biome ? biome.accent : '#7df9ff', 0.12);
      ctx.stroke();
    }

    ctx.lineWidth = lit ? 5 : 4;
    ctx.strokeStyle = em.rgbaFrom(wall, alpha);
    ctx.stroke();
  }

  function drawVisibleWalls(ctx, state, minX, maxX, minY, maxY, camX, camY) {
    const cell = em.CONFIG.cell;
    const groups = new Map();

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!state.revealed.has(em.keyOf(x, y))) continue;
        const lit = em.isLitCell(state, x, y);
        const biome = em.biomeForCell ? em.biomeForCell(state, x, y) : null;
        const wall = biome ? biome.wall : [140, 210, 230];
        const accent = biome ? biome.accent : '#7df9ff';
        const key = `${lit ? 1 : 0}|${wall[0]},${wall[1]},${wall[2]}|${accent}`;

        let group = groups.get(key);
        if (!group) {
          group = {
            lit,
            stroke: em.rgbaFrom(wall, lit ? 0.94 : 0.35),
            glow: lit ? em.alphaColor(accent, 0.12) : null,
            segs: []
          };
          groups.set(key, group);
        }

        const sx = x * cell - camX;
        const sy = y * cell - camY;
        const segs = group.segs;

        if (em.isBlockedBetween(state, x, y, x, y - 1)) segs.push(sx, sy, sx + cell, sy);
        if (em.isBlockedBetween(state, x, y, x, y + 1)) segs.push(sx, sy + cell, sx + cell, sy + cell);
        if (em.isBlockedBetween(state, x, y, x - 1, y)) segs.push(sx, sy, sx, sy + cell);
        if (em.isBlockedBetween(state, x, y, x + 1, y)) segs.push(sx + cell, sy, sx + cell, sy + cell);
      }
    }

    ctx.lineCap = 'square';
    groups.forEach(group => {
      const segs = group.segs;
      if (!segs.length) return;
      ctx.beginPath();
      for (let i = 0; i < segs.length; i += 4) {
        ctx.moveTo(segs[i], segs[i + 1]);
        ctx.lineTo(segs[i + 2], segs[i + 3]);
      }
      if (group.glow) {
        ctx.lineWidth = 9;
        ctx.strokeStyle = group.glow;
        ctx.stroke();
      }
      ctx.lineWidth = group.lit ? 5 : 4;
      ctx.strokeStyle = group.stroke;
      ctx.stroke();
    });
  }

  function drawFogVignette(ctx, w, h) {
    if (cachedFogCtx !== ctx || cachedFogW !== w || cachedFogH !== h || !cachedFogGrad) {
      const grd = ctx.createRadialGradient(w / 2, h / 2, 70, w / 2, h / 2, Math.max(w, h) * 0.58);
      grd.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grd.addColorStop(0.56, 'rgba(0, 0, 0, 0.13)');
      grd.addColorStop(1, 'rgba(0, 0, 0, 0.76)');
      cachedFogCtx = ctx;
      cachedFogW = w;
      cachedFogH = h;
      cachedFogGrad = grd;
    }
    ctx.fillStyle = cachedFogGrad;
    ctx.fillRect(0, 0, w, h);
  }

  function drawCompass(ctx, state, w, h) {
    const obj = state.exitPortal || (em.closestActiveAnchor ? em.closestActiveAnchor(state) : state.objective);
    if (!obj) return;
    const signal = obj.type === 'anchor' && em.anchorSignalInfo ? em.anchorSignalInfo(state, obj) : null;
    if (signal && !signal.detectable) return;

    const p = state.player;
    const tx = obj.x * em.CONFIG.cell + em.CONFIG.cell / 2;
    const ty = obj.y * em.CONFIG.cell + em.CONFIG.cell / 2;
    const angle = Math.atan2(ty - p.y, tx - p.x);
    const distCells = Math.hypot(tx - p.x, ty - p.y) / em.CONFIG.cell;
    const x = w / 2;
    const y = w < 760 || h < 620 ? 66 : 72;
    const color = obj.type === 'exit' ? '#8ef7a2' : '#ffe27a';
    const clarity = state.player.compassObjective || 0;
    const label = obj.type === 'anchor'
      ? 'Anchor signal detected'
      : obj.name + ': ' + Math.round(distCells) + ' cells';

    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(4, 8, 13, 0.78)';
    ctx.strokeStyle = em.alphaColor(color, 0.3 + clarity * 0.08);
    ctx.lineWidth = 1;
    em.roundedRect(ctx, -138, -23, 276, 46, 8);
    ctx.fill();
    ctx.stroke();
    ctx.rotate(angle);
    ctx.fillStyle = em.alphaColor(color, 0.25);
    ctx.beginPath();
    ctx.arc(2, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-9, -10);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-9, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d8f3ff';
    ctx.font = '12px ui-sans-serif, system-ui';
    ctx.fillText(label, x, y + 36);
    ctx.restore();
  }

  function drawMinimap(ctx, state, w, h) {
    const compact = w < 760 || h < 620;
    const size = Math.max(148, Math.min(compact ? 212 : em.CONFIG.minimapBase, w * (compact ? 0.35 : 0.28), h - 32));
    const pad = compact ? 10 : 18;
    const x0 = w - size - pad;
    const y0 = pad;
    const range = (compact ? 28 : em.CONFIG.minimapRange) + state.player.minimapBonus * 7;
    const cell = size / (range * 2 + 1);
    const cellCeil = Math.ceil(cell);
    const pc = em.cellOfWorld(state.player.x, state.player.y);
    const alpha = compact ? 0.58 : 0.80;

    ctx.save();
    ctx.fillStyle = `rgba(4, 8, 13, ${alpha})`;
    em.roundedRect(ctx, x0, y0, size, size, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 249, 255, 0.23)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.clip();

    const litCells = [];
    const darkCells = [];
    const itemsToDraw = [];

    for (let y = pc.y - range; y <= pc.y + range; y++) {
      for (let x = pc.x - range; x <= pc.x + range; x++) {
        if (!state.revealed.has(em.keyOf(x, y))) continue;

        const mx = x0 + (x - pc.x + range) * cell;
        const my = y0 + (y - pc.y + range) * cell;
        const lit = em.isLitCell(state, x, y);
        if (lit) litCells.push(mx, my);
        else darkCells.push(mx, my);

        const item = em.itemForCell(state, x, y);
        if (item && (lit || itemPingVisible(state, pc, x, y))) {
          itemsToDraw.push(mx, my, item.data.color);
        }
      }
    }

    if (darkCells.length) {
      ctx.fillStyle = 'rgba(90, 120, 140, 0.25)';
      for (let i = 0; i < darkCells.length; i += 2) {
        ctx.fillRect(darkCells[i], darkCells[i + 1], cellCeil, cellCeil);
      }
    }

    if (litCells.length) {
      ctx.fillStyle = 'rgba(125, 249, 255, 0.44)';
      for (let i = 0; i < litCells.length; i += 2) {
        ctx.fillRect(litCells[i], litCells[i + 1], cellCeil, cellCeil);
      }
    }

    const itemSize = Math.max(2, cell * 0.5);
    const itemOffset = cell * 0.25;
    for (let i = 0; i < itemsToDraw.length; i += 3) {
      ctx.fillStyle = itemsToDraw[i + 2];
      ctx.fillRect(itemsToDraw[i] + itemOffset, itemsToDraw[i + 1] + itemOffset, itemSize, itemSize);
    }

    drawMinimapWalls(ctx, state, pc, x0, y0, range, cell);
    const objectives = state.objectives && state.objectives.length ? state.objectives : (state.objective ? [state.objective] : []);
    for (const obj of objectives) {
      em.drawMinimapSignal(ctx, state, obj, pc, x0, y0, range, cell, '#ffe27a');
    }
    em.drawMinimapSignal(ctx, state, state.exitPortal, pc, x0, y0, range, cell, '#8ef7a2');

    if (state.warden) {
      const wc = em.cellOfWorld(state.warden.x, state.warden.y);
      if (state.revealed.has(em.keyOf(wc.x, wc.y)) || dangerPingVisible(state, pc, wc.x, wc.y)) {
        em.drawMinimapDot(ctx, wc.x - pc.x, wc.y - pc.y, x0, y0, range, cell, '#ff4e38', 4);
      }
    }

    if (state.enemies && state.player.compassDanger > 0) {
      for (const enemy of state.enemies) {
        const ec = em.cellOfWorld(enemy.x, enemy.y);
        if (dangerPingVisible(state, pc, ec.x, ec.y)) {
          em.drawMinimapDot(ctx, ec.x - pc.x, ec.y - pc.y, x0, y0, range, cell, enemy.color || '#ff4e38', 3.5);
        }
      }
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x0 + size / 2, y0 + size / 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function itemPingVisible(state, pc, x, y) {
    if (state.player.compassItems <= 0) return false;
    const r = 7 + state.player.compassItems * 7;
    const dx = x - pc.x;
    const dy = y - pc.y;
    return dx * dx + dy * dy <= r * r;
  }

  function dangerPingVisible(state, pc, x, y) {
    if (state.player.compassDanger <= 0) return false;
    const r = 8 + state.player.compassDanger * 8;
    const dx = x - pc.x;
    const dy = y - pc.y;
    return dx * dx + dy * dy <= r * r;
  }

  function drawMinimapWalls(ctx, state, pc, x0, y0, range, cell) {
    const wallWidth = Math.max(1, Math.min(2, cell * 0.42));

    ctx.save();
    ctx.lineCap = 'square';
    ctx.lineWidth = wallWidth;
    ctx.strokeStyle = cell < 3.5 ? 'rgba(190, 232, 245, 0.62)' : 'rgba(190, 232, 245, 0.74)';
    ctx.beginPath();

    for (let y = pc.y - range; y <= pc.y + range; y++) {
      for (let x = pc.x - range; x <= pc.x + range; x++) {
        if (!state.revealed.has(em.keyOf(x, y))) continue;

        const mx = x0 + (x - pc.x + range) * cell;
        const my = y0 + (y - pc.y + range) * cell;

        if (em.isBlockedBetween(state, x, y, x, y - 1)) {
          ctx.moveTo(mx, my);
          ctx.lineTo(mx + cell, my);
        }

        if (em.isBlockedBetween(state, x, y, x + 1, y)) {
          ctx.moveTo(mx + cell, my);
          ctx.lineTo(mx + cell, my + cell);
        }

        if (em.isBlockedBetween(state, x, y, x, y + 1)) {
          ctx.moveTo(mx, my + cell);
          ctx.lineTo(mx + cell, my + cell);
        }

        if (em.isBlockedBetween(state, x, y, x - 1, y)) {
          ctx.moveTo(mx, my);
          ctx.lineTo(mx, my + cell);
        }
      }
    }

    ctx.stroke();
    ctx.restore();
  }

  Object.assign(em, {
    drawVoid,
    drawNoExitVoid,
    drawCellFloor,
    drawCellWalls,
    drawVisibleWalls,
    drawFogVignette,
    drawCompass,
    itemPingVisible,
    dangerPingVisible,
    drawMinimapWalls,
    drawMinimap
  });

  window.EchoMaze = em;
})();
