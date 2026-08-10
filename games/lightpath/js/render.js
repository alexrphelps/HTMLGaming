(function initLightpathRender(root) {
  'use strict';

  const Lightpath = root.Lightpath;
  const CFG = Lightpath.CONFIG;
  const R = CFG.render;
  const P = CFG.palette;
  const Grid = Lightpath.Grid;

  // The board is drawn in a fixed 720x720 logical space and scaled by CSS, so every
  // grid size lands on square tiles and the layout maths never depends on the viewport.
  function layoutFor(puzzle) {
    const span = Math.max(puzzle.cols, puzzle.rows);
    const cell = (R.size - R.inset * 2) / span;
    return {
      cell,
      originX: (R.size - cell * puzzle.cols) / 2,
      originY: (R.size - cell * puzzle.rows) / 2
    };
  }

  function centerOf(layout, cell, cols) {
    return {
      x: layout.originX + (Grid.colOf(cell, cols) + 0.5) * layout.cell,
      y: layout.originY + (Grid.rowOf(cell, cols) + 0.5) * layout.cell
    };
  }

  function resize(canvas) {
    if (!canvas) return 1;
    const ratio = Math.min(3, Math.max(1, root.devicePixelRatio || 1));
    const pixels = Math.round(R.size * ratio);
    if (canvas.width !== pixels) canvas.width = pixels;
    if (canvas.height !== pixels) canvas.height = pixels;
    return ratio;
  }

  function cellAtPoint(canvas, puzzle, clientX, clientY) {
    if (!canvas || !puzzle || typeof canvas.getBoundingClientRect !== 'function') return -1;
    const rect = canvas.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return -1;

    const x = ((clientX - rect.left) / rect.width) * R.size;
    const y = ((clientY - rect.top) / rect.height) * R.size;
    const layout = layoutFor(puzzle);
    const col = Math.floor((x - layout.originX) / layout.cell);
    const row = Math.floor((y - layout.originY) / layout.cell);

    if (col < 0 || row < 0 || col >= puzzle.cols || row >= puzzle.rows) return -1;
    return Grid.indexAt(col, row, puzzle.cols);
  }

  function roundedRectPath(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function tileBox(layout, cell, cols) {
    const gap = layout.cell * R.tileGap;
    return {
      x: layout.originX + Grid.colOf(cell, cols) * layout.cell + gap / 2,
      y: layout.originY + Grid.rowOf(cell, cols) * layout.cell + gap / 2,
      size: layout.cell - gap
    };
  }

  function drawRuneMark(ctx, box, lit) {
    const marks = CFG.runeMarks;
    const strokes = marks[Math.abs(box.seed) % marks.length];
    ctx.strokeStyle = lit ? P.runeCovered : P.rune;
    ctx.lineWidth = Math.max(1, box.size * 0.055);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < strokes.length; i += 1) {
      const stroke = strokes[i];
      ctx.moveTo(box.x + stroke[0] * box.size, box.y + stroke[1] * box.size);
      ctx.lineTo(box.x + stroke[2] * box.size, box.y + stroke[3] * box.size);
    }
    ctx.stroke();
  }

  // A numbered waypoint replaces its rune glyph with a pip cluster, so a cell never carries two
  // competing marks. The one that is due next is drawn brightest: the whole rule is an ordering
  // rule, so "which is next" is the thing worth reading off the board at a glance.
  function drawWaypointPips(ctx, box, order, lit, isNext) {
    const layouts = CFG.waypointPips;
    const pips = layouts[Math.min(layouts.length, Math.max(1, order)) - 1];
    if (!pips) return;

    ctx.fillStyle = lit ? P.waypointLit : isNext ? P.waypointNext : P.waypoint;
    const radius = Math.max(1, box.size * (order > 6 ? 0.055 : 0.07));
    for (let i = 0; i < pips.length; i += 1) {
      ctx.beginPath();
      ctx.arc(box.x + pips[i][0] * box.size, box.y + pips[i][1] * box.size, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The lowest-numbered waypoint not yet lit: the only one the rules currently let you enter.
  function nextWaypointOrder(puzzle, path) {
    const waypoints = puzzle.annotations ? puzzle.annotations.waypoints : null;
    if (!waypoints || waypoints.length === 0) return 0;

    for (let i = 0; i < waypoints.length; i += 1) {
      if (!path || !path.visited.has(waypoints[i].cell)) return waypoints[i].order;
    }
    return 0;
  }

  // A ring rather than a fourth glyph family: the normal rune mark still shows underneath, so
  // a risk cell reads as "an ordinary rune, plus a condition" instead of a wholly different
  // kind of tile.
  function drawRiskRing(ctx, box, kind) {
    ctx.beginPath();
    ctx.arc(box.x + box.size / 2, box.y + box.size / 2, box.size * 0.36, 0, Math.PI * 2);
    ctx.strokeStyle = kind === 'wick' ? P.riskWick : P.riskPivot;
    ctx.lineWidth = Math.max(1, box.size * 0.045);
    ctx.stroke();
  }

  // Two concentric rings rather than one, so a bridge reads as "cross me twice" at a glance -
  // and both fill in solid once both passes are actually spent, the same "done" language the
  // rest of the board already uses for a lit rune.
  function drawBridgeMark(ctx, box, spent) {
    const cx = box.x + box.size / 2;
    const cy = box.y + box.size / 2;
    const colour = spent >= 2 ? P.bridgeDone : P.bridge;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1, box.size * 0.04);
    [0.32, 0.4].forEach(fraction => {
      ctx.beginPath();
      ctx.arc(cx, cy, box.size * fraction, 0, Math.PI * 2);
      ctx.stroke();
    });
  }

  function directionInto(from, cell, cols) {
    return {
      dc: Grid.colOf(cell, cols) - Grid.colOf(from, cols),
      dr: Grid.rowOf(cell, cols) - Grid.rowOf(from, cols)
    };
  }

  // A filled triangle at the one edge the rune may be entered from, pointing inward - the
  // permitted direction is a fact about the edge, not about the cell as a whole, so it is drawn
  // there rather than as a symbol in the middle.
  function drawOneWayChevron(ctx, box, cols, from, cell) {
    const dir = directionInto(from, cell, cols);
    const cx = box.x + box.size / 2;
    const cy = box.y + box.size / 2;

    let edgeX = cx;
    let edgeY = cy;
    let dirX = 0;
    let dirY = 0;
    if (dir.dc === 1) { edgeX = box.x; dirX = 1; }
    else if (dir.dc === -1) { edgeX = box.x + box.size; dirX = -1; }
    else if (dir.dr === 1) { edgeY = box.y; dirY = 1; }
    else if (dir.dr === -1) { edgeY = box.y + box.size; dirY = -1; }
    else return;

    const inset = box.size * 0.16;
    const half = box.size * 0.1;
    const perpX = -dirY;
    const perpY = dirX;

    ctx.beginPath();
    ctx.moveTo(edgeX + perpX * half, edgeY + perpY * half);
    ctx.lineTo(edgeX + dirX * inset * 2, edgeY + dirY * inset * 2);
    ctx.lineTo(edgeX - perpX * half, edgeY - perpY * half);
    ctx.closePath();
    ctx.fillStyle = P.oneWay;
    ctx.fill();
  }

  // A cell carries at most one of these - the annotation passes share a single `used` set
  // precisely so waypoints, risk runes and one-ways never land on the same cell - so there is
  // no ordering to fight over between them, only whether the plain rune mark still shows
  // underneath.
  function drawTile(ctx, layout, puzzle, cell, lit, marks) {
    const box = tileBox(layout, cell, puzzle.cols);
    const radius = box.size * R.cornerRadius;

    roundedRectPath(ctx, box.x, box.y, box.size, box.size, radius);
    ctx.fillStyle = lit ? P.tileCovered : P.tile;
    ctx.fill();
    ctx.strokeStyle = P.tileEdge;
    ctx.lineWidth = Math.max(1, box.size * 0.03);
    ctx.stroke();

    box.seed = cell;
    const order = marks && marks.waypointAt ? marks.waypointAt.get(cell) : undefined;

    if (order !== undefined) {
      drawWaypointPips(ctx, box, order, lit, order === marks.nextWaypoint);
      return;
    }

    drawRuneMark(ctx, box, lit);

    const risk = marks && marks.riskAt ? marks.riskAt.get(cell) : undefined;
    if (risk) drawRiskRing(ctx, box, risk.kind);

    const from = marks && marks.oneWayAt ? marks.oneWayAt.get(cell) : undefined;
    if (from !== undefined) drawOneWayChevron(ctx, box, puzzle.cols, from, cell);

    const passesAllowed = marks && marks.passesAt ? marks.passesAt.get(cell) : undefined;
    if (passesAllowed !== undefined) drawBridgeMark(ctx, box, passesSpent(marks.path, cell));
  }

  // A void carries no glyph at all. Rune tiles always do, so "marked" versus "empty" is
  // the single unambiguous cue for where the trail may go - important because one of the
  // rune marks is itself a cross and would otherwise read as a struck-out cell.
  function drawVoid(ctx, layout, puzzle, cell) {
    const box = tileBox(layout, cell, puzzle.cols);
    const inset = box.size * 0.08;
    roundedRectPath(
      ctx,
      box.x + inset,
      box.y + inset,
      box.size - inset * 2,
      box.size - inset * 2,
      box.size * 0.1
    );
    ctx.fillStyle = P.voidFill;
    ctx.fill();
    ctx.strokeStyle = P.voidEdge;
    ctx.lineWidth = Math.max(1, box.size * 0.025);
    ctx.stroke();
  }

  function tracePathPoints(ctx, points) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 1) {
      if (i === 0) ctx.moveTo(points[i].x, points[i].y);
      else ctx.lineTo(points[i].x, points[i].y);
    }
  }

  // A bridge cell is drawn on the trail twice, and a straight line back over itself would be
  // invisible - the "return" leg would sit exactly on top of the "outbound" one. Nudging the
  // *second* visit sideways, perpendicular to the step that reaches it, turns an overdrawn
  // line into a small readable loop at the bridge instead. Every other cell traces exactly
  // where it always did.
  function trailPoints(layout, puzzle, cells) {
    const passesAt = puzzle.annotationIndex ? puzzle.annotationIndex.passesAt : null;
    const seen = new Map();
    const points = new Array(cells.length);

    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      const base = centerOf(layout, cell, puzzle.cols);
      const allowed = passesAt ? passesAt.get(cell) || 1 : 1;

      if (allowed > 1) {
        const visit = (seen.get(cell) || 0) + 1;
        seen.set(cell, visit);
        if (visit > 1) {
          const prev = centerOf(layout, cells[i - 1], puzzle.cols);
          const dx = base.x - prev.x;
          const dy = base.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          const offset = layout.cell * 0.14;
          points[i] = { x: base.x + (-dy / len) * offset, y: base.y + (dx / len) * offset };
          continue;
        }
      }

      points[i] = base;
    }
    return points;
  }

  // Strand colours are looked up by index and fall back to the default palette entry (index
  // 0), which is set to the exact values the game always used - so a board with only one
  // trail looks identical to before this mechanic existed.
  function strandColour(index) {
    const list = P.strandColours;
    return list[index % list.length] || list[0];
  }

  // Each strand is its own polyline, stroked three times - a wide outer glow, the warm body,
  // then a thin bright core - in its own colour. Round joins and caps are what make each one
  // read as a single continuous thread of light rather than a chain of segments. Finished
  // strands are drawn from `path.strands`; the one currently being drawn is `path.cells`.
  function drawTrail(ctx, layout, puzzle, path) {
    if (!path) return;

    const segments = path.strands.map((cells, index) => ({ cells, colour: strandColour(index) }));
    segments.push({ cells: path.cells, colour: strandColour(path.strand) });

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    segments.forEach(segment => {
      if (segment.cells.length < 2) return;

      tracePathPoints(ctx, trailPoints(layout, puzzle, segment.cells));
      ctx.shadowColor = segment.colour.glow;
      ctx.shadowBlur = layout.cell * 0.55;
      ctx.strokeStyle = segment.colour.glow;
      ctx.lineWidth = layout.cell * R.glowWidth;
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = segment.colour.path;
      ctx.lineWidth = layout.cell * R.pathWidth;
      ctx.stroke();

      ctx.strokeStyle = segment.colour.core;
      ctx.lineWidth = layout.cell * R.pathWidth * 0.32;
      ctx.stroke();
    });

    ctx.restore();
  }

  function drawRing(ctx, point, radius, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawDiamond(ctx, point, radius, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(point.x, point.y - radius);
    ctx.lineTo(point.x + radius, point.y);
    ctx.lineTo(point.x, point.y + radius);
    ctx.lineTo(point.x - radius, point.y);
    ctx.closePath();
    ctx.stroke();
  }

  function drawMarkers(ctx, layout, puzzle, path, status) {
    const radius = layout.cell * R.markerRadius;
    const width = Math.max(1.5, layout.cell * 0.055);

    ctx.save();

    // Every strand's start rune is shown up front in its own colour, so the next trail's
    // starting point is never a surprise - it just is not enterable until its turn comes.
    const strands = puzzle.annotations ? puzzle.annotations.strands : null;
    if (strands && strands.length > 0) {
      strands.forEach((strand, index) => {
        drawRing(ctx, centerOf(layout, strand.start, puzzle.cols), radius, strandColour(index).ring, width);
      });
    } else {
      drawRing(ctx, centerOf(layout, puzzle.start, puzzle.cols), radius, P.start, width);
    }

    const reached = Boolean(path && path.visited.has(puzzle.end));
    let colour = P.end;
    if (status === 'failed') colour = P.endFail;
    else if (reached) colour = P.endLit;

    drawDiamond(ctx, centerOf(layout, puzzle.end, puzzle.cols), radius, colour, width);
    ctx.restore();
  }

  function drawHead(ctx, layout, puzzle, path, time) {
    if (!path) return;
    const head = path.cells[path.cells.length - 1];
    const point = centerOf(layout, head, puzzle.cols);
    const phase = (time % R.pulsePeriodMs) / R.pulsePeriodMs;
    const pulse = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);

    ctx.save();
    for (let ring = 0; ring < 3; ring += 1) {
      ctx.globalAlpha = (0.34 - ring * 0.1) * (0.55 + 0.45 * pulse);
      ctx.fillStyle = P.head;
      ctx.beginPath();
      ctx.arc(point.x, point.y, layout.cell * (0.18 + ring * 0.1 + pulse * 0.05), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // On a solve, a bead of light runs the finished trail from start to end.
  function drawSweep(ctx, layout, puzzle, path, elapsed) {
    const progress = elapsed / R.sweepDurationMs;
    if (progress < 0 || progress > 1) return;

    const cells = path.cells;
    const exact = progress * (cells.length - 1);
    const index = Math.min(cells.length - 2, Math.floor(exact));
    const blend = exact - index;
    const from = centerOf(layout, cells[index], puzzle.cols);
    const to = centerOf(layout, cells[index + 1], puzzle.cols);
    const point = {
      x: from.x + (to.x - from.x) * blend,
      y: from.y + (to.y - from.y) * blend
    };

    ctx.save();
    for (let ring = 0; ring < 4; ring += 1) {
      ctx.globalAlpha = (0.5 - ring * 0.11) * (1 - progress * 0.4);
      ctx.fillStyle = P.pathCore;
      ctx.beginPath();
      ctx.arc(point.x, point.y, layout.cell * (0.16 + ring * 0.13), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Resolved once per board rebuild rather than per cell, so the per-cell loop only ever does a
  // map lookup even once several rules are in play.
  function marksFor(puzzle, path) {
    const index = puzzle.annotationIndex;
    if (!index) return null;
    return {
      waypointAt: index.waypointAt,
      nextWaypoint: nextWaypointOrder(puzzle, path),
      riskAt: index.riskAt,
      oneWayAt: index.oneWayAt,
      passesAt: index.passesAt,
      path
    };
  }

  // How many of a bridge cell's required passes the trail has actually spent, read straight
  // off the path the way `drawMarkers` already reads `visited` directly rather than going
  // through `Path`'s API.
  function passesSpent(path, cell) {
    if (!path || !path.visited.has(cell)) return 0;
    return (path.passes && path.passes.get(cell)) || 1;
  }

  // In Prediction, once the study window ends, a void that has not been bumped yet is drawn
  // exactly like an ordinary rune tile - a rune mark and all - so there is nothing to read off
  // the board itself that distinguishes "empty" from "real". A void the player has already
  // bumped into stays revealed for the rest of the round, since that information was paid for.
  function drawCells(ctx, layout, puzzle, path, concealment) {
    const total = puzzle.cols * puzzle.rows;
    const marks = marksFor(puzzle, path);
    const peeked = concealment && concealment.peeked;

    for (let cell = 0; cell < total; cell += 1) {
      const isVoid = puzzle.blockedSet.has(cell);
      const hidden = isVoid && concealment && concealment.concealed && !(peeked && peeked.has(cell));

      if (isVoid && !hidden) drawVoid(ctx, layout, puzzle, cell);
      else drawTile(ctx, layout, puzzle, cell, Boolean(path && path.visited.has(cell)), marks);
    }
  }

  // The board layer - backdrop, voids, tiles and rune marks - changes only when the trail
  // changes, but the trail's glow has to be redrawn every frame to animate. Caching the
  // layer means a 15x15 board stops rebuilding a few hundred rounded rects sixty times a
  // second and blits one image instead.
  let cache = null;

  function invalidate() {
    cache = null;
  }

  function offscreenCanvas(pixels) {
    const doc = root.document;
    if (!doc || typeof doc.createElement !== 'function') return null;

    const canvas = doc.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    canvas.width = pixels;
    canvas.height = pixels;

    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.setTransform !== 'function') return null;
    return { canvas, ctx };
  }

  function cacheKey(puzzle, path, ratio) {
    return [
      puzzle.cols,
      puzzle.rows,
      puzzle.seed,
      puzzle.activeCount,
      puzzle.blocked.length,
      ratio,
      path ? path.revision || 0 : -1
    ].join('|');
  }

  // Returns the cached layer canvas, or null when no offscreen surface is available - in
  // which case the caller falls back to drawing the cells straight onto the visible canvas.
  function boardLayer(puzzle, path, layout, ratio) {
    const key = cacheKey(puzzle, path, ratio);
    if (cache && cache.key === key) return cache.canvas;

    const pixels = Math.max(1, Math.round(R.size * ratio));
    const surface = cache && cache.pixels === pixels ? cache : offscreenCanvas(pixels);
    if (!surface) return null;

    const ctx = surface.ctx;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, R.size, R.size);
    ctx.fillStyle = P.backdrop;
    ctx.fillRect(0, 0, R.size, R.size);
    drawCells(ctx, layout, puzzle, path);

    cache = { canvas: surface.canvas, ctx: surface.ctx, pixels, key };
    return cache.canvas;
  }

  function draw(canvas, state, time) {
    if (!canvas || !state || !state.puzzle) return;
    if (typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const puzzle = state.puzzle;
    const path = state.path;
    const ratio = canvas.width ? canvas.width / R.size : 1;
    const now = typeof time === 'number' && Number.isFinite(time) ? time : 0;
    const layout = layoutFor(puzzle);

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    // The layer is drawn into the logical 720 box under the same transform as everything
    // else, so this stays a single setTransform per frame.
    const layer = R.cacheBoardLayer && typeof ctx.drawImage === 'function'
      ? boardLayer(puzzle, path, layout, ratio)
      : null;

    if (layer) {
      ctx.clearRect(0, 0, R.size, R.size);
      ctx.drawImage(layer, 0, 0, R.size, R.size);
    } else {
      ctx.clearRect(0, 0, R.size, R.size);
      ctx.fillStyle = P.backdrop;
      ctx.fillRect(0, 0, R.size, R.size);
      drawCells(ctx, layout, puzzle, path);
    }

    drawTrail(ctx, layout, puzzle, path);
    drawMarkers(ctx, layout, puzzle, path, state.status);

    if (state.status === 'solved') drawSweep(ctx, layout, puzzle, path, now - state.solvedAt);
    else drawHead(ctx, layout, puzzle, path, now);
  }

  Lightpath.Render = { layoutFor, centerOf, resize, cellAtPoint, draw, invalidate };
})(typeof window !== 'undefined' ? window : globalThis);
