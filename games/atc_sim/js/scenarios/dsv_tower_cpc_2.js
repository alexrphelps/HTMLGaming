(function initAtcSimDsvTowerCpc2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Desert Valley CPC shift 2 of 4. First real crosswind of the CPC roster - a wind shift mid
  // shift is strong enough that runway 17/35 becomes the better call, mirroring the design doc's
  // "runway selection and configuration changes... become a mid-shift decision point" (S5.1).
  AtcSim.Scenarios.register({
    id: 'dsv_tower_cpc_2',
    title: 'Desert Valley Tower — Crosswind Building',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'DSV',
    activeRunway: '08',
    wind: { directionDeg: 20, speedKt: 12 },
    seed: 'desertvalley-cpc-2',
    startTimeSeconds: 14 * 3600 + 30 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Wind is already off the nose for runway 08 and forecast to keep swinging north. '
        + 'Watch it - runway 17/35 may be the better call before this shift is over.',
      weather: 'Clear, dry, dusty. Wind 020 at 12 knots, building. Visibility 7 miles.',
      equipment: 'All systems normal. Runway 08/26 active; runway 17/35 available on request.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land every arrival safely, adjusting for the crosswind.',
        'Get every departure airborne with safe spacing.',
        'Reassess the active runway if the wind keeps building past what 08/26 can take.'
      ]
    },

    traffic: [
      { callsign: 'CVA62', type: 'CRJ7', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.0, runway: '08', gate: 'G1', origin: 'Rockhaven' },
      { callsign: 'DSV382', type: 'E175', flight: 'departure', spawnAt: 15, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN462', type: 'A320', flight: 'arrival', spawnAt: 45, finalDistanceNm: 5.0, runway: '08', gate: 'G3', origin: 'Portwell' },
      { callsign: 'DSV383', type: 'B738', flight: 'departure', spawnAt: 70, gate: 'G1', destination: 'Millvale' },
      { callsign: 'CVA63', type: 'C208', flight: 'arrival', spawnAt: 95, finalDistanceNm: 4.0, runway: '08', gate: 'G2', origin: 'Dellcross' }
    ],

    injects: [
      { id: 'dsvcpc2-wind1', at: 40, type: 'windChange', payload: { directionDeg: 350, speedKt: 16 } },
      { id: 'dsvcpc2-wind2', at: 90, type: 'windChange', payload: { directionDeg: 340, speedKt: 19 } }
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
