/*
 * Pawn to King — search engine.
 * Iterative-deepening alpha-beta (PVS) with a transposition table,
 * quiescence search, null-move pruning, late-move reductions, killer and
 * history move ordering, and a tapered evaluation with piece-square tables,
 * pawn structure, piece mobility, pressure on the enemy king, king shelter
 * and open lines toward the king, rook files and a "mop-up" term for basic
 * mates. The activity and king-attack terms are what let the engine value
 * long-term compensation (for example a sacrifice that opens the enemy king)
 * rather than counting material alone.
 * It only ever searches moves produced by the rules engine, so anything it
 * suggests is a legal move.
 */
(function (root) {
  'use strict';
  const L = root.ChessLib || (typeof require === 'function' ? require('./chess.js') : null);
  const { Chess, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, WHITE, BLACK, F_CAPTURE, F_PROMO } = L;

  const MATE = 100000, INF = 1000000, MAX_PLY = 64;
  const MAT_MG = [0, 82, 337, 365, 477, 1025, 0];
  const MAT_EG = [0, 94, 281, 297, 512, 936, 0];
  const PHASE_W = [0, 0, 1, 1, 2, 4, 0];
  const ORDER_VAL = [0, 100, 320, 330, 500, 900, 2000];

  // Piece-square tables, written from White's point of view with rank 8 on top.
  const PST = {
    P: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    PE: [0, 0, 0, 0, 0, 0, 0, 0, 80, 80, 80, 80, 80, 80, 80, 80, 50, 50, 50, 50, 50, 50, 50, 50, 30, 30, 30, 30, 30, 30, 30, 30, 15, 15, 15, 15, 15, 15, 15, 15, 5, 5, 5, 5, 5, 5, 5, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    N: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    B: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    R: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    Q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    K: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
    KE: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50]
  };
  // MG[color][type][sq0x88], EG likewise (material included)
  const MG = [[], []], EG = [[], []];
  for (let c = 0; c < 2; c++) {
    for (let t = 0; t <= 6; t++) { MG[c][t] = new Int16Array(128); EG[c][t] = new Int16Array(128); }
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      const r = sq >> 4, f = sq & 7;
      const idx = c === WHITE ? (7 - r) * 8 + f : r * 8 + f;
      const set = (t, mg, eg) => { MG[c][t][sq] = MAT_MG[t] + mg[idx]; EG[c][t][sq] = MAT_EG[t] + eg[idx]; };
      set(PAWN, PST.P, PST.PE); set(KNIGHT, PST.N, PST.N); set(BISHOP, PST.B, PST.B);
      set(ROOK, PST.R, PST.R); set(QUEEN, PST.Q, PST.Q); set(KING, PST.K, PST.KE);
    }
  }
  const PASSED = [0, 5, 10, 20, 35, 60, 100, 0];
  const N_OFF = [-33, -31, -18, -14, 14, 18, 31, 33];
  const K_OFF = [-17, -16, -15, -1, 1, 15, 16, 17];
  const B_OFF = [-17, -15, 15, 17], R_OFF = [-16, -1, 1, 16];
  // mobility: [baseline squares, mg per square, eg per square] by piece type
  const MOB = [null, null, [4, 4, 4], [6, 4, 4], [7, 2, 4], [13, 1, 2]];
  // weight of an attack on one square of the enemy king zone, by piece type
  const ZONE_W = [0, 0, 2, 2, 3, 5, 0];
  // king-safety table indexed by accumulated attack units (classic shape)
  const SAFETY = [0, 0, 1, 2, 3, 5, 7, 9, 12, 15, 18, 22, 26, 30, 35, 39, 44, 50, 56, 62, 68, 75, 82, 85, 89, 97, 105, 113, 122, 131, 140, 150, 169, 180, 191, 202, 213, 225, 237, 248, 260, 272, 283, 295, 307, 319, 330, 342, 354, 366, 377, 389, 401, 412, 424, 436, 448, 459, 471, 483, 494, 500];
  const pawnAtt = [new Uint8Array(128), new Uint8Array(128)];
  const LAZY_MARGIN = 280;

  /** Mobility and king pressure for both sides (adds into acc = [mg, eg] from White's view). */
  function activity(pos, acc, queens) {
    const b = pos.board;
    // king zone of colour c: files kf-1..kf+1, ranks from one behind the king to two in front
    const k0 = pos.kings[0], k1 = pos.kings[1];
    const zf = [k0 & 7, k1 & 7], zlo = [(k0 >> 4) - 1, (k1 >> 4) - 2], zhi = [(k0 >> 4) + 2, (k1 >> 4) + 1];
    const units = [0, 0], attackers = [0, 0];
    let mg = 0, eg = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = b[sq];
      if (!p) continue;
      const t = p & 7;
      if (t === PAWN || t === KING) continue;
      const c = p >> 3, e = c ^ 1, enemyPawnAtt = pawnAtt[e];
      const ef = zf[e], elo = zlo[e], ehi = zhi[e];
      let mob = 0, hits = 0;
      if (t === KNIGHT) {
        for (let i = 0; i < 8; i++) {
          const to = sq + N_OFF[i];
          if (to & 0x88) continue;
          const df = (to & 7) - ef, r = to >> 4;
          if (df >= -1 && df <= 1 && r >= elo && r <= ehi) hits++;
          const q = b[to];
          if ((!q || (q >> 3) !== c) && !enemyPawnAtt[to]) mob++;
        }
      } else {
        const dirs = t === BISHOP ? B_OFF : t === ROOK ? R_OFF : K_OFF;
        for (let i = 0; i < dirs.length; i++) {
          const o = dirs[i];
          let to = sq + o;
          while (!(to & 0x88)) {
            const df = (to & 7) - ef, r = to >> 4;
            if (df >= -1 && df <= 1 && r >= elo && r <= ehi) hits++;
            const q = b[to];
            if (q) { if ((q >> 3) !== c && !enemyPawnAtt[to]) mob++; break; }
            if (!enemyPawnAtt[to]) mob++;
            to += o;
          }
        }
      }
      const m = MOB[t], s = c === WHITE ? 1 : -1;
      mg += s * (mob - m[0]) * m[1];
      eg += s * (mob - m[0]) * m[2];
      if (hits) { attackers[c]++; units[c] += hits * ZONE_W[t]; }
    }
    // an attack only becomes dangerous with at least two pieces and the queen in play
    if (k1 >= 0 && attackers[0] >= 2 && queens[0]) mg += SAFETY[Math.min(units[0], SAFETY.length - 1)];
    if (k0 >= 0 && attackers[1] >= 2 && queens[1]) mg -= SAFETY[Math.min(units[1], SAFETY.length - 1)];
    acc[0] += mg; acc[1] += eg;
  }

  /**
   * Static evaluation from the side to move's view. With `alpha`/`beta` (used
   * by the quiescence search) the costly activity terms are skipped when the
   * rest of the evaluation is already far outside the window.
   */
  function evaluate(pos, alpha, beta) {
    const b = pos.board;
    let mgW = 0, mgB = 0, egW = 0, egB = 0, phase = 0;
    const pawnFiles = [new Int8Array(8), new Int8Array(8)];
    const wMax = new Int8Array(8).fill(-1), bMin = new Int8Array(8).fill(8);
    const wMin = new Int8Array(8).fill(8), bMax = new Int8Array(8).fill(-1);
    const bishops = [0, 0], nonPawn = [0, 0], pawns = [0, 0];
    const rooks = [], queens = [0, 0];
    pawnAtt[0].fill(0); pawnAtt[1].fill(0);
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = b[sq];
      if (!p) continue;
      const t = p & 7, c = p >> 3;
      if (c === WHITE) { mgW += MG[0][t][sq]; egW += EG[0][t][sq]; }
      else { mgB += MG[1][t][sq]; egB += EG[1][t][sq]; }
      phase += PHASE_W[t];
      if (t === PAWN) {
        const f = sq & 7, r = sq >> 4;
        pawnFiles[c][f]++; pawns[c]++;
        const a1 = c === WHITE ? sq + 15 : sq - 17, a2 = a1 + 2;
        if (!(a1 & 0x88)) pawnAtt[c][a1] = 1;
        if (!(a2 & 0x88)) pawnAtt[c][a2] = 1;
        if (c === WHITE) { if (r > wMax[f]) wMax[f] = r; if (r < wMin[f]) wMin[f] = r; }
        else { if (r < bMin[f]) bMin[f] = r; if (r > bMax[f]) bMax[f] = r; }
      } else if (t !== KING) {
        nonPawn[c] += MAT_MG[t];
        if (t === BISHOP) bishops[c]++;
        if (t === QUEEN) queens[c]++;
        if (t === ROOK) rooks.push(sq, c);
      }
    }
    let mg = mgW - mgB, eg = egW - egB;
    if (bishops[0] >= 2) { mg += 30; eg += 45; }
    if (bishops[1] >= 2) { mg -= 30; eg -= 45; }
    // pawn structure
    for (let f = 0; f < 8; f++) {
      for (let c = 0; c < 2; c++) {
        const n = pawnFiles[c][f];
        if (!n) continue;
        const s = c === WHITE ? 1 : -1;
        if (n > 1) { mg -= s * 10 * (n - 1); eg -= s * 20 * (n - 1); }
        const left = f > 0 ? pawnFiles[c][f - 1] : 0, right = f < 7 ? pawnFiles[c][f + 1] : 0;
        if (!left && !right) { mg -= s * 12; eg -= s * 15; }
      }
      // passed pawns (most advanced pawn on the file)
      if (wMax[f] >= 0) {
        const r = wMax[f];
        let passed = true;
        for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) if (bMax[g] > r) { passed = false; break; }
        if (passed) { mg += PASSED[r] >> 1; eg += PASSED[r]; }
      }
      if (bMax[f] >= 0) {
        const r = bMin[f];
        let passed = true;
        for (let g = Math.max(0, f - 1); g <= Math.min(7, f + 1); g++) if (wMin[g] < r && wMin[g] !== 8) { passed = false; break; }
        if (passed) { mg -= PASSED[7 - r] >> 1; eg -= PASSED[7 - r]; }
      }
    }
    // rooks on open / half-open files
    for (let i = 0; i < rooks.length; i += 2) {
      const f = rooks[i] & 7, c = rooks[i + 1], s = c === WHITE ? 1 : -1;
      if (!pawnFiles[c][f]) { const v = pawnFiles[c ^ 1][f] ? 10 : 20; mg += s * v; eg += s * (v >> 1); }
    }
    // king shelter (middlegame)
    for (let c = 0; c < 2; c++) {
      const k = pos.kings[c];
      if (k < 0) continue;
      const dir = c === WHITE ? 16 : -16, s = c === WHITE ? 1 : -1;
      let shield = 0;
      for (const o of [-1, 0, 1]) {
        const a = k + dir + o, a2 = k + 2 * dir + o;
        if (!(a & 0x88) && b[a] === (PAWN | (c << 3))) shield += 12;
        else if (!(a2 & 0x88) && b[a2] === (PAWN | (c << 3))) shield += 6;
      }
      mg += s * shield;
      // open lines toward the king matter while the enemy still has heavy pieces
      if (nonPawn[c ^ 1] >= MAT_MG[ROOK] + MAT_MG[KNIGHT]) {
        const kf = k & 7;
        for (let f = Math.max(0, kf - 1); f <= Math.min(7, kf + 1); f++) {
          if (!pawnFiles[c][f]) mg -= s * (pawnFiles[c ^ 1][f] ? 14 : 24);
        }
      }
    }
    if (phase > 24) phase = 24;
    let score = ((mg * phase) + (eg * (24 - phase))) / 24;
    let lazy = false;
    if (alpha !== undefined) {
      const rough = (pos.turn === WHITE ? score : -score) + 10;
      lazy = rough - LAZY_MARGIN >= beta || rough + LAZY_MARGIN <= alpha;
    }
    if (!lazy) {
      const acc = [0, 0];
      activity(pos, acc, queens);
      score += ((acc[0] * phase) + (acc[1] * (24 - phase))) / 24;
    }

    // mop-up: help the stronger side drive a bare king to the edge
    if (pos.kings[0] >= 0 && pos.kings[1] >= 0) {
      for (let c = 0; c < 2; c++) {
        const o = c ^ 1;
        if (pawns[o] === 0 && nonPawn[o] === 0 && nonPawn[c] >= MAT_MG[ROOK]) {
          const ek = pos.kings[o], ok = pos.kings[c];
          const ef = ek & 7, er = ek >> 4;
          const centerDist = Math.max(3 - ef, ef - 4) + Math.max(3 - er, er - 4);
          const kd = Math.abs((ok & 7) - ef) + Math.abs((ok >> 4) - er);
          const bonus = 30 * centerDist + 12 * (14 - kd);
          score += c === WHITE ? bonus : -bonus;
        }
      }
      // drawish material: no pawns and a minor-piece edge only
      if (pawns[0] === 0 && pawns[1] === 0 && Math.abs(nonPawn[0] - nonPawn[1]) < 400 && nonPawn[0] < 800 && nonPawn[1] < 800) score /= 8;
      if (pos.insufficientMaterial()) score = 0;
    }
    score = Math.round(score);
    return (pos.turn === WHITE ? score : -score) + 10;
  }

  function hasNonPawn(pos, c) {
    const b = pos.board;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = b[sq];
      if (p && (p >> 3) === c) { const t = p & 7; if (t !== PAWN && t !== KING) return true; }
    }
    return false;
  }

  const EXACT = 1, LOWER = 2, UPPER = 3;

  class Searcher {
    constructor(bits) {
      const size = 1 << (bits || 18);
      this.mask = size - 1;
      this.ttKey = new Int32Array(size);
      this.ttMove = new Int32Array(size);
      this.ttScore = new Int32Array(size);
      this.ttDepth = new Int8Array(size);
      this.ttFlag = new Uint8Array(size);
      this.killers = new Int32Array(MAX_PLY * 2);
      this.hist = new Int32Array(16 * 128);
    }
    clear() {
      this.ttFlag.fill(0); this.hist.fill(0); this.killers.fill(0);
    }
    tick() {
      if ((++this.nodes & 1023) === 0 && this.depthDone >= 1) {
        if (Date.now() > this.deadline || this.nodes > this.nodeLimit) this.stopped = true;
      }
    }
    order(pos, moves, ttMove, ply) {
      const sc = new Int32Array(moves.length);
      const k1 = this.killers[ply * 2], k2 = this.killers[ply * 2 + 1];
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        if (m === ttMove) { sc[i] = 3000000; continue; }
        const fl = (m >> 17) & 31;
        if (fl & (F_CAPTURE | F_PROMO)) {
          sc[i] = 1000000 + ORDER_VAL[(m >> 25) & 7] * 10 - ORDER_VAL[(m >> 22) & 7] / 10 + (((m >> 14) & 7) === QUEEN ? 9000 : 0);
        } else if (m === k1) sc[i] = 900000;
        else if (m === k2) sc[i] = 800000;
        else sc[i] = this.hist[(pos.turn * 8 + ((m >> 22) & 7)) * 128 + ((m >> 7) & 127)];
      }
      return sc;
    }
    static pick(moves, sc, i) {
      let bi = i;
      for (let j = i + 1; j < moves.length; j++) if (sc[j] > sc[bi]) bi = j;
      if (bi !== i) {
        const tm = moves[i]; moves[i] = moves[bi]; moves[bi] = tm;
        const ts = sc[i]; sc[i] = sc[bi]; sc[bi] = ts;
      }
    }
    quiesce(pos, alpha, beta, ply) {
      this.tick();
      if (this.stopped) return 0;
      if (ply >= MAX_PLY - 1) return evaluate(pos);
      const inCheck = pos.inCheck();
      let best = -INF, stand = 0;
      if (!inCheck) {
        stand = evaluate(pos, alpha, beta);
        if (stand >= beta) return stand;
        if (stand > alpha) alpha = stand;
        best = stand;
      }
      const moves = [];
      pos.genMoves(moves, !inCheck);
      const sc = this.order(pos, moves, 0, ply);
      let legal = 0;
      for (let i = 0; i < moves.length; i++) {
        Searcher.pick(moves, sc, i);
        const m = moves[i];
        if (!inCheck && !((m >> 14) & 7) && stand + ORDER_VAL[(m >> 25) & 7] + 200 < alpha) continue;
        if (!pos.make(m)) continue;
        legal++;
        const s = -this.quiesce(pos, -beta, -alpha, ply + 1);
        pos.unmake();
        if (this.stopped) return 0;
        if (s > best) { best = s; if (s > alpha) { alpha = s; if (s >= beta) break; } }
      }
      if (inCheck && !legal) return -MATE + ply;
      return best;
    }
    negamax(pos, depth, alpha, beta, ply, nullOk) {
      this.tick();
      if (this.stopped) return 0;
      const pvNode = beta - alpha > 1;
      if (ply > 0) {
        if (pos.half >= 100 || pos.isRepeat()) return 0;
        if (alpha < -MATE + ply) alpha = -MATE + ply;
        if (beta > MATE - ply - 1) beta = MATE - ply - 1;
        if (alpha >= beta) return alpha;
      }
      const inCheck = pos.inCheck();
      if (inCheck) depth++;
      if (depth <= 0) return this.quiesce(pos, alpha, beta, ply);
      if (ply >= MAX_PLY - 1) return evaluate(pos);
      const idx = pos.hashLo & this.mask;
      let ttMove = 0;
      if (this.ttFlag[idx] && this.ttKey[idx] === pos.hashHi) {
        ttMove = this.ttMove[idx];
        if (!pvNode && this.ttDepth[idx] >= depth) {
          let s = this.ttScore[idx];
          if (s > MATE - 1000) s -= ply; else if (s < -MATE + 1000) s += ply;
          const f = this.ttFlag[idx];
          if (f === EXACT || (f === LOWER && s >= beta) || (f === UPPER && s <= alpha)) return s;
        }
      }
      if (nullOk && !pvNode && !inCheck && depth >= 3 && beta < MATE - 1000 && hasNonPawn(pos, pos.turn) && evaluate(pos) >= beta) {
        const R = depth > 6 ? 3 : 2;
        pos.makeNull();
        const s = -this.negamax(pos, depth - 1 - R, -beta, -beta + 1, ply + 1, false);
        pos.unmakeNull();
        if (this.stopped) return 0;
        if (s >= beta) return s >= MATE - 1000 ? beta : s;
      }
      const moves = [];
      pos.genMoves(moves, false);
      const sc = this.order(pos, moves, ttMove, ply);
      let best = -INF, bestMove = 0, legal = 0;
      const origAlpha = alpha;
      for (let i = 0; i < moves.length; i++) {
        Searcher.pick(moves, sc, i);
        const m = moves[i];
        if (!pos.make(m)) continue;
        legal++;
        const quiet = !(((m >> 17) & 31) & (F_CAPTURE | F_PROMO));
        let s;
        if (legal === 1) s = -this.negamax(pos, depth - 1, -beta, -alpha, ply + 1, true);
        else {
          let red = 0;
          if (depth >= 3 && legal > 3 && quiet && !inCheck && sc[i] < 800000 && !pos.inCheck()) red = legal > 8 && depth > 4 ? 2 : 1;
          s = -this.negamax(pos, depth - 1 - red, -alpha - 1, -alpha, ply + 1, true);
          if (s > alpha && red && !this.stopped) s = -this.negamax(pos, depth - 1, -alpha - 1, -alpha, ply + 1, true);
          if (s > alpha && s < beta && !this.stopped) s = -this.negamax(pos, depth - 1, -beta, -alpha, ply + 1, true);
        }
        pos.unmake();
        if (this.stopped) return 0;
        if (s > best) {
          best = s; bestMove = m;
          if (s > alpha) {
            alpha = s;
            if (s >= beta) {
              if (quiet) {
                if (this.killers[ply * 2] !== m) { this.killers[ply * 2 + 1] = this.killers[ply * 2]; this.killers[ply * 2] = m; }
                const hi = (pos.turn * 8 + ((m >> 22) & 7)) * 128 + ((m >> 7) & 127);
                this.hist[hi] += depth * depth;
                if (this.hist[hi] > 1e6) for (let j = 0; j < this.hist.length; j++) this.hist[j] >>= 1;
              }
              break;
            }
          }
        }
      }
      if (!legal) return inCheck ? -MATE + ply : 0;
      let ts = best;
      if (ts > MATE - 1000) ts += ply; else if (ts < -MATE + 1000) ts -= ply;
      this.ttKey[idx] = pos.hashHi; this.ttMove[idx] = bestMove; this.ttScore[idx] = ts;
      this.ttDepth[idx] = depth; this.ttFlag[idx] = best >= beta ? LOWER : best > origAlpha ? EXACT : UPPER;
      return best;
    }

    /**
     * Search `pos`. opts: depth (max), timeMs, nodes, multiPV.
     * Returns root moves sorted best-first with scores from the mover's view.
     */
    search(pos, opts) {
      opts = opts || {};
      const maxDepth = Math.min(opts.depth || 64, MAX_PLY - 4);
      const timeMs = opts.timeMs || 1000;
      const multiPV = Math.max(1, opts.multiPV || 1);
      this.nodes = 0; this.stopped = false; this.depthDone = 0;
      this.start = Date.now(); this.deadline = this.start + timeMs; this.nodeLimit = opts.nodes || Infinity;
      this.killers.fill(0);
      for (let j = 0; j < this.hist.length; j++) this.hist[j] >>= 2;
      const legal = pos.legalMoves();
      if (!legal.length) return { depth: 0, nodes: 0, moves: [], inCheck: pos.inCheck() };
      let root = legal.map(m => ({ m, score: -INF, exact: false }));
      const sc0 = this.order(pos, legal, 0, 0);
      root.sort((a, b) => sc0[legal.indexOf(b.m)] - sc0[legal.indexOf(a.m)]);
      let done = null;
      for (let d = 1; d <= maxDepth; d++) {
        const res = this.rootSearch(pos, root.map(r => ({ m: r.m, score: -INF, exact: false })), d, multiPV);
        if (this.stopped) break;
        this.depthDone = d;
        root = res;
        done = { depth: d, moves: res };
        const top = res[0].score;
        if (Math.abs(top) > MATE - 1000 && d >= (MATE - Math.abs(top)) + 2 && multiPV === 1) break;
        if (legal.length === 1 && d >= 3) break;
        if (Date.now() - this.start > timeMs * 0.55) break;
        if (this.nodes > this.nodeLimit) break;
      }
      return { depth: done.depth, nodes: this.nodes, moves: done.moves, timeMs: Date.now() - this.start };
    }
    rootSearch(pos, root, depth, multiPV) {
      let alpha = -INF;
      for (let i = 0; i < root.length; i++) {
        const rm = root[i];
        pos.make(rm.m);
        let s;
        if (multiPV === 1) {
          if (i === 0) { s = -this.negamax(pos, depth - 1, -INF, -alpha, 1, true); rm.exact = true; }
          else {
            s = -this.negamax(pos, depth - 1, -alpha - 1, -alpha, 1, true);
            if (s > alpha && !this.stopped) { s = -this.negamax(pos, depth - 1, -INF, -alpha, 1, true); rm.exact = true; }
          }
        } else {
          let floor = -INF;
          if (i >= multiPV) {
            const sc = root.slice(0, i).map(r => r.score).sort((a, b) => b - a);
            floor = sc[multiPV - 1];
          }
          s = -this.negamax(pos, depth - 1, -INF, -floor, 1, true);
          rm.exact = s > floor;
        }
        pos.unmake();
        if (this.stopped) return root;
        rm.score = s;
        if (s > alpha) alpha = s;
      }
      root.sort((a, b) => b.score - a.score);
      return root;
    }
    pv(pos, first, maxLen) {
      const line = [first];
      pos.make(first);
      let n = 1;
      const seen = new Set([pos.hashLo + ':' + pos.hashHi]);
      while (n < (maxLen || 8)) {
        const idx = pos.hashLo & this.mask;
        if (!this.ttFlag[idx] || this.ttKey[idx] !== pos.hashHi) break;
        const m = this.ttMove[idx];
        if (!m || !pos.legalMoves().includes(m)) break;
        pos.make(m); n++; line.push(m);
        const key = pos.hashLo + ':' + pos.hashHi;
        if (seen.has(key)) break;
        seen.add(key);
      }
      for (let i = 0; i < n; i++) pos.unmake();
      return line;
    }
  }

  function mateIn(score) {
    if (Math.abs(score) < MATE - 1000) return 0;
    const plies = MATE - Math.abs(score);
    const moves = Math.ceil(plies / 2);
    return score > 0 ? moves : -moves;
  }

  /**
   * analyze(pos, opts) -> plain, serialisable result:
   *   { depth, nodes, lines: [{ san, from, to, promotion, score, mate, pv: [san...] }] }
   * Scores are in centipawns from the side to move's point of view.
   */
  const shared = { searcher: null };
  function analyze(pos, opts) {
    opts = opts || {};
    if (!shared.searcher) shared.searcher = new Searcher(18);
    const s = shared.searcher;
    const res = s.search(pos, opts);
    const want = opts.multiPV ? Math.min(opts.multiPV, res.moves.length) : 1;
    const legal = pos.legalMoves();
    const lines = res.moves.slice(0, opts.allLines ? res.moves.length : want).map((rm, i) => {
      const obj = pos.toObj(rm.m, legal);
      const pvMoves = i < want ? s.pv(pos, rm.m, opts.pvLength || 8) : [rm.m];
      const sans = [];
      let made = 0;
      for (const m of pvMoves) { sans.push(pos.moveToSan(m)); if (!pos.make(m)) break; made++; }
      for (let k = 0; k < made; k++) pos.unmake();
      return { san: obj.san, from: obj.from, to: obj.to, promotion: obj.promotion, lan: obj.lan, score: rm.score, exact: rm.exact, mate: mateIn(rm.score), pv: sans };
    });
    return { depth: res.depth, nodes: res.nodes, timeMs: res.timeMs, lines, turn: pos.sideToMove(), inCheck: !!res.inCheck };
  }

  function analyzeFrom(startFen, moves, opts) {
    const pos = new Chess(startFen);
    for (const mv of moves || []) if (!pos.move(mv)) break;
    return analyze(pos, opts);
  }

  root.ChessEngine = { Searcher, evaluate, analyze, analyzeFrom, mateIn, MATE, INF };
  if (typeof module === 'object' && module.exports) module.exports = root.ChessEngine;
})(typeof self !== 'undefined' ? self : this);
