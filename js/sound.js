/**
 * TicTac Pro — Cinematic Synthwave Audio Engine
 * Original procedural compositions & futuristic electronic SFX inspired by
 * late-night dark synth-pop, retro synthwave, and atmospheric electronic lounges.
 * Zero copyrighted recordings, zero external files, full file:// & mobile compatibility.
 */
(function (root) {
  'use strict';

  const TRACK_META = {
    idle: {
      id: 'idle',
      title: 'Audio Ready',
      subtitle: 'Tap Play or make a move',
      mood: 'idle',
      bpm: 0,
      loop: false,
    },
    gameplay: {
      id: 'gameplay',
      title: 'Midnight Grid',
      subtitle: 'Dark Synthwave • Gameplay',
      mood: 'gameplay',
      bpm: 108,
      loop: true,
    },
    victory: {
      id: 'victory',
      title: 'Neon Triumph',
      subtitle: 'Synth-Pop • Victory',
      mood: 'victory',
      bpm: 122,
      loop: true,
    },
    defeat: {
      id: 'defeat',
      title: 'Velvet Echoes',
      subtitle: 'Ambient Electronic • Defeat',
      mood: 'defeat',
      bpm: 82,
      loop: true,
    },
    draw: {
      id: 'draw',
      title: 'Static Horizon',
      subtitle: 'Mysterious Synth • Draw',
      mood: 'draw',
      bpm: 92,
      loop: false,
    },
  };

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function clamp01(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(1, Math.max(0, n));
  }

  class CinematicAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.reverbSend = null;
      this.delaySend = null;
      this.noiseBuffer = null;
      this.compressor = null;

      // Active playback state
      this.unlocked = false;
      this.currentTrack = null;
      this.desiredTrack = 'gameplay';
      this.isPlaying = false;
      this.schedulerTimer = null;
      this.oneShotTimer = null;
      this.activeTrackNodes = null;
      this.listeners = new Set();

      // Saved user preferences
      this.state = {
        muted: false,
        musicEnabled: true,
        sfxEnabled: true,
        masterVolume: 0.78,
        musicVolume: 0.62,
        sfxVolume: 0.85,
      };
    }

    onStateChange(cb) {
      if (typeof cb === 'function') {
        this.listeners.add(cb);
      }
      return () => this.listeners.delete(cb);
    }

    emitState() {
      const snapshot = this.getStatus();
      this.listeners.forEach((cb) => {
        try {
          cb(snapshot);
        } catch (err) {
          // Keep audio engine resilient if a listener throws
        }
      });
    }

    getStatus() {
      const trackId = this.isPlaying && this.currentTrack ? this.currentTrack : this.desiredTrack || 'idle';
      const meta = TRACK_META[trackId] || TRACK_META.idle;
      let statusLabel = meta.subtitle;
      if (this.state.muted) {
        statusLabel = 'Muted';
      } else if (!this.state.musicEnabled) {
        statusLabel = 'Music Off';
      } else if (!this.unlocked) {
        statusLabel = 'Tap to enable audio';
      } else if (!this.isPlaying) {
        statusLabel = 'Paused';
      }

      return {
        unlocked: this.unlocked,
        isPlaying: this.isPlaying && !this.state.muted && this.state.musicEnabled,
        rawPlaying: this.isPlaying,
        trackId: meta.id,
        title: meta.title,
        subtitle: meta.subtitle,
        statusLabel,
        mood: meta.mood,
        muted: this.state.muted,
        musicEnabled: this.state.musicEnabled,
        sfxEnabled: this.state.sfxEnabled,
        masterVolume: this.state.masterVolume,
        musicVolume: this.state.musicVolume,
        sfxVolume: this.state.sfxVolume,
      };
    }

    getPreferences() {
      return { ...this.state };
    }

    applyPreferences(prefs) {
      if (!prefs || typeof prefs !== 'object') return;
      if (typeof prefs.muted === 'boolean') this.state.muted = prefs.muted;
      if (typeof prefs.musicEnabled === 'boolean') this.state.musicEnabled = prefs.musicEnabled;
      if (typeof prefs.sfxEnabled === 'boolean') this.state.sfxEnabled = prefs.sfxEnabled;
      if (prefs.masterVolume !== undefined) this.state.masterVolume = clamp01(prefs.masterVolume, this.state.masterVolume);
      if (prefs.musicVolume !== undefined) this.state.musicVolume = clamp01(prefs.musicVolume, this.state.musicVolume);
      if (prefs.sfxVolume !== undefined) this.state.sfxVolume = clamp01(prefs.sfxVolume, this.state.sfxVolume);
      this.syncBusGains(true);
      this.emitState();
    }

    // Legacy compatibility helper
    setEnabled(flag) {
      this.setMuted(!flag);
    }

    setMuted(muted) {
      this.state.muted = Boolean(muted);
      this.syncBusGains(true);
      if (!this.state.muted && this.state.musicEnabled && this.unlocked && !this.isPlaying && this.desiredTrack) {
        if (TRACK_META[this.desiredTrack] && TRACK_META[this.desiredTrack].loop) {
          this.playTrack(this.desiredTrack, { fadeIn: 0.7 });
        }
      }
      this.emitState();
    }

    setMusicEnabled(enabled) {
      this.state.musicEnabled = Boolean(enabled);
      this.syncBusGains(true);
      if (!this.state.musicEnabled) {
        this.stopMusic(0.5);
      } else if (this.unlocked && !this.state.muted) {
        const target = this.desiredTrack && TRACK_META[this.desiredTrack] ? this.desiredTrack : 'gameplay';
        if (TRACK_META[target].loop) {
          this.playTrack(target, { fadeIn: 0.9 });
        }
      }
      this.emitState();
    }

    setSfxEnabled(enabled) {
      this.state.sfxEnabled = Boolean(enabled);
      this.syncBusGains(true);
      this.emitState();
    }

    setMasterVolume(vol) {
      this.state.masterVolume = clamp01(vol, this.state.masterVolume);
      this.syncBusGains(true);
      this.emitState();
    }

    setMusicVolume(vol) {
      this.state.musicVolume = clamp01(vol, this.state.musicVolume);
      this.syncBusGains(true);
      this.emitState();
    }

    setSfxVolume(vol) {
      this.state.sfxVolume = clamp01(vol, this.state.sfxVolume);
      this.syncBusGains(true);
      this.emitState();
    }

    initGraph() {
      if (this.ctx) return this.ctx;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;

      try {
        const ctx = new AudioCtx();
        this.ctx = ctx;

        // Mastering compressor to keep sub bass punchy & prevent clipping
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.knee.setValueAtTime(18, ctx.currentTime);
        compressor.ratio.setValueAtTime(4, ctx.currentTime);
        compressor.attack.setValueAtTime(0.008, ctx.currentTime);
        compressor.release.setValueAtTime(0.18, ctx.currentTime);

        const masterGain = ctx.createGain();
        const musicGain = ctx.createGain();
        const sfxGain = ctx.createGain();

        // Warm subtle low-pass ceiling to smooth harsh digital highs
        const warmthFilter = ctx.createBiquadFilter();
        warmthFilter.type = 'lowpass';
        warmthFilter.frequency.setValueAtTime(13500, ctx.currentTime);
        warmthFilter.Q.setValueAtTime(0.4, ctx.currentTime);

        musicGain.connect(warmthFilter);
        warmthFilter.connect(masterGain);
        sfxGain.connect(masterGain);
        masterGain.connect(compressor);
        compressor.connect(ctx.destination);

        // Lush procedural stereo plate reverb (2.8s warm dark hall)
        const reverbSend = ctx.createGain();
        reverbSend.gain.setValueAtTime(0.95, ctx.currentTime);
        const convolver = ctx.createConvolver();
        convolver.buffer = this.createReverbImpulse(ctx, 2.8, 2.9);
        const reverbFilter = ctx.createBiquadFilter();
        reverbFilter.type = 'lowpass';
        reverbFilter.frequency.setValueAtTime(4200, ctx.currentTime);
        const reverbReturn = ctx.createGain();
        reverbReturn.gain.setValueAtTime(0.42, ctx.currentTime);

        reverbSend.connect(convolver);
        convolver.connect(reverbFilter);
        reverbFilter.connect(reverbReturn);
        reverbReturn.connect(musicGain);

        // Stereo Ping-Pong Delay (dotted-8th synthwave shimmer)
        const delaySend = ctx.createGain();
        delaySend.gain.setValueAtTime(0.85, ctx.currentTime);
        const delayL = ctx.createDelay(1.0);
        const delayR = ctx.createDelay(1.0);
        delayL.delayTime.setValueAtTime(0.416, ctx.currentTime);
        delayR.delayTime.setValueAtTime(0.416, ctx.currentTime);

        const fbL = ctx.createGain();
        const fbR = ctx.createGain();
        fbL.gain.setValueAtTime(0.36, ctx.currentTime);
        fbR.gain.setValueAtTime(0.36, ctx.currentTime);

        const delayFilter = ctx.createBiquadFilter();
        delayFilter.type = 'lowpass';
        delayFilter.frequency.setValueAtTime(2800, ctx.currentTime);

        const merger = ctx.createChannelMerger(2);
        const delayReturn = ctx.createGain();
        delayReturn.gain.setValueAtTime(0.3, ctx.currentTime);

        delaySend.connect(delayFilter);
        delayFilter.connect(delayL);
        delayL.connect(fbL);
        fbL.connect(delayR);
        delayR.connect(fbR);
        fbR.connect(delayL);

        delayL.connect(merger, 0, 0);
        delayR.connect(merger, 0, 1);
        merger.connect(delayReturn);
        delayReturn.connect(musicGain);

        this.compressor = compressor;
        this.masterGain = masterGain;
        this.musicGain = musicGain;
        this.sfxGain = sfxGain;
        this.reverbSend = reverbSend;
        this.delaySend = delaySend;
        this.delayL = delayL;
        this.delayR = delayR;
        this.noiseBuffer = this.createNoiseBuffer(ctx, 1.5);

        this.syncBusGains(false);
        return ctx;
      } catch (err) {
        return null;
      }
    }

    createReverbImpulse(ctx, seconds, decay) {
      const rate = ctx.sampleRate;
      const length = Math.floor(rate * seconds);
      const impulse = ctx.createBuffer(2, length, rate);
      for (let ch = 0; ch < 2; ch += 1) {
        const data = impulse.getChannelData(ch);
        let prev = 0;
        for (let i = 0; i < length; i += 1) {
          const env = Math.pow(1 - i / length, decay);
          const white = Math.random() * 2 - 1;
          // Gentle smoothing creates a silky dark plate tail
          prev = prev * 0.55 + white * 0.45;
          data[i] = prev * env * 0.72;
        }
      }
      return impulse;
    }

    createNoiseBuffer(ctx, seconds) {
      const length = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    syncBusGains(smooth) {
      if (!this.ctx || !this.masterGain) return;
      const now = this.ctx.currentTime;
      const masterTarget = this.state.muted ? 0.0001 : Math.max(0.0001, this.state.masterVolume);
      const musicTarget = this.state.musicEnabled ? Math.max(0.0001, this.state.musicVolume * 0.72) : 0.0001;
      const sfxTarget = this.state.sfxEnabled ? Math.max(0.0001, this.state.sfxVolume * 0.92) : 0.0001;

      if (smooth) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.cancelScheduledValues(now);
        this.sfxGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.04);
        this.musicGain.gain.setTargetAtTime(musicTarget, now, 0.05);
        this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.025);
      } else {
        this.masterGain.gain.setValueAtTime(masterTarget, now);
        this.musicGain.gain.setValueAtTime(musicTarget, now);
        this.sfxGain.gain.setValueAtTime(sfxTarget, now);
      }
    }

    unlock() {
      const ctx = this.initGraph();
      if (!ctx) return false;
      const wasUnlocked = this.unlocked;
      if (ctx.state === 'suspended') {
        ctx.resume().then(() => {
          this.unlocked = true;
          this.syncBusGains(false);
          if (!wasUnlocked && this.state.musicEnabled && !this.state.muted && !this.isPlaying && this.desiredTrack) {
            if (TRACK_META[this.desiredTrack] && TRACK_META[this.desiredTrack].loop) {
              this.playTrack(this.desiredTrack, { fadeIn: 1.1 });
            }
          }
          this.emitState();
        }).catch(() => {});
      } else {
        this.unlocked = true;
        this.syncBusGains(false);
        if (!wasUnlocked && this.state.musicEnabled && !this.state.muted && !this.isPlaying && this.desiredTrack) {
          if (TRACK_META[this.desiredTrack] && TRACK_META[this.desiredTrack].loop) {
            this.playTrack(this.desiredTrack, { fadeIn: 1.1 });
          }
        }
        this.emitState();
      }
      return true;
    }

    ensureContext(forSfx = false) {
      const ctx = this.initGraph();
      if (!ctx) return null;
      if (this.state.muted) return null;
      if (forSfx && !this.state.sfxEnabled) return null;
      if (!forSfx && !this.state.musicEnabled) return null;
      if (ctx.state === 'suspended') {
        ctx.resume().then(() => {
          this.unlocked = true;
          this.emitState();
        }).catch(() => {});
      } else {
        this.unlocked = true;
      }
      return ctx;
    }

    // ==================== TRACK SCHEDULER & TRANSITIONS ====================

    playTrack(trackId, options = {}) {
      const meta = TRACK_META[trackId];
      if (!meta || trackId === 'idle') return;

      const fadeIn = typeof options.fadeIn === 'number' ? options.fadeIn : 0.8;
      const fadeOut = typeof options.fadeOut === 'number' ? options.fadeOut : 0.65;
      const forceRestart = Boolean(options.forceRestart);

      this.desiredTrack = trackId;

      if (!this.state.musicEnabled || this.state.muted) {
        this.stopMusic(0.35);
        this.emitState();
        return;
      }

      // Avoid restarting the exact same looping track unnecessarily
      if (!forceRestart && this.isPlaying && this.currentTrack === trackId && meta.loop) {
        this.emitState();
        return;
      }

      const ctx = this.ensureContext(false);
      if (!ctx || ctx.state === 'suspended') {
        // Will auto-launch on first user gesture via unlock()
        this.emitState();
        return;
      }

      // Smoothly stop any currently playing track so tracks NEVER overlap
      this.fadeOutActiveTrack(fadeOut);

      // Update tempo-synced stereo ping-pong delay
      if (meta.bpm > 0 && this.delayL && this.delayR) {
        const beatSec = 60 / meta.bpm;
        const dottedEighth = Math.min(0.85, beatSec * 0.75);
        const now = ctx.currentTime;
        this.delayL.delayTime.setTargetAtTime(dottedEighth, now, 0.08);
        this.delayR.delayTime.setTargetAtTime(dottedEighth * 0.996, now, 0.08);
      }

      // Create dedicated track bus for smooth independent fade-in/fade-out
      const trackDry = ctx.createGain();
      const trackVerb = ctx.createGain();
      const trackDelay = ctx.createGain();
      const now = ctx.currentTime;

      trackDry.gain.setValueAtTime(0.0001, now);
      trackDry.gain.linearRampToValueAtTime(1.0, now + Math.max(0.05, fadeIn));

      trackVerb.gain.setValueAtTime(0.0001, now);
      trackVerb.gain.linearRampToValueAtTime(1.0, now + Math.max(0.08, fadeIn));

      trackDelay.gain.setValueAtTime(0.0001, now);
      trackDelay.gain.linearRampToValueAtTime(1.0, now + Math.max(0.08, fadeIn));

      trackDry.connect(this.musicGain);
      trackVerb.connect(this.reverbSend);
      trackDelay.connect(this.delaySend);

      const bus = {
        dry: trackDry,
        verb: trackVerb,
        delay: trackDelay,
        oscillators: [],
        alive: true,
      };
      this.activeTrackNodes = bus;
      this.currentTrack = trackId;
      this.isPlaying = true;
      this.emitState();

      if (trackId === 'draw') {
        this.scheduleDrawCue(ctx, bus);
        this.oneShotTimer = setTimeout(() => {
          if (this.activeTrackNodes === bus) {
            this.fadeOutActiveTrack(0.9);
            this.currentTrack = null;
            this.isPlaying = false;
            this.emitState();
          }
        }, 6100);
        return;
      }

      this.startLoopScheduler(ctx, bus, trackId, meta.bpm);
    }

    stopMusic(fadeOut = 0.55) {
      this.fadeOutActiveTrack(fadeOut);
      this.isPlaying = false;
      this.currentTrack = null;
      this.emitState();
    }

    toggleMusicPlayPause() {
      this.unlock();
      if (!this.state.musicEnabled) {
        this.setMusicEnabled(true);
        return true;
      }
      if (this.state.muted) {
        this.setMuted(false);
        return true;
      }
      if (this.isPlaying) {
        this.stopMusic(0.45);
        return false;
      }
      const target = this.desiredTrack && TRACK_META[this.desiredTrack] && TRACK_META[this.desiredTrack].loop
        ? this.desiredTrack
        : 'gameplay';
      this.playTrack(target, { fadeIn: 0.75 });
      return true;
    }

    fadeOutActiveTrack(duration = 0.65) {
      if (this.schedulerTimer) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
      if (this.oneShotTimer) {
        clearTimeout(this.oneShotTimer);
        this.oneShotTimer = null;
      }

      const oldBus = this.activeTrackNodes;
      this.activeTrackNodes = null;
      if (!oldBus || !this.ctx) return;
      oldBus.alive = false;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const fadeEnd = now + Math.max(0.08, duration);

      try {
        [oldBus.dry, oldBus.verb, oldBus.delay].forEach((node) => {
          node.gain.cancelScheduledValues(now);
          node.gain.setValueAtTime(Math.max(0.0001, node.gain.value), now);
          node.gain.exponentialRampToValueAtTime(0.0001, fadeEnd);
        });
      } catch (err) {
        // Ignore ramp conflicts
      }

      setTimeout(() => {
        try {
          oldBus.dry.disconnect();
          oldBus.verb.disconnect();
          oldBus.delay.disconnect();
        } catch (err) {
          // Ignore already disconnected nodes
        }
      }, Math.ceil((duration + 0.25) * 1000));
    }

    startLoopScheduler(ctx, bus, trackId, bpm) {
      const sixteenth = 60 / bpm / 4;
      const totalSteps = 128; // 8 bars * 16 steps = seamless 8-bar loop
      let step = 0;
      let nextStepTime = ctx.currentTime + 0.06;
      const lookaheadSec = 0.14;

      const tick = () => {
        if (!bus.alive || this.activeTrackNodes !== bus) return;
        while (nextStepTime < ctx.currentTime + lookaheadSec) {
          if (trackId === 'gameplay') {
            this.scheduleGameplayStep(ctx, bus, step, nextStepTime, sixteenth);
          } else if (trackId === 'victory') {
            this.scheduleVictoryStep(ctx, bus, step, nextStepTime, sixteenth);
          } else if (trackId === 'defeat') {
            this.scheduleDefeatStep(ctx, bus, step, nextStepTime, sixteenth);
          }
          nextStepTime += sixteenth;
          step = (step + 1) % totalSteps;
        }
      };

      tick();
      this.schedulerTimer = setInterval(tick, 32);
    }

    // ==================== TRACK 1: "MIDNIGHT GRID" (Gameplay, 108 BPM, F Minor) ====================
    scheduleGameplayStep(ctx, bus, step, t, s16) {
      const bar = Math.floor(step / 16);
      const pos = step % 16;
      const chordIdx = Math.floor(bar / 2); // 2 bars per chord

      const chords = [
        { bass: 41, pad: [53, 56, 60, 63, 67], arp: [65, 68, 72, 75, 72, 68, 67, 72] }, // Fm9
        { bass: 37, pad: [49, 53, 56, 60, 65], arp: [61, 65, 68, 72, 68, 65, 63, 68] }, // DbMaj7
        { bass: 44, pad: [56, 60, 63, 67, 72], arp: [68, 72, 75, 79, 75, 72, 70, 75] }, // AbMaj7
        { bass: 39, pad: [51, 55, 58, 62, 65], arp: [63, 67, 70, 74, 70, 67, 65, 70] }, // Ebadd9
      ];
      const ch = chords[chordIdx];

      // Lush atmospheric dark Juno pad swells (every 2 bars)
      if (pos === 0 && bar % 2 === 0) {
        this.synthPad(ctx, bus, ch.pad, t, s16 * 32, {
          gain: 0.036,
          cutoff: 1050,
          attack: 0.9,
          release: 1.4,
          verb: 0.65,
        });
      }

      // Driving retro-synthwave 8th-note bass pulse
      if (pos % 2 === 0) {
        const octUp = pos % 4 === 2;
        const bassMidi = octUp ? ch.bass + 12 : ch.bass;
        this.synthBass(ctx, bus, midiToFreq(bassMidi), t, s16 * 1.85, {
          gain: octUp ? 0.12 : 0.165,
          cutoff: octUp ? 780 : 520,
          resonance: 3.2,
          type: 'sawtooth',
        });
      }

      // Nocturnal shimmering arpeggio sent into stereo ping-pong delay
      if (pos % 2 === 1) {
        const arpIdx = ((bar % 2) * 8 + Math.floor(pos / 2)) % ch.arp.length;
        this.synthPluck(ctx, bus, midiToFreq(ch.arp[arpIdx]), t, s16 * 2.2, {
          gain: 0.048,
          cutoff: 2600,
          verb: 0.42,
          delay: 0.55,
          type: 'triangle',
        });
      }

      // Sparse ethereal late-night melody line
      if (bar % 2 === 1 && (pos === 0 || pos === 6 || pos === 10)) {
        const melodyMap = {
          1: { 0: 72, 6: 75, 10: 72 },
          3: { 0: 77, 6: 75, 10: 72 },
          5: { 0: 79, 6: 75, 10: 70 },
          7: { 0: 74, 6: 70, 10: 72 },
        };
        const note = melodyMap[bar] && melodyMap[bar][pos];
        if (note) {
          this.synthLead(ctx, bus, midiToFreq(note), t, s16 * 5.2, {
            gain: 0.042,
            cutoff: 2200,
            verb: 0.65,
            delay: 0.5,
          });
        }
      }

      // Subtle futuristic synthwave drums
      if (pos === 0 || pos === 8 || (bar % 2 === 1 && pos === 14)) {
        this.synthKick(ctx, bus, t, { gain: pos === 14 ? 0.14 : 0.28, startFreq: 135, endFreq: 42, decay: 0.26 });
      }
      if (pos === 4 || pos === 12) {
        this.synthSnare(ctx, bus, t, { gain: 0.085, decay: 0.17, verb: 0.68, toneFreq: 170 });
      }
      if (pos % 2 === 0 || pos === 15) {
        this.synthHat(ctx, bus, t, { gain: pos % 4 === 2 ? 0.032 : 0.017, decay: pos % 4 === 2 ? 0.065 : 0.032 });
      }
    }

    // ==================== TRACK 2: "NEON TRIUMPH" (Victory, 122 BPM, Ab Major) ====================
    scheduleVictoryStep(ctx, bus, step, t, s16) {
      const bar = Math.floor(step / 16);
      const pos = step % 16;
      const chordIdx = Math.floor(bar / 2);

      const chords = [
        { bass: 44, pad: [56, 60, 63, 68], arp: [68, 72, 75, 80, 75, 72, 80, 84] }, // Ab
        { bass: 39, pad: [51, 55, 58, 63], arp: [67, 70, 75, 79, 75, 70, 79, 82] }, // Eb
        { bass: 41, pad: [53, 56, 60, 65], arp: [65, 68, 72, 77, 72, 68, 77, 80] }, // Fm
        { bass: 37, pad: [49, 53, 56, 61], arp: [65, 68, 73, 77, 73, 68, 77, 80] }, // Db
      ];
      const ch = chords[chordIdx];

      // Soaring bright synth-pop supersaw pad hits
      if (pos === 0 || pos === 6 || pos === 12) {
        this.synthPad(ctx, bus, ch.pad, t, s16 * (pos === 12 ? 4 : 5.5), {
          gain: 0.052,
          cutoff: 2800,
          attack: 0.04,
          release: 0.35,
          verb: 0.55,
          type: 'sawtooth',
        });
      }

      // Energetic octave synth-pop bass
      const bassPattern = pos % 2 === 0 || pos === 15;
      if (bassPattern) {
        const octUp = pos % 4 === 2 || pos === 15;
        this.synthBass(ctx, bus, midiToFreq(octUp ? ch.bass + 12 : ch.bass), t, s16 * 1.4, {
          gain: octUp ? 0.145 : 0.19,
          cutoff: octUp ? 1350 : 900,
          resonance: 2.5,
          type: 'sawtooth',
        });
      }

      // Sparkling uplifting 16th-note arpeggio
      const arpNote = ch.arp[pos % ch.arp.length];
      this.synthPluck(ctx, bus, midiToFreq(arpNote), t, s16 * 1.25, {
        gain: pos % 2 === 0 ? 0.044 : 0.032,
        cutoff: 4400,
        verb: 0.35,
        delay: 0.48,
        type: 'sawtooth',
      });

      // Anthemic lead hook
      const hook = {
        0: { 0: 80, 6: 82, 8: 84, 12: 80 },
        1: { 0: 79, 4: 80, 8: 82, 12: 75 },
        2: { 0: 79, 6: 80, 8: 82, 12: 79 },
        3: { 0: 75, 8: 77, 12: 79 },
        4: { 0: 80, 6: 82, 8: 84, 12: 87 },
        5: { 0: 84, 6: 82, 8: 80, 12: 77 },
        6: { 0: 77, 6: 80, 8: 85, 12: 84 },
        7: { 0: 82, 6: 80, 12: 84 },
      };
      const leadNote = hook[bar] && hook[bar][pos];
      if (leadNote) {
        this.synthLead(ctx, bus, midiToFreq(leadNote), t, s16 * 3.8, {
          gain: 0.072,
          cutoff: 4200,
          verb: 0.52,
          delay: 0.42,
        });
      }

      // Four-on-the-floor energetic synth-pop drums
      if (pos % 4 === 0) {
        this.synthKick(ctx, bus, t, { gain: 0.34, startFreq: 165, endFreq: 46, decay: 0.22 });
      }
      if (pos === 4 || pos === 12) {
        this.synthSnare(ctx, bus, t, { gain: 0.145, decay: 0.2, verb: 0.72, toneFreq: 210 });
      }
      if (pos % 4 === 2) {
        this.synthHat(ctx, bus, t, { gain: 0.048, decay: 0.15, open: true });
      } else {
        this.synthHat(ctx, bus, t, { gain: 0.02, decay: 0.03 });
      }
    }

    // ==================== TRACK 3: "VELVET ECHOES" (Defeat, 82 BPM, C Minor) ====================
    scheduleDefeatStep(ctx, bus, step, t, s16) {
      const bar = Math.floor(step / 16);
      const pos = step % 16;
      const chordIdx = Math.floor(bar / 2);

      const chords = [
        { bass: 36, pad: [48, 51, 55, 58, 62], keys: [67, 63, 62, 60] }, // Cm9
        { bass: 32, pad: [44, 48, 51, 55, 60], keys: [63, 60, 58, 55] }, // AbMaj7
        { bass: 41, pad: [41, 44, 48, 51, 55], keys: [65, 63, 60, 58] }, // Fm9
        { bass: 43, pad: [43, 47, 50, 55, 60], keys: [62, 60, 59, 62] }, // Gsus -> G
      ];
      const ch = chords[chordIdx];

      // Wide emotional ambient pad
      if (pos === 0 && bar % 2 === 0) {
        this.synthPad(ctx, bus, ch.pad, t, s16 * 32, {
          gain: 0.044,
          cutoff: 820,
          attack: 1.4,
          release: 2.2,
          verb: 0.85,
          type: 'triangle',
        });
      }

      // Deep cinematic sub swell
      if (pos === 0 && bar % 2 === 0) {
        this.synthBass(ctx, bus, midiToFreq(ch.bass), t, s16 * 28, {
          gain: 0.145,
          cutoff: 240,
          resonance: 1.2,
          type: 'sine',
          attack: 0.45,
        });
      }

      // Soft reflective bell/keys droplets echoing into reverb
      if (pos === 0 || pos === 6 || pos === 10 || (bar % 2 === 1 && pos === 14)) {
        const keyIdx = pos === 0 ? 0 : pos === 6 ? 1 : pos === 10 ? 2 : 3;
        this.synthPluck(ctx, bus, midiToFreq(ch.keys[keyIdx] + (bar % 2 === 1 ? 12 : 0)), t, s16 * 7, {
          gain: 0.052,
          cutoff: 1650,
          verb: 0.88,
          delay: 0.65,
          type: 'sine',
        });
      }

      // Gentle heartbeat kick & distant airy pulse
      if (pos === 0 || pos === 10) {
        this.synthKick(ctx, bus, t, { gain: pos === 0 ? 0.16 : 0.095, startFreq: 95, endFreq: 36, decay: 0.36 });
      }
      if (pos === 8) {
        this.synthHat(ctx, bus, t, { gain: 0.014, decay: 0.14 });
      }
    }

    // ==================== TRACK 4: "STATIC HORIZON" (Draw Cue — One-Shot Mysterious) ====================
    scheduleDrawCue(ctx, bus) {
      const t = ctx.currentTime + 0.04;

      // Deep mysterious detuned sub drone
      this.synthBass(ctx, bus, midiToFreq(38), t, 5.4, {
        gain: 0.16,
        cutoff: 280,
        resonance: 1.8,
        type: 'sawtooth',
        attack: 0.55,
      });

      // Suspenseful suspended fifth + flat-9 shimmer chord
      this.synthPad(ctx, bus, [50, 57, 62, 69, 63], t, 5.2, {
        gain: 0.046,
        cutoff: 1200,
        attack: 0.8,
        release: 2.0,
        verb: 0.92,
        type: 'sawtooth',
      });

      // Rising mysterious glass chimes
      const notes = [62, 69, 63, 74, 69];
      notes.forEach((midi, idx) => {
        this.synthPluck(ctx, bus, midiToFreq(midi), t + idx * 0.42, 2.2, {
          gain: 0.055,
          cutoff: 2400,
          verb: 0.9,
          delay: 0.72,
          type: 'triangle',
        });
      });
    }

    // ==================== SYNTHESIS INSTRUMENTS ====================

    synthPad(ctx, bus, midiNotes, start, duration, opts) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.cutoff * 0.65, start);
      filter.frequency.linearRampToValueAtTime(opts.cutoff, start + Math.min(duration * 0.4, 0.9));
      filter.Q.setValueAtTime(0.8, start);

      const env = ctx.createGain();
      const atk = Math.min(opts.attack || 0.4, duration * 0.45);
      const rel = opts.release || 0.8;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(opts.gain, start + atk);
      env.gain.setValueAtTime(opts.gain * 0.9, start + Math.max(atk, duration - rel * 0.5));
      env.gain.exponentialRampToValueAtTime(0.0001, start + duration + rel);

      filter.connect(env);
      env.connect(bus.dry);
      if (opts.verb) {
        const send = ctx.createGain();
        send.gain.setValueAtTime(opts.verb, start);
        env.connect(send);
        send.connect(bus.verb);
      }

      const type = opts.type || 'sawtooth';
      const detunes = [-8, 8];
      midiNotes.forEach((m) => {
        const freq = midiToFreq(m);
        detunes.forEach((det) => {
          const osc = ctx.createOscillator();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, start);
          osc.detune.setValueAtTime(det, start);
          osc.connect(filter);
          osc.start(start);
          osc.stop(start + duration + rel + 0.08);
        });
      });
    }

    synthBass(ctx, bus, freq, start, duration, opts) {
      const osc = ctx.createOscillator();
      osc.type = opts.type || 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(freq * 0.5, start);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.cutoff * 1.9, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(90, opts.cutoff * 0.45), start + duration * 0.82);
      filter.Q.setValueAtTime(opts.resonance || 2.0, start);

      const env = ctx.createGain();
      const atk = opts.attack || 0.014;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(opts.gain, start + atk);
      env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(env);
      env.connect(bus.dry);

      osc.start(start);
      sub.start(start);
      osc.stop(start + duration + 0.05);
      sub.stop(start + duration + 0.05);
    }

    synthPluck(ctx, bus, freq, start, duration, opts) {
      const osc = ctx.createOscillator();
      osc.type = opts.type || 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.cutoff * 1.5, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(240, opts.cutoff * 0.3), start + duration * 0.7);
      filter.Q.setValueAtTime(1.1, start);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(opts.gain, start + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(filter);
      filter.connect(env);
      env.connect(bus.dry);

      if (opts.verb) {
        const vs = ctx.createGain();
        vs.gain.setValueAtTime(opts.verb, start);
        env.connect(vs);
        vs.connect(bus.verb);
      }
      if (opts.delay) {
        const ds = ctx.createGain();
        ds.gain.setValueAtTime(opts.delay, start);
        env.connect(ds);
        ds.connect(bus.delay);
      }

      osc.start(start);
      osc.stop(start + duration + 0.05);
    }

    synthLead(ctx, bus, freq, start, duration, opts) {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, start);
      osc2.frequency.setValueAtTime(freq, start);
      osc1.detune.setValueAtTime(-6, start);
      osc2.detune.setValueAtTime(6, start);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.cutoff || 2800, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(400, (opts.cutoff || 2800) * 0.45), start + duration);
      filter.Q.setValueAtTime(1.6, start);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(opts.gain, start + 0.03);
      env.gain.setValueAtTime(opts.gain * 0.78, start + duration * 0.5);
      env.gain.exponentialRampToValueAtTime(0.0001, start + duration + 0.25);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(env);
      env.connect(bus.dry);

      if (opts.verb) {
        const vs = ctx.createGain();
        vs.gain.setValueAtTime(opts.verb, start);
        env.connect(vs);
        vs.connect(bus.verb);
      }
      if (opts.delay) {
        const ds = ctx.createGain();
        ds.gain.setValueAtTime(opts.delay, start);
        env.connect(ds);
        ds.connect(bus.delay);
      }

      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + duration + 0.3);
      osc2.stop(start + duration + 0.3);
    }

    synthKick(ctx, bus, start, opts) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(opts.startFreq || 140, start);
      osc.frequency.exponentialRampToValueAtTime(opts.endFreq || 42, start + 0.11);

      const env = ctx.createGain();
      const dec = opts.decay || 0.25;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(opts.gain || 0.28, start + 0.005);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dec);

      osc.connect(env);
      env.connect(bus.dry);
      osc.start(start);
      osc.stop(start + dec + 0.04);
    }

    synthSnare(ctx, bus, start, opts) {
      if (!this.noiseBuffer) return;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1650, start);
      filter.Q.setValueAtTime(0.85, start);

      const env = ctx.createGain();
      const dec = opts.decay || 0.18;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(opts.gain || 0.1, start + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dec);

      noise.connect(filter);
      filter.connect(env);
      env.connect(bus.dry);

      if (opts.verb) {
        const vs = ctx.createGain();
        vs.gain.setValueAtTime(opts.verb, start);
        env.connect(vs);
        vs.connect(bus.verb);
      }

      // Subtle punchy body tone
      const body = ctx.createOscillator();
      body.type = 'triangle';
      body.frequency.setValueAtTime(opts.toneFreq || 190, start);
      body.frequency.exponentialRampToValueAtTime(95, start + 0.08);
      const bEnv = ctx.createGain();
      bEnv.gain.setValueAtTime((opts.gain || 0.1) * 0.48, start);
      bEnv.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      body.connect(bEnv);
      bEnv.connect(bus.dry);

      noise.start(start);
      noise.stop(start + dec + 0.04);
      body.start(start);
      body.stop(start + 0.12);
    }

    synthHat(ctx, bus, start, opts) {
      if (!this.noiseBuffer) return;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(opts.open ? 6400 : 7800, start);

      const env = ctx.createGain();
      const dec = opts.decay || 0.035;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(opts.gain || 0.02, start + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dec);

      noise.connect(filter);
      filter.connect(env);
      env.connect(bus.dry);
      noise.start(start);
      noise.stop(start + dec + 0.02);
    }

    // ==================== FUTURISTIC ELECTRONIC SFX ====================

    playSfxTone({ freq = 440, endFreq = null, duration = 0.12, type = 'sine', volume = 0.12, delay = 0, cutoff = 4500 }) {
      const ctx = this.ensureContext(true);
      if (!ctx || !this.sfxGain) return;
      try {
        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq !== null) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
        }

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(cutoff, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.009);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);

        osc.start(now);
        osc.stop(now + duration + 0.03);
      } catch (err) {
        // Ignore restricted audio errors
      }
    }

    playClick() {
      this.playSfxTone({ freq: 880, endFreq: 520, duration: 0.045, type: 'triangle', volume: 0.075, cutoff: 3800 });
    }

    playNav() {
      this.playSfxTone({ freq: 420, endFreq: 760, duration: 0.08, type: 'sine', volume: 0.06, cutoff: 3200 });
      this.playSfxTone({ freq: 840, endFreq: 680, duration: 0.06, type: 'triangle', volume: 0.035, delay: 0.03, cutoff: 3600 });
    }

    playGameStart() {
      this.playSfxTone({ freq: 110, endFreq: 55, duration: 0.24, type: 'sine', volume: 0.16, cutoff: 600 });
      [330, 440, 659.25, 880].forEach((f, i) => {
        this.playSfxTone({
          freq: f,
          duration: 0.18,
          type: 'triangle',
          volume: 0.07,
          delay: i * 0.055,
          cutoff: 4200,
        });
      });
    }

    playMove(symbol) {
      if (symbol === 'X') {
        // Bright crystalline electric-blue laser pluck
        this.playSfxTone({ freq: 520, endFreq: 1040, duration: 0.09, type: 'triangle', volume: 0.1, cutoff: 5200 });
        this.playSfxTone({ freq: 780, endFreq: 660, duration: 0.12, type: 'sine', volume: 0.065, delay: 0.02, cutoff: 4000 });
      } else {
        // Warm resonant violet analog synth-bell
        this.playSfxTone({ freq: 415, endFreq: 311, duration: 0.14, type: 'sine', volume: 0.115, cutoff: 2600 });
        this.playSfxTone({ freq: 622, endFreq: 466, duration: 0.11, type: 'triangle', volume: 0.05, delay: 0.015, cutoff: 2800 });
      }
    }

    playInvalid() {
      this.playSfxTone({ freq: 165, endFreq: 95, duration: 0.14, type: 'sawtooth', volume: 0.065, cutoff: 700 });
      this.playSfxTone({ freq: 130, endFreq: 85, duration: 0.1, type: 'square', volume: 0.03, delay: 0.06, cutoff: 500 });
    }

    playWin() {
      // Short cinematic synth-pop victory fanfare stinger
      const notes = [415.3, 523.25, 622.25, 830.61, 1046.5];
      notes.forEach((f, i) => {
        this.playSfxTone({
          freq: f,
          duration: i === notes.length - 1 ? 0.55 : 0.2,
          type: 'triangle',
          volume: 0.1,
          delay: i * 0.075,
          cutoff: 5500,
        });
      });
      this.playSfxTone({ freq: 207.65, duration: 0.6, type: 'sawtooth', volume: 0.065, cutoff: 1100 });
    }

    playLose() {
      // Soft atmospheric descending synth cue
      const notes = [392, 349.23, 311.13, 261.63];
      notes.forEach((f, i) => {
        this.playSfxTone({
          freq: f,
          duration: 0.34,
          type: 'sine',
          volume: 0.085,
          delay: i * 0.12,
          cutoff: 1600,
        });
      });
    }

    playDraw() {
      // Short mysterious suspenseful dual-harmonic cue
      this.playSfxTone({ freq: 293.66, endFreq: 277.18, duration: 0.42, type: 'triangle', volume: 0.085, cutoff: 1800 });
      this.playSfxTone({ freq: 440, endFreq: 415.3, duration: 0.45, type: 'sine', volume: 0.07, delay: 0.08, cutoff: 2000 });
    }

    playRestart() {
      this.playSfxTone({ freq: 280, endFreq: 660, duration: 0.16, type: 'triangle', volume: 0.08, cutoff: 3400 });
      this.playSfxTone({ freq: 560, endFreq: 320, duration: 0.14, type: 'sine', volume: 0.055, delay: 0.09, cutoff: 2400 });
    }

    playReset() {
      this.playRestart();
    }
  }

  root.TicTacPro = root.TicTacPro || {};
  root.TicTacPro.Sound = new CinematicAudioEngine();
  root.TicTacPro.TRACK_META = TRACK_META;
})(window);
