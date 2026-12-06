// Music, crowd and battle sounds. Music streams through <audio>; short effects use Web Audio.
const SFX_SETS = {
  clash: 10, swing: 10, hit: 5, grunt: 6, cry_human: 10, cry_hero: 5, cry_orc: 10, cry_undead: 8, cry_monster: 10, cry_beast: 3, cry_troll: 3,
  cry_cute: 6, cry_alien: 6, cry_bug: 4, death_h: 3, death_undead: 4, death_orc: 2, hurt: 5, melee: 2,
};
const CRY = {
  human: ['cry_human', 'cry_hero'], orc: ['cry_orc', 'cry_troll'], undead: ['cry_undead'], monster: ['cry_monster', 'cry_troll'], beast: ['cry_beast', 'cry_monster'],
  cute: ['cry_cute'], alien: ['cry_alien'], bug: ['cry_bug'],
};
const DEATH = { human: ['death_h'], orc: ['death_orc', 'death_h'], undead: ['death_undead'], monster: ['hurt', 'death_undead'], beast: ['hurt'], cute: ['hurt'], alien: ['hurt'], bug: ['hurt'] };
const PLAYLIST = ['exploration', 'grasslands', 'lament', 'market', 'war'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const Audio = {
  ctx: null, buffers: new Map(), music: null, ambience: [], settings: { music: 0.55, sfx: 0.9, crowd: 0.6 },
  init(settings) {
    Object.assign(this.settings, settings || {});
    const unlock = () => { this.ensure(); if (this.ctx.state === 'suspended') this.ctx.resume(); if (this.pendingMusic) { const m = this.pendingMusic; this.pendingMusic = null; this.playMusic(m.name, m.opts); } };
    ['pointerdown', 'touchstart', 'keydown'].forEach((e) => window.addEventListener(e, unlock, { passive: true }));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pauseAll(); else this.resumeAll(); });
  },
  ensure() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = this.settings.sfx; this.sfxGain.connect(this.ctx.destination);
    this.crowdGain = this.ctx.createGain(); this.crowdGain.gain.value = this.settings.crowd; this.crowdGain.connect(this.ctx.destination);
  },
  setVolume(kind, v) {
    this.settings[kind] = v;
    if (kind === 'music' && this.music) this.music.volume = v * (this.musicDuck || 1);
    if (kind === 'sfx' && this.sfxGain) this.sfxGain.gain.value = v;
    if (kind === 'crowd' && this.crowdGain) this.crowdGain.gain.value = v;
  },
  async load(name) {
    if (this.buffers.has(name)) return this.buffers.get(name);
    const p = fetch('audio/sfx/' + name + '.ogg').then((r) => r.arrayBuffer()).then((b) => new Promise((res, rej) => this.ctx.decodeAudioData(b, res, rej))).catch(() => null);
    this.buffers.set(name, p); return p;
  },
  async play(name, opts) {
    opts = opts || {};
    try {
      this.ensure(); if (this.ctx.state !== 'running') return null;
      const buf = await this.load(name); if (!buf) return null;
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = opts.rate || (0.92 + Math.random() * 0.16); src.loop = !!opts.loop;
      const g = this.ctx.createGain(); g.gain.value = opts.vol == null ? 1 : opts.vol;
      src.connect(g); g.connect(opts.crowd ? this.crowdGain : this.sfxGain); src.start(this.ctx.currentTime + (opts.delay || 0));
      return { src, gain: g };
    } catch (e) { return null; }
  },
  playSet(set, opts) { const n = SFX_SETS[set] || 1; return this.play(set + '_' + (1 + Math.floor(Math.random() * n)), opts); },
  cry(kind, opts) { return this.playSet(pick(CRY[kind] || CRY.human), opts); },
  death(kind, opts) { return this.playSet(pick(DEATH[kind] || DEATH.human), opts); },
  clash() { this.playSet('clash', { vol: 0.9 }); },
  swing() { this.playSet('swing', { vol: 0.7 }); },
  roar(big) { this.play(big ? pick(['crowd_roar', 'crowd_roar2']) : pick(['crowd_soft', 'crowd_cheers']), { crowd: true, vol: big ? 0.9 : 0.6 }); },
  applause() { this.play('crowd_applause', { crowd: true, vol: 0.8 }); this.play('crowd_chant', { crowd: true, vol: 0.6, delay: 1.5 }); },
  gasp() { this.play('crowd_shout', { crowd: true, vol: 0.55 }); },

  // Synthesised taps for ordinary piece moves (wood on stone).
  tap(heavy) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(heavy ? 140 : 220, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g); g.connect(this.sfxGain); o.start(t); o.stop(t + 0.16);
  },
  chime(up) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    (up ? [523, 659, 784, 1047] : [784, 659]).forEach((f, i) => { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + i * 0.09); g.gain.linearRampToValueAtTime(0.25, t + i * 0.09 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.5); o.connect(g); g.connect(this.sfxGain); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.55); });
  },

  // ---------------------------------------------------------------- music
  playMusic(name, opts) {
    opts = opts || {};
    if (!this.ctx || this.ctx.state !== 'running') { this.pendingMusic = { name, opts }; return; }
    if (this.musicName === name && this.music && !this.music.paused) return;
    const old = this.music;
    const a = new window.Audio('audio/music/' + name + '.ogg'); a.loop = !!opts.loop; a.volume = 0;
    a.play().catch(() => {});
    this.music = a; this.musicName = name;
    this.fade(a, this.settings.music * (this.musicDuck || 1), 1500);
    if (old) this.fade(old, 0, 1200, () => old.pause());
    a.onended = () => { if (opts.next) opts.next(); };
  },
  gameMusic() { const n = pick(PLAYLIST.filter((x) => x !== this.musicName)); this.playMusic(n, { next: () => this.gameMusic() }); },
  menuMusic() { this.playMusic('market', { loop: true }); },
  stinger(name) { this.playMusic(name, { next: () => this.gameMusic() }); },
  duck(on) { this.musicDuck = on ? 0.35 : 1; if (this.music) this.fade(this.music, this.settings.music * this.musicDuck, 400); },
  fade(a, to, ms, done) {
    const from = a.volume, t0 = performance.now();
    const step = () => { const k = Math.min(1, (performance.now() - t0) / ms); a.volume = Math.max(0, Math.min(1, from + (to - from) * k)); if (k < 1) requestAnimationFrame(step); else if (done) done(); };
    step();
  },
  async startAmbience() {
    if (this.ambience.length) return;
    for (const [n, v] of [['crowd_ambience', 0.35], ['birds', 0.25]]) { const h = await this.play(n, { loop: true, crowd: true, vol: v, rate: 1 }); if (h) this.ambience.push(h); }
  },
  stopAmbience() { this.ambience.forEach((h) => { try { h.src.stop(); } catch (e) {} }); this.ambience = []; },
  pauseAll() { if (this.music) this.music.pause(); if (this.ctx) this.ctx.suspend(); },
  resumeAll() { if (this.music && this.settings.music > 0) this.music.play().catch(() => {}); if (this.ctx) this.ctx.resume(); },
};
