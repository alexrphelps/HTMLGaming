(function initAtcSimCdrTowerDev1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Cedar Fork developmental shift 1 of 3. Cedar Fork (facility level 1, see
  // js/data/airports.js's meta block) caps a career at Developmental - this roster never gets a
  // CPC follow-on, so its three shifts are the whole job here, not a ramp toward something
  // bigger. Deliberately gentler than Ridgeport's own dev roster: one runway, one taxiway, two
  // gates.
  AtcSim.Scenarios.register({
    id: 'cdr_tower_dev_1',
    title: 'Cedar Fork Tower — First Solo',
    discipline: 'tower',
    tier: 'developmental',
    airport: 'CDR',
    activeRunway: '05',
    wind: { directionDeg: 50, speedKt: 5 },
    seed: 'cedarfork-dev-1',
    startTimeSeconds: 7 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'A single Caravan inbound, one departure off the ramp. Cedar Fork on a quiet '
        + 'weekday morning.',
      weather: 'Clear. Wind 050 at 5 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 05/23 available, no closures.',
      staffing: 'One controller working every position - the way it always is here.',
      objectives: [
        'Land November 412 on runway 05 and taxi it to a gate.',
        'Get the departure airborne off runway 05.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      { callsign: 'N412', type: 'C208', flight: 'arrival', spawnAt: 3, finalDistanceNm: 3.0, runway: '05', gate: 'G1', origin: 'Millvale' },
      { callsign: 'N880', type: 'PC12', flight: 'departure', spawnAt: 25, gate: 'G2', destination: 'Rockhaven' }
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
