/* Battle Chess computer player: iterative-deepening alpha-beta with quiescence search and piece-square tables. */
(function (root) {
  'use strict';
  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  // Piece-square tables from White's point of view, index 0 = a8.
  const PST = {
    p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
    ke: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
  };
  const MATE = 100000;

  // Difficulty levels shown in the menu.
  const LEVELS = [
    { name: 'Recruit', depth: 1, timeMs: 300, noise: 120 },
    { name: 'Soldier', depth: 2, timeMs: 500, noise: 50 },
    { name: 'Captain', depth: 3, timeMs: 900, noise: 15 },
    { name: 'Warlord', depth: 5, timeMs: 1800, noise: 0 },
    { name: 'Champion', depth: 8, timeMs: 3500, noise: 0 },
  ];

  // Score from the side to move's point of view.
  function evaluate(c) {
    const b = c.b;
    let mg = 0, nonPawn = 0;
    for (let s = 0; s < 64; s++) { const p = b[s]; if (p && p.toLowerCase() !== 'p' && p.toLowerCase() !== 'k') nonPawn += VAL[p.toLowerCase()]; }
    const endgame = nonPawn <= 1300;
    for (let s = 0; s < 64; s++) {
      const p = b[s];
      if (!p) continue;
      const t = p.toLowerCase(), white = p < 'a';
      const table = t === 'k' && endgame ? PST.ke : PST[t];
      const v = VAL[t] + table[white ? s : 56 - (s & 56) + (s & 7)];
      mg += white ? v : -v;
    }
    return c.turn === 'w' ? mg : -mg;
  }

  function order(moves, best, killers) {
    for (const m of moves) {
      let s = 0;
      if (best && m.from === best.from && m.to === best.to && m.promo === best.promo) s = 1e6;
      else if (m.captured) s = 1e5 + VAL[m.captured.toLowerCase()] * 10 - VAL[m.piece.toLowerCase()];
      else if (killers && killers.some((k) => k && k.from === m.from && k.to === m.to)) s = 5e4;
      if (m.promo) s += 9e4;
      m._s = s;
    }
    return moves.sort((a, b) => b._s - a._s);
  }

  function search(c, opts) {
    opts = Object.assign({ depth: 3, timeMs: 1000, noise: 0 }, opts || {});
    const deadline = Date.now() + opts.timeMs;
    let nodes = 0;
    const killers = [];
    const STOP = {};
    const tick = () => { if ((++nodes & 1023) === 0 && Date.now() > deadline) throw STOP; };

    function quiesce(alpha, beta, ply) {
      tick();
      const stand = evaluate(c);
      if (stand >= beta) return beta;
      if (stand > alpha) alpha = stand;
      if (ply > 8) return alpha;
      const us = c.turn;
      for (const m of order(c.pseudo(true), null, null)) {
        c.make(m);
        if (c.attacked(c.k[us], c.turn)) { c.unmake(); continue; }
        const score = -quiesce(-beta, -alpha, ply + 1);
        c.unmake();
        if (score >= beta) return beta;
        if (score > alpha) alpha = score;
      }
      return alpha;
    }

    function negamax(depth, alpha, beta, ply) {
      tick();
      if (ply && c.half >= 100) return 0;
      const check = c.inCheck();
      if (check) depth++;
      if (depth <= 0) return quiesce(alpha, beta, 0);
      const us = c.turn;
      let legal = 0;
      for (const m of order(c.pseudo(false), null, killers[ply])) {
        c.make(m);
        if (c.attacked(c.k[us], c.turn)) { c.unmake(); continue; }
        legal++;
        const score = -negamax(depth - 1, -beta, -alpha, ply + 1);
        c.unmake();
        if (score >= beta) { if (!m.captured) killers[ply] = [m, (killers[ply] || [])[0]]; return beta; }
        if (score > alpha) alpha = score;
      }
      if (!legal) return check ? -MATE + ply : 0;
      return alpha;
    }

    const base = c.stack.length;
    const root = c.legal();
    if (!root.length) return null;
    let best = root[0], bestScore = -Infinity, completed = 0;
    const scores = new Map();
    for (let d = 1; d <= opts.depth; d++) {
      try {
        let alpha = -Infinity, iterBest = null;
        for (const m of order(root, best, null)) {
          c.make(m);
          const score = -negamax(d - 1, -Infinity, -alpha, 1);
          c.unmake();
          scores.set(m, score);
          if (score > alpha) { alpha = score; iterBest = m; }
        }
        best = iterBest; bestScore = alpha; completed = d;
        if (bestScore > MATE - 100) break;
      } catch (e) {
        if (e !== STOP) throw e;
        // Unwind any moves left on the stack by the interrupted search.
        while (c.stack.length > base) c.unmake();
        break;
      }
    }
    // Weaker levels pick among near-best moves at random.
    if (opts.noise && completed) {
      const pool = root.filter((m) => scores.has(m) && scores.get(m) >= bestScore - opts.noise && Math.abs(scores.get(m)) < MATE - 100);
      if (pool.length) best = pool[Math.floor(Math.random() * pool.length)];
    }
    const out = c.decorate(best, root);
    out.score = bestScore; out.depth = completed; out.nodes = nodes;
    return out;
  }

  const AI = { search, evaluate, LEVELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = AI; else root.BattleAI = AI;
})(typeof self !== 'undefined' ? self : this);
