(function installNeonArcaneCoreDefenseHud(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;
  const hudCacheMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function getHudCache(dom) {
    if (!dom) return {};
    if (hudCacheMap) {
      let cache = hudCacheMap.get(dom);
      if (!cache) {
        cache = {};
        hudCacheMap.set(dom, cache);
      }
      return cache;
    }
    if (!dom._hudCache) dom._hudCache = {};
    return dom._hudCache;
  }

  function setTextIfChanged(element, cache, key, value) {
    if (!element) return;
    const text = String(value);
    if (cache[key] === text) return;
    cache[key] = text;
    element.textContent = text;
  }

  function setWidthIfChanged(element, cache, key, ratio) {
    if (!element) return;
    const clamped = acd.clamp(ratio, 0, 1);
    const quantized = Math.round(clamped * 500) / 5;
    if (cache[key] === quantized) return;
    cache[key] = quantized;
    element.style.width = `${quantized}%`;
  }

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

  function renderWeaponRows(state, dom, unlockedFamilies, cache) {
    const rows = [];
    let signature = '';

    for (let i = 0; i < unlockedFamilies.length; i++) {
      const familyId = unlockedFamilies[i];
      const familyConfig = acd.WEAPON_FAMILIES[familyId];
      const family = acd.familyState(state, familyId);
      const suppressed = !acd.isFamilyActive(state, familyId);
      const levelText = `LV ${acd.formatNumber(family.level, 1)}`;
      const output = familyOutputLine(state, familyId);
      const modules = familyModuleLine(state, familyId);
      rows.push({ familyId, name: familyConfig.name, levelText, suppressed, output, modules });
      signature += `${familyId}|${familyConfig.name}|${levelText}|${suppressed ? 1 : 0}|${output}|${modules}\n`;
    }

    if (cache.weaponSignature === signature) return;
    cache.weaponSignature = signature;

    clearElement(dom.towerStatsList);
    if (!rows.length) {
      appendEmptyRow(dom.towerStatsList, 'No weapon systems unlocked yet.');
      return;
    }

    const fragment = dom.towerStatsList.ownerDocument.createDocumentFragment();
    for (let i = 0; i < rows.length; i++) {
      const item = rows[i];
      const row = dom.towerStatsList.ownerDocument.createElement('div');
      row.className = item.suppressed ? 'towerSystem suppressed' : 'towerSystem';
      row.dataset.family = item.familyId;

      const header = dom.towerStatsList.ownerDocument.createElement('div');
      header.className = 'towerSystemHeader';
      appendTextElement(header, 'b', '', item.name);
      appendTextElement(header, 'span', '', item.levelText);
      if (item.suppressed) appendTextElement(header, 'span', 'towerSuppressed', 'SUPPRESSED');
      row.appendChild(header);

      appendTowerLine(row, 'Output', item.output);
      appendTowerLine(row, 'Modules', item.modules);
      fragment.appendChild(row);
    }
    dom.towerStatsList.appendChild(fragment);
  }

  function renderRelicRows(state, dom, cache) {
    const relics = state.tower.relics || [];
    let signature = String(relics.length);
    for (let i = 0; i < relics.length; i++) {
      const relic = relics[i];
      signature += `|${relic.id}|${relic.name}|${relic.desc}`;
    }

    if (cache.relicSignature === signature) return;
    cache.relicSignature = signature;

    clearElement(dom.relicStatsList);
    const fragment = dom.relicStatsList.ownerDocument.createDocumentFragment();
    const header = dom.relicStatsList.ownerDocument.createElement('div');
    header.className = 'family';
    header.textContent = 'Relics';
    fragment.appendChild(header);

    if (!relics.length) {
      const empty = dom.relicStatsList.ownerDocument.createElement('div');
      empty.className = 'towerEmpty';
      empty.textContent = 'Rare relics appear at levels 5, 10, 15...';
      fragment.appendChild(empty);
      dom.relicStatsList.appendChild(fragment);
      return;
    }

    for (let i = 0; i < relics.length; i++) {
      const relic = relics[i];
      const row = dom.relicStatsList.ownerDocument.createElement('div');
      row.className = 'relicSystem';
      row.dataset.relic = relic.id;
      appendTextElement(row, 'b', '', relic.name);
      appendTextElement(row, 'span', '', relic.desc);
      fragment.appendChild(row);
    }
    dom.relicStatsList.appendChild(fragment);
  }

  function renderTowerStats(state, dom) {
    if (!state || !dom || !dom.towerStatsList) return;

    const cache = getHudCache(dom);
    const unlockedFamilies = Object.keys(acd.WEAPON_FAMILIES)
      .filter(familyId => acd.familyState(state, familyId).owned);

    renderWeaponRows(state, dom, unlockedFamilies, cache);
    if (dom.relicStatsList) renderRelicRows(state, dom, cache);
  }

  function updateHud(state, dom) {
    if (!state || !dom || !dom.hpBar) return;

    const cache = getHudCache(dom);
    const tower = state.tower;

    setWidthIfChanged(dom.hpBar, cache, 'hpWidth', tower.hp / tower.maxHp);
    setTextIfChanged(dom.hpText, cache, 'hpText', `${Math.ceil(Math.max(0, tower.hp))} / ${Math.ceil(tower.maxHp)}`);

    if (dom.shieldBar && dom.shieldText && dom.vitalityPanel) {
      const shield = Math.max(0, tower.shield || 0);
      const shieldReference = Math.max(tower.maxShield || 0, shield, 1);
      const shieldActive = shield > 0.5;
      setWidthIfChanged(dom.shieldBar, cache, 'shieldWidth', shield / shieldReference);
      setTextIfChanged(dom.shieldText, cache, 'shieldText', `${Math.ceil(shield)} / ${Math.ceil(shieldReference)}`);
      if (cache.shieldActive !== shieldActive) {
        cache.shieldActive = shieldActive;
        dom.vitalityPanel.classList.toggle('shield-active', shieldActive);
      }
    }

    setWidthIfChanged(dom.xpBar, cache, 'xpWidth', tower.xp / tower.xpNext);
    setTextIfChanged(dom.levelText, cache, 'level', tower.level);
    setTextIfChanged(dom.killsText, cache, 'kills', state.kills);
    setTextIfChanged(dom.shardsText, cache, 'shards', formatCompactStat(tower.arcaneShards));
    setTextIfChanged(dom.damageText, cache, 'damage', formatCompactStat(state.totalDamageDealt));
    setTextIfChanged(dom.timeText, cache, 'time', acd.formatTime(state.time));
    setTextIfChanged(dom.threatText, cache, 'threat', acd.roman(state.threat));

    const pressure = acd.pressureDisplay(state);
    setTextIfChanged(dom.pressureText, cache, 'pressureLabel', pressure.label);
    if (dom.pressureText && cache.pressureColor !== pressure.color) {
      cache.pressureColor = pressure.color;
      dom.pressureText.style.color = pressure.color;
    }

    const mutationCount = state.activeMutations.length;
    if (cache.mutationCount !== mutationCount) {
      cache.mutationCount = mutationCount;
      setTextIfChanged(
        dom.mutationText,
        cache,
        'mutationText',
        mutationCount ? state.activeMutations.slice(-4).map(mutation => mutation.name).join(', ') : 'None yet'
      );
    }

    setTextIfChanged(dom.buildText, cache, 'buildText', acd.deriveBuildName(state));
    renderTowerStats(state, dom);
  }

  acd.getHudDom = getHudDom;
  acd.renderTowerStats = renderTowerStats;
  acd.updateHud = updateHud;
})(typeof window !== 'undefined' ? window : globalThis);
