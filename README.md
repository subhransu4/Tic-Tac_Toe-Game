# TicTac Pro

[![Live Demo](https://img.shields.io/badge/Live%20Demo-xoverse.vercel.app-6366f1?style=for-the-badge&logo=vercel&logoColor=white)](https://xoverse.vercel.app/)
[![GitHub Repo](https://img.shields.io/badge/GitHub-Tic--Tac__Toe--Game-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/subhransu4/Tic-Tac_Toe-Game)

A modern, premium Tic-Tac-Toe web application crafted with a sleek SaaS-dashboard aesthetic, glassmorphism UI, animated SVG gameplay, an unbeatable **Minimax AI** engine (with alpha-beta pruning), procedural Web Audio sound effects, detailed match analytics, and full `localStorage` persistence — built with **zero frameworks** and **zero build steps**.

### 🚀 Live Demo

Play it now at **[https://xoverse.vercel.app/](https://xoverse.vercel.app/)**

---

## Features

- **Premium Responsive UI**
  - Deep navy dark theme by default with subtle blue & purple ambient gradients and glassmorphism cards.
  - Built-in **Dark / Light theme toggle** persisted across sessions.
  - Animated SVG strokes for `X` and `O`, hover ghost previews, pulsing winning cells, animated SVG winning beam, and celebratory confetti bursts.
  - Brief smooth splash loader and responsive navigation bar with mobile drawer menu.
- **Two Complete Game Modes**
  - **Player vs Player (PvP):** Local pass-and-play duels with clear active-turn highlights.
  - **Player vs Computer (AI):** Choose to play as `X` or `O` with automatic symbol assignment and three difficulty tiers:
    - **Easy:** Relaxed random play with occasional winning moves.
    - **Medium:** Blocks immediate threats, grabs wins, and blends optimal and casual decisions.
    - **Impossible:** Unbeatable **Minimax algorithm** enhanced with alpha-beta pruning and depth-weighted scoring.
- **Persistent Scoreboard & Match History**
  - Tracks Player `X` wins, Player `O` wins, draws, current match status, and win streaks.
  - Automatically saves scores, preferences, streaks, and up to 60 match snapshots in `localStorage` (with graceful in-memory fallback if storage is unavailable).
  - Dedicated **Stats** view featuring an SVG outcome donut chart, AI difficulty breakdown, and PvP vs AI split.
  - Filterable **History** view with mini-board snapshots, win-line highlights, per-entry deletion, and clear-all confirmation.
- **Soundtrack Management & Audio Studio**
  - Original dark atmospheric electronic & psychedelic trap soundtrack stored in `assets/audio/` (`menu-bgm.mp3`, `gameplay-bgm.mp3`, `victory-bgm.mp3`, `defeat-bgm.mp3`, `draw-sfx.mp3`, `click-sfx.mp3`, `place-x.mp3`, `place-o.mp3`, `win-sfx.mp3`).
  - Reusable `AudioManager` with preloading, pooled SFX, sequential fade-out -> fade-in transitions (zero overlapping tracks), gameplay volume attenuation (`0.72×` menu level), visibility pause/resume, and mobile autoplay unlock.
  - Animated navbar equalizer pill & **Audio Studio** panel with separate **Master / Music / SFX** volume sliders, Music & SFX switches, soundtrack preview buttons (`Menu`, `Play`, `Victory`, `Defeat`, `Draw`), Mute All, and `localStorage` persistence.
  - Keyboard shortcuts: `1–9` to place marks, `R` for a new round, `M` to mute/unmute, and `Escape` to close modals.
  - Full ARIA roles/labels and `prefers-reduced-motion` support.
- **Zero-Dependency Local Run**
  - Works offline out of the box — simply open `index.html` in any modern browser.

---

## Technologies Used

- **HTML5** — Semantic structure and accessible landmarks
- **CSS3** — Custom properties (design tokens), glassmorphism, CSS Grid/Flexbox, keyframe animations, responsive breakpoints
- **Vanilla JavaScript (ES6+)** — Modular IIFE architecture (`storage.js`, `sound.js`, `ai.js`, `game.js`, `app.js`)
- **Web Audio API** — Synthesized SFX without external audio files
- **Inline SVG & HTML5 Canvas** — Crisp Lucide-style icons, animated game marks, winning line overlay, analytics donut chart, and confetti celebration
- **LocalStorage API** — Client-side persistence for scores, history, streaks, and preferences

---

## Screenshots

| Landing Screen (Dark) | Game Arena |
| :---: | :---: |
| ![Landing Screen](./docs/screenshot-home.png) | ![Game Arena](./docs/screenshot-arena.png) |

| Statistics Dashboard | Light Theme |
| :---: | :---: |
| ![Statistics Dashboard](./docs/screenshot-stats.png) | ![Light Theme](./docs/screenshot-light.png) |

---

## Project Structure

```text
TicTac-Pro/
├── index.html          # Main HTML5 shell, views, modals & inline SVG branding
├── assets/
│   └── audio/          # 9 original stereo MP3 soundtrack & SFX files
├── docs/               # README screenshots
├── css/
│   └── styles.css      # Theme tokens, glassmorphism UI, animations & responsive rules
├── js/
│   ├── storage.js      # Safe LocalStorage wrapper with validation & fallback
│   ├── sound.js        # Reusable AudioManager (preloading, fades, SFX pooling)
│   ├── ai.js           # Easy / Medium / Impossible (Minimax + alpha-beta) AI
│   ├── game.js         # Core game rules, win/draw detection & analytics engine
│   └── app.js          # UI controller, DOM rendering, events & confetti
├── .gitignore
└── README.md
```

---

## Getting Started / Installation

No package manager, bundler, or backend server is required.

1. **Clone the repository**
   ```bash
   git clone https://github.com/subhransu4/Tic-Tac_Toe-Game.git
   cd Tic-Tac_Toe-Game
   ```

2. **Open in your browser**
   - Double-click `index.html`, **or**
   - Serve it locally with any static server, e.g.:
     ```bash
     # Python 3
     python -m http.server 8080
     ```
     Then visit `http://localhost:8080`.

---

## How to Play

1. Click **Play Now** on the home screen (or pick **Player vs Player** / **Impossible AI** directly).
2. In **Game Setup**, select your mode:
   - **PvP:** Two players take turns on the same device.
   - **vs AI:** Pick whether you play as **X** (moves first) or **O** (AI moves first), and choose **Easy**, **Medium**, or **Impossible**.
3. Click any empty square (or press keys `1–9`) to place your mark.
4. Connect **3 marks in a row** horizontally, vertically, or diagonally to win. Filling all 9 cells with no winner results in a draw.
5. Use **New Game** (`R`) to start the next round while keeping scores, or **Reset Score** to clear counts (with confirmation).
6. Explore the **Stats** and **History** tabs in the navigation bar to review win rates, streaks, and past board snapshots.

---

## Future Improvements

- Custom player names & avatars for PvP mode
- Best-of-3 / Best-of-5 tournament series mode
- Optional 4×4 and 5×5 grid variants (connect-4 style)
- Online multiplayer using WebRTC / WebSockets
- Match move-by-move replay scrubber inside the History tab
- Export / import match history as JSON

---

## Author

**Subhransu**
- Live Demo: [xoverse.vercel.app](https://xoverse.vercel.app/)
- GitHub: [@subhransu4](https://github.com/subhransu4)
- Repository: [Tic-Tac_Toe-Game](https://github.com/subhransu4/Tic-Tac_Toe-Game)

---

## License

This project is open source and available under the [MIT License](https://opensource.org/licenses/MIT).
