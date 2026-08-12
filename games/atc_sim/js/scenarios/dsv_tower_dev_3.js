(function initAtcSimDsvTowerDev3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Desert Valley developmental shift 3 of 3. Promotion out of this roster is record.js's job
  // (three consecutive passes) - this shift itself just needs to hold together under a genuine
  // gusty crosswind, the first real taste of what CPC here escalates into.
  AtcSim.Scenarios.register({
    id: 'dsv_tower_dev_3',
    title: 'Desert Valley Tower — Gusty',
    discipline: 'tower',
    tier: 'developmental',
    airport: 'DSV',
    activeRunway: '08',
    wind: { directionDeg: 40, speedKt: 14 },
    seed: 'desertvalley-dev-3',
    startTimeSeconds: 15 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'A genuine crosswind today - runway 08 is still the call, but expect it to keep '
        + 'the approaches interesting. Steady traffic through the shift.',
      weather: 'Clear, dry. Wind 040 at 14 knots, gusting. Visibility 9 miles.',
      equipment: 'All systems normal. Runway 08/26 active; runway 17/35 available on request.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land every arrival on runway 08 without a go-around.',
        'Get every departure airborne with safe spacing.',
        'Watch the crosswind - be ready to switch to runway 17/35 if it keeps building.'
      ]
    },

    traffic: [
      { callsign: 'CVA42', type: 'CRJ7', flight: 'arrival', spawnAt: 2, finalDistanceNm: 5.0, runway: '08', gate: 'G1', origin: 'Rockhaven' },
      { callsign: 'DSV104', type: 'A320', flight: 'departure', spawnAt: 12, gate: 'G2', destination: 'Portwell' },
      { callsign: 'SKN152', type: 'E175', flight: 'arrival', spawnAt: 35, finalDistanceNm: 4.5, runway: '08', gate: 'G3', origin: 'Ashford' },
      { callsign: 'DSV105', type: 'C208', flight: 'departure', spawnAt: 55, gate: 'G1', destination: 'Millvale' },
      { callsign: 'CVA43', type: 'PC12', flight: 'arrival', spawnAt: 78, finalDistanceNm: 4.0, runway: '08', gate: 'G2', origin: 'Dellcross' }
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
