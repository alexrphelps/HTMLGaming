(function initAtcSimRdgTowerCpc4(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // CPC shift 4 of 5 (design doc S8 step 6: emergencies, layered on ongoing normal traffic - "the
  // classic everything-else-doesn't-stop scenario"). Cascade 90 declares partway through its
  // approach; the rest of the shift's traffic keeps spawning and needing attention around it.
  AtcSim.Scenarios.register({
    id: 'rdg_tower_cpc_4',
    title: 'Ridgeport Tower — Declared Emergency',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'RDG',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 9 },
    seed: 'ridgeport-cpc-4',
    startTimeSeconds: 13 * 3600 + 20 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'A normal traffic mix to start. Expect at least one aircraft to declare an '
        + 'emergency during the shift - the rest of the frequency does not stop just because one '
        + 'aircraft has a problem.',
      weather: 'Clear. Wind 090 at 9 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09/27 available, no closures.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Give priority handling to any aircraft that declares an emergency.',
        'Keep working the rest of the traffic while the emergency is being handled.',
        'Land every arrival and get every departure airborne off runway 09.'
      ]
    },

    traffic: [
      { callsign: 'CVA90', type: 'E175', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.0, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG360', type: 'A320', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN460', type: 'CRJ7', flight: 'departure', spawnAt: 15, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'NVX99', type: 'C208', flight: 'arrival', spawnAt: 30, finalDistanceNm: 4.0, runway: '09', gate: 'G4', origin: 'Dellcross' },
      { callsign: 'RDG361', type: 'E175', flight: 'departure', spawnAt: 50, gate: 'G1', destination: 'Portwell' },
      { callsign: 'CVA91', type: 'PC12', flight: 'arrival', spawnAt: 70, finalDistanceNm: 5.0, runway: '09', gate: 'G2', origin: 'Millvale' },
      { callsign: 'SKN461', type: 'B738', flight: 'departure', spawnAt: 90, gate: 'G3', destination: 'Rockhaven' }
    ],

    injects: [
      { id: 'cpc4-emergency', at: 45, type: 'emergencyDeclared', payload: { callsign: 'CVA90', reason: 'engine' } }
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
