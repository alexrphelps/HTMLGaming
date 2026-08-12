(function initAtcSimDsvTowerDev1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Desert Valley developmental shift 1 of 3 (design doc S8 step 1: baseline traffic). Runway
  // 08/26 in calm conditions - the crosswind reputation the field is known for shows up later in
  // this roster, not on day one.
  AtcSim.Scenarios.register({
    id: 'dsv_tower_dev_1',
    title: 'Desert Valley Tower — Calm Before',
    discipline: 'tower',
    tier: 'developmental',
    airport: 'DSV',
    activeRunway: '08',
    wind: { directionDeg: 80, speedKt: 6 },
    seed: 'desertvalley-dev-1',
    startTimeSeconds: 6 * 3600 + 30 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'An unusually calm morning for Desert Valley. One arrival, two departures, no wind '
        + 'to fight yet.',
      weather: 'Clear, dry. Wind 080 at 6 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 08/26 active; runway 17/35 available on request.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land Cascade 40 on runway 08 and taxi it to a gate.',
        'Get both departures airborne off runway 08.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      { callsign: 'CVA40', type: 'C208', flight: 'arrival', spawnAt: 3, finalDistanceNm: 3.0, runway: '08', gate: 'G1', origin: 'Millvale' },
      { callsign: 'DSV101', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN150', type: 'CRJ7', flight: 'departure', spawnAt: 30, gate: 'G3', destination: 'Rockhaven' }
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
