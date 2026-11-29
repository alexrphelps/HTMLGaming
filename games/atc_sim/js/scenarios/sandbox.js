(function initAtcSimSandbox(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Sandbox Mode (design doc S10): free play at ANY airport (CDR, RDG, DSV, HBV, MMT) and ANY
  // discipline (tower, tracon, enroute), with deterministic procedural traffic generation,
  // configurable weather, read-back error rates, emergencies, and optional Supervisor Ops Deck.
  //
  // Preserves the exact default baseline (`RDG` + `tower` + `light`/`normal`/`busy`) for existing
  // tests while unlocking full procedural multi-facility/multi-discipline generation whenever
  // additional options are selected.

  const TRAFFIC = {
    light: [
      { callsign: 'CVA51', type: 'C208', flight: 'arrival', spawnAt: 2, finalDistanceNm: 2.6, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG412', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' }
    ],
    normal: [
      { callsign: 'CVA51', type: 'C208', flight: 'arrival', spawnAt: 2, finalDistanceNm: 2.6, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG412', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN206', type: 'CRJ7', flight: 'departure', spawnAt: 25, gate: 'G3', destination: 'Rockhaven' }
    ],
    busy: [
      { callsign: 'CVA51', type: 'C208', flight: 'arrival', spawnAt: 2, finalDistanceNm: 2.6, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG412', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN206', type: 'CRJ7', flight: 'departure', spawnAt: 25, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'PXR88', type: 'A320', flight: 'departure', spawnAt: 15, gate: 'G4', destination: 'Bellmont' }
    ]
  };

  const DENSITIES = Object.keys(TRAFFIC);
  const PROCEDURAL_COUNTS = { light: 4, normal: 8, busy: 14, rush: 20 };
  const CARRIERS = ['RDG', 'SKN', 'CVA', 'NVX'];
  const TOWER_TYPES = ['C208', 'PC12', 'E175', 'CRJ7', 'B738', 'A320'];
  const HEAVY_TYPES = ['B738', 'A320', 'B763', 'B77W', 'A359', 'A388'];

  function generateTraffic(options, rng) {
    const discipline = options.discipline;
    const airport = AtcSim.Airports.get(options.airport || 'RDG');
    const count = options.trafficCount || PROCEDURAL_COUNTS[options.density] || 8;
    const spacing = options.density === 'rush' ? 32 : (options.density === 'busy' ? 45 : 65);
    const list = [];
    const usedCallsigns = {};

    function nextCallsign(index) {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const prefix = rng.pick(CARRIERS);
        const num = 100 + ((Math.floor(rng.next() * 890) + index * 7) % 890);
        const cs = prefix + num;
        if (!usedCallsigns[cs]) { usedCallsigns[cs] = true; return cs; }
      }
      return 'SBX' + (100 + index);
    }

    if (discipline === 'enroute') {
      const airspace = AtcSim.Airspace.get('ZRG');
      const routes = airspace.routes.filter(r => r.kind === 'enroute');
      const fls = [30000, 32000, 34000, 35000, 36000, 38000];
      for (let i = 0; i < count; i += 1) {
        const route = rng.pick(routes);
        list.push({
          callsign: nextCallsign(i),
          type: rng.pick(HEAVY_TYPES),
          flight: 'departure',
          spawnAt: i === 0 ? 5 : i * spacing,
          entryFix: route.fixes[0],
          route: route.id,
          altitudeFt: rng.pick(fls),
          exitFix: route.fixes[route.fixes.length - 1]
        });
      }
      return list;
    }

    if (discipline === 'tracon') {
      const airspace = AtcSim.Airspace.get('RAP');
      const arrRoutes = airspace.routes.filter(r => r.kind === 'arrival');
      const depGates = AtcSim.Airspace.fixesOfKind(airspace, 'departureGate');
      for (let i = 0; i < count; i += 1) {
        const isDep = (i % 4 === 3);
        if (isDep) {
          list.push({
            callsign: nextCallsign(i),
            type: rng.pick(TOWER_TYPES.concat(['B763'])),
            flight: 'departure',
            spawnAt: i * spacing,
            departAirport: 'RDG',
            runway: options.activeRunway,
            exitFix: rng.pick(depGates).id
          });
        } else {
          const route = rng.pick(arrRoutes);
          list.push({
            callsign: nextCallsign(i),
            type: rng.pick(TOWER_TYPES.concat(['B763', 'B77W'])),
            flight: 'arrival',
            spawnAt: i === 0 ? 5 : i * spacing,
            entryFix: route.fixes[0],
            route: route.id,
            runway: options.activeRunway,
            arriveAt: 'RDG'
          });
        }
      }
      return list;
    }

    // Tower procedural traffic for any of the 5 airports.
    const runwayIds = AtcSim.Airports.runwayEndIds(airport);
    const gates = airport.gates || ['G1'];
    const pool = airport.meta && airport.meta.facilityLevel >= 3
      ? TOWER_TYPES.concat(['B763', 'B77W', 'A359'])
      : TOWER_TYPES;

    for (let i = 0; i < count; i += 1) {
      const isArrival = (i % 2 === 0);
      const gate = gates[i % gates.length];
      const rwy = options.activeRunway || runwayIds[0];
      if (isArrival) {
        list.push({
          callsign: nextCallsign(i),
          type: rng.pick(pool),
          flight: 'arrival',
          spawnAt: i === 0 ? 3 : i * spacing,
          finalDistanceNm: 4 + (i % 3),
          runway: rwy,
          gate,
          origin: 'Regional'
        });
      } else {
        list.push({
          callsign: nextCallsign(i),
          type: rng.pick(pool),
          flight: 'departure',
          spawnAt: i === 1 ? 0 : i * spacing,
          gate,
          destination: 'Metro'
        });
      }
    }
    return list;
  }

  function build(options) {
    const settings = options || {};
    const discipline = (settings.discipline && AtcSim.ScenarioSchema.DISCIPLINES.indexOf(settings.discipline) !== -1)
      ? settings.discipline : 'tower';
    const airportId = (settings.airport && AtcSim.Airports.AIRPORTS[String(settings.airport).toUpperCase()])
      ? String(settings.airport).toUpperCase() : 'RDG';
    const airport = AtcSim.Airports.get(airportId);
    const activeRunway = settings.activeRunway && AtcSim.Airports.getRunwayEnd(airport, settings.activeRunway)
      ? settings.activeRunway
      : airport.runways[0].ends[0].id;
    const airspace = discipline === 'tracon' ? 'RAP' : (discipline === 'enroute' ? 'ZRG' : null);

    const isDefaultBaseline = discipline === 'tower' && airportId === 'RDG'
      && !settings.procedural && !settings.trafficCount && settings.density !== 'rush'
      && !settings.emergencies && !settings.storms && !settings.supervisorEnabled;

    const density = (TRAFFIC[settings.density] || settings.density === 'rush') ? settings.density : 'normal';
    const wind = {
      directionDeg: AtcSim.Geo.normalizeHeading(
        settings.wind && settings.wind.directionDeg !== undefined ? settings.wind.directionDeg : 90),
      speedKt: settings.wind && settings.wind.speedKt !== undefined ? settings.wind.speedKt : 8
    };

    const seed = settings.seed || (isDefaultBaseline
      ? ('sandbox-' + density)
      : ('sandbox-' + discipline + '-' + airportId + '-' + density));

    const traffic = isDefaultBaseline
      ? TRAFFIC[density].map(entry => Object.assign({}, entry))
      : generateTraffic({
        discipline, airport: airportId, activeRunway, density, trafficCount: settings.trafficCount
      }, AtcSim.Rng.create(seed));

    const weather = [];
    if (settings.storms && discipline !== 'tower') {
      const scale = discipline === 'enroute' ? 3.5 : 1;
      weather.push({
        id: 'SBX-CELL',
        x: Math.round(-45000 * scale),
        y: Math.round(-30000 * scale),
        radiusFt: Math.round(24000 * scale),
        intensity: 3,
        driftHeadingDeg: 65,
        driftSpeedKt: 20
      });
    }

    const injects = [];
    if (settings.emergencies && traffic.length > 0) {
      injects.push({
        id: 'sbx-emerg',
        at: 90,
        type: 'emergencyDeclared',
        payload: { callsign: traffic[0].callsign, reason: 'hydraulic pressure loss' }
      });
    }

    const configOverride = {};
    if (typeof settings.readbackErrorRate === 'number' && Number.isFinite(settings.readbackErrorRate)) {
      const rate = AtcSim.Geo.clamp(settings.readbackErrorRate, 0, 1);
      configOverride.comms = {
        readbackErrorRate: rate,
        autoAcknowledge: rate === 0,
        reviewWindowSeconds: rate > 0 ? 6 : 0,
        halfDuplex: rate > 0
      };
    }

    const posName = discipline === 'enroute' ? 'Center' : (discipline === 'tracon' ? 'Approach' : 'Tower');

    return {
      id: 'sandbox',
      title: airport.meta.displayName + ' ' + posName + ' — Sandbox',
      discipline,
      tier: 'developmental',
      airport: airportId,
      airspace,
      activeRunway,
      wind,
      seed,
      startTimeSeconds: 9 * 3600 + 12 * 60,
      durationSeconds: 0,
      supervisorEnabled: !!settings.supervisorEnabled,

      briefing: {
        summary: 'Free practice at ' + airport.meta.displayName + ' (' + posName + '). '
          + 'Nothing here counts toward your career — fly it however you like.',
        weather: 'Wind ' + AtcSim.Geo.formatHeading(wind.directionDeg) + ' at ' + wind.speedKt + ' knots.'
          + (settings.storms ? ' Convective cells active.' : ''),
        equipment: 'All systems normal. Active runway ' + activeRunway + '.',
        staffing: settings.supervisorEnabled
          ? 'Watch Supervisor Ops Deck enabled.'
          : 'Combined position — full manual control.',
        objectives: ['Work the traffic however you like — nothing here is scored.']
      },

      traffic,
      weather,
      injects,
      config: Object.keys(configOverride).length > 0 ? configOverride : null,
      evaluation: null
    };
  }

  AtcSim.Sandbox = { build, generateTraffic, DENSITIES };
})(typeof window !== 'undefined' ? window : globalThis);
