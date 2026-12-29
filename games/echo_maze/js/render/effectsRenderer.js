(function () {
  'use strict';

  const em = window.EchoMaze || {};

  function drawCrumbs(ctx, state, camX, camY) {
    const crumbs = state.crumbs;
    if (!crumbs.length) return;
    for (let i = 0; i < crumbs.length; i++) {
      const c = crumbs[i];
      const alpha = Math.max(0, c.ttl / c.maxTtl) * 0.38;
      if (alpha <= 0.01) continue;
      const sx = c.x - camX;
      const sy = c.y - camY;
      ctx.fillStyle = `rgba(125, 249, 255, ${alpha})`;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(c.angle || 0);
      ctx.beginPath();
      ctx.ellipse(-2.5, 0, 2.2, 5.2, 0, 0, Math.PI * 2);
      ctx.ellipse(3.5, 0, 2.2, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPulses(ctx, state, camX, camY) {
    const pulses = state.pulses;
    if (!pulses.length) return;
    const prevAlpha = ctx.globalAlpha;
    for (let i = 0; i < pulses.length; i++) {
      const pulse = pulses[i];
      const alpha = Math.max(0, pulse.ttl / pulse.maxTtl);
      if (alpha <= 0.01) continue;
      const sx = pulse.x - camX;
      const sy = pulse.y - camY;
      ctx.beginPath();
      ctx.arc(sx, sy, pulse.radius, 0, Math.PI * 2);
      ctx.strokeStyle = pulse.color;
      ctx.globalAlpha = alpha * 0.24;
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.globalAlpha = prevAlpha;
  }

  function drawParticles(ctx, state, camX, camY) {
    const particles = state.particles;
    if (!particles.length) return;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = Math.max(0, p.ttl / p.maxTtl);
      if (alpha <= 0.01) continue;
      ctx.fillStyle = em.alphaColor(p.color, p.kind === 'smoke' ? alpha * 0.28 : alpha);
      ctx.beginPath();
      ctx.arc(p.x - camX, p.y - camY, p.kind === 'smoke' ? p.size * (1.2 - alpha * 0.4) : p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFloatingText(ctx, state, camX, camY) {
    const floating = state.floating;
    if (!floating.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '700 14px ui-sans-serif, system-ui';

    for (let i = 0; i < floating.length; i++) {
      const f = floating[i];
      const alpha = Math.max(0, f.ttl / f.maxTtl);
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - camX, f.y - camY);
    }

    ctx.restore();
  }

  function drawScreenPulse(ctx, state, w, h) {
    if (state.screenPulse <= 0) return;
    ctx.fillStyle = `rgba(125, 249, 255, ${state.screenPulse * 0.10})`;
    ctx.fillRect(0, 0, w, h);
  }

  Object.assign(em, {
    drawCrumbs,
    drawPulses,
    drawParticles,
    drawFloatingText,
    drawScreenPulse
  });

  window.EchoMaze = em;
})();
