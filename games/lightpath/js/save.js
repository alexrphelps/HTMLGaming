(function initLightpathSave(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const CFG = Lightpath.CONFIG;

  // Games own their own persistence here, and the hub's SafeStorage is not available
  // inside the iframe, so guard every access and fall back to memory when storage is
  // missing or blocked (private browsing, disabled cookies, sandboxed frame).
  const memory = {};

  function readRaw(key) {
    try {
      const store = root.localStorage;
      if (!store) return memory[key];
      const value = store.getItem(key);
      return value === null || value === undefined ? memory[key] : value;
    } catch (error) {
      return memory[key];
    }
  }

  function writeRaw(key, value) {
    memory[key] = value;
    try {
      if (root.localStorage) root.localStorage.setItem(key, value);
    } catch (error) {
      // Memory copy already holds it; nothing else to do.
    }
  }

  function clearRaw(key) {
    delete memory[key];
    try {
      if (root.localStorage) root.localStorage.removeItem(key);
    } catch (error) {
      // Nothing to do.
    }
  }

  // Every parse and every stringify goes through this, so a malformed payload or a
  // stringify that trips over a cycle degrades to a fallback instead of throwing out of
  // the render loop.
  function safely(operation, fallback) {
    try {
      return operation();
    } catch (error) {
      return fallback;
    }
  }

  function positiveInt(value, fallback) {
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed) || parsed < 1) return fallback;
    return parsed;
  }

  function countOf(value) {
    const parsed = Math.floor(Number(value));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  function amountOf(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  function oneOf(value, allowed, fallback) {
    return allowed.indexOf(value) >= 0 ? value : fallback;
  }

  function newSeedBase() {
    return Math.floor(Math.random() * 1000000000) + 1;
  }

  function stringList(value, limit) {
    if (!Array.isArray(value)) return [];
    const out = [];
    for (let i = 0; i < value.length && out.length < limit; i += 1) {
      const item = value[i];
      if (typeof item === 'string' && item && out.indexOf(item) < 0) out.push(item);
    }
    return out;
  }

  function defaultModeRecord() {
    return { bestLevel: 0, bestScore: 0, bestSurvivedMs: 0 };
  }

  function defaultModes() {
    const modes = {};
    CFG.modeIds.forEach(id => {
      modes[id] = defaultModeRecord();
    });
    return modes;
  }

  function defaultStats() {
    return {
      totalPlayMs: 0,
      solves: 0,
      fails: 0,
      byTier: {},
      byGrid: {},
      byMechanic: {},
      recent: []
    };
  }

  function defaults() {
    return {
      version: CFG.saveVersion,
      savedAt: 0,
      progress: {
        seedBase: newSeedBase(),
        level: 1,
        bestLevel: 0,
        solvedCount: 0,
        nonce: 0,
        seenMechanics: []
      },
      settings: { tier: 'standard', mode: 'endless' },
      meta: { combo: 0, comboBest: 0, totalScore: 0, bestScore: 0, undoCarry: 0 },
      modes: defaultModes(),
      stats: defaultStats()
    };
  }

  function readProgress(raw, fallback) {
    const source = raw || {};
    return {
      seedBase: positiveInt(source.seedBase, fallback.seedBase),
      level: positiveInt(source.level, 1),
      bestLevel: countOf(source.bestLevel),
      solvedCount: countOf(source.solvedCount),
      // Re-rolled boards have to survive a reload too, or reopening the page would
      // silently hand back the board the player chose to replace.
      nonce: countOf(source.nonce),
      seenMechanics: stringList(source.seenMechanics, 32)
    };
  }

  function readSettings(raw) {
    const source = raw || {};
    return {
      tier: oneOf(source.tier, CFG.tierIds, 'standard'),
      mode: oneOf(source.mode, CFG.modeIds, 'endless')
    };
  }

  function readMeta(raw) {
    const source = raw || {};
    return {
      combo: countOf(source.combo),
      comboBest: countOf(source.comboBest),
      totalScore: countOf(source.totalScore),
      bestScore: countOf(source.bestScore),
      undoCarry: countOf(source.undoCarry)
    };
  }

  function readModes(raw) {
    const source = raw || {};
    const modes = {};
    CFG.modeIds.forEach(id => {
      const entry = source[id] || {};
      modes[id] = {
        bestLevel: countOf(entry.bestLevel),
        bestScore: countOf(entry.bestScore),
        bestSurvivedMs: amountOf(entry.bestSurvivedMs)
      };
    });
    return modes;
  }

  // Aggregate buckets are keyed by ids the game invents (tier names, grid shapes, mechanic
  // ids), so the keys cannot be whitelisted the way modes and tiers can. They are instead
  // length-capped and count-capped, which bounds the payload whatever ends up in storage.
  function readBuckets(raw, shape, limit) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    const keys = Object.keys(source).slice(0, limit);
    keys.forEach(key => {
      if (typeof key !== 'string' || key.length > 24) return;
      out[key] = shape(source[key] || {});
    });
    return out;
  }

  function tierBucket(entry) {
    return {
      solves: countOf(entry.solves),
      fails: countOf(entry.fails),
      moves: countOf(entry.moves),
      cells: countOf(entry.cells),
      par: countOf(entry.par),
      ms: amountOf(entry.ms),
      bestScore: countOf(entry.bestScore)
    };
  }

  function mechanicBucket(entry) {
    return { solves: countOf(entry.solves), fails: countOf(entry.fails) };
  }

  function readRecent(raw) {
    if (!Array.isArray(raw)) return [];
    const limit = CFG.stats.recentLimit;
    const out = [];
    for (let i = 0; i < raw.length && out.length < limit; i += 1) {
      const entry = raw[i];
      if (!entry || typeof entry !== 'object') continue;
      out.push({
        level: countOf(entry.level),
        mode: oneOf(entry.mode, CFG.modeIds, 'endless'),
        tier: oneOf(entry.tier, CFG.tierIds, 'standard'),
        cells: countOf(entry.cells),
        par: countOf(entry.par),
        moves: countOf(entry.moves),
        elapsedMs: amountOf(entry.elapsedMs),
        total: countOf(entry.total),
        outcome: entry.outcome === 'solved' ? 'solved' : 'failed',
        at: amountOf(entry.at)
      });
    }
    return out;
  }

  function readStats(raw) {
    const source = raw || {};
    return {
      totalPlayMs: amountOf(source.totalPlayMs),
      solves: countOf(source.solves),
      fails: countOf(source.fails),
      byTier: readBuckets(source.byTier, tierBucket, CFG.tierIds.length),
      // Grid buckets are plain counts rather than objects, so the shared reader is handed a
      // shape that returns a number.
      byGrid: readBuckets(source.byGrid, entry => countOf(entry), 40),
      byMechanic: readBuckets(source.byMechanic, mechanicBucket, 16),
      recent: readRecent(source.recent)
    };
  }

  function normalize(raw) {
    const base = defaults();
    return {
      version: CFG.saveVersion,
      savedAt: amountOf(raw.savedAt),
      progress: readProgress(raw.progress, base.progress),
      settings: readSettings(raw.settings),
      meta: readMeta(raw.meta),
      modes: readModes(raw.modes),
      stats: readStats(raw.stats)
    };
  }

  // Players who saved before the envelope existed keep their ladder position: the five flat
  // v1 fields map straight onto `progress`, and everything else starts at its default.
  function migrateLegacy() {
    const raw = readRaw(CFG.storageKey);
    if (!raw) return defaults();

    const parsed = safely(() => JSON.parse(raw), null);
    if (!parsed || typeof parsed !== 'object') return defaults();

    const envelope = defaults();
    envelope.progress = readProgress(parsed, envelope.progress);
    return envelope;
  }

  function read() {
    const raw = readRaw(CFG.saveKey);
    if (!raw) return migrateLegacy();

    const parsed = safely(() => JSON.parse(raw), null);
    // Corrupt v2 data still leaves the untouched v1 payload as a better guess than nothing.
    if (!parsed || typeof parsed !== 'object') return migrateLegacy();
    // A payload written by a newer build cannot be interpreted field by field, because the
    // fields may have changed meaning. Starting clean is the only honest option.
    if (parsed.version !== CFG.saveVersion) return defaults();

    return normalize(parsed);
  }

  function write(envelope) {
    const payload = safely(() => JSON.stringify(envelope), null);
    if (payload === null) return false;
    writeRaw(CFG.saveKey, payload);
    return true;
  }

  function clear() {
    clearRaw(CFG.saveKey);
  }

  Lightpath.Save = {
    read,
    write,
    clear,
    defaults,
    defaultStats,
    defaultModes,
    normalize,
    safely,
    newSeedBase,
    positiveInt,
    countOf,
    amountOf,
    oneOf
  };
})(typeof window !== 'undefined' ? window : globalThis);
