(function initAtcSimRdgTowerCpc2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // CPC shift 2 of 5 (design doc S8 step 5a: lost comms/NORDO, taught in isolation). Novex 70 is
  // NORDO from the moment it spawns (a static `nordo` tag, mapped by sim/world.js's spawn()) so
  // the player works it via the pipeline's no-readback path from the start rather than being
  // surprised mid-shift.
  AtcSim.Scenarios.register({
    id: 'rdg_tower_cpc_2',
    title: 'Ridgeport Tower — Lost Comms',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'RDG',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 8 },
    seed: 'ridgeport-cpc-2',
    startTimeSeconds: 9 * 3600 + 30 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Novex 70 checked in NORDO on the way down - no radio. Work it by observation and '
        + 'light signals while everything else on the frequency runs as normal.',
      weather: 'Clear. Wind 090 at 8 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09/27 available, no closures.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Get Novex 70 down and to a gate despite having no radio contact with it.',
        'Land every other arrival and get every departure airborne off runway 09.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      { callsign: 'NVX70', type: 'C208', flight: 'arrival', spawnAt: 2, finalDistanceNm: 4.0, runway: '09', gate: 'G1', origin: 'Dellcross', tags: ['nordo'] },
      { callsign: 'RDG320', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN420', type: 'CRJ7', flight: 'departure', spawnAt: 20, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'CVA70', type: 'PC12', flight: 'arrival', spawnAt: 40, finalDistanceNm: 5.0, runway: '09', gate: 'G4', origin: 'Millvale' },
      { callsign: 'RDG321', type: 'A320', flight: 'departure', spawnAt: 55, gate: 'G1', destination: 'Portwell' },
      { callsign: 'SKN421', type: 'B738', flight: 'departure', spawnAt: 75, gate: 'G2', destination: 'Rockhaven' }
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
