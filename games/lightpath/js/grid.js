(function initLightpathGrid(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const neighborCache = new Map();

  function colOf(index, cols) {
    return index % cols;
  }

  function rowOf(index, cols) {
    return Math.floor(index / cols);
  }

  function indexAt(col, row, cols) {
    return row * cols + col;
  }

  // Orthogonal neighbours for every cell of a grid, built once per grid size.
  // The returned arrays are shared - never mutate them.
  function neighborTable(cols, rows) {
    const key = cols + 'x' + rows;
    const cached = neighborCache.get(key);
    if (cached) return cached;

    const table = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const list = [];
        if (row > 0) list.push(indexAt(col, row - 1, cols));
        if (col > 0) list.push(indexAt(col - 1, row, cols));
        if (col < cols - 1) list.push(indexAt(col + 1, row, cols));
        if (row < rows - 1) list.push(indexAt(col, row + 1, cols));
        table.push(list);
      }
    }

    neighborCache.set(key, table);
    return table;
  }

  function areAdjacent(a, b, cols) {
    const dc = Math.abs(colOf(a, cols) - colOf(b, cols));
    const dr = Math.abs(rowOf(a, cols) - rowOf(b, cols));
    return dc + dr === 1;
  }

  function createMask(cols, rows, blocked) {
    const mask = new Uint8Array(cols * rows).fill(1);
    if (blocked) {
      blocked.forEach(index => {
        if (index >= 0 && index < mask.length) mask[index] = 0;
      });
    }
    return mask;
  }

  function activeCells(mask) {
    const cells = [];
    for (let i = 0; i < mask.length; i += 1) {
      if (mask[i]) cells.push(i);
    }
    return cells;
  }

  function countActive(mask) {
    let total = 0;
    for (let i = 0; i < mask.length; i += 1) {
      if (mask[i]) total += 1;
    }
    return total;
  }

  function degreeWithin(index, mask, table) {
    const neighbors = table[index];
    let degree = 0;
    for (let i = 0; i < neighbors.length; i += 1) {
      if (mask[neighbors[i]]) degree += 1;
    }
    return degree;
  }

  // Flood fill across the mask from `from`, returning how many masked cells were
  // reached. Callers compare that against the total to test connectivity.
  function countReachable(mask, from, cols, rows, scratch) {
    const table = neighborTable(cols, rows);
    const seen = scratch || new Uint8Array(mask.length);
    if (scratch) seen.fill(0);
    if (!mask[from]) return 0;

    const stack = [from];
    seen[from] = 1;
    let reached = 0;

    while (stack.length > 0) {
      const cell = stack.pop();
      reached += 1;
      const neighbors = table[cell];
      for (let i = 0; i < neighbors.length; i += 1) {
        const next = neighbors[i];
        if (mask[next] && !seen[next]) {
          seen[next] = 1;
          stack.push(next);
        }
      }
    }

    return reached;
  }

  function isEdgeCell(index, cols, rows) {
    const col = colOf(index, cols);
    const row = rowOf(index, cols);
    return col === 0 || row === 0 || col === cols - 1 || row === rows - 1;
  }

  function isCornerCell(index, cols, rows) {
    const col = colOf(index, cols);
    const row = rowOf(index, cols);
    return (col === 0 || col === cols - 1) && (row === 0 || row === rows - 1);
  }

  Lightpath.Grid = {
    colOf,
    rowOf,
    indexAt,
    neighborTable,
    areAdjacent,
    createMask,
    activeCells,
    countActive,
    degreeWithin,
    countReachable,
    isEdgeCell,
    isCornerCell
  };
})(typeof window !== 'undefined' ? window : globalThis);
