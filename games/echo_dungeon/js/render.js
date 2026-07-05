(function(window) {
    'use strict';

    const ns = window.EchoDungeon;
    const TILE = ns.TILE_TYPES;

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    class Renderer {
        constructor(canvas) {
            this.canvas = canvas;
            this.ctx = canvas.getContext('2d');
            this.tileSize = 28;
            this.lastWidth = 0;
            this.lastHeight = 0;
        }

        resize() {
            const width = Math.max(320, this.canvas.clientWidth || this.canvas.width);
            const height = Math.max(240, this.canvas.clientHeight || this.canvas.height);
            const pixelRatio = window.devicePixelRatio || 1;
            if (this.lastWidth === width && this.lastHeight === height && this.canvas.width === Math.floor(width * pixelRatio)) return;
            this.lastWidth = width;
            this.lastHeight = height;
            this.canvas.width = Math.floor(width * pixelRatio);
            this.canvas.height = Math.floor(height * pixelRatio);
            this.ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        }

        render(state) {
            this.resize();
            const ctx = this.ctx;
            const width = this.lastWidth;
            const height = this.lastHeight;
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = '#050504';
            ctx.fillRect(0, 0, width, height);
            this.tileSize = clamp(Math.floor(Math.min(width / 18, height / 13)), 22, 38);

            const camera = {
                x: state.player.x * this.tileSize - width / 2 + this.tileSize / 2,
                y: state.player.y * this.tileSize - height / 2 + this.tileSize / 2
            };

            this.drawTiles(ctx, state, camera, width, height);
            this.drawPulses(ctx, state, camera);
            this.drawEntities(ctx, state, camera);
            this.drawPlayer(ctx, state, camera);
            this.drawListeningHints(ctx, state, camera);
            this.drawDarkness(ctx, state, width, height);
        }

        screenPoint(x, y, camera) {
            return {
                x: x * this.tileSize - camera.x,
                y: y * this.tileSize - camera.y
            };
        }

        drawTiles(ctx, state, camera, width, height) {
            const dungeon = state.dungeon;
            const minX = Math.max(0, Math.floor(camera.x / this.tileSize) - 2);
            const minY = Math.max(0, Math.floor(camera.y / this.tileSize) - 2);
            const maxX = Math.min(dungeon.width - 1, Math.ceil((camera.x + width) / this.tileSize) + 2);
            const maxY = Math.min(dungeon.height - 1, Math.ceil((camera.y + height) / this.tileSize) + 2);

            for (let y = minY; y <= maxY; y++) {
                for (let x = minX; x <= maxX; x++) {
                    const tile = dungeon.getTile(x, y);
                    const playerDist = ns.distance({ x, y }, state.player);
                    const personallyVisible = playerDist <= ns.CONFIG.player.personalAura;
                    const revealed = tile.revealedUntil > state.time || personallyVisible;
                    if (!revealed && !tile.memory) continue;
                    const point = this.screenPoint(x, y, camera);
                    const alpha = revealed ? clamp((tile.revealedUntil - state.time) / 1.6, 0.28, 1) : 0.18;
                    ctx.globalAlpha = alpha;
                    ctx.fillStyle = tile.type === TILE.WALL ? '#6c5438' : tile.type === TILE.DOOR ? '#9a7142' : tile.type === TILE.GATE ? '#279e8e' : '#1d1a15';
                    ctx.fillRect(point.x, point.y, this.tileSize + 1, this.tileSize + 1);
                    if (tile.type === TILE.WALL || tile.type === TILE.DOOR) {
                        ctx.strokeStyle = 'rgba(245, 205, 128, 0.28)';
                        ctx.strokeRect(point.x + 1, point.y + 1, this.tileSize - 2, this.tileSize - 2);
                    }
                    if (tile.secret && !tile.secretRevealed && revealed) {
                        ctx.strokeStyle = '#83d8c2';
                        ctx.beginPath();
                        ctx.moveTo(point.x + 7, point.y + this.tileSize - 8);
                        ctx.lineTo(point.x + this.tileSize - 7, point.y + 7);
                        ctx.stroke();
                    }
                    ctx.globalAlpha = revealed ? 1 : 0.35;
                    this.drawTileContents(ctx, state, tile, point);
                    ctx.globalAlpha = 1;
                }
            }
        }

        drawTileContents(ctx, state, tile, point) {
            const centerX = point.x + this.tileSize / 2;
            const centerY = point.y + this.tileSize / 2;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `${Math.max(12, Math.floor(this.tileSize * 0.48))}px monospace`;
            if (tile.key) {
                ctx.fillStyle = '#f0c676';
                ctx.fillText('K', centerX, centerY);
            }
            if (tile.type === TILE.GATE) {
                ctx.fillStyle = '#83d8c2';
                ctx.fillText('G', centerX, centerY);
            }
            if (tile.trap && tile.trap.armed && tile.trap.revealedUntil > state.time) {
                ctx.fillStyle = '#d84a3d';
                ctx.fillText('!', centerX, centerY);
            }
            if (tile.loot && !tile.loot.taken && tile.loot.revealedUntil > state.time) {
                ctx.fillStyle = '#b9dd7a';
                ctx.fillText('$', centerX, centerY);
            }
        }

        drawPulses(ctx, state, camera) {
            state.pulses.forEach(pulse => {
                const age = state.time - pulse.start;
                const progress = clamp(age / pulse.duration, 0, 1);
                const radius = pulse.range * this.tileSize * progress;
                const point = this.screenPoint(pulse.x + 0.5, pulse.y + 0.5, camera);
                ctx.globalAlpha = 1 - progress;
                ctx.strokeStyle = pulse.color;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.globalAlpha = 1;
            });
        }

        drawEntities(ctx, state, camera) {
            state.dungeon.enemies.forEach(enemy => {
                if (enemy.revealUntil <= state.time && ns.distance(enemy, state.player) > 1.4) return;
                const point = this.screenPoint(enemy.x, enemy.y, camera);
                const def = ns.CONFIG.enemies[enemy.kind];
                ctx.fillStyle = def.color;
                ctx.globalAlpha = enemy.revealUntil > state.time ? 0.95 : 0.45;
                ctx.beginPath();
                ctx.moveTo(point.x + this.tileSize / 2, point.y + 5);
                ctx.lineTo(point.x + this.tileSize - 5, point.y + this.tileSize - 5);
                ctx.lineTo(point.x + 5, point.y + this.tileSize - 5);
                ctx.closePath();
                ctx.fill();
                ctx.globalAlpha = 1;
            });
        }

        drawPlayer(ctx, state, camera) {
            const point = this.screenPoint(state.player.x, state.player.y, camera);
            const centerX = point.x + this.tileSize / 2;
            const centerY = point.y + this.tileSize / 2;
            ctx.fillStyle = '#f4ead7';
            ctx.beginPath();
            ctx.arc(centerX, centerY, this.tileSize * 0.28, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#83d8c2';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(centerX, centerY);
            ctx.lineTo(centerX + state.player.facing.x * this.tileSize * 0.48, centerY + state.player.facing.y * this.tileSize * 0.48);
            ctx.stroke();
        }

        drawListeningHints(ctx, state, camera) {
            if (state.player.idleTime < 0.9) return;
            const nearby = state.dungeon.enemies
                .filter(enemy => ns.distance(enemy, state.player) <= 9 && enemy.revealUntil <= state.time)
                .slice(0, 3);
            nearby.forEach(enemy => {
                const from = this.screenPoint(state.player.x + 0.5, state.player.y + 0.5, camera);
                const dx = Math.sign(enemy.x - state.player.x);
                const dy = Math.sign(enemy.y - state.player.y);
                ctx.strokeStyle = 'rgba(240, 198, 118, 0.42)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(from.x, from.y);
                ctx.lineTo(from.x + dx * this.tileSize * 1.1, from.y + dy * this.tileSize * 1.1);
                ctx.stroke();
            });
        }

        drawDarkness(ctx, state, width, height) {
            const huntAlpha = clamp(state.hunt / 160, 0, 0.42);
            if (huntAlpha <= 0) return;
            ctx.fillStyle = `rgba(99, 20, 16, ${huntAlpha})`;
            ctx.fillRect(0, 0, width, height);
        }
    }

    ns.Renderer = Renderer;
})(window);
