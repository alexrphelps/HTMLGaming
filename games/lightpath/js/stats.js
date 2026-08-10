(function initLightpathStats(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const CFG = Lightpath.CONFIG;
  const Save = Lightpath.Save;

  // Stats are aggregate counters plus one short recent list. Nothing here grows without a
  // bound, because this whole structure has to fit in a localStorage value alongside
  // progress and still be cheap to re-validate on every load.

  function create() {
    return Save.defaultStats();
  }

  function tierBucket(stats, tier) {
    if (!stats.byTier[tier]) {
      stats.byTier[tier] = { solves: 0, fails: 0, moves: 0, cells: 0, par: 0, ms: 0, bestScore: 0 };
    }
    // Older saves predate the par accumulator, so fill it in rather than reporting NaN.
    if (typeof stats.byTier[tier].par !== 'number') stats.byTier[tier].par = 0;
    return stats.byTier[tier];
  }

  function mechanicBucket(stats, id) {
    if (!stats.byMechanic[id]) stats.byMechanic[id] = { solves: 0, fails: 0 };
    return stats.byMechanic[id];
  }

  function gridKey(puzzle) {
    return puzzle.cols + 'x' + puzzle.rows;
  }

  function trim(record) {
    return {
      level: record.level,
      mode: record.mode,
      tier: record.tier,
      cells: record.cells,
      par: record.par,
      moves: record.moves,
      elapsedMs: Math.round(record.elapsedMs),
      total: record.total,
      outcome: record.outcome,
      at: Math.round(record.at)
    };
  }

  // One call per resolved round, solved or failed. `puzzle` is needed for the grid shape and
  // the mechanic list, neither of which the score record carries.
  function record(stats, scoreRecord, puzzle) {
    const solved = scoreRecord.outcome === 'solved';
    if (solved) stats.solves += 1;
    else stats.fails += 1;

    const bucket = tierBucket(stats, scoreRecord.tier);
    if (solved) bucket.solves += 1;
    else bucket.fails += 1;
    bucket.moves += scoreRecord.moves;
    bucket.cells += scoreRecord.cells;
    bucket.par += scoreRecord.par || Math.max(1, scoreRecord.cells - 1);
    bucket.ms += scoreRecord.elapsedMs;
    bucket.bestScore = Math.max(bucket.bestScore, scoreRecord.total);

    if (puzzle) {
      const key = gridKey(puzzle);
      stats.byGrid[key] = (stats.byGrid[key] || 0) + 1;

      const mechanics = Array.isArray(puzzle.mechanics) ? puzzle.mechanics : [];
      mechanics.forEach(id => {
        const entry = mechanicBucket(stats, id);
        if (solved) entry.solves += 1;
        else entry.fails += 1;
      });
    }

    stats.recent.unshift(trim(scoreRecord));
    if (stats.recent.length > CFG.stats.recentLimit) {
      stats.recent.length = CFG.stats.recentLimit;
    }

    return stats;
  }

  function addPlayTime(stats, deltaMs) {
    const delta = Number(deltaMs);
    if (!Number.isFinite(delta) || delta <= 0) return stats;
    stats.totalPlayMs += delta;
    return stats;
  }

  function rateOf(solves, fails) {
    const total = solves + fails;
    return total > 0 ? solves / total : 0;
  }

  function favouriteGrid(stats) {
    const keys = Object.keys(stats.byGrid);
    if (keys.length === 0) return '';
    let best = keys[0];
    keys.forEach(key => {
      if (stats.byGrid[key] > stats.byGrid[best]) best = key;
    });
    return best;
  }

  // Average moves is also reported against par, because a raw average means nothing across
  // grid sizes. Par is the shortest winning trail for the boards actually played, so a clean
  // run reads as exactly 1.0x and anything above it is retracing.
  function tierSummary(stats) {
    return CFG.tierIds.map(tier => {
      const bucket = stats.byTier[tier];
      if (!bucket) {
        return { tier, rounds: 0, solves: 0, fails: 0, solveRate: 0, avgMoves: 0, parRatio: 0, bestScore: 0, ms: 0 };
      }
      const rounds = bucket.solves + bucket.fails;
      const par = bucket.par > 0 ? bucket.par : Math.max(0, bucket.cells - rounds);
      return {
        tier,
        rounds,
        solves: bucket.solves,
        fails: bucket.fails,
        solveRate: rateOf(bucket.solves, bucket.fails),
        avgMoves: rounds > 0 ? bucket.moves / rounds : 0,
        parRatio: par > 0 ? bucket.moves / par : 0,
        bestScore: bucket.bestScore,
        ms: bucket.ms
      };
    });
  }

  function mechanicSummary(stats) {
    return Object.keys(stats.byMechanic).map(id => {
      const bucket = stats.byMechanic[id];
      return {
        id,
        solves: bucket.solves,
        fails: bucket.fails,
        solveRate: rateOf(bucket.solves, bucket.fails)
      };
    });
  }

  function summary(stats, state) {
    const source = stats || create();
    const rounds = source.solves + source.fails;

    return {
      rounds,
      solves: source.solves,
      fails: source.fails,
      solveRate: rateOf(source.solves, source.fails),
      totalPlayMs: source.totalPlayMs,
      favouriteGrid: favouriteGrid(source),
      byTier: tierSummary(source),
      byMechanic: mechanicSummary(source),
      recent: source.recent.slice(),
      bestScore: state ? state.bestScore : 0,
      totalScore: state ? state.totalScore : 0,
      comboBest: state ? state.comboBest : 0,
      bestLevel: state ? state.bestLevel : 0
    };
  }

  // mm:ss for anything under an hour, h:mm:ss above it. Total time played crosses an hour
  // quickly, and "184:07" is not a readable number.
  function formatDuration(ms) {
    const totalSeconds = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const seconds = totalSeconds % 60;
    const minutes = Math.floor(totalSeconds / 60) % 60;
    const hours = Math.floor(totalSeconds / 3600);
    const pad = value => String(value).padStart(2, '0');
    if (hours > 0) return hours + ':' + pad(minutes) + ':' + pad(seconds);
    return minutes + ':' + pad(seconds);
  }

  Lightpath.Stats = { create, record, addPlayTime, summary, formatDuration, favouriteGrid };
})(typeof window !== 'undefined' ? window : globalThis);
