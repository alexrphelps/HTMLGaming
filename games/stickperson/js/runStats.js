class StickpersonRunStats {
  constructor(storage = window.localStorage) {
    this.storage = storage;
    this.storageKey = GAME_CONSTANTS.RUN_STATS.STORAGE_KEY;
    this.best = this.loadBest();
    this.resetRun();
  }

  loadBest() {
    try {
      const raw = this.storage?.getItem?.(this.storageKey);
      if (!raw) return { bestScore: 0, bestDistance: 0, completedMissions: 0 };
      const parsed = JSON.parse(raw);
      return {
        bestScore: Number(parsed.bestScore) || 0,
        bestDistance: Number(parsed.bestDistance) || 0,
        completedMissions: Number(parsed.completedMissions) || 0
      };
    } catch (error) {
      return { bestScore: 0, bestDistance: 0, completedMissions: 0 };
    }
  }

  saveBest() {
    try {
      this.storage?.setItem?.(this.storageKey, JSON.stringify(this.best));
    } catch (error) {
      // Persistence is a bonus; the run should continue if storage is blocked.
    }
  }

  resetRun() {
    this.score = 0;
    this.distance = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.pickups = {};
    this.powerUpsUsed = 0;
    this.rottenCollected = 0;
    this.missionsCompletedThisRun = 0;
  }

  update(deltaMs, playerWorldX, activeMultiplier = 1) {
    this.distance = Math.max(
      this.distance,
      Math.floor(Math.abs(playerWorldX - GAME_CONSTANTS.PLAYER.INITIAL_X) / GAME_CONSTANTS.RUN_STATS.DISTANCE_SCALE)
    );

    if (this.comboTimer > 0) {
      this.comboTimer -= deltaMs * activeMultiplier;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.comboTimer = 0;
      }
    }
  }

  getComboMultiplier() {
    if (this.combo <= 1) return 1;
    const bonus = (this.combo - 1) * GAME_CONSTANTS.RUN_STATS.COMBO_BONUS_STEP;
    return Math.min(GAME_CONSTANTS.RUN_STATS.MAX_COMBO_MULTIPLIER, 1 + bonus);
  }

  addScore(basePoints, options = {}) {
    const multiplier = options.multiplier || 1;
    const comboMultiplier = options.useCombo === false ? 1 : this.getComboMultiplier();
    const scored = Math.round(basePoints * multiplier * comboMultiplier);
    this.score = Math.max(0, this.score + scored);
    return scored;
  }

  recordPickup(variant, basePoints, options = {}) {
    this.pickups[variant] = (this.pickups[variant] || 0) + 1;

    if (variant === 'rotten') {
      this.rottenCollected += 1;
      this.combo = 0;
      this.comboTimer = 0;
      return this.addScore(basePoints, { useCombo: false });
    }

    this.combo += options.comboBonus || 1;
    this.comboTimer = GAME_CONSTANTS.RUN_STATS.COMBO_TIMEOUT;
    return this.addScore(basePoints, options);
  }

  recordPowerUp() {
    this.powerUpsUsed += 1;
  }

  recordMissionCompletion(count = 1) {
    this.missionsCompletedThisRun += count;
    this.best.completedMissions += count;
    this.saveBest();
  }

  finalizeRun() {
    let changed = false;
    if (this.score > this.best.bestScore) {
      this.best.bestScore = this.score;
      changed = true;
    }
    if (this.distance > this.best.bestDistance) {
      this.best.bestDistance = this.distance;
      changed = true;
    }
    if (changed) this.saveBest();
  }
}

window.StickpersonRunStats = StickpersonRunStats;
