(function installNeonArcaneCoreDefenseHud(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function getHudDom(documentRef) {
    return {
      hpBar: documentRef.getElementById('hpBar'),
      xpBar: documentRef.getElementById('xpBar'),
      levelText: documentRef.getElementById('levelText'),
      killsText: documentRef.getElementById('killsText'),
      damageText: documentRef.getElementById('damageText'),
      timeText: documentRef.getElementById('timeText'),
      threatText: documentRef.getElementById('threatText'),
      pressureText: documentRef.getElementById('pressureText'),
      buildText: documentRef.getElementById('buildText'),
      mutationText: documentRef.getElementById('mutationText'),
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

    const familyRows = Object.keys(acd.WEAPON_FAMILIES).map(familyId => {
      const familyConfig = acd.WEAPON_FAMILIES[familyId];
      const family = acd.familyState(state, familyId);
      const owned = family.owned;
      return `
        <div class="towerSystem${owned ? '' : ' locked'}" data-family="${familyId}">
          <div class="towerSystemHeader">
            <b>${escapeHtml(familyConfig.name)}</b>
            <span>${owned ? `LV ${acd.formatNumber(family.level, 1)}` : 'LOCKED'}</span>
          </div>
          <div class="towerLine"><strong>${owned ? 'Output' : 'Unlock'}</strong> ${escapeHtml(owned ? familyOutputLine(state, familyId) : 'Draft this weapon module to activate upgrades.')}</div>
          <div class="towerLine"><strong>Modules</strong> ${escapeHtml(owned ? familyModuleLine(state, familyId) : 'Hidden until selected.')}</div>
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

    dom.towerStatsList.innerHTML = familyRows || '<div class="towerEmpty">Start a run to inspect active weapons.</div>';
    dom.relicStatsList.innerHTML = `<div class="family">Relics</div>${relicRows}`;
  }

  function updateHud(state, dom) {
    if (!state || !dom || !dom.hpBar) return;

    const tower = state.tower;
    dom.hpBar.style.width = `${acd.clamp(tower.hp / tower.maxHp, 0, 1) * 100}%`;
    dom.xpBar.style.width = `${acd.clamp(tower.xp / tower.xpNext, 0, 1) * 100}%`;
    dom.levelText.textContent = tower.level;
    dom.killsText.textContent = state.kills;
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
