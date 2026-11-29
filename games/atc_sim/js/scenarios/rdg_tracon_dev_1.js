(function initAtcSimRdgTraconDev1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Approach Developmental shift 1 of 3 (design doc S8 step 1: baseline traffic).
  //
  // The whole loop at its simplest: four arrivals, one entry gate, no departures, no clock. There
  // is nothing to merge yet - a single stream in trail down one feeder route - so the player can
  // learn the four instructions the position runs on (vector, descend, cleared approach, contact
  // tower) without also being asked to sequence.
  AtcSim.Scenarios.register({
    id: 'rdg_tracon_dev_1',
    title: 'Ridgeport Approach — First Vectors',
    discipline: 'tracon',
    tier: 'developmental',
    airport: 'RDG',
    airspace: 'RAP',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 7 },
    seed: 'ridgeport-tracon-dev-1',
    startTimeSeconds: 9 * 3600 + 15 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Your first session on the scope. Four arrivals off BRAMR, one after another, '
        + 'all for runway 09. Nothing else is moving.',
      weather: 'Clear. Wind 090 at 7 knots. No significant weather in the sector.',
      equipment: 'Radar and all approaches serviceable. Ridgeport 09 in use.',
      staffing: 'Approach and departure combined. Your trainer is plugged in beside you.',
      objectives: [
        'Vector each arrival onto the runway 09 final and clear it for the approach.',
        'Switch each one to the tower once it is established, before it reaches the gate.',
        'Keep at least 3 miles or 1,000 feet between everything you are working.'
      ]
    },

    // Wide spacing on entry - the stream arrives already roughly in trail, so the shift is about
    // handling each aircraft correctly rather than repairing a sequence.
    traffic: [
      {
        callsign: 'CVA411', type: 'E175', flight: 'arrival', spawnAt: 5,
        entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Ashford'
      },
      {
        callsign: 'SKN228', type: 'CRJ7', flight: 'arrival', spawnAt: 150,
        entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Rockhaven'
      },
      {
        callsign: 'RDG512', type: 'E175', flight: 'arrival', spawnAt: 300,
        entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Kingsmere'
      },
      {
        callsign: 'CVA118', type: 'C208', flight: 'arrival', spawnAt: 450,
        entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Millvale'
      }
    ],

    injects: [],

    evaluation: {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      parSeconds: null,
      rewards: { caughtReadback: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
