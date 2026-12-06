// Move animations and capture battles: the attacker charges, both sides cry out, steel clashes, the crowd roars
// and the defeated piece falls. Classic wooden pieces shatter instead.
import * as THREE from 'three';
import { sqToXZ } from './arena.js';
import { Audio } from './audio.js';
import { raceById } from './races.js';

// Waits in game time, so slow motion stretches the wait.
function wait(arena, sec) {
  return new Promise((res) => {
    let t = 0;
    const u = arena.addUpdater((dt) => { t += dt; if (t >= sec) { arena.removeUpdater(u); res(); } });
  });
}
// Runs fn(k) for k from 0 to 1 over sec seconds of game time.
function tween(arena, sec, fn, ease) {
  ease = ease || ((k) => k);
  return new Promise((res) => {
    let t = 0;
    const u = arena.addUpdater((dt) => { t += dt; const k = Math.min(1, t / sec); fn(ease(k)); if (k >= 1) { arena.removeUpdater(u); res(); } });
  });
}
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const easeOut = (k) => 1 - (1 - k) * (1 - k);
const TILE = 0.44;

// ---------------------------------------------------------------- effects
function sparks(arena, pos, color, n) {
  n = n || 40;
  const geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) {
    p.set([pos.x, pos.y, pos.z], i * 3);
    const a = Math.random() * Math.PI * 2, up = Math.random() * 3 + 1, s = Math.random() * 3 + 1.5;
    v.push([Math.cos(a) * s, up, Math.sin(a) * s]);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const mat = new THREE.PointsMaterial({ color: color || '#ffd27a', size: 0.09, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const pts = new THREE.Points(geo, mat); arena.fxLayer.add(pts);
  const light = new THREE.PointLight(color || '#ffcc66', 6, 4); light.position.copy(pos); arena.fxLayer.add(light);
  let t = 0;
  const u = arena.addUpdater((dt) => {
    t += dt;
    for (let i = 0; i < n; i++) { v[i][1] -= 9 * dt; p[i * 3] += v[i][0] * dt; p[i * 3 + 1] = Math.max(TILE, p[i * 3 + 1] + v[i][1] * dt); p[i * 3 + 2] += v[i][2] * dt; }
    geo.attributes.position.needsUpdate = true;
    mat.opacity = Math.max(0, 1 - t / 0.7); light.intensity = Math.max(0, 6 - t * 30);
    if (t > 0.7) { arena.removeUpdater(u); pts.removeFromParent(); light.removeFromParent(); geo.dispose(); mat.dispose(); }
  });
}

function dust(arena, pos) {
  const n = 18, group = new THREE.Group(); arena.fxLayer.add(group);
  const mat = new THREE.MeshBasicMaterial({ color: '#c9b89a', transparent: true, opacity: 0.6, depthWrite: false });
  const parts = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.08 + Math.random() * 0.08, 6, 4), mat);
    const a = (i / n) * Math.PI * 2; m.position.set(pos.x, TILE + 0.05, pos.z); group.add(m);
    parts.push({ m, vx: Math.cos(a) * 1.2, vz: Math.sin(a) * 1.2 });
  }
  let t = 0;
  const u = arena.addUpdater((dt) => {
    t += dt;
    parts.forEach((q) => { q.m.position.x += q.vx * dt; q.m.position.z += q.vz * dt; q.m.position.y += 0.4 * dt; q.m.scale.setScalar(1 + t * 2); });
    mat.opacity = Math.max(0, 0.6 - t * 0.7);
    if (t > 0.9) { arena.removeUpdater(u); group.removeFromParent(); }
  });
}

// Breaks a classic piece into flying shards.
function shatter(arena, piece) {
  const pos = piece.group.position, white = piece.white;
  const mat = new THREE.MeshStandardMaterial({ color: white ? '#f3e6cc' : '#2b2422', roughness: 0.4, transparent: true });
  const shards = [];
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.05 + Math.random() * 0.09), mat);
    m.position.set(pos.x + (Math.random() - 0.5) * 0.3, TILE + Math.random() * 0.9, pos.z + (Math.random() - 0.5) * 0.3);
    m.castShadow = true; arena.fxLayer.add(m);
    const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2.5;
    shards.push({ m, v: new THREE.Vector3(Math.cos(a) * s, 2 + Math.random() * 3, Math.sin(a) * s), r: new THREE.Vector3(Math.random() * 9, Math.random() * 9, 0) });
  }
  piece.group.visible = false;
  let t = 0;
  const u = arena.addUpdater((dt) => {
    t += dt;
    shards.forEach((s) => {
      s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt);
      if (s.m.position.y < TILE + 0.04) { s.m.position.y = TILE + 0.04; s.v.y *= -0.3; s.v.x *= 0.6; s.v.z *= 0.6; }
      s.m.rotation.x += s.r.x * dt; s.m.rotation.y += s.r.y * dt;
    });
    if (t > 1.2) mat.opacity = Math.max(0, 1 - (t - 1.2) * 1.5);
    if (t > 2) { arena.removeUpdater(u); shards.forEach((s) => { s.m.removeFromParent(); s.m.geometry.dispose(); }); }
  });
}

// ---------------------------------------------------------------- movement
function moveDuration(dist, speed) { return Math.max(0.28, dist / speed); }

// Slides, runs or leaps a piece to a point. hop: arc through the air (knights and classic pieces).
export async function travel(arena, piece, x, z, opts) {
  opts = opts || {};
  const g = piece.group, x0 = g.position.x, z0 = g.position.z, dist = Math.hypot(x - x0, z - z0);
  if (dist < 1e-3) return;
  const animated = piece.hasRole('run') && !opts.hop;
  const dur = moveDuration(dist, opts.speed || (animated ? 3.2 : 5));
  piece.faceToward(x, z);
  if (animated) piece.play('run', { speed: opts.runSpeed || 1.1 });
  const height = opts.hop ? Math.min(1.4, 0.35 + dist * 0.25) : 0;
  await tween(arena, dur, (k) => {
    g.position.x = x0 + (x - x0) * k; g.position.z = z0 + (z - z0) * k;
    g.position.y = TILE + Math.sin(k * Math.PI) * height;
  }, animated ? (k) => k : easeInOut);
  g.position.y = TILE;
  if (!opts.keepRunning && animated) piece.play('idle', { fade: 0.25 });
}

export async function moveTo(arena, piece, sq, opts) {
  opts = opts || {};
  const { x, z } = sqToXZ(sq);
  const hop = piece.type === 'n' || !piece.hasRole('run');
  await travel(arena, piece, x, z, { hop, speed: opts.fast ? 9 : undefined });
  if (hop) { Audio.tap(piece.type === 'k' || piece.type === 'q'); dust(arena, { x, z }); }
  piece.sq = sq; piece.group.userData.sq = sq;
  piece.restFacing();
}

// ---------------------------------------------------------------- the battle
// mode: 'full' (cinematic), 'quick' (short fight, no camera move) or 'off' (piece simply removed).
export async function battle(arena, attacker, victim, toSq, mode, opts) {
  opts = opts || {};
  const vx = victim.group.position.x, vz = victim.group.position.z;
  const { x: tx, z: tz } = sqToXZ(toSq);
  victim.group.userData.dying = true;
  const aRace = raceById(attacker.raceId), vRace = raceById(victim.raceId);
  if (mode === 'off') {
    victim.dispose();
    await moveTo(arena, attacker, toSq, { fast: true });
    Audio.clash();
    return;
  }
  const full = mode === 'full';
  const ax = attacker.group.position.x, az = attacker.group.position.z;
  const ang = Math.atan2(vx - ax, vz - az);
  const dist = Math.hypot(vx - ax, vz - az);
  // Camera: look across the line of attack from the side, close in.
  if (full) {
    const mid = new THREE.Vector3((ax + vx) / 2, 0.9, (az + vz) / 2);
    const side = arena.side === 'w' ? 0 : Math.PI;
    let off = ang + Math.PI / 2 - side; // perpendicular to the attack
    while (off > Math.PI) off -= Math.PI * 2; while (off < -Math.PI) off += Math.PI * 2;
    if (Math.abs(off) > Math.PI / 2) off += off > 0 ? -Math.PI : Math.PI; // stay on the player's half
    arena.focus(mid, Math.max(5.2, 3.6 + dist * 0.6), 1.1, off * 0.85);
    Audio.duck(true);
  }
  arena.roar(0.7);
  Audio.cry(aRace.cry || 'human', { vol: 0.95 });
  if (full) setTimeout(() => Audio.roar(false), 250);
  victim.faceToward(ax, az);
  if (victim.hasRole('block') && full) setTimeout(() => victim.play('block', { once: true }), 300);

  // Classic pieces: a quick lunge and a shatter.
  if (attacker.raceId === 'classic' || !attacker.hasRole('attack')) {
    const stop = Math.max(0, dist - 0.55);
    await travel(arena, attacker, ax + Math.sin(ang) * stop, az + Math.cos(ang) * stop, { hop: !attacker.hasRole('run'), keepRunning: true });
    if (attacker.hasRole('attack')) attacker.play('attack', { once: true });
    else await tween(arena, 0.12, (k) => { attacker.body.rotation.x = 0.35 * k; });
    Audio.clash(); sparks(arena, new THREE.Vector3(vx, 0.9, vz)); arena.shake(0.25);
    if (full) { arena.timeScale = 0.4; }
    await finishVictim(arena, victim, vRace, full);
    attacker.body.rotation.x = 0;
    arena.timeScale = 1;
    await settle(arena, attacker, toSq, tx, tz, full);
    return;
  }

  // Charge to striking distance.
  const reach = 0.72;
  const stop = Math.max(0, dist - reach);
  if (stop > 0.05) await travel(arena, attacker, ax + Math.sin(ang) * stop, az + Math.cos(ang) * stop, { hop: attacker.type === 'n' && !attacker.hasRole('run'), keepRunning: false, speed: full ? 3.4 : 5.5, runSpeed: full ? 1.2 : 1.5 });
  attacker.face(ang);

  const strike = async (who, target, role, heavy) => {
    const d = who.play(role, { once: true, speed: full ? 1 : 1.4 }) || 0.6;
    Audio.swing();
    await wait(arena, d * 0.42);
    Audio.clash(); Audio.playSet('grunt', { vol: 0.5 });
    const hp = new THREE.Vector3((who.group.position.x + target.group.position.x) / 2, 0.85, (who.group.position.z + target.group.position.z) / 2);
    sparks(arena, hp, heavy ? '#ffb347' : '#ffe08a', heavy ? 60 : 30);
    arena.shake(heavy ? 0.35 : 0.15);
    return d;
  };

  if (full) {
    // Exchange: attacker strikes, defender blocks or is hit, defender counters, then the killing blow.
    let d = await strike(attacker, victim, 'attack', false);
    if (victim.hasRole('hit')) victim.play('hit', { once: true });
    Audio.playSet('hurt', { vol: 0.5 });
    await wait(arena, d * 0.5);
    if (victim.hasRole('attack') && Math.random() < 0.75) {
      Audio.cry(vRace.cry || 'human', { vol: 0.7 });
      d = await strike(victim, attacker, victim.hasRole('attack2') ? 'attack2' : 'attack', false);
      if (attacker.hasRole('block')) attacker.play('block', { once: true }); else if (attacker.hasRole('hit')) attacker.play('hit', { once: true });
      await wait(arena, d * 0.5);
    }
    // Killing blow in slow motion.
    Audio.cry(aRace.cry || 'human', { vol: 1 });
    const finisher = attacker.hasRole('attack2') ? 'attack2' : 'attack';
    const fd = attacker.play(finisher, { once: true }) || 0.6;
    Audio.swing();
    await wait(arena, fd * 0.35);
    arena.timeScale = 0.3;
    await wait(arena, fd * 0.1);
    Audio.clash(); Audio.playSet('hit', { vol: 1 });
    sparks(arena, new THREE.Vector3(vx, 0.9, vz), '#ff9a3c', 80);
    arena.shake(0.5);
    arena.roar(1); Audio.roar(true);
    await finishVictim(arena, victim, vRace, true);
    arena.timeScale = 1;
  } else {
    await strike(attacker, victim, 'attack', true);
    arena.roar(0.9); Audio.roar(false);
    await finishVictim(arena, victim, vRace, false);
  }
  await settle(arena, attacker, toSq, tx, tz, full);
}

async function finishVictim(arena, victim, vRace, full) {
  Audio.death(vRace.cry || 'human', { vol: 0.9 });
  if (victim.raceId === 'classic' || !victim.hasRole('death')) {
    if (victim.raceId === 'classic') { shatter(arena, victim); await wait(arena, 0.5); victim.dispose(); return; }
    // Models with no death clip topple over.
    await tween(arena, 0.45, (k) => { victim.body.rotation.x = -k * Math.PI / 2; victim.body.position.y = -k * 0.1; }, easeOut);
  } else {
    victim.dead = true;
    const d = victim.play('death', { once: true, thenIdle: false, speed: full ? 1 : 1.5 });
    await wait(arena, Math.min(d, full ? 1.6 : 1));
  }
  arena.timeScale = 1;
  dust(arena, victim.group.position);
  await tween(arena, full ? 0.6 : 0.35, (k) => { victim.setOpacity(1 - k); victim.group.position.y = TILE - k * 0.3; });
  victim.dispose();
}

async function settle(arena, attacker, toSq, tx, tz, full) {
  if (full && attacker.hasRole('cheer') && Math.random() < 0.6) { const d = attacker.play('cheer', { once: true }); await wait(arena, Math.min(d, 1.2)); }
  await travel(arena, attacker, tx, tz, { hop: !attacker.hasRole('run'), speed: 3 });
  attacker.sq = toSq; attacker.group.userData.sq = toSq;
  attacker.restFacing();
  if (full) { arena.resetFocus(); Audio.duck(false); }
}

// Pieces cheer at the end of the game (winners) or fall (the losing king).
export function celebrate(pieces, winner) {
  pieces.forEach((p) => {
    if (winner && (p.white ? 'w' : 'b') === winner) { if (p.hasRole('cheer')) setTimeout(() => p.play('cheer', { once: false }), Math.random() * 600); }
  });
}
