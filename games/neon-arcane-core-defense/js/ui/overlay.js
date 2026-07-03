(function installNeonArcaneCoreDefenseOverlay(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function getOverlayDom(documentRef) {
    return {
      startOverlay: documentRef.getElementById('startOverlay'),
      upgradeOverlay: documentRef.getElementById('upgradeOverlay'),
      gameOverOverlay: documentRef.getElementById('gameOverOverlay'),
      cards: documentRef.getElementById('cards'),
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

  function renderUpgradeOverlay(state, dom, onChoose) {
    dom.cards.innerHTML = '';

    state.pendingUpgrades.forEach((upgrade, index) => {
      const card = dom.cards.ownerDocument.createElement('div');
      card.className = 'card';
      card.dataset.upgradeId = upgrade.id;
      card.innerHTML = `
        <div class="key">${index + 1}</div>
        <div class="rarity ${upgrade.rarityKey}">${upgrade.rarity.label}</div>
        <div class="family">${upgrade.family} / ${upgrade.role}</div>
        <h3>${upgrade.name}</h3>
        <p>${upgrade.desc} <b style="color:#fff">Power x${upgrade.mult.toFixed(2)}</b></p>
        <p class="flavour">${upgrade.flavour}</p>
      `;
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
