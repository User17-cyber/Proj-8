/*
 * Pawn to King — chess rules engine.
 * A complete, rules-accurate move generator on a 0x88 board:
 * castling (with all its conditions), en passant, promotion, check,
 * checkmate, stalemate, threefold repetition, the fifty-move rule and
 * insufficient material. Every move the site shows or suggests comes from
 * legalMoves() below.
 */
(function (root) {
  'use strict';

  const WHITE = 0, BLACK = 1;
  const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
  const F_CAPTURE = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8, F_PROMO = 16;
  const C_WK = 1, C_WQ = 2, C_BK = 4, C_BQ = 8;
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const N_OFF = [-33, -31, -18, -14, 14, 18, 31, 33];
  const B_OFF = [-17, -15, 15, 17];
  const R_OFF = [-16, -1, 1, 16];
  const K_OFF = [-17, -16, -15, -1, 1, 15, 16, 17];
  const PIECE_CHARS = ' pnbrqk';
  const SEE_VAL = [0, 100, 300, 300, 500, 900, 20000];
  const PIECE_NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

  function sqName(sq) { return 'abcdefgh'[sq & 7] + ((sq >> 4) + 1); }
  function sqIndex(name) {
    if (typeof name !== 'string' || name.length !== 2) return -1;
    const f = name.charCodeAt(0) - 97, r = name.charCodeAt(1) - 49;
    if (f < 0 || f > 7 || r < 0 || r > 7) return -1;
    return r * 16 + f;
  }
  function encode(from, to, promo, flags, piece, captured) {
    return from | (to << 7) | (promo << 14) | (flags << 17) | (piece << 22) | (captured << 25);
  }
  const mFrom = m => m & 127;
  const mTo = m => (m >> 7) & 127;
  const mPromo = m => (m >> 14) & 7;
  const mFlags = m => (m >> 17) & 31;
  const mPiece = m => (m >> 22) & 7;
  const mCaptured = m => (m >> 25) & 7;

  // ---- Zobrist keys (deterministic PRNG so hashes are stable) ----
  let seed = 0x2545F491;
  function rand32() {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) | 0;
  }
  const ZP_LO = new Int32Array(16 * 128), ZP_HI = new Int32Array(16 * 128);
  for (let i = 0; i < 16 * 128; i++) { ZP_LO[i] = rand32(); ZP_HI[i] = rand32(); }
  const ZC_LO = new Int32Array(16), ZC_HI = new Int32Array(16);
  for (let i = 0; i < 16; i++) { ZC_LO[i] = rand32(); ZC_HI[i] = rand32(); }
  const ZE_LO = new Int32Array(8), ZE_HI = new Int32Array(8);
  for (let i = 0; i < 8; i++) { ZE_LO[i] = rand32(); ZE_HI[i] = rand32(); }
  const ZS_LO = rand32(), ZS_HI = rand32();

  const CASTLE_MASK = new Uint8Array(128).fill(15);
  CASTLE_MASK[0] = 15 & ~C_WQ; CASTLE_MASK[4] = 15 & ~(C_WK | C_WQ); CASTLE_MASK[7] = 15 & ~C_WK;
  CASTLE_MASK[112] = 15 & ~C_BQ; CASTLE_MASK[116] = 15 & ~(C_BK | C_BQ); CASTLE_MASK[119] = 15 & ~C_BK;

  /** Structural FEN check (board shape, characters, fields). */
  function parseFenFields(fen) {
    if (typeof fen !== 'string') return { ok: false, error: 'FEN must be text.' };
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 2) return { ok: false, error: 'A FEN needs at least the board and the side to move.' };
    const rows = parts[0].split('/');
    if (rows.length !== 8) return { ok: false, error: 'The board part must have 8 ranks separated by "/".' };
    for (const row of rows) {
      let n = 0;
      for (const ch of row) {
        if (/[1-8]/.test(ch)) n += +ch;
        else if (/[pnbrqkPNBRQK]/.test(ch)) n++;
        else return { ok: false, error: 'Unknown character "' + ch + '" in the board.' };
      }
      if (n !== 8) return { ok: false, error: 'Every rank must describe exactly 8 squares.' };
    }
    if (!/^[wb]$/.test(parts[1])) return { ok: false, error: 'Side to move must be "w" or "b".' };
    if (parts[2] && !/^(-|K?Q?k?q?)$/.test(parts[2])) return { ok: false, error: 'Castling field is invalid.' };
    if (parts[3] && !/^(-|[a-h][36])$/.test(parts[3])) return { ok: false, error: 'En passant field is invalid.' };
    if (parts[4] && !/^\d+$/.test(parts[4])) return { ok: false, error: 'Half-move clock must be a number.' };
    if (parts[5] && !/^\d+$/.test(parts[5])) return { ok: false, error: 'Move number must be a number.' };
    return { ok: true, parts };
  }

  class Chess {
    constructor(fen) {
      this.board = new Int8Array(128);
      this.kings = [-1, -1];
      this.stack = [];
      this.hashes = [];
      this.sanList = [];
      this.moveList = [];
      if (!this.load(fen || START_FEN)) throw new Error('Invalid FEN: ' + fen);
    }

    // ------------------------------------------------------------ setup
    load(fen) {
      const v = parseFenFields(fen);
      if (!v.ok) return false;
      const parts = v.parts;
      const b = this.board;
      b.fill(0);
      this.kings = [-1, -1];
      let r = 7, f = 0;
      for (const ch of parts[0]) {
        if (ch === '/') { r--; f = 0; continue; }
        if (ch >= '1' && ch <= '8') { f += +ch; continue; }
        const lower = ch.toLowerCase();
        const t = PIECE_CHARS.indexOf(lower);
        const c = ch === lower ? BLACK : WHITE;
        const sq = r * 16 + f;
        b[sq] = t | (c << 3);
        if (t === KING) this.kings[c] = sq;
        f++;
      }
      this.turn = parts[1] === 'b' ? BLACK : WHITE;
      let cr = 0;
      const cs = parts[2] || '-';
      if (cs.includes('K') && b[4] === KING && b[7] === ROOK) cr |= C_WK;
      if (cs.includes('Q') && b[4] === KING && b[0] === ROOK) cr |= C_WQ;
      if (cs.includes('k') && b[116] === (KING | 8) && b[119] === (ROOK | 8)) cr |= C_BK;
      if (cs.includes('q') && b[116] === (KING | 8) && b[112] === (ROOK | 8)) cr |= C_BQ;
      this.castling = cr;
      this.ep = -1;
      if (parts[3] && parts[3] !== '-') {
        const e = sqIndex(parts[3]);
        // only keep a sensible en-passant square: right rank, pawn that just jumped is there
        if (this.turn === WHITE && (e >> 4) === 5 && b[e - 16] === (PAWN | 8) && !b[e] && !b[e + 16]) this.ep = e;
        if (this.turn === BLACK && (e >> 4) === 2 && b[e + 16] === PAWN && !b[e] && !b[e - 16]) this.ep = e;
      }
      this.half = parseInt(parts[4] || '0', 10) || 0;
      this.full = Math.max(1, parseInt(parts[5] || '1', 10) || 1);
      this.stack = [];
      this.sanList = [];
      this.moveList = [];
      this.computeHash();
      this.hashes = [this.hashLo, this.hashHi];
      this.startFen = this.fen();
      return true;
    }

    clone() {
      const c = new Chess(this.startFen);
      for (const mv of this.moveList) c.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
      return c;
    }

    /** Copy of only the current position (no history). */
    position() { return new Chess(this.fen()); }

    computeHash() {
      let lo = 0, hi = 0;
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        const p = this.board[sq];
        if (p) { lo ^= ZP_LO[p * 128 + sq]; hi ^= ZP_HI[p * 128 + sq]; }
      }
      lo ^= ZC_LO[this.castling]; hi ^= ZC_HI[this.castling];
      if (this.ep !== -1 && this.epHashable()) { lo ^= ZE_LO[this.ep & 7]; hi ^= ZE_HI[this.ep & 7]; }
      if (this.turn === BLACK) { lo ^= ZS_LO; hi ^= ZS_HI; }
      this.hashLo = lo; this.hashHi = hi;
    }

    /** En passant only matters for position identity if a pawn could actually take. */
    epHashable() {
      const e = this.ep, b = this.board;
      if (this.turn === WHITE) {
        return (!((e - 15) & 0x88) && b[e - 15] === PAWN) || (!((e - 17) & 0x88) && b[e - 17] === PAWN);
      }
      return (!((e + 15) & 0x88) && b[e + 15] === (PAWN | 8)) || (!((e + 17) & 0x88) && b[e + 17] === (PAWN | 8));
    }

    /** Lessons use this to keep the same side moving (e.g. "collect the stars"). */
    setTurn(color) {
      const c = color === 'b' || color === BLACK ? BLACK : WHITE;
      this.turn = c;
      this.ep = -1;
      this.stack = []; this.sanList = []; this.moveList = [];
      this.computeHash();
      this.hashes = [this.hashLo, this.hashHi];
      this.startFen = this.fen();
    }

    // ------------------------------------------------------------ attacks
    attacked(sq, by) {
      const b = this.board;
      if (by === WHITE) {
        if (!((sq - 15) & 0x88) && b[sq - 15] === PAWN) return true;
        if (!((sq - 17) & 0x88) && b[sq - 17] === PAWN) return true;
      } else {
        if (!((sq + 15) & 0x88) && b[sq + 15] === (PAWN | 8)) return true;
        if (!((sq + 17) & 0x88) && b[sq + 17] === (PAWN | 8)) return true;
      }
      const n = KNIGHT | (by << 3), k = KING | (by << 3);
      for (let i = 0; i < 8; i++) {
        let t = sq + N_OFF[i];
        if (!(t & 0x88) && b[t] === n) return true;
        t = sq + K_OFF[i];
        if (!(t & 0x88) && b[t] === k) return true;
      }
      const bq = BISHOP | (by << 3), rq = ROOK | (by << 3), q = QUEEN | (by << 3);
      for (let i = 0; i < 4; i++) {
        let off = B_OFF[i], t = sq + off;
        while (!(t & 0x88)) {
          const p = b[t];
          if (p) { if (p === bq || p === q) return true; break; }
          t += off;
        }
        off = R_OFF[i]; t = sq + off;
        while (!(t & 0x88)) {
          const p = b[t];
          if (p) { if (p === rq || p === q) return true; break; }
          t += off;
        }
      }
      return false;
    }

    /** All squares holding pieces of colour `by` that attack `sq` (pins ignored). */
    attackers(sq, by, board) {
      const b = board || this.board, out = [];
      const pawnSrc = by === WHITE ? [sq - 15, sq - 17] : [sq + 15, sq + 17];
      for (const s of pawnSrc) if (!(s & 0x88) && b[s] === (PAWN | (by << 3))) out.push(s);
      for (let i = 0; i < 8; i++) {
        let t = sq + N_OFF[i];
        if (!(t & 0x88) && b[t] === (KNIGHT | (by << 3))) out.push(t);
        t = sq + K_OFF[i];
        if (!(t & 0x88) && b[t] === (KING | (by << 3))) out.push(t);
      }
      for (let i = 0; i < 4; i++) {
        for (const [off, kind] of [[B_OFF[i], BISHOP], [R_OFF[i], ROOK]]) {
          let t = sq + off;
          while (!(t & 0x88)) {
            const p = b[t];
            if (p) {
              if ((p >> 3) === by && ((p & 7) === kind || (p & 7) === QUEEN)) out.push(t);
              break;
            }
            t += off;
          }
        }
      }
      return out;
    }

    inCheck() {
      const k = this.kings[this.turn];
      return k >= 0 && this.attacked(k, this.turn ^ 1);
    }

    // ------------------------------------------------------------ move generation
    genMoves(list, capsOnly) {
      const b = this.board, us = this.turn, them = us ^ 1;
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        const p = b[sq];
        if (!p || (p >> 3) !== us) continue;
        const t = p & 7;
        if (t === PAWN) {
          const dir = us === WHITE ? 16 : -16;
          const startRank = us === WHITE ? 1 : 6;
          const promoRank = us === WHITE ? 7 : 0;
          const to = sq + dir;
          if (!(to & 0x88) && !b[to]) {
            if ((to >> 4) === promoRank) {
              list.push(encode(sq, to, QUEEN, F_PROMO, PAWN, 0));
              if (!capsOnly) {
                list.push(encode(sq, to, ROOK, F_PROMO, PAWN, 0));
                list.push(encode(sq, to, BISHOP, F_PROMO, PAWN, 0));
                list.push(encode(sq, to, KNIGHT, F_PROMO, PAWN, 0));
              }
            } else if (!capsOnly) {
              list.push(encode(sq, to, 0, 0, PAWN, 0));
              if ((sq >> 4) === startRank && !b[to + dir]) list.push(encode(sq, to + dir, 0, F_DOUBLE, PAWN, 0));
            }
          }
          for (const side of [-1, 1]) {
            const c = to + side;
            if (c & 0x88) continue;
            const target = b[c];
            if (target && (target >> 3) === them) {
              const ct = target & 7;
              if ((c >> 4) === promoRank) {
                list.push(encode(sq, c, QUEEN, F_PROMO | F_CAPTURE, PAWN, ct));
                list.push(encode(sq, c, ROOK, F_PROMO | F_CAPTURE, PAWN, ct));
                list.push(encode(sq, c, BISHOP, F_PROMO | F_CAPTURE, PAWN, ct));
                list.push(encode(sq, c, KNIGHT, F_PROMO | F_CAPTURE, PAWN, ct));
              } else list.push(encode(sq, c, 0, F_CAPTURE, PAWN, ct));
            } else if (c === this.ep) {
              list.push(encode(sq, c, 0, F_CAPTURE | F_EP, PAWN, PAWN));
            }
          }
        } else if (t === KNIGHT || t === KING) {
          const offs = t === KNIGHT ? N_OFF : K_OFF;
          for (let i = 0; i < 8; i++) {
            const to = sq + offs[i];
            if (to & 0x88) continue;
            const target = b[to];
            if (!target) { if (!capsOnly) list.push(encode(sq, to, 0, 0, t, 0)); }
            else if ((target >> 3) === them) list.push(encode(sq, to, 0, F_CAPTURE, t, target & 7));
          }
          if (t === KING && !capsOnly) this.genCastles(list, sq);
        } else {
          const dirs = t === BISHOP ? B_OFF : t === ROOK ? R_OFF : K_OFF;
          for (let i = 0; i < dirs.length; i++) {
            const off = dirs[i];
            let to = sq + off;
            while (!(to & 0x88)) {
              const target = b[to];
              if (!target) { if (!capsOnly) list.push(encode(sq, to, 0, 0, t, 0)); }
              else { if ((target >> 3) === them) list.push(encode(sq, to, 0, F_CAPTURE, t, target & 7)); break; }
              to += off;
            }
          }
        }
      }
      return list;
    }

    genCastles(list, sq) {
      const b = this.board, us = this.turn, them = us ^ 1;
      if (us === WHITE && sq === 4) {
        if ((this.castling & C_WK) && !b[5] && !b[6] && b[7] === ROOK &&
          !this.attacked(4, them) && !this.attacked(5, them) && !this.attacked(6, them))
          list.push(encode(4, 6, 0, F_CASTLE, KING, 0));
        if ((this.castling & C_WQ) && !b[3] && !b[2] && !b[1] && b[0] === ROOK &&
          !this.attacked(4, them) && !this.attacked(3, them) && !this.attacked(2, them))
          list.push(encode(4, 2, 0, F_CASTLE, KING, 0));
      } else if (us === BLACK && sq === 116) {
        if ((this.castling & C_BK) && !b[117] && !b[118] && b[119] === (ROOK | 8) &&
          !this.attacked(116, them) && !this.attacked(117, them) && !this.attacked(118, them))
          list.push(encode(116, 118, 0, F_CASTLE, KING, 0));
        if ((this.castling & C_BQ) && !b[115] && !b[114] && !b[113] && b[112] === (ROOK | 8) &&
          !this.attacked(116, them) && !this.attacked(115, them) && !this.attacked(114, them))
          list.push(encode(116, 114, 0, F_CASTLE, KING, 0));
      }
    }

    // ------------------------------------------------------------ make / unmake
    make(m) {
      const b = this.board, us = this.turn, them = us ^ 1;
      const from = m & 127, to = (m >> 7) & 127, flags = (m >> 17) & 31, promo = (m >> 14) & 7;
      const piece = b[from];
      let capSq = to, captured = b[to];
      if (flags & F_EP) { capSq = us === WHITE ? to - 16 : to + 16; captured = b[capSq]; }
      this.stack.push({ m, captured, capSq, castling: this.castling, ep: this.ep, half: this.half, full: this.full, lo: this.hashLo, hi: this.hashHi, isNull: false });
      let lo = this.hashLo, hi = this.hashHi;
      if (this.ep !== -1 && this.epHashable()) { lo ^= ZE_LO[this.ep & 7]; hi ^= ZE_HI[this.ep & 7]; }
      lo ^= ZC_LO[this.castling]; hi ^= ZC_HI[this.castling];
      lo ^= ZP_LO[piece * 128 + from]; hi ^= ZP_HI[piece * 128 + from];
      if (captured) { b[capSq] = 0; lo ^= ZP_LO[captured * 128 + capSq]; hi ^= ZP_HI[captured * 128 + capSq]; }
      const placed = promo ? (promo | (us << 3)) : piece;
      b[from] = 0; b[to] = placed;
      lo ^= ZP_LO[placed * 128 + to]; hi ^= ZP_HI[placed * 128 + to];
      if (flags & F_CASTLE) {
        let rf, rt;
        if (to > from) { rf = from + 3; rt = from + 1; } else { rf = from - 4; rt = from - 1; }
        const rook = b[rf];
        b[rf] = 0; b[rt] = rook;
        lo ^= ZP_LO[rook * 128 + rf] ^ ZP_LO[rook * 128 + rt];
        hi ^= ZP_HI[rook * 128 + rf] ^ ZP_HI[rook * 128 + rt];
      }
      if ((piece & 7) === KING) this.kings[us] = to;
      if (captured && (captured & 7) === KING) this.kings[them] = -1; // only possible in king-less lesson boards
      this.castling &= CASTLE_MASK[from] & CASTLE_MASK[to];
      this.ep = (flags & F_DOUBLE) ? (from + to) >> 1 : -1;
      this.half = ((piece & 7) === PAWN || captured) ? 0 : this.half + 1;
      if (us === BLACK) this.full++;
      this.turn = them;
      lo ^= ZC_LO[this.castling] ^ ZS_LO; hi ^= ZC_HI[this.castling] ^ ZS_HI;
      if (this.ep !== -1 && this.epHashable()) { lo ^= ZE_LO[this.ep & 7]; hi ^= ZE_HI[this.ep & 7]; }
      this.hashLo = lo; this.hashHi = hi;
      this.hashes.push(lo, hi);
      if (this.kings[us] >= 0 && this.attacked(this.kings[us], them)) { this.unmake(); return false; }
      return true;
    }

    unmake() {
      const u = this.stack.pop();
      this.hashes.length -= 2;
      this.turn ^= 1;
      if (u.isNull) {
        this.ep = u.ep; this.half = u.half; this.hashLo = u.lo; this.hashHi = u.hi;
        return;
      }
      const us = this.turn, b = this.board, m = u.m;
      const from = m & 127, to = (m >> 7) & 127, flags = (m >> 17) & 31, promo = (m >> 14) & 7;
      let piece = b[to];
      if (promo) piece = PAWN | (us << 3);
      b[from] = piece; b[to] = 0;
      if (u.captured) {
        b[u.capSq] = u.captured;
        if ((u.captured & 7) === KING) this.kings[us ^ 1] = u.capSq;
      }
      if (flags & F_CASTLE) {
        let rf, rt;
        if (to > from) { rf = from + 3; rt = from + 1; } else { rf = from - 4; rt = from - 1; }
        b[rf] = b[rt]; b[rt] = 0;
      }
      if ((piece & 7) === KING) this.kings[us] = from;
      this.castling = u.castling; this.ep = u.ep; this.half = u.half; this.full = u.full;
      this.hashLo = u.lo; this.hashHi = u.hi;
    }

    makeNull() {
      this.stack.push({ m: 0, isNull: true, ep: this.ep, half: this.half, lo: this.hashLo, hi: this.hashHi });
      let lo = this.hashLo, hi = this.hashHi;
      if (this.ep !== -1 && this.epHashable()) { lo ^= ZE_LO[this.ep & 7]; hi ^= ZE_HI[this.ep & 7]; }
      lo ^= ZS_LO; hi ^= ZS_HI;
      this.ep = -1; this.half++;
      this.turn ^= 1;
      this.hashLo = lo; this.hashHi = hi;
      this.hashes.push(lo, hi);
    }
    unmakeNull() { this.unmake(); }

    legalMoves() {
      const list = [];
      this.genMoves(list, false);
      const out = [];
      for (const m of list) if (this.make(m)) { this.unmake(); out.push(m); }
      return out;
    }

    // ------------------------------------------------------------ draws
    repetitionCount() {
      const n = this.hashes.length / 2, lo = this.hashLo, hi = this.hashHi;
      let c = 0;
      const lim = Math.min(n - 1, this.half);
      for (let i = n - 1; i >= n - 1 - lim; i -= 2) if (this.hashes[2 * i] === lo && this.hashes[2 * i + 1] === hi) c++;
      return c;
    }
    isRepeat() {
      const n = this.hashes.length / 2, lo = this.hashLo, hi = this.hashHi;
      const lim = Math.min(n - 1, this.half);
      for (let i = n - 3; i >= n - 1 - lim; i -= 2) if (this.hashes[2 * i] === lo && this.hashes[2 * i + 1] === hi) return true;
      return false;
    }
    insufficientMaterial() {
      let knights = 0; const bishops = [];
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        const t = this.board[sq] & 7;
        if (!t || t === KING) continue;
        if (t === PAWN || t === ROOK || t === QUEEN) return false;
        if (t === KNIGHT) knights++;
        else bishops.push(((sq >> 4) + (sq & 7)) & 1);
      }
      if (knights + bishops.length <= 1) return true;
      if (knights === 0 && bishops.every(c => c === bishops[0])) return true;
      return false;
    }

    // ------------------------------------------------------------ notation
    moveToSan(m, legal) {
      legal = legal || this.legalMoves();
      const from = m & 127, to = (m >> 7) & 127, flags = (m >> 17) & 31, promo = (m >> 14) & 7;
      const piece = this.board[from] & 7;
      let s;
      if (flags & F_CASTLE) s = to > from ? 'O-O' : 'O-O-O';
      else {
        s = '';
        if (piece !== PAWN) {
          s = 'NBRQK'[piece - 2];
          let ambig = false, sameFile = false, sameRank = false;
          for (const o of legal) {
            if (o === m) continue;
            const of = o & 127;
            if (((o >> 7) & 127) === to && of !== from && (this.board[of] & 7) === piece) {
              ambig = true;
              if ((of & 7) === (from & 7)) sameFile = true;
              if ((of >> 4) === (from >> 4)) sameRank = true;
            }
          }
          if (ambig) {
            if (!sameFile) s += 'abcdefgh'[from & 7];
            else if (!sameRank) s += (from >> 4) + 1;
            else s += sqName(from);
          }
        }
        if (flags & F_CAPTURE) { if (piece === PAWN) s += 'abcdefgh'[from & 7]; s += 'x'; }
        s += sqName(to);
        if (promo) s += '=' + 'NBRQ'[promo - 2];
      }
      if (this.make(m)) {
        if (this.inCheck()) s += this.legalMoves().length ? '+' : '#';
        this.unmake();
      }
      return s;
    }

    sanToMove(san) {
      if (typeof san !== 'string') return 0;
      const clean = s => s.replace(/[+#?!]/g, '').replace(/0/g, 'O').replace('=', '').replace(/e\.?p\.?$/, '').trim();
      const target = clean(san);
      const legal = this.legalMoves();
      for (const m of legal) if (clean(this.moveToSan(m, legal)) === target) return m;
      const u = /^([a-h][1-8])-?([a-h][1-8])([qrbnQRBN])?$/.exec(san.trim());
      if (u) {
        const f = sqIndex(u[1]), t = sqIndex(u[2]);
        const p = u[3] ? 'nbrq'.indexOf(u[3].toLowerCase()) + 2 : QUEEN;
        for (const m of legal) if ((m & 127) === f && ((m >> 7) & 127) === t && (!((m >> 14) & 7) || ((m >> 14) & 7) === p)) return m;
      }
      return 0;
    }

    toObj(m, legal) {
      const from = m & 127, to = (m >> 7) & 127, flags = (m >> 17) & 31, promo = (m >> 14) & 7;
      const p = this.board[from];
      let fl = '';
      if (flags & F_EP) fl += 'e'; else if (flags & F_CAPTURE) fl += 'c';
      if (flags & F_CASTLE) fl += to > from ? 'k' : 'q';
      if (flags & F_DOUBLE) fl += 'b';
      if (flags & F_PROMO) fl += 'p';
      if (!fl) fl = 'n';
      const capT = (flags & F_CAPTURE) ? ((flags & F_EP) ? PAWN : this.board[to] & 7) : 0;
      return {
        from: sqName(from), to: sqName(to), color: 'wb'[p >> 3], piece: PIECE_CHARS[p & 7],
        captured: capT ? PIECE_CHARS[capT] : undefined,
        promotion: promo ? PIECE_CHARS[promo] : undefined,
        flags: fl, san: this.moveToSan(m, legal), lan: sqName(from) + sqName(to) + (promo ? PIECE_CHARS[promo] : ''), m
      };
    }

    // ------------------------------------------------------------ friendly API
    moves(opts) {
      opts = opts || {};
      const legal = this.legalMoves();
      let list = legal;
      if (opts.square) { const s = sqIndex(opts.square); list = legal.filter(m => (m & 127) === s); }
      if (opts.verbose) return list.map(m => this.toObj(m, legal));
      return list.map(m => this.moveToSan(m, legal));
    }

    findMove(input) {
      if (!input) return 0;
      if (typeof input === 'number') return this.legalMoves().includes(input) ? input : 0;
      if (typeof input === 'string') return this.sanToMove(input);
      const f = sqIndex(input.from), t = sqIndex(input.to);
      const promo = input.promotion ? 'nbrq'.indexOf(String(input.promotion).toLowerCase()) + 2 : QUEEN;
      for (const m of this.legalMoves()) {
        if ((m & 127) === f && ((m >> 7) & 127) === t) {
          const mp = (m >> 14) & 7;
          if (!mp || mp === promo) return m;
        }
      }
      return 0;
    }

    move(input) {
      const m = this.findMove(input);
      if (!m) return null;
      const obj = this.toObj(m, this.legalMoves());
      this.make(m);
      this.sanList.push(obj.san);
      this.moveList.push(obj);
      return obj;
    }

    undo() {
      if (!this.moveList.length) return null;
      this.unmake();
      this.sanList.pop();
      return this.moveList.pop();
    }

    history(opts) { return opts && opts.verbose ? this.moveList.slice() : this.sanList.slice(); }

    fen() {
      let s = '';
      for (let r = 7; r >= 0; r--) {
        let e = 0;
        for (let f = 0; f < 8; f++) {
          const p = this.board[r * 16 + f];
          if (!p) { e++; continue; }
          if (e) { s += e; e = 0; }
          const ch = PIECE_CHARS[p & 7];
          s += (p >> 3) ? ch : ch.toUpperCase();
        }
        if (e) s += e;
        if (r) s += '/';
      }
      let c = '';
      if (this.castling & C_WK) c += 'K';
      if (this.castling & C_WQ) c += 'Q';
      if (this.castling & C_BK) c += 'k';
      if (this.castling & C_BQ) c += 'q';
      const ep = this.ep !== -1 && this.epHashable() ? sqName(this.ep) : '-';
      return `${s} ${'wb'[this.turn]} ${c || '-'} ${ep} ${this.half} ${this.full}`;
    }

    get(square) {
      const sq = typeof square === 'string' ? sqIndex(square) : square;
      if (sq < 0) return null;
      const p = this.board[sq];
      return p ? { type: PIECE_CHARS[p & 7], color: 'wb'[p >> 3] } : null;
    }

    /** { square: 'wN', ... } for the board view. */
    pieceMap() {
      const out = {};
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        const p = this.board[sq];
        if (p) out[sqName(sq)] = 'wb'[p >> 3] + PIECE_CHARS[p & 7].toUpperCase();
      }
      return out;
    }

    sideToMove() { return 'wb'[this.turn]; }
    kingSquare(color) { const k = this.kings[color === 'b' ? 1 : 0]; return k >= 0 ? sqName(k) : null; }

    status() {
      const legal = this.legalMoves();
      const check = this.inCheck();
      const hasKings = this.kings[0] >= 0 && this.kings[1] >= 0;
      if (!legal.length) {
        if (check) return { over: true, result: this.turn === WHITE ? '0-1' : '1-0', reason: 'checkmate', winner: 'wb'[this.turn ^ 1], check };
        return { over: true, result: '1/2-1/2', reason: 'stalemate', check };
      }
      if (hasKings && this.insufficientMaterial()) return { over: true, result: '1/2-1/2', reason: 'insufficient', check };
      if (this.half >= 100) return { over: true, result: '1/2-1/2', reason: 'fifty', check };
      if (this.repetitionCount() >= 3) return { over: true, result: '1/2-1/2', reason: 'threefold', check };
      return { over: false, check };
    }
    isCheckmate() { return this.inCheck() && this.legalMoves().length === 0; }
    isStalemate() { return !this.inCheck() && this.legalMoves().length === 0; }

    // ------------------------------------------------------------ helpers for the coach
    /** Static exchange: net material for the side making capture `from`x`to`. */
    see(from, to) {
      const b = Int8Array.from(this.board);
      const gain = [];
      let d = 0;
      let piece = b[from];
      let side = piece >> 3;
      gain[0] = SEE_VAL[b[to] & 7];
      let onSq = SEE_VAL[piece & 7];
      b[from] = 0;
      b[to] = piece;
      while (true) {
        side ^= 1;
        const att = this.attackers(to, side, b);
        if (!att.length) break;
        let best = -1, bestV = 1e9;
        for (const s of att) { const v = SEE_VAL[b[s] & 7]; if (v < bestV) { bestV = v; best = s; } }
        if ((b[best] & 7) === KING && this.attackers(to, side ^ 1, b).length) break; // king can't recapture into protection
        d++;
        gain[d] = onSq - gain[d - 1];
        onSq = bestV;
        b[to] = b[best];
        b[best] = 0;
      }
      while (d > 0) { gain[d - 1] = -Math.max(-gain[d - 1], gain[d]); d--; }
      return gain[0];
    }

    /** Pieces of `color` that the opponent can win by capturing (legal captures only). */
    hangingPieces(color) {
      const c = color === 'b' || color === BLACK ? BLACK : WHITE;
      const them = c ^ 1;
      const probe = new Chess(this.fen());
      if (probe.turn !== them) { if (probe.inCheck()) return []; probe.setTurn(them); }
      const legal = probe.legalMoves();
      const out = [];
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        const p = this.board[sq];
        if (!p || (p >> 3) !== c || (p & 7) === KING) continue;
        let bestGain = 0, by = -1;
        for (const m of legal) {
          if (((m >> 7) & 127) !== sq) continue;
          const g = probe.see(m & 127, sq);
          if (g > bestGain) { bestGain = g; by = m & 127; }
        }
        if (bestGain > 50) out.push({ square: sqName(sq), piece: PIECE_NAMES[p & 7], type: PIECE_CHARS[p & 7], gain: bestGain, by: sqName(by), byPiece: PIECE_NAMES[probe.board[by] & 7] });
      }
      out.sort((a, b) => b.gain - a.gain);
      return out;
    }

    /** Squares attacked by the piece standing on `square` (pseudo-legal reach). */
    reach(square) {
      const sq = sqIndex(square), p = this.board[sq];
      if (!p) return [];
      const t = p & 7, c = p >> 3, out = [];
      if (t === PAWN) {
        for (const o of c === WHITE ? [15, 17] : [-15, -17]) if (!((sq + o) & 0x88)) out.push(sqName(sq + o));
      } else if (t === KNIGHT || t === KING) {
        for (const o of t === KNIGHT ? N_OFF : K_OFF) if (!((sq + o) & 0x88)) out.push(sqName(sq + o));
      } else {
        const dirs = t === BISHOP ? B_OFF : t === ROOK ? R_OFF : K_OFF;
        for (const o of dirs) {
          let to = sq + o;
          while (!(to & 0x88)) { out.push(sqName(to)); if (this.board[to]) break; to += o; }
        }
      }
      return out;
    }
  }

  function validateFen(fen, opts) {
    opts = opts || {};
    const v = parseFenFields(fen);
    if (!v.ok) return v;
    const c = new Chess(fen);
    if (opts.requireKings !== false) {
      let wk = 0, bk = 0;
      for (let sq = 0; sq < 128; sq++) {
        if (sq & 0x88) { sq += 7; continue; }
        if (c.board[sq] === KING) wk++;
        if (c.board[sq] === (KING | 8)) bk++;
        if ((c.board[sq] & 7) === PAWN && ((sq >> 4) === 0 || (sq >> 4) === 7)) return { ok: false, error: 'Pawns cannot stand on the first or last rank.' };
      }
      if (wk !== 1 || bk !== 1) return { ok: false, error: 'Each side needs exactly one king.' };
      const k = c.kings[c.turn ^ 1];
      if (c.attacked(k, c.turn)) return { ok: false, error: 'The side that is not moving is in check — that cannot happen.' };
    }
    return { ok: true };
  }

  const api = {
    Chess, START_FEN, validateFen, sqName, sqIndex,
    WHITE, BLACK, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING,
    F_CAPTURE, F_EP, F_CASTLE, F_DOUBLE, F_PROMO,
    mFrom, mTo, mPromo, mFlags, mPiece, mCaptured, PIECE_NAMES, SEE_VAL
  };
  root.ChessLib = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
