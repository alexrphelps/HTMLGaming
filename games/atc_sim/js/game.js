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
    const eventLog = EventLog.create({
      limit: 0,
      clock,
      onEntry(entry) { if (onLogEntry) onLogEntry(entry); }
    });

    const world = AtcSim.World.create({ scenario, eventLog, seed: scenario && scenario.seed });
    const pipeline = AtcSim.Pipeline.create(world, {});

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
      selectedId: null,
      running: false,
      screen: 'briefing'
    };

    game.hud = AtcSim.Hud.create(doc, game);
    game.commandBar = AtcSim.CommandBar.create(doc, game);
    onLogEntry = entry => game.hud.appendLogEntry(entry);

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
      return game.selected();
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

    // ---- Screens ------------------------------------------------------------------------------

    game.showScreen = function showScreen(name) {
      game.screen = name;
      const screens = doc.querySelectorAll('.screen');
      Array.prototype.forEach.call(screens, section => {
        section.classList.toggle('visible', section.getAttribute('data-screen') === name);
      });
      if (name === 'play' && view) view.resize();
    };

    game.renderBriefing = function renderBriefing() {
      if (!scenario) return;
      const map = {
        'briefing-title': scenario.title,
        'briefing-summary': scenario.briefing.summary,
        'briefing-weather': scenario.briefing.weather,
        'briefing-equipment': scenario.briefing.equipment,
        'briefing-staffing': scenario.briefing.staffing
      };
      Object.keys(map).forEach(id => {
        const element = doc.getElementById(id);
        if (element) element.textContent = map[id];
      });
      game.hud.renderObjectives();
    };

    // ---- Loop ---------------------------------------------------------------------------------

    let frameHandle = null;
    let lastTimestamp = 0;
    let hudTimer = 0;

    function step(stepSeconds) {
      world.step(stepSeconds);
      pipeline.step();

      // An aircraft can be removed mid-shift (handed off, or done at the gate); do not leave the
      // command bar pointed at something that no longer exists.
      if (game.selectedId && !game.selected()) game.select(null);
    }

    function frame(timestamp) {
      if (!game.running) return;

      const delta = lastTimestamp === 0 ? 0 : Math.min(0.25, (timestamp - lastTimestamp) / 1000);
      lastTimestamp = timestamp;

      clock.advance(delta, step);
      if (view) view.render(game.selectedId);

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

    return game;
  }

  AtcSim.createGame = createGame;
})(typeof window !== 'undefined' ? window : globalThis);
