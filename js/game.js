/**
 * TicTac Pro — Core Game Engine
 * Pure game rules, turn tracking, win/draw detection, and analytics computation.
 */
(function (root) {
  'use strict';

  const WIN_LINES = [
    { cells: [0, 1, 2], label: 'Horizontal', coords: [28, 48, 272, 48] },
    { cells: [3, 4, 5], label: 'Horizontal', coords: [28, 150, 272, 150] },
    { cells: [6, 7, 8], label: 'Horizontal', coords: [28, 252, 272, 252] },
    { cells: [0, 3, 6], label: 'Vertical', coords: [48, 28, 48, 272] },
    { cells: [1, 4, 7], label: 'Vertical', coords: [150, 28, 150, 272] },
    { cells: [2, 5, 8], label: 'Vertical', coords: [252, 28, 252, 272] },
    { cells: [0, 4, 8], label: 'Diagonal', coords: [32, 32, 268, 268] },
    { cells: [2, 4, 6], label: 'Diagonal', coords: [268, 32, 32, 268] },
  ];

  function checkBoardStatus(board) {
    for (let i = 0; i < WIN_LINES.length; i += 1) {
      const line = WIN_LINES[i];
      const [a, b, c] = line.cells;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return {
          status: 'win',
          winner: board[a],
          winLine: line.cells.slice(),
          winType: line.label,
          coords: line.coords.slice(),
        };
      }
    }

    const isFull = board.every((cell) => cell !== null);
    if (isFull) {
      return {
        status: 'draw',
        winner: 'draw',
        winLine: null,
        winType: 'Draw',
        coords: null,
      };
    }

    return {
      status: 'playing',
      winner: null,
      winLine: null,
      winType: null,
      coords: null,
    };
  }

  function createMatchState(mode, playerSymbol, difficulty) {
    return {
      board: Array(9).fill(null),
      currentTurn: 'X', // X always opens the round
      mode: mode === 'ai' ? 'ai' : 'pvp',
      playerSymbol: playerSymbol === 'O' ? 'O' : 'X',
      difficulty: ['easy', 'medium', 'impossible'].includes(difficulty) ? difficulty : 'impossible',
      status: 'playing',
      winner: null,
      winLine: null,
      winType: null,
      coords: null,
      moves: 0,
      isAiThinking: false,
    };
  }

  function getAiSymbol(match) {
    return match.playerSymbol === 'X' ? 'O' : 'X';
  }

  function isAiTurn(match) {
    return match.mode === 'ai' && match.status === 'playing' && match.currentTurn === getAiSymbol(match);
  }

  function applyMove(match, index) {
    if (
      match.status !== 'playing' ||
      !Number.isInteger(index) ||
      index < 0 ||
      index > 8 ||
      match.board[index] !== null
    ) {
      return { valid: false, reason: 'occupied_or_finished' };
    }

    const placedSymbol = match.currentTurn;
    match.board[index] = placedSymbol;
    match.moves += 1;

    const outcome = checkBoardStatus(match.board);
    match.status = outcome.status;
    match.winner = outcome.winner;
    match.winLine = outcome.winLine;
    match.winType = outcome.winType;
    match.coords = outcome.coords;

    if (outcome.status === 'playing') {
      match.currentTurn = placedSymbol === 'X' ? 'O' : 'X';
    }

    return {
      valid: true,
      symbol: placedSymbol,
      index,
      outcome,
    };
  }

  function computeAnalytics(persisted) {
    const scores = persisted.scores;
    const history = persisted.history;
    const totalScoreGames = scores.X + scores.O + scores.draw;
    const xPct = totalScoreGames > 0 ? Math.round((scores.X / totalScoreGames) * 100) : 0;
    const oPct = totalScoreGames > 0 ? Math.round((scores.O / totalScoreGames) * 100) : 0;
    const drawPct = totalScoreGames > 0 ? Math.round((scores.draw / totalScoreGames) * 100) : 0;

    const avgMoves =
      history.length > 0
        ? (history.reduce((sum, item) => sum + (item.moves || 0), 0) / history.length).toFixed(1)
        : '0.0';

    const pvp = { total: 0, X: 0, O: 0, draw: 0 };
    const ai = { total: 0, wins: 0, losses: 0, draw: 0 };
    const byDifficulty = {
      easy: { label: 'Easy', total: 0, wins: 0, losses: 0, draw: 0 },
      medium: { label: 'Medium', total: 0, wins: 0, losses: 0, draw: 0 },
      impossible: { label: 'Impossible', total: 0, wins: 0, losses: 0, draw: 0 },
    };

    for (let i = 0; i < history.length; i += 1) {
      const m = history[i];
      if (m.mode === 'pvp') {
        pvp.total += 1;
        if (m.winner === 'X') pvp.X += 1;
        else if (m.winner === 'O') pvp.O += 1;
        else pvp.draw += 1;
      } else {
        ai.total += 1;
        const diffKey = byDifficulty[m.difficulty] ? m.difficulty : 'impossible';
        const diffBucket = byDifficulty[diffKey];
        diffBucket.total += 1;

        if (m.winner === 'draw') {
          ai.draw += 1;
          diffBucket.draw += 1;
        } else if (m.winner === m.playerSymbol) {
          ai.wins += 1;
          diffBucket.wins += 1;
        } else {
          ai.losses += 1;
          diffBucket.losses += 1;
        }
      }
    }

    return {
      totalGames: totalScoreGames,
      xWins: scores.X,
      oWins: scores.O,
      draws: scores.draw,
      xPct,
      oPct,
      drawPct,
      avgMoves,
      currentStreak: persisted.streaks.currentCount,
      currentStreakSymbol: persisted.streaks.currentSymbol,
      bestStreak: persisted.streaks.bestCount,
      pvp,
      ai,
      byDifficulty,
    };
  }

  root.TicTacPro = root.TicTacPro || {};
  root.TicTacPro.Game = {
    WIN_LINES,
    checkBoardStatus,
    createMatchState,
    getAiSymbol,
    isAiTurn,
    applyMove,
    computeAnalytics,
  };
})(window);
