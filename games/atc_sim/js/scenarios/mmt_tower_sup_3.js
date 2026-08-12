(function initAtcSimMmtTowerSup3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Meridian Metro Supervisor shift 3 of 3, the capstone of this roster. A declared emergency on
  // top of full parallel-pair volume and a wind shift (design doc S8 step 6, stacked with step 3)
  // - the last proving ground before Facility Manager.
  AtcSim.Scenarios.register({
    id: 'mmt_tower_sup_3',
    title: 'Meridian Metro Tower — Emergency on the Bank',
    discipline: 'tower',
    tier: 'supervisor',
    airport: 'MMT',
    activeRunway: '09L',
    wind: { directionDeg: 90, speedKt: 11 },
    seed: 'meridian-sup-3',
    startTimeSeconds: 18 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Evening bank on both parallels when Cascade 520 declares an emergency inbound, and '
        + 'a wind shift is on the way behind it. Everyone else still needs to be worked.',
      weather: 'Clear, hazy. Wind 090 at 11 knots, shifting later. Visibility 8 miles.',
      equipment: 'All systems normal. Runway 09L/27R and 09R/27L both active.',
      staffing: 'Supervisor combining Ground, Local and Flight Data - no relief on shift.',
      objectives: [
        'Get Cascade 520 on the ground safely once it declares.',
        'Keep the rest of the bank moving on both runways - do not let it stack up.',
        'Get every departure airborne, adjusting for the wind shift.'
      ]
    },

    traffic: [
      { callsign: 'CVA520', type: 'B738', flight: 'arrival', spawnAt: 2, finalDistanceNm: 7.5, runway: '09L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN1040', type: 'CRJ7', flight: 'arrival', spawnAt: 8, finalDistanceNm: 7.5, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT820', type: 'A320', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'CVA521', type: 'E175', flight: 'arrival', spawnAt: 40, finalDistanceNm: 6.0, runway: '09L', gate: 'G3', origin: 'Millvale' },
      { callsign: 'MMT821', type: 'C208', flight: 'departure', spawnAt: 55, gate: 'G4', destination: 'Millvale' },
      { callsign: 'SKN1041', type: 'A320', flight: 'arrival', spawnAt: 80, finalDistanceNm: 6.5, runway: '09R', gate: 'G6', origin: 'Dellcross' },
      { callsign: 'MMT822', type: 'B738', flight: 'departure', spawnAt: 100, gate: 'G5', destination: 'Ashford' }
    ],

    injects: [
      { id: 'mmtsup3-emergency', at: 20, type: 'emergencyDeclared', payload: { callsign: 'CVA520', reason: 'engine indication, requesting priority landing' } },
      { id: 'mmtsup3-wind', at: 70, type: 'windChange', payload: { directionDeg: 120, speedKt: 18 } }
    ],

    evaluation: {
      enabled: true,
      weights: { safety: 0.45, efficiency: 0.25, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      parSeconds: null,
      penalties: { missedReadback: 20, goAround: 10, rejection: 5, falseAlarmChallenge: 10, lossOfSeparation: 40, nearMiss: 3 },
      rewards: { caughtReadback: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
