(function initAtcSimHbvTowerCpc2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Harborview CPC shift 2 of 4. Both runways working for the first time - arrivals split
  // between 10L and 10R, the signature Harborview puzzle of keeping two independent sequences
  // straight in your head at once.
  AtcSim.Scenarios.register({
    id: 'hbv_tower_cpc_2',
    title: 'Harborview Tower — Both Runways',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'HBV',
    activeRunway: '10L',
    wind: { directionDeg: 100, speedKt: 12 },
    seed: 'harborview-cpc-2',
    startTimeSeconds: 9 * 3600 + 30 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Both parallels are active today - arrivals split between 10L and 10R. Keep each '
        + 'runway\'s sequence straight; they are independent, but the ramp is shared.',
      weather: 'Coastal haze. Wind 100 at 12 knots. Visibility 8 miles.',
      equipment: 'All systems normal. Both runway 10L/28R and 10R/28L active.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land every arrival on its assigned runway without a go-around.',
        'Get every departure airborne with safe spacing.',
        'Do not let a delay on one runway back up traffic meant for the other.'
      ]
    },

    traffic: [
      { callsign: 'CVA210', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.0, runway: '10L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN710', type: 'CRJ7', flight: 'arrival', spawnAt: 8, finalDistanceNm: 6.5, runway: '10R', gate: 'G2', origin: 'Rockhaven' },
      { callsign: 'HBV510', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G3', destination: 'Ashford' },
      { callsign: 'CVA211', type: 'E175', flight: 'arrival', spawnAt: 40, finalDistanceNm: 5.0, runway: '10L', gate: 'G4', origin: 'Millvale' },
      { callsign: 'HBV511', type: 'A320', flight: 'departure', spawnAt: 55, gate: 'G1', destination: 'Portwell' },
      { callsign: 'SKN711', type: 'E175', flight: 'arrival', spawnAt: 75, finalDistanceNm: 5.5, runway: '10R', gate: 'G2', origin: 'Dellcross' },
      { callsign: 'HBV512', type: 'C208', flight: 'departure', spawnAt: 95, gate: 'G3', destination: 'Millvale' }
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
