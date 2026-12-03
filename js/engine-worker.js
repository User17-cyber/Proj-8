/* Pawn to King — runs the search engine off the main thread. */
importScripts('chess.js', 'engine.js');
self.onmessage = function (e) {
  const { id, fen, moves, opts } = e.data;
  try {
    const result = self.ChessEngine.analyzeFrom(fen, moves, opts);
    self.postMessage({ id, result });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
