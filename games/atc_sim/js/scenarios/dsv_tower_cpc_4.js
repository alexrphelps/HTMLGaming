(function initAtcSimDsvTowerCpc4(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Desert Valley CPC shift 4 of 4, the capstone of this facility's CPC roster (design doc S8
  // step 7: position combining under strain). Everything this roster taught, stacked: full
  // volume, a live wind shift, dust cutting visibility, and frequency congestion on top. Once a
  // player is passing this repeatedly, career/shiftPlan.js holds them here (careerAtCap) rather
  // than looping back to the start of the roster.
  AtcSim.Scenarios.register({
    id: 'dsv_tower_cpc_4',
    title: 'Desert Valley Tower — Monsoon Line',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'DSV',
    activeRunway: '26',
    wind: { directionDeg: 260, speedKt: 13 },
    seed: 'desertvalley-cpc-4',
    startTimeSeconds: 17 * 3600 + 15 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'A monsoon outflow boundary is expected to cross the field mid-shift. Full traffic '
        + 'load, no relief, and the frequency is already getting congested.',
      weather: 'Wind 260 at 13 knots, an outflow boundary expected. Visibility 8 miles, dropping.',
      equipment: 'Frequency congestion expected mid-shift.',
      staffing: 'Ground, Local and Flight Data combined at one position - no relief available.',
      objectives: [
        'Land every arrival without a go-around, adjusting for the wind shift.',
        'Get every departure airborne, adjusting for any comms delay.',
        'Keep the sequence tight through the wind shift and the congestion window.'
      ]
    },

    traffic: [
      { callsign: 'CVA80', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.0, runway: '26', gate: 'G1', origin: 'Portwell' },
      { callsign: 'DSV480', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN580', type: 'CRJ7', flight: 'departure', spawnAt: 10, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'CVA81', type: 'E175', flight: 'arrival', spawnAt: 35, finalDistanceNm: 5.5, runway: '26', gate: 'G2', origin: 'Millvale' },
      { callsign: 'DSV481', type: 'C208', flight: 'departure', spawnAt: 55, gate: 'G1', destination: 'Dellcross' },
      { callsign: 'SKN581', type: 'A320', flight: 'arrival', spawnAt: 80, finalDistanceNm: 5.0, runway: '26', gate: 'G3', origin: 'Rockhaven' },
      { callsign: 'DSV482', type: 'E175', flight: 'departure', spawnAt: 100, gate: 'G2', destination: 'Ashford' }
    ],

    injects: [
      { id: 'dsvcpc4-wind', at: 60, type: 'windChange', payload: { directionDeg: 310, speedKt: 22 } },
      { id: 'dsvcpc4-congestion', at: 85, type: 'frequencyCongestion', payload: { durationSeconds: 90, delayMultiplier: 2.5 } }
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
