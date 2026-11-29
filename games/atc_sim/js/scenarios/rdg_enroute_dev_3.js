(function initAtcSimRdgEnrouteDev3(root) {
  'use strict';
  const AtcSim = root.AtcSim;

  AtcSim.Scenarios.register({
    id: 'rdg_enroute_dev_3',
    title: 'Ridgeport Center — Hot MOA Activation',
    discipline: 'enroute',
    tier: 'developmental',
    airport: 'RDG',
    airspace: 'ZRG',
    activeRunway: '09',
    wind: { directionDeg: 260, speedKt: 40 },
    seed: 'ridgeport-enroute-dev-3',
    startTimeSeconds: 13 * 3600,
    durationSeconds: 0,
    briefing: {
      summary: 'Viper MOA activates mid-shift right over the center of the sector. Reroute jetway traffic cleanly north or south of the hot airspace before anyone penetrates.',
      weather: 'Clear. Wind 260 at 40 kt.',
      equipment: 'ERAM radar serviceable. Military coordination line active.',
      staffing: 'High sector developmental checkout.',
      objectives: [
        'Reroute crossing jetways clear of VIPER MOA once it goes HOT.',
        'Maintain 5nm / 1,000ft RVSM separation.',
        'Complete all sector handoffs cleanly.'
      ]
    },
    traffic: [
      { callsign: 'RDG721', type: 'B738', flight: 'departure', spawnAt: 5, entryFix: 'WSTGT', route: 'J42E', altitudeFt: 34000, exitFix: 'ESTGT' },
      { callsign: 'SKN442', type: 'A320', flight: 'departure', spawnAt: 35, entryFix: 'ESTGT', route: 'J42W', altitudeFt: 35000, exitFix: 'WSTGT' },
      { callsign: 'CVA851', type: 'B763', flight: 'departure', spawnAt: 85, entryFix: 'STHGT', route: 'J88N', altitudeFt: 34000, exitFix: 'NRTGT' },
      { callsign: 'NVX549', type: 'B77W', flight: 'departure', spawnAt: 135, entryFix: 'NWKRN', route: 'Q110SE', altitudeFt: 32000, exitFix: 'SEKRN' },
      { callsign: 'RDG735', type: 'A359', flight: 'departure', spawnAt: 190, entryFix: 'NRTGT', route: 'J88S', altitudeFt: 36000, exitFix: 'STHGT' }
    ],
    injects: [
      { id: 'moa-viper', at: 40, type: 'moaActivate', payload: { id: 'VIPER', name: 'VIPER MOA', x: 12000, y: 8000, radiusFt: 115000, floorFt: 24000, ceilingFt: 42000 } }
    ],
    evaluation: {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      rewards: { caughtReadback: 5, approvedRequest: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
