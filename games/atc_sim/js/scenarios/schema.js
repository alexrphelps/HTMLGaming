(function initAtcSimScenarioSchema(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // One scenario format for the whole game.
  //
  // Academy lessons (Phase 2), career shifts (Phase 3), the escalating-complexity modules
  // (Phase 6) and anything the scenario editor exports (Phase 8) are all this same object. That
  // is deliberate: defining it once, now, means the editor later is a UI over an existing format
  // instead of a second format that has to be kept in step.
  //
  // Shape:
  // {
  //   id, title, discipline, tier,
  //   airport, activeRunway, wind: { directionDeg, speedKt },
  //   seed,
  //   briefing: { summary, weather, equipment, staffing, objectives: [] },
  //   durationSeconds,          // 0 = runs until the traffic is done
  //   traffic: [ { callsign, type, flight, spawnAt, gate, runway, finalDistanceNm, ... } ],
  //   injects: [ { at, type, payload } ],   // the Section 8 complication hooks
  //   evaluation: { ... },                  // scoring thresholds, filled in from Phase 3
  //   config: { ... }                       // per-scenario CONFIG overrides
  // }

  const SCHEMA_VERSION = 1;

  const DISCIPLINES = ['tower', 'tracon', 'enroute'];
  const TIERS = ['academy', 'developmental', 'cpc', 'supervisor', 'manager'];

  function defaults() {
    return {
      schemaVersion: SCHEMA_VERSION,
      id: 'untitled',
      title: 'Untitled scenario',
      discipline: 'tower',
      tier: 'academy',
      airport: 'RDG',
      // The radar sector this shift is worked in (data/airspace.js), for the disciplines that
      // have one. Null for tower, where `airport` alone is the whole world.
      airspace: null,
      activeRunway: '09',
      wind: { directionDeg: 90, speedKt: 8 },
      seed: 'atc_sim',
      startTimeSeconds: 9 * 3600,
      durationSeconds: 0,
      briefing: {
        summary: '',
        weather: '',
        equipment: '',
        staffing: '',
        objectives: []
      },
      traffic: [],
      injects: [],
      // Convective cells present from the start of the shift; more can arrive mid-shift through
      // the `weatherCell` inject. See sim/world.js's weather handling.
      weather: [],
      evaluation: null,
      config: null
    };
  }

  function normalizeTrafficEntry(entry, index) {
    const normalized = Object.assign({}, entry);
    normalized.callsign = String(normalized.callsign || ('UNK' + index)).toUpperCase();
    normalized.id = normalized.id || normalized.callsign;
    normalized.type = normalized.type || 'E175';
    normalized.flight = normalized.flight === 'arrival' ? 'arrival' : 'departure';
    normalized.spawnAt = Number(normalized.spawnAt) || 0;
    normalized.tags = Array.isArray(normalized.tags) ? normalized.tags.slice() : [];
    // Optional, both default to absent so every existing scenario file stays valid untouched.
    // targetDepartureTime: sim-time seconds a gate departure is expected to be airborne by.
    normalized.targetDepartureTime = typeof normalized.targetDepartureTime === 'number'
      ? normalized.targetDepartureTime
      : null;
    // turnaround: for an arrival, { afterSeconds, runway } - once it dwells at the gate it turns
    // back into a departure job with a new target time computed from its *actual* gate-arrival
    // time (afterSeconds later), not a fixed absolute time the author can't predict.
    normalized.turnaround = (normalized.turnaround && typeof normalized.turnaround === 'object')
      ? {
        afterSeconds: Number(normalized.turnaround.afterSeconds) || 0,
        runway: normalized.turnaround.runway || null
      }
      : null;
    return normalized;
  }

  function normalizeInject(inject, index) {
    const normalized = Object.assign({}, inject);
    normalized.id = normalized.id || ('inject-' + index);
    normalized.at = Number(normalized.at) || 0;
    normalized.type = String(normalized.type || 'note');
    normalized.payload = normalized.payload || {};
    normalized.fired = false;
    return normalized;
  }

  function evaluationDefaults() {
    return {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      parSeconds: null,
      penalties: {
        missedReadback: 20, goAround: 10, rejection: 5, falseAlarmChallenge: 10,
        lossOfSeparation: 40,
        // Small on its own - a near-miss is a warning, not a loss of separation - but nonzero,
        // so a shift with several close calls that never quite escalate is no longer scored as a
        // perfect safety record.
        nearMiss: 3,
        // A late-departing gate job - weighted similarly to `rejection`, a comparable process
        // slip rather than a safety-critical one.
        lateDeparture: 8,
        // TRACON & surface safety penalties.
        missedTowerHandoff: 25,
        tightSpacing: 8,
        looseSpacing: 3,
        weatherPenetration: 10,
        runwayIncursion: 40,
        groundConflict: 15
      },
      rewards: { caughtReadback: 5 },
      // How late (seconds past targetDepartureTime) is tolerated before it counts as late at
      // all - avoids penalizing being a handful of seconds behind schedule.
      graceSeconds: 120
    };
  }

  // Fills gaps from evaluationDefaults() and renormalizes anything that does not add up, in the
  // same "warn, do not throw" spirit as normalize() below - a scenario with slightly wrong
  // scoring config should still produce a debrief rather than blank the screen.
  function normalizeEvaluation(evaluation, problems) {
    const defaults = evaluationDefaults();
    const normalized = Object.assign({}, defaults, evaluation);
    normalized.weights = Object.assign({}, defaults.weights, evaluation.weights);
    normalized.thresholds = Object.assign({}, defaults.thresholds, evaluation.thresholds);
    normalized.penalties = Object.assign({}, defaults.penalties, evaluation.penalties);
    normalized.rewards = Object.assign({}, defaults.rewards, evaluation.rewards);

    const weightSum = normalized.weights.safety + normalized.weights.efficiency
      + normalized.weights.professionalism;
    if (weightSum <= 0) {
      problems.push('evaluation weights sum to zero, resetting to defaults');
      normalized.weights = defaults.weights;
    } else if (Math.abs(weightSum - 1) > 0.001) {
      problems.push('evaluation weights sum to ' + weightSum + ', renormalizing to 1');
      normalized.weights = {
        safety: normalized.weights.safety / weightSum,
        efficiency: normalized.weights.efficiency / weightSum,
        professionalism: normalized.weights.professionalism / weightSum
      };
    }

    if (normalized.thresholds.marginal > normalized.thresholds.pass) {
      problems.push('evaluation thresholds.marginal exceeds thresholds.pass, swapping');
      const pass = normalized.thresholds.marginal;
      normalized.thresholds.marginal = normalized.thresholds.pass;
      normalized.thresholds.pass = pass;
    }

    return normalized;
  }

  // Returns a complete scenario with every field present, plus a list of problems found. The
  // problems are warnings, not exceptions: a scenario that is slightly wrong should still load
  // (and say so at boot) rather than blanking the screen - especially once players are authoring
  // their own in Phase 8.
  function normalize(input) {
    const problems = [];
    const source = input || {};
    const scenario = defaults();

    Object.keys(scenario).forEach(key => {
      if (source[key] === undefined) return;
      if (key === 'wind' || key === 'briefing') {
        scenario[key] = Object.assign({}, scenario[key], source[key]);
      } else {
        scenario[key] = source[key];
      }
    });

    if (DISCIPLINES.indexOf(scenario.discipline) === -1) {
      problems.push('unknown discipline "' + scenario.discipline + '", defaulting to tower');
      scenario.discipline = 'tower';
    }
    if (TIERS.indexOf(scenario.tier) === -1) {
      problems.push('unknown tier "' + scenario.tier + '", defaulting to academy');
      scenario.tier = 'academy';
    }

    // Airports.get() falls back to Ridgeport for any id it does not recognize, so an
    // unrecognized/typo'd airport id would otherwise load silently and validate everything
    // downstream (runway, gates) against the wrong field with no warning at all.
    if (!AtcSim.Airports.AIRPORTS[String(scenario.airport || '').toUpperCase()]) {
      problems.push('unknown airport "' + scenario.airport + '", defaulting to RDG');
      scenario.airport = 'RDG';
    }

    // Same reasoning as the airport check above: Airspace.get() returns null for an id it does
    // not recognize, and a radar scenario that silently loses its sector would spawn nothing and
    // draw an empty scope with no explanation.
    if (scenario.airspace !== null && !AtcSim.Airspace.get(scenario.airspace)) {
      problems.push('unknown airspace "' + scenario.airspace + '"');
      scenario.airspace = null;
    }
    if (scenario.discipline !== 'tower' && !scenario.airspace) {
      problems.push('discipline "' + scenario.discipline + '" needs an airspace');
    }

    const airport = AtcSim.Airports.get(scenario.airport);
    if (!AtcSim.Airports.getRunwayEnd(airport, scenario.activeRunway)) {
      problems.push('active runway "' + scenario.activeRunway + '" is not at ' + airport.id);
      scenario.activeRunway = airport.runways[0].ends[0].id;
    }

    scenario.briefing.objectives = Array.isArray(scenario.briefing.objectives)
      ? scenario.briefing.objectives.slice()
      : [];

    scenario.traffic = (Array.isArray(scenario.traffic) ? scenario.traffic : [])
      .map(normalizeTrafficEntry);
    scenario.injects = (Array.isArray(scenario.injects) ? scenario.injects : [])
      .map(normalizeInject);

    // null/undefined means "no debrief for this shift" (Phase 1's baseline) and is left alone -
    // only a scenario that actually opts in gets its evaluation config filled in and checked.
    if (scenario.evaluation) {
      scenario.evaluation = normalizeEvaluation(scenario.evaluation, problems);
    }

    // Callsigns are the primary key for typed commands, so duplicates are a real bug rather
    // than a cosmetic one.
    const seen = {};
    scenario.traffic.forEach(entry => {
      if (seen[entry.callsign]) problems.push('duplicate callsign ' + entry.callsign);
      seen[entry.callsign] = true;
      if (entry.gate && !AtcSim.Airports.getNode(airport, entry.gate)) {
        problems.push(entry.callsign + ' assigned to unknown gate ' + entry.gate);
        entry.gate = null;
      }
      if (!AtcSim.AircraftTypes.TYPES[entry.type]) {
        problems.push(entry.callsign + ' uses unknown type ' + entry.type);
      }
    });

    return { scenario, problems };
  }

  // Round-trips through JSON. Phase 8's sharing feature is exactly this pair plus a file picker,
  // which is why they live here rather than in the editor.
  function serialize(scenario) {
    return JSON.stringify(normalize(scenario).scenario, null, 2);
  }

  function deserialize(text) {
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      return { scenario: null, problems: ['not valid JSON: ' + error.message] };
    }
    return normalize(parsed);
  }

  AtcSim.ScenarioSchema = {
    SCHEMA_VERSION,
    DISCIPLINES,
    TIERS,
    defaults,
    evaluationDefaults,
    normalize,
    serialize,
    deserialize
  };

  // Scenarios register themselves here at load time so the game can look them up by id.
  AtcSim.Scenarios = AtcSim.Scenarios || {
    registry: {},
    register(scenario) {
      const result = normalize(scenario);
      result.problems.forEach(problem => {
        console.warn('⚠️ ATC Sim scenario "' + result.scenario.id + '": ' + problem);
      });
      this.registry[result.scenario.id] = result.scenario;
      return result.scenario;
    },
    get(id) { return this.registry[id] || null; },
    list() { return Object.keys(this.registry).map(id => this.registry[id]); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
