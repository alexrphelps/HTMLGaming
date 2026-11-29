(function initAtcSimRdgEnrouteCpc1(root) {
  'use strict';
  const AtcSim = root.AtcSim;

  AtcSim.Scenarios.register({
    id: 'rdg_enroute_cpc_1',
    title: 'Ridgeport Center — Transcontinental Push',
    discipline: 'enroute',
    tier: 'cpc',
    airport: 'RDG',
    airspace: 'ZRG',
    activeRunway: '09',
    wind: { directionDeg: 275, speedKt: 65 },
    seed: 'ridgeport-enroute-cpc-1',
    startTimeSeconds: 15 * 3600,
    durationSeconds: 900,
    briefing: {
      summary: 'Eight high-altitude jets converging on VORTX from all six gates in a fifteen-minute transcontinental bank. Solve crossing conflicts three minutes out.',
      weather: 'Strong jet stream 275 at 65 kt. Smooth above FL370.',
      equipment: 'ERAM radar and STCA serviceable.',
      staffing: 'Certified controller solo on High Sector.',
      objectives: [
        'Solve converging conflicts across VORTX using altitude and lateral offsets.',
        'Accommodate pilot requests where traffic permits.',
        'Zero RVSM losses of separation.'
      ]
    },
    traffic: [
      { callsign: 'RDG801', type: 'B77W', flight: 'departure', spawnAt: 5, entryFix: 'WSTGT', route: 'J42E', altitudeFt: 34000, exitFix: 'ESTGT' },
      { callsign: 'CVA902', type: 'A359', flight: 'departure', spawnAt: 25, entryFix: 'STHGT', route: 'J88N', altitudeFt: 34000, exitFix: 'NRTGT' },
      { callsign: 'SKN511', type: 'B738', flight: 'departure', spawnAt: 55, entryFix: 'NWKRN', route: 'Q110SE', altitudeFt: 34000, exitFix: 'SEKRN' },
      { callsign: 'NVX610', type: 'B763', flight: 'departure', spawnAt: 95, entryFix: 'ESTGT', route: 'J42W', altitudeFt: 35000, exitFix: 'WSTGT' },
      { callsign: 'RDG814', type: 'A388', flight: 'departure', spawnAt: 140, entryFix: 'NRTGT', route: 'J88S', altitudeFt: 36000, exitFix: 'STHGT' },
      { callsign: 'CVA918', type: 'A320', flight: 'departure', spawnAt: 195, entryFix: 'SEKRN', route: 'Q110NW', altitudeFt: 36000, exitFix: 'NWKRN' },
      { callsign: 'SKN525', type: 'B738', flight: 'departure', spawnAt: 260, entryFix: 'WSTGT', route: 'J42E', altitudeFt: 36000, exitFix: 'ESTGT' },
      { callsign: 'NVX629', type: 'B77W', flight: 'departure', spawnAt: 320, entryFix: 'STHGT', route: 'J88N', altitudeFt: 36000, exitFix: 'NRTGT' }
    ],
    injects: [
      { id: 'cpc1-req1', at: 120, type: 'pilotRequest', payload: { callsign: 'RDG801', kind: 'altitude', altitudeFt: 38000, reason: 'turbulence' } },
      { id: 'cpc1-req2', at: 280, type: 'pilotRequest', payload: { callsign: 'CVA918', kind: 'direct', fix: 'NWKRN', reason: 'schedule recovery' } }
    ],
    evaluation: {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      rewards: { caughtReadback: 5, approvedRequest: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
