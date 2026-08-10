(function initLightpathState(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const CFG = Lightpath.CONFIG;
  const Save = Lightpath.Save;

  // Persisted progress stays *flat* on the runtime state even though the serialized envelope
  // nests it. `seedFor` and every existing consumer read these fields directly, so keeping
  // them flat means the board a given save produces is unchanged by the move to v2.
  function create() {
    const saved = Save.read();
    const progress = saved.progress;

    return {
      seedBase: progress.seedBase,
      level: progress.level,
      bestLevel: progress.bestLevel,
      solvedCount: progress.solvedCount,
      // Bumped by "New Board" so the same level can be re-rolled into a fresh puzzle.
      nonce: progress.nonce,
      // Mechanic ids the player has already been introduced to, so each one announces
      // itself exactly once across the whole save.
      seenMechanics: progress.seenMechanics.slice(),

      tier: saved.settings.tier,
      mode: saved.settings.mode,

      combo: saved.meta.combo,
      comboBest: saved.meta.comboBest,
      totalScore: saved.meta.totalScore,
      bestScore: saved.meta.bestScore,
      undoCarry: saved.meta.undoCarry,

      modes: saved.modes,
      stats: saved.stats,

      puzzle: null,
      path: null,
      status: 'playing',
      // `moves` counts every action including rewinds, which is what the HUD shows.
      // `steps` counts only forward extensions and `undos` only rewind actions, because
      // scoring needs to tell a long route apart from a heavily retraced one.
      moves: 0,
      steps: 0,
      undos: 0,
      score: 0,
      lastRound: null,
      solvedAt: 0,
      // Time on the current round, and lifetime time actually spent playing. Both are fed
      // from the render clock rather than wall time, so a backgrounded tab adds nothing.
      elapsedMs: 0,
      playMs: saved.stats.totalPlayMs,
      savedAtMs: 0,

      // Mode-specific runtime state. Neither survives a reload - a fresh clock and a fresh
      // study window are both simpler and more honest than trying to resume either mid-way.
      timeAttack: null,
      prediction: null
    };
  }

  // The five flat progress fields, for callers that only care about ladder position.
  function load() {
    const progress = Save.read().progress;
    return {
      seedBase: progress.seedBase,
      level: progress.level,
      bestLevel: progress.bestLevel,
      solvedCount: progress.solvedCount,
      nonce: progress.nonce
    };
  }

  function toEnvelope(state) {
    const stats = state.stats || Save.defaultStats();
    stats.totalPlayMs = state.playMs;

    return {
      version: CFG.saveVersion,
      savedAt: state.savedAtMs,
      progress: {
        seedBase: state.seedBase,
        level: state.level,
        bestLevel: state.bestLevel,
        solvedCount: state.solvedCount,
        nonce: state.nonce,
        seenMechanics: state.seenMechanics
      },
      settings: { tier: state.tier, mode: state.mode },
      meta: {
        combo: state.combo,
        comboBest: state.comboBest,
        totalScore: state.totalScore,
        bestScore: state.bestScore,
        undoCarry: state.undoCarry
      },
      modes: state.modes,
      stats: stats
    };
  }

  function save(state) {
    state.savedAtMs = state.playMs;
    return Save.write(toEnvelope(state));
  }

  // Called from the render loop, so it must not touch storage on every frame. Round
  // resolution always calls `save` directly; this only exists so a long unbroken session
  // does not lose its accumulated play time if the tab is closed mid-puzzle.
  function saveThrottled(state) {
    if (state.playMs - state.savedAtMs < CFG.persistence.throttleMs) return false;
    return save(state);
  }

  function resetProgress(state) {
    Save.clear();
    const fresh = Save.defaults();

    state.seedBase = fresh.progress.seedBase;
    state.level = 1;
    state.bestLevel = 0;
    state.solvedCount = 0;
    state.nonce = 0;
    state.seenMechanics = [];
    state.combo = 0;
    state.comboBest = 0;
    state.totalScore = 0;
    state.bestScore = 0;
    state.undoCarry = 0;
    state.modes = fresh.modes;
    state.stats = fresh.stats;
    state.score = 0;
    state.lastRound = null;
    state.playMs = 0;
    state.savedAtMs = 0;
    state.elapsedMs = 0;
    return state;
  }

  // Deterministic per level, so leaving and returning to a level - or reloading the
  // page - rebuilds exactly the same board.
  function seedFor(state, level) {
    return (state.seedBase * 8191 + level * 131 + state.nonce * 7919) >>> 0;
  }

  Lightpath.State = { create, load, save, saveThrottled, resetProgress, seedFor };
})(typeof window !== 'undefined' ? window : globalThis);
