/* Pawn to King — openings library. Every line is checked move-by-move by the test suite. */
(function (root) {
  'use strict';
  const OPENINGS = [
    {
      id: 'italian', name: 'Italian Game', side: 'w', first: 'e4', level: 'Beginner',
      summary: 'Fast development and a bishop aimed at f7 — the classic first opening to learn.',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O'],
      notes: [
        'White takes the center and opens lines for the queen and the light-squared bishop.',
        'Black claims an equal share of the center.',
        'The knight develops toward the center and attacks the e5 pawn.',
        'Black defends e5 while developing a piece.',
        'The bishop aims at f7 — the weakest square near Black\'s king, guarded only by the king.',
        'Black copies the idea: this bishop eyes f2.',
        'Prepares d4 to build a big pawn center later.',
        'Develops and attacks the e4 pawn.',
        'A calm, solid way to protect e4. White builds up slowly.',
        'Black supports e5 and opens a path for the c8 bishop.',
        'White castles: the king is safe and the rook comes toward the center.',
        'Black castles too. Both sides are developed and ready for the middlegame.'
      ],
      ideas: ['Develop knights and bishops quickly, then castle.', 'Later, White can play d4 or regroup with Re1 and Nbd2–f1–g3.', 'Both sides must keep an eye on the f7 and f2 squares.']
    },
    {
      id: 'ruy-lopez', name: 'Ruy Lopez (Spanish Game)', side: 'w', first: 'e4', level: 'Intermediate',
      summary: 'Pressure on the knight that guards e5 — one of the oldest and richest openings.',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O'],
      notes: [
        'White takes the center.', 'Black answers in the center.',
        'Develops and attacks e5.', 'Defends e5.',
        'The bishop attacks the knight that defends e5 — indirect pressure on Black\'s center.',
        'The Morphy Defense: Black asks the bishop what it wants to do.',
        'The bishop keeps its eye on the c6 knight from a safer distance.',
        'Develops and attacks e4.',
        'White castles. If Black grabs e4, White can usually win the pawn back.',
        'Prepares to castle.',
        'The rook guards e4, so now White really threatens Bxc6 followed by Nxe5.',
        'Black chases the bishop away to stop that threat.',
        'The bishop retreats but still points at f7.',
        'Black solidly supports e5.',
        'Prepares d4 and gives the bishop a retreat square on c2.',
        'Black castles. This is the Closed Ruy Lopez, full of long-term plans.'
      ],
      ideas: ['White plays slowly for d4 and a big center.', 'Black gains queenside space with ...b5 and often ...c5 or ...Na5.', 'The light-squared bishop on b3 is one of White\'s best pieces.']
    },
    {
      id: 'scotch', name: 'Scotch Game', side: 'w', first: 'e4', level: 'Beginner',
      summary: 'Open the center right away with d4 and play with active pieces.',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Bc5', 'Be3', 'Qf6', 'c3', 'Nge7'],
      notes: [
        'White takes the center.', 'Black answers in the center.', 'Develops and attacks e5.', 'Defends e5.',
        'White strikes the center immediately.',
        'Black takes the pawn.',
        'White recaptures with a strong knight in the middle of the board.',
        'The bishop attacks the knight on d4.',
        'White defends the knight with a developing move.',
        'The queen adds a second attacker to d4.',
        'A pawn defends d4 a third time.',
        'Develops the knight to e7 so the queen keeps watching d4 and f2. Black will castle next.'
      ],
      ideas: ['White gets free, active pieces and space.', 'Black aims to castle and break with ...d5.', 'Count attackers and defenders on d4 — it is the key square.']
    },
    {
      id: 'four-knights', name: 'Four Knights Game', side: 'w', first: 'e4', level: 'Beginner',
      summary: 'Every knight comes out first — simple, symmetrical and very instructive.',
      moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6', 'Bb5', 'Bb4', 'O-O', 'O-O', 'd3', 'd6'],
      notes: [
        'White takes the center.', 'Black answers in the center.', 'Knight out, attacking e5.', 'Knight out, defending e5.',
        'Another knight develops and guards e4.', 'Black develops the fourth knight.',
        'The bishop attacks the c6 knight, which defends e5.',
        'Black copies the idea against White\'s c3 knight, which defends e4.',
        'White castles.', 'Black castles.',
        'Solidly protects e4 and opens the c1 bishop.', 'Black does the same.'
      ],
      ideas: ['Knights before bishops is a fine rule of thumb.', 'Symmetrical positions reward the player who finds the first good plan.', 'Watch for Bg5 pins once the kings are castled.']
    },
    {
      id: 'kings-gambit', name: 'King\'s Gambit', side: 'w', first: 'e4', level: 'Intermediate',
      summary: 'A romantic pawn sacrifice to open the f-file and grab the center.',
      moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'd5', 'exd5', 'Nf6'],
      notes: [
        'White takes the center.', 'Black answers in the center.',
        'The gambit: White offers a pawn to deflect e5 and open the f-file.',
        'Black accepts the pawn.',
        'Develops and stops the annoying check ...Qh4+.',
        'Black gives a pawn back to free the pieces — the Modern Defense.',
        'White takes.',
        'Black develops and attacks d5. Both sides have active play.'
      ],
      ideas: ['White wants to recapture on f4 and use the open f-file.', 'Black develops fast and returns material for activity.', 'Opening the f-file also exposes White\'s own king — handle with care!']
    },
    {
      id: 'sicilian-najdorf', name: 'Sicilian Defense: Najdorf', side: 'b', first: 'e4', level: 'Advanced',
      summary: 'Black fights for the center from the side and plays for a win.',
      moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
      notes: [
        'White takes the center.',
        'Black fights for d4 from the side and avoids a symmetrical game — the most popular answer to 1.e4.',
        'Develops and prepares d4.', 'Controls e5 and prepares ...Nf6.',
        'White opens the center.',
        'Black trades a side pawn for a center pawn — now Black has two central pawns to White\'s one.',
        'White recaptures with a central knight.',
        'Develops and attacks e4, so White must defend it.',
        'The knight defends e4.',
        'The Najdorf: controls b5 and prepares ...e5 or queenside expansion with ...b5.'
      ],
      ideas: ['Black often attacks on the queenside with ...b5 and the half-open c-file.', 'White usually castles queenside and storms on the kingside.', 'Very sharp: both sides race to attack.']
    },
    {
      id: 'french', name: 'French Defense', side: 'b', first: 'e4', level: 'Intermediate',
      summary: 'A solid pawn chain: Black challenges e4 with ...d5 and counterattacks the base of White\'s chain.',
      moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e5', 'Nfd7', 'Bxe7', 'Qxe7', 'f4', 'O-O', 'Nf3', 'c5'],
      notes: [
        'White takes the center.', 'Black prepares ...d5 to challenge e4.',
        'White takes the full center.', 'Black attacks e4.',
        'The knight defends e4.', 'Black attacks e4 again.',
        'The pin means the f6 knight cannot really take e4.', 'Black breaks the pin.',
        'White gains space and kicks the knight.', 'The knight retreats.',
        'White trades bishops.', 'Black recaptures.',
        'White supports e5 with another pawn.', 'Black castles.',
        'Develops and defends e5 again.',
        'Black attacks the base of White\'s pawn chain at d4 — the key French idea.'
      ],
      ideas: ['Attack a pawn chain at its base: ...c5 against d4, ...f6 against e5.', 'Black\'s c8 bishop is often the problem piece.', 'White attacks on the kingside, where the space is.']
    },
    {
      id: 'caro-kann', name: 'Caro-Kann Defense', side: 'b', first: 'e4', level: 'Beginner',
      summary: 'Rock-solid: Black supports ...d5 with ...c6 and develops the light bishop early.',
      moves: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7', 'h5', 'Bh7'],
      notes: [
        'White takes the center.',
        'Black prepares ...d5 while keeping the c8 bishop free (unlike the French).',
        'White takes the full center.', 'Black challenges e4.',
        'The knight defends e4.', 'Black takes.', 'White recaptures.',
        'Black develops the light-squared bishop before closing it in with ...e6.',
        'The knight attacks the bishop.', 'The bishop steps back.',
        'White threatens h5 to chase the bishop.', 'Black makes an escape square on h7.',
        'Develops a knight.', 'Prepares ...Ngf6 and stops a knight landing on e5.',
        'White gains space.', 'The bishop retreats safely.'
      ],
      ideas: ['Black aims for a healthy pawn structure and a good endgame.', 'Typical setup: ...e6, ...Ngf6, ...Be7 or ...Bd6, ...O-O.', 'Patience beats speed in this opening.']
    },
    {
      id: 'scandinavian', name: 'Scandinavian Defense', side: 'b', first: 'e4', level: 'Beginner',
      summary: 'Challenge e4 on move one. Simple plans and easy development.',
      moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3', 'c6', 'Bc4', 'Bf5'],
      notes: [
        'White takes the center.', 'Black attacks e4 immediately.', 'White takes.',
        'Black recaptures — the queen comes out early.',
        'White develops with tempo by attacking the queen.',
        'A safe square, out of the knights\' reach. Once White\'s d-pawn moves, the queen will pin the c3 knight.',
        'White takes the center.', 'Black develops.', 'White develops.',
        'Gives the queen a retreat and controls b5 and d5.',
        'White develops the bishop.',
        'Black develops the bishop outside the pawn chain before playing ...e6.'
      ],
      ideas: ['Black gets easy development and a solid structure.', 'Keep the queen safe from knight and bishop attacks.', 'Plans: ...e6, ...Nbd7, ...Bb4 or ...Be7, and castle.']
    },
    {
      id: 'pirc', name: 'Pirc Defense', side: 'b', first: 'e4', level: 'Intermediate',
      summary: 'Let White build a center, then attack it with pieces and pawns.',
      moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7', 'Be2', 'O-O', 'O-O', 'c6'],
      notes: [
        'White takes the center.', 'A flexible move that controls e5.',
        'White builds a big center.', 'Develops and attacks e4.',
        'Defends e4.', 'Prepares to place the bishop on g7.',
        'Develops.', 'The bishop on the long diagonal pressures the center.',
        'White develops calmly.', 'Black castles.', 'White castles.',
        'Prepares ...b5 or ...Qc7 and ...e5.'
      ],
      ideas: ['Counter the center with ...e5 or ...c5.', 'The g7 bishop is Black\'s pride.', 'Hypermodern idea: control the center from a distance.']
    },
    {
      id: 'petrov', name: 'Petrov Defense', side: 'b', first: 'e4', level: 'Intermediate',
      summary: 'Counterattack e4 instead of defending e5 — very solid.',
      moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3'],
      notes: [
        'White takes the center.', 'Black answers in the center.', 'Attacks e5.',
        'Black counterattacks e4 instead of defending.',
        'White takes the pawn.',
        'Important! Black first kicks the knight. Taking on e4 right away runs into Qe2: the knight is attacked, and if it retreats, Nc6+ uncovers a check and wins Black\'s queen.',
        'The knight retreats.', 'Now Black wins the pawn back.',
        'White takes the center.', 'Black supports the knight on e4.',
        'Develops and challenges the strong e4 knight.'
      ],
      ideas: ['Material is equal and the position is symmetrical.', 'Do not copy White\'s moves blindly — see move 3!', 'A great choice if you like solid positions.']
    },
    {
      id: 'queens-gambit-declined', name: 'Queen\'s Gambit Declined', side: 'w', first: 'd4', level: 'Intermediate',
      summary: 'White offers a wing pawn for the center; Black keeps a strong point on d5.',
      moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6', 'Bh4', 'b6'],
      notes: [
        'White takes the center; the queen already defends this pawn.',
        'Black takes an equal share of the center.',
        'The Queen\'s Gambit: White offers a pawn to pull Black\'s d-pawn away from the center.',
        'Black declines and keeps d5 strong.',
        'Adds pressure on d5.', 'Develops and defends d5.',
        'Pins the knight that defends d5.', 'Black breaks the pin.',
        'Opens a path for the f1 bishop.', 'Black castles.', 'Develops.',
        'Asks the bishop to decide where it belongs.', 'White keeps the pin.',
        'The Tartakower setup: the c8 bishop will develop to b7.'
      ],
      ideas: ['White often presses on the queenside (minority attack: b4–b5).', 'Black frees the game with ...c5 or ...dxc4 at the right time.', 'The c8 bishop is Black\'s hardest piece to develop.']
    },
    {
      id: 'queens-gambit-accepted', name: 'Queen\'s Gambit Accepted', side: 'b', first: 'd4', level: 'Intermediate',
      summary: 'Black takes the pawn, gives it back, and gets free development.',
      moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5', 'O-O', 'a6'],
      notes: [
        'White takes the center.', 'Black takes an equal share.', 'The gambit.',
        'Black accepts. Black cannot keep the pawn for long, but gains time.',
        'Develops and prevents ...e5.', 'Develops.',
        'Opens the bishop to win c4 back.', 'Opens Black\'s bishop too.',
        'White regains the pawn.', 'Black strikes at White\'s center.',
        'White castles.', 'Prepares ...b5 to gain queenside space with tempo on the bishop.'
      ],
      ideas: ['Black gets a free, comfortable game.', 'White often plays for an isolated d-pawn and piece activity.', 'Don\'t try to hold on to the c4 pawn — develop instead.']
    },
    {
      id: 'slav', name: 'Slav Defense', side: 'b', first: 'd4', level: 'Intermediate',
      summary: 'Support d5 with a pawn and keep the c8 bishop free.',
      moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5', 'e3', 'e6', 'Bxc4', 'Bb4', 'O-O', 'O-O'],
      notes: [
        'White takes the center.', 'Black answers.', 'The Queen\'s Gambit.',
        'Black supports d5 with a pawn and keeps the bishop\'s path open.',
        'Develops.', 'Develops.', 'Adds pressure on d5.',
        'Now Black takes, hoping to hold the pawn with ...b5.',
        'Stops ...b5.', 'Black develops the bishop actively before ...e6.',
        'Prepares to recapture on c4.', 'Black opens the dark-squared bishop.',
        'White regains the pawn.', 'Pins the c3 knight.',
        'White castles.', 'Black castles — a balanced, healthy position.'
      ],
      ideas: ['Black\'s structure is very healthy.', 'Typical breaks: ...c5 or ...e5.', 'White looks for e4 to grab the center.']
    },
    {
      id: 'london', name: 'London System', side: 'w', first: 'd4', level: 'Beginner',
      summary: 'One easy setup against almost anything: d4, Bf4, e3, Nf3, c3, Nbd2, Bd3.',
      moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Nbd2', 'Bd6', 'Bg3', 'O-O', 'Bd3'],
      notes: [
        'White takes the center.', 'Black answers.',
        'Develops the dark bishop before e3 locks it in.', 'Black develops.',
        'Supports d4 and opens the f1 bishop.', 'Black opens a bishop.',
        'Develops.', 'Black challenges d4.',
        'A pawn triangle keeps d4 solid.', 'Black adds pressure on d4.',
        'Develops while keeping c3 protected and preparing e4.',
        'Black offers to trade the strong f4 bishop.',
        'White keeps the bishop. If Black takes on g3, White recaptures with the h-pawn and gets a half-open h-file.',
        'Black castles.', 'The bishop aims at h7. Next White castles.'
      ],
      ideas: ['Same plan every game: easy to learn.', 'Look for Ne5, Qf3 or e4 to start play.', 'Keep the d4 pawn well supported.']
    },
    {
      id: 'kings-indian', name: 'King\'s Indian Defense', side: 'b', first: 'd4', level: 'Advanced',
      summary: 'Let White build a big center, then attack it and storm the kingside.',
      moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'd5', 'Ne7'],
      notes: [
        'White takes the center.', 'A flexible developing move that stops e4 for now.',
        'White grabs more space.', 'Black prepares to fianchetto.',
        'Develops and supports e4.', 'The bishop on the long diagonal will pressure the center.',
        'White builds a big pawn center.', 'Black lets White have the center — for now.',
        'Develops.', 'Black castles.', 'Develops calmly.',
        'Black finally strikes back at the center.',
        'White castles.', 'Pressures d4.',
        'White closes the center to gain space on the queenside.',
        'The knight heads toward the kingside, where Black will attack with ...f5.'
      ],
      ideas: ['Closed center = attack on the wings.', 'Black plays ...Nd7 or ...Ne8 and ...f5.', 'White attacks on the queenside with b4 and c5.']
    },
    {
      id: 'nimzo-indian', name: 'Nimzo-Indian Defense', side: 'b', first: 'd4', level: 'Advanced',
      summary: 'Pin the c3 knight to fight for e4 with pieces.',
      moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5', 'O-O'],
      notes: [
        'White takes the center.', 'Controls e4.', 'More space.', 'Opens the bishop.',
        'Prepares e4.', 'The pin: the c3 knight can no longer support e4 freely.',
        'Solid and flexible.', 'Black castles.', 'Develops.',
        'Black stakes a claim in the center.', 'Develops.',
        'Black hits d4.', 'White castles — a deep, balanced position.'
      ],
      ideas: ['Black may give up the bishop for the knight to double White\'s pawns.', 'Control of e4 is the central theme.', 'White wants the bishop pair and an open position.']
    },
    {
      id: 'dutch', name: 'Dutch Defense: Stonewall', side: 'b', first: 'd4', level: 'Intermediate',
      summary: 'Pawns on f5, e6, d5 and c6 build a wall that clamps e4.',
      moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6', 'Nf3', 'd5', 'O-O', 'Bd6', 'c4', 'c6'],
      notes: [
        'White takes the center.', 'Black controls e4 from the side.',
        'Prepares to fianchetto.', 'Develops.', 'The bishop eyes the long diagonal.',
        'Opens the f8 bishop.', 'Develops.', 'Builds the Stonewall.',
        'White castles.', 'The bishop aims at the kingside.',
        'White challenges d5.', 'The wall is complete.'
      ],
      ideas: ['Black often attacks with ...Ne4, ...Qe8–h5.', 'The e5 square can become a hole for White\'s knight.', 'The c8 bishop is often rerouted via d7–e8–h5.']
    },
    {
      id: 'english', name: 'English Opening', side: 'w', first: 'c4', level: 'Intermediate',
      summary: 'Control d5 from the side and play on the long light diagonal.',
      moves: ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5', 'cxd5', 'Nxd5', 'Bg2', 'Nb6', 'Nf3', 'Nc6', 'O-O', 'Be7'],
      notes: [
        'Controls d5 from the side.', 'Black takes the center: a reversed Sicilian.',
        'Develops and controls d5.', 'Develops.',
        'Prepares Bg2 on the long diagonal.', 'Black occupies the center.',
        'White trades a wing pawn for a center pawn.', 'Black recaptures.',
        'The bishop pressures the d5 knight and the whole diagonal.', 'The knight steps back.',
        'Develops.', 'Defends e5.', 'White castles.', 'Black prepares to castle.'
      ],
      ideas: ['White plays like the Sicilian with an extra move.', 'Typical plans: a3, b4 and queenside expansion.', 'The g2 bishop is a monster on the long diagonal.']
    }
  ];

  // Opening names for live detection while you play (most specific match wins).
  const NAMES = [
    ['e4', 'King\'s Pawn Opening'], ['d4', 'Queen\'s Pawn Opening'], ['c4', 'English Opening'], ['Nf3', 'Réti Opening'],
    ['e4 e5', 'Open Game'], ['e4 c5', 'Sicilian Defense'], ['e4 e6', 'French Defense'], ['e4 c6', 'Caro-Kann Defense'],
    ['e4 d5', 'Scandinavian Defense'], ['e4 d6', 'Pirc Defense'], ['e4 Nf6', 'Alekhine\'s Defense'], ['e4 g6', 'Modern Defense'],
    ['e4 e5 Nf3', 'King\'s Knight Opening'], ['e4 e5 Nc3', 'Vienna Game'], ['e4 e5 f4', 'King\'s Gambit'], ['e4 e5 Bc4', 'Bishop\'s Opening'],
    ['e4 e5 Nf3 Nc6', 'King\'s Knight Opening'], ['e4 e5 Nf3 Nf6', 'Petrov Defense'], ['e4 e5 Nf3 d6', 'Philidor Defense'],
    ['e4 e5 Nf3 Nc6 Bc4', 'Italian Game'], ['e4 e5 Nf3 Nc6 Bc4 Bc5', 'Italian Game: Giuoco Piano'], ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'Italian Game: Two Knights Defense'],
    ['e4 e5 Nf3 Nc6 Bb5', 'Ruy Lopez'], ['e4 e5 Nf3 Nc6 d4', 'Scotch Game'], ['e4 e5 Nf3 Nc6 Nc3', 'Three Knights Game'], ['e4 e5 Nf3 Nc6 Nc3 Nf6', 'Four Knights Game'],
    ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'Sicilian Defense: Najdorf'],
    ['d4 d5', 'Closed Game'], ['d4 d5 c4', 'Queen\'s Gambit'], ['d4 d5 c4 e6', 'Queen\'s Gambit Declined'], ['d4 d5 c4 dxc4', 'Queen\'s Gambit Accepted'],
    ['d4 d5 c4 c6', 'Slav Defense'], ['d4 d5 Bf4', 'London System'], ['d4 Nf6 Bf4', 'London System'], ['d4 Nf6', 'Indian Defense'], ['d4 f5', 'Dutch Defense'],
    ['d4 Nf6 c4 g6', 'King\'s Indian / Grünfeld'], ['d4 Nf6 c4 g6 Nc3 Bg7', 'King\'s Indian Defense'], ['d4 Nf6 c4 g6 Nc3 d5', 'Grünfeld Defense'],
    ['d4 Nf6 c4 e6 Nc3 Bb4', 'Nimzo-Indian Defense'], ['d4 Nf6 c4 e6 Nf3 b6', 'Queen\'s Indian Defense'],
    ['f3 e5 g4 Qh4#', 'Fool\'s Mate']
  ];

  root.OPENINGS = OPENINGS;
  root.OPENING_NAMES = NAMES;
  if (typeof module === 'object' && module.exports) module.exports = { OPENINGS, OPENING_NAMES: NAMES };
})(typeof self !== 'undefined' ? self : this);
