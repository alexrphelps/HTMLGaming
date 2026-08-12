(function initAtcSimRdgTowerCpc5(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // CPC shift 5 of 5, the capstone of this roster (design doc S8 step 7: position combining under
  // strain). The engine has no split Ground/Local/Flight Data positions to actually combine (see
  // this build's scope notes), so the shift stands in with sustained combined complexity instead:
  // the heaviest traffic count in the roster plus every complication type taught earlier in the
  // tier, stacked rather than isolated. Once a player is passing this shift repeatedly,
  // career/shiftPlan.js holds them here rather than looping back to the start of the roster.
  AtcSim.Scenarios.register({
    id: 'rdg_tower_cpc_5',
    title: 'Ridgeport Tower — Short-Staffed',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'RDG',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 11 },
    seed: 'ridgeport-cpc-5',
    startTimeSeconds: 15 * 3600 + 45 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Short-staffed and it shows: a full traffic load, a priority medical flight in the '
        + 'mix, a wind shift on the way, and the frequency expected to get congested later in the '
        + 'shift. This is Ridgeport Tower at its busiest.',
      weather: 'Wind 090 at 11 knots, shifting later. Visibility 10 miles.',
      equipment: 'Frequency congestion expected later in the shift.',
      staffing: 'Ground, Local and Flight Data combined at one position - no relief available.',
      objectives: [
        'Get Novex 120 down ahead of routine traffic.',
        'Land every arrival on runway 09 without a go-around.',
        'Get every departure airborne, adjusting for the wind shift and any comms delay.'
      ]
    },

    traffic: [
      { callsign: 'CVA100', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.0, runway: '09', gate: 'G1', origin: 'Portwell' },
      { callsign: 'RDG380', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN480', type: 'CRJ7', flight: 'departure', spawnAt: 10, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'NVX120', type: 'C208', flight: 'arrival', spawnAt: 20, finalDistanceNm: 4.0, runway: '09', gate: 'G4', origin: 'Dellcross', tags: ['priority'] },
      { callsign: 'RDG381', type: 'E175', flight: 'departure', spawnAt: 35, gate: 'G1', destination: 'Portwell' },
      { callsign: 'CVA101', type: 'PC12', flight: 'arrival', spawnAt: 50, finalDistanceNm: 5.0, runway: '09', gate: 'G2', origin: 'Millvale' },
      { callsign: 'SKN481', type: 'A320', flight: 'departure', spawnAt: 65, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'RDG382', type: 'CRJ7', flight: 'departure', spawnAt: 80, gate: 'G4', destination: 'Ashford' },
      { callsign: 'CVA102', type: 'E175', flight: 'arrival', spawnAt: 95, finalDistanceNm: 6.0, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'SKN482', type: 'B738', flight: 'departure', spawnAt: 110, gate: 'G2', destination: 'Rockhaven' }
    ],

    injects: [
      { id: 'cpc5-wind', at: 60, type: 'windChange', payload: { directionDeg: 150, speedKt: 20 } },
      { id: 'cpc5-congestion', at: 90, type: 'frequencyCongestion', payload: { durationSeconds: 90, delayMultiplier: 2.5 } }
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
