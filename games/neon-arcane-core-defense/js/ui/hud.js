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

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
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

  function renderTowerStats(state, dom) {
    if (!state || !dom || !dom.towerStatsList) return;

    const unlockedFamilies = Object.keys(acd.WEAPON_FAMILIES)
      .filter(familyId => acd.familyState(state, familyId).owned);

    const familyRows = unlockedFamilies.map(familyId => {
      const familyConfig = acd.WEAPON_FAMILIES[familyId];
      const family = acd.familyState(state, familyId);
      return `
        <div class="towerSystem" data-family="${familyId}">
          <div class="towerSystemHeader">
            <b>${escapeHtml(familyConfig.name)}</b>
            <span>LV ${acd.formatNumber(family.level, 1)}</span>
          </div>
          <div class="towerLine"><strong>Output</strong> ${escapeHtml(familyOutputLine(state, familyId))}</div>
          <div class="towerLine"><strong>Modules</strong> ${escapeHtml(familyModuleLine(state, familyId))}</div>
        </div>
      `;
    }).join('');

    const relics = state.tower.relics || [];
    const relicRows = relics.length
      ? relics.map(relic => `
        <div class="relicSystem" data-relic="${escapeHtml(relic.id)}">
          <b>${escapeHtml(relic.name)}</b>
          <span>${escapeHtml(relic.desc)}</span>
        </div>
      `).join('')
      : '<div class="towerEmpty">Rare relics appear at levels 5, 10, 15...</div>';

    dom.towerStatsList.innerHTML = familyRows || '<div class="towerEmpty">No weapon systems unlocked yet.</div>';
    dom.relicStatsList.innerHTML = `<div class="family">Relics</div>${relicRows}`;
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
