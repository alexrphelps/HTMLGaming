(function initAtcSimCareer(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // The player's persistent career: a running record of shifts flown, plus the tier progression
  // built on top of it (design doc S6/S7/S9). The event log is deliberately NOT what this reads -
  // it summarises the already-computed debrief `report` for each shift, one entry per shift, not
  // a replay of what happened during it (that's Phase 7's job, on a different data path).
  //
  // This module owns pure tier/streak bookkeeping, but in practice also stores a handful of
  // fields career/shiftPlan.js is the real owner of (academyComplete, shiftIndexInTier,
  // careerAtCap, airport, airportsWorked) - shiftPlan.js reads and writes them through this
  // record because they need to persist alongside it, not because record.js interprets them.
  //
  // Persisted to localStorage under CONFIG.storageKey, mirroring tutorial.js's read/write pattern
  // exactly: a try/catch around localStorage with an in-memory fallback, so a blocked or private
  // session still gets a working (just non-persistent) career for that page load.

  // Shared with career/shiftPlan.js's AIRPORTS_WORKED_LIMIT via CONFIG.career.historyLimit -
  // both cap a capped-history array of the same shape and are meant to move together.
  const HISTORY_LIMIT = (AtcSim.CONFIG && AtcSim.CONFIG.career && AtcSim.CONFIG.career.historyLimit) || 20;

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

  // Display names for ScenarioSchema.TIERS - plain titleCase reads oddly for the acronym tiers
  // ("Cpc"), and the design doc's own tier names (S7) differ slightly from the schema's lowercase
  // ids.
  const TIER_LABELS = {
    academy: 'Academy',
    developmental: 'Developmental',
    cpc: 'CPC',
    supervisor: 'Supervisor',
    manager: 'Facility Manager'
  };

  // A tier added to ScenarioSchema.TIERS without a matching label here would otherwise degrade
  // silently to the raw id via tierLabel's `|| tier` fallback - warn loudly instead so the gap
  // gets fixed here rather than discovered in the UI.
  if (AtcSim.ScenarioSchema) {
    AtcSim.ScenarioSchema.TIERS.forEach(tier => {
      if (!Object.prototype.hasOwnProperty.call(TIER_LABELS, tier)) {
        console.warn('⚠️ ATC Sim: tier "' + tier + '" has no display label in career/record.js TIER_LABELS');
      }
    });
  }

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
      history: [],
      // career/shiftPlan.js's own state: has the Academy lesson been flown yet, how far into the
      // current tier's roster the player is, and whether they have settled at the end of the
      // current facility's top roster with nothing further to promote into.
      academyComplete: false,
      shiftIndexInTier: 0,
      careerAtCap: false,
      // Which position the player works (scenarios/schema.js's DISCIPLINES). Null means "not
      // chosen yet" - the Academy is shared across all three (design doc S3), so the choice is
      // only made once it is finished, and career/shiftPlan.js's needsDisciplineChoice() is what
      // routes boot.js to the selection screen.
      discipline: null,
      // Which facility (js/data/airports.js id) the player currently works, and a capped history
      // of every facility they have been hired at - career/shiftPlan.js's jobBoard()/applyForJob()
      // read this to decide what postings are open and to measure "passes since hire" against the
      // current entry. Mirrors `history`'s cap-and-append style exactly.
      airport: 'RDG',
      airportsWorked: [{ airport: 'RDG', hiredAtShift: 0, tierAtHire: 'developmental', passesAtHire: 0 }]
    };
  }

  // Numeric counters that must be finite, non-negative numbers or the record is treated as
  // corrupt for that field and reset to its default - a NaN here would otherwise silently
  // freeze progression forever (NaN >= threshold is always false).
  const NUMERIC_FIELDS = ['careersStarted', 'shiftsFlown', 'passes', 'marginals', 'fails',
    'consecutivePasses', 'consecutiveFails', 'shiftIndexInTier'];

  function isValidHistoryEntry(entry) {
    return !!entry && typeof entry === 'object' && typeof entry.outcome === 'string';
  }

  function isValidAirportsWorkedEntry(entry) {
    return !!entry && typeof entry === 'object' && typeof entry.airport === 'string';
  }

  // Reconciles an arbitrary parsed object against `defaults()` field-by-field, so a save from an
  // older saveVersion or one with a corrupted/missing/mistyped field degrades gracefully to a
  // default for just that field rather than discarding the whole career. This is deliberately a
  // straight field-shape reconciliation rather than version-specific migration steps - safe as
  // long as field names are only ever added to, never repurposed, across saveVersion bumps.
  function sanitize(parsed) {
    const base = defaults();
    if (!parsed || typeof parsed !== 'object') return base;

    const record = Object.assign({}, base);

    if (typeof parsed.tier === 'string') record.tier = parsed.tier;
    if (typeof parsed.retraining === 'boolean') record.retraining = parsed.retraining;
    if (typeof parsed.terminated === 'boolean') record.terminated = parsed.terminated;
    if (typeof parsed.academyComplete === 'boolean') record.academyComplete = parsed.academyComplete;
    if (typeof parsed.careerAtCap === 'boolean') record.careerAtCap = parsed.careerAtCap;
    // Validated against the real airport registry, not just typeof - a corrupted/hand-edited save
    // that names an unknown airport would otherwise leave `record.airport` permanently disagreeing
    // with what Airports.get() actually resolves and renders everywhere else.
    const knownAirports = AtcSim.Airports && AtcSim.Airports.AIRPORTS;
    if (typeof parsed.airport === 'string' && knownAirports &&
      Object.prototype.hasOwnProperty.call(knownAirports, parsed.airport.toUpperCase())) {
      record.airport = parsed.airport.toUpperCase();
    }

    // Validated against the discipline registry for the same reason `airport` is above. The
    // fallback is a migration, not a default: a save written before disciplines existed but with
    // a career already under way *is* a Tower career, and sending it to the selection screen
    // would throw away a roster position, tier and facility that all still mean what they meant.
    // Only a save that never got past the Academy legitimately has no discipline yet.
    const knownDisciplines = (AtcSim.ScenarioSchema && AtcSim.ScenarioSchema.DISCIPLINES) || [];
    if (typeof parsed.discipline === 'string' && knownDisciplines.indexOf(parsed.discipline) !== -1) {
      record.discipline = parsed.discipline;
    } else if (record.academyComplete || (typeof parsed.shiftsFlown === 'number' && parsed.shiftsFlown > 0)) {
      record.discipline = 'tower';
    }

    NUMERIC_FIELDS.forEach(field => {
      const value = parsed[field];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        record[field] = value;
      }
    });

    record.history = Array.isArray(parsed.history)
      ? parsed.history.filter(isValidHistoryEntry).slice(-HISTORY_LIMIT)
      : [];

    record.airportsWorked = Array.isArray(parsed.airportsWorked)
      ? parsed.airportsWorked.filter(isValidAirportsWorkedEntry).slice(-HISTORY_LIMIT)
      : base.airportsWorked;
    if (record.airportsWorked.length === 0) record.airportsWorked = base.airportsWorked;

    record.saveVersion = saveVersion();
    return record;
  }

  function load(storageRoot) {
    try {
      const store = storageRoot && storageRoot.localStorage;
      const raw = store ? store.getItem(key()) : memory[key()];
      if (!raw) return defaults();
      const parsed = JSON.parse(raw);
      return sanitize(parsed);
    } catch (error) {
      // Either localStorage threw (blocked/private browsing) or the stored JSON was corrupt -
      // either way, fall back to whatever the in-memory copy holds (also sanitized), or a fresh
      // career if there isn't one.
      try {
        const cached = memory[key()];
        return cached ? sanitize(JSON.parse(cached)) : defaults();
      } catch (innerError) {
        return defaults();
      }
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
