(function initAtcSimRdgTowerDev4(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Developmental shift 4 of 4, the last shift before promotion to CPC (design doc S8 step 4:
  // special aircraft, taught in isolation). Shows both forms of the same complication: a
  // priority aircraft the player knows about from the briefing (a static `priority` tag), and one
  // that becomes priority mid-shift via the priorityRequest inject (scenarios/injects.js).
  AtcSim.Scenarios.register({
    id: 'rdg_tower_dev_4',
    title: 'Ridgeport Tower — Priority Traffic',
    discipline: 'tower',
    tier: 'developmental',
    airport: 'RDG',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 7 },
    seed: 'ridgeport-dev-4',
    startTimeSeconds: 8 * 3600 + 15 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Novex 50 is inbound on a medical flight and needs to come first. Otherwise a '
        + 'normal mix of arrivals and departures - stay alert for anyone else asking for priority '
        + 'handling during the shift.',
      weather: 'Clear. Wind 090 at 7 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09/27 available, no closures.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Get Novex 50 down on runway 09 ahead of routine traffic.',
        'Land every other arrival and get every departure airborne off runway 09.',
        'Recognize and prioritize any aircraft that requests it during the shift.'
      ]
    },

    traffic: [
      { callsign: 'NVX50', type: 'PC12', flight: 'arrival', spawnAt: 2, finalDistanceNm: 4.0, runway: '09', gate: 'G1', origin: 'Dellcross', tags: ['priority'] },
      { callsign: 'RDG180', type: 'E175', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN240', type: 'CRJ7', flight: 'departure', spawnAt: 25, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'CVA40', type: 'C208', flight: 'arrival', spawnAt: 50, finalDistanceNm: 5.0, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG181', type: 'A320', flight: 'departure', spawnAt: 70, gate: 'G4', destination: 'Portwell' }
    ],

    injects: [
      { id: 'priority-1', at: 55, type: 'priorityRequest', payload: { callsign: 'CVA40', reason: 'low fuel' } }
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
