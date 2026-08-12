(function initAtcSimDsvTowerCpc1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Desert Valley CPC shift 1 of 4. Certified traffic volume for the first time at this field,
  // still on the primary runway - the crosswind/dust escalation (design doc S8 step 3) starts in
  // shift 2 and builds from there.
  AtcSim.Scenarios.register({
    id: 'dsv_tower_cpc_1',
    title: 'Desert Valley Tower — Full Rotation',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'DSV',
    activeRunway: '26',
    wind: { directionDeg: 240, speedKt: 9 },
    seed: 'desertvalley-cpc-1',
    startTimeSeconds: 12 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'A full rotation of arrivals and departures, back to back. Nothing exotic yet - '
        + 'this is Desert Valley proving you can handle its normal volume before the wind starts '
        + 'testing you.',
      weather: 'Clear, dry. Wind 240 at 9 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 08/26 active; runway 17/35 available on request.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land every arrival on runway 26 without a go-around.',
        'Get every departure airborne with safe spacing behind the one ahead of it.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      { callsign: 'CVA60', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.0, runway: '26', gate: 'G1', origin: 'Portwell' },
      { callsign: 'DSV380', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN460', type: 'CRJ7', flight: 'departure', spawnAt: 20, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'CVA61', type: 'E175', flight: 'arrival', spawnAt: 40, finalDistanceNm: 5.0, runway: '26', gate: 'G2', origin: 'Millvale' },
      { callsign: 'DSV381', type: 'A320', flight: 'departure', spawnAt: 60, gate: 'G1', destination: 'Portwell' },
      { callsign: 'SKN461', type: 'C208', flight: 'arrival', spawnAt: 85, finalDistanceNm: 4.0, runway: '26', gate: 'G3', origin: 'Dellcross' }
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
