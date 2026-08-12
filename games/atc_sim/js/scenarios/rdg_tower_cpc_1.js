(function initAtcSimRdgTowerCpc1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // CPC shift 1 of 5 - the tier's own baseline. No trainer hints from here on (see
  // commands/pipeline.js's careerTier check); this shift combines the volume Developmental
  // already taught with the crosswind it already taught, at a higher pace than either shift used
  // alone, rather than introducing anything new.
  AtcSim.Scenarios.register({
    id: 'rdg_tower_cpc_1',
    title: 'Ridgeport Tower — Full Rush',
    discipline: 'tower',
    tier: 'cpc',
    airport: 'RDG',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 10 },
    seed: 'ridgeport-cpc-1',
    startTimeSeconds: 7 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Welcome to the real job. A full bank of arrivals and departures, back to back, '
        + 'with a wind shift expected partway through. No trainer notes from here - it is all you.',
      weather: 'Wind 090 at 10 knots, shifting later. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09/27 available, no closures.',
      staffing: 'Ground, Local and Flight Data combined at one position.',
      objectives: [
        'Land every arrival on runway 09 without a go-around.',
        'Get every departure airborne in the order it was ready.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      { callsign: 'CVA60', type: 'E175', flight: 'arrival', spawnAt: 2, finalDistanceNm: 5.0, runway: '09', gate: 'G1', origin: 'Millvale' },
      { callsign: 'RDG300', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'SKN400', type: 'CRJ7', flight: 'departure', spawnAt: 12, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'NVX90', type: 'C208', flight: 'arrival', spawnAt: 25, finalDistanceNm: 4.0, runway: '09', gate: 'G4', origin: 'Dellcross' },
      { callsign: 'RDG301', type: 'A320', flight: 'departure', spawnAt: 35, gate: 'G1', destination: 'Portwell' },
      { callsign: 'CVA61', type: 'PC12', flight: 'arrival', spawnAt: 50, finalDistanceNm: 5.0, runway: '09', gate: 'G2', origin: 'Millvale' },
      { callsign: 'SKN401', type: 'E175', flight: 'departure', spawnAt: 65, gate: 'G3', destination: 'Rockhaven' },
      { callsign: 'RDG302', type: 'CRJ7', flight: 'departure', spawnAt: 80, gate: 'G4', destination: 'Ashford' },
      { callsign: 'CVA62', type: 'A320', flight: 'arrival', spawnAt: 95, finalDistanceNm: 6.0, runway: '09', gate: 'G1', origin: 'Portwell' }
    ],

    injects: [
      { id: 'cpc1-wind', at: 70, type: 'windChange', payload: { directionDeg: 150, speedKt: 20 } }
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
