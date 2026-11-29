(function initAtcSimRdgTraconCpc4(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Approach CPC shift 4 of 4: everything at once.
  //
  // Design doc S8's escalation finishes by combining complications that have each already been
  // introduced in isolation. Every one of these has been met before - weather in cpc_2, satellite
  // traffic and priority handling in cpc_3, NORDO and frequency congestion across the tower
  // roster, emergencies at the top of it - so nothing here is new, only simultaneous. That is the
  // point: this is the shift that asks whether the position is actually held, and it is the last
  // one Ridgeport Approach has (see career/shiftPlan.js on the CPC ceiling).
  AtcSim.Scenarios.register({
    id: 'rdg_tracon_cpc_4',
    title: 'Ridgeport Approach — Everything at Once',
    discipline: 'tracon',
    tier: 'cpc',
    airport: 'RDG',
    airspace: 'RAP',
    activeRunway: '27',
    wind: { directionDeg: 265, speedKt: 16 },
    seed: 'ridgeport-tracon-cpc-4',
    startTimeSeconds: 18 * 3600 + 40 * 60,
    durationSeconds: 1080,

    briefing: {
      summary: 'Runway 27 in use, weather in the sector, a full evening bank, and it is about to '
        + 'get worse. Eighteen minutes.',
      weather: 'Thunderstorms southwest, moving through. Wind 265 at 16, gusting 24.',
      equipment: 'Radar serviceable. Ridgeport 27 in use - all approaches are from the east.',
      staffing: 'Approach and departure combined, and the sector next door is short too.',
      objectives: [
        'Hold the runway 27 sequence together through the weather.',
        'Handle the emergency without letting the rest of the sector fall apart.',
        'No losses of separation.'
      ]
    },

    weather: [
      {
        id: 'CELL-W', x: -70000, y: -55000, radiusFt: 30000, intensity: 3,
        driftHeadingDeg: 60, driftSpeedKt: 22
      }
    ],

    traffic: [
      { callsign: 'CVA702', type: 'A320', flight: 'arrival', spawnAt: 5, entryFix: 'BRAMR', route: 'BRAMR1', runway: '27', arriveAt: 'RDG', origin: 'Ashford' },
      { callsign: 'RDG155', type: 'E175', flight: 'arrival', spawnAt: 50, entryFix: 'DUNEL', route: 'DUNEL1', runway: '27', arriveAt: 'RDG', origin: 'Fairmont' },
      { callsign: 'SKN284', type: 'CRJ7', flight: 'arrival', spawnAt: 100, entryFix: 'TILDN', route: 'TILDN1', runway: '27', arriveAt: 'RDG', origin: 'Bellcourt' },
      { callsign: 'RDG930', type: 'E175', flight: 'departure', spawnAt: 140, departAirport: 'RDG', runway: '27', exitFix: 'WESTN', destination: 'Kingsmere' },
      { callsign: 'CVA341', type: 'E175', flight: 'arrival', spawnAt: 185, entryFix: 'OSPRY', route: 'OSPRY1', runway: '27', arriveAt: 'RDG', origin: 'Sandhaven' },
      { callsign: 'CDR31', type: 'C208', flight: 'arrival', spawnAt: 225, entryFix: 'OSPRY', route: 'OSPRY1', runway: '05', arriveAt: 'CDR', origin: 'Millvale' },
      { callsign: 'SKN618', type: 'A320', flight: 'arrival', spawnAt: 275, entryFix: 'BRAMR', route: 'BRAMR1', runway: '27', arriveAt: 'RDG', origin: 'Rockhaven' },
      { callsign: 'RDG472', type: 'CRJ7', flight: 'departure', spawnAt: 320, departAirport: 'RDG', runway: '27', exitFix: 'HOLLO', destination: 'Ashford' },
      { callsign: 'CVA527', type: 'CRJ7', flight: 'arrival', spawnAt: 370, entryFix: 'DUNEL', route: 'DUNEL1', runway: '27', arriveAt: 'RDG', origin: 'Bellcourt' },
      { callsign: 'SKN106', type: 'E175', flight: 'arrival', spawnAt: 430, entryFix: 'TILDN', route: 'TILDN1', runway: '27', arriveAt: 'RDG', origin: 'Fairmont' },
      { callsign: 'RDG764', type: 'E175', flight: 'departure', spawnAt: 480, departAirport: 'RDG', runway: '27', exitFix: 'WESTN', destination: 'Sandhaven' },
      { callsign: 'CVA813', type: 'E175', flight: 'arrival', spawnAt: 535, entryFix: 'BRAMR', route: 'BRAMR1', runway: '27', arriveAt: 'RDG', origin: 'Kingsmere' },
      { callsign: 'MVL45', type: 'PC12', flight: 'arrival', spawnAt: 590, entryFix: 'TILDN', route: 'TILDN1', runway: '18', arriveAt: 'MVL', origin: 'Ashford' },
      { callsign: 'SKN950', type: 'CRJ7', flight: 'arrival', spawnAt: 645, entryFix: 'OSPRY', route: 'OSPRY1', runway: '27', arriveAt: 'RDG', origin: 'Rockhaven' }
    ],

    injects: [
      {
        id: 'congestion', at: 180, type: 'frequencyCongestion',
        payload: { durationSeconds: 150, delayMultiplier: 2.2, message: 'Frequency is stepped on — transmissions are queuing.' }
      },
      {
        id: 'cell-two', at: 260, type: 'weatherCell',
        payload: {
          id: 'CELL-X', x: 40000, y: -40000, radiusFt: 22000, intensity: 2,
          driftHeadingDeg: 20, driftSpeedKt: 16,
          message: 'Second cell developing southeast, drifting toward the OSPRY arrival.'
        }
      },
      {
        id: 'nordo', at: 420, type: 'lostComms',
        payload: { callsign: 'CVA527', message: 'CVA527 is not answering — no response to three calls.' }
      },
      {
        id: 'mayday', at: 560, type: 'emergencyDeclared',
        payload: { callsign: 'SKN106', reason: 'engine failure, declaring an emergency, requesting immediate vectors' }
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
