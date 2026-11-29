(function initAtcSimRdgTraconCpc2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Approach CPC shift 2 of 4 (design doc S8 step 3: weather events, in isolation).
  //
  // The TRACON form of weather is convective cells the arrival streams have to be routed around
  // (S5.2). One cell is present from the start, sitting on the DUNEL feeder; a second builds
  // mid-shift right where the merge normally happens, which is the point - the puzzle is not
  // "avoid the circle", it is "re-plan a sequence you had already built".
  //
  // Traffic is deliberately lighter than cpc_1's. The complication is the new thing being tested,
  // so the volume steps back to let it be legible.
  AtcSim.Scenarios.register({
    id: 'rdg_tracon_cpc_2',
    title: 'Ridgeport Approach — Cells on the Arrival',
    discipline: 'tracon',
    tier: 'cpc',
    airport: 'RDG',
    airspace: 'RAP',
    activeRunway: '09',
    wind: { directionDeg: 130, speedKt: 14 },
    seed: 'ridgeport-tracon-cpc-2',
    startTimeSeconds: 15 * 3600 + 20 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Convection building through the sector. One cell is already sitting on the DUNEL '
        + 'arrival and it is drifting northeast across the downwind.',
      weather: 'Thunderstorms in the vicinity. Wind 130 at 14, gusting. Tops above the sector.',
      equipment: 'Radar serviceable. Ridgeport 09 in use.',
      staffing: 'Approach and departure combined.',
      objectives: [
        'Route the arrival streams clear of the cells - do not send anyone through one.',
        'Hold the sequence together while the weather moves.',
        'No losses of separation.'
      ]
    },

    weather: [
      {
        id: 'CELL-A', x: -60000, y: -48000, radiusFt: 26000, intensity: 2,
        driftHeadingDeg: 45, driftSpeedKt: 18
      }
    ],

    traffic: [
      { callsign: 'CVA612', type: 'E175', flight: 'arrival', spawnAt: 5, entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Ashford' },
      { callsign: 'RDG221', type: 'CRJ7', flight: 'arrival', spawnAt: 60, entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Fairmont' },
      { callsign: 'SKN455', type: 'A320', flight: 'arrival', spawnAt: 150, entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Rockhaven' },
      { callsign: 'RDG508', type: 'E175', flight: 'departure', spawnAt: 200, departAirport: 'RDG', runway: '09', exitFix: 'VECTR', destination: 'Kingsmere' },
      { callsign: 'CVA377', type: 'E175', flight: 'arrival', spawnAt: 260, entryFix: 'DUNEL', route: 'DUNEL1', runway: '09', arriveAt: 'RDG', origin: 'Millvale' },
      { callsign: 'SKN836', type: 'CRJ7', flight: 'arrival', spawnAt: 340, entryFix: 'TILDN', route: 'TILDN1', runway: '09', arriveAt: 'RDG', origin: 'Bellcourt' },
      { callsign: 'CVA194', type: 'E175', flight: 'arrival', spawnAt: 430, entryFix: 'BRAMR', route: 'BRAMR1', runway: '09', arriveAt: 'RDG', origin: 'Sandhaven' },
      { callsign: 'RDG673', type: 'CRJ7', flight: 'departure', spawnAt: 470, departAirport: 'RDG', runway: '09', exitFix: 'RIDGE', destination: 'Ashford' }
    ],

    injects: [
      {
        id: 'cell-b', at: 240, type: 'weatherCell',
        payload: {
          id: 'CELL-B', x: -20000, y: 30000, radiusFt: 20000, intensity: 3,
          driftHeadingDeg: 110, driftSpeedKt: 15,
          message: 'New cell building northwest of the field, moving east.'
        }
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
