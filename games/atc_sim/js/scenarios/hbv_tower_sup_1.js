(function initAtcSimHbvTowerSup1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Harborview Supervisor shift 1 of 3. Per this build's scope (see the design doc addendum),
  // Supervisor at a Tower facility is not the NPC-staffing minigame from the original design
  // doc's S7.1 - it is the hardest hand-authored traffic control, narratively framed as the
  // supervisor "jumping on the boards" during a crunch (S7 allows exactly this). Mechanically,
  // that means sustained full-field volume with no complications yet - proving the raw
  // throughput before layering anything else back on.
  AtcSim.Scenarios.register({
    id: 'hbv_tower_sup_1',
    title: 'Harborview Tower — Supervisor Covers the Boards',
    discipline: 'tower',
    tier: 'supervisor',
    airport: 'HBV',
    activeRunway: '10L',
    wind: { directionDeg: 100, speedKt: 11 },
    seed: 'harborview-sup-1',
    startTimeSeconds: 7 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Two controllers called in sick - you are covering the boards yourself. Full '
        + 'morning bank on both runways, nothing exotic, just relentless volume.',
      weather: 'Coastal haze. Wind 100 at 11 knots. Visibility 8 miles.',
      equipment: 'All systems normal. Both runway 10L/28R and 10R/28L active.',
      staffing: 'Supervisor combining Ground, Local and Flight Data - no relief on shift.',
      objectives: [
        'Land every arrival on its assigned runway without a go-around.',
        'Get every departure airborne with safe spacing behind the one ahead of it.',
        'Keep both runways moving - nothing here should ever sit idle.'
      ]
    },

    traffic: [
      { callsign: 'CVA300', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 6.5, runway: '10L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN800', type: 'CRJ7', flight: 'arrival', spawnAt: 6, finalDistanceNm: 7.0, runway: '10R', gate: 'G2', origin: 'Rockhaven' },
      { callsign: 'HBV600', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G3', destination: 'Ashford' },
      { callsign: 'CVA301', type: 'E175', flight: 'arrival', spawnAt: 25, finalDistanceNm: 5.5, runway: '10L', gate: 'G4', origin: 'Millvale' },
      { callsign: 'SKN801', type: 'A320', flight: 'arrival', spawnAt: 30, finalDistanceNm: 6.0, runway: '10R', gate: 'G1', origin: 'Dellcross' },
      { callsign: 'HBV601', type: 'C208', flight: 'departure', spawnAt: 45, gate: 'G2', destination: 'Millvale' },
      { callsign: 'CVA302', type: 'B738', flight: 'arrival', spawnAt: 65, finalDistanceNm: 6.5, runway: '10L', gate: 'G3', origin: 'Portwell' },
      { callsign: 'HBV602', type: 'A320', flight: 'departure', spawnAt: 80, gate: 'G4', destination: 'Ashford' },
      { callsign: 'SKN802', type: 'E175', flight: 'arrival', spawnAt: 95, finalDistanceNm: 5.5, runway: '10R', gate: 'G1', origin: 'Rockhaven' }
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
