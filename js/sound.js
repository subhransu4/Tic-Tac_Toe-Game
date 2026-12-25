/**
 * XO Arena / TicTac Pro — Professional Soundtrack AudioManager
 * Loads original stereo MP3 assets from assets/audio/, handles smooth non-overlapping
 * fade-out -> fade-in transitions, preloading, SFX pooling, mobile autoplay unlock,
 * separate Master / Music / SFX volume controls, and state event broadcasting.
 */
(function (root) {
  'use strict';

  const TRACK_META = {
    idle: {
      id: 'idle',
      title: 'Audio Ready',
      subtitle: 'Tap to enable soundtrack',
      mood: 'idle',
      src: null,
      gainScale: 1,
      loop: false,
    },
    menu: {
      id: 'menu',
      title: 'Nightfall Haze',
      subtitle: 'Dark Atmospheric Electronic • Menu',
      mood: 'menu',
      src: 'assets/audio/menu-bgm.mp3',
      gainScale: 1.0,
      loop: true,
    },
    gameplay: {
      id: 'gameplay',
      title: 'Velvet Pulse',
      subtitle: 'Atmospheric Electronic • Gameplay',
      mood: 'gameplay',
      src: 'assets/audio/gameplay-bgm.mp3',
      gainScale: 0.72, // Slightly quieter than main menu so it never distracts
      loop: true,
    },
    victory: {
      id: 'victory',
      title: 'Crown Echo',
      subtitle: 'Electronic Trap • Victory',
      mood: 'victory',
      src: 'assets/audio/victory-bgm.mp3',
      gainScale: 1.0,
      loop: true,
    },
    defeat: {
      id: 'defeat',
      title: 'Afterglow Drift',
      subtitle: 'Ambient Electronic • Defeat',
      mood: 'defeat',
      src: 'assets/audio/defeat-bgm.mp3',
      gainScale: 0.92,
      loop: true,
    },
    draw: {
      id: 'draw',
      title: 'Suspended Signal',
      subtitle: 'Suspenseful Electronic • Draw',
      mood: 'draw',
      src: 'assets/audio/draw-sfx.mp3',
      gainScale: 0.95,
      loop: false,
    },
  };

  const SFX_ASSETS = {
    click: { src: 'assets/audio/click-sfx.mp3', gainScale: 0.72 },
    placeX: { src: 'assets/audio/place-x.mp3', gainScale: 0.88 },
    placeO: { src: 'assets/audio/place-o.mp3', gainScale: 0.88 },
    win: { src: 'assets/audio/win-sfx.mp3', gainScale: 0.95 },
    draw: { src: 'assets/audio/draw-sfx.mp3', gainScale: 0.9 },
  };

  function clamp01(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(1, Math.max(0, n));
  }

  function createAudioElement(src, loop) {
    const el = new Audio();
    el.preload = 'auto';
    el.loop = Boolean(loop);
    el.volume = 0;
    try {
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
    } catch (err) {
      // Safe fallback for minimal environments
    }
    if (src) {
      el.src = src;
    }
    return el;
  }

  class AudioManager {
    constructor(options = {}) {
      this.tracks = {};
      this.sfxPools = {};
      this.fadeTimer = null;
      this.transitionToken = 0;
      this.drawResetTimer = null;
      this.synthCtx = null;

      this.unlocked = false;
      this.autoplayBlocked = false;
      this.manualPause = false;
      this.currentTrack = null;
      this.desiredTrack = 'menu';
      this.isPlaying = false;
      this.wasPlayingBeforeHide = false;
      this.listeners = new Set();

      this.state = {
        muted: false,
        musicEnabled: true,
        sfxEnabled: true,
        masterVolume: 0.78,
        musicVolume: 0.62,
        sfxVolume: 0.85,
        ...(options.initialState || {}),
      };

      this.preloaded = false;
      this.bindLifecycle();
    }

    bindLifecycle() {
      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) {
            if (this.isPlaying && this.currentTrack && this.tracks[this.currentTrack]) {
              this.wasPlayingBeforeHide = true;
              this.tracks[this.currentTrack].pause();
            }
          } else if (this.wasPlayingBeforeHide) {
            this.wasPlayingBeforeHide = false;
            if (this.state.musicEnabled && !this.state.muted && this.currentTrack) {
              const el = this.tracks[this.currentTrack];
              if (el && TRACK_META[this.currentTrack].loop) {
                el.play().catch(() => {});
              }
            }
          }
        });
      }
    }

    preloadAll() {
      if (this.preloaded || typeof Audio === 'undefined') return;
      this.preloaded = true;

      // Preload all background music tracks
      Object.keys(TRACK_META).forEach((id) => {
        const meta = TRACK_META[id];
        if (!meta.src) return;
        const el = createAudioElement(meta.src, meta.loop);
        try {
          el.load();
        } catch (err) {
          // Ignore browsers that defer load until gesture
        }
        this.tracks[id] = el;
      });

      // Preload SFX into lightweight reusable pools so rapid clicks/moves never clip
      Object.keys(SFX_ASSETS).forEach((key) => {
        const def = SFX_ASSETS[key];
        const poolSize = key === 'click' || key === 'placeX' || key === 'placeO' ? 3 : 2;
        const pool = [];
        for (let i = 0; i < poolSize; i += 1) {
          const el = createAudioElement(def.src, false);
          try {
            el.load();
          } catch (err) {
            // Safe ignore
          }
          pool.push(el);
        }
        this.sfxPools[key] = { pool, cursor: 0, gainScale: def.gainScale };
      });
    }

    onStateChange(cb) {
      if (typeof cb === 'function') this.listeners.add(cb);
      return () => this.listeners.delete(cb);
    }

    emitState() {
      const snapshot = this.getStatus();
      this.listeners.forEach((cb) => {
        try {
          cb(snapshot);
        } catch (err) {
          // Keep audio resilient
        }
      });
    }

    getStatus() {
      const id = this.isPlaying && this.currentTrack ? this.currentTrack : this.desiredTrack || 'menu';
      const meta = TRACK_META[id] || TRACK_META.idle;
      let statusLabel = meta.subtitle;

      if (this.state.muted) statusLabel = 'Muted';
      else if (!this.state.musicEnabled) statusLabel = 'Music Off';
      else if (!this.unlocked) statusLabel = 'Tap to enable audio';
      else if (!this.isPlaying) statusLabel = 'Paused';

      return {
        unlocked: this.unlocked,
        autoplayBlocked: this.autoplayBlocked && !this.state.muted && this.state.musicEnabled && !this.manualPause,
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

    getTargetMusicVolume(trackId) {
      if (this.state.muted || !this.state.musicEnabled) return 0;
      const meta = TRACK_META[trackId];
      const scale = meta ? meta.gainScale : 1;
      return clamp01(this.state.masterVolume * this.state.musicVolume * scale, 0);
    }

    getTargetSfxVolume(key) {
      if (this.state.muted || !this.state.sfxEnabled) return 0;
      const scale = this.sfxPools[key] ? this.sfxPools[key].gainScale : 0.8;
      return clamp01(this.state.masterVolume * this.state.sfxVolume * scale, 0);
    }

    applyPreferences(prefs) {
      if (!prefs || typeof prefs !== 'object') return;
      if (typeof prefs.muted === 'boolean') this.state.muted = prefs.muted;
      if (typeof prefs.musicEnabled === 'boolean') this.state.musicEnabled = prefs.musicEnabled;
      if (typeof prefs.sfxEnabled === 'boolean') this.state.sfxEnabled = prefs.sfxEnabled;
      if (prefs.masterVolume !== undefined) this.state.masterVolume = clamp01(prefs.masterVolume, this.state.masterVolume);
      if (prefs.musicVolume !== undefined) this.state.musicVolume = clamp01(prefs.musicVolume, this.state.musicVolume);
      if (prefs.sfxVolume !== undefined) this.state.sfxVolume = clamp01(prefs.sfxVolume, this.state.sfxVolume);
      this.syncActiveVolume();
      this.emitState();
    }

    syncActiveVolume() {
      if (this.currentTrack && this.tracks[this.currentTrack]) {
        this.tracks[this.currentTrack].volume = this.getTargetMusicVolume(this.currentTrack);
      }
    }

    setEnabled(flag) {
      this.setMuted(!flag);
    }

    setMuted(muted) {
      this.state.muted = Boolean(muted);
      if (this.state.muted) {
        this.stopAllMusicImmediate();
        this.emitState();
        return;
      }
      this.manualPause = false;
      this.syncActiveVolume();
      if (this.state.musicEnabled && this.desiredTrack && TRACK_META[this.desiredTrack]?.loop) {
        this.playTrack(this.desiredTrack, { fadeIn: 600, fadeOut: 250 });
      }
      this.emitState();
    }

    setMusicEnabled(enabled) {
      this.state.musicEnabled = Boolean(enabled);
      if (!this.state.musicEnabled) {
        this.stopMusic(450);
      } else {
        this.manualPause = false;
        if (!this.state.muted && this.desiredTrack && TRACK_META[this.desiredTrack]?.loop) {
          this.playTrack(this.desiredTrack, { fadeIn: 750, fadeOut: 250 });
        }
      }
      this.emitState();
    }

    setSfxEnabled(enabled) {
      this.state.sfxEnabled = Boolean(enabled);
      this.emitState();
    }

    setMasterVolume(vol) {
      this.state.masterVolume = clamp01(vol, this.state.masterVolume);
      this.syncActiveVolume();
      this.emitState();
    }

    setMusicVolume(vol) {
      this.state.musicVolume = clamp01(vol, this.state.musicVolume);
      this.syncActiveVolume();
      this.emitState();
    }

    setSfxVolume(vol) {
      this.state.sfxVolume = clamp01(vol, this.state.sfxVolume);
      this.emitState();
    }

    /**
     * Attempts to start background music immediately on page load.
     * If blocked by browser autoplay policy, marks autoplayBlocked=true so
     * the very first user gesture anywhere on the page launches it seamlessly.
     */
    autoStart(trackId = 'menu') {
      this.preloadAll();
      this.desiredTrack = trackId;
      if (this.state.muted || !this.state.musicEnabled || this.manualPause) {
        this.emitState();
        return;
      }
      this.playTrack(trackId, { fadeIn: 900, fadeOut: 0 });
    }

    unlock() {
      this.preloadAll();

      // Also unlock lightweight Web Audio context for subtle UI sweep fallbacks
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          if (!this.synthCtx) this.synthCtx = new AudioCtx();
          if (this.synthCtx.state === 'suspended') {
            this.synthCtx.resume().catch(() => {});
          }
        }
      } catch (err) {
        // Ignore
      }

      if (this.state.musicEnabled && !this.state.muted && !this.manualPause && !this.isPlaying && this.desiredTrack) {
        if (TRACK_META[this.desiredTrack]?.loop) {
          this.playTrack(this.desiredTrack, { fadeIn: 750, fadeOut: 150 });
        }
      } else if (!this.unlocked) {
        this.unlocked = true;
        this.autoplayBlocked = false;
        this.emitState();
      }
      return this.unlocked;
    }

    clearFade() {
      if (this.fadeTimer) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
      if (this.drawResetTimer) {
        clearTimeout(this.drawResetTimer);
        this.drawResetTimer = null;
      }
    }

    stopAllMusicImmediate() {
      this.transitionToken += 1;
      this.clearFade();
      Object.keys(this.tracks).forEach((id) => {
        const el = this.tracks[id];
        try {
          el.pause();
          el.volume = 0;
        } catch (err) {
          // Ignore
        }
      });
      this.isPlaying = false;
      this.currentTrack = null;
    }

    fadeVolume(el, from, to, durationMs, token, onDone) {
      if (this.fadeTimer) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
      const steps = Math.max(1, Math.round(durationMs / 25));
      let step = 0;
      try {
        el.volume = clamp01(from, 0);
      } catch (err) {
        // Ignore readonly volume on some iOS versions
      }

      if (durationMs <= 25) {
        try {
          el.volume = clamp01(to, 0);
        } catch (err) {}
        if (typeof onDone === 'function') onDone();
        return;
      }

      this.fadeTimer = setInterval(() => {
        if (token !== this.transitionToken) {
          clearInterval(this.fadeTimer);
          this.fadeTimer = null;
          return;
        }
        step += 1;
        const progress = Math.min(1, step / steps);
        const eased = from < to ? progress * progress : 1 - (1 - progress) * (1 - progress);
        const nextVol = clamp01(from + (to - from) * eased, 0);
        try {
          el.volume = nextVol;
        } catch (err) {}

        if (progress >= 1) {
          clearInterval(this.fadeTimer);
          this.fadeTimer = null;
          if (typeof onDone === 'function') onDone();
        }
      }, 25);
    }

    /**
     * Switches background soundtrack smoothly with strict sequential
     * fade-out of the previous track BEFORE fading in the new track.
     * Guarantees zero overlapping background tracks.
     */
    playTrack(trackId, options = {}) {
      const meta = TRACK_META[trackId];
      if (!meta || !meta.src) return;

      this.preloadAll();
      const fadeOutMs = typeof options.fadeOut === 'number' ? options.fadeOut : 450;
      const fadeInMs = typeof options.fadeIn === 'number' ? options.fadeIn : 700;
      const forceRestart = Boolean(options.forceRestart);

      this.desiredTrack = trackId;

      if (this.state.muted || !this.state.musicEnabled) {
        this.stopMusic(250);
        this.emitState();
        return;
      }

      // If same looping track is already playing, smoothly ramp to its target volume (e.g. menu <-> gameplay level!)
      if (!forceRestart && this.isPlaying && this.currentTrack === trackId && meta.loop) {
        const el = this.tracks[trackId];
        if (el) {
          const target = this.getTargetMusicVolume(trackId);
          this.fadeVolume(el, el.volume, target, 320, ++this.transitionToken);
        }
        this.emitState();
        return;
      }

      const token = ++this.transitionToken;
      this.clearFade();

      const startNext = () => {
        if (token !== this.transitionToken) return;
        // Stop every other track strictly to prevent ANY overlap
        Object.keys(this.tracks).forEach((id) => {
          if (id !== trackId) {
            try {
              this.tracks[id].pause();
              this.tracks[id].volume = 0;
              this.tracks[id].currentTime = 0;
            } catch (err) {}
          }
        });

        const nextEl = this.tracks[trackId];
        if (!nextEl) return;

        try {
          if (forceRestart || !meta.loop || nextEl.ended) {
            nextEl.currentTime = 0;
          }
          nextEl.loop = Boolean(meta.loop);
          nextEl.volume = 0;
        } catch (err) {}

        const playPromise = nextEl.play();
        const onStarted = () => {
          if (token !== this.transitionToken) return;
          this.unlocked = true;
          this.autoplayBlocked = false;
          this.currentTrack = trackId;
          this.isPlaying = true;
          this.emitState();
          const targetVol = this.getTargetMusicVolume(trackId);
          this.fadeVolume(nextEl, 0, targetVol, fadeInMs, token);

          if (!meta.loop) {
            this.drawResetTimer = setTimeout(() => {
              if (this.currentTrack === trackId) {
                this.isPlaying = false;
                this.currentTrack = null;
                this.emitState();
              }
            }, 3500);
          }
        };

        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(onStarted)
            .catch(() => {
              // Blocked by browser autoplay policy — retry automatically on first gesture
              this.unlocked = false;
              this.autoplayBlocked = true;
              this.isPlaying = false;
              this.currentTrack = null;
              this.emitState();
            });
        } else {
          onStarted();
        }
      };

      // Fade out previous track completely before starting the next track
      const prevEl = this.currentTrack ? this.tracks[this.currentTrack] : null;
      if (this.isPlaying && prevEl && !prevEl.paused && prevEl.volume > 0.01) {
        const startVol = prevEl.volume;
        this.fadeVolume(prevEl, startVol, 0, fadeOutMs, token, () => {
          try {
            prevEl.pause();
            prevEl.currentTime = 0;
            prevEl.volume = 0;
          } catch (err) {}
          startNext();
        });
      } else {
        startNext();
      }
    }

    stopMusic(fadeOutMs = 450) {
      const token = ++this.transitionToken;
      this.clearFade();
      const prevEl = this.currentTrack ? this.tracks[this.currentTrack] : null;
      if (!prevEl || prevEl.paused) {
        this.isPlaying = false;
        this.currentTrack = null;
        this.emitState();
        return;
      }
      this.fadeVolume(prevEl, prevEl.volume, 0, fadeOutMs, token, () => {
        try {
          prevEl.pause();
          prevEl.volume = 0;
        } catch (err) {}
        this.isPlaying = false;
        this.currentTrack = null;
        this.emitState();
      });
    }

    toggleMusicPlayPause() {
      if (!this.state.musicEnabled) {
        this.manualPause = false;
        this.setMusicEnabled(true);
        return true;
      }
      if (this.state.muted) {
        this.manualPause = false;
        this.setMuted(false);
        return true;
      }
      if (this.isPlaying) {
        this.manualPause = true;
        this.stopMusic(350);
        return false;
      }
      this.manualPause = false;
      const target = this.desiredTrack && TRACK_META[this.desiredTrack]?.loop ? this.desiredTrack : 'menu';
      this.playTrack(target, { fadeIn: 600, fadeOut: 200 });
      return true;
    }

    // ==================== SOUND EFFECTS (MP3 POOLED + SUBTLE SYNTH FALLBACK) ====================

    playSfx(key) {
      if (this.state.muted || !this.state.sfxEnabled) return;
      this.preloadAll();
      const entry = this.sfxPools[key];
      if (!entry || !entry.pool.length) return;

      const el = entry.pool[entry.cursor];
      entry.cursor = (entry.cursor + 1) % entry.pool.length;

      try {
        el.pause();
        el.currentTime = 0;
        el.volume = this.getTargetSfxVolume(key);
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (err) {
        // Ignore restricted playback errors
      }
    }

    playSynthTone(freq, endFreq, duration, type, volume, delay = 0) {
      if (this.state.muted || !this.state.sfxEnabled || !this.synthCtx) return;
      try {
        const ctx = this.synthCtx;
        if (ctx.state === 'suspended') return;
        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
        const targetGain = volume * this.state.masterVolume * this.state.sfxVolume;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(Math.max(0.0002, targetGain), now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (err) {}
    }

    playClick() {
      this.playSfx('click');
    }

    playNav() {
      this.playSfx('click');
      this.playSynthTone(380, 620, 0.07, 'sine', 0.045);
    }

    playGameStart() {
      this.playSfx('click');
      this.playSynthTone(110, 52, 0.22, 'sine', 0.14);
      this.playSynthTone(329.63, 493.88, 0.24, 'triangle', 0.06, 0.03);
    }

    playMove(symbol) {
      this.playSfx(symbol === 'X' ? 'placeX' : 'placeO');
    }

    playInvalid() {
      this.playSynthTone(150, 92, 0.14, 'sawtooth', 0.06);
    }

    playWin() {
      this.playSfx('win');
    }

    playLose() {
      this.playSynthTone(293.66, 220, 0.38, 'sine', 0.08);
    }

    playDraw() {
      this.playSfx('draw');
    }

    playRestart() {
      this.playSfx('click');
      this.playSynthTone(260, 520, 0.14, 'triangle', 0.065);
    }

    playReset() {
      this.playRestart();
    }
  }

  root.TicTacPro = root.TicTacPro || {};
  root.TicTacPro.AudioManager = AudioManager;
  root.TicTacPro.Sound = new AudioManager();
  root.TicTacPro.TRACK_META = TRACK_META;
})(window);
