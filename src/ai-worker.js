// Runs the computer player off the main thread so the 3D scene stays smooth.
importScripts('chess.js', 'ai.js');
self.onmessage = (e) => {
  const { id, fen, history, opts } = e.data;
  const c = new Chess(fen);
  // Replay the moves so repetition is known to the search.
  if (history) { c.load(history.start); history.moves.forEach((m) => c.move(m)); }
  const m = BattleAI.search(c, opts);
  let evalScore = null;
  if (opts && opts.evalOnly) evalScore = BattleAI.evaluate(c);
  self.postMessage({ id, move: m ? { from: m.from, to: m.to, promo: m.promo, uci: m.uci, san: m.san, score: m.score } : null, eval: evalScore });
};
