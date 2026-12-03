/*
 * Pawn to King — the coach.
 * Turns engine output into plain-language advice. Every fact the coach states
 * is computed from the actual position (legal captures, static exchange,
 * checks, mate threats, the engine's own principal variation), and every
 * move it recommends is checked against the legal move list first.
 */
(function (root) {
  'use strict';
  const L = root.ChessLib || (typeof require === 'function' ? require('./chess.js') : null);
  const E = root.ChessEngine || (typeof require === 'function' ? require('./engine.js') : null);
  const { Chess, PIECE_NAMES } = L;
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const SIDE = { w: 'White', b: 'Black' };

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function listJoin(a) { return a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  function material(pos) {
    const out = { w: 0, b: 0 };
    const map = pos.pieceMap();
    for (const k in map) out[map[k][0]] += VALUE[map[k][1].toLowerCase()];
    return out;
  }

  /** Map an engine score (mover's view) to a comparable number; mates become large values. */
  function normScore(line) {
    if (line.mate) return line.mate > 0 ? 5000 - line.mate * 10 : -5000 - line.mate * 10;
    return Math.max(-3000, Math.min(3000, line.score));
  }
  function winProb(cp) { return 1 / (1 + Math.pow(10, -cp / 400)); }

  /** Human description of an evaluation given from White's point of view. */
  function describeEval(scoreWhite, mateWhite) {
    if (mateWhite) {
      const side = mateWhite > 0 ? 'White' : 'Black';
      const n = Math.abs(mateWhite);
      return { short: (mateWhite > 0 ? '+' : '-') + 'M' + n, text: `${side} can force checkmate in ${n} move${n > 1 ? 's' : ''}.`, lean: mateWhite > 0 ? 1 : -1 };
    }
    const cp = scoreWhite, a = Math.abs(cp), side = cp > 0 ? 'White' : 'Black';
    const pawns = (a / 100).toFixed(1);
    let text;
    if (a < 40) text = 'The position is about equal.';
    else if (a < 120) text = `${side} is slightly better (about ${pawns} pawns).`;
    else if (a < 300) text = `${side} is clearly better (about ${pawns} pawns).`;
    else text = `${side} is winning (about ${pawns} pawns ahead in value).`;
    return { short: (cp >= 0 ? '+' : '−') + (a / 100).toFixed(1), text, lean: Math.max(-1, Math.min(1, cp / 600)) };
  }

  /** If `color` could move right now, which moves would give checkmate? */
  function mateInOneFor(pos, color) {
    const p = new Chess(pos.fen());
    if (p.sideToMove() !== color) {
      if (p.inCheck()) return [];
      p.setTurn(color);
    }
    const out = [];
    const legal = p.legalMoves();
    for (const m of legal) {
      p.make(m);
      const mate = p.inCheck() && p.legalMoves().length === 0;
      p.unmake();
      if (mate) out.push(p.moveToSan(m, legal));
    }
    return out;
  }

  /**
   * Warnings for the side to move: pieces that can be won, and mate threats.
   * `verify` (optional) is an engine analysis of the same position with the
   * opponent to move and every root move scored (allLines). With it, a piece
   * that only *looks* loose — because taking it would backfire — is reported
   * as safe instead of as a threat.
   */
  function threats(pos, verify) {
    const me = pos.sideToMove(), them = me === 'w' ? 'b' : 'w';
    const out = [];
    let probe = null;
    for (const h of pos.hangingPieces(me)) {
      if (verify && verify.lines && verify.lines.length > 1) {
        const caps = verify.lines.filter(l => l.to === h.square);
        const others = verify.lines.filter(l => l.to !== h.square);
        if (caps.length && others.length) {
          const cap = caps.reduce((a, b) => (normScore(b) > normScore(a) ? b : a));
          if (normScore(cap) < normScore(others[0]) - 80) {
            if (!probe) { probe = new Chess(pos.fen()); probe.setTurn(them); }
            out.push({ kind: 'poisoned', square: h.square, piece: h.piece, text: `Your ${h.piece} on ${h.square} looks loose, but taking it would be a mistake for ${SIDE[them]}: ${trapStory(probe, cap)}` });
            continue;
          }
        }
      }
      out.push({ kind: 'hanging', square: h.square, piece: h.piece, by: h.by, byPiece: h.byPiece,
        text: `Your ${h.piece} on ${h.square} can be captured by the ${h.byPiece} on ${h.by}, and you would lose material.` });
    }
    const mates = mateInOneFor(pos, them);
    if (mates.length && !pos.inCheck()) {
      out.unshift({ kind: 'mate', move: mates[0], text: `Danger! ${SIDE[them]} threatens checkmate with ${mates[0]}.` });
    }
    return out;
  }

  // ================================================================ long-term understanding
  // The coach does not judge a move only by what happens on the next turn. It
  // follows the engine's expected continuation and compares lasting features
  // of the position (king safety, pawn structure, activity, development) so
  // it can recognise sacrifices and explain positional, long-range ideas.
  const N_OFF = [-33, -31, -18, -14, 14, 18, 31, 33];
  const K_OFF = [-17, -16, -15, -1, 1, 15, 16, 17];
  const B_OFF = [-17, -15, 15, 17], R_OFF = [-16, -1, 1, 16];
  const FILES = 'abcdefgh';
  const sqN = i => FILES[i & 7] + ((i >> 4) + 1);
  const other = c => (c === 'w' ? 'b' : 'w');
  const ZONE_W = [0, 1, 2, 2, 3, 5, 0];

  function targetsOf(b, sq, t, c) {
    const out = [];
    if (t === L.PAWN) {
      for (const o of c === 0 ? [15, 17] : [-15, -17]) if (!((sq + o) & 0x88)) out.push(sq + o);
    } else if (t === L.KNIGHT || t === L.KING) {
      for (const o of t === L.KNIGHT ? N_OFF : K_OFF) if (!((sq + o) & 0x88)) out.push(sq + o);
    } else {
      const dirs = t === L.BISHOP ? B_OFF : t === L.ROOK ? R_OFF : K_OFF;
      for (const o of dirs) { let to = sq + o; while (!(to & 0x88)) { out.push(to); if (b[to]) break; to += o; } }
    }
    return out;
  }

  /** Lasting features of the position for both colours. */
  function features(pos) {
    const b = pos.board;
    const pawnRanks = [[], []].map(() => Array.from({ length: 8 }, () => []));
    const pawnAtt = [new Uint8Array(128), new Uint8Array(128)];
    const pieces = [];
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = b[sq];
      if (!p) continue;
      const t = p & 7, c = p >> 3;
      pieces.push({ sq, t, c });
      if (t === L.PAWN) {
        pawnRanks[c][sq & 7].push(sq >> 4);
        for (const x of targetsOf(b, sq, t, c)) pawnAtt[c][x] = 1;
      }
    }
    const zones = [0, 1].map(c => {
      const z = new Uint8Array(128), k = pos.kings[c];
      if (k < 0) return z;
      z[k] = 1;
      for (const o of K_OFF) if (!((k + o) & 0x88)) z[k + o] = 1;
      const fwd = c === 0 ? 32 : -32;
      for (const o of [-1, 0, 1]) if (!((k + fwd + o) & 0x88)) z[k + fwd + o] = 1;
      return z;
    });
    const out = {};
    for (let c = 0; c < 2; c++) {
      const col = 'wb'[c], e = c ^ 1;
      const f = { isolated: [], doubled: [], passed: [], outposts: [], mobility: 0, bishops: 0, undeveloped: 0, rooksOpen: [], kingAttackers: 0, kingUnits: 0, queens: 0 };
      for (let file = 0; file < 8; file++) {
        const rs = pawnRanks[c][file];
        if (!rs.length) continue;
        if (rs.length > 1) f.doubled.push(FILES[file]);
        const adj = (file > 0 && pawnRanks[c][file - 1].length) || (file < 7 && pawnRanks[c][file + 1].length);
        for (const r of rs) {
          if (!adj) f.isolated.push(FILES[file] + (r + 1));
          let passed = true;
          for (let g = Math.max(0, file - 1); g <= Math.min(7, file + 1) && passed; g++) {
            for (const er of pawnRanks[e][g]) if (c === 0 ? er > r : er < r) { passed = false; break; }
          }
          // a pawn behind its own pawn on the same file is not the passer
          if (passed && rs.some(o => (c === 0 ? o > r : o < r))) passed = false;
          if (passed) f.passed.push({ square: FILES[file] + (r + 1), adv: c === 0 ? r : 7 - r });
        }
      }
      const k = pos.kings[c];
      const kf = k & 7, kr = k >> 4;
      f.kingSquare = k >= 0 ? sqN(k) : null;
      f.kingAdvance = c === 0 ? kr : 7 - kr;
      f.castled = f.kingAdvance === 0 && (kf >= 6 || kf <= 2);
      f.canCastle = !!(pos.castling & (c === 0 ? 3 : 12));
      let shield = 0, open = 0;
      const dir = c === 0 ? 1 : -1;
      for (let file = Math.max(0, kf - 1); file <= Math.min(7, kf + 1); file++) {
        if (pawnRanks[c][file].some(r => (r - kr) * dir >= 1 && (r - kr) * dir <= 2)) shield++;
        if (!pawnRanks[c][file].length) open++;
      }
      // pawn cover only means something once the king has left the central files
      f.sheltered = kf <= 2 || kf >= 5;
      f.shield = f.sheltered ? shield : 3; f.openNearKing = f.sheltered ? open : 0;
      f.center = [0x33, 0x34, 0x43, 0x44].filter(x => b[x] === (L.PAWN | (c << 3))).length;
      const homeMinors = c === 0 ? { 1: L.KNIGHT, 6: L.KNIGHT, 2: L.BISHOP, 5: L.BISHOP } : { 113: L.KNIGHT, 118: L.KNIGHT, 114: L.BISHOP, 117: L.BISHOP };
      for (const pc of pieces) {
        if (pc.c === c) {
          if (pc.t === L.BISHOP) f.bishops++;
          if (pc.t === L.QUEEN) f.queens++;
          if (homeMinors[pc.sq] === pc.t) f.undeveloped++;
          if (pc.t === L.ROOK && !pawnRanks[c][pc.sq & 7].length) f.rooksOpen.push(FILES[pc.sq & 7]);
          if (pc.t === L.KNIGHT) {
            const r = pc.sq >> 4, file = pc.sq & 7;
            const deep = c === 0 ? r >= 4 : r <= 3;
            let safe = true;
            for (const g of [file - 1, file + 1]) if (g >= 0 && g <= 7 && pawnRanks[e][g].some(er => (c === 0 ? er > r : er < r))) safe = false;
            if (deep && safe && pawnAtt[c][pc.sq]) f.outposts.push(sqN(pc.sq));
          }
          if (pc.t !== L.PAWN && pc.t !== L.KING) {
            for (const x of targetsOf(b, pc.sq, pc.t, c)) if ((!b[x] || (b[x] >> 3) !== c) && !pawnAtt[e][x]) f.mobility++;
          }
        } else if (pc.t !== L.KING && pc.t !== L.PAWN) {
          // enemy pieces bearing down on this king's zone
          let hits = 0;
          for (const x of targetsOf(b, pc.sq, pc.t, pc.c)) if (zones[c][x]) hits++;
          if (hits) { f.kingAttackers++; f.kingUnits += hits * ZONE_W[pc.t]; }
        }
      }
      out[col] = f;
    }
    return out;
  }

  function matFor(pos, color) { const m = material(pos); return color === 'w' ? m.w - m.b : m.b - m.w; }

  /** Best immediate SEE gain for the side to move (to settle a line that ends mid-exchange). */
  function pendingGain(pos) {
    if (pos.status().over) return 0;
    const h = pos.hangingPieces(other(pos.sideToMove()));
    return h.length ? Math.round(h[0].gain / 100) : 0;
  }

  /**
   * Play `pv` (SAN list) from `pos` and track material from the mover's view.
   * Returns per-ply material change, checks given by the mover, and the end position.
   */
  function walkLine(pos, pv, maxPly) {
    const me = pos.sideToMove();
    const p = new Chess(pos.fen());
    const start = matFor(p, me);
    const seq = [], played = [];
    let checks = 0, oppChecks = 0;
    for (let i = 0; i < Math.min(pv.length, maxPly || 10); i++) {
      const mv = p.move(pv[i]);
      if (!mv) break;
      played.push(mv.san);
      if (p.inCheck()) { if (i % 2 === 0) checks++; else oppChecks++; }
      seq.push(matFor(p, me) - start);
    }
    let end = seq.length ? seq[seq.length - 1] : 0;
    const g = pendingGain(p);
    end += p.sideToMove() === me ? g : -g;
    return { me, seq, played, checks, oppChecks, end: end, min: Math.min(0, ...seq), pos: p };
  }

  /** What one side gains in the long run going from `a` to `b` (positions), as plain phrases. */
  function compensation(a, b, me, checks, voice) {
    // voice 'they' describes the gains of the *other* player, speaking to `me`'s opponent
    const Y = voice === 'they';
    const your = Y ? 'their' : 'your', their = Y ? 'your' : 'their', you = Y ? 'they' : 'you', youAre = Y ? 'they are' : 'you are', themW = Y ? 'you' : 'them';
    const them = other(me), f0 = features(a), f1 = features(b);
    const T0 = f0[them], T1 = f1[them], M0 = f0[me], M1 = f1[me];
    const out = [];
    if (b.isCheckmate()) return ['it ends in checkmate'];
    if (T1.kingAttackers >= 2 && T1.kingUnits >= T0.kingUnits + 3 && M1.queens) out.push(`${your} pieces close in on ${their} king (${T1.kingAttackers} of them aim at the squares around it)`);
    if (T1.kingAdvance > T0.kingAdvance) out.push(`${their} king is dragged out into the open`);
    else if (T1.shield < T0.shield) out.push(`${their} king loses its pawn cover`);
    if (T0.canCastle && !T1.canCastle && !T1.castled) out.push(`${their} king can no longer castle and is stuck in the center`);
    if (T1.openNearKing > T0.openNearKing && M1.queens && (T1.castled || T1.kingAttackers >= 1)) out.push(`lines open up toward ${their} king`);
    if (M1.center - T1.center >= (M0.center - T0.center) + 1 && M1.center >= 2) out.push(`${you} get a strong pawn center`);
    const dev = T1.undeveloped - M1.undeveloped;
    if (b.full <= 20 && dev >= 2) out.push(`${youAre} well ahead in development (${dev} more pieces in play)`);
    if (checks >= 2) out.push(`${you} keep the initiative — the checks give ${themW} no time for ${their} own plans`);
    const mob0 = M0.mobility - T0.mobility, mob1 = M1.mobility - T1.mobility;
    if (mob1 - mob0 >= 6 && mob1 > 4) out.push(`${your} pieces become far more active`);
    const newPassed = M1.passed.filter(x => !M0.passed.some(y => y.square[0] === x.square[0]) || x.adv >= 5).sort((x, y) => y.adv - x.adv);
    if (newPassed.length && newPassed[0].adv >= 3) out.push(`${you} get a dangerous passed pawn on ${newPassed[0].square}`);
    if (T1.isolated.length + T1.doubled.length >= T0.isolated.length + T0.doubled.length + 2) out.push(`${their} pawns are left weak and scattered`);
    if (M1.outposts.length > M0.outposts.length) out.push(`${your} knight gets a strong outpost on ${M1.outposts[M1.outposts.length - 1]}`);
    return out;
  }

  /** The long-term price `me` pays in position `b` compared with position `a` (e.g. best line vs played line). */
  function longTermCosts(a, b, me) {
    const them = other(me), fa = features(a), fb = features(b);
    const A = fa[me], B = fb[me], TA = fa[them], TB = fb[them];
    const out = [];
    if ((B.kingAttackers >= 2 && B.kingUnits >= A.kingUnits + 4) || B.shield < A.shield || (B.openNearKing > A.openNearKing && TB.queens)) out.push('your king becomes easier to attack');
    if (A.canCastle && !B.canCastle && !B.castled) out.push('your king loses the right to castle');
    const newWeak = B.isolated.length + B.doubled.length - (A.isolated.length + A.doubled.length);
    if (newWeak >= 1) out.push(`it leaves you with weak pawns (${[...B.doubled.map(f => 'doubled ' + f + '-pawns'), ...B.isolated.filter(x => !A.isolated.includes(x)).map(x => 'isolated ' + x)].slice(0, 2).join(', ')})`.replace(' ()', ''));
    const theirPassed = TB.passed.filter(x => !TA.passed.some(y => y.square === x.square) && x.adv >= 3);
    if (theirPassed.length) out.push(`it gives them a passed pawn on ${theirPassed[0].square}`);
    if ((B.mobility - TB.mobility) <= (A.mobility - TA.mobility) - 8) out.push('your pieces end up passive while theirs become active');
    if (TB.outposts.length > TA.outposts.length) out.push(`their knight gets a strong outpost on ${TB.outposts[TB.outposts.length - 1]}`);
    if (A.bishops >= 2 && B.bishops < 2 && TB.bishops >= TA.bishops) out.push('you give up the bishop pair');
    return out;
  }

  /** Engine line for the side that just moved, built from the analysis of the position after the move. */
  function lineAfter(san, post) {
    const r = post && post.lines && post.lines[0];
    if (!r) return { san, pv: [san], score: 0, mate: 0 };
    return { san, pv: [san].concat(r.pv), score: -r.score, mate: r.mate ? -r.mate : 0 };
  }

  /** Quick, short search used to see what happens if a sacrifice is accepted. */
  function quickLine(pos, ms) {
    if (!E || pos.status().over) return null;
    const r = E.analyze(new Chess(pos.fen()), { timeMs: ms || 150, pvLength: 8 });
    return r.lines[0] || null;
  }

  /**
   * Is `mv` (played from `pos`, best line `line`) a sacrifice? If so, describe
   * what the material buys: mate, getting it back, or lasting compensation.
   */
  function sacrificeInfo(pos, mv, line) {
    const me = pos.sideToMove();
    const after = new Chess(pos.fen());
    after.move(mv.san);
    if (after.isCheckmate() || mv.promotion) return null;
    // material this move puts (or leaves) en prise, biggest first
    // (a capturing piece that can be taken back is judged by the exchange balance below instead)
    const offered = after.hangingPieces(me).filter(h => h.gain >= 90 && !(mv.captured && h.square === mv.to));
    let given = offered.length ? offered[0].gain : 0, what = offered.length ? `your ${offered[0].piece}` : '';
    if (mv.captured && !mv.flags.includes('e')) {
      const net = pos.see(L.sqIndex(mv.from), L.sqIndex(mv.to));
      if (net <= -180 && -net > given) {
        given = -net;
        what = mv.piece === 'r' && 'nb'.includes(mv.captured) ? 'the exchange (your rook for their minor piece)' : `your ${NAME[mv.piece]} for their ${NAME[mv.captured]}`;
      }
    }
    // material that really stays given up in the main line (not an immediate recapture)
    const stayDownOf = w => {
      let d = 0;
      for (let i = 1; i < Math.min(w.seq.length, 5); i += 2) {
        const nextMine = i + 1 < w.seq.length ? w.seq[i + 1] : w.end;
        d = Math.max(d, -Math.max(w.seq[i], nextMine));
      }
      return d;
    };
    let w = line && line.pv ? walkLine(pos, line.pv, 10) : null;
    let stayDown = w ? stayDownOf(w) : 0;
    if (given < 90 && stayDown < 2) return null;
    if (w && line.pv.length < 6) {
      // extend a short engine line so claims about material "staying down" rest on enough moves
      const more = !w.pos.status().over ? quickLine(w.pos, 150) : null;
      if (more) { w = walkLine(pos, w.played.concat(more.pv), 10); stayDown = w ? stayDownOf(w) : 0; }
    }
    if (stayDown >= 2 && stayDown * 100 > given) { given = stayDown * 100; if (!what) what = `${stayDown} points of material`; }
    if (given < 90) return null;
    if (!what) return null;
    const pts = Math.round(given / 100);
    const info = { points: pts, piece: offered[0] ? offered[0].piece : NAME[mv.piece], square: offered[0] ? offered[0].square : mv.to, what, kind: null, text: '', comp: [] };
    const sound = !!line && (line.mate > 0 || line.score > -100);
    if (line && line.mate > 0) {
      info.kind = 'mate';
      info.text = `A sacrifice! You give up ${what}, but it leads to a forced checkmate: ${line.pv.slice(0, line.mate * 2 - 1).join(' ')}.`;
      return info;
    }
    const parts = [];
    // 1) the biggest offer is declined in the main line: what if they take it?
    const top = offered[0];
    const reply1 = w && w.played[1] ? after.findMove(w.played[1]) : 0;
    const replyTakesTop = top && reply1 && after.toObj(reply1, after.legalMoves()).to === top.square;
    if (top && !replyTakesTop) {
      const taker = new Chess(after.fen());
      const capMove = taker.moves({ verbose: true }).filter(m => m.to === top.square).sort((x, y) => VALUE[x.piece] - VALUE[y.piece])[0];
      if (capMove) {
        taker.move(capMove.san);
        const reply = quickLine(taker, 200);
        if (reply) {
          const w2 = walkLine(taker, reply.pv, 8);
          const seqTxt = [capMove.san].concat(w2.played.slice(0, 4)).join(' ');
          const back = top.gain / 100;
          if (reply.mate > 0) parts.push(`It leaves ${what} hanging on purpose — it is bait: if they take with ${capMove.san}, then ${reply.pv.slice(0, reply.mate * 2 - 1).join(' ')} is checkmate.`);
          else if (w2.end >= back - 0.5) parts.push(`It leaves ${what} on ${top.square} where it can be taken — on purpose. If they grab it (${seqTxt}), you win the material back${w2.end > back + 0.5 ? ' with interest' : ''}.`);
          else {
            const comp = compensation(after, w2.pos, me, w2.oppChecks);
            parts.push(`It offers ${what} on ${top.square}. If they take it (${seqTxt}), ${comp.length ? comp.slice(0, 2).join(', and ') : 'you get active play in return'}.`);
          }
          if (w && w.played[1]) parts.push(`Their best is to decline with ${w.played[1]}${w.end >= 1 ? `, and after ${w.played.slice(0, 5).join(' ')} you still come out ahead` : ''}.`);
        }
      }
      info.kind = sound ? 'offer' : 'unsound';
    }
    // 2) the material is taken in the main line
    if (!parts.length && w && (stayDown >= 1 || replyTakesTop || (mv.captured && given >= 180))) {
      if (w.end >= -0.5) {
        info.kind = 'temporary';
        parts.push(`A sacrifice that pays off: you give up ${what}, but after ${w.played.slice(0, 6).join(' ')} you win the material back${w.end >= 1 ? ' and come out ahead' : ''}.`);
      } else {
        info.comp = compensation(pos, w.pos, me, w.checks);
        info.kind = sound ? 'real' : 'unsound';
        const gambit = pos.full <= 12 && pts <= 2;
        const why = info.comp.length ? info.comp.slice(0, 2).join(', and ')
          : gambit ? 'you gain time to develop your pieces and fight for the center — the idea behind every gambit'
          : 'the computer sees enough long-term pressure to make up for it';
        const lasting = w.played.length >= 4;
        if (sound) parts.push(`A real sacrifice: you give up ${what}${lasting ? ` for good (${w.played.slice(0, 4).join(' ')})` : ''}, but in return ${why}. The reward is long-term, not material.`);
        else parts.push(`A sacrifice: you give up ${what}.${info.comp.length ? ` You do get something for it (${listJoin(info.comp.slice(0, 2))}), but` : ' But'} the computer does not think it is enough.`);
      }
    }
    if (!parts.length) {
      info.kind = info.kind || (sound ? 'offer' : 'unsound');
      parts.push(`A bold move: it gives up ${what}, but the computer likes what you get in return.`);
    }
    if (info.kind === 'unsound' && !/not think it is enough/.test(parts.join(' '))) parts.push('Careful though — the computer is not convinced it works.');
    info.text = parts.join(' ');
    return info;
  }

  /** Positional, longer-term reasons a quiet (or trading) move is useful. */
  function positionalReasons(pos, after, mv, line) {
    const me = pos.sideToMove(), them = other(me);
    const f0 = features(pos), f1 = features(after);
    const M0 = f0[me], M1 = f1[me], T0 = f0[them], T1 = f1[them];
    const out = [];
    const file = mv.to[0];
    if (mv.piece === 'r' && M1.rooksOpen.includes(file) && !M0.rooksOpen.includes(mv.from[0]) && mv.from[0] !== file) {
      const fileIdx = FILES.indexOf(file);
      const anyPawn = after.board.some((p, i) => !(i & 0x88) && p && (p & 7) === L.PAWN && (i & 7) === fileIdx);
      out.push(`It puts your rook on the ${anyPawn ? 'half-open' : 'open'} ${file}-file, where it can press down the whole file.`);
    }
    const opened = M1.rooksOpen.filter(f => !M0.rooksOpen.includes(f) && f !== file);
    if (opened.length) out.push(`It opens the ${opened[0]}-file for your rook.`);
    const newPassed = M1.passed.filter(x => !M0.passed.some(y => y.square[0] === x.square[0]));
    if (newPassed.length) out.push(`It creates a passed pawn on ${newPassed[0].square} — no enemy pawn can stop it, so it can become a queen later.`);
    else if (mv.piece === 'p' && M0.passed.some(x => x.square === mv.from)) out.push('It pushes your passed pawn closer to promotion.');
    if (mv.piece === 'n' && M1.outposts.includes(mv.to)) out.push(`It plants your knight on an outpost on ${mv.to}: a pawn protects it and no enemy pawn can ever chase it away.`);
    if (T1.isolated.length + T1.doubled.length > T0.isolated.length + T0.doubled.length) out.push('It leaves them with weak (doubled or isolated) pawns that can become targets later.');
    if (T0.bishops >= 2 && T1.bishops < 2 && mv.captured === 'b') out.push('It takes away their bishop pair.');
    if (T1.kingAttackers >= 2 && T1.kingUnits >= T0.kingUnits + 3 && M1.queens) out.push('It adds a piece to the pressure on their king.');
    if (T0.mobility - T1.mobility >= 5 && !mv.captured) out.push(`It restricts their pieces — they lose ${T0.mobility - T1.mobility} safe squares.`);
    // clearing the way to castle
    if (M1.canCastle && !mv.captured && (mv.piece === 'n' || mv.piece === 'b' || mv.piece === 'q')) {
      const rank = me === 'w' ? '1' : '8';
      if (mv.from[1] === rank && 'fg'.includes(mv.from[0]) && (pos.castling & (me === 'w' ? 1 : 4))) {
        const between = ['f', 'g'].every(f => f + rank === mv.from || !after.get(f + rank));
        if (between) out.push('It clears the way so you can castle kingside next.');
      } else if (mv.from[1] === rank && 'bcd'.includes(mv.from[0]) && (pos.castling & (me === 'w' ? 2 : 8))) {
        if (['b', 'c', 'd'].every(f => !after.get(f + rank))) out.push('It clears the way so you can castle queenside.');
      }
    }
    if (M1.shield > M0.shield && mv.piece === 'p') out.push('It strengthens the pawn cover in front of your king.');
    if (mv.captured && Math.abs(pos.see(L.sqIndex(mv.from), L.sqIndex(mv.to))) <= 50 && matFor(pos, me) >= 2) out.push('You are ahead in material, so trading pieces brings you closer to a winning endgame.');
    // where the plan leads over the next few moves
    if (line && line.pv && line.pv.length >= 4) {
      const w = walkLine(pos, line.pv, 8);
      const fe = features(w.pos)[me];
      const adv = fe.passed.sort((x, y) => y.adv - x.adv)[0];
      if (adv && adv.adv >= 5 && !M1.passed.some(x => x.adv >= 5)) out.push(`Looking ahead (${w.played.slice(0, 5).join(' ')}), your passed pawn reaches ${adv.square}.`);
      else if (!w.pos.isCheckmate()) {
        const ft = features(w.pos)[them];
        if (ft.kingAttackers >= 3 && ft.kingUnits >= T1.kingUnits + 5 && fe.queens) out.push(`Looking ahead (${w.played.slice(0, 5).join(' ')}), your pieces gather around their king.`);
      }
    }
    return out;
  }

  /** When material and evaluation disagree, explain why (scoreWhite in centipawns). */
  function balanceNote(pos, scoreWhite) {
    const m = material(pos), d = m.w - m.b;
    if (Math.abs(d) < 2) return '';
    const up = d > 0 ? 'w' : 'b', down = other(up);
    const evalDown = up === 'w' ? -scoreWhite : scoreWhite; // from the side that is behind in material
    if (evalDown < -60) return '';
    const f = features(pos), A = f[down], B = f[up];
    const why = [];
    if (B.kingAttackers >= 2 && B.kingUnits >= 8 && A.queens) why.push(`${SIDE[down]}'s pieces are swarming around the ${SIDE[up]} king`);
    else if (B.shield <= 1 && B.kingAdvance > 0 && A.queens) why.push(`the ${SIDE[up]} king is exposed`);
    if (!B.castled && !B.canCastle && B.kingAdvance <= 1 && 'cdef'.includes((B.kingSquare || 'a')[0]) && A.queens) why.push(`the ${SIDE[up]} king is stuck in the center`);
    if (B.undeveloped - A.undeveloped >= 2) why.push(`${SIDE[down]} is ahead in development`);
    const pp = A.passed.sort((x, y) => y.adv - x.adv)[0];
    if (pp && pp.adv >= 4) why.push(`${SIDE[down]} has a dangerous passed pawn on ${pp.square}`);
    if (A.mobility - B.mobility >= 10) why.push(`${SIDE[down]}'s pieces are much more active`);
    const lead = evalDown > 60 ? `${SIDE[down]} is actually better` : 'the position is roughly balanced';
    return `${SIDE[up]} is ahead by ${Math.abs(d)} point${Math.abs(d) > 1 ? 's' : ''} of material, but ${lead}${why.length ? ': ' + listJoin(why.slice(0, 2)) : ' — the extra material is hard to use here'}.`;
  }

  /** Why grabbing material with `capLine` (from `pos`, the grabber to move) backfires, told to the defender. */
  function trapStory(pos, capLine) {
    let pv = capLine.pv && capLine.pv.length > 1 ? capLine.pv : [capLine.san];
    if (pv.length < 3) {
      // non-top engine lines carry only their first move: find the punishment
      const p = new Chess(pos.fen());
      if (p.move(pv[0])) { const q = quickLine(p, 150); if (q) pv = [pv[0]].concat(q.pv); }
    }
    if (capLine.mate < 0) return `after ${pv.slice(0, -capLine.mate * 2).join(' ')} they would be checkmated.`;
    const w = walkLine(pos, pv, 8);
    const shown = w.played.slice(0, 5).join(' ');
    if (w.end <= 0.5) return `after ${shown} you win the material back${w.end <= -1 ? ' with interest' : ''}.`;
 const comp = compensation(pos, w.pos, other(pos.sideToMove()), w.oppChecks);
    return `after ${shown}, ${comp.length ? comp[0] : 'you get strong counterplay'}.`;
  }

  /**
   * The side to move could win material with `captureSan`, but `reply` (the
   * opponent's best answer after the capture) shows it is a trap. Explain it.
   */
  function trapWarning(pos, captureSan, reply) {
    const p = new Chess(pos.fen());
    const cap = p.move(captureSan);
    if (!cap || !reply) return '';
    const what = `the ${NAME[cap.captured] || 'piece'} on ${cap.to}`;
    if (reply.mate > 0) return `Careful! ${cap0(what)} is bait — after ${cap.san} ${reply.pv.slice(0, reply.mate * 2 - 1).join(' ')} you would be checkmated.`;
    const w = walkLine(pos, [cap.san].concat(reply.pv), 9);
    const line = w.played.slice(0, 6).join(' ');
    if (w.end <= 0.5) return `Careful! ${cap0(what)} looks free, but it is a trap: after ${line} they win the material back${w.end <= -1 ? ' and more' : ''}.`;
    // compensation for the opponent, measured from just after the capture, in the third person
    const comp = compensation(p, w.pos, other(pos.sideToMove()), w.oppChecks, 'they');
    return `Careful! ${cap0(what)} looks free, but taking it is risky: after ${line}${comp.length ? ', ' + comp[0] : ' they get a strong attack'}.`;
  }
  function cap0(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function attackedTargets(pos, square, color) {
    // enemy pieces the piece on `square` now attacks
    const out = [];
    for (const s of pos.reach(square)) {
      const pc = pos.get(s);
      if (pc && pc.color !== color) out.push({ square: s, type: pc.type });
    }
    return out;
  }

  /**
   * Explain why `san` is a good move in `pos` (side to move plays it).
   * `line` is the engine line for that move (optional) to mention forced mates.
   */
  function explainMove(pos, san, line) {
    const me = pos.sideToMove(), them = me === 'w' ? 'b' : 'w';
    const m = pos.findMove(san);
    if (!m) return { ok: false, reasons: ['That move is not legal here.'] };
    const legal = pos.legalMoves();
    const mv = pos.toObj(m, legal);
    const reasons = [];
    const after = new Chess(pos.fen());
    after.move(mv.san);
    const pieceName = NAME[mv.piece];

    if (after.isCheckmate()) return { ok: true, san: mv.san, mv, headline: 'Checkmate!', reasons: ['It attacks the king and there is no way to escape, block or capture — the game is won.'] };
    const sac = sacrificeInfo(pos, mv, line);
    if (sac) reasons.push(sac.text);
    else if (line && line.mate > 0) reasons.push(`It starts a forced checkmate in ${line.mate} move${line.mate > 1 ? 's' : ''}: ${line.pv.slice(0, line.mate * 2 - 1).join(' ')}.`);

    if (mv.flags.includes('k') || mv.flags.includes('q')) reasons.push('Castling tucks your king into safety behind its pawns and brings a rook toward the middle.');
    if (mv.promotion) reasons.push(`The pawn reaches the last rank and becomes a ${NAME[mv.promotion]}.`);

    if (mv.captured) {
      const fromIdx = L.sqIndex(mv.from), toIdx = L.sqIndex(mv.to);
      const net = mv.flags.includes('e') ? 100 : pos.see(fromIdx, toIdx);
      const capName = NAME[mv.captured];
      if (mv.flags.includes('e')) reasons.push('It captures en passant — taking the pawn that just jumped two squares past yours.');
      else if (net >= VALUE[mv.captured] * 100 - 20 && net > 0) reasons.push(`It wins a ${capName} for free — nothing can safely take back.`);
      else if (net > 50) reasons.push(`It captures the ${capName} and comes out ahead even after the trades (about +${Math.round(net / 100)}).`);
      else if (net >= -50) reasons.push(`It trades your ${pieceName} for their ${capName} — an even exchange.`);
    }

    // escaping danger / defending
    const hangBefore = pos.hangingPieces(me);
    const hangAfter = after.hangingPieces(me);
    const wasHanging = hangBefore.find(h => h.square === mv.from);
    if (wasHanging && !hangAfter.find(h => h.square === mv.to) && !sac) reasons.push(`It moves your ${pieceName} out of danger — it was under attack on ${mv.from}.`);
    for (const h of hangBefore) {
      if (h.square === mv.from || (mv.captured && h.by === mv.to)) continue;
      if (!hangAfter.find(x => x.square === h.square)) reasons.push(`It keeps your ${h.piece} on ${h.square} safe.`);
    }
    if (mv.captured) {
      for (const h of hangBefore) if (h.by === mv.to) reasons.push(`It removes the ${NAME[mv.captured]} that was attacking your ${h.piece}.`);
    }

    // stopping a mate threat
    const theirMates = mateInOneFor(pos, them);
    if (theirMates.length && !pos.inCheck() && !mateInOneFor(after, them).length) reasons.push(`It stops the checkmate threat ${theirMates[0]}.`);

    // check, forks, threats
    const check = after.inCheck();
    const targets = attackedTargets(after, mv.to, me).filter(t => t.type !== 'k');
    const valuable = targets.filter(t => {
      if (VALUE[t.type] > VALUE[mv.promotion || mv.piece]) return true;
      const att = after.attackers(L.sqIndex(t.square), them === 'w' ? 0 : 1);
      return att.length === 0;
    }).sort((a, b) => VALUE[b.type] - VALUE[a.type]);
    if (check && valuable.length) reasons.push(`Check — and it also attacks the ${NAME[valuable[0].type]} on ${valuable[0].square}. That is a fork: they must save the king first.`);
    else if (valuable.length >= 2) reasons.push(`A fork! The ${pieceName} attacks the ${NAME[valuable[0].type]} on ${valuable[0].square} and the ${NAME[valuable[1].type]} on ${valuable[1].square} at the same time.`);
    else if (check) reasons.push('It gives check, so your opponent has to deal with the king right away.');
    else if (valuable.length === 1 && !mv.captured) reasons.push(`It attacks the ${NAME[valuable[0].type]} on ${valuable[0].square}.`);

    const ourMates = mateInOneFor(after, me);
    if (!check && ourMates.length) reasons.push(`It threatens checkmate next move with ${ourMates[0]}.`);

    // opening ideas
    if (pos.full <= 12 && !mv.captured) {
      const backRank = me === 'w' ? '1' : '8';
      if ((mv.piece === 'n' || mv.piece === 'b') && mv.from[1] === backRank) reasons.push(`It develops your ${pieceName} off the back rank so it can join the game.`);
      if (mv.piece === 'p' && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(mv.to)) reasons.push('It claims space in the center of the board.');
    }

    // longer-term, positional reasons
    for (const r of positionalReasons(pos, after, mv, line)) if (reasons.length < 5) reasons.push(r);

    if (!reasons.length) {
      const before = pos.reach(mv.from).length, nowReach = after.reach(mv.to).length;
      if (mv.piece !== 'p' && mv.piece !== 'k' && nowReach > before) reasons.push(`It makes your ${pieceName} more active: it now reaches ${nowReach} squares instead of ${before}.`);
      else if (mv.piece === 'p') reasons.push('A useful pawn move that improves your structure and gains space.');
      else if (mv.piece === 'k' && pos.full > 30) reasons.push('In the endgame the king is a strong piece — bring it toward the action.');
      else reasons.push('It quietly improves your position while keeping everything protected.');
    }
    if (line && line.pv && line.pv.length > 2 && !(line.mate > 0)) reasons.push(`Likely continuation: ${line.pv.slice(0, 5).join(' ')}.`);
    const headline = sac ? 'Sacrifice!' : after.inCheck() ? 'Check!' : mv.captured ? 'Capture' : (mv.flags.includes('k') || mv.flags.includes('q')) ? 'Castle' : 'Good idea';
    return { ok: true, san: mv.san, mv, headline, reasons, sacrifice: sac };
  }

  function grade(lossPct, isBest) {
    if (isBest) return { key: 'best', label: 'Best move', tone: 'great' };
    if (lossPct <= 2) return { key: 'excellent', label: 'Excellent', tone: 'great' };
    if (lossPct <= 6) return { key: 'good', label: 'Good move', tone: 'good' };
    if (lossPct <= 12) return { key: 'inaccuracy', label: 'Inaccuracy', tone: 'meh' };
    if (lossPct <= 22) return { key: 'mistake', label: 'Mistake', tone: 'bad' };
    return { key: 'blunder', label: 'Blunder', tone: 'bad' };
  }

  /** Describe what the opponent's best reply achieves. */
  function describeReply(posAfter, reply, costs) {
    if (!reply) return '';
    if (reply.mate > 0) return reply.mate === 1 ? `It allows checkmate: ${reply.san}.` : `It lets your opponent force checkmate in ${reply.mate} (starting with ${reply.san}).`;
    const p = new Chess(posAfter.fen());
    const start = material(p);
    const mover = p.sideToMove();
    const victimColor = mover === 'w' ? 'b' : 'w';
    const first = p.toObj(p.findMove(reply.san), p.legalMoves());
    if (first.captured && !first.flags.includes('e')) {
      const net = Math.round(p.see(L.sqIndex(first.from), L.sqIndex(first.to)) / 100);
      if (net > 0) return `Now ${reply.san} captures your ${NAME[first.captured]} on ${first.to}, and you lose about ${net} point${net > 1 ? 's' : ''} of material.`;
    }
    let made = 0;
    for (const s of reply.pv.slice(0, 6)) { if (!p.move(s)) break; made++; }
    const end = material(p);
    const swing = (start[victimColor] - end[victimColor]) - (start[mover] - end[mover]);
    if (first.captured && swing > 0) return `Now ${reply.san} captures your ${NAME[first.captured]} on ${first.to}, and you lose about ${swing} point${swing > 1 ? 's' : ''} of material.`;
    if (swing > 0) return `After ${reply.pv.slice(0, Math.min(made, 4)).join(' ')} you lose about ${swing} point${swing > 1 ? 's' : ''} of material.`;
    // a reply that hits one of your pieces gains time (a tempo): you must spend a move on it
    const pr = new Chess(posAfter.fen());
    const rm = pr.move(reply.san);
    let tempo = '';
    if (rm && !pr.inCheck()) {
      const hit = attackedTargets(pr, rm.to, rm.color).filter(t => t.type !== 'k' && t.type !== 'p' && (VALUE[t.type] > VALUE[rm.piece] || !pr.attackers(L.sqIndex(t.square), victimColor === 'w' ? 0 : 1).length))
        .sort((x, y) => VALUE[y.type] - VALUE[x.type]);
      if (hit.length) tempo = ` ${reply.san} attacks your ${NAME[hit[0].type]} on ${hit[0].square}, so you will have to spend a move rescuing it while they gain time.`;
    }
    const sc = normScore(reply); // opponent's view after the reply
    const lt = tempo + (costs && costs.length ? ` It does not lose material right away, but in the long run ${listJoin(costs.slice(0, 2))}.` : '');
    if (sc > 60) return `Your opponent's best answer, ${reply.san}, gives them the better position.${lt}`;
    if (sc >= -60) return `After your opponent's best answer, ${reply.san}, the position is about equal — you had a chance to get ahead.${lt}`;
    return `You are still better, but your advantage shrank. Your opponent's best answer is ${reply.san}.${lt}`;
  }

  /**
   * Review the player's move. `pre` = analysis of the position before the
   * move (lines[0] is best), `post` = analysis of the position after it.
   */
  function reviewMove(posBefore, playedSan, pre, post) {
    const best = pre && pre.lines && pre.lines[0];
    const played = posBefore.findMove(playedSan);
    if (!best || !played) return null;
    const legal = posBefore.legalMoves();
    const playedObj = posBefore.toObj(played, legal);
    const posAfter = new Chess(posBefore.fen());
    posAfter.move(playedObj.san);
    const isBest = playedObj.san === best.san;
    const preCp = normScore(best);
    let postCp;
    if (posAfter.isCheckmate()) postCp = 5000;
    else if (posAfter.status().over) postCp = 0;
    else if (post && post.lines && post.lines[0]) postCp = -normScore(post.lines[0]);
    else postCp = preCp;
    const lossPct = Math.max(0, (winProb(preCp) - winProb(postCp)) * 100);
    const g = grade(lossPct, isBest || posAfter.isCheckmate());
    const out = { grade: g, played: playedObj.san, best: best.san, lossPct, text: '', bestWhy: null, sacrifice: null, context: '' };
    if (posAfter.isCheckmate()) { out.text = 'Checkmate — perfectly done!'; return out; }
    const playedLine = isBest ? best : lineAfter(playedObj.san, post);
    const sac = posAfter.status().over ? null : sacrificeInfo(posBefore, playedObj, playedLine);
    out.sacrifice = sac;
    // the bigger picture: material versus what the position is really worth
    if (post && post.lines && post.lines[0] && !posAfter.status().over) {
      const r = post.lines[0];
      const whiteCp = (posAfter.sideToMove() === 'w' ? 1 : -1) * (r.mate ? (r.mate > 0 ? 3000 : -3000) : r.score);
      out.context = balanceNote(posAfter, whiteCp);
    }
    if (sac && sac.points >= 2 && lossPct <= 3 && sac.kind !== 'unsound') {
      out.grade = { key: 'brilliant', label: 'Brilliant!', tone: 'great' };
      out.text = sac.text;
      return out;
    }
    if (isBest) {
      const ex = explainMove(posBefore, best.san, best);
      out.text = ex.reasons[0] || 'That is exactly what the coach would play.';
      return out;
    }
    if (best.mate > 0 && !(post && post.lines[0] && post.lines[0].mate < 0)) {
      out.text = `You had a forced checkmate: ${best.pv.slice(0, best.mate * 2 - 1).join(' ')}.`;
      out.grade = lossPct > 6 ? g : { key: 'missed', label: 'Missed mate', tone: 'meh' };
      out.bestWhy = explainMove(posBefore, best.san, best);
      return out;
    }
    if (g.key === 'excellent' || g.key === 'good') {
      const ex = explainMove(posBefore, playedObj.san, playedLine);
      const idea = ex.reasons.find(r => !/^Likely continuation/.test(r));
      out.text = `Nice. ${idea ? idea + ' ' : ''}The coach slightly preferred ${best.san}, but your move works well too.`;
      return out;
    }
    const reply = post && post.lines && post.lines[0];
    let costs = [];
    if (reply && !(reply.mate > 0)) {
      const wPlayed = walkLine(posBefore, playedLine.pv, 8), wBest = walkLine(posBefore, best.pv, 8);
      if (wPlayed.end >= wBest.end - 0.5) costs = longTermCosts(wBest.pos, wPlayed.pos, posBefore.sideToMove());
    }
    out.text = (sac ? `A brave sacrifice, but it does not quite work. ` : '') + describeReply(posAfter, reply, costs);
    out.bestWhy = explainMove(posBefore, best.san, best);
    return out;
  }

  /** Short hint text: which piece to look at, without giving the move away. */
  function hint(pos, line) {
    const m = pos.findMove(line.san);
    if (!m) return null;
    const mv = pos.toObj(m, pos.legalMoves());
    const after = new Chess(pos.fen());
    after.move(mv.san);
    let idea = 'Look for a move that improves this piece.';
    if (after.isCheckmate()) idea = 'There is a checkmate available!';
    else if (line.mate > 0) idea = 'You can force checkmate — look for checks, even ones that give up material.';
    else if (sacrificeInfo(pos, mv, line)) idea = 'Be brave: the strongest idea gives up material for something bigger.';
    else if (mv.captured) idea = 'Something can be captured.';
    else if (after.inCheck()) idea = 'A check is strong here.';
    else if (pos.hangingPieces(pos.sideToMove()).find(h => h.square === mv.from)) idea = 'This piece is in danger.';
    return { square: mv.from, text: `Look at your ${NAME[mv.piece]} on ${mv.from}. ${idea}` };
  }

  function reasonText(st) {
    switch (st.reason) {
      case 'checkmate': return `Checkmate — ${SIDE[st.winner]} wins.`;
      case 'stalemate': return 'Stalemate — the player to move has no legal moves but is not in check, so it is a draw.';
      case 'insufficient': return 'Draw — neither side has enough pieces left to checkmate.';
      case 'fifty': return 'Draw by the fifty-move rule — 50 moves each without a capture or pawn move.';
      case 'threefold': return 'Draw by repetition — the same position appeared three times.';
      case 'resign': return 'Resigned.';
      default: return '';
    }
  }

  const api = { explainMove, reviewMove, threats, trapWarning, hint, describeEval, balanceNote, sacrificeInfo, features, walkLine, compensation, longTermCosts, mateInOneFor, reasonText, material, normScore, NAME, VALUE };
  root.Coach = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
