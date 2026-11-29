(function initAtcSimRdgEnrouteCpc3(root) {
  'use strict';
  const AtcSim = root.AtcSim;

  AtcSim.Scenarios.register({
    id: 'rdg_enroute_cpc_3',
    title: 'Ridgeport Center — Emergency Descent & Hot MOA',
    discipline: 'enroute',
    tier: 'cpc',
    airport: 'RDG',
    airspace: 'ZRG',
    activeRunway: '09',
    wind: { directionDeg: 265, speedKt: 60 },
    seed: 'ridgeport-enroute-cpc-3',
    startTimeSeconds: 19 * 3600,
    durationSeconds: 1020,
    briefing: {
      summary: 'A heavy widebody suffers an emergency depressurization and needs an immediate descent toward Ridgeport while VIPER MOA goes hot and a NORDO jet transits J42.',
      weather: 'Isolated storm southeast; winds 265 at 60 kt.',
      equipment: 'ERAM serviceable; frequency congestion expected.',
      staffing: 'High Sector CPC capstone shift.',
      objectives: [
        'Clear an emergency descent corridor for the 7700 aircraft.',
        'Keep all traffic clear of the 7600 NORDO overflight and HOT MOA.',
        'Zero losses of separation.'
      ]
    },
    weather: [
      { id: 'CELL-SE', x: 160000, y: -140000, radiusFt: 95000, intensity: 3, driftHeadingDeg: 45, driftSpeedKt: 25 }
    ],
    traffic: [
      { callsign: 'RDG880', type: 'B77W', flight: 'departure', spawnAt: 5, entryFix: 'WSTGT', route: 'J42E', altitudeFt: 36000, exitFix: 'ESTGT' },
      { callsign: 'CVA981', type: 'A359', flight: 'departure', spawnAt: 30, entryFix: 'STHGT', route: 'J88N', altitudeFt: 34000, exitFix: 'NRTGT' },
      { callsign: 'SKN582', type: 'B763', flight: 'departure', spawnAt: 70, entryFix: 'ESTGT', route: 'J42W', altitudeFt: 35000, exitFix: 'WSTGT' },
      { callsign: 'NVX683', type: 'A388', flight: 'departure', spawnAt: 115, entryFix: 'NWKRN', route: 'Q110SE', altitudeFt: 32000, exitFix: 'SEKRN' },
      { callsign: 'RDG884', type: 'B738', flight: 'departure', spawnAt: 170, entryFix: 'NRTGT', route: 'J88S', altitudeFt: 34000, exitFix: 'STHGT' },
      { callsign: 'CVA985', type: 'A320', flight: 'departure', spawnAt: 235, entryFix: 'SEKRN', route: 'Q110NW', altitudeFt: 36000, exitFix: 'NWKRN' }
    ],
    injects: [
      { id: 'zrg-moa', at: 60, type: 'moaActivate', payload: { id: 'VIPER', name: 'VIPER MOA', x: -120000, y: 120000, radiusFt: 110000, floorFt: 24000, ceilingFt: 42000 } },
      { id: 'zrg-nordo', at: 150, type: 'lostComms', payload: { callsign: 'SKN582' } },
      { id: 'zrg-mayday', at: 210, type: 'emergencyDeclared', payload: { callsign: 'RDG880', reason: 'cabin pressurization failure — requesting immediate descent to FL200' } },
      { id: 'zrg-cong', at: 240, type: 'frequencyCongestion', payload: { durationSeconds: 90, delayMultiplier: 2.0 } }
    ],
    evaluation: {
      enabled: true,
      weights: { safety: 0.45, efficiency: 0.25, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      rewards: { caughtReadback: 5, approvedRequest: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
