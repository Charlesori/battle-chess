// Battle Chess: screens, menus and wiring between the stadium, the game, the rewards and online play.
import { Arena } from './arena.js';
import { THEMES, themeById } from './themes.js';
import { RACES, raceById, TIER_COLORS } from './races.js';
import { Audio } from './audio.js';
import { Profile, CAMPAIGN, ACHIEVEMENTS } from './progress.js';
import { Game } from './game.js';
import { LESSONS } from './lessons.js';
import { dailyPuzzle, puzzleAt, loadPuzzles } from './puzzles.js';
import { Online, tierOf, weekId } from './online.js';
import { Cloud } from './cloud.js';
import { preloadRace } from './pieces3d.js';
import { skipBattle, BattleState } from './battle.js';
import { HEROES, heroById, heroRequirement, RARITY_COLORS, passiveText, MAX_STARS } from './heroes.js';
import { seasonId, seasonName, daysLeft, tierReward, TIERS, XP_PER_TIER, seasonHeroes } from './season.js';
import { powerOf, POWER_FROM_MOVE } from './abilities.js';
import { finisherOf, FINISHER_WINS, FINISHER_COST } from './finishers.js';

const $ = (s, r) => (r || document).querySelector(s);
const ui = $('#ui'), hud = $('#hud'), modal = $('#modal');
const P = () => Profile.p;
const LEVEL_NAMES = window.BattleAI.LEVELS.map((l) => l.name);
const CLOCKS = [{ id: 'none', name: 'No clock', v: null }, { id: '10', name: '10 min', v: { base: 600, inc: 0 } }, { id: '5', name: '5 + 3', v: { base: 300, inc: 3 } }, { id: '3', name: '3 + 2', v: { base: 180, inc: 2 } }, { id: '1', name: '1 min', v: { base: 60, inc: 0 } }];
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const icon = (pc) => window.PIECES.svgStandalone(pc);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Time of day follows the phone's clock (or the setting); weather is rolled for each battle.
function envFor(theme, roll) {
  const set = P().settings, h = new Date().getHours();
  const time = set.time && set.time !== 'real' ? set.time : h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 18 ? 'day' : h >= 18 && h < 20 ? 'dusk' : 'night';
  let weather = 'clear';
  if (set.weather !== 'clear' && roll !== false) {
    const W = { winter: [['snow', 45], ['cloudy', 20], ['fog', 10]], crystal: [['snow', 30], ['fog', 15]], desert: [['cloudy', 8]], volcano: [['storm', 20], ['cloudy', 20]],
      autumn: [['rain', 20], ['cloudy', 20], ['fog', 15], ['storm', 5]], meadow: [['rain', 15], ['cloudy', 20], ['storm', 6], ['fog', 6]], blossom: [['rain', 15], ['cloudy', 15], ['fog', 8]], moonlit: [['fog', 20], ['rain', 10]] }[theme] || [];
    let r = Math.random() * 100; for (const [w, pct] of W) { if (r < pct) { weather = w; break; } r -= pct; }
  }
  return { time, weather };
}
let currentEnv = null;
function applyTheme(id, roll) {
  currentEnv = envFor(id, roll);
  arena.setTheme(themeById(id), currentEnv);
  Audio.rain(currentEnv.weather === 'rain' || currentEnv.weather === 'storm');
}
const vibrate = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

let arena, game = null, screen = 'home', setup = null, room = null;

function toast(msg, ms) {
  const d = document.createElement('div'); d.textContent = msg; $('#toast').appendChild(d);
  setTimeout(() => d.remove(), ms || 2600);
}
function openModal(html, onClick) {
  modal.innerHTML = '<div class="box">' + html + '</div>'; modal.classList.remove('hide');
  modal.onclick = (e) => { const b = e.target.closest('[data-a]'); if (b && onClick) { Audio.tap(false); onClick(b.dataset.a, b); } };
}
function closeModal() { modal.classList.add('hide'); modal.innerHTML = ''; modal.onclick = null; }
function click(root, fn) { root.onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) { Audio.tap(false); fn(b.dataset.a, b, e); } }; }

// ---------------------------------------------------------------- boot
async function boot() {
  Profile.load();
  window.__heroStars = P().stars;
  Audio.init(P().settings);
  setLoad(10, 'Raising the stadium…');
  arena = new Arena($('#scene'), P().settings.quality);
  applyTheme(P().theme);
  arena.onThunder = () => Audio.thunder();
  arena.setMode(P().settings.camera);
  setLoad(40, 'Gathering the armies…');
  await showcase();
  setLoad(100, 'Ready');
  setTimeout(() => { $('#loading').style.opacity = 0; setTimeout(() => $('#loading').remove(), 600); }, 200);
  bindInput();
  const daily = Profile.daily();
  home();
  if (daily.length) setTimeout(() => openModal('<h2>Welcome back!</h2><div class="chest">🎁</div><p>Day ' + daily[0].streak + ' in a row</p><div class="unlock">+' + daily[0].gold + ' gold</div><p>Come back tomorrow for a bigger reward.</p><div class="btns"><button class="btn big" data-a="ok">Collect</button></div>', () => { Audio.chime(true); closeModal(); home(); }), 700);
  const s = Game.saved();
  if (s && !daily.length) setTimeout(() => offerResume(s), 600);
  document.addEventListener('pointerdown', () => { if (screen !== 'game') Audio.menuMusic(); Audio.startAmbience(); }, { once: true });
  setTimeout(checkUpdate, 2500);
  setTimeout(listenInvites, 4000);
  setTimeout(async () => { if (await Cloud.start()) { window.__heroStars = P().stars; toast('Progress restored from your Google account'); if (screen === 'home') home(); } }, 3000);
  Profile.on(() => { if (screen === 'home') renderTop(); });
  window.__bc = { get game() { return game; }, arena, Profile, Online, Cloud };
}
function setLoad(p, t) { const b = $('#loadBar'); if (b) b.style.width = p + '%'; if (t && $('#loadTxt')) $('#loadTxt').textContent = t; }

// The armies standing in formation behind the menus, while the camera slowly circles.
let showGame = null, orbit = null;
async function showcase(whiteRace, blackRace) {
  if (showGame) showGame.destroy();
  const others = RACES.filter((r) => !r.classic && r.id !== (whiteRace || P().race));
  showGame = new Game(arena, { mode: 'replay', you: 'w', heroes: { w: Object.assign({}, P().hero) }, whiteRace: whiteRace || P().race, blackRace: blackRace || others[Math.floor(Math.random() * others.length)].id }, null);
  await showGame.start();
  if (!orbit) orbit = arena.addUpdater((dt) => { if (screen !== 'game' && showGame) arena.camGoal.az += dt * 0.06; });
}
function endShowcase() { if (showGame) { showGame.destroy(); showGame = null; } }

// ---------------------------------------------------------------- input on the board
function bindInput() {
  const cv = $('#scene'), pts = new Map();
  let down = null, moved = false, pinch = 0;
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); down = { x: e.clientX, y: e.clientY }; moved = pts.size > 1; if (pts.size === 2) pinch = dist(); });
  cv.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 2) { const d = dist(); if (pinch) arena.zoom(pinch / d); pinch = d; moved = true; return; }
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) moved = true;
    if (moved) arena.orbit(dx, dy);
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (!moved && down && game && screen === 'game') { if (BattleState.active) skipBattle(arena); else game.tap(arena.pickSquare(e.clientX, e.clientY)); }
    if (!pts.size) { down = null; pinch = 0; }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); down = null; });
  cv.addEventListener('wheel', (e) => arena.zoom(e.deltaY > 0 ? 1.08 : 0.93), { passive: true });
  function dist() { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }
  // Android back button.
  try { const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App; if (App) App.addListener('backButton', () => { if (!modal.classList.contains('hide')) closeModal(); else if (screen === 'game') gameMenu(); else if (screen !== 'home') home(); else App.exitApp(); }); } catch (e) {}
}

// ---------------------------------------------------------------- home
function topbar() {
  const p = P(), need = Profile.xpFor(p.level);
  return '<div class="topbar"><div class="chip lvl">⚔ Lv ' + p.level + '<div class="xp"><i style="width:' + Math.round(p.xp / need * 100) + '%"></i></div></div>' +
    '<div class="chip gold">🪙 <b>' + p.gold.toLocaleString() + '</b></div><div class="spacer"></div>' +
    '<button class="iconbtn" data-a="chest">🎁' + (p.chests ? '<span class="badge">' + p.chests + '</span>' : '') + '</button>' +
    '<button class="iconbtn" data-a="settings">⚙</button></div>';
}
function renderTop() { const t = $('.topbar', ui); if (t) t.outerHTML = topbar(); }

function home() {
  screen = 'home'; hud.classList.add('hide'); closeModal();
  if (!showGame) showcase();
  arena.setMode('3d');
  const p = P();
  const qs = (p.quests && p.quests.list || []).map((q) => { const n = Profile.questProgress(q); return '<div class="quest' + (q.done ? ' done' : '') + '"><span style="flex:1">' + esc(q.text) + '</span><div class="pb"><i style="width:' + Math.round(n / q.goal * 100) + '%"></i></div><span>🪙' + q.gold + '</span></div>'; }).join('');
  const saved = Game.saved();
  ui.innerHTML = '<section class="screen home">' + topbar() +
    '<div class="title"><h1>BATTLE CHESS</h1><div class="sub">THE ARENA OF THE REALMS</div></div>' +
    '<div><div id="updSlot"></div><div class="quests"><h3>Daily quests</h3>' + qs + '</div><div class="menu">' +
    (saved ? '<button class="btn big" data-a="resume">Continue battle</button>' : '') +
    '<button class="btn big" data-a="play">⚔ Battle</button>' +
    '<button class="btn" data-a="campaign">🗺 Campaign<small>Chapter ' + Math.min(p.campaign + 1, CAMPAIGN.length) + ' of ' + CAMPAIGN.length + '</small></button>' +
    '<button class="btn blue" data-a="online">🌍 Online<small>Duels and ladder</small></button>' +
    '<button class="btn" data-a="shop">🛡 Armoury<small>Armies and arenas</small></button>' +
    '<button class="btn" data-a="puzzle">🧩 Daily puzzle<small>' + p.stats.puzzles + ' solved</small></button>' +
    '<button class="btn" data-a="awards">🏆 Achievements<small>' + p.achievements.length + ' of ' + ACHIEVEMENTS.length + '</small></button>' +
    '<button class="btn" data-a="learn">📜 Learn chess<small>Lessons</small></button>' +
    '<button class="btn" data-a="replays">🎬 Replays</button>' +
    '<button class="btn" data-a="summon">🔮 Summon heroes<small>💠' + p.shards.rare + ' 🔮' + p.shards.epic + ' 🌟' + p.shards.legendary + '</small></button>' +
    '<button class="btn" data-a="season">🎖 Season pass<small>Tier ' + Profile.seasonState().tier + ' of ' + TIERS + '</small></button>' +
    '</div><div class="ver" id="ver">' + (NATIVE ? 'Battle Chess beta ' + (window.APP_VERSION || 'dev') : 'Battle Chess web preview') + '</div></div></section>';
  click(ui, (a) => ({
    play: () => playSetup('ai'), resume: () => { const s = Game.saved(); if (s) startGame(s); }, campaign: campaignScreen, online: onlineScreen, shop: () => shopScreen('races'), puzzle: () => puzzleScreen(),
    awards: awardsScreen, season: seasonScreen, summon: summonScreen, learn: lessonsScreen, replays: replaysScreen, credits: creditsScreen, settings: settingsScreen, chest: openChest, upd: () => UPD.open(),
  }[a] || (() => {}))());
  if (UPD.url) showUpd();
}

function offerResume(s) {
  openModal('<h2>Battle in progress</h2><p>You left a game unfinished (' + esc(s.mode === 'campaign' ? 'campaign' : s.mode === 'local' ? 'pass and play' : 'against ' + LEVEL_NAMES[(s.level || 1) - 1]) + ', ' + (s.moves || []).length + ' moves).</p><div class="btns"><button class="btn" data-a="no">Abandon</button><button class="btn big" data-a="yes">Continue</button></div>',
    (a) => { closeModal(); if (a === 'yes') startGame(s); else { Game.clearSaved(); home(); } });
}

function openChest() {
  if (!P().chests) { toast('Win games and level up to earn war chests.'); return; }
  const r = Profile.openChest(); Audio.chime(true); Audio.roar(false); vibrate(60);
  openModal('<h2>War chest</h2><div class="chest">🎁</div><div class="unlock">+' + r.gold + ' gold</div>' + (r.theme ? '<div class="unlock">New arena: ' + esc(r.theme) + '!</div>' : '') + (r.hero ? '<div class="unlock">👑 LEGENDARY HERO: ' + esc(r.hero) + '!</div>' : '') + (r.shards ? '<div class="unlock">+' + esc(r.shards) + '</div>' : '') + '<div class="btns"><button class="btn big" data-a="ok">Great</button></div>', () => { closeModal(); home(); });
}

// ---------------------------------------------------------------- play setup
function playSetup(mode, extra) {
  screen = 'setup';
  const p = P();
  setup = setup || { level: 2, color: 'w', enemy: 'random', clock: 'none', mode: 'ai' };
  setup.mode = mode;
  const own = RACES.filter((r) => p.races.includes(r.id));
  const seg = (key, items, cur) => '<div class="seg">' + items.map((i) => '<button data-a="set" data-k="' + key + '" data-v="' + i.v + '" class="' + (String(cur) === String(i.v) ? 'on' : '') + '">' + esc(i.n) + '</button>').join('') + '</div>';
  const enemyChoices = [{ v: 'random', n: '🎲 Random' }].concat(RACES.map((r) => ({ v: r.id, n: r.name })));
  ui.innerHTML = '<section class="screen panel"><div class="head"><button class="iconbtn" data-a="back">←</button><h2>Battle</h2></div>' +
    '<div class="opt"><label>Opponent</label>' + seg('mode', [{ v: 'ai', n: '🤖 Computer' }, { v: 'realms', n: '⚡ Clash of Realms' }, { v: 'local', n: '👥 Friend on this phone' }], mode) + '</div>' +
    (mode === 'realms' ? '<p style="color:var(--dim);font-size:12px;margin:-4px 0 10px">Chess with one special power per army, usable once from move ' + POWER_FROM_MOVE + '. Not ranked. Your power: <b style="color:var(--gold)">' + esc(powerOf(p.race).name) + '</b> (' + esc(powerOf(p.race).desc) + ')</p>' : '') +
    (mode !== 'local' ? '<div class="opt"><label>Computer strength</label>' + seg('level', LEVEL_NAMES.map((n, i) => ({ v: i + 1, n })), setup.level) + '</div>' +
      '<div class="opt"><label>Your side</label>' + seg('color', [{ v: 'w', n: 'White (move first)' }, { v: 'b', n: 'Black' }, { v: 'r', n: 'Random' }], setup.color) + '</div>' : '') +
    '<div class="opt"><label>' + (mode !== 'local' ? 'Your army' : 'White army') + '</label>' + seg('race', own.map((r) => ({ v: r.id, n: r.name })), p.race) + '</div>' +
    '<div class="opt"><label>' + (mode !== 'local' ? 'Enemy army' : 'Black army') + '</label>' + seg('enemy', enemyChoices, setup.enemy) + '</div>' +
    '<div class="opt"><label>Arena</label>' + seg('theme', THEMES.filter((t) => p.themes.includes(t.id)).map((t) => ({ v: t.id, n: t.name })), p.theme) + '</div>' +
    '<div class="opt"><label>Clock</label>' + seg('clock', CLOCKS.map((c) => ({ v: c.id, n: c.name })), setup.clock) + '</div>' +
    '<div class="foot"><button class="btn big" data-a="go">To battle!</button></div></section>';
  click(ui, (a, b) => {
    if (a === 'back') return home();
    if (a === 'set') {
      const k = b.dataset.k, v = b.dataset.v;
      if (k === 'mode') return playSetup(v);
      if (k === 'race') { p.race = v; Profile.save(); showcase(v); }
      else if (k === 'theme') { p.theme = v; Profile.save(); applyTheme(v); }
      else setup[k] = k === 'level' ? +v : v;
      return playSetup(mode);
    }
    if (a === 'go') {
      const you = mode === 'local' ? 'both' : setup.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : setup.color;
      const pool = RACES.filter((r) => !r.classic);
      const enemy = setup.enemy === 'random' ? pool[Math.floor(Math.random() * pool.length)].id : setup.enemy;
      const mine = p.race;
      startGame({ mode, you, level: setup.level, whiteRace: you === 'b' ? enemy : mine, blackRace: you === 'b' ? mine : enemy, clock: CLOCKS.find((c) => c.id === setup.clock).v,
        names: mode === 'local' ? { w: 'White', b: 'Black' } : you === 'w' ? { w: p.name, b: LEVEL_NAMES[setup.level - 1] } : { w: LEVEL_NAMES[setup.level - 1], b: p.name } });
    }
  });
}

// ---------------------------------------------------------------- the game screen
async function startGame(o) {
  closeModal();
  endShowcase();
  if (game) game.destroy();
  screen = 'game';
  ui.innerHTML = '';
  hud.classList.remove('hide'); hud.innerHTML = '<div class="banner">Armies are taking the field…</div>';
  arena.setMode(P().settings.camera);
  if (o.theme || o.mode !== 'lesson') applyTheme(o.theme || P().theme);
  if (currentEnv && currentEnv.weather !== 'clear') setTimeout(() => toast({ rain: '🌧 Rain over the arena', storm: '⛈ A storm is brewing', snow: '❄ Snow is falling', fog: '🌫 Fog rolls in', cloudy: '☁ Grey skies today' }[currentEnv.weather]), 1500);
  if (!o.heroes && o.mode !== 'replay' && o.mode !== 'online') o.heroes = { [o.you === 'both' ? 'w' : o.you]: Object.assign({}, P().hero) };
  game = new Game(arena, o, gameUI);
  gameUI.renderHud(game);
  Audio.gameMusic();
  arena.roar(0.8); Audio.roar(true);
  await game.start();
  gameUI.renderHud(game);
}

const gameUI = {
  choosePromo(color) {
    return new Promise((res) => {
      openModal('<h2>Promote</h2><p>Choose what your pawn becomes.</p><div class="promo">' + ['q', 'r', 'b', 'n'].map((t) => '<button data-a="' + t + '">' + icon(color === 'w' ? t.toUpperCase() : t) + '</button>').join('') + '</div>', (a) => { closeModal(); res(a); });
    });
  },
  onlineSend(moves, clocks) { Online.sendMove(moves, clocks).catch(() => toast('Connection problem. Your move will retry.')); },
  onGame(ev, data, g) {
    if (g !== game) return;
    if (ev === 'clock') return this.renderClocks(g);
    if (ev === 'thinking') { const t = $('.think', hud); if (t) t.textContent = data ? (g.o.mode === 'online' ? '' : 'Thinking…') : ''; return; }
    if (ev === 'crowd') { toast(data === 'blunder' ? 'The crowd gasps!' : 'The crowd roars! A brilliant move!'); return; }
    if (ev === 'puzzle') { toast('Not that one. Look again!'); vibrate(80); return; }
    if (ev === 'hint') return;
    if (ev === 'power') { if (data === 'cancel') toast('Power cancelled.'); else if (data === 'none') toast('No valid targets for your power right now.'); else { toast('⚡ ' + (data.color === g.o.you ? 'You use ' : 'The enemy uses ') + data.name + '!', 3000); } return; }
    if (ev === 'battle') { const t = $('.think', hud); if (t) t.textContent = data && P().settings.battles === 'full' ? 'Tap the board to skip the battle' : ''; return; }
    if (ev === 'lesson') { if (data === 'done') return lessonDone(g); toast('Not quite. Try again!'); setTimeout(() => restartLesson(g), 900); return; }
    if (ev === 'move' && data.captured) vibrate(40);
    if (ev === 'end') return endScreen(g, data);
    this.renderHud(g);
  },
  renderHud(g) {
    const o = g.o, top = o.you === 'b' ? 'w' : 'b', bot = top === 'w' ? 'b' : 'w';
    const name = (c) => (o.names && o.names[c]) || (c === 'w' ? 'White' : 'Black');
    const mat = (c) => g.captures[c].reduce((s, x) => s + ({ p: 1, n: 3, b: 3, r: 5, q: 9 }[x.toLowerCase()] || 0), 0);
    const bar = (c) => {
      const adv = mat(c) - mat(c === 'w' ? 'b' : 'w');
      return '<div class="pbar' + (g.c.turn === c && !g.over ? ' active' : '') + '"><span class="dot ' + c + '"></span><div><div class="nm">' + esc(name(c)) + '</div><div class="rc">' + esc(raceById(g.raceOf(c)).name) + '</div></div>' +
        '<div class="caps">' + g.captures[c].map((x) => icon(x)).join('') + (adv > 0 ? '<span class="adv">+' + adv + '</span>' : '') + '</div>' + (g.clock ? '<div class="clock" id="clk-' + c + '"></div>' : '') + '</div>';
    };
    const sans = g.c.history();
    let mv = ''; for (let i = 0; i < sans.length; i += 2) mv += '<b>' + (i / 2 + 1) + '.</b>' + esc(sans[i]) + ' ' + esc(sans[i + 1] || '');
    let banner = '';
    if (o.mode === 'puzzle') banner = '<div class="banner">🧩 ' + (o.puzzle.daily ? 'Daily puzzle: ' : '') + (g.c.turn === 'w' ? 'White' : 'Black') + ' to move. Checkmate in ' + o.puzzle.n + '.</div>';
    if (o.mode === 'lesson') banner = '<div class="banner"><b>' + esc(o.lesson.title) + '</b><br>' + esc(o.lesson.text) + '</div>';
    if (o.mode === 'campaign') banner = '<div class="banner">Chapter ' + o.campaign + ': ' + esc(CAMPAIGN[o.campaign - 1].title) + '</div>';
    const replay = o.mode === 'replay';
    const buttons = replay ? '<button class="btn" data-a="rstart">⏮</button><button class="btn" data-a="rback">◀</button><button class="btn" data-a="rplay">' + (this.auto ? '⏸' : '▶ Play') + '</button><button class="btn" data-a="rfwd">▶</button><button class="btn" data-a="view">' + (arena.mode === 'top' ? '3D' : 'Top') + '</button><button class="btn" data-a="menu">☰</button>'
      : '<button class="btn" data-a="view">' + (arena.mode === 'top' ? '🎥 3D' : '🗺 Top') + '</button>' +
        (g.hints || o.mode === 'puzzle' ? '<button class="btn blue" data-a="hint">💡 ' + g.hints + '</button>' : '') +
        (o.mode === 'ai' || o.mode === 'local' ? '<button class="btn" data-a="undo">↶ Undo</button>' : '') +
        (o.mode === 'realms' ? (() => { const c = o.you, pw = g.power[c]; return '<button class="btn' + (g.canPower(c) ? ' big' : '') + '" data-a="power" style="grid-column:auto;font-size:13px;padding:9px 4px">⚡ ' + esc(pw.p.name) + (pw.used ? ' ✓' : g.plies < POWER_FROM_MOVE ? ' (move ' + POWER_FROM_MOVE + ')' : '') + '</button>'; })() : '') +
        '<button class="btn" data-a="menu">☰</button>';
    hud.innerHTML = bar(top) + '<div class="mid">' + banner + '<div class="think"></div></div><div><div class="moves">' + mv + '</div>' + bar(bot) + '<div class="bar">' + buttons + '</div></div>';
    const ml = $('.moves', hud); ml.scrollLeft = ml.scrollWidth;
    this.renderClocks(g);
    click(hud, (a) => {
      if (a === 'view') { const m = arena.mode === 'top' ? '3d' : 'top'; arena.setMode(m); P().settings.camera = m; Profile.save(); g.refreshIcons(); this.renderHud(g); }
      if (a === 'hint') { if (!g.hints) return toast('No hints left in this battle.'); g.hint().then((ok) => { if (ok) this.renderHud(g); }); }
      if (a === 'undo') { if (g.canUndo()) g.undo(); }
      if (a === 'power') {
        const pw = g.power[o.you];
        if (pw.used) return toast('Your power is spent for this battle.');
        if (g.plies < POWER_FROM_MOVE) return toast(pw.p.name + ' awakens at move ' + POWER_FROM_MOVE + '.');
        if (g.powerSel) { g.cancelPower(); return toast('Power cancelled.'); }
        const r = g.startPower(); if (r === null) return; if (r) toast('⚡ ' + pw.p.name + ': ' + pw.p.desc + ' Tap the glowing squares.', 4000); else toast('Wait for your turn.');
      }
      if (a === 'menu') gameMenu();
      if (a === 'rfwd') replayStep(1); if (a === 'rback') replayStep(-1); if (a === 'rstart') replayStep(-999);
      if (a === 'rplay') { this.auto = !this.auto; this.renderHud(g); if (this.auto) replayAuto(); }
    });
  },
  renderClocks(g) {
    if (!g.clock) return;
    for (const c of ['w', 'b']) {
      const el = $('#clk-' + c, hud); if (!el) continue;
      const ms = Math.max(0, g.clock[c]), s = Math.ceil(ms / 1000);
      el.textContent = ms < 10000 ? (ms / 1000).toFixed(1) : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      el.className = 'clock' + (g.clock.running === c ? ' run' : '') + (ms < 20000 ? ' low' : '');
    }
  },
};

function gameMenu() {
  const g = game; if (!g) return;
  const o = g.o, live = !g.over && o.mode !== 'replay' && o.mode !== 'lesson' && o.mode !== 'puzzle';
  openModal('<h2>Battle menu</h2><div class="list">' +
    '<button class="btn" data-a="close">Back to the battle</button>' +
    (live && o.mode !== 'online' ? '<button class="btn" data-a="save">Save and leave</button>' : '') +
    (live && o.mode === 'online' ? '<button class="btn" data-a="draw">Offer a draw</button>' : '') +
    (live ? '<button class="btn red" data-a="resign">Resign</button>' : '<button class="btn" data-a="leave">Leave</button>') +
    '<button class="btn" data-a="settings">Settings</button></div>', async (a) => {
    if (a === 'close') return closeModal();
    if (a === 'settings') { closeModal(); return settingsScreen(true); }
    if (a === 'save') { g.save(); leaveGame(); }
    if (a === 'leave') leaveGame();
    if (a === 'draw') { Online.offerDraw(o.you); closeModal(); toast('Draw offered.'); }
    if (a === 'resign') { closeModal(); if (o.mode === 'online') Online.finish(o.you === 'w' ? '0-1' : '1-0', 'resignation'); g.resign(o.mode === 'local' ? g.c.turn : o.you); }
  });
}
function leaveGame() {
  closeModal();
  if (game) { if (game.o.mode === 'online') { Online.stop(); room = null; } game.destroy(); game = null; }
  gameUI.auto = false;
  applyTheme(P().theme);
  Audio.menuMusic();
  showcase().then(() => {}); home();
}

// ---------------------------------------------------------------- results
function endScreen(g, d) {
  const st = d.st, r = d.result, o = g.o;
  if (d.puzzle) {
    const gold = Profile.solvedPuzzle(o.puzzle.id);
    setTimeout(() => openModal('<h2>Solved!</h2><p>Checkmate. Well spotted.</p>' + (gold ? '<div class="unlock">+' + gold + ' gold</div>' : '<p>(already solved before)</p>') + '<div class="btns"><button class="btn" data-a="home">Home</button><button class="btn big" data-a="next">Next puzzle</button></div>',
      (a) => { if (a === 'home') leaveGame(); else { closeModal(); nextPuzzle(); } }), 1600);
    return;
  }
  if (o.mode === 'replay') { toast('End of the replay'); return; }
  const why = { checkmate: 'by checkmate', resignation: 'by resignation', time: 'on time', stalemate: 'Stalemate', 'insufficient material': 'Not enough pieces to win', '50-move rule': '50-move rule', 'threefold repetition': 'Threefold repetition', agreement: 'by agreement', abandoned: 'Opponent left' }[st.reason] || st.reason;
  const title = o.you === 'both' ? (st.winner ? (st.winner === 'w' ? 'White' : 'Black') + ' wins!' : 'Draw') : r === 'win' ? 'Victory!' : r === 'loss' ? 'Defeat' : 'Draw';
  const s = d.summary;
  let body = '<h2>' + title + '</h2><p>' + esc(why) + '</p>';
  if (s) {
    body += s.lines.map(([n, gld]) => '<div class="loot"><span>' + esc(n) + '</span><b>' + (gld ? '+' + gld + ' 🪙' : '✓') + '</b></div>').join('');
    body += '<div class="loot"><span>Experience</span><b style="color:var(--blue)">+' + s.xp + ' XP</b></div>';
    s.levels.forEach((l) => { body += '<div class="unlock">Level ' + l + '! You earned a war chest 🎁</div>'; });
    s.unlocks.forEach((u) => { body += '<div class="unlock">New army unlocked: ' + esc(u) + '!</div>'; });
    s.achievements.forEach((a) => { body += '<div class="unlock">🏆 ' + esc(a.name) + ' (+' + a.gold + ')</div>'; });
  }
  if (o.mode === 'online' && g.ratingChange) body += '<div class="loot"><span>Rating</span><b>' + g.ratingChange.before + ' → ' + g.ratingChange.after + '</b></div>';
  const again = o.mode === 'campaign' ? (r === 'win' && o.campaign < CAMPAIGN.length ? 'Next chapter' : 'Try again') : o.mode === 'online' ? 'Find another' : 'Rematch';
  body += '<div class="btns"><button class="btn" data-a="home">Home</button><button class="btn" data-a="look">Look at the board</button><button class="btn big" data-a="again">' + again + '</button></div>';
  setTimeout(() => openModal(body, (a) => {
    if (a === 'home') return leaveGame();
    if (a === 'look') { closeModal(); gameUI.renderHud(g); return; }
    if (a === 'again') {
      if (o.mode === 'campaign') return campaignStart(r === 'win' ? Math.min(o.campaign + 1, CAMPAIGN.length) : o.campaign);
      if (o.mode === 'online') { leaveGame(); return onlineScreen(); }
      const n = Object.assign({}, o, { moves: null, clockLeft: null, fen: null });
      if (o.you !== 'both') { n.you = o.you === 'w' ? 'b' : 'w'; n.whiteRace = o.blackRace; n.blackRace = o.whiteRace; n.names = { w: o.names.b, b: o.names.w }; }
      startGame(n);
    }
  }), st.winner ? 2600 : 1400);
}

// ---------------------------------------------------------------- campaign
function campaignScreen() {
  screen = 'campaign';
  const p = P();
  ui.innerHTML = '<section class="screen panel"><div class="head"><button class="iconbtn" data-a="back">←</button><h2>Campaign</h2></div><p style="color:var(--dim);font-size:13px;margin:0 0 10px">Defeat each realm in the arena to win its army for your own.</p><div class="list">' +
    CAMPAIGN.map((c) => {
      const open = c.ch <= p.campaign + 1, done = c.ch <= p.campaign, r = raceById(c.race);
      return '<button class="item' + (open ? '' : ' locked') + (done ? ' got' : '') + '" data-a="ch" data-ch="' + c.ch + '"><div style="font-size:24px">' + (done ? '✅' : open ? '⚔' : '🔒') + '</div><div class="t"><b>' + c.ch + '. ' + esc(c.title) + '</b><span>' + esc(c.text) + '<br>Enemy: ' + esc(r.name) + ' · ' + LEVEL_NAMES[c.level - 1] + (done ? '' : ' · Reward: the ' + esc(r.name) + ' army') + '</span></div></button>';
    }).join('') + '</div></section>';
  click(ui, (a, b) => { if (a === 'back') return home(); const ch = +b.dataset.ch; if (ch > p.campaign + 1) return toast('Win the earlier chapters first.'); campaignStart(ch); });
}
function campaignStart(ch) {
  const c = CAMPAIGN[ch - 1], p = P();
  openModal('<h2>' + esc(c.title) + '</h2><p>' + esc(c.text) + '</p><p>Enemy: <b>' + esc(raceById(c.race).name) + '</b> at ' + LEVEL_NAMES[c.level - 1] + ' strength.</p><div class="btns"><button class="btn" data-a="no">Not yet</button><button class="btn big" data-a="go">Fight!</button></div>', (a) => {
    if (a === 'no') { closeModal(); return; }
    startGame({ mode: 'campaign', campaign: ch, you: 'w', level: c.level, whiteRace: p.race, blackRace: c.race, clock: null, names: { w: p.name, b: raceById(c.race).name } });
  });
}

// ---------------------------------------------------------------- armoury (shop)
function shopScreen(tab) {
  screen = 'shop';
  const p = P();
  const unlockText = (r) => r.unlock.type === 'gold' ? '🪙 ' + r.unlock.cost.toLocaleString() : r.unlock.type === 'campaign' ? 'Win chapter ' + r.unlock.chapter + ' or 🪙 ' + r.unlock.cost.toLocaleString() : r.unlock.type === 'achievement' ? '🏆 ' + (ACHIEVEMENTS.find((a) => a.id === r.unlock.id) || {}).name : '';
  let body;
  if (tab === 'races') {
    body = RACES.map((r) => {
      const own = p.races.includes(r.id), on = p.race === r.id, buy = !own && Profile.canBuyRace(r);
      return '<div class="card' + (on ? ' on' : '') + '"><div class="tier" style="color:' + TIER_COLORS[r.tier] + '">' + r.tier + '</div><h3>' + esc(r.name) + '</h3><p>' + esc(r.desc) + '</p>' +
        (own ? '' : '<div class="lock">' + unlockText(r) + '</div>') +
        '<div class="fin">⚡ ' + esc(finisherOf(r.id).name) + (p.finishers.includes(r.id) ? ' ✓' : own ? ' · ' + Math.min(p.raceWins[r.id] || 0, FINISHER_WINS) + '/' + FINISHER_WINS + ' wins' + ' <button class="mini" data-a="fbuy" data-id="' + r.id + '">🪙' + FINISHER_COST + '</button>' : '') + '</div>' +
        '<div class="row"><button class="btn" data-a="preview" data-id="' + r.id + '">👁</button>' +
        (own ? (on ? '<button class="btn green" disabled>Equipped</button>' : '<button class="btn green" data-a="equip" data-id="' + r.id + '">Equip</button>') : buy ? '<button class="btn" data-a="buy" data-id="' + r.id + '"' + (p.gold < r.unlock.cost ? ' disabled' : '') + '>Buy</button>' : '<button class="btn" disabled>🔒</button>') + '</div></div>';
    }).join('');
  } else if (tab === 'heroes') {
    body = HEROES.map((h) => {
      const own = p.heroes.includes(h.id), on = p.hero[h.slot] === h.id, prog = own ? null : Profile.heroProgress(h);
      let req = heroRequirement(h);
      if (h.unlock.type === 'achievement') { const a = ACHIEVEMENTS.find((x) => x.id === h.unlock.id); req = '🏆 ' + (a ? a.name : h.unlock.id); }
      const st = p.stars[h.id] || 0;
      return '<div class="card legend' + (on ? ' on' : '') + (own ? '' : ' locked') + '" style="--aura:' + h.aura + '"><div class="tier" style="color:' + RARITY_COLORS[h.rarity] + '">' + h.rarity + ' ' + (h.slot === 'k' ? 'King' : 'Queen') + '</div><h3>' + (own ? '👑 ' : '🔒 ') + esc(h.name) + '</h3>' + (own ? '<div class="stars">' + '★'.repeat(st) + '<span>' + '☆'.repeat(MAX_STARS - st) + '</span></div>' : '') + '<p>' + esc(h.title) + '<br><span class="sk">' + esc(passiveText(h, st)) + '</span><br><span class="sk">⚡ ' + esc(h.power.name) + ' (Clash of Realms' + (h.slot === 'q' ? ', when leading as king: no' : '') + ')</span></p>' +
        (own ? '' : '<div class="lock">' + esc(req) + (prog ? ' (' + prog[0] + '/' + prog[1] + ')' : '') + '</div>') +
        '<div class="row"><button class="btn" data-a="hpreview" data-id="' + h.id + '">👁</button>' +
        (own ? '<button class="btn green" data-a="hequip" data-id="' + h.id + '">' + (on ? 'Remove' : 'Lead my army') + '</button>' : h.unlock.type === 'gold' ? '<button class="btn" data-a="hbuy" data-id="' + h.id + '"' + (p.gold < h.unlock.cost ? ' disabled' : '') + '>Buy</button>' : '<button class="btn" disabled>🔒</button>') + '</div></div>';
    }).join('');
  } else {
    body = THEMES.map((t) => {
      const own = p.themes.includes(t.id), on = p.theme === t.id;
      return '<div class="card' + (on ? ' on' : '') + '"><div class="swatch" style="background:linear-gradient(180deg,' + t.sky[0] + ',' + t.sky[1] + ' 55%,' + t.ground + ' 56%,' + t.field + ')"></div><h3>' + esc(t.name) + '</h3><p>' + esc(t.desc) + '</p>' +
        '<div class="row"><button class="btn" data-a="tpreview" data-id="' + t.id + '">👁</button>' +
        (own ? (on ? '<button class="btn green" disabled>In use</button>' : '<button class="btn green" data-a="tequip" data-id="' + t.id + '">Use</button>') : '<button class="btn" data-a="tbuy" data-id="' + t.id + '"' + (p.gold < t.price ? ' disabled' : '') + '>🪙 ' + t.price.toLocaleString() + '</button>') + '</div></div>';
    }).join('');
  }
  ui.innerHTML = '<section class="screen panel">' + topbar() + '<div class="head" style="margin-top:8px"><button class="iconbtn" data-a="back">←</button><h2>Armoury</h2></div>' +
    '<div class="tabs"><button data-a="tab" data-t="races" class="' + (tab === 'races' ? 'on' : '') + '">Armies (' + p.races.length + '/' + RACES.length + ')</button><button data-a="tab" data-t="themes" class="' + (tab === 'themes' ? 'on' : '') + '">Arenas (' + p.themes.length + '/' + THEMES.length + ')</button><button data-a="tab" data-t="heroes" class="' + (tab === 'heroes' ? 'on' : '') + '">👑 Legends (' + p.heroes.length + '/' + HEROES.length + ')</button></div>' +
    '<div class="grid">' + body + '</div></section>';
  click(ui, async (a, b) => {
    const id = b.dataset.id;
    if (a === 'back') return home();
    if (a === 'tab') return shopScreen(b.dataset.t);
    if (a === 'chest') return openChest();
    if (a === 'settings') return settingsScreen();
    if (a === 'equip') { p.race = id; Profile.save(); showcase(id); toast(raceById(id).name + ' will march for you.'); return shopScreen(tab); }
    if (a === 'buy') {
      const r = raceById(id);
      openModal('<h2>' + esc(r.name) + '</h2><p>' + esc(r.desc) + '</p><p>Buy this army for <b>' + r.unlock.cost.toLocaleString() + ' gold</b>?</p><div class="btns"><button class="btn" data-a="no">Cancel</button><button class="btn big" data-a="yes">Buy</button></div>', (x) => {
        closeModal(); if (x !== 'yes') return;
        if (Profile.buyRace(id)) { Audio.chime(true); Audio.roar(true); arena.roar(1); p.race = id; Profile.save(); showcase(id); toast('The ' + r.name + ' join your banner!'); Profile.checkAchievements(null); Profile.save(); }
        shopScreen(tab);
      });
    }
    if (a === 'fbuy') {
      const f = finisherOf(id);
      if (p.gold < FINISHER_COST) return toast('You need ' + FINISHER_COST + ' gold, or win ' + FINISHER_WINS + ' battles with this army.');
      if (Profile.buyFinisher(id)) { Audio.chime(true); toast('Finishing move unlocked: ' + f.name + '!'); }
      return shopScreen(tab);
    }
    if (a === 'hequip') { Profile.equipHero(id); showcase(); return shopScreen(tab); }
    if (a === 'hbuy') { const h = heroById(id); if (Profile.buyHero(id)) { Audio.chime(true); Audio.roar(true); arena.roar(1); toast('👑 ' + h.name + ' joins your cause!'); Profile.equipHero(id); showcase(); } return shopScreen(tab); }
    if (a === 'hpreview') return previewHero(id, tab);
    if (a === 'preview') return previewRace(id, tab);
    if (a === 'tpreview') return previewTheme(id, tab);
    if (a === 'tequip') { p.theme = id; Profile.save(); applyTheme(id); return shopScreen(tab); }
    if (a === 'tbuy') { const t = THEMES.find((x) => x.id === id); if (Profile.buyTheme(id)) { Audio.chime(true); p.theme = id; Profile.save(); applyTheme(id); toast(t.name + ' unlocked!'); } return shopScreen(tab); }
  });
}
async function previewRace(id, tab) {
  const r = raceById(id);
  screen = 'preview';
  ui.innerHTML = '<section class="screen home"><div class="banner" style="margin:0 auto">Loading ' + esc(r.name) + '…</div><div class="foot"><button class="btn big" data-a="back">Back to the Armoury</button></div></section>';
  click(ui, () => { showcase(); shopScreen(tab); });
  await preloadRace(id);
  await showcase(id, id);
  arena.focus({ x: 0, y: 0.6, z: 2.5 }, 7.5, 1.05, 0);
  if (screen === 'preview') $('.banner', ui).innerHTML = '<b>' + esc(r.name) + '</b> (' + r.tier + ')<br>' + esc(r.desc);
}
async function previewHero(id, tab) {
  const h = heroById(id);
  screen = 'preview';
  ui.innerHTML = '<section class="screen home"><div class="banner" style="margin:0 auto">Summoning ' + esc(h.name) + '…</div><div class="foot"><button class="btn big" data-a="back">Back to the Armoury</button></div></section>';
  click(ui, () => { showcase(); shopScreen(tab); });
  if (showGame) showGame.destroy();
  showGame = new Game(arena, { mode: 'replay', you: 'w', heroes: { w: { [h.slot]: id } }, whiteRace: P().race, blackRace: P().race }, null);
  await showGame.start();
  const sq = h.slot === 'k' ? 60 : 59; const x = (sq & 7) - 3.5, z = (sq >> 3) - 3.5;
  arena.focus({ x, y: 0.9, z }, 4.2, 1.15, 0);
  if (screen === 'preview') $('.banner', ui).innerHTML = '<b>👑 ' + esc(h.name) + '</b><br>' + esc(h.title) + (P().heroes.includes(id) ? '' : '<br><small>' + esc(heroRequirement(h)) + '</small>');
}
function previewTheme(id, tab) {
  screen = 'preview';
  arena.setTheme(themeById(id), { time: 'day', weather: 'clear' });
  ui.innerHTML = '<section class="screen home"><div class="banner" style="margin:0 auto"><b>' + esc(themeById(id).name) + '</b><br>' + esc(themeById(id).desc) + '</div><div class="foot"><button class="btn big" data-a="back">Back to the Armoury</button></div></section>';
  click(ui, () => { applyTheme(P().theme); shopScreen(tab); });
}

// ---------------------------------------------------------------- puzzles and lessons
let puzzleIdx = 0;
async function puzzleScreen() {
  const d = await dailyPuzzle();
  if (!d) return toast('Puzzles are not available.');
  const p = P();
  if (p.puzzleDone.includes(d.id)) return nextPuzzle();
  startPuzzle(d);
}
async function nextPuzzle() {
  const book = await loadPuzzles(), p = P();
  for (let i = 0; i < book.length; i++) { const q = await puzzleAt(puzzleIdx++); if (!p.puzzleDone.includes(q.id)) return startPuzzle(q); }
  toast('You solved every puzzle! More are coming.'); leaveGame();
}
function startPuzzle(q) {
  const you = q.fen.split(' ')[1];
  startGame({ mode: 'puzzle', puzzle: q, fen: q.fen, you, whiteRace: you === 'w' ? P().race : 'goblins', blackRace: you === 'b' ? P().race : 'goblins', names: { w: you === 'w' ? P().name : 'Puzzle', b: you === 'b' ? P().name : 'Puzzle' } });
}
function lessonsScreen() {
  screen = 'lessons';
  const p = P(), done = p.lessons || [];
  ui.innerHTML = '<section class="screen panel"><div class="head"><button class="iconbtn" data-a="back">←</button><h2>Learn chess</h2></div><div class="list">' +
    LESSONS.map((l, i) => '<button class="item' + (done.includes(l.id) ? ' got' : '') + '" data-a="l" data-i="' + i + '"><div style="font-size:22px">' + (done.includes(l.id) ? '✅' : (i + 1)) + '</div><div class="t"><b>' + esc(l.title) + '</b><span>' + esc(l.text.split('. ')[0]) + '.</span></div><span>' + (done.includes(l.id) ? '' : '🪙 25') + '</span></button>').join('') + '</div></section>';
  click(ui, (a, b) => { if (a === 'back') return home(); startLesson(+b.dataset.i); });
}
function startLesson(i) {
  const l = LESSONS[i];
  startGame({ mode: 'lesson', lesson: Object.assign({ idx: i }, l), fen: l.fen, you: 'w', whiteRace: P().race, blackRace: 'goblins', names: { w: P().name, b: 'Targets' } });
}
function restartLesson(g) { if (game === g) startLesson(g.o.lesson.idx); }
function lessonDone(g) {
  const p = P(), l = g.o.lesson; p.lessons = p.lessons || [];
  let gold = 0; if (!p.lessons.includes(l.id)) { p.lessons.push(l.id); gold = 25; p.gold += gold; Profile.save(); }
  const nxt = l.idx + 1 < LESSONS.length;
  setTimeout(() => openModal('<h2>Well done!</h2><p>' + esc(l.title) + ' complete.</p>' + (gold ? '<div class="unlock">+25 gold</div>' : '') + '<div class="btns"><button class="btn" data-a="list">Lessons</button>' + (nxt ? '<button class="btn big" data-a="next">Next lesson</button>' : '<button class="btn big" data-a="play">Play a real battle</button>') + '</div>', (a) => {
    if (a === 'next') startLesson(l.idx + 1); else if (a === 'play') { leaveGame(); playSetup('ai'); } else { leaveGame(); lessonsScreen(); }
  }), 1500);
}

// ---------------------------------------------------------------- achievements, replays, settings, credits
function summonScreen() {
  screen = 'summon';
  const p = P(), sh = p.shards;
  const row = (kind, label, icon, odds) => '<div class="item"><div style="font-size:30px">' + icon + '</div><div class="t"><b>' + label + ' summon</b><span>' + odds + '</span></div><button class="btn' + (sh[kind] >= 10 ? ' big' : '') + '" data-a="sum" data-k="' + kind + '" style="grid-column:auto;padding:9px 12px;font-size:14px"' + (sh[kind] < 10 ? ' disabled' : '') + '>' + sh[kind] + '/10</button></div>';
  ui.innerHTML = '<section class="screen panel"><div class="head"><button class="iconbtn" data-a="back">←</button><h2>Summon altar</h2></div>' +
    '<p style="color:var(--dim);font-size:12.5px;margin:0 0 10px">Spend 10 shards to call a hero to your banner. A hero you already have gains an awakening star (up to 5): ★1 brighter aura, ★2 grand entrance, ★3 stronger skill, ★4 their own finishing move, ★5 mythic glow. Shards come from wins, quests, chests, achievements, the campaign and the season pass.</p>' +
    '<div class="list">' + row('rare', 'Rare', '💠', 'Rare 85% · Epic 14% · Legendary 1%') + row('epic', 'Epic', '🔮', 'Epic 80% · Legendary 20% · guaranteed Legendary within 30 (' + p.pity + '/30)') + row('legendary', 'Legendary', '🌟', 'Always a Legendary hero') + '</div>' +
    '<div class="foot"><button class="btn" data-a="heroes">👑 My heroes (' + p.heroes.length + '/' + HEROES.length + ')</button></div></section>';
  click(ui, (a, b) => {
    if (a === 'back') return home();
    if (a === 'heroes') return shopScreen('heroes');
    if (a === 'sum') {
      const r = Profile.summon(b.dataset.k); if (!r) return;
      const h = r.hero, col = RARITY_COLORS[h.rarity];
      Audio.chime(true); if (h.rarity === 'Legendary') { Audio.roar(true); Audio.applause(); arena.roar(1); vibrate([60, 40, 120]); } else Audio.roar(false);
      openModal('<div class="orb" style="--c:' + col + '"></div><h2 style="color:' + col + '">' + h.rarity + '!</h2><div class="unlock" style="color:' + col + '">' + (h.slot === 'k' ? 'King ' : 'Queen ') + esc(h.name) + '</div><p>' + esc(h.title) + '</p>' +
        (r.isNew ? '<p><b>New hero!</b></p>' : r.stars ? '<p><b>Awakened to ' + '★'.repeat(r.stars) + '</b></p>' : '<p>Fully awakened. +' + r.refund + ' ' + r.refundKind + ' shards back.</p>') +
        '<p class="sk">' + esc(passiveText(h, p.stars[h.id] || 0)) + '</p><div class="btns"><button class="btn" data-a="view">See hero</button><button class="btn big" data-a="ok">Continue</button></div>', (x) => { closeModal(); if (x === 'view') previewHero(h.id, 'heroes'); else summonScreen(); });
    }
  });
}
function seasonScreen() {
  screen = 'season';
  const st = Profile.seasonState(), sh = seasonHeroes(st.id);
  const inTier = st.tier >= TIERS ? XP_PER_TIER : st.xp - st.tier * XP_PER_TIER;
  let rows = '';
  for (let t = 1; t <= TIERS; t++) {
    const r = tierReward(t, st.id), got = st.tier >= t;
    rows += '<div class="item' + (got ? ' got' : '') + (r.kind === 'hero' ? ' legendrow' : '') + '"><div style="font-size:18px;width:34px;text-align:center">' + (got ? '✅' : t) + '</div><div class="t"><b>' + (r.kind === 'hero' ? '👑 ' : r.kind === 'chests' ? '🎁 ' : '🪙 ') + esc(r.label) + '</b></div></div>';
  }
  ui.innerHTML = '<section class="screen panel"><div class="head"><button class="iconbtn" data-a="back">←</button><h2>Season pass</h2></div>' +
    '<div class="item got"><div style="font-size:28px">🎖</div><div class="t"><b>' + esc(seasonName(st.id)) + '</b><span>Tier ' + st.tier + ' of ' + TIERS + ' · ' + daysLeft() + ' days left · free for everyone</span><div class="quest"><div class="pb" style="flex:1"><i style="width:' + Math.round(inTier / XP_PER_TIER * 100) + '%"></i></div><span>' + inTier + '/' + XP_PER_TIER + ' XP</span></div></div></div>' +
    '<p style="color:var(--dim);font-size:12px">Earn season XP from every battle (win 120, draw 80, loss 50), puzzles (30) and daily quests (60). This season’s champions: <b style="color:var(--gold)">' + esc(sh.q.name) + '</b> at tier 20 and <b style="color:var(--gold)">' + esc(sh.k.name) + '</b> at tier 30. A new season starts each month.</p>' +
    '<div class="list">' + rows + '</div></section>';
  click(ui, () => home());
}
function awardsScreen() {
  screen = 'awards';
  const p = P();
  ui.innerHTML = '<section class="screen panel"><div class="head"><button class="iconbtn" data-a="back">←</button><h2>Achievements</h2></div>' +
    '<p style="color:var(--dim);font-size:13px;margin:0 0 10px">Wins ' + p.stats.wins + ' · Losses ' + p.stats.losses + ' · Draws ' + p.stats.draws + ' · Captures ' + p.stats.captures + ' · Login streak ' + p.streak + '</p><div class="list">' +
    ACHIEVEMENTS.map((a) => { const got = p.achievements.includes(a.id); return '<div class="item' + (got ? ' got' : ' locked') + '"><div style="font-size:22px">' + (got ? '🏆' : '🔒') + '</div><div class="t"><b>' + esc(a.name) + '</b><span>' + esc(a.desc) + '</span></div><span>🪙' + a.gold + '</span></div>'; }).join('') + '</div></section>';
  click(ui, () => home());
}
function replaysScreen() {
  screen = 'replays';
  const h = P().history;
  ui.innerHTML = '<section class="screen panel"><div class="head"><button class="iconbtn" data-a="back">←</button><h2>Replays</h2></div><div class="list">' +
    (h.length ? h.map((g, i) => '<button class="item" data-a="r" data-i="' + i + '"><div style="font-size:22px">' + (g.result === 'win' ? '🏆' : g.result === 'loss' ? '💀' : '🤝') + '</div><div class="t"><b>' + esc(g.white) + ' vs ' + esc(g.black) + '</b><span>' + new Date(g.when).toLocaleString() + ' · ' + (g.moves || []).length + ' moves · ' + esc(g.mode) + '</span></div><span>▶</span></button>').join('') : '<p style="color:var(--dim)">Your finished battles appear here.</p>') + '</div></section>';
  click(ui, (a, b) => {
    if (a === 'back') return home();
    const g = h[+b.dataset.i];
    startGame({ mode: 'replay', you: 'w', whiteRace: g.wr || 'classic', blackRace: g.br || 'classic', fen: g.start || null, theme: g.theme, names: { w: g.white, b: g.black }, replay: g.moves || [] });
  });
}
async function replayStep(n) {
  const g = game; if (!g || g.o.mode !== 'replay' || g.busy) return;
  const all = g.o.replay;
  if (n > 0) { const u = all[g.uci.length]; if (!u) { gameUI.auto = false; gameUI.renderHud(g); return; } await g.play(u, { noNext: true }); gameUI.renderHud(g); }
  else {
    const steps = Math.min(-n, g.uci.length);
    for (let i = 0; i < steps; i++) { const m = g.c.undo(); g.uci.pop(); if (m && m.captured) g.captures[m.piece < 'a' ? 'w' : 'b'].pop(); }
    g.last = null; await g.sync(); gameUI.renderHud(g);
  }
}
async function replayAuto() { while (gameUI.auto && game && game.o.mode === 'replay') { await replayStep(1); await new Promise((r) => setTimeout(r, 700)); } }

function settingsScreen(fromGame) {
  const p = P(), s = p.settings;
  const seg = (k, items) => '<div class="seg">' + items.map(([v, n]) => '<button data-a="set" data-k="' + k + '" data-v="' + v + '" class="' + (String(s[k]) === String(v) ? 'on' : '') + '">' + n + '</button>').join('') + '</div>';
  const acc = Cloud.account();
  const html = '<h2>Settings</h2>' +
    '<div class="opt"><label>Google account and cloud save</label>' + (acc
      ? '<div class="acct"><b>' + esc(acc.name) + '</b><span>' + esc(acc.email) + '</span><small>Your progress is saved online. Sign in with this account on another phone to carry on there.</small></div><div class="seg"><button data-a="gsave">Save now</button><button data-a="gout">Sign out</button></div>'
      : '<div class="acct"><small>Sign in to keep your armies, heroes and gold safe and to play on more than one phone. Your ladder rating, friends and clan come with you.</small></div><div class="seg"><button data-a="gin" class="on">Sign in with Google</button></div>') + '</div>' +
    '<div class="opt"><label>Your name</label><input type="text" id="nm" maxlength="16" value="' + esc(p.name) + '"></div>' +
    '<div class="opt"><label>Music</label><input type="range" min="0" max="1" step="0.05" value="' + s.music + '" data-k="music"></div>' +
    '<div class="opt"><label>Battle sounds</label><input type="range" min="0" max="1" step="0.05" value="' + s.sfx + '" data-k="sfx"></div>' +
    '<div class="opt"><label>Crowd</label><input type="range" min="0" max="1" step="0.05" value="' + s.crowd + '" data-k="crowd"></div>' +
    '<div class="opt"><label>Capture battles</label>' + seg('battles', [['full', 'Full cinematic'], ['quick', 'Quick'], ['off', 'Off']]) + '</div>' +
    '<div class="opt"><label>Blood in battles</label>' + seg('gore', [['true', 'On'], ['false', 'Off']]) + '</div>' +
    '<div class="opt"><label>Vibration</label>' + seg('vibrate', [['true', 'On'], ['false', 'Off']]) + '</div>' +
    '<div class="opt"><label>Piece icons above the armies</label>' + seg('icons', [['top', 'Top view only'], ['always', 'Always'], ['off', 'Off']]) + '</div>' +
    '<div class="opt"><label>Announcer voice</label>' + seg('commentator', [['true', 'On'], ['false', 'Off']]) + '</div>' +
    '<div class="opt"><label>Time of day</label>' + seg('time', [['real', 'Follow my clock'], ['day', 'Day'], ['dusk', 'Sunset'], ['night', 'Night']]) + '</div>' +
    '<div class="opt"><label>Weather</label>' + seg('weather', [['random', 'Changes each battle'], ['clear', 'Always clear']]) + '</div>' +
    '<div class="opt"><label>Graphics (restart to apply)</label>' + seg('quality', [['low', 'Fast'], ['medium', 'Balanced'], ['high', 'Beautiful']]) + '</div>' +
    '<div class="btns"><button class="btn" data-a="credits">Credits</button><button class="btn big" data-a="done">Done</button></div>';
  openModal(html, (a, b) => {
    if (a === 'set') { s[b.dataset.k] = b.dataset.v === 'true' ? true : b.dataset.v === 'false' ? false : b.dataset.v; Audio.settings.commentator = s.commentator; Profile.save(); if ((b.dataset.k === 'time' || b.dataset.k === 'weather') && !game) applyTheme(p.theme); if (b.dataset.k === 'icons' && game) game.refreshIcons(); if (b.dataset.k === 'icons' && showGame) showGame.refreshIcons(); return settingsScreen(fromGame); }
    if (a === 'gin') { b.textContent = 'Signing in…'; Cloud.signIn().then((r) => { if (r.ok) { window.__heroStars = P().stars; if (!P().name || P().name === 'Challenger') { const a2 = Cloud.account(); if (a2) { P().name = a2.name.split(' ')[0].slice(0, 16); Profile.save(); } } toast(r.restored ? 'Signed in. Your saved progress is back.' : 'Signed in. Your progress is now saved online.', 3500); } else toast(r.msg, 4000); settingsScreen(fromGame); }); return; }
    if (a === 'gsave') { Cloud.push().then(() => toast('Saved to the cloud')); return; }
    if (a === 'gout') { Cloud.signOut().then(() => { toast('Signed out. Your progress stays on this phone.'); settingsScreen(fromGame); }); return; }
    if (a === 'credits') { closeModal(); return creditsScreen(); }
    if (a === 'done') { const n = $('#nm').value.trim(); if (n) p.name = n.slice(0, 16); Profile.save(); closeModal(); if (!fromGame) home(); }
  });
  modal.querySelectorAll('input[type=range]').forEach((r) => r.addEventListener('input', () => { s[r.dataset.k] = +r.value; Audio.setVolume(r.dataset.k, +r.value); Profile.save(); }));
}
async function creditsScreen() {
  screen = 'credits';
  const t = await fetch('CREDITS.txt').then((r) => r.text()).catch(() => 'Credits are missing.');
  ui.innerHTML = '<section class="screen panel"><div class="head"><button class="iconbtn" data-a="back">←</button><h2>Credits</h2></div><pre class="credits">' + esc(t) + '</pre></section>';
  click(ui, () => home());
}

// ---------------------------------------------------------------- online
async function onlineScreen() {
  screen = 'online';
  const p = P();
  ui.innerHTML = '<section class="screen panel"><div class="head"><button class="iconbtn" data-a="back">←</button><h2>Online arena</h2></div><div class="banner" id="onl">Connecting to the arena…</div></section>';
  click(ui, () => home());
  const ok = await Online.init();
  if (screen !== 'online') return;
  if (!ok) { $('#onl').textContent = 'Could not reach the online arena. Check your internet connection and try again.'; return; }
  let me;
  try { me = await Online.me(p); } catch (e) { $('#onl').textContent = 'The online arena is not open yet (' + (e.code || e.message) + ').'; return; }
  p.rating = me.rating; Profile.save();
  const clk = setup && setup.onlineClock || '10';
  ui.innerHTML = '<section class="screen panel"><div class="head"><button class="iconbtn" data-a="back">←</button><h2>Online arena</h2></div>' +
    '<div class="item got"><div style="font-size:26px">🛡</div><div class="t"><b>' + esc(p.name) + ' · ' + tierOf(me.rating) + '</b><span>Rating ' + me.rating + ' · ' + (me.wins || 0) + ' wins · ' + (me.losses || 0) + ' losses</span></div></div>' +
    '<div class="opt" style="margin-top:10px"><label>Clock</label><div class="seg">' + CLOCKS.filter((c) => c.v).map((c) => '<button data-a="clk" data-v="' + c.id + '" class="' + (clk === c.id ? 'on' : '') + '">' + c.name + '</button>').join('') + '</div></div>' +
    '<div class="menu"><button class="btn big" data-a="quick">⚔ Quick match (ranked)</button><button class="btn" data-a="create">Create a room<small>Play a friend</small></button><button class="btn" data-a="join">Join with a code</button>' +
    '<button class="btn" data-a="lb">🏅 Ladder</button><button class="btn" data-a="tour">🏆 Weekly tournament</button>' +
    '<button class="btn" data-a="friends">👥 Friends</button><button class="btn" data-a="clan">🛡 Clan' + (me.clanTag ? ' [' + esc(me.clanTag) + ']' : '') + '</button></div>' +
    '<p style="color:var(--dim);font-size:12px;margin-top:12px">Ranked games change your rating. Each week, wins score 3 points and draws 1 in the tournament. Your current army marches with you.</p></section>';
  click(ui, async (a, b) => {
    if (a === 'back') return home();
    if (a === 'clk') { setup = setup || {}; setup.onlineClock = b.dataset.v; return onlineScreen(); }
    const clock = CLOCKS.find((c) => c.id === clk).v;
    if (a === 'quick') { waiting('Looking for an opponent…'); try { const r = await Online.quickMatch(p, me.rating, clock); awaitRoom(r, me); } catch (e) { closeModal(); toast('Matchmaking failed: ' + (e.code || e.message)); } }
    if (a === 'create') { try { const r = await Online.create(p, me.rating, clock, true); waiting('Share this code with your friend:<div class="code">' + r.code + '</div>'); awaitRoom(r, me); } catch (e) { toast('Could not create a room: ' + (e.code || e.message)); } }
    if (a === 'join') {
      openModal('<h2>Join a room</h2><input type="text" id="code" maxlength="5" placeholder="CODE" style="text-transform:uppercase;text-align:center;font-size:24px"><div class="btns"><button class="btn" data-a="no">Cancel</button><button class="btn big" data-a="go">Join</button></div>', async (x) => {
        if (x === 'no') return closeModal();
        const code = $('#code').value; try { const r = await Online.join(code, p, me.rating); closeModal(); awaitRoom(r, me); } catch (e) { toast(e.message); }
      });
    }
    if (a === 'lb' || a === 'tour') ladder(a === 'tour');
    if (a === 'friends') friendsScreen(me);
    if (a === 'clan') clanScreen(me);
  });
}
function waiting(html) {
  openModal('<h2>Online duel</h2><p>' + html + '</p><p>⏳</p><div class="btns"><button class="btn" data-a="cancel">Cancel</button></div>', async () => { await Online.cancel(); closeModal(); });
}
function awaitRoom(r, me) {
  Online.watch(r.code, (d) => {
    if (!d) return;
    if (!room && d.status === 'playing' && d.guest) {
      room = r.code;
      const hostColor = d.hostWhite ? 'w' : 'b', you = r.host ? hostColor : (hostColor === 'w' ? 'b' : 'w');
      const seatOf = (c) => (c === hostColor ? d.host : d.guest);
      const opp = seatOf(you === 'w' ? 'b' : 'w');
      startGame({ mode: 'online', you, heroes: { w: seatOf('w').hero || null, b: seatOf('b').hero || null }, whiteRace: seatOf('w').race, blackRace: seatOf('b').race, clock: d.clock, names: { w: seatOf('w').name, b: seatOf('b').name }, opp }).then(() => toast('You play ' + (you === 'w' ? 'White' : 'Black') + ' against ' + opp.name));
      return;
    }
    if (room && game && game.o.mode === 'online') onRoom(d);
  });
}
async function onRoom(d) {
  const g = game;
  if (d.drawOffer && d.drawOffer !== g.o.you && !g.over && !g.drawAsked) {
    g.drawAsked = true;
    openModal('<h2>Draw offered</h2><p>Your opponent offers a draw.</p><div class="btns"><button class="btn" data-a="no">Decline</button><button class="btn big" data-a="yes">Accept</button></div>', (a) => {
      closeModal(); g.drawAsked = false; Online.clearDraw();
      if (a === 'yes') { Online.finish('1/2-1/2', 'agreement'); g.agreeDraw(); }
    });
  }
  // New moves from the opponent.
  while (d.moves.length > g.uci.length && !g.over) {
    if (g.busy) { await new Promise((r) => setTimeout(r, 200)); continue; }
    const u = d.moves[g.uci.length];
    await g.play(u);
    if (d.clocks && g.clock) { g.clock.w = d.clocks.w; g.clock.b = d.clocks.b; }
  }
  if (d.status === 'over' && !g.over) {
    const res = d.result, winner = res === '1-0' ? 'w' : res === '0-1' ? 'b' : null;
    g.end({ over: true, winner, result: res, reason: d.reason || 'resignation' });
  }
}
// Called by end of every online game: record rating and close the room.
const _end = Game.prototype.end;
Game.prototype.end = function (st) {
  const wasOver = this.over;
  if (!wasOver && this.o.mode === 'online') {
    const score = st.winner ? (st.winner === this.o.you ? 1 : 0) : 0.5;
    if (['resignation', 'time'].includes(st.reason) || st.reason === 'agreement') Online.finish(st.result, st.reason);
    else Online.finish(st.result, st.reason);
    Online.record(score, (this.o.opp && this.o.opp.rating) || 1200, P().name).then((r) => { this.ratingChange = r; P().rating = r.after; Profile.save(); }).catch(() => {});
  }
  return _end.call(this, st);
};
async function friendsScreen(me) {
  const p = P();
  openModal('<h2>Friends</h2><p>Loading…</p>', () => closeModal());
  try {
    const [code, list] = await Promise.all([Online.friendCode(), Online.friends()]);
    openModal('<h2>Friends</h2><p>Your friend code</p><div class="code">' + code + '</div><p>Share it so friends can add you.</p>' +
      '<div class="opt"><input type="text" id="fcode" maxlength="6" placeholder="Friend code" style="text-transform:uppercase;text-align:center"></div><div class="btns"><button class="btn" data-a="add">Add friend</button></div>' +
      '<table class="lb">' + (list.length ? list.map((f) => '<tr><td>' + (f.online ? '🟢' : '⚪') + '</td><td>' + esc(f.name) + (f.clanTag ? ' [' + esc(f.clanTag) + ']' : '') + '</td><td>' + (f.rating || 1200) + '</td><td><button class="mini" data-a="ch" data-id="' + f.id + '">⚔ Challenge</button></td></tr>').join('') : '<tr><td>No friends yet.</td></tr>') + '</table>' +
      '<div class="btns"><button class="btn big" data-a="close">Close</button></div>', async (a, b) => {
      if (a === 'close') return closeModal();
      if (a === 'add') { try { const n = await Online.addFriend($('#fcode').value); toast(n + ' added as a friend!'); friendsScreen(me); } catch (e) { toast(e.message); } }
      if (a === 'ch') {
        try { const r = await Online.create(p, me.rating, CLOCKS.find((c) => c.id === ((setup && setup.onlineClock) || '10')).v, true); await Online.invite(b.dataset.id, r.code, p.name); waiting('Challenge sent! Waiting for your friend… Room code:<div class="code">' + r.code + '</div>'); awaitRoom(r, me); } catch (e) { toast('Could not send the challenge: ' + (e.code || e.message)); }
      }
    });
  } catch (e) { openModal('<h2>Friends</h2><p>Could not load: ' + esc(e.code || e.message) + '</p><div class="btns"><button class="btn" data-a="ok">Close</button></div>', () => closeModal()); }
}
async function clanScreen(me) {
  const p = P();
  openModal('<h2>Clan</h2><p>Loading…</p>', () => closeModal());
  try {
    const clan = await Online.myClan();
    if (clan) {
      const rows = Object.entries(clan.names || {}).map(([id, n]) => '<tr class="' + (id === Online.uid ? 'me' : '') + '"><td>' + (id === clan.owner ? '👑' : '🛡') + '</td><td>' + esc(n) + '</td></tr>').join('');
      openModal('<h2>[' + esc(clan.tag) + '] ' + esc(clan.name) + '</h2><p>' + (clan.members || []).length + '/30 members. Every online win by a member scores 3 points for the clan in this week’s clan war.</p><table class="lb">' + rows + '</table><div class="btns"><button class="btn red" data-a="leave">Leave clan</button><button class="btn" data-a="war">⚔ Clan war</button><button class="btn big" data-a="close">Close</button></div>', async (a) => {
        if (a === 'close') return closeModal();
        if (a === 'war') return clanWar();
        if (a === 'leave') { await Online.leaveClan(clan.tag); toast('You left the clan.'); closeModal(); onlineScreen(); }
      });
    } else {
      const list = await Online.searchClans();
      openModal('<h2>Join a clan</h2><p>Fight together in the weekly clan war.</p><table class="lb">' + (list.length ? list.map((c) => '<tr><td>[' + esc(c.tag) + ']</td><td>' + esc(c.name) + '</td><td>' + (c.members || []).length + '/30</td><td><button class="mini" data-a="join" data-id="' + esc(c.tag) + '">Join</button></td></tr>').join('') : '<tr><td>No clans yet. Found the first!</td></tr>') + '</table>' +
        '<h3 style="margin-top:12px;color:var(--gold)">Found a clan</h3><div class="opt"><input type="text" id="cname" maxlength="24" placeholder="Clan name"></div><div class="opt"><input type="text" id="ctag" maxlength="4" placeholder="Tag (2-4 letters)" style="text-transform:uppercase"></div>' +
        '<div class="btns"><button class="btn" data-a="close">Close</button><button class="btn" data-a="war">⚔ Clan war</button><button class="btn big" data-a="create">Found clan</button></div>', async (a, b) => {
        if (a === 'close') return closeModal();
        if (a === 'war') return clanWar();
        try {
          if (a === 'join') { await Online.joinClan(b.dataset.id, p.name); toast('Welcome to [' + b.dataset.id + ']!'); }
          if (a === 'create') { const t = await Online.createClan($('#cname').value, $('#ctag').value, p.name); toast('Clan [' + t + '] founded!'); }
          closeModal(); onlineScreen();
        } catch (e) { toast(e.message); }
      });
    }
  } catch (e) { openModal('<h2>Clan</h2><p>Could not load: ' + esc(e.code || e.message) + '</p><div class="btns"><button class="btn" data-a="ok">Close</button></div>', () => closeModal()); }
}
async function clanWar() {
  try {
    const rows = await Online.clanWar(30);
    openModal('<h2>Clan war ' + weekId() + '</h2><table class="lb">' + (rows.length ? rows.map((r, i) => '<tr><td>' + (i + 1) + '</td><td>[' + esc(r.tag || r.id) + ']</td><td>' + r.pts + ' pts</td></tr>').join('') : '<tr><td>No clan has scored yet this week.</td></tr>') + '</table><div class="btns"><button class="btn big" data-a="ok">Close</button></div>', () => closeModal());
  } catch (e) { toast('Could not load the clan war: ' + (e.code || e.message)); }
}
// Challenges from friends pop up anywhere outside a battle.
async function listenInvites() {
  if (!(await Online.init())) return;
  try { await Online.me(P()); } catch (e) { return; }
  Online.ping(); setInterval(() => Online.ping(), 120000);
  Online.watchInvites((d, done) => {
    if (screen === 'game') { done(); return; }
    openModal('<h2>⚔ Challenge!</h2><p><b>' + esc(d.fromName) + '</b> challenges you to a duel.</p><div class="btns"><button class="btn" data-a="no">Decline</button><button class="btn big" data-a="yes">Fight!</button></div>', async (a) => {
      done(); closeModal(); if (a !== 'yes') return;
      try { const me = await Online.me(P()); const r = await Online.join(d.code, P(), me.rating); awaitRoom(r, me); } catch (e) { toast(e.message); }
    });
  });
}
async function ladder(tour) {
  openModal('<h2>' + (tour ? 'Weekly tournament' : 'Ladder') + '</h2><p>Loading…</p>', () => closeModal());
  try {
    const rows = tour ? await Online.tournament(50) : await Online.leaderboard(50);
    openModal('<h2>' + (tour ? 'Tournament ' + weekId() : 'Ladder') + '</h2><table class="lb">' + (rows.length ? rows.map((r, i) => '<tr class="' + (r.id === Online.uid ? 'me' : '') + '"><td>' + (i + 1) + '</td><td>' + esc(r.name) + '</td><td>' + (tour ? r.pts + ' pts' : r.rating + ' · ' + tierOf(r.rating)) + '</td></tr>').join('') : '<tr><td>No one has fought yet. Be the first!</td></tr>') + '</table><div class="btns"><button class="btn big" data-a="ok">Close</button></div>', () => closeModal());
  } catch (e) { openModal('<h2>Ladder</h2><p>Could not load: ' + esc(e.code || e.message) + '</p><div class="btns"><button class="btn" data-a="ok">Close</button></div>', () => closeModal()); }
}

// ---------------------------------------------------------------- in-app updates
// A new beta on GitHub: the phone gets a notification, the game downloads it quietly, then one tap opens Android's installer.
const AU = () => window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AppUpdater;
const UPD = { url: '', n: 0, ready: false,
  async check() {
    if (!NATIVE || !window.UPDATE_REPO) return;
    try {
      const r = await fetch('https://api.github.com/repos/' + window.UPDATE_REPO + '/releases?per_page=10', { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) return; const list = await r.json(); let best = null;
      for (const rel of list) { const n = parseInt(String(rel.tag_name || '').replace(/\D+/g, ''), 10); const apk = (rel.assets || []).find((x) => /\.apk$/i.test(x.name)); if (n && apk && (!best || n > best.n)) best = { n, url: apk.browser_download_url }; }
      if (!best || best.n <= (window.APP_VERSION | 0)) return;
      const isNew = best.n !== this.n;
      this.url = best.url; this.n = best.n;
      if (screen === 'home') showUpd();
      if (isNew) {
        const au = AU();
        if (au && +localStorage.getItem('bc-upd-notified') !== best.n) { localStorage.setItem('bc-upd-notified', best.n); au.notifyUpdate({ beta: best.n }).catch(() => {}); }
        this.prefetch();
        if (this.auto) { this.auto = false; this.open(); } else this.popup();
      }
    } catch (e) {}
  },
  // Downloads the new version in the background so installing is instant.
  async prefetch() {
    const au = AU(); if (!au || this.busy || this.ready) return;
    this.busy = true;
    try {
      const sub = await au.addListener('progress', (p) => { this.pct = p.percent; const b = $('#btnUpd'); if (b && !this.ready) b.textContent = p.percent >= 0 ? p.percent + '%' : '…'; });
      try { await au.download({ url: this.url, install: false }); this.ready = true; } finally { sub.remove(); }
      if (screen === 'home') showUpd();
      if (this.wantNow) { this.wantNow = false; this.open(); }
    } catch (e) { /* try again when the player taps Update */ } finally { this.busy = false; }
  },
  popup() {
    if (screen === 'game' || !modal.classList.contains('hide')) return;
    openModal('<h2>New version!</h2><div class="chest">⬇️</div><p>Battle Chess beta ' + this.n + ' is ready (you have beta ' + (window.APP_VERSION || '?') + '). Your progress is kept.</p><div class="btns"><button class="btn" data-a="later">Later</button><button class="btn big" data-a="go">Update now</button></div>',
      (a) => { closeModal(); if (a === 'go') this.open(); });
  },
  async open() {
    if (!this.url) return;
    const au = AU();
    if (!au) { window.open(this.url, '_blank'); return; }
    try {
      const ok = await au.canInstall();
      if (!ok.allowed) { this.wantInstall = true; toast('Turn on "Allow from this source" for Battle Chess, then come back', 6000); await au.openInstallSettings(); return; }
      if (this.ready) { await au.install(); return; }
      if (this.busy) { this.wantNow = true; toast('Downloading the update… it will open when ready.', 3500); return; }
      this.busy = true;
      const b = $('#btnUpd');
      const sub = await au.addListener('progress', (p) => { const x = $('#btnUpd'); if (x) x.textContent = p.percent >= 0 ? p.percent + '%' : '…'; });
      try { await au.download({ url: this.url, install: true }); this.ready = true; toast('Tap Install (or Update) on the next screen. Your progress is kept.', 5000); }
      finally { sub.remove(); this.busy = false; if (b) b.textContent = 'Install'; }
    } catch (e) { this.busy = false; toast('Download did not finish. Check your internet and try again.'); }
  },
};
function showUpd() { const s = $('#updSlot'); if (s) s.innerHTML = '<div class="upd"><span style="flex:1">⬇️ Beta ' + UPD.n + ' is ready (you have beta ' + (window.APP_VERSION || '?') + ').' + (UPD.ready ? ' Downloaded.' : '') + '</span><button class="btn green" id="btnUpd" data-a="upd">' + (UPD.ready ? 'Install' : 'Update') + '</button></div>'; }
async function launchedForUpdate() { const au = AU(); if (!au) return false; try { return (await au.launchedForUpdate()).value; } catch (e) { return false; } }
async function checkUpdate() {
  const au = AU(); if (au) au.askNotify().catch(() => {});
  if (await launchedForUpdate()) UPD.auto = true;
  UPD.check(); setInterval(() => { if (screen !== 'game') UPD.check(); }, 20 * 60 * 1000);
}
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) return;
  if (await launchedForUpdate()) { if (UPD.url) UPD.open(); else { UPD.auto = true; UPD.check(); } return; }
  if (UPD.wantInstall) { const au = AU(); try { if (au && (await au.canInstall()).allowed) { UPD.wantInstall = false; UPD.open(); } } catch (e) {} return; }
  if (screen !== 'game') UPD.check();
});

boot().catch((e) => { console.error(e); setLoad(100, 'Something went wrong: ' + e.message); });
