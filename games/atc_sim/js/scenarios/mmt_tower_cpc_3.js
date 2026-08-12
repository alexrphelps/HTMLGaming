(function initAtcSimMmtTowerCpc3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Meridian Metro CPC shift 3 of 3, the capstone of this roster. Both parallels at volume plus a
  // priority request and a wind shift (design doc S8 steps 3-4, combined) - proving readiness for
  // the Supervisor roster's sustained throughput.
  AtcSim.Scenarios.register({
    id: 'mmt_tower_cpc_3',
    title: 'Meridian Metro Tower — Building Bank',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'MMT',
    activeRunway: '09R',
    wind: { directionDeg: 90, speedKt: 13 },
    seed: 'meridian-cpc-3',
    startTimeSeconds: 16 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'An evening bank building on both parallels, a priority medical flight in the mix, '
        + 'and a wind shift expected before the shift is out.',
      weather: 'Clear, hazy. Wind 090 at 13 knots. Visibility 8 miles.',
      equipment: 'All systems normal. Runway 09L/27R and 09R/27L both active.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Get Novex 340 down ahead of routine traffic once it requests priority.',
        'Land every arrival on its assigned runway without a go-around.',
        'Get every departure airborne, adjusting for the wind shift.'
      ]
    },

    traffic: [
      { callsign: 'CVA420', type: 'B738', flight: 'arrival', spawnAt: 2, finalDistanceNm: 7.0, runway: '09L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN920', type: 'CRJ7', flight: 'arrival', spawnAt: 8, finalDistanceNm: 7.5, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT720', type: 'A320', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'NVX340', type: 'PC12', flight: 'arrival', spawnAt: 30, finalDistanceNm: 4.5, runway: '09R', gate: 'G6', origin: 'Dellcross', tags: ['priority'] },
      { callsign: 'CVA421', type: 'E175', flight: 'arrival', spawnAt: 50, finalDistanceNm: 6.0, runway: '09L', gate: 'G3', origin: 'Millvale' },
      { callsign: 'MMT721', type: 'C208', flight: 'departure', spawnAt: 65, gate: 'G4', destination: 'Millvale' },
      { callsign: 'SKN921', type: 'A320', flight: 'arrival', spawnAt: 85, finalDistanceNm: 6.5, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT722', type: 'B738', flight: 'departure', spawnAt: 105, gate: 'G5', destination: 'Ashford' }
    ],

    injects: [
      { id: 'mmtcpc3-wind', at: 60, type: 'windChange', payload: { directionDeg: 110, speedKt: 17 } }
    ],

    evaluation: {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      parSeconds: null,
      penalties: { missedReadback: 20, goAround: 10, rejection: 5, falseAlarmChallenge: 10, lossOfSeparation: 40, nearMiss: 3 },
      rewards: { caughtReadback: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
