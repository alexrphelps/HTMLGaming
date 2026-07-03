(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;

  class Rng {
    constructor(seed) {
      this.seed = (seed >>> 0) || 1;
    }

    next() {
      this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
      return this.seed / 4294967296;
    }

    range(min, max) {
      return min + (max - min) * this.next();
    }

    int(min, max) {
      return Math.floor(this.range(min, max + 1));
    }

    pick(items) {
      return items[Math.floor(this.next() * items.length)] || items[0];
    }

    weighted(items, weightFn) {
      const total = items.reduce((sum, item) => sum + Math.max(0, weightFn(item)), 0);
      if (total <= 0) return this.pick(items);
      let roll = this.next() * total;
      for (const item of items) {
        roll -= Math.max(0, weightFn(item));
        if (roll <= 0) return item;
      }
      return items[items.length - 1];
    }
  }

  acd.Rng = Rng;
})(typeof window !== 'undefined' ? window : globalThis);
