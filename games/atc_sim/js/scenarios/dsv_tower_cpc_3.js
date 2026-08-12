(function initAtcSimDsvTowerCpc3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Desert Valley CPC shift 3 of 4. Runway 17/35 as the active runway from the start this time -
  // a dust storm has already forced the switch before the shift begins, plus a lost-comms
  // aircraft layered on top (design doc S8 step 5a).
  AtcSim.Scenarios.register({
    id: 'dsv_tower_cpc_3',
    title: 'Desert Valley Tower — Dust Storm',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'DSV',
    activeRunway: '17',
    wind: { directionDeg: 170, speedKt: 18 },
    seed: 'desertvalley-cpc-3',
    startTimeSeconds: 16 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'A dust storm has already pushed operations onto runway 17/35. Visibility is down '
        + 'and one inbound has gone quiet on the radio.',
      weather: 'Blowing dust. Wind 170 at 18 knots. Visibility 3 miles.',
      equipment: 'All systems normal. Runway 17/35 active; runway 08/26 closed for the dust event.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land every arrival on runway 17 without a go-around.',
        'Get every departure airborne with safe spacing.',
        'Watch for Cascade 70 - expect no further transmissions once it goes NORDO.'
      ]
    },

    traffic: [
      { callsign: 'CVA70', type: 'E175', flight: 'arrival', spawnAt: 3, finalDistanceNm: 6.0, runway: '17', gate: 'G1', origin: 'Portwell' },
      { callsign: 'DSV390', type: 'A320', flight: 'departure', spawnAt: 15, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN470', type: 'CRJ7', flight: 'arrival', spawnAt: 45, finalDistanceNm: 5.5, runway: '17', gate: 'G3', origin: 'Rockhaven' },
      { callsign: 'DSV391', type: 'C208', flight: 'departure', spawnAt: 65, gate: 'G1', destination: 'Millvale' },
      { callsign: 'CVA71', type: 'B738', flight: 'arrival', spawnAt: 90, finalDistanceNm: 5.0, runway: '17', gate: 'G2', origin: 'Dellcross' }
    ],

    injects: [
      { id: 'dsvcpc3-nordo', at: 50, type: 'lostComms', payload: { callsign: 'SKN470' } }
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
