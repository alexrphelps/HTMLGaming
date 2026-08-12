(function initAtcSimMmtTowerCpc1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Meridian Metro CPC shift 1 of 3. The "prove yourself first" gate (see the design doc
  // addendum): even a CPC-certified controller starts here on a single runway before the hub's
  // full parallel-pair volume comes into play in shift 2. Facility level 4, the top of the ladder
  // - see js/data/airports.js's meta block.
  AtcSim.Scenarios.register({
    id: 'mmt_tower_cpc_1',
    title: 'Meridian Metro Tower — Orientation Shift',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'MMT',
    activeRunway: '09L',
    wind: { directionDeg: 90, speedKt: 9 },
    seed: 'meridian-cpc-1',
    startTimeSeconds: 6 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Your first shift at Meridian Metro. Runway 09L only today - get oriented before '
        + 'the hub shows you what it is really capable of.',
      weather: 'Clear. Wind 090 at 9 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09L/27R active; 09R/27L and 05/23 on standby.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land every arrival on runway 09L without a go-around.',
        'Get every departure airborne with safe spacing behind the one ahead of it.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      { callsign: 'CVA400', type: 'B738', flight: 'arrival', spawnAt: 2, finalDistanceNm: 7.0, runway: '09L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'MMT700', type: 'A320', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN900', type: 'CRJ7', flight: 'departure', spawnAt: 20, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'CVA401', type: 'E175', flight: 'arrival', spawnAt: 45, finalDistanceNm: 6.0, runway: '09L', gate: 'G4', origin: 'Millvale' },
      { callsign: 'MMT701', type: 'B738', flight: 'departure', spawnAt: 65, gate: 'G5', destination: 'Portwell' },
      { callsign: 'SKN901', type: 'C208', flight: 'arrival', spawnAt: 90, finalDistanceNm: 5.0, runway: '09L', gate: 'G1', origin: 'Dellcross' }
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
