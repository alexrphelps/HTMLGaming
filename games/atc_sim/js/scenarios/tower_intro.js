(function initAtcSimTowerIntro(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Phase 1's proving scene: the smallest piece of traffic that exercises the whole loop.
  //
  // Two departures at the gates and one arrival on short final. Working it end to end touches
  // every system in the build - ground routing, the runway state machine, the flight model, the
  // read-back pipeline and the renderer - which is the point of a Phase 1 scene.
  //
  // It is expressed as scenario data rather than as code so that it loads through exactly the
  // same path an Academy lesson (Phase 2) or a player-authored scenario (Phase 8) will.
  AtcSim.Scenarios.register({
    id: 'tower_intro',
    title: 'Ridgeport Tower — Familiarisation',
    discipline: 'tower',
    tier: 'academy',
    airport: 'RDG',
    activeRunway: '09',
    wind: { directionDeg: 90, speedKt: 8 },
    seed: 'ridgeport-intro-1',
    startTimeSeconds: 9 * 3600 + 12 * 60,
    durationSeconds: 0,

    briefing: {
      summary: 'Light morning traffic at Ridgeport Regional. Two departures at the gates and '
        + 'one arrival inbound on final for runway 09.',
      weather: 'Clear. Wind 090 at 8 knots. Visibility 10 miles.',
      equipment: 'All systems normal. Runway 09/27 available, no closures.',
      staffing: 'Ground, Local and Flight Data combined at one position — you are working all '
        + 'three, which is normal for traffic this light.',
      objectives: [
        'Land Cascade 51 on runway 09 and taxi it to a gate.',
        'Get both departures airborne off runway 09.',
        'Keep the runway clear of anything that has not been cleared onto it.'
      ]
    },

    traffic: [
      {
        callsign: 'CVA51',
        type: 'C208',
        flight: 'arrival',
        spawnAt: 2,
        finalDistanceNm: 2.6,
        runway: '09',
        gate: 'G1',
        origin: 'Millvale'
      },
      {
        callsign: 'RDG412',
        type: 'E175',
        flight: 'departure',
        spawnAt: 0,
        gate: 'G2',
        destination: 'Ashford'
      },
      {
        callsign: 'SKN206',
        type: 'CRJ7',
        flight: 'departure',
        spawnAt: 25,
        gate: 'G3',
        destination: 'Rockhaven'
      }
    ],

    // Phase 6's first Section 8 complication: a genuine crosswind (see config.js's
    // crosswindPenaltyThresholdKt), introduced in isolation per the design doc's own rule. Fires
    // once all three of this scenario's aircraft are already on frequency (the last, SKN206,
    // spawns at t=25) but with real traffic still in play. 150@18 against runway 09 (heading 090)
    // gives an ~15.6kt crosswind component (over the 12kt threshold) while staying a headwind,
    // not a tailwind, so the effect stays isolated and unambiguous.
    injects: [
      { id: 'crosswind-1', at: 60, type: 'windChange', payload: { directionDeg: 150, speedKt: 18 } }
    ],

    // Read-back errors are a per-scenario knob (see config.js's comms section) rather than one
    // baked into this scenario's own data - tower_intro is still the plain fixture every headless
    // test builds a session from via createSession(), and those tests assume the Phase 1 baseline
    // (zero error rate, auto-acknowledge) unless they explicitly opt into read-back errors via a
    // config override, the way AtcSim.commands.test.js's erroringSession() does. A future Academy
    // scenario can set its own `config.comms` block the same way once one exists.

    // Filled in for Phase 3: end-of-shift debrief scoring.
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
