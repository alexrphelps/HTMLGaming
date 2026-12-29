(function installNeonArcaneCoreDefenseRenderer(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;
  const MAX_BACKING_PIXELS = 2304000; // ~1920x1200 cap to prevent 4K/HiDPI GPU saturation
  const STAR_COUNT = 80;
  const STAR_BUCKETS = [
    { style: 'rgba(190, 244, 255, 0.11)', stars: [] },
    { style: 'rgba(190, 244, 255, 0.17)', stars: [] },
    { style: 'rgba(190, 244, 255, 0.23)', stars: [] }
  ];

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

  function createOffscreenCanvas(doc, w, h) {
    if (!doc || typeof doc.createElement !== 'function') return null;
    try {
      const offscreen = doc.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const offCtx = offscreen.getContext && offscreen.getContext('2d');
      if (!offCtx || typeof offCtx.createRadialGradient !== 'function') return null;
      return { canvas: offscreen, ctx: offCtx };
    } catch (error) {
      return null;
    }
  }

  function createRenderer(canvas, hostWindow) {
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
    const win = hostWindow || global;
    const doc = canvas.ownerDocument || (win && win.document) || null;
    const canDrawImage = typeof ctx.drawImage === 'function';
    const glowSprites = new Map();

    let width = 0;
    let height = 0;
    let dpr = 1;
    let cachedBackdrop = null;
    let cachedGradient = null;
    let stars = [];
    let cachedProfileState = null;
    let cachedProfileKey = '';
    let cachedProfile = null;

    function getGlowSprite(color) {
      if (!canDrawImage) return null;
      if (glowSprites.has(color)) return glowSprites.get(color);
      if (glowSprites.size >= 64) return null;

      const size = 48;
      const half = size / 2;
      const surface = createOffscreenCanvas(doc, size, size);
      if (!surface) {
        glowSprites.set(color, null);
        return null;
      }

      const gCtx = surface.ctx;
      const grad = gCtx.createRadialGradient(half, half, 1, half, half, half);
      grad.addColorStop(0, color);
      grad.addColorStop(0.32, color);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      gCtx.globalAlpha = 0.55;
      gCtx.fillStyle = grad;
      gCtx.fillRect(0, 0, size, size);

      glowSprites.set(color, surface.canvas);
      return surface.canvas;
    }

    function drawGlowAt(x, y, radius, color, alpha) {
      const sprite = getGlowSprite(color);
      if (sprite) {
        const prevAlpha = ctx.globalAlpha;
        if (alpha !== undefined) ctx.globalAlpha = prevAlpha * alpha;
        const size = radius * 2;
        ctx.drawImage(sprite, x - radius, y - radius, size, size);
        ctx.globalAlpha = prevAlpha;
        return;
      }
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevAlpha * (alpha !== undefined ? alpha * 0.25 : 0.18);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, acd.TAU);
      ctx.fill();
      ctx.globalAlpha = prevAlpha;
    }

    function strokeNeonPath(color, lineWidth, haloAlpha, haloScale) {
      const prevAlpha = ctx.globalAlpha;
      ctx.strokeStyle = color;
      ctx.globalAlpha = prevAlpha * (haloAlpha || 0.22);
      ctx.lineWidth = lineWidth * (haloScale || 2.6);
      ctx.stroke();
      ctx.globalAlpha = prevAlpha;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }

    function rebuildBackgroundCache() {
      stars = new Array(STAR_COUNT);
      for (let i = 0; i < STAR_COUNT; i++) {
        stars[i] = {
          x: (Math.sin(i * 91.7) * 0.5 + 0.5) * width,
          y: (Math.sin(i * 37.3 + 2) * 0.5 + 0.5) * height,
          phase: i
        };
      }

      cachedGradient = null;
      cachedBackdrop = null;

      if (width <= 0 || height <= 0) return;

      const surface = canDrawImage ? createOffscreenCanvas(doc, width, height) : null;
      if (surface) {
        const bCtx = surface.ctx;
        bCtx.fillStyle = '#03040a';
        bCtx.fillRect(0, 0, width, height);
        const cx = width / 2;
        const cy = height / 2;
        const grad = bCtx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(width, height) * 0.66);
        grad.addColorStop(0, 'rgba(35, 21, 70, 0.46)');
        grad.addColorStop(0.32, 'rgba(7, 21, 48, 0.28)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        bCtx.fillStyle = grad;
        bCtx.fillRect(0, 0, width, height);
        cachedBackdrop = surface.canvas;
      } else if (typeof ctx.createRadialGradient === 'function') {
        const cx = width / 2;
        const cy = height / 2;
        const grad = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(width, height) * 0.66);
        grad.addColorStop(0, 'rgba(35, 21, 70, 0.46)');
        grad.addColorStop(0.32, 'rgba(7, 21, 48, 0.28)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        cachedGradient = grad;
      }
    }

    function getTowerProfile(state) {
      const tower = state && state.tower ? state.tower : null;
      const families = state && state.weaponFamilies ? state.weaponFamilies : null;
      let key = `${state ? state.upgradeCount || 0 : 0}|${tower && tower.relics ? tower.relics.length : 0}`;
      if (families) {
        for (const id in families) {
          const fam = families[id];
          if (fam && fam.owned) {
            key += `|${id}:${fam.level}:${fam.evolutions ? fam.evolutions.length : 0}`;
          }
        }
      }
      if (cachedProfileState === state && cachedProfileKey === key && cachedProfile) {
        return cachedProfile;
      }
      cachedProfileState = state;
      cachedProfileKey = key;
      cachedProfile = towerVisualProfile(state);
      return cachedProfile;
    }

    function measureViewport() {
      const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      const rawDpr = Math.min(2, win.devicePixelRatio || 1);
      width = Math.floor((rect && rect.width) || win.innerWidth || 960);
      height = Math.floor((rect && rect.height) || win.innerHeight || 640);
      const area = Math.max(1, width * height);
      const maxDprForBudget = Math.sqrt(MAX_BACKING_PIXELS / area);
      dpr = Math.max(1, Math.min(rawDpr, maxDprForBudget));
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
      rebuildBackgroundCache();

      if (state) {
        state.bounds.width = width;
        state.bounds.height = height;
      }
    }

    function draw(state) {
      if (!state) {
        drawBackground(0);
        return;
      }

      const shakePower = state.shakePower || 0;
      const dx = shakePower ? state.rng.range(shakePower, -shakePower) : 0;
      const dy = shakePower ? state.rng.range(shakePower, -shakePower) : 0;
      state.shakePower = shakePower * 0.86;
      if (state.shakePower < 0.1) state.shakePower = 0;

      const zoom = state.camera ? state.camera.zoom || 1 : 1;

      drawBackground(state.time);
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

    function drawBackground(time) {
      if (cachedBackdrop && canDrawImage) {
        ctx.drawImage(cachedBackdrop, 0, 0, width, height);
      } else {
        ctx.fillStyle = '#03040a';
        ctx.fillRect(0, 0, width, height);
        if (cachedGradient) {
          ctx.fillStyle = cachedGradient;
          ctx.fillRect(0, 0, width, height);
        }
      }

      // Batched scrolling grid (1 path, 1 stroke call instead of ~60 strokes)
      const grid = 42;
      const offset = (time * 10) % grid;
      ctx.strokeStyle = 'rgba(104, 245, 255, 0.032)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -grid + offset; x < width + grid; x += grid) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = -grid + offset; y < height + grid; y += grid) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Batched twinkling stars (3 fillStyle buckets instead of 80 template strings)
      STAR_BUCKETS[0].stars.length = 0;
      STAR_BUCKETS[1].stars.length = 0;
      STAR_BUCKETS[2].stars.length = 0;
      const t = time * 1.7;
      for (let i = 0; i < stars.length; i++) {
        const star = stars[i];
        const s = Math.sin(t + star.phase);
        const bucketIdx = s < -0.33 ? 0 : s < 0.33 ? 1 : 2;
        STAR_BUCKETS[bucketIdx].stars.push(star);
      }
      for (let b = 0; b < STAR_BUCKETS.length; b++) {
        const bucket = STAR_BUCKETS[b];
        if (!bucket.stars.length) continue;
        ctx.fillStyle = bucket.style;
        for (let i = 0; i < bucket.stars.length; i++) {
          const star = bucket.stars[i];
          ctx.fillRect(star.x, star.y, 1.5, 1.5);
        }
      }
    }

    function drawPressureRings(state) {
      const rings = [210, 125, 62];
      const colors = ['rgba(255,209,102,.28)', 'rgba(255,138,61,.32)', 'rgba(255,51,92,.38)'];
      const rotating = acd.mutationLevel(state, 'rotatingPressure');
      if (rotating) {
        ctx.save();
        ctx.rotate(state.time * 0.16);
      }
      for (let index = 0; index < rings.length; index++) {
        const r = rings[index] + Math.sin(state.time * 2 + index) * 2;
        ctx.beginPath();
        ctx.arc(state.center.x, state.center.y, r, 0, acd.TAU);
        strokeNeonPath(colors[index], index + 1, 0.32, 2.4);
      }
      if (rotating) ctx.restore();
    }

    function drawTower(state) {
      const tower = state.tower;
      const profile = getTowerProfile(state);
      const pulse = 1 + Math.sin(state.time * 4) * 0.04;

      ctx.save();
      ctx.translate(state.center.x, state.center.y);

      drawTowerAuras(state, profile, pulse);
      drawTowerFamilyMotifs(state, profile, pulse);

      if (tower.flameRing > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 88 + tower.flameRing * 2.2, 0, acd.TAU);
        strokeNeonPath('rgba(179,108,255,.42)', 2, 0.3, 3.2);
      }

      if (tower.slowField > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 170 + tower.slowField * 170, 0, acd.TAU);
        ctx.strokeStyle = 'rgba(104,245,255,.20)';
        if (ctx.setLineDash) ctx.setLineDash([8, 12]);
        ctx.lineWidth = 2;
        ctx.stroke();
        if (ctx.setLineDash) ctx.setLineDash([]);
      }

      ctx.save();
      ctx.rotate(state.time * 0.24);
      drawPolygon(0, 0, profile.armorRadius * pulse, profile.spokeCount, '#101a36', 'rgba(104,245,255,.72)', 1.6 + profile.activeFamilies.length * 0.12);
      ctx.rotate(-state.time * 0.58);
      drawPolygon(0, 0, profile.shellRadius * pulse, Math.max(4, 4 + profile.relicCount), '#23103a', 'rgba(179,108,255,.92)', 2 + profile.relicCount * 0.2);
      ctx.restore();

      // Core glow via pre-rendered sprite (zero shadowBlur)
      const coreGlowRadius = Math.min(72, profile.coreRadius * pulse * 2.3 + profile.relicCount * 3);
      drawGlowAt(0, 0, coreGlowRadius, '#68f5ff', 0.85);
      ctx.beginPath();
      ctx.arc(0, 0, profile.coreRadius * pulse, 0, acd.TAU);
      ctx.fillStyle = '#68f5ff';
      ctx.fill();

      drawTowerRelics(state, profile, pulse);

      if (state.time < acd.OPENING.protectedSeconds) {
        ctx.beginPath();
        ctx.arc(0, 0, 72 + Math.sin(state.time * 5) * 3, 0, acd.TAU);
        ctx.strokeStyle = 'rgba(104,245,255,.32)';
        ctx.lineWidth = 2;
        if (ctx.setLineDash) ctx.setLineDash([5, 9]);
        ctx.stroke();
        if (ctx.setLineDash) ctx.setLineDash([]);
      }

      if (tower.shield > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, 52 + Math.sin(state.time * 6) * 2, 0, acd.TAU);
        strokeNeonPath('rgba(104,245,255,.60)', 2, 0.28, 2.5);
      }
      ctx.restore();

      if (state.drones.length > 0) {
        ctx.strokeStyle = 'rgba(93,255,159,.30)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < state.drones.length; i++) {
          const r = state.drones[i].radius;
          ctx.moveTo(state.center.x + r, state.center.y);
          ctx.arc(state.center.x, state.center.y, r, 0, acd.TAU);
        }
        ctx.stroke();

        ctx.fillStyle = '#5dff9f';
        for (let i = 0; i < state.drones.length; i++) {
          const position = acd.dronePos(state, state.drones[i]);
          drawGlowAt(position.x, position.y, 16, '#5dff9f', 0.65);
          ctx.beginPath();
          ctx.arc(position.x, position.y, 7, 0, acd.TAU);
          ctx.fill();
        }
      }
    }

    function drawTowerAuras(state, profile, pulse) {
      if (profile.relicCount <= 0 && profile.activeFamilies.length <= 1) return;

      for (let i = 0; i < profile.ringCount; i++) {
        const radius = profile.armorRadius + 12 + i * 13 + Math.sin(state.time * 2.2 + i) * 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius * pulse, 0, acd.TAU);
        if (ctx.setLineDash) ctx.setLineDash(i % 2 === 0 ? [8, 10] : [3, 9]);
        strokeNeonPath(
          i % 2 === 0 ? 'rgba(93,255,159,.24)' : 'rgba(179,108,255,.24)',
          1.4 + profile.relicCount * 0.25,
          0.26,
          2.4
        );
      }
      if (ctx.setLineDash) ctx.setLineDash([]);
    }

    function drawTowerFamilyMotifs(state, profile) {
      for (let i = 0; i < profile.activeFamilies.length; i++) {
        const family = profile.activeFamilies[i];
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
        strokeNeonPath(family.color, barrelWidth, 0.24, 2.3);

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
          const tipX = mountRadius + barrelLength + 3;
          const tipR = 4 + family.potency * 3;
          drawGlowAt(tipX, 0, tipR * 2.2, family.color, 0.65);
          ctx.beginPath();
          ctx.arc(tipX, 0, tipR, 0, acd.TAU);
          ctx.fillStyle = family.color;
          ctx.fill();
        }
        ctx.restore();

        const nodeRot = state.time * (0.32 + family.potency * 0.08);
        drawPolygon(x, y, nodeRadius * rankScale, family.sides, 'rgba(8,14,35,.86)', family.color, 1.6 + family.potency, nodeRot);
        if (family.evolutions.length) {
          ctx.beginPath();
          ctx.arc(x, y, nodeRadius * rankScale + 5, 0, acd.TAU);
          strokeNeonPath(family.color, 1.2 + Math.min(2.5, family.evolutions.length * 0.6), 0.24, 2.3);
        }
      }
    }

    function drawTowerRelics(state, profile, pulse) {
      if (profile.relicCount <= 0) return;

      for (let i = 0; i < profile.relicCount; i++) {
        const angle = state.time * 0.42 + i * acd.TAU / profile.relicCount;
        const radius = profile.armorRadius + 28 + Math.sin(state.time * 2 + i) * 3;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        const r = (5 + profile.relicCount) * pulse;
        const color = i % 3 === 0 ? '#5dff9f' : i % 3 === 1 ? '#68f5ff' : '#b36cff';
        drawGlowAt(x, y, r * 2.4, color, 0.7);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, acd.TAU);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }

    function drawPolygon(x, y, radius, sides, fill, stroke, lineWidth, rotation) {
      ctx.beginPath();
      const baseAngle = (rotation || 0) - Math.PI / 2;
      const step = acd.TAU / sides;
      for (let i = 0; i < sides; i++) {
        const angle = baseAngle + i * step;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      strokeNeonPath(stroke, lineWidth || 1, 0.22, 2.3);
    }

    function drawEnemies(state) {
      const enemies = state.enemies;
      if (!enemies.length) return;
      const visualScale = state.camera ? state.camera.enemyVisualScale || 1 : 1;
      const rotBase = state.time * 0.8;

      for (let i = 0; i < enemies.length; i++) {
        const enemy = enemies[i];
        const visualRadius = enemy.radius * visualScale;
        drawPolygon(enemy.x, enemy.y, visualRadius, enemy.shape, 'rgba(9, 12, 24, .92)', enemy.color, 2, rotBase + enemy.radius);

        if (enemy.shield > 0) {
          ctx.beginPath();
          ctx.arc(enemy.x, enemy.y, visualRadius + 5, 0, acd.TAU);
          ctx.strokeStyle = 'rgba(255,241,118,.68)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        const pct = acd.clamp(enemy.hp / enemy.maxHp, 0, 1);
        if (pct < 0.96 || enemy.type === 'boss' || enemy.type === 'harbinger') {
          const barX = enemy.x - visualRadius;
          const barY = enemy.y - visualRadius - 10;
          const barW = visualRadius * 2;
          ctx.fillStyle = 'rgba(0,0,0,.55)';
          ctx.fillRect(barX, barY, barW, 4);
          ctx.fillStyle = enemy.type === 'boss' ? '#ffffff' : '#ff335c';
          ctx.fillRect(barX, barY, barW * pct, 4);
        }
      }
    }

    function drawBullets(state) {
      const bullets = state.bullets;
      if (!bullets.length) return;

      for (let i = 0; i < bullets.length; i++) {
        const bullet = bullets[i];
        if (bullet.effect === 'nebulaCloud' && bullet.auraRadius) {
          ctx.beginPath();
          ctx.arc(bullet.x, bullet.y, bullet.auraRadius, 0, acd.TAU);
          ctx.fillStyle = 'rgba(179,108,255,.12)';
          ctx.strokeStyle = 'rgba(217,166,255,.32)';
          ctx.lineWidth = 2;
          ctx.fill();
          ctx.stroke();
        }
        drawGlowAt(bullet.x, bullet.y, bullet.radius * 2.8, bullet.color, 0.72);
        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, bullet.radius, 0, acd.TAU);
        ctx.fillStyle = bullet.color;
        ctx.fill();
      }
    }

    function drawEnemyShots(state) {
      const shots = state.enemyShots;
      if (!shots || !shots.length) return;

      for (let i = 0; i < shots.length; i++) {
        const shot = shots[i];
        const r = shot.radius || 5;
        const color = shot.color || '#ff8a3d';
        drawGlowAt(shot.x, shot.y, r * 2.5, color, 0.65);
        ctx.beginPath();
        ctx.arc(shot.x, shot.y, r, 0, acd.TAU);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }

    function drawMines(state) {
      const mines = state.mines;
      if (!mines.length) return;

      for (let i = 0; i < mines.length; i++) {
        const mine = mines[i];
        const rot = state.time * (mine.activeProjectile ? 4.4 : 1.2);
        const stroke = mine.arm > 0 ? 'rgba(141,167,184,.65)' : (mine.color || '#b36cff');
        drawPolygon(mine.x, mine.y, mine.radius, 4, 'rgba(20,8,35,.85)', stroke, 2, rot);
      }
    }

    function drawOrbitingBlades(state) {
      if (!acd.isFamilyActive(state, 'blades') || !state.tower.blades || !acd.orbitBladePositions) return;

      const radius = acd.bladeOrbitRadius(state);
      const hitRadius = acd.bladeHitRadius(state);
      const burn = state.tower.bladeBurn > 0;
      const color = burn ? acd.PALETTE.enemy.orange : acd.PALETTE.player.violet;

      ctx.beginPath();
      ctx.arc(state.center.x, state.center.y, radius, 0, acd.TAU);
      if (ctx.setLineDash) ctx.setLineDash([10, 14]);
      strokeNeonPath(burn ? 'rgba(255,138,61,.28)' : 'rgba(217,166,255,.28)', 2, 0.25, 2.2);
      if (ctx.setLineDash) ctx.setLineDash([]);

      const blades = acd.orbitBladePositions(state);
      for (let i = 0; i < blades.length; i++) {
        const blade = blades[i];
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
        ctx.fillStyle = 'rgba(9, 12, 24, .88)';
        ctx.fill();
        strokeNeonPath(color, 2.2, 0.28, 2.5);
        ctx.restore();
      }
    }

    function drawXpOrbs(state) {
      const orbs = state.xpOrbs;
      if (!orbs.length) return;

      // Batched soft halo + crisp core (2 draw calls total instead of N blurred save/restores)
      ctx.fillStyle = 'rgba(93, 255, 159, 0.22)';
      ctx.beginPath();
      for (let i = 0; i < orbs.length; i++) {
        const orb = orbs[i];
        ctx.moveTo(orb.x + 7, orb.y);
        ctx.arc(orb.x, orb.y, 7, 0, acd.TAU);
      }
      ctx.fill();

      ctx.fillStyle = '#5dff9f';
      ctx.beginPath();
      for (let i = 0; i < orbs.length; i++) {
        const orb = orbs[i];
        ctx.moveTo(orb.x + 3.5, orb.y);
        ctx.arc(orb.x, orb.y, 3.5, 0, acd.TAU);
      }
      ctx.fill();
    }

    function drawShardOrbs(state) {
      const orbs = state.shardOrbs;
      if (!orbs || !orbs.length) return;
      const color = acd.PALETTE.player.teal;

      ctx.fillStyle = 'rgba(155, 246, 255, 0.22)';
      ctx.beginPath();
      for (let i = 0; i < orbs.length; i++) {
        const orb = orbs[i];
        ctx.moveTo(orb.x + 9, orb.y);
        ctx.arc(orb.x, orb.y, 9, 0, acd.TAU);
      }
      ctx.fill();

      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < orbs.length; i++) {
        const orb = orbs[i];
        ctx.moveTo(orb.x + 4.2, orb.y);
        ctx.arc(orb.x, orb.y, 4.2, 0, acd.TAU);
      }
      ctx.fill();

      ctx.strokeStyle = 'rgba(155,246,255,.42)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < orbs.length; i++) {
        const orb = orbs[i];
        ctx.moveTo(orb.x + 7, orb.y);
        ctx.arc(orb.x, orb.y, 7, 0, acd.TAU);
      }
      ctx.stroke();
    }

    function drawBeams(state) {
      const beams = state.beams;
      if (!beams.length) return;
      const prevAlpha = ctx.globalAlpha;

      for (let i = 0; i < beams.length; i++) {
        const beam = beams[i];
        const alpha = acd.clamp(beam.life / beam.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(beam.x1, beam.y1);
        ctx.lineTo(beam.x2, beam.y2);
        strokeNeonPath(beam.color, beam.width, 0.28, 2.8);
      }
      ctx.globalAlpha = prevAlpha;
    }

    function drawParticles(state) {
      const particles = state.particles;
      if (!particles.length) return;
      const prevAlpha = ctx.globalAlpha;

      for (let i = 0; i < particles.length; i++) {
        const particle = particles[i];
        const alpha = acd.clamp(particle.life / particle.maxLife, 0, 1);
        if (alpha <= 0.01) continue;

        if (particle.type === 'spark') {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = particle.color;
          const s = particle.size;
          ctx.fillRect(particle.x - s * 0.5, particle.y - s * 0.5, s, s);
        } else if (particle.type === 'trail') {
          ctx.globalAlpha = alpha * 0.72;
          ctx.fillStyle = particle.color;
          ctx.beginPath();
          ctx.arc(particle.x, particle.y, particle.size, 0, acd.TAU);
          ctx.fill();
        } else if (particle.type === 'ring') {
          ctx.globalAlpha = alpha;
          ctx.beginPath();
          ctx.arc(particle.x, particle.y, particle.r, 0, acd.TAU);
          strokeNeonPath(particle.color, 3, 0.26, 2.6);
        }
      }
      ctx.globalAlpha = prevAlpha;
    }

    function drawFloatTexts(state) {
      const texts = state.floatTexts;
      if (!texts.length) return;

      const prevAlpha = ctx.globalAlpha;
      ctx.textAlign = 'center';
      let lastSize = -1;

      for (let i = 0; i < texts.length; i++) {
        const text = texts[i];
        const alpha = acd.clamp(text.life / text.maxLife, 0, 1);
        if (alpha <= 0.01) continue;
        if (text.size !== lastSize) {
          lastSize = text.size;
          ctx.font = `800 ${lastSize}px ui-monospace, monospace`;
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = text.color;
        ctx.fillText(text.text, text.x, text.y);
      }
      ctx.globalAlpha = prevAlpha;
    }

    return { measureViewport, resize, draw, worldToScreen, screenToWorld };
  }

  acd.FAMILY_VISUALS = FAMILY_VISUALS;
  acd.towerVisualProfile = towerVisualProfile;
  acd.createRenderer = createRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
