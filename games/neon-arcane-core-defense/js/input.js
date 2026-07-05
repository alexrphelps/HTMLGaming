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

    let selectedStarter = app.dom.startBtn && app.dom.startBtn.dataset.starterWeapon ? app.dom.startBtn.dataset.starterWeapon : 'railgun';
    if (acd.selectStarterWeapon) selectedStarter = acd.selectStarterWeapon(app.dom, selectedStarter);

    if (app.dom.starterCards) {
      app.dom.starterCards.forEach(card => {
        listen(card, 'click', () => {
          selectedStarter = acd.selectStarterWeapon ? acd.selectStarterWeapon(app.dom, card.dataset.starterWeapon) : card.dataset.starterWeapon;
        });
      });
    }

    listen(app.dom.startBtn, 'click', () => app.startRun(selectedStarter));
    listen(app.dom.restartBtn, 'click', () => {
      acd.hideAllOverlays(app.dom);
      if (acd.selectStarterWeapon) selectedStarter = acd.selectStarterWeapon(app.dom, selectedStarter || 'railgun');
      app.dom.startOverlay.classList.add('show');
    });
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
        acd.hideAllOverlays(app.dom);
        if (acd.selectStarterWeapon) selectedStarter = acd.selectStarterWeapon(app.dom, selectedStarter || 'railgun');
        app.dom.startOverlay.classList.add('show');
      }
    });

    return () => listeners.splice(0).forEach(remove => remove());
  }

  acd.bindInput = bindInput;
})(typeof window !== 'undefined' ? window : globalThis);
