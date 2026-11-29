(function initAtcSimSeparation(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Airborne proximity/conflict detection (design doc S9): a near-miss "alert" box warns the
  // player something needs attention; a tighter nested "incident" box is a real loss of
  // separation, essentially unreachable except by an actual controller error. Both dimensions -
  // lateral (Geo.distance) and vertical (altitudeFt delta) - must be violated together, the way
  // a real conflict is defined; being close in only one dimension is not a conflict.
  //
  // A separate module rather than folded into world.js (unlike the single-filter
  // runwayOccupants): this is pairwise O(n^2), it carries its own per-pair hysteresis state, and
  // it feeds scoring/incident-review - closer in shape to scoring/evaluation.js than to a
  // one-line geometry helper.

  const Geo = AtcSim.Geo;

  function pairKey(a, b) {
    return a.callsign < b.callsign ? a.callsign + '|' + b.callsign : b.callsign + '|' + a.callsign;
  }

  // Per-pair episode state, keyed on the world object itself so a fresh world (a new shift)
  // starts with a clean slate without any module-level state to reset by hand.
  function stateFor(world) {
    if (!world._separationState) world._separationState = {};
    return world._separationState;
  }

  function logAlert(world, a, b, severity, lateralFt, verticalFt) {
    const entry = world.log(world.log.KIND.ALERT,
      (severity === 'incident' ? 'Loss of separation' : 'Near miss') + ': '
        + a.callsign + ' and ' + b.callsign, {
        severity, pair: [a.callsign, b.callsign], lateralFt: Math.round(lateralFt), verticalFt: Math.round(verticalFt)
      });

    if (severity === 'incident') {
      if (!world.incidents) world.incidents = [];
      world.incidents.push({
        id: 'incident-' + world.incidents.length,
        time: world.simTime,
        pair: [a.callsign, b.callsign],
        lateralFt: Math.round(lateralFt),
        verticalFt: Math.round(verticalFt),
        eventLogId: entry.id
      });
    }
  }

  function markConflict(a, b, severity) {
    if (a.conflict !== 'incident') a.conflict = severity;
    if (b.conflict !== 'incident') b.conflict = severity;
  }

  // Scans every airborne pair once. Callers (world.js's step()) are expected to gate this behind
  // config.separation.checkIntervalSeconds rather than calling it every physics tick.
  function check(world) {
    const config = world.config.separation;
    const state = stateFor(world);
    const airborne = world.aircraft.filter(AtcSim.Aircraft.isAirborne);

    const seenThisPass = {};

    // Cleared and re-stamped every pass, so a pair that separates loses the flag on the very next
    // tick rather than staying flagged forever. Purely a rendering hint - the alert itself is
    // still the event log entry below - but it is what lets either scope colour a conflicting
    // pair rather than leaving the warning to the comms log alone (design doc S9).
    world.aircraft.forEach(item => { item.conflict = null; });

    for (let i = 0; i < airborne.length; i += 1) {
      for (let j = i + 1; j < airborne.length; j += 1) {
        const a = airborne[i];
        const b = airborne[j];
        const key = pairKey(a, b);
        seenThisPass[key] = true;

        const lateralFt = Geo.distance(a.x, a.y, b.x, b.y);
        const verticalFt = Math.abs(a.altitudeFt - b.altitudeFt);

        const episode = state[key] || { alerted: false, incidentLogged: false };

        // In radar disciplines (TRACON / En Route), enforce wake-turbulence horizontal minima
        // when one aircraft is trailing another heavy/super on a similar track.
        const effectiveIncidentLat = AtcSim.ConflictProbe
          ? AtcSim.ConflictProbe.requiredLateralFt(a, b, world)
          : config.incidentLateralFt;
        const effectiveAlertLat = effectiveIncidentLat > config.incidentLateralFt
          ? Math.max(config.alertLateralFt, effectiveIncidentLat + Geo.nmToFt(1))
          : config.alertLateralFt;

        const inIncidentBox = lateralFt < effectiveIncidentLat && verticalFt < config.incidentVerticalFt;
        const inAlertBox = lateralFt < effectiveAlertLat && verticalFt < config.alertVerticalFt;
        // The episode clears once the pair separates back out past a margin on the alert box,
        // so a pair sitting right on the boundary cannot flap in and out and spam alerts.
        const clearedOut = lateralFt > effectiveAlertLat * 1.2 || verticalFt > config.alertVerticalFt * 1.2;

        // Worst severity wins: an aircraft in an incident with one target and merely in alert
        // range of another stays flagged as an incident.
        if (inIncidentBox) markConflict(a, b, 'incident');
        else if (inAlertBox) markConflict(a, b, 'alert');

        if (inIncidentBox && !episode.incidentLogged) {
          logAlert(world, a, b, 'incident', lateralFt, verticalFt);
          episode.incidentLogged = true;
          episode.alerted = true;
        } else if (inAlertBox && !episode.alerted) {
          logAlert(world, a, b, 'nearMiss', lateralFt, verticalFt);
          episode.alerted = true;
        } else if (clearedOut) {
          episode.alerted = false;
          episode.incidentLogged = false;
        }

        state[key] = episode;
      }
    }

    // Drop hysteresis state for pairs that no longer both exist (one of them left the sim) -
    // otherwise the state object grows forever across a long shift with lots of traffic.
    Object.keys(state).forEach(key => {
      if (!seenThisPass[key]) delete state[key];
    });
  }

  AtcSim.Separation = { check };
})(typeof window !== 'undefined' ? window : globalThis);
