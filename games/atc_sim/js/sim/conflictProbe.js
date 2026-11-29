(function initAtcSimConflictProbe(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Aircraft = AtcSim.Aircraft;
  const Types = AtcSim.AircraftTypes;

  // Short-Term Conflict Alert (STCA) predictive CPA solver.
  //
  // Projects every airborne pair linearly forward over `lookaheadSeconds` (Tower: 30s,
  // TRACON: 60s, En Route: 180s) using current horizontal velocity + vertical climb/descent rate,
  // and computes the exact time of Closest Point of Approach (CPA) in the horizontal plane.
  //
  // Purely read-only on aircraft physics (only stamps `aircraft.stca` and `world.predictedConflicts`),
  // never touches `world.rng`, and executes in microseconds for typical sector traffic counts.

  function velocity3D(aircraft) {
    const vec = Geo.headingVector(aircraft.headingDeg);
    const fps = Geo.ktToFps(aircraft.speedKt);
    const vx = vec.x * fps;
    const vy = vec.y * fps;
    let vz = 0;
    const diff = aircraft.targetAltitudeFt - aircraft.altitudeFt;
    if (Math.abs(diff) > 25) {
      const rate = diff > 0
        ? (aircraft.type.climbRateFtPerMin || 1800)
        : -(aircraft.type.descentRateFtPerMin || 1200);
      vz = rate / 60;
    }
    return { vx, vy, vz };
  }

  function requiredLateralFt(a, b, world) {
    const baseFt = world.config.separation.incidentLateralFt;
    if (world.discipline === 'tower') return baseFt;
    const baseNm = Geo.ftToNm(baseFt);
    // Determine which aircraft is ahead along the relative track for wake separation.
    const vecA = Geo.headingVector(a.headingDeg);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const bAheadOfA = (dx * vecA.x + dy * vecA.y) > 0;
    const lead = bAheadOfA ? b : a;
    const trail = bAheadOfA ? a : b;
    const headingAligned = Math.abs(Geo.turnDelta(a.headingDeg, b.headingDeg)) < 45;
    if (!headingAligned) return baseFt;
    const wakeNm = Types.wakeMinimaNm(lead, trail, baseNm);
    return Math.max(baseFt, Geo.nmToFt(wakeNm));
  }

  function probePair(a, b, world, lookaheadSeconds) {
    const va = velocity3D(a);
    const vb = velocity3D(b);

    const rx = b.x - a.x;
    const ry = b.y - a.y;
    const rvx = vb.vx - va.vx;
    const rvy = vb.vy - va.vy;
    const rv2 = rvx * rvx + rvy * rvy;

    // Time of closest horizontal approach clamped to [0, lookaheadSeconds].
    let tCpa = rv2 > 1e-4 ? -(rx * rvx + ry * rvy) / rv2 : 0;
    if (tCpa <= 0) return null; // already diverging or at minimum now (handled by Separation)
    if (tCpa > lookaheadSeconds) tCpa = lookaheadSeconds;

    const minLatFt = Math.hypot(rx + rvx * tCpa, ry + rvy * tCpa);
    const reqLatFt = requiredLateralFt(a, b, world);
    if (minLatFt >= reqLatFt) return null;

    // Check projected vertical separation at tCpa (clamping altitude to targetAltitudeFt).
    const altA = Geo.approach(a.altitudeFt, a.targetAltitudeFt, Math.abs(va.vz) * tCpa);
    const altB = Geo.approach(b.altitudeFt, b.targetAltitudeFt, Math.abs(vb.vz) * tCpa);
    const minVertFt = Math.abs(altA - altB);
    const reqVertFt = world.config.separation.incidentVerticalFt;
    if (minVertFt >= reqVertFt) return null;

    return {
      pair: [a.callsign, b.callsign],
      tCpaSec: tCpa,
      minLateralFt: Math.round(minLatFt),
      minVerticalFt: Math.round(minVertFt),
      requiredLateralFt: Math.round(reqLatFt),
      posA: { x: a.x + va.vx * tCpa, y: a.y + va.vy * tCpa },
      posB: { x: b.x + vb.vx * tCpa, y: b.y + vb.vy * tCpa }
    };
  }

  function check(world) {
    const lookahead = (world.config.separation && world.config.separation.stcaLookaheadSeconds)
      || (world.discipline === 'enroute' ? 180 : world.discipline === 'tracon' ? 60 : 30);

    const airborne = world.aircraft.filter(Aircraft.isAirborne);
    world.aircraft.forEach(ac => { ac.stca = false; });

    const predictions = [];
    for (let i = 0; i < airborne.length; i += 1) {
      for (let j = i + 1; j < airborne.length; j += 1) {
        const hit = probePair(airborne[i], airborne[j], world, lookahead);
        if (hit) {
          airborne[i].stca = true;
          airborne[j].stca = true;
          predictions.push(hit);
        }
      }
    }

    predictions.sort((p1, p2) => p1.tCpaSec - p2.tCpaSec);
    world.predictedConflicts = predictions;
    return predictions;
  }

  AtcSim.ConflictProbe = { check, probePair, requiredLateralFt };
})(typeof window !== 'undefined' ? window : globalThis);
