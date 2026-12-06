// The player's profile and the reward economy: gold, XP levels, war chests, daily quests, achievements and the campaign.
import { RACES, raceById } from './races.js';
import { THEMES } from './themes.js';
import { HEROES, heroById, passiveValue, MAX_STARS } from './heroes.js';
import { seasonId, TIERS, XP_PER_TIER, tierReward } from './season.js';
import { FINISHERS, FINISHER_WINS, FINISHER_COST, finisherOf } from './finishers.js';

const KEY = 'bc-profile-v1';
const today = () => new Date().toISOString().slice(0, 10);
const LEVEL_GOLD = [15, 30, 50, 80, 120]; // gold for a win against each computer level

export const CAMPAIGN = [
  { ch: 1, race: 'goblins', title: 'Raid at the Crossroads', level: 1, text: 'A goblin rabble is looting the trade road. Drive them off.' },
  { ch: 2, race: 'orcs', title: 'The Orc Warhost', level: 2, text: 'The goblins served an orc warlord. Meet his host in the open field.' },
  { ch: 3, race: 'undead', title: 'Graves Unquiet', level: 2, text: 'A necromancer raises the fallen behind the orc lines.' },
  { ch: 4, race: 'dwarves', title: 'The Stubborn Hold', level: 3, text: 'The dwarves will not open their gates to anyone who cannot beat them.' },
  { ch: 5, race: 'ninjas', title: 'Shadows on the Wall', level: 3, text: 'Assassins strike at night. Catch them in the arena.' },
  { ch: 6, race: 'zombies', title: 'The Shambling Tide', level: 3, text: 'The necromancer’s last army stumbles out of the marsh.' },
  { ch: 7, race: 'demons', title: 'The Burning Pit', level: 4, text: 'Something older opened the way. The demons pour through.' },
  { ch: 8, race: 'dinos', title: 'Thunder in the Valley', level: 4, text: 'The demons woke the ancient beasts. Tame them in battle.' },
  { ch: 9, race: 'robots', title: 'The Clockwork Army', level: 4, text: 'An automaton legion marches from the mountain forge.' },
  { ch: 10, race: 'dragonkin', title: 'The Dragon’s Challenge', level: 5, text: 'The dragons watch from the peaks. Beat their champion to earn their respect.' },
];

export const ACHIEVEMENTS = [
  { id: 'firstwin', name: 'First Blood', desc: 'Win your first game.', gold: 100, test: (s) => s.wins >= 1 },
  { id: 'wins10', name: 'Veteran', desc: 'Win 10 games.', gold: 300, test: (s) => s.wins >= 10 },
  { id: 'wins50', name: 'Warlord', desc: 'Win 50 games.', gold: 1000, test: (s) => s.wins >= 50 },
  { id: 'games50', name: 'Regular in the Stands', desc: 'Play 50 games. Unlocks the Barnyard Rebels.', gold: 200, test: (s) => s.games >= 50 },
  { id: 'captures100', name: 'Butcher’s Bill', desc: 'Capture 100 pieces.', gold: 250, test: (s) => s.captures >= 100 },
  { id: 'captures1000', name: 'Thousand Battles', desc: 'Capture 1,000 pieces.', gold: 1500, test: (s) => s.captures >= 1000 },
  { id: 'promote', name: 'Rise Up', desc: 'Promote a pawn.', gold: 80, test: (s) => s.promotions >= 1 },
  { id: 'beat4', name: 'Giant Slayer', desc: 'Beat the Warlord computer.', gold: 400, test: (s) => (s.beatLevel || 0) >= 4 },
  { id: 'champion', name: 'Champion of the Realms', desc: 'Beat the Champion computer. Unlocks the Dragonkin.', gold: 1000, test: (s) => (s.beatLevel || 0) >= 5 },
  { id: 'campaign', name: 'Saviour of the Realms', desc: 'Finish the campaign.', gold: 2000, test: (s, p) => (p.campaign || 0) >= CAMPAIGN.length },
  { id: 'puzzles10', name: 'Sharp Eye', desc: 'Solve 10 puzzles.', gold: 200, test: (s) => s.puzzles >= 10 },
  { id: 'puzzles50', name: 'Seer', desc: 'Solve 50 puzzles. Unlocks the Restless Spirits.', gold: 600, test: (s) => s.puzzles >= 50 },
  { id: 'online1', name: 'Into the World', desc: 'Win an online duel.', gold: 200, test: (s) => s.onlineWins >= 1 },
  { id: 'online25', name: 'Arena Legend', desc: 'Win 25 online duels.', gold: 1500, test: (s) => s.onlineWins >= 25 },
  { id: 'blitz', name: 'Lightning Hands', desc: 'Win a blitz game (5 minutes or less).', gold: 150, test: (s) => s.blitzWins >= 1 },
  { id: 'collector', name: 'Collector', desc: 'Own 8 armies.', gold: 800, test: (s, p) => p.races.length >= 8 },
  { id: 'streak', name: 'Devoted', desc: 'Log in 7 days in a row.', gold: 300, test: (s, p) => p.streak >= 7 },
];

const QUEST_POOL = [
  { id: 'win1', text: 'Win a game', goal: 1, stat: 'wins', gold: 40 },
  { id: 'win3', text: 'Win 3 games', goal: 3, stat: 'wins', gold: 100 },
  { id: 'cap15', text: 'Capture 15 pieces', goal: 15, stat: 'captures', gold: 35 },
  { id: 'cap40', text: 'Capture 40 pieces', goal: 40, stat: 'captures', gold: 80 },
  { id: 'play3', text: 'Play 3 games', goal: 3, stat: 'games', gold: 40 },
  { id: 'puz2', text: 'Solve 2 puzzles', goal: 2, stat: 'puzzles', gold: 40 },
  { id: 'promo', text: 'Promote a pawn', goal: 1, stat: 'promotions', gold: 50 },
  { id: 'mate', text: 'Win by checkmate', goal: 1, stat: 'mates', gold: 50 },
  { id: 'blitz', text: 'Play a blitz game', goal: 1, stat: 'blitzGames', gold: 40 },
  { id: 'online', text: 'Play an online duel', goal: 1, stat: 'onlineGames', gold: 60 },
  { id: 'queen', text: 'Capture an enemy queen', goal: 1, stat: 'queens', gold: 45 },
];

function fresh() {
  return {
    name: 'Challenger', gold: 150, xp: 0, level: 1, races: ['classic'], themes: ['meadow'], race: 'classic', theme: 'meadow',
    stats: { games: 0, wins: 0, losses: 0, draws: 0, captures: 0, promotions: 0, mates: 0, puzzles: 0, onlineWins: 0, onlineGames: 0, blitzWins: 0, blitzGames: 0, queens: 0, beatLevel: 0 },
    achievements: [], campaign: 0, quests: null, lastLogin: null, streak: 0, rating: 1200, chests: 0, history: [], puzzleDone: [], tutorial: false, finishers: [], raceWins: {}, heroes: [], hero: { k: null, q: null }, season: null, shards: { rare: 0, epic: 0, legendary: 0 }, stars: {}, pity: 0,
    settings: { music: 0.55, sfx: 0.9, crowd: 0.6, battles: 'full', icons: 'top', quality: 'high', camera: '3d', coach: true, time: 'real', weather: 'random', commentator: true, gore: true, vibrate: true },
  };
}

export const Profile = {
  p: null, listeners: new Set(),
  load() {
    try { this.p = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); } catch (e) { this.p = fresh(); }
    this.p.stats = Object.assign(fresh().stats, this.p.stats); this.p.finishers = this.p.finishers || []; this.p.raceWins = this.p.raceWins || {}; this.p.heroes = this.p.heroes || []; this.p.hero = this.p.hero || { k: null, q: null }; this.p.shards = Object.assign({ rare: 0, epic: 0, legendary: 0 }, this.p.shards); this.p.stars = this.p.stars || {}; this.p.pity = this.p.pity || 0; this.p.settings = Object.assign(fresh().settings, this.p.settings);
    if (!['top', 'always', 'off'].includes(this.p.settings.icons)) this.p.settings.icons = 'top';
    return this.p;
  },
  save() { this.p.savedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(this.p)); this.listeners.forEach((f) => f(this.p)); if (this.onSave) this.onSave(this.p); },
  replace(data) { localStorage.setItem(KEY, JSON.stringify(data)); this.load(); this.listeners.forEach((f) => f(this.p)); },
  on(f) { this.listeners.add(f); },

  // ---- daily login and quests
  daily() {
    const p = this.p, d = today(), out = [];
    if (p.lastLogin !== d) {
      const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
      p.streak = p.lastLogin === y ? p.streak + 1 : 1; p.lastLogin = d;
      const bonus = Math.min(20 + (p.streak - 1) * 15, 120); p.gold += bonus;
      out.push({ kind: 'login', gold: bonus, streak: p.streak });
    }
    if (!p.quests || p.quests.day !== d) {
      const pool = QUEST_POOL.slice().sort(() => Math.random() - 0.5).slice(0, 3);
      p.quests = { day: d, list: pool.map((q) => ({ id: q.id, text: q.text, goal: q.goal, stat: q.stat, gold: q.gold, start: p.stats[q.stat] || 0, done: false })) };
    }
    this.checkHeroes(null);
    this.save(); return out;
  },
  questProgress(q) { return Math.min(q.goal, (this.p.stats[q.stat] || 0) - q.start); },

  // ---- XP and level-ups (each level gives a war chest)
  addXp(n) {
    const p = this.p, ups = [];
    p.xp += n;
    while (p.xp >= this.xpFor(p.level)) { p.xp -= this.xpFor(p.level); p.level++; p.chests++; ups.push(p.level); }
    return ups;
  },
  xpFor(level) { return 100 + (level - 1) * 40; },
  openChest() {
    const p = this.p; if (p.chests <= 0) return null;
    p.chests--;
    const r = Math.random(), gold = 60 + Math.floor(Math.random() * 90) + p.level * 5;
    const out = { gold };
    // Rarely, a chest holds an arena theme the player does not own yet.
    const lockedThemes = THEMES.filter((t) => !p.themes.includes(t.id) && t.price <= 1600);
    if (r < 0.12 && lockedThemes.length) { const t = lockedThemes[Math.floor(Math.random() * lockedThemes.length)]; p.themes.push(t.id); out.theme = t.name; out.gold = Math.floor(gold / 2); }
    const sr = Math.random();
    if (sr < 0.02) { p.shards.legendary += 1; out.shards = '1 Legendary shard'; } else if (sr < 0.17) { p.shards.epic += 1; out.shards = '1 Epic shard'; } else if (sr < 0.67) { const n = 1 + Math.floor(Math.random() * 3); p.shards.rare += n; out.shards = n + ' Rare shards'; }
    const chestHeroes = HEROES.filter((h) => h.unlock.type === 'chest' && !p.heroes.includes(h.id));
    if (Math.random() < 0.04 && chestHeroes.length) { const h = chestHeroes[Math.floor(Math.random() * chestHeroes.length)]; p.heroes.push(h.id); out.hero = h.name; }
    p.gold += out.gold; this.save(); return out;
  },

  // ---- season pass
  seasonState() {
    const id = seasonId();
    if (!this.p.season || this.p.season.id !== id) this.p.season = { id, xp: 0, tier: 0 };
    return this.p.season;
  },
  addSeasonXp(n, out) {
    const s = this.seasonState(), got = [];
    s.xp += n;
    while (s.tier < TIERS && s.xp >= (s.tier + 1) * XP_PER_TIER) {
      s.tier++;
      const r = tierReward(s.tier, s.id);
      if (r.kind === 'gold') this.p.gold += r.gold;
      if (r.kind === 'chests') this.p.chests += r.n;
      if (r.kind === 'hero') this.grantHero(r.hero);
      if (r.kind === 'shards') this.p.shards[r.shard] += r.n;
      got.push('Season tier ' + s.tier + ': ' + r.label);
    }
    if (out) out.unlocks.push(...got);
    return got;
  },
  // ---- shards, the summon altar and awakening
  addShards(kind, n, out) { this.p.shards[kind] += n; if (out) out.lines.push([({ rare: '💠 Rare', epic: '🔮 Epic', legendary: '🌟 Legendary' })[kind] + ' shards ×' + n, 0]); },
  // Total bonus (in %) from the passives of the two heroes leading your army.
  bonus(kind) {
    let v = 0;
    for (const slot of ['k', 'q']) { const id = this.p.hero[slot], h = id && heroById(id); if (h && h.passive === kind) v += passiveValue(h, this.p.stars[id] || 0); }
    return v;
  },
  summon(kind) {
    const p = this.p; if (p.shards[kind] < 10) return null;
    p.shards[kind] -= 10;
    let rarity;
    if (kind === 'legendary') rarity = 'Legendary';
    else if (kind === 'epic') { p.pity++; rarity = p.pity >= 30 || Math.random() < 0.2 ? 'Legendary' : 'Epic'; }
    else { const r = Math.random(); rarity = r < 0.01 ? 'Legendary' : r < 0.15 ? 'Epic' : 'Rare'; }
    if (rarity === 'Legendary') p.pity = 0;
    const pool = HEROES.filter((h) => h.rarity === rarity && h.unlock.type !== 'season' && (h.unlock.type === 'summon' || p.heroes.includes(h.id)));
    const h = pool[Math.floor(Math.random() * pool.length)];
    const out = { hero: h, isNew: false, stars: 0, refund: 0 };
    if (!p.heroes.includes(h.id)) { p.heroes.push(h.id); out.isNew = true; }
    else if ((p.stars[h.id] || 0) < MAX_STARS) { p.stars[h.id] = (p.stars[h.id] || 0) + 1; out.stars = p.stars[h.id]; }
    else { const k = h.rarity === 'Legendary' ? 'epic' : 'rare'; p.shards[k] += 5; out.refund = 5; out.refundKind = k; }
    this.save(); return out;
  },

  // ---- legendary heroes
  grantHero(id) { if (!this.p.heroes.includes(id)) { this.p.heroes.push(id); return true; } return false; },
  buyHero(id) { const h = heroById(id), p = this.p; if (!h || h.unlock.type !== 'gold' || p.heroes.includes(id) || p.gold < h.unlock.cost) return false; p.gold -= h.unlock.cost; p.heroes.push(id); this.save(); return true; },
  heroProgress(h) {
    const p = this.p, u = h.unlock;
    if (u.type === 'level') return [p.level, u.n];
    if (u.type === 'campaign') return [Math.min(p.campaign, u.ch), u.ch];
    if (u.type === 'rating') return [p.stats.onlineGames ? p.rating : 0, u.n];
    if (u.type === 'streak') return [p.streak, u.n];
    if (u.type === 'season') return [this.seasonState().tier, u.tier];
    return null;
  },
  checkHeroes(out) {
    const p = this.p, got = [];
    for (const h of HEROES) {
      if (p.heroes.includes(h.id)) continue;
      const u = h.unlock;
      const ok = (u.type === 'level' && p.level >= u.n) || (u.type === 'campaign' && p.campaign >= u.ch) || (u.type === 'achievement' && p.achievements.includes(u.id)) ||
        (u.type === 'rating' && p.stats.onlineGames > 0 && p.rating >= u.n) || (u.type === 'streak' && p.streak >= u.n);
      if (ok) { p.heroes.push(h.id); got.push(h); }
    }
    if (out) got.forEach((h) => out.unlocks.push('Legendary hero: ' + h.name));
    return got;
  },
  equipHero(id) { const h = heroById(id); if (!h || !this.p.heroes.includes(id)) return; this.p.hero[h.slot] = this.p.hero[h.slot] === id ? null : id; this.save(); },

  // ---- shop
  canBuyRace(r) { return r.unlock.type === 'gold' || r.unlock.type === 'campaign'; },
  raceCost(r) { return r.unlock.cost || 0; },
  buyRace(id) { const r = raceById(id), p = this.p; if (p.races.includes(id) || !this.canBuyRace(r) || p.gold < r.unlock.cost) return false; p.gold -= r.unlock.cost; p.races.push(id); this.save(); return true; },
  buyTheme(id) { const t = THEMES.find((x) => x.id === id), p = this.p; if (!t || p.themes.includes(id) || p.gold < t.price) return false; p.gold -= t.price; p.themes.push(id); this.save(); return true; },
  buyFinisher(id) { const p = this.p; if (p.finishers.includes(id) || !p.races.includes(id) || p.gold < FINISHER_COST) return false; p.gold -= FINISHER_COST; p.finishers.push(id); this.save(); return true; },
  grantRace(id) { if (!this.p.races.includes(id)) { this.p.races.push(id); return true; } return false; },

  // ---- end of game: returns a summary of everything earned
  finishGame(g) {
    // g: { result: 'win'|'loss'|'draw', mode, level, captures, promotions, mate, queens, blitz, online, campaign, moves }
    const p = this.p, s = p.stats, out = { gold: 0, xp: 0, lines: [], unlocks: [], achievements: [], levels: [] };
    const counted = g.moves >= 6 || g.result !== 'loss';
    s.games++; if (g.blitz) s.blitzGames++; if (g.online) s.onlineGames++;
    s.captures += g.captures; s.promotions += g.promotions; s.queens += g.queens || 0;
    if (g.result === 'win') {
      s.wins++; if (g.mate) s.mates++; if (g.blitz) s.blitzWins++; if (g.online) s.onlineWins++;
      if (g.mode === 'ai') s.beatLevel = Math.max(s.beatLevel || 0, g.level);
      const base = g.online ? 120 : g.mode === 'ai' ? LEVEL_GOLD[g.level - 1] : 0;
      if (base) { out.gold += base; out.lines.push(['Victory', base]); }
      if (g.mate && base) { out.gold += 10; out.lines.push(['Checkmate bonus', 10]); }
    } else if (g.result === 'draw') {
      s.draws++; const base = g.online ? 50 : g.mode === 'ai' ? Math.round(LEVEL_GOLD[g.level - 1] * 0.4) : 0;
      if (base) { out.gold += base; out.lines.push(['Draw', base]); }
    } else { s.losses++; if (counted && (g.mode === 'ai' || g.online)) { out.gold += 5; out.lines.push(['For courage', 5]); } }
    if (g.mode !== 'local') {
      const capGold = Math.min(g.captures, 15); if (capGold) { out.gold += capGold; out.lines.push(['Captures', capGold]); }
      if (g.promotions) { out.gold += 5 * g.promotions; out.lines.push(['Promotions', 5 * g.promotions]); }
    }
    // Campaign: first win of a chapter grants that race's army.
    if (g.campaign && g.result === 'win' && p.campaign < g.campaign) {
      p.campaign = g.campaign; const ch = CAMPAIGN[g.campaign - 1];
      if (this.grantRace(ch.race)) out.unlocks.push(raceById(ch.race).name);
      out.gold += 100; out.lines.push(['Chapter complete', 100]);
    }
    // Finishing moves: win 10 battles with an army to unlock its signature finish.
    if (g.result === 'win' && g.myRace && g.mode !== 'local') {
      p.raceWins[g.myRace] = (p.raceWins[g.myRace] || 0) + 1;
      if (p.raceWins[g.myRace] >= FINISHER_WINS && !p.finishers.includes(g.myRace)) { p.finishers.push(g.myRace); out.unlocks.push('Finishing move: ' + finisherOf(g.myRace).name); }
    }
    // Daily quests.
    for (const q of (p.quests && p.quests.list) || []) if (!q.done && this.questProgress(q) >= q.goal) { q.done = true; out.gold += q.gold; out.lines.push(['Quest: ' + q.text, q.gold]); this.addSeasonXp(60, out); this.addShards('rare', 1, out); }
    // XP.
    out.xp = (g.result === 'win' ? 40 : g.result === 'draw' ? 25 : 15) + g.captures * 2 + (g.mode === 'ai' ? g.level * 5 : 0);
    if (g.mode === 'local') out.xp = Math.round(out.xp / 3);
    out.xp = Math.round(out.xp * (1 + this.bonus('xp') / 100));
    out.levels = this.addXp(out.xp);
    p.gold += out.gold;
    out.achievements = this.checkAchievements(out);
    // Shards.
    if (g.mode !== 'local' && g.result === 'win') { if (g.online) this.addShards('epic', 1, out); else this.addShards('rare', g.level >= 3 ? 2 : 1, out); }
    if (g.campaign && out.lines.some((l) => l[0] === 'Chapter complete')) this.addShards(g.campaign >= CAMPAIGN.length ? 'legendary' : 'epic', g.campaign >= CAMPAIGN.length ? 3 : 3, out);
    if (g.mode !== 'local' && Math.random() * 100 < this.bonus('shards')) this.addShards('epic', 1, out);
    if (out.achievements.length) this.addShards('epic', 2 * out.achievements.length, out);
    // Hero passives.
    const gb = this.bonus('gold'); if (gb && out.gold) { const extra = Math.round(out.gold * gb / 100); out.gold += extra; p.gold += extra; out.lines.push(['Hero bonus', extra]); }
    out.season = g.mode === 'local' ? 0 : g.result === 'win' ? 120 : g.result === 'draw' ? 80 : 50;
    out.season = Math.round(out.season * (1 + this.bonus('season') / 100));
    if (out.season) this.addSeasonXp(out.season, out);
    this.checkHeroes(out);
    p.history.unshift({ when: Date.now(), mode: g.mode, result: g.result, moves: g.uci || [], start: g.startFen || null, white: g.whiteName, black: g.blackName, wr: g.whiteRace, br: g.blackRace, theme: p.theme });
    p.history = p.history.slice(0, 30);
    this.save();
    return out;
  },
  checkAchievements(out) {
    const p = this.p, got = [];
    for (const a of ACHIEVEMENTS) if (!p.achievements.includes(a.id) && a.test(p.stats, p)) {
      p.achievements.push(a.id); p.gold += a.gold; got.push(a);
      const race = RACES.find((r) => r.unlock.type === 'achievement' && r.unlock.id === a.id);
      if (race && this.grantRace(race.id) && out) out.unlocks.push(race.name);
    }
    return got;
  },
  solvedPuzzle(id) {
    const p = this.p; if (p.puzzleDone.includes(id)) return 0;
    p.puzzleDone.push(id); p.stats.puzzles++; p.gold += 15; this.addXp(10); this.addSeasonXp(30);
    for (const q of (p.quests && p.quests.list) || []) if (!q.done && this.questProgress(q) >= q.goal) { q.done = true; p.gold += q.gold; }
    this.checkAchievements(null); this.checkHeroes(null); this.save(); return 15;
  },
};
