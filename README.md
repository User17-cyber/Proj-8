# Pawn to King — learn chess step by step

A friendly, self-contained chess teaching website for all ages. Open `index.html` through any static web server and it runs entirely in the browser. It has no build step, no back end and no tracking.

## What's inside

| Section | What you get |
|---|---|
| **Learn** | 36 hands-on lessons in 6 units: *Meet the pieces* (board, every piece, special moves), *Rules of the game* (check, checkmate, stalemate, draws), *Chess logic* (piece values, counting attackers, safe moves, opening principles), *Tactics* (forks, pins, skewers, discovered attacks and more), *Checkmate patterns*, and *Endgames*. Exercises include collecting stars, capture challenges, quizzes, "find the move", forced sequences, and goals played against the computer. |
| **Openings** | 19 openings for White and Black (Italian, Ruy Lopez, Sicilian Najdorf, French, Caro-Kann, Queen's Gambit, King's Indian, London, English…). Each move has an explanation. You can step through a line or auto-play it, and a practice mode quizzes you on the moves. |
| **Puzzles** | 21 puzzles (mates in 1–3 and material-winning tactics) with hints and solutions. Any correct alternative the engine confirms is accepted. |
| **Play** | Six bots from ≈250 to ≈2000 strength, each with its own personality. **Coach Olive** grades every move you make (best / excellent / good / inaccuracy / mistake / blunder), explains why, and warns about threats. She also gives hints on request. Includes an evaluation bar, take-backs and a post-game review. |
| **Coach board** | Set up any position (by moving pieces or pasting a FEN). Ask *"What is the best move?"* for the top three moves with arrows and plain-language reasons, or *"What do they threaten?"* to see what the opponent wants to do. |

## How "always legal and logical" is enforced

- **`js/chess.js`**: a complete rules engine covering castling, en passant, promotion, check, checkmate, stalemate, threefold repetition, the 50-move rule and insufficient material. It is verified with *perft* node counts against the standard reference positions.
- **`js/engine.js`**: an alpha-beta search engine with iterative deepening, PVS, a transposition table, quiescence search, null-move pruning and LMR. It only ever searches moves that come from the legal move generator. It runs in a Web Worker so the page stays responsive.
- **`js/coach.js`**: turns engine output into explanations. These include material won or lost (using static exchange evaluation), forks, checks, mate threats, development and king safety.
- Every suggestion shown in the UI is checked against the legal move list before it is displayed.
- **`tests/content.test.js`** checks every lesson, opening and puzzle. It confirms that every FEN is valid, every scripted move is legal, every "find the move" answer is engine-approved, every puzzle mate is exact, and that coach and bot suggestions are legal in random positions.

## Run locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Run the tests

```bash
node tests/perft.test.js
```

```bash
node tests/content.test.js
```

## Files

```
index.html            page shell
css/style.css         soft, light theme (4 board colour schemes)
js/chess.js           rules / move generation
js/engine.js          search + evaluation
js/engine-worker.js   Web Worker wrapper
js/engine-client.js   promise API for the worker
js/coach.js           move explanations and reviews
js/board.js           2D board (click or drag, keyboard, arrows, highlights)
js/pieces.js          original SVG piece set
js/bots.js            bot personalities
js/data-*.js          lessons, openings and puzzles
js/app.js             views and routing
```
