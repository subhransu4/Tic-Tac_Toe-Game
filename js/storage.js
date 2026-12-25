/**
 * TicTac Pro — LocalStorage Persistence Module
 * Handles safe loading, validation, saving, and reset of scores,
 * match history, and user preferences with graceful fallback.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'tictacpro_state_v1';
  const MAX_HISTORY_ITEMS = 60;

  function createDefaultState() {
    return {
      scores: {
        X: 0,
        O: 0,
        draw: 0,
      },
      preferences: {
        theme: 'dark',
        soundEnabled: true,
        mode: 'pvp',
        difficulty: 'impossible',
        playerSymbol: 'X',
        audio: {
          muted: false,
          musicEnabled: true,
          sfxEnabled: true,
          masterVolume: 0.78,
          musicVolume: 0.62,
          sfxVolume: 0.85,
        },
      },
      streaks: {
        currentSymbol: null,
        currentCount: 0,
        bestCount: 0,
      },
      history: [],
    };
  }

  function isPlainObject(val) {
    return val !== null && typeof val === 'object' && !Array.isArray(val);
  }

  function toNonNegativeInt(val, fallback) {
    const num = Number(val);
    return Number.isFinite(num) && num >= 0 ? Math.floor(num) : fallback;
  }

  function toUnitFloat(val, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(1, Math.max(0, num));
  }

  function sanitizeState(raw) {
    const defaults = createDefaultState();
    if (!isPlainObject(raw)) return defaults;

    const scores = isPlainObject(raw.scores) ? raw.scores : {};
    const prefs = isPlainObject(raw.preferences) ? raw.preferences : {};
    const rawAudio = isPlainObject(prefs.audio) ? prefs.audio : {};
    const streaks = isPlainObject(raw.streaks) ? raw.streaks : {};
    const legacySound = typeof prefs.soundEnabled === 'boolean' ? prefs.soundEnabled : defaults.preferences.soundEnabled;

    const validModes = ['pvp', 'ai'];
    const validDiffs = ['easy', 'medium', 'impossible'];
    const validSymbols = ['X', 'O'];
    const validThemes = ['dark', 'light'];

    const sanitizedHistory = Array.isArray(raw.history)
      ? raw.history
          .filter(
            (entry) =>
              isPlainObject(entry) &&
              Array.isArray(entry.board) &&
              entry.board.length === 9 &&
              ['X', 'O', 'draw'].includes(entry.winner)
          )
          .slice(0, MAX_HISTORY_ITEMS)
          .map((entry) => ({
            id: typeof entry.id === 'string' ? entry.id : String(Date.now() + Math.random()),
            winner: entry.winner,
            mode: validModes.includes(entry.mode) ? entry.mode : 'pvp',
            difficulty: validDiffs.includes(entry.difficulty) ? entry.difficulty : null,
            playerSymbol: validSymbols.includes(entry.playerSymbol) ? entry.playerSymbol : 'X',
            moves: toNonNegativeInt(entry.moves, 0),
            winLine: Array.isArray(entry.winLine) && entry.winLine.length === 3 ? entry.winLine : null,
            board: entry.board.map((cell) => (cell === 'X' || cell === 'O' ? cell : null)),
            timestamp: typeof entry.timestamp === 'number' ? entry.timestamp : Date.now(),
          }))
      : [];

    return {
      scores: {
        X: toNonNegativeInt(scores.X, 0),
        O: toNonNegativeInt(scores.O, 0),
        draw: toNonNegativeInt(scores.draw, 0),
      },
      preferences: {
        theme: validThemes.includes(prefs.theme) ? prefs.theme : defaults.preferences.theme,
        soundEnabled: legacySound,
        mode: validModes.includes(prefs.mode) ? prefs.mode : defaults.preferences.mode,
        difficulty: validDiffs.includes(prefs.difficulty) ? prefs.difficulty : defaults.preferences.difficulty,
        playerSymbol: validSymbols.includes(prefs.playerSymbol) ? prefs.playerSymbol : defaults.preferences.playerSymbol,
        audio: {
          muted: typeof rawAudio.muted === 'boolean' ? rawAudio.muted : !legacySound,
          musicEnabled: typeof rawAudio.musicEnabled === 'boolean' ? rawAudio.musicEnabled : defaults.preferences.audio.musicEnabled,
          sfxEnabled: typeof rawAudio.sfxEnabled === 'boolean' ? rawAudio.sfxEnabled : defaults.preferences.audio.sfxEnabled,
          masterVolume: toUnitFloat(rawAudio.masterVolume, defaults.preferences.audio.masterVolume),
          musicVolume: toUnitFloat(rawAudio.musicVolume, defaults.preferences.audio.musicVolume),
          sfxVolume: toUnitFloat(rawAudio.sfxVolume, defaults.preferences.audio.sfxVolume),
        },
      },
      streaks: {
        currentSymbol: validSymbols.includes(streaks.currentSymbol) ? streaks.currentSymbol : null,
        currentCount: toNonNegativeInt(streaks.currentCount, 0),
        bestCount: toNonNegativeInt(streaks.bestCount, 0),
      },
      history: sanitizedHistory,
    };
  }

  const StorageService = {
    available: true,
    memoryFallback: createDefaultState(),

    load() {
      try {
        const serialized = window.localStorage.getItem(STORAGE_KEY);
        if (!serialized) {
          this.available = true;
          return createDefaultState();
        }
        const parsed = JSON.parse(serialized);
        this.available = true;
        const clean = sanitizeState(parsed);
        this.memoryFallback = clean;
        return clean;
      } catch (err) {
        this.available = false;
        console.warn('[TicTacPro] LocalStorage unavailable, using in-memory fallback.', err);
        return sanitizeState(this.memoryFallback);
      }
    },

    save(state) {
      const clean = sanitizeState(state);
      this.memoryFallback = clean;
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
        this.available = true;
        return true;
      } catch (err) {
        this.available = false;
        console.warn('[TicTacPro] Failed to persist state to LocalStorage.', err);
        return false;
      }
    },

    maxHistory: MAX_HISTORY_ITEMS,
    createDefaultState,
  };

  root.TicTacPro = root.TicTacPro || {};
  root.TicTacPro.Storage = StorageService;
})(window);
