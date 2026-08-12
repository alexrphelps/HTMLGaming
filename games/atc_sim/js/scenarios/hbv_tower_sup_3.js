(function initAtcSimHbvTowerSup3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Harborview Supervisor shift 3 of 3, the capstone of this facility's roster (design doc S8
  // step 6: a declared emergency, layered on top of otherwise-normal ongoing traffic - "everything
  // else doesn't stop just because one aircraft has a problem"). Once a player is passing this
  // repeatedly, career/shiftPlan.js holds them here (careerAtCap) - Harborview has nothing further
  // to promote into; Facility Manager only exists at Meridian Metro.
  AtcSim.Scenarios.register({
    id: 'hbv_tower_sup_3',
    title: 'Harborview Tower — Declared Emergency',
    discipline: 'tower',
    tier: 'supervisor',
    airport: 'HBV',
    activeRunway: '10L',
    wind: { directionDeg: 100, speedKt: 12 },
    seed: 'harborview-sup-3',
    startTimeSeconds: 15 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Full bank on both runways when Cascade 320 declares an emergency inbound. Everyone '
        + 'else still needs to be worked - clear a path without losing the sequence.',
      weather: 'Coastal haze. Wind 100 at 12 knots. Visibility 8 miles.',
      equipment: 'All systems normal. Both runway 10L/28R and 10R/28L active.',
      staffing: 'Supervisor combining Ground, Local and Flight Data - no relief on shift.',
      objectives: [
        'Get Cascade 320 on the ground safely once it declares.',
        'Keep the rest of the bank moving on both runways - do not let it stack up.',
        'Get every departure airborne with safe spacing.'
      ]
    },

    traffic: [
      { callsign: 'CVA320', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 7.0, runway: '10L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN820', type: 'CRJ7', flight: 'arrival', spawnAt: 8, finalDistanceNm: 7.0, runway: '10R', gate: 'G2', origin: 'Rockhaven' },
      { callsign: 'HBV620', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G3', destination: 'Ashford' },
      { callsign: 'CVA321', type: 'E175', flight: 'arrival', spawnAt: 30, finalDistanceNm: 5.5, runway: '10L', gate: 'G4', origin: 'Millvale' },
      { callsign: 'HBV621', type: 'A320', flight: 'departure', spawnAt: 45, gate: 'G1', destination: 'Portwell' },
      { callsign: 'SKN821', type: 'C208', flight: 'arrival', spawnAt: 70, finalDistanceNm: 5.0, runway: '10R', gate: 'G2', origin: 'Dellcross' },
      { callsign: 'HBV622', type: 'E175', flight: 'departure', spawnAt: 90, gate: 'G3', destination: 'Millvale' }
    ],

    injects: [
      { id: 'hbvsup3-emergency', at: 20, type: 'emergencyDeclared', payload: { callsign: 'CVA320', reason: 'engine indication, requesting priority landing' } }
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
