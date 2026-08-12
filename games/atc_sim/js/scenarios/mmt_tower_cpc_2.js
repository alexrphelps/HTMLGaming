(function initAtcSimMmtTowerCpc2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Meridian Metro CPC shift 2 of 3. The parallel pair comes online - arrivals split across
  // 09L/09R and departures out of both ramps, the hub's real signature.
  AtcSim.Scenarios.register({
    id: 'mmt_tower_cpc_2',
    title: 'Meridian Metro Tower — Parallel Pair',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'MMT',
    activeRunway: '09L',
    wind: { directionDeg: 90, speedKt: 11 },
    seed: 'meridian-cpc-2',
    startTimeSeconds: 8 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Both parallels active - arrivals split between 09L and 09R, departures rolling '
        + 'off both ramps. This is Meridian at normal volume.',
      weather: 'Clear. Wind 090 at 11 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09L/27R and 09R/27L both active.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land every arrival on its assigned runway without a go-around.',
        'Get every departure airborne with safe spacing.',
        'Do not let a delay on one runway back up traffic meant for the other.'
      ]
    },

    traffic: [
      { callsign: 'CVA410', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 7.0, runway: '09L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN910', type: 'CRJ7', flight: 'arrival', spawnAt: 8, finalDistanceNm: 7.5, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT710', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'CVA411', type: 'E175', flight: 'arrival', spawnAt: 40, finalDistanceNm: 6.0, runway: '09L', gate: 'G3', origin: 'Millvale' },
      { callsign: 'MMT711', type: 'A320', flight: 'departure', spawnAt: 55, gate: 'G4', destination: 'Portwell' },
      { callsign: 'SKN911', type: 'E175', flight: 'arrival', spawnAt: 75, finalDistanceNm: 6.5, runway: '09R', gate: 'G6', origin: 'Dellcross' },
      { callsign: 'MMT712', type: 'C208', flight: 'departure', spawnAt: 95, gate: 'G5', destination: 'Millvale' }
    ],

    injects: [],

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
