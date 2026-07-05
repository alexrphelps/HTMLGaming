(function installNeonArcaneCoreDefenseOverlay(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function getOverlayDom(documentRef) {
    return {
      startOverlay: documentRef.getElementById('startOverlay'),
      upgradeOverlay: documentRef.getElementById('upgradeOverlay'),
      gameOverOverlay: documentRef.getElementById('gameOverOverlay'),
      cards: documentRef.getElementById('cards'),
      talentPanel: documentRef.getElementById('talentPanel'),
      upgradeTitle: documentRef.getElementById('upgradeTitle'),
      upgradeIntro: documentRef.getElementById('upgradeIntro'),
      startBtn: documentRef.getElementById('startBtn'),
      starterCards: Array.from(documentRef.querySelectorAll('.starterCard[data-starter-weapon]')),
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

  function starterWeaponLabel(starterId) {
    const starter = acd.starterWeaponConfig ? acd.starterWeaponConfig(starterId) : null;
    return starter ? starter.name : 'Railgun';
  }

  function selectStarterWeapon(dom, starterId) {
    const starter = acd.starterWeaponConfig ? acd.starterWeaponConfig(starterId) : null;
    const selectedId = starter ? starter.id : 'railgun';
    if (dom.starterCards) {
      dom.starterCards.forEach(card => {
        const active = card.dataset.starterWeapon === selectedId;
        card.classList.toggle('selected', active);
        card.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    if (dom.startBtn) {
      dom.startBtn.dataset.starterWeapon = selectedId;
      dom.startBtn.textContent = `Start With ${starterWeaponLabel(selectedId)}`;
    }
    return selectedId;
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

  function formatShardAmount(value) {
    return String(Math.floor(Math.max(0, Number(value) || 0)));
  }

  function upgradeStrengthLabel(upgrade) {
    if (upgrade.kind === 'unlock') return 'Base system';
    if (upgrade.kind === 'relic') return `Relic x${upgrade.mult.toFixed(2)}`;
    if (upgrade.role === 'defense') return 'Defense module';
    if (upgrade.role === 'economy') return `Effect x${upgrade.mult.toFixed(2)}`;
    if (upgrade.role === 'turret' || upgrade.role === 'capstone') return `Module x${upgrade.mult.toFixed(2)}`;
    return `Effect x${upgrade.mult.toFixed(2)}`;
  }

  function renderTalentPanel(state, dom, onTalentPurchase) {
    if (!dom.talentPanel) return;
    dom.talentPanel.innerHTML = '';

    const families = acd.getUnlockedTalentFamilies ? acd.getUnlockedTalentFamilies(state) : [];
    if (!families.length) return;
    if (!state.activeTalentFamily || !families.includes(state.activeTalentFamily)) {
      state.activeTalentFamily = families[0];
    }

    const header = dom.talentPanel.ownerDocument.createElement('div');
    header.className = 'talentHeader';
    appendTextElement(header, 'b', '', 'Weapon Talent Tree');
    appendTextElement(header, 'span', '', `Arcane Shards: ${formatShardAmount(state.tower.arcaneShards)}`);
    dom.talentPanel.appendChild(header);

    const tabs = dom.talentPanel.ownerDocument.createElement('div');
    tabs.className = 'talentTabs';
    families.forEach(familyId => {
      const tab = dom.talentPanel.ownerDocument.createElement('button');
      tab.type = 'button';
      tab.className = `talentTab${familyId === state.activeTalentFamily ? ' active' : ''}`;
      tab.dataset.family = familyId;
      tab.textContent = acd.WEAPON_FAMILIES[familyId].name;
      tab.addEventListener('click', () => {
        state.activeTalentFamily = familyId;
        renderTalentPanel(state, dom, onTalentPurchase);
      });
      tabs.appendChild(tab);
    });
    dom.talentPanel.appendChild(tabs);

    const tree = acd.getTalentTree(state, state.activeTalentFamily);
    if (!tree) return;

    const grid = dom.talentPanel.ownerDocument.createElement('div');
    grid.className = 'talentGrid';
    tree.branches.forEach(talent => {
      const branch = dom.talentPanel.ownerDocument.createElement('section');
      branch.className = 'talentBranch';
      appendTextElement(branch, 'h3', '', talent.name);
      appendTextElement(branch, 'p', '', talent.desc);

      const ranks = dom.talentPanel.ownerDocument.createElement('div');
      ranks.className = 'talentRanks';
      const currentRank = acd.talentRank(state, tree.family, talent.id);
      for (let rowIndex = 1; rowIndex <= talent.maxRank + 1; rowIndex++) {
        const infiniteRow = rowIndex > talent.maxRank;
        const rank = infiniteRow ? Math.max(talent.maxRank + 1, currentRank + 1) : rowIndex;
        const cost = acd.talentCost(tree.family, talent.id, rank);
        const purchased = currentRank >= rank;
        const next = currentRank + 1 === rank;
        const unlockedInfinite = !infiniteRow || currentRank >= talent.maxRank;
        const affordable = next && unlockedInfinite && acd.canPurchaseTalent(state, tree.family, talent.id);
        const row = dom.talentPanel.ownerDocument.createElement('div');
        row.className = `talentRank${infiniteRow ? ' infinite' : ''}${purchased && !infiniteRow ? ' purchased' : affordable ? ' affordable' : ' locked'}`;
        appendTextElement(row, 'span', '', infiniteRow ? `Inf ${Math.max(1, rank - talent.maxRank)}` : `R${rank}`);
        appendTextElement(row, 'span', 'talentStatLine', acd.talentStatLine(state, tree.family, talent.id, rank));
        appendTextElement(row, 'span', '', !unlockedInfinite ? 'After R4' : `${cost} shards`);
        const buy = dom.talentPanel.ownerDocument.createElement('button');
        buy.type = 'button';
        buy.className = 'talentBuy';
        buy.disabled = !affordable;
        buy.textContent = purchased && !infiniteRow ? 'Done' : affordable ? 'Buy' : 'Locked';
        buy.addEventListener('click', () => onTalentPurchase(tree.family, talent.id));
        row.appendChild(buy);
        ranks.appendChild(row);
      }
      branch.appendChild(ranks);
      grid.appendChild(branch);
    });
    dom.talentPanel.appendChild(grid);
  }

  function renderUpgradeOverlay(state, dom, onChoose, onTalentPurchase) {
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
      power.textContent = upgradeStrengthLabel(upgrade);
      description.appendChild(power);
      appendTextElement(card, 'p', 'flavour', upgrade.flavour);
      card.addEventListener('click', () => onChoose(upgrade.id));
      dom.cards.appendChild(card);
    });

    renderTalentPanel(state, dom, onTalentPurchase || (() => {}));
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
  acd.selectStarterWeapon = selectStarterWeapon;
  acd.upgradeStrengthLabel = upgradeStrengthLabel;
  acd.renderTalentPanel = renderTalentPanel;
  acd.renderUpgradeOverlay = renderUpgradeOverlay;
  acd.renderGameOver = renderGameOver;
  acd.formatShardAmount = formatShardAmount;
})(typeof window !== 'undefined' ? window : globalThis);
