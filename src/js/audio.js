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
const VOICE = {"upset": 3, "finisher": 2, "start": 3, "check": 3, "mate": 2, "fork": 3, "queen": 2, "capture": 4, "promote": 2, "castle": 2, "blunder": 2, "brilliant": 2, "draw": 2, "time": 1, "lowtime": 1, "victory": 2, "defeat": 1, "enpassant": 1, "resign": 1};
const PLAYLIST = ['exploration', 'grasslands', 'lament', 'market', 'war'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const Audio = {
  ctx: null, buffers: new Map(), music: null, ambience: [], settings: { music: 0.55, sfx: 0.9, crowd: 0.6, commentator: true },
  init(settings) {
    Object.assign(this.settings, settings || {});
    const unlock = () => { this.ensure(); if (this.ctx.state === 'suspended') this.ctx.resume(); if (this._wantRain) { this._wantRain = false; this.rain(true); } if (this.pendingMusic) { const m = this.pendingMusic; this.pendingMusic = null; this.playMusic(m.name, m.opts); } };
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

  // The arena announcer. Lines don't talk over each other; important ones win.
  async say(kind, force) {
    if (!this.settings.commentator || !VOICE[kind]) return;
    const now = performance.now();
    if (!force && this._sayUntil && now < this._sayUntil) return;
    this._sayUntil = now + 2600;
    try {
      this.ensure(); if (this.ctx.state !== 'running') return;
      const name = kind + '_' + (1 + Math.floor(Math.random() * VOICE[kind]));
      if (!this.buffers.has('v:' + name)) this.buffers.set('v:' + name, fetch('audio/voice/' + name + '.ogg').then((r) => r.arrayBuffer()).then((b) => new Promise((res, rej) => this.ctx.decodeAudioData(b, res, rej))).catch(() => null));
      const buf = await this.buffers.get('v:' + name); if (!buf) return;
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = buf; g.gain.value = 1.1;
      src.connect(g); g.connect(this.sfxGain); src.start();
      this._sayUntil = performance.now() + buf.duration * 1000 + 400;
    } catch (e) {}
  },
  // Synthesised taps for ordinary piece moves (wood on stone).
  tap(heavy) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(heavy ? 140 : 220, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g); g.connect(this.sfxGain); o.start(t); o.stop(t + 0.16);
  },
  noiseBuf() {
    if (this._noise) return this._noise;
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    return (this._noise = b);
  },
  // Rolling thunder, synthesised from brown noise.
  thunder() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = this.noiseBuf(); f.type = 'lowpass'; f.frequency.value = 300;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.2, t + 0.08); g.gain.exponentialRampToValueAtTime(0.4, t + 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
    src.connect(f); f.connect(g); g.connect(this.crowdGain); src.start(t + 0.3); src.stop(t + 3.2);
  },
  // Steady rain hiss while it rains.
  rain(on) {
    if (this._rain) { try { this._rain.stop(); } catch (e) {} this._rain = null; }
    if (!on || !this.ctx || this.ctx.state !== 'running') { this._wantRain = on; return; }
    const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    src.buffer = b; src.loop = true; f.type = 'bandpass'; f.frequency.value = 2500; f.Q.value = 0.4; g.gain.value = 0.12;
    src.connect(f); f.connect(g); g.connect(this.crowdGain); src.start(); this._rain = src;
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
  // Battle music that swells over the game music during a capture fight.
  duel(on) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.settings.music) return;
    if (on) {
      if (!this._duel) { this._duel = new window.Audio('audio/music/' + pick(['battle', 'battle2']) + '.ogg'); this._duel.loop = true; }
      const d = this._duel; d.volume = 0;
      if (d.paused) { try { d.currentTime = Math.random() * Math.max(0, (d.duration || 60) - 20); } catch (e) {} d.play().catch(() => {}); }
      this.fade(d, Math.min(1, this.settings.music * 1.25), 700);
      if (this.music) this.fade(this.music, this.settings.music * 0.15, 500);
    } else if (this._duel) {
      const d = this._duel; this._duel = null;
      this.fade(d, 0, 1600, () => d.pause());
      if (this.music) this.fade(this.music, this.settings.music * (this.musicDuck || 1), 2000);
    }
  },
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
