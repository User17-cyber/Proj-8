/* Pawn to King — original piece artwork (simple, rounded, readable at any size). */
(function (root) {
  'use strict';
  const BASE = '<rect x="9.5" y="35" width="26" height="5.5" rx="2.6"/>';
  const SHAPES = {
    P: BASE +
      '<path d="M14.5 35 L18.5 23.5 H26.5 L30.5 35 Z"/>' +
      '<rect x="16" y="20" width="13" height="4" rx="2"/>' +
      '<circle cx="22.5" cy="14" r="5.6"/>',
    R: BASE +
      '<rect x="12.5" y="31" width="20" height="4.5" rx="1.5"/>' +
      '<path d="M15 31 L16 18.5 H29 L30 31 Z"/>' +
      '<path d="M12.5 18.5 V9 H17 V12.2 H20.4 V9 H24.6 V12.2 H28 V9 H32.5 V18.5 Z" stroke-linejoin="round"/>' +
      '<path class="d" d="M16.5 22.5 H28.5" fill="none"/>',
    N: BASE +
      '<path d="M14 35 C13.5 28.5 17 25 20.5 21.6 C18.6 21.9 16 23.3 13.4 25.2 C11.3 26.7 9.2 25.2 9.9 22.8 C11 18.6 14.6 13.6 18.6 11.1 L17.8 6.6 L22.2 9.8 C30.6 10.2 34.6 17 34.4 25.6 L34 35 Z" stroke-linejoin="round"/>' +
      '<circle class="e" cx="18.6" cy="15.4" r="1.4"/>' +
      '<path class="d" d="M26.5 13.5 C29.5 16.5 30.8 21 30.6 27" fill="none"/>',
    B: BASE +
      '<rect x="14.5" y="30" width="16" height="5" rx="2"/>' +
      '<path d="M16.4 30 C13.4 24.4 15.2 18.8 22.5 11.8 C29.8 18.8 31.6 24.4 28.6 30 Z" stroke-linejoin="round"/>' +
      '<circle cx="22.5" cy="8.6" r="2.7"/>' +
      '<path class="d" d="M25.2 16.4 L20.4 22.6" fill="none"/>',
    Q: BASE +
      '<rect x="12" y="30" width="21" height="5" rx="2"/>' +
      '<path d="M13 30 L9.8 15.8 L15.2 23.2 L16.6 11.6 L20 22.2 L22.5 9.6 L25 22.2 L28.4 11.6 L29.8 23.2 L35.2 15.8 L32 30 Z" stroke-linejoin="round"/>' +
      '<circle cx="9.8" cy="13.6" r="2.3"/><circle cx="16.6" cy="9.4" r="2.3"/><circle cx="22.5" cy="7.4" r="2.3"/>' +
      '<circle cx="28.4" cy="9.4" r="2.3"/><circle cx="35.2" cy="13.6" r="2.3"/>',
    K: BASE +
      '<rect x="12.5" y="30" width="20" height="5" rx="2"/>' +
      '<path d="M14 30 C9.4 24.6 10.4 17.6 16 16.8 C19.4 16.4 21.6 18.6 22.5 21.6 C23.4 18.6 25.6 16.4 29 16.8 C34.6 17.6 35.6 24.6 31 30 Z" stroke-linejoin="round"/>' +
      '<rect x="21.1" y="4" width="2.8" height="13" rx="1"/>' +
      '<rect x="17.6" y="7.4" width="9.8" height="2.8" rx="1"/>'
  };
  const STYLE = {
    w: { fill: '#fdfcf9', stroke: '#3e3a36', detail: '#3e3a36', eye: '#3e3a36' },
    b: { fill: '#4a4652', stroke: '#24212a', detail: '#cfc8d8', eye: '#efeaf6' }
  };
  function pieceSVG(code) {
    const c = code[0], t = code[1].toUpperCase();
    const s = STYLE[c];
    const body = SHAPES[t]
      .replace(/class="d"/g, `stroke="${s.detail}" stroke-width="1.4" stroke-linecap="round"`)
      .replace(/class="e"/g, `fill="${s.eye}" stroke="none"`);
    return `<svg viewBox="0 0 45 45" aria-hidden="true"><g fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.5">${body}</g></svg>`;
  }
  const NAMES = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
  root.Pieces = { pieceSVG, NAMES };
})(typeof self !== 'undefined' ? self : this);
