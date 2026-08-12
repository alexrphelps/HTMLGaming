(function initAtcSimHbvTowerCpc4(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Harborview CPC shift 4 of 4, the capstone of this roster. Full parallel-runway volume, a
  // NORDO aircraft, frequency congestion, and a wind shift, all stacked (design doc S8 step 7).
  // Once a player is passing this repeatedly, career/shiftPlan.js holds them here (careerAtCap)
  // until they either promote to Supervisor or apply elsewhere.
  AtcSim.Scenarios.register({
    id: 'hbv_tower_cpc_4',
    title: 'Harborview Tower — Peak Bank',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'HBV',
    activeRunway: '10L',
    wind: { directionDeg: 100, speedKt: 15 },
    seed: 'harborview-cpc-4',
    startTimeSeconds: 16 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Peak arrival bank - both runways at full volume, a lost-comms aircraft in the mix, '
        + 'and the frequency expected to get congested. Harborview at its busiest.',
      weather: 'Coastal haze. Wind 100 at 15 knots, shifting later. Visibility 8 miles.',
      equipment: 'Frequency congestion expected later in the shift.',
      staffing: 'Ground, Local and Flight Data combined at one position - no relief available.',
      objectives: [
        'Land every arrival on its assigned runway without a go-around.',
        'Get every departure airborne, adjusting for the wind shift and any comms delay.',
        'Watch for Cascade 230 - expect no further transmissions once it goes NORDO.'
      ]
    },

    traffic: [
      { callsign: 'CVA230', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.5, runway: '10L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN730', type: 'CRJ7', flight: 'arrival', spawnAt: 8, finalDistanceNm: 7.0, runway: '10R', gate: 'G2', origin: 'Rockhaven' },
      { callsign: 'HBV530', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G3', destination: 'Ashford' },
      { callsign: 'CVA231', type: 'E175', flight: 'arrival', spawnAt: 30, finalDistanceNm: 5.5, runway: '10L', gate: 'G4', origin: 'Millvale' },
      { callsign: 'HBV531', type: 'A320', flight: 'departure', spawnAt: 45, gate: 'G1', destination: 'Portwell' },
      { callsign: 'SKN731', type: 'E175', flight: 'arrival', spawnAt: 65, finalDistanceNm: 6.0, runway: '10R', gate: 'G2', origin: 'Dellcross' },
      { callsign: 'HBV532', type: 'C208', flight: 'departure', spawnAt: 85, gate: 'G3', destination: 'Millvale' },
      { callsign: 'CVA232', type: 'B738', flight: 'arrival', spawnAt: 105, finalDistanceNm: 6.0, runway: '10L', gate: 'G4', origin: 'Portwell' }
    ],

    injects: [
      { id: 'hbvcpc4-nordo', at: 25, type: 'lostComms', payload: { callsign: 'CVA230' } },
      { id: 'hbvcpc4-wind', at: 60, type: 'windChange', payload: { directionDeg: 130, speedKt: 20 } },
      { id: 'hbvcpc4-congestion', at: 90, type: 'frequencyCongestion', payload: { durationSeconds: 90, delayMultiplier: 2.5 } }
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
