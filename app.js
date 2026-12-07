// app.js — o'yin boshqaruvi (taxta, navbat, daraja, onlayn)
const $ = (s) => document.querySelector(s);

const LS_KEY = 'navi_shaxmat_v1';
const MAX_LEVEL = 10;

let state = newGame();
let history = [];        // oldingi holatlar ("Orqaga" tugmasi uchun)
let moveTexts = [];      // yurishlar matni ("e2e4")
let selected = -1;
let lastMove = null;
let hint = null;
let mode = 'ai';         // 'local' | 'ai' | 'online'
let humanColor = 'w';
let gameOver = false;
let aiThinking = false;
let pendingPromo = null;
let progress = loadProgress();
let online = { peer: null, conn: null, role: null, code: null, ready: false };

// ---------------- daraja (level) tizimi ----------------
function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem(LS_KEY));
    if (p && typeof p.level === 'number') return { level: p.level, wins: p.wins || 0 };
  } catch (e) { /* eski ma'lumot bo'lmasa */ }
  return { level: 1, wins: 0 };
}

function saveProgress() {
  try { localStorage.setItem(LS_KEY, JSON.stringify(progress)); } catch (e) {}
}

function aiLevelForPlayer(level) {
  return Math.min(5, Math.max(1, level));
}

function refreshMenu() {
  $('#menuLevel').textContent = progress.level;
  $('#menuStars').textContent = '⭐'.repeat(Math.min(progress.level, 10));
  $('#menuWins').textContent = progress.wins;
  $('#menuNext').textContent = AI_NAMES[aiLevelForPlayer(progress.level)];
}

// ---------------- ekranlar ----------------
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => {
    s.classList.toggle('hidden', s.id !== id);
  });
}

function setStatus(text) {
  $('#statusLine').textContent = text || '';
}

function hidePromo() {
  pendingPromo = null;
  $('#promo').classList.add('hidden');
}

function hideBanner() {
  $('#banner').classList.add('hidden');
}

function showBanner(title, text) {
  $('#bannerTitle').textContent = title;
  $('#bannerText').textContent = text;
  $('#banner').classList.remove('hidden');
}

// ---------------- taxtani chizish ----------------
function myColorOnline() {
  return online.role === 'host' ? 'w' : 'b';
}

function canIMove() {
  if (gameOver || aiThinking || pendingPromo) return false;
  if (mode === 'ai') return state.turn === humanColor;
  if (mode === 'online') return online.ready && state.turn === myColorOnline();
  return true;
}

function render() {
  const boardEl = $('#board');
  boardEl.innerHTML = '';
  const legal = gameOver ? [] : legalMoves(state);
  const targets = selected >= 0 ? legal.filter((m) => m.from === selected) : [];
  const checkSq = inCheck(state, state.turn) ? findKing(state.board, state.turn) : -1;

  for (let i = 0; i < 64; i++) {
    const cell = document.createElement('div');
    const isLight = (rowOf(i) + colOf(i)) % 2 === 0;
    cell.className = 'cell ' + (isLight ? 'light' : 'dark');
    if (lastMove && (lastMove.from === i || lastMove.to === i)) cell.classList.add('last');
    if (i === selected) cell.classList.add('selected');
    if (i === checkSq) cell.classList.add('check');
    if (hint && (hint.from === i || hint.to === i)) cell.classList.add('hint');

    const targetMoves = targets.filter((m) => m.to === i);
    if (targetMoves.length) {
      const dot = document.createElement('div');
      dot.className = targetMoves.some((m) => m.cap) ? 'ring' : 'dot';
      cell.appendChild(dot);
    }

    const p = state.board[i];
    if (p) {
      const sp = document.createElement('span');
      sp.className = 'piece ' + (isWhitePiece(p) ? 'white' : 'black');
      sp.textContent = PIECE_SYMBOLS[p];
      cell.appendChild(sp);
    }

    if (rowOf(i) === 7) {
      const f = document.createElement('span');
      f.className = 'coord file';
      f.textContent = 'abcdefgh'[colOf(i)];
      cell.appendChild(f);
    }
    if (colOf(i) === 0) {
      const r = document.createElement('span');
      r.className = 'coord rank';
      r.textContent = String(8 - rowOf(i));
      cell.appendChild(r);
    }

    cell.addEventListener('click', () => onCellClick(i));
    boardEl.appendChild(cell);
  }
}

function prettyUci(uci) {
  const promo = uci.length > 4 ? '=' + uci[4].toUpperCase() : '';
  return uci.slice(0, 2) + '→' + uci.slice(2, 4) + promo;
}

function renderMoves() {
  const list = $('#moveList');
  list.innerHTML = '';
  for (let i = 0; i < moveTexts.length; i += 2) {
    const li = document.createElement('li');
    const w = prettyUci(moveTexts[i]);
    const b = moveTexts[i + 1] ? prettyUci(moveTexts[i + 1]) : '';
    li.textContent = (w + '   ' + b).trim();
    list.appendChild(li);
  }
  list.scrollTop = list.scrollHeight;
}

// ---------------- yurish qilish ----------------
function onCellClick(i) {
  if (pendingPromo) return;
  if (!canIMove()) {
    if (mode === 'ai' && state.turn !== humanColor) setStatus('Kompyuter yurishi kutilmoqda…');
    else if (mode === 'online' && !online.ready) setStatus('Do‘stingiz hali ulanmadi.');
    else if (mode === 'online') setStatus('Hozir raqibingizning navbati.');
    return;
  }

  const legal = legalMoves(state);
  if (selected >= 0) {
    const candidates = legal.filter((m) => m.from === selected && m.to === i);
    if (candidates.length === 1) { doMove(candidates[0]); return; }
    if (candidates.length > 1) { askPromotion(candidates); return; }
  }

  const p = state.board[i];
  if (p && pieceColor(p) === state.turn) {
    selected = i;
    hint = null;
    setStatus('');
    render();
  } else {
    selected = -1;
    render();
  }
}

function applyLocalMove(m, text) {
  history.push(state);
  moveTexts.push(text || moveToText(m));
  state = applyMove(state, m);
  lastMove = m;
  selected = -1;
  hint = null;
  render();
  renderMoves();
}

function doMove(m) {
  const uci = moveToText(m);
  applyLocalMove(m, uci);
  setStatus('');
  if (mode === 'online' && online.conn && online.conn.open) {
    try { online.conn.send({ type: 'move', uci }); } catch (e) {}
  }
  continueAfterMove();
}

function continueAfterMove() {
  const st = gameStatus(state);
  updateTurnInfo(st);
  if (st.over) { finishGame(st); return; }
  if (mode === 'ai' && state.turn !== humanColor) startAiTurn();
}

function updateTurnInfo(st) {
  st = st || gameStatus(state);
  const who = state.turn === 'w' ? 'Oq' : 'Qora';
  let extra = '';
  if (mode === 'ai') extra = state.turn === humanColor ? ' (siz)' : ' (kompyuter)';
  if (mode === 'online' && online.ready) extra = state.turn === myColorOnline() ? ' (siz)' : ' (raqib)';
  $('#turnInfo').innerHTML = 'Navbat: <span class="who">' + who + '</span>' + extra;
  if (st.reason === 'check') setStatus('Shoh! 🚨 Shohni himoya qilish kerak.');
  else if (st.reason !== 'check' && !st.over) setStatus('');
}

// ---------------- AI navbati ----------------
function startAiTurn() {
  aiThinking = true;
  setStatus('Kompyuter o‘ylayapti…');
  setTimeout(() => {
    let m = null;
    try {
      m = chooseMove(state, aiLevelForPlayer(progress.level));
    } catch (e) {
      console.error('AI xatosi', e);
    }
    aiThinking = false;
    if (!m) { continueAfterMove(); return; }
    doMove(m);
  }, 250);
}

// ---------------- promotsiya (piyodani almashtirish) ----------------
function askPromotion(moves) {
  pendingPromo = moves;
  const box = $('#promoButtons');
  box.innerHTML = '';
  for (const m of moves) {
    const btn = document.createElement('button');
    btn.textContent = PIECE_SYMBOLS[m.promo];
    btn.title = m.promo;
    btn.addEventListener('click', () => {
      hidePromo();
      doMove(m);
    });
    box.appendChild(btn);
  }
  $('#promo').classList.remove('hidden');
}

// ---------------- o'yin tugadi ----------------
function finishGame(st) {
  gameOver = true;
  let title = 'Durang';
  let text = '';
  let won = false;

  if (st.reason === 'checkmate') {
    title = 'Mat! 🏁';
    if (mode === 'online') {
      won = st.winner === myColorOnline();
      text = won ? 'Siz yutdingiz! 🎉' : 'Raqibingiz yutdi. Keyingi safar albatta!';
    } else if (mode === 'ai') {
      won = st.winner === humanColor;
      text = won ? 'Kompyuterni yutdingiz! 🎉' : 'Kompyuter yutdi. Yana urinib ko‘ring!';
    } else {
      text = (st.winner === 'w' ? 'Oq' : 'Qora') + ' donalar yutdi 🎉';
    }
  } else if (st.reason === 'stalemate') {
    title = 'Pat — durang';
    text = 'Yurish yo‘q, lekin shoh ham yo‘q.';
  } else if (st.reason === 'fifty') {
    text = '50 yurish davomida hech qanday dona olinmadi.';
  } else {
    text = 'Donalar yetarli emas — mat qilib bo‘lmaydi.';
  }

  if (mode === 'ai' && won) {
    progress.wins += 1;
    const before = progress.level;
    progress.level = Math.min(MAX_LEVEL, progress.level + 1);
    saveProgress();
    refreshMenu();
    if (progress.level > before) {
      text += ' Darajangiz oshdi: ' + progress.level + '-daraja! Keyingi raqib: ' +
        AI_NAMES[aiLevelForPlayer(progress.level)] + '.';
    }
  }
  showBanner(title, text);
}

// ---------------- maslahat va orqaga ----------------
function showHint() {
  if (mode !== 'ai') return; // maslahat faqat AI rejimida
  if (gameOver || aiThinking || !canIMove()) return;
  const m = chooseMove(state, 4, 1200);
  if (!m) return;
  hint = m;
  render();
  setStatus('Maslahat: ' + squareName(m.from) + ' → ' + squareName(m.to));
}

function undoMove() {
  if (mode === 'online') { setStatus('Onlayn o‘yinda yurishni qaytarib bo‘lmaydi.'); return; }
  if (aiThinking || pendingPromo) return;
  if (!history.length) return;

  if (mode === 'ai' && history.length >= 2) {
    state = history[history.length - 2];
    history.length -= 2;
    moveTexts.length = Math.max(0, moveTexts.length - 2);
  } else {
    state = history.pop();
    moveTexts.pop();
  }
  gameOver = false;
  hideBanner();
  lastMove = null;
  selected = -1;
  hint = null;
  render();
  renderMoves();
  updateTurnInfo();
  setStatus('Yurish qaytarildi ↪');
}

// ---------------- o'yinni boshlash ----------------
function resetBoardOnly() {
  state = newGame();
  history = [];
  moveTexts = [];
  selected = -1;
  lastMove = null;
  hint = null;
  gameOver = false;
  aiThinking = false;
  hidePromo();
  hideBanner();
  render();
  renderMoves();
  updateTurnInfo();
}

function startGame(newMode) {
  mode = newMode;
  resetBoardOnly();
  show('game');

  const lv = aiLevelForPlayer(progress.level);
  let label = 'Bir qurilmada 2 kishi';
  if (mode === 'ai') label = 'Siz: ' + progress.level + '-daraja • Raqib: ' + AI_NAMES[lv];
  if (mode === 'online') label = 'Onlayn • siz ' + (myColorOnline() === 'w' ? 'oqsiz' : 'qorasiz');

  $('#modeLabel').textContent = label;
  // Maslahat faqat kompyuterga qarshi rejimda kerak (onlayn va 2 kishida yashiriladi)
  $('#hintBtn').classList.toggle('hidden', mode !== 'ai');
  $('#hintBtn').disabled = mode !== 'ai';
  $('#undoBtn').disabled = mode === 'online';

  if (mode === 'online') {
    setStatus(myColorOnline() === 'w' ? 'Siz oqsiz — birinchi yurish sizdan.' : 'Siz qorasiz — oq yurishni kutamiz.');
  } else {
    setStatus('Donani bosing, keyin boradigan katakni bosing.');
  }
}

// ---------------- onlayn (PeerJS) ----------------
function setOnlineStatus(t) {
  $('#onlineStatus').textContent = t;
}

function peerIdFor(code) {
  return 'navi-shaxmat-' + code;
}

function closeOnline() {
  try { if (online.conn) online.conn.close(); } catch (e) {}
  try { if (online.peer) online.peer.destroy(); } catch (e) {}
  online = { peer: null, conn: null, role: null, code: null, ready: false };
}

function createRoom() {
  const code = String(Math.floor(1000 + Math.random() * 9000));
  showRoomCode(code);
  openPeer(code, 'host');
}

function showRoomCode(code) {
  $('#roomCodeValue').textContent = code;
  $('#roomCode').classList.add('show');
}

function hideRoomCode() {
  $('#roomCode').classList.remove('show');
}

function copyRoomCode() {
  const code = $('#roomCodeValue').textContent;
  const done = () => setOnlineStatus('Kod nusxalandi: ' + code + ' — do‘stingizga yuboring.');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).then(done, () => setOnlineStatus('Kod: ' + code + ' (qo‘lda ko‘chiring)'));
  } else {
    setOnlineStatus('Kod: ' + code + ' (qo‘lda ko‘chiring)');
  }
}

function joinRoom() {
  const code = $('#joinCode').value.trim();
  if (!/^\d{4}$/.test(code)) {
    setOnlineStatus('Kod 4 xonali raqam bo‘lishi kerak (masalan 4821).');
    return;
  }
  openPeer(code, 'guest');
}

function openPeer(code, role) {
  if (typeof Peer === 'undefined') {
    setOnlineStatus('Ulanish kutubxonasi yuklanmadi. Internetni tekshiring va sahifani yangilang.');
    return;
  }
  closeOnline();
  online.role = role;
  online.code = code;
  online.ready = false;
  if (role === 'guest') hideRoomCode();
  setOnlineStatus(role === 'host' ? 'Xona tayyorlanmoqda… bir necha soniya.' : 'Ulanmoqda…');

  let peer;
  try {
    peer = new Peer(peerIdFor(code), { debug: 0 });
  } catch (e) {
    setOnlineStatus('Ulanish xatosi: ' + e.message);
    return;
  }
  online.peer = peer;

  peer.on('open', () => {
    if (role === 'host') {
      setOnlineStatus('Kod tayyor! Do‘stingiz shu kodni kiritib “Qo‘shilish”ni bossin.');
    } else {
      setOnlineStatus('Serverga ulandik, do‘stingizga bog‘lanmoqda…');
      const conn = peer.connect(peerIdFor(code), { reliable: true });
      bindConn(conn);
    }
  });

  peer.on('connection', (conn) => bindConn(conn));

  peer.on('error', (err) => {
    if (err.type === 'peer-unavailable') setOnlineStatus('Bunday xona topilmadi. Kodni tekshiring.');
    else if (err.type === 'unavailable-id') {
      // Kod tasodifan band bo'lsa — o'zi yangi kod oladi
      if (role === 'host' && (online.tries || 0) < 3) {
        online.tries = (online.tries || 0) + 1;
        createRoom();
      } else {
        setOnlineStatus('Kod band. Yana “Xona yaratish”ni bosing.');
      }
    }
    else if (err.type === 'network' || err.type === 'server-error') setOnlineStatus('Server bilan aloqa yo‘q. Internetni tekshiring.');
    else setOnlineStatus('Ulanish xatosi: ' + err.type);
  });

  peer.on('disconnected', () => {
    try { peer.reconnect(); } catch (e) {}
  });
}

function bindConn(conn) {
  online.conn = conn;
  conn.on('open', () => {
    online.ready = true;
    setOnlineStatus('Ulandi! O‘yin boshlandi.');
    startGame('online');
  });
  conn.on('data', onRemoteData);
  conn.on('close', () => {
    online.ready = false;
    if (mode === 'online') setStatus('Aloqa uzildi. Do‘stingiz chiqib ketgan bo‘lishi mumkin.');
  });
}

function onRemoteData(data) {
  if (!data || !data.type) return;
  if (data.type === 'move') {
    const m = findMoveByText(state, data.uci);
    if (!m) return;
    applyLocalMove(m, data.uci);
    setStatus('');
    continueAfterMove();
  } else if (data.type === 'reset') {
    resetBoardOnly();
    setStatus('Raqib yangi o‘yin boshladi.');
  }
}

// ---------------- tugmalar ----------------
document.querySelectorAll('[data-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const m = btn.dataset.mode;
    if (m === 'online') {
      show('online');
      hideRoomCode();
      $('#joinCode').value = '';
      setOnlineStatus('Xona yarating yoki do‘stingizning 4 xonali kodini kiriting.');
    } else {
      startGame(m);
    }
  });
});

$('#createRoom').addEventListener('click', () => { online.tries = 0; createRoom(); });
$('#copyCode').addEventListener('click', copyRoomCode);
$('#joinRoom').addEventListener('click', joinRoom);
$('#joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });
$('#onlineBack').addEventListener('click', () => { closeOnline(); hideRoomCode(); show('menu'); refreshMenu(); });
$('#backToMenu').addEventListener('click', () => { closeOnline(); hideRoomCode(); show('menu'); refreshMenu(); });

$('#newGame').addEventListener('click', () => {
  if (mode === 'online') {
    if (online.conn && online.conn.open) {
      try { online.conn.send({ type: 'reset' }); } catch (e) {}
    }
    startGame('online');
  } else {
    startGame(mode);
  }
});

$('#againBtn').addEventListener('click', () => { hideBanner(); $('#newGame').click(); });
$('#menuBtn').addEventListener('click', () => { hideBanner(); closeOnline(); show('menu'); refreshMenu(); });
$('#hintBtn').addEventListener('click', showHint);
$('#undoBtn').addEventListener('click', undoMove);

window.addEventListener('beforeunload', () => {
  try { if (online.conn) online.conn.close(); } catch (e) {}
});

// ---------------- start ----------------
refreshMenu();
render();
