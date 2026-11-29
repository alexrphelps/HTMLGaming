(function initAtcSimScopeBase(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Aircraft = AtcSim.Aircraft;

  // Everything a scope view needs that has nothing to do with which discipline it is drawing:
  // the canvas/DPI plumbing, the world-to-screen projection, zoom, and the handful of overlays
  // and per-aircraft helpers that are identical whether you are looking at a tower cab's field or
  // a radar scope forty miles across.
  //
  // The projection is the only place in the whole game that knows screen y grows downward -
  // everything upstream works in the world frame (feet, x east, y north). That boundary is what
  // lets render/towerView.js and render/radarView.js be two files that draw different things
  // rather than two coordinate systems.
  //
  // A view built on this is responsible for its own render(), its own map/field drawing, and its
  // own aircraft symbols and data blocks. It must return the same public key set every other view
  // returns (game.js consumes one interface regardless of discipline) - see towerView.js's return
  // for the canonical list, and note that `state` is a getter and so cannot be spread or
  // Object.assign'd without being flattened into a snapshot.

  function createScopeBase(canvas, world) {
    const context = canvas.getContext('2d');
    const state = {
      scale: 1,          // pixels per foot
      width: 0,
      height: 0,
      ratio: 1,
      zoom: 1,           // multiplies the default widthFt-implied scale; see setZoom()
      panX: 0,           // world feet pan offset from config().view.centerX
      panY: 0            // world feet pan offset from config().view.centerY
    };

    let rbl = null;
    let vectorDrag = null;

    function config() { return world.config; }

    function applyScale() {
      state.scale = (state.width / config().view.widthFt) * state.zoom;
    }

    function setZoom(zoom) {
      const view = config().view;
      state.zoom = Geo.clamp(zoom, view.minZoom || 0.1, view.maxZoom || 10);
      applyScale();
      return state.zoom;
    }

    // Zoom anchored around a specific screen coordinate (cursor-centered zoom).
    function setZoomAt(zoom, screenX, screenY) {
      const before = toWorld(screenX, screenY);
      setZoom(zoom);
      const after = toWorld(screenX, screenY);
      state.panX += before.x - after.x;
      state.panY += before.y - after.y;
      return state.zoom;
    }

    function panByPixels(dx, dy) {
      if (!state.scale) return;
      state.panX -= dx / state.scale;
      state.panY += dy / state.scale;
    }

    function setPan(x, y) {
      state.panX = Number(x) || 0;
      state.panY = Number(y) || 0;
    }

    function setRbl(spec) { rbl = spec || null; }
    function setVectorDrag(spec) { vectorDrag = spec || null; }

    function zoomIn() { return setZoom(state.zoom * (config().view.zoomStep || 1.25)); }
    function zoomOut() { return setZoom(state.zoom / (config().view.zoomStep || 1.25)); }
    function resetZoom() {
      state.panX = 0;
      state.panY = 0;
      return setZoom(1);
    }

    // Matches the drawing buffer to the element's CSS size so the field stays crisp on high-DPI
    // displays and the projection stays correct after a window resize. Capped the same way the
    // rest of the hub's canvas games are (e.g. games/lightpath/js/render.js) - page zoom
    // multiplies devicePixelRatio in Chrome, so an uncapped ratio lets the physical backing store
    // grow without bound at high zoom on a high-DPI display.
    function resize() {
      const ratio = Math.min(3, Math.max(1, root.devicePixelRatio || 1));
      const width = canvas.clientWidth || canvas.width;
      const height = canvas.clientHeight || canvas.height;

      state.ratio = ratio;
      state.width = width;
      state.height = height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      applyScale();
      return state;
    }

    // Window resize only ever fires for window-level changes - it misses trackpad/pinch zoom,
    // which is a visual-viewport zoom in most browsers and never touches window size. A
    // ResizeObserver on the canvas's own container catches every cause of a box-size change
    // (window resize, Ctrl +/- zoom, pinch zoom, sidebar layout changes) through one mechanism.
    // Batched through rAF so a smooth zoom gesture - which can fire many observer callbacks in a
    // few frames - clears and resizes the canvas at most once per rendered frame instead of
    // flickering; `resize()` itself stays synchronous, since game.js needs an immediate resize on
    // screen transitions.
    let resizeScheduled = false;
    function scheduleResize() {
      if (resizeScheduled) return;
      resizeScheduled = true;
      root.requestAnimationFrame(() => {
        resizeScheduled = false;
        resize();
      });
    }

    let resizeObserver = null;
    if (typeof root.ResizeObserver !== 'undefined' && canvas.parentElement) {
      resizeObserver = new root.ResizeObserver(scheduleResize);
      resizeObserver.observe(canvas.parentElement);
    }

    // Every reboot (sandbox relaunch, tutorial exit, a discipline change) creates a view again
    // against the same canvas without this: each call left its own observer running forever
    // against a closed-over, now-orphaned `state`/`context`, leaking one ResizeObserver per
    // reboot.
    function dispose() {
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
    }

    function toScreen(worldX, worldY) {
      const view = config().view;
      return {
        x: (worldX - (view.centerX + state.panX)) * state.scale + state.width / 2,
        y: state.height / 2 - (worldY - (view.centerY + state.panY)) * state.scale
      };
    }

    function toWorld(screenX, screenY) {
      const view = config().view;
      return {
        x: (screenX - state.width / 2) / state.scale + view.centerX + state.panX,
        y: view.centerY + state.panY - (screenY - state.height / 2) / state.scale
      };
    }

    function feetToPixels(feet) { return feet * state.scale; }
    function pixelsToFeet(pixels) { return pixels / state.scale; }

    // Click target radius, expressed in world units so it stays a constant size on screen
    // however the view is scaled.
    function pickRadiusFt() {
      return pixelsToFeet(18);
    }

    function drawBackground() {
      const colors = config().colors;
      context.fillStyle = colors.ground;
      context.fillRect(0, 0, state.width, state.height);
    }

    // The sim advances in fixed 1/30s ticks but the canvas draws on every animation frame, which
    // is typically faster. Drawing the raw tick-boundary pose every frame would make motion look
    // like ~30fps steps regardless of the display's actual rate. Interpolating between the
    // previous and current tick's pose - the standard fixed-timestep-simulation technique - fills
    // in the gap smoothly. `alpha` (from the clock) is how far real time has already progressed
    // into the next, not-yet-run tick; `aircraft.prev*` is written once per tick, right before the
    // sim mutates the "current" fields, by sim/aircraft.js's update().
    function interpolatedPose(aircraft, alpha) {
      return {
        x: aircraft.prevX + (aircraft.x - aircraft.prevX) * alpha,
        y: aircraft.prevY + (aircraft.y - aircraft.prevY) * alpha,
        headingDeg: Geo.lerpHeading(aircraft.prevHeadingDeg, aircraft.headingDeg, alpha)
      };
    }

    function drawTrail(aircraft, pose) {
      if (!aircraft.trail || aircraft.trail.length < 2) return;
      const colors = config().colors;
      context.strokeStyle = colors.trail;
      context.lineWidth = 1;
      context.beginPath();
      aircraft.trail.forEach((point, index) => {
        const screen = toScreen(point.x, point.y);
        if (index === 0) context.moveTo(screen.x, screen.y);
        else context.lineTo(screen.x, screen.y);
      });
      const head = toScreen(pose.x, pose.y);
      context.lineTo(head.x, head.y);
      context.stroke();
    }

    function symbolColor(aircraft, selected) {
      const colors = config().colors;
      if (selected) return colors.aircraftSelected;
      return Aircraft.isAirborne(aircraft) ? colors.aircraftAir : colors.aircraftGround;
    }

    function drawWindIndicator() {
      const colors = config().colors;
      const originX = state.width - 52;
      const originY = 52;

      context.strokeStyle = colors.pavementEdge;
      context.lineWidth = 1;
      context.beginPath();
      context.arc(originX, originY, 22, 0, Math.PI * 2);
      context.stroke();

      // The barb points the way the wind is coming FROM, as on a real wind indicator.
      const from = Geo.headingVector(world.wind.directionDeg);
      context.strokeStyle = colors.holdShort;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(originX + from.x * 20, originY - from.y * 20);
      context.lineTo(originX - from.x * 8, originY + from.y * 8);
      context.stroke();

      context.fillStyle = colors.label;
      context.font = '9px "Segoe UI", system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'top';
      context.fillText(
        Geo.formatHeading(world.wind.directionDeg) + '/' + world.wind.speedKt,
        originX, originY + 26
      );
    }

    // `distanceNm` lets a wide-scale view label a bar the player can actually read - a 1nm bar on
    // a 50nm scope is a few pixels long.
    function drawScaleBar(distanceNm) {
      const colors = config().colors;
      const span = distanceNm || 1;
      const lengthPx = feetToPixels(Geo.nmToFt(span));
      const baseX = 18;
      const baseY = state.height - 20;

      context.strokeStyle = colors.pavementEdge;
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(baseX, baseY);
      context.lineTo(baseX + lengthPx, baseY);
      context.moveTo(baseX, baseY - 4);
      context.lineTo(baseX, baseY + 4);
      context.moveTo(baseX + lengthPx, baseY - 4);
      context.lineTo(baseX + lengthPx, baseY + 4);
      context.stroke();

      context.fillStyle = colors.label;
      context.font = '9px "Segoe UI", system-ui, sans-serif';
      context.textAlign = 'left';
      context.textBaseline = 'bottom';
      context.globalAlpha = 0.75;
      context.fillText(span + ' nm', baseX, baseY - 6);
      context.globalAlpha = 1;
    }

    // Draws tactical overlays: selected aircraft's planned route/heading, Range & Bearing Line
    // (RBL) measurement ruler, and live drag-vectoring preview.
    function drawOverlays(selectedAircraft) {
      const colors = config().colors;

      if (selectedAircraft) {
        context.strokeStyle = colors.routePreview || 'rgba(255, 200, 87, 0.45)';
        context.lineWidth = 1.5;
        context.setLineDash([5, 5]);
        if (selectedAircraft.domain === 'ground' && selectedAircraft.route && selectedAircraft.route.length > 0) {
          context.beginPath();
          const start = toScreen(selectedAircraft.x, selectedAircraft.y);
          context.moveTo(start.x, start.y);
          for (let i = selectedAircraft.routeIndex; i < selectedAircraft.route.length; i += 1) {
            const node = AtcSim.Airports.getNode(world.airport, selectedAircraft.route[i]);
            if (!node) continue;
            const pt = toScreen(node.x, node.y);
            context.lineTo(pt.x, pt.y);
          }
          context.stroke();
        } else if (Aircraft.isAirborne(selectedAircraft)) {
          context.beginPath();
          const start = toScreen(selectedAircraft.x, selectedAircraft.y);
          context.moveTo(start.x, start.y);
          if (selectedAircraft.waypoints && selectedAircraft.waypointIndex < selectedAircraft.waypoints.length) {
            for (let i = selectedAircraft.waypointIndex; i < selectedAircraft.waypoints.length; i += 1) {
              const wp = selectedAircraft.waypoints[i];
              const pt = toScreen(wp.x, wp.y);
              context.lineTo(pt.x, pt.y);
            }
          } else {
            const distFt = Geo.ktToFps(Math.max(100, selectedAircraft.speedKt)) * 120;
            const projected = Geo.advance(selectedAircraft, selectedAircraft.targetHeading, distFt);
            const endPt = toScreen(projected.x, projected.y);
            context.lineTo(endPt.x, endPt.y);
          }
          context.stroke();
        }
        context.setLineDash([]);
      }

      if (vectorDrag) {
        const ac = world.aircraft.find(item => item.id === vectorDrag.aircraftId);
        if (ac) {
          const from = toScreen(ac.x, ac.y);
          const to = toScreen(vectorDrag.toWorld.x, vectorDrag.toWorld.y);
          context.strokeStyle = colors.aircraftSelected;
          context.lineWidth = 1.8;
          context.setLineDash([6, 4]);
          context.beginPath();
          context.moveTo(from.x, from.y);
          context.lineTo(to.x, to.y);
          context.stroke();
          context.setLineDash([]);

          const label = vectorDrag.snapFix
            ? ('DCT ' + vectorDrag.snapFix)
            : ('HDG ' + Geo.formatHeading(vectorDrag.headingDeg) + '°');
          context.fillStyle = colors.aircraftSelected;
          context.font = '700 10px "Consolas", monospace';
          context.textAlign = 'left';
          context.textBaseline = 'bottom';
          context.fillText(label, to.x + 8, to.y - 6);
        }
      }

      if (rbl && rbl.fromWorld && rbl.toWorld) {
        const a = toScreen(rbl.fromWorld.x, rbl.fromWorld.y);
        const b = toScreen(rbl.toWorld.x, rbl.toWorld.y);
        const distFt = Geo.distance(rbl.fromWorld.x, rbl.fromWorld.y, rbl.toWorld.x, rbl.toWorld.y);
        const distNm = Geo.ftToNm(distFt);
        const brg = Geo.bearing(rbl.fromWorld.x, rbl.fromWorld.y, rbl.toWorld.x, rbl.toWorld.y);
        const refSpeedKt = (selectedAircraft && selectedAircraft.speedKt > 40) ? selectedAircraft.speedKt : 200;
        const etaSec = distFt / Geo.ktToFps(refSpeedKt);

        context.strokeStyle = colors.rblLine || '#38bdf8';
        context.lineWidth = 1.4;
        context.setLineDash([4, 3]);
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        context.stroke();
        context.setLineDash([]);

        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        context.fillStyle = colors.rblLine || '#38bdf8';
        context.font = '700 10px "Consolas", monospace';
        context.textAlign = 'center';
        context.textBaseline = 'bottom';
        context.fillText(
          distNm.toFixed(1) + ' NM · ' + Geo.formatHeading(brg) + '° · ' + AtcSim.Clock.formatElapsed(etaSec),
          midX, midY - 6
        );
      }
    }

    resize();

    return {
      context,
      config,
      resize,
      toScreen,
      toWorld,
      pickRadiusFt,
      feetToPixels,
      pixelsToFeet,
      interpolatedPose,
      drawBackground,
      drawTrail,
      symbolColor,
      drawWindIndicator,
      drawScaleBar,
      drawOverlays,
      dispose,
      setZoom,
      setZoomAt,
      panByPixels,
      setPan,
      setRbl,
      setVectorDrag,
      zoomIn,
      zoomOut,
      resetZoom,
      get state() { return state; }
    };
  }

  AtcSim.ScopeBase = { create: createScopeBase };
})(typeof window !== 'undefined' ? window : globalThis);
