(function installNeonArcaneCoreDefenseAudio(global) {
  'use strict';

  const acd = global.NeonArcaneCoreDefense;
  const STORAGE_KEY = 'neonArcaneCoreDefense.volume';
  const MAX_ACTIVE_VOICES = 12;

  function clampVolume(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return 0.55;
    return acd.clamp(amount, 0, 1);
  }

  function readStoredVolume(hostWindow) {
    try {
      const stored = hostWindow.localStorage && hostWindow.localStorage.getItem(STORAGE_KEY);
      return stored === null ? 0.55 : clampVolume(stored);
    } catch (error) {
      return 0.55;
    }
  }

  function createAudio(hostWindow) {
    const win = hostWindow || global;
    const AudioContextClass = win.AudioContext || win.webkitAudioContext;
    const audio = {
      context: null,
      master: null,
      noiseBuffer: null,
      activeVoices: 0,
      volume: readStoredVolume(win),
      lastPlayed: {},
      enabled: Boolean(AudioContextClass)
    };

    function ensureNoiseBuffer(ctx) {
      if (audio.noiseBuffer) return audio.noiseBuffer;
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      audio.noiseBuffer = buffer;
      return buffer;
    }

    function ensureContext() {
      if (!audio.enabled) return null;
      if (!audio.context) {
        audio.context = new AudioContextClass();
        audio.master = audio.context.createGain();
        audio.master.gain.value = audio.volume;
        audio.master.connect(audio.context.destination);
        ensureNoiseBuffer(audio.context);
      }
      if (audio.context.state === 'suspended' && audio.context.resume) {
        audio.context.resume();
      }
      return audio.context;
    }

    function setVolume(value) {
      audio.volume = clampVolume(value);
      if (audio.master) audio.master.gain.setTargetAtTime(audio.volume, audio.context.currentTime, 0.015);
      try {
        if (win.localStorage) win.localStorage.setItem(STORAGE_KEY, String(audio.volume));
      } catch (error) {
        // Storage is optional; sound should still work in private or sandboxed contexts.
      }
      return audio.volume;
    }

    function trackVoice(source, filter, gain) {
      audio.activeVoices++;
      source.onended = () => {
        audio.activeVoices = Math.max(0, audio.activeVoices - 1);
        try {
          source.disconnect();
          filter.disconnect();
          gain.disconnect();
        } catch (error) {
          // Ignore teardown errors on already-disconnected nodes.
        }
      };
    }

    function tone(options) {
      const ctx = ensureContext();
      if (!ctx || audio.volume <= 0) return false;
      if (audio.activeVoices >= MAX_ACTIVE_VOICES) return false;

      const now = ctx.currentTime;
      const key = options.key || 'tone';
      const gap = options.gap || 0.018;
      if (audio.lastPlayed[key] && now - audio.lastPlayed[key] < gap) return false;
      audio.lastPlayed[key] = now;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const duration = options.duration || 0.08;
      const startFreq = options.frequency || 440;
      const endFreq = options.endFrequency || startFreq;
      const level = options.gain || 0.08;

      osc.type = options.type || 'sine';
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      filter.type = options.filterType || 'lowpass';
      filter.frequency.value = options.filterFrequency || 5000;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(level, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audio.master);
      trackVoice(osc, filter, gain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
      return true;
    }

    function noise(options) {
      const ctx = ensureContext();
      if (!ctx || audio.volume <= 0) return false;
      if (audio.activeVoices >= MAX_ACTIVE_VOICES) return false;

      const now = ctx.currentTime;
      const key = options.key || 'noise';
      const gap = options.gap || 0.035;
      if (audio.lastPlayed[key] && now - audio.lastPlayed[key] < gap) return false;
      audio.lastPlayed[key] = now;

      const duration = options.duration || 0.12;
      const buffer = ensureNoiseBuffer(ctx);
      const maxOffset = Math.max(0, buffer.duration - duration - 0.02);
      const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.buffer = buffer;
      filter.type = options.filterType || 'bandpass';
      filter.frequency.value = options.filterFrequency || 900;
      filter.Q.value = options.q || 1.6;
      gain.gain.setValueAtTime(options.gain || 0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(audio.master);
      trackVoice(source, filter, gain);
      source.start(now, offset, duration);
      source.stop(now + duration);
      return true;
    }

    function play(name, intensity) {
      const power = acd.clamp(intensity || 1, 0.35, 2.4);
      if (name === 'shot') return tone({ key: 'shot', type: 'square', frequency: 560 + power * 80, endFrequency: 220, duration: 0.045, gain: 0.035 * power, filterFrequency: 3600, gap: 0.028 });
      if (name === 'xp') return tone({ key: 'xp', type: 'sine', frequency: 900 + power * 90, endFrequency: 1450 + power * 140, duration: 0.055, gain: 0.032 * power, filterFrequency: 5200, gap: 0.024 });
      if (name === 'levelUp') return tone({ key: 'levelUp', type: 'triangle', frequency: 420, endFrequency: 1180, duration: 0.42, gain: 0.12, filterFrequency: 6000, gap: 0.2 });
      if (name === 'enemyDestroyed') {
        tone({ key: 'destroyTone', type: 'sawtooth', frequency: 210 + power * 55, endFrequency: 70, duration: 0.13, gain: 0.05 * power, filterFrequency: 2200, gap: 0.032 });
        return noise({ key: 'destroyNoise', duration: 0.11, gain: 0.035 * power, filterFrequency: 1050 + power * 260, gap: 0.045 });
      }
      if (name === 'blast') return noise({ key: 'blast', duration: 0.16, gain: 0.06 * power, filterFrequency: 360 + power * 120, q: 1.1, gap: 0.055 });
      if (name === 'beam') return tone({ key: 'beam', type: 'sawtooth', frequency: 180 + power * 90, endFrequency: 520 + power * 120, duration: 0.07, gain: 0.036 * power, filterFrequency: 4200, gap: 0.08 });
      if (name === 'pulse') return tone({ key: 'pulse', type: 'triangle', frequency: 130, endFrequency: 760, duration: 0.22, gain: 0.09 * power, filterFrequency: 5200, gap: 0.18 });
      if (name === 'hit') return noise({ key: 'hit', duration: 0.08, gain: 0.045 * power, filterFrequency: 520, gap: 0.06 });
      if (name === 'upgrade') return tone({ key: 'upgrade', type: 'triangle', frequency: 620, endFrequency: 980, duration: 0.16, gain: 0.07, filterFrequency: 5200, gap: 0.08 });
      if (name === 'start') return tone({ key: 'start', type: 'sine', frequency: 260, endFrequency: 720, duration: 0.28, gain: 0.075, filterFrequency: 5000, gap: 0.12 });
      return false;
    }

    audio.ensureContext = ensureContext;
    audio.setVolume = setVolume;
    audio.play = play;
    return audio;
  }

  function playSound(state, name, intensity) {
    if (!state || !state.audio || !state.audio.play) return false;
    return state.audio.play(name, intensity);
  }

  acd.createAudio = createAudio;
  acd.playSound = playSound;
})(typeof window !== 'undefined' ? window : globalThis);
