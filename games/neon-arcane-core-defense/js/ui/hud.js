(function installNeonArcaneCoreDefenseHud(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function getHudDom(documentRef) {
    return {
      hpBar: documentRef.getElementById('hpBar'),
      xpBar: documentRef.getElementById('xpBar'),
      levelText: documentRef.getElementById('levelText'),
      killsText: documentRef.getElementById('killsText'),
      timeText: documentRef.getElementById('timeText'),
      threatText: documentRef.getElementById('threatText'),
      pressureText: documentRef.getElementById('pressureText'),
      buildText: documentRef.getElementById('buildText'),
      mutationText: documentRef.getElementById('mutationText')
    };
  }

  function updateHud(state, dom) {
    if (!state || !dom || !dom.hpBar) return;

    const tower = state.tower;
    dom.hpBar.style.width = `${acd.clamp(tower.hp / tower.maxHp, 0, 1) * 100}%`;
    dom.xpBar.style.width = `${acd.clamp(tower.xp / tower.xpNext, 0, 1) * 100}%`;
    dom.levelText.textContent = tower.level;
    dom.killsText.textContent = state.kills;
    dom.timeText.textContent = acd.formatTime(state.time);
    dom.threatText.textContent = acd.roman(state.threat);

    const pressure = state.pressure || 0;
    if (state.time < acd.OPENING.invulnerableSeconds) {
      dom.pressureText.textContent = 'AEGIS';
      dom.pressureText.style.color = '#68f5ff';
    } else if (state.time < acd.OPENING.protectedSeconds) {
      dom.pressureText.textContent = pressure < 12 ? 'TRAINING' : 'AEGIS READY';
      dom.pressureText.style.color = pressure < 12 ? '#5dff9f' : '#68f5ff';
    } else {
      dom.pressureText.textContent = pressure < 4 ? 'LOW' : pressure < 11 ? 'RISING' : pressure < 20 ? 'HIGH' : 'CRITICAL';
      dom.pressureText.style.color = pressure < 4 ? '#5dff9f' : pressure < 11 ? '#ffd166' : '#ff4d7d';
    }

    dom.mutationText.textContent = state.activeMutations.length
      ? state.activeMutations.slice(-4).map(mutation => mutation.name).join(', ')
      : 'None yet';
    dom.buildText.textContent = acd.deriveBuildName(state);
  }

  acd.getHudDom = getHudDom;
  acd.updateHud = updateHud;
})(typeof window !== 'undefined' ? window : globalThis);
