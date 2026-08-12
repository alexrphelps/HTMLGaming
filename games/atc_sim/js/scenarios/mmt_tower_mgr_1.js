(function initAtcSimMmtTowerMgr1(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Meridian Metro Facility Manager shift 1 of 3. Meridian is the only field this build's roster
  // reaches Facility Manager at (see js/data/airports.js's meta block). Per this build's scope
  // (design doc addendum), Facility Manager stays in the same "control the traffic yourself"
  // gameplay as every other tier rather than the original design doc's zoomed-out staffing/budget
  // minigame - narratively, the top of the ladder is the manager stepping back onto the busiest
  // boards in the whole career because nobody else can carry this volume. Mechanically: the
  // crosswind runway comes into the rotation alongside the parallel pair for the first time.
  AtcSim.Scenarios.register({
    id: 'mmt_tower_mgr_1',
    title: 'Meridian Metro Tower — Three Runways Live',
    discipline: 'tower',
    tier: 'manager',
    airport: 'MMT',
    activeRunway: '09L',
    wind: { directionDeg: 60, speedKt: 12 },
    seed: 'meridian-mgr-1',
    startTimeSeconds: 9 * 3600,
    durationSeconds: 0,

    briefing: {
      summary: 'All three runways live today - the parallel pair plus 05/23 taking overflow '
        + 'general aviation traffic out of the main sequence. The busiest field on the ladder, '
        + 'worked the way only its manager can.',
      weather: 'Clear. Wind 060 at 12 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09L/27R, 09R/27L and 05/23 all active.',
      staffing: 'Facility Manager working the boards personally - no relief on shift.',
      objectives: [
        'Land every arrival on its assigned runway without a go-around.',
        'Get every departure airborne with safe spacing.',
        'Keep the general aviation traffic on 05/23 out of the parallel pair\'s sequence.'
      ]
    },

    traffic: [
      { callsign: 'CVA600', type: 'B738', flight: 'arrival', spawnAt: 2, finalDistanceNm: 7.5, runway: '09L', gate: 'G1', origin: 'Portwell' },
      { callsign: 'SKN1100', type: 'CRJ7', flight: 'arrival', spawnAt: 6, finalDistanceNm: 7.5, runway: '09R', gate: 'G6', origin: 'Rockhaven' },
      { callsign: 'MMT900', type: 'A320', flight: 'departure', spawnAt: 0, gate: 'G2', destination: 'Ashford' },
      { callsign: 'N512', type: 'C208', flight: 'arrival', spawnAt: 15, finalDistanceNm: 3.5, runway: '05', gate: 'G4', origin: 'Millvale' },
      { callsign: 'CVA601', type: 'E175', flight: 'arrival', spawnAt: 30, finalDistanceNm: 6.0, runway: '09L', gate: 'G3', origin: 'Millvale' },
      { callsign: 'N333', type: 'PC12', flight: 'departure', spawnAt: 45, gate: 'G5', destination: 'Rockhaven' },
      { callsign: 'MMT901', type: 'C208', flight: 'departure', spawnAt: 55, gate: 'G4', destination: 'Millvale' },
      { callsign: 'SKN1101', type: 'A320', flight: 'arrival', spawnAt: 75, finalDistanceNm: 6.5, runway: '09R', gate: 'G6', origin: 'Dellcross' },
      { callsign: 'MMT902', type: 'B738', flight: 'departure', spawnAt: 95, gate: 'G1', destination: 'Ashford' }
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
