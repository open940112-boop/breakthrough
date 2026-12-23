(function () {
  'use strict';
  const { $, loadRules, snapshot, present, show, notice } = window.GameUI;
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const prefix = 'jit1151-11-';
  let session = null;
  const other = color => color === 'white' ? 'black' : 'white';
  const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), n => alphabet[n % alphabet.length]).join('');
  const nickname = () => $('nickname').value.trim().slice(0, 12) || '考生';
  $('nickname').value = '考生' + randomCode();
  function log(direction, msg) {
    if (msg.type !== 'ping' && msg.type !== 'pong') console.log(direction, msg);
  }
  function send(s, msg) {
    if (!s.conn || !s.conn.open) return;
    try { s.conn.send(JSON.stringify(msg)); log('送出', msg); } catch (e) { disconnect(s); }
  }
  function stopTimers(s) {
    clearInterval(s.heartbeat); clearInterval(s.reconnect); clearTimeout(s.timeout);
  }
  function dispose(s, goodbye) {
    if (!s) return;
    if (goodbye) send(s, { type: 'bye' });
    stopTimers(s);
    if (session === s) session = null;
    if (s.conn) s.conn.close();
    if (s.peer) s.peer.destroy();
  }
  function disconnect(s) {
    if (session !== s) return;
    dispose(s, false);
    show('offline');
  }
  function leave() {
    dispose(session, true);
    const url = new URL(location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      history.replaceState(null, '', url);
    }
    $('home-message').textContent = '';
  }
  function fail(s, text) {
    if (session !== s) return;
    dispose(s, false);
    show('home'); $('home-message').textContent = text;
  }
  function lobby(title, status) {
    $('lobby-title').textContent = title;
    $('lobby-status').textContent = status;
    $('invite').hidden = true;
    show('lobby');
  }
  function invite(code) {
    const url = new URL(location.href);
    url.search = ''; url.hash = ''; url.searchParams.set('room', code);
    $('display-code').textContent = code;
    $('invite-url').value = url.href;
    $('invite-url').hidden = true;
    $('copy-status').textContent = '';
    $('invite').hidden = false;
  }
  function publish(s) {
    const view = snapshot(s.game, {
      round: s.round, ply: s.ply, votes: { ...s.votes }, players: { ...s.players }
    });
    s.view = view;
    present(view, 'online', 'white');
    send(s, { type: 'state', view });
  }
  function startRound(s) {
    s.game = window.Breakthrough.createGame(s.round % 2 ? 'white' : 'black');
    s.ply = 0; s.votes = { white: false, black: false };
    publish(s);
  }
  function hostMove(s, color, from, to, round, ply) {
    let reason = '';
    if (!s.game || round !== s.round || ply !== s.ply) reason = '棋局已更新，請重新選擇。';
    else if (s.game.turn !== color) reason = '現在不是這方的回合。';
    else {
      const next = window.Breakthrough.applyMove(s.game, from, to);
      if (next.valid) {
        s.game = next.state; s.ply++; publish(s); return;
      }
      reason = next.reason;
    }
    if (color === 'black') send(s, { type: 'reject', reason });
    else notice(reason);
  }
  function vote(s, color, round) {
    if (!s.game || round !== s.round) return;
    s.votes[color] = true;
    if (s.votes.white && s.votes.black) { s.round++; startRound(s); }
    else publish(s);
  }
  function receive(s, msg) {
    if (!msg || typeof msg.type !== 'string') return;
    s.lastReceived = Date.now();
    log('收到', msg);
    switch (msg.type) {
      case 'ping': send(s, { type: 'pong' }); break;
      case 'pong': break;
      case 'bye': disconnect(s); break;
      case 'hello':
        if (s.greeted || typeof msg.nickname !== 'string') return;
        s.greeted = true;
        if (s.host) {
          s.players.black = msg.nickname.trim().slice(0, 12) || '考生';
          startRound(s);
        }
        break;
      case 'move':
        if (s.host && s.greeted) hostMove(s, 'black', msg.from, msg.to, msg.round, msg.ply);
        break;
      case 'restart':
        if (s.host && s.greeted) vote(s, 'black', msg.round);
        break;
      case 'state':
        if (!s.host && msg.view && msg.view.game && msg.view.result && Array.isArray(msg.view.legal)) {
          s.view = msg.view;
          present(s.view, 'online', 'black');
        }
        break;
      case 'reject':
        if (!s.host && typeof msg.reason === 'string') notice(msg.reason);
        break;
    }
  }
  function attach(s, conn) {
    if (session !== s || s.conn) { conn.close(); return; }
    s.conn = conn;
    clearTimeout(s.timeout);
    s.timeout = setTimeout(() => { if (session === s && !conn.open) disconnect(s); }, 15000);
    conn.on('open', () => {
      if (session !== s) return;
      clearTimeout(s.timeout); clearInterval(s.reconnect);
      s.lastReceived = Date.now();
      send(s, { type: 'hello', nickname: s.nickname });
      s.heartbeat = setInterval(() => {
        if (Date.now() - s.lastReceived >= 6000) { disconnect(s); return; }
        send(s, { type: 'ping' });
      }, 2000);
    });
    conn.on('data', data => {
      if (session !== s) return;
      try { receive(s, typeof data === 'string' ? JSON.parse(data) : data); }
      catch (e) { console.warn('無法處理訊息', e); }
    });
    conn.on('close', () => disconnect(s));
    conn.on('error', () => disconnect(s));
  }
  function begin(host, code) {
    leave();
    const s = {
      host, code, nickname: nickname(), round: 1, ply: 0, conn: null,
      players: { white: '', black: '' }, greeted: false
    };
    s.players[host ? 'white' : 'black'] = s.nickname;
    session = s;
    return s;
  }
  function retryWaiting(s) {
    if (s.reconnect) return;
    s.reconnect = setInterval(() => {
      if (session !== s || s.conn) { clearInterval(s.reconnect); s.reconnect = null; return; }
      if (s.peer && s.peer.disconnected && !s.peer.destroyed) {
        try { s.peer.reconnect(); } catch (e) { console.warn('等待重新連線', e); }
      }
    }, 2000);
  }
  function makeHostPeer(s) {
    if (session !== s) return;
    if (!s.code) s.code = randomCode();
    $('lobby-status').textContent = '正在建立房間…';
    const peer = new Peer(prefix + s.code);
    s.peer = peer;
    peer.on('open', () => {
      if (session !== s || s.peer !== peer) return;
      clearInterval(s.reconnect); s.reconnect = null;
      $('lobby-status').textContent = '請將邀請連結傳給對手。';
      invite(s.code);
    });
    peer.on('connection', conn => {
      if (session !== s || s.peer !== peer) { conn.close(); return; }
      attach(s, conn);
    });
    peer.on('disconnected', () => {
      if (session !== s || s.peer !== peer || s.conn) return;
      $('lobby-status').textContent = '正在重新連線至房間服務…';
      retryWaiting(s);
    });
    peer.on('error', err => {
      if (session !== s || s.peer !== peer) return;
      if (s.conn && s.conn.open) return;
      if (err.type === 'unavailable-id') {
        peer.destroy(); s.peer = null;
        s.code = '';
        clearInterval(s.reconnect); s.reconnect = null;
        makeHostPeer(s);
      } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed') {
        $('lobby-status').textContent = '正在重新連線至房間服務…';
        if (peer.destroyed) {
          clearInterval(s.reconnect); s.reconnect = null;
          s.timeout = setTimeout(() => makeHostPeer(s), 2000);
        } else retryWaiting(s);
      } else fail(s, '無法開房，請稍後再試。');
    });
  }
  async function hostRoom() {
    if (typeof Peer !== 'function') { $('home-message').textContent = 'PeerJS 載入失敗，請重新整理。'; return; }
    const s = begin(true, '');
    lobby('等待對手', '正在建立房間…');
    try {
      await loadRules();
      if (session === s) makeHostPeer(s);
    } catch (e) { fail(s, e.message); }
  }
  function joinRoom(code) {
    code = code.trim().toUpperCase();
    if (code.length !== 4 || [...code].some(c => !alphabet.includes(c))) {
      $('home-message').textContent = '請輸入有效的四碼房間代碼。'; return;
    }
    if (typeof Peer !== 'function') { $('home-message').textContent = 'PeerJS 載入失敗，請重新整理。'; return; }
    const s = begin(false, code);
    lobby('加入房間', '正在連線至房間 ' + code + '…');
    const peer = new Peer();
    s.peer = peer;
    s.timeout = setTimeout(() => fail(s, '連線逾時，請確認房間代碼。'), 15000);
    peer.on('open', () => {
      if (session !== s) return;
      attach(s, peer.connect(prefix + code, { reliable: true }));
    });
    peer.on('error', err => {
      if (session !== s || (s.conn && s.conn.open)) return;
      fail(s, err.type === 'peer-unavailable' ? '找不到房間，請確認代碼。' : '無法加入房間，請稍後再試。');
    });
    peer.on('disconnected', () => {
      if (session === s && !(s.conn && s.conn.open)) fail(s, '房間服務連線中斷，請重試。');
    });
  }
  function move(from, to, round, ply) {
    const s = session;
    if (!s || !s.greeted) return;
    if (s.host) hostMove(s, 'white', from, to, round, ply);
    else send(s, { type: 'move', from, to, round, ply });
  }
  function restart(round) {
    const s = session;
    if (!s) return;
    if (s.host) vote(s, 'white', round);
    else send(s, { type: 'restart', round });
  }
  $('host').addEventListener('click', hostRoom);
  $('join').addEventListener('click', () => {
    $('join-form').hidden = !$('join-form').hidden;
    $('home-message').textContent = '';
    if (!$('join-form').hidden) $('room-code').focus();
  });
  $('room-code').addEventListener('input', () => { $('room-code').value = $('room-code').value.toUpperCase(); });
  $('room-code').addEventListener('keydown', e => { if (e.key === 'Enter') joinRoom($('room-code').value); });
  $('connect').addEventListener('click', () => joinRoom($('room-code').value));
  $('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('invite-url').value);
      $('copy-status').textContent = '邀請連結已複製。';
    } catch (e) {
      $('invite-url').hidden = false; $('invite-url').select();
      $('copy-status').textContent = '請手動複製邀請連結。';
    }
  });
  window.addEventListener('pagehide', () => { if (session) send(session, { type: 'bye' }); });
  window.GameNet = { move, restart, leave };
  const room = new URL(location.href).searchParams.get('room');
  if (room) joinRoom(room);
})();
