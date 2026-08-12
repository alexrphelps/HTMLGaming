(function initAtcSimMmtTowerSup2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Meridian Metro Supervisor shift 2 of 3. Full parallel-pair volume with a NORDO aircraft and
  // frequency congestion layered on (design doc S8 step 5), now at the hub's scale.
  AtcSim.Scenarios.register({
    id: 'mmt_tower_sup_2',
    title: 'Meridian Metro Tower — Comms Trouble',
    discipline: 'tower',
    tier: 'supervisor',
    airport: 'MMT',
    activeRunway: '09R',
    wind: { directionDeg: 90, speedKt: 12 },
    seed: 'meridian-sup-2',
    startTimeSeconds: 12 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Midday bank on both parallels. One arrival has already gone quiet on the radio, '
        + 'and the frequency is expected to get congested later.',
      weather: 'Clear, hazy. Wind 090 at 12 knots. Visibility 8 miles.',
      equipment: 'Frequency congestion expected later in the shift.',
      staffing: 'Supervisor combining Ground, Local and Flight Data - no relief on shift.',
      objectives: [
        'Watch for Skyline 1030 - expect no further transmissions once it goes NORDO.',
        'Land every arrival on its assigned runway without a go-around.',
        'Get every departure airborne, adjusting for any comms delay.'
      ]
    },

    traffic: [
      { callsign: 'CVA510', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 7.0, runway: '09L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN1030', type: 'CRJ7', flight: 'arrival', spawnAt: 8, finalDistanceNm: 7.5, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT810', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'CVA511', type: 'E175', flight: 'arrival', spawnAt: 35, finalDistanceNm: 6.0, runway: '09L', gate: 'G3', origin: 'Millvale' },
      { callsign: 'MMT811', type: 'A320', flight: 'departure', spawnAt: 50, gate: 'G4', destination: 'Portwell' },
      { callsign: 'SKN1031', type: 'E175', flight: 'arrival', spawnAt: 70, finalDistanceNm: 6.5, runway: '09R', gate: 'G6', origin: 'Dellcross' },
      { callsign: 'MMT812', type: 'C208', flight: 'departure', spawnAt: 90, gate: 'G5', destination: 'Millvale' },
      { callsign: 'CVA512', type: 'B738', flight: 'arrival', spawnAt: 110, finalDistanceNm: 6.5, runway: '09L', gate: 'G1', origin: 'Portwell' }
    ],

    injects: [
      { id: 'mmtsup2-nordo', at: 20, type: 'lostComms', payload: { callsign: 'SKN1030' } },
      { id: 'mmtsup2-congestion', at: 80, type: 'frequencyCongestion', payload: { durationSeconds: 90, delayMultiplier: 2.5 } }
    ],

    evaluation: {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      parSeconds: null,
      penalties: { missedReadback: 20, goAround: 10, rejection: 5, falseAlarmChallenge: 10, lossOfSeparation: 40, nearMiss: 3 },
      rewards: { caughtReadback: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
