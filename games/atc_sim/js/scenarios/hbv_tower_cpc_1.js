(function initAtcSimHbvTowerCpc1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Harborview CPC shift 1 of 4. First shift at a level-3 facility (see js/data/airports.js's
  // meta block) - a genuine parallel runway pair, worked one runway at a time to start. Everyone
  // arriving here already holds CPC certification (Harborview's applyRequirement), so this roster
  // opens at real volume rather than re-teaching the basics.
  AtcSim.Scenarios.register({
    id: 'hbv_tower_cpc_1',
    title: 'Harborview Tower — New Assignment',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'HBV',
    activeRunway: '10L',
    wind: { directionDeg: 100, speedKt: 10 },
    seed: 'harborview-cpc-1',
    startTimeSeconds: 8 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Your first shift at Harborview. Runway 10L is the only one active today - get a '
        + 'feel for the field before both runways come into play.',
      weather: 'Coastal haze. Wind 100 at 10 knots. Visibility 8 miles.',
      equipment: 'All systems normal. Runway 10L/28R active; 10R/28L on standby.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land every arrival on runway 10L without a go-around.',
        'Get every departure airborne with safe spacing behind the one ahead of it.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      { callsign: 'CVA200', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.0, runway: '10L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'HBV500', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN700', type: 'CRJ7', flight: 'departure', spawnAt: 20, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'CVA201', type: 'E175', flight: 'arrival', spawnAt: 45, finalDistanceNm: 5.0, runway: '10L', gate: 'G4', origin: 'Millvale' },
      { callsign: 'HBV501', type: 'A320', flight: 'departure', spawnAt: 65, gate: 'G1', destination: 'Portwell' },
      { callsign: 'SKN701', type: 'C208', flight: 'arrival', spawnAt: 90, finalDistanceNm: 4.5, runway: '10L', gate: 'G2', origin: 'Dellcross' }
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
