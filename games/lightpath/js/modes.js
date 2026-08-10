(function initLightpathModes(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const CFG = Lightpath.CONFIG;

  const DEFAULT_MODE = 'endless';
  const DEFAULT_TIER = 'standard';

  function modeFor(id) {
    return CFG.modes[id] || CFG.modes[DEFAULT_MODE];
  }

  function tierFor(id) {
    return CFG.tiers[id] || CFG.tiers[DEFAULT_TIER];
  }

  // The one view-model every consumer reads. The HUD, the control buttons and the key
  // handlers all ask this rather than testing `state.mode` themselves, so adding a mode never
  // means hunting for the places that need a new branch.
  function rulesFor(state) {
    return modeFor(state && state.mode);
  }

  function tierRulesFor(state) {
    return tierFor(state && state.tier);
  }

  function isModeId(id) {
    return CFG.modeIds.indexOf(id) >= 0 && Boolean(CFG.modes[id]);
  }

  function isTierId(id) {
    return CFG.tierIds.indexOf(id) >= 0 && Boolean(CFG.tiers[id]);
  }

  // Only modes whose behaviour actually exists are offered. The rest stay in config as inert
  // data until the phase that implements them flips `available`.
  function availableModes() {
    return CFG.modeIds.map(modeFor).filter(mode => mode.available);
  }

  function allTiers() {
    return CFG.tierIds.map(tierFor);
  }

  function scoreMultiplier(state) {
    const rules = tierRulesFor(state);
    return rules.scoreMultiplier > 0 ? rules.scoreMultiplier : 1;
  }

  // Whether a control is offered at all in the current mode. Undo in No Mistakes is not
  // "disabled because there is nothing to undo" - it does not exist.
  function allows(state, action) {
    const rules = rulesFor(state);
    if (action === 'undo') return rules.allowUndo !== false;
    if (action === 'reset') return rules.allowReset !== false;
    if (action === 'reroll') return rules.allowReroll !== false;
    return true;
  }

  // Bootstrap check in the spirit of the content linter in Neon Arcane Core Defense: catch a
  // mode or tier table that has drifted out of step with its id list at load time, rather
  // than as a mystery fallback in play. Returns the problems it found.
  function validateDefinitions() {
    const problems = [];
    const required = ['label', 'blurb', 'ladder'];

    CFG.modeIds.forEach(id => {
      const mode = CFG.modes[id];
      if (!mode) {
        problems.push('mode id "' + id + '" has no definition');
        return;
      }
      if (mode.id !== id) problems.push('mode "' + id + '" disagrees with its own id "' + mode.id + '"');
      required.forEach(key => {
        if (!mode[key]) problems.push('mode "' + id + '" is missing ' + key);
      });
      if (mode.timed && !(mode.startMs > 0)) {
        problems.push('mode "' + id + '" is timed but has no startMs');
      }
    });

    Object.keys(CFG.modes).forEach(id => {
      if (CFG.modeIds.indexOf(id) < 0) problems.push('mode "' + id + '" is defined but not listed in modeIds');
    });

    CFG.tierIds.forEach(id => {
      const tier = CFG.tiers[id];
      if (!tier) {
        problems.push('tier id "' + id + '" has no definition');
        return;
      }
      if (!(tier.wallScale > 0)) problems.push('tier "' + id + '" has a non-positive wallScale');
      if (!(tier.scoreMultiplier > 0)) problems.push('tier "' + id + '" has a non-positive scoreMultiplier');
      if (!Number.isInteger(tier.sizeShift)) problems.push('tier "' + id + '" has a non-integer sizeShift');
    });

    const standard = CFG.tiers[DEFAULT_TIER];
    // The curve is authored against standard, so anything else here would silently reshape
    // every board and every existing best.
    if (standard && (standard.wallScale !== 1 || standard.sizeShift !== 0 || standard.scoreMultiplier !== 1)) {
      problems.push('tier "standard" must be an exact identity transform');
    }
    if (!CFG.modes[DEFAULT_MODE] || !CFG.modes[DEFAULT_MODE].available) {
      problems.push('the default mode must be available');
    }

    return problems;
  }

  Lightpath.Modes = {
    DEFAULT_MODE,
    DEFAULT_TIER,
    modeFor,
    tierFor,
    rulesFor,
    tierRulesFor,
    isModeId,
    isTierId,
    availableModes,
    allTiers,
    scoreMultiplier,
    allows,
    validateDefinitions
  };
})(typeof window !== 'undefined' ? window : globalThis);
