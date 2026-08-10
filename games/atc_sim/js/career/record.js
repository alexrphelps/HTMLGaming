(function initAtcSimCareer(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // The player's persistent career: a running record of shifts flown, plus the tier progression
  // built on top of it (design doc S6/S7/S9). The event log is deliberately NOT what this reads -
  // it summarises the already-computed debrief `report` for each shift, one entry per shift, not
  // a replay of what happened during it (that's Phase 7's job, on a different data path).
  //
  // Persisted to localStorage under CONFIG.storageKey, mirroring tutorial.js's read/write pattern
  // exactly: a try/catch around localStorage with an in-memory fallback, so a blocked or private
  // session still gets a working (just non-persistent) career for that page load.

  const HISTORY_LIMIT = 20;

  // Three clean shifts in a row is enough to show the pattern isn't luck, without making
  // promotion feel arbitrarily slow for a first pass at these numbers.
  const PROMOTE_AFTER = 3;
  // Two fails in a row is a real pattern (one bad shift alone is noise) - retraining is a notice,
  // not a punishment, so it triggers well before termination.
  const RETRAIN_AFTER = 2;
  // Two full retraining cycles' worth of continued failure - chosen as a multiple of
  // RETRAIN_AFTER so the two thresholds visibly relate to each other rather than being two
  // unrelated magic numbers.
  const TERMINATE_AFTER = 4;

  // Display names for TIERS - plain titleCase reads oddly for the acronym tiers ("Cpc"), and the
  // design doc's own tier names (S7) differ slightly from the schema's lowercase ids.
  const TIER_LABELS = {
    academy: 'Academy',
    developmental: 'Developmental',
    cpc: 'CPC',
    supervisor: 'Supervisor',
    manager: 'Facility Manager'
  };

  function tierLabel(tier) {
    return TIER_LABELS[tier] || tier;
  }

  const memory = {};

  function key() {
    return (AtcSim.CONFIG && AtcSim.CONFIG.storageKey) || 'atc_sim:save:v1';
  }

  function saveVersion() {
    return (AtcSim.CONFIG && AtcSim.CONFIG.saveVersion) || 1;
  }

  // 'academy' is lesson content (the Phase 2 Academy scenario's own tier), not a career-
  // progression rung - a player flying live shifts starts one step past it.
  function defaults() {
    return {
      saveVersion: saveVersion(),
      tier: 'developmental',
      careersStarted: 1,
      shiftsFlown: 0,
      passes: 0,
      marginals: 0,
      fails: 0,
      consecutivePasses: 0,
      consecutiveFails: 0,
      retraining: false,
      terminated: false,
      history: []
    };
  }

  function load(storageRoot) {
    try {
      const store = storageRoot && storageRoot.localStorage;
      const raw = store ? store.getItem(key()) : memory[key()];
      if (!raw) return defaults();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.saveVersion !== saveVersion()) return defaults();
      return parsed;
    } catch (error) {
      // Either localStorage threw (blocked/private browsing) or the stored JSON was corrupt -
      // either way, a fresh career is the safe fallback rather than a broken one.
      const cached = memory[key()];
      return cached ? JSON.parse(cached) : defaults();
    }
  }

  function save(storageRoot, record) {
    const json = JSON.stringify(record);
    memory[key()] = json;
    try {
      if (storageRoot && storageRoot.localStorage) storageRoot.localStorage.setItem(key(), json);
    } catch (error) {
      // Memory copy already holds it; nothing else to do.
    }
  }

  function cappedHistory(history, entry) {
    const next = history.concat([entry]);
    return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
  }

  // Advances the tier/retraining/termination state per the record's own updated counters. Pure,
  // called internally by recordShift so game.js has a single entry point to call.
  function applyProgression(record) {
    const TIERS = AtcSim.ScenarioSchema.TIERS;
    const next = Object.assign({}, record);
    let narrative = null;

    if (next.terminated) return { record: next, narrative: null };

    if (next.consecutivePasses >= PROMOTE_AFTER) {
      const index = TIERS.indexOf(next.tier);
      const promoted = index >= 0 && index < TIERS.length - 1;
      if (promoted) {
        next.tier = TIERS[index + 1];
        narrative = { kind: 'promoted', tier: next.tier };
      }
      next.consecutivePasses = 0;
    }

    if (next.consecutiveFails >= TERMINATE_AFTER) {
      next.terminated = true;
      next.retraining = false;
      narrative = { kind: 'terminated', tier: next.tier };
    } else if (next.consecutiveFails >= RETRAIN_AFTER) {
      next.retraining = true;
      narrative = { kind: 'retraining', tier: next.tier };
    }

    return { record: next, narrative };
  }

  // Pure: never mutates `record`. Returns { record, narrative } - narrative is null when nothing
  // tier-worthy happened this shift, otherwise { kind: 'promoted'|'retraining'|'terminated', tier }.
  function recordShift(record, report, scenario, world) {
    const base = Object.assign({}, record);
    base.shiftsFlown += 1;

    const entry = {
      scenarioId: scenario ? scenario.id : null,
      outcome: report.outcome,
      overall: report.scores.overall,
      safety: report.scores.safety,
      efficiency: report.scores.efficiency,
      professionalism: report.scores.professionalism,
      simTime: world ? world.simTime : null,
      recordedAt: Date.now()
    };
    base.history = cappedHistory(base.history, entry);

    if (base.terminated) {
      // A terminated career is frozen state - it takes resetCareer(), not another shift, to
      // move again.
      return { record: base, narrative: null };
    }

    if (report.outcome === 'pass') {
      base.passes += 1;
      base.consecutivePasses += 1;
      base.consecutiveFails = 0;
      if (base.retraining) base.retraining = false;
    } else if (report.outcome === 'fail') {
      base.fails += 1;
      base.consecutiveFails += 1;
      base.consecutivePasses = 0;
    } else {
      // 'marginal' neither continues nor breaks either streak.
      base.marginals += 1;
      base.consecutivePasses = 0;
      base.consecutiveFails = 0;
    }

    return applyProgression(base);
  }

  // "New Game+": a fresh career, but careersStarted keeps counting how many the player has run.
  function resetCareer(record) {
    return Object.assign(defaults(), { careersStarted: (record.careersStarted || 1) + 1 });
  }

  AtcSim.Career = { defaults, load, save, recordShift, resetCareer, tierLabel };
})(typeof window !== 'undefined' ? window : globalThis);
