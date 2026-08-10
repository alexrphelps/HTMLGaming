(function initAtcSimMain(root) {
  'use strict';

  const doc = root.document;

  function boot() {
    console.log('🛫 ATC Sim initializing');

    const game = root.AtcSim.createGame(doc, { scenarioId: 'tower_intro' });
    const tutorial = root.AtcSim.Tutorial.create(doc, game);
    root.AtcSim.Input.wireControls(doc, game, tutorial);

    game.renderBriefing();
    game.showScreen('briefing');
    // First-time players are walked through the interface before anything gets busy (design doc
    // S4 Stage A); returning players get a "Tutorial" button instead of being nagged again.
    if (!tutorial.hasCompleted()) tutorial.start();

    // Exposed for console poking, the way the other games in this hub do it.
    root.AtcSim.game = game;
    root.AtcSim.tutorial = tutorial;
    console.log('🛫 ATC Sim ready — ' + (game.scenario ? game.scenario.title : 'no scenario'));
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
