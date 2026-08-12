(function initAtcSimTowerView(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Airports = AtcSim.Airports;
  const Aircraft = AtcSim.Aircraft;

  // Top-down view of the tower's field.
  //
  // The projection is the only place that knows screen y grows downward: everything upstream
  // works in the world frame (feet, x east, y north). Keeping that boundary sharp is what will
  // let the TRACON and En Route views be new files rather than new coordinate systems.
  //
  // Symbol sizes are in pixels rather than feet on purpose. A 737 drawn to scale on a view this
  // wide would be four pixels long; controllers read symbols and data blocks, not silhouettes.

  function createTowerView(canvas, world) {
    const context = canvas.getContext('2d');
    const state = {
      scale: 1,          // pixels per foot
      width: 0,
      height: 0,
      ratio: 1,
      zoom: 1             // multiplies the default widthFt-implied scale; see setZoom()
    };

    function config() { return world.config; }

    // Recomputes state.scale from the current box size and zoom level. Called by both resize()
    // (box size changed) and setZoom() (zoom changed, box size did not) so the two never drift
    // out of sync with each other.
    function applyScale() {
      state.scale = (state.width / config().view.widthFt) * state.zoom;
    }

    function setZoom(zoom) {
      const view = config().view;
      state.zoom = Geo.clamp(zoom, view.minZoom || 0.1, view.maxZoom || 10);
      applyScale();
      return state.zoom;
    }

    function zoomIn() { return setZoom(state.zoom * (config().view.zoomStep || 1.25)); }
    function zoomOut() { return setZoom(state.zoom / (config().view.zoomStep || 1.25)); }
    function resetZoom() { return setZoom(1); }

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

    // Every reboot (sandbox relaunch, tutorial exit) calls createTowerView again against the
    // same canvas without this: each call left its own observer running forever against a
    // closed-over, now-orphaned `state`/`context`, leaking one ResizeObserver per reboot.
    function dispose() {
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
    }

    function toScreen(worldX, worldY) {
      const view = config().view;
      return {
        x: (worldX - view.centerX) * state.scale + state.width / 2,
        y: state.height / 2 - (worldY - view.centerY) * state.scale
      };
    }

    function toWorld(screenX, screenY) {
      const view = config().view;
      return {
        x: (screenX - state.width / 2) / state.scale + view.centerX,
        y: view.centerY - (screenY - state.height / 2) / state.scale
      };
    }

    function feetToPixels(feet) { return feet * state.scale; }
    function pixelsToFeet(pixels) { return pixels / state.scale; }

    // ---- Field ---------------------------------------------------------------------------

    function drawBackground() {
      const colors = config().colors;
      context.fillStyle = colors.ground;
      context.fillRect(0, 0, state.width, state.height);
    }

    function drawRampApron() {
      const colors = config().colors;
      const topLeft = toScreen(-2450, -1250);
      const bottomRight = toScreen(-350, -1950);
      context.fillStyle = colors.gate;
      context.globalAlpha = 0.45;
      context.fillRect(topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);
      context.globalAlpha = 1;
    }

    function drawTaxiways() {
      const colors = config().colors;
      const airport = world.airport;
      const nodes = Airports.index(airport).nodesById;

      context.lineCap = 'round';
      context.lineJoin = 'round';

      airport.edges.forEach(edge => {
        const from = nodes[edge[0]];
        const to = nodes[edge[1]];
        if (!from || !to) return;
        // Runway-to-runway edges are the runway surface itself, drawn separately.
        if (from.kind === 'runway' && to.kind === 'runway') return;

        const start = toScreen(from.x, from.y);
        const end = toScreen(to.x, to.y);
        const isRamp = from.kind === 'gate' || to.kind === 'gate'
          || from.kind === 'ramp' || to.kind === 'ramp';

        context.strokeStyle = colors.pavement;
        context.lineWidth = Math.max(isRamp ? 3 : 5, feetToPixels(isRamp ? 60 : 90));
        context.beginPath();
        context.moveTo(start.x, start.y);
        context.lineTo(end.x, end.y);
        context.stroke();

        context.strokeStyle = colors.pavementEdge;
        context.lineWidth = 1;
        context.globalAlpha = 0.5;
        context.stroke();
        context.globalAlpha = 1;
      });
    }

    function drawRunway(runway) {
      const colors = config().colors;
      const first = runway.ends[0];
      const second = runway.ends[1];
      const halfWidth = Math.max(4, feetToPixels(runway.widthFt) / 2);

      const start = toScreen(first.threshold.x, first.threshold.y);
      const end = toScreen(second.threshold.x, second.threshold.y);

      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      const length = Math.hypot(end.x - start.x, end.y - start.y);

      context.save();
      context.translate(start.x, start.y);
      context.rotate(angle);

      context.fillStyle = colors.runway;
      context.fillRect(0, -halfWidth, length, halfWidth * 2);
      context.strokeStyle = colors.runwayEdge;
      context.lineWidth = 1.5;
      context.strokeRect(0, -halfWidth, length, halfWidth * 2);

      // Dashed centreline.
      context.strokeStyle = colors.centerline;
      context.globalAlpha = 0.65;
      context.lineWidth = 1;
      context.setLineDash([10, 12]);
      context.beginPath();
      context.moveTo(6, 0);
      context.lineTo(length - 6, 0);
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;

      // Threshold bars at both ends.
      context.fillStyle = colors.centerline;
      context.globalAlpha = 0.8;
      for (let i = -2; i <= 2; i += 1) {
        context.fillRect(3, i * (halfWidth / 3) - 1, 8, 2);
        context.fillRect(length - 11, i * (halfWidth / 3) - 1, 8, 2);
      }
      context.globalAlpha = 1;
      context.restore();

      // Runway designators, upright regardless of runway orientation.
      context.fillStyle = colors.runwayEdge;
      context.font = '600 11px "Segoe UI", system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      runway.ends.forEach(runwayEnd => {
        const outside = Geo.fromTrackOffset(
          runwayEnd.threshold.x, runwayEnd.threshold.y, runwayEnd.heading, -450, 0
        );
        const point = toScreen(outside.x, outside.y);
        context.fillText(runwayEnd.id, point.x, point.y);
      });
    }

    function drawHoldShortBars() {
      const colors = config().colors;
      const airport = world.airport;

      context.strokeStyle = colors.holdShort;
      context.lineWidth = 2;
      airport.nodes.forEach(node => {
        if (node.kind !== 'holdShort') return;
        const centre = toScreen(node.x, node.y);
        const halfLength = Math.max(5, feetToPixels(110));
        context.beginPath();
        context.moveTo(centre.x - halfLength, centre.y);
        context.lineTo(centre.x + halfLength, centre.y);
        context.stroke();
      });
    }

    function drawGates() {
      const colors = config().colors;
      context.fillStyle = colors.labelSelected;
      context.font = '9px "Segoe UI", system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'top';

      world.airport.nodes.forEach(node => {
        if (node.kind !== 'gate') return;
        const point = toScreen(node.x, node.y);
        context.fillStyle = colors.pavementEdge;
        context.fillRect(point.x - 4, point.y - 4, 8, 8);
        context.fillStyle = colors.label;
        context.globalAlpha = 0.7;
        context.fillText(node.id, point.x, point.y + 7);
        context.globalAlpha = 1;
      });
    }

    // ---- Aircraft ---------------------------------------------------------------------------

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

    function drawAircraftSymbol(aircraft, selected, pose) {
      const point = toScreen(pose.x, pose.y);
      const color = symbolColor(aircraft, selected);
      const airborne = Aircraft.isAirborne(aircraft);
      const size = airborne ? 7 : 6;

      context.save();
      context.translate(point.x, point.y);
      // Canvas rotation is clockwise from the +x axis; headings are clockwise from north, so
      // the symbol just needs the heading applied directly to a north-pointing shape.
      context.rotate(Geo.normalizeHeading(pose.headingDeg) * Math.PI / 180);

      context.fillStyle = color;
      context.strokeStyle = color;
      context.lineWidth = 1.5;

      if (airborne) {
        // Chevron - reads as a direction of flight at a glance.
        context.beginPath();
        context.moveTo(0, -size);
        context.lineTo(size * 0.72, size * 0.7);
        context.lineTo(0, size * 0.3);
        context.lineTo(-size * 0.72, size * 0.7);
        context.closePath();
        context.fill();
      } else {
        // Ground symbol: a small aircraft plan form so taxi orientation is obvious.
        context.beginPath();
        context.moveTo(0, -size);
        context.lineTo(0, size * 0.8);
        context.moveTo(-size * 0.8, 0);
        context.lineTo(size * 0.8, 0);
        context.moveTo(-size * 0.45, size * 0.65);
        context.lineTo(size * 0.45, size * 0.65);
        context.stroke();
      }

      context.restore();

      if (selected) {
        context.strokeStyle = config().colors.aircraftSelected;
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(point.x, point.y, size + 6, 0, Math.PI * 2);
        context.stroke();
      }
      return point;
    }

    // Two-line data block, offset so it does not sit on top of the symbol.
    function drawDataBlock(aircraft, point, selected) {
      const colors = config().colors;
      const offset = config().view.labelOffsetPx;

      context.font = '10px "Consolas", "Segoe UI", monospace';
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.fillStyle = selected ? colors.labelSelected : colors.label;

      const lines = [aircraft.callsign];
      if (Aircraft.isAirborne(aircraft)) {
        lines.push(
          Math.round(aircraft.altitudeFt / 100) + ' ' + Math.round(aircraft.speedKt)
        );
      } else {
        lines.push(aircraft.typeId + ' ' + Aircraft.describeState(aircraft));
      }

      context.globalAlpha = selected ? 1 : 0.82;
      lines.forEach((line, index) => {
        context.fillText(line, point.x + offset, point.y - 4 + index * 11);
      });
      context.globalAlpha = 1;

      // Leader line from the symbol to the block.
      context.strokeStyle = selected ? colors.labelSelected : colors.label;
      context.globalAlpha = 0.35;
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(point.x + 6, point.y);
      context.lineTo(point.x + offset - 2, point.y);
      context.stroke();
      context.globalAlpha = 1;
    }

    // ---- Overlays -----------------------------------------------------------------------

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

    function drawScaleBar() {
      const colors = config().colors;
      const lengthPx = feetToPixels(Geo.nmToFt(1));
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
      context.fillText('1 nm', baseX, baseY - 6);
      context.globalAlpha = 1;
    }

    // ---- Frame ---------------------------------------------------------------------------

    function render(selectedId, alpha) {
      const clampedAlpha = Geo.clamp(alpha === undefined ? 1 : alpha, 0, 1);

      context.setTransform(state.ratio, 0, 0, state.ratio, 0, 0);
      drawBackground();
      drawRampApron();
      drawTaxiways();
      world.airport.runways.forEach(drawRunway);
      drawHoldShortBars();
      drawGates();

      world.aircraft.forEach(aircraft => {
        if (Aircraft.isAirborne(aircraft)) drawTrail(aircraft, interpolatedPose(aircraft, clampedAlpha));
      });
      world.aircraft.forEach(aircraft => {
        const selected = aircraft.id === selectedId;
        const pose = interpolatedPose(aircraft, clampedAlpha);
        const point = drawAircraftSymbol(aircraft, selected, pose);
        // Text stays on the raw, non-interpolated fields - a rounded readout does not need
        // sub-tick smoothness, only the moving glyph does.
        drawDataBlock(aircraft, point, selected);
      });

      drawWindIndicator();
      drawScaleBar();
    }

    // Click target radius, expressed in world units so it stays a constant size on screen
    // however the view is scaled.
    function pickRadiusFt() {
      return pixelsToFeet(18);
    }

    resize();

    return {
      render,
      resize,
      toScreen,
      toWorld,
      pickRadiusFt,
      feetToPixels,
      pixelsToFeet,
      interpolatedPose,
      dispose,
      setZoom,
      zoomIn,
      zoomOut,
      resetZoom,
      get state() { return state; }
    };
  }

  AtcSim.TowerView = { create: createTowerView };
})(typeof window !== 'undefined' ? window : globalThis);
