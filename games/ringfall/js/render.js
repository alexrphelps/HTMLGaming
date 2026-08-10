(function initRingfallRender(root) {
  'use strict';

  const Ringfall = root.Ringfall;
  const CFG = Ringfall.CONFIG;
  const Board = Ringfall.Board;

  const SIZE = 900;
  const CENTER = SIZE / 2;
  const OUTER_RADIUS = 380;
  const TILE_RADIUS = 15;

  function outerPixelPos(index) {
    const angleDeg = -90 + index * (360 / CFG.OUTER_RING_SIZE);
    const rad = (angleDeg * Math.PI) / 180;
    return { x: CENTER + OUTER_RADIUS * Math.cos(rad), y: CENTER + OUTER_RADIUS * Math.sin(rad) };
  }

  function innerPixelPos(line, index) {
    const start = outerPixelPos(line * 12);
    const end = outerPixelPos(((line + 1) % 3) * 12);
    const t = (index + 1) / (CFG.INNER_LINE_LENGTH + 1);
    return { x: start.x + t * (end.x - start.x), y: start.y + t * (end.y - start.y) };
  }

  function tilePixelPos(pos) {
    return pos.path === 'outer' ? outerPixelPos(pos.index) : innerPixelPos(pos.line, pos.index);
  }

  function drawTracks(g) {
    g.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    g.lineWidth = 3;

    g.beginPath();
    g.arc(CENTER, CENTER, OUTER_RADIUS, 0, Math.PI * 2);
    g.stroke();

    for (let line = 0; line < 3; line++) {
      const start = outerPixelPos(line * 12);
      const end = outerPixelPos(((line + 1) % 3) * 12);
      g.beginPath();
      g.moveTo(start.x, start.y);
      g.lineTo(end.x, end.y);
      g.stroke();
    }
  }

  function drawTile(g, tile) {
    const pos = tile.path === 'outer' ? { path: 'outer', index: tile.index } : { path: 'inner', line: tile.line, index: tile.index };
    const p = tilePixelPos(pos);
    const isJunction = tile.type === 'junction';
    const def = Ringfall.SpaceTypes.byId(tile.type);

    const radius = isJunction ? TILE_RADIUS + 5 : TILE_RADIUS;
    g.beginPath();
    g.arc(p.x, p.y, radius, 0, Math.PI * 2);

    if (tile.discovered || isJunction) {
      g.fillStyle = def ? def.color : '#4a5568';
    } else if (tile.decoy) {
      g.fillStyle = '#ff3f3f';
    } else {
      g.fillStyle = '#1f2937';
    }
    g.fill();
    g.lineWidth = isJunction ? 3 : 1.5;
    g.strokeStyle = isJunction ? '#f8fafc' : 'rgba(15, 23, 42, 0.6)';
    g.stroke();

    g.fillStyle = '#0f172a';
    g.font = `${isJunction ? 16 : 13}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const icon = tile.discovered || isJunction ? (def ? def.icon : '?') : '?';
    g.fillText(icon, p.x, p.y + 1);

    tile._screenPos = p;
  }

  function groupPlayersByTileKey(match) {
    const groups = {};
    match.players.forEach((p) => {
      if (p.lives <= 0) return;
      const key = Board.tileKey(p.pos);
      groups[key] = groups[key] || [];
      groups[key].push(p);
    });
    return groups;
  }

  function drawPlayers(g, match) {
    const groups = groupPlayersByTileKey(match);
    Object.keys(groups).forEach((key) => {
      const players = groups[key];
      const tile = match.tiles[key];
      const p = tilePixelPos({ path: tile.path, index: tile.index, line: tile.line });
      players.forEach((player, i) => {
        const offsetAngle = (i / players.length) * Math.PI * 2;
        const offsetR = players.length > 1 ? 16 : 0;
        const x = p.x + offsetR * Math.cos(offsetAngle);
        const y = p.y - 26 + offsetR * Math.sin(offsetAngle);
        g.beginPath();
        g.arc(x, y, 11, 0, Math.PI * 2);
        g.fillStyle = player.color;
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = player.lives <= 0 ? '#000' : '#0f172a';
        g.stroke();
        g.fillStyle = '#0f172a';
        g.font = 'bold 11px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(player.id + 1), x, y + 1);
      });
    });
  }

  function draw(canvas, match) {
    const g = canvas.getContext('2d');
    g.clearRect(0, 0, SIZE, SIZE);
    g.fillStyle = '#0b1120';
    g.fillRect(0, 0, SIZE, SIZE);

    drawTracks(g);
    Object.values(match.tiles).forEach((tile) => drawTile(g, tile));
    drawPlayers(g, match);
  }

  Ringfall.Render = { draw, SIZE, tilePixelPos };
})(typeof window !== 'undefined' ? window : globalThis);
