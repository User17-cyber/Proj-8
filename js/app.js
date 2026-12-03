/* Pawn to King — application: routing and all views. */
(function () {
  'use strict';
  const { Chess } = window.ChessLib;
  const { Coach, Board, Pieces, BOTS, BotLogic, OPENINGS, OPENING_NAMES, LESSON_UNITS, PUZZLES, EngineClient } = window;
  const app = document.getElementById('app');

  // ---------------------------------------------------------------- utilities
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const $ = (sel, root) => (root || document).querySelector(sel);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };
  const progress = Object.assign({ lessons: {}, puzzles: {} }, store.get('ptk-progress', {}));
  const saveProgress = () => store.set('ptk-progress', progress);
  const settings = Object.assign({ board: 'sage', sound: true }, store.get('ptk-settings', {}));
  const saveSettings = () => store.set('ptk-settings', settings);
  const engines = { bot: new EngineClient(), coach: new EngineClient() };
  let handoff = null; // data passed between views (e.g. opening -> play, game -> coach board)
  const OWL = '<svg class="owl" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="#ecebf8"/><ellipse cx="24" cy="29" rx="13" ry="14" fill="#7468bd"/><ellipse cx="24" cy="32" rx="8" ry="9" fill="#bdb6ea"/><circle cx="18.5" cy="21.5" r="5.4" fill="#fff"/><circle cx="29.5" cy="21.5" r="5.4" fill="#fff"/><circle cx="18.8" cy="22" r="2.5" fill="#2b2a3a"/><circle cx="29.2" cy="22" r="2.5" fill="#2b2a3a"/><path d="M24 24.5 l-2.3 3.3 h4.6z" fill="#e9b949"/><path d="M13.5 13.5 l3.5 4.5 M34.5 13.5 l-3.5 4.5" stroke="#7468bd" stroke-width="3.2" stroke-linecap="round"/></svg>';
  const BOARD_THEMES = { sage: ['#eef0e4', '#a3b89d'], sky: ['#e9eff5', '#9db4ca'], sand: ['#f3ebdc', '#cbb08e'], lilac: ['#f0ecf6', '#b3a6cf'] };

  // ---------------------------------------------------------------- sound
  let actx = null;
  function tone(kind) {
    if (!settings.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
      const f = { move: 520, capture: 380, check: 720, good: 660, bad: 240, win: 784 }[kind] || 500;
      o.type = kind === 'bad' ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f, t);
      if (kind === 'good' || kind === 'win') o.frequency.linearRampToValueAtTime(f * 1.5, t + 0.16);
      const len = kind === 'win' ? 0.45 : 0.14;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + len + 0.05);
    } catch (e) { /* audio unavailable */ }
  }
  const moveSound = (mv, c) => tone(c.inCheck() ? 'check' : mv.captured ? 'capture' : 'move');

  // ---------------------------------------------------------------- preferences bar
  function renderPrefs() {
    const p = $('#prefs');
    document.documentElement.dataset.board = settings.board;
    p.innerHTML = Object.entries(BOARD_THEMES).map(([k, [l, d]]) =>
      `<button class="swatch ${settings.board === k ? 'on' : ''}" style="--l:${l};--d:${d}" data-theme="${k}" aria-label="${k} board colors" title="${k} board"></button>`).join('') +
      `<button class="icon-btn" id="snd" aria-pressed="${settings.sound}" title="Sound on/off">Sound ${settings.sound ? 'on' : 'off'}</button>`;
    p.querySelectorAll('.swatch').forEach(b => b.onclick = () => { settings.board = b.dataset.theme; saveSettings(); renderPrefs(); });
    $('#snd').onclick = () => { settings.sound = !settings.sound; saveSettings(); renderPrefs(); if (settings.sound) tone('good'); };
  }

  // ---------------------------------------------------------------- board helpers
  function makeBoard(holder, opts) {
    return new Board(holder, {
      getMoves: sq => {
        const c = opts.chess();
        if (!c) return [];
        return c.moves({ square: sq, verbose: true }).map(m => ({ to: m.to, promotion: m.promotion, ep: m.flags.includes('e') }));
      },
      canMove: sq => {
        const c = opts.chess();
        const p = c && c.get(sq);
        return !!p && p.color === c.sideToMove() && (!opts.canMove || opts.canMove(sq, p));
      },
      onMove: (f, t, pr) => opts.onMove(f, t, pr)
    });
  }
  function sync(board, chess, lastMove) {
    const hist = chess.history({ verbose: true });
    const last = hist[hist.length - 1];
    board.setPosition(chess.pieceMap(), {
      lastMove: lastMove !== undefined ? lastMove : (last ? [last.from, last.to] : null),
      check: chess.inCheck() ? chess.kingSquare(chess.sideToMove()) : null
    });
  }
  function miniBoard(fen) {
    const c = new Chess(fen), map = c.pieceMap();
    let html = '<div class="mini" aria-hidden="true">';
    for (let r = 8; r >= 1; r--) for (let f = 0; f < 8; f++) {
      const sq = 'abcdefgh'[f] + r;
      html += `<div class="${(f + r) % 2 ? 'l' : 'd'}">${map[sq] ? Pieces.pieceSVG(map[sq]) : ''}</div>`;
    }
    return html + '</div>';
  }
  function pieceIcon(code) { return Pieces.pieceSVG(code); }
  const lineScore = l => l.mate ? (l.mate > 0 ? 100000 - l.mate : -100000 - l.mate) : l.score;

  function movesHTML(sans, startPly, cur, grades) {
    let html = '';
    const offset = startPly % 2;
    if (offset) html += `<span class="n">${Math.floor(startPly / 2) + 1}.</span><span></span>`;
    sans.forEach((s, i) => {
      const ply = startPly + i;
      if (ply % 2 === 0) html += `<span class="n">${ply / 2 + 1}.</span>`;
      const g = grades && grades[i];
      html += `<button data-i="${i}" class="${cur === i ? 'cur' : ''}">${g ? `<i class="gr ${g.tone}" title="${esc(g.label)}"></i>` : ''}${esc(s)}</button>`;
    });
    return html;
  }

  // ---------------------------------------------------------------- opening book & names
  const posKey = c => c.fen().split(' ').slice(0, 4).join(' ');
  const BOOK = new Map(), NAMES = new Map();
  (function buildBook() {
    for (const o of OPENINGS) {
      const c = new Chess();
      for (const m of o.moves) {
        const k = posKey(c), mv = c.move(m);
        if (!mv) break;
        if (!BOOK.has(k)) BOOK.set(k, new Set());
        BOOK.get(k).add(mv.san);
      }
      NAMES.set(posKey(c), o.name);
    }
    for (const [line, name] of OPENING_NAMES) {
      const c = new Chess();
      if (line.split(' ').every(m => c.move(m)) && !NAMES.has(posKey(c))) NAMES.set(posKey(c), name);
    }
  })();
  function detectOpening(chess) {
    if (chess.startFen !== new Chess().fen()) return null;
    const c = new Chess();
    let name = null;
    for (const m of chess.history()) { c.move(m); const n = NAMES.get(posKey(c)); if (n) name = n; }
    return name;
  }
  const bookMoves = chess => [...(BOOK.get(posKey(chess)) || [])].filter(s => chess.findMove(s));

  // ---------------------------------------------------------------- lessons index
  const ALL_LESSONS = [];
  LESSON_UNITS.forEach(u => u.lessons.forEach(l => ALL_LESSONS.push({ unit: u, lesson: l })));
  const nextLesson = () => (ALL_LESSONS.find(x => !progress.lessons[x.lesson.id]) || ALL_LESSONS[0]).lesson.id;

  // ================================================================ HOME
  function viewHome(root) {
    const done = ALL_LESSONS.filter(x => progress.lessons[x.lesson.id]).length;
    root.innerHTML = `
      <section class="band hero">
        <div>
          <h1>Learn chess, one friendly step at a time</h1>
          <p class="lead">Start with how each piece moves, then master the rules, tactics, checkmate patterns, openings and endgames. Play six friendly bots while Coach Olive explains every idea in plain words.</p>
          <div class="row">
            <a class="btn primary" href="#lesson-${nextLesson()}">${done ? 'Continue learning' : 'Start the first lesson'}</a>
            <a class="btn" href="#play">Play a bot</a>
            <a class="btn coach" href="#coach">Ask the coach</a>
          </div>
          <ul class="stats">
            <li><b>${ALL_LESSONS.length}</b><span>lessons</span></li>
            <li><b>${OPENINGS.length}</b><span>openings</span></li>
            <li><b>${PUZZLES.length}</b><span>puzzles</span></li>
            <li><b>${BOTS.length}</b><span>bots</span></li>
          </ul>
        </div>
        <div class="hero-board"><div class="board-holder" id="demo"></div><div class="caption" id="cap" aria-live="polite"></div></div>
      </section>
      <section class="band">
        <h2>Your learning path</h2>
        <p class="muted">Six units take you from your very first move to winning endgames. Progress is saved in this browser${done ? ` — you have finished ${done} of ${ALL_LESSONS.length} lessons` : ''}.</p>
        <div class="grid">${LESSON_UNITS.map(u => {
          const n = u.lessons.length, d = u.lessons.filter(l => progress.lessons[l.id]).length;
          const nextL = (u.lessons.find(l => !progress.lessons[l.id]) || u.lessons[0]).id;
          return `<a class="card tile unit-card" href="#lesson-${nextL}"><h3><span class="pc">${pieceIcon(u.lessons[0].piece)}</span>${esc(u.title)}</h3><p class="muted">${esc(u.blurb)}</p><div class="bar" aria-label="${d} of ${n} done"><i style="width:${Math.round(d / n * 100)}%"></i></div><span class="muted" style="font-size:14px;font-weight:700">${d} / ${n} lessons</span></a>`;
        }).join('')}</div>
      </section>
      <section class="band">
        <h2>Meet the bots</h2>
        <p class="muted">From a total beginner to a deep-thinking grandmaster machine — each with its own personality.</p>
        <div class="bot-strip">${BOTS.map(b => `<a class="card tile bot-mini" href="#play" data-bot="${b.id}"><span class="bot-face" style="background:${b.color}">${pieceIcon('b' + b.piece)}</span><span><b>${esc(b.name)}</b><br><span class="muted" style="font-size:14px">≈${b.rating}</span></span></a>`).join('')}</div>
      </section>`;
    root.querySelectorAll('[data-bot]').forEach(a => a.addEventListener('click', () => store.set('ptk-bot', BOTS.findIndex(b => b.id === a.dataset.bot))));
    const board = makeBoard($('#demo', root), { chess: () => null, onMove: () => {} });
    board.setInteractive(false);
    const demo = OPENINGS[0];
    let c = new Chess(), i = 0;
    const cap = $('#cap', root);
    const step = () => {
      if (i >= demo.moves.length) { c = new Chess(); i = 0; sync(board, c); cap.innerHTML = `<b>${esc(demo.name)}</b> — watch the opening unfold.`; return; }
      const mv = c.move(demo.moves[i]);
      sync(board, c);
      cap.innerHTML = `<b>${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'} ${esc(mv.san)}</b> — ${esc(demo.notes[i])}`;
      i++;
    };
    sync(board, c);
    cap.innerHTML = `<b>${esc(demo.name)}</b> — watch the opening unfold.`;
    const timer = setInterval(step, 2600);
    return () => clearInterval(timer);
  }

  // ================================================================ LEARN index
  function viewLearn(root) {
    root.innerHTML = `
      <section class="band">
        <h1>Lessons</h1>
        <p class="muted" style="max-width:44em">Work through the units in order, or jump to whatever you want to practise. Each lesson mixes short explanations with hands-on exercises on the board.</p>
        <div class="learn-grid">${LESSON_UNITS.map((u, ui) => `
          <div class="card">
            <h3>${ui + 1}. ${esc(u.title)}</h3>
            <p class="muted">${esc(u.blurb)}</p>
            <ul class="lesson-list">${u.lessons.map(l => `<li><a href="#lesson-${l.id}"><span class="tick ${progress.lessons[l.id] ? 'done' : ''}"></span>${esc(l.title)}</a></li>`).join('')}</ul>
          </div>`).join('')}
        </div>
      </section>`;
  }

  // ================================================================ LESSON player
  function viewLesson(root, id) {
    const idx = ALL_LESSONS.findIndex(x => x.lesson.id === id);
    if (idx < 0) { location.hash = '#learn'; return; }
    const { unit, lesson } = ALL_LESSONS[idx];
    let alive = true, stepI = 0, chess = null, step = null, done = [], stepState = {};
    root.innerHTML = `
      <div class="work">
        <div><div class="board-holder" id="lb"></div></div>
        <div class="panel">
          <div class="crumbs"><a href="#learn">Lessons</a><span>›</span><span>${esc(unit.title)}</span></div>
          <div class="card">
            <h2>${esc(lesson.title)}</h2>
            <div class="dots" id="dots" aria-hidden="true"></div>
            <p class="muted" id="stepno" style="margin:.4em 0 .6em;font-size:14px;font-weight:700"></p>
            <div class="step-text" id="stext"></div>
            <div class="quiz" id="quiz"></div>
            <div class="row" id="linectl" hidden style="margin-top:10px">
              <button class="btn small" id="lprev" aria-label="Previous move">◀ Back</button>
              <button class="btn small primary" id="lnext" aria-label="Next move">Next move ▶</button>
              <span class="muted" id="lpos"></span>
            </div>
            <div class="feedback" id="fb" role="status" style="margin-top:12px"></div>
          </div>
          <div class="controls">
            <button class="btn" id="prev">Back</button>
            <button class="btn coach" id="hint">Hint</button>
            <button class="btn" id="retry">Start over</button>
            <span class="grow"></span>
            <button class="btn primary" id="next">Next</button>
          </div>
          <details class="card"><summary style="cursor:pointer;font-weight:800">All lessons in “${esc(unit.title)}”</summary>
            <ul class="lesson-list" style="margin-top:8px">${unit.lessons.map(l => `<li><a class="${l.id === id ? 'on' : ''}" href="#lesson-${l.id}"><span class="tick ${progress.lessons[l.id] ? 'done' : ''}"></span>${esc(l.title)}</a></li>`).join('')}</ul>
          </details>
        </div>
      </div>`;
    const fb = $('#fb', root), stext = $('#stext', root), quiz = $('#quiz', root);
    const board = makeBoard($('#lb', root), { chess: () => chess, onMove: (f, t, p) => onMove(f, t, p), canMove: () => !stepState.busy && !done[stepI] });

    function feedback(kind, html) { fb.className = 'feedback show ' + kind; fb.innerHTML = html; }
    function clearFeedback() { fb.className = 'feedback'; fb.innerHTML = ''; }
    function renderDots() {
      $('#dots', root).innerHTML = lesson.steps.map((s, i) => `<i class="${done[i] ? 'done' : ''} ${i === stepI ? 'now' : ''}"></i>`).join('');
      $('#stepno', root).textContent = `Step ${stepI + 1} of ${lesson.steps.length}`;
      $('#prev', root).disabled = stepI === 0;
      const last = stepI === lesson.steps.length - 1;
      $('#next', root).textContent = last ? 'Finish lesson' : 'Next';
      $('#next', root).disabled = !done[stepI];
      $('#hint', root).hidden = ['info', 'quiz', 'line'].includes(step.t);
      $('#retry', root).hidden = ['info', 'quiz', 'line'].includes(step.t);
    }
    function complete(html) {
      done[stepI] = true;
      if (html) feedback('good', html);
      tone('good');
      renderDots();
    }
    function starMarks() {
      const m = {};
      (step.stars || []).forEach(s => { if (!stepState.collected.has(s)) m[s] = 'star'; });
      return m;
    }
    function orientationFor(s) {
      if (s.orientation) return s.orientation;
      if (['info', 'quiz', 'line'].includes(s.t)) return 'w';
      return s.fen.split(' ')[1] === 'b' ? 'b' : 'w';
    }

    function loadStep(i) {
      engines.coach.cancel();
      stepI = i; step = lesson.steps[i];
      stepState = { collected: new Set(), seq: 0, moves: 0, busy: false, hint: 0, linePly: 0 };
      chess = new Chess(step.fen);
      clearFeedback();
      quiz.innerHTML = '';
      $('#linectl', root).hidden = step.t !== 'line';
      stext.innerHTML = md(step.text);
      board.setOrientation(orientationFor(step));
      board.clearAnnotations();
      sync(board, chess, null);
      board.setMarks(Object.assign({}, step.marks || {}, step.t === 'stars' ? starMarks() : {}));
      board.setArrows(step.arrows || []);
      const interactive = !['info', 'quiz', 'line'].includes(step.t);
      board.setInteractive(interactive);
      if (step.t === 'info') done[i] = true;
      if (step.t === 'quiz') renderQuiz();
      if (step.t === 'line') renderLine();
      if (step.t === 'goal') feedback('info', step.goal === 'mate' ? 'The computer will defend. Checkmate it to finish!' : 'The computer will defend. Promote the pawn safely to finish!');
      renderDots();
    }

    function renderQuiz() {
      quiz.innerHTML = step.options.map((o, k) => `<button type="button" data-k="${k}">${esc(o)}</button>`).join('');
      quiz.querySelectorAll('button').forEach(b => b.onclick = () => {
        const k = +b.dataset.k;
        if (k === step.answer) {
          quiz.querySelectorAll('button').forEach(x => x.disabled = true);
          b.classList.add('right');
          complete('Correct! ' + md(step.explain || ''));
        } else {
          b.classList.add('wrong');
          tone('bad');
          feedback('bad', 'Not quite — have another look and try again.');
        }
      });
    }

    function renderLine() {
      const ply = stepState.linePly;
      chess = new Chess(step.fen);
      for (let k = 0; k < ply; k++) chess.move(step.moves[k]);
      sync(board, chess);
      $('#lpos', root).textContent = `${ply} / ${step.moves.length}`;
      $('#lprev', root).disabled = ply === 0;
      $('#lnext', root).disabled = ply >= step.moves.length;
      if (ply > 0) {
        const note = step.notes[ply - 1];
        const mv = chess.history()[ply - 1];
        feedback('info', `<b>${esc(mv)}</b>${note ? ' — ' + md(note) : ''}`);
      } else clearFeedback();
      if (ply >= step.moves.length && !done[stepI]) { done[stepI] = true; renderDots(); }
    }
    $('#lprev', root).onclick = () => { stepState.linePly = Math.max(0, stepState.linePly - 1); renderLine(); };
    $('#lnext', root).onclick = () => {
      stepState.linePly = Math.min(step.moves.length, stepState.linePly + 1);
      const c = new Chess(step.fen);
      for (let k = 0; k < stepState.linePly; k++) c.move(step.moves[k]);
      tone(c.inCheck() ? 'check' : 'move');
      renderLine();
    };

    function revertSoon(ms) {
      stepState.busy = true;
      setTimeout(() => {
        if (!alive) return;
        chess.undo();
        sync(board, chess, null);
        stepState.busy = false;
      }, ms || 1100);
    }
    const sameSan = (a, b) => a.replace(/[+#!?]/g, '') === b.replace(/[+#!?]/g, '');

    async function onMove(from, to, promotion) {
      if (stepState.busy || done[stepI]) return;
      const me = chess.sideToMove(), them = me === 'w' ? 'b' : 'w';
      const mv = chess.move({ from, to, promotion });
      if (!mv) return;
      moveSound(mv, chess);
      board.setArrows([]);
      const sm = Object.assign({}, step.marks || {});
      switch (step.t) {
        case 'stars':
        case 'capture': {
          stepState.moves++;
          stepState.collected.add(mv.to);
          const keep = new Chess(chess.fen());
          keep.setTurn(me);
          chess = keep;
          sync(board, chess, [mv.from, mv.to]);
          if (step.t === 'stars') {
            board.setMarks(starMarks());
            if (step.stars.every(s => stepState.collected.has(s))) complete(`All stars collected in ${stepState.moves} move${stepState.moves > 1 ? 's' : ''}! ${step.stars.length + 1 >= stepState.moves ? 'Excellent route.' : 'Can you do it in fewer moves next time?'}`);
            else if (mv.captured) feedback('info', 'You captured a piece — nice!');
          } else {
            const left = Object.values(chess.pieceMap()).filter(c => c[0] === them).length;
            if (!left) complete(`Everything captured in ${stepState.moves} moves!`);
            else feedback('info', `Captured! ${left} to go.`);
          }
          break;
        }
        case 'move': {
          let good = step.accept.some(a => sameSan(a, mv.san));
          if (!good && step.acceptIf === 'stopsMate') good = !Coach.mateInOneFor(chess, them).length;
          sync(board, chess);
          if (good) complete(md(step.success || 'Well done!'));
          else { tone('bad'); feedback('bad', md(step.wrong || 'That is legal, but not what we are looking for here. Try again!')); revertSoon(); }
          break;
        }
        case 'mate': {
          sync(board, chess);
          if (chess.isCheckmate()) complete('Checkmate! The king is attacked and has no way out.');
          else {
            tone('bad');
            const st = chess.status();
            if (st.reason === 'stalemate') feedback('bad', 'Oops — that is <b>stalemate</b>: Black has no legal move but is not in check. A draw! Try again.');
            else if (chess.inCheck()) feedback('bad', 'Check — but not mate. The king can still escape, block or capture. Try again.');
            else feedback('bad', 'That is not checkmate. Look for a move that attacks the king.');
            revertSoon(1300);
          }
          break;
        }
        case 'safe': {
          sync(board, chess);
          const hang = chess.hangingPieces(me);
          if (!hang.length) complete(md(step.success || 'Safe!'));
          else { tone('bad'); feedback('bad', `Careful — your ${hang[0].piece} on ${hang[0].square} can still be captured by the ${hang[0].byPiece} on ${hang[0].by}. Try again.`); revertSoon(1500); }
          break;
        }
        case 'sequence': {
          const want = step.moves[stepState.seq];
          sync(board, chess);
          if (!sameSan(want, mv.san)) {
            tone('bad');
            feedback('bad', 'Not the move we are looking for. Hint: forcing moves — checks and captures — come first!');
            revertSoon();
            break;
          }
          stepState.seq++;
          if (stepState.seq >= step.moves.length) { complete(md(step.success || 'Perfect!')); break; }
          stepState.busy = true;
          feedback('info', 'Good! Now watch the reply…');
          await wait(650);
          if (!alive) return;
          const reply = chess.move(step.moves[stepState.seq]);
          stepState.seq++;
          moveSound(reply, chess);
          sync(board, chess);
          stepState.busy = false;
          if (stepState.seq >= step.moves.length) complete(md(step.success || 'Perfect!'));
          else feedback('info', `${them === 'w' ? 'White' : 'Black'} played <b>${esc(reply.san)}</b>. Your move!`);
          break;
        }
        case 'goal': {
          sync(board, chess);
          stepState.moves++;
          if (step.goal === 'promote' && mv.promotion) {
            const toIdx = window.ChessLib.sqIndex(mv.to);
            const safe = !chess.attacked(toIdx, them === 'w' ? 0 : 1) || chess.attacked(toIdx, me === 'w' ? 0 : 1);
            if (safe) { complete(`Promoted safely in ${stepState.moves} moves — that pawn is now a queen!`); break; }
            tone('bad'); feedback('bad', 'The new piece can be captured right away! Start over and escort the pawn with your king.'); stepState.busy = true; break;
          }
          const st = chess.status();
          if (st.reason === 'checkmate') { complete(`Checkmate in ${stepState.moves} moves! Well done.`); break; }
          if (st.over) { tone('bad'); feedback('bad', esc(Coach.reasonText(st)) + ' Press “Start over” to try again.'); stepState.busy = true; break; }
          stepState.busy = true;
          feedback('info', '<span class="thinking"><i></i><i></i><i></i></span> The computer is defending…');
          const r = await engines.coach.analyze(chess.startFen, chess.history(), { timeMs: 450 });
          if (!alive || !r || !r.lines.length) return;
          await wait(200);
          const reply = chess.move(r.lines[0].san);
          moveSound(reply, chess);
          sync(board, chess);
          stepState.busy = false;
          const st2 = chess.status();
          const mat = Coach.material(chess);
          if (st2.over) { tone('bad'); feedback('bad', esc(Coach.reasonText(st2)) + ' Press “Start over” to try again.'); stepState.busy = true; break; }
          if ((step.goal === 'mate' && mat[me] < 5) || (step.goal === 'promote' && mat[me] < 1)) { tone('bad'); feedback('bad', `Oh no — the computer captured your ${reply.captured ? Coach.NAME[reply.captured] : 'piece'}. Press “Start over” and keep your pieces protected.`); stepState.busy = true; break; }
          feedback('info', `Computer played <b>${esc(reply.san)}</b>. Moves so far: ${stepState.moves}.`);
          break;
        }
      }
    }

    $('#hint', root).onclick = async () => {
      stepState.hint++;
      if (step.hint && stepState.hint === 1) { feedback('info', md(step.hint)); return; }
      let san = null;
      if (step.t === 'move') san = step.accept[0];
      if (step.t === 'sequence') san = step.moves[stepState.seq];
      if (step.t === 'stars') {
        const left = step.stars.filter(s => !stepState.collected.has(s));
        feedback('info', `Stars left: ${left.join(', ')}. Pick the one you can reach in one move.`);
        return;
      }
      if (step.t === 'capture') { feedback('info', 'Look for a piece you can capture right now, or a move that lines up the next capture.'); return; }
      if (!san) {
        feedback('info', '<span class="thinking"><i></i><i></i><i></i></span> Coach Olive is thinking…');
        const r = await engines.coach.analyze(chess.startFen, chess.history(), { timeMs: 900 });
        if (!alive || !r || !r.lines.length) return;
        san = r.lines[0].san;
      }
      const m = chess.moves({ verbose: true }).find(x => sameSan(x.san, san));
      if (!m) return;
      if (stepState.hint <= (step.hint ? 2 : 1)) {
        board.setMarks(Object.assign({}, step.t === 'stars' ? starMarks() : {}, { [m.from]: 'hint' }));
        feedback('info', `Look at your ${Coach.NAME[m.piece]} on ${m.from}.`);
      } else {
        board.setArrows([{ from: m.from, to: m.to, color: 'purple' }]);
        feedback('info', `Try <b>${esc(m.san)}</b>.`);
      }
    };
    $('#retry', root).onclick = () => { done[stepI] = false; loadStep(stepI); };
    $('#prev', root).onclick = () => { if (stepI > 0) loadStep(stepI - 1); };
    $('#next', root).onclick = () => {
      if (!done[stepI]) return;
      if (stepI < lesson.steps.length - 1) { loadStep(stepI + 1); return; }
      progress.lessons[lesson.id] = true;
      saveProgress();
      tone('win');
      const nxt = ALL_LESSONS[idx + 1];
      const panel = root.querySelector('.panel .card');
      panel.innerHTML = `<div class="celebrate"><p class="big">Lesson complete!</p><p>You finished <b>${esc(lesson.title)}</b>.</p>
        <div class="row" style="justify-content:center">${nxt ? `<a class="btn primary" href="#lesson-${nxt.lesson.id}">Next: ${esc(nxt.lesson.title)}</a>` : '<a class="btn primary" href="#play">You finished every lesson — play a bot!</a>'}
        <a class="btn" href="#learn">All lessons</a></div></div>`;
      root.querySelector('.controls').hidden = true;
      board.setInteractive(false);
    };
    loadStep(0);
    return () => { alive = false; };
  }

  // ================================================================ OPENINGS
  function viewOpenings(root) {
    let side = store.get('ptk-op-side', 'all'), first = store.get('ptk-op-first', 'all');
    root.innerHTML = `<section class="band">
      <h1>Openings</h1>
      <p class="muted" style="max-width:46em">Step through ${OPENINGS.length} popular openings move by move. Every move comes with the idea behind it, and you can practise each line until you know it by heart.</p>
      <div class="filters">
        <div class="seg" id="fs"><button data-v="all">All</button><button data-v="w">For White</button><button data-v="b">For Black</button></div>
        <div class="seg" id="ff"><button data-v="all">Any first move</button><button data-v="e4">1.e4</button><button data-v="d4">1.d4</button><button data-v="c4">1.c4</button></div>
      </div>
      <div class="grid" id="ops"></div></section>`;
    function render() {
      root.querySelectorAll('#fs button').forEach(b => b.classList.toggle('on', b.dataset.v === side));
      root.querySelectorAll('#ff button').forEach(b => b.classList.toggle('on', b.dataset.v === first));
      const list = OPENINGS.filter(o => (side === 'all' || o.side === side) && (first === 'all' || o.first === first));
      $('#ops', root).innerHTML = list.map(o => {
        const c = new Chess();
        o.moves.forEach(m => c.move(m));
        const preview = o.moves.slice(0, 6).map((m, i) => (i % 2 ? '' : (i / 2 + 1) + '.') + m).join(' ');
        return `<a class="card tile op-card" href="#opening-${o.id}">${miniBoard(c.fen())}<h3>${esc(o.name)}</h3>
          <div class="row"><span class="chip ${o.side}">For ${o.side === 'w' ? 'White' : 'Black'}</span><span class="chip">${esc(o.level)}</span></div>
          <p class="muted" style="margin:0">${esc(o.summary)}</p><span class="mv">${esc(preview)}…</span></a>`;
      }).join('') || '<p class="muted">No openings match these filters.</p>';
    }
    root.querySelectorAll('#fs button').forEach(b => b.onclick = () => { side = b.dataset.v; store.set('ptk-op-side', side); render(); });
    root.querySelectorAll('#ff button').forEach(b => b.onclick = () => { first = b.dataset.v; store.set('ptk-op-first', first); render(); });
    render();
  }

  function viewOpening(root, id) {
    const o = OPENINGS.find(x => x.id === id);
    if (!o) { location.hash = '#openings'; return; }
    let alive = true, ply = 0, mode = 'study', chess = new Chess(), timer = null, tries = 0;
    root.innerHTML = `
      <div class="work">
        <div><div class="board-holder" id="ob"></div></div>
        <div class="panel">
          <div class="crumbs"><a href="#openings">Openings</a><span>›</span><span>${esc(o.name)}</span></div>
          <div class="card">
            <h2>${esc(o.name)}</h2>
            <div class="row" style="margin-bottom:10px"><span class="chip ${o.side}">For ${o.side === 'w' ? 'White' : 'Black'}</span><span class="chip">${esc(o.level)}</span></div>
            <p class="muted">${esc(o.summary)}</p>
            <div class="note" id="note" aria-live="polite"></div>
            <div class="row" id="studyctl">
              <button class="btn small" id="first" aria-label="First position">⏮</button>
              <button class="btn small" id="back" aria-label="Previous move">◀</button>
              <button class="btn small primary" id="fwd" aria-label="Next move">▶ Next</button>
              <button class="btn small" id="last" aria-label="Final position">⏭</button>
              <button class="btn small" id="auto">Auto-play</button>
            </div>
            <div class="feedback" id="fb" role="status" style="margin-top:12px"></div>
          </div>
          <div class="card"><h3>Moves</h3><div class="moves" id="ml"></div></div>
          <div class="card"><h3>Key ideas</h3><ul style="margin:0;padding-left:20px">${o.ideas.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
          <div class="controls">
            <button class="btn coach" id="practice">Practise as ${o.side === 'w' ? 'White' : 'Black'}</button>
            <button class="btn" id="playfrom">Play this vs a bot</button>
          </div>
        </div>
      </div>`;
    const fb = $('#fb', root);
    const board = makeBoard($('#ob', root), { chess: () => chess, onMove: (f, t, p) => practiceMove(f, t, p), canMove: () => mode === 'practice' && chess.sideToMove() === o.side });
    board.setOrientation(o.side);
    function show(p) {
      ply = Math.max(0, Math.min(o.moves.length, p));
      chess = new Chess();
      for (let k = 0; k < ply; k++) chess.move(o.moves[k]);
      sync(board, chess);
      $('#note', root).innerHTML = ply ? `<b>${Math.floor((ply - 1) / 2) + 1}${(ply - 1) % 2 ? '…' : '.'} ${esc(chess.history()[ply - 1])}</b> — ${esc(o.notes[ply - 1])}` : 'Press <b>Next</b> to step through the opening, or click any move in the list.';
      $('#ml', root).innerHTML = movesHTML(chess.history().concat(o.moves.slice(ply)), 0, ply - 1);
      root.querySelectorAll('#ml button').forEach(b => b.onclick = () => { if (mode === 'study') show(+b.dataset.i + 1); });
      $('#back', root).disabled = $('#first', root).disabled = ply === 0;
      $('#fwd', root).disabled = $('#last', root).disabled = ply >= o.moves.length;
    }
    function stopAuto() { clearInterval(timer); timer = null; $('#auto', root).textContent = 'Auto-play'; }
    $('#first', root).onclick = () => { stopAuto(); show(0); };
    $('#back', root).onclick = () => { stopAuto(); show(ply - 1); };
    $('#fwd', root).onclick = () => { show(ply + 1); tone('move'); };
    $('#last', root).onclick = () => { stopAuto(); show(o.moves.length); };
    $('#auto', root).onclick = () => {
      if (timer) { stopAuto(); return; }
      if (ply >= o.moves.length) show(0);
      $('#auto', root).textContent = 'Pause';
      timer = setInterval(() => { if (ply >= o.moves.length) { stopAuto(); return; } show(ply + 1); tone('move'); }, 2200);
    };
    $('#practice', root).onclick = () => {
      stopAuto();
      if (mode === 'practice') { mode = 'study'; $('#practice', root).textContent = `Practise as ${o.side === 'w' ? 'White' : 'Black'}`; $('#studyctl', root).hidden = false; fb.className = 'feedback'; show(0); board.setInteractive(true); return; }
      mode = 'practice'; tries = 0;
      $('#practice', root).textContent = 'Back to study mode';
      $('#studyctl', root).hidden = true;
      show(0);
      $('#ml', root).innerHTML = '';
      fb.className = 'feedback show info';
      fb.innerHTML = `Play the ${o.side === 'w' ? 'White' : 'Black'} moves of the ${esc(o.name)} from memory. I will play the other side.`;
      $('#note', root).innerHTML = '';
      if (o.side === 'b') autoReply();
    };
    async function autoReply() {
      await wait(600);
      if (!alive || mode !== 'practice' || ply >= o.moves.length) return;
      const mv = chess.move(o.moves[ply]);
      ply++;
      moveSound(mv, chess);
      sync(board, chess);
      $('#ml', root).innerHTML = movesHTML(chess.history(), 0, ply - 1);
      $('#note', root).innerHTML = `<b>${esc(mv.san)}</b> — ${esc(o.notes[ply - 1])}`;
      if (ply >= o.moves.length) finishPractice();
    }
    function finishPractice() {
      fb.className = 'feedback show good';
      fb.innerHTML = `You played the whole ${esc(o.name)} correctly! Now try it against a bot.`;
      tone('win');
    }
    function practiceMove(from, to, promotion) {
      if (mode !== 'practice') return;
      const mv = chess.move({ from, to, promotion });
      if (!mv) return;
      const want = o.moves[ply];
      if (mv.san.replace(/[+#]/g, '') === want.replace(/[+#]/g, '')) {
        ply++; tries = 0;
        moveSound(mv, chess);
        sync(board, chess);
        $('#ml', root).innerHTML = movesHTML(chess.history(), 0, ply - 1);
        $('#note', root).innerHTML = `<b>${esc(mv.san)}</b> — ${esc(o.notes[ply - 1])}`;
        fb.className = 'feedback show good'; fb.innerHTML = 'Correct!';
        if (ply >= o.moves.length) finishPractice(); else autoReply();
      } else {
        tries++;
        sync(board, chess);
        tone('bad');
        const exp = new Chess(chess.fen()); exp.undo();
        chess.undo();
        setTimeout(() => { if (alive) sync(board, chess); }, 700);
        const w = chess.moves({ verbose: true }).find(m => m.san.replace(/[+#]/g, '') === want.replace(/[+#]/g, ''));
        fb.className = 'feedback show bad';
        if (tries >= 2 && w) { fb.innerHTML = `The book move is <b>${esc(w.san)}</b>: ${esc(o.notes[ply])}`; board.setArrows([{ from: w.from, to: w.to, color: 'purple' }]); }
        else fb.innerHTML = `${esc(mv.san)} is a legal move, but it is not the ${esc(o.name)} main line. ${w ? `Hint: move your ${Coach.NAME[w.piece]}.` : ''}`;
      }
    }
    $('#playfrom', root).onclick = () => { handoff = { play: { moves: o.moves.slice(), color: o.side, title: o.name } }; location.hash = '#play'; };
    show(0);
    return () => { alive = false; clearInterval(timer); };
  }

  // ================================================================ PUZZLES
  function viewPuzzles(root) {
    let alive = true, pIdx = Math.max(0, PUZZLES.findIndex(p => !progress.puzzles[p.id]));
    let chess, me, userMoves, busy, pre, prePromise, assisted, hintN;
    root.innerHTML = `
      <div class="work">
        <div><div class="board-holder" id="pb"></div></div>
        <div class="panel">
          <div class="card">
            <div class="crumbs"><span id="pnum"></span></div>
            <h2 id="ptitle"></h2>
            <p class="step-text" id="pgoal"></p>
            <div class="feedback" id="fb" role="status"></div>
          </div>
          <div class="controls">
            <button class="btn coach" id="hint">Hint</button>
            <button class="btn" id="show">Show the answer</button>
            <button class="btn" id="again">Try again</button>
            <span class="grow"></span>
            <button class="btn primary" id="nextp">Next puzzle</button>
          </div>
          <div class="card"><h3>All puzzles <span class="muted" id="solvedn" style="font-size:15px"></span></h3><div class="puz-list" id="plist"></div></div>
        </div>
      </div>`;
    const fb = $('#fb', root);
    const board = makeBoard($('#pb', root), { chess: () => chess, onMove: (f, t, pr) => onMove(f, t, pr), canMove: () => !busy && userMoves < needed() });
    const P = () => PUZZLES[pIdx];
    const needed = () => P().goal === 'mate' ? P().n : P().length;
    const say = (k, h) => { fb.className = 'feedback show ' + k; fb.innerHTML = h; };
    function startFen(p) { const c = new Chess(p.fen || undefined); (p.moves || []).forEach(m => c.move(m)); return c.fen(); }
    function renderList() {
      $('#plist', root).innerHTML = PUZZLES.map((p, i) => `<button class="${i === pIdx ? 'on' : ''}" data-i="${i}"><span class="tick ${progress.puzzles[p.id] ? 'done' : ''}"></span>${i + 1}. ${esc(p.theme)}</button>`).join('');
      root.querySelectorAll('#plist button').forEach(b => b.onclick = () => load(+b.dataset.i));
      $('#solvedn', root).textContent = `(${PUZZLES.filter(p => progress.puzzles[p.id]).length} of ${PUZZLES.length} solved)`;
    }
    function analyzePre() {
      const fen = chess.fen();
      pre = null;
      prePromise = engines.coach.analyze(fen, [], { timeMs: 1200, multiPV: 99, allLines: true }).then(r => { if (alive && chess.fen() === fen) pre = r; return r; });
    }
    function load(i) {
      engines.coach.cancel();
      pIdx = i; const p = P();
      chess = new Chess(startFen(p));
      me = chess.sideToMove(); userMoves = 0; busy = false; assisted = false; hintN = 0;
      board.setOrientation(me);
      board.clearAnnotations();
      sync(board, chess, null);
      $('#pnum', root).textContent = `Puzzle ${i + 1} of ${PUZZLES.length}`;
      $('#ptitle', root).textContent = p.theme;
      const who = me === 'w' ? 'White' : 'Black';
      $('#pgoal', root).innerHTML = p.goal === 'mate' ? `<b>${who} to move.</b> Checkmate in ${p.n} move${p.n > 1 ? 's' : ''}.` : `<b>${who} to move.</b> Win material.`;
      fb.className = 'feedback';
      board.setInteractive(true);
      renderList();
      analyzePre();
    }
    function solved() {
      say('good', assisted ? 'Solved with a little help. Try the next one on your own!' : 'Solved! Brilliant.');
      tone('win');
      if (!assisted) { progress.puzzles[P().id] = true; saveProgress(); }
      board.setInteractive(false);
      renderList();
    }
    async function opponentReply() {
      busy = true;
      say('info', '<span class="thinking"><i></i><i></i><i></i></span>');
      const r = await engines.coach.analyze(chess.fen(), [], { timeMs: 700 });
      if (!alive || !r || !r.lines.length) return;
      await wait(250);
      const mv = chess.move(r.lines[0].san);
      moveSound(mv, chess);
      sync(board, chess);
      busy = false;
      say('info', `Good! ${me === 'w' ? 'Black' : 'White'} replied <b>${esc(mv.san)}</b>. Keep going!`);
      analyzePre();
    }
    async function onMove(from, to, promotion, auto) {
      if (busy) return;
      const fenBefore = chess.fen();
      const mv = chess.move({ from, to, promotion });
      if (!mv) return;
      moveSound(mv, chess);
      board.setArrows([]); board.setMarks({});
      sync(board, chess);
      const p = P();
      if (chess.isCheckmate()) { userMoves = needed(); solved(); return; }
      busy = true;
      say('info', '<span class="thinking"><i></i><i></i><i></i></span> Checking your move…');
      let good = false;
      if (p.goal === 'mate') {
        const remaining = p.n - userMoves - 1;
        if (remaining > 0 && !chess.status().over) {
          const r = await engines.coach.analyze(chess.fen(), [], { timeMs: 1500 });
          if (!alive) return;
          good = !!(r && r.lines.length && r.lines[0].mate < 0 && -r.lines[0].mate <= remaining);
        }
      } else {
        const r = pre || await prePromise;
        if (!alive) return;
        const sol = p.solution[userMoves * 2];
        if (sol && mv.san.replace(/[+#]/g, '') === sol.replace(/[+#]/g, '')) good = true;
        else if (r && r.lines.length) {
          const mine = r.lines.find(l => l.san === mv.san);
          good = !!mine && lineScore(mine) >= lineScore(r.lines[0]) - 60 && lineScore(mine) >= 150;
        }
      }
      busy = false;
      if (!good) {
        tone('bad');
        say('bad', auto ? 'Hmm, the computer could not confirm that line.' : 'Not quite — that lets your opponent off the hook. Try again!');
        busy = true;
        setTimeout(() => { if (!alive) return; chess.load(fenBefore); sync(board, chess, null); busy = false; analyzePre(); }, 1100);
        return;
      }
      userMoves++;
      if (userMoves >= needed()) { solved(); return; }
      opponentReply();
    }
    $('#hint', root).onclick = async () => {
      if (busy || userMoves >= needed()) return;
      hintN++;
      if (hintN === 1) { say('info', md(P().hint)); return; }
      const r = pre || await prePromise;
      if (!alive || !r || !r.lines.length) return;
      const sol = P().solution[userMoves * 2];
      const san = sol && chess.findMove(sol) ? sol : r.lines[0].san;
      const m = chess.moves({ verbose: true }).find(x => x.san.replace(/[+#]/g, '') === san.replace(/[+#]/g, ''));
      if (!m) return;
      assisted = true;
      board.setMarks({ [m.from]: 'hint' });
      say('info', `Look at your ${Coach.NAME[m.piece]} on ${m.from}.`);
    };
    $('#show', root).onclick = async () => {
      if (busy || userMoves >= needed()) return;
      assisted = true;
      const r = pre || await prePromise;
      if (!alive) return;
      const sol = P().solution[userMoves * 2];
      const san = sol && chess.findMove(sol) ? sol : r && r.lines.length ? r.lines[0].san : null;
      const m = san && chess.moves({ verbose: true }).find(x => x.san.replace(/[+#]/g, '') === san.replace(/[+#]/g, ''));
      if (!m) return;
      board.setArrows([{ from: m.from, to: m.to, color: 'purple' }]);
      say('info', `The answer is <b>${esc(m.san)}</b>. ${esc(Coach.explainMove(chess, m.san, r && r.lines.find(l => l.san === m.san)).reasons[0] || '')}`);
      await wait(1400);
      if (!alive) return;
      onMove(m.from, m.to, m.promotion, true);
    };
    $('#again', root).onclick = () => load(pIdx);
    $('#nextp', root).onclick = () => load((pIdx + 1) % PUZZLES.length);
    load(pIdx);
    return () => { alive = false; };
  }

  // ================================================================ PLAY
  let gameSeq = 0;
  function viewPlay(root) {
    let alive = true;
    let botIdx = Math.min(BOTS.length - 1, Math.max(0, store.get('ptk-bot', 1)));
    let color = store.get('ptk-color', 'w');
    const opts = Object.assign({ coach: true, evalbar: true }, store.get('ptk-play-opts', {}));
    const from = handoff && handoff.play; handoff = null;
    if (from) color = from.color;
    let g = null, board = null;

    function setup() {
      root.innerHTML = `
        <div class="setup band">
          <div><h1>Play a bot</h1><p class="muted">${from ? `Starting from the <b>${esc(from.title)}</b> position. ` : ''}Choose an opponent, pick your color and decide how much help you want.</p></div>
          <div class="bot-pick" id="bots">${BOTS.map((b, i) => `
            <button class="card bot-card ${i === botIdx ? 'on' : ''}" data-i="${i}" type="button">
              <span class="bot-face" style="background:${b.color}">${pieceIcon('b' + b.piece)}</span>
              <span><b>${esc(b.name)}</b> <span class="rt">≈${b.rating}</span><br><span class="muted" style="font-size:14px">${esc(b.tagline)}</span></span>
            </button>`).join('')}</div>
          <div class="card" style="display:grid;gap:14px">
            <div class="row"><b style="min-width:7em">Your color</b><div class="seg" id="col"><button data-v="w">White</button><button data-v="r">Random</button><button data-v="b">Black</button></div></div>
            <label class="switch"><input type="checkbox" id="oc" ${opts.coach ? 'checked' : ''}> Coach Olive reviews each move and warns about threats</label>
            <label class="switch"><input type="checkbox" id="oe" ${opts.evalbar ? 'checked' : ''}> Show the evaluation bar</label>
            <div><button class="btn primary" id="go">Start game</button></div>
          </div>
        </div>`;
      const paintCol = () => root.querySelectorAll('#col button').forEach(b => b.classList.toggle('on', b.dataset.v === color));
      paintCol();
      root.querySelectorAll('#col button').forEach(b => b.onclick = () => { color = b.dataset.v; paintCol(); });
      root.querySelectorAll('#bots button').forEach(b => b.onclick = () => { botIdx = +b.dataset.i; root.querySelectorAll('#bots button').forEach(x => x.classList.toggle('on', x === b)); });
      $('#go', root).onclick = () => {
        opts.coach = $('#oc', root).checked; opts.evalbar = $('#oe', root).checked;
        store.set('ptk-play-opts', opts); store.set('ptk-bot', botIdx); store.set('ptk-color', color);
        startGame(color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color);
      };
    }

    function startGame(myColor) {
      engines.bot.cancel(); engines.coach.cancel();
      const bot = BOTS[botIdx];
      g = { id: ++gameSeq, chess: new Chess(), color: myColor, bot, reviews: [], over: false, pre: null, prePromise: null, hint: 0, coachHTML: '', warnHTML: '' };
      if (from) from.moves.forEach(m => g.chess.move(m));
      g.startPly = 0;
      root.innerHTML = `
        <div class="work">
          <div>
            <div class="player-bar" id="pt"></div>
            <div class="board-row ${opts.evalbar ? '' : 'noeval'}"><div class="evalbar" id="eb" ${opts.evalbar ? '' : 'hidden'} aria-label="Evaluation bar"><i style="height:50%"></i><span id="ebt" style="bottom:4px"></span></div><div class="board-holder" id="gb"></div></div>
            <div class="player-bar" id="pbm"></div>
          </div>
          <div class="panel">
            <div class="bot-mini"><span class="bot-face" style="background:${bot.color};width:52px;height:52px">${pieceIcon('b' + bot.piece)}</span><div class="bubble" id="say" style="flex:1"></div></div>
            ${opts.coach ? `<div class="card coach-card"><div class="coach-head">${OWL}<div><b>Coach Olive</b><div class="muted" style="font-size:14px" id="opname"></div></div></div><div class="coach-say" id="coach" aria-live="polite"></div><div class="row" style="margin-top:12px"><button class="btn coach small" id="hint">Hint</button><button class="btn small" id="best">Show best move</button></div></div>` : `<div class="muted" id="opname"></div>`}
            <div class="card"><h3>Moves</h3><div class="moves" id="ml"></div></div>
            <div class="controls">
              <button class="btn" id="undo">Take back</button>
              <button class="btn" id="flip">Flip board</button>
              <button class="btn" id="resign">Resign</button>
              <span class="grow"></span>
              <button class="btn primary" id="newg">New game</button>
            </div>
          </div>
        </div>`;
      board = makeBoard($('#gb', root), {
        chess: () => g.chess,
        onMove: (f, t, p) => userMove({ from: f, to: t, promotion: p }),
        canMove: () => !g.over && g.chess.sideToMove() === g.color && !g.botThinking
      });
      board.setOrientation(myColor);
      $('#flip', root).onclick = () => { board.flip(); renderBars(); };
      $('#undo', root).onclick = takeback;
      $('#resign', root).onclick = () => { if (!g.over) gameOver({ over: true, reason: 'resign', result: g.color === 'w' ? '0-1' : '1-0' }); };
      $('#newg', root).onclick = () => { engines.bot.cancel(); engines.coach.cancel(); g.id = -1; setup(); };
      if (opts.coach) { $('#hint', root).onclick = () => hint(false); $('#best', root).onclick = () => hint(true); }
      botSay(bot.lines.hello);
      setCoach(opts.coach ? `Hi! I'm Coach Olive. After each of your moves I'll tell you how it went${myColor === 'w' ? '. You have White — make the first move!' : '. You have Black — let\'s see what ' + esc(bot.name) + ' plays.'}` : '');
      nextTurn();
    }

    function botSay(t) { const s = $('#say', root); if (s) s.textContent = t; }
    function setCoach(html) { g.coachHTML = html; paintCoach(); }
    function paintCoach() { const c = $('#coach', root); if (c) c.innerHTML = g.coachHTML + g.warnHTML; }

    function renderBars() {
      const flipped = board.orientation !== g.color;
      const top = flipped ? 'me' : 'bot', bottom = flipped ? 'bot' : 'me';
      const mat = Coach.material(g.chess);
      const counts = { w: {}, b: {} };
      Object.values(g.chess.pieceMap()).forEach(c => { counts[c[0]][c[1]] = (counts[c[0]][c[1]] || 0) + 1; });
      const init = { P: 8, N: 2, B: 2, R: 2, Q: 1 };
      const captured = side => { // pieces of `side` that are gone
        let html = '';
        for (const t of ['Q', 'R', 'B', 'N', 'P']) { const n = Math.max(0, init[t] - (counts[side][t] || 0)); for (let k = 0; k < n; k++) html += Pieces.pieceSVG(side + t); }
        return html;
      };
      const bar = who => {
        const isMe = who === 'me';
        const col = isMe ? g.color : (g.color === 'w' ? 'b' : 'w');
        const opp = col === 'w' ? 'b' : 'w';
        const adv = mat[col] - mat[opp];
        const face = isMe ? `<span class="avatar" style="background:var(--primary-soft)">${pieceIcon(col + 'K')}</span>` : `<span class="avatar" style="background:${g.bot.color}">${pieceIcon('b' + g.bot.piece)}</span>`;
        return `${face}<span class="who">${isMe ? 'You' : esc(g.bot.name)} <span class="muted" style="font-weight:700;font-size:14px">${isMe ? '' : '≈' + g.bot.rating}</span></span><span class="caps">${captured(opp)}${adv > 0 ? `<span class="adv">+${adv}</span>` : ''}</span>`;
      };
      $('#pt', root).innerHTML = bar(top);
      $('#pbm', root).innerHTML = bar(bottom);
    }
    function renderMoves() {
      const ml = $('#ml', root);
      ml.innerHTML = movesHTML(g.chess.history(), 0, g.chess.history().length - 1, g.chess.history().map((_, i) => g.reviews[i] && g.reviews[i].grade));
      ml.scrollTop = ml.scrollHeight;
      const n = detectOpening(g.chess);
      const on = $('#opname', root);
      if (on) on.textContent = n ? 'Opening: ' + n : '';
    }
    function refresh() { sync(board, g.chess); renderBars(); renderMoves(); }
    function updateEval(r, chessAt) {
      if (!opts.evalbar || !r || !r.lines.length) return;
      const l = r.lines[0];
      const sign = chessAt.sideToMove() === 'w' ? 1 : -1;
      const cp = sign * (l.mate ? (l.mate > 0 ? 3000 : -3000) : l.score);
      const pct = 100 / (1 + Math.pow(10, -cp / 400));
      const bar = $('#eb i', root), t = $('#ebt', root);
      if (!bar) return;
      const whiteBottom = board.orientation === 'w';
      bar.style.height = (whiteBottom ? pct : 100 - pct) + '%';
      bar.style.top = whiteBottom ? '' : '0'; bar.style.bottom = whiteBottom ? '0' : '';
      const d = Coach.describeEval(cp, l.mate ? sign * l.mate : 0);
      t.textContent = d.short.replace('−', '-');
      t.style.color = cp >= 0 === whiteBottom ? '#25302e' : '#fff';
      t.style.top = (cp >= 0) === whiteBottom ? '' : '4px'; t.style.bottom = (cp >= 0) === whiteBottom ? '4px' : '';
      $('#eb', root).title = d.text;
    }

    function nextTurn() {
      refresh();
      const st = g.chess.status();
      if (st.over) { gameOver(st); return; }
      if (g.chess.sideToMove() === g.color) playerTurn(); else botTurn();
    }
    function playerTurn() {
      board.setInteractive(true);
      g.hint = 0;
      board.setMarks({}); board.setArrows([]);
      if (!opts.coach && !opts.evalbar) return;
      const id = g.id, ply = g.chess.history().length;
      const at = new Chess(g.chess.fen());
      g.pre = null;
      g.prePromise = engines.coach.analyze(g.chess.startFen, g.chess.history(), { timeMs: 1000 }).then(r => {
        if (alive && g.id === id && g.chess.history().length === ply && r) { g.pre = r; updateEval(r, at); }
        return r;
      });
      if (opts.coach) {
        g.warnHTML = warnHTML(Coach.threats(g.chess));
        paintCoach();
        verifyDanger(id, ply);
      }
    }
    /**
     * Check the quick warnings with the engine instead of trusting a one-move
     * look: a piece that seems loose may be tactically protected, and material
     * the bot leaves lying around may be bait.
     */
    async function verifyDanger(id, ply) {
      const pos = new Chess(g.chess.fen());
      const stale = () => !alive || g.id !== id || g.chess.history().length !== ply;
      const them = pos.sideToMove() === 'w' ? 'b' : 'w';
      const pre = await g.prePromise;
      if (stale() || !pre || !pre.lines.length) return;
      let th = Coach.threats(pos);
      if (th.some(t => t.kind === 'hanging') && !pos.inCheck()) {
        const flipped = new Chess(pos.fen());
        flipped.setTurn(them);
        const v = await engines.coach.analyze(flipped.fen(), [], { timeMs: 700, multiPV: 99, allLines: true });
        if (stale()) return;
        if (v && v.lines.length) th = Coach.threats(pos, v);
      }
      const extra = [];
      const best = pre.lines[0];
      const bait = pos.hangingPieces(them).filter(h => h.gain >= 180)[0];
      if (bait && best.to !== bait.square) {
        const cap = pos.moves({ verbose: true }).find(m => m.to === bait.square && m.from === bait.by);
        if (cap) {
          const r = await engines.coach.analyze(pos.fen(), [cap.san], { timeMs: 800 });
          if (stale()) return;
          if (r && r.lines.length && -Coach.normScore(r.lines[0]) < Coach.normScore(best) - 150) {
            const text = Coach.trapWarning(pos, cap.san, r.lines[0]);
            if (text) extra.push({ kind: 'trap', text });
          }
        }
      }
      g.warnHTML = warnHTML(extra.concat(th));
      paintCoach();
    }
    function warnHTML(list) {
      return list.slice(0, 2).map(t => `<div class="warn ${t.kind === 'poisoned' ? 'ok' : ''}">${esc(t.text)}</div>`).join('');
    }
    async function userMove(input) {
      if (g.over || g.chess.sideToMove() !== g.color) return;
      const before = new Chess(g.chess.fen());
      const ply = g.chess.history().length;
      const prePromise = g.prePromise;
      const mv = g.chess.move(input);
      if (!mv) return;
      moveSound(mv, g.chess);
      board.setMarks({}); board.setArrows([]);
      g.warnHTML = '';
      board.setInteractive(false);
      refresh();
      if (opts.coach && prePromise) review(before, mv, prePromise, ply, g.id);
      await wait(150);
      if (!alive) return;
      nextTurn();
    }
    async function review(before, mv, prePromise, ply, id) {
      setCoach('<span class="thinking"><i></i><i></i><i></i></span> Looking at your move…');
      const pre = await prePromise;
      if (!alive || g.id !== id || !pre || !pre.lines.length) return;
      const after = new Chess(before.fen()); after.move(mv.san);
      let post = null;
      if (!after.status().over) {
        post = await engines.coach.analyze(before.fen(), [mv.san], { depth: Math.max(1, pre.depth - 1), timeMs: 1200 });
        if (!alive || g.id !== id || !post) return;
      }
      let rev = Coach.reviewMove(before, mv.san, pre, post);
      if (!rev) return;
      if (post && rev.lossPct > 10) {
        // Before calling a move a mistake, look much deeper: sacrifices and
        // long-term ideas often only prove themselves several moves later.
        setCoach('<span class="thinking"><i></i><i></i><i></i></span> Looking deeper before judging that move…');
        const deep = await engines.coach.analyze(before.fen(), [mv.san], { timeMs: 3000 });
        if (!alive || g.id !== id) return;
        if (deep && deep.lines.length && deep.depth >= post.depth) rev = Coach.reviewMove(before, mv.san, pre, deep) || rev;
      }
      g.reviews[ply] = rev;
      renderMoves();
      let html = `<p><span class="grade ${rev.grade.tone}">${esc(rev.grade.label)}</span> <b>${esc(rev.played)}</b></p><p>${esc(rev.text)}</p>`;
      if (rev.bestWhy && rev.best !== rev.played) html += `<p><b>Better was ${esc(rev.best)}.</b> ${esc(rev.bestWhy.reasons[0] || '')}</p>`;
      if (rev.context) html += `<p class="muted">${esc(rev.context)}</p>`;
      setCoach(html);
    }
    async function botTurn() {
      board.setInteractive(false);
      g.botThinking = true;
      const id = g.id, ply = g.chess.history().length;
      const t0 = Date.now();
      let san = null;
      const book = g.bot.book && ply < 14 && g.chess.startFen === new Chess().fen() ? bookMoves(g.chess) : [];
      if (book.length) san = book[Math.floor(Math.random() * book.length)];
      else {
        const multi = g.bot.noise > 0 || g.bot.randomChance > 0;
        const r = await engines.bot.analyze(g.chess.startFen, g.chess.history(), { depth: g.bot.depth, timeMs: g.bot.timeMs, multiPV: multi ? 99 : 1, allLines: multi });
        if (!alive || g.id !== id || g.chess.history().length !== ply || !r) return;
        san = multi ? BotLogic.chooseMove(g.bot, r.lines) : (r.lines[0] && r.lines[0].san);
      }
      const delay = 550 - (Date.now() - t0);
      if (delay > 0) await wait(delay);
      if (!alive || g.id !== id || g.chess.history().length !== ply) return;
      let mv = san && g.chess.move(san);
      if (!mv) { const all = g.chess.moves(); mv = g.chess.move(all[Math.floor(Math.random() * all.length)]); }
      g.botThinking = false;
      moveSound(mv, g.chess);
      if (g.chess.inCheck() && Math.random() < 0.6) botSay(g.bot.lines.check);
      else if (mv.captured && Math.random() < 0.5) botSay(g.bot.lines.capture);
      nextTurn();
    }
    function takeback() {
      if (!g.chess.history().length) return;
      engines.bot.cancel(); engines.coach.cancel();
      g.id = ++gameSeq; g.botThinking = false; g.over = false;
      g.chess.undo();
      if (g.chess.sideToMove() !== g.color && g.chess.history().length) g.chess.undo();
      g.reviews.length = g.chess.history().length;
      setCoach(opts.coach ? 'Move taken back. Have another look!' : '');
      nextTurn();
    }
    async function hint(full) {
      if (g.over || g.chess.sideToMove() !== g.color) return;
      setCoach('<span class="thinking"><i></i><i></i><i></i></span> Thinking…');
      const r = g.pre || await g.prePromise;
      if (!alive || !r || !r.lines.length || g.chess.sideToMove() !== g.color) return;
      const line = r.lines[0];
      if (!g.chess.findMove(line.san)) return; // safety: never show an illegal suggestion
      g.hint++;
      if (!full && g.hint === 1) {
        const h = Coach.hint(g.chess, line);
        board.setMarks({ [h.square]: 'hint' });
        setCoach(`<p>${esc(h.text)}</p><p class="muted">Press Hint again to see the move.</p>`);
        return;
      }
      const m = g.chess.moves({ verbose: true }).find(x => x.san === line.san);
      board.setArrows([{ from: m.from, to: m.to, color: 'purple' }]);
      board.setMarks({});
      const ex = Coach.explainMove(g.chess, line.san, line);
      setCoach(`<p><b>Coach suggests ${esc(line.san)}</b></p><ul>${ex.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`);
    }
    function gameOver(st) {
      g.over = true;
      board.setInteractive(false);
      engines.bot.cancel();
      const mine = g.color === 'w' ? '1-0' : '0-1';
      const outcome = st.result === '1/2-1/2' ? 'draw' : st.result === mine ? 'win' : 'loss';
      botSay(outcome === 'win' ? g.bot.lines.lose : outcome === 'loss' ? g.bot.lines.win : g.bot.lines.draw);
      tone(outcome === 'win' ? 'win' : outcome === 'loss' ? 'bad' : 'good');
      const counts = {};
      g.reviews.forEach(r => { if (r) counts[r.grade.label] = (counts[r.grade.label] || 0) + 1; });
      const summary = Object.keys(counts).length ? `<p class="muted">Your moves: ${Object.entries(counts).map(([k, v]) => `${v} × ${esc(k.toLowerCase())}`).join(', ')}</p>` : '';
      const reason = st.reason === 'resign' ? 'You resigned.' : Coach.reasonText(st);
      const moments = g.reviews.map((r, i) => (r ? { r, i } : null)).filter(x => x && ['brilliant', 'mistake', 'blunder', 'missed'].includes(x.r.grade.key))
        .sort((a, b) => (b.r.grade.key === 'brilliant') - (a.r.grade.key === 'brilliant') || b.r.lossPct - a.r.lossPct).slice(0, 3).sort((a, b) => a.i - b.i);
      const momentsHTML = moments.length ? `<p style="margin-bottom:4px"><b>Key moments</b></p><ul class="moments">${moments.map(x => `<li><i class="gr ${x.r.grade.tone}"></i><b>${Math.floor(x.i / 2) + 1}${x.i % 2 ? '…' : '.'} ${esc(x.r.played)}</b> — ${esc(x.r.grade.label)}${x.r.grade.key === 'brilliant' ? '' : x.r.best && x.r.best !== x.r.played ? ` (better was ${esc(x.r.best)})` : ''}</li>`).join('')}</ul>` : '';
      const m = document.createElement('div');
      m.className = 'modal-bg';
      m.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt"><h2 id="mt">${outcome === 'win' ? 'You won!' : outcome === 'loss' ? `${esc(g.bot.name)} won` : 'It\'s a draw'}</h2><p>${esc(reason)}</p>${summary}${momentsHTML}
        <div class="row" style="justify-content:center"><button class="btn primary" id="again">Play again</button><button class="btn coach" id="rev">Review with the coach</button><button class="btn" id="close">Close</button></div></div>`;
      document.body.appendChild(m);
      const close = () => m.remove();
      $('#close', m).onclick = close;
      $('#again', m).onclick = () => { close(); startGame(g.color); };
      $('#rev', m).onclick = () => { close(); handoff = { review: { start: g.chess.startFen, moves: g.chess.history(), reviews: g.reviews.slice(), color: g.color } }; location.hash = '#coach'; };
      $('#again', m).focus();
      cleanupModal = close;
    }
    let cleanupModal = null;
    if (from) { setup(); } else setup();
    return () => { alive = false; if (cleanupModal) cleanupModal(); };
  }

  // ================================================================ COACH BOARD (analysis)
  function viewCoachBoard(root) {
    let alive = true;
    const rv = handoff && handoff.review; handoff = null;
    let startFen = rv ? rv.start : new Chess().fen();
    let line = rv ? rv.moves.slice() : [];
    let reviews = rv ? rv.reviews : [];
    let cur = line.length;
    let chess = new Chess(startFen);
    let reqId = 0;
    root.innerHTML = `
      <div class="work">
        <div>
          <div class="board-row"><div class="evalbar" id="eb" aria-label="Evaluation bar"><i style="height:50%"></i><span id="ebt" style="bottom:4px"></span></div><div class="board-holder" id="ab"></div></div>
          <div class="row" style="margin-top:12px;justify-content:center">
            <button class="btn small" id="start" aria-label="Go to start">⏮</button>
            <button class="btn small" id="back" aria-label="Back one move">◀</button>
            <button class="btn small" id="fwd" aria-label="Forward one move">▶</button>
            <button class="btn small" id="end" aria-label="Go to end">⏭</button>
            <button class="btn small" id="flip">Flip</button>
            <button class="btn small" id="reset">New board</button>
          </div>
        </div>
        <div class="panel">
          <div class="card coach-card">
            <div class="coach-head">${OWL}<div><b>Coach Olive</b><div class="muted" style="font-size:14px">${rv ? 'Reviewing your game — click any move.' : 'Move pieces for both sides, then ask me anything.'}</div></div></div>
            <div class="row">
              <button class="btn coach" id="ask">What is the best move?</button>
              <button class="btn" id="threat">What do they threaten?</button>
            </div>
            <label class="switch"><input type="checkbox" id="auto"> Analyse every position automatically</label>
            <div id="out" aria-live="polite"></div>
          </div>
          <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Moves</h3><span class="muted" id="opname" style="font-size:14px"></span></div><div class="moves" id="ml" style="margin-top:8px"></div></div>
          <div class="card"><h3>Set up a position</h3><p class="muted" style="font-size:15px">Paste a FEN (a standard position code) to study any position.</p>
            <div class="fen-row"><input id="fen" aria-label="FEN" spellcheck="false" autocomplete="off"><button class="btn" id="load">Load</button><button class="btn" id="copy">Copy</button></div>
            <div class="feedback" id="fenmsg"></div>
          </div>
        </div>
      </div>`;
    const out = $('#out', root);
    const board = makeBoard($('#ab', root), { chess: () => chess, onMove: (f, t, p) => userMove(f, t, p) });
    if (rv && rv.color === 'b') board.setOrientation('b');
    function rebuild() {
      chess = new Chess(startFen);
      for (let i = 0; i < cur; i++) chess.move(line[i]);
    }
    function render() {
      sync(board, chess);
      board.setArrows([]); board.setMarks({});
      $('#ml', root).innerHTML = movesHTML(line, startPly(), cur - 1, line.map((_, i) => reviews[i] && reviews[i].grade));
      root.querySelectorAll('#ml button').forEach(b => b.onclick = () => go(+b.dataset.i + 1));
      $('#fen', root).value = chess.fen();
      $('#back', root).disabled = $('#start', root).disabled = cur === 0;
      $('#fwd', root).disabled = $('#end', root).disabled = cur >= line.length;
      const n = detectOpening(chess);
      $('#opname', root).textContent = n ? n : '';
      const rev = reviews[cur - 1];
      const st = chess.status();
      out.innerHTML = '';
      if (st.over) out.innerHTML = `<div class="feedback show info">${esc(Coach.reasonText(st))}</div>`;
      else if (rev) {
        out.innerHTML = `<div style="margin-top:10px"><p><span class="grade ${rev.grade.tone}">${esc(rev.grade.label)}</span> <b>${esc(rev.played)}</b></p><p>${esc(rev.text)}</p>${rev.bestWhy && rev.best !== rev.played ? `<p><b>Better was ${esc(rev.best)}.</b> ${esc(rev.bestWhy.reasons[0] || '')}</p>` : ''}${rev.context ? `<p class="muted">${esc(rev.context)}</p>` : ''}</div>`;
      }
      if ($('#auto', root).checked && !st.over) ask();
      else evalBar(null);
    }
    function startPly() { const c = new Chess(startFen); return (c.full - 1) * 2 + (c.sideToMove() === 'b' ? 1 : 0); }
    function go(i) { cur = Math.max(0, Math.min(line.length, i)); rebuild(); render(); }
    function userMove(f, t, p) {
      const mv = chess.move({ from: f, to: t, promotion: p });
      if (!mv) return;
      moveSound(mv, chess);
      if (line[cur] !== mv.san) { line = line.slice(0, cur); reviews = reviews.slice(0, cur); line.push(mv.san); }
      cur++;
      render();
    }
    function evalBar(r, at) {
      const bar = $('#eb i', root), t = $('#ebt', root);
      if (!r || !r.lines.length) { bar.style.height = '50%'; t.textContent = ''; return; }
      const l = r.lines[0], sign = at.sideToMove() === 'w' ? 1 : -1;
      const cp = sign * (l.mate ? (l.mate > 0 ? 3000 : -3000) : l.score);
      const pct = 100 / (1 + Math.pow(10, -cp / 400));
      const whiteBottom = board.orientation === 'w';
      bar.style.height = (whiteBottom ? pct : 100 - pct) + '%';
      bar.style.top = whiteBottom ? '' : '0'; bar.style.bottom = whiteBottom ? '0' : '';
      const d = Coach.describeEval(cp, l.mate ? sign * l.mate : 0);
      t.textContent = d.short.replace('−', '-');
      t.style.color = (cp >= 0) === whiteBottom ? '#25302e' : '#fff';
      t.style.top = (cp >= 0) === whiteBottom ? '' : '4px'; t.style.bottom = (cp >= 0) === whiteBottom ? '4px' : '';
      return d;
    }
    async function ask() {
      const st = chess.status();
      if (st.over) return;
      const id = ++reqId, at = new Chess(chess.fen());
      out.insertAdjacentHTML('beforeend', '<p class="thinking-row"><span class="thinking"><i></i><i></i><i></i></span> Thinking…</p>');
      const r = await engines.coach.analyze(startFen, line.slice(0, cur), { timeMs: 1600, multiPV: 3 });
      if (!alive || id !== reqId || !r || !r.lines.length) return;
      const d = evalBar(r, at);
      const colors = ['green', 'blue', 'orange'], hex = { green: '#4f9a78', blue: '#5b84c4', orange: '#e39a4f' };
      const legal = r.lines.filter(l => at.findMove(l.san)); // never show an illegal suggestion
      board.setArrows(legal.map((l, i) => ({ from: l.from, to: l.to, color: colors[i], width: i ? 12 : 16, opacity: i ? 0.65 : 0.85 })));
      const who = at.sideToMove() === 'w' ? 'White' : 'Black';
      const prev = out.querySelector('.thinking-row'); if (prev) prev.remove();
      const top = r.lines[0], sgn = at.sideToMove() === 'w' ? 1 : -1;
      const note = Coach.balanceNote(at, sgn * (top.mate ? (top.mate > 0 ? 3000 : -3000) : top.score));
      out.insertAdjacentHTML('beforeend', `<p style="margin-top:10px"><b>${esc(d.text)}</b></p>${note ? `<p class="muted">${esc(note)}</p>` : ''}<div class="lines">${legal.map((l, i) => {
        const ex = Coach.explainMove(at, l.san, l);
        const ev = l.mate ? (l.mate > 0 ? `mate in ${l.mate}` : `gets mated in ${-l.mate}`) : `${l.score >= 0 ? '+' : '−'}${(Math.abs(l.score) / 100).toFixed(1)} for ${who}`;
        return `<div class="line-card"><h4><span class="sw" style="background:${hex[colors[i]]}"></span>${i === 0 ? 'Best' : i === 1 ? 'Also good' : 'Another idea'}: ${esc(l.san)} <span class="muted" style="font-weight:700;font-size:14px">(${ev})</span></h4><p>${esc(ex.reasons.filter(x => !/^Likely continuation/.test(x)).slice(0, 3).join(' '))}</p></div>`;
      }).join('')}</div>`);
    }
    async function threat() {
      const at = new Chess(chess.fen());
      const them = at.sideToMove() === 'w' ? 'Black' : 'White';
      if (at.status().over) return;
      if (at.inCheck()) { out.innerHTML = `<p style="margin-top:10px">You are <b>in check</b> right now — deal with that first!</p>`; return; }
      const list = Coach.threats(at);
      const flipped = new Chess(at.fen()); flipped.setTurn(at.sideToMove() === 'w' ? 'b' : 'w');
      const id = ++reqId;
      out.innerHTML = '<p><span class="thinking"><i></i><i></i><i></i></span> Thinking…</p>';
      const r = await engines.coach.analyze(flipped.fen(), [], { timeMs: 1200, multiPV: 99, allLines: true });
      if (!alive || id !== reqId) return;
      const verified = r && r.lines.length ? Coach.threats(at, r) : list;
      let html = verified.length ? verified.map(t => `<div class="warn ${t.kind === 'poisoned' ? 'ok' : ''}">${esc(t.text)}</div>`).join('') : '';
      if (r && r.lines.length && flipped.findMove(r.lines[0].san)) {
        const l = r.lines[0];
        const ex = Coach.explainMove(flipped, l.san, l);
        board.setArrows([{ from: l.from, to: l.to, color: 'red' }]);
        // the explanation is written for the mover; keep only the parts that read correctly to the other player
        const why = ex.reasons.find(x => !/\byour?\b|\byou\b/i.test(x) && !/^Likely continuation/.test(x));
        html += `<p style="margin-top:10px">If it were ${them}'s turn, they would like to play <b>${esc(l.san)}</b>.${why ? ' ' + esc(why) : ''}</p>`;
      }
      if (!verified.some(t => t.kind === 'hanging' || t.kind === 'mate')) html += '<p class="muted">Nothing of yours can be won right now.</p>';
      out.innerHTML = html;
    }
    $('#ask', root).onclick = () => { out.innerHTML = ''; ask(); };
    $('#threat', root).onclick = threat;
    $('#auto', root).onchange = () => render();
    $('#start', root).onclick = () => go(0);
    $('#back', root).onclick = () => go(cur - 1);
    $('#fwd', root).onclick = () => go(cur + 1);
    $('#end', root).onclick = () => go(line.length);
    $('#flip', root).onclick = () => { board.flip(); render(); };
    $('#reset', root).onclick = () => { startFen = new Chess().fen(); line = []; reviews = []; cur = 0; rebuild(); render(); };
    $('#load', root).onclick = () => {
      const f = $('#fen', root).value.trim();
      const v = window.ChessLib.validateFen(f);
      const msg = $('#fenmsg', root);
      if (!v.ok) { msg.className = 'feedback show bad'; msg.textContent = v.error; return; }
      msg.className = 'feedback';
      startFen = new Chess(f).fen(); line = []; reviews = []; cur = 0; rebuild(); render();
      board.setOrientation(chess.sideToMove());
    };
    $('#copy', root).onclick = async () => {
      const msg = $('#fenmsg', root);
      try { await navigator.clipboard.writeText(chess.fen()); msg.className = 'feedback show good'; msg.textContent = 'Copied!'; }
      catch (e) { $('#fen', root).select(); msg.className = 'feedback show info'; msg.textContent = 'Select the text above and copy it.'; }
    };
    document.addEventListener('keydown', keys);
    function keys(e) {
      if (e.target.closest('input, .board')) return;
      if (e.key === 'ArrowLeft') go(cur - 1);
      if (e.key === 'ArrowRight') go(cur + 1);
    }
    rebuild(); render();
    return () => { alive = false; document.removeEventListener('keydown', keys); };
  }

  // ---------------------------------------------------------------- router
  const VIEWS = { home: viewHome, learn: viewLearn, lesson: viewLesson, openings: viewOpenings, opening: viewOpening, puzzles: viewPuzzles, play: viewPlay, coach: viewCoachBoard };
  const TITLES = { home: 'Learn Chess', learn: 'Lessons', lesson: 'Lesson', openings: 'Openings', opening: 'Opening', puzzles: 'Puzzles', play: 'Play a Bot', coach: 'Coach Board' };
  let cleanup = null;
  function route() {
    if (cleanup) { try { cleanup(); } catch (e) { /* ignore */ } cleanup = null; }
    engines.bot.cancel(); engines.coach.cancel();
    const hash = (location.hash || '#home').slice(1);
    let view = hash, param = null;
    const m = /^(lesson|opening)-(.+)$/.exec(hash);
    if (m) { view = m[1]; param = m[2]; }
    if (!VIEWS[view]) view = 'home';
    const navKey = { lesson: 'learn', opening: 'openings' }[view] || view;
    document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + navKey));
    app.innerHTML = '';
    window.scrollTo(0, 0);
    document.title = 'Pawn to King — ' + TITLES[view];
    cleanup = VIEWS[view](app, param) || null;
  }
  window.addEventListener('hashchange', route);
  renderPrefs();
  route();
})();
