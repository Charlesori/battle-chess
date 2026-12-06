// Generates the puzzle book (src/data/puzzles.json) by self-play: positions with a single forced mate in 1 or 2.
const Chess = require('../src/chess.js'), AI = require('../src/ai.js');
const want = parseInt(process.argv[2] || '400', 10);
const out = [], seen = new Set();
function mates(c) { // moves that mate at once
  return c.legal().filter((m) => { c.make(m); const r = c.legal().length === 0 && c.inCheck(); c.unmake(); return r; });
}
function mateIn2(c) { // first moves that force mate next move
  const good = [];
  for (const m of c.legal()) {
    c.make(m);
    const replies = c.legal();
    let ok = replies.length > 0;
    for (const r of replies) { c.make(r); const mm = mates(c).length; c.unmake(); if (!mm) { ok = false; break; } }
    c.unmake();
    if (ok) good.push(m);
    if (good.length > 1) break;
  }
  return good;
}
let games = 0;
const t0 = Date.now(), limit = parseInt(process.argv[3] || '200', 10) * 1000;
while (out.length < want && games < 4000 && Date.now() - t0 < limit) {
  games++;
  const c = new Chess();
  for (let ply = 0; ply < 160; ply++) {
    if (c.status().over) break;
    if (ply > 10 && !c.inCheck()) {
      const k = c.fen().split(' ').slice(0, 4).join(' ');
      if (!seen.has(k)) {
        seen.add(k);
        const m1 = mates(c);
        if (m1.length === 1) out.push({ fen: c.fen(), n: 1, sol: [c.decorate(m1[0]).uci] });
        else if (!m1.length && c.legal().length < 30 && Math.random() < 0.35) {
          const m2 = mateIn2(c);
          if (m2.length === 1) {
            c.make(m2[0]); const reply = AI.search(c, { depth: 2, timeMs: 200 }); c.unmake();
            const first = c.decorate(m2[0]).uci;
            if (reply) { c.move(first); c.move(reply.uci); const fin = mates(c); c.undo(); c.undo(); if (fin.length) out.push({ fen: c.fen(), n: 2, sol: [first, reply.uci] }); }
          }
        }
      }
    }
    const lvl = AI.LEVELS[Math.floor(Math.random() * 3)];
    const mv = AI.search(c, { depth: lvl.depth, timeMs: 25, noise: lvl.noise + 40 });
    if (!mv) break;
    c.move(mv.uci);
  }
  if (games % 50 === 0) process.stderr.write(games + ' games, ' + out.length + ' puzzles\n');
}
out.sort(() => Math.random() - 0.5);
require('fs').writeFileSync(require('path').join(__dirname, '../src/data/puzzles.json'), JSON.stringify(out));
console.log('puzzles:', out.length, 'mate2:', out.filter((p) => p.n === 2).length);
