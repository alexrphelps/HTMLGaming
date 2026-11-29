(function initAtcSimRdgTraconDev3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Approach Developmental shift 3 of 3 (design doc S8 step 2: increased volume, plus the first
  // real conflict geometry).
  //
  // Departures, added on their own. A Ridgeport departure climbs out through exactly the piece of
  // sky the arrivals are descending into, which is the first time in the approach roster that two
  // aircraft the player is working are pointed at each other rather than merely queued behind one
  // another. Vertical separation is the tool: the departures want the gates at 11,000 and the
  // arrivals need to come down through that.
  AtcSim.Scenarios.register({
    id: 'rdg_tracon_dev_3',
    title: 'Ridgeport Approach — Departures in the Mix',
    discipline: 'tracon',
    tier: 'developmental',
    airport: 'RDG',
    airspace: 'RAP',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 8 },
    seed: 'ridgeport-tracon-dev-3',
    startTimeSeconds: 14 * 3600 + 10 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Five arrivals off two gates, and three Ridgeport departures climbing out through '
        + 'the middle of them for RIDGE and VECTR.',
      weather: 'Clear. Wind 090 at 8 knots.',
      equipment: 'Radar and all approaches serviceable. Ridgeport 09 in use.',
      staffing: 'Approach and departure combined - both jobs are yours this session.',
      objectives: [
        'Sequence the arrivals for runway 09 and switch each to the tower on final.',
        'Climb the departures to their gates and switch them to center.',
        'Keep the climbing departures clear of the descending arrivals.'
      ]
    },

    traffic: [
      {
        callsign: 'CVA210', type: 'E175', flight: 'arrival', spawnAt: 5,
        entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Ashford'
      },
      {
        callsign: 'RDG117', type: 'CRJ7', flight: 'departure', spawnAt: 45,
        departAirport: 'RDG', runway: '09', exitFix: 'VECTR', destination: 'Ashford'
      },
      {
        callsign: 'SKN331', type: 'CRJ7', flight: 'arrival', spawnAt: 110,
        entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Fairmont'
      },
      {
        callsign: 'RDG260', type: 'E175', flight: 'departure', spawnAt: 190,
        departAirport: 'RDG', runway: '09', exitFix: 'RIDGE', destination: 'Kingsmere'
      },
      {
        callsign: 'CVA506', type: 'A320', flight: 'arrival', spawnAt: 240,
        entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Sandhaven'
      },
      {
        callsign: 'SKN148', type: 'E175', flight: 'arrival', spawnAt: 330,
        entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Bellcourt'
      },
      {
        callsign: 'RDG383', type: 'CRJ7', flight: 'departure', spawnAt: 400,
        departAirport: 'RDG', runway: '09', exitFix: 'VECTR', destination: 'Rockhaven'
      },
      {
        callsign: 'CVA649', type: 'E175', flight: 'arrival', spawnAt: 460,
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
