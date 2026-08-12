(function initAtcSimGame(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const EventLog = AtcSim.EventLog;

  // Orchestration: owns the clock, the world, the pipeline, the view and the UI, and wires them
  // together. It is the only file that knows about all of them.
  //
  // Deliberately thin. Anything that is a rule about how aircraft move belongs in sim/, anything
  // about what may be said belongs in commands/, anything about pixels belongs in render/. That
  // separation is what should let a later phase be picked up without reading this file.

  function createGame(doc, options) {
    const settings = options || {};

    // ---- Scenario ------------------------------------------------------------------------

    const scenarioId = settings.scenarioId || 'tower_intro';
    const scenario = AtcSim.Scenarios.get(scenarioId);
    if (!scenario) {
      console.error('❌ ATC Sim: unknown scenario "' + scenarioId + '"');
    }

    // ---- Core systems ----------------------------------------------------------------------

    const clock = AtcSim.Clock.create({});
    let onLogEntry = null;
    // Unbounded (limit: 0) deliberately: scoring/evaluation.js counts events over the *whole*
    // shift to compute the debrief, so trimming here would silently under-count a long shift's
    // metrics. The HUD comms panel only ever renders the tail (hud.js's VISIBLE_KINDS/appendLogEntry),
    // so the unbounded array's cost is one shift's worth of small plain-data entries, discarded on
    // the next boot() - not the same growth pattern as commands/pipeline.js's transmissions array,
    // which lives for a whole shift AND is linearly scanned by id on every accept()/challenge().
    const eventLog = EventLog.create({
      limit: 0,
      clock,
      onEntry(entry) { if (onLogEntry) onLogEntry(entry); }
    });

    const world = AtcSim.World.create({ scenario, eventLog, seed: scenario && scenario.seed });

    // Loaded before the pipeline so the player's current career tier can be threaded straight
    // into it (the Developmental "trainer" hint in commands/pipeline.js reads it from there).
    const career = AtcSim.Career.load(root);
    const pipeline = AtcSim.Pipeline.create(world, { careerTier: career.tier });

    const canvas = doc.getElementById('scope-canvas');
    const view = canvas ? AtcSim.TowerView.create(canvas, world) : null;

    const game = {
      doc,
      scenario,
      clock,
      world,
      pipeline,
      eventLog,
      view,
      canvas,
      career,
      careerNarrative: null,
      selectedId: null,
      running: false,
      screen: 'briefing',
      // Set once by checkShiftComplete() below - true once there is genuinely nothing left to
      // do this shift (see the function for what that means).
      shiftComplete: false
    };

    // ---- Events ------------------------------------------------------------------------------

    // A minimal emitter so other systems can react to what happens in a shift without game.js
    // knowing they exist. Built for the tutorial (Guided Tutorial Mode) - it subscribes to
    // 'select'/'issue'/'showScreen'/'beginShift' to know when the player has actually performed a
    // guided action - but nothing here is tutorial-specific.
    const listeners = {};

    game.on = function on(event, handler) {
      (listeners[event] = listeners[event] || []).push(handler);
      return function off() {
        const list = listeners[event];
        if (!list) return;
        const index = list.indexOf(handler);
        if (index !== -1) list.splice(index, 1);
      };
    };

    function emit(event, payload) {
      (listeners[event] || []).slice().forEach(handler => {
        try {
          handler(payload);
        } catch (error) {
          console.error('❌ ATC Sim: listener for "' + event + '" failed', error);
        }
      });
    }
    game.emit = emit;

    game.hud = AtcSim.Hud.create(doc, game);
    game.commandBar = AtcSim.CommandBar.create(doc, game);
    game.debrief = AtcSim.Debrief.create(doc, game);
    game.incidentReview = AtcSim.IncidentReview.create(doc, game);
    game.jobBoard = AtcSim.JobBoard.create(doc, game);
    onLogEntry = entry => game.hud.appendLogEntry(entry);
    if (view) game.hud.renderZoom(view.state.zoom);

    // ---- Selection ---------------------------------------------------------------------------

    game.selected = function selected() {
      if (!game.selectedId) return null;
      return world.aircraft.find(item => item.id === game.selectedId) || null;
    };

    game.select = function select(aircraftOrId) {
      const id = aircraftOrId && aircraftOrId.id ? aircraftOrId.id : aircraftOrId;
      game.selectedId = id || null;
      game.commandBar.collapse();
      game.commandBar.render(true);
      game.hud.renderSelected();
      game.hud.renderStrips();
      const selected = game.selected();
      emit('select', selected);
      return selected;
    };

    game.selectByCallsign = function selectByCallsign(callsign) {
      const aircraft = world.find(callsign);
      return aircraft ? game.select(aircraft) : null;
    };

    // Tab through the aircraft that currently need attention first - the same order the strip
    // board uses, so the keyboard and the eye agree.
    game.cycleSelection = function cycleSelection(step) {
      if (world.aircraft.length === 0) return null;
      const ids = world.aircraft.map(item => item.id);
      const current = ids.indexOf(game.selectedId);
      const next = (current + (step || 1) + ids.length) % ids.length;
      return game.select(ids[current === -1 ? 0 : next]);
    };

    // Click-to-select. Coordinates are relative to the canvas element.
    game.selectAtCanvasPoint = function selectAtCanvasPoint(canvasX, canvasY) {
      if (!view) return null;
      const point = view.toWorld(canvasX, canvasY);
      const hit = world.findNear(point.x, point.y, view.pickRadiusFt());
      return hit ? game.select(hit) : game.select(null);
    };

    // ---- Issuing instructions ---------------------------------------------------------------

    game.issue = function issue(request) {
      const result = pipeline.issue(request);
      if (!result.ok) game.hud.toast(result.error, 'error');
      emit('issue', { request, result });
      return result;
    };

    game.issueTyped = function issueTyped(text) {
      const parsed = AtcSim.Parser.parse(text, world, game.selected());
      if (!parsed.ok) {
        game.hud.toast(parsed.error, 'error');
        return parsed;
      }
      // Typing a callsign is also a way of selecting that aircraft.
      if (parsed.aircraft.id !== game.selectedId) game.select(parsed.aircraft);
      return game.issue({
        aircraft: parsed.aircraft,
        instruction: parsed.instruction,
        args: parsed.args,
        source: 'typed'
      });
    };

    // ---- Read-back review ---------------------------------------------------------------

    // The Academy's central mechanic (design doc S4, Stage B): review a pending read-back and
    // either accept it (right or wrong) or challenge it (only correct when it really was wrong).
    game.reviewReadback = function reviewReadback(transmissionId, action) {
      const result = action === 'accept'
        ? pipeline.accept(transmissionId)
        : pipeline.challenge(transmissionId);
      if (!result.ok) {
        game.hud.toast(result.error, 'error');
      } else {
        game.hud.toast(
          action === 'accept' ? 'Read-back accepted.' : 'Corrected — re-issuing.',
          action === 'accept' ? undefined : 'ok'
        );
      }
      game.hud.renderReadbacks();
      emit('reviewReadback', { transmissionId, action, result });
      return result;
    };

    // ---- Screens ------------------------------------------------------------------------------

    game.showScreen = function showScreen(name) {
      game.screen = name;
      const screens = doc.querySelectorAll('.screen');
      Array.prototype.forEach.call(screens, section => {
        section.classList.toggle('visible', section.getAttribute('data-screen') === name);
      });
      if (name === 'play' && view) view.resize();
      emit('showScreen', name);
    };

    game.renderBriefing = function renderBriefing() {
      if (!scenario) return;
      const terminated = !!game.career.terminated;
      const map = {
        'briefing-title': scenario.title,
        'briefing-summary': terminated
          ? 'Your career here is over. Start a new one from the debrief screen.'
          : scenario.briefing.summary,
        'briefing-weather': scenario.briefing.weather,
        'briefing-equipment': scenario.briefing.equipment,
        'briefing-staffing': scenario.briefing.staffing,
        'briefing-career-tier': AtcSim.Career.tierLabel(game.career.tier) + ' · '
          + AtcSim.Airports.get(game.career.airport).meta.displayName + ' · Shift ' + (game.career.shiftsFlown + 1)
      };
      Object.keys(map).forEach(id => {
        const element = doc.getElementById(id);
        if (element) element.textContent = map[id];
      });
      game.hud.renderObjectives();

      // The app bar's facility name is chrome, not per-scenario briefing text - it tracks the
      // career's current posting so it stays correct even on screens other than the briefing.
      const facilityLabel = doc.getElementById('app-facility');
      if (facilityLabel) {
        facilityLabel.textContent = AtcSim.Airports.get(game.career.airport).meta.displayName + ' · Tower';
      }

      // Persistent state, distinct from careerNarrative's one-shot promoted/retraining/terminated
      // transition text (which stays on the debrief screen where it already fires) - this is
      // "what is true about the career right now" rather than "what just happened".
      const statusNote = doc.getElementById('briefing-status-note');
      if (statusNote) {
        if (game.career.retraining) {
          statusNote.textContent = 'Additional training assigned this shift.';
        } else if (game.career.careerAtCap) {
          statusNote.textContent = 'Senior rotation — '
            + AtcSim.Airports.get(game.career.airport).meta.displayName + '’s toughest traffic, day in, day out.';
        } else {
          statusNote.textContent = '';
        }
      }

      const startShiftBtn = doc.getElementById('start-shift-btn');
      if (startShiftBtn) startShiftBtn.hidden = terminated;

      // Applying elsewhere makes no sense once a career is over, or while in the middle of a
      // sandbox session (sandbox is not a real posting - see js/scenarios/sandbox.js).
      const jobsBtn = doc.getElementById('jobs-btn');
      if (jobsBtn) jobsBtn.hidden = terminated || scenario.id === 'sandbox';

      const exitSandboxBtn = doc.getElementById('exit-sandbox-btn');
      if (exitSandboxBtn) exitSandboxBtn.hidden = scenario.id !== 'sandbox';
    };

    // ---- Loop ---------------------------------------------------------------------------------

    let frameHandle = null;
    let lastTimestamp = 0;
    let hudTimer = 0;
    // Tracks world.incidents.length so a fresh loss of separation gets exactly one toast - the
    // only "visual cue beyond log color" this build adds (design doc S9 also asks for audio,
    // which no part of this game has any infrastructure for).
    let lastIncidentCount = 0;

    // A scenario's durationSeconds (scenarios/schema.js) means one of two things: a fixed
    // time-boxed shift (> 0), or - for tower_intro, and any scenario like it - "run until the
    // traffic is done" (0). pending.length === 0 is what makes the second case safe to check:
    // the pending queue only empties once every scheduled aircraft has actually spawned, so this
    // can never fire before a shift has properly started.
    function checkShiftComplete() {
      if (game.shiftComplete || !scenario) return;
      const duration = scenario.durationSeconds;
      const timeBoxDone = duration > 0 && world.simTime >= duration;
      const trafficDone = !(duration > 0) && world.aircraft.length === 0 && world.pending.length === 0;
      if (!timeBoxDone && !trafficDone) return;

      game.shiftComplete = true;
      const reason = timeBoxDone ? 'duration' : 'trafficExhausted';
      eventLog.push(EventLog.KIND.SCENARIO, 'Shift complete — no more traffic on frequency.', {
        scenario: scenario.id, reason
      });

      // A scenario with no evaluation (Phase 1's baseline - see scenarios/schema.js) just gets
      // the toast it always got. One that opts in gets scored and taken to the debrief screen.
      let report = null;
      if (scenario.evaluation && scenario.evaluation.enabled) {
        report = AtcSim.Evaluation.computeShiftReport(eventLog, scenario, world);
        game.debriefReport = report;

        const outcome = AtcSim.Career.recordShift(game.career, report, scenario, world);
        game.career = AtcSim.ShiftPlan.applyAfterShift(outcome.record, scenario, report.outcome);
        game.careerNarrative = outcome.narrative;
        AtcSim.Career.save(root, game.career);
      }
      emit('shiftComplete', { reason, report });

      if (report) {
        game.debrief.render(report);
        game.showScreen('debrief');
      } else {
        game.hud.toast('Shift complete', 'ok');
      }
    }

    function step(stepSeconds) {
      world.step(stepSeconds);
      pipeline.step();

      if (world.incidents.length > lastIncidentCount) {
        const incident = world.incidents[world.incidents.length - 1];
        game.hud.toast('Loss of separation — ' + incident.pair.join(' / '), 'error');
        lastIncidentCount = world.incidents.length;
      }

      // An aircraft can be removed mid-shift (handed off, or done at the gate); do not leave the
      // command bar pointed at something that no longer exists.
      if (game.selectedId && !game.selected()) game.select(null);

      checkShiftComplete();
    }
    // Exposed so tests can drive a tick (including checkShiftComplete) directly rather than
    // through the rAF loop, the same way tutorial.js's fastForward drives world/pipeline.
    game.step = step;

    function frame(timestamp) {
      if (!game.running) return;

      const delta = lastTimestamp === 0 ? 0 : Math.min(0.25, (timestamp - lastTimestamp) / 1000);
      lastTimestamp = timestamp;

      clock.advance(delta, step);
      if (view) view.render(game.selectedId, clock.alpha);

      // The panels are text; refreshing them every frame is wasted work and makes the buttons
      // feel unstable under the cursor. Five times a second is plenty.
      hudTimer += delta;
      if (hudTimer >= 0.2) {
        hudTimer = 0;
        game.hud.update();
        game.commandBar.render(false);
      }

      frameHandle = root.requestAnimationFrame(frame);
    }

    game.start = function start() {
      if (game.running) return;
      game.running = true;
      lastTimestamp = 0;
      frameHandle = root.requestAnimationFrame(frame);
    };

    game.stop = function stop() {
      game.running = false;
      if (frameHandle !== null) root.cancelAnimationFrame(frameHandle);
      frameHandle = null;
      // boot.js creates a fresh TowerView (and its own ResizeObserver) against the same canvas
      // on every reboot; without disposing the old one here, each reboot leaked one observer
      // permanently retaining the previous game's closed-over view/state.
      if (view) view.dispose();
      // Same reboot leak, for the HUD's pending toast setTimeout.
      if (game.hud) game.hud.dispose();
    };

    game.beginShift = function beginShift() {
      game.showScreen('play');
      game.hud.clearLog();
      eventLog.push(EventLog.KIND.SCENARIO, 'Position relieved — you have the tower.', {
        scenario: scenario ? scenario.id : null
      });
      game.hud.update();
      game.commandBar.render(true);
      game.start();
      emit('beginShift');
    };

    game.resize = function resize() {
      if (view) view.resize();
    };

    game.togglePause = function togglePause() {
      const paused = clock.togglePaused();
      game.hud.renderClock();
      game.hud.toast(paused ? 'Simulation paused' : 'Simulation running');
      return paused;
    };

    game.cycleSpeed = function cycleSpeed() {
      const scale = clock.cycleScale();
      game.hud.renderClock();
      game.hud.toast(scale + '× time compression');
      return scale;
    };

    // ---- Scope zoom -----------------------------------------------------------------------

    function renderZoom() {
      if (view) game.hud.renderZoom(view.state.zoom);
    }

    game.zoomIn = function zoomInAction() {
      if (!view) return null;
      const zoom = view.zoomIn();
      renderZoom();
      return zoom;
    };

    game.zoomOut = function zoomOutAction() {
      if (!view) return null;
      const zoom = view.zoomOut();
      renderZoom();
      return zoom;
    };

    game.resetZoom = function resetZoomAction() {
      if (!view) return null;
      const zoom = view.resetZoom();
      renderZoom();
      return zoom;
    };

    return game;
  }

  AtcSim.createGame = createGame;
})(typeof window !== 'undefined' ? window : globalThis);
