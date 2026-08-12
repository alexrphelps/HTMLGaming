(function initAtcSimClock(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const CFG = AtcSim.CONFIG;

  // Fixed-timestep clock. Real elapsed time is scaled and accumulated, then paid out in whole
  // steps of CONFIG.simStepSeconds. Two reasons this matters beyond smoothness:
  //   1. The sim advances by the same amount every step regardless of frame rate, so a run is
  //      reproducible from its seed - the basis of the Phase 7 replay.
  //   2. Time compression becomes a single multiplier rather than something every mover has to
  //      reason about. A shift can run at 8x without any sim code knowing.
  function createClock(options) {
    const settings = options || {};
    const scales = settings.timeScales || CFG.timeScales;
    const step = settings.stepSeconds || CFG.simStepSeconds;

    let scaleIndex = settings.scaleIndex === undefined
      ? CFG.defaultTimeScaleIndex
      : settings.scaleIndex;
    let accumulator = 0;
    let simTime = 0;      // seconds of simulated time since the scenario started
    let paused = false;

    // Runs pending whole steps, calling onStep(stepSeconds) for each. Returns how many ran, so
    // callers can tell a stalled clock from a paused one.
    function advance(realDeltaSeconds, onStep) {
      if (paused) return 0;

      const scaled = realDeltaSeconds * scales[scaleIndex];
      accumulator += scaled;

      let steps = 0;
      while (accumulator >= step && steps < CFG.maxStepsPerFrame) {
        accumulator -= step;
        simTime += step;
        onStep(step);
        steps += 1;
      }

      // A long stall (backgrounded tab, breakpoint) leaves more banked time than we are willing
      // to simulate. Drop it rather than fast-forwarding the field behind the player's back.
      if (accumulator > step * CFG.maxStepsPerFrame) accumulator = 0;

      return steps;
    }

    function setScaleIndex(index) {
      scaleIndex = AtcSim.Geo.clamp(Math.round(index), 0, scales.length - 1);
      return scales[scaleIndex];
    }

    function cycleScale() {
      return setScaleIndex((scaleIndex + 1) % scales.length);
    }

    function reset() {
      accumulator = 0;
      simTime = 0;
      paused = false;
    }

    return {
      advance,
      reset,
      setScaleIndex,
      cycleScale,
      setPaused(value) { paused = !!value; },
      togglePaused() { paused = !paused; return paused; },
      get paused() { return paused; },
      // How far real time has already progressed into the next, not-yet-run step - in [0, 1).
      // The renderer interpolates each aircraft's drawn pose between its previous and current
      // tick using this, so motion is smooth at any frame rate independent of the fixed sim
      // step. Frozen while paused, since `accumulator` is untouched whenever `advance()` returns
      // early. Clamped to 1: when a frame's real delta banks more whole steps than
      // maxStepsPerFrame allows to run, `accumulator` can itself be >= step after advance()
      // returns (the remainder is deliberately carried over to catch up on later frames, not
      // dropped) - without the clamp that leftover produced alpha > 1 and a one-frame render
      // overshoot past the aircraft's actual current tick.
      get alpha() { return Math.min(1, accumulator / step); },
      get simTime() { return simTime; },
      get scale() { return scales[scaleIndex]; },
      get scaleIndex() { return scaleIndex; },
      get scales() { return scales.slice(); }
    };
  }

  // Shifts are briefed and debriefed in wall-clock terms, so sim seconds get displayed as a
  // time of day offset from the scenario's start time.
  function formatClock(simSeconds, startTimeSeconds) {
    const total = Math.max(0, Math.floor((startTimeSeconds || 0) + simSeconds));
    const hours = Math.floor(total / 3600) % 24;
    const minutes = Math.floor(total / 60) % 60;
    const seconds = total % 60;
    return String(hours).padStart(2, '0') + ':' +
      String(minutes).padStart(2, '0') + ':' +
      String(seconds).padStart(2, '0');
  }

  function formatElapsed(simSeconds) {
    const total = Math.max(0, Math.floor(simSeconds));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
  }

  AtcSim.Clock = { create: createClock, formatClock, formatElapsed };
})(typeof window !== 'undefined' ? window : globalThis);
