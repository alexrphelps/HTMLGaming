(function initAtcSimGroundTraffic(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Aircraft = AtcSim.Aircraft;
  const Types = AtcSim.AircraftTypes;

  // Ground safety, taxi spacing, runway incursion detection, departure wake hold timers,
  // and temporary runway closures (e.g., ARFF inspection after an emergency landing).
  //
  // State lives on `world` itself (`world._groundState`, `world.runwayWakeTimers`,
  // `world.runwayClosures`) so every fresh world starts clean and deterministic.

  const YIELD_DISTANCE_FT = 260;
  const HEADON_CONFLICT_FT = 155;
  const TAXI_STATES = { taxiOut: true, taxiIn: true, enteringRunway: true };
  const ACTIVE_SURFACE_STATES = {
    taxiOut: true, holdingShort: true, enteringRunway: true,
    lineUpWait: true, takeoffRoll: true, rollout: true, taxiIn: true
  };

  function pairKey(a, b) {
    return a.callsign < b.callsign ? a.callsign + '|' + b.callsign : b.callsign + '|' + a.callsign;
  }

  function stateFor(world) {
    if (!world._groundState) world._groundState = { incursions: {}, conflicts: {} };
    return world._groundState;
  }

  function recordDepartureWake(world, aircraft) {
    const holdSeconds = Types.departureWakeHoldSeconds(aircraft);
    if (!holdSeconds || !aircraft.assignedRunway) return;
    if (!world.runwayWakeTimers) world.runwayWakeTimers = {};
    const end = world.runwayEndFor(aircraft.assignedRunway, aircraft.assignedAirport);
    const runwayKey = (end && end.runway && end.runway.id) || aircraft.assignedRunway;
    world.runwayWakeTimers[runwayKey] = {
      until: world.simTime + holdSeconds,
      leadCallsign: aircraft.callsign,
      leadWake: aircraft.type.wake,
      runwayId: runwayKey
    };
  }

  function activeWakeTimer(world, runwayEndId) {
    if (!world || !world.runwayWakeTimers) return null;
    const end = AtcSim.Airports.getRunwayEnd(world.airport, runwayEndId);
    const runwayKey = (end && end.runway && end.runway.id) || runwayEndId;
    const timer = world.runwayWakeTimers[runwayKey];
    if (!timer || world.simTime >= timer.until) return null;
    return timer;
  }

  function checkDepartureWake(world, aircraft) {
    const timer = activeWakeTimer(world, aircraft.assignedRunway);
    if (!timer || timer.leadCallsign === aircraft.callsign) return;
    const wake = (aircraft.type && aircraft.type.wake) || 'medium';
    if (wake === 'heavy' || wake === 'super') return;
    const remaining = Math.ceil(timer.until - world.simTime);
    world.log(world.log.KIND.ALERT,
      'Caution wake turbulence: ' + aircraft.callsign + ' departed ' + remaining + 's behind '
        + timer.leadWake + ' ' + timer.leadCallsign + '.', {
        severity: 'nearMiss',
        event: 'wakeTurbulence',
        callsign: aircraft.callsign,
        leadCallsign: timer.leadCallsign,
        remainingSeconds: remaining
      });
  }

  function closeRunway(world, runwayId, durationSeconds, reason) {
    if (!world.runwayClosures) world.runwayClosures = {};
    const until = world.simTime + (durationSeconds || 45);
    world.runwayClosures[runwayId] = { until, reason: reason || 'inspection' };
    world.log(world.log.KIND.SCENARIO,
      'Runway ' + runwayId + ' closed for ' + Math.round(durationSeconds || 45)
        + 's — ' + (reason || 'ARFF inspection') + '.', {
        event: 'runwayClosed', runwayId, durationSeconds: durationSeconds || 45, reason
      });
  }

  function isRunwayClosed(world, runwayEndId) {
    if (!world || !world.runwayClosures) return null;
    const end = AtcSim.Airports.getRunwayEnd(world.airport, runwayEndId);
    const runwayKey = (end && end.runway && end.runway.id) || runwayEndId;
    const closure = world.runwayClosures[runwayKey];
    if (!closure) return null;
    if (world.simTime >= closure.until) {
      delete world.runwayClosures[runwayKey];
      world.log(world.log.KIND.SCENARIO, 'Runway ' + runwayKey + ' reopened for normal operations.', {
        event: 'runwayReopened', runwayId: runwayKey
      });
      return null;
    }
    return closure;
  }

  function logIncursion(world, a, b, runwayId, reason) {
    const entry = world.log(world.log.KIND.ALERT,
      'Runway incursion on ' + runwayId + ': ' + a.callsign + ' and ' + b.callsign + ' (' + reason + ')', {
        severity: 'incursion',
        event: 'runwayIncursion',
        runway: runwayId,
        pair: [a.callsign, b.callsign],
        reason
      });
    if (!world.incidents) world.incidents = [];
    world.incidents.push({
      id: 'incident-' + world.incidents.length,
      time: world.simTime,
      kind: 'incursion',
      runway: runwayId,
      pair: [a.callsign, b.callsign],
      lateralFt: Math.round(Geo.distance(a.x, a.y, b.x, b.y)),
      verticalFt: Math.round(Math.abs(a.altitudeFt - b.altitudeFt)),
      eventLogId: entry.id
    });
  }

  function checkRunwayIncursions(world, state) {
    const seen = {};
    (world.airport.runways || []).forEach(runway => {
      const end = runway.ends[0];
      if (!end) return;
      // Refresh closure expiry timer even if unoccupied.
      isRunwayClosed(world, end.id);

      const occupants = world.runwayOccupants(end.id);
      // 1. Two aircraft physically occupying the same runway surface simultaneously,
      //    where at least one is actively rolling or landing.
      for (let i = 0; i < occupants.length; i += 1) {
        for (let j = i + 1; j < occupants.length; j += 1) {
          const a = occupants[i];
          const b = occupants[j];
          const activeRoll = a.state === 'takeoffRoll' || a.state === 'rollout'
            || b.state === 'takeoffRoll' || b.state === 'rollout'
            || a.speedKt > 15 || b.speedKt > 15;
          if (!activeRoll) continue;
          const key = 'rwy|' + runway.id + '|' + pairKey(a, b);
          seen[key] = true;
          a.conflict = 'incident';
          b.conflict = 'incident';
          if (!state.incursions[key]) {
            state.incursions[key] = true;
            logIncursion(world, a, b, runway.id, 'simultaneous runway occupancy');
          }
        }
      }
    });

    Object.keys(state.incursions).forEach(key => {
      if (!seen[key]) delete state.incursions[key];
    });
  }

  function checkTaxiSpacing(world, state) {
    const surface = world.aircraft.filter(a => ACTIVE_SURFACE_STATES[a.state]);
    const seenConflicts = {};

    surface.forEach(a => { a._yielding = false; });

    for (let i = 0; i < surface.length; i += 1) {
      const a = surface[i];
      for (let j = 0; j < surface.length; j += 1) {
        if (i === j) continue;
        const b = surface[j];
        const dist = Geo.distance(a.x, a.y, b.x, b.y);
        if (dist > YIELD_DISTANCE_FT) continue;

        // Ignore aircraft on the runway during rollout/takeoff (handled by runway incursions).
        if (a.state === 'takeoffRoll' || a.state === 'rollout'
          || b.state === 'takeoffRoll' || b.state === 'rollout') continue;

        const bearingToB = Geo.bearing(a.x, a.y, b.x, b.y);
        const relBearing = Math.abs(Geo.turnDelta(a.headingDeg, bearingToB));
        const headingDiff = Math.abs(Geo.turnDelta(a.headingDeg, b.headingDeg));

        // Nose-to-tail auto-yield when `b` is directly ahead of taxiing `a`.
        if (TAXI_STATES[a.state] && relBearing <= 38 && headingDiff < 110) {
          a._yielding = true;
        }

        // Head-on taxiway conflict / deadlock: two moving taxi aircraft facing each other.
        if (i < j && TAXI_STATES[a.state] && TAXI_STATES[b.state] && dist <= HEADON_CONFLICT_FT && headingDiff >= 120) {
          const key = pairKey(a, b);
          seenConflicts[key] = true;
          if (a.conflict !== 'incident') a.conflict = 'alert';
          if (b.conflict !== 'incident') b.conflict = 'alert';
          a.holding = true;
          b.holding = true;
          if (!state.conflicts[key]) {
            state.conflicts[key] = true;
            world.log(world.log.KIND.ALERT,
              'Taxiway conflict: ' + a.callsign + ' and ' + b.callsign + ' nose-to-nose — both holding.', {
                severity: 'groundConflict',
                event: 'groundConflict',
                pair: [a.callsign, b.callsign],
                lateralFt: Math.round(dist)
              });
          }
        }
      }
    }

    Object.keys(state.conflicts).forEach(key => {
      if (!seenConflicts[key]) delete state.conflicts[key];
    });
  }

  function check(world) {
    if (!world || world.discipline !== 'tower') return;
    const state = stateFor(world);
    checkRunwayIncursions(world, state);
    checkTaxiSpacing(world, state);
  }

  AtcSim.GroundTraffic = {
    check,
    recordDepartureWake,
    activeWakeTimer,
    checkDepartureWake,
    closeRunway,
    isRunwayClosed
  };
})(typeof window !== 'undefined' ? window : globalThis);
