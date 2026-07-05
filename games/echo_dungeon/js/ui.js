(function(window) {
    'use strict';

    const ns = window.EchoDungeon;

    class Hud {
        constructor(documentRef) {
            this.document = documentRef;
            this.health = documentRef.getElementById('health-value');
            this.keys = documentRef.getElementById('keys-value');
            this.hunt = documentRef.getElementById('hunt-value');
            this.huntFill = documentRef.getElementById('hunt-fill');
            this.floor = documentRef.getElementById('floor-value');
            this.log = documentRef.getElementById('message-log');
            this.overlay = documentRef.getElementById('run-overlay');
            this.overlayTitle = documentRef.getElementById('overlay-title');
            this.overlayCopy = documentRef.getElementById('overlay-copy');
            this.cooldowns = {
                whisper: documentRef.getElementById('whisper-cooldown'),
                clap: documentRef.getElementById('clap-cooldown'),
                thunder: documentRef.getElementById('thunder-cooldown')
            };
            this.decoyCount = documentRef.getElementById('decoy-count');
            this.pulseButtons = Array.from(documentRef.querySelectorAll('[data-pulse]'));
        }

        update(state) {
            this.health.textContent = `${state.player.health}/${state.player.maxHealth}`;
            this.keys.textContent = `${state.keys}/${state.targetKeys}`;
            this.hunt.textContent = `${Math.round(state.hunt)}`;
            this.huntFill.style.width = `${Math.min(100, state.hunt)}%`;
            this.floor.textContent = state.floor;
            this.decoyCount.textContent = `${state.decoys}`;

            Object.keys(this.cooldowns).forEach(kind => {
                const cooldown = state.pulseCooldowns[kind];
                this.cooldowns[kind].textContent = cooldown > 0 ? cooldown.toFixed(1) : '';
            });

            this.pulseButtons.forEach(button => {
                const kind = button.getAttribute('data-pulse');
                button.disabled = state.pulseCooldowns[kind] > 0 || state.mode !== 'playing';
            });

            this.log.innerHTML = '';
            state.messages.forEach(message => {
                const entry = this.document.createElement('div');
                entry.className = `message-entry ${message.tone}`;
                entry.textContent = message.text;
                this.log.appendChild(entry);
            });

            if (state.mode === 'won') {
                this.showOverlay('Echo Gate Opened', 'You found the keys, listened to the dark, and escaped its map.');
            } else if (state.mode === 'lost') {
                this.showOverlay('The Dark Found You', 'Restart and choose your echoes more carefully.');
            } else {
                this.hideOverlay();
            }
        }

        showOverlay(title, copy) {
            this.overlayTitle.textContent = title;
            this.overlayCopy.textContent = copy;
            this.overlay.hidden = false;
        }

        hideOverlay() {
            this.overlay.hidden = true;
        }
    }

    ns.Hud = Hud;
})(window);
