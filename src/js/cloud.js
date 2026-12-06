// Google sign-in and cloud saves.
// On the phone, the native Google account picker (capacitor-firebase/authentication) gives us an ID token,
// which signs in the Firebase JS SDK. The first sign-in links the existing guest account, so the ladder
// rating, friends and clan stay. Progress is stored in saves/{uid} and restored on any phone.
import { Online } from './online.js';
import { Profile } from './progress.js';

const native = () => window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.FirebaseAuthentication;
const MAX = 900000;

function score(p) { return p ? (p.level || 0) * 100000 + (p.xp || 0) + (p.stats ? p.stats.games || 0 : 0) : -1; }

export const Cloud = {
  timer: null, busy: false,

  account() {
    const u = Online.auth && Online.auth.currentUser;
    if (!u || u.isAnonymous) return null;
    const g = (u.providerData || []).find((x) => x.providerId === 'google.com') || {};
    return { name: g.displayName || u.displayName || 'Player', email: g.email || u.email || '', photo: g.photoURL || u.photoURL || '' };
  },

  async googleCredential() {
    const FA = native();
    if (FA) {
      const r = await FA.signInWithGoogle({ skipNativeAuth: true });
      const tok = r && r.credential && r.credential.idToken;
      if (!tok) throw new Error('No Google token returned');
      return firebase.auth.GoogleAuthProvider.credential(tok);
    }
    return null; // browser: popup below
  },

  // returns { ok, restored, msg }
  async signIn() {
    if (!(await Online.init())) return { ok: false, msg: 'Could not reach the server. Check your internet connection.' };
    const auth = Online.auth;
    try {
      let cred = await this.googleCredential(), user;
      const cur = auth.currentUser;
      try {
        if (cred) user = cur && cur.isAnonymous ? (await cur.linkWithCredential(cred)).user : (await auth.signInWithCredential(cred)).user;
        else {
          const prov = new firebase.auth.GoogleAuthProvider();
          user = cur && cur.isAnonymous ? (await cur.linkWithPopup(prov)).user : (await auth.signInWithPopup(prov)).user;
        }
      } catch (e) {
        // this Google account already has a save from another phone: switch to it
        if (e && (e.code === 'auth/credential-already-in-use' || e.code === 'auth/email-already-in-use')) {
          const c = e.credential || cred;
          if (!c) throw e;
          user = (await auth.signInWithCredential(c)).user;
        } else throw e;
      }
      Online.uid = user.uid;
      const restored = await this.pull(true);
      if (!restored) await this.push();
      return { ok: true, restored };
    } catch (e) {
      console.warn('google sign-in failed', e);
      const msg = e && /cancel/i.test(String(e.message || e)) ? 'Sign-in cancelled.' : 'Google sign-in failed: ' + ((e && (e.code || e.message)) || e);
      return { ok: false, msg };
    }
  },

  async signOut() {
    try { const FA = native(); if (FA) await FA.signOut(); } catch (e) {}
    await this.push();
    await Online.auth.signOut();
    const u = (await Online.auth.signInAnonymously()).user; Online.uid = u.uid;
  },

  // Download the cloud save. When `prefer` is set (just signed in), the better of the two saves wins;
  // otherwise the newer one wins (playing on two phones).
  async pull(prefer) {
    if (!this.account()) return false;
    try {
      const snap = await Online.db.collection('saves').doc(Online.uid).get();
      if (!snap.exists) return false;
      const d = snap.data(), cloud = JSON.parse(d.data || 'null');
      if (!cloud) return false;
      const local = Profile.p;
      const take = prefer ? score(cloud) > score(local) : (cloud.savedAt || 0) > (local.savedAt || 0) + 5000;
      if (!take) return false;
      Profile.replace(cloud);
      return true;
    } catch (e) { console.warn('cloud pull failed', e); return false; }
  },

  async push() {
    if (!this.account() || this.busy) return;
    this.busy = true;
    try {
      const p = Object.assign({}, Profile.p);
      let s = JSON.stringify(p);
      if (s.length > MAX) { p.history = (p.history || []).slice(-5); s = JSON.stringify(p); }
      if (s.length > MAX) { p.history = []; s = JSON.stringify(p); }
      await Online.db.collection('saves').doc(Online.uid).set({ data: s, level: p.level || 1, at: Online.ts() });
      this.lastPush = Date.now();
    } catch (e) { console.warn('cloud push failed', e); }
    this.busy = false;
  },

  // Called on every Profile.save(): uploads at most every 30 seconds.
  queue() {
    if (this.timer || !this.account()) return;
    this.timer = setTimeout(() => { this.timer = null; this.push(); }, 30000);
  },

  async start() {
    if (!(await Online.init())) return false;
    Profile.onSave = () => this.queue();
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.timer) { clearTimeout(this.timer); this.timer = null; this.push(); } });
    return this.pull(false);
  },
};
