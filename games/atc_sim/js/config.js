(function initAtcSimConfig(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Every tunable the simulation reads lives here so that later phases can retune pacing,
  // difficulty and comms behaviour without hunting through the sim files. Anything a scenario
  // is allowed to override (see scenarios/schema.js) is overridden on a *copy* of these values,
  // never by mutating this object.
  AtcSim.CONFIG = {
    // ---- Simulation clock -------------------------------------------------------------
    // Fixed timestep. The sim advances in whole steps of this size regardless of frame rate,
    // which is what makes a run reproducible from a seed (needed for the Phase 7 incident
    // replay and for the deterministic tests).
    simStepSeconds: 1 / 30,
    // Ceiling on catch-up steps per frame. Without it, a backgrounded tab returns and tries to
    // simulate the whole gap in one frame, which locks the page.
    maxStepsPerFrame: 15,
    timeScales: [1, 2, 4, 8],
    defaultTimeScaleIndex: 1,

    // ---- Comms / instruction pipeline -------------------------------------------------
    // Phase 1 runs the full issue -> readback -> acknowledge -> execute pipeline, but with a
    // zero error rate and automatic acknowledgement, so instructions *look* immediate while the
    // machinery the Academy needs (Phase 2) is already in place and already under test.
    comms: {
      transmitDelaySeconds: 1.1,   // controller transmission -> pilot readback
      readbackErrorRate: 0,        // Phase 2 raises this to introduce wrong read-backs
      autoAcknowledge: true,       // Phase 2 sets false and hands review to the player
      logLimit: 80
    },

    // ---- Ground movement --------------------------------------------------------------
    ground: {
      taxiSpeedKt: 18,
      rampSpeedKt: 8,
      pushbackSpeedKt: 4,
      turnRateDegPerSec: 25,
      // How close to a route node counts as "arrived". Generous enough that a fast timescale
      // cannot step straight past a node between ticks.
      captureRadiusFt: 90,
      accelKtPerSec: 4,
      // How long an arrival sits at its gate, visibly "at the gate" on the strip board, before
      // it is considered done and removed - long enough to actually be seen, short enough not to
      // clutter a finished shift.
      gateDwellSeconds: 15
    },

    // ---- Flight model -----------------------------------------------------------------
    air: {
      turnRateDegPerSec: 3,        // standard rate turn
      climbRateFtPerMin: 1800,
      descentRateFtPerMin: 1200,
      accelKtPerSec: 2.5,
      waypointCaptureFt: 900,
      // Takeoff
      rotateSpeedKt: 130,
      takeoffAccelKtPerSec: 6,
      initialClimbAltitudeFt: 3000,
      // Landing
      approachSpeedKt: 130,
      touchdownAimFt: 900,         // aim point past the threshold
      glideslopeDegrees: 3,
      rolloutDecelKtPerSec: 5,
      // If an arrival gets this close to the threshold without a landing clearance it goes
      // around. A visible, understandable consequence rather than a failure state (doc S9).
      goAroundGateFt: 3200,
      // Low for a real traffic pattern, but it keeps a go-around inside the tower's view and on
      // a profile it can actually descend from when it rejoins final.
      patternAltitudeFt: 1000,
      // Range from the field at which a departure leaves the tower's area outright, whether or
      // not it was ever told to contact departure control.
      handoffRangeFt: 26000,
      // Range at which the `handoff` instruction becomes available - comfortably inside
      // handoffRangeFt, so there is a real window to issue it before the outer bound retires
      // the aircraft anyway.
      handoffCallRangeFt: 18000
    },

    // ---- Tower view ---------------------------------------------------------------------
    // World units are feet, x east / y north, origin at the airport reference point. The view
    // is centred west of the field so that an aircraft on final is on screen for its whole
    // approach without needing pan or zoom in Phase 1.
    view: {
      centerX: -5000,
      centerY: 0,
      widthFt: 30000,
      labelOffsetPx: 14
    },

    colors: {
      ground: '#0e151d',
      pavement: '#2b3543',
      pavementEdge: '#48566a',
      runway: '#1d242e',
      runwayEdge: '#8a97a8',
      centerline: '#d8dee7',
      holdShort: '#f0b429',
      gate: '#3a4657',
      aircraftGround: '#7fd4a8',
      aircraftAir: '#8fd0ff',
      aircraftSelected: '#ffc857',
      trail: 'rgba(143, 208, 255, 0.28)',
      label: '#d6e2f0',
      labelSelected: '#ffc857'
    },

    storageKey: 'atc_sim:save:v1',
    saveVersion: 1,
    // Guided Tutorial Mode: has-been-seen flag, so a returning player is not walked through it
    // twice unless they ask to replay it.
    tutorialKey: 'atc_sim:tutorial:v1'
  };
})(typeof window !== 'undefined' ? window : globalThis);
