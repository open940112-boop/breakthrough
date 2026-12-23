(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const names = { white: '白方', black: '黑方' };
  let loading, screen = 'home', mode = 'local', view = null, own = null, selected = null;
  let localGame, localPly = 0;
  const same = (a, b) => a && b && a.row === b.row && a.col === b.col;

  function loadRules() {
    if (window.Breakthrough) return Promise.resolve(window.Breakthrough);
    if (!loading) loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'game.js';
      script.onload = () => resolve(window.Breakthrough);
      script.onerror = () => { loading = null; script.remove(); reject(new Error('無法載入棋規。')); };
      document.head.append(script);
    });
    return loading;
  }
  function snapshot(game, extra = {}) {
    const rules = window.Breakthrough;
    return { game, result: rules.getResult(game), legal: rules.legalMoves(game), ply: 0, round: 1, ...extra };
  }
  function show(which) {
    screen = which;
    for (const id of ['home', 'lobby', 'offline', 'game']) $(id).hidden = id !== which;
    window.scrollTo(0, 0);
  }
  function notice(text) { $('hint').textContent = text; }
  function draw() {
    if (!view) return;
    const board = $('board'), game = view.game;
    const canPlay = view.result.status === 'playing' && (mode === 'local' || own === game.turn);
    board.replaceChildren();
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
      const pos = { row, col }, piece = game.board[row][col];
      const legal = selected && view.legal.some(m => same(m.from, selected) && same(m.to, pos));
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell' + ((row + col) % 2 ? ' dark' : '') + (same(selected, pos) ? ' selected' : '') + (legal ? ' legal' : '');
      cell.setAttribute('aria-label', String.fromCharCode(65 + col) + (8 - row) + '，' + (piece ? names[piece] + '考生' : '空格') + (legal ? '，可走' : ''));
      cell.setAttribute('aria-pressed', String(!!same(selected, pos)));
      if (piece) {
        const token = document.createElement('span');
        token.className = 'token ' + piece;
        token.innerHTML = '<svg aria-hidden="true"><use href="#student"/></svg>';
        cell.append(token);
      }
      cell.addEventListener('click', () => choose(pos));
      board.append(cell);
    }
    if (game.lastMove) {
      const { from, to } = game.lastMove;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 800 800');
      svg.setAttribute('class', 'move-arrow');
      svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML = '<defs><marker id="arrowhead" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M0 0 L4 2 L0 4 Z" fill="#f4ae35"/></marker></defs>' +
        '<line x1="' + (from.col * 100 + 50) + '" y1="' + (from.row * 100 + 50) + '" x2="' + (to.col * 100 + 50) + '" y2="' + (to.row * 100 + 50) + '" stroke="#f4ae35" stroke-width="10" stroke-linecap="round" marker-end="url(#arrowhead)"/>';
      board.append(svg);
    }
    $('turn-dot').className = 'turn-dot ' + (view.result.winner || game.turn);
    $('turn-text').textContent = view.result.status === 'win' ? names[view.result.winner] + '獲勝！' : view.result.status === 'draw' ? '和局' : '輪到' + names[game.turn];
    notice(view.result.status !== 'playing' ? view.result.reason : !canPlay ? '等待對手落子。' : selected ? '點選標示的格子移動。' : '點選己方考生，再選擇目的格。');
    $('move-count').textContent = '第 ' + view.round + ' 局 · 已走 ' + view.ply + ' 手';
    $('restart').textContent = mode === 'local' ? '重新開局' : view.votes && view.votes[own] ? '已同意再來一局' : '再來一局';
    $('restart').disabled = mode === 'online' && !!(view.votes && view.votes[own]);
    $('players').hidden = mode === 'local';
    if (mode === 'online') {
      const p = view.players || {};
      $('players').textContent = '白方 ' + (p.white || '考生') + ' · 黑方 ' + (p.black || '考生') + ' · 你是' + names[own] +
        (view.votes && view.votes[own === 'white' ? 'black' : 'white'] ? ' · 對手已同意再來一局' : '');
    }
  }
  function present(next, kind, color = null) {
    view = next; mode = kind; own = color; selected = null;
    $('game-label').textContent = kind === 'local' ? 'LOCAL PRACTICE' : 'ONLINE MATCH';
    $('game-title').textContent = kind === 'local' ? '同一台練習' : '連線對戰';
    if (screen !== 'game') show('game');
    draw();
  }
  function choose(pos) {
    if (!view || view.result.status !== 'playing' || (mode === 'online' && own !== view.game.turn)) return;
    if (view.game.board[pos.row][pos.col] === view.game.turn) {
      selected = same(selected, pos) ? null : pos;
      draw();
    } else if (selected) {
      const from = selected;
      if (mode === 'online') { selected = null; draw(); window.GameNet.move(from, pos, view.round, view.ply); }
      else {
        const next = window.Breakthrough.applyMove(localGame, from, pos);
        if (!next.valid) { notice(next.reason); return; }
        localGame = next.state; localPly++;
        present(snapshot(localGame, { ply: localPly }), 'local');
      }
    } else notice('請先選擇己方考生。');
  }
  function startLocal() {
    localGame = window.Breakthrough.createGame(); localPly = 0;
    present(snapshot(localGame), 'local');
  }
  $('start').addEventListener('click', async () => {
    try { await loadRules(); startLocal(); }
    catch (e) { $('home-message').textContent = e.message; }
  });
  $('restart').addEventListener('click', () => {
    if (mode === 'local') startLocal();
    else window.GameNet.restart(view.round);
  });
  function home() { if (window.GameNet) window.GameNet.leave(); view = null; selected = null; show('home'); }
  $('back').addEventListener('click', home);
  $('lobby-back').addEventListener('click', home);
  $('offline-back').addEventListener('click', home);
  $('source').addEventListener('click', e => { if ($('source').getAttribute('href') === '#') e.preventDefault(); });
  window.GameUI = { $, loadRules, snapshot, present, show, notice };
})();
