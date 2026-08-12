(function initAtcSimWorld(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;
  const Airports = AtcSim.Airports;
  const Aircraft = AtcSim.Aircraft;
  const EventLog = AtcSim.EventLog;

  // The world owns everything the simulation needs to advance one step: the field, the aircraft
  // on it, the seeded RNG, the event log and the effective config. It deliberately knows nothing
  // about rendering, input or scoring - those read from it.
  //
  // It is also the unit the tests drive: build a world from a scenario, step it a known number
  // of times, assert on aircraft state. Since every random draw comes from the seeded RNG, the
  // same seed and the same instructions always produce the same result.

  // Section-wise merge of scenario overrides onto the base config. One level deep is enough -
  // config sections are flat - and it keeps the base CONFIG object immutable.
  function mergeConfig(base, overrides) {
    const merged = {};
    Object.keys(base).forEach(key => {
      const value = base[key];
      merged[key] = (value && typeof value === 'object' && !Array.isArray(value))
        ? Object.assign({}, value)
        : value;
    });
    if (!overrides) return merged;

    Object.keys(overrides).forEach(key => {
      const value = overrides[key];
      if (value && typeof value === 'object' && !Array.isArray(value) && merged[key]) {
        merged[key] = Object.assign({}, merged[key], value);
      } else {
        merged[key] = value;
      }
    });
    return merged;
  }

  function createWorld(options) {
    const settings = options || {};
    const scenario = settings.scenario;
    const config = mergeConfig(AtcSim.CONFIG, scenario && scenario.config);
    const airport = Airports.get((scenario && scenario.airport) || 'RDG');
    const rng = AtcSim.Rng.create(settings.seed !== undefined ? settings.seed : (scenario && scenario.seed));
    const eventLog = settings.eventLog || EventLog.create({ limit: 0 });

    function log(kind, message, detail) {
      return eventLog.push(kind, message, detail);
    }
    log.KIND = EventLog.KIND;

    const world = {
      config,
      airport,
      rng,
      eventLog,
      log,
      scenario: scenario || null,
      activeRunway: (scenario && scenario.activeRunway) || '09',
      wind: (scenario && scenario.wind) || { directionDeg: 90, speedKt: 8 },
      aircraft: [],
      simTime: 0,
      // Traffic that has not spawned yet, sorted by spawn time.
      pending: [],
      // The scenario's Section 8 complication hooks, sorted by `.at`. Unlike `pending`, fired
      // entries stay in the array (not removed) - Phase 7's incident review and general
      // debugging want to see what fired and when.
      injects: [],
      // True losses of separation only (not near-misses) - a small purpose-built index the
      // incident-review screen queries against. The event log stays the canonical record of
      // what happened; this just points at which entries matter for review.
      incidents: []
    };

    // ---- Spawning ---------------------------------------------------------------------

    // Turns one traffic entry from a scenario into a live aircraft. Departures appear parked at
    // a gate; arrivals appear on final at a given distance, already established on the approach.
    function spawn(entry) {
      const runway = entry.runway || world.activeRunway;
      const end = Airports.getRunwayEnd(airport, runway);
      const spec = {
        id: entry.id || entry.callsign,
        callsign: entry.callsign,
        type: entry.type,
        flight: entry.flight || 'departure',
        runway,
        gate: entry.gate || null,
        tags: entry.tags,
        spawnedAt: world.simTime
      };

      if (spec.flight === 'arrival') {
        const distanceFt = Geo.nmToFt(entry.finalDistanceNm === undefined ? 6 : entry.finalDistanceNm);
        const point = Geo.fromTrackOffset(
          end.threshold.x, end.threshold.y, end.heading, -distanceFt, entry.offsetFt || 0
        );
        const glideslopeAlt = distanceFt * Math.tan(config.air.glideslopeDegrees * Math.PI / 180);

        spec.x = point.x;
        spec.y = point.y;
        spec.headingDeg = end.heading;
        spec.altitudeFt = entry.altitudeFt === undefined ? glideslopeAlt : entry.altitudeFt;
        spec.speedKt = entry.speedKt === undefined
          ? AtcSim.AircraftTypes.getType(entry.type).approachSpeedKt
          : entry.speedKt;
        spec.state = 'approach';
        spec.gate = entry.gate || airport.gates[0];
      } else {
        const gateId = entry.gate || airport.gates[0];
        const gate = Airports.getNode(airport, gateId);
        const ramp = Airports.getNode(airport, 'RAMP');
        spec.x = gate ? gate.x : 0;
        spec.y = gate ? gate.y : 0;
        // Nose pointed at the ramp exit, the way an aircraft sits after pushback.
        spec.headingDeg = (gate && ramp) ? Geo.bearing(gate.x, gate.y, ramp.x, ramp.y) : 0;
        spec.altitudeFt = 0;
        spec.speedKt = 0;
        spec.state = 'parked';
        spec.gate = gateId;
        spec.targetDepartureTime = typeof entry.targetDepartureTime === 'number'
          ? entry.targetDepartureTime
          : null;
      }

      if (spec.flight === 'arrival') spec.turnaround = entry.turnaround || null;

      const aircraft = Aircraft.create(spec);
      aircraft.destination = entry.destination || null;
      aircraft.origin = entry.origin || null;
      // A scenario can spawn an aircraft already NORDO/emergency via a static tag rather than
      // waiting for a mid-shift inject (scenarios/injects.js's lostComms/emergencyDeclared do the
      // same two flags for the mid-shift case).
      if (aircraft.tags.indexOf('nordo') !== -1) aircraft.nordo = true;
      if (aircraft.tags.indexOf('emergency') !== -1) aircraft.emergency = true;
      world.aircraft.push(aircraft);

      log(EventLog.KIND.FLIGHT, aircraft.callsign + ' on frequency', {
        callsign: aircraft.callsign, event: 'spawn', flight: aircraft.flight
      });

      // Logged once here (and again by aircraft.js when a turnaround assigns a fresh one) so
      // scoring/evaluation.js - a pure function over the event log - can compute on-time
      // performance without needing live aircraft state.
      if (aircraft.targetDepartureTime != null) {
        log(EventLog.KIND.FLIGHT, aircraft.callsign + ' scheduled to depart', {
          callsign: aircraft.callsign, event: 'departureScheduled', targetTime: aircraft.targetDepartureTime
        });
      }

      return aircraft;
    }

    function loadTraffic(traffic) {
      world.pending = (traffic || [])
        .map(entry => Object.assign({}, entry))
        .sort((a, b) => (a.spawnAt || 0) - (b.spawnAt || 0));
    }

    function processSpawns() {
      while (world.pending.length > 0 && (world.pending[0].spawnAt || 0) <= world.simTime) {
        spawn(world.pending.shift());
      }
    }

    // ---- Injects ------------------------------------------------------------------------

    function loadInjects(injects) {
      world.injects = (injects || [])
        .map(entry => Object.assign({ fired: false, at: 0 }, entry))
        .sort((a, b) => (a.at || 0) - (b.at || 0));
    }

    // AtcSim.Injects is looked up here rather than captured at the top of the IIFE (the way
    // Geo/Airports/Aircraft/EventLog are), so injects.js's position in index.html's script list
    // relative to world.js doesn't matter - it just needs to exist by the time step() runs.
    function processInjects() {
      const injects = AtcSim.Injects;
      if (!injects) return;
      for (let i = 0; i < world.injects.length; i += 1) {
        const inject = world.injects[i];
        if (!inject.fired && inject.at <= world.simTime) injects.fire(inject, world);
      }
    }

    // ---- Stepping ---------------------------------------------------------------------

    function step(dt) {
      world.simTime += dt;
      processSpawns();
      processInjects();

      for (let i = 0; i < world.aircraft.length; i += 1) {
        Aircraft.update(world.aircraft[i], dt, world);
      }

      // Aircraft that have left the area or reached a gate and been released are removed here
      // rather than mid-iteration, so the update order stays stable and reproducible.
      for (let i = world.aircraft.length - 1; i >= 0; i -= 1) {
        if (world.aircraft[i].done) world.aircraft.splice(i, 1);
      }

      // Checked every physics tick rather than throttled to config.separation.checkIntervalSeconds:
      // world.aircraft is small, so the O(n^2) scan is cheap, and a 1s throttle left a real gap
      // where two aircraft closing at normal speed could cross the entire incident/alert box
      // between samples without ever being caught. Runs after aircraft have moved so positions
      // are current.
      if (AtcSim.Separation) {
        AtcSim.Separation.check(world);
      }
    }

    // ---- Lookups ----------------------------------------------------------------------

    function find(callsign) {
      const key = String(callsign || '').toUpperCase();
      return world.aircraft.find(item => item.callsign === key) || null;
    }

    // Nearest aircraft to a world point, within a radius. Backs click-to-select; the radius is
    // supplied by the renderer in world units so that it stays a constant size on screen.
    function findNear(x, y, radiusFt) {
      let best = null;
      let bestDistance = radiusFt;
      world.aircraft.forEach(item => {
        const distance = Geo.distance(x, y, item.x, item.y);
        if (distance <= bestDistance) {
          best = item;
          bestDistance = distance;
        }
      });
      return best;
    }

    // Whether any aircraft is physically on the runway surface. Phase 1 uses it only to let the
    // renderer show the runway as occupied; Phase 7's conflict detection builds on the same idea.
    function runwayOccupants(runwayId) {
      const end = Airports.getRunwayEnd(airport, runwayId || world.activeRunway);
      if (!end) return [];
      const runway = end.runway;
      return world.aircraft.filter(item => {
        if (item.altitudeFt > 20) return false;
        const offset = Geo.trackOffset(
          end.threshold.x, end.threshold.y, end.heading, item.x, item.y
        );
        return offset.along > -200 && offset.along < runway.lengthFt + 200
          && Math.abs(offset.cross) < runway.widthFt;
      });
    }

    world.spawn = spawn;
    world.loadTraffic = loadTraffic;
    world.loadInjects = loadInjects;
    world.step = step;
    world.find = find;
    world.findNear = findNear;
    world.runwayOccupants = runwayOccupants;

    if (scenario && scenario.traffic) loadTraffic(scenario.traffic);
    if (scenario && scenario.injects) loadInjects(scenario.injects);

    // Drain anything due at or before simTime 0 (gate departures, arrivals already established
    // on approach) right now, not on the first step(). Without this, the first rendered frame
    // (game.js's zero-delta frame during beginShift()) draws an empty ramp because step() - the
    // only thing that ever called processSpawns() - hadn't run yet, and the aircraft would only
    // appear a frame or two later. Reuses spawn()/processSpawns() unchanged.
    processSpawns();

    return world;
  }

  AtcSim.World = { create: createWorld, mergeConfig };
})(typeof window !== 'undefined' ? window : globalThis);
