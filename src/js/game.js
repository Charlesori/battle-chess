// One game on the board: rules, the 3D pieces, input, the computer player, clocks, hints, crowd reactions,
// and every mode (computer, pass and play, campaign, online, puzzle, lesson, replay).
import * as THREE from 'three';
import { Piece3D, preloadRace, preloadHeroes } from './pieces3d.js';
import { battle, moveTo, travel, celebrate, clearScars, BattleState, finisher } from './battle.js';
import { heroPower, powerOf, targets as powerTargets, apply as powerApply, aiChoose, POWER_FROM_MOVE } from './abilities.js';
import { finisherOf } from './finishers.js';
import { raceById } from './races.js';
import { heroById } from './heroes.js';
import { sqToXZ } from './arena.js';
import { Audio } from './audio.js';
import { Profile } from './progress.js';

const Chess = window.Chess;
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const SAVE_KEY = 'bc-save-v1';

// Squares a piece on sq attacks (for spotting forks).
function attacksFrom(b, sq) {
  const pc = b[sq]; if (!pc) return [];
  const t = pc.toLowerCase(), white = pc < 'a', out = [], f0 = sq & 7, r0 = sq >> 3;
  const add = (f, r) => { if (f >= 0 && f < 8 && r >= 0 && r < 8) { out.push(r * 8 + f); return !b[r * 8 + f]; } return false; };
  const ray = (df, dr) => { let f = f0 + df, r = r0 + dr; while (add(f, r)) { f += df; r += dr; } };
  if (t === 'n') [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].forEach(([a, c]) => add(f0 + a, r0 + c));
  if (t === 'k') for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) if (a || c) add(f0 + a, r0 + c);
  if (t === 'p') { const d = white ? -1 : 1; add(f0 - 1, r0 + d); add(f0 + 1, r0 + d); }
  if (t === 'b' || t === 'q') [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, c]) => ray(a, c));
  if (t === 'r' || t === 'q') [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, c]) => ray(a, c));
  return out;
}

let worker = null, reqId = 0;
const pending = new Map();
function ai(fen, history, opts) {
  if (!worker) {
    worker = new Worker('ai-worker.js');
    worker.onmessage = (e) => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); p(e.data); } };
  }
  const id = ++reqId;
  return new Promise((res) => { pending.set(id, res); worker.postMessage({ id, fen, history, opts }); });
}

export class Game {
  // o: { mode, you ('w'|'b'|'both'), level, whiteRace, blackRace, clock: {base, inc} (seconds), fen, moves, names, campaign, puzzle, lesson, online }
  constructor(arena, o, ui) {
    this.arena = arena; this.o = o; this.ui = ui;
    this.c = new Chess(o.fen || Chess.START);
    this.startFen = this.c.fen();
    this.pieces = new Map();
    this.sel = -1; this.busy = false; this.over = false;
    this.hints = o.mode === 'ai' || o.mode === 'campaign' || o.mode === 'realms' ? 3 : o.mode === 'puzzle' ? 1 : 0;
    this.captures = { w: [], b: [] }; this.promotions = 0; this.queens = 0; this.myCaptures = 0;
    this.uci = [];
    this.lastEval = null;
    this.step = 0; // puzzle step
    this.plies = 0;
    if (o.mode === 'realms') { const hp = (c, race) => { const k = o.heroes && o.heroes[c] && o.heroes[c].k; return k ? heroPower(heroById(k)) : powerOf(race); }; this.power = { w: { p: hp('w', o.whiteRace), used: false }, b: { p: hp('b', o.blackRace), used: false } }; }
    if (o.clock) this.clock = { w: o.clockLeft ? o.clockLeft.w : o.clock.base * 1000, b: o.clockLeft ? o.clockLeft.b : o.clock.base * 1000, inc: (o.clock.inc || 0) * 1000, running: null, last: 0 };
    this.tick = this.tick.bind(this);
  }

  get you() { return this.o.you; }
  isAI() { return this.o.mode === 'ai' || this.o.mode === 'campaign' || this.o.mode === 'realms'; }
  isHuman(color) { return this.o.you === 'both' || this.o.you === color; }
  raceOf(color) { return color === 'w' ? this.o.whiteRace : this.o.blackRace; }
  heroFor(pc) { const h = this.o.heroes && this.o.heroes[pc < 'a' ? 'w' : 'b']; const t = pc.toLowerCase(); return h && (t === 'k' || t === 'q') ? h[t] : null; }

  async start() {
    clearScars(this.arena);
    const hs = this.o.heroes || {}; await Promise.all([preloadRace(this.o.whiteRace), preloadRace(this.o.blackRace), preloadHeroes([hs.w && hs.w.k, hs.w && hs.w.q, hs.b && hs.b.k, hs.b && hs.b.q])]);
    if (this.o.moves) for (const m of this.o.moves) { const d = this.c.move(m); if (d) this.record(d, true); }
    await this.sync();
    this.arena.setSide(this.o.you === 'b' ? 'b' : 'w');
    this.timer = setInterval(this.tick, 100);
    if (this.ui && this.o.mode !== 'replay') this.pieces.forEach((p) => { if (p.hero && (p.stars || 0) >= 2) { const pos = p.group.position.clone(); setTimeout(() => { finisher(this.arena, 'smite', p.hero.aura, pos, pos); Audio.cry(raceById(p.raceId).cry || 'human'); this.arena.roar(0.9); if (p.hasRole('cheer')) p.play('cheer', { once: true }); }, 1500 + Math.random() * 800); } });
    if (this.o.mode !== 'replay' && this.o.mode !== 'lesson' && this.ui) setTimeout(() => Audio.say('start'), 1200);
    this.emit('update');
    this.next();
  }

  // Rebuilds every piece from the position (start, undo, replay jumps).
  async sync() {
    this.pieces.forEach((p) => p.dispose()); this.pieces.clear();
    const jobs = [];
    for (let s = 0; s < 64; s++) {
      const pc = this.c.b[s]; if (!pc) continue;
      const p = new Piece3D(this.raceOf(pc < 'a' ? 'w' : 'b'), pc, s, this.heroFor(pc));
      const { x, z } = sqToXZ(s); p.group.position.set(x, 0.44, z);
      p.setIcons(Profile.p.settings.icons, this.arena.mode);
      this.arena.pieceLayer.add(p.group); this.pieces.set(s, p); jobs.push(p.ready);
    }
    if (!this.updater) this.updater = this.arena.addUpdater((dt) => { this.pieces.forEach((p) => p.update(dt)); (this.dying || []).forEach((p) => p.update(dt)); });
    await Promise.all(jobs);
    this.highlight();
  }

  refreshIcons() { this.pieces.forEach((p) => p.setIcons(Profile.p.settings.icons, this.arena.mode)); }
  emit(ev, data) { if (this.ui && this.ui.onGame) this.ui.onGame(ev, data, this); }

  // ---------------------------------------------------------------- turn flow
  next() {
    if (this.over) return;
    const st = this.c.status();
    if (st.over) return this.end(st);
    if (st.check) { this.arena.roar(0.5); Audio.roar(false); }
    const t = this.c.turn;
    if (this.clock && this.c.stack.length >= (this.o.mode === 'online' ? 2 : 1)) { this.clock.running = t; this.clock.last = performance.now(); }
    this.emit('turn', t);
    if (this.o.mode === 'replay') return;
    if (!this.isHuman(t) && this.o.mode !== 'online') this.computerMove();
  }

  async computerMove() {
    const lvl = window.BattleAI.LEVELS[(this.o.level || 1) - 1];
    const color = this.c.turn;
    if (this.canPower(color) && Math.random() < 0.3) {
      const ch = aiChoose(this.c, color, this.power[color].p.type, window.BattleAI.evaluate);
      if (ch && ch.score > window.BattleAI.evaluate(this.c) + 60) { await new Promise((r) => setTimeout(r, 600)); return this.usePower(color, ch.picks); }
    }
    this.thinking = true; this.emit('thinking', true);
    const t0 = performance.now();
    const r = await ai(this.c.fen(), { start: this.startFen, moves: this.uci }, { depth: lvl.depth, timeMs: lvl.timeMs, noise: lvl.noise });
    // A short pause so fast replies still feel like a move.
    const left = 450 - (performance.now() - t0); if (left > 0) await new Promise((res) => setTimeout(res, left));
    this.thinking = false; this.emit('thinking', false);
    if (this.over || !r.move) return;
    // Crowd reaction to the player's last move, judged by how the computer's outlook changed.
    if (this.lastEval != null && r.move.score != null && Math.abs(r.move.score) < 50000) {
      const swing = r.move.score - this.lastEval;
      if (swing > 250) { Audio.gasp(); Audio.say('blunder'); this.arena.roar(0.6); this.emit('crowd', 'blunder'); }
      else if (swing < -180) { Audio.roar(true); Audio.say('brilliant'); this.arena.roar(0.9); this.emit('crowd', 'brilliant'); }
    }
    this.lastEval = r.move.score;
    await this.play({ from: r.move.from, to: r.move.to, promo: r.move.promo });
  }

  // Applies a move (from a tap, the computer, the network or a replay) and animates it.
  async play(mv, opts) {
    opts = opts || {};
    if (this.over && !opts.force) return null;
    const color = this.c.turn;
    const d = this.c.move(mv);
    if (!d) return null;
    this.busy = true;
    if (this.clock && this.clock.running) { this.clock[color] -= performance.now() - this.clock.last; this.clock[color] += this.clock.inc; this.clock.running = null; }
    this.sel = -1; this.arena.clearHighlights();
    this.record(d, false);
    this.emit('move', d);
    if (!opts.fast && this.o.mode !== 'replay') this.commentMove(d);
    await this.animate(d, opts.fast);
    this.busy = false;
    this.highlight();
    this.save();
    if (this.o.mode === 'online' && this.isHuman(color) && this.ui.onlineSend) this.ui.onlineSend(this.uci.slice(), this.clock && { w: this.clock.w, b: this.clock.b });
    if (this.o.mode === 'lesson') return this.lessonCheck(d);
    if (!opts.noNext) this.next();
    return d;
  }

  record(d, silent) {
    this.uci.push(d.uci); this.plies++;
    if (d.captured) {
      this.captures[d.piece < 'a' ? 'w' : 'b'].push(d.captured);
      if (this.isHuman(d.piece < 'a' ? 'w' : 'b') && this.o.you !== 'both') { this.myCaptures++; if (d.captured.toLowerCase() === 'q') this.queens++; }
    }
    if (d.promo && this.isHuman(d.piece < 'a' ? 'w' : 'b')) this.promotions++;
    this.last = d;
  }

  commentMove(d) {
    if (this.c.status().reason === 'checkmate') return; // announced at the end
    const cap = d.captured && d.captured.toLowerCase();
    if (cap === 'q') return Audio.say('queen');
    if (this.c.inCheck()) {
      // A check that also hits a big piece is a royal fork.
      const hits = attacksFrom(this.c.b, d.to).filter((s) => { const p = this.c.b[s]; return p && (p < 'a') !== (d.piece < 'a') && 'qr'.includes(p.toLowerCase()); });
      return Audio.say(hits.length && d.piece.toLowerCase() !== 'q' ? 'fork' : 'check', true);
    }
    if (d.promo) return Audio.say('promote');
    if (d.flag === 'e') return Audio.say('enpassant');
    if (d.flag === 'k' || d.flag === 'q') return Audio.say('castle');
    if (d.piece.toLowerCase() !== 'q' && d.piece.toLowerCase() !== 'k') {
      const val = { p: 1, n: 3, b: 3, r: 5, q: 9 }, mine = val[d.piece.toLowerCase()];
      const hits = attacksFrom(this.c.b, d.to).filter((s) => { const p = this.c.b[s]; return p && (p < 'a') !== (d.piece < 'a') && p.toLowerCase() !== 'p' && p.toLowerCase() !== 'k' && val[p.toLowerCase()] >= mine; });
      if (hits.length >= 2) return Audio.say('fork');
    }
    if (cap && cap !== 'p' && Math.random() < 0.6) setTimeout(() => Audio.say('capture'), 900);
  }

  async animate(d, fast) {
    const A = this.arena, mover = this.pieces.get(d.from);
    if (!mover) { await this.sync(); return; }
    this.pieces.delete(d.from);
    const mode = fast ? 'off' : Profile.p.settings.battles;
    if (d.flag === 'c' || d.flag === 'e') {
      const vs = d.flag === 'e' ? (d.from & 56) | (d.to & 7) : d.to;
      const victim = this.pieces.get(vs); this.pieces.delete(vs);
      if (victim) {
        this.dying = [victim];
        // En passant: walk to the victim's square first, then onto the target square.
        const mine = this.isHuman(d.piece < 'a' ? 'w' : 'b') && this.o.you !== 'both';
        const heroFin = mover.hero && (Profile.p.stars[mover.hero.id] || 0) >= 4 && mine;
        const fin = heroFin || ((mine || this.o.mode === 'local') && (Profile.p.finishers || []).includes(mover.raceId));
        BattleState.gore = Profile.p.settings.gore !== false; BattleState.vibrate = Profile.p.settings.vibrate !== false;
        this.emit('battle', true);
        await battle(A, mover, victim, d.flag === 'e' ? vs : d.to, mode, { finisher: fin });
        this.emit('battle', false);
        this.dying = [];
        if (d.flag === 'e') await moveTo(A, mover, d.to, { fast });
      } else await moveTo(A, mover, d.to, { fast });
    } else if (d.flag === 'k' || d.flag === 'q') {
      const rf = d.flag === 'k' ? d.from + 3 : d.from - 4, rt = d.flag === 'k' ? d.from + 1 : d.from - 1;
      const rook = this.pieces.get(rf); this.pieces.delete(rf);
      await Promise.all([moveTo(A, mover, d.to, { fast }), rook ? new Promise((r) => setTimeout(r, 200)).then(() => moveTo(A, rook, rt, { fast })) : null]);
      if (rook) this.pieces.set(rt, rook);
      if (!fast) { A.roar(0.4); }
    } else {
      await moveTo(A, mover, d.to, { fast });
      if (!mover.hasRole('run') && mover.type !== 'n') {} // tap sound already played by moveTo for hops
      else if (mover.hasRole('run')) Audio.tap(false);
    }
    this.pieces.set(d.to, mover);
    if (d.promo) {
      mover.dispose();
      const pc = d.piece < 'a' ? d.promo.toUpperCase() : d.promo.toLowerCase();
      const np = new Piece3D(this.raceOf(d.piece < 'a' ? 'w' : 'b'), pc, d.to, this.heroFor(pc));
      const { x, z } = sqToXZ(d.to); np.group.position.set(x, 0.44, z); np.setIcons(Profile.p.settings.icons, this.arena.mode);
      this.arena.pieceLayer.add(np.group); this.pieces.set(d.to, np);
      await np.ready;
      if (!fast) { Audio.chime(true); A.roar(0.8); Audio.roar(false); if (np.hasRole('cheer')) np.play('cheer', { once: true }); }
    }
  }

  // ---------------------------------------------------------------- input
  canAct() {
    if (this.busy || this.over || this.thinking || this.o.mode === 'replay') return false;
    return this.isHuman(this.c.turn);
  }
  async tap(sq) {
    if (!this.canAct() || sq < 0) return;
    if (this.powerSel) return this.powerTap(sq);
    const pc = this.c.b[sq], mine = pc && ((pc < 'a') === (this.c.turn === 'w'));
    if (this.sel >= 0) {
      const opts = this.c.moves({ square: this.sel }).filter((m) => m.to === sq);
      if (opts.length) {
        let promo;
        if (opts[0].promo) promo = await this.ui.choosePromo(this.c.turn);
        const from = this.sel;
        if (this.o.mode === 'puzzle' && !this.puzzleOk(from, sq, promo)) return;
        this.hintMarks = null;
        await this.play({ from, to: sq, promo });
        if (this.o.mode === 'puzzle') this.puzzleReply();
        return;
      }
      if (sq === this.sel) { this.sel = -1; this.highlight(); return; }
    }
    if (mine) {
      this.sel = sq; Audio.tap(false);
      const p = this.pieces.get(sq); if (p && p.hasRole('cheer') && Math.random() < 0.25) p.play('cheer', { once: true, speed: 1.4 });
      this.highlight();
    } else if (this.sel >= 0) { this.sel = -1; this.highlight(); }
  }

  highlight() {
    const A = this.arena; A.clearHighlights();
    if (this.last) { A.markSquare(this.last.from, '#ffe066', 0.32); A.markSquare(this.last.to, '#ffe066', 0.42); }
    if (this.c.inCheck() && !this.over) A.markSquare(this.c.k[this.c.turn], '#ff3030', 0.55);
    if (this.powerSel) { const c = this.c.turn, pw = this.power[c].p; this.powerSel.picks.forEach((s) => A.markSquare(s, '#c77dff', 0.6)); powerTargets(this.c, c, pw.type, this.powerSel.picks).forEach((s) => A.markSquare(s, '#c77dff', 0.75, 'ring')); return; }
    if (this.hintMarks) { A.markSquare(this.hintMarks[0], '#4fc3f7', 0.55, 'ring'); A.markSquare(this.hintMarks[1], '#4fc3f7', 0.6); }
    if (this.sel >= 0) {
      A.markSquare(this.sel, '#6cff8c', 0.45);
      for (const m of this.c.moves({ square: this.sel })) A.markSquare(m.to, m.captured ? '#ff5a4a' : '#2ecc71', m.captured ? 0.75 : 0.7, m.captured ? 'ring' : 'dot');
    }
  }

  // ---------------------------------------------------------------- Clash of Realms powers
  canPower(color) { const pw = this.power && this.power[color]; return !!pw && !pw.used && this.plies >= POWER_FROM_MOVE && !this.over; }
  startPower() {
    if (!this.canAct() || !this.canPower(this.c.turn)) return false;
    if (!powerTargets(this.c, this.c.turn, this.power[this.c.turn].p.type, []).length) { this.emit('power', 'none'); return null; }
    this.powerSel = { picks: [] }; this.sel = -1; this.highlight(); return true;
  }
  cancelPower() { this.powerSel = null; this.highlight(); }
  powerTap(sq) {
    const color = this.c.turn, pw = this.power[color].p, ps = this.powerSel;
    const ok = powerTargets(this.c, color, pw.type, ps.picks);
    if (!ok.includes(sq)) { this.cancelPower(); this.emit('power', 'cancel'); return; }
    ps.picks.push(sq); Audio.tap(false);
    if (ps.picks.length >= pw.steps) { const picks = ps.picks; this.powerSel = null; this.usePower(color, picks); } else this.highlight();
  }
  async usePower(color, picks) {
    const pw = this.power[color].p, fen = powerApply(this.c, color, pw.type, picks);
    if (!fen) return;
    this.power[color].used = true; this.busy = true; this.arena.clearHighlights();
    if (this.clock && this.clock.running) { this.clock[color] -= performance.now() - this.clock.last; this.clock[color] += this.clock.inc; this.clock.running = null; }
    this.emit('power', { color, name: pw.name });
    Audio.say('finisher', true); Audio.roar(true); this.arena.roar(1);
    const A = this.arena, fx = finisherOf(this.raceOf(color)), [a, z] = picks, pa = sqToXZ(a);
    const pos = new THREE.Vector3(pa.x, 0.44, pa.z);
    if (pw.type === 'smite') {
      const v = this.pieces.get(a); this.pieces.delete(a);
      await finisher(A, fx.style === 'drain' ? 'storm' : fx.style, fx.color, pos, pos.clone().add(new THREE.Vector3(0, 0, color === 'w' ? 2 : -2)));
      if (v) { Audio.death(raceById(this.raceOf(color === 'w' ? 'b' : 'w')).cry || 'human'); await fade(A, v); }
    } else if (pw.type === 'raise' || pw.type === 'empower') {
      const old = this.pieces.get(a); if (old) { old.dispose(); this.pieces.delete(a); }
      const pc = pw.type === 'raise' ? (color === 'w' ? 'P' : 'p') : (color === 'w' ? 'N' : 'n');
      const np = new Piece3D(this.raceOf(color), pc, a, this.heroFor(pc)); np.setIcons(Profile.p.settings.icons, A.mode);
      np.group.position.set(pa.x, 0.44 - 1.2, pa.z); A.pieceLayer.add(np.group); this.pieces.set(a, np); await np.ready;
      finisher(A, 'smite', fx.color, pos, pos);
      await new Promise((r) => { let t = 0; const u = A.addUpdater((dt) => { t += dt; const k = Math.min(1, t / 0.8); np.group.position.y = 0.44 - 1.2 * (1 - k); if (k >= 1) { A.removeUpdater(u); r(); } }); });
      if (np.hasRole('cheer')) np.play('cheer', { once: true });
    } else if (pw.type === 'swap') {
      const p1 = this.pieces.get(a), p2 = this.pieces.get(z), x1 = sqToXZ(a), x2 = sqToXZ(z);
      finisher(A, 'shadow', fx.color, pos, pos);
      await Promise.all([p1 && travel(A, p1, x2.x, x2.z, { hop: true, height: 1.2 }), p2 && travel(A, p2, x1.x, x1.z, { hop: true, height: 1.6 })]);
      this.pieces.set(z, p1); this.pieces.set(a, p2);
      [[p1, z], [p2, a]].forEach(([p, s]) => { if (p) { p.sq = s; p.group.userData.sq = s; p.restFacing(); } });
    } else if (pw.type === 'blink') {
      const p1 = this.pieces.get(a), x2 = sqToXZ(z); this.pieces.delete(a);
      finisher(A, 'moonfall', fx.color, pos, pos);
      await new Promise((r) => setTimeout(r, 300));
      if (p1) { p1.group.position.set(x2.x, 0.44, x2.z); p1.sq = z; p1.group.userData.sq = z; this.pieces.set(z, p1); }
      finisher(A, 'moonfall', fx.color, new THREE.Vector3(x2.x, 0.44, x2.z), pos);
    }
    this.c.load(fen); this.startFen = fen; this.uci = []; this.plies++; this.last = null;
    this.busy = false; this.highlight(); this.emit('update');
    this.next();
  }

  // ---------------------------------------------------------------- hints and undo
  async hint() {
    if (!this.canAct() || this.hints <= 0) return false;
    this.hints--;
    if (this.o.mode === 'puzzle') { const u = this.o.puzzle.sol[this.step]; this.hintMarks = [Chess.parseSquare(u.slice(0, 2)), Chess.parseSquare(u.slice(2, 4))]; this.highlight(); return true; }
    this.emit('thinking', true);
    const r = await ai(this.c.fen(), { start: this.startFen, moves: this.uci }, { depth: 4, timeMs: 1200 });
    this.emit('thinking', false);
    if (r.move) { this.hintMarks = [r.move.from, r.move.to]; this.highlight(); this.emit('hint', r.move); }
    return true;
  }
  canUndo() { return (this.o.mode === 'ai' || this.o.mode === 'local') && !this.busy && !this.thinking && !this.over && this.c.stack.length > 0; }
  async undo() {
    if (!this.canUndo()) return;
    const n = this.o.mode === 'ai' ? (this.isHuman(this.c.turn) ? 2 : 1) : 1;
    for (let i = 0; i < n && this.c.stack.length; i++) { const m = this.c.undo(); this.uci.pop(); if (m && m.captured) this.captures[m.piece < 'a' ? 'w' : 'b'].pop(); }
    this.last = null; this.hintMarks = null; this.sel = -1; this.lastEval = null;
    await this.sync(); this.save(); this.emit('update'); this.next();
  }

  // ---------------------------------------------------------------- clock
  tick() {
    const k = this.clock; if (!k || !k.running || this.over || this.busy) { if (k) k.last = performance.now(); return; }
    const now = performance.now(); k[k.running] -= now - k.last; k.last = now;
    if (k[k.running] <= 0) {
      k[k.running] = 0;
      const loser = k.running, winner = loser === 'w' ? 'b' : 'w';
      if (this.o.mode !== 'online' || this.isHuman(loser)) this.end({ over: true, winner, result: winner === 'w' ? '1-0' : '0-1', reason: 'time' });
    }
    if (k[k.running] < 20000 && this.isHuman(k.running) && !this.lowSaid) { this.lowSaid = true; Audio.say('lowtime'); }
    this.emit('clock', k);
  }

  // ---------------------------------------------------------------- puzzles and lessons
  puzzleOk(from, to, promo) {
    const want = this.o.puzzle.sol[this.step];
    const got = Chess.squareName(from) + Chess.squareName(to) + (promo && want.length > 4 ? promo : '');
    if (got.slice(0, 4) === want.slice(0, 4)) return true;
    Audio.gasp(); this.emit('puzzle', 'wrong'); this.sel = -1; this.highlight();
    return false;
  }
  async puzzleReply() {
    this.step++;
    const sol = this.o.puzzle.sol;
    if (this.step >= sol.length) return; // checkmate ends the game through next()
    await new Promise((r) => setTimeout(r, 400));
    await this.play(sol[this.step]); this.step++;
  }
  lessonCheck(d) {
    const L = this.o.lesson, st = this.c.status();
    let done = false;
    if (L.goal === 'capture') done = !this.c.b.some((p) => p && p >= 'a' && p !== 'k');
    if (L.goal === 'move') done = d.uci === L.target;
    if (L.goal === 'promote') done = !!d.promo;
    if (L.goal === 'mate') done = st.reason === 'checkmate';
    if (done) { this.over = true; Audio.chime(true); Audio.applause(); this.arena.roar(1); celebrate([...this.pieces.values()], 'w'); this.emit('lesson', 'done'); return; }
    if (L.goal === 'move' || L.goal === 'mate') { this.emit('lesson', 'retry'); return; }
    // Hand the move back to White: the targets never move.
    const f = this.c.fen().split(' '); f[1] = 'w'; f[3] = '-'; this.c.load(f.join(' ')); this.startFen = this.c.fen(); this.uci = [];
    this.highlight();
  }

  // ---------------------------------------------------------------- end
  resign(color) { if (this.over) return; color = color || this.o.you; const w = color === 'w' ? 'b' : 'w'; this.end({ over: true, winner: w, result: w === 'w' ? '1-0' : '0-1', reason: 'resignation' }); }
  agreeDraw() { if (!this.over) this.end({ over: true, result: '1/2-1/2', reason: 'agreement' }); }

  end(st) {
    if (this.over) return;
    this.over = true; this.status = st;
    if (this.clock) this.clock.running = null;
    clearInterval(this.timer);
    localStorage.removeItem(SAVE_KEY);
    const you = this.o.you;
    let result = 'draw';
    if (st.winner) result = you === 'both' ? 'win' : st.winner === you ? 'win' : 'loss';
    this.result = result;
    // The losing king falls, the winners cheer, the crowd goes wild.
    if (st.winner) {
      const k = this.pieces.get(this.c.k[st.winner === 'w' ? 'b' : 'w']);
      if (k && k.hasRole('death')) { k.dead = true; k.play('death', { once: true, thenIdle: false }); }
      celebrate([...this.pieces.values()], st.winner);
      const kp = sqToXZ(this.c.k[st.winner === 'w' ? 'b' : 'w']); this.arena.focus(new THREE.Vector3(kp.x, 0.8, kp.z), 7, 0.9, null);
    }
    this.arena.roar(1);
    if (this.o.mode !== 'replay' && this.o.mode !== 'lesson') {
      const line = st.reason === 'checkmate' ? 'mate' : st.reason === 'time' ? 'time' : st.reason === 'resignation' ? 'resign' : st.winner ? null : 'draw';
      if (line) Audio.say(line, true);
      if (this.o.you !== 'both' && this.o.mode !== 'puzzle') setTimeout(() => Audio.say(result === 'win' ? 'victory' : result === 'loss' ? 'defeat' : 'draw', true), 2300);
    }
    if (this.o.mode === 'puzzle') { Audio.applause(); this.emit('end', { st, result, puzzle: true }); return; }
    if (result === 'win') { Audio.stinger('victory'); Audio.applause(); Audio.roar(true); }
    else if (result === 'loss') { Audio.stinger('defeat'); Audio.gasp(); }
    else { Audio.roar(false); }
    const blitz = this.o.clock && this.o.clock.base <= 300;
    const summary = (this.o.mode === 'replay' || this.o.mode === 'lesson') ? null : Profile.finishGame({
      result: you === 'both' ? 'draw' : result, mode: this.o.mode === 'campaign' || this.o.mode === 'realms' ? 'ai' : this.o.mode === 'online' ? 'online' : this.o.mode, level: this.o.level || 1,
      captures: this.myCaptures, promotions: this.promotions, queens: this.queens, mate: st.reason === 'checkmate', blitz, online: this.o.mode === 'online',
      campaign: this.o.campaign || 0, moves: this.plies, uci: this.o.mode === 'realms' ? [] : this.uci.slice(), startFen: this.startFen === Chess.START ? null : this.startFen,
      whiteName: this.o.names ? this.o.names.w : 'White', blackName: this.o.names ? this.o.names.b : 'Black', whiteRace: this.o.whiteRace, blackRace: this.o.blackRace, myRace: you === 'w' ? this.o.whiteRace : you === 'b' ? this.o.blackRace : null,
    });
    this.emit('end', { st, result, summary });
  }

  // ---------------------------------------------------------------- save and resume
  save() {
    if (this.over || !['ai', 'local', 'campaign'].includes(this.o.mode)) return;
    const o = Object.assign({}, this.o, { fen: this.startFen === Chess.START ? null : this.startFen, moves: this.uci.slice() });
    if (this.clock) o.clockLeft = { w: this.clock.w, b: this.clock.b };
    localStorage.setItem(SAVE_KEY, JSON.stringify(o));
  }
  static saved() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { return null; } }
  static clearSaved() { localStorage.removeItem(SAVE_KEY); }

  destroy() {
    this.over = true; clearInterval(this.timer);
    if (this.updater) this.arena.removeUpdater(this.updater);
    this.pieces.forEach((p) => p.dispose()); this.pieces.clear();
    this.arena.clearHighlights(); this.arena.timeScale = 1; this.arena.resetFocus(); clearScars(this.arena);
  }
}


function fade(arena, piece) {
  return new Promise((r) => { let t = 0; const u = arena.addUpdater((dt) => { t += dt; const k = Math.min(1, t / 0.6); piece.setOpacity(1 - k); piece.group.position.y = 0.44 - k * 0.4; if (k >= 1) { arena.removeUpdater(u); piece.dispose(); r(); } }); });
}
