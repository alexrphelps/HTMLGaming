(function initRingfallMain(root) {
  'use strict';

  const Ringfall = root.Ringfall;

  function boot() {
    const doc = root.document;
    console.log('🎲 Ringfall initializing');
    const game = Ringfall.createGame(doc);
    Ringfall.Ui.buildLobby(doc, game.startMatch);
    Ringfall.Input.wireControls(doc, game);
    console.log('🎲 Ringfall ready');
  }

  if (root.document.readyState === 'loading') {
    root.document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
