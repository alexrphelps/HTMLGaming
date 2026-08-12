(function initAtcSimDsvTowerDev2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Desert Valley developmental shift 2 of 3. The wind starts moving mid-shift, foreshadowing the
  // crosswind emphasis this field's CPC roster leans on hard - here it is just enough to be worth
  // noticing, not enough to force a runway change.
  AtcSim.Scenarios.register({
    id: 'dsv_tower_dev_2',
    title: 'Desert Valley Tower — Wind Building',
    discipline: 'tower',
    tier: 'developmental',
    airport: 'DSV',
    activeRunway: '26',
    wind: { directionDeg: 250, speedKt: 10 },
    seed: 'desertvalley-dev-2',
    startTimeSeconds: 13 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Afternoon heating is starting to stir the wind up. Moderate traffic, one wind '
        + 'shift expected before the shift is over.',
      weather: 'Clear, dry, hazy. Wind 250 at 10 knots, building. Visibility 8 miles.',
      equipment: 'All systems normal. Runway 08/26 active; runway 17/35 available on request.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land both arrivals on runway 26 without a go-around.',
        'Get every departure airborne, adjusting for the wind shift.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      { callsign: 'CVA41', type: 'A320', flight: 'arrival', spawnAt: 3, finalDistanceNm: 5.0, runway: '26', gate: 'G1', origin: 'Portwell' },
      { callsign: 'DSV102', type: 'E175', flight: 'departure', spawnAt: 15, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN151', type: 'CRJ7', flight: 'arrival', spawnAt: 40, finalDistanceNm: 4.0, runway: '26', gate: 'G3', origin: 'Rockhaven' },
      { callsign: 'DSV103', type: 'C208', flight: 'departure', spawnAt: 60, gate: 'G1', destination: 'Millvale' }
    ],

    injects: [
      { id: 'dsvdev2-wind', at: 50, type: 'windChange', payload: { directionDeg: 270, speedKt: 15 } }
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
