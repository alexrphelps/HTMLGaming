(function initAtcSimBoot(root) {
  'use strict';

  const AtcSim = root.AtcSim;
  const doc = root.document;

  // The rebootable core of what main.js used to do once, at DOMContentLoaded, and nothing else -
  // create the game, wire the tutorial and input, show the briefing. Phase 8's Sandbox Mode needs
  // to relaunch with a different scenario without a page reload, so this is now a function that
  // can be called any number of times rather than a one-shot IIFE.
  //
  // Kept out of main.js specifically so tests (which load every script except main.js, per
  // tests/helpers/atcSimRuntime.js's own comment, to avoid an unwanted auto-boot) can load this
  // file and call AtcSim.boot() directly.

  function boot(scenarioId) {
    // A reboot disposes the outgoing game's input listeners and stops its render loop first -
    // input.js's own comment explains why this matters: "the game runs inside the GameHub
    // iframe and a game that leaks listeners degrades the whole platform."
    if (AtcSim._input) AtcSim._input.dispose();
    if (AtcSim.tutorial) AtcSim.tutorial.dispose();
    if (AtcSim.game) AtcSim.game.stop();

    const game = AtcSim.createGame(doc, { scenarioId });
    const tutorial = AtcSim.Tutorial.create(doc, game);
    const input = AtcSim.Input.wireControls(doc, game, tutorial);

    game.renderBriefing();
    // A career that has finished the Academy but not yet picked a position stops here (design
    // doc S3) - currentScenarioId() has still resolved to a real shift behind this screen, it
    // just never gets started until the choice is made.
    if (AtcSim.ShiftPlan.needsDisciplineChoice(game.career)) {
      game.disciplineSelect.render();
      game.showScreen('discipline');
    } else {
      game.showScreen('briefing');
    }

    // First-time players are walked through the interface before anything gets busy (design doc
    // S4 Stage A); returning players (or anyone re-entering via Sandbox) get a "Tutorial" button
    // instead of being nagged again.
    //
    // Gated to tower scenarios: Guided Tutorial Mode is written against the tower cab (it points
    // at the strip board, the taxi commands, the runway) and would be actively misleading over a
    // radar scope. Anyone working approach has already seen it during the Academy, which is a
    // tower scenario.
    const isTower = !game.scenario || game.scenario.discipline === 'tower';
    if (isTower && !tutorial.hasCompleted()) tutorial.start();

    // Exposed for console poking, the way the other games in this hub do it - and so the next
    // boot() call can find and dispose them.
    AtcSim.game = game;
    AtcSim.tutorial = tutorial;
    AtcSim._input = input;

    console.log('🛫 ATC Sim ready — ' + (game.scenario ? game.scenario.title : 'no scenario'));
    return game;
  }

  AtcSim.boot = boot;
})(typeof window !== 'undefined' ? window : globalThis);
