(function initAtcSimTutorial(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const STEPS = AtcSim.TutorialSteps.STEPS;

  // The guided-tour engine: a spotlight overlay plus a callout, stepping through
  // tutorial/steps.js. Nothing here knows what any individual step teaches - that is entirely
  // steps.js's job, which is what lets the script grow (or be swapped for a discipline-specific
  // one, later) without touching this file.
  //
  // Two things make this more than a slideshow:
  //   1. Some steps only advance once the player performs the real action (steps.js's `waitFor`),
  //      driven by the small event emitter game.js exposes for exactly this purpose.
  //   2. The sim clock is paused for the whole walkthrough (see STEP_HOOKS below), so a slow
  //      reader never finds the aircraft has moved past the point a step describes.
  //
  // DOM listeners for the overlay's own buttons (Next/Skip) and the app bar's "Tutorial" button
  // live in input.js, alongside every other listener in the game - this file only exposes the
  // actions (`start`, `skip`, `advance`, `reposition`) for them to call.

  const memory = {};

  function readFlag(storageRoot, key) {
    try {
      const store = storageRoot.localStorage;
      if (!store) return memory[key] === '1';
      const value = store.getItem(key);
      return (value === null || value === undefined ? memory[key] : value) === '1';
    } catch (error) {
      return memory[key] === '1';
    }
  }

  function writeFlag(storageRoot, key) {
    memory[key] = '1';
    try {
      if (storageRoot.localStorage) storageRoot.localStorage.setItem(key, '1');
    } catch (error) {
      // Memory copy already holds it; nothing else to do.
    }
  }

  // Fast-forwards the world synchronously, bypassing the clock, so the traffic that would
  // normally spawn over the shift's first few seconds already exists the instant the play screen
  // appears. Uses the same fixed-timestep loop the deterministic sim is built around (world.js) -
  // it is just being paid out all at once instead of one frame at a time. Mirrors the `run()`
  // helper the headless tests use, deliberately: same stepping, same guarantees.
  function fastForward(game, seconds) {
    const step = game.world.config.simStepSeconds;
    const steps = Math.round(seconds / step);
    for (let i = 0; i < steps; i += 1) {
      game.world.step(step);
      game.pipeline.step();
    }
  }

  // Side effects tied to specific step ids rather than to their position in the array, so
  // reordering or inserting steps in steps.js cannot silently detach them.
  const STEP_HOOKS = {
    // The first play-screen step: get the scripted traffic on frequency, then freeze the shift
    // so nothing moves out from under a step's description while the player reads it.
    scope(game) {
      fastForward(game, 3);
      game.clock.setPaused(true);
      game.hud.update();
    },
    // Manufactures a genuinely wrong read-back to teach the accept/challenge mechanic (design
    // doc S4 Stage B), rather than leaving it to tower_intro's own (Phase 1 baseline, zero) error
    // rate - the walkthrough has to show this every time, not depend on a scenario config that
    // stays off by default. Both knobs are forced only for this one instruction - autoAcknowledge
    // has to go with readbackErrorRate, or the corrupted read-back would execute itself before
    // the player ever sees it - and both are restored immediately after.
    'readback-review'(game) {
      const aircraft = game.world.find('RDG412');
      if (!aircraft) return;
      const comms = game.world.config.comms;
      const previous = { readbackErrorRate: comms.readbackErrorRate, autoAcknowledge: comms.autoAcknowledge };
      comms.readbackErrorRate = 1;
      comms.autoAcknowledge = false;
      game.issue({
        aircraft,
        instruction: AtcSim.Vocabulary.get('taxi'),
        args: { runway: game.world.activeRunway },
        source: 'tutorial'
      });
      fastForward(game, comms.transmitDelaySeconds + 0.2);
      comms.readbackErrorRate = previous.readbackErrorRate;
      comms.autoAcknowledge = previous.autoAcknowledge;
      game.hud.update();
    },
    // The last step: hand the shift back.
    wrapup(game) {
      game.clock.setPaused(false);
    }
  };

  const PAD = 8;

  function createTutorial(doc, game) {
    const key = (AtcSim.CONFIG && AtcSim.CONFIG.tutorialKey) || 'atc_sim:tutorial:v1';

    const elements = {
      overlay: doc.getElementById('tutorial-overlay'),
      masks: {
        top: doc.querySelector('[data-tutorial-part="top"]'),
        bottom: doc.querySelector('[data-tutorial-part="bottom"]'),
        left: doc.querySelector('[data-tutorial-part="left"]'),
        right: doc.querySelector('[data-tutorial-part="right"]')
      },
      ring: doc.getElementById('tutorial-ring'),
      callout: doc.getElementById('tutorial-callout'),
      stepCount: doc.getElementById('tutorial-step-count'),
      title: doc.getElementById('tutorial-title'),
      body: doc.getElementById('tutorial-body'),
      hint: doc.getElementById('tutorial-hint'),
      nextBtn: doc.getElementById('tutorial-next-btn')
    };

    let active = false;
    let index = -1;

    // ---- Target resolution ------------------------------------------------------------------

    // Existence-based, not geometry-based: a step's precise target (a specific flight strip, a
    // specific command button) may not have rendered yet, in which case this falls back to the
    // container that will always be there. A step with no target at all gets a centered card.
    function resolveTarget(step) {
      if (!step.target) return null;
      const refined = step.refine ? doc.querySelector(step.refine) : null;
      return refined || doc.querySelector(step.target);
    }

    // ---- Positioning --------------------------------------------------------------------------

    function positionCallout(rect, viewportWidth, viewportHeight) {
      if (!elements.callout) return;
      const calloutWidth = elements.callout.offsetWidth || 320;
      const calloutHeight = elements.callout.offsetHeight || 160;

      let top = rect.bottom + PAD * 2;
      if (top + calloutHeight > viewportHeight) {
        top = Math.max(PAD, rect.top - PAD * 2 - calloutHeight);
      }
      const left = Math.max(PAD, Math.min(rect.left, viewportWidth - calloutWidth - PAD));

      elements.callout.style.top = top + 'px';
      elements.callout.style.left = left + 'px';
    }

    function positionSpotlight(target) {
      if (!elements.overlay) return;
      const centered = !target;
      elements.overlay.classList.toggle('is-centered', centered);

      if (centered) {
        // Clear any inline placement left over from a previous, targeted step so the centered
        // CSS rule (which an inline style would otherwise outrank) takes over cleanly.
        if (elements.callout) {
          elements.callout.style.top = '';
          elements.callout.style.left = '';
        }
        return;
      }

      const rect = target.getBoundingClientRect();
      const viewportWidth = root.innerWidth || 0;
      const viewportHeight = root.innerHeight || 0;

      const top = Math.max(0, rect.top - PAD);
      const left = Math.max(0, rect.left - PAD);
      const right = Math.min(viewportWidth, rect.right + PAD);
      const bottom = Math.min(viewportHeight, rect.bottom + PAD);

      if (elements.masks.top) {
        Object.assign(elements.masks.top.style, { top: '0px', left: '0px', width: '100%', height: top + 'px' });
      }
      if (elements.masks.bottom) {
        Object.assign(elements.masks.bottom.style, {
          top: bottom + 'px', left: '0px', width: '100%', height: Math.max(0, viewportHeight - bottom) + 'px'
        });
      }
      if (elements.masks.left) {
        Object.assign(elements.masks.left.style, {
          top: top + 'px', left: '0px', width: left + 'px', height: Math.max(0, bottom - top) + 'px'
        });
      }
      if (elements.masks.right) {
        Object.assign(elements.masks.right.style, {
          top: top + 'px', left: right + 'px',
          width: Math.max(0, viewportWidth - right) + 'px', height: Math.max(0, bottom - top) + 'px'
        });
      }
      if (elements.ring) {
        Object.assign(elements.ring.style, {
          top: top + 'px', left: left + 'px',
          width: Math.max(0, right - left) + 'px', height: Math.max(0, bottom - top) + 'px'
        });
      }

      positionCallout(rect, viewportWidth, viewportHeight);
    }

    function updatePosition() {
      const step = STEPS[index];
      if (!step) return;
      positionSpotlight(resolveTarget(step));
    }

    // ---- Rendering --------------------------------------------------------------------------

    function renderText(step) {
      if (elements.stepCount) elements.stepCount.textContent = (index + 1) + ' of ' + STEPS.length;
      if (elements.title) elements.title.textContent = step.title;
      if (elements.body) elements.body.textContent = step.body;
      if (elements.hint) {
        elements.hint.textContent = step.waitFor ? 'This step advances once you try it.' : '';
      }
      if (elements.nextBtn) {
        elements.nextBtn.hidden = !!step.waitFor;
        elements.nextBtn.textContent = index === STEPS.length - 1 ? 'Finish' : 'Next';
      }
    }

    // Runs a step's one-time side effect (if any), then its text and position. Only called when
    // *entering* a step - `reposition()` below re-runs the positioning alone, so a window resize
    // can never re-trigger a step's hook (which, for the fast-forward, must run exactly once).
    function enterStep() {
      const step = STEPS[index];
      if (!elements.overlay || !step) return;
      const hook = STEP_HOOKS[step.id];
      if (hook) hook(game);
      renderText(step);
      updatePosition();
    }

    // A step whose required screen does not match where the player currently is is skipped
    // rather than shown. In the normal, linear playthrough this never fires - each waitFor gates
    // on the event that produces the next screen. It matters when the tutorial is replayed from
    // the app bar mid-shift: the briefing-screen steps are no longer reachable, so play resumes
    // from the first step that is.
    function advanceToShowable() {
      while (index < STEPS.length && STEPS[index].screen && STEPS[index].screen !== game.screen) {
        index += 1;
      }
    }

    function goTo(nextIndex) {
      index = nextIndex;
      advanceToShowable();
      if (index >= STEPS.length) {
        finish(true);
        return;
      }
      enterStep();
    }

    // ---- Lifecycle --------------------------------------------------------------------------

    function finish(markComplete) {
      active = false;
      if (elements.overlay) elements.overlay.hidden = true;
      game.clock.setPaused(false);
      if (markComplete) writeFlag(root, key);
    }

    function start() {
      if (active || !elements.overlay) return;
      active = true;
      elements.overlay.hidden = false;
      goTo(0);
    }

    function skip() {
      if (!active) return;
      finish(true);
    }

    // Unconditional: only called once a step's own gate (none, or a matching event) has already
    // been satisfied.
    function forceAdvance() {
      if (!active) return;
      goTo(index + 1);
    }

    // What the Next button calls. The button is hidden for a step with a `waitFor`, but the rule
    // lives here too rather than relying solely on that - a step that requires the real action
    // cannot be talked past by clicking through.
    function advance() {
      if (!active) return;
      const step = STEPS[index];
      if (step && step.waitFor) return;
      forceAdvance();
    }

    function reposition() {
      if (!active) return;
      updatePosition();
    }

    function hasCompleted() {
      return readFlag(root, key);
    }

    // ---- Event wiring -------------------------------------------------------------------------

    function handleEvent(eventName, payload) {
      if (!active) return;
      const step = STEPS[index];
      if (!step || !step.waitFor || step.waitFor.event !== eventName) return;
      if (step.waitFor.match && !step.waitFor.match(payload, game)) return;
      // The clock is paused for the whole walkthrough (see the 'scope' hook), which also
      // freezes the read-back pipeline - it is driven by world.simTime, same as everything else.
      // Left alone, a guided instruction would sit in "transmitting" forever, since nothing
      // would ever call pipeline.step() again to notice the read-back is due. Paying out the
      // transmit delay right here, the instant the player performs the guided action, is also
      // the better experience anyway - no reason to make a scripted demo wait out a real 1.1s.
      if (eventName === 'issue') {
        fastForward(game, game.world.config.comms.transmitDelaySeconds + 0.2);
        // Stage A only asks the player to say the instruction, not yet to review the read-back -
        // that mechanic gets its own dedicated step (readback-review) later in the script. Auto-
        // resolve whatever this step's scripted action leaves pending so the walkthrough still
        // shows the instruction actually taking effect, the way it did before read-back errors
        // existed.
        const transmission = payload && payload.result && payload.result.transmission;
        if (transmission && game.pipeline.pending().indexOf(transmission) !== -1) {
          game.pipeline.accept(transmission.id);
        }
      }
      forceAdvance();
    }

    const unsubscribers = ['select', 'issue', 'showScreen', 'beginShift', 'expand', 'reviewReadback']
      .map(eventName => (game.on ? game.on(eventName, payload => handleEvent(eventName, payload)) : null))
      .filter(Boolean);

    function dispose() {
      unsubscribers.forEach(off => off());
      // A tutorial disposed mid-walkthrough (e.g. sandbox relaunch while the overlay is open)
      // must hide its own overlay - the caller is about to boot a fresh game with a fresh
      // tutorial instance that has no way to reach or dismiss this one's DOM state. Without this,
      // the spotlight overlay is left visible over the new game with nothing left able to close it.
      if (active) finish(false);
    }

    return {
      start,
      skip,
      advance,
      reposition,
      hasCompleted,
      dispose,
      get active() { return active; },
      get index() { return index; }
    };
  }

  AtcSim.Tutorial = { create: createTutorial, STEP_HOOKS, fastForward };
})(typeof window !== 'undefined' ? window : globalThis);
