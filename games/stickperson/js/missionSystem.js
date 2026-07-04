class StickpersonMissionSystem {
  constructor(runStats) {
    this.runStats = runStats;
    this.activeMissions = [];
    this.reset();
  }

  reset() {
    const definitions = GAME_CONSTANTS.MISSIONS.DEFINITIONS;
    const start = this.runStats.best.completedMissions % definitions.length;
    this.activeMissions = [];

    for (let i = 0; i < GAME_CONSTANTS.MISSIONS.ACTIVE_COUNT; i++) {
      const definition = definitions[(start + i) % definitions.length];
      this.activeMissions.push({
        ...definition,
        progress: 0,
        completed: false,
        failed: false
      });
    }
  }

  updateRunState(profile) {
    this.recordEvent('distance', { distance: this.runStats.distance });
    if (profile?.biome) {
      this.recordEvent('biome', { biome: profile.biome });
    }
  }

  recordEvent(type, data = {}) {
    let completedNow = 0;

    for (const mission of this.activeMissions) {
      if (mission.completed || mission.failed) continue;

      if (mission.type === 'distance' && type === 'distance') {
        mission.progress = Math.min(mission.target, data.distance || 0);
      } else if (mission.type === 'collectVariant' && type === 'collect' && data.variant === mission.variant) {
        mission.progress += 1;
      } else if (mission.type === 'combo' && type === 'combo') {
        mission.progress = Math.max(mission.progress, data.combo || 0);
      } else if (mission.type === 'avoidVariantDistance') {
        if (type === 'collect' && data.variant === mission.variant) {
          mission.failed = true;
        } else if (type === 'distance') {
          mission.progress = Math.min(mission.target, data.distance || 0);
        }
      } else if (mission.type === 'powerups' && type === 'powerup') {
        mission.progress += 1;
      } else if (mission.type === 'powerupType' && type === 'powerup' && data.powerUpType === mission.powerUpType) {
        mission.progress += 1;
      } else if (mission.type === 'biome' && type === 'biome' && data.biome === mission.biome) {
        mission.progress = mission.target;
      }

      if (!mission.failed && mission.progress >= mission.target) {
        mission.completed = true;
        mission.progress = mission.target;
        completedNow += 1;
      }
    }

    if (completedNow > 0) {
      this.runStats.recordMissionCompletion(completedNow);
    }

    return completedNow;
  }

  getMissions() {
    return this.activeMissions;
  }
}

window.StickpersonMissionSystem = StickpersonMissionSystem;
