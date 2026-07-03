(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;
  const CONFIG = acd.CONFIG;

  class Renderer {
    constructor(canvas, hostWindow) {
      this.canvas = canvas;
      this.window = hostWindow || global;
      this.ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
      this.scale = 1;
      this.offsetX = 0;
      this.offsetY = 0;
    }

    resize() {
      if (!this.canvas) return;
      const dpr = Math.max(1, Math.min(2, this.window.devicePixelRatio || 1));
      const width = this.window.innerWidth || 1280;
      const height = this.window.innerHeight || 720;
      this.canvas.width = Math.floor(width * dpr);
      this.canvas.height = Math.floor(height * dpr);
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
      this.scale = Math.min(this.canvas.width / CONFIG.arena.width, this.canvas.height / CONFIG.arena.height);
      this.offsetX = (this.canvas.width - CONFIG.arena.width * this.scale) / 2;
      this.offsetY = (this.canvas.height - CONFIG.arena.height * this.scale) / 2;
    }

    worldTransform() {
      this.ctx.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);
    }

    clear() {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const gradient = ctx.createLinearGradient(0, 0, this.canvas.width, this.canvas.height);
      gradient.addColorStop(0, '#050511');
      gradient.addColorStop(0.48, '#09091d');
      gradient.addColorStop(1, '#120818');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    render(state) {
      if (!this.ctx || !state) return;
      this.clear();
      this.worldTransform();
      this.drawGrid(state);
      state.effects.forEach(effect => this.drawEffect(effect));
      state.xpOrbs.forEach(orb => this.drawOrb(orb));
      state.projectiles.forEach(projectile => this.drawProjectile(projectile));
      state.enemies.forEach(enemy => this.drawEnemy(enemy, state.time));
      state.beams.forEach(beam => this.drawBeam(beam));
      state.particles.forEach(particle => this.drawParticle(particle));
      this.drawCore(state);
    }

    drawGrid(state) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = '#285c6f';
      ctx.lineWidth = 1;
      for (let x = 0; x <= CONFIG.arena.width; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CONFIG.arena.height);
        ctx.stroke();
      }
      for (let y = 0; y <= CONFIG.arena.height; y += 80) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CONFIG.arena.width, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.22;
      for (let i = 0; i < 40; i++) {
        const x = (i * 193 + state.seed) % CONFIG.arena.width;
        const y = (i * 109 + state.seed * 3) % CONFIG.arena.height;
        ctx.fillStyle = i % 3 === 0 ? '#80fff2' : '#ffffff';
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.restore();
    }

    drawCore(state) {
      const ctx = this.ctx;
      const c = state.center;
      const tower = state.tower;
      const pulse = Math.sin(state.time * 4) * 0.5 + 0.5;

      if (tower.auraRadius > 0) {
        ctx.save();
        ctx.globalAlpha = 0.13;
        ctx.strokeStyle = tower.auraDamage > 0 ? '#ffb45a' : '#78f6ff';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(c.x, c.y, tower.auraRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(c.x, c.y);
      for (let i = 0; i < 3; i++) {
        ctx.rotate(state.time * (0.28 + i * 0.11));
        ctx.strokeStyle = ['#67f7ff', '#c78bff', '#ffe66b'][i];
        ctx.globalAlpha = 0.62;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 46 + i * 14 + pulse * 3, i * 0.8, Math.PI * 1.4 + i * 0.8);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#eaffff';
      polygon(ctx, 0, 0, 28, 6, -Math.PI / 2);
      ctx.fill();
      ctx.shadowColor = '#74faff';
      ctx.shadowBlur = 22;
      ctx.fillStyle = '#7df6ff';
      polygon(ctx, 0, 0, 20, 4, state.time);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();

      if (tower.shield > 0) {
        ctx.save();
        ctx.globalAlpha = 0.16 + 0.18 * (tower.shield / tower.maxShield);
        ctx.strokeStyle = '#7dffcf';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(c.x, c.y, 62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = 0; i < tower.droneCount; i++) {
        const angle = state.time * 1.6 + (Math.PI * 2 * i) / tower.droneCount;
        const x = c.x + Math.cos(angle) * 76;
        const y = c.y + Math.sin(angle) * 76;
        ctx.fillStyle = '#ffe66b';
        polygon(ctx, x, y, 9, 3, -angle);
        ctx.fill();
      }
    }

    drawEnemy(enemy, time) {
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(time * (enemy.boss ? 0.45 : 1.1) + enemy.id);
      ctx.fillStyle = enemy.color;
      ctx.globalAlpha = enemy.slowTimer > 0 ? 0.78 : 0.96;
      polygon(ctx, 0, 0, enemy.radius, enemy.sides, 0);
      ctx.fill();
      if (enemy.shield > 0) {
        ctx.strokeStyle = '#baffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, enemy.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      const hp = Math.max(0, enemy.hp / enemy.maxHp);
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#111827';
      ctx.fillRect(-enemy.radius, enemy.radius + 8, enemy.radius * 2, 4);
      ctx.fillStyle = '#f8ff7a';
      ctx.fillRect(-enemy.radius, enemy.radius + 8, enemy.radius * 2 * hp, 4);
      ctx.restore();
    }

    drawProjectile(projectile) {
      const ctx = this.ctx;
      ctx.fillStyle = projectile.crit ? '#ffffff' : projectile.source === 'drone' ? '#ffe66b' : '#88f7ff';
      ctx.beginPath();
      ctx.arc(projectile.x, projectile.y, projectile.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    drawOrb(orb) {
      const ctx = this.ctx;
      ctx.fillStyle = orb.color;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    drawParticle(particle) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - particle.life / particle.ttl);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, 3, 3);
      ctx.restore();
    }

    drawBeam(beam) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - beam.life / beam.ttl);
      ctx.strokeStyle = beam.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(beam.from.x, beam.from.y);
      ctx.lineTo(beam.to.x, beam.to.y);
      ctx.stroke();
      ctx.restore();
    }

    drawEffect(effect) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 0.32 * (1 - effect.life / effect.ttl));
      ctx.strokeStyle = effect.color;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, effect.radius * (effect.life / effect.ttl), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function polygon(ctx, x, y, radius, sides, rotation) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const angle = rotation + (Math.PI * 2 * i) / sides;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  acd.Renderer = Renderer;
  acd.polygon = polygon;
})(typeof window !== 'undefined' ? window : globalThis);
