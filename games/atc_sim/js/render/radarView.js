(function initAtcSimRadarView(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Aircraft = AtcSim.Aircraft;

  // The radar scope: what an approach controller looks at. Same canvas plumbing, projection and
  // zoom as the tower view (render/scopeBase.js) at a completely different scale - fifty miles
  // across instead of six.
  //
  // Two deliberate departures from towerView's conventions, both because this is a radar display
  // and not a window:
  //
  // 1. History is five discrete dots, not a stroked line. That is the radar convention, and it is
  //    also more readable: evenly spaced dots show constant speed, bunching shows a slowdown.
  //    ScopeBase.drawTrail exists and is deliberately not used here.
  // 2. Every target carries a velocity leader line projecting one minute of travel
  //    (config.view.leaderMinutes). Two leaders that touch mean two aircraft a minute from being
  //    on top of each other - closure rate made visible, which is the entire geometry skill of
  //    the discipline (design doc S5.2).
  //
  // Returns the same key set every view returns, so nothing in game.js knows which one it has.

  const HISTORY_DOTS = 5;
  const HISTORY_STRIDE = 4;    // every 4th recorded trail point, so the dots span a useful span

  function createRadarView(canvas, world) {
    const base = AtcSim.ScopeBase.create(canvas, world);
    const context = base.context;
    const config = base.config;
    const toScreen = base.toScreen;
    const feetToPixels = base.feetToPixels;

    function airspace() { return world.airspace; }

    // ---- Video map ---------------------------------------------------------------------------

    function drawRangeRings() {
      const view = config().view;
      const colors = config().colors;
      const rings = view.rangeRingsNm || [];
      if (rings.length === 0) return;

      const centre = toScreen(0, 0);
      context.strokeStyle = colors.rangeRing;
      context.lineWidth = 1;
      context.setLineDash([2, 6]);

      rings.forEach(distanceNm => {
        const radius = feetToPixels(Geo.nmToFt(distanceNm));
        context.beginPath();
        context.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
        context.stroke();
      });
      context.setLineDash([]);

      // Labelled up the 045 radial, where they are least likely to sit on the finals (which run
      // east-west and north-south at this field).
      context.fillStyle = colors.label;
      context.font = '9px "Segoe UI", system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.globalAlpha = 0.5;
      rings.forEach(distanceNm => {
        const radius = feetToPixels(Geo.nmToFt(distanceNm));
        const offset = radius * Math.SQRT1_2;
        context.fillText(String(distanceNm), centre.x + offset, centre.y - offset);
      });
      context.globalAlpha = 1;
    }

    function drawSectorBoundary() {
      const sector = airspace();
      if (!sector) return;
      const colors = config().colors;

      context.strokeStyle = colors.sectorBoundary;
      context.lineWidth = 1.5;
      context.globalAlpha = 0.7;
      context.beginPath();
      sector.boundary.forEach((point, index) => {
        const screen = toScreen(point.x, point.y);
        if (index === 0) context.moveTo(screen.x, screen.y);
        else context.lineTo(screen.x, screen.y);
      });
      context.closePath();
      context.stroke();
      context.globalAlpha = 1;
    }

    function drawRoutes() {
      const sector = airspace();
      if (!sector) return;
      const colors = config().colors;

      context.strokeStyle = colors.videoMap;
      context.lineWidth = 1;
      context.setLineDash([4, 6]);
      context.globalAlpha = 0.6;

      sector.routes.forEach(route => {
        if (route.fixes.length < 2) return;
        context.beginPath();
        route.fixes.forEach((fixId, index) => {
          const fix = AtcSim.Airspace.getFix(sector, fixId);
          if (!fix) return;
          const screen = toScreen(fix.x, fix.y);
          if (index === 0) context.moveTo(screen.x, screen.y);
          else context.lineTo(screen.x, screen.y);
        });
        context.stroke();
      });

      context.setLineDash([]);
      context.globalAlpha = 1;
    }

    // Extended centreline out to 12nm with a tick every nautical mile, and a heavier one at the
    // approach gate - the point an arrival is handed to the tower, so the player can see at a
    // glance how much runway they have left to build spacing in.
    function drawFinals() {
      const sector = airspace();
      if (!sector) return;
      const colors = config().colors;
      const gateFt = config().tracon ? config().tracon.approachGateFt : 0;

      AtcSim.Airspace.index(sector).finals.forEach(final => {
        const end = AtcSim.Airspace.getRunwayEnd(sector, final.airport, final.runway);
        if (!end) return;

        const outer = Geo.fromTrackOffset(
          end.threshold.x, end.threshold.y, end.heading, -Geo.nmToFt(12), 0
        );
        const start = toScreen(end.threshold.x, end.threshold.y);
        const finish = toScreen(outer.x, outer.y);

        context.strokeStyle = colors.centerline;
        context.lineWidth = 1;
        context.globalAlpha = 0.35;
        context.beginPath();
        context.moveTo(start.x, start.y);
        context.lineTo(finish.x, finish.y);
        context.stroke();

        for (let mile = 1; mile <= 12; mile += 1) {
          const distanceFt = Geo.nmToFt(mile);
          const atGate = gateFt > 0 && Math.abs(distanceFt - gateFt) < Geo.nmToFt(0.5);
          const halfTick = atGate ? 6 : 3;
          const a = Geo.fromTrackOffset(end.threshold.x, end.threshold.y, end.heading, -distanceFt, -halfTick * 60);
          const b = Geo.fromTrackOffset(end.threshold.x, end.threshold.y, end.heading, -distanceFt, halfTick * 60);
          const screenA = toScreen(a.x, a.y);
          const screenB = toScreen(b.x, b.y);
          context.globalAlpha = atGate ? 0.8 : 0.3;
          context.lineWidth = atGate ? 1.5 : 1;
          context.beginPath();
          context.moveTo(screenA.x, screenA.y);
          context.lineTo(screenB.x, screenB.y);
          context.stroke();
        }
        context.globalAlpha = 1;
      });
    }

    function drawAirports() {
      const sector = airspace();
      if (!sector) return;
      const colors = config().colors;
      const byId = AtcSim.Airspace.index(sector).airportsById;

      context.font = '600 10px "Segoe UI", system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'top';

      Object.keys(byId).forEach(airportId => {
        const entry = byId[airportId];

        // Runways to scale where they are big enough to see, with a minimum so a 3,100ft strip
        // does not vanish at this range.
        context.strokeStyle = colors.airportSymbol;
        context.lineWidth = 2;
        entry.runways.forEach(runway => {
          const first = toScreen(runway.ends[0].threshold.x, runway.ends[0].threshold.y);
          const second = toScreen(runway.ends[1].threshold.x, runway.ends[1].threshold.y);
          const length = Math.hypot(second.x - first.x, second.y - first.y);
          if (length < 6) {
            context.beginPath();
            context.arc(first.x, first.y, 3, 0, Math.PI * 2);
            context.stroke();
            return;
          }
          context.beginPath();
          context.moveTo(first.x, first.y);
          context.lineTo(second.x, second.y);
          context.stroke();
        });

        const centre = toScreen(entry.x, entry.y);
        context.fillStyle = colors.label;
        context.globalAlpha = entry.primary ? 0.9 : 0.6;
        context.fillText(entry.id, centre.x, centre.y + 8);
        context.globalAlpha = 1;
      });
    }

    function drawFixes() {
      const sector = airspace();
      if (!sector) return;
      const colors = config().colors;

      context.font = '9px "Segoe UI", system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'bottom';

      const all = sector.fixes.concat(AtcSim.Airspace.index(sector).finals);
      all.forEach(fix => {
        const gate = fix.kind === 'arrivalGate' || fix.kind === 'departureGate';
        const point = toScreen(fix.x, fix.y);
        const size = gate ? 5 : 4;

        // Open triangle, the standard chart symbol for a reporting point.
        context.strokeStyle = gate ? colors.fixGate : colors.fix;
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(point.x, point.y - size);
        context.lineTo(point.x + size, point.y + size * 0.8);
        context.lineTo(point.x - size, point.y + size * 0.8);
        context.closePath();
        context.stroke();

        context.fillStyle = gate ? colors.fixGate : colors.fix;
        context.globalAlpha = gate ? 0.9 : 0.6;
        context.fillText(fix.id, point.x, point.y - size - 2);
        context.globalAlpha = 1;
      });
    }

    // ---- Weather -----------------------------------------------------------------------------

    const WEATHER_FILLS = ['weatherLight', 'weatherModerate', 'weatherHeavy'];

    // A cheap deterministic hash of the cell's id, so a cell's ragged outline is stable across
    // frames. Deliberately NOT world.rng: the renderer must never draw from the simulation's RNG
    // stream, or simply repainting would change what the simulation does next.
    function hashOf(text) {
      let hash = 2166136261;
      for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      return hash >>> 0;
    }

    function drawWeatherCells() {
      const cells = world.weather || [];
      if (cells.length === 0) return;
      const colors = config().colors;

      cells.forEach(cell => {
        const centre = toScreen(cell.x, cell.y);
        const radius = feetToPixels(cell.radiusFt);
        const hash = hashOf(cell.id);

        context.fillStyle = colors[WEATHER_FILLS[Math.min(2, Math.max(0, cell.intensity - 1))]];
        context.beginPath();
        // Twelve lobes at radii jittered by the hash - a convective cell reads as a blob, not a
        // circle, and a circle on a scope reads as a range ring.
        for (let i = 0; i < 12; i += 1) {
          const angle = (i / 12) * Math.PI * 2;
          const jitter = 0.82 + (((hash >> (i * 2)) & 3) / 3) * 0.32;
          const x = centre.x + Math.cos(angle) * radius * jitter;
          const y = centre.y + Math.sin(angle) * radius * jitter;
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.closePath();
        context.fill();

        context.strokeStyle = colors.weatherHeavy;
        context.lineWidth = 1;
        context.setLineDash([3, 4]);
        context.stroke();
        context.setLineDash([]);
      });
    }

    function drawRestrictedAreas() {
      const areas = world.restrictedAreas || [];
      if (areas.length === 0) return;
      const colors = config().colors;

      areas.forEach(area => {
        if (!area.active) return;
        const centre = toScreen(area.x, area.y);
        const radius = feetToPixels(area.radiusFt);

        context.fillStyle = 'rgba(240, 180, 41, 0.14)';
        context.beginPath();
        context.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
        context.fill();

        context.strokeStyle = colors.holdShort;
        context.lineWidth = 1.5;
        context.setLineDash([6, 4]);
        context.stroke();
        context.setLineDash([]);

        context.fillStyle = colors.holdShort;
        context.font = '700 10px "Consolas", monospace';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(area.name + ' HOT', centre.x, centre.y - 6);
        context.font = '9px "Consolas", monospace';
        context.fillText(
          'FL' + Math.round((area.floorFt || 18000) / 100) + '-FL' + Math.round((area.ceilingFt || 45000) / 100),
          centre.x, centre.y + 7
        );
      });
    }

    // ---- Targets -----------------------------------------------------------------------------

    function targetColor(aircraft, selected) {
      const colors = config().colors;
      if (aircraft.conflict || aircraft.stca) return colors.aircraftConflict;
      if (aircraft.emergency) return colors.aircraftEmergency || colors.aircraftConflict;
      if (aircraft.nordo && !selected) return colors.aircraftNordo || '#c084fc';
      if (selected) return colors.aircraftSelected;
      return aircraft.flight === 'arrival' ? colors.aircraftAir : colors.aircraftGround;
    }

    function drawHistory(aircraft) {
      const trail = aircraft.trail;
      if (!trail || trail.length < 2) return;
      const colors = config().colors;

      context.fillStyle = colors.trail;
      for (let dot = 1; dot <= HISTORY_DOTS; dot += 1) {
        const index = trail.length - 1 - dot * HISTORY_STRIDE;
        if (index < 0) break;
        const point = toScreen(trail[index].x, trail[index].y);
        context.globalAlpha = 1 - (dot / (HISTORY_DOTS + 1));
        context.fillRect(point.x - 1.5, point.y - 1.5, 3, 3);
      }
      context.globalAlpha = 1;
    }

    function drawTarget(aircraft, selected, pose) {
      const point = toScreen(pose.x, pose.y);
      const color = targetColor(aircraft, selected);
      const leaderMinutes = config().view.leaderMinutes || 1;

      // Velocity leader: where this aircraft will be in leaderMinutes at its current speed.
      const leaderFt = Geo.ktToFps(aircraft.speedKt) * 60 * leaderMinutes;
      const ahead = Geo.advance(pose.x, pose.y, pose.headingDeg, leaderFt);
      const leaderEnd = toScreen(ahead.x, ahead.y);

      context.strokeStyle = color;
      context.lineWidth = 1;
      context.globalAlpha = 0.7;
      context.beginPath();
      context.moveTo(point.x, point.y);
      context.lineTo(leaderEnd.x, leaderEnd.y);
      context.stroke();
      context.globalAlpha = 1;

      context.fillStyle = color;
      context.fillRect(point.x - 2.5, point.y - 2.5, 5, 5);

      if (selected) {
        context.strokeStyle = config().colors.aircraftSelected;
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(point.x, point.y, 9, 0, Math.PI * 2);
        context.stroke();
      }
      return point;
    }

    // Three-line data block:
    //   RDG412        callsign
    //   110v070       actual altitude (hundreds) - trend - assigned, when they differ
    //   280 E175 09   groundspeed - type - assigned runway, or exit fix for a departure
    function blockLines(aircraft) {
      const actual = Math.round(aircraft.altitudeFt / 100);
      const assigned = Math.round(aircraft.targetAltitudeFt / 100);
      const isFl = world.discipline === 'enroute' || aircraft.altitudeFt >= 18000;
      const fmtAlt = val => (isFl ? 'FL' + val : String(val));

      let altitudeLine = fmtAlt(actual);
      if (Math.abs(aircraft.altitudeFt - aircraft.targetAltitudeFt) > 100) {
        altitudeLine += (aircraft.targetAltitudeFt > aircraft.altitudeFt ? '↑' : '↓') + fmtAlt(assigned);
      } else {
        altitudeLine += '  =';
      }

      const destination = world.discipline === 'enroute'
        ? (aircraft.exitFix || '--')
        : (aircraft.flight === 'arrival'
          ? (aircraft.assignedRunway || '--')
          : (aircraft.exitFix || '--'));

      const wakeTag = (aircraft.type && (aircraft.type.wake === 'heavy' || aircraft.type.wake === 'super'))
        ? (aircraft.type.wake === 'super' ? '/J' : '/H')
        : '';
      const alertTag = aircraft.emergency ? ' EMERG 7700'
        : (aircraft.nordo ? ' NORDO 7600'
          : (aircraft.stca ? ' CA'
            : (aircraft.handoffState === 'inbound' ? ' HO?'
              : (aircraft.pendingRequest ? ' REQ' : ''))));

      return [
        aircraft.callsign + wakeTag + alertTag,
        altitudeLine,
        Math.round(aircraft.speedKt) + ' ' + aircraft.typeId + ' ' + destination
      ];
    }

    // 8-slot greedy label placement so dense merges avoid overlapping data blocks.
    function drawDataBlock(aircraft, point, selected, pose, placedBoxes) {
      const colors = config().colors;
      const offset = config().view.labelOffsetPx;
      const lines = blockLines(aircraft);
      const boxW = 92;
      const boxH = lines.length * 11 + 4;

      context.font = '10px "Consolas", "Segoe UI", monospace';
      context.textBaseline = 'middle';
      context.fillStyle = (aircraft.conflict || aircraft.stca) ? colors.aircraftConflict
        : (aircraft.emergency ? (colors.aircraftEmergency || colors.aircraftConflict)
          : (selected ? colors.labelSelected : colors.label));

      const heading = Geo.headingVector(pose.headingDeg);
      const preferLeft = heading.x >= 0;
      const candidates = preferLeft
        ? [
          { dx: -offset - boxW, dy: -boxH / 2, align: 'right', ax: -offset },
          { dx: offset, dy: -boxH / 2, align: 'left', ax: offset },
          { dx: -offset - boxW, dy: -boxH - 6, align: 'right', ax: -offset },
          { dx: -offset - boxW, dy: 8, align: 'right', ax: -offset },
          { dx: offset, dy: -boxH - 6, align: 'left', ax: offset },
          { dx: offset, dy: 8, align: 'left', ax: offset }
        ]
        : [
          { dx: offset, dy: -boxH / 2, align: 'left', ax: offset },
          { dx: -offset - boxW, dy: -boxH / 2, align: 'right', ax: -offset },
          { dx: offset, dy: -boxH - 6, align: 'left', ax: offset },
          { dx: offset, dy: 8, align: 'left', ax: offset },
          { dx: -offset - boxW, dy: -boxH - 6, align: 'right', ax: -offset },
          { dx: -offset - boxW, dy: 8, align: 'right', ax: -offset }
        ];

      let chosen = candidates[0];
      if (placedBoxes) {
        for (let i = 0; i < candidates.length; i += 1) {
          const c = candidates[i];
          const rx = point.x + c.dx;
          const ry = point.y + c.dy;
          const overlaps = placedBoxes.some(b =>
            rx < b.x + b.w && rx + boxW > b.x && ry < b.y + b.h && ry + boxH > b.y
          );
          if (!overlaps) { chosen = c; break; }
        }
        placedBoxes.push({ x: point.x + chosen.dx, y: point.y + chosen.dy, w: boxW, h: boxH });
      }

      context.textAlign = chosen.align;
      const anchorX = point.x + chosen.ax;
      const startY = point.y + chosen.dy + 7;

      // Subtle leader line from target blip to data block.
      context.strokeStyle = context.fillStyle;
      context.globalAlpha = 0.28;
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(point.x, point.y);
      context.lineTo(anchorX, startY + 5);
      context.stroke();

      context.globalAlpha = selected ? 1 : 0.88;
      lines.forEach((line, index) => {
        context.fillText(line, anchorX, startY + index * 11);
      });
      context.globalAlpha = 1;
    }

    // ---- Frame ---------------------------------------------------------------------------

    function drawStcaVectors() {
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
        context.lineWidth = 1.2;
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
        context.strokeStyle = colors.aircraftConflict;
        context.lineWidth = 1;
        context.beginPath();
        context.arc(midX, midY, 8, 0, Math.PI * 2);
        context.stroke();

        context.fillStyle = colors.aircraftConflict;
        context.font = '700 9px "Consolas", monospace';
        context.textAlign = 'center';
        context.textBaseline = 'bottom';
        context.fillText('CA ' + Math.ceil(item.tCpaSec) + 's', midX, midY - 10);
      });
    }

    function render(selectedId, alpha) {
      const state = base.state;
      const clampedAlpha = Geo.clamp(alpha === undefined ? 1 : alpha, 0, 1);

      context.setTransform(state.ratio, 0, 0, state.ratio, 0, 0);
      base.drawBackground();
      drawWeatherCells();
      drawRestrictedAreas();
      drawRangeRings();
      drawSectorBoundary();
      drawRoutes();
      drawFinals();
      drawAirports();
      drawFixes();
      drawStcaVectors();

      world.aircraft.forEach(drawHistory);
      const placedBoxes = [];
      world.aircraft.forEach(aircraft => {
        const selected = aircraft.id === selectedId;
        const pose = base.interpolatedPose(aircraft, clampedAlpha);
        const point = drawTarget(aircraft, selected, pose);
        drawDataBlock(aircraft, point, selected, pose, placedBoxes);
      });

      const selectedAc = selectedId ? world.aircraft.find(item => item.id === selectedId) : null;
      base.drawOverlays(selectedAc);

      base.drawWindIndicator();
      base.drawScaleBar(config().view.scaleBarNm || 5);
    }

    // Listed key by key rather than spread from `base` - see towerView.js's own return for why.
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

  AtcSim.RadarView = { create: createRadarView };
})(typeof window !== 'undefined' ? window : globalThis);
