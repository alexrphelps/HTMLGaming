(function initAtcSimMmtTowerMgr2(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Meridian Metro Facility Manager shift 2 of 3. Three runways again, now with a priority
  // request, a NORDO aircraft, and a wind shift all in play - everything the career has learned
  // so far, at the hub's full scale.
  AtcSim.Scenarios.register({
    id: 'mmt_tower_mgr_2',
    title: 'Meridian Metro Tower — Everything at Once',
    discipline: 'tower',
    tier: 'manager',
    airport: 'MMT',
    activeRunway: '09R',
    wind: { directionDeg: 90, speedKt: 14 },
    seed: 'meridian-mgr-2',
    startTimeSeconds: 13 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'Three runways live, a priority medical flight inbound, one aircraft already gone '
        + 'quiet on the radio, and a wind shift expected before the shift is out.',
      weather: 'Clear, hazy. Wind 090 at 14 knots, shifting later. Visibility 8 miles.',
      equipment: 'All systems normal. Runway 09L/27R, 09R/27L and 05/23 all active.',
      staffing: 'Facility Manager working the boards personally - no relief on shift.',
      objectives: [
        'Get the medical flight down ahead of routine traffic.',
        'Watch for Skyline 1130 - expect no further transmissions once it goes NORDO.',
        'Get every departure airborne, adjusting for the wind shift and any comms delay.'
      ]
    },

    traffic: [
      { callsign: 'CVA610', type: 'A320', flight: 'arrival', spawnAt: 2, finalDistanceNm: 7.0, runway: '09L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN1130', type: 'CRJ7', flight: 'arrival', spawnAt: 8, finalDistanceNm: 7.5, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT910', type: 'B738', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'NVX440', type: 'PC12', flight: 'arrival', spawnAt: 25, finalDistanceNm: 4.5, runway: '05', gate: 'G4', origin: 'Dellcross', tags: ['priority'] },
      { callsign: 'CVA611', type: 'E175', flight: 'arrival', spawnAt: 45, finalDistanceNm: 6.0, runway: '09L', gate: 'G3', origin: 'Millvale' },
      { callsign: 'N247', type: 'C208', flight: 'departure', spawnAt: 60, gate: 'G5', destination: 'Rockhaven' },
      { callsign: 'SKN1131', type: 'A320', flight: 'arrival', spawnAt: 80, finalDistanceNm: 6.5, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT911', type: 'B738', flight: 'departure', spawnAt: 100, gate: 'G1', destination: 'Ashford' }
    ],

    injects: [
      { id: 'mmtmgr2-nordo', at: 20, type: 'lostComms', payload: { callsign: 'SKN1130' } },
      { id: 'mmtmgr2-wind', at: 65, type: 'windChange', payload: { directionDeg: 130, speedKt: 20 } }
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
