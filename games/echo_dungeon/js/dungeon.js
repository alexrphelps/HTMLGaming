(function(window) {
    'use strict';

    const ns = window.EchoDungeon;
    const TILE = ns.TILE_TYPES;

    function createCell(type) {
        return {
            type,
            memory: false,
            revealedUntil: 0,
            echo: 0,
            secret: false,
            secretRevealed: false,
            trap: null,
            loot: null,
            key: false
        };
    }

    function roomCenter(room) {
        return {
            x: Math.floor(room.x + room.w / 2),
            y: Math.floor(room.y + room.h / 2)
        };
    }

    function manhattan(a, b) {
        return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    }

    class Dungeon {
        constructor(seed, options = {}) {
            this.seed = seed;
            this.rng = new ns.Rng(seed);
            this.width = options.width || ns.CONFIG.dungeon.width;
            this.height = options.height || ns.CONFIG.dungeon.height;
            this.tiles = Array.from({ length: this.width * this.height }, () => createCell(TILE.WALL));
            this.rooms = [];
            this.enemies = [];
            this.keys = [];
            this.gate = { x: 0, y: 0 };
            this.start = { x: Math.floor(this.width / 2), y: Math.floor(this.height / 2) };
            this.generate();
        }

        index(x, y) {
            return y * this.width + x;
        }

        inBounds(x, y) {
            return x >= 0 && y >= 0 && x < this.width && y < this.height;
        }

        getTile(x, y) {
            if (!this.inBounds(x, y)) return null;
            return this.tiles[this.index(x, y)];
        }

        setType(x, y, type) {
            const tile = this.getTile(x, y);
            if (tile) tile.type = type;
        }

        isWalkable(x, y) {
            const tile = this.getTile(x, y);
            if (!tile) return false;
            if (tile.type === TILE.WALL && !tile.secretRevealed) return false;
            return tile.type === TILE.FLOOR || tile.type === TILE.DOOR || tile.type === TILE.GATE || tile.secretRevealed;
        }

        carveRoom(room) {
            for (let y = room.y; y < room.y + room.h; y++) {
                for (let x = room.x; x < room.x + room.w; x++) {
                    this.setType(x, y, TILE.FLOOR);
                }
            }
            this.rooms.push(room);
        }

        carveTunnel(a, b) {
            const horizontalFirst = this.rng.chance(0.5);
            const carveLine = (fromX, fromY, toX, toY) => {
                let x = fromX;
                let y = fromY;
                while (x !== toX || y !== toY) {
                    this.setType(x, y, TILE.FLOOR);
                    if (x < toX) x++;
                    else if (x > toX) x--;
                    else if (y < toY) y++;
                    else if (y > toY) y--;
                }
                this.setType(toX, toY, TILE.FLOOR);
            };

            if (horizontalFirst) {
                carveLine(a.x, a.y, b.x, a.y);
                carveLine(b.x, a.y, b.x, b.y);
            } else {
                carveLine(a.x, a.y, a.x, b.y);
                carveLine(a.x, b.y, b.x, b.y);
            }
        }

        overlaps(room) {
            return this.rooms.some(existing => (
                room.x - 1 < existing.x + existing.w &&
                room.x + room.w + 1 > existing.x &&
                room.y - 1 < existing.y + existing.h &&
                room.y + room.h + 1 > existing.y
            ));
        }

        generate() {
            const startRoom = {
                x: Math.floor(this.width / 2) - 3,
                y: Math.floor(this.height / 2) - 3,
                w: 7,
                h: 7
            };
            this.carveRoom(startRoom);
            this.start = roomCenter(startRoom);

            let attempts = 0;
            while (this.rooms.length < ns.CONFIG.dungeon.roomCount && attempts < 150) {
                attempts++;
                const w = this.rng.int(5, 9) | 1;
                const h = this.rng.int(5, 9) | 1;
                const room = {
                    x: this.rng.int(2, this.width - w - 3),
                    y: this.rng.int(2, this.height - h - 3),
                    w,
                    h
                };
                if (this.overlaps(room)) continue;
                const previousCenter = roomCenter(this.rooms[this.rooms.length - 1]);
                const nextCenter = roomCenter(room);
                this.carveRoom(room);
                this.carveTunnel(previousCenter, nextCenter);
            }

            this.placeDoors();
            this.placeObjectives();
            this.placeSecrets();
            this.placeTraps();
            this.placeLoot();
            this.placeEnemies();
            this.clearSafeStart();
        }

        floorCells() {
            const cells = [];
            for (let y = 1; y < this.height - 1; y++) {
                for (let x = 1; x < this.width - 1; x++) {
                    const tile = this.getTile(x, y);
                    if (tile && (tile.type === TILE.FLOOR || tile.type === TILE.DOOR)) {
                        cells.push({ x, y, tile });
                    }
                }
            }
            return cells;
        }

        placeDoors() {
            const candidates = this.floorCells().filter(({ x, y }) => {
                const horizontalWalls = this.getTile(x - 1, y).type === TILE.WALL && this.getTile(x + 1, y).type === TILE.WALL;
                const verticalWalls = this.getTile(x, y - 1).type === TILE.WALL && this.getTile(x, y + 1).type === TILE.WALL;
                return horizontalWalls || verticalWalls;
            });
            this.rng.shuffle(candidates).slice(0, 9).forEach(({ x, y }) => this.setType(x, y, TILE.DOOR));
        }

        placeObjectives() {
            const ordered = this.rooms
                .map(room => ({ room, center: roomCenter(room) }))
                .filter(item => manhattan(item.center, this.start) > ns.CONFIG.dungeon.safeRadius)
                .sort((a, b) => manhattan(b.center, this.start) - manhattan(a.center, this.start));

            const gateRoom = ordered[0] || { center: this.start };
            this.gate = { x: gateRoom.center.x, y: gateRoom.center.y };
            this.setType(this.gate.x, this.gate.y, TILE.GATE);

            const keyRooms = this.rng.shuffle(ordered.slice(1)).slice(0, ns.CONFIG.dungeon.keyCount);
            keyRooms.forEach(item => {
                const tile = this.getTile(item.center.x, item.center.y);
                if (tile) {
                    tile.key = true;
                    this.keys.push({ x: item.center.x, y: item.center.y });
                }
            });
        }

        placeSecrets() {
            const candidates = [];
            for (let y = 2; y < this.height - 2; y++) {
                for (let x = 2; x < this.width - 2; x++) {
                    const tile = this.getTile(x, y);
                    if (!tile || tile.type !== TILE.WALL) continue;
                    const touchesFloor = this.neighbors(x, y, false).some(pos => {
                        const neighbor = this.getTile(pos.x, pos.y);
                        return neighbor && neighbor.type !== TILE.WALL;
                    });
                    if (touchesFloor) candidates.push({ x, y });
                }
            }
            this.rng.shuffle(candidates).slice(0, ns.CONFIG.dungeon.secretCount).forEach(({ x, y }) => {
                const tile = this.getTile(x, y);
                tile.secret = true;
            });
        }

        isProtectedCell(x, y) {
            if (manhattan({ x, y }, this.start) <= ns.CONFIG.dungeon.safeRadius) return true;
            if (manhattan({ x, y }, this.gate) <= 1) return true;
            return this.keys.some(key => manhattan(key, { x, y }) <= 1);
        }

        randomOpenCell(predicate) {
            const cells = this.rng.shuffle(this.floorCells());
            return cells.find(({ x, y, tile }) => {
                if (this.isProtectedCell(x, y)) return false;
                if (tile.key || tile.loot || tile.trap || tile.type === TILE.GATE) return false;
                return predicate ? predicate({ x, y, tile }) : true;
            }) || null;
        }

        placeTraps() {
            const trapKinds = Object.values(ns.TRAP_TYPES);
            for (let index = 0; index < ns.CONFIG.dungeon.trapCount; index++) {
                const spot = this.randomOpenCell();
                if (!spot) break;
                spot.tile.trap = {
                    kind: this.rng.pick(trapKinds),
                    armed: true,
                    revealedUntil: 0
                };
            }
        }

        placeLoot() {
            const lootKinds = [
                ns.LOOT_TYPES.TUNING_FORK,
                ns.LOOT_TYPES.TUNING_FORK,
                ns.LOOT_TYPES.SOFTSOLES,
                ns.LOOT_TYPES.SPLIT_ECHO,
                ns.LOOT_TYPES.BONE_CHARM,
                ns.LOOT_TYPES.HEART
            ];
            for (let index = 0; index < ns.CONFIG.dungeon.lootCount; index++) {
                const spot = this.randomOpenCell();
                if (!spot) break;
                spot.tile.loot = {
                    kind: this.rng.pick(lootKinds),
                    taken: false,
                    revealedUntil: 0
                };
            }
        }

        placeEnemies() {
            const rooms = this.rng.shuffle(this.rooms.slice(1));
            rooms.forEach((room, index) => {
                const center = roomCenter(room);
                if (this.isProtectedCell(center.x, center.y)) return;
                const kinds = index % 5 === 0 ? ['bellwraith'] : index % 2 === 0 ? ['stalker'] : ['listener'];
                const kind = kinds[0];
                this.enemies.push({
                    id: `enemy-${index}`,
                    kind,
                    x: center.x,
                    y: center.y,
                    health: ns.CONFIG.enemies[kind].health,
                    awake: false,
                    target: null,
                    revealUntil: 0,
                    moveCooldown: this.rng.next() * 0.5,
                    attackCooldown: 0,
                    alert: 0,
                    state: 'listening'
                });
            });
        }

        clearSafeStart() {
            const safeRadius = ns.CONFIG.dungeon.safeRadius;
            this.enemies = this.enemies.filter(enemy => manhattan(enemy, this.start) > safeRadius);
            this.floorCells().forEach(({ x, y, tile }) => {
                if (manhattan({ x, y }, this.start) <= safeRadius) {
                    tile.trap = null;
                    tile.loot = null;
                    tile.key = false;
                }
            });
        }

        neighbors(x, y, diagonal = false) {
            const deltas = diagonal
                ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
                : [[1, 0], [-1, 0], [0, 1], [0, -1]];
            return deltas
                .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
                .filter(pos => this.inBounds(pos.x, pos.y));
        }

        findPath(start, goal) {
            const startKey = `${start.x},${start.y}`;
            const goalKey = `${goal.x},${goal.y}`;
            const queue = [start];
            const visited = new Set([startKey]);
            const cameFrom = new Map();

            while (queue.length) {
                const current = queue.shift();
                const currentKey = `${current.x},${current.y}`;
                if (currentKey === goalKey) {
                    const path = [goal];
                    let cursor = currentKey;
                    while (cursor !== startKey) {
                        const previous = cameFrom.get(cursor);
                        if (!previous) break;
                        const [px, py] = previous.split(',').map(Number);
                        path.unshift({ x: px, y: py });
                        cursor = previous;
                    }
                    return path;
                }

                this.neighbors(current.x, current.y).forEach(next => {
                    const key = `${next.x},${next.y}`;
                    if (visited.has(key) || !this.isWalkable(next.x, next.y)) return;
                    visited.add(key);
                    cameFrom.set(key, currentKey);
                    queue.push(next);
                });
            }

            return [];
        }
    }

    ns.Dungeon = Dungeon;
    ns.createCell = createCell;
    ns.manhattan = manhattan;
})(window);
