/*
 * Pawn to King — interactive 2D board.
 * Click-to-move or drag-and-drop, legal-move dots, last-move and check
 * highlights, arrows, stars and marks for lessons, a promotion picker and
 * full keyboard control (arrow keys + Enter/Space).
 */
(function (root) {
  'use strict';
  const FILES = 'abcdefgh';
  const SVGNS = 'http://www.w3.org/2000/svg';

  class Board {
    /**
     * opts.getMoves(square) -> [{to, promotion}]   legal moves for the piece on square
     * opts.onMove(from, to, promotion)               called for a chosen legal move
     * opts.canMove(square) -> bool                   may the user pick up this piece?
     */
    constructor(container, opts) {
      this.opts = Object.assign({ getMoves: () => [], onMove: () => {}, canMove: () => true, coords: true, showDests: true }, opts || {});
      this.orientation = 'w';
      this.interactive = true;
      this.pieces = {};       // square -> element
      this.position = {};     // square -> code
      this.selected = null;
      this.cursor = 'e2';
      this.lastMove = null;
      this.check = null;
      this.marks = {};
      this.arrows = [];
      this.el = document.createElement('div');
      this.el.className = 'board';
      this.el.tabIndex = 0;
      this.el.setAttribute('role', 'application');
      this.el.setAttribute('aria-label', 'Chess board. Use arrow keys to move the cursor and Enter to pick up or drop a piece.');
      this.sqLayer = document.createElement('div'); this.sqLayer.className = 'sq-layer';
      this.pcLayer = document.createElement('div'); this.pcLayer.className = 'pc-layer';
      this.arLayer = document.createElementNS(SVGNS, 'svg'); this.arLayer.setAttribute('class', 'ar-layer');
      this.arLayer.setAttribute('viewBox', '0 0 800 800');
      this.live = document.createElement('div'); this.live.className = 'sr-only'; this.live.setAttribute('aria-live', 'polite');
      this.el.append(this.sqLayer, this.pcLayer, this.arLayer, this.live);
      container.appendChild(this.el);
      this.buildSquares();
      this.bind();
    }

    // ------------------------------------------------------------ geometry
    sqToXY(sq) {
      const f = FILES.indexOf(sq[0]), r = +sq[1] - 1;
      return this.orientation === 'w' ? [f, 7 - r] : [7 - f, r];
    }
    xyToSq(x, y) {
      if (x < 0 || x > 7 || y < 0 || y > 7) return null;
      return this.orientation === 'w' ? FILES[x] + (8 - y) : FILES[7 - x] + (y + 1);
    }
    pointToSq(clientX, clientY) {
      const r = this.el.getBoundingClientRect();
      const x = Math.floor((clientX - r.left) / (r.width / 8));
      const y = Math.floor((clientY - r.top) / (r.height / 8));
      return this.xyToSq(x, y);
    }

    buildSquares() {
      this.sqLayer.innerHTML = '';
      this.sqEls = {};
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const sq = this.xyToSq(x, y);
        const d = document.createElement('div');
        const light = (FILES.indexOf(sq[0]) + +sq[1]) % 2 === 1;
        d.className = 'sq ' + (light ? 'light' : 'dark');
        d.dataset.sq = sq;
        if (this.opts.coords) {
          if (y === 7) { const c = document.createElement('span'); c.className = 'coord file'; c.textContent = sq[0]; d.appendChild(c); }
          if (x === 0) { const c = document.createElement('span'); c.className = 'coord rank'; c.textContent = sq[1]; d.appendChild(c); }
        }
        this.sqLayer.appendChild(d);
        this.sqEls[sq] = d;
      }
      this.paintSquares();
    }

    // ------------------------------------------------------------ public API
    setOrientation(c) {
      if (c === this.orientation) return;
      this.orientation = c;
      this.buildSquares();
      for (const sq in this.pieces) this.placeEl(this.pieces[sq], sq);
      this.drawArrows();
    }
    flip() { this.setOrientation(this.orientation === 'w' ? 'b' : 'w'); }
    setInteractive(on) { this.interactive = on; this.el.classList.toggle('locked', !on); if (!on) this.deselect(); }

    /** pos: { e4: 'wP', ... }. opts: lastMove [from,to], check square */
    setPosition(pos, opts) {
      opts = opts || {};
      this.lastMove = opts.lastMove || null;
      this.check = opts.check || null;
      this.deselect(true);
      const old = this.pieces;
      const next = {};
      const spare = [];
      for (const sq in old) {
        if (pos[sq] === this.position[sq]) next[sq] = old[sq];
        else spare.push({ sq, el: old[sq], code: this.position[sq] });
      }
      const needed = Object.keys(pos).filter(sq => !next[sq]);
      for (const sq of needed) {
        let bestI = -1, bestD = 99;
        const [x, y] = this.sqToXY(sq);
        spare.forEach((s, i) => {
          if (s.code !== pos[sq]) return;
          const [sx, sy] = this.sqToXY(s.sq);
          const d = Math.abs(sx - x) + Math.abs(sy - y);
          if (d < bestD) { bestD = d; bestI = i; }
        });
        let el;
        if (bestI >= 0 && opts.animate !== false) { el = spare.splice(bestI, 1)[0].el; }
        else { el = this.makePiece(pos[sq]); }
        next[sq] = el;
        this.placeEl(el, sq);
      }
      for (const s of spare) { s.el.classList.add('gone'); setTimeout(() => s.el.remove(), 180); }
      this.pieces = next;
      this.position = Object.assign({}, pos);
      this.paintSquares();
    }
    setMarks(marks) { this.marks = marks || {}; this.paintSquares(); }
    setArrows(arrows) { this.arrows = arrows || []; this.drawArrows(); }
    clearAnnotations() { this.marks = {}; this.arrows = []; this.paintSquares(); this.drawArrows(); }
    announce(text) { this.live.textContent = text; }

    // ------------------------------------------------------------ rendering
    makePiece(code) {
      const el = document.createElement('div');
      el.className = 'piece';
      el.dataset.code = code;
      el.innerHTML = root.Pieces.pieceSVG(code);
      this.pcLayer.appendChild(el);
      return el;
    }
    placeEl(el, sq) {
      const [x, y] = this.sqToXY(sq);
      el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
      el.dataset.sq = sq;
    }
    paintSquares() {
      if (!this.sqEls) return;
      for (const sq in this.sqEls) {
        const d = this.sqEls[sq];
        d.classList.remove('last', 'sel', 'dest', 'cap', 'check', 'cursor', 'm-good', 'm-bad', 'm-focus', 'm-star', 'm-hint', 'm-done');
        const old = d.querySelector('.star'); if (old) old.remove();
      }
      if (this.lastMove) for (const s of this.lastMove) this.sqEls[s] && this.sqEls[s].classList.add('last');
      if (this.check && this.sqEls[this.check]) this.sqEls[this.check].classList.add('check');
      for (const sq in this.marks) {
        const d = this.sqEls[sq];
        if (!d) continue;
        const m = this.marks[sq];
        d.classList.add('m-' + m);
        if (m === 'star') {
          const s = document.createElement('span');
          s.className = 'star';
          s.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3L2.9 9.4l6.4-.7z"/></svg>';
          d.appendChild(s);
        }
      }
      if (this.selected) {
        this.sqEls[this.selected].classList.add('sel');
        if (this.opts.showDests) for (const m of this.dests) {
          this.sqEls[m.to].classList.add(this.position[m.to] || m.ep ? 'cap' : 'dest');
        }
      }
      if (this.kbActive && this.sqEls[this.cursor]) this.sqEls[this.cursor].classList.add('cursor');
    }
    drawArrows() {
      const g = this.arLayer;
      g.innerHTML = '';
      const colors = { green: '#4f9a78', blue: '#5b84c4', red: '#d1666a', orange: '#e39a4f', purple: '#8a7cc4', grey: '#7d8790' };
      const defs = document.createElementNS(SVGNS, 'defs');
      for (const k in colors) {
        defs.insertAdjacentHTML('beforeend', `<marker id="ah-${k}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${colors[k]}"/></marker>`);
      }
      g.appendChild(defs);
      for (const a of this.arrows) {
        const [x1, y1] = this.sqToXY(a.from), [x2, y2] = this.sqToXY(a.to);
        const c = colors[a.color] ? a.color : 'green';
        const cx1 = x1 * 100 + 50, cy1 = y1 * 100 + 50;
        let cx2 = x2 * 100 + 50, cy2 = y2 * 100 + 50;
        const len = Math.hypot(cx2 - cx1, cy2 - cy1);
        const shrink = 30;
        cx2 -= (cx2 - cx1) / len * shrink; cy2 -= (cy2 - cy1) / len * shrink;
        const line = document.createElementNS(SVGNS, 'line');
        line.setAttribute('x1', cx1); line.setAttribute('y1', cy1); line.setAttribute('x2', cx2); line.setAttribute('y2', cy2);
        line.setAttribute('stroke', colors[c]); line.setAttribute('stroke-width', a.width || 16);
        line.setAttribute('stroke-linecap', 'round'); line.setAttribute('opacity', a.opacity || 0.82);
        line.setAttribute('marker-end', `url(#ah-${c})`);
        g.appendChild(line);
      }
    }

    // ------------------------------------------------------------ selection
    select(sq) {
      const moves = this.opts.getMoves(sq) || [];
      this.selected = sq;
      this.dests = moves;
      this.paintSquares();
      if (this.pieces[sq]) this.pieces[sq].classList.add('lift');
    }
    deselect(silent) {
      if (this.selected && this.pieces[this.selected]) this.pieces[this.selected].classList.remove('lift');
      this.selected = null; this.dests = [];
      if (!silent) this.paintSquares();
    }
    tryMove(from, to) {
      const opts = this.dests.filter(m => m.to === to);
      if (!opts.length) return false;
      if (opts.some(m => m.promotion)) {
        this.askPromotion(from, to, opts.map(m => m.promotion));
        return true;
      }
      this.deselect();
      this.opts.onMove(from, to);
      return true;
    }
    askPromotion(from, to, allowed) {
      const color = this.position[from][0];
      const wrap = document.createElement('div');
      wrap.className = 'promo';
      const [x, y] = this.sqToXY(to);
      const col = document.createElement('div');
      col.className = 'promo-col';
      col.style.left = (x * 12.5) + '%';
      const fromTop = y === 0;
      col.style[fromTop ? 'top' : 'bottom'] = '0';
      for (const t of ['q', 'n', 'r', 'b']) {
        if (!allowed.includes(t)) continue;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'promo-btn';
        b.setAttribute('aria-label', 'Promote to ' + root.Pieces.NAMES[t.toUpperCase()]);
        b.innerHTML = root.Pieces.pieceSVG(color + t.toUpperCase());
        b.addEventListener('click', e => { e.stopPropagation(); wrap.remove(); this.deselect(); this.opts.onMove(from, to, t); });
        col.appendChild(b);
      }
      wrap.appendChild(col);
      wrap.addEventListener('click', () => { wrap.remove(); this.deselect(); });
      this.el.appendChild(wrap);
      const first = col.querySelector('button');
      if (first) first.focus();
    }

    // ------------------------------------------------------------ input
    bind() {
      let drag = null;
      this.el.addEventListener('pointerdown', e => {
        if (!this.interactive || e.button !== 0 || e.target.closest('.promo')) return;
        const sq = this.pointToSq(e.clientX, e.clientY);
        if (!sq) return;
        this.kbActive = false;
        if (this.selected && this.selected !== sq && this.dests.some(m => m.to === sq)) {
          e.preventDefault();
          this.tryMove(this.selected, sq);
          return;
        }
        const code = this.position[sq];
        if (code && this.opts.canMove(sq)) {
          e.preventDefault();
          const wasSelected = this.selected === sq;
          this.deselect(true);
          this.select(sq);
          const el = this.pieces[sq];
          const rect = this.el.getBoundingClientRect();
          drag = { from: sq, el, rect, startX: e.clientX, startY: e.clientY, moved: false, wasSelected };
          this.el.setPointerCapture(e.pointerId);
        } else {
          this.deselect();
        }
      });
      this.el.addEventListener('pointermove', e => {
        if (!drag) return;
        const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        drag.moved = true;
        const size = drag.rect.width / 8;
        const x = (e.clientX - drag.rect.left) / size - 0.5, y = (e.clientY - drag.rect.top) / size - 0.5;
        drag.el.classList.add('dragging');
        drag.el.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
        const over = this.pointToSq(e.clientX, e.clientY);
        for (const s in this.sqEls) this.sqEls[s].classList.toggle('hover', s === over && this.dests.some(m => m.to === s));
      });
      const end = e => {
        if (!drag) return;
        const d = drag; drag = null;
        for (const s in this.sqEls) this.sqEls[s].classList.remove('hover');
        d.el.classList.remove('dragging');
        if (d.moved) {
          const to = this.pointToSq(e.clientX, e.clientY);
          this.placeEl(d.el, d.from);
          if (to && to !== d.from && this.tryMove(d.from, to)) return;
          if (to !== d.from) this.deselect();
        } else if (d.wasSelected) {
          this.deselect();
        }
      };
      this.el.addEventListener('pointerup', end);
      this.el.addEventListener('pointercancel', e => { if (drag) { this.placeEl(drag.el, drag.from); drag.el.classList.remove('dragging'); drag = null; } });
      this.el.addEventListener('keydown', e => {
        if (!this.interactive) return;
        const keys = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
        if (keys[e.key]) {
          e.preventDefault();
          this.kbActive = true;
          const [x, y] = this.sqToXY(this.cursor);
          const n = this.xyToSq(Math.max(0, Math.min(7, x + keys[e.key][0])), Math.max(0, Math.min(7, y + keys[e.key][1])));
          this.cursor = n;
          this.paintSquares();
          const code = this.position[n];
          this.announce(n + (code ? ' ' + (code[0] === 'w' ? 'white ' : 'black ') + root.Pieces.NAMES[code[1]] : ' empty'));
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.kbActive = true;
          const sq = this.cursor;
          if (this.selected && this.dests.some(m => m.to === sq)) { this.tryMove(this.selected, sq); return; }
          if (this.position[sq] && this.opts.canMove(sq)) {
            this.deselect(true); this.select(sq);
            this.announce('Picked up piece on ' + sq + '. ' + this.dests.length + ' possible moves.');
          } else this.deselect();
        } else if (e.key === 'Escape') this.deselect();
      });
      this.el.addEventListener('focus', () => { this.kbActive = false; });
    }
  }
  root.Board = Board;
})(typeof self !== 'undefined' ? self : this);
