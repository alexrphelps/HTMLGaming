(function initAtcSimRdgTowerDev3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Developmental shift 3 of 4 (design doc S8 step 3: weather events, taught in isolation - the
  // first crosswind a Developmental player is actually meant to learn from, as opposed to
  // tower_intro's, which is a Phase-1 engine fixture rather than a taught lesson).
  AtcSim.Scenarios.register({
    id: 'rdg_tower_dev_3',
    title: 'Ridgeport Tower — Wind Shift',
    discipline: 'tower',
    tier: 'developmental',
    airport: 'RDG',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 8 },
    seed: 'ridgeport-dev-3',
    startTimeSeconds: 14 * 3600 + 5 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Light traffic to start, but a front is moving through - expect the wind to swing '
        + 'and pick up partway through the shift.',
      weather: 'Wind 090 at 8 knots, shifting later. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09/27 available, no closures.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land both arrivals on runway 09.',
        'Get both departures airborne off runway 09.',
        'Watch for the crosswind and give aircraft on the runway extra room if it slows them down.'
      ]
    },

    traffic: [
      { callsign: 'CVA30', type: 'C208', flight: 'arrival', spawnAt: 2, finalDistanceNm: 3.0, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG150', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN220', type: 'CRJ7', flight: 'departure', spawnAt: 20, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'CVA31', type: 'PC12', flight: 'arrival', spawnAt: 45, finalDistanceNm: 5.0, runway: '09', gate: 'G1', origin: 'Dellcross' },
      { callsign: 'RDG151', type: 'A320', flight: 'departure', spawnAt: 70, gate: 'G4', destination: 'Portwell' }
    ],

    // 150@18 against runway 09 (heading 090) is a genuine crosswind over the 12kt threshold
    // (config.js's crosswindPenaltyThresholdKt) while remaining a headwind, mirroring
    // tower_intro's own inject - see that file's comment for the exact reasoning.
    injects: [
      { id: 'wind-shift-1', at: 50, type: 'windChange', payload: { directionDeg: 150, speedKt: 18 } }
    ],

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
