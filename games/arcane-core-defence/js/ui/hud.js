(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;

  function percent(value, max) {
    if (!max) return 0;
    return Math.max(0, Math.min(100, (value / max) * 100));
  }

  function formatTime(seconds) {
    const total = Math.floor(seconds);
    const minutes = Math.floor(total / 60);
    return `${minutes}:${String(total % 60).padStart(2, '0')}`;
  }

  function updateHud(app) {
    const state = app.state;
    const dom = app.dom;
    if (!state || !dom) return;
    dom.buildTitle.textContent = acd.deriveBuildTitle(state);
    dom.hpMeter.style.width = `${percent(state.tower.hp, state.tower.maxHp)}%`;
    dom.shieldMeter.style.width = `${percent(state.tower.shield, state.tower.maxShield)}%`;
    dom.xpMeter.style.width = `${percent(state.xp, state.xpToNext)}%`;
    dom.runStats.textContent = [
      `Time ${formatTime(state.time)}`,
      `Level ${state.level}`,
      `Kills ${state.kills}`,
      `Bosses ${state.bossesDefeated}`,
      `Upgrades ${state.upgradeCount}`
    ].join('  ');

    while (dom.mutationStrip.firstChild) dom.mutationStrip.removeChild(dom.mutationStrip.firstChild);
    state.mutations.slice(-4).forEach(mutation => {
      const chip = app.document.createElement('span');
      chip.textContent = mutation.name;
      dom.mutationStrip.appendChild(chip);
    });
  }

  acd.formatTime = formatTime;
  acd.updateHud = updateHud;
})(typeof window !== 'undefined' ? window : globalThis);
