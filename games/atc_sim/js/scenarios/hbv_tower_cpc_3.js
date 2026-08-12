(function initAtcSimHbvTowerCpc3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Harborview CPC shift 3 of 4. Both runways again, now with a priority request and a weather
  // system rolling in off the coast (design doc S8 steps 3-4, combined for the first time here).
  AtcSim.Scenarios.register({
    id: 'hbv_tower_cpc_3',
    title: 'Harborview Tower — Weather Off the Coast',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'HBV',
    activeRunway: '10R',
    wind: { directionDeg: 110, speedKt: 14 },
    seed: 'harborview-cpc-3',
    startTimeSeconds: 11 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'A weather system is building offshore and expected to bring a wind shift later in '
        + 'the shift. Both runways working, and one arrival is requesting priority handling.',
      weather: 'Coastal haze, building overcast. Wind 110 at 14 knots. Visibility 7 miles.',
      equipment: 'All systems normal. Both runway 10L/28R and 10R/28L active.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Get Skyline 720 down ahead of routine traffic once it requests priority.',
        'Land every arrival on its assigned runway without a go-around.',
        'Get every departure airborne, adjusting for the wind shift.'
      ]
    },

    traffic: [
      { callsign: 'CVA220', type: 'B738', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.5, runway: '10L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN720', type: 'CRJ7', flight: 'arrival', spawnAt: 10, finalDistanceNm: 7.0, runway: '10R', gate: 'G2', origin: 'Rockhaven' },
      { callsign: 'HBV520', type: 'A320', flight: 'departure', spawnAt: 0, gate: 'G3', destination: 'Ashford' },
      { callsign: 'CVA221', type: 'E175', flight: 'arrival', spawnAt: 45, finalDistanceNm: 5.0, runway: '10L', gate: 'G4', origin: 'Millvale' },
      { callsign: 'HBV521', type: 'C208', flight: 'departure', spawnAt: 60, gate: 'G1', destination: 'Millvale' },
      { callsign: 'SKN721', type: 'A320', flight: 'arrival', spawnAt: 85, finalDistanceNm: 5.5, runway: '10R', gate: 'G2', origin: 'Dellcross' }
    ],

    injects: [
      { id: 'hbvcpc3-priority', at: 20, type: 'priorityRequest', payload: { callsign: 'SKN720', reason: 'connecting passengers, tight schedule' } },
      { id: 'hbvcpc3-wind', at: 70, type: 'windChange', payload: { directionDeg: 140, speedKt: 18 } }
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
