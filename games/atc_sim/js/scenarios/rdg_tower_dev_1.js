(function initAtcSimRdgTowerDev1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Developmental shift 1 of 4 (design doc S8 step 1: baseline traffic). Deliberately close to
  // tower_intro's own difficulty - promotion out of the Academy lesson should not feel like a
  // difficulty spike, only the start of a real rotation.
  AtcSim.Scenarios.register({
    id: 'rdg_tower_dev_1',
    title: 'Ridgeport Tower — Quiet Morning',
    discipline: 'tower',
    tier: 'developmental',
    airport: 'RDG',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 6 },
    seed: 'ridgeport-dev-1',
    startTimeSeconds: 6 * 3600 + 40 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'A calm start to the day. One arrival inbound, two departures at the gates.',
      weather: 'Clear. Wind 090 at 6 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09/27 available, no closures.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land Cascade 20 on runway 09 and taxi it to a gate.',
        'Get both departures airborne off runway 09.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      {
        callsign: 'CVA20', type: 'C208', flight: 'arrival', spawnAt: 3, finalDistanceNm: 3.0,
        runway: '09', gate: 'G1', origin: 'Millvale',
        // Once it dwells at its gate, it turns back into a departure job five minutes later.
        turnaround: { afterSeconds: 300, runway: '09' }
      },
      { callsign: 'RDG101', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford', targetDepartureTime: 480 },
      { callsign: 'SKN140', type: 'CRJ7', flight: 'departure', spawnAt: 30, gate: 'G3', destination: 'Rockhaven' }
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
