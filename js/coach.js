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

  /** Warnings for the side to move: pieces that can be won, and mate threats. */
  function threats(pos) {
    const me = pos.sideToMove(), them = me === 'w' ? 'b' : 'w';
    const out = [];
    for (const h of pos.hangingPieces(me)) {
      out.push({ kind: 'hanging', square: h.square, piece: h.piece, by: h.by, byPiece: h.byPiece,
        text: `Your ${h.piece} on ${h.square} can be captured by the ${h.byPiece} on ${h.by}, and you would lose material.` });
    }
    const mates = mateInOneFor(pos, them);
    if (mates.length && !pos.inCheck()) {
      out.unshift({ kind: 'mate', move: mates[0], text: `Danger! ${SIDE[them]} threatens checkmate with ${mates[0]}.` });
    }
    return out;
  }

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
    if (line && line.mate > 0) reasons.push(`It starts a forced checkmate in ${line.mate} move${line.mate > 1 ? 's' : ''}: ${line.pv.slice(0, line.mate * 2 - 1).join(' ')}.`);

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
      else if (line && line.score > -50) reasons.push(`A sacrifice: you give up material, but the follow-up (${line.pv.slice(0, 4).join(' ')}) makes it worth it.`);
    }

    // escaping danger / defending
    const hangBefore = pos.hangingPieces(me);
    const hangAfter = after.hangingPieces(me);
    const wasHanging = hangBefore.find(h => h.square === mv.from);
    if (wasHanging && !hangAfter.find(h => h.square === mv.to)) reasons.push(`It moves your ${pieceName} out of danger — it was under attack on ${mv.from}.`);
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

    if (!reasons.length) {
      const before = pos.reach(mv.from).length, nowReach = after.reach(mv.to).length;
      if (mv.piece !== 'p' && mv.piece !== 'k' && nowReach > before) reasons.push(`It makes your ${pieceName} more active: it now reaches ${nowReach} squares instead of ${before}.`);
      else if (mv.piece === 'p') reasons.push('A useful pawn move that improves your structure and gains space.');
      else if (mv.piece === 'k' && pos.full > 30) reasons.push('In the endgame the king is a strong piece — bring it toward the action.');
      else reasons.push('It quietly improves your position while keeping everything protected.');
    }
    if (line && line.pv && line.pv.length > 2 && !(line.mate > 0)) reasons.push(`Likely continuation: ${line.pv.slice(0, 5).join(' ')}.`);
    const headline = after.inCheck() ? 'Check!' : mv.captured ? 'Capture' : (mv.flags.includes('k') || mv.flags.includes('q')) ? 'Castle' : 'Good idea';
    return { ok: true, san: mv.san, mv, headline, reasons };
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
  function describeReply(posAfter, reply) {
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
    const sc = normScore(reply); // opponent's view after the reply
    if (sc > 60) return `Your opponent's best answer, ${reply.san}, gives them the better position.`;
    if (sc >= -60) return `After your opponent's best answer, ${reply.san}, the position is about equal — you had a chance to get ahead.`;
    return `You are still better, but your advantage shrank. Your opponent's best answer is ${reply.san}.`;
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
    const out = { grade: g, played: playedObj.san, best: best.san, lossPct, text: '', bestWhy: null };
    if (posAfter.isCheckmate()) { out.text = 'Checkmate — perfectly done!'; return out; }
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
      out.text = `Nice. The coach slightly preferred ${best.san}, but your move works well too.`;
      return out;
    }
    const reply = post && post.lines && post.lines[0];
    out.text = describeReply(posAfter, reply);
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
    else if (line.mate > 0) idea = 'You can force checkmate — look for checks.';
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

  const api = { explainMove, reviewMove, threats, hint, describeEval, mateInOneFor, reasonText, material, normScore, NAME, VALUE };
  root.Coach = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
