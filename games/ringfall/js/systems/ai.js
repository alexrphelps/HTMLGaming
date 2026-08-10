(function initRingfallAi(root) {
  'use strict';

  const Ringfall = root.Ringfall;
  const CFG = Ringfall.CONFIG;
  const Board = Ringfall.Board;

  // --- Junction branch choice -------------------------------------------
  function decideBranch(player, match, rng) {
    if (player.lives <= CFG.AI_LOW_LIFE_THRESHOLD) {
      const outerDanger = match.stats.outerDamage;
      const innerDanger = match.stats.innerDamage;
      if (outerDanger === innerDanger) return rng.next() < 0.5 ? 'outer' : 'inner';
      return outerDanger < innerDanger ? 'outer' : 'inner';
    }
    // Healthy players lean toward the shortcut for tempo.
    return rng.next() < 0.6 ? 'inner' : 'outer';
  }

  // --- Weapon throw decision (before moving) ------------------------------
  const OFFENSIVE_ITEM_PRIORITY = ['bomb', 'dagger', 'net', 'swap_charm'];

  function findOpponentAtRange(player, match, pos, distance, direction) {
    const targetPos = Board.computeThrowTarget(pos, distance, direction);
    const key = Board.tileKey(targetPos);
    const occupant = match.players.find((p) => p.id !== player.id && p.lives > 0 && Board.tileKey(p.pos) === key);
    return occupant ? { targetPos, occupant } : null;
  }

  // Returns null (hold everything) or { itemId, dieKey, direction, targetPos }
  function decideThrow(player, match, diceA, diceB, rng) {
    if (!player.items.length) return null;
    if (rng.next() > CFG.AI_ITEM_USE_CHANCE) return null;

    const dice = [{ key: 'a', value: diceA }, { key: 'b', value: diceB }];
    const directions = ['forward', 'backward'];

    for (const itemId of OFFENSIVE_ITEM_PRIORITY) {
      if (!player.items.includes(itemId)) continue;
      for (const die of dice) {
        for (const direction of directions) {
          const found = findOpponentAtRange(player, match, player.pos, die.value, direction);
          if (found) {
            return { itemId, dieKey: die.key, direction, targetPos: found.targetPos };
          }
        }
      }
    }

    if (player.items.includes('ward') && player.lives <= CFG.AI_LOW_LIFE_THRESHOLD) {
      return { itemId: 'ward', dieKey: 'a', direction: 'forward', targetPos: player.pos };
    }

    if (player.items.includes('mine_kit') && rng.next() < 0.3) {
      const die = dice[0];
      const targetPos = Board.computeThrowTarget(player.pos, die.value, 'forward');
      return { itemId: 'mine_kit', dieKey: die.key, direction: 'forward', targetPos };
    }

    return null;
  }

  // --- Generic reactive choice (gauntlet, relic, cache, duel, ...) -------
  function decide(player, promptText, options, match, rng) {
    const ids = options.map((o) => o.id);

    if (ids.includes('risk') && ids.includes('bank')) {
      const cautious = player.lives <= CFG.AI_LOW_LIFE_THRESHOLD || rng.next() < CFG.AI_RISK_AVERSION;
      return cautious ? 'bank' : 'risk';
    }

    if (ids.includes('duel') && ids.includes('pass')) {
      const eager = player.lives > CFG.AI_LOW_LIFE_THRESHOLD && rng.next() > CFG.AI_RISK_AVERSION * 0.7;
      return eager ? 'duel' : 'pass';
    }

    if (ids.includes('extra_heart')) {
      if (player.lives < player.maxLives) return 'extra_heart';
      if (player.shields === 0 && ids.includes('mine_immunity')) return 'mine_immunity';
      return ids.includes('lucky_reroll') ? 'lucky_reroll' : ids[0];
    }

    if (ids.includes('__skip')) {
      const offensive = options.find((o) => OFFENSIVE_ITEM_PRIORITY.includes(o.id));
      if (offensive) return offensive.id;
      const nonSkip = options.filter((o) => o.id !== '__skip');
      return nonSkip.length ? rng.pick(nonSkip).id : '__skip';
    }

    return rng.pick(options).id;
  }

  Ringfall.AI = { decideBranch, decideThrow, decide };
})(typeof window !== 'undefined' ? window : globalThis);
