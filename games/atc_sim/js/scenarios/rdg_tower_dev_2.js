(function initAtcSimRdgTowerDev2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Developmental shift 2 of 4 (design doc S8 step 2: increased volume). Same calm weather and no
  // injects as shift 1 - the only thing that changes is more aircraft, closer together, so the
  // lesson stays isolated to "handle more traffic" before anything else layers on top of it.
  AtcSim.Scenarios.register({
    id: 'rdg_tower_dev_2',
    title: 'Ridgeport Tower — Midday Push',
    discipline: 'tower',
    tier: 'developmental',
    airport: 'RDG',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 7 },
    seed: 'ridgeport-dev-2',
    startTimeSeconds: 11 * 3600 + 50 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'The midday push is on. Arrivals and departures overlapping - keep the sequence '
        + 'moving without letting anything queue up on the ground.',
      weather: 'Clear. Wind 090 at 7 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09/27 available, no closures.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Sequence all arrivals onto runway 09 without a go-around.',
        'Get every departure airborne in the order it was ready.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      { callsign: 'CVA22', type: 'PC12', flight: 'arrival', spawnAt: 2, finalDistanceNm: 4.0, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG205', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN311', type: 'CRJ7', flight: 'departure', spawnAt: 15, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'NVX88', type: 'C208', flight: 'arrival', spawnAt: 30, finalDistanceNm: 5.0, runway: '09', gate: 'G4', origin: 'Dellcross' },
      { callsign: 'RDG206', type: 'A320', flight: 'departure', spawnAt: 45, gate: 'G1', destination: 'Portwell' },
      { callsign: 'CVA23', type: 'E175', flight: 'arrival', spawnAt: 60, finalDistanceNm: 6.0, runway: '09', gate: 'G2', origin: 'Millvale' },
      { callsign: 'SKN312', type: 'B738', flight: 'departure', spawnAt: 75, gate: 'G3', destination: 'Rockhaven' }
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
