(function initAtcSimMmtTowerSup1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Meridian Metro Supervisor shift 1 of 3. Same framing as Harborview's Supervisor roster (see
  // that facility's sup_1 comment, and the design doc addendum) - the supervisor "jumps on the
  // boards" during a crunch rather than running a separate staffing minigame. Meridian's version
  // of that crunch is simply more aircraft, on the hub's full three-runway field.
  AtcSim.Scenarios.register({
    id: 'mmt_tower_sup_1',
    title: 'Meridian Metro Tower — Supervisor Covers the Boards',
    discipline: 'tower',
    tier: 'supervisor',
    airport: 'MMT',
    activeRunway: '09L',
    wind: { directionDeg: 90, speedKt: 10 },
    seed: 'meridian-sup-1',
    startTimeSeconds: 7 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Short-staffed and covering the boards yourself. Full morning bank on both '
        + 'parallels, sustained and relentless.',
      weather: 'Clear. Wind 090 at 10 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09L/27R and 09R/27L both active.',
      staffing: 'Supervisor combining Ground, Local and Flight Data - no relief on shift.',
      objectives: [
        'Land every arrival on its assigned runway without a go-around.',
        'Get every departure airborne with safe spacing behind the one ahead of it.',
        'Keep both runways moving - nothing here should ever sit idle.'
      ]
    },

    traffic: [
      { callsign: 'CVA500', type: 'B738', flight: 'arrival', spawnAt: 2, finalDistanceNm: 7.0, runway: '09L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN1000', type: 'CRJ7', flight: 'arrival', spawnAt: 6, finalDistanceNm: 7.5, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT800', type: 'A320', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'CVA501', type: 'E175', flight: 'arrival', spawnAt: 25, finalDistanceNm: 6.0, runway: '09L', gate: 'G3', origin: 'Millvale' },
      { callsign: 'SKN1001', type: 'A320', flight: 'arrival', spawnAt: 30, finalDistanceNm: 6.5, runway: '09R', gate: 'G6', origin: 'Dellcross' },
      { callsign: 'MMT801', type: 'C208', flight: 'departure', spawnAt: 45, gate: 'G4', destination: 'Millvale' },
      { callsign: 'CVA502', type: 'B738', flight: 'arrival', spawnAt: 65, finalDistanceNm: 7.0, runway: '09L', gate: 'G5', origin: 'Portwell' },
      { callsign: 'MMT802', type: 'A320', flight: 'departure', spawnAt: 80, gate: 'G1', destination: 'Ashford' },
      { callsign: 'SKN1002', type: 'E175', flight: 'arrival', spawnAt: 95, finalDistanceNm: 6.0, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT803', type: 'B738', flight: 'departure', spawnAt: 110, gate: 'G3', destination: 'Portwell' }
    ],

    injects: [],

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
