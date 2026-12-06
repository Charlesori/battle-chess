// Perft and rules checks for the chess engine. Run with: npm test
const assert = require('assert');
const Chess = require('../src/chess.js');
const perft = [
  [Chess.START, [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
];
for (const [fen, counts] of perft) {
  const c = new Chess(fen);
  counts.forEach((n, i) => assert.strictEqual(c.perft(i + 1), n, `perft ${i + 1} ${fen}`));
  assert.strictEqual(c.fen(), new Chess(fen).fen(), 'board restored after perft');
}
// Fool's mate
let c = new Chess();
['f3', 'e5', 'g4', 'Qh4#'].forEach((s) => assert.ok(c.move(s), s));
assert.deepStrictEqual(c.status().reason, 'checkmate');
assert.strictEqual(c.status().result, '0-1');
// SAN, castling, en passant, promotion
c = new Chess();
['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'O-O'].forEach((s) => assert.ok(c.move(s), s));
assert.strictEqual(c.get('g1'), 'K'); assert.strictEqual(c.get('f1'), 'R');
c = new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
assert.strictEqual(c.move('exd6').san, 'exd6'); assert.strictEqual(c.get('d5'), null);
c = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1');
assert.strictEqual(c.move({ from: 'a7', to: 'a8', promo: 'n' }).san, 'a8=N');
// Draws
assert.strictEqual(new Chess('8/8/8/8/8/5k2/8/4K2B w - - 0 1').status().reason, 'insufficient material');
assert.strictEqual(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status().reason, 'stalemate');
c = new Chess();
for (let i = 0; i < 2; i++) ['Nf3', 'Nf6', 'Ng1', 'Ng8'].forEach((s) => c.move(s));
assert.strictEqual(c.status().reason, 'threefold repetition');
// Disambiguation
c = new Chess('k7/8/8/8/8/8/K7/R6R w - - 0 1');
assert.ok(c.moves().some((m) => m.san === 'Rad1'));
// Computer player returns a legal move and finds mate in one
const AI = require('../src/ai.js');
c = new Chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
const best = AI.search(c, { depth: 3, timeMs: 3000 });
assert.strictEqual(best.uci, 'd1d8');
for (let lvl = 1; lvl <= 4; lvl++) { const g = new Chess(); const m = AI.search(g, AI.LEVELS[lvl - 1]); assert.ok(g.move(m.uci), 'level ' + lvl); }
console.log('All chess engine tests passed');
