/* Battle Chess rules engine: legal moves, check, castling, en passant, promotion, draws, SAN.
   Squares are 0..63 in FEN order: 0 = a8, 7 = h8, 56 = a1, 63 = h1. Pieces are FEN letters (P N B R Q K white, lowercase black). */
(function (root) {
  'use strict';
  const FILES = 'abcdefgh';
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const rf = (s) => [s >> 3, s & 7];
  const on = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8;
  const name = (s) => FILES[s & 7] + (8 - (s >> 3));
  const parse = (n) => (8 - parseInt(n[1], 10)) * 8 + FILES.indexOf(n[0]);
  const colorOf = (p) => (p ? (p < 'a' ? 'w' : 'b') : null);
  const typeOf = (p) => p.toLowerCase();

  // Precomputed step and ray tables.
  const KN = [], KG = [], RAYS_R = [], RAYS_B = [];
  for (let s = 0; s < 64; s++) {
    const [r, f] = rf(s);
    KN[s] = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]].filter(([a, b]) => on(r + a, f + b)).map(([a, b]) => (r + a) * 8 + f + b);
    KG[s] = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]].filter(([a, b]) => on(r + a, f + b)).map(([a, b]) => (r + a) * 8 + f + b);
    const ray = (dirs) => dirs.map(([a, b]) => { const out = []; let rr = r + a, ff = f + b; while (on(rr, ff)) { out.push(rr * 8 + ff); rr += a; ff += b; } return out; });
    RAYS_R[s] = ray([[-1, 0], [1, 0], [0, -1], [0, 1]]);
    RAYS_B[s] = ray([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
  }
  // Squares whose rook moving away (or being captured) removes a castling right.
  const CASTLE_MASK = { 63: 'K', 56: 'Q', 7: 'k', 0: 'q' };

  class Chess {
    constructor(fen) { this.load(fen || START); }

    load(fen) {
      const [pos, turn, cast, ep, half, full] = fen.trim().split(/\s+/);
      this.b = new Array(64).fill(null);
      let s = 0;
      for (const ch of pos) {
        if (ch === '/') continue;
        if (/\d/.test(ch)) s += parseInt(ch, 10); else this.b[s++] = ch;
      }
      this.turn = turn || 'w';
      this.castling = cast && cast !== '-' ? cast : '';
      this.ep = ep && ep !== '-' ? parse(ep) : -1;
      this.half = parseInt(half || '0', 10);
      this.full = parseInt(full || '1', 10);
      this.stack = [];
      this.sans = [];
      this.keys = [this.key()];
      this.startFen = fen;
      this.kings();
    }

    kings() { this.k = { w: this.b.indexOf('K'), b: this.b.indexOf('k') }; }

    fen() {
      let out = '';
      for (let r = 0; r < 8; r++) {
        let e = 0;
        for (let f = 0; f < 8; f++) { const p = this.b[r * 8 + f]; if (!p) e++; else { if (e) out += e; e = 0; out += p; } }
        if (e) out += e;
        if (r < 7) out += '/';
      }
      return out + ' ' + this.turn + ' ' + (this.castling || '-') + ' ' + (this.ep >= 0 ? name(this.ep) : '-') + ' ' + this.half + ' ' + this.full;
    }

    // Position identity for repetition: placement, side, castling, and en passant only when a capture is possible.
    key() { return this.b.map((p) => p || '.').join('') + this.turn + this.castling + (this.epUsable() ? this.ep : ''); }
    epUsable() {
      if (this.ep < 0) return false;
      const pawn = this.turn === 'w' ? 'P' : 'p', [r, f] = rf(this.ep), pr = this.turn === 'w' ? r + 1 : r - 1;
      return (on(pr, f - 1) && this.b[pr * 8 + f - 1] === pawn) || (on(pr, f + 1) && this.b[pr * 8 + f + 1] === pawn);
    }

    get(sq) { return this.b[typeof sq === 'string' ? parse(sq) : sq]; }

    // Is square s attacked by side c?
    attacked(s, c) {
      const b = this.b, [r, f] = rf(s), W = c === 'w';
      const P = W ? 'P' : 'p', N = W ? 'N' : 'n', K = W ? 'K' : 'k', B = W ? 'B' : 'b', R = W ? 'R' : 'r', Q = W ? 'Q' : 'q';
      const pr = W ? r + 1 : r - 1;
      if (on(pr, f - 1) && b[pr * 8 + f - 1] === P) return true;
      if (on(pr, f + 1) && b[pr * 8 + f + 1] === P) return true;
      for (const t of KN[s]) if (b[t] === N) return true;
      for (const t of KG[s]) if (b[t] === K) return true;
      for (const ray of RAYS_R[s]) for (const t of ray) { const p = b[t]; if (p) { if (p === R || p === Q) return true; break; } }
      for (const ray of RAYS_B[s]) for (const t of ray) { const p = b[t]; if (p) { if (p === B || p === Q) return true; break; } }
      return false;
    }

    inCheck(c) { c = c || this.turn; return this.attacked(this.k[c], c === 'w' ? 'b' : 'w'); }

    // Pseudo-legal moves for the side to move. capturesOnly is used by the computer player.
    pseudo(capturesOnly) {
      const b = this.b, us = this.turn, them = us === 'w' ? 'b' : 'w', out = [];
      const add = (from, to, piece, flag, captured) => {
        if (typeOf(piece) === 'p' && (to < 8 || to >= 56)) {
          for (const pr of 'qrbn') out.push({ from, to, piece, captured, flag, promo: us === 'w' ? pr.toUpperCase() : pr });
        } else out.push({ from, to, piece, captured, flag });
      };
      for (let s = 0; s < 64; s++) {
        const p = b[s];
        if (!p || colorOf(p) !== us) continue;
        const t = typeOf(p);
        if (t === 'p') {
          const dir = us === 'w' ? -8 : 8, [r, f] = rf(s), startRank = us === 'w' ? 6 : 1;
          const one = s + dir;
          if (!capturesOnly || one < 8 || one >= 56) {
            if (one >= 0 && one < 64 && !b[one]) {
              add(s, one, p, 'n');
              if (!capturesOnly && r === startRank && !b[one + dir]) add(s, one + dir, p, 'b');
            }
          }
          for (const df of [-1, 1]) {
            const rr = r + (us === 'w' ? -1 : 1), ff = f + df;
            if (!on(rr, ff)) continue;
            const to = rr * 8 + ff;
            if (b[to] && colorOf(b[to]) === them) add(s, to, p, 'c', b[to]);
            else if (to === this.ep) add(s, to, p, 'e', us === 'w' ? 'p' : 'P');
          }
        } else if (t === 'n' || t === 'k') {
          for (const to of (t === 'n' ? KN : KG)[s]) {
            const q = b[to];
            if (!q) { if (!capturesOnly) add(s, to, p, 'n'); } else if (colorOf(q) === them) add(s, to, p, 'c', q);
          }
          if (t === 'k' && !capturesOnly) this.castles(s, p, out);
        } else {
          const rays = t === 'r' ? RAYS_R[s] : t === 'b' ? RAYS_B[s] : RAYS_R[s].concat(RAYS_B[s]);
          for (const ray of rays) for (const to of ray) {
            const q = b[to];
            if (!q) { if (!capturesOnly) add(s, to, p, 'n'); continue; }
            if (colorOf(q) === them) add(s, to, p, 'c', q);
            break;
          }
        }
      }
      return out;
    }

    castles(s, p, out) {
      const us = this.turn, them = us === 'w' ? 'b' : 'w', b = this.b, c = this.castling;
      const home = us === 'w' ? 60 : 4;
      if (s !== home || this.attacked(s, them)) return;
      const K = us === 'w' ? 'K' : 'k', Q = us === 'w' ? 'Q' : 'q', R = us === 'w' ? 'R' : 'r';
      if (c.includes(K) && b[s + 3] === R && !b[s + 1] && !b[s + 2] && !this.attacked(s + 1, them) && !this.attacked(s + 2, them)) out.push({ from: s, to: s + 2, piece: p, flag: 'k' });
      if (c.includes(Q) && b[s - 4] === R && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.attacked(s - 1, them) && !this.attacked(s - 2, them)) out.push({ from: s, to: s - 2, piece: p, flag: 'q' });
    }

    // Low-level make/unmake without SAN or repetition keys (fast path for search).
    make(m) {
      const b = this.b, us = this.turn;
      this.stack.push({ m, castling: this.castling, ep: this.ep, half: this.half });
      b[m.from] = null;
      if (m.flag === 'e') b[m.to + (us === 'w' ? 8 : -8)] = null;
      b[m.to] = m.promo || m.piece;
      if (m.flag === 'k') { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = null; }
      if (m.flag === 'q') { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = null; }
      if (typeOf(m.piece) === 'k') { this.k[us] = m.to; this.castling = this.castling.replace(us === 'w' ? /[KQ]/g : /[kq]/g, ''); }
      if (this.castling) {
        const a = CASTLE_MASK[m.from], z = CASTLE_MASK[m.to];
        if (a) this.castling = this.castling.replace(a, '');
        if (z) this.castling = this.castling.replace(z, '');
      }
      this.ep = m.flag === 'b' ? (m.from + m.to) >> 1 : -1;
      this.half = typeOf(m.piece) === 'p' || m.captured ? 0 : this.half + 1;
      if (us === 'b') this.full++;
      this.turn = us === 'w' ? 'b' : 'w';
    }

    unmake() {
      const u = this.stack.pop(), m = u.m, b = this.b;
      this.turn = this.turn === 'w' ? 'b' : 'w';
      const us = this.turn;
      if (us === 'b') this.full--;
      this.castling = u.castling; this.ep = u.ep; this.half = u.half;
      b[m.from] = m.piece;
      b[m.to] = null;
      if (m.flag === 'c') b[m.to] = m.captured;
      if (m.flag === 'e') b[m.to + (us === 'w' ? 8 : -8)] = m.captured;
      if (m.flag === 'k') { b[m.to + 1] = b[m.to - 1]; b[m.to - 1] = null; }
      if (m.flag === 'q') { b[m.to - 2] = b[m.to + 1]; b[m.to + 1] = null; }
      if (typeOf(m.piece) === 'k') this.k[us] = m.from;
      return m;
    }

    legal(capturesOnly) {
      const us = this.turn, out = [];
      for (const m of this.pseudo(capturesOnly)) {
        this.make(m);
        if (!this.attacked(this.k[us], this.turn)) out.push(m);
        this.unmake();
      }
      return out;
    }

    // Public move list with SAN and square names. opts.square limits to one origin square.
    moves(opts) {
      opts = opts || {};
      let list = this.legal();
      if (opts.square != null) { const s = typeof opts.square === 'string' ? parse(opts.square) : opts.square; list = list.filter((m) => m.from === s); }
      return list.map((m) => this.decorate(m, list));
    }

    decorate(m, all) {
      const out = Object.assign({}, m, { fromName: name(m.from), toName: name(m.to) });
      out.san = this.san(m, all || this.legal());
      out.uci = name(m.from) + name(m.to) + (m.promo ? m.promo.toLowerCase() : '');
      return out;
    }

    san(m, all) {
      let s;
      if (m.flag === 'k') s = 'O-O';
      else if (m.flag === 'q') s = 'O-O-O';
      else {
        const t = typeOf(m.piece), cap = m.flag === 'c' || m.flag === 'e';
        if (t === 'p') s = (cap ? FILES[m.from & 7] + 'x' : '') + name(m.to) + (m.promo ? '=' + m.promo.toUpperCase() : '');
        else {
          const rivals = all.filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
          let dis = '';
          if (rivals.length) {
            const sameFile = rivals.some((o) => (o.from & 7) === (m.from & 7)), sameRank = rivals.some((o) => o.from >> 3 === m.from >> 3);
            if (!sameFile) dis = FILES[m.from & 7]; else if (!sameRank) dis = String(8 - (m.from >> 3)); else dis = name(m.from);
          }
          s = t.toUpperCase() + dis + (cap ? 'x' : '') + name(m.to);
        }
      }
      this.make(m);
      if (this.inCheck()) s += this.legal().length ? '+' : '#';
      this.unmake();
      return s;
    }

    // Play a move given as {from, to, promo} (names or indexes), a UCI string, or SAN. Returns the decorated move or null.
    move(x) {
      const list = this.legal();
      let m = null;
      if (typeof x === 'string') {
        const clean = x.replace(/[+#?!]/g, '');
        m = list.find((o) => this.san(o, list).replace(/[+#]/g, '') === clean) ||
          list.find((o) => name(o.from) + name(o.to) + (o.promo ? o.promo.toLowerCase() : '') === x.toLowerCase());
      } else {
        const from = typeof x.from === 'string' ? parse(x.from) : x.from, to = typeof x.to === 'string' ? parse(x.to) : x.to;
        const promo = (x.promo || 'q').toLowerCase();
        m = list.find((o) => o.from === from && o.to === to && (!o.promo || o.promo.toLowerCase() === promo));
      }
      if (!m) return null;
      const d = this.decorate(m, list);
      this.make(m);
      this.sans.push(d.san);
      this.keys.push(this.key());
      return d;
    }

    undo() {
      if (!this.stack.length) return null;
      this.keys.pop(); this.sans.pop();
      return this.unmake();
    }

    history() { return this.sans.slice(); }

    insufficient() {
      const minors = [], others = [];
      this.b.forEach((p, s) => { if (!p || typeOf(p) === 'k') return; const t = typeOf(p); if (t === 'b' || t === 'n') minors.push({ t, s, c: colorOf(p) }); else others.push(p); });
      if (others.length) return false;
      if (minors.length <= 1) return true;
      // Only bishops, all on the same square colour.
      if (minors.every((x) => x.t === 'b')) { const shade = (s) => ((s >> 3) + (s & 7)) & 1; return minors.every((x) => shade(x.s) === shade(minors[0].s)); }
      return false;
    }

    repetitions() { const k = this.keys[this.keys.length - 1]; return this.keys.filter((x) => x === k).length; }

    // Game state: { over, result: '1-0'|'0-1'|'1/2-1/2'|null, reason }
    status() {
      const n = this.legal().length;
      if (!n) {
        if (this.inCheck()) return { over: true, result: this.turn === 'w' ? '0-1' : '1-0', reason: 'checkmate', winner: this.turn === 'w' ? 'b' : 'w' };
        return { over: true, result: '1/2-1/2', reason: 'stalemate' };
      }
      if (this.insufficient()) return { over: true, result: '1/2-1/2', reason: 'insufficient material' };
      if (this.half >= 100) return { over: true, result: '1/2-1/2', reason: '50-move rule' };
      if (this.repetitions() >= 3) return { over: true, result: '1/2-1/2', reason: 'threefold repetition' };
      return { over: false, result: null, reason: null, check: this.inCheck() };
    }

    perft(d) {
      if (!d) return 1;
      let n = 0;
      for (const m of this.legal()) { this.make(m); n += d === 1 ? 1 : this.perft(d - 1); this.unmake(); }
      return n;
    }
  }

  Chess.START = START;
  Chess.squareName = name;
  Chess.parseSquare = parse;
  Chess.colorOf = colorOf;
  if (typeof module !== 'undefined' && module.exports) module.exports = Chess; else root.Chess = Chess;
})(typeof self !== 'undefined' ? self : this);
