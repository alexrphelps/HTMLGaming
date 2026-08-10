(function initLightpathPath(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const Grid = Lightpath.Grid;

  // The player's trail.
  //
  //   cells    the strand currently being drawn; cells[0] is that strand's own start rune
  //   visited  every cell covered by any strand, which is what "lit" means
  //   passes   only cells covered more than once, which only bridges allow
  //   strands  strands already finished, in order
  //   strand   index of the strand being drawn
  //
  // On a board with no extra rules `strands` is empty, `passes` is empty and `cells`/`visited`
  // behave exactly as they did before any of this existed - so the ordinary board takes the
  // ordinary code path.
  //
  // `visited` and `passes` are *recomputed* from `cells` + `strands` after every mutation
  // rather than patched in place. That is O(cells) per move, which is free at the rate a human
  // can draw, and it removes the whole class of bug where the three fall out of step - which
  // matters most exactly where it is hardest to reason about: rewinding across a strand
  // boundary, or off the second pass of a bridge.

  function isActive(puzzle, cell) {
    if (!Number.isInteger(cell)) return false;
    if (cell < 0 || cell >= puzzle.cols * puzzle.rows) return false;
    return !puzzle.blockedSet.has(cell);
  }

  function recount(path) {
    const visited = new Set();
    const passes = new Map();

    const add = cell => {
      if (visited.has(cell)) passes.set(cell, (passes.get(cell) || 1) + 1);
      else visited.add(cell);
    };

    for (let i = 0; i < path.strands.length; i += 1) {
      const strand = path.strands[i];
      for (let j = 0; j < strand.length; j += 1) add(strand[j]);
    }
    for (let i = 0; i < path.cells.length; i += 1) add(path.cells[i]);

    path.visited = visited;
    path.passes = passes;
    // The renderer caches the board layer and compares this counter to decide whether the lit
    // set moved, which is cheaper than comparing the set.
    path.revision = (path.revision || 0) + 1;
    return path;
  }

  function strandStart(puzzle, index) {
    const strands = puzzle.annotations && puzzle.annotations.strands;
    if (strands && strands.length > index) return strands[index].start;
    return puzzle.start;
  }

  // The trail always begins on a start rune, so an "empty" path still has one cell.
  function create(puzzle) {
    const first = strandStart(puzzle, 0);
    return recount({
      cells: [first],
      visited: new Set(),
      passes: new Map(),
      strands: [],
      strand: 0,
      revision: 0
    });
  }

  function head(path) {
    return path.cells[path.cells.length - 1];
  }

  function contains(path, cell) {
    return path.visited.has(cell);
  }

  // How many times a cell may be covered. Only a bridge answers anything but one.
  function passesAllowed(puzzle, cell) {
    const index = puzzle.annotationIndex;
    if (!index || !index.passesAt) return 1;
    const allowed = index.passesAt.get(cell);
    return allowed === undefined ? 1 : allowed;
  }

  function passesUsed(path, cell) {
    if (!path.visited.has(cell)) return 0;
    return path.passes.get(cell) || 1;
  }

  // A numbered waypoint cannot be entered until every lower number is already lit.
  function waypointBlocked(puzzle, path, cell) {
    const index = puzzle.annotationIndex;
    if (!index || index.waypointAt.size === 0) return false;

    const order = index.waypointAt.get(cell);
    if (order === undefined) return false;

    const waypoints = puzzle.annotations.waypoints;
    for (let i = 0; i < waypoints.length; i += 1) {
      const entry = waypoints[i];
      if (entry.order < order && !path.visited.has(entry.cell)) return true;
    }
    return false;
  }

  // A one-way rune may only be entered from the one cell it faces.
  function oneWayBlocked(puzzle, path, cell) {
    const index = puzzle.annotationIndex;
    if (!index || index.oneWayAt.size === 0) return false;

    const from = index.oneWayAt.get(cell);
    if (from === undefined) return false;
    return from !== head(path);
  }

  // The end rune belongs to the final strand. Reaching it early would otherwise end the round
  // mid-way through a board that was never going to be finished.
  function endLockedBlocked(puzzle, path, cell) {
    if (cell !== puzzle.end) return false;
    const strands = puzzle.annotations && puzzle.annotations.strands;
    if (!strands || strands.length === 0) return false;
    return path.strand !== strands.length - 1;
  }

  function canExtend(puzzle, path, cell) {
    if (!isActive(puzzle, cell)) return false;
    if (passesUsed(path, cell) >= passesAllowed(puzzle, cell)) return false;
    if (!Grid.areAdjacent(head(path), cell, puzzle.cols)) return false;
    if (waypointBlocked(puzzle, path, cell)) return false;
    if (oneWayBlocked(puzzle, path, cell)) return false;
    if (endLockedBlocked(puzzle, path, cell)) return false;
    return true;
  }

  function extend(puzzle, path, cell) {
    if (!canExtend(puzzle, path, cell)) return false;
    path.cells.push(cell);
    recount(path);
    return true;
  }

  // The quota of the strand being drawn, or 0 on a single-trail board.
  function strandQuota(puzzle, path) {
    const strands = puzzle.annotations && puzzle.annotations.strands;
    if (!strands || strands.length === 0) return 0;
    const entry = strands[path.strand];
    return entry ? entry.quota : 0;
  }

  function strandFilled(puzzle, path) {
    const quota = strandQuota(puzzle, path);
    return quota > 0 && path.cells.length >= quota;
  }

  function hasNextStrand(puzzle, path) {
    const strands = puzzle.annotations && puzzle.annotations.strands;
    if (!strands || strands.length === 0) return false;
    return path.strand < strands.length - 1;
  }

  // Bank the finished strand and open the next one at its own start rune.
  function advanceStrand(puzzle, path) {
    if (!hasNextStrand(puzzle, path)) return false;
    path.strands.push(path.cells);
    path.strand += 1;
    path.cells = [strandStart(puzzle, path.strand)];
    recount(path);
    return true;
  }

  function canRetract(path) {
    if (path.cells.length > 1) return true;
    // Stepping back off a strand's own first rune reopens the strand before it.
    return path.strands.length > 0;
  }

  function retract(path) {
    if (!canRetract(path)) return false;

    if (path.cells.length > 1) {
      path.cells.pop();
    } else {
      path.cells = path.strands.pop();
      path.strand = path.strands.length;
    }

    recount(path);
    return true;
  }

  // Clicking a cell already on the trail rewinds to it, which is far quicker than
  // undoing one step at a time on a big board. A bridge cell appears twice, and the click
  // means the more recent visit - rewinding past the earlier one would discard a stretch the
  // player can still see in front of them.
  function truncateTo(path, cell) {
    const at = path.cells.lastIndexOf(cell);
    if (at < 0 || at === path.cells.length - 1) return false;

    path.cells.length = at + 1;
    recount(path);
    return true;
  }

  function reset(puzzle, path) {
    path.cells = [strandStart(puzzle, 0)];
    path.strands = [];
    path.strand = 0;
    return recount(path);
  }

  // A win needs every active rune lit, every bridge crossed as many times as it demands, and
  // the trail finishing on the end rune. Arriving at the end with a rune still dark is not a
  // solve, and neither is arriving with a bridge crossed only once.
  function isComplete(puzzle, path) {
    if (head(path) !== puzzle.end) return false;
    if (path.visited.size !== puzzle.activeCount) return false;

    const bridges = puzzle.annotations && puzzle.annotations.bridges;
    if (bridges) {
      for (let i = 0; i < bridges.length; i += 1) {
        if (passesUsed(path, bridges[i].cell) < bridges[i].passes) return false;
      }
    }

    return true;
  }

  // Runes lit, which is what the HUD counts. Not the same as trail length once a bridge is
  // crossed twice.
  function covered(path) {
    return path.visited.size;
  }

  Lightpath.Path = {
    isActive,
    create,
    head,
    contains,
    canExtend,
    extend,
    canRetract,
    retract,
    truncateTo,
    reset,
    isComplete,
    covered,
    recount,
    passesAllowed,
    passesUsed,
    strandStart,
    strandQuota,
    strandFilled,
    hasNextStrand,
    advanceStrand
  };
})(typeof window !== 'undefined' ? window : globalThis);
