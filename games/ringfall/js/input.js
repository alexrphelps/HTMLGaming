(function initRingfallInput(root) {
  'use strict';

  const Ringfall = root.Ringfall;

  function wireControls(doc, game) {
    doc.getElementById('roll-btn').addEventListener('click', () => {
      game.handleRollClick();
    });
    doc.getElementById('back-to-lobby-btn').addEventListener('click', () => {
      doc.getElementById('match-screen').classList.remove('visible');
      doc.getElementById('lobby-screen').classList.add('visible');
    });
  }

  Ringfall.Input = { wireControls };
})(typeof window !== 'undefined' ? window : globalThis);
