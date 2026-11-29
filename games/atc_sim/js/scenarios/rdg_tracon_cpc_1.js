(function initAtcSimRdgTraconCpc1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Approach CPC shift 1 of 4: volume, and the first time-boxed shift in the game.
  //
  // Every scenario before this one runs until the traffic is done. This one runs for fifteen
  // minutes whether or not the player has cleaned up (design doc S6's "time-boxed scenario"),
  // which changes the calculation: falling behind is no longer something you can simply take
  // longer to recover from.
  //
  // No new complication types - twelve aircraft off all four arrival gates plus departures is the
  // step up on its own.
  AtcSim.Scenarios.register({
    id: 'rdg_tracon_cpc_1',
    title: 'Ridgeport Approach — Evening Push',
    discipline: 'tracon',
    tier: 'cpc',
    airport: 'RDG',
    airspace: 'RAP',
    activeRunway: '09',
    wind: { directionDeg: 95, speedKt: 11 },
    seed: 'ridgeport-tracon-cpc-1',
    startTimeSeconds: 17 * 3600 + 45 * 60,
    durationSeconds: 900,

    briefing: {
      summary: 'The evening bank. Arrivals off all four gates for runway 09, departures going out '
        + 'north and east, fifteen minutes on position.',
      weather: 'Broken cloud at 6,000. Wind 095 at 11 knots.',
      equipment: 'Radar and all approaches serviceable. Ridgeport 09 in use.',
      staffing: 'Approach and departure combined. No trainer - this one is yours.',
      objectives: [
        'Keep the arrival stream to runway 09 evenly spaced through the push.',
        'Get every departure out to its gate and switched to center.',
        'No losses of separation.'
      ]
    },

    traffic: [
      { callsign: 'CVA801', type: 'A320', flight: 'arrival', spawnAt: 5, entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Ashford' },
      { callsign: 'RDG340', type: 'E175', flight: 'arrival', spawnAt: 45, entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Fairmont' },
      { callsign: 'SKN512', type: 'CRJ7', flight: 'arrival', spawnAt: 95, entryFix: 'TILDN', route: 'TILDN1', runway: '09', arriveAt: 'RDG', origin: 'Bellcourt' },
      { callsign: 'RDG602', type: 'E175', flight: 'departure', spawnAt: 120, departAirport: 'RDG', runway: '09', exitFix: 'RIDGE', destination: 'Kingsmere' },
      { callsign: 'CVA233', type: 'E175', flight: 'arrival', spawnAt: 160, entryFix: 'OSPRY', route: 'OSPRY1', runway: '09', arriveAt: 'RDG', origin: 'Sandhaven' },
      { callsign: 'SKN770', type: 'A320', flight: 'arrival', spawnAt: 215, entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Rockhaven' },
      { callsign: 'RDG915', type: 'CRJ7', flight: 'departure', spawnAt: 250, departAirport: 'RDG', runway: '09', exitFix: 'VECTR', destination: 'Ashford' },
      { callsign: 'CVA457', type: 'CRJ7', flight: 'arrival', spawnAt: 300, entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Millvale' },
      { callsign: 'SKN181', type: 'E175', flight: 'arrival', spawnAt: 355, entryFix: 'TILDN', route: 'TILDN1', runway: '09', arriveAt: 'RDG', origin: 'Fairmont' },
      { callsign: 'RDG728', type: 'E175', flight: 'departure', spawnAt: 400, departAirport: 'RDG', runway: '09', exitFix: 'HOLLO', destination: 'Sandhaven' },
      { callsign: 'CVA090', type: 'E175', flight: 'arrival', spawnAt: 440, entryFix: 'OSPRY', route: 'OSPRY1', runway: '09', arriveAt: 'RDG', origin: 'Bellcourt' },
      { callsign: 'SKN364', type: 'CRJ7', flight: 'arrival', spawnAt: 505, entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Kingsmere' }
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
