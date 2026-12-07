// ai.js — sun'iy intellekt (kompyuter raqibi)
// Har daraja chuqurroq o'ylaydi: 1 = tasodifiy, 5 = eng kuchli.

const PIECE_VALUE = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

// Joy jadvallari (oq donalar uchun, 0 = a8).
const PST = {
  P: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  N: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  B: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  R: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0,
  ],
  Q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  K: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20,
  ],
};

const AI_NAMES = {
  1: 'Yangi boshlovchi',
  2: "O'rganuvchi",
  3: 'Havaskor',
  4: 'Kuchli raqib',
  5: 'Usta',
};

// Daraja -> qidiruv chuqurligi (0 = tasodifiy yurish)
function aiDepthForLevel(level) {
  if (level <= 1) return 0;
  if (level === 2) return 1;
  if (level === 3) return 2;
  if (level === 4) return 3;
  return 4;
}

function evaluateBoard(st) {
  let score = 0;
  for (let i = 0; i < 64; i++) {
    const p = st.board[i];
    if (!p) continue;
    const t = p.toUpperCase();
    const white = p === t;
    const idx = white ? i : (7 - rowOf(i)) * 8 + colOf(i);
    const v = PIECE_VALUE[t] + PST[t][idx];
    score += white ? v : -v;
  }
  return score; // plyus = oq uchun yaxshi
}

function orderMoves(moves) {
  // Eng foydali yurishlar birinchi: katta dona olib ketish, piyoda promotsiyasi
  for (const m of moves) {
    m._score = 0;
    if (m.cap) m._score += 10 * (PIECE_VALUE[m.cap.toUpperCase()] || 0) - (PIECE_VALUE[m.piece.toUpperCase()] || 0);
    if (m.promo) m._score += 800;
    if (m.castle) m._score += 30;
  }
  moves.sort((a, b) => b._score - a._score);
  return moves;
}

const TIMEOUT = { timeout: true };
let aiNodes = 0;
let aiDeadline = 0;

function quiesce(st, alpha, beta, qd) {
  aiNodes++;
  const stand = evaluateBoard(st) * (st.turn === 'w' ? 1 : -1);
  if (qd === 0) return stand;
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  const captures = orderMoves(legalMoves(st).filter((m) => m.cap || m.promo));
  for (const m of captures) {
    const score = -quiesce(applyMove(st, m), -beta, -alpha, qd - 1);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(st, depth, alpha, beta) {
  aiNodes++;
  if ((aiNodes & 511) === 0 && performance.now() > aiDeadline) throw TIMEOUT;

  const moves = legalMoves(st);
  if (moves.length === 0) {
    if (inCheck(st, st.turn)) return -100000 - depth; // mat
    return 0; // pat
  }
  if (depth <= 0) return quiesce(st, alpha, beta, 4);

  orderMoves(moves);
  let best = -Infinity;
  for (const m of moves) {
    const score = -negamax(applyMove(st, m), depth - 1, -beta, -alpha);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break; // kesish (alpha-beta)
  }
  return best;
}

// st — joriy holat. level — AI darajasi (1..5)
function chooseMove(st, level, maxMs = 2500) {
  const moves = legalMoves(st);
  if (moves.length === 0) return null;

  const depth = aiDepthForLevel(level);
  if (depth === 0) return moves[Math.floor(Math.random() * moves.length)];

  aiNodes = 0;
  aiDeadline = performance.now() + maxMs;
  const noise = level <= 2 ? 60 : (level === 3 ? 20 : 5);

  orderMoves(moves);
  let bestMove = moves[0];
  let bestScore = -Infinity;
  for (const m of moves) {
    let score;
    try {
      score = -negamax(applyMove(st, m), depth - 1, -Infinity, Infinity);
    } catch (e) {
      if (e === TIMEOUT) break;
      throw e;
    }
    score += Math.random() * noise;
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }
  return bestMove;
}
