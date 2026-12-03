/*
 * Coach understanding tests: sacrifices, bait, poisoned pieces and long-term
 * (positional) reasons. Run with: node tests/coach.test.js
 */
const L = require('../js/chess.js');
const E = require('../js/engine.js');
const C = require('../js/coach.js');
let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) pass++;
  else { fail++; console.log('FAIL', name, detail || ''); }
}
const from = (moves, fen) => { const c = new L.Chess(fen); if (moves) moves.split(' ').forEach(m => c.move(m)); return c; };
const lineFor = (pos, san, ms) => E.analyze(pos, { timeMs: ms || 1000, multiPV: 99, allLines: true }).lines.find(l => l.san === san);
const explain = (pos, san, ms) => C.explainMove(pos, san, lineFor(pos, san, ms));

// 1. Legal's trap: Nxe5 leaves the queen en prise on purpose; taking it gets mated.
{
  const pos = from('e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6');
  const ex = explain(pos, 'Nxe5', 2000);
  check('legal: flagged as sacrifice', !!ex.sacrifice, ex.reasons);
  check('legal: explains the queen is bait leading to mate', /queen/.test(ex.reasons[0]) && /checkmate/.test(ex.reasons[0]) && /Nd5#/.test(ex.reasons[0]), ex.reasons[0]);
}
// 2. An ordinary trade is not a sacrifice.
{
  const pos = from('e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6');
  const ex = explain(pos, 'h3');
  check('trade: h3 is not a sacrifice', !ex.sacrifice, ex.reasons);
}
// 3. Winning material with a capture that can be retaken is not a sacrifice.
{
  const pos = from('', 'r1bq1rk1/pppn1ppp/3bp3/3pP3/3P4/3B1N2/PPP2PPP/R1BQK2R w KQ - 0 7');
  const ex = explain(pos, 'exd6');
  check('capture: exd6 is not a sacrifice', !ex.sacrifice, ex.reasons);
}
// 4. Gambits: the Queen's Gambit pawn comes back; the King's Gambit gives a pawn for time.
{
  const qg = explain(from('d4 d5'), 'c4', 1500);
  check("queen's gambit: pawn offer recognised", !!qg.sacrifice, qg.reasons);
  const kg = explain(from('e4 e5'), 'f4', 1500);
  check("king's gambit: recognised as a gambit", !!kg.sacrifice && /pawn/.test(kg.reasons[0]), kg.reasons);
}
// 5. A "hanging" queen that is tactically protected (back-rank mate) is not reported as lost.
{
  const pos = new L.Chess('2r3k1/5ppp/q7/8/8/8/2Q2PPP/3R2K1 w - - 0 1');
  check('poisoned: naive warning exists', C.threats(pos).some(t => t.kind === 'hanging' && t.square === 'c2'));
  const flipped = new L.Chess(pos.fen()); flipped.setTurn('b');
  const v = E.analyze(flipped, { timeMs: 800, multiPV: 99, allLines: true });
  const th = C.threats(pos, v);
  const q = th.find(t => t.square === 'c2');
  check('poisoned: verified as poisoned', q && q.kind === 'poisoned', th);
  check('poisoned: explanation shows the mate', q && /Rd8#/.test(q.text), q && q.text);
}
// 6. The same queen offered to the player is flagged as a trap.
{
  const pos = new L.Chess('2r3k1/5ppp/q7/8/8/8/2Q2PPP/3R2K1 b - - 0 1');
  const after = new L.Chess(pos.fen()); after.move('Rxc2');
  const reply = E.analyze(after, { timeMs: 600 }).lines[0];
  const t = C.trapWarning(pos, 'Rxc2', reply);
  check('bait: trap warning mentions checkmate', /bait/.test(t) && /checkmated/.test(t), t);
}
// 7. A truly hanging piece is still reported.
{
  const pos = new L.Chess('4k3/8/8/3n4/8/8/8/3RK3 b - - 0 1'); // black to move, knight attacked by rook, undefended
  const flipped = new L.Chess(pos.fen()); flipped.setTurn('w');
  const v = E.analyze(flipped, { timeMs: 500, multiPV: 99, allLines: true });
  const th = C.threats(pos, v);
  check('hanging: real threat kept', th.some(t => t.kind === 'hanging' && t.square === 'd5'), th);
}
// 8. Long-term, positional reasons.
{
  const rook = C.explainMove(new L.Chess('6k1/pp3ppp/8/8/8/8/PP3PPP/R5K1 w - - 0 1'), 'Rd1');
  check('positional: rook to the open file', rook.reasons.some(r => /open d-file/.test(r)), rook.reasons);
  const passed = C.explainMove(new L.Chess('6k1/5ppp/p7/1P6/8/8/5PPP/6K1 w - - 0 1'), 'bxa6');
  check('positional: creates a passed pawn', passed.reasons.some(r => /passed pawn on a6/.test(r)), passed.reasons);
  const outpost = C.explainMove(new L.Chess('r5k1/pp3ppp/3p4/8/4P3/2N5/PPP2PPP/R5K1 w - - 0 1'), 'Nd5');
  check('positional: knight outpost', outpost.reasons.some(r => /outpost on d5/.test(r)), outpost.reasons);
  const castle = C.explainMove(from('e4 e5 Nf3 Nc6'), 'Bc4');
  check('positional: clears the way to castle', castle.reasons.some(r => /castle kingside/.test(r)), castle.reasons);
}
// 9. Material versus evaluation: when they disagree the coach says why.
{
  check('balance: no note when material and evaluation agree', C.balanceNote(new L.Chess(), 20) === '');
  // Legal's trap after Black grabs the queen: Black is a queen up but White mates.
  const pos = from('e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1');
  const r = E.analyze(new L.Chess(pos.fen()), { timeMs: 800 });
  const note = C.balanceNote(pos, r.lines[0].mate > 0 ? 3000 : r.lines[0].score);
  check('balance: explains that Black is up material but White is better', /Black is ahead by \d+ points of material, but White is actually better/.test(note), note);
}
// 10. Reviews: a sound sacrifice is praised, not called a blunder.
{
  const before = from('e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6');
  const pre = E.analyze(new L.Chess(before.fen()), { timeMs: 1500 });
  const after = new L.Chess(before.fen()); after.move('Nxe5');
  const post = E.analyze(after, { timeMs: 1500 });
  const rev = C.reviewMove(before, 'Nxe5', pre, post);
  check('review: Nxe5 is graded well', ['brilliant', 'best', 'excellent'].includes(rev.grade.key), rev.grade);
  check('review: Nxe5 is called brilliant', rev.grade.key === 'brilliant', rev.grade.key + ' ' + rev.text);
}
console.log(`coach: ${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
