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
    // Base config, then the discipline's profile, then the scenario's own overrides - narrowest
    // last. With no profile (tower, which the base config already is) the inner call is an
    // identity copy.
    const discipline = (scenario && scenario.discipline) || 'tower';
    const profile = (AtcSim.CONFIG.disciplineProfiles || {})[discipline] || null;
    const tierComms = (scenario && scenario.tier && AtcSim.CONFIG.tierCommsProfiles)
      ? AtcSim.CONFIG.tierCommsProfiles[scenario.tier]
      : null;
    const withDiscipline = mergeConfig(AtcSim.CONFIG, profile);
    const withTier = tierComms ? mergeConfig(withDiscipline, { comms: tierComms }) : withDiscipline;
    const config = mergeConfig(withTier, scenario && scenario.config);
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
      // Which position is being worked. Read by the command vocabulary (an instruction can be
      // scoped to a discipline), the HUD (a radar strip board is ordered differently from a
      // tower one) and game.js (which view to build).
      discipline,
      // The radar sector, for the disciplines that have one (data/airspace.js). Null for tower,
      // and every airspace-aware code path is guarded on it, so a tower world behaves exactly as
      // it did before this existed.
      airspace: (scenario && scenario.airspace) ? AtcSim.Airspace.get(scenario.airspace) : null,
      // Convective cells, drifting. Seeded from the scenario and added to by the `weatherCell`
      // inject; see stepWeather below.
      weather: [],
      rng,
      eventLog,
      log,
      scenario: scenario || null,
      activeRunway: (scenario && scenario.activeRunway) || '09',
      atisCode: 'A',
      wind: (scenario && scenario.wind) || { directionDeg: 90, speedKt: 8 },
      aircraft: [],
      simTime: 0,
      pending: [],
      injects: [],
      incidents: [],
      predictedConflicts: [],
      runwayWakeTimers: {},
      runwayClosures: {},
      restrictedAreas: [],
      replay: AtcSim.Replay ? AtcSim.Replay.createBuffer() : null
    };

    // ---- Spawning ---------------------------------------------------------------------

    // Fills in the pose for an aircraft entering a radar sector. Mutates `spec` in place, the
    // same way the two tower branches in spawn() below do.
    //
    // An arrival is pointed at the first fix on its feeder route with the rest queued as
    // waypoints, so an aircraft nobody has spoken to yet still flies somewhere sensible instead
    // of straight back out through the boundary it just entered.
    // Straight-line time from a spawn point to the approach gate for the runway it is aiming at,
    // at its entry speed. Null when the entry does not name a runway - nothing to measure against.
    function nominalGateSeconds(spec, entry) {
      const runway = entry.runway || world.activeRunway;
      const end = world.runwayEndFor(runway, spec.assignedAirport);
      if (!end || !spec.speedKt) return null;

      const gateFt = config.tracon ? config.tracon.approachGateFt : Geo.nmToFt(5);
      const gate = Geo.fromTrackOffset(end.threshold.x, end.threshold.y, end.heading, -gateFt, 0);
      return Geo.distance(spec.x, spec.y, gate.x, gate.y) / Geo.ktToFps(spec.speedKt);
    }

    function spawnIntoSector(spec, entry) {
      const Airspace = AtcSim.Airspace;
      const type = AtcSim.AircraftTypes.getType(entry.type);
      spec.assignedAirport = entry.arriveAt || entry.departAirport || airport.id;

      if (entry.entryFix) {
        const gate = Airspace.getFix(world.airspace, entry.entryFix);
        const route = entry.route ? Airspace.getRoute(world.airspace, entry.route) : null;
        const remaining = route ? route.fixes.slice(1) : [];

        spec.x = gate.x;
        spec.y = gate.y;
        spec.altitudeFt = entry.altitudeFt === undefined ? gate.altitudeFt : entry.altitudeFt;
        const speedFactor = (world.discipline === 'enroute' && config.air && config.air.enrouteSpeedFactor)
          ? config.air.enrouteSpeedFactor : 1;
        spec.speedKt = entry.speedKt === undefined ? Math.round(type.cruiseSpeedKt * speedFactor) : entry.speedKt;
        spec.waypoints = remaining.map(id => Airspace.getFix(world.airspace, id));
        const aim = spec.waypoints.length > 0 ? spec.waypoints[0] : { x: 0, y: 0 };
        spec.headingDeg = Geo.bearing(spec.x, spec.y, aim.x, aim.y);
        spec.state = 'cruise';
        if (world.discipline === 'enroute') {
          spec.handoffState = entry.handoffState || 'inbound';
          spec.exitFix = entry.exitFix || (remaining.length > 0 ? remaining[remaining.length - 1] : null);
        }
        spec.nominalGateSeconds = nominalGateSeconds(spec, entry);
        return;
      }

      // A departure, just after rotation off its own field.
      const end = world.runwayEndFor(entry.runway || world.activeRunway, spec.assignedAirport);
      const point = Geo.fromTrackOffset(
        end.threshold.x, end.threshold.y, end.heading, Geo.nmToFt(1.5), 0
      );
      spec.x = point.x;
      spec.y = point.y;
      spec.headingDeg = end.heading;
      spec.altitudeFt = entry.altitudeFt === undefined ? 1500 : entry.altitudeFt;
      spec.speedKt = entry.speedKt === undefined ? type.climboutSpeedKt : entry.speedKt;
      spec.state = 'climbout';

      const exit = entry.exitFix ? AtcSim.Airspace.getFix(world.airspace, entry.exitFix) : null;
      if (exit) {
        spec.waypoints = [exit];
        spec.exitFix = exit.id;
      }
    }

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

      // ---- Third spawn mode: entering a radar sector -----------------------------------------
      //
      // A TRACON arrival appears at a boundary fix, already at altitude and speed, flying its
      // feeder route - not established on a final the way a tower arrival is. A TRACON departure
      // appears just after rotation off its field, which is exactly when a departure controller
      // first sees one; it reuses stepClimbout untouched and never touches ground code.
      //
      // Both branches run before the tower arrival/departure split below, which is unchanged.
      if (world.airspace && (entry.entryFix || entry.departAirport)) {
        spawnIntoSector(spec, entry);
      } else if (spec.flight === 'arrival') {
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
        // Find the nearest ramp node to this gate rather than hardcoding 'RAMP', so multi-ramp
        // hubs like Meridian Metro (RAMP1/RAMP2) orient parked departures toward their own ramp.
        const ramp = gate
          ? (Airports.nearestNode(airport, gate.x, gate.y, ['ramp']) || Airports.getNode(airport, 'RAMP'))
          : Airports.getNode(airport, 'RAMP');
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
      if (aircraft.tags.indexOf('nordo') !== -1) {
        aircraft.nordo = true;
        aircraft.squawk = '7600';
      }
      if (aircraft.tags.indexOf('emergency') !== -1) {
        aircraft.emergency = true;
        aircraft.squawk = '7700';
      }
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

    // ---- Weather ------------------------------------------------------------------------

    function loadWeather(cells) {
      world.weather = (cells || []).map(cell => Object.assign({}, cell));
    }

    // Drifts every cell, then checks who is inside one. Penetration is penalised, not prevented -
    // see the weatherCell inject in scenarios/injects.js for why.
    //
    // Episode state per aircraft/cell pair, modelled on separation.js's: an aircraft that flies
    // through a cell logs once on entry, not once per tick, and can log again if it re-enters
    // later.
    function stepWeather(dt) {
      if (world.weather.length === 0) return;

      world.weather.forEach(cell => {
        if (!cell.driftSpeedKt) return;
        const moved = Geo.advance(cell.x, cell.y, cell.driftHeadingDeg, Geo.ktToFps(cell.driftSpeedKt) * dt);
        cell.x = moved.x;
        cell.y = moved.y;
      });

      if (!world._weatherState) world._weatherState = {};
      const state = world._weatherState;
      const seen = {};

      world.aircraft.forEach(aircraft => {
        if (!Aircraft.isAirborne(aircraft)) return;
        let inside = false;

        world.weather.forEach(cell => {
          const key = aircraft.id + '|' + cell.id;
          seen[key] = true;
          const within = Geo.distance(aircraft.x, aircraft.y, cell.x, cell.y) <= cell.radiusFt;
          if (within) inside = true;
          if (within && !state[key]) {
            state[key] = true;
            log(EventLog.KIND.ALERT,
              aircraft.callsign + ' is in weather — moderate to severe turbulence reported.', {
                callsign: aircraft.callsign, event: 'weatherPenetration',
                severity: 'weather', cell: cell.id, intensity: cell.intensity
              });
          } else if (!within) {
            state[key] = false;
          }
        });

        aircraft.inWeather = inside;
      });

      Object.keys(state).forEach(key => {
        if (!seen[key]) delete state[key];
      });
    }

    function stepRestrictedAreas() {
      if (!world.restrictedAreas || world.restrictedAreas.length === 0) return;
      if (!world._moaState) world._moaState = {};
      const state = world._moaState;
      const seen = {};

      world.aircraft.forEach(aircraft => {
        if (!Aircraft.isAirborne(aircraft)) return;
        world.restrictedAreas.forEach(area => {
          if (!area.active) return;
          const key = aircraft.id + '|' + area.id;
          seen[key] = true;
          const inLat = Geo.distance(aircraft.x, aircraft.y, area.x, area.y) <= area.radiusFt;
          const inVert = aircraft.altitudeFt >= (area.floorFt || 0) && aircraft.altitudeFt <= (area.ceilingFt || 60000);
          if (inLat && inVert && !state[key]) {
            state[key] = true;
            log(EventLog.KIND.ALERT,
              aircraft.callsign + ' penetrated restricted airspace (' + (area.name || area.id) + ').', {
                callsign: aircraft.callsign, event: 'moaPenetration', severity: 'weather', area: area.id
              });
          } else if (!inLat || !inVert) {
            state[key] = false;
          }
        });
      });

      Object.keys(state).forEach(key => {
        if (!seen[key]) delete state[key];
      });
    }

    // ---- Stepping ---------------------------------------------------------------------

    function step(dt) {
      world.simTime += dt;
      processSpawns();
      processInjects();
      stepWeather(dt);
      stepRestrictedAreas();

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
      if (AtcSim.GroundTraffic) {
        AtcSim.GroundTraffic.check(world);
      }
      if (AtcSim.ConflictProbe) {
        AtcSim.ConflictProbe.check(world);
      }
      if (AtcSim.Replay && world.replay) {
        AtcSim.Replay.sample(world);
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

    // Where a runway physically is. A tower world has exactly one airport, so this is the
    // Airports lookup it has always been; a TRACON world also covers satellite fields whose
    // geometry lives in data/airspace.js, in the airspace frame, and those resolve through
    // Airspace instead. Every air-state lookup in sim/aircraft.js goes through here so neither
    // half of the flight model has to know which kind of world it is running in. Ground states
    // deliberately do not - taxiing only ever happens at world.airport.
    function runwayEndFor(runwayId, airportId) {
      if (world.airspace && airportId && airportId !== airport.id) {
        return AtcSim.Airspace.getRunwayEnd(world.airspace, airportId, runwayId);
      }
      return Airports.getRunwayEnd(airport, runwayId);
    }

    // Whether an aircraft has left the controlled area, and what to log if it has. Returns null
    // while it is still inside. The tower default is a plain radius about the field reference
    // point; a TRACON/En Route world replaces this with its own sector boundary test (see
    // data/airspace.js's contains()).
    function sectorExit(aircraft) {
      if (world.airspace) {
        if (AtcSim.Airspace.contains(world.airspace, aircraft.x, aircraft.y, aircraft.altitudeFt)) {
          return null;
        }
        // Reusing the 'handoff' event name means scoring/evaluation.js's existing
        // handoffsCompleted metric counts a radar-to-Center handoff with no scoring change at all.
        return aircraft.handedOff
          ? { reason: 'handedToCenter', event: 'handoff', message: ' switched to Center' }
          : { reason: 'departed', event: 'departedArea', message: ' left the sector without a handoff' };
      }

      // There is no neighbouring sector for a tower to hand off to, but from Phase 3 a departure
      // is expected to be told to contact departure control (commands/vocabulary.js's `handoff`
      // instruction) before it leaves - the 'handoff' FLIGHT event that instruction logs is what
      // the debrief scores. handoffRangeFt stays a hard outer bound regardless, so an aircraft
      // the player forgets about does not fly forever; its retirement is logged distinctly as
      // 'departedArea' rather than 'handoff' so the two are never conflated.
      const range = Geo.distance(0, 0, aircraft.x, aircraft.y);
      if (range <= config.air.handoffRangeFt) return null;
      return { reason: 'departed', event: 'departedArea', message: ' clear of the area' };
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

    const ATIS_PHONETIC = [
      'Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel',
      'India', 'Juliett', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa',
      'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'X-ray',
      'Yankee', 'Zulu'
    ];

    function switchActiveRunway(runwayId) {
      const end = Airports.getRunwayEnd(airport, runwayId);
      if (!end) return { ok: false, error: 'Unknown runway ' + runwayId };
      if (world.activeRunway === end.id) return { ok: true, activeRunway: end.id, atisCode: world.atisCode };
      world.activeRunway = end.id;
      const nextIdx = (world.atisCode.charCodeAt(0) - 65 + 1) % 26;
      world.atisCode = String.fromCharCode(65 + nextIdx);
      const word = ATIS_PHONETIC[nextIdx] || world.atisCode;
      log(EventLog.KIND.SCENARIO,
        'ATIS Information ' + word + ' current — active runway now ' + end.id
          + ', wind ' + Geo.formatHeading(world.wind.directionDeg) + ' at ' + world.wind.speedKt + ' kt.', {
          event: 'runwayConfigChange', runway: end.id, atisCode: world.atisCode
        });
      return { ok: true, activeRunway: end.id, atisCode: world.atisCode };
    }

    world.spawn = spawn;
    world.loadTraffic = loadTraffic;
    world.loadInjects = loadInjects;
    world.loadWeather = loadWeather;
    world.step = step;
    world.find = find;
    world.findNear = findNear;
    world.runwayOccupants = runwayOccupants;
    world.runwayEndFor = runwayEndFor;
    world.sectorExit = sectorExit;
    world.switchActiveRunway = switchActiveRunway;

    if (scenario && scenario.traffic) loadTraffic(scenario.traffic);
    if (scenario && scenario.injects) loadInjects(scenario.injects);
    if (scenario && scenario.weather) loadWeather(scenario.weather);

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
