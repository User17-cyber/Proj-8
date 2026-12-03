// Verifies all teaching content and all computer advice against the rules
// engine and the search engine. Run: node tests/content.test.js
const { Chess, validateFen } = require('../js/chess.js');
const E = require('../js/engine.js');
const Coach = require('../js/coach.js');
const { OPENINGS, OPENING_NAMES } = require('../js/data-openings.js');
const { LESSON_UNITS } = require('../js/data-lessons.js');
const { PUZZLES } = require('../js/data-puzzles.js');
const { BOTS, chooseMove } = require('../js/bots.js');

let fails = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { fails++; console.log('FAIL:', msg); } };
const analyze = (pos, o) => E.analyze(pos, Object.assign({ timeMs: 1500 }, o));
const userScore = l => l.mate ? (l.mate > 0 ? 100000 : -100000) : l.score;
const mat = pos => { const m = Coach.material(pos); return m; };

// ---------- openings
for (const o of OPENINGS) {
  const c = new Chess();
  o.moves.forEach((m, i) => ok(c.move(m), `${o.id}: move ${i + 1} "${m}" illegal`));
  ok(o.notes.length === o.moves.length, `${o.id}: ${o.notes.length} notes for ${o.moves.length} moves`);
}
for (const [line] of OPENING_NAMES) { const c = new Chess(); for (const m of line.split(' ')) ok(c.move(m), `opening name line "${line}" illegal at ${m}`); }

// ---------- lessons
function solvable(fen, targets, mode) {
  // BFS over (position, collected) where our side keeps moving
  const start = new Chess(fen);
  const me = start.sideToMove();
  const key = (p, done) => p.fen().split(' ')[0] + '|' + done;
  const enemyLeft = p => Object.values(p.pieceMap()).filter(c => c[0] !== me).length;
  const q = [[start.fen(), 0]];
  const seen = new Set([key(start, 0)]);
  const all = (1 << targets.length) - 1;
  while (q.length) {
    const [f, done] = q.shift();
    const p = new Chess(f);
    for (const m of p.moves({ verbose: true })) {
      const n = new Chess(f); n.move(m.san);
      let d = done;
      if (mode === 'stars') targets.forEach((t, i) => { if (m.to === t) d |= 1 << i; });
      if (mode === 'stars' ? d === all : enemyLeft(n) === 0) return true;
      const nf = new Chess(n.fen()); nf.setTurn(me);
      const k = key(nf, d);
      if (seen.has(k) || seen.size > 200000) continue;
      seen.add(k); q.push([nf.fen(), d]);
    }
  }
  return false;
}
function hasKings(fen) { const b = fen.split(' ')[0]; return b.includes('K') && b.includes('k'); }

for (const u of LESSON_UNITS) for (const l of u.lessons) l.steps.forEach((s, i) => {
  const id = `${l.id}#${i + 1}(${s.t})`;
  if (s.fen) {
    const v = validateFen(s.fen, { requireKings: hasKings(s.fen) && !['stars', 'capture'].includes(s.t) });
    ok(v.ok, `${id}: invalid FEN ${s.fen} — ${v.error}`);
  }
  const pos = s.fen ? new Chess(s.fen) : null;
  if (s.t === 'quiz') ok(s.answer >= 0 && s.answer < s.options.length, `${id}: answer index`);
  if (s.t === 'stars') ok(solvable(s.fen, s.stars, 'stars'), `${id}: stars not reachable`);
  if (s.t === 'capture') ok(solvable(s.fen, [], 'capture'), `${id}: captures not solvable`);
  if (s.t === 'line') { const c = new Chess(s.fen); s.moves.forEach(m => ok(c.move(m), `${id}: line move ${m} illegal`)); ok(s.notes.length === s.moves.length, `${id}: notes count`); }
  if (s.t === 'move') {
    for (const a of s.accept) ok(pos.findMove(a), `${id}: accepted move ${a} illegal`);
    if (s.acceptIf === 'stopsMate') {
      const them = pos.sideToMove() === 'w' ? 'b' : 'w';
      for (const a of s.accept) { const c = new Chess(s.fen); c.move(a); ok(!Coach.mateInOneFor(c, them).length, `${id}: ${a} does not stop mate`); }
    }
    if (hasKings(s.fen) && !s.noEngine) {
      const r = analyze(pos, { multiPV: 99, allLines: true, timeMs: 1200 });
      const best = userScore(r.lines[0]);
      const acceptedScores = r.lines.filter(x => s.accept.some(a => pos.findMove(a) === pos.findMove(x.san)));
      const top = Math.max(...acceptedScores.map(userScore));
      ok(top >= best - 60, `${id}: accepted ${s.accept} (${top}) much worse than engine best ${r.lines[0].san} (${best})`);
    }
  }
  if (s.t === 'sequence') {
    const c = new Chess(s.fen); const me = c.sideToMove(); const before = mat(c);
    const r0 = analyze(new Chess(s.fen), { multiPV: 99, allLines: true, timeMs: 1500 });
    const first = r0.lines.find(x => x.san.replace(/[+#]/, '') === s.moves[0].replace(/[+#]/, ''));
    ok(first && userScore(first) >= userScore(r0.lines[0]) - 60, `${id}: first move ${s.moves[0]} not engine-approved (best ${r0.lines[0].san})`);
    s.moves.forEach(m => ok(c.move(m), `${id}: sequence move ${m} illegal`));
    if (s.moves[s.moves.length - 1].endsWith('#')) ok(c.isCheckmate(), `${id}: sequence should end in mate`);
    else {
      const after = mat(c); const them = me === 'w' ? 'b' : 'w';
      ok((after[me] - after[them]) - (before[me] - before[them]) >= 2, `${id}: sequence does not win material`);
      ok(first && userScore(first) >= 200, `${id}: final position not clearly winning for user (score ${first && first.score})`);
    }
  }
  if (s.t === 'mate') ok(Coach.mateInOneFor(pos, pos.sideToMove()).length > 0, `${id}: no mate in one`);
  if (s.t === 'goal') {
    const r = analyze(pos, { timeMs: 2500 });
    const sc = userScore(r.lines[0]);
    ok(sc >= (s.goal === 'mate' ? 500 : 300), `${id}: goal ${s.goal} not winning (score ${sc})`);
  }
  if (s.t === 'safe') {
    const me = pos.sideToMove();
    ok(pos.hangingPieces(me).length > 0, `${id}: nothing is in danger`);
    const safe = pos.moves().filter(m => { const c = new Chess(s.fen); c.move(m); return c.hangingPieces(me).length === 0; });
    ok(safe.length > 0, `${id}: no safe move exists`);
  }
});

// ---------- puzzles
for (const p of PUZZLES) {
  const pos = new Chess(p.fen || undefined);
  if (p.moves) p.moves.forEach(m => ok(pos.move(m), `${p.id}: setup move ${m}`));
  const fen = pos.fen();
  const c = new Chess(fen);
  p.solution.forEach(m => ok(c.move(m), `${p.id}: solution move ${m} illegal`));
  const r = analyze(new Chess(fen), { timeMs: 3000, multiPV: 99, allLines: true });
  if (p.goal === 'mate') {
    ok(c.isCheckmate(), `${p.id}: solution does not end in mate`);
    ok(r.lines[0].mate === p.n, `${p.id}: engine says mate in ${r.lines[0].mate}, puzzle says ${p.n}`);
  } else {
    const sol = r.lines.find(x => new Chess(fen).findMove(x.san) === new Chess(fen).findMove(p.solution[0]));
    ok(sol && userScore(sol) >= userScore(r.lines[0]) - 60, `${p.id}: solution ${p.solution[0]} (${sol && sol.score}) vs engine best ${r.lines[0].san} (${r.lines[0].score})`);
    const quiet = analyze(new Chess(fen), { depth: 1 });
    ok(sol && sol.score >= 200, `${p.id}: solution not clearly winning (${sol && sol.score})`);
  }
}

// ---------- engine, coach and bots on many real positions: every suggestion must be legal
function randomGame(seed, plies) {
  let x = seed; const rnd = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  const c = new Chess();
  for (let i = 0; i < plies && !c.status().over; i++) { const ms = c.moves(); c.move(ms[Math.floor(rnd() * ms.length)]); }
  return c;
}
let positions = 0;
for (let g = 1; g <= 24; g++) {
  const c = randomGame(g * 7919, 6 + (g * 5) % 40);
  if (c.status().over) continue;
  positions++;
  const fen = c.fen();
  const r = analyze(new Chess(fen), { timeMs: 250, multiPV: 3 });
  for (const l of r.lines) {
    const t = new Chess(fen);
    ok(t.findMove(l.san), `engine suggested illegal ${l.san} in ${fen}`);
    for (const m of l.pv) ok(t.move(m), `engine PV has illegal ${m} in ${fen}`);
  }
  const ex = Coach.explainMove(new Chess(fen), r.lines[0].san, r.lines[0]);
  ok(ex.ok && ex.reasons.length > 0, `coach has no explanation in ${fen}`);
  const h = Coach.hint(new Chess(fen), r.lines[0]);
  ok(h && new Chess(fen).get(h.square), `coach hint points at empty square in ${fen}`);
  for (const t of Coach.threats(new Chess(fen))) {
    if (t.kind === 'mate') { const q = new Chess(fen); q.setTurn(q.sideToMove() === 'w' ? 'b' : 'w'); ok(q.findMove(t.move), `mate threat ${t.move} not legal for opponent in ${fen}`); }
    if (t.kind === 'hanging') ok(new Chess(fen).get(t.square), `hanging warning on empty square in ${fen}`);
  }
  // review a random legal move against the engine
  const moves = new Chess(fen).moves();
  const played = moves[g % moves.length];
  const after = new Chess(fen); after.move(played);
  const post = after.status().over ? null : analyze(after, { timeMs: 200 });
  const rev = Coach.reviewMove(new Chess(fen), played, r, post);
  ok(rev && rev.grade && rev.text, `coach review empty in ${fen} for ${played}`);
  if (rev && rev.bestWhy) ok(new Chess(fen).findMove(rev.best), `coach "better" move illegal in ${fen}`);
  // bots
  for (const b of BOTS.slice(0, 4)) {
    const lr = analyze(new Chess(fen), { depth: b.depth, timeMs: 150, multiPV: 99, allLines: true });
    const pick = chooseMove(b, lr.lines);
    ok(new Chess(fen).findMove(pick), `bot ${b.id} picked illegal ${pick} in ${fen}`);
  }
}
ok(positions >= 15, 'not enough random positions tested');

// ---------- rules sanity
{
  const c = new Chess('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1'); c.move('Qf7');
  ok(c.status().reason === 'stalemate', 'stalemate not detected');
  const d = new Chess(); for (const m of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) d.move(m);
  ok(d.status().reason === 'threefold', 'threefold repetition not detected');
  ok(new Chess('8/8/4k3/8/8/3NK3/8/8 w - - 0 1').status().reason === 'insufficient', 'insufficient material not detected');
  ok(new Chess('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1').moves().includes('O-O-O'), 'castling missing');
  ok(!new Chess('4k3/8/8/8/2b5/8/8/R3K2R w KQ - 0 1').moves().includes('O-O'), 'castled through check');
  ok(new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1').moves().includes('exd6'), 'en passant missing');
}
console.log(`content: ${checks - fails}/${checks} checks passed`);
process.exitCode = fails ? 1 : 0;
