// Clash of Realms (a side mode, never ranked): each army has one special power, usable once per game
// from move 8 onward. Using it takes your turn. Powers only change the board in ways chess can continue from.
export const POWER_FROM_MOVE = 8;
const TYPES = {
  smite: { desc: 'Destroy one enemy pawn.', steps: 1 },
  raise: { desc: 'Raise a fallen pawn on an empty square of your second rank.', steps: 1 },
  swap: { desc: 'Swap two of your own pieces (not the king).', steps: 2 },
  blink: { desc: 'Move one of your pieces (not the king) to any empty square on your half.', steps: 2 },
  empower: { desc: 'Turn one of your pawns into a knight.', steps: 1 },
};
const P = (type, name) => ({ type, name, desc: TYPES[type].desc, steps: TYPES[type].steps });
export const POWERS = {
  classic: P('swap', 'Gambit Swap'), kingdom: P('empower', 'Knighting'), barbarians: P('empower', 'Battle Rage'), wizards: P('smite', 'Fireball'),
  undead: P('raise', 'Raise Dead'), orcs: P('empower', 'Waaagh!'), woodelves: P('blink', 'Forest Walk'), nightelves: P('blink', 'Shadowmeld'),
  dwarves: P('empower', 'Forge Champion'), goblins: P('swap', 'Switcheroo'), demons: P('smite', 'Hellfire'), dragonkin: P('smite', 'Dragonfire'),
  pirates: P('swap', 'Mutiny'), ninjas: P('swap', 'Shadow Swap'), frost: P('smite', 'Ice Lance'), dinos: P('empower', 'Evolve'),
  fungal: P('raise', 'Regrowth'), critters: P('blink', 'Burrow'), slimes: P('raise', 'Split'), robots: P('smite', 'Laser Strike'),
  aliens: P('blink', 'Teleport'), barnyard: P('empower', 'Prize Bull'), swarm: P('raise', 'Hatch'), spirits: P('blink', 'Phase'),
  zombies: P('raise', 'Rise Again'), skyfolk: P('blink', 'Take Wing'),
};
export const powerOf = (race) => POWERS[race] || POWERS.classic;
export const heroPower = (h) => P(h.power.type, h.power.name);

const own = (p, c) => p && ((p < 'a') === (c === 'w'));
const startPawns = (c) => 8;

// Squares that can be picked at a step. picks: squares chosen so far.
export function targets(chess, color, type, picks) {
  const b = chess.b, out = [], half = (s) => (color === 'w' ? s >> 3 >= 4 : s >> 3 <= 3);
  for (let s = 0; s < 64; s++) {
    const p = b[s];
    if (type === 'smite' && p && !own(p, color) && p.toLowerCase() === 'p') out.push(s);
    if (type === 'raise') { const row = color === 'w' ? 6 : 1; if (!p && s >> 3 === row) out.push(s); }
    if (type === 'empower' && own(p, color) && p.toLowerCase() === 'p') out.push(s);
    if (type === 'swap') { if (own(p, color) && p.toLowerCase() !== 'k' && s !== picks[0] && (!picks.length || p !== b[picks[0]])) out.push(s); }
    if (type === 'blink') { if (!picks.length) { if (own(p, color) && p.toLowerCase() !== 'k') out.push(s); } else if (!p && half(s)) out.push(s); }
  }
  if (type === 'raise') {
    const pawns = b.filter((p) => p === (color === 'w' ? 'P' : 'p')).length;
    if (pawns >= startPawns(color)) return [];
  }
  // Keep only choices that leave your own king safe.
  if (picks.length + 1 >= TYPES[type].steps) return out.filter((s) => { const r = apply(chess, color, type, picks.concat([s]), true); return !!r; });
  return out;
}

// Changes the board. Returns the new FEN (with the turn passed to the opponent), or null if illegal.
export function apply(chess, color, type, picks, dry) {
  const b = chess.b.slice(), opp = color === 'w' ? 'b' : 'w';
  const [a, z] = picks;
  if (type === 'smite') b[a] = null;
  if (type === 'raise') b[a] = color === 'w' ? 'P' : 'p';
  if (type === 'empower') b[a] = color === 'w' ? 'N' : 'n';
  if (type === 'swap') { const t = b[a]; b[a] = b[z]; b[z] = t; }
  if (type === 'blink') { b[z] = b[a]; b[a] = null; }
  // Pawns can never stand on the first or last rank.
  for (let s = 0; s < 64; s++) if (b[s] && b[s].toLowerCase() === 'p' && (s >> 3 === 0 || s >> 3 === 7)) return null;
  // Castling rights survive only if king and rook are still at home.
  let cast = chess.castling || '';
  const keep = (ch, k, r, K, R) => (b[k] === K && b[r] === R ? ch : '');
  cast = (cast.includes('K') ? keep('K', 60, 63, 'K', 'R') : '') + (cast.includes('Q') ? keep('Q', 60, 56, 'K', 'R') : '') + (cast.includes('k') ? keep('k', 4, 7, 'k', 'r') : '') + (cast.includes('q') ? keep('q', 4, 0, 'k', 'r') : '');
  const test = new chess.constructor();
  test.b = b; test.turn = opp; test.castling = cast; test.ep = -1; test.half = 0; test.full = chess.full; test.kings();
  if (test.attacked(test.k[color], opp)) return null; // may not expose your own king
  const fen = test.fen();
  return dry ? fen : fen;
}

// The computer's choice: the power use with the best evaluation for it, or null.
export function aiChoose(chess, color, type, evaluate) {
  let best = null, bestScore = -Infinity;
  const first = targets(chess, color, type, []);
  const tries = [];
  if (TYPES[type].steps === 1) first.forEach((s) => tries.push([s]));
  else first.forEach((s) => targets(chess, color, type, [s]).slice(0, 24).forEach((t) => tries.push([s, t])));
  for (const picks of tries.slice(0, 300)) {
    const fen = apply(chess, color, type, picks); if (!fen) continue;
    const c = new chess.constructor(fen); const sc = -evaluate(c); // evaluate is from the side to move (the opponent)
    if (sc > bestScore) { bestScore = sc; best = picks; }
  }
  return best ? { picks: best, score: bestScore } : null;
}
