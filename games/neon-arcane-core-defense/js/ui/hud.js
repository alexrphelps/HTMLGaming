(function installNeonArcaneCoreDefenseHud(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function getHudDom(documentRef) {
    return {
      hpBar: documentRef.getElementById('hpBar'),
      hpText: documentRef.getElementById('hpText'),
      shieldRow: documentRef.getElementById('shieldRow'),
      shieldBar: documentRef.getElementById('shieldBar'),
      shieldText: documentRef.getElementById('shieldText'),
      vitalityPanel: documentRef.querySelector('.vitalityPanel'),
      xpBar: documentRef.getElementById('xpBar'),
      levelText: documentRef.getElementById('levelText'),
      killsText: documentRef.getElementById('killsText'),
      shardsText: documentRef.getElementById('shardsText'),
      damageText: documentRef.getElementById('damageText'),
      timeText: documentRef.getElementById('timeText'),
      threatText: documentRef.getElementById('threatText'),
      pressureText: documentRef.getElementById('pressureText'),
      buildText: documentRef.getElementById('buildText'),
      mutationText: documentRef.getElementById('mutationText'),
      volumeSlider: documentRef.getElementById('volumeSlider'),
      towerStatsPanel: documentRef.getElementById('towerStatsPanel'),
      towerStatsList: documentRef.getElementById('towerStatsList'),
      relicStatsList: documentRef.getElementById('relicStatsList')
    };
  }

  function formatCompactStat(value) {
    const amount = Math.max(0, Math.floor(value || 0));
    if (amount >= 1000000) return `${(amount / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
    if (amount >= 1000) return `${(amount / 1000).toFixed(1).replace(/\.0$/, '')}K`;
    return String(amount);
  }

  function familyOutputLine(state, familyId) {
    return acd.familyOutputStats(state, familyId);
  }

  function familyModuleLine(state, familyId) {
    const family = acd.familyState(state, familyId);
    const evolutions = family.evolutions.length ? family.evolutions.join(', ') : 'No unique modules yet';
    const mode = state.tower.turretModes && state.tower.turretModes[familyId];
    const modeName = mode && acd.TURRET_MODES[mode] ? acd.TURRET_MODES[mode].name : null;
    return modeName ? `${modeName}; ${evolutions}` : evolutions;
  }

  function clearElement(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }

  function appendTextElement(parent, tag, className, text) {
    const element = parent.ownerDocument.createElement(tag);
    if (className) element.className = className;
    element.textContent = text;
    parent.appendChild(element);
    return element;
  }

  function appendTowerLine(parent, label, text) {
    const line = parent.ownerDocument.createElement('div');
    line.className = 'towerLine';
    appendTextElement(line, 'strong', '', label);
    line.appendChild(parent.ownerDocument.createTextNode(` ${text}`));
    parent.appendChild(line);
    return line;
  }

  function appendEmptyRow(parent, text) {
    appendTextElement(parent, 'div', 'towerEmpty', text);
  }

  function renderWeaponRows(state, dom, unlockedFamilies) {
    clearElement(dom.towerStatsList);
    if (!unlockedFamilies.length) {
      appendEmptyRow(dom.towerStatsList, 'No weapon systems unlocked yet.');
      return;
    }

    unlockedFamilies.forEach(familyId => {
      const familyConfig = acd.WEAPON_FAMILIES[familyId];
      const family = acd.familyState(state, familyId);
      const row = dom.towerStatsList.ownerDocument.createElement('div');
      row.className = 'towerSystem';
      row.dataset.family = familyId;

      const suppressed = !acd.isFamilyActive(state, familyId);
      const header = dom.towerStatsList.ownerDocument.createElement('div');
      header.className = 'towerSystemHeader';
      appendTextElement(header, 'b', '', familyConfig.name);
      appendTextElement(header, 'span', '', `LV ${acd.formatNumber(family.level, 1)}`);
      if (suppressed) appendTextElement(header, 'span', 'towerSuppressed', 'SUPPRESSED');
      row.appendChild(header);
      row.classList.toggle('suppressed', suppressed);

      appendTowerLine(row, 'Output', familyOutputLine(state, familyId));
      appendTowerLine(row, 'Modules', familyModuleLine(state, familyId));
      dom.towerStatsList.appendChild(row);
    });
  }

  function renderRelicRows(state, dom) {
    clearElement(dom.relicStatsList);
    appendTextElement(dom.relicStatsList, 'div', 'family', 'Relics');

    const relics = state.tower.relics || [];
    if (!relics.length) {
      appendEmptyRow(dom.relicStatsList, 'Rare relics appear at levels 5, 10, 15...');
      return;
    }

    relics.forEach(relic => {
      const row = dom.relicStatsList.ownerDocument.createElement('div');
      row.className = 'relicSystem';
      row.dataset.relic = relic.id;
      appendTextElement(row, 'b', '', relic.name);
      appendTextElement(row, 'span', '', relic.desc);
      dom.relicStatsList.appendChild(row);
    });
  }

  function renderTowerStats(state, dom) {
    if (!state || !dom || !dom.towerStatsList) return;

    const unlockedFamilies = Object.keys(acd.WEAPON_FAMILIES)
      .filter(familyId => acd.familyState(state, familyId).owned);

    renderWeaponRows(state, dom, unlockedFamilies);
    if (dom.relicStatsList) renderRelicRows(state, dom);
  }

  function updateHud(state, dom) {
    if (!state || !dom || !dom.hpBar) return;

    const tower = state.tower;
    dom.hpBar.style.width = `${acd.clamp(tower.hp / tower.maxHp, 0, 1) * 100}%`;
    if (dom.hpText) dom.hpText.textContent = `${Math.ceil(Math.max(0, tower.hp))} / ${Math.ceil(tower.maxHp)}`;
    if (dom.shieldBar && dom.shieldText && dom.vitalityPanel) {
      const shield = Math.max(0, tower.shield || 0);
      const shieldReference = Math.max(tower.maxShield || 0, shield, 1);
      dom.shieldBar.style.width = `${acd.clamp(shield / shieldReference, 0, 1) * 100}%`;
      dom.shieldText.textContent = `${Math.ceil(shield)} / ${Math.ceil(shieldReference)}`;
      dom.vitalityPanel.classList.toggle('shield-active', shield > 0.5);
    }
    dom.xpBar.style.width = `${acd.clamp(tower.xp / tower.xpNext, 0, 1) * 100}%`;
    dom.levelText.textContent = tower.level;
    dom.killsText.textContent = state.kills;
    if (dom.shardsText) dom.shardsText.textContent = formatCompactStat(tower.arcaneShards);
    if (dom.damageText) dom.damageText.textContent = formatCompactStat(state.totalDamageDealt);
    dom.timeText.textContent = acd.formatTime(state.time);
    dom.threatText.textContent = acd.roman(state.threat);

    const pressure = acd.pressureDisplay(state);
    dom.pressureText.textContent = pressure.label;
    dom.pressureText.style.color = pressure.color;

    dom.mutationText.textContent = state.activeMutations.length
      ? state.activeMutations.slice(-4).map(mutation => mutation.name).join(', ')
      : 'None yet';
    dom.buildText.textContent = acd.deriveBuildName(state);
    renderTowerStats(state, dom);
  }

  acd.getHudDom = getHudDom;
  acd.renderTowerStats = renderTowerStats;
  acd.updateHud = updateHud;
})(typeof window !== 'undefined' ? window : globalThis);
