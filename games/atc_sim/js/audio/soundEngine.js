(function initAtcSimAudio(root) {
  'use strict';

  const AtcSim = root.AtcSim;

  // Procedural Web Audio API sound engine + optional Web Speech API pilot voice adapter.
  //
  // Zero external audio assets, 100% self-contained, and completely no-op safe in headless
  // test environments where AudioContext / speechSynthesis do not exist. Never touches world.rng.

  function hashString(text) {
    let hash = 2166136261;
    const str = String(text || '');
    for (let i = 0; i < str.length; i += 1) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function createAudio(hostRoot) {
    const win = hostRoot || root;
    const AudioCtx = win && (win.AudioContext || win.webkitAudioContext);
    let ctx = null;
    let enabled = true;
    let voiceEnabled = false;
    let lastConflictAt = 0;

    function ensureContext() {
      if (!enabled || !AudioCtx) return null;
      if (!ctx) {
        try {
          ctx = new AudioCtx();
        } catch (err) {
          return null;
        }
      }
      if (ctx.state === 'suspended' && ctx.resume) {
        try { ctx.resume(); } catch (err) { /* autoplay guard */ }
      }
      return ctx;
    }

    function playTone(freq, durationSec, type, gainVal, startOffset) {
      const c = ensureContext();
      if (!c) return;
      try {
        const now = c.currentTime + (startOffset || 0);
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainVal || 0.06, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
      } catch (err) {
        // Ignore audio scheduling errors in restricted contexts
      }
    }

    function playPttClick() {
      // Crisp VHF push-to-talk key click + short bandpass-like squelch tail
      playTone(1750, 0.028, 'triangle', 0.035, 0);
      playTone(420, 0.045, 'sawtooth', 0.012, 0.018);
    }

    function playReadbackChime() {
      playTone(740, 0.06, 'sine', 0.03, 0);
      playTone(988, 0.08, 'sine', 0.025, 0.055);
    }

    function playChallenge() {
      playTone(520, 0.07, 'square', 0.03, 0);
      playTone(780, 0.09, 'square', 0.03, 0.075);
    }

    function playCheckIn() {
      playTone(880, 0.07, 'sine', 0.025, 0);
    }

    function playConflictAlert() {
      const nowMs = Date.now();
      if (nowMs - lastConflictAt < 2800) return;
      lastConflictAt = nowMs;
      playTone(920, 0.14, 'square', 0.055, 0);
      playTone(680, 0.14, 'square', 0.055, 0.16);
      playTone(920, 0.14, 'square', 0.055, 0.34);
    }

    function playEmergency() {
      playTone(1100, 0.12, 'sawtooth', 0.055, 0);
      playTone(880, 0.12, 'sawtooth', 0.055, 0.14);
      playTone(1100, 0.18, 'sawtooth', 0.055, 0.28);
    }

    function speak(text, callsign) {
      if (!voiceEnabled || !win || !win.speechSynthesis || typeof win.SpeechSynthesisUtterance === 'undefined') {
        return false;
      }
      try {
        const utter = new win.SpeechSynthesisUtterance(String(text || ''));
        const hash = hashString(callsign || 'pilot');
        utter.rate = 1.12;
        utter.pitch = 0.85 + ((hash % 35) / 100);
        utter.volume = 0.85;
        win.speechSynthesis.speak(utter);
        return true;
      } catch (err) {
        return false;
      }
    }

    function onLogEntry(entry) {
      if (!entry) return;
      if (entry.kind === 'transmission') {
        playPttClick();
      } else if (entry.kind === 'readback') {
        playReadbackChime();
        speak(entry.message, entry.detail && entry.detail.callsign);
      } else if (entry.kind === 'caught') {
        playChallenge();
      } else if (entry.kind === 'alert') {
        const sev = entry.detail && entry.detail.severity;
        if (sev === 'emergency') playEmergency();
        else if (sev === 'incident' || sev === 'incursion' || sev === 'nearMiss' || sev === 'groundConflict') {
          playConflictAlert();
        }
      } else if (entry.kind === 'flight' && entry.detail && entry.detail.event === 'spawn') {
        playCheckIn();
      }
    }

    return {
      get enabled() { return enabled; },
      setEnabled(v) { enabled = !!v; return enabled; },
      toggle() { enabled = !enabled; return enabled; },
      get voiceEnabled() { return voiceEnabled; },
      setVoiceEnabled(v) {
        voiceEnabled = !!v;
        if (!voiceEnabled && win && win.speechSynthesis && win.speechSynthesis.cancel) {
          try { win.speechSynthesis.cancel(); } catch (err) { /* ignore */ }
        }
        return voiceEnabled;
      },
      toggleVoice() { return this.setVoiceEnabled(!voiceEnabled); },
      playPttClick,
      playReadbackChime,
      playChallenge,
      playCheckIn,
      playConflictAlert,
      playEmergency,
      speak,
      onLogEntry,
      dispose() {
        if (win && win.speechSynthesis && win.speechSynthesis.cancel) {
          try { win.speechSynthesis.cancel(); } catch (err) { /* ignore */ }
        }
        if (ctx && ctx.close) {
          try { ctx.close(); } catch (err) { /* ignore */ }
        }
        ctx = null;
      }
    };
  }

  AtcSim.Audio = { create: createAudio };
})(typeof window !== 'undefined' ? window : globalThis);
