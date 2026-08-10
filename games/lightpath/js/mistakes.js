(function initLightpathMistakes(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const Grid = Lightpath.Grid;

  // Whether a cell can still be entered at least once more: not a void, and if it is a
  // bridge, has a pass left. This mask is the "undirected relaxation" the whole soundness
  // argument rests on - one-way arrows are ignored entirely (an arrow only ever removes an
  // option, so ignoring it can only make the check MORE permissive, never report a mistake
  // that is not real), and a bridge with a pass remaining counts as available exactly like
  // any other unlit cell.
  function availabilityMask(puzzle, path) {
    const size = puzzle.cols * puzzle.rows;
    const mask = new Uint8Array(size);
    const passesAt = puzzle.annotationIndex ? puzzle.annotationIndex.passesAt : null;

    for (let cell = 0; cell < size; cell += 1) {
      if (puzzle.blockedSet.has(cell)) continue;
      const allowed = passesAt ? passesAt.get(cell) || 1 : 1;
      const used = path.visited.has(cell) ? path.passes.get(cell) || 1 : 0;
      mask[cell] = used < allowed ? 1 : 0;
    }
    return mask;
  }

  // A conservative stranding check, reusing exactly the two prunes the independent solver's
  // `explore()` already relies on (generator.js): everything still needed must be reachable
  // from the head as one connected region, and every remaining cell other than the head and
  // the target needs at least two available neighbours, because it will have to be an
  // interior cell of whatever path finishes the board. Infeasibility of this relaxation
  // implies infeasibility of the real, stricter problem - one-way arrows removed, bridges
  // treated as merely unlit - so the check can only ever MISS a genuine mistake, never invent
  // one. That asymmetry is exactly right for a mode that ends the run on one: a false
  // "you're fine" costs nothing a normal move wouldn't already risk, but a false "you're
  // stuck" would end a run that was never actually lost.
  //
  // Strand boards are a deliberate blind spot. A non-final strand has no single fixed exit
  // cell, only a length left to cover, and proving "some walk of exactly this length still
  // exists" is a materially harder question than reachability plus degree. Declining to check
  // there is the same safe side of the asymmetry - a missed mistake, never a false one - so
  // this simply returns false whenever strands are in play.
  function detect(puzzle, path) {
    const strands = puzzle.annotations && puzzle.annotations.strands;
    if (strands && strands.length > 0) return false;

    const head = path.cells[path.cells.length - 1];
    if (head === puzzle.end) return false;

    const mask = availabilityMask(puzzle, path);
    let remaining = 0;
    for (let cell = 0; cell < mask.length; cell += 1) remaining += mask[cell];
    if (remaining === 0) return false;

    // The head itself is not "available" (it is already visited), but it is where the
    // remaining walk has to start from, so it re-joins the mask for the reachability count.
    mask[head] = 1;
    const reachable = Grid.countReachable(mask, head, puzzle.cols, puzzle.rows);
    if (reachable - 1 < remaining) return true;

    const table = Grid.neighborTable(puzzle.cols, puzzle.rows);
    for (let cell = 0; cell < mask.length; cell += 1) {
      if (cell === head || cell === puzzle.end) continue;
      if (!puzzle.blockedSet.has(cell) && mask[cell] && Grid.degreeWithin(cell, mask, table) < 2) return true;
    }
    return false;
  }

  Lightpath.Mistakes = { availabilityMask, detect };
})(typeof window !== 'undefined' ? window : globalThis);
