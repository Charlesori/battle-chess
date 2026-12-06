// Puzzle book: positions from self-play where one move (or one pair of moves) forces checkmate.
let book = null;
export async function loadPuzzles() {
  if (!book) book = await fetch('data/puzzles.json').then((r) => r.json()).catch(() => []);
  return book;
}
// The same daily puzzle for everyone on a given day.
export async function dailyPuzzle() {
  const b = await loadPuzzles(); if (!b.length) return null;
  const d = Math.floor(Date.now() / 864e5);
  return Object.assign({ id: 'p' + (d % b.length), daily: true }, b[d % b.length]);
}
export async function puzzleAt(i) { const b = await loadPuzzles(); return b.length ? Object.assign({ id: 'p' + (i % b.length) }, b[i % b.length]) : null; }
