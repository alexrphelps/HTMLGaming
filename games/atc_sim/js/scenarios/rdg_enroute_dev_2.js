(function initAtcSimRdgEnrouteDev2(root) {
  'use strict';
  const AtcSim = root.AtcSim;

  AtcSim.Scenarios.register({
    id: 'rdg_enroute_dev_2',
    title: 'Ridgeport Center — Ride Reports & Shortcuts',
    discipline: 'enroute',
    tier: 'developmental',
    airport: 'RDG',
    airspace: 'ZRG',
    activeRunway: '09',
    wind: { directionDeg: 280, speedKt: 55 },
    seed: 'ridgeport-enroute-dev-2',
    startTimeSeconds: 11 * 3600 + 30 * 60,
    durationSeconds: 0,
    briefing: {
      summary: 'Moderate clear-air turbulence around FL340 has crews calling for smoother flight levels and direct-to shortcuts. Grant what is safe and deny what creates a crossing conflict.',
      weather: 'Moderate chop FL330–FL350. Winds aloft 280 at 55 kt.',
      equipment: 'ERAM radar serviceable.',
      staffing: 'High sector with trainer.',
      objectives: [
        'Evaluate pilot flight-level and shortcut requests (APP / UNB).',
        'Keep 5nm / 1,000ft RVSM separation across VORTX.',
        'Hand off every aircraft before boundary exit.'
      ]
    },
    traffic: [
      { callsign: 'RDG710', type: 'A359', flight: 'departure', spawnAt: 5, entryFix: 'WSTGT', route: 'J42E', altitudeFt: 34000, exitFix: 'ESTGT', origin: 'Westport', destination: 'Easton' },
      { callsign: 'CVA824', type: 'B738', flight: 'departure', spawnAt: 20, entryFix: 'NWKRN', route: 'Q110SE', altitudeFt: 36000, exitFix: 'SEKRN', origin: 'Kodiak', destination: 'Seaport' },
      { callsign: 'SKN430', type: 'A320', flight: 'departure', spawnAt: 70, entryFix: 'STHGT', route: 'J88N', altitudeFt: 34000, exitFix: 'NRTGT', origin: 'Southbay', destination: 'Northfield' },
      { callsign: 'NVX535', type: 'B763', flight: 'departure', spawnAt: 130, entryFix: 'ESTGT', route: 'J42W', altitudeFt: 35000, exitFix: 'WSTGT', origin: 'Easton', destination: 'Westport' },
      { callsign: 'CVA839', type: 'B77W', flight: 'departure', spawnAt: 195, entryFix: 'SEKRN', route: 'Q110NW', altitudeFt: 32000, exitFix: 'NWKRN', origin: 'Seaport', destination: 'Kodiak' }
    ],
    injects: [
      { id: 'req-1', at: 55, type: 'pilotRequest', payload: { callsign: 'RDG710', kind: 'altitude', altitudeFt: 38000, reason: 'moderate chop at FL340' } },
      { id: 'req-2', at: 145, type: 'pilotRequest', payload: { callsign: 'SKN430', kind: 'direct', fix: 'NRTGT', reason: 'saving fuel' } }
    ],
    evaluation: {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      rewards: { caughtReadback: 5, approvedRequest: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
