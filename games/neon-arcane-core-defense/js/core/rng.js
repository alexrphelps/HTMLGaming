(function installNeonArcaneCoreDefenseRng(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;

  function normalizeSeed(seed) {
    if (seed === undefined || seed === null) return Date.now() >>> 0;
    if (typeof seed === 'number') return seed >>> 0;

    let hash = 2166136261;
    const text = String(seed);
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    return hash >>> 0;
  }

  function createRng(seed) {
    let state = normalizeSeed(seed) || 1;

    function random() {
      state = Math.imul(1664525, state) + 1013904223;
      return (state >>> 0) / 4294967296;
    }

    return {
      random,
      range(max = 1, min = 0) {
        return min + random() * (max - min);
      },
      int(max, min = 0) {
        return Math.floor(this.range(max, min));
      },
      pick(items) {
        return items[this.int(items.length)];
      },
      id(prefix = 'id') {
        return `${prefix}-${Math.floor(random() * 0xffffffff).toString(36)}`;
      }
    };
  }

  acd.createRng = createRng;
})(typeof window !== 'undefined' ? window : globalThis);
