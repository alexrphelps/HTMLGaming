(function initRingfallMovement(root) {
  'use strict';

  const Ringfall = root.Ringfall;
  const Board = Ringfall.Board;

  // Applies game-rule modifiers (nets, curses) on top of a raw dice value to
  // get the number of tiles a player actually advances this turn.
  function computeMovementSteps(player, diceValue) {
    if (player.skipNextMove) {
      player.skipNextMove = false;
      return 0;
    }
    let steps = diceValue;
    if (player.curseTurns > 0) {
      steps = Math.max(1, Math.floor(steps / 2));
      player.curseTurns -= 1;
    }
    return steps;
  }

  function canChooseBranch(pos) {
    return Board.isOnJunction(pos);
  }

  function applyBranchChoice(pos, choice) {
    return choice === 'inner' ? Board.enterInnerLine(pos) : pos;
  }

  // Walks `steps` tiles forward from `pos`, returning the final position and
  // the ordered list of intermediate tile positions crossed along the way
  // (last entry is the landing tile).
  function resolvePath(pos, steps) {
    const crossed = [];
    const finalPos = Board.moveForward(pos, steps, (tilePos) => crossed.push(tilePos));
    return { finalPos, crossed };
  }

  function resolveThrowTarget(pos, distance, direction) {
    return Board.computeThrowTarget(pos, distance, direction);
  }

  Ringfall.Movement = {
    computeMovementSteps,
    canChooseBranch,
    applyBranchChoice,
    resolvePath,
    resolveThrowTarget
  };
})(typeof window !== 'undefined' ? window : globalThis);
