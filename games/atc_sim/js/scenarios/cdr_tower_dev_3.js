(function initAtcSimCdrTowerDev3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Cedar Fork developmental shift 3 of 3 - the capstone of this facility's only roster (see the
  // meta.maxTier note in js/data/airports.js). Once a player is passing this shift repeatedly,
  // career/shiftPlan.js holds them here (careerAtCap) until they apply elsewhere - there is
  // nothing further to promote into at a level-1 field.
  AtcSim.Scenarios.register({
    id: 'cdr_tower_dev_3',
    title: 'Cedar Fork Tower — Fly-In Weekend',
    discipline: 'tower',
    tier: 'developmental',
    airport: 'CDR',
    activeRunway: '05',
    wind: { directionDeg: 60, speedKt: 7 },
    seed: 'cedarfork-dev-3',
    startTimeSeconds: 9 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'A local fly-in has the ramp busier than usual - steady arrivals and departures '
        + 'all shift, including a priority medical flight.',
      weather: 'Clear. Wind 060 at 7 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 05/23 available, no closures.',
      staffing: 'One controller working every position - no relief today.',
      objectives: [
        'Get the medical flight down ahead of routine traffic.',
        'Land every arrival on runway 05 without a go-around.',
        'Get every departure airborne with safe spacing behind the one ahead of it.'
      ]
    },

    traffic: [
      { callsign: 'N205', type: 'C208', flight: 'arrival', spawnAt: 2, finalDistanceNm: 4.0, runway: '05', gate: 'G1', origin: 'Millvale' },
      { callsign: 'N910', type: 'PC12', flight: 'departure', spawnAt: 15, gate: 'G2', destination: 'Ashford' },
      { callsign: 'N440', type: 'C208', flight: 'arrival', spawnAt: 35, finalDistanceNm: 3.5, runway: '05', gate: 'G2', origin: 'Dellcross', tags: ['priority'] },
      { callsign: 'N275', type: 'PC12', flight: 'departure', spawnAt: 55, gate: 'G1', destination: 'Rockhaven' },
      { callsign: 'N603', type: 'C208', flight: 'arrival', spawnAt: 80, finalDistanceNm: 3.0, runway: '05', gate: 'G1', origin: 'Millvale' }
    ],

    injects: [],

    evaluation: {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      parSeconds: null,
      penalties: { missedReadback: 20, goAround: 10, rejection: 5, falseAlarmChallenge: 10 },
      rewards: { caughtReadback: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
