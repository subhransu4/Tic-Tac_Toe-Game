/**
 * TicTac Pro — Application UI Controller
 * Orchestrates views, DOM rendering, SVG animations, winning line overlay,
 * confetti celebrations, modals, keyboard controls, and persistence syncing.
 */
(function (root) {
  'use strict';

  const { Storage, Sound, AI, Game } = root.TicTacPro;

  const DIFFICULTY_HINTS = {
    easy: 'Relaxed opponent — mostly random moves with occasional wins.',
    medium: 'Balanced tactician — blocks threats and mixes smart plays.',
    impossible: 'Unbeatable Minimax engine — best you can get is a draw.',
  };

  const SVG_X_MARK = `
    <svg class="mark-svg" viewBox="0 0 100 100" aria-hidden="true">
      <line class="mark-x-stroke" x1="22" y1="22" x2="78" y2="78" />
      <line class="mark-x-stroke second" x1="78" y1="22" x2="22" y2="78" />
    </svg>`;

  const SVG_O_MARK = `
    <svg class="mark-svg" viewBox="0 0 100 100" aria-hidden="true">
      <circle class="mark-o-stroke" cx="50" cy="50" r="28" />
    </svg>`;

  const GHOST_X = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M22 22L78 78M78 22L22 78" fill="none" stroke="var(--mark-x-color)" stroke-width="10" stroke-linecap="round"/></svg>`;
  const GHOST_O = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="28" fill="none" stroke="var(--mark-o-color)" stroke-width="10"/></svg>`;

  const TRASH_ICON = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>`;

  const App = {
    persisted: null,
    match: null,
    activeView: 'home',
    historyFilter: 'all',
    confirmAction: null,
    aiTimer: null,
    modalTimer: null,
    roundNumber: 1,
    confettiRaf: null,
    confettiParticles: [],
    dom: {},

    init() {
      this.persisted = Storage.load();
      Sound.applyPreferences(this.persisted.preferences.audio);
      Sound.preloadAll();
      this.cacheDOM();
      this.applyTheme(this.persisted.preferences.theme, false);
      this.syncAudioUI(Sound.getStatus());
      this.buildBoardCells();
      this.bindEvents();

      Sound.onStateChange((status) => {
        this.syncAudioUI(status);
      });

      const prefs = this.persisted.preferences;
      this.match = Game.createMatchState(prefs.mode, prefs.playerSymbol, prefs.difficulty);
      this.roundNumber = this.persisted.history.length + 1;

      this.syncSetupControls();
      this.renderAll();

      // Start background music immediately when opening the game link
      // (browsers that block unmuted autoplay will trigger seamlessly on first tap/click)
      Sound.autoStart('menu');

      // Dismiss splash smoothly once initial frame paints
      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const delay = reduceMotion ? 0 : 480;
      setTimeout(() => {
        if (this.dom.splash) this.dom.splash.classList.add('is-hidden');
      }, delay);

      if (!Storage.available) {
        this.showToast('LocalStorage unavailable — scores saved for this session only.', 'warn');
      }
    },

    cacheDOM() {
      const q = (id) => document.getElementById(id);
      this.dom = {
        splash: q('splash-loader'),
        confettiCanvas: q('confetti-canvas'),
        brandHomeBtn: q('brand-home-btn'),
        navLinks: document.querySelectorAll('.nav-link'),
        mobileNavLinks: document.querySelectorAll('.mobile-nav-link'),
        mobileMenuBtn: q('mobile-menu-btn'),
        mobileDrawer: q('mobile-drawer'),
        views: {
          home: q('view-home'),
          play: q('view-play'),
          stats: q('view-stats'),
          history: q('view-history'),
        },
        audioPanelBtn: q('audio-panel-btn'),
        navEqBars: q('nav-eq-bars'),
        navTrackTitle: q('nav-track-title'),
        navTrackStatus: q('nav-track-status'),
        soundToggleBtn: q('sound-toggle-btn'),
        themeToggleBtn: q('theme-toggle-btn'),

        // Audio Studio Modal
        audioModal: q('audio-modal'),
        audioModalGlow: q('audio-modal-glow'),
        audioModalCloseBtn: q('audio-modal-close-btn'),
        modalEqBars: q('modal-eq-bars'),
        npEyebrow: q('np-eyebrow'),
        npTrackTitle: q('np-track-title'),
        npTrackStatus: q('np-track-status'),
        npPlayPauseBtn: q('np-play-pause-btn'),
        trackPreviewBtns: document.querySelectorAll('[data-preview-track]'),
        audioMusicToggle: q('audio-music-toggle'),
        audioSfxToggle: q('audio-sfx-toggle'),
        volMaster: q('vol-master'),
        volMasterVal: q('vol-master-val'),
        volMusic: q('vol-music'),
        volMusicVal: q('vol-music-val'),
        volSfx: q('vol-sfx'),
        volSfxVal: q('vol-sfx-val'),
        audioMuteAllBtn: q('audio-mute-all-btn'),

        // Home
        heroPlayNowBtn: q('hero-play-now-btn'),
        heroVsAiBtn: q('hero-vs-ai-btn'),
        heroLaunchCards: document.querySelectorAll('[data-launch-mode]'),
        heroTotalGames: q('hero-total-games'),
        heroWinRate: q('hero-win-rate'),
        heroBestStreak: q('hero-best-streak'),

        // Arena setup
        arenaModePill: q('arena-mode-pill'),
        modeBtns: document.querySelectorAll('[data-mode]'),
        aiSettings: q('ai-settings'),
        symbolBtns: document.querySelectorAll('[data-symbol]'),
        diffBtns: document.querySelectorAll('[data-difficulty]'),
        difficultyHint: q('difficulty-hint'),
        newGameBtn: q('new-game-btn'),
        resetScoreBtn: q('reset-score-btn'),

        // Arena status & board
        statusMark: q('status-mark'),
        statusMain: q('status-main'),
        statusSub: q('status-sub'),
        roundChip: q('round-chip'),
        streakChip: q('streak-chip'),
        streakChipText: q('streak-chip-text'),
        gameBoard: q('game-board'),
        winLineEl: q('win-line-element'),
        aiThinkingPill: q('ai-thinking-pill'),
        boardResultBar: q('board-result-bar'),
        boardResultText: q('board-result-text'),
        boardPlayAgainBtn: q('board-play-again-btn'),

        // Scoreboard
        scoreCardX: q('score-card-x'),
        scoreCardO: q('score-card-o'),
        scoreRoleX: q('score-role-x'),
        scoreRoleO: q('score-role-o'),
        scoreXVal: q('score-x-val'),
        scoreOVal: q('score-o-val'),
        scoreDrawVal: q('score-draw-val'),
        scoreXPct: q('score-x-pct'),
        scoreOPct: q('score-o-pct'),
        scoreDrawPct: q('score-draw-pct'),
        distTotal: q('distribution-total'),
        distSegX: q('dist-seg-x'),
        distSegD: q('dist-seg-d'),
        distSegO: q('dist-seg-o'),
        recentHistoryList: q('recent-history-list'),
        viewAllHistoryBtn: q('view-all-history-btn'),

        // Stats view
        statTotalMatches: q('stat-total-matches'),
        statAvgMoves: q('stat-avg-moves'),
        statXWins: q('stat-x-wins'),
        statXRate: q('stat-x-rate'),
        statOWins: q('stat-o-wins'),
        statORate: q('stat-o-rate'),
        statBestStreak: q('stat-best-streak'),
        statCurrentStreak: q('stat-current-streak'),
        donutTotal: q('donut-total'),
        donutSegX: q('donut-seg-x'),
        donutSegD: q('donut-seg-d'),
        donutSegO: q('donut-seg-o'),
        legendX: q('legend-x'),
        legendD: q('legend-d'),
        legendO: q('legend-o'),
        difficultyStatsList: q('difficulty-stats-list'),
        statPvpTotal: q('stat-pvp-total'),
        statPvpBar: q('stat-pvp-bar'),
        statPvpMeta: q('stat-pvp-meta'),
        statAiTotal: q('stat-ai-total'),
        statAiBar: q('stat-ai-bar'),
        statAiMeta: q('stat-ai-meta'),

        // History view
        clearHistoryBtn: q('clear-history-btn'),
        filterPills: document.querySelectorAll('.filter-pill'),
        historyCountLabel: q('history-count-label'),
        historyFullList: q('history-full-list'),

        // Modals
        gameoverModal: q('gameover-modal'),
        gameoverGlow: q('gameover-glow'),
        gameoverBadge: q('gameover-badge'),
        gameoverSymbol: q('gameover-symbol'),
        gameoverTitle: q('gameover-title'),
        gameoverSubtitle: q('gameover-subtitle'),
        goScoreX: q('go-score-x'),
        goScoreDraw: q('go-score-draw'),
        goScoreO: q('go-score-o'),
        modalPlayAgainBtn: q('modal-play-again-btn'),
        modalReviewBoardBtn: q('modal-review-board-btn'),

        confirmModal: q('confirm-modal'),
        confirmTitle: q('confirm-title'),
        confirmText: q('confirm-text'),
        confirmExtraWrap: q('confirm-extra-wrap'),
        confirmClearHistory: q('confirm-clear-history'),
        confirmCancelBtn: q('confirm-cancel-btn'),
        confirmOkBtn: q('confirm-ok-btn'),

        toastContainer: q('toast-container'),
      };
    },

    buildBoardCells() {
      const board = this.dom.gameBoard;
      board.innerHTML = '';
      for (let i = 0; i < 9; i += 1) {
        const row = Math.floor(i / 3) + 1;
        const col = (i % 3) + 1;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cell';
        btn.dataset.index = String(i);
        btn.setAttribute('role', 'gridcell');
        btn.setAttribute('aria-label', `Row ${row}, Column ${col}, empty`);
        btn.innerHTML = `<span class="cell-key" aria-hidden="true">${i + 1}</span><span class="cell-ghost" aria-hidden="true"></span>`;
        btn.addEventListener('click', () => this.handleCellClick(i));
        board.appendChild(btn);
      }
    },

    bindEvents() {
      // Navigation
      this.dom.brandHomeBtn.addEventListener('click', () => {
        Sound.playNav();
        this.switchView('home');
      });

      this.dom.navLinks.forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.playNav();
          this.switchView(btn.dataset.view);
        });
      });

      this.dom.mobileNavLinks.forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.playNav();
          this.switchView(btn.dataset.view);
          this.toggleMobileDrawer(false);
        });
      });

      this.dom.mobileMenuBtn.addEventListener('click', () => {
        const open = !this.dom.mobileDrawer.classList.contains('is-open');
        Sound.playNav();
        this.toggleMobileDrawer(open);
      });

      document.querySelectorAll('[data-goto]').forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.playNav();
          this.switchView(btn.dataset.goto);
        });
      });

      // Home CTAs
      this.dom.heroPlayNowBtn.addEventListener('click', () => {
        Sound.unlock();
        Sound.playGameStart();
        Sound.playTrack('gameplay', { fadeIn: 800, fadeOut: 450 });
        this.switchView('play');
        this.maybeTriggerAiMove();
      });

      this.dom.heroVsAiBtn.addEventListener('click', () => {
        Sound.unlock();
        Sound.playGameStart();
        this.setMode('ai');
        Sound.playTrack('gameplay', { fadeIn: 800, fadeOut: 450 });
        this.switchView('play');
      });

      this.dom.heroLaunchCards.forEach((card) => {
        card.addEventListener('click', () => {
          Sound.unlock();
          Sound.playGameStart();
          const mode = card.dataset.launchMode;
          const diff = card.dataset.launchDifficulty;
          if (diff) {
            this.persisted.preferences.difficulty = diff;
          }
          this.setMode(mode, true);
          Sound.playTrack('gameplay', { fadeIn: 800, fadeOut: 450 });
          this.switchView('play');
        });
      });

      // Robust mobile & desktop autoplay unlock: keep listening until playback actually unlocks
      const unlockEvents = ['pointerdown', 'touchend', 'click', 'keydown'];
      const handleFirstUnlock = () => {
        const st = Sound.getStatus();
        if (st.isPlaying || st.muted || !st.musicEnabled) {
          if (st.isPlaying) {
            unlockEvents.forEach((evt) => document.removeEventListener(evt, handleFirstUnlock));
          }
          return;
        }
        Sound.unlock();
      };
      unlockEvents.forEach((evt) => {
        document.addEventListener(evt, handleFirstUnlock, { passive: true });
      });
      Sound.onStateChange((st) => {
        if (st.isPlaying) {
          unlockEvents.forEach((evt) => document.removeEventListener(evt, handleFirstUnlock));
        }
      });

      // Theme & Audio Studio
      this.dom.themeToggleBtn.addEventListener('click', () => {
        Sound.playClick();
        const nextTheme = this.persisted.preferences.theme === 'dark' ? 'light' : 'dark';
        this.applyTheme(nextTheme, true);
      });

      this.dom.audioPanelBtn.addEventListener('click', () => {
        Sound.unlock();
        Sound.playNav();
        this.syncAudioUI(Sound.getStatus());
        this.dom.audioModal.hidden = false;
      });

      this.dom.audioModalCloseBtn.addEventListener('click', () => {
        Sound.playClick();
        this.hideModal(this.dom.audioModal);
      });

      this.dom.audioModal.addEventListener('click', (e) => {
        if (e.target === this.dom.audioModal) {
          this.hideModal(this.dom.audioModal);
        }
      });

      this.dom.soundToggleBtn.addEventListener('click', () => {
        Sound.unlock();
        const nextMuted = !Sound.getPreferences().muted;
        Sound.setMuted(nextMuted);
        this.saveAudioPreferences();
        if (!nextMuted) Sound.playClick();
        this.showToast(nextMuted ? 'Audio muted' : 'Audio unmuted', 'info');
      });

      this.dom.audioMuteAllBtn.addEventListener('click', () => {
        Sound.unlock();
        const nextMuted = !Sound.getPreferences().muted;
        Sound.setMuted(nextMuted);
        this.saveAudioPreferences();
        if (!nextMuted) Sound.playClick();
      });

      this.dom.npPlayPauseBtn.addEventListener('click', () => {
        Sound.playClick();
        Sound.toggleMusicPlayPause();
        this.saveAudioPreferences();
      });

      this.dom.trackPreviewBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.unlock();
          const track = btn.dataset.previewTrack;
          if (!Sound.getPreferences().musicEnabled) {
            Sound.setMusicEnabled(true);
          }
          if (Sound.getPreferences().muted) {
            Sound.setMuted(false);
          }
          Sound.playTrack(track, { fadeIn: 450, fadeOut: 320, forceRestart: true });
          this.saveAudioPreferences();
        });
      });

      this.dom.audioMusicToggle.addEventListener('click', () => {
        Sound.unlock();
        const next = !Sound.getPreferences().musicEnabled;
        Sound.setMusicEnabled(next);
        this.saveAudioPreferences();
        Sound.playClick();
      });

      this.dom.audioSfxToggle.addEventListener('click', () => {
        Sound.unlock();
        const next = !Sound.getPreferences().sfxEnabled;
        Sound.setSfxEnabled(next);
        this.saveAudioPreferences();
        if (next) Sound.playClick();
      });

      this.dom.volMaster.addEventListener('input', (e) => {
        Sound.setMasterVolume(Number(e.target.value) / 100);
        this.saveAudioPreferences();
      });

      this.dom.volMusic.addEventListener('input', (e) => {
        Sound.setMusicVolume(Number(e.target.value) / 100);
        this.saveAudioPreferences();
      });

      this.dom.volSfx.addEventListener('input', (e) => {
        Sound.setSfxVolume(Number(e.target.value) / 100);
        this.saveAudioPreferences();
      });

      this.dom.volSfx.addEventListener('change', () => {
        Sound.playClick();
      });

      // Setup Controls
      this.dom.modeBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.playClick();
          this.setMode(btn.dataset.mode);
        });
      });

      this.dom.symbolBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.playClick();
          this.setPlayerSymbol(btn.dataset.symbol);
        });
      });

      this.dom.diffBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.playClick();
          this.setDifficulty(btn.dataset.difficulty);
        });
      });

      // Game Buttons
      this.dom.newGameBtn.addEventListener('click', () => {
        Sound.playRestart();
        this.startNewRound();
      });

      this.dom.boardPlayAgainBtn.addEventListener('click', () => {
        Sound.playRestart();
        this.startNewRound();
      });

      this.dom.resetScoreBtn.addEventListener('click', () => {
        Sound.playClick();
        this.openConfirmModal({
          title: 'Reset Scoreboard?',
          text: 'This will reset Player X wins, Player O wins, and draw counts back to zero.',
          showCheckbox: true,
          okLabel: 'Reset Now',
          onConfirm: (alsoClearHistory) => {
            this.resetScores(alsoClearHistory);
          },
        });
      });

      // History shortcuts & filters
      this.dom.viewAllHistoryBtn.addEventListener('click', () => {
        Sound.playClick();
        this.switchView('history');
      });

      this.dom.filterPills.forEach((pill) => {
        pill.addEventListener('click', () => {
          Sound.playClick();
          this.historyFilter = pill.dataset.filter;
          this.dom.filterPills.forEach((p) => {
            const active = p === pill;
            p.classList.toggle('active', active);
            p.setAttribute('aria-selected', String(active));
          });
          this.renderHistoryFull();
        });
      });

      this.dom.clearHistoryBtn.addEventListener('click', () => {
        if (this.persisted.history.length === 0) {
          this.showToast('Match history is already empty.', 'info');
          return;
        }
        Sound.playClick();
        this.openConfirmModal({
          title: 'Clear Match History?',
          text: 'All recorded match snapshots will be permanently deleted. Your scoreboard counts will stay intact.',
          showCheckbox: false,
          okLabel: 'Clear History',
          onConfirm: () => {
            this.persisted.history = [];
            this.persist();
            this.renderHistory();
            this.renderStats();
            this.renderHomeMetrics();
            Sound.playReset();
            this.showToast('Match history cleared.', 'info');
          },
        });
      });

      // Game Over Modal
      this.dom.modalPlayAgainBtn.addEventListener('click', () => {
        Sound.playRestart();
        this.hideModal(this.dom.gameoverModal);
        this.startNewRound();
      });

      this.dom.modalReviewBoardBtn.addEventListener('click', () => {
        Sound.playClick();
        this.hideModal(this.dom.gameoverModal);
      });

      this.dom.gameoverModal.addEventListener('click', (e) => {
        if (e.target === this.dom.gameoverModal) {
          this.hideModal(this.dom.gameoverModal);
        }
      });

      // Confirm Modal
      this.dom.confirmCancelBtn.addEventListener('click', () => {
        Sound.playClick();
        this.hideModal(this.dom.confirmModal);
      });

      this.dom.confirmOkBtn.addEventListener('click', () => {
        const alsoClear = Boolean(this.dom.confirmClearHistory.checked);
        const fn = this.confirmAction;
        this.hideModal(this.dom.confirmModal);
        if (typeof fn === 'function') fn(alsoClear);
      });

      this.dom.confirmModal.addEventListener('click', (e) => {
        if (e.target === this.dom.confirmModal) {
          this.hideModal(this.dom.confirmModal);
        }
      });

      // Keyboard Shortcuts
      document.addEventListener('keydown', (e) => this.handleKeydown(e));

      // Resize canvas cleanup
      window.addEventListener('resize', () => this.resizeConfettiCanvas());
    },

    handleKeydown(e) {
      if (e.key === 'Escape') {
        if (!this.dom.audioModal.hidden) {
          this.hideModal(this.dom.audioModal);
          return;
        }
        if (!this.dom.confirmModal.hidden) {
          this.hideModal(this.dom.confirmModal);
          return;
        }
        if (!this.dom.gameoverModal.hidden) {
          this.hideModal(this.dom.gameoverModal);
          return;
        }
        if (this.dom.mobileDrawer.classList.contains('is-open')) {
          this.toggleMobileDrawer(false);
        }
        return;
      }

      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea') return;

      const lower = e.key.toLowerCase();
      if (lower === 'm') {
        this.dom.soundToggleBtn.click();
        return;
      }

      if (this.activeView !== 'play' || !this.dom.confirmModal.hidden) return;

      if (lower === 'r') {
        this.hideModal(this.dom.gameoverModal);
        this.startNewRound();
        return;
      }

      if (this.dom.gameoverModal.hidden && /^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        this.handleCellClick(idx);
      }
    },

    toggleMobileDrawer(open) {
      this.dom.mobileDrawer.classList.toggle('is-open', open);
      this.dom.mobileDrawer.setAttribute('aria-hidden', String(!open));
      this.dom.mobileMenuBtn.classList.toggle('is-open', open);
      this.dom.mobileMenuBtn.setAttribute('aria-expanded', String(open));
    },

    switchView(viewName) {
      if (!this.dom.views[viewName]) return;
      this.activeView = viewName;

      Object.entries(this.dom.views).forEach(([key, el]) => {
        el.classList.toggle('active', key === viewName);
      });

      this.dom.navLinks.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.view === viewName);
      });

      this.dom.mobileNavLinks.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.view === viewName);
      });

      if (viewName === 'stats') {
        this.renderStats();
        if (Sound.getStatus().trackId !== 'menu') {
          Sound.playTrack('menu', { fadeIn: 650, fadeOut: 420 });
        }
      } else if (viewName === 'history') {
        this.renderHistoryFull();
        if (Sound.getStatus().trackId !== 'menu') {
          Sound.playTrack('menu', { fadeIn: 650, fadeOut: 420 });
        }
      } else if (viewName === 'home') {
        this.renderHomeMetrics();
        if (Sound.getStatus().trackId !== 'menu') {
          Sound.playTrack('menu', { fadeIn: 650, fadeOut: 420 });
        }
      } else if (viewName === 'play') {
        this.renderBoard();
        this.renderStatus();
        if (this.match.status === 'playing' && Sound.getStatus().trackId !== 'gameplay') {
          Sound.playTrack('gameplay', { fadeIn: 750, fadeOut: 450 });
        }
        this.maybeTriggerAiMove();
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    applyTheme(theme, save) {
      const safeTheme = theme === 'light' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', safeTheme);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', safeTheme === 'dark' ? '#060913' : '#f3f6fc');
      }
      this.persisted.preferences.theme = safeTheme;
      if (save) {
        this.persist();
        this.showToast(`Switched to ${safeTheme} theme`, 'info');
      }
    },

    saveAudioPreferences() {
      const audioPrefs = Sound.getPreferences();
      this.persisted.preferences.audio = audioPrefs;
      this.persisted.preferences.soundEnabled = !audioPrefs.muted;
      this.persist();
    },

    updateSoundButton() {
      const status = Sound.getStatus();
      this.dom.soundToggleBtn.classList.toggle('is-muted', status.muted);
      this.dom.soundToggleBtn.setAttribute('aria-pressed', String(!status.muted));
      this.dom.soundToggleBtn.title = status.muted ? 'Unmute Audio (M)' : 'Mute All Audio (M)';
    },

    syncAudioUI(status) {
      if (!this.dom.audioPanelBtn) return;

      // Global mute button
      this.updateSoundButton();

      // Navbar animated music pill
      this.dom.audioPanelBtn.classList.toggle('is-playing', status.isPlaying);
      this.dom.audioPanelBtn.classList.toggle('is-muted', status.muted);
      this.dom.audioPanelBtn.classList.toggle('needs-tap', Boolean(status.autoplayBlocked));
      this.dom.navEqBars.classList.toggle('is-active', status.isPlaying);
      this.dom.navTrackTitle.textContent = status.title;
      this.dom.navTrackStatus.textContent = status.isPlaying
        ? 'Playing'
        : status.muted
          ? 'Muted'
          : !status.musicEnabled
            ? 'Music Off'
            : status.autoplayBlocked
              ? 'Tap to play'
              : !status.unlocked
                ? 'Starting...'
                : 'Paused';

      // Body ambient mood reaction
      document.body.classList.toggle('audio-playing', status.isPlaying);
      document.body.setAttribute('data-audio-mood', status.mood);

      // Audio Studio Modal
      this.dom.audioModalGlow.setAttribute('data-mood', status.mood);
      this.dom.modalEqBars.classList.toggle('is-active', status.isPlaying);
      this.dom.npEyebrow.textContent = status.isPlaying ? 'NOW PLAYING' : status.muted ? 'MUTED' : !status.musicEnabled ? 'MUSIC OFF' : 'READY';
      this.dom.npTrackTitle.textContent = status.title;
      this.dom.npTrackStatus.textContent = status.statusLabel;
      this.dom.npPlayPauseBtn.classList.toggle('is-playing', status.isPlaying);

      this.dom.trackPreviewBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.previewTrack === status.trackId);
      });

      this.dom.audioMusicToggle.setAttribute('aria-checked', String(status.musicEnabled));
      this.dom.audioSfxToggle.setAttribute('aria-checked', String(status.sfxEnabled));

      const masterPct = Math.round(status.masterVolume * 100);
      const musicPct = Math.round(status.musicVolume * 100);
      const sfxPct = Math.round(status.sfxVolume * 100);

      this.dom.volMaster.value = String(masterPct);
      this.dom.volMaster.style.setProperty('--pct', `${masterPct}%`);
      this.dom.volMasterVal.textContent = `${masterPct}%`;

      this.dom.volMusic.value = String(musicPct);
      this.dom.volMusic.style.setProperty('--pct', `${musicPct}%`);
      this.dom.volMusicVal.textContent = `${musicPct}%`;

      this.dom.volSfx.value = String(sfxPct);
      this.dom.volSfx.style.setProperty('--pct', `${sfxPct}%`);
      this.dom.volSfxVal.textContent = `${sfxPct}%`;

      this.dom.audioMuteAllBtn.textContent = status.muted ? 'Unmute All' : 'Mute All';
    },

    persist() {
      Storage.save(this.persisted);
    },

    setMode(mode, forceReset = false) {
      const safeMode = mode === 'ai' ? 'ai' : 'pvp';
      const changed = this.persisted.preferences.mode !== safeMode || forceReset;
      this.persisted.preferences.mode = safeMode;
      this.persist();
      this.syncSetupControls();
      if (changed) {
        this.startNewRound(true);
      }
    },

    setPlayerSymbol(symbol) {
      const safeSym = symbol === 'O' ? 'O' : 'X';
      this.persisted.preferences.playerSymbol = safeSym;
      this.persist();
      this.syncSetupControls();
      this.startNewRound(true);
    },

    setDifficulty(diff) {
      const valid = ['easy', 'medium', 'impossible'].includes(diff) ? diff : 'impossible';
      this.persisted.preferences.difficulty = valid;
      this.persist();
      this.syncSetupControls();
      this.startNewRound(true);
    },

    syncSetupControls() {
      const { mode, playerSymbol, difficulty } = this.persisted.preferences;
      this.dom.modeBtns.forEach((btn) => {
        const active = btn.dataset.mode === mode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-checked', String(active));
      });

      this.dom.aiSettings.hidden = mode !== 'ai';
      this.dom.arenaModePill.textContent = mode === 'ai' ? `AI • ${this.capitalize(difficulty)}` : 'PvP';

      this.dom.symbolBtns.forEach((btn) => {
        const active = btn.dataset.symbol === playerSymbol;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-checked', String(active));
      });

      this.dom.diffBtns.forEach((btn) => {
        const active = btn.dataset.difficulty === difficulty;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-checked', String(active));
      });

      this.dom.difficultyHint.textContent = DIFFICULTY_HINTS[difficulty] || DIFFICULTY_HINTS.impossible;

      if (mode === 'ai') {
        this.dom.scoreRoleX.textContent = playerSymbol === 'X' ? 'You (X)' : 'AI (X)';
        this.dom.scoreRoleO.textContent = playerSymbol === 'O' ? 'You (O)' : 'AI (O)';
      } else {
        this.dom.scoreRoleX.textContent = 'Player X';
        this.dom.scoreRoleO.textContent = 'Player O';
      }
    },

    clearTimers() {
      if (this.aiTimer) {
        clearTimeout(this.aiTimer);
        this.aiTimer = null;
      }
      if (this.modalTimer) {
        clearTimeout(this.modalTimer);
        this.modalTimer = null;
      }
    },

    startNewRound(silent = false) {
      this.clearTimers();
      this.hideModal(this.dom.gameoverModal);
      const { mode, playerSymbol, difficulty } = this.persisted.preferences;
      this.match = Game.createMatchState(mode, playerSymbol, difficulty);
      this.dom.boardResultBar.hidden = true;
      this.dom.aiThinkingPill.hidden = true;
      this.resetWinLine();
      this.resetBoardCells();
      this.renderStatus();
      this.renderScoreboard();

      if (!silent) {
        Sound.playTrack('gameplay', { fadeIn: 700, fadeOut: 450 });
      }

      if (!silent && this.match.mode === 'ai' && Game.isAiTurn(this.match)) {
        this.maybeTriggerAiMove();
      } else if (silent && this.activeView === 'play' && Game.isAiTurn(this.match)) {
        this.maybeTriggerAiMove();
      }
    },

    resetBoardCells() {
      const cells = this.dom.gameBoard.querySelectorAll('.cell');
      cells.forEach((cell, i) => {
        const row = Math.floor(i / 3) + 1;
        const col = (i % 3) + 1;
        cell.className = 'cell';
        cell.disabled = false;
        cell.setAttribute('aria-label', `Row ${row}, Column ${col}, empty`);
        cell.innerHTML = `<span class="cell-key" aria-hidden="true">${i + 1}</span><span class="cell-ghost" aria-hidden="true"></span>`;
      });
      this.updateHoverGhosts();
    },

    resetWinLine() {
      const line = this.dom.winLineEl;
      line.classList.remove('is-visible');
      line.removeAttribute('stroke');
      line.style.strokeDasharray = '';
      line.style.strokeDashoffset = '';
    },

    handleCellClick(index) {
      if (this.match.isAiThinking) return;

      if (this.match.status !== 'playing') {
        Sound.playInvalid();
        return;
      }

      if (Game.isAiTurn(this.match)) return;

      if (this.match.board[index] !== null) {
        Sound.playInvalid();
        const cell = this.dom.gameBoard.querySelector(`[data-index="${index}"]`);
        if (cell) {
          cell.classList.remove('shake');
          void cell.offsetWidth;
          cell.classList.add('shake');
        }
        return;
      }

      this.executeMove(index);
    },

    executeMove(index) {
      const result = Game.applyMove(this.match, index);
      if (!result.valid) return;

      Sound.playMove(result.symbol);
      this.renderSingleCell(index, result.symbol);

      if (result.outcome.status !== 'playing') {
        this.handleMatchComplete(result.outcome);
        return;
      }

      this.updateHoverGhosts();
      this.renderStatus();
      this.renderScoreboard();

      if (Game.isAiTurn(this.match)) {
        this.maybeTriggerAiMove();
      }
    },

    maybeTriggerAiMove() {
      if (!Game.isAiTurn(this.match) || this.match.isAiThinking) return;

      this.match.isAiThinking = true;
      this.dom.aiThinkingPill.hidden = false;
      this.renderStatus();
      this.setBoardInteractionDisabled(true);

      const aiSymbol = Game.getAiSymbol(this.match);
      const difficulty = this.match.difficulty;
      const delay = difficulty === 'easy' ? 280 : difficulty === 'medium' ? 360 : 440;

      this.aiTimer = setTimeout(() => {
        this.aiTimer = null;
        if (!this.match || this.match.status !== 'playing') return;

        const moveIdx = AI.getBestMove(this.match.board, aiSymbol, difficulty);
        this.match.isAiThinking = false;
        this.dom.aiThinkingPill.hidden = true;
        this.setBoardInteractionDisabled(false);

        if (moveIdx !== -1) {
          this.executeMove(moveIdx);
        }
      }, delay);
    },

    setBoardInteractionDisabled(disabled) {
      const cells = this.dom.gameBoard.querySelectorAll('.cell');
      cells.forEach((cell) => {
        if (!cell.classList.contains('occupied')) {
          cell.disabled = disabled;
        }
      });
    },

    renderSingleCell(index, symbol) {
      const cell = this.dom.gameBoard.querySelector(`[data-index="${index}"]`);
      if (!cell) return;
      const row = Math.floor(index / 3) + 1;
      const col = (index % 3) + 1;

      cell.classList.add('occupied', symbol === 'X' ? 'is-x' : 'is-o');
      cell.setAttribute('aria-label', `Row ${row}, Column ${col}, occupied by ${symbol}`);
      cell.innerHTML = symbol === 'X' ? SVG_X_MARK : SVG_O_MARK;
    },

    updateHoverGhosts() {
      const showGhost = this.match.status === 'playing' && !this.match.isAiThinking && !Game.isAiTurn(this.match);
      const ghostMarkup = this.match.currentTurn === 'X' ? GHOST_X : GHOST_O;
      const cells = this.dom.gameBoard.querySelectorAll('.cell');
      cells.forEach((cell) => {
        if (!cell.classList.contains('occupied')) {
          const ghost = cell.querySelector('.cell-ghost');
          if (ghost) {
            ghost.innerHTML = showGhost ? ghostMarkup : '';
          }
        }
      });
    },

    renderBoard() {
      const cells = this.dom.gameBoard.querySelectorAll('.cell');
      cells.forEach((cell, i) => {
        const val = this.match.board[i];
        const row = Math.floor(i / 3) + 1;
        const col = (i % 3) + 1;

        cell.className = 'cell';
        if (val) {
          cell.classList.add('occupied', val === 'X' ? 'is-x' : 'is-o');
          cell.disabled = false;
          cell.setAttribute('aria-label', `Row ${row}, Column ${col}, occupied by ${val}`);
          cell.innerHTML = val === 'X' ? SVG_X_MARK : SVG_O_MARK;
          if (this.match.winLine && this.match.winLine.includes(i)) {
            cell.classList.add('is-win');
          } else if (this.match.status === 'draw') {
            cell.classList.add('is-draw-cell');
          }
        } else {
          cell.disabled = this.match.isAiThinking || this.match.status !== 'playing';
          cell.setAttribute('aria-label', `Row ${row}, Column ${col}, empty`);
          cell.innerHTML = `<span class="cell-key" aria-hidden="true">${i + 1}</span><span class="cell-ghost" aria-hidden="true"></span>`;
        }
      });

      this.updateHoverGhosts();
      if (this.match.status === 'win' && this.match.coords) {
        this.drawWinLine(this.match.coords, this.match.winner);
      } else {
        this.resetWinLine();
      }
    },

    drawWinLine(coords, winner) {
      const [x1, y1, x2, y2] = coords;
      const line = this.dom.winLineEl;
      const length = Math.hypot(x2 - x1, y2 - y1);

      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(x2));
      line.setAttribute('y2', String(y2));
      line.setAttribute('stroke', winner === 'X' ? 'url(#winLineGradX)' : 'url(#winLineGradO)');

      line.style.transition = 'none';
      line.style.strokeDasharray = String(length);
      line.style.strokeDashoffset = String(length);
      line.classList.add('is-visible');

      void line.getBoundingClientRect();
      line.style.transition = 'stroke-dashoffset 0.48s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease';
      line.style.strokeDashoffset = '0';
    },

    handleMatchComplete(outcome) {
      this.dom.aiThinkingPill.hidden = true;
      this.match.isAiThinking = false;

      // Update scores
      if (outcome.winner === 'X') {
        this.persisted.scores.X += 1;
        this.bumpElement(this.dom.scoreXVal);
      } else if (outcome.winner === 'O') {
        this.persisted.scores.O += 1;
        this.bumpElement(this.dom.scoreOVal);
      } else {
        this.persisted.scores.draw += 1;
        this.bumpElement(this.dom.scoreDrawVal);
      }

      // Update win streak
      if (outcome.winner === 'draw') {
        this.persisted.streaks.currentSymbol = null;
        this.persisted.streaks.currentCount = 0;
      } else if (this.persisted.streaks.currentSymbol === outcome.winner) {
        this.persisted.streaks.currentCount += 1;
      } else {
        this.persisted.streaks.currentSymbol = outcome.winner;
        this.persisted.streaks.currentCount = 1;
      }
      if (this.persisted.streaks.currentCount > this.persisted.streaks.bestCount) {
        this.persisted.streaks.bestCount = this.persisted.streaks.currentCount;
      }

      // Record match history
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        winner: outcome.winner,
        mode: this.match.mode,
        difficulty: this.match.mode === 'ai' ? this.match.difficulty : null,
        playerSymbol: this.match.playerSymbol,
        moves: this.match.moves,
        winLine: outcome.winLine,
        board: this.match.board.slice(),
        timestamp: Date.now(),
      };
      this.persisted.history.unshift(entry);
      if (this.persisted.history.length > Storage.maxHistory) {
        this.persisted.history = this.persisted.history.slice(0, Storage.maxHistory);
      }

      this.roundNumber += 1;
      this.persist();

      // Visual highlights on board
      const cells = this.dom.gameBoard.querySelectorAll('.cell');
      cells.forEach((cell, i) => {
        if (!cell.classList.contains('occupied')) {
          cell.disabled = true;
        }
        if (outcome.winLine && outcome.winLine.includes(i)) {
          cell.classList.add('is-win');
        } else if (outcome.status === 'draw') {
          cell.classList.add('is-draw-cell');
        }
      });

      if (outcome.status === 'win' && outcome.coords) {
        this.drawWinLine(outcome.coords, outcome.winner);
      }

      this.updateHoverGhosts();
      this.renderStatus();
      this.renderScoreboard();
      this.renderHistory();
      this.renderHomeMetrics();

      // Determine sound & celebration
      const isAiLoss =
        this.match.mode === 'ai' &&
        outcome.status === 'win' &&
        outcome.winner !== this.match.playerSymbol;

      if (outcome.status === 'draw') {
        Sound.playTrack('draw', { fadeIn: 120, fadeOut: 380, forceRestart: true });
      } else if (isAiLoss) {
        Sound.playLose();
        Sound.playTrack('defeat', { fadeIn: 850, fadeOut: 480, forceRestart: true });
      } else {
        Sound.playWin();
        Sound.playTrack('victory', { fadeIn: 450, fadeOut: 400, forceRestart: true });
        this.launchConfetti(outcome.winner);
      }

      // Show inline result bar + Game Over Modal after a crisp beat so winning line shines
      const summary = this.getOutcomeCopy(outcome);
      this.dom.boardResultText.textContent = summary.title;
      this.dom.boardResultBar.hidden = false;

      this.modalTimer = setTimeout(() => {
        this.openGameOverModal(outcome, summary);
      }, 620);
    },

    getOutcomeCopy(outcome) {
      if (outcome.status === 'draw') {
        return {
          title: "It's a Draw!",
          subtitle: 'Well-matched battle — the board ended in a stalemate.',
          badgeText: '=',
          badgeClass: 'is-draw',
          glowClass: 'draw-end',
        };
      }

      const isAi = this.match.mode === 'ai';
      const playerWon = outcome.winner === this.match.playerSymbol;

      let title;
      if (isAi) {
        title = playerWon ? 'Victory! You Win!' : 'AI Wins This Round';
      } else {
        title = `Player ${outcome.winner} Wins!`;
      }

      const subtitle = isAi && !playerWon
        ? `${this.capitalize(this.match.difficulty)} AI found a ${outcome.winType.toLowerCase()} win in ${this.match.moves} moves.`
        : `${outcome.winType} win sealed in ${this.match.moves} moves.`;

      return {
        title,
        subtitle,
        badgeText: outcome.winner,
        badgeClass: outcome.winner === 'O' ? 'is-o' : '',
        glowClass: outcome.winner === 'O' ? 'o-win' : '',
      };
    },

    openGameOverModal(outcome, summary) {
      this.dom.gameoverSymbol.textContent = summary.badgeText;
      this.dom.gameoverBadge.className = `gameover-badge ${summary.badgeClass}`;
      this.dom.gameoverGlow.className = `modal-glow ${summary.glowClass}`;
      this.dom.gameoverTitle.textContent = summary.title;
      this.dom.gameoverSubtitle.textContent = summary.subtitle;

      this.dom.goScoreX.textContent = String(this.persisted.scores.X);
      this.dom.goScoreDraw.textContent = String(this.persisted.scores.draw);
      this.dom.goScoreO.textContent = String(this.persisted.scores.O);

      this.dom.gameoverModal.hidden = false;
      this.dom.modalPlayAgainBtn.focus();
    },

    openConfirmModal({ title, text, showCheckbox, okLabel, onConfirm }) {
      this.dom.confirmTitle.textContent = title;
      this.dom.confirmText.textContent = text;
      this.dom.confirmExtraWrap.hidden = !showCheckbox;
      this.dom.confirmClearHistory.checked = true;
      this.dom.confirmOkBtn.textContent = okLabel || 'Confirm';
      this.confirmAction = onConfirm;
      this.dom.confirmModal.hidden = false;
      this.dom.confirmCancelBtn.focus();
    },

    hideModal(el) {
      if (el) el.hidden = true;
    },

    resetScores(alsoClearHistory) {
      this.persisted.scores = { X: 0, O: 0, draw: 0 };
      this.persisted.streaks = { currentSymbol: null, currentCount: 0, bestCount: 0 };
      if (alsoClearHistory) {
        this.persisted.history = [];
        this.roundNumber = 1;
      }
      this.persist();
      Sound.playReset();
      this.startNewRound(true);
      this.renderAll();
      this.showToast(alsoClearHistory ? 'Scores & history reset.' : 'Scoreboard reset to zero.', 'info');
    },

    renderAll() {
      this.renderHomeMetrics();
      this.renderStatus();
      this.renderScoreboard();
      this.renderHistory();
      this.renderStats();
    },

    renderHomeMetrics() {
      const a = Game.computeAnalytics(this.persisted);
      this.dom.heroTotalGames.textContent = String(a.totalGames);
      this.dom.heroWinRate.textContent = `${a.xPct}%`;
      this.dom.heroBestStreak.textContent = String(a.bestStreak);
    },

    renderStatus() {
      const m = this.match;
      const modeLabel = m.mode === 'ai' ? `vs ${this.capitalize(m.difficulty)} AI` : 'Player vs Player';
      this.dom.roundChip.textContent = `Move ${m.moves}/9`;

      if (m.status === 'win') {
        const isAi = m.mode === 'ai';
        const winText = isAi
          ? m.winner === m.playerSymbol
            ? 'You Won!'
            : 'Computer Wins'
          : `Player ${m.winner} Wins!`;
        this.dom.statusMark.textContent = m.winner;
        this.dom.statusMark.className = `status-mark ${m.winner === 'X' ? 'is-x' : 'is-o'}`;
        this.dom.statusMain.textContent = winText;
        this.dom.statusSub.textContent = `${m.winType} victory • ${modeLabel}`;
      } else if (m.status === 'draw') {
        this.dom.statusMark.textContent = '=';
        this.dom.statusMark.className = 'status-mark is-draw';
        this.dom.statusMain.textContent = 'Match Drawn';
        this.dom.statusSub.textContent = `No winner this round • ${modeLabel}`;
      } else if (m.isAiThinking) {
        this.dom.statusMark.textContent = m.currentTurn;
        this.dom.statusMark.className = `status-mark ${m.currentTurn === 'X' ? 'is-x' : 'is-o'}`;
        this.dom.statusMain.textContent = 'Computer is thinking...';
        this.dom.statusSub.textContent = `Analyzing best move • ${modeLabel}`;
      } else {
        const isYourTurn = m.mode === 'ai' && m.currentTurn === m.playerSymbol;
        const turnText =
          m.mode === 'ai'
            ? isYourTurn
              ? `Your Turn (${m.currentTurn})`
              : `AI's Turn (${m.currentTurn})`
            : `Player ${m.currentTurn}'s Turn`;
        this.dom.statusMark.textContent = m.currentTurn;
        this.dom.statusMark.className = `status-mark ${m.currentTurn === 'X' ? 'is-x' : 'is-o'}`;
        this.dom.statusMain.textContent = turnText;
        this.dom.statusSub.textContent = `Round ${this.roundNumber} • ${modeLabel}`;
      }

      const streak = this.persisted.streaks.currentCount;
      if (streak >= 2) {
        this.dom.streakChip.hidden = false;
        this.dom.streakChipText.textContent = `${this.persisted.streaks.currentSymbol} ×${streak}`;
      } else {
        this.dom.streakChip.hidden = true;
      }
    },

    renderScoreboard() {
      const a = Game.computeAnalytics(this.persisted);
      this.dom.scoreXVal.textContent = String(a.xWins);
      this.dom.scoreOVal.textContent = String(a.oWins);
      this.dom.scoreDrawVal.textContent = String(a.draws);

      this.dom.scoreXPct.textContent = `${a.xPct}% wins`;
      this.dom.scoreOPct.textContent = `${a.oPct}% wins`;
      this.dom.scoreDrawPct.textContent = `${a.drawPct}% tied`;

      const playing = this.match.status === 'playing';
      this.dom.scoreCardX.classList.toggle('active-turn', playing && this.match.currentTurn === 'X');
      this.dom.scoreCardO.classList.toggle('active-turn', playing && this.match.currentTurn === 'O');

      this.dom.distTotal.textContent = `${a.totalGames} ${a.totalGames === 1 ? 'game' : 'games'}`;
      if (a.totalGames === 0) {
        this.dom.distSegX.style.width = '33.3%';
        this.dom.distSegD.style.width = '33.4%';
        this.dom.distSegO.style.width = '33.3%';
      } else {
        const xW = (a.xWins / a.totalGames) * 100;
        const dW = (a.draws / a.totalGames) * 100;
        const oW = (a.oWins / a.totalGames) * 100;
        this.dom.distSegX.style.width = `${xW}%`;
        this.dom.distSegD.style.width = `${dW}%`;
        this.dom.distSegO.style.width = `${oW}%`;
      }
    },

    renderHistory() {
      this.renderRecentHistory();
      this.renderHistoryFull();
    },

    renderRecentHistory() {
      const list = this.dom.recentHistoryList;
      const items = this.persisted.history.slice(0, 5);
      if (items.length === 0) {
        list.innerHTML = `<div class="empty-state">No matches yet. Play a round to start tracking history.</div>`;
        return;
      }

      list.innerHTML = items
        .map((m) => {
          const outcomeCls = m.winner === 'draw' ? 'draw' : m.winner.toLowerCase();
          const badge = m.winner === 'draw' ? '=' : m.winner;
          const title = this.formatHistoryTitle(m);
          const modeTxt = m.mode === 'ai' ? `AI (${this.capitalize(m.difficulty || 'impossible')})` : 'PvP';
          return `
            <div class="recent-item">
              <div class="recent-item-left">
                <span class="outcome-dot ${outcomeCls}">${badge}</span>
                <div class="recent-info">
                  <span class="recent-title">${this.escapeHtml(title)}</span>
                  <span class="recent-meta">${this.escapeHtml(modeTxt)} • ${this.formatTimeAgo(m.timestamp)}</span>
                </div>
              </div>
              <span class="recent-moves">${m.moves}m</span>
            </div>`;
        })
        .join('');
    },

    renderHistoryFull() {
      const container = this.dom.historyFullList;
      const filtered = this.persisted.history.filter((m) => {
        if (this.historyFilter === 'pvp') return m.mode === 'pvp';
        if (this.historyFilter === 'ai') return m.mode === 'ai';
        if (this.historyFilter === 'draw') return m.winner === 'draw';
        return true;
      });

      this.dom.historyCountLabel.textContent = `${filtered.length} ${filtered.length === 1 ? 'match' : 'matches'}`;

      if (filtered.length === 0) {
        container.innerHTML = `
          <div class="empty-state empty-state-lg glass-card">
            <div class="empty-state-icon">
              <svg class="icon" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>
            </div>
            <strong>No matching games found</strong>
            <span>Complete a match to see its final board snapshot and details here.</span>
          </div>`;
        return;
      }

      container.innerHTML = filtered
        .map((m) => {
          const outcomeCls = m.winner === 'draw' ? 'draw' : m.winner.toLowerCase();
          const title = this.formatHistoryTitle(m);
          const modeLabel = m.mode === 'ai' ? `vs ${this.capitalize(m.difficulty || 'impossible')} AI (You: ${m.playerSymbol})` : 'Player vs Player';
          const miniCells = m.board
            .map((cell, idx) => {
              const cls = cell ? cell.toLowerCase() : '';
              const winCls = m.winLine && m.winLine.includes(idx) ? 'win' : '';
              return `<span class="mini-cell ${cls} ${winCls}">${cell || ''}</span>`;
            })
            .join('');

          return `
            <article class="history-card glass-card">
              <div class="mini-board" aria-hidden="true">${miniCells}</div>
              <div class="history-card-body">
                <div class="history-card-top">
                  <span class="history-result-tag ${outcomeCls}">${this.escapeHtml(title)}</span>
                  <button type="button" class="history-del-btn" data-delete-id="${this.escapeHtml(m.id)}" aria-label="Delete match record" title="Delete match">
                    ${TRASH_ICON}
                  </button>
                </div>
                <div class="history-card-meta">${this.escapeHtml(modeLabel)}</div>
                <div class="history-card-meta">${m.moves} moves</div>
                <div class="history-card-time">${this.escapeHtml(this.formatDateTime(m.timestamp))}</div>
              </div>
            </article>`;
        })
        .join('');

      container.querySelectorAll('[data-delete-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          Sound.playClick();
          const id = btn.dataset.deleteId;
          this.persisted.history = this.persisted.history.filter((entry) => entry.id !== id);
          this.persist();
          this.renderHistory();
          this.renderStats();
          this.showToast('Match removed from history.', 'info');
        });
      });
    },

    renderStats() {
      const a = Game.computeAnalytics(this.persisted);
      this.dom.statTotalMatches.textContent = String(a.totalGames);
      this.dom.statAvgMoves.textContent = `Avg ${a.avgMoves} moves/game`;
      this.dom.statXWins.textContent = String(a.xWins);
      this.dom.statXRate.textContent = `${a.xPct}% win rate`;
      this.dom.statOWins.textContent = String(a.oWins);
      this.dom.statORate.textContent = `${a.oPct}% win rate`;
      this.dom.statBestStreak.textContent = String(a.bestStreak);
      this.dom.statCurrentStreak.textContent =
        a.currentStreak > 0 && a.currentStreakSymbol
          ? `Current: ${a.currentStreakSymbol} ×${a.currentStreak}`
          : 'Current: 0';

      // SVG Donut Chart
      const radius = 68;
      const circumference = 2 * Math.PI * radius;
      this.dom.donutTotal.textContent = String(a.totalGames);
      this.dom.legendX.textContent = `${a.xWins} (${a.xPct}%)`;
      this.dom.legendD.textContent = `${a.draws} (${a.drawPct}%)`;
      this.dom.legendO.textContent = `${a.oWins} (${a.oPct}%)`;

      const setArc = (el, fraction, offsetFraction) => {
        el.style.strokeDasharray = `${fraction * circumference} ${circumference}`;
        el.style.strokeDashoffset = `${-offsetFraction * circumference}`;
      };

      if (a.totalGames === 0) {
        setArc(this.dom.donutSegX, 0, 0);
        setArc(this.dom.donutSegD, 0, 0);
        setArc(this.dom.donutSegO, 0, 0);
      } else {
        const fx = a.xWins / a.totalGames;
        const fd = a.draws / a.totalGames;
        const fo = a.oWins / a.totalGames;
        setArc(this.dom.donutSegX, fx, 0);
        setArc(this.dom.donutSegD, fd, fx);
        setArc(this.dom.donutSegO, fo, fx + fd);
      }

      // AI Difficulty Breakdown
      const diffs = ['easy', 'medium', 'impossible'];
      this.dom.difficultyStatsList.innerHTML = diffs
        .map((key) => {
          const d = a.byDifficulty[key];
          const winRate = d.total > 0 ? Math.round((d.wins / d.total) * 100) : 0;
          const barClass = key === 'easy' ? 'bar-emerald' : key === 'medium' ? '' : 'bar-purple';
          return `
            <div class="diff-stat-row">
              <div class="diff-stat-top">
                <strong>${d.label}</strong>
                <span class="diff-stat-meta">${d.total} games • ${winRate}% win rate</span>
              </div>
              <div class="mini-progress"><span class="${barClass}" style="width:${winRate}%"></span></div>
              <div class="diff-stat-meta" style="margin-top:6px;">W: ${d.wins} • L: ${d.losses} • D: ${d.draw}</div>
            </div>`;
        })
        .join('');

      // Mode split
      const totalRecorded = a.pvp.total + a.ai.total;
      const pvpShare = totalRecorded > 0 ? Math.round((a.pvp.total / totalRecorded) * 100) : 0;
      const aiShare = totalRecorded > 0 ? Math.round((a.ai.total / totalRecorded) * 100) : 0;

      this.dom.statPvpTotal.textContent = `${a.pvp.total} games`;
      this.dom.statPvpBar.style.width = `${pvpShare}%`;
      this.dom.statPvpMeta.textContent = `X: ${a.pvp.X} • O: ${a.pvp.O} • Draws: ${a.pvp.draw}`;

      this.dom.statAiTotal.textContent = `${a.ai.total} games`;
      this.dom.statAiBar.style.width = `${aiShare}%`;
      this.dom.statAiMeta.textContent = `Wins: ${a.ai.wins} • Losses: ${a.ai.losses} • Draws: ${a.ai.draw}`;
    },

    formatHistoryTitle(m) {
      if (m.winner === 'draw') return 'Draw Match';
      if (m.mode === 'ai') {
        return m.winner === m.playerSymbol ? 'You Won' : 'AI Won';
      }
      return `Player ${m.winner} Won`;
    },

    formatTimeAgo(ts) {
      const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
      if (diffSec < 60) return 'Just now';
      const min = Math.floor(diffSec / 60);
      if (min < 60) return `${min}m ago`;
      const hr = Math.floor(min / 60);
      if (hr < 24) return `${hr}h ago`;
      const days = Math.floor(hr / 24);
      return `${days}d ago`;
    },

    formatDateTime(ts) {
      try {
        return new Date(ts).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      } catch (err) {
        return '';
      }
    },

    capitalize(str) {
      return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
    },

    escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    bumpElement(el) {
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
    },

    showToast(message, type = 'success') {
      const toast = document.createElement('div');
      toast.className = `toast toast-${type}`;
      toast.innerHTML = `<span class="toast-dot" aria-hidden="true"></span><span>${this.escapeHtml(message)}</span>`;
      this.dom.toastContainer.appendChild(toast);

      setTimeout(() => {
        toast.classList.add('is-leaving');
        setTimeout(() => toast.remove(), 260);
      }, 2500);
    },

    // Lightweight Canvas Confetti Celebration
    resizeConfettiCanvas() {
      const canvas = this.dom.confettiCanvas;
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    },

    launchConfetti(winnerSymbol) {
      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduceMotion) return;

      const canvas = this.dom.confettiCanvas;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      this.resizeConfettiCanvas();
      const colors =
        winnerSymbol === 'O'
          ? ['#a855f7', '#c084fc', '#6366f1', '#e879f9', '#f8fafc']
          : ['#38bdf8', '#3b82f6', '#6366f1', '#22d3ee', '#f8fafc'];

      const count = 85;
      this.confettiParticles = Array.from({ length: count }, () => ({
        x: canvas.width * 0.5 + (Math.random() - 0.5) * 180,
        y: canvas.height * 0.42,
        vx: (Math.random() - 0.5) * 12,
        vy: Math.random() * -11 - 4,
        size: Math.random() * 6 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.2,
        alpha: 1,
        gravity: 0.28 + Math.random() * 0.08,
      }));

      if (this.confettiRaf) cancelAnimationFrame(this.confettiRaf);

      const tick = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let alive = 0;

        for (let i = 0; i < this.confettiParticles.length; i += 1) {
          const p = this.confettiParticles[i];
          p.vy += p.gravity;
          p.x += p.vx;
          p.y += p.vy;
          p.rotation += p.vr;
          p.alpha -= 0.011;

          if (p.alpha > 0 && p.y < canvas.height + 24) {
            alive += 1;
            ctx.save();
            ctx.globalAlpha = Math.max(0, p.alpha);
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.58);
            ctx.restore();
          }
        }

        if (alive > 0) {
          this.confettiRaf = requestAnimationFrame(tick);
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          this.confettiRaf = null;
        }
      };

      this.confettiRaf = requestAnimationFrame(tick);
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => App.init());
  } else {
    App.init();
  }

  root.TicTacPro.App = App;
})(window);
