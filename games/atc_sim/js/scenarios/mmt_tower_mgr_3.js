(function initAtcSimMmtTowerMgr3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Meridian Metro Facility Manager shift 3 of 3, the capstone of the entire career ladder built
  // in this expansion. Three runways, a declared emergency, frequency congestion, and a wind
  // shift, all stacked on the hub's highest traffic count (design doc S8 step 7, at the top of the
  // ladder). Once a player is passing this repeatedly, career/shiftPlan.js holds them here
  // (careerAtCap) - there is nothing further to promote into anywhere in this build.
  AtcSim.Scenarios.register({
    id: 'mmt_tower_mgr_3',
    title: 'Meridian Metro Tower — The Whole Field',
    discipline: 'tower',
    tier: 'manager',
    airport: 'MMT',
    activeRunway: '09L',
    wind: { directionDeg: 90, speedKt: 13 },
    seed: 'meridian-mgr-3',
    startTimeSeconds: 17 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Peak bank, three runways live, and Cascade 620 declares an emergency in the middle '
        + 'of it. The frequency is already getting congested, and a wind shift is on the way. '
        + 'This is Meridian Metro at its absolute busiest.',
      weather: 'Clear, hazy. Wind 090 at 13 knots, shifting later. Visibility 8 miles.',
      equipment: 'Frequency congestion expected mid-shift.',
      staffing: 'Facility Manager working the boards personally - no relief on shift.',
      objectives: [
        'Get Cascade 620 on the ground safely once it declares.',
        'Keep the rest of the bank moving on all three runways - do not let it stack up.',
        'Get every departure airborne, adjusting for the wind shift and any comms delay.'
      ]
    },

    traffic: [
      { callsign: 'CVA620', type: 'B738', flight: 'arrival', spawnAt: 2, finalDistanceNm: 7.5, runway: '09L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN1140', type: 'CRJ7', flight: 'arrival', spawnAt: 6, finalDistanceNm: 7.5, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT920', type: 'A320', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'N188', type: 'C208', flight: 'arrival', spawnAt: 20, finalDistanceNm: 3.5, runway: '05', gate: 'G4', origin: 'Millvale' },
      { callsign: 'CVA621', type: 'E175', flight: 'arrival', spawnAt: 40, finalDistanceNm: 6.0, runway: '09L', gate: 'G3', origin: 'Millvale' },
      { callsign: 'MMT921', type: 'C208', flight: 'departure', spawnAt: 55, gate: 'G5', destination: 'Rockhaven' },
      { callsign: 'SKN1141', type: 'A320', flight: 'arrival', spawnAt: 75, finalDistanceNm: 6.5, runway: '09R', gate: 'G6', origin: 'Dellcross' },
      { callsign: 'MMT922', type: 'B738', flight: 'departure', spawnAt: 95, gate: 'G1', destination: 'Ashford' },
      { callsign: 'CVA622', type: 'A320', flight: 'arrival', spawnAt: 115, finalDistanceNm: 6.5, runway: '09L', gate: 'G3', origin: 'Portwell' }
    ],

    injects: [
      { id: 'mmtmgr3-emergency', at: 25, type: 'emergencyDeclared', payload: { callsign: 'CVA620', reason: 'engine indication, requesting priority landing' } },
      { id: 'mmtmgr3-wind', at: 70, type: 'windChange', payload: { directionDeg: 130, speedKt: 19 } },
      { id: 'mmtmgr3-congestion', at: 95, type: 'frequencyCongestion', payload: { durationSeconds: 90, delayMultiplier: 2.5 } }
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
