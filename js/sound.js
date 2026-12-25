/**
 * TicTac Pro — Procedural Web Audio Synthesizer
 * Produces crisp, subtle UI and gameplay audio effects with zero external assets.
 */
(function (root) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
    }

    ensureContext() {
      if (!this.enabled) return null;
      try {
        if (!this.ctx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (!AudioCtx) return null;
          this.ctx = new AudioCtx();
        }
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return this.ctx;
      } catch (err) {
        return null;
      }
    }

    playTone({ freq = 440, endFreq = null, duration = 0.12, type = 'sine', volume = 0.08, delay = 0 }) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq !== null) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
        }

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (err) {
        // Silently ignore audio scheduling errors on restricted devices
      }
    }

    playMove(symbol) {
      if (symbol === 'X') {
        this.playTone({ freq: 520, endFreq: 680, duration: 0.09, type: 'triangle', volume: 0.075 });
      } else {
        this.playTone({ freq: 390, endFreq: 310, duration: 0.11, type: 'sine', volume: 0.085 });
      }
    }

    playInvalid() {
      this.playTone({ freq: 170, endFreq: 130, duration: 0.12, type: 'sawtooth', volume: 0.04 });
    }

    playWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        this.playTone({
          freq,
          duration: i === notes.length - 1 ? 0.34 : 0.16,
          type: 'triangle',
          volume: 0.08,
          delay: i * 0.085,
        });
      });
    }

    playLose() {
      const notes = [392, 349.23, 293.66];
      notes.forEach((freq, i) => {
        this.playTone({
          freq,
          duration: 0.22,
          type: 'sine',
          volume: 0.07,
          delay: i * 0.11,
        });
      });
    }

    playDraw() {
      this.playTone({ freq: 440, duration: 0.16, type: 'triangle', volume: 0.065, delay: 0 });
      this.playTone({ freq: 440, duration: 0.22, type: 'sine', volume: 0.055, delay: 0.14 });
    }

    playClick() {
      this.playTone({ freq: 620, endFreq: 480, duration: 0.045, type: 'sine', volume: 0.035 });
    }

    playReset() {
      this.playTone({ freq: 500, endFreq: 260, duration: 0.14, type: 'triangle', volume: 0.055 });
    }
  }

  root.TicTacPro = root.TicTacPro || {};
  root.TicTacPro.Sound = new SoundEngine();
})(window);
