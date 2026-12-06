// Online duels through Firebase: quick match, private room codes, the ranked ladder and the weekly tournament.
// Uses the Firebase compat SDK loaded from lib/ (window.firebase).
const ROOM_TTL = 3 * 60 * 1000; // an open quick-match room older than this is ignored
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function weekId(d) {
  d = d ? new Date(d) : new Date();
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return t.getUTCFullYear() + '-W' + String(Math.ceil(((t - y0) / 864e5 + 1) / 7)).padStart(2, '0');
}
export function elo(mine, theirs, score, k) { k = k || 32; const e = 1 / (1 + Math.pow(10, (theirs - mine) / 400)); return Math.round(mine + k * (score - e)); }
export function tierOf(r) {
  const T = [[0, 'Squire'], [1100, 'Footman'], [1250, 'Knight'], [1400, 'Captain'], [1550, 'Commander'], [1700, 'Warlord'], [1900, 'Champion'], [2100, 'Legend']];
  let n = T[0][1]; for (const [m, name] of T) if (r >= m) n = name; return n;
}

export const Online = {
  ready: false, uid: null, db: null, room: null, unsub: null,
  async init() {
    if (this.ready) return true;
    if (this._init) return this._init;
    this._init = (async () => {
      try {
        if (!window.firebase || !window.FIREBASE_CONFIG) return false;
        if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
        this.auth = firebase.auth(); this.db = firebase.firestore();
        const u = this.auth.currentUser || (await new Promise((res) => { const off = this.auth.onAuthStateChanged((x) => { off(); res(x); }); }));
        this.uid = u ? u.uid : (await this.auth.signInAnonymously()).user.uid;
        this.ready = true; return true;
      } catch (e) { console.warn('online init failed', e); this._init = null; return false; }
    })();
    return this._init;
  },
  ts() { return firebase.firestore.FieldValue.serverTimestamp(); },

  // ---- player record (ladder)
  async me(profile) {
    const ref = this.db.collection('players').doc(this.uid), snap = await ref.get();
    if (!snap.exists) await ref.set({ name: profile.name, rating: 1200, wins: 0, losses: 0, draws: 0, games: 0, race: profile.race, updated: this.ts() });
    else await ref.update({ name: profile.name, race: profile.race, updated: this.ts() });
    return (await ref.get()).data();
  },
  async leaderboard(n) {
    const q = await this.db.collection('players').orderBy('rating', 'desc').limit(n || 50).get();
    return q.docs.map((d) => Object.assign({ id: d.id }, d.data()));
  },
  async tournament(n) {
    const q = await this.db.collection('tourneys').doc(weekId()).collection('players').orderBy('pts', 'desc').limit(n || 50).get();
    return q.docs.map((d) => Object.assign({ id: d.id }, d.data()));
  },
  // Records the result of a finished duel for this player. score: 1 win, 0.5 draw, 0 loss.
  async record(score, oppRating, name) {
    const ref = this.db.collection('players').doc(this.uid);
    const cur = (await ref.get()).data() || { rating: 1200 };
    const rating = elo(cur.rating || 1200, oppRating || 1200, score);
    const inc = firebase.firestore.FieldValue.increment;
    await ref.set({ rating, games: inc(1), wins: inc(score === 1 ? 1 : 0), losses: inc(score === 0 ? 1 : 0), draws: inc(score === 0.5 ? 1 : 0), updated: this.ts() }, { merge: true });
    const t = this.db.collection('tourneys').doc(weekId()).collection('players').doc(this.uid);
    const pts = score === 1 ? 3 : score === 0.5 ? 1 : 0;
    await t.set({ name, pts: inc(pts), games: inc(1), updated: this.ts() }, { merge: true });
    if (cur.clan && pts) await this.db.collection('tourneys').doc(weekId()).collection('clans').doc(cur.clan).set({ tag: cur.clan, pts: inc(pts), updated: this.ts() }, { merge: true }).catch(() => {});
    return { before: cur.rating || 1200, after: rating };
  },

  // ---- friends: add by friend code, see who is online, challenge them
  async friendCode() {
    const ref = this.db.collection('players').doc(this.uid), d = (await ref.get()).data() || {};
    if (d.code) return d.code;
    let code = ''; for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    await ref.set({ code }, { merge: true }); return code;
  },
  async addFriend(code) {
    code = String(code || '').toUpperCase().trim();
    const q = await this.db.collection('players').where('code', '==', code).limit(1).get();
    if (q.empty) throw new Error('No player has that friend code.');
    const f = q.docs[0]; if (f.id === this.uid) throw new Error('That is your own code.');
    await this.db.collection('players').doc(this.uid).set({ friends: firebase.firestore.FieldValue.arrayUnion(f.id) }, { merge: true });
    return f.data().name;
  },
  async removeFriend(id) { await this.db.collection('players').doc(this.uid).set({ friends: firebase.firestore.FieldValue.arrayRemove(id) }, { merge: true }); },
  async friends() {
    const me = (await this.db.collection('players').doc(this.uid).get()).data() || {};
    const ids = (me.friends || []).slice(0, 50), out = [];
    for (const id of ids) { const d = await this.db.collection('players').doc(id).get(); if (d.exists) { const x = d.data(); out.push({ id, name: x.name, rating: x.rating, clanTag: x.clanTag, online: x.updated && Date.now() - x.updated.toMillis() < 5 * 60 * 1000 }); } }
    return out;
  },
  ping() { if (this.ready) this.db.collection('players').doc(this.uid).set({ updated: this.ts() }, { merge: true }).catch(() => {}); },
  async invite(toId, code, fromName) { await this.db.collection('invites').add({ from: this.uid, to: toId, code, fromName, at: Date.now() }); },
  watchInvites(fn) {
    if (this.invUnsub) this.invUnsub();
    this.invUnsub = this.db.collection('invites').where('to', '==', this.uid).onSnapshot((q) => q.docChanges().forEach((c) => { if (c.type === 'added') { const d = c.doc.data(); if (Date.now() - d.at < 10 * 60 * 1000) fn(d, () => c.doc.ref.delete()); else c.doc.ref.delete(); } }), () => {});
  },

  // ---- clans
  async myClan() {
    const me = (await this.db.collection('players').doc(this.uid).get()).data() || {};
    if (!me.clan) return null;
    const c = await this.db.collection('clans').doc(me.clan).get();
    return c.exists ? Object.assign({ id: c.id }, c.data()) : null;
  },
  async createClan(name, tag, myName) {
    tag = String(tag).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); name = String(name).trim().slice(0, 24);
    if (tag.length < 2 || name.length < 3) throw new Error('Pick a name (3+ letters) and a tag (2 to 4 letters).');
    const ref = this.db.collection('clans').doc(tag);
    await this.db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).exists) throw new Error('That clan tag is taken.');
      tx.set(ref, { name, tag, owner: this.uid, members: [this.uid], names: { [this.uid]: myName }, created: this.ts() });
    });
    await this.db.collection('players').doc(this.uid).set({ clan: tag, clanTag: tag }, { merge: true });
    return tag;
  },
  async joinClan(tag, myName) {
    tag = String(tag).toUpperCase().trim();
    const ref = this.db.collection('clans').doc(tag);
    await this.db.runTransaction(async (tx) => {
      const c = await tx.get(ref); if (!c.exists) throw new Error('No clan with that tag.');
      const d = c.data(); if ((d.members || []).length >= 30) throw new Error('That clan is full (30 members).');
      tx.update(ref, { members: firebase.firestore.FieldValue.arrayUnion(this.uid), ['names.' + this.uid]: myName });
    });
    await this.db.collection('players').doc(this.uid).set({ clan: tag, clanTag: tag }, { merge: true });
  },
  async leaveClan(tag) {
    await this.db.collection('clans').doc(tag).update({ members: firebase.firestore.FieldValue.arrayRemove(this.uid), ['names.' + this.uid]: firebase.firestore.FieldValue.delete() });
    await this.db.collection('players').doc(this.uid).set({ clan: null, clanTag: null }, { merge: true });
  },
  async searchClans() { const q = await this.db.collection('clans').limit(30).get(); return q.docs.map((d) => Object.assign({ id: d.id }, d.data())); },
  async clanWar(n) {
    const q = await this.db.collection('tourneys').doc(weekId()).collection('clans').orderBy('pts', 'desc').limit(n || 30).get();
    return q.docs.map((d) => Object.assign({ id: d.id }, d.data()));
  },

  // ---- rooms
  seat(profile, rating) { return { uid: this.uid, name: profile.name, race: profile.race, hero: profile.hero || null, rating: rating || 1200 }; },
  async quickMatch(profile, rating, clock) {
    const open = await this.db.collection('rooms').where('status', '==', 'open').limit(15).get();
    const now = Date.now();
    for (const d of open.docs) {
      const r = d.data();
      if (r.private || r.host.uid === this.uid || now - (r.createdMs || 0) > ROOM_TTL) continue;
      if (JSON.stringify(r.clock || null) !== JSON.stringify(clock || null)) continue;
      const ok = await this.join(d.id, profile, rating).catch(() => null);
      if (ok) return ok;
    }
    return this.create(profile, rating, clock, false);
  },
  async create(profile, rating, clock, priv) {
    let code = '';
    for (let i = 0; i < 5; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    const hostWhite = Math.random() < 0.5;
    const doc = { code, private: !!priv, status: 'open', host: this.seat(profile, rating), guest: null, hostWhite, clock: clock || null, moves: [], clocks: null, result: null, reason: null, createdMs: Date.now(), created: this.ts(), updated: this.ts() };
    await this.db.collection('rooms').doc(code).set(doc);
    this.room = code;
    return { code, host: true };
  },
  async join(code, profile, rating) {
    code = String(code || '').toUpperCase().trim();
    const ref = this.db.collection('rooms').doc(code);
    await this.db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists) throw new Error('No room with that code.');
      const r = s.data();
      if (r.status !== 'open' || r.guest) throw new Error('That room is already playing.');
      if (r.host.uid === this.uid) throw new Error('That is your own room.');
      tx.update(ref, { guest: this.seat(profile, rating), status: 'playing', updated: this.ts() });
    });
    this.room = code;
    return { code, host: false };
  },
  watch(code, fn) { this.stop(); this.unsub = this.db.collection('rooms').doc(code).onSnapshot((s) => fn(s.exists ? s.data() : null)); },
  stop() { if (this.unsub) { this.unsub(); this.unsub = null; } },
  async cancel() { if (!this.room) return; const ref = this.db.collection('rooms').doc(this.room); const s = await ref.get(); if (s.exists && s.data().status === 'open') await ref.delete().catch(() => {}); this.stop(); this.room = null; },
  async sendMove(moves, clocks) { await this.db.collection('rooms').doc(this.room).update({ moves, clocks: clocks || null, updated: this.ts() }); },
  async finish(result, reason) { if (!this.room) return; await this.db.collection('rooms').doc(this.room).update({ status: 'over', result, reason, updated: this.ts() }).catch(() => {}); },
  async offerDraw(color) { await this.db.collection('rooms').doc(this.room).update({ drawOffer: color, updated: this.ts() }); },
  async clearDraw() { await this.db.collection('rooms').doc(this.room).update({ drawOffer: null }); },
};
