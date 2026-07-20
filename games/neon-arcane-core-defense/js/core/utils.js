(function installNeonArcaneCoreDefenseUtils(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;
  const ROMANS = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const displaySeconds = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${minutes}:${displaySeconds}`;
  }

  function roman(value) {
    if (value > 10) return `X+${value - 10}`;
    return ROMANS[Math.min(10, value)] || String(value);
  }

  function weightedChoice(items, rng, getWeight) {
    const weightOf = getWeight || (item => item.weight);
    const total = items.reduce((sum, item) => sum + weightOf(item), 0);
    let roll = rng.range(total);

    for (const item of items) {
      roll -= weightOf(item);
      if (roll <= 0) return item;
    }

    return items[0];
  }

  acd.TAU = Math.PI * 2;
  acd.clamp = clamp;
  acd.distance = distance;
  acd.formatTime = formatTime;
  acd.roman = roman;
  acd.weightedChoice = weightedChoice;
})(typeof window !== 'undefined' ? window : globalThis);
