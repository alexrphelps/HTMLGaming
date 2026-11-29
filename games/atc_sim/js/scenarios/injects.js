(function initAtcSimInjects(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // The Section 8 complication hooks (design doc): a scenario's `injects` array (see
  // scenarios/schema.js's normalizeInject) is a list of { id, at, type, payload, fired }
  // entries; this is the registry of what each `type` actually does. Modeled on
  // Vocabulary.INSTRUCTIONS's get/list shape - one place that knows every inject type, so a
  // scenario author (and Phase 8's editor, eventually) only ever needs a `type` string.

  const TYPES = {};

  function register(type, handler) {
    TYPES[type] = handler;
  }

  function get(type) {
    return TYPES[type] || null;
  }

  function list() {
    return Object.keys(TYPES);
  }

  // Fires exactly once - callers (world.js's processInjects) are expected to only call this for
  // an inject that is actually due, but the `fired` guard makes double-firing harmless either
  // way. Mutates `inject` in place, matching the rest of the sim's (world.js/aircraft.js) style
  // of mutating live state directly, rather than scoring/evaluation.js's or career/record.js's
  // pure-function convention.
  function fire(inject, world) {
    if (inject.fired) return;
    inject.fired = true;

    const handler = get(inject.type);
    if (!handler) {
      console.warn('⚠️ ATC Sim: unknown inject type "' + inject.type + '" (' + inject.id + ')');
      return;
    }
    handler(inject, world);
  }

  // ---- Built-in inject types --------------------------------------------------------------

  // Overwrites world.wind from the inject's payload and logs a plain-language line - the wind
  // indicator (render/towerView.js) and every subsequent clearance's spoken phraseology
  // (commands/vocabulary.js) already read world.wind live, so nothing else needs to react.
  register('windChange', function windChange(inject, world) {
    const payload = inject.payload || {};
    const previousWind = Object.assign({}, world.wind);
    const directionDeg = payload.directionDeg !== undefined ? payload.directionDeg : previousWind.directionDeg;
    const speedKt = payload.speedKt !== undefined ? payload.speedKt : previousWind.speedKt;
    world.wind = { directionDeg: AtcSim.Geo.normalizeHeading(directionDeg), speedKt };

    world.log(world.log.KIND.SCENARIO,
      'Winds shifting — now ' + AtcSim.Geo.formatHeading(world.wind.directionDeg)
        + ' at ' + world.wind.speedKt + ' knots.',
      { event: 'windChange', injectId: inject.id, previousWind, wind: Object.assign({}, world.wind) });
  });

  // Section 8 step 4 (special aircraft, mid-shift form): flags an aircraft already on frequency
  // as priority traffic. Purely a tag - hud.js's strip ordering is what actually surfaces it to
  // the player, the same tag a scenario can also set statically on a traffic entry from spawn.
  register('priorityRequest', function priorityRequest(inject, world) {
    const payload = inject.payload || {};
    const aircraft = world.find(payload.callsign);
    if (!aircraft) return;
    if (aircraft.tags.indexOf('priority') === -1) aircraft.tags.push('priority');

    world.log(world.log.KIND.SCENARIO,
      aircraft.callsign + ' requesting priority handling — ' + (payload.reason || 'unspecified') + '.',
      { event: 'priorityRequest', injectId: inject.id, callsign: aircraft.callsign });
  });

  // Section 8 step 5a (lost comms / NORDO): the companion half lives in commands/pipeline.js's
  // issue(), which checks aircraft.nordo and skips the transmit/readback/accept cycle entirely -
  // there is no pilot left to read anything back. This inject only flips the flag and logs it;
  // world.js's spawn() also honours a static `tags: ['nordo']` traffic entry the same way, for a
  // scenario that wants an aircraft already NORDO the moment it appears.
  register('lostComms', function lostComms(inject, world) {
    const payload = inject.payload || {};
    const aircraft = world.find(payload.callsign);
    if (!aircraft) return;
    aircraft.nordo = true;
    aircraft.squawk = '7600';

    world.log(world.log.KIND.SCENARIO,
      aircraft.callsign + ' squawking 7600 (NORDO) — radio contact lost.',
      { event: 'lostComms', injectId: inject.id, callsign: aircraft.callsign });
  });

  // Section 8 step 5b (frequency congestion): stretches how long a transmission takes to be read
  // back. Self-expiring - pipeline.js's issue() compares world.simTime against `until` on every
  // new transmission, so no matching "clear" inject is needed.
  register('frequencyCongestion', function frequencyCongestion(inject, world) {
    const payload = inject.payload || {};
    const durationSeconds = payload.durationSeconds === undefined ? 60 : payload.durationSeconds;
    const multiplier = payload.delayMultiplier !== undefined
      ? payload.delayMultiplier
      : (payload.multiplier !== undefined ? payload.multiplier : 2);
    world.commsCongestion = { until: world.simTime + durationSeconds, multiplier };

    world.log(world.log.KIND.SCENARIO, 'Frequency congestion — expect delayed responses.',
      { event: 'frequencyCongestion', injectId: inject.id, durationSeconds, multiplier });
  });

  // Section 8 step 6 (emergencies): logged as an ALERT (the same family as near-miss/incident
  // alerts) rather than a plain SCENARIO note, so it gets the same visual weight in the comms log
  // - a declared emergency should read as urgent, not as background chatter. `severity:
  // 'emergency'` deliberately does not match evaluation.js's 'nearMiss'/'incident' checks, so it
  // has no bearing on the safety score by itself; how the player actually handles the aircraft
  // (go-arounds, losses of separation, handoffs) is what the existing metrics already capture.
  register('emergencyDeclared', function emergencyDeclared(inject, world) {
    const payload = inject.payload || {};
    const aircraft = world.find(payload.callsign);
    if (!aircraft) return;
    aircraft.emergency = true;
    aircraft.squawk = '7700';
    const reasonText = String(payload.reason || 'unspecified').toLowerCase();
    const kind = payload.kind
      || (reasonText.indexOf('hydraulic') !== -1 || reasonText.indexOf('brake') !== -1 || reasonText.indexOf('gear') !== -1
        ? 'hydraulic'
        : (reasonText.indexOf('fuel') !== -1 ? 'fuel' : 'engine'));
    aircraft.emergencyProfile = {
      kind,
      reason: payload.reason || 'unspecified',
      declaredAt: world.simTime
    };
    if (aircraft.tags.indexOf('emergency') === -1) aircraft.tags.push('emergency');

    world.log(world.log.KIND.ALERT,
      aircraft.callsign + ' squawking 7700 (MAYDAY) — ' + (payload.reason || 'unspecified') + '.',
      { event: 'emergencyDeclared', severity: 'emergency', kind, injectId: inject.id, callsign: aircraft.callsign });
  });

  // Section 8 step 3 in its TRACON form (design doc S5.2: "convective cells the player must route
  // arrival/departure streams around, actively reshaping the merge puzzle mid-shift").
  //
  // A cell is a circle that drifts. It does not block anything and it does not push aircraft
  // around - penetrating one is logged and scored, and that is all. Deliberately: the puzzle is
  // "re-plan the sequence around it", and having pilots deviate autonomously would take exactly
  // that decision away from the player. See sim/world.js's stepWeather for the penetration check.
  register('weatherCell', function weatherCell(inject, world) {
    const payload = inject.payload || {};

    // A payload naming an existing cell with `clear` removes it, so a scenario can have weather
    // move through rather than only accumulate.
    if (payload.clear) {
      world.weather = world.weather.filter(cell => cell.id !== payload.id);
      world.log(world.log.KIND.SCENARIO,
        payload.message || 'Cell ' + payload.id + ' has moved out of the sector.',
        { event: 'weatherCellCleared', injectId: inject.id, cell: payload.id });
      return;
    }

    const cell = {
      id: payload.id || inject.id,
      x: payload.x || 0,
      y: payload.y || 0,
      radiusFt: payload.radiusFt || AtcSim.Geo.nmToFt(4),
      intensity: AtcSim.Geo.clamp(payload.intensity || 2, 1, 3),
      driftHeadingDeg: AtcSim.Geo.normalizeHeading(payload.driftHeadingDeg || 0),
      driftSpeedKt: payload.driftSpeedKt || 0
    };
    world.weather.push(cell);

    world.log(world.log.KIND.SCENARIO,
      payload.message || 'Cell developing in the sector — expect deviations.',
      { event: 'weatherCell', injectId: inject.id, cell: cell.id, intensity: cell.intensity });
  });

  // En Route pilot request (flight level change for smoother ride, or direct-to shortcut).
  register('pilotRequest', function pilotRequest(inject, world) {
    const payload = inject.payload || {};
    const aircraft = world.find(payload.callsign);
    if (!aircraft) return;
    aircraft.pendingRequest = {
      kind: payload.kind || 'altitude',
      altitudeFt: payload.altitudeFt || null,
      fix: payload.fix || null,
      reason: payload.reason || 'ride quality'
    };
    const detailText = aircraft.pendingRequest.kind === 'altitude'
      ? ('requesting FL' + Math.round((payload.altitudeFt || 36000) / 100) + ' (' + aircraft.pendingRequest.reason + ')')
      : ('requesting direct ' + (payload.fix || 'exit gate') + ' (' + aircraft.pendingRequest.reason + ')');
    world.log(world.log.KIND.SCENARIO,
      aircraft.callsign + ': ' + detailText + ' — approve (APP) or unable (UNB).',
      { event: 'pilotRequest', injectId: inject.id, callsign: aircraft.callsign, kind: aircraft.pendingRequest.kind });
  });

  // Military Operations Area (MOA) / Temporary Restricted Airspace activation.
  register('moaActivate', function moaActivate(inject, world) {
    const payload = inject.payload || {};
    if (!world.restrictedAreas) world.restrictedAreas = [];
    if (payload.clear) {
      world.restrictedAreas = world.restrictedAreas.filter(area => area.id !== payload.id);
      world.log(world.log.KIND.SCENARIO,
        payload.message || ('MOA ' + payload.id + ' is now cold — airspace released.'),
        { event: 'moaCleared', injectId: inject.id, area: payload.id });
      return;
    }
    const area = {
      id: payload.id || inject.id,
      name: payload.name || payload.id || 'MOA',
      x: payload.x || 0,
      y: payload.y || 0,
      radiusFt: payload.radiusFt || AtcSim.Geo.nmToFt(18),
      floorFt: payload.floorFt || 18000,
      ceilingFt: payload.ceilingFt || 45000,
      active: true
    };
    world.restrictedAreas.push(area);
    world.log(world.log.KIND.SCENARIO,
      payload.message || (area.name + ' is now HOT FL' + Math.round(area.floorFt / 100)
        + '-FL' + Math.round(area.ceilingFt / 100) + ' — reroute traffic clear.'),
      { event: 'moaActive', injectId: inject.id, area: area.id });
  });

  AtcSim.Injects = { register, get, list, fire, TYPES };
})(typeof window !== 'undefined' ? window : globalThis);
