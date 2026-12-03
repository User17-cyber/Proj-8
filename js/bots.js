/* Pawn to King — computer opponents. Weaker bots add randomness on top of real search; every move is legal. */
(function (root) {
  'use strict';
  const BOTS = [
    { id: 'pip', name: 'Pip', piece: 'P', rating: 250, color: '#f3c7a6', tagline: 'Just learned how the pieces move.',
      depth: 1, timeMs: 200, noise: 260, randomChance: 0.35, book: false,
      lines: { hello: 'Hi! I just learned chess yesterday. Be nice!', capture: 'Ooh, I got one!', check: 'Check! Is that right?', lose: 'You beat me! Can we play again?', win: 'Wait… I won?!', draw: 'A draw! Nobody loses!' } },
    { id: 'rosa', name: 'Rosa', piece: 'R', rating: 600, color: '#bcd8c9', tagline: 'Likes grabbing pieces. Doesn\'t always look back.',
      depth: 1, timeMs: 250, noise: 120, randomChance: 0.08, book: false,
      lines: { hello: 'Let\'s play! I love capturing things.', capture: 'Mine now!', check: 'Check!', lose: 'Good game — you were sharper.', win: 'Yes! Good game!', draw: 'A draw, fair enough.' } },
    { id: 'benny', name: 'Benny', piece: 'B', rating: 900, color: '#c9d4ef', tagline: 'Knows the basics and a few openings.',
      depth: 2, timeMs: 400, noise: 70, randomChance: 0.02, book: true,
      lines: { hello: 'I\'ve been practising my openings. Ready?', capture: 'Thanks for that!', check: 'Check — watch your king.', lose: 'Well played. I\'ll study more.', win: 'Good game! Keep practising.', draw: 'Draw — a fair result.' } },
    { id: 'nova', name: 'Nova', piece: 'N', rating: 1200, color: '#e5d1f0', tagline: 'A clever club player who loves forks.',
      depth: 3, timeMs: 700, noise: 30, randomChance: 0, book: true,
      lines: { hello: 'Knights are my favourite. Careful with your pieces!', capture: 'A fair capture.', check: 'Check!', lose: 'Impressive. You earned that.', win: 'Good game! Review it with the coach.', draw: 'A hard-fought draw.' } },
    { id: 'quinn', name: 'Quinn', piece: 'Q', rating: 1600, color: '#f0d8b4', tagline: 'Strong and solid — plays for small advantages.',
      depth: 6, timeMs: 1200, noise: 8, randomChance: 0, book: true,
      lines: { hello: 'I play solid chess. Show me your best.', capture: 'I\'ll take that.', check: 'Check.', lose: 'Excellent play. Well deserved.', win: 'Good game. Check where it turned.', draw: 'A balanced game.' } },
    { id: 'gizmo', name: 'Grandmaster Gizmo', piece: 'K', rating: 2000, color: '#cfd8dc', tagline: 'Thinks deeply. Only for the brave!',
      depth: 40, timeMs: 2500, noise: 0, randomChance: 0, book: true,
      lines: { hello: 'Welcome. I calculate many moves ahead.', capture: 'Material matters.', check: 'Check.', lose: 'Remarkable! You beat the machine.', win: 'Good game. You will get stronger.', draw: 'A draw against me is a fine result.' } }
  ];

  function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  /** Pick a move from engine lines (all root moves scored). Returns a SAN. */
  function chooseMove(bot, lines) {
    if (!lines || !lines.length) return null;
    if (bot.randomChance && Math.random() < bot.randomChance) return lines[Math.floor(Math.random() * lines.length)].san;
    if (!bot.noise) return lines[0].san;
    let best = null, bestScore = -Infinity;
    for (const l of lines) {
      const base = l.mate ? (l.mate > 0 ? 20000 - l.mate : -20000 - l.mate) : l.score;
      const s = base + gauss() * bot.noise;
      if (s > bestScore) { bestScore = s; best = l; }
    }
    return best.san;
  }
  root.BOTS = BOTS;
  root.BotLogic = { chooseMove };
  if (typeof module === 'object' && module.exports) module.exports = { BOTS, chooseMove };
})(typeof self !== 'undefined' ? self : this);
