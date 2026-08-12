(function initAtcSimHbvTowerSup2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Harborview Supervisor shift 2 of 3. Sustained volume plus weather and a special-handling
  // request layered back on (design doc S8 steps 3-4), now at Supervisor-level throughput.
  AtcSim.Scenarios.register({
    id: 'hbv_tower_sup_2',
    title: 'Harborview Tower — Weather on the Bank',
    discipline: 'tower',
    tier: 'supervisor',
    airport: 'HBV',
    activeRunway: '10R',
    wind: { directionDeg: 110, speedKt: 13 },
    seed: 'harborview-sup-2',
    startTimeSeconds: 17 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Evening bank, both runways, and a weather system moving in that will force a wind '
        + 'shift partway through. A medical flight is also inbound and will need priority.',
      weather: 'Coastal haze, building overcast. Wind 110 at 13 knots. Visibility 7 miles.',
      equipment: 'All systems normal. Both runway 10L/28R and 10R/28L active.',
      staffing: 'Supervisor combining Ground, Local and Flight Data - no relief on shift.',
      objectives: [
        'Get the medical flight down ahead of routine traffic.',
        'Land every arrival on its assigned runway without a go-around.',
        'Get every departure airborne, adjusting for the wind shift.'
      ]
    },

    traffic: [
      { callsign: 'CVA310', type: 'B738', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.5, runway: '10L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN810', type: 'CRJ7', flight: 'arrival', spawnAt: 8, finalDistanceNm: 7.0, runway: '10R', gate: 'G2', origin: 'Rockhaven' },
      { callsign: 'HBV610', type: 'A320', flight: 'departure', spawnAt: 0, gate: 'G3', destination: 'Ashford' },
      { callsign: 'NVX210', type: 'PC12', flight: 'arrival', spawnAt: 30, finalDistanceNm: 4.5, runway: '10R', gate: 'G4', origin: 'Dellcross', tags: ['priority'] },
      { callsign: 'CVA311', type: 'E175', flight: 'arrival', spawnAt: 45, finalDistanceNm: 5.5, runway: '10L', gate: 'G1', origin: 'Millvale' },
      { callsign: 'HBV611', type: 'C208', flight: 'departure', spawnAt: 60, gate: 'G2', destination: 'Millvale' },
      { callsign: 'SKN811', type: 'A320', flight: 'arrival', spawnAt: 80, finalDistanceNm: 6.0, runway: '10R', gate: 'G3', origin: 'Rockhaven' },
      { callsign: 'HBV612', type: 'B738', flight: 'departure', spawnAt: 100, gate: 'G4', destination: 'Ashford' }
    ],

    injects: [
      { id: 'hbvsup2-wind', at: 55, type: 'windChange', payload: { directionDeg: 150, speedKt: 19 } }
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
