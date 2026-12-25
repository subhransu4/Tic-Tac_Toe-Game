/**
 * TicTac Pro — AI Engine
 * Implements Easy, Medium, and Impossible (Unbeatable Minimax with alpha-beta pruning).
 */
(function (root) {
  'use strict';

  const WIN_PATTERNS = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];

  function getAvailableMoves(board) {
    const moves = [];
    for (let i = 0; i < board.length; i += 1) {
      if (board[i] === null) moves.push(i);
    }
    return moves;
  }

  function evaluateWinner(board) {
    for (let i = 0; i < WIN_PATTERNS.length; i += 1) {
      const [a, b, c] = WIN_PATTERNS[i];
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return board[a];
      }
    }
    return null;
  }

  function findImmediateWinningMove(board, symbol) {
    const available = getAvailableMoves(board);
    for (let i = 0; i < available.length; i += 1) {
      const idx = available[i];
      board[idx] = symbol;
      const won = evaluateWinner(board) === symbol;
      board[idx] = null;
      if (won) return idx;
    }
    return -1;
  }

  /**
   * Minimax with alpha-beta pruning and depth-weighted scores so the AI
   * prefers faster wins and delays unavoidable losses as long as possible.
   */
  function minimax(board, depth, isMaximizing, aiSymbol, humanSymbol, alpha, beta) {
    const winner = evaluateWinner(board);
    if (winner === aiSymbol) return 10 - depth;
    if (winner === humanSymbol) return depth - 10;

    const available = getAvailableMoves(board);
    if (available.length === 0) return 0;

    if (isMaximizing) {
      let bestScore = -Infinity;
      for (let i = 0; i < available.length; i += 1) {
        const idx = available[i];
        board[idx] = aiSymbol;
        const score = minimax(board, depth + 1, false, aiSymbol, humanSymbol, alpha, beta);
        board[idx] = null;
        if (score > bestScore) bestScore = score;
        if (score > alpha) alpha = score;
        if (beta <= alpha) break;
      }
      return bestScore;
    }

    let bestScore = Infinity;
    for (let i = 0; i < available.length; i += 1) {
      const idx = available[i];
      board[idx] = humanSymbol;
      const score = minimax(board, depth + 1, true, aiSymbol, humanSymbol, alpha, beta);
      board[idx] = null;
      if (score < bestScore) bestScore = score;
      if (score < beta) beta = score;
      if (beta <= alpha) break;
    }
    return bestScore;
  }

  function getRandomMove(available) {
    return available[Math.floor(Math.random() * available.length)];
  }

  function getBestMove(board, aiSymbol, difficulty) {
    const copy = board.slice();
    const humanSymbol = aiSymbol === 'X' ? 'O' : 'X';
    const available = getAvailableMoves(copy);

    if (available.length === 0) return -1;

    // Easy: mostly random, occasionally takes an obvious winning move (20%)
    if (difficulty === 'easy') {
      if (Math.random() < 0.2) {
        const winMove = findImmediateWinningMove(copy, aiSymbol);
        if (winMove !== -1) return winMove;
      }
      return getRandomMove(available);
    }

    // Medium: always takes winning move or blocks opponent, otherwise mixes optimal & casual moves
    if (difficulty === 'medium') {
      const winMove = findImmediateWinningMove(copy, aiSymbol);
      if (winMove !== -1) return winMove;

      const blockMove = findImmediateWinningMove(copy, humanSymbol);
      if (blockMove !== -1) return blockMove;

      if (Math.random() < 0.45) {
        if (copy[4] === null && Math.random() < 0.65) return 4;
        return getRandomMove(available);
      }
      // Fall through to optimal Minimax move 55% of the time
    }

    // Impossible (and Medium optimal branch): full Minimax search
    // Fast opening optimization: pick center or a random corner when board is completely empty
    if (available.length === 9) {
      const openings = [0, 2, 4, 6, 8];
      return openings[Math.floor(Math.random() * openings.length)];
    }

    let bestScore = -Infinity;
    let bestMoves = [];

    for (let i = 0; i < available.length; i += 1) {
      const idx = available[i];
      copy[idx] = aiSymbol;
      const score = minimax(copy, 0, false, aiSymbol, humanSymbol, -Infinity, Infinity);
      copy[idx] = null;

      if (score > bestScore) {
        bestScore = score;
        bestMoves = [idx];
      } else if (score === bestScore) {
        bestMoves.push(idx);
      }
    }

    // Pick randomly among equally optimal moves so games stay varied
    return getRandomMove(bestMoves);
  }

  root.TicTacPro = root.TicTacPro || {};
  root.TicTacPro.AI = {
    WIN_PATTERNS,
    getBestMove,
    evaluateWinner,
    getAvailableMoves,
  };
})(window);
