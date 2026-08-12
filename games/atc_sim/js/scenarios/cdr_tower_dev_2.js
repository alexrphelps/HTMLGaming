(function initAtcSimCdrTowerDev2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Cedar Fork developmental shift 2 of 3. A little more to juggle: both gates working traffic
  // in each direction and a wind that has picked up enough to be worth mentioning in the briefing.
  AtcSim.Scenarios.register({
    id: 'cdr_tower_dev_2',
    title: 'Cedar Fork Tower — Both Gates Working',
    discipline: 'tower',
    tier: 'developmental',
    airport: 'CDR',
    activeRunway: '23',
    wind: { directionDeg: 220, speedKt: 9 },
    seed: 'cedarfork-dev-2',
    startTimeSeconds: 10 * 3600 + 15 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Wind has swung around to favor runway 23. Two arrivals and two departures, one '
        + 'off each gate.',
      weather: 'Scattered clouds. Wind 220 at 9 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 05/23 available, no closures.',
      staffing: 'One controller working every position.',
      objectives: [
        'Land both arrivals on runway 23 without a go-around.',
        'Get both departures airborne off runway 23.',
        'Keep sequencing tight - both gates are in use this shift.'
      ]
    },

    traffic: [
      { callsign: 'N221', type: 'PC12', flight: 'arrival', spawnAt: 2, finalDistanceNm: 4.0, runway: '23', gate: 'G1', origin: 'Dellcross' },
      { callsign: 'N330', type: 'C208', flight: 'departure', spawnAt: 20, gate: 'G2', destination: 'Ashford' },
      { callsign: 'N445', type: 'C208', flight: 'arrival', spawnAt: 45, finalDistanceNm: 3.5, runway: '23', gate: 'G2', origin: 'Millvale' },
      { callsign: 'N118', type: 'PC12', flight: 'departure', spawnAt: 70, gate: 'G1', destination: 'Rockhaven' }
    ],

    injects: [
      { id: 'cdrdev2-wind', at: 55, type: 'windChange', payload: { directionDeg: 240, speedKt: 12 } }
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
