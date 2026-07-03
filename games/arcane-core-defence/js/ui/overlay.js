(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;

  function setVisible(dom, visible) {
    dom.overlay.classList.toggle('visible', visible);
  }

  function appendStat(document, target, label, value) {
    const item = document.createElement('div');
    const strong = document.createElement('strong');
    const span = document.createElement('span');
    strong.textContent = label;
    span.textContent = value;
    item.appendChild(strong);
    item.appendChild(span);
    target.appendChild(item);
  }

  function renderUpgradeCards(app) {
    const state = app.state;
    const cards = app.dom.upgradeCards;
    while (cards.firstChild) cards.removeChild(cards.firstChild);
    state.pendingUpgrades.forEach(upgrade => {
      const button = app.document.createElement('button');
      button.type = 'button';
      button.className = `upgrade-card rarity-${upgrade.rarity}`;
      button.dataset.upgradeId = upgrade.id;

      const rarity = app.document.createElement('span');
      rarity.className = 'rarity';
      rarity.textContent = upgrade.rarity;
      const name = app.document.createElement('strong');
      name.textContent = upgrade.name;
      const summary = app.document.createElement('p');
      summary.textContent = upgrade.summary;
      const tags = app.document.createElement('small');
      tags.textContent = upgrade.tags.join(' / ');

      button.appendChild(rarity);
      button.appendChild(name);
      button.appendChild(summary);
      button.appendChild(tags);
      cards.appendChild(button);
    });
  }

  function renderOverlay(app) {
    const state = app.state;
    const dom = app.dom;
    if (state.mode === 'playing') {
      setVisible(dom, false);
      return;
    }

    setVisible(dom, true);
    dom.primaryBtn.style.display = '';
    dom.secondaryBtn.style.display = '';
    dom.upgradeCards.classList.toggle('visible', state.mode === 'levelUp');
    while (dom.overlayStats.firstChild) dom.overlayStats.removeChild(dom.overlayStats.firstChild);
    while (dom.upgradeCards.firstChild) dom.upgradeCards.removeChild(dom.upgradeCards.firstChild);

    if (state.mode === 'menu') {
      dom.overlayTitle.textContent = 'Arcane Core Defense';
      dom.overlayText.textContent = 'Design an impossible magical war machine. The core aims itself; your choices decide what it becomes.';
      appendStat(app.document, dom.overlayStats, 'Core loop', 'Auto-fire, collect XP, choose upgrades.');
      appendStat(app.document, dom.overlayStats, 'Threat', 'Mutating geometric invaders from every edge.');
      appendStat(app.document, dom.overlayStats, 'Goal', 'Survive long enough to become ridiculous.');
      dom.primaryBtn.textContent = 'Begin Run';
      dom.secondaryBtn.textContent = app.audio.muted ? 'Unmute' : 'Mute';
      return;
    }

    if (state.mode === 'paused') {
      dom.overlayTitle.textContent = 'Run Paused';
      dom.overlayText.textContent = 'The void waits, barely.';
      appendStat(app.document, dom.overlayStats, 'Build', acd.deriveBuildTitle(state));
      appendStat(app.document, dom.overlayStats, 'Current pressure', state.currentMutation ? state.currentMutation.name : 'No mutation yet');
      dom.primaryBtn.textContent = 'Resume';
      dom.secondaryBtn.textContent = app.audio.muted ? 'Unmute' : 'Mute';
      return;
    }

    if (state.mode === 'levelUp') {
      dom.overlayTitle.textContent = `Level ${state.level}: Choose a Pattern`;
      dom.overlayText.textContent = 'The battlefield is paused. Pick the next law of the tower.';
      renderUpgradeCards(app);
      dom.primaryBtn.style.display = 'none';
      dom.secondaryBtn.textContent = app.audio.muted ? 'Unmute' : 'Mute';
      return;
    }

    if (state.mode === 'gameOver') {
      const stats = state.finalStats || {};
      dom.overlayTitle.textContent = stats.title || 'The Core Falls';
      dom.overlayText.textContent = `Ended by ${stats.reason || 'the horde'}.`;
      appendStat(app.document, dom.overlayStats, 'Time', acd.formatTime(stats.time || 0));
      appendStat(app.document, dom.overlayStats, 'Level', String(stats.level || state.level));
      appendStat(app.document, dom.overlayStats, 'Kills', String(stats.kills || state.kills));
      appendStat(app.document, dom.overlayStats, 'Bosses', String(stats.bossesDefeated || state.bossesDefeated));
      appendStat(app.document, dom.overlayStats, 'Upgrades', String(stats.upgrades || state.upgradeCount));
      dom.primaryBtn.textContent = 'Retry';
      dom.secondaryBtn.textContent = app.audio.muted ? 'Unmute' : 'Mute';
    }
  }

  acd.renderOverlay = renderOverlay;
})(typeof window !== 'undefined' ? window : globalThis);
