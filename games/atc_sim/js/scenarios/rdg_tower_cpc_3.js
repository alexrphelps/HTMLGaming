(function initAtcSimRdgTowerCpc3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // CPC shift 3 of 5 (design doc S8 step 5b: frequency congestion, taught in isolation). The
  // congestion window (scenarios/injects.js's frequencyCongestion) opens once several aircraft
  // are already on frequency, so every transmission issued during it is visibly slower to be read
  // back - a pacing problem, not a comprehension one.
  AtcSim.Scenarios.register({
    id: 'rdg_tower_cpc_3',
    title: 'Ridgeport Tower — Frequency Congestion',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'RDG',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 8 },
    seed: 'ridgeport-cpc-3',
    startTimeSeconds: 16 * 3600 + 10 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'A stuck mic on a nearby frequency is bleeding into yours. Expect read-backs to '
        + 'take longer to come back for a stretch of the shift - plan your calls accordingly.',
      weather: 'Clear. Wind 090 at 8 knots. Visibility 10 miles.',
      equipment: 'Frequency congestion reported, expected to clear on its own.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land every arrival on runway 09 without a go-around.',
        'Get every departure airborne in the order it was ready, even with delayed read-backs.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      { callsign: 'CVA80', type: 'E175', flight: 'arrival', spawnAt: 2, finalDistanceNm: 5.0, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG340', type: 'A320', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN440', type: 'CRJ7', flight: 'departure', spawnAt: 15, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'NVX95', type: 'C208', flight: 'arrival', spawnAt: 30, finalDistanceNm: 4.0, runway: '09', gate: 'G4', origin: 'Dellcross' },
      { callsign: 'RDG341', type: 'E175', flight: 'departure', spawnAt: 45, gate: 'G1', destination: 'Portwell' },
      { callsign: 'CVA81', type: 'PC12', flight: 'arrival', spawnAt: 65, finalDistanceNm: 5.0, runway: '09', gate: 'G2', origin: 'Millvale' },
      { callsign: 'SKN441', type: 'B738', flight: 'departure', spawnAt: 85, gate: 'G3', destination: 'Rockhaven' }
    ],

    injects: [
      { id: 'cpc3-congestion', at: 40, type: 'frequencyCongestion', payload: { durationSeconds: 90, delayMultiplier: 2.5 } }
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
