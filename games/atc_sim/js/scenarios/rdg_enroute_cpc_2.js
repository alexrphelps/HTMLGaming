(function initAtcSimRdgEnrouteCpc2(root) {
  'use strict';
  const AtcSim = root.AtcSim;

  AtcSim.Scenarios.register({
    id: 'rdg_enroute_cpc_2',
    title: 'Ridgeport Center — Squall Line Reroute',
    discipline: 'enroute',
    tier: 'cpc',
    airport: 'RDG',
    airspace: 'ZRG',
    activeRunway: '09',
    wind: { directionDeg: 250, speedKt: 70 },
    seed: 'ridgeport-enroute-cpc-2',
    startTimeSeconds: 17 * 3600,
    durationSeconds: 960,
    briefing: {
      summary: 'A fast-moving line of high-topped thunderstorms is sweeping east across J42 and J88, squeezing traffic into a narrow corridor north of VORTX.',
      weather: 'Embedded cumulonimbus tops FL420 moving east at 35 kt.',
      equipment: 'NEXRAD weather mosaic active.',
      staffing: 'High Sector solo.',
      objectives: [
        'Route all high-altitude streams clear of convective cells.',
        'Maintain 5nm / 1,000ft RVSM separation through the bottleneck.',
        'Hand off traffic cleanly at the sector boundary.'
      ]
    },
    weather: [
      { id: 'SQUALL-N', x: -120000, y: 120000, radiusFt: 95000, intensity: 3, driftHeadingDeg: 85, driftSpeedKt: 35 },
      { id: 'SQUALL-S', x: -110000, y: -90000, radiusFt: 90000, intensity: 3, driftHeadingDeg: 85, driftSpeedKt: 35 }
    ],
    traffic: [
      { callsign: 'RDG840', type: 'B77W', flight: 'departure', spawnAt: 5, entryFix: 'WSTGT', route: 'J42E', altitudeFt: 34000, exitFix: 'ESTGT' },
      { callsign: 'CVA944', type: 'A359', flight: 'departure', spawnAt: 40, entryFix: 'ESTGT', route: 'J42W', altitudeFt: 35000, exitFix: 'WSTGT' },
      { callsign: 'SKN550', type: 'B763', flight: 'departure', spawnAt: 85, entryFix: 'STHGT', route: 'J88N', altitudeFt: 34000, exitFix: 'NRTGT' },
      { callsign: 'NVX655', type: 'A388', flight: 'departure', spawnAt: 140, entryFix: 'NRTGT', route: 'J88S', altitudeFt: 36000, exitFix: 'STHGT' },
      { callsign: 'RDG858', type: 'B738', flight: 'departure', spawnAt: 205, entryFix: 'NWKRN', route: 'Q110SE', altitudeFt: 32000, exitFix: 'SEKRN' },
      { callsign: 'CVA961', type: 'A320', flight: 'departure', spawnAt: 270, entryFix: 'SEKRN', route: 'Q110NW', altitudeFt: 38000, exitFix: 'NWKRN' }
    ],
    injects: [
      { id: 'sq-req', at: 150, type: 'pilotRequest', payload: { callsign: 'CVA944', kind: 'altitude', altitudeFt: 39000, reason: 'topping weather' } }
    ],
    evaluation: {
      enabled: true,
      weights: { safety: 0.4, efficiency: 0.3, professionalism: 0.3 },
      thresholds: { pass: 80, marginal: 60 },
      rewards: { caughtReadback: 5, approvedRequest: 5 }
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
