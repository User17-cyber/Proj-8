/*
 * Pawn to King — puzzles. goal 'mate' (n = moves) or 'win' (win material).
 * Any move the engine confirms is just as good is accepted, not only the
 * listed solution. All puzzles are verified by tests/content.test.js.
 */
(function (root) {
  'use strict';
  const PUZZLES = [
    { id: 'p1', theme: 'Back-rank mate', goal: 'mate', n: 1, fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', solution: ['Rd8#'], hint: 'The black king has no escape squares on the 7th rank.' },
    { id: 'p2', theme: 'Scholar\'s mate', goal: 'mate', n: 1, fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4', solution: ['Qxf7#'], hint: 'Which square near the black king is defended only by the king?' },
    { id: 'p3', theme: 'Fool\'s mate', goal: 'mate', n: 1, fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', solution: ['Qh4#'], hint: 'White opened the diagonal next to the king.' },
    { id: 'p4', theme: 'Smothered mate', goal: 'mate', n: 1, fen: 'r5rk/6pp/7N/8/8/8/1Q6/6K1 w - - 0 1', solution: ['Nf7#'], hint: 'The king is boxed in by its own pieces.' },
    { id: 'p5', theme: 'Queen + bishop', goal: 'mate', n: 1, fen: 'r1b1k2r/pppp1ppp/2n5/2b1p3/2B1P1nq/2NP4/PPP2PPP/R1BQK1NR b KQkq - 0 1', solution: ['Qxf2#'], hint: 'Three black pieces aim at the same square.' },
    { id: 'p6', theme: 'Rook + king', goal: 'mate', n: 1, fen: '4k3/8/4K3/8/8/8/8/7R w - - 0 1', solution: ['Rh8#'], hint: 'Your king already takes away three squares.' },
    { id: 'p7', theme: 'Back-rank mate', goal: 'mate', n: 1, fen: '1k6/ppp5/8/8/8/8/5PPP/4Q1K1 w - - 0 1', solution: ['Qe8#'], hint: 'The black king is trapped by its own pawns.' },
    { id: 'p8', theme: 'Arabian mate', goal: 'mate', n: 1, fen: '7k/1R6/5N2/8/8/8/8/7K w - - 0 1', solution: ['Rh7#'], hint: 'The knight guards a key square next to the king.' },
    { id: 'p9', theme: 'Epaulette mate', goal: 'mate', n: 1, fen: '3rkr2/8/8/8/8/8/Q7/7K w - - 0 1', solution: ['Qe6#'], hint: 'The rooks block their own king.' },
    { id: 'p10', theme: 'Deflection', goal: 'mate', n: 2, fen: '2r3k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', solution: ['Qd8+', 'Rxd8', 'Rxd8#'], hint: 'Lure the defender away from the back rank.' },
    { id: 'p11', theme: 'Smothered mate', goal: 'mate', n: 2, fen: '5r1k/6pp/7N/3Q4/8/8/8/6K1 w - - 0 1', solution: ['Qg8+', 'Rxg8', 'Nf7#'], hint: 'A queen sacrifice forces the rook to block its own king.' },
    { id: 'p12', theme: 'King + rook', goal: 'mate', n: 2, fen: 'k7/8/2K5/8/8/8/8/7R w - - 0 1', solution: ['Kb6', 'Kb8', 'Rh8#'], hint: 'First take squares away with your king.' },
    { id: 'p13', theme: 'Légal\'s mate', goal: 'mate', n: 2, moves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1'], solution: ['Bxf7+', 'Ke7', 'Nd5#'], hint: 'Forget the queen — look for checks.' },
    { id: 'p14', theme: 'Knight fork', goal: 'win', fen: '4k1n1/pp3ppp/4q3/1N6/8/8/PP3PPP/3Q2K1 w - - 0 1', solution: ['Nc7+'], length: 2, hint: 'A knight check can attack two pieces at once.' },
    { id: 'p15', theme: 'Skewer', goal: 'win', fen: '6q1/p7/4k3/8/8/8/6PP/4KB2 w - - 0 1', solution: ['Bc4+'], length: 2, hint: 'Check the king along the diagonal that leads to the queen.' },
    { id: 'p16', theme: 'Pin', goal: 'win', fen: '6k1/6pp/4q3/8/8/1P6/8/R2K1B2 w - - 0 1', solution: ['Bc4'], length: 1, hint: 'Pin the queen to the king.' },
    { id: 'p17', theme: 'Discovered check', goal: 'win', fen: '4k3/pp4pp/8/2q1N3/8/8/PP4PP/4R2K w - - 0 1', solution: ['Nd3+'], length: 2, hint: 'Move the knight with check from the rook — and hit the queen.' },
    { id: 'p18', theme: 'Pawn fork', goal: 'win', fen: '6k1/5pp1/7p/2n1b3/8/2PP4/5PPP/RNB3K1 w - - 0 1', solution: ['d4'], length: 1, hint: 'A pawn can attack two pieces at once.' },
    { id: 'p19', theme: 'Queen fork', goal: 'win', fen: 'r5k1/6pp/8/8/8/8/5PPP/3Q2K1 w - - 0 1', solution: ['Qd5+'], length: 2, hint: 'Check the king and attack the rook in one move.' },
    { id: 'p20', theme: 'Free piece', goal: 'win', fen: '4k3/pp6/8/4p3/3n2b1/8/PP6/3QK3 w - - 0 1', solution: ['Qxg4'], length: 1, hint: 'One black piece has no defender.' },
    { id: 'p21', theme: 'Counting', goal: 'win', fen: '3k4/8/5p2/4n3/8/3B1N2/8/4R1K1 w - - 0 1', solution: ['Nxe5'], length: 1, hint: 'Two attackers, one defender — capture with the cheaper piece.' }
  ];
  root.PUZZLES = PUZZLES;
  if (typeof module === 'object' && module.exports) module.exports = { PUZZLES };
})(typeof self !== 'undefined' ? self : this);
