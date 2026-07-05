(function(window) {
    'use strict';

    const ns = window.EchoDungeon;

    class AudioSystem {
        constructor() {
            this.enabled = true;
            this.context = null;
        }

        ensureContext() {
            if (!this.enabled) return null;
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return null;
            if (!this.context) this.context = new AudioContext();
            if (this.context.state === 'suspended') this.context.resume();
            return this.context;
        }

        tone(frequency, duration, gainValue = 0.08, type = 'sine') {
            const context = this.ensureContext();
            if (!context) return;
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            oscillator.type = type;
            oscillator.frequency.value = frequency;
            gain.gain.setValueAtTime(gainValue, context.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
            oscillator.connect(gain);
            gain.connect(context.destination);
            oscillator.start();
            oscillator.stop(context.currentTime + duration);
        }

        playPulse(kind) {
            if (kind === 'whisper') this.tone(220, 0.16, 0.035, 'sine');
            else if (kind === 'clap') this.tone(330, 0.22, 0.06, 'triangle');
            else this.tone(90, 0.45, 0.12, 'sawtooth');
        }

        playPickup() {
            this.tone(520, 0.12, 0.05, 'triangle');
            window.setTimeout(() => this.tone(780, 0.16, 0.04, 'triangle'), 70);
        }

        playDamage() {
            this.tone(120, 0.2, 0.09, 'square');
        }

        toggle() {
            this.enabled = !this.enabled;
            return this.enabled;
        }
    }

    ns.AudioSystem = AudioSystem;
})(window);
