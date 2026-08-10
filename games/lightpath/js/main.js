(function initLightpathMain(root) {
  'use strict';

  const doc = root.document;

  function boot() {
    console.log('🔮 Lightpath initializing');

    // The mode and tier tables drive the picker, the control gating and the board shape, so a
    // table that has drifted out of step with its id list is worth saying out loud at boot
    // rather than discovering as a silent fallback mid-game.
    const problems = root.Lightpath.Modes.validateDefinitions();
    problems.forEach(problem => console.warn('⚠️ Lightpath config: ' + problem));

    const game = root.Lightpath.createGame(doc);
    root.Lightpath.Input.wireControls(doc, game);
    // Exposed for debugging from the console, the way the other games in this hub do it.
    root.Lightpath.game = game;
    game.start();
    console.log('🔮 Lightpath ready');
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
