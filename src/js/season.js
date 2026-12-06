// The monthly season pass: a free 30-tier reward track. Every game, puzzle and quest earns season XP.
import { heroById, HEROES } from './heroes.js';

export const TIERS = 30, XP_PER_TIER = 300;
export function seasonId(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
export function seasonName(id) { const [y, m] = (id || seasonId()).split('-'); return ['Season of Frost', 'Season of Embers', 'Season of Blossoms', 'Season of Storms', 'Season of Crowns', 'Season of the Sun', 'Season of Tides', 'Season of the Harvest', 'Season of Shadows', 'Season of Dragons', 'Season of Ghosts', 'Season of Legends'][+m - 1] + ' ' + y; }
export function daysLeft() { const d = new Date(), end = new Date(d.getFullYear(), d.getMonth() + 1, 1); return Math.ceil((end - d) / 864e5); }
// This season's two champion heroes rotate every month.
function slot(id) { const [y, m] = (id || seasonId()).split('-'); return (+y * 12 + +m) % 3; }
export function seasonHeroes(id) { const s = slot(id); return { q: HEROES.find((h) => h.unlock.type === 'season' && h.slot === 'q' && h.unlock.slot === s), k: HEROES.find((h) => h.unlock.type === 'season' && h.slot === 'k' && h.unlock.slot === s) }; }

// What each tier gives.
export function tierReward(t, id) {
  const sh = seasonHeroes(id);
  if (t === 30) return { kind: 'hero', hero: sh.k.id, label: 'Legendary king: ' + sh.k.name };
  if (t === 20) return { kind: 'hero', hero: sh.q.id, label: 'Legendary queen: ' + sh.q.name };
  if (t === 10 || t === 25) return { kind: 'chests', n: 3, label: '3 war chests' };
  if (t === 15) return { kind: 'gold', gold: 600, label: '600 gold' };
  if (t === 28) return { kind: 'shards', shard: 'legendary', n: 3, label: '3 Legendary shards' };
  if (t === 12 || t === 18 || t === 24) return { kind: 'shards', shard: 'epic', n: 5, label: '5 Epic shards' };
  if (t % 3 === 0) return { kind: 'shards', shard: 'rare', n: 5, label: '5 Rare shards' };
  if (t % 5 === 0) return { kind: 'chests', n: 1, label: 'War chest' };
  return { kind: 'gold', gold: 40 + t * 6, label: (40 + t * 6) + ' gold' };
}
