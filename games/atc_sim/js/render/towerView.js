(function initAtcSimTowerView(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Airports = AtcSim.Airports;
  const Aircraft = AtcSim.Aircraft;

  // Top-down view of the tower's field.
  //
  // The canvas/DPI plumbing, the projection, zoom and the shared overlays live in
  // render/scopeBase.js - this file is only the things that are specific to looking at one
  // airport's surface: taxiways, runways, hold-short bars, gates, and a ground-oriented aircraft
  // symbol and data block.
  //
  // Symbol sizes are in pixels rather than feet on purpose. A 737 drawn to scale on a view this
  // wide would be four pixels long; controllers read symbols and data blocks, not silhouettes.

  function createTowerView(canvas, world) {
    const base = AtcSim.ScopeBase.create(canvas, world);
    const context = base.context;
    const config = base.config;
    const toScreen = base.toScreen;
    const feetToPixels = base.feetToPixels;

    // ---- Field ---------------------------------------------------------------------------

    function drawRampApron() {
      const colors = config().colors;
      const airport = world.airport;
      const graph = Airports.index(airport);
      const ramps = airport.nodes.filter(n => n.kind === 'ramp');
      if (ramps.length === 0) return;

      context.fillStyle = colors.gate;
      context.globalAlpha = 0.42;

      ramps.forEach(ramp => {
        const group = [ramp];
        (graph.adjacency[ramp.id] || []).forEach(neighborId => {
          const n = graph.nodesById[neighborId];
          if (n && n.kind === 'gate') group.push(n);
        });
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        group.forEach(n => {
          if (n.x < minX) minX = n.x;
          if (n.x > maxX) maxX = n.x;
          if (n.y < minY) minY = n.y;
          if (n.y > maxY) maxY = n.y;
        });
        const pad = 260;
        const topLeft = toScreen(minX - pad, maxY + pad);
        const bottomRight = toScreen(maxX + pad, minY - pad);
        context.fillRect(topLeft.x, topLeft.y, bottomRight.x - topLeft.x, bottomRight.y - topLeft.y);
      });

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

      // Highlight occupied runway surface using live occupancy tracking.
      const occupants = world.runwayOccupants ? world.runwayOccupants(first.id) : [];
      if (occupants.length > 0) {
        context.fillStyle = occupants.length > 1
          ? (colors.runwayIncursion || 'rgba(255, 107, 107, 0.36)')
          : (colors.runwayOccupied || 'rgba(240, 180, 41, 0.28)');
        context.fillRect(0, -halfWidth, length, halfWidth * 2);
      }

      context.strokeStyle = occupants.length > 1
        ? (colors.aircraftConflict || '#ff6b6b')
        : (occupants.length === 1 ? colors.holdShort : colors.runwayEdge);
      context.lineWidth = occupants.length > 0 ? 2 : 1.5;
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

      // Closed runway X marker and active departure wake hold timer.
      const closure = AtcSim.GroundTraffic && AtcSim.GroundTraffic.isRunwayClosed(world, first.id);
      if (closure) {
        const midX = (start.x + end.x) / 2;
        const midY = (start.y + end.y) / 2;
        context.strokeStyle = colors.aircraftConflict || '#ff6b6b';
        context.lineWidth = 2.5;
        context.beginPath();
        context.moveTo(midX - 8, midY - 8);
        context.lineTo(midX + 8, midY + 8);
        context.moveTo(midX + 8, midY - 8);
        context.lineTo(midX - 8, midY + 8);
        context.stroke();
        context.fillStyle = colors.aircraftConflict || '#ff6b6b';
        context.font = '700 9px "Consolas", monospace';
        context.textAlign = 'center';
        context.textBaseline = 'bottom';
        context.fillText('CLSD ' + Math.ceil(closure.until - world.simTime) + 's', midX, midY - 10);
      }

      const wake = AtcSim.GroundTraffic && AtcSim.GroundTraffic.activeWakeTimer(world, first.id);
      if (wake) {
        const rem = Math.ceil(wake.until - world.simTime);
        const midX = (start.x + end.x) / 2;
        const midY = (start.y + end.y) / 2;
        context.fillStyle = colors.holdShort;
        context.font = '700 9px "Consolas", monospace';
        context.textAlign = 'center';
        context.textBaseline = 'top';
        context.fillText('WAKE ' + AtcSim.Clock.formatElapsed(rem), midX, midY + halfWidth + 6);
      }

      // Runway designators, upright regardless of runway orientation. Placed just inside each
      // threshold and pushed to whichever side of centreline that end's own hold-short is NOT
      // on, rather than out past the threshold on the extended centreline - at whole-field zoom
      // that spot can sit right on top of the hold-short bar, or (for runways whose thresholds
      // happen to be near another runway's own extended centreline, e.g. two crossing/parallel
      // fields sharing a corner) right on top of that runway's own designator.
      context.fillStyle = colors.runwayEdge;
      context.font = '600 11px "Segoe UI", system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      const span = Geo.distance(first.threshold.x, first.threshold.y, second.threshold.x, second.threshold.y);
      const along = Math.min(Geo.clamp(span * 0.12, 100, 400), span * 0.35);
      runway.ends.forEach(runwayEnd => {
        const holdShort = Airports.getNode(world.airport, runwayEnd.holdShortNode);
        let side = -1;
        if (holdShort) {
          const toHoldShort = Geo.trackOffset(
            runwayEnd.threshold.x, runwayEnd.threshold.y, runwayEnd.heading, holdShort.x, holdShort.y
          );
          side = toHoldShort.cross >= 0 ? -1 : 1;
        }
        const cross = side * (runway.widthFt / 2 + 150);
        const spot = Geo.fromTrackOffset(
          runwayEnd.threshold.x, runwayEnd.threshold.y, runwayEnd.heading, along, cross
        );
        const point = toScreen(spot.x, spot.y);
        context.fillText(runwayEnd.id, point.x, point.y);
      });
    }

    function drawHoldShortBars() {
      const colors = config().colors;
      const airport = world.airport;
      const graph = Airports.index(airport);

      context.strokeStyle = colors.holdShort;
      context.lineWidth = 2;
      airport.nodes.forEach(node => {
        if (node.kind !== 'holdShort') return;
        const centre = toScreen(node.x, node.y);
        const halfLength = Math.max(5, feetToPixels(110));

        // Orient the painted hold-short bar perpendicular to the connector leading onto the runway.
        let angle = 0;
        const neighbors = graph.adjacency[node.id] || [];
        const runwayNode = neighbors
          .map(id => graph.nodesById[id])
          .find(n => n && n.kind === 'runway');
        if (runwayNode) {
          const rScreen = toScreen(runwayNode.x, runwayNode.y);
          angle = Math.atan2(rScreen.y - centre.y, rScreen.x - centre.x) + Math.PI / 2;
        }
        const dx = Math.cos(angle) * halfLength;
        const dy = Math.sin(angle) * halfLength;

        context.beginPath();
        context.moveTo(centre.x - dx, centre.y - dy);
        context.lineTo(centre.x + dx, centre.y + dy);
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

    function drawAircraftSymbol(aircraft, selected, pose) {
      const point = toScreen(pose.x, pose.y);
      const colors = config().colors;
      const color = aircraft.conflict
        ? colors.aircraftConflict
        : (aircraft.emergency ? (colors.aircraftEmergency || colors.aircraftConflict)
          : (aircraft.nordo && !selected ? (colors.aircraftNordo || '#c084fc')
            : base.symbolColor(aircraft, selected)));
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
      context.fillStyle = aircraft.conflict
        ? colors.aircraftConflict
        : (aircraft.emergency ? (colors.aircraftEmergency || colors.aircraftConflict)
          : (selected ? colors.labelSelected : colors.label));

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

    // ---- Frame ---------------------------------------------------------------------------

    function drawStcaOverlays() {
      const conflicts = world.predictedConflicts || [];
      if (conflicts.length === 0) return;
      const colors = config().colors;
      conflicts.forEach(item => {
        const a = world.find(item.pair[0]);
        const b = world.find(item.pair[1]);
        if (!a || !b) return;
        const pa = toScreen(a.x, a.y);
        const pb = toScreen(b.x, b.y);
        const ca = toScreen(item.posA.x, item.posA.y);
        const cb = toScreen(item.posB.x, item.posB.y);

        context.strokeStyle = colors.conflictVector || '#ff6b6b';
        context.lineWidth = 1;
        context.setLineDash([4, 4]);
        context.beginPath();
        context.moveTo(pa.x, pa.y);
        context.lineTo(ca.x, ca.y);
        context.moveTo(pb.x, pb.y);
        context.lineTo(cb.x, cb.y);
        context.stroke();
        context.setLineDash([]);

        const midX = (ca.x + cb.x) / 2;
        const midY = (ca.y + cb.y) / 2;
        context.fillStyle = colors.aircraftConflict || '#ff6b6b';
        context.font = '700 9px "Consolas", monospace';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText('CA ' + Math.ceil(item.tCpaSec) + 's', midX, midY - 8);
      });
    }

    function render(selectedId, alpha) {
      const state = base.state;
      const clampedAlpha = Geo.clamp(alpha === undefined ? 1 : alpha, 0, 1);

      context.setTransform(state.ratio, 0, 0, state.ratio, 0, 0);
      base.drawBackground();
      drawRampApron();
      drawTaxiways();
      world.airport.runways.forEach(drawRunway);
      drawHoldShortBars();
      drawGates();
      drawStcaOverlays();

      world.aircraft.forEach(aircraft => {
        if (Aircraft.isAirborne(aircraft)) {
          base.drawTrail(aircraft, base.interpolatedPose(aircraft, clampedAlpha));
        }
      });
      world.aircraft.forEach(aircraft => {
        const selected = aircraft.id === selectedId;
        const pose = base.interpolatedPose(aircraft, clampedAlpha);
        const point = drawAircraftSymbol(aircraft, selected, pose);
        // Text stays on the raw, non-interpolated fields - a rounded readout does not need
        // sub-tick smoothness, only the moving glyph does.
        drawDataBlock(aircraft, point, selected);
      });

      const selectedAc = selectedId ? world.aircraft.find(item => item.id === selectedId) : null;
      base.drawOverlays(selectedAc);

      base.drawWindIndicator();
      base.drawScaleBar(1);
    }

    // Listed key by key rather than spread from `base`: `state` is a getter, and Object.assign
    // would flatten it into a one-time snapshot that never sees another resize or zoom.
    return {
      render,
      resize: base.resize,
      toScreen: base.toScreen,
      toWorld: base.toWorld,
      pickRadiusFt: base.pickRadiusFt,
      feetToPixels: base.feetToPixels,
      pixelsToFeet: base.pixelsToFeet,
      interpolatedPose: base.interpolatedPose,
      dispose: base.dispose,
      setZoom: base.setZoom,
      setZoomAt: base.setZoomAt,
      panByPixels: base.panByPixels,
      setPan: base.setPan,
      setRbl: base.setRbl,
      setVectorDrag: base.setVectorDrag,
      zoomIn: base.zoomIn,
      zoomOut: base.zoomOut,
      resetZoom: base.resetZoom,
      get state() { return base.state; }
    };
  }

  AtcSim.TowerView = { create: createTowerView };
})(typeof window !== 'undefined' ? window : globalThis);
