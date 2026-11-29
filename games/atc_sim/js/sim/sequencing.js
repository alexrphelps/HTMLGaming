(function initAtcSimSequencing(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const Geo = AtcSim.Geo;

  // How the game knows a merge was worked well.
  //
  // The measurement is TIME IN TRAIL AT THE APPROACH GATE, per runway - not distance, and not
  // "order versus optimal".
  //
  // Time, because that is what an approach controller actually works to: a Caravan and a 737 both
  // occupy one runway slot, not one distance, so a fixed mileage would quietly punish a correctly
  // sequenced stream of mixed types. It is also speed-independent, and it needs no solver, so the
  // debrief can say "three aircraft crossed the gate less than seventy seconds apart" - a sentence
  // the player can act on - instead of quoting a number nobody can argue with.
  //
  // An optimal-order score was deliberately not built. It needs a sequencer, and a player told
  // they scored 62/100 against a hidden optimum learns nothing about what to do differently.
  //
  // This is the analogue of sim/separation.js: episode state kept on the world, feeding the event
  // log (which scoring/evaluation.js is a pure function over), plus one pure function the HUD
  // reads. Everything here is arithmetic over data that already exists - no RNG, no sampling, so
  // a given seed always produces the same debrief.

  function streams(world) {
    if (!world._arrivalStreams) world._arrivalStreams = {};
    return world._arrivalStreams;
  }

  function streamKey(world, aircraft, end) {
    return (aircraft.assignedAirport || world.airport.id) + '/' + end.id;
  }

  function verdictFor(seconds, config) {
    if (seconds === null) return 'lead';
    if (seconds < config.trailTightSeconds) return 'tight';
    if (seconds > config.trailLooseSeconds) return 'loose';
    return 'good';
  }

  // Called by sim/aircraft.js's stepFinalApproach the moment an aircraft is handed to the tower.
  // Logs one FLIGHT entry carrying everything the debrief needs; nothing else reads the stream
  // state.
  function recordGateCrossing(world, aircraft, end) {
    const config = world.config.tracon;
    if (!config) return null;

    const table = streams(world);
    const key = streamKey(world, aircraft, end);
    const previous = table[key] || null;

    const inTrailSeconds = previous ? world.simTime - previous.time : null;
    const inTrailFt = previous ? Geo.distance(previous.x, previous.y, aircraft.x, aircraft.y) : null;
    // How much longer this aircraft took than a straight-in flight from where it entered the
    // sector would have. nominalGateSeconds is computed once at spawn, so this is subtraction.
    const delaySeconds = aircraft.nominalGateSeconds == null
      ? null
      : Math.max(0, (world.simTime - aircraft.spawnedAt) - aircraft.nominalGateSeconds);
    const sequence = (previous ? previous.sequence : 0) + 1;
    const verdict = verdictFor(inTrailSeconds, config);

    table[key] = {
      time: world.simTime, x: aircraft.x, y: aircraft.y, sequence, callsign: aircraft.callsign
    };

    world.log(world.log.KIND.FLIGHT, aircraft.callsign + ' switched to the tower, number ' + sequence, {
      callsign: aircraft.callsign,
      event: 'handoffToTower',
      airport: aircraft.assignedAirport || world.airport.id,
      runway: end.id,
      sequence,
      inTrailSeconds,
      inTrailFt,
      delaySeconds,
      verdict
    });

    return { sequence, inTrailSeconds, inTrailFt, delaySeconds, verdict };
  }

  // Seconds until this aircraft reaches its approach gate, at its current groundspeed. Rough by
  // design - it is a planning aid on a panel that refreshes five times a second, not a promise.
  function secondsToGate(world, aircraft) {
    const end = world.runwayEndFor(aircraft.assignedRunway, aircraft.assignedAirport);
    if (!end || aircraft.speedKt <= 0) return null;

    const gateFt = world.config.tracon ? world.config.tracon.approachGateFt : Geo.nmToFt(5);
    const offset = Geo.trackOffset(end.threshold.x, end.threshold.y, end.heading, aircraft.x, aircraft.y);
    const remaining = Math.max(0, -offset.along - gateFt);
    // Cross-track distance still to be flown off, so a downwind aircraft is not reported as if it
    // were already on final.
    const total = remaining + Math.abs(offset.cross);
    return total / Geo.ktToFps(aircraft.speedKt);
  }

  // Pure, for the HUD's sequence panel: the developing landing order per runway, with the spacing
  // each aircraft is currently on track to arrive with. Ordered by time to the gate - which *is*
  // the landing order.
  function sequenceList(world) {
    if (!world.airspace) return [];
    const config = world.config.tracon;
    if (!config) return [];

    const rows = world.aircraft
      .filter(aircraft => aircraft.flight === 'arrival' && aircraft.assignedRunway
        && AtcSim.Aircraft.isAirborne(aircraft))
      .map(aircraft => ({
        callsign: aircraft.callsign,
        typeId: aircraft.typeId,
        airport: aircraft.assignedAirport || world.airport.id,
        runway: aircraft.assignedRunway,
        established: aircraft.state === 'finalApproach',
        etaSeconds: secondsToGate(world, aircraft)
      }))
      .filter(row => row.etaSeconds !== null)
      .sort((a, b) => a.etaSeconds - b.etaSeconds);

    // Position and in-trail spacing are per runway, so two runways each get their own "number 1".
    const counters = {};
    rows.forEach(row => {
      const key = row.airport + '/' + row.runway;
      const previous = counters[key] || null;
      row.sequence = (previous ? previous.sequence : 0) + 1;
      row.inTrailSeconds = previous ? row.etaSeconds - previous.etaSeconds : null;
      row.verdict = verdictFor(row.inTrailSeconds, config);
      counters[key] = row;
    });

    return rows;
  }

  AtcSim.Sequencing = { recordGateCrossing, sequenceList, secondsToGate, verdictFor };
})(typeof window !== 'undefined' ? window : globalThis);
