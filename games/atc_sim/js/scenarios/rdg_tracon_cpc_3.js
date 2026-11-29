(function initAtcSimRdgTraconCpc3(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Approach CPC shift 3 of 4: the satellite fields, plus special aircraft handling (design doc
  // S8 step 4).
  //
  // Design doc S5.2's last bullet - "balance multiple airports within the same airspace competing
  // for the same corridors". Cedar Fork sits southeast of Ridgeport and Millvale northwest, so
  // their arrivals cut straight across the Ridgeport downwind rather than joining it. Three
  // independent landing orders, one piece of sky.
  //
  // The Caravans are the S8 step 4 half: a C208 at 120 knots in among E175s at 250 is a sequencing
  // problem in its own right, and the one that most rewards using speed control rather than
  // vectors.
  AtcSim.Scenarios.register({
    id: 'rdg_tracon_cpc_3',
    title: 'Ridgeport Approach — The Satellites',
    discipline: 'tracon',
    tier: 'cpc',
    airport: 'RDG',
    airspace: 'RAP',
    activeRunway: '09',
    wind: { directionDeg: 85, speedKt: 10 },
    seed: 'ridgeport-tracon-cpc-3',
    startTimeSeconds: 10 * 3600 + 5 * 60,
    durationSeconds: 900,

    briefing: {
      summary: 'Ridgeport, Cedar Fork and Millvale all taking arrivals at once, and a pair of '
        + 'Caravans in among the jets.',
      weather: 'Clear. Wind 085 at 10 knots.',
      equipment: 'Radar serviceable. Ridgeport 09, Cedar Fork 05, Millvale 18.',
      staffing: 'Approach and departure combined.',
      objectives: [
        'Run three separate landing orders without letting them cross.',
        'Use speed control on the Caravans rather than vectoring everything around them.',
        'No losses of separation.'
      ]
    },

    traffic: [
      { callsign: 'CVA118', type: 'E175', flight: 'arrival', spawnAt: 5, entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Ashford' },
      { callsign: 'MVL22', type: 'C208', flight: 'arrival', spawnAt: 40, entryFix: 'TILDN', route: 'TILDN1', runway: '18', arriveAt: 'MVL', origin: 'Bellcourt' },
      { callsign: 'RDG417', type: 'A320', flight: 'arrival', spawnAt: 90, entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Fairmont' },
      { callsign: 'CDR14', type: 'C208', flight: 'arrival', spawnAt: 140, entryFix: 'OSPRY', route: 'OSPRY1', runway: '05', arriveAt: 'CDR', origin: 'Sandhaven' },
      { callsign: 'SKN530', type: 'E175', flight: 'arrival', spawnAt: 195, entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Rockhaven' },
      { callsign: 'RDG881', type: 'CRJ7', flight: 'departure', spawnAt: 240, departAirport: 'RDG', runway: '09', exitFix: 'VECTR', destination: 'Kingsmere' },
      { callsign: 'CVA265', type: 'CRJ7', flight: 'arrival', spawnAt: 290, entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Millvale' },
      { callsign: 'MVL38', type: 'PC12', flight: 'arrival', spawnAt: 340, entryFix: 'TILDN', route: 'TILDN1', runway: '18', arriveAt: 'MVL', origin: 'Fairmont' },
      { callsign: 'SKN702', type: 'E175', flight: 'arrival', spawnAt: 400, entryFix: 'OSPRY', route: 'OSPRY1', runway: '09', arriveAt: 'RDG', origin: 'Bellcourt' },
      { callsign: 'CDR27', type: 'PC12', flight: 'arrival', spawnAt: 450, entryFix: 'OSPRY', route: 'OSPRY1', runway: '05', arriveAt: 'CDR', origin: 'Ashford' },
      { callsign: 'CVA934', type: 'A320', flight: 'arrival', spawnAt: 510, entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Sandhaven' }
    ],

    injects: [
      {
        id: 'medical', at: 300, type: 'priorityRequest',
        payload: { callsign: 'MVL38', reason: 'medical flight, requesting priority to Millvale' }
      }
    ],

    evaluation: {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      parSeconds: null,
      rewards: { caughtReadback: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
