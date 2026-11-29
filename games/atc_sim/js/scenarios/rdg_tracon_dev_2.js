(function initAtcSimRdgTraconDev2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Approach Developmental shift 2 of 3: the merge, introduced clean.
  //
  // Design doc S8's rule is that each new complication gets its own scenario before being stacked
  // with anything else, and the merge is the signature TRACON mechanic (S5.2) - so this shift adds
  // a second arrival stream and *nothing else*. Still no departures, still no weather, still no
  // clock. Six aircraft off two opposite gates, timed so the two streams reach the downwind at
  // roughly the same moment: the player has to decide an order and build the gaps, which is the
  // one thing dev_1 never asked for.
  AtcSim.Scenarios.register({
    id: 'rdg_tracon_dev_2',
    title: 'Ridgeport Approach — Two Streams',
    discipline: 'tracon',
    tier: 'developmental',
    airport: 'RDG',
    airspace: 'RAP',
    activeRunway: '09',
    wind: { directionDeg: 100, speedKt: 9 },
    seed: 'ridgeport-tracon-dev-2',
    startTimeSeconds: 11 * 3600 + 30 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Two arrival streams, northeast off BRAMR and southwest off DUNEL, both for '
        + 'runway 09. They will reach the downwind together. Pick an order and build the gaps.',
      weather: 'Scattered cloud. Wind 100 at 9 knots. Nothing significant in the sector.',
      equipment: 'Radar and all approaches serviceable. Ridgeport 09 in use.',
      staffing: 'Approach and departure combined.',
      objectives: [
        'Merge both streams into one landing order for runway 09.',
        'Aim for about two minutes between arrivals at the approach gate.',
        'Nothing inside 3 miles and 1,000 feet of anything else.'
      ]
    },

    traffic: [
      {
        callsign: 'CVA340', type: 'E175', flight: 'arrival', spawnAt: 5,
        entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Ashford'
      },
      {
        callsign: 'RDG208', type: 'CRJ7', flight: 'arrival', spawnAt: 40,
        entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Fairmont'
      },
      {
        callsign: 'SKN615', type: 'E175', flight: 'arrival', spawnAt: 180,
        entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Rockhaven'
      },
      {
        callsign: 'CVA727', type: 'A320', flight: 'arrival', spawnAt: 230,
        entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Sandhaven'
      },
      {
        callsign: 'RDG444', type: 'CRJ7', flight: 'arrival', spawnAt: 360,
        entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Kingsmere'
      },
      {
        callsign: 'SKN902', type: 'E175', flight: 'arrival', spawnAt: 410,
        entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Bellcourt'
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
