(function installNeonArcaneCoreDefenseInput(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function bindInput(app) {
    const listeners = [];

    function listen(target, type, handler) {
      target.addEventListener(type, handler);
      listeners.push(() => target.removeEventListener(type, handler));
    }

    if (app.hud.volumeSlider && app.audio) {
      app.hud.volumeSlider.value = Math.round(app.audio.volume * 100);
      listen(app.hud.volumeSlider, 'input', event => {
        app.audio.setVolume(Number(event.target.value) / 100);
      });
    }

    listen(app.dom.startBtn, 'click', () => app.startRun());
    listen(app.dom.restartBtn, 'click', () => app.startRun());
    listen(app.dom.howBtn, 'click', () => {
      app.dom.howText.style.display = app.dom.howText.style.display === 'block' ? 'none' : 'block';
    });
    listen(app.window, 'keydown', event => {
      if (!app.state) return;
      if (app.state.mode === 'levelUp' && ['1', '2', '3'].includes(event.key)) {
        const choice = app.state.pendingUpgrades[Number(event.key) - 1];
        if (choice) app.chooseUpgrade(choice.id);
      }

      const key = event.key.toLowerCase();
      if (key === 'p') {
        app.togglePause();
      } else if (key === 'r' && app.state.mode === 'gameOver') {
        app.startRun();
      }
    });

    return () => listeners.splice(0).forEach(remove => remove());
  }

  acd.bindInput = bindInput;
})(typeof window !== 'undefined' ? window : globalThis);
