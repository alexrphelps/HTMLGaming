(function initRingfallState(root) {
  'use strict';

  const Ringfall = root.Ringfall;
  const CFG = Ringfall.CONFIG;

  function createPlayer(id, name, color, isAI) {
    return {
      id,
      name,
      color,
      isAI,
      lives: CFG.STARTING_LIVES,
      maxLives: CFG.STARTING_LIVES,
      pos: { path: 'outer', index: 0 },
      items: [],
      shields: 0,
      rerollTokens: 0,
      curseTurns: 0,
      skipNextMove: false,
      laps: 0
    };
  }

  // playerConfigs: [{ name?, color?, isAI }]
  function createMatch(playerConfigs, seed) {
    const rng = Ringfall.createRng(seed);
    const tiles = Ringfall.BoardGenerator.generateBoard(rng);
    const players = playerConfigs.map((cfg, i) =>
      createPlayer(i, cfg.name || CFG.PLAYER_NAMES[i], cfg.color || CFG.PLAYER_COLORS[i], !!cfg.isAI)
    );

    return {
      rng,
      tiles,
      players,
      activePlayerIndex: 0,
      turnNumber: 1,
      log: [],
      stats: { outerDamage: 0, innerDamage: 0 },
      status: 'playing', // 'playing' | 'finished'
      winnerId: null,
      suddenDeathActive: false
    };
  }

  function pushLog(match, message) {
    match.log.push(message);
    if (match.log.length > CFG.LOG_MAX_ENTRIES) {
      match.log.shift();
    }
  }

  function getCurrentPlayer(match) {
    return match.players[match.activePlayerIndex];
  }

  function getAlivePlayers(match) {
    return match.players.filter((p) => p.lives > 0);
  }

  function advanceToNextPlayer(match) {
    const count = match.players.length;
    for (let step = 1; step <= count; step++) {
      const idx = (match.activePlayerIndex + step) % count;
      if (match.players[idx].lives > 0) {
        match.activePlayerIndex = idx;
        match.turnNumber += 1;
        return match.players[idx];
      }
    }
    return null;
  }

  function checkWinCondition(match) {
    const alive = getAlivePlayers(match);
    if (alive.length <= 1) {
      match.status = 'finished';
      match.winnerId = alive.length === 1 ? alive[0].id : null;
      return true;
    }
    return false;
  }

  Ringfall.State = {
    createMatch,
    createPlayer,
    pushLog,
    getCurrentPlayer,
    getAlivePlayers,
    advanceToNextPlayer,
    checkWinCondition
  };
})(typeof window !== 'undefined' ? window : globalThis);
