(function initRingfallBoard(root) {
  'use strict';

  const Ringfall = root.Ringfall;
  const CFG = Ringfall.CONFIG;

  // A board position is either:
  //   { path: 'outer', index: 0..35 }
  //   { path: 'inner', line: 0..2, index: 0..5 }
  //
  // Inner line L runs from junction (L*12) to junction (((L+1)%3)*12).

  function tileKey(pos) {
    return pos.path === 'outer' ? `O${pos.index}` : `I${pos.line}_${pos.index}`;
  }

  function isJunctionOuterIndex(index) {
    return CFG.JUNCTION_OUTER_INDICES.includes(index);
  }

  function isOnJunction(pos) {
    return pos.path === 'outer' && isJunctionOuterIndex(pos.index);
  }

  function junctionLineIndex(outerIndex) {
    return outerIndex / 12;
  }

  // Convert a junction-outer position into the pseudo "about to enter inner
  // line" position. The very next stepForward() call lands on inner index 0.
  function enterInnerLine(pos) {
    if (!isOnJunction(pos)) {
      throw new Error('enterInnerLine called on a non-junction position');
    }
    return { path: 'inner', line: junctionLineIndex(pos.index), index: -1 };
  }

  // Single-step movement. Outer ring loops forever. Inner lines end by
  // depositing the walker onto the destination junction (outer path).
  function stepForward(pos) {
    if (pos.path === 'outer') {
      return { path: 'outer', index: (pos.index + 1) % CFG.OUTER_RING_SIZE };
    }
    if (pos.index < CFG.INNER_LINE_LENGTH - 1) {
      return { path: 'inner', line: pos.line, index: pos.index + 1 };
    }
    const endJunction = ((pos.line + 1) % 3) * 12;
    return { path: 'outer', index: endJunction };
  }

  function moveForward(pos, steps, onEachTile) {
    let current = pos;
    for (let i = 0; i < steps; i++) {
      current = stepForward(current);
      if (onEachTile) onEachTile(current, i === steps - 1);
    }
    return current;
  }

  // Throw targeting: outer ring throws wrap naturally (it's a closed loop).
  // Inner-line throws clamp at the line's own boundaries rather than
  // spilling onto the connected outer segment, keeping targeting simple
  // and unambiguous for the thrower.
  function computeThrowTarget(pos, distance, direction) {
    const sign = direction === 'backward' ? -1 : 1;
    if (pos.path === 'outer') {
      const raw = pos.index + sign * distance;
      const index = ((raw % CFG.OUTER_RING_SIZE) + CFG.OUTER_RING_SIZE) % CFG.OUTER_RING_SIZE;
      return { path: 'outer', index };
    }
    const raw = pos.index + sign * distance;
    const clamped = Math.max(0, Math.min(CFG.INNER_LINE_LENGTH - 1, raw));
    return { path: 'inner', line: pos.line, index: clamped };
  }

  Ringfall.Board = {
    tileKey,
    isJunctionOuterIndex,
    isOnJunction,
    junctionLineIndex,
    enterInnerLine,
    stepForward,
    moveForward,
    computeThrowTarget
  };
})(typeof window !== 'undefined' ? window : globalThis);
