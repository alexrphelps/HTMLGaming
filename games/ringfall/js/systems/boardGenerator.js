(function initRingfallBoardGenerator(root) {
  'use strict';

  const Ringfall = root.Ringfall;
  const CFG = Ringfall.CONFIG;
  const Board = Ringfall.Board;

  function makeTile(pos, type, alwaysDiscovered) {
    return {
      key: Board.tileKey(pos),
      path: pos.path,
      index: pos.index,
      line: pos.line,
      type,
      discovered: !!alwaysDiscovered,
      decoy: false
    };
  }

  function outerSegmentKeys(line) {
    // The 11 non-junction outer tiles strictly between junction (line*12)
    // and the next junction, e.g. line 0 -> outer indices 1..11.
    const start = line * 12;
    const keys = [];
    for (let offset = 1; offset < 12; offset++) {
      keys.push(`O${(start + offset) % CFG.OUTER_RING_SIZE}`);
    }
    return keys;
  }

  function innerLineKeys(line) {
    const keys = [];
    for (let i = 0; i < CFG.INNER_LINE_LENGTH; i++) keys.push(`I${line}_${i}`);
    return keys;
  }

  function ensureTypePresent(tiles, keys, requiredType, rng) {
    if (keys.some((k) => tiles[k].type === requiredType)) return;
    const swappable = keys.filter((k) => tiles[k].type === 'neutral' || tiles[k].type === 'volatile');
    const pool = swappable.length ? swappable : keys;
    const targetKey = rng.pick(pool);
    tiles[targetKey].type = requiredType;
  }

  function dampLandmineAdjacency(tiles, rng) {
    for (let i = 0; i < CFG.OUTER_RING_SIZE; i++) {
      const key = `O${i}`;
      const nextKey = `O${(i + 1) % CFG.OUTER_RING_SIZE}`;
      const tile = tiles[key];
      const next = tiles[nextKey];
      if (tile.type === 'landmine' && next.type === 'landmine') {
        next.type = 'neutral';
      }
    }
  }

  function applyFairnessConstraints(tiles, rng) {
    for (let line = 0; line < 3; line++) {
      ensureTypePresent(tiles, outerSegmentKeys(line), 'shrine', rng);
      ensureTypePresent(tiles, innerLineKeys(line), 'itemCache', rng);
    }
    dampLandmineAdjacency(tiles, rng);
  }

  function generateBoard(rng) {
    const pool = Ringfall.SpaceTypes.REGISTRY.filter((t) => t.weight > 0);
    const tiles = {};

    for (let i = 0; i < CFG.OUTER_RING_SIZE; i++) {
      const pos = { path: 'outer', index: i };
      if (Board.isJunctionOuterIndex(i)) {
        const tile = makeTile(pos, 'junction', true);
        tiles[tile.key] = tile;
      } else {
        const type = rng.weightedPick(pool).id;
        const tile = makeTile(pos, type, false);
        tiles[tile.key] = tile;
      }
    }

    for (let line = 0; line < 3; line++) {
      for (let i = 0; i < CFG.INNER_LINE_LENGTH; i++) {
        const pos = { path: 'inner', line, index: i };
        const type = rng.weightedPick(pool).id;
        const tile = makeTile(pos, type, false);
        tiles[tile.key] = tile;
      }
    }

    applyFairnessConstraints(tiles, rng);
    return tiles;
  }

  Ringfall.BoardGenerator = { generateBoard };
})(typeof window !== 'undefined' ? window : globalThis);
