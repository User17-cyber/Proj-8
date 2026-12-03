/*
 * Pawn to King — lesson curriculum.
 * Step types:
 *   info     – read and look (arrows / marks)
 *   quiz     – multiple choice
 *   stars    – move your piece to collect every star (your side keeps the move)
 *   capture  – capture every enemy piece (the enemy does not move)
 *   move     – play one of the accepted moves
 *   sequence – play a scripted line; the computer plays the replies
 *   mate     – deliver checkmate in one (any mating move counts)
 *   goal     – play it out against the computer: goal 'mate' or 'promote'
 *   safe     – make a move after which none of your pieces can be won
 *   line     – step through a demonstration line
 * Every position, move and claim is verified by tests/content.test.js.
 */
(function (root) {
  'use strict';
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const A = (from, to, color) => ({ from, to, color: color || 'green' });

  const UNITS = [
    {
      id: 'pieces', title: 'Meet the pieces', blurb: 'The board and how every piece moves and captures.',
      lessons: [
        {
          id: 'board', title: 'The chessboard', piece: 'wK',
          steps: [
            { t: 'info', text: 'A chessboard has **64 squares**: 8 rows called **ranks** (numbered 1–8) and 8 columns called **files** (lettered a–h). Every square has a name: its file letter, then its rank number. The glowing square is **e4**.', fen: '8/8/8/8/8/8/8/8 w - - 0 1', marks: { e4: 'focus' } },
            { t: 'info', text: 'Set the board up so each player has a **light square in the bottom-right corner**. A handy rhyme: *light on the right*.', fen: '8/8/8/8/8/8/8/8 w - - 0 1', marks: { h1: 'good', a8: 'good' } },
            { t: 'quiz', text: 'What is the name of the glowing square?', fen: '8/8/8/8/8/8/8/8 w - - 0 1', marks: { d5: 'focus' }, options: ['d5', 'e4', 'c5', 'd4'], answer: 0, explain: 'File d (the 4th column), rank 5 (the 5th row) — so it is d5.' },
            { t: 'info', text: 'This is how every game starts. Pawns stand in front; behind them, from the corners in: **rook, knight, bishop**, then the **queen** and **king** in the middle. The queen goes on her own color — the white queen on light d1, the black queen on dark d8.', fen: START, marks: { d1: 'focus', d8: 'focus' } },
            { t: 'quiz', text: 'Who makes the first move in a game of chess?', fen: START, options: ['White', 'Black', 'Whoever is older'], answer: 0, explain: 'White always moves first, then the players take turns — one move each.' }
          ]
        },
        {
          id: 'rook', title: 'The rook', piece: 'wR',
          steps: [
            { t: 'info', text: 'The **rook** moves in straight lines — up, down, left or right — as far as it likes. It cannot jump over pieces.', fen: '8/8/8/8/3R4/8/8/8 w - - 0 1', arrows: [A('d4', 'd8'), A('d4', 'd1'), A('d4', 'a4'), A('d4', 'h4')] },
            { t: 'stars', text: 'Collect all the stars with your rook. Click the rook, then click where it should go (or drag it).', fen: '8/8/8/8/8/8/8/R7 w - - 0 1', stars: ['a5', 'f5', 'f8'] },
            { t: 'stars', text: 'More stars! Plan a route — the fewer moves, the better.', fen: '8/8/8/8/8/8/8/7R w - - 0 1', stars: ['h6', 'c6', 'c2', 'g2'] },
            { t: 'capture', text: 'A piece **captures** by moving onto an enemy piece\'s square. Capture all the black pawns. (They will not move.)', fen: '8/1p6/8/8/1p3p2/8/8/1R6 w - - 0 1' }
          ]
        },
        {
          id: 'bishop', title: 'The bishop', piece: 'wB',
          steps: [
            { t: 'info', text: 'The **bishop** moves diagonally as far as it likes. Each bishop stays on its own color for the whole game — this one lives on dark squares.', fen: '8/8/8/8/3B4/8/8/8 w - - 0 1', arrows: [A('d4', 'h8'), A('d4', 'a1'), A('d4', 'a7'), A('d4', 'g1')] },
            { t: 'stars', text: 'Collect the stars with the bishop.', fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', stars: ['e3', 'h6', 'f8'] },
            { t: 'quiz', text: 'Can a bishop that starts on a dark square ever reach a light square?', fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', options: ['Yes, after enough moves', 'No, never'], answer: 1, explain: 'Moving diagonally always keeps you on the same color, so a dark-squared bishop stays on dark squares forever.' },
            { t: 'capture', text: 'Capture all the pawns with your light-squared bishop.', fen: '4p3/8/8/1p6/8/3p4/8/5B2 w - - 0 1' }
          ]
        },
        {
          id: 'queen', title: 'The queen', piece: 'wQ',
          steps: [
            { t: 'info', text: 'The **queen** is the most powerful piece: she moves like a rook **and** a bishop — any distance in any straight line.', fen: '8/8/8/8/3Q4/8/8/8 w - - 0 1', arrows: [A('d4', 'd8'), A('d4', 'h8'), A('d4', 'h4'), A('d4', 'g1'), A('d4', 'd1'), A('d4', 'a1'), A('d4', 'a4'), A('d4', 'a7')] },
            { t: 'stars', text: 'Collect the stars with your queen.', fen: '8/8/8/8/8/8/8/3Q4 w - - 0 1', stars: ['d6', 'g3', 'a3', 'a8'] },
            { t: 'capture', text: 'Capture every pawn with the queen.', fen: '8/1p6/3p4/8/8/6p1/8/3Q4 w - - 0 1' }
          ]
        },
        {
          id: 'knight', title: 'The knight', piece: 'wN',
          steps: [
            { t: 'info', text: 'The **knight** moves in an **L**: two squares one way, then one square to the side. It always lands on a square of the opposite color.', fen: '8/8/8/8/3N4/8/8/8 w - - 0 1', marks: { b3: 'good', b5: 'good', c2: 'good', c6: 'good', e2: 'good', e6: 'good', f3: 'good', f5: 'good' } },
            { t: 'info', text: 'The knight is the only piece that can **jump over** other pieces. That is why it can leave the starting position before any pawn moves.', fen: START, arrows: [A('g1', 'f3'), A('b1', 'c3')] },
            { t: 'stars', text: 'Hop to every star.', fen: '8/8/8/8/8/8/8/1N6 w - - 0 1', stars: ['c3', 'e4', 'f6', 'h7'] },
            { t: 'capture', text: 'Capture all three pawns with your knight.', fen: '8/8/8/3p4/8/2p1p3/8/1N6 w - - 0 1' }
          ]
        },
        {
          id: 'king', title: 'The king', piece: 'wK',
          steps: [
            { t: 'info', text: 'The **king** moves one square in any direction. He is the most important piece: if he is trapped, you lose the game.', fen: '8/8/8/8/4K3/8/8/8 w - - 0 1', marks: { d3: 'good', d4: 'good', d5: 'good', e3: 'good', e5: 'good', f3: 'good', f4: 'good', f5: 'good' } },
            { t: 'stars', text: 'Walk the king to every star.', fen: '8/8/8/8/8/8/8/4K3 w - - 0 1', stars: ['e3', 'g4', 'f6'] },
            { t: 'info', text: 'The king may **never** move onto a square where it could be captured. Here the black rook controls the whole d-file, so d3, d4 and d5 are forbidden.', fen: '3r4/8/8/8/4K3/8/8/8 w - - 0 1', marks: { d3: 'bad', d4: 'bad', d5: 'bad' }, arrows: [A('d8', 'd1', 'red')] },
            { t: 'quiz', text: 'The black rook controls the 2nd rank. How many squares can the white king move to?', fen: '8/8/8/8/8/8/1r6/4K3 w - - 0 1', options: ['2', '3', '5'], answer: 0, explain: 'Only d1 and f1. The squares d2, e2 and f2 are all attacked by the rook.' }
          ]
        },
        {
          id: 'pawn', title: 'The pawn', piece: 'wP',
          steps: [
            { t: 'info', text: 'Pawns move **straight forward** one square. On its very first move, a pawn may move **two squares**. Pawns never move backward.', fen: START, arrows: [A('e2', 'e4'), A('d2', 'd3')] },
            { t: 'info', text: 'Pawns are special: they **capture diagonally forward**, one square. This pawn can capture on d5 or f5 — but it cannot move straight ahead, because e5 is blocked.', fen: '8/8/8/3pnp2/4P3/8/8/8 w - - 0 1', arrows: [A('e4', 'd5', 'red'), A('e4', 'f5', 'red')] },
            { t: 'stars', text: 'March the pawn to the star. Remember: two squares are allowed on the first move.', fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', stars: ['e4', 'e6'] },
            { t: 'capture', text: 'Use your pawn to capture both black pawns.', fen: '8/8/8/3p4/4p3/3P4/8/8 w - - 0 1' },
            { t: 'move', text: 'When a pawn reaches the far side of the board it **promotes**: it turns into a queen, rook, bishop or knight. Push this pawn and promote it!', fen: '8/4P3/8/8/8/8/8/8 w - - 0 1', accept: ['e8=Q', 'e8=R', 'e8=B', 'e8=N'], success: 'Promotion! Most of the time you will choose a queen, because she is the strongest.' }
          ]
        },
        {
          id: 'values', title: 'Piece values', piece: 'wQ',
          steps: [
            { t: 'info', text: 'Pieces are worth different amounts. Count them in pawns: **pawn 1, knight 3, bishop 3, rook 5, queen 9**. The king is priceless — you cannot trade him.', fen: '8/8/8/8/PNBRQK2/8/8/8 w - - 0 1' },
            { t: 'move', text: 'Your knight can capture three different black pieces. Which capture wins the most?', fen: '8/3r1p2/2b5/4N3/8/8/8/8 w - - 0 1', accept: ['Nxd7'], success: 'Yes! The rook is worth 5 — more than the bishop (3) or the pawn (1).', wrong: 'That captures something, but another capture wins more. Compare the values!' },
            { t: 'move', text: 'One black piece is protected and one is not. Win the **free** one — don\'t give away your queen!', fen: '3r4/8/3p4/8/n7/8/8/3Q4 w - - 0 1', accept: ['Qxa4'], success: 'Exactly. The d6 pawn is guarded by the rook (Qxd6?? Rxd6 loses your queen), but the knight on a4 was free.', wrong: 'Careful — after that capture, can Black take back? Look for the piece nobody protects.' },
            { t: 'quiz', text: 'You can trade your bishop for their rook. Is that a good trade?', fen: '8/8/8/8/8/8/8/8 w - - 0 1', options: ['Yes — I win about 2 points', 'No — I lose about 2 points', 'It is an even trade'], answer: 0, explain: 'A rook (5) is worth more than a bishop (3), so you come out about 2 points ahead. This is called "winning the exchange".' }
          ]
        }
      ]
    },
    {
      id: 'rules', title: 'Rules & special moves', blurb: 'Check, checkmate, stalemate, castling, en passant, promotion and draws.',
      lessons: [
        {
          id: 'check', title: 'Check', piece: 'bK',
          steps: [
            { t: 'info', text: 'When a king is under attack it is in **check**. The player in check **must** get out of check on their very next move.', fen: '4r2k/8/8/8/8/8/8/4K3 w - - 0 1', arrows: [A('e8', 'e1', 'red')], marks: { e1: 'bad' } },
            { t: 'info', text: 'There are **three ways** out of check: **move** the king, **block** the attack, or **capture** the attacking piece.', fen: '4r2k/8/8/8/8/8/8/4KB2 w - - 0 1', arrows: [A('e8', 'e1', 'red')] },
            { t: 'move', text: 'Your king is in check from the rook. **Block** the check with your bishop.', fen: '4r2k/8/8/8/8/8/8/4KB2 w - - 0 1', accept: ['Be2'], success: 'Blocked! The bishop stands between the rook and your king — and your king protects it, so the rook cannot simply take it.', wrong: 'That gets you out of check too — but this time, try blocking with the bishop.' },
            { t: 'move', text: 'Now get out of check by **capturing** the attacker.', fen: '4r2k/8/3N4/8/8/8/8/4K3 w - - 0 1', accept: ['Nxe8'], success: 'Great — the attacking rook is gone.', wrong: 'Legal, but can you capture the piece that is giving check?' },
            { t: 'quiz', text: 'Is the white king in check?', fen: '7k/8/8/8/1b6/8/8/4K3 w - - 0 1', options: ['Yes', 'No'], answer: 0, explain: 'Yes — the bishop on b4 attacks e1 along the diagonal b4–c3–d2–e1.' }
          ]
        },
        {
          id: 'checkmate', title: 'Checkmate', piece: 'bK',
          steps: [
            { t: 'info', text: '**Checkmate** is when a king is in check and there is **no way out**: it cannot move, the attack cannot be blocked, and the attacker cannot be captured. Checkmate ends the game — the side that delivers it wins!', fen: 'R5k1/5ppp/8/8/8/8/5PPP/6K1 b - - 1 1', arrows: [A('a8', 'g8', 'red')], marks: { g8: 'bad' } },
            { t: 'mate', text: 'Your turn: deliver **checkmate in one move**.', fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', hint: 'The black king is trapped behind its own pawns. Which piece can reach the 8th rank?' },
            { t: 'mate', text: 'Checkmate in one with your queen. Your king helps!', fen: '7k/8/6K1/8/8/8/Q7/8 w - - 0 1', hint: 'Your king already covers g7 and h7. The queen must check and also cover g8.' },
            { t: 'quiz', text: 'White just played Qe7+. Is this checkmate?', fen: '4k3/4Q3/8/8/8/8/8/4K3 b - - 0 1', options: ['Yes, checkmate', 'No, the king can capture the queen'], answer: 1, explain: 'The queen is not protected, so Black simply plays Kxe7. A checking piece next to the king needs a defender.' }
          ]
        },
        {
          id: 'stalemate', title: 'Stalemate', piece: 'bK',
          steps: [
            { t: 'info', text: 'If it is your turn, you are **not** in check, but you have **no legal move**, it is **stalemate** — the game is a **draw**. Here Black to move: the king is not attacked, but every square around it is.', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', marks: { h8: 'focus', g8: 'bad', g7: 'bad', h7: 'bad' } },
            { t: 'mate', text: 'Win the game — careful, some queen moves only give stalemate! Find the **checkmate**.', fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', hint: 'Qf7 would be stalemate. You need a move that gives check.' },
            { t: 'quiz', text: 'Black to move. What is the result?', fen: 'k7/2Q5/1K6/8/8/8/8/8 b - - 0 1', options: ['Checkmate — White wins', 'Stalemate — a draw', 'The game goes on'], answer: 1, explain: 'The black king is not in check, but a7, b7, b8 are all covered. No legal move = stalemate.' }
          ]
        },
        {
          id: 'castling', title: 'Castling', piece: 'wR',
          steps: [
            { t: 'info', text: '**Castling** is a special move of king and rook together. The king moves **two squares** toward a rook, and that rook jumps to the other side of the king. It is the only time you move two pieces at once.', fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', arrows: [A('e1', 'g1'), A('h1', 'f1', 'blue'), A('e8', 'c8'), A('a8', 'd8', 'blue')] },
            { t: 'move', text: 'Castle **kingside** (short castling): move your king two squares toward the h1 rook.', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', accept: ['O-O'], success: 'Castled! The king is tucked away and the rook comes toward the center.' },
            { t: 'move', text: 'Now castle **queenside** (long castling).', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', accept: ['O-O-O'], success: 'Long castling — the rook lands on d1.' },
            { t: 'info', text: 'You may castle only if: the king and that rook have **not moved** yet, there is **nothing between** them, your king is **not in check**, and the king does **not pass through or land on** an attacked square.', fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1' },
            { t: 'quiz', text: 'Can White castle kingside here?', fen: '4k3/8/8/8/2b5/8/PPP2PPP/R3K2R w KQ - 0 1', marks: { f1: 'bad' }, options: ['Yes', 'No'], answer: 1, explain: 'No. The black bishop on c4 attacks f1, and the king would have to pass through f1. Queenside castling is still allowed.' }
          ]
        },
        {
          id: 'en-passant', title: 'En passant', piece: 'wP',
          steps: [
            { t: 'line', text: 'A pawn that jumps two squares can be captured **as if it had moved only one**. Watch: Black\'s pawn jumps past White\'s e5 pawn…', fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', moves: ['d5', 'exd6'], notes: ['The black pawn jumps two squares and lands right beside the white pawn.', 'White captures **en passant** ("in passing"): the pawn moves to d6 and the black pawn on d5 is removed.'] },
            { t: 'move', text: 'Black has just played d7–d5. Capture it **en passant**!', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', accept: ['exd6'], success: 'En passant! Remember: it is only allowed on the very next move after the two-square jump.' },
            { t: 'quiz', text: 'When can you capture en passant?', fen: '8/8/8/8/8/8/8/8 w - - 0 1', options: ['Any time later in the game', 'Only on the move right after the enemy pawn jumps two squares', 'Only with a knight'], answer: 1, explain: 'It is now or never — if you wait a move, the chance is gone.' }
          ]
        },
        {
          id: 'promotion', title: 'Promotion', piece: 'wQ',
          steps: [
            { t: 'move', text: 'Promote the pawn to a **queen**.', fen: '4k3/1P6/8/8/8/8/8/4K3 w - - 0 1', accept: ['b8=Q'], success: 'A brand new queen — and it even gives check!', wrong: 'You promoted, but here a queen is best — it attacks the most squares.' },
            { t: 'info', text: 'You may promote to **any** piece except a king or pawn — even if you still have your original queen. Sometimes a knight is best because it can check from unusual squares.', fen: '8/8/8/8/8/8/8/8 w - - 0 1' },
            { t: 'move', text: 'A rare trick: here a new **queen** would give **stalemate**! Promote to a piece that still wins.', fen: '8/5P1k/5K2/8/8/8/8/8 w - - 0 1', accept: ['f8=R'], success: 'Right! With a rook the black king can still move (to h6), so the game goes on — and king + rook wins.', wrong: 'After that move, does Black have any legal move left — and can you still win? Try another piece.', hint: 'f8=Q covers g8, h8, g7 and h6. Which piece leaves the king a square but can still checkmate later?' }
          ]
        },
        {
          id: 'draws', title: 'Draws', piece: 'wK',
          steps: [
            { t: 'info', text: 'Not every game has a winner. A game is a **draw** by: **stalemate**, **agreement**, **insufficient material** (nobody can possibly checkmate), **threefold repetition** (the same position three times) or the **fifty-move rule** (50 moves each with no capture and no pawn move).', fen: '8/8/4k3/8/8/3NK3/8/8 w - - 0 1' },
            { t: 'quiz', text: 'Only kings and one white knight are left. What happens?', fen: '8/8/4k3/8/8/3NK3/8/8 w - - 0 1', options: ['White wins with patience', 'It is a draw — a lone knight cannot checkmate'], answer: 1, explain: 'King + knight (or king + bishop) against a lone king cannot force — or even reach — checkmate. Insufficient material is a draw.' },
            { t: 'info', text: 'In this app, repetition and the fifty-move rule end the game automatically. In tournaments a player normally has to **claim** these draws.', fen: '8/8/4k3/8/8/3NK3/8/8 w - - 0 1' }
          ]
        }
      ]
    },
    {
      id: 'logic', title: 'Chess logic', blurb: 'How to think: opening principles, safety checks and smart trades.',
      lessons: [
        {
          id: 'principles', title: 'Opening principles', piece: 'wN',
          steps: [
            { t: 'info', text: 'In the opening, follow three big ideas: **1. Control the center** (d4, e4, d5, e5). **2. Develop** your knights and bishops. **3. Castle** to keep your king safe.', fen: START, marks: { d4: 'focus', e4: 'focus', d5: 'focus', e5: 'focus' } },
            { t: 'move', text: 'Pick a first move that fights for the **center**.', fen: START, accept: ['e4', 'd4', 'c4', 'Nf3'], success: 'A strong start — it controls central squares and opens lines for your pieces.', wrong: 'That move is legal, but it does little for the center. Try a central pawn or a knight move.' },
            { t: 'move', text: 'After 1.e4 e5 — **develop** a piece toward the center.', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', accept: ['Nf3', 'Nc3', 'Bc4'], success: 'Well developed! Knights and bishops should come out early.', wrong: 'Look for a knight or bishop move toward the center.' },
            { t: 'quiz', text: 'Why is bringing the queen out very early often a bad idea?', fen: 'rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2', options: ['The queen is weak', 'Enemy pieces can attack her while developing, gaining time', 'It is against the rules'], answer: 1, explain: 'Your opponent can develop with tempo — for example ...Nc6 and ...Nf6 attack the queen while improving their own position.' },
            { t: 'info', text: 'More good habits: don\'t move the same piece twice without a reason, don\'t grab pawns if it leaves you behind in development, and **connect your rooks** by moving the pieces between them.', fen: 'r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 w - - 4 8' }
          ]
        },
        {
          id: 'safety', title: 'Think before you move', piece: 'wB',
          steps: [
            { t: 'info', text: 'Strong players ask the same questions every move. First, look at your opponent\'s last move: **what does it threaten?** Then check your own **C**hecks, **C**aptures and **T**hreats (CCT). Finally do a **blunder check**: "After my move, can they capture something for free?"', fen: START },
            { t: 'safe', text: 'Your knight is attacked by a pawn! Move it to a **safe** square.', fen: '4k3/pp4pp/8/8/4p3/5N2/PP4PP/4K3 w - - 0 1', success: 'Safe! Always notice when one of your pieces is attacked.' },
            { t: 'move', text: 'A free piece! The black bishop is **undefended**. Capture it — but avoid the trap.', fen: '4k3/pp6/8/4p3/3n2b1/8/PP6/3QK3 w - - 0 1', accept: ['Qxg4'], success: 'Correct. The knight on d4 was protected by the e5 pawn, but the bishop had no defender.', wrong: 'Check what protects that piece before you capture it.' },
            { t: 'quiz', text: 'Before every move you should look for…', fen: START, options: ['Checks, captures and threats', 'The fastest way to move the queen', 'Pieces you have not moved yet'], answer: 0, explain: 'Checks, captures and threats — for you and for your opponent.' }
          ]
        },
        {
          id: 'counting', title: 'Attackers & defenders', piece: 'wR',
          steps: [
            { t: 'info', text: 'Before capturing a protected piece, **count** attackers and defenders — and remember the values. The black knight is attacked twice (bishop and rook) and defended once (pawn).', fen: '4k3/8/2p5/3n4/8/1B6/8/3RK3 w - - 0 1', arrows: [A('b3', 'd5', 'red'), A('d1', 'd5', 'red'), A('c6', 'd5', 'blue')] },
            { t: 'move', text: 'Win material. Two attackers beat one defender — but **capture with the cheaper piece first**.', fen: '4k3/8/2p5/3n4/8/1B6/8/3RK3 w - - 0 1', accept: ['Bxd5'], success: 'Bxd5 cxd5 Rxd5: you gave a bishop and got a knight and a pawn. (Rxd5? first would give up a whole rook for a knight and a pawn.)', wrong: 'Count the trades: if you capture with the rook first and the pawn takes back, you lose 5 points for 4. Start with the cheaper piece.' },
            { t: 'move', text: 'The knight on e5 is attacked twice and defended once. Win material!', fen: '3k4/8/5p2/4n3/8/3B1N2/8/4R1K1 w - - 0 1', accept: ['Nxe5'], success: 'Nxe5 fxe5 Rxe5 — you win a knight and a pawn for your knight. Cheapest piece first!', wrong: 'Capture first with the piece worth less, so a recapture costs you less.' }
          ]
        },
        {
          id: 'plans', title: 'Making a plan', piece: 'wQ',
          steps: [
            { t: 'info', text: 'When there are no tactics, make a plan: **improve your worst piece**, put rooks on **open files** (files with no pawns), and attack where you have **more space**.', fen: 'r4rk1/pp3ppp/2n1b3/3p4/3P4/2NB1N2/PP3PPP/R4RK1 w - - 0 1', arrows: [A('a1', 'c1', 'blue'), A('f1', 'e1', 'blue')] },
            { t: 'move', text: 'The e-file is open (no pawns on it). Put a rook there!', fen: 'r4rk1/pp3ppp/2n1b3/3p4/3P4/2NB1N2/PP3PPP/R4RK1 w - - 0 1', accept: ['Rfe1', 'Rae1'], success: 'Rooks love open files — from e1 the rook pressures the whole file.', wrong: 'Look for a rook move to the file without pawns.' },
            { t: 'quiz', text: 'In the endgame, with few pieces left, what should your king do?', fen: '8/5k2/8/8/8/8/5K2/8 w - - 0 1', options: ['Hide in the corner', 'Become active and walk toward the center', 'Stay on its starting square'], answer: 1, explain: 'With the queens off, the king is a strong fighting piece. Bring it to the center!' }
          ]
        }
      ]
    },
    {
      id: 'tactics', title: 'Tactics', blurb: 'Forks, pins, skewers and discovered attacks.',
      lessons: [
        {
          id: 'fork', title: 'The fork', piece: 'wN',
          steps: [
            { t: 'info', text: 'A **fork** is one piece attacking **two or more** enemy pieces at once. Your opponent can usually save only one. Knights are famous forkers.', fen: '4k1n1/ppN2ppp/4q3/8/8/8/PP3PPP/3Q2K1 b - - 1 1', arrows: [A('c7', 'e8', 'red'), A('c7', 'e6', 'red')], marks: { c7: 'focus' } },
            { t: 'sequence', text: 'Play the knight fork: check the king and attack the queen at the same time. Then collect your prize.', fen: '4k1n1/pp3ppp/4q3/1N6/8/8/PP3PPP/3Q2K1 w - - 0 1', moves: ['Nc7+', 'Ke7', 'Nxe6'], success: 'The king had to move, and the queen fell. That is the power of a fork!' },
            { t: 'move', text: 'Pawns fork too! Push a pawn so it attacks the knight **and** the bishop.', fen: '6k1/5pp1/7p/2n1b3/8/2PP4/5PPP/RNB3K1 w - - 0 1', accept: ['d4'], success: 'A pawn fork — you will win a piece for a pawn.', wrong: 'Find the pawn move that attacks two pieces at once.' }
          ]
        },
        {
          id: 'pin', title: 'The pin', piece: 'wB',
          steps: [
            { t: 'info', text: 'A **pin** happens when a piece cannot move without exposing a more valuable piece behind it. When the piece behind is the **king**, the pinned piece is not allowed to move off the line at all.', fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', arrows: [A('b5', 'e8', 'red')], marks: { c6: 'focus' } },
            { t: 'sequence', text: 'Pin the black queen to her king — then win her.', fen: '6k1/6pp/4q3/8/8/1P6/8/R2K1B2 w - - 0 1', moves: ['Bc4', 'Qxc4', 'bxc4'], success: 'The queen could only escape by capturing the bishop — and the pawn took her. You traded a bishop for a queen!' }
          ]
        },
        {
          id: 'skewer', title: 'The skewer', piece: 'wB',
          steps: [
            { t: 'info', text: 'A **skewer** is a pin in reverse: you attack a valuable piece, it moves away, and you capture the piece **behind** it.', fen: '6q1/p7/4k3/8/2B5/8/6PP/4K3 b - - 0 1', arrows: [A('c4', 'g8', 'red')] },
            { t: 'sequence', text: 'Skewer the king and the queen!', fen: '6q1/p7/4k3/8/8/8/6PP/4KB2 w - - 0 1', moves: ['Bc4+', 'Kd6', 'Bxg8'], success: 'The king had to step aside, and the queen behind it was lost.' }
          ]
        },
        {
          id: 'discovered', title: 'Discovered attack', piece: 'wR',
          steps: [
            { t: 'info', text: 'In a **discovered attack** one piece moves out of the way and **uncovers** an attack by the piece behind it. If the uncovered attack is a check, it is a **discovered check** — and the moving piece is free to attack something else!', fen: '4k3/pp4pp/8/2q1N3/8/8/PP4PP/4R2K w - - 0 1', arrows: [A('e1', 'e8', 'red')], marks: { e5: 'focus' } },
            { t: 'sequence', text: 'Move the knight with a discovered check from the rook — and attack the queen at the same time.', fen: '4k3/pp4pp/8/2q1N3/8/8/PP4PP/4R2K w - - 0 1', moves: ['Nd3+', 'Kd7', 'Nxc5+'], success: 'Discovered check! Black had to answer the check, and the queen was lost.' }
          ]
        },
        {
          id: 'traps', title: 'Opening traps', piece: 'bQ',
          steps: [
            { t: 'line', text: '**Fool\'s Mate** — the fastest checkmate possible. White weakens the king with two bad pawn moves.', fen: START, moves: ['f3', 'e5', 'g4', 'Qh4#'], notes: ['A weakening move: it opens the e1–h4 diagonal.', 'Black opens a path for the queen.', 'Another weakening move. Now the diagonal to the white king is wide open.', 'Checkmate in two moves! Lesson: don\'t open the diagonal in front of your king.'] },
            { t: 'line', text: '**Scholar\'s Mate** — a trap many beginners fall into. Queen and bishop team up on f7.', fen: START, moves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'], notes: ['A good start.', 'Black answers.', 'The bishop aims at f7.', 'Develops.', 'The queen also attacks f7 — and e5.', 'A blunder! Black attacks the queen but forgets about f7.', 'Checkmate: f7 was guarded only by the king.'] },
            { t: 'move', text: 'Black to move. White threatens **Qxf7#**. Stop the threat!', fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', orientation: 'b', accept: ['g6', 'Qe7', 'Qf6'], acceptIf: 'stopsMate', success: 'Defended! Good choices are ...g6 (blocks the queen), ...Qe7 or ...Qf6 (guard f7). Then chase the white queen with ...Nf6 and gain time.', wrong: 'That doesn\'t stop Qxf7#. Guard the f7 square or block the queen\'s path.' },
            { t: 'line', text: '**Légal\'s Mate** — a famous queen sacrifice. Black greedily takes the queen and gets mated.', fen: START, moves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6', 'Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'], notes: ['', '', '', '', '', 'The bishop pins the knight to the queen.', '', 'A slow move.', 'White ignores the pin and gives up the queen!', 'Black takes the bait.', 'Check — the king must move.', 'Forced.', 'Checkmate by three minor pieces! Greed was punished.'] }
          ]
        }
      ]
    },
    {
      id: 'mates', title: 'Checkmate patterns', blurb: 'Recognise the classic mating nets — and finish the game.',
      lessons: [
        {
          id: 'back-rank', title: 'Back-rank mate', piece: 'wR',
          steps: [
            { t: 'info', text: 'A king trapped behind its own pawns on the back rank can be mated by a rook or queen. Defenders prevent this by giving the king an escape square ("luft"), e.g. with h3 or ...h6.', fen: '3R2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 1 1', arrows: [A('d8', 'g8', 'red')] },
            { t: 'mate', text: 'Deliver a back-rank mate.', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1' },
            { t: 'sequence', text: 'The black rook guards the back rank. **Deflect** it with a queen sacrifice, then mate!', fen: '2r3k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', moves: ['Qd8+', 'Rxd8', 'Rxd8#'], success: 'Mate in two — the defender was pulled away.' }
          ]
        },
        {
          id: 'kiss', title: 'Queen and king mate', piece: 'wQ',
          steps: [
            { t: 'info', text: 'The queen can give mate right next to the enemy king — as long as **your king protects her**. This is the most common mate in the endgame.', fen: 'k7/1Q6/1K6/8/8/8/8/8 b - - 1 1', arrows: [A('b6', 'b7', 'blue')] },
            { t: 'mate', text: 'Mate with the queen, protected by your king.', fen: 'k7/7Q/1K6/8/8/8/8/8 w - - 0 1' }
          ]
        },
        {
          id: 'ladder', title: 'Ladder mate', piece: 'wR',
          steps: [
            { t: 'info', text: 'Two rooks (or rook and queen) can walk the king to the edge like climbing a **ladder**: one cuts off a rank, the other gives check on the next one.', fen: '4k3/R7/8/8/8/8/8/1R2K3 w - - 0 1', arrows: [A('a7', 'h7', 'blue'), A('b1', 'b8')] },
            { t: 'mate', text: 'Finish the ladder.', fen: '4k3/R7/8/8/8/8/8/1R2K3 w - - 0 1' },
            { t: 'goal', goal: 'mate', text: 'Now do the whole ladder yourself against the computer. Push the king to the edge, one rank at a time. Keep your rooks far from the king so it can\'t attack them!', fen: '8/8/8/3k4/8/8/8/R3K2R w - - 0 1' }
          ]
        },
        {
          id: 'smothered', title: 'Smothered mate', piece: 'wN',
          steps: [
            { t: 'info', text: 'A **smothered mate** happens when the king is surrounded by its own pieces and a knight delivers check. Nothing can block a knight!', fen: '6rk/5Npp/8/8/8/8/8/6K1 b - - 1 1', arrows: [A('f7', 'h8', 'red')] },
            { t: 'mate', text: 'Smother the king!', fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1' },
            { t: 'sequence', text: 'A famous combination: sacrifice the queen to force the rook onto g8, then smother.', fen: '5r1k/6pp/7N/3Q4/8/8/8/6K1 w - - 0 1', moves: ['Qg8+', 'Rxg8', 'Nf7#'], success: 'A smothered mate with a queen sacrifice — one of the most beautiful patterns in chess.' }
          ]
        },
        {
          id: 'anastasia', title: 'Anastasia\'s mate', piece: 'wR',
          steps: [
            { t: 'info', text: 'In **Anastasia\'s mate** a knight on e7 covers g6 and g8, the king\'s own pawn blocks g7, and a rook or queen mates on the h-file.', fen: '5r2/4Nppk/8/8/8/7R/8/6K1 b - - 1 1', arrows: [A('h3', 'h7', 'red')] },
            { t: 'mate', text: 'Deliver Anastasia\'s mate.', fen: '5r2/4Nppk/8/8/8/1R6/8/6K1 w - - 0 1' }
          ]
        },
        {
          id: 'arabian', title: 'Arabian mate', piece: 'wN',
          steps: [
            { t: 'info', text: 'One of the oldest known patterns: a knight protects the rook, and together they trap the king in the corner.', fen: '7k/7R/5N2/8/8/8/8/7K b - - 1 1', arrows: [A('f6', 'h7', 'blue')] },
            { t: 'mate', text: 'Find the Arabian mate.', fen: '7k/1R6/5N2/8/8/8/8/7K w - - 0 1' }
          ]
        },
        {
          id: 'epaulette', title: 'Epaulette mate', piece: 'wQ',
          steps: [
            { t: 'info', text: 'When rooks stand on both sides of their king like shoulder pads ("epaulettes"), they take away its escape squares. A queen check from the front can be mate.', fen: '3rkr2/8/4Q3/8/8/8/8/7K b - - 1 1', arrows: [A('e6', 'e8', 'red')] },
            { t: 'mate', text: 'Use the black rooks against their own king.', fen: '3rkr2/8/8/8/8/8/Q7/7K w - - 0 1' }
          ]
        },
        {
          id: 'boden', title: 'Boden\'s mate', piece: 'wB',
          steps: [
            { t: 'info', text: 'In **Boden\'s mate** two bishops attack along crossing diagonals, usually against a king that has castled queenside.', fen: '2kr4/p2n4/B7/8/5B2/8/8/6K1 b - - 1 1', arrows: [A('a6', 'c8', 'red'), A('f4', 'b8', 'blue')] },
            { t: 'mate', text: 'Find Boden\'s mate.', fen: '2kr4/p2n4/8/8/5B2/8/4B3/6K1 w - - 0 1' }
          ]
        },
        {
          id: 'kq-vs-k', title: 'Mate with king and queen', piece: 'wQ',
          steps: [
            { t: 'info', text: 'Every player must be able to win with **king and queen against king**. Method: use the queen to **shrink the box** the king lives in (stay a knight\'s move away from it), bring **your king** closer, then mate on the edge. **Watch out for stalemate!**', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1' },
            { t: 'goal', goal: 'mate', text: 'Checkmate the lone king. The computer will defend as well as it can.', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1' }
          ]
        },
        {
          id: 'kr-vs-k', title: 'Mate with king and rook', piece: 'wR',
          steps: [
            { t: 'info', text: 'With **king and rook** you need your king\'s help. Use the rook to cut the enemy king off along a rank or file, bring your king opposite theirs, and check — the box shrinks each time.', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1' },
            { t: 'goal', goal: 'mate', text: 'Checkmate with king and rook. Take your time — and keep the rook protected or far away.', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1' }
          ]
        }
      ]
    },
    {
      id: 'endgames', title: 'Endgames', blurb: 'King and pawn endings, opposition and the rule of the square.',
      lessons: [
        {
          id: 'opposition', title: 'King, pawn & opposition', piece: 'wP',
          steps: [
            { t: 'info', text: 'When two kings face each other with one square between them, the player who does **not** have to move has the **opposition**. In king-and-pawn endings, the opposition often decides who wins.', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', marks: { e6: 'focus', e8: 'focus' } },
            { t: 'info', text: 'Golden rule: with a king on the **6th rank in front of its pawn**, White wins no matter whose turn it is.', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1' },
            { t: 'goal', goal: 'promote', text: 'Win it! Promote the pawn safely — the computer defends. Hint: step to the side with your king first.', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1' }
          ]
        },
        {
          id: 'square', title: 'The rule of the square', piece: 'wP',
          steps: [
            { t: 'info', text: 'Can a king catch a runaway pawn? Draw a **square** from the pawn to its promotion rank. If the king can step **into the square** (on its move), it catches the pawn. If not, the pawn queens.', fen: '8/8/8/7k/2P5/8/8/7K w - - 0 1', marks: { c4: 'focus', g4: 'focus', g8: 'focus', c8: 'focus' } },
            { t: 'quiz', text: 'White to move. Can the black king stop the pawn?', fen: '8/8/8/7k/2P5/8/8/7K w - - 0 1', options: ['Yes', 'No'], answer: 1, explain: 'After c5 the square is c5–f5–f8–c8. The king on h5 can only reach g6, outside the square, so the pawn promotes.' },
            { t: 'goal', goal: 'promote', text: 'Prove it: promote the pawn safely.', fen: '8/8/8/7k/2P5/8/8/7K w - - 0 1' }
          ]
        }
      ]
    }
  ];

  root.LESSON_UNITS = UNITS;
  if (typeof module === 'object' && module.exports) module.exports = { LESSON_UNITS: UNITS };
})(typeof self !== 'undefined' ? self : this);
