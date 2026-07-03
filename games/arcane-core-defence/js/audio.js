(function(global) {
  'use strict';

  const acd = global.ArcaneCoreDefense;

  class ArcaneAudio {
    constructor(hostWindow) {
      this.window = hostWindow || global;
      this.context = null;
      this.muted = false;
    }

    ensure() {
      if (this.muted || this.context) return this.context;
      const AudioContext = this.window.AudioContext || this.window.webkitAudioContext;
      if (!AudioContext) return null;
      this.context = new AudioContext();
      return this.context;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    tone(freq, duration, type, gain, slide) {
      const ctx = this.ensure();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), ctx.currentTime + duration);
      amp.gain.setValueAtTime(gain || 0.04, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    }

    event(name) {
      if (this.muted) return;
      const sounds = {
        fire: [620, 0.04, 'square', 0.018, 900],
        kill: [180, 0.1, 'sawtooth', 0.035, 90],
        xp: [880, 0.055, 'sine', 0.018, 1180],
        level: [320, 0.42, 'triangle', 0.055, 960],
        choose: [520, 0.12, 'triangle', 0.04, 760],
        shield: [110, 0.18, 'sawtooth', 0.035, 65],
        boss: [80, 0.62, 'sawtooth', 0.05, 42],
        over: [220, 0.58, 'triangle', 0.045, 60]
      };
      const args = sounds[name];
      if (args) this.tone.apply(this, args);
    }
  }

  acd.ArcaneAudio = ArcaneAudio;
})(typeof window !== 'undefined' ? window : globalThis);
