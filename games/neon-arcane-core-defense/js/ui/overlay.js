(function installNeonArcaneCoreDefenseOverlay(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function getOverlayDom(documentRef) {
    return {
      startOverlay: documentRef.getElementById('startOverlay'),
      upgradeOverlay: documentRef.getElementById('upgradeOverlay'),
      gameOverOverlay: documentRef.getElementById('gameOverOverlay'),
      cards: documentRef.getElementById('cards'),
      upgradeTitle: documentRef.getElementById('upgradeTitle'),
      upgradeIntro: documentRef.getElementById('upgradeIntro'),
      startBtn: documentRef.getElementById('startBtn'),
      restartBtn: documentRef.getElementById('restartBtn'),
      howBtn: documentRef.getElementById('howBtn'),
      howText: documentRef.getElementById('howText'),
      deathLine: documentRef.getElementById('deathLine'),
      summaryTime: documentRef.getElementById('summaryTime'),
      summaryKills: documentRef.getElementById('summaryKills'),
      summaryLevel: documentRef.getElementById('summaryLevel'),
      summaryMutations: documentRef.getElementById('summaryMutations'),
      summaryBuild: documentRef.getElementById('summaryBuild')
    };
  }

  function hideAllOverlays(dom) {
    dom.startOverlay.classList.remove('show');
    dom.upgradeOverlay.classList.remove('show');
    dom.gameOverOverlay.classList.remove('show');
  }

  function appendTextElement(parent, tag, className, text) {
    const element = parent.ownerDocument.createElement(tag);
    if (className) element.className = className;
    element.textContent = text;
    parent.appendChild(element);
    return element;
  }

  function renderUpgradeOverlay(state, dom, onChoose) {
    dom.cards.innerHTML = '';
    const isRelicDraft = state.pendingUpgrades.some(upgrade => upgrade.kind === 'relic');
    if (dom.upgradeTitle) dom.upgradeTitle.textContent = isRelicDraft ? 'Power Relic - Choose One Rare Relic' : 'Level Up - Choose One Upgrade';
    if (dom.upgradeIntro) {
      dom.upgradeIntro.textContent = isRelicDraft
        ? 'Every fifth level, the core reveals rare relics that reshape the whole run.'
        : 'The core pauses time and offers three unstable designs. Pick the build direction for this run.';
    }

    state.pendingUpgrades.forEach((upgrade, index) => {
      const card = dom.cards.ownerDocument.createElement('div');
      card.className = 'card';
      card.dataset.upgradeId = upgrade.id;
      appendTextElement(card, 'div', 'key', index + 1);
      appendTextElement(card, 'div', `rarity ${upgrade.rarityKey}`, upgrade.rarity.label);
      appendTextElement(card, 'div', 'family', `${upgrade.family} / ${upgrade.role}`);
      appendTextElement(card, 'h3', '', upgrade.name);
      const description = appendTextElement(card, 'p', '', `${upgrade.desc} `);
      const power = card.ownerDocument.createElement('b');
      power.style.color = '#fff';
      power.textContent = `Power x${upgrade.mult.toFixed(2)}`;
      description.appendChild(power);
      appendTextElement(card, 'p', 'flavour', upgrade.flavour);
      card.addEventListener('click', () => onChoose(upgrade.id));
      dom.cards.appendChild(card);
    });

    dom.upgradeOverlay.classList.add('show');
  }

  function renderGameOver(state, dom) {
    dom.deathLine.textContent = state.rng.pick(acd.DEATH_LINES);
    dom.summaryTime.textContent = acd.formatTime(state.time);
    dom.summaryKills.textContent = state.kills;
    dom.summaryLevel.textContent = state.tower.level;
    dom.summaryMutations.textContent = state.activeMutations.length;
    dom.summaryBuild.textContent = `Build: ${acd.deriveBuildName(state)} - ${state.tower.upgradesTaken.slice(-6).join(', ') || 'no major upgrades'}`;
    dom.gameOverOverlay.classList.add('show');
  }

  acd.getOverlayDom = getOverlayDom;
  acd.hideAllOverlays = hideAllOverlays;
  acd.renderUpgradeOverlay = renderUpgradeOverlay;
  acd.renderGameOver = renderGameOver;
})(typeof window !== 'undefined' ? window : globalThis);
