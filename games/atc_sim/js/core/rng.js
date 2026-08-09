(function initAtcSimRng(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  function hashSeed(seed) {
    if (typeof seed === 'number' && Number.isFinite(seed)) {
      return Math.floor(Math.abs(seed)) % 4294967296;
    }
    const text = String(seed === undefined || seed === null ? 'atc_sim' : seed);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  // Mulberry32, the same seeded generator the other GameHub games ship. Every non-deterministic
  // choice in the sim (read-back errors, pilot request timing, spawn jitter) must draw from one
  // of these rather than Math.random, so that a run can be reproduced from its seed. That is
  // what makes the Phase 7 incident replay possible and the sim tests stable.
  function createRng(seed) {
    const initial = hashSeed(seed);
    let state = initial;

    function next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    }

    function int(maxExclusive) {
      if (maxExclusive <= 0) return 0;
      return Math.floor(next() * maxExclusive);
    }

    function range(minInclusive, maxInclusive) {
      if (maxInclusive <= minInclusive) return minInclusive;
      return minInclusive + int(maxInclusive - minInclusive + 1);
    }

    function chance(probability) {
      return next() < probability;
    }

    function pick(list) {
      if (!list || list.length === 0) return undefined;
      return list[int(list.length)];
    }

    function shuffle(list) {
      const copy = list.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = int(i + 1);
        const swap = copy[i];
        copy[i] = copy[j];
        copy[j] = swap;
      }
      return copy;
    }

    return { next, int, range, chance, pick, shuffle, seed: initial };
  }

  AtcSim.Rng = { create: createRng, hashSeed };
})(typeof window !== 'undefined' ? window : globalThis);
