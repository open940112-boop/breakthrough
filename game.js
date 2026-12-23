(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Breakthrough = api;
})(globalThis, function () {
  'use strict';
  const SIZE = 8;
  const opponent = p => p === 'white' ? 'black' : 'white';
  const direction = p => p === 'white' ? -1 : 1;
  const inside = p => p && Number.isInteger(p.row) && Number.isInteger(p.col) && p.row >= 0 && p.row < SIZE && p.col >= 0 && p.col < SIZE;

  function createGame(first = 'white') {
    const board = Array.from({ length: SIZE }, (_, row) =>
      Array.from({ length: SIZE }, () => row < 2 ? 'black' : row > 5 ? 'white' : null));
    return { board, turn: first === 'black' ? 'black' : 'white', lastMove: null };
  }

  function validateMove(state, from, to) {
    const fail = reason => ({ valid: false, reason });
    if (!inside(from) || !inside(to)) return fail('位置超出棋盤。');
    if (getResult(state).status !== 'playing') return fail('遊戲已結束。');
    const piece = state.board[from.row][from.col];
    if (!piece) return fail('起點沒有棋子。');
    if (piece !== state.turn) return fail('現在不是這方的回合。');
    const dr = to.row - from.row, dc = to.col - from.col;
    if (dr !== direction(piece) || Math.abs(dc) > 1) return fail('每次只能向前直走或斜走一格。');
    const target = state.board[to.row][to.col];
    if (target === piece) return fail('不能走到己方棋子的位置。');
    if (target && dc === 0) return fail('直走不能吃子，請斜走。');
    return { valid: true, reason: '' };
  }

  function hasMove(state, player) {
    const dr = direction(player);
    for (let row = 0; row < SIZE; row++) for (let col = 0; col < SIZE; col++) {
      if (state.board[row][col] !== player) continue;
      for (let dc = -1; dc <= 1; dc++) {
        const to = { row: row + dr, col: col + dc };
        if (!inside(to)) continue;
        const target = state.board[to.row][to.col];
        if (!target || (dc !== 0 && target === opponent(player))) return true;
      }
    }
    return false;
  }

  function getResult(state) {
    const counts = { white: 0, black: 0 };
    let whiteGoal = false, blackGoal = false;
    state.board.forEach((line, row) => line.forEach(piece => {
      if (piece) counts[piece]++;
      if (piece === 'white' && row === 0) whiteGoal = true;
      if (piece === 'black' && row === SIZE - 1) blackGoal = true;
    }));
    const whiteWins = whiteGoal || counts.black === 0;
    const blackWins = blackGoal || counts.white === 0;
    if (whiteWins && blackWins) return { status: 'draw', winner: null, reason: '雙方同時達成勝利條件。' };
    if (whiteWins || blackWins) {
      const winner = whiteWins ? 'white' : 'black';
      return { status: 'win', winner, reason: (winner === 'white' ? whiteGoal : blackGoal) ? '抵達 All Pass 終點線。' : '吃光對方棋子。' };
    }
    if (!hasMove(state, state.turn)) return { status: 'win', winner: opponent(state.turn), reason: '對方無合法步可走。' };
    return { status: 'playing', winner: null, reason: '' };
  }

  function applyMove(state, from, to) {
    const check = validateMove(state, from, to);
    if (!check.valid) return { ...check, state };
    const board = state.board.map(row => row.slice());
    const captured = board[to.row][to.col];
    board[to.row][to.col] = board[from.row][from.col];
    board[from.row][from.col] = null;
    return { valid: true, reason: '', state: { board, turn: opponent(state.turn), lastMove: { from: { ...from }, to: { ...to }, captured } } };
  }
  function legalMoves(state) {
    if (getResult(state).status !== 'playing') return [];
    const moves = [];
    const dr = direction(state.turn);
    for (let row = 0; row < SIZE; row++) for (let col = 0; col < SIZE; col++) {
      if (state.board[row][col] !== state.turn) continue;
      for (let dc = -1; dc <= 1; dc++) {
        const from = { row, col }, to = { row: row + dr, col: col + dc };
        if (validateMove(state, from, to).valid) moves.push({ from, to });
      }
    }
    return moves;
  }
  return { SIZE, createGame, validateMove, applyMove, getResult, legalMoves };
});
