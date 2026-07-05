(function(window) {
    'use strict';

    const ns = window.EchoDungeon;

    class Game {
        constructor(options = {}) {
            this.document = options.document || window.document;
            this.canvas = this.document.getElementById('game-canvas');
            this.state = ns.createRun(options.seed || Math.floor(Date.now() % 1000000));
            this.renderer = new ns.Renderer(this.canvas);
            this.input = new ns.InputManager(window);
            this.audio = new ns.AudioSystem();
            this.hud = new ns.Hud(this.document);
            this.lastFrame = 0;
            this.running = false;
            this.boundLoop = timestamp => this.loop(timestamp);
            this.bindButtons();
            ns.emitPulse(this.state, this.state.dungeon, 'whisper', { free: true, silentMessage: true });
        }

        bindButtons() {
            this.document.querySelectorAll('[data-pulse]').forEach(button => {
                button.addEventListener('click', () => this.triggerPulse(button.getAttribute('data-pulse')));
            });
            this.document.getElementById('decoy-btn').addEventListener('click', () => this.useDecoy());
            this.document.getElementById('mute-btn').addEventListener('click', event => {
                const enabled = this.audio.toggle();
                event.currentTarget.textContent = enabled ? 'Sound' : 'Muted';
            });
            this.document.getElementById('overlay-action').addEventListener('click', () => this.restart());
        }

        start() {
            this.running = true;
            this.lastFrame = performance.now();
            window.requestAnimationFrame(this.boundLoop);
        }

        restart(seed) {
            this.state = ns.createRun(seed || Math.floor(Date.now() % 1000000));
            ns.emitPulse(this.state, this.state.dungeon, 'whisper', { free: true, silentMessage: true });
            this.hud.hideOverlay();
        }

        triggerPulse(kind) {
            const result = ns.emitPulse(this.state, this.state.dungeon, kind);
            if (result) this.audio.playPulse(kind);
        }

        useDecoy() {
            if (ns.deployDecoy(this.state, this.state.dungeon)) {
                this.audio.playPulse('clap');
            }
        }

        loop(timestamp) {
            if (!this.running) return;
            const dt = Math.min(0.08, (timestamp - this.lastFrame) / 1000 || 0);
            this.lastFrame = timestamp;
            this.update(dt);
            this.renderer.render(this.state);
            this.hud.update(this.state);
            window.requestAnimationFrame(this.boundLoop);
        }

        update(dt) {
            this.state.time += dt;
            ns.tickMessages(this.state, dt);
            if (this.state.mode === 'playing') {
                this.handleActions();
                this.handleMovement(dt);
                ns.updateSoundState(this.state, dt);
                ns.updateEnemies(this.state, this.state.dungeon, dt);
                this.state.player.damageCooldown = Math.max(0, this.state.player.damageCooldown - dt);
            }
        }

        handleActions() {
            this.input.consumeActions().forEach(action => {
                if (action.type === 'pulse') this.triggerPulse(action.kind);
                if (action.type === 'decoy') this.useDecoy();
                if (action.type === 'mute') this.audio.toggle();
                if (action.type === 'restart') this.restart();
            });
        }

        handleMovement(dt) {
            const player = this.state.player;
            player.moveCooldown = Math.max(0, player.moveCooldown - dt);
            const vector = this.input.movementVector();
            if (vector.x === 0 && vector.y === 0) {
                player.idleTime += dt;
                return;
            }
            player.idleTime = 0;
            player.facing = vector;
            if (player.moveCooldown > 0) return;

            const next = { x: player.x + vector.x, y: player.y + vector.y };
            if (!this.state.dungeon.isWalkable(next.x, next.y)) {
                ns.pushMessage(this.state, 'Stone answers your hand.', 'hint');
                player.moveCooldown = ns.CONFIG.player.walkCooldown;
                return;
            }

            const dash = this.input.isDashing();
            player.x = next.x;
            player.y = next.y;
            player.moveCooldown = dash ? ns.CONFIG.player.dashCooldown : ns.CONFIG.player.walkCooldown;
            ns.makeFootstepNoise(this.state, this.state.dungeon, dash ? ns.CONFIG.player.dashNoise : ns.CONFIG.player.stepNoise);
            const arrival = ns.resolveArrival(this.state, this.state.dungeon, player.x, player.y);
            if (arrival && arrival.kind === 'loot') this.audio.playPickup();
            if (arrival && arrival.trap) this.audio.playDamage();
        }

        destroy() {
            this.running = false;
            this.input.destroy();
        }
    }

    ns.Game = Game;
})(window);
