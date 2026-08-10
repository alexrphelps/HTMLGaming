(function initLightpathScore(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const CFG = Lightpath.CONFIG;

  // Scoring is one pure function of (board, trail, round context). Nothing here reads a
  // clock or a random source, so a given seed plus a given route always scores the same -
  // which is what makes the numbers testable and the leaderboard meaningful.

  function comboMultiplier(combo) {
    const rules = CFG.scoring.combo;
    const streak = Math.max(0, Math.floor(Number(combo) || 0));
    return Math.min(rules.max, 1 + streak * rules.step);
  }

  function routeOf(puzzle) {
    return puzzle.route || puzzle.solution || [];
  }

  // The shortest trail that can win: one step per cell after the first, plus an extra step
  // for every additional pass a bridge cell demands.
  function parSteps(puzzle) {
    const route = routeOf(puzzle);
    const length = route.length > 0 ? route.length : puzzle.activeCount;
    return Math.max(1, length - 1);
  }

  function baseFor(puzzle) {
    const rules = CFG.scoring;
    const walls = Array.isArray(puzzle.blocked) ? puzzle.blocked.length : 0;
    return rules.base + puzzle.activeCount * rules.perCell + walls * rules.perWall;
  }

  function efficiencyFor(puzzle, context) {
    const rules = CFG.scoring.efficiency;
    const extra = Math.max(0, context.steps - parSteps(puzzle));
    const penalty = Math.max(rules.minPoints, extra * rules.perExtraStep);
    // A solve with no rewind at all is the only way to earn the flat bonus, which is also
    // what feeds the undo carry-over.
    return penalty + (context.undos === 0 ? rules.perfectBonus : 0);
  }

  function speedFor(puzzle, context) {
    const rules = CFG.scoring.speed;
    const par = rules.parMsPerCell * puzzle.activeCount;
    if (par <= 0 || context.elapsedMs <= 0) return 0;
    if (context.elapsedMs >= par) return 0;
    return Math.round(rules.maxBonus * (1 - context.elapsedMs / par));
  }

  // Risk runes are scored from the board's annotations against the trail the player actually
  // drew. Boards without annotations contribute nothing, which is every board until the
  // risk mechanic unlocks.
  function riskFor(puzzle, path) {
    const annotations = puzzle.annotations;
    const entries = annotations && Array.isArray(annotations.risk) ? annotations.risk : [];
    if (entries.length === 0 || !path) return { bonus: 0, penalty: 0 };

    const evaluate = Lightpath.Annotate && Lightpath.Annotate.riskEarned;
    if (typeof evaluate !== 'function') return { bonus: 0, penalty: 0 };

    let bonus = 0;
    let penalty = 0;
    entries.forEach(entry => {
      if (evaluate(puzzle, path, entry)) bonus += entry.bonus;
      else penalty += CFG.scoring.risk.missPenalty;
    });
    return { bonus, penalty };
  }

  function mechanicFor(puzzle) {
    const rules = CFG.scoring.mechanicBonus;
    const active = Array.isArray(puzzle.mechanics) ? puzzle.mechanics : [];
    let total = 0;
    active.forEach(id => {
      total += rules[id] || 0;
    });
    return total;
  }

  function emptyRecord(puzzle, context) {
    return {
      level: context.level,
      mode: context.mode,
      tier: context.tier,
      cells: puzzle.activeCount,
      par: parSteps(puzzle),
      moves: context.moves,
      steps: context.steps,
      undos: context.undos,
      elapsedMs: context.elapsedMs,
      base: 0,
      efficiency: 0,
      speed: 0,
      riskBonus: 0,
      riskPenalty: 0,
      mechanicBonus: 0,
      extraPenalty: 0,
      combo: context.combo,
      multiplier: 0,
      total: 0,
      outcome: context.outcome,
      at: context.at || 0
    };
  }

  // A lost round scores nothing. The board is still recorded so solve rates and time played
  // stay honest, but there is no partial credit for reaching the diamond early.
  function forRound(puzzle, path, context) {
    const settings = {
      level: context.level,
      mode: context.mode,
      tier: context.tier,
      outcome: context.outcome,
      moves: Math.max(0, Math.floor(context.moves) || 0),
      steps: Math.max(0, Math.floor(context.steps) || 0),
      undos: Math.max(0, Math.floor(context.undos) || 0),
      elapsedMs: Math.max(0, Number(context.elapsedMs) || 0),
      combo: Math.max(0, Math.floor(context.combo) || 0),
      tierMultiplier: Number(context.tierMultiplier) > 0 ? Number(context.tierMultiplier) : 1,
      at: Math.max(0, Number(context.at) || 0),
      // A flat, mode-specific cost accrued during play - currently only Prediction's penalty
      // for bumping a concealed void. Always zero or negative; never a bonus in disguise.
      extraPenalty: Math.min(0, Number(context.penalty) || 0)
    };

    if (settings.outcome !== 'solved') return emptyRecord(puzzle, settings);

    const base = baseFor(puzzle);
    const efficiency = efficiencyFor(puzzle, settings);
    const speed = speedFor(puzzle, settings);
    const risk = riskFor(puzzle, path);
    const mechanicBonus = mechanicFor(puzzle);

    const subtotal = base + efficiency + speed + risk.bonus + risk.penalty + mechanicBonus + settings.extraPenalty;
    const multiplier = settings.tierMultiplier * comboMultiplier(settings.combo);
    const total = Math.max(CFG.scoring.minTotal, Math.round(Math.max(0, subtotal) * multiplier));

    return {
      level: settings.level,
      mode: settings.mode,
      tier: settings.tier,
      cells: puzzle.activeCount,
      // Carried on the record so stats can report moves against what the board actually
      // needed, rather than against a cell count that is always one out.
      par: parSteps(puzzle),
      moves: settings.moves,
      steps: settings.steps,
      undos: settings.undos,
      elapsedMs: settings.elapsedMs,
      base,
      efficiency,
      speed,
      riskBonus: risk.bonus,
      riskPenalty: risk.penalty,
      mechanicBonus,
      extraPenalty: settings.extraPenalty,
      combo: settings.combo,
      multiplier,
      total,
      outcome: 'solved',
      at: settings.at
    };
  }

  Lightpath.Score = { forRound, comboMultiplier, parSteps, baseFor };
})(typeof window !== 'undefined' ? window : globalThis);
