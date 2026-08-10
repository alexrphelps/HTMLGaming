(function initRingfallRng(root) {
  'use strict';

  const Ringfall = root.Ringfall;

  // Mulberry32 - small, fast, deterministic when seeded.
  function createRng(seed) {
    let a = (seed >>> 0) || Math.floor(Math.random() * 0xffffffff);

    function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    return {
      next,
      int(minInclusive, maxInclusive) {
        return minInclusive + Math.floor(next() * (maxInclusive - minInclusive + 1));
      },
      rollDie(sides) {
        return this.int(1, sides);
      },
      pick(list) {
        return list[this.int(0, list.length - 1)];
      },
      // Weighted pick: entries is [{weight, ...}]
      weightedPick(entries) {
        const total = entries.reduce((sum, e) => sum + e.weight, 0);
        let roll = next() * total;
        for (const entry of entries) {
          roll -= entry.weight;
          if (roll <= 0) return entry;
        }
        return entries[entries.length - 1];
      },
      shuffle(list) {
        const arr = list.slice();
        for (let i = arr.length - 1; i > 0; i--) {
          const j = this.int(0, i);
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
      }
    };
  }

  Ringfall.createRng = createRng;
})(typeof window !== 'undefined' ? window : globalThis);
