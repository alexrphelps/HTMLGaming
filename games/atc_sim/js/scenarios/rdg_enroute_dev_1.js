(function initAtcSimRdgEnrouteDev1(root) {
  'use strict';
  const AtcSim = root.AtcSim;

  AtcSim.Scenarios.register({
    id: 'rdg_enroute_dev_1',
    title: 'Ridgeport Center — High Altitude Basics',
    discipline: 'enroute',
    tier: 'developmental',
    airport: 'RDG',
    airspace: 'ZRG',
    activeRunway: '09',
    wind: { directionDeg: 270, speedKt: 45 },
    seed: 'ridgeport-enroute-dev-1',
    startTimeSeconds: 10 * 3600,
    durationSeconds: 0,
    briefing: {
      summary: 'Your first shift on the high-altitude scope (FL180–FL450). Four overflights crossing Ridgeport Center — accept each handoff, keep 5nm/1,000ft RVSM separation, and hand them off cleanly to the next sector.',
      weather: 'Smooth jet stream west at 45 knots. Clear high altitude.',
      equipment: 'ERAM radar serviceable. 3-minute STCA conflict probe active.',
      staffing: 'High sector single-staffed. Trainer monitoring.',
      objectives: [
        'Accept inbound handoffs (ACP) as traffic enters the sector.',
        'Maintain 5nm lateral or 1,000ft vertical separation at VORTX crossing.',
        'Hand off each aircraft (HOF) before it leaves the sector boundary.'
      ]
    },
    traffic: [
      { callsign: 'RDG701', type: 'B738', flight: 'departure', spawnAt: 5, entryFix: 'WSTGT', route: 'J42E', altitudeFt: 34000, exitFix: 'ESTGT', origin: 'Westport', destination: 'Easton' },
      { callsign: 'CVA812', type: 'A320', flight: 'departure', spawnAt: 25, entryFix: 'STHGT', route: 'J88N', altitudeFt: 34000, exitFix: 'NRTGT', origin: 'Southbay', destination: 'Northfield' },
      { callsign: 'SKN419', type: 'B763', flight: 'departure', spawnAt: 110, entryFix: 'ESTGT', route: 'J42W', altitudeFt: 36000, exitFix: 'WSTGT', origin: 'Easton', destination: 'Westport' },
      { callsign: 'NVX520', type: 'B77W', flight: 'departure', spawnAt: 170, entryFix: 'NRTGT', route: 'J88S', altitudeFt: 36000, exitFix: 'STHGT', origin: 'Northfield', destination: 'Southbay' }
    ],
    injects: [],
    evaluation: {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      rewards: { caughtReadback: 5, approvedRequest: 4 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
