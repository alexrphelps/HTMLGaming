(function initAtcSimMain(root) {
  'use strict';

  const doc = root.document;

  function boot() {
    console.log('🛫 ATC Sim initializing');

    const game = root.AtcSim.createGame(doc, { scenarioId: 'tower_intro' });
    root.AtcSim.Input.wireControls(doc, game);

    game.renderBriefing();
    game.showScreen('briefing');

    // Exposed for console poking, the way the other games in this hub do it.
    root.AtcSim.game = game;
    console.log('🛫 ATC Sim ready — ' + (game.scenario ? game.scenario.title : 'no scenario'));
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
