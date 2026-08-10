(function initRingfallTurnEngine(root) {
  'use strict';

  const Ringfall = root.Ringfall;
  const CFG = Ringfall.CONFIG;
  const Board = Ringfall.Board;
  const Movement = Ringfall.Movement;
  const State = Ringfall.State;

  // Builds the ctx object passed into space-type and item handlers. `callbacks`
  // supplies the human/AI-agnostic choose() implementation (see game.js).
  function buildCtx(match, player, tile, callbacks) {
    return {
      match,
      player,
      tile,
      rng: match.rng,
      log(message) {
        State.pushLog(match, message);
      },
      damage(target, amount, _reason) {
        if (amount > 0 && target.shields > 0) {
          target.shields -= 1;
          State.pushLog(match, `${target.name}'s ward absorbs the hit!`);
          return;
        }
        target.lives = Math.max(0, target.lives - amount);
        if (amount > 0) {
          const pathKey = target.pos.path === 'outer' ? 'outerDamage' : 'innerDamage';
          match.stats[pathKey] += amount;
        }
      },
      heal(target, amount) {
        target.lives = Math.min(target.maxLives, target.lives + amount);
      },
      addItem(target, itemId) {
        if (target.items.length >= CFG.MAX_ITEMS_HELD) {
          State.pushLog(match, `${target.name}'s pack is full - the item is lost!`);
          return;
        }
        target.items.push(itemId);
      },
      removeItem(target, itemId) {
        const idx = target.items.indexOf(itemId);
        if (idx >= 0) target.items.splice(idx, 1);
      },
      tileAt(pos) {
        return match.tiles[Board.tileKey(pos)];
      },
      playerAt(pos) {
        const key = Board.tileKey(pos);
        return match.players.find((p) => p.lives > 0 && Board.tileKey(p.pos) === key);
      },
      playerPos(p) {
        return p.pos;
      },
      playersOnTile(t) {
        return match.players.filter((p) => p.lives > 0 && Board.tileKey(p.pos) === t.key);
      },
      teleport(target, pos) {
        target.pos = pos;
      },
      revealTile(t) {
        t.discovered = true;
      },
      choose(promptText, options) {
        return callbacks.choose(player, promptText, options);
      }
    };
  }

  async function resolveLanding(match, player, tile, callbacks) {
    if (tile.type === 'junction') return;
    const def = Ringfall.SpaceTypes.byId(tile.type);
    if (!def) return;

    const ctx = buildCtx(match, player, tile, callbacks);
    const firstTime = !tile.discovered;

    if (firstTime) {
      tile.discovered = true;
      const handler = def.onDiscover || def.onLand;
      if (handler) await handler(ctx);
    } else if (def.oneShot) {
      State.pushLog(match, `${player.name} passes the spent ${def.label}.`);
    } else if (def.onLand) {
      await def.onLand(ctx);
    }
  }

  function maybeActivateSuddenDeath(match) {
    if (match.suddenDeathActive) return;
    const maxLaps = Math.max(0, ...match.players.map((p) => p.laps));
    if (maxLaps < CFG.SUDDEN_DEATH_LAP_THRESHOLD) return;

    match.suddenDeathActive = true;
    State.pushLog(match, '⚠ Sudden Death: the ring grows hostile!');

    const hazardPool = Ringfall.SpaceTypes.REGISTRY.filter((t) =>
      ['landmine', 'curse', 'volatile', 'gauntlet'].includes(t.id)
    );
    const chance = Math.min(0.6, 0.2 * CFG.SUDDEN_DEATH_HAZARD_WEIGHT_MULTIPLIER);
    Object.values(match.tiles).forEach((tile) => {
      if (!tile.discovered && tile.type !== 'junction' && match.rng.next() < chance) {
        tile.type = match.rng.pick(hazardPool).id;
      }
    });
  }

  function announceNewDeaths(match) {
    match.players.forEach((p) => {
      if (p.lives <= 0 && !p._announcedDeath) {
        p._announcedDeath = true;
        State.pushLog(match, `💀 ${p.name} has fallen!`);
      }
    });
  }

  // Runs one full turn for the current player: junction choice, dice roll,
  // optional reroll, optional weapon throw, movement, and landing resolution.
  async function runTurn(match, callbacks) {
    const player = State.getCurrentPlayer(match);
    State.pushLog(match, `--- ${player.name}'s turn ---`);

    if (Movement.canChooseBranch(player.pos)) {
      const choice = await callbacks.chooseBranch(player, match);
      player.pos = Movement.applyBranchChoice(player.pos, choice);
      State.pushLog(match, `${player.name} takes the ${choice === 'inner' ? 'inner shortcut' : 'outer ring'}.`);
    }

    let diceA = match.rng.rollDie(CFG.DICE_SIDES);
    let diceB = match.rng.rollDie(CFG.DICE_SIDES);
    if (player.rerollTokens > 0) {
      const wantsReroll = await callbacks.offerReroll(player, match, diceA, diceB);
      if (wantsReroll) {
        player.rerollTokens -= 1;
        diceA = match.rng.rollDie(CFG.DICE_SIDES);
        diceB = match.rng.rollDie(CFG.DICE_SIDES);
        State.pushLog(match, `${player.name} uses a Lucky Charm to reroll!`);
      }
    }
    State.pushLog(match, `${player.name} rolls ${diceA} and ${diceB}.`);

    let usedDieKey = null;
    if (player.items.length) {
      const throwDecision = await callbacks.decideThrow(player, match, diceA, diceB);
      if (throwDecision) {
        const item = Ringfall.Items.byId(throwDecision.itemId);
        const dieValue = throwDecision.dieKey === 'a' ? diceA : diceB;
        const targetPos = Movement.resolveThrowTarget(player.pos, dieValue, throwDecision.direction);
        const tile = match.tiles[Board.tileKey(targetPos)];
        const ctx = buildCtx(match, player, tile, callbacks);
        ctx.removeItem(player, item.id);
        State.pushLog(match, `${player.name} hurls a ${item.name} ${dieValue} tiles ${throwDecision.direction}.`);
        await item.apply(ctx, targetPos);
        usedDieKey = throwDecision.dieKey;
      }
    }

    const moveValue = usedDieKey ? (usedDieKey === 'a' ? diceB : diceA) : diceA + diceB;
    const steps = Movement.computeMovementSteps(player, moveValue);

    if (steps === 0) {
      State.pushLog(match, `${player.name} is stuck and cannot move this turn.`);
    } else {
      const { finalPos, crossed } = Movement.resolvePath(player.pos, steps);
      if (crossed.some((p) => p.path === 'outer' && p.index === 0)) {
        player.laps += 1;
        maybeActivateSuddenDeath(match);
      }
      player.pos = finalPos;
      const landingTile = match.tiles[Board.tileKey(finalPos)];
      State.pushLog(match, `${player.name} moves ${steps} to ${landingTile.key}.`);
      await resolveLanding(match, player, landingTile, callbacks);
    }

    announceNewDeaths(match);
    const finished = State.checkWinCondition(match);
    if (!finished) {
      State.advanceToNextPlayer(match);
    }
  }

  Ringfall.TurnEngine = { runTurn, buildCtx };
})(typeof window !== 'undefined' ? window : globalThis);
