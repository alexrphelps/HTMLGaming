(function(window) {
    'use strict';

    const ns = window.EchoDungeon;

    class InputManager {
        constructor(target) {
            this.target = target;
            this.keys = new Set();
            this.actions = [];
            this.boundKeyDown = event => this.onKeyDown(event);
            this.boundKeyUp = event => this.onKeyUp(event);
            target.addEventListener('keydown', this.boundKeyDown);
            target.addEventListener('keyup', this.boundKeyUp);
        }

        destroy() {
            this.target.removeEventListener('keydown', this.boundKeyDown);
            this.target.removeEventListener('keyup', this.boundKeyUp);
            this.keys.clear();
            this.actions = [];
        }

        onKeyDown(event) {
            const key = event.key.toLowerCase();
            this.keys.add(key);
            const actionKeys = ['1', '2', '3', 'f', 'q', 'm', 'r', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'];
            if (actionKeys.includes(key)) event.preventDefault();
            if (key === '1') this.actions.push({ type: 'pulse', kind: 'whisper' });
            if (key === '2') this.actions.push({ type: 'pulse', kind: 'clap' });
            if (key === '3' || key === ' ') this.actions.push({ type: 'pulse', kind: 'thunder' });
            if (key === 'f' || key === 'q') this.actions.push({ type: 'decoy' });
            if (key === 'm') this.actions.push({ type: 'mute' });
            if (key === 'r') this.actions.push({ type: 'restart' });
        }

        onKeyUp(event) {
            this.keys.delete(event.key.toLowerCase());
        }

        consumeActions() {
            const actions = this.actions.slice();
            this.actions = [];
            return actions;
        }

        movementVector() {
            const left = this.keys.has('a') || this.keys.has('arrowleft');
            const right = this.keys.has('d') || this.keys.has('arrowright');
            const up = this.keys.has('w') || this.keys.has('arrowup');
            const down = this.keys.has('s') || this.keys.has('arrowdown');
            const x = left && !right ? -1 : right && !left ? 1 : 0;
            const y = up && !down ? -1 : down && !up ? 1 : 0;
            if (x !== 0) return { x, y: 0 };
            if (y !== 0) return { x: 0, y };
            return { x: 0, y: 0 };
        }

        isDashing() {
            return this.keys.has('shift');
        }
    }

    ns.InputManager = InputManager;
})(window);
