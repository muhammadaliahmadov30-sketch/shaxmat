// chess.js — shaxmat qoidalari (dvigatel)
// Taxta: 64 katak. 0 = a8 (yuqori chap), 63 = h1 (pastki o'ng).
// Oq donalar katta harf: P N B R Q K. Qora donalar kichik harf: p n b r q k.

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function isWhitePiece(p) { return !!p && p === p.toUpperCase(); }
function pieceColor(p) { return !p ? null : (p === p.toUpperCase() ? 'w' : 'b'); }
function rowOf(i) { return Math.floor(i / 8); }
function colOf(i) { return i % 8; }
function onBoard(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }

function squareName(i) { return 'abcdefgh'[colOf(i)] + (8 - rowOf(i)); }
function squareIndex(name) {
  const c = 'abcdefgh'.indexOf(name[0]);
  const r = 8 - Number(name[1]);
  if (c < 0 || r < 0 || r > 7) return -1;
  return r * 8 + c;
}

function parseFEN(fen) {
  const parts = fen.trim().split(/\s+/);
  const board = new Array(64).fill('');
  let i = 0;
  for (const ch of parts[0]) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') { i += Number(ch); continue; }
    board[i++] = ch;
  }
  return {
    board,
    turn: parts[1] === 'b' ? 'b' : 'w',
    castling: {
      K: (parts[2] || '').includes('K'),
      Q: (parts[2] || '').includes('Q'),
      k: (parts[2] || '').includes('k'),
      q: (parts[2] || '').includes('q'),
    },
    ep: parts[3] && parts[3] !== '-' ? squareIndex(parts[3]) : -1,
    half: Number(parts[4] || 0),
    full: Number(parts[5] || 1),
  };
}

function cloneState(st) {
  return {
    board: st.board.slice(),
    turn: st.turn,
    castling: { ...st.castling },
    ep: st.ep,
    half: st.half,
    full: st.full,
  };
}

function newGame() { return parseFEN(START_FEN); }

// ---- hujum (attack) tekshiruvi ----
function isAttacked(board, sq, byColor) {
  const r = rowOf(sq), c = colOf(sq);
  const isEnemy = (p) => p && pieceColor(p) === byColor;

  // piyodalar
  const pawnDir = byColor === 'w' ? 1 : -1; // oq piyoda pastdan yuqoriga uradi => raqib piyodasi bir qator pastda
  for (const dc of [-1, 1]) {
    const rr = r + pawnDir, cc = c + dc;
    if (onBoard(rr, cc)) {
      const p = board[rr * 8 + cc];
      if (p === (byColor === 'w' ? 'P' : 'p')) return true;
    }
  }
  // otlar
  for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
    const rr = r + dr, cc = c + dc;
    if (onBoard(rr, cc)) {
      const p = board[rr * 8 + cc];
      if (p === (byColor === 'w' ? 'N' : 'n')) return true;
    }
  }
  // shoh
  for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
    const rr = r + dr, cc = c + dc;
    if (onBoard(rr, cc)) {
      const p = board[rr * 8 + cc];
      if (p === (byColor === 'w' ? 'K' : 'k')) return true;
    }
  }
  // uzun yuruvchi donalar: fil, rux, vazir
  const slides = [
    { dirs: [[-1, -1], [-1, 1], [1, -1], [1, 1]], pieces: ['B', 'Q'] },
    { dirs: [[-1, 0], [1, 0], [0, -1], [0, 1]], pieces: ['R', 'Q'] },
  ];
  for (const s of slides) {
    for (const [dr, dc] of s.dirs) {
      let rr = r + dr, cc = c + dc;
      while (onBoard(rr, cc)) {
        const p = board[rr * 8 + cc];
        if (p) {
          if (isEnemy(p) && s.pieces.includes(p.toUpperCase())) return true;
          break;
        }
        rr += dr; cc += dc;
      }
    }
  }
  return false;
}

function findKing(board, color) {
  const k = color === 'w' ? 'K' : 'k';
  for (let i = 0; i < 64; i++) if (board[i] === k) return i;
  return -1;
}

function inCheck(st, color = st.turn) {
  const k = findKing(st.board, color);
  if (k < 0) return false;
  return isAttacked(st.board, k, color === 'w' ? 'b' : 'w');
}

// ---- yurishlarni yaratish (pseudo-legal) ----
function pseudoMoves(st, color = st.turn) {
  const b = st.board;
  const moves = [];
  const add = (from, to, extra = {}) => {
    moves.push({ from, to, piece: b[from], cap: b[to] || '', promo: null, ep: false, castle: null, ...extra });
  };

  for (let from = 0; from < 64; from++) {
    const p = b[from];
    if (!p || pieceColor(p) !== color) continue;
    const r = rowOf(from), c = colOf(from);
    const type = p.toUpperCase();

    if (type === 'P') {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      const promoRow = color === 'w' ? 0 : 7;
      const oneR = r + dir;
      if (onBoard(oneR, c) && !b[oneR * 8 + c]) {
        const to = oneR * 8 + c;
        if (oneR === promoRow) {
          for (const pr of ['Q', 'R', 'B', 'N']) add(from, to, { promo: pr });
        } else {
          add(from, to);
          const twoR = r + 2 * dir;
          if (r === startRow && !b[twoR * 8 + c]) add(from, twoR * 8 + c);
        }
      }
      for (const dc of [-1, 1]) {
        const cc = c + dc;
        if (!onBoard(oneR, cc)) continue;
        const to = oneR * 8 + cc;
        const target = b[to];
        if (target && pieceColor(target) !== color) {
          if (oneR === promoRow) {
            for (const pr of ['Q', 'R', 'B', 'N']) add(from, to, { promo: pr });
          } else add(from, to);
        } else if (!target && to === st.ep) {
          add(from, to, { ep: true, cap: color === 'w' ? 'p' : 'P' });
        }
      }
      continue;
    }

    const steps = [];
    if (type === 'N') steps.push([[[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]], false]);
    if (type === 'B') steps.push([[[-1, -1], [-1, 1], [1, -1], [1, 1]], true]);
    if (type === 'R') steps.push([[[-1, 0], [1, 0], [0, -1], [0, 1]], true]);
    if (type === 'Q') steps.push([[[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]], true]);
    if (type === 'K') steps.push([[[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]], false]);

    for (const [dirs, sliding] of steps) {
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc;
        while (onBoard(rr, cc)) {
          const to = rr * 8 + cc;
          const target = b[to];
          if (!target) add(from, to);
          else {
            if (pieceColor(target) !== color) add(from, to);
            break;
          }
          if (!sliding) break;
          rr += dr; cc += dc;
        }
      }
    }

    // rokirovka (castling)
    if (type === 'K') {
      const enemy = color === 'w' ? 'b' : 'w';
      if (color === 'w' && from === 60) {
        if (st.castling.K && !b[61] && !b[62] && b[63] === 'R' &&
            !isAttacked(b, 60, enemy) && !isAttacked(b, 61, enemy) && !isAttacked(b, 62, enemy)) {
          add(from, 62, { castle: 'K' });
        }
        if (st.castling.Q && !b[59] && !b[58] && !b[57] && b[56] === 'R' &&
            !isAttacked(b, 60, enemy) && !isAttacked(b, 59, enemy) && !isAttacked(b, 58, enemy)) {
          add(from, 58, { castle: 'Q' });
        }
      }
      if (color === 'b' && from === 4) {
        if (st.castling.k && !b[5] && !b[6] && b[7] === 'r' &&
            !isAttacked(b, 4, enemy) && !isAttacked(b, 5, enemy) && !isAttacked(b, 6, enemy)) {
          add(from, 6, { castle: 'k' });
        }
        if (st.castling.q && !b[3] && !b[2] && !b[1] && b[0] === 'r' &&
            !isAttacked(b, 4, enemy) && !isAttacked(b, 3, enemy) && !isAttacked(b, 2, enemy)) {
          add(from, 2, { castle: 'q' });
        }
      }
    }
  }
  return moves;
}

// ---- yurishni qo'llash ----
function applyMove(st, m) {
  const s = cloneState(st);
  const b = s.board;
  const color = pieceColor(m.piece);

  b[m.from] = '';
  b[m.to] = m.promo ? (color === 'w' ? m.promo.toUpperCase() : m.promo.toLowerCase()) : m.piece;

  if (m.ep) {
    const capSq = m.to + (color === 'w' ? 8 : -8);
    b[capSq] = '';
  }
  if (m.castle) {
    if (m.castle === 'K') { b[61] = b[63]; b[63] = ''; }
    else if (m.castle === 'Q') { b[59] = b[56]; b[56] = ''; }
    else if (m.castle === 'k') { b[5] = b[7]; b[7] = ''; }
    else if (m.castle === 'q') { b[3] = b[0]; b[0] = ''; }
  }

  const cr = s.castling;
  if (m.piece === 'K') { cr.K = false; cr.Q = false; }
  if (m.piece === 'k') { cr.k = false; cr.q = false; }
  if (m.from === 63 || m.to === 63) cr.K = false;
  if (m.from === 56 || m.to === 56) cr.Q = false;
  if (m.from === 7 || m.to === 7) cr.k = false;
  if (m.from === 0 || m.to === 0) cr.q = false;

  s.ep = -1;
  if ((m.piece === 'P' || m.piece === 'p') && Math.abs(m.to - m.from) === 16) {
    s.ep = (m.from + m.to) / 2;
  }

  if (m.piece.toLowerCase() === 'p' || m.cap) s.half = 0;
  else s.half = st.half + 1;
  if (st.turn === 'b') s.full = st.full + 1;
  s.turn = st.turn === 'w' ? 'b' : 'w';
  return s;
}

// ---- faqat qonuniy yurishlar ----
function legalMoves(st, color = st.turn) {
  const result = [];
  for (const m of pseudoMoves(st, color)) {
    const next = applyMove(st, m);
    const k = findKing(next.board, color);
    if (k >= 0 && isAttacked(next.board, k, color === 'w' ? 'b' : 'w')) continue;
    result.push(m);
  }
  return result;
}

function insufficientMaterial(st) {
  const pieces = st.board.filter((p) => p).map((p) => p.toUpperCase());
  if (pieces.includes('P') || pieces.includes('R') || pieces.includes('Q')) return false;
  const knights = pieces.filter((p) => p === 'N').length;
  const bishops = pieces.filter((p) => p === 'B').length;
  if (knights === 0 && bishops === 0) return true;               // faqat ikki shoh
  if (knights + bishops === 1) return true;                      // shoh + yengil dona
  return false;
}

// O'yin holati: tugadimi, kim yutdi, sabab
function gameStatus(st) {
  const moves = legalMoves(st);
  const check = inCheck(st, st.turn);
  if (moves.length === 0) {
    if (check) return { over: true, winner: st.turn === 'w' ? 'b' : 'w', reason: 'checkmate' };
    return { over: true, winner: null, reason: 'stalemate' };
  }
  if (st.half >= 100) return { over: true, winner: null, reason: 'fifty' };
  if (insufficientMaterial(st)) return { over: true, winner: null, reason: 'material' };
  return { over: false, winner: null, reason: check ? 'check' : null };
}

// Yurish <-> matn (onlayn rejim uchun): "e2e4", "e7e8q"
function moveToText(m) {
  return squareName(m.from) + squareName(m.to) + (m.promo ? m.promo.toLowerCase() : '');
}

function findMoveByText(st, text) {
  for (const m of legalMoves(st)) {
    if (moveToText(m) === text) return m;
  }
  return null;
}

// Donalarni chiroyli harflar bilan ko'rsatish
const PIECE_SYMBOLS = {
  K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
};
