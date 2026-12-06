// Capture battles. Each matchup has its own choreography (pawns stab, knights charge, bishops cast, rooks smash,
// queens strike in a flurry, kings deliver one royal blow), filmed by a cinematic camera, with ragdoll deaths,
// flying weapons, blood or bone dust, battle scars on the board, underdog moments, duel music and finishing moves.
import * as THREE from 'three';
import { sqToXZ } from './arena.js';
import { Audio } from './audio.js';
import { raceById } from './races.js';
import { finisherOf } from './finishers.js';

const TILE = 0.44;
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 4 };
const rand = (a, b) => a + Math.random() * (b - a);
const easeInOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const easeOut = (k) => 1 - (1 - k) * (1 - k);
const vib = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };

// Shared state: skip requests and the player's options.
export const BattleState = { active: false, skipping: false, gore: true, vibrate: true };
export function skipBattle(arena) {
  if (!BattleState.active || BattleState.skipping) return;
  BattleState.skipping = true; arena.timeScale = 6; arena.resetFocus(); Audio.duel(false); Audio.duck(false);
}
const S = (fn) => { if (!BattleState.skipping) fn(); }; // sounds and shakes are dropped while skipping

// ---------------------------------------------------------------- timing helpers (game time, so slow motion stretches them)
function wait(arena, sec) {
  return new Promise((res) => { let t = 0; const u = arena.addUpdater((dt) => { t += dt; if (t >= sec) { arena.removeUpdater(u); res(); } }); });
}
function tween(arena, sec, fn, ease) {
  ease = ease || ((k) => k);
  return new Promise((res) => { let t = 0; const u = arena.addUpdater((dt) => { t += dt; const k = Math.min(1, t / sec); fn(ease(k)); if (k >= 1) { arena.removeUpdater(u); res(); } }); });
}
async function slowmo(arena, scale, sec) { if (BattleState.skipping) return; arena.timeScale = scale; await wait(arena, sec * scale); if (!BattleState.skipping) arena.timeScale = 1; }

// ---------------------------------------------------------------- scars: things left on the board after a fight
function scarLayer(arena) {
  if (!arena.scars || !arena.scars.parent) { arena.scars = new THREE.Group(); arena.fxLayer.add(arena.scars); }
  return arena.scars;
}
export function clearScars(arena) { if (arena.scars) { arena.scars.removeFromParent(); arena.scars = null; } }
function trimScars(arena) { const L = scarLayer(arena); while (L.children.length > 60) L.remove(L.children[0]); }

// ---------------------------------------------------------------- effects
function bloodOf(race) {
  const id = race.id;
  if (['undead', 'spirits'].includes(id)) return { color: '#d9d2bd', splat: '#bdb49a', kind: 'dust' };
  if (['robots'].includes(id)) return { color: '#1e1e1e', splat: '#151515', kind: 'oil' };
  if (['slimes', 'fungal', 'aliens', 'swarm'].includes(id)) return { color: '#58d04a', splat: '#3a9a2a', kind: 'goo' };
  if (['demons'].includes(id)) return { color: '#ff6a1a', splat: '#3a1208', kind: 'ember' };
  if (id === 'classic') return { color: '#d8c8a0', splat: '#8a7a60', kind: 'dust' };
  return { color: '#8a0b0b', splat: '#5a0606', kind: 'blood' };
}

function burst(arena, pos, opts) {
  const n = opts.n || 40, color = opts.color || '#ffd27a', grav = opts.grav == null ? 9 : opts.grav, life = opts.life || 0.7, spread = opts.spread || 3, dir = opts.dir;
  const geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) {
    p.set([pos.x, pos.y, pos.z], i * 3);
    let vx = rand(-1, 1) * spread, vz = rand(-1, 1) * spread;
    if (dir) { vx = dir.x * rand(1.5, 4) + rand(-1, 1); vz = dir.z * rand(1.5, 4) + rand(-1, 1); }
    v.push([vx, rand(opts.upMin || 1, opts.upMax || 4), vz]);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const mat = new THREE.PointsMaterial({ color, size: opts.size || 0.09, transparent: true, depthWrite: false, blending: opts.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat); arena.fxLayer.add(pts);
  let light = null;
  if (opts.light) { light = new THREE.PointLight(opts.light, 7, 5); light.position.copy(pos); arena.fxLayer.add(light); }
  let t = 0;
  const u = arena.addUpdater((dt) => {
    t += dt;
    for (let i = 0; i < n; i++) { v[i][1] -= grav * dt; p[i * 3] += v[i][0] * dt; p[i * 3 + 1] = Math.max(TILE + 0.01, p[i * 3 + 1] + v[i][1] * dt); p[i * 3 + 2] += v[i][2] * dt; }
    geo.attributes.position.needsUpdate = true;
    mat.opacity = Math.max(0, 1 - t / life); if (light) light.intensity = Math.max(0, 7 - t * 35);
    if (t > life) { arena.removeUpdater(u); pts.removeFromParent(); if (light) light.removeFromParent(); geo.dispose(); mat.dispose(); }
  });
}
const sparks = (arena, pos, heavy) => burst(arena, pos, { n: heavy ? 70 : 35, color: heavy ? '#ffb347' : '#ffe08a', light: '#ffcc66', size: 0.08 });

function dust(arena, pos, big) {
  const n = big ? 30 : 16, group = new THREE.Group(); arena.fxLayer.add(group);
  const mat = new THREE.MeshBasicMaterial({ color: '#c9b89a', transparent: true, opacity: 0.55, depthWrite: false });
  const parts = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(rand(0.07, big ? 0.2 : 0.14), 6, 4), mat);
    const a = (i / n) * Math.PI * 2; m.position.set(pos.x, TILE + 0.05, pos.z); group.add(m);
    parts.push({ m, vx: Math.cos(a) * (big ? 2 : 1.2), vz: Math.sin(a) * (big ? 2 : 1.2) });
  }
  let t = 0;
  const u = arena.addUpdater((dt) => {
    t += dt;
    parts.forEach((q) => { q.m.position.x += q.vx * dt; q.m.position.z += q.vz * dt; q.m.position.y += 0.4 * dt; q.m.scale.setScalar(1 + t * 2); q.vx *= 0.97; q.vz *= 0.97; });
    mat.opacity = Math.max(0, 0.55 - t * 0.6);
    if (t > 1) { arena.removeUpdater(u); group.removeFromParent(); }
  });
}

function shockwave(arena, pos, color, size) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.32, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(pos.x, TILE + 0.03, pos.z); arena.fxLayer.add(m);
  tween(arena, 0.6, (k) => { m.scale.setScalar(1 + k * (size || 6)); m.material.opacity = 0.9 * (1 - k); }, easeOut).then(() => m.removeFromParent());
}

// Blood (or bone dust, oil, goo) spray toward dir, plus splats that stay on the board.
function bleed(arena, pos, dir, race, amount) {
  const b = bloodOf(race);
  if (!BattleState.gore && b.kind === 'blood') { dust(arena, pos); return; }
  burst(arena, new THREE.Vector3(pos.x, 0.85, pos.z), { n: 26 * amount, color: b.color, additive: b.kind === 'ember', size: 0.07, dir, grav: 12, life: 0.8, upMin: 0.5, upMax: 2.5 });
  const L = scarLayer(arena);
  for (let i = 0; i < 2 + amount * 2; i++) {
    const r = rand(0.05, 0.16);
    const s = new THREE.Mesh(new THREE.CircleGeometry(r, 10), new THREE.MeshBasicMaterial({ color: b.splat, transparent: true, opacity: rand(0.6, 0.85), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    s.rotation.x = -Math.PI / 2; s.scale.set(rand(0.8, 1.6), 1, 1);
    s.position.set(pos.x + dir.x * rand(0, 0.6) + rand(-0.2, 0.2), TILE + 0.008, pos.z + dir.z * rand(0, 0.6) + rand(-0.2, 0.2));
    s.renderOrder = 1; L.add(s);
  }
  trimScars(arena);
}

// A scorched crater with loose rocks: left behind by heavy blows.
function crater(arena, pos, color) {
  const L = scarLayer(arena);
  const c = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: color || '#1a1410', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  c.rotation.x = -Math.PI / 2; c.position.set(pos.x, TILE + 0.007, pos.z); c.renderOrder = 1; L.add(c);
  const rockM = new THREE.MeshStandardMaterial({ color: '#6b6258', roughness: 0.9 });
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.03, 0.07)), rockM); r.castShadow = true;
    const a = rand(0, Math.PI * 2), d = rand(0.25, 0.45); r.position.set(pos.x + Math.cos(a) * d, TILE + 0.03, pos.z + Math.sin(a) * d); r.rotation.set(rand(0, 3), rand(0, 3), 0); L.add(r);
  }
  trimScars(arena);
}

// Simple rigid-body flight for anything knocked loose: bounces on the board, then rests (and stays as a scar).
function fling(arena, obj, vel, spin, opts) {
  opts = opts || {};
  const floor = opts.floor == null ? TILE + 0.03 : opts.floor;
  let t = 0, rested = false;
  return new Promise((res) => {
    const u = arena.addUpdater((dt) => {
      t += dt;
      vel.y -= 9.8 * dt; obj.position.addScaledVector(vel, dt);
      obj.rotation.x += spin.x * dt; obj.rotation.y += spin.y * dt; obj.rotation.z += spin.z * dt;
      if (obj.position.y < floor) {
        obj.position.y = floor; vel.y *= -0.32; vel.x *= 0.55; vel.z *= 0.55; spin.multiplyScalar(0.5);
        if (Math.abs(vel.y) < 0.4) { vel.y = 0; if (vel.lengthSq() < 0.02) rested = true; }
      }
      // Stay on the board.
      obj.position.x = THREE.MathUtils.clamp(obj.position.x, -4.4, 4.4); obj.position.z = THREE.MathUtils.clamp(obj.position.z, -4.4, 4.4);
      if (rested || t > (opts.max || 2.2)) { arena.removeUpdater(u); res(); }
    });
  });
}

// Weapons, shields and helmets fly off the fallen and stay on the board.
function shedGear(arena, piece, dir, power) {
  if (!piece.gear || !piece.gear.length) return;
  piece.model.updateMatrixWorld(true);
  const L = scarLayer(arena);
  for (const g of piece.gear) {
    if (!g.visible) continue;
    let mesh;
    if (g.isSkinnedMesh) { // skinned gear: copy its look as a plain mesh at the same place
      mesh = new THREE.Mesh(g.geometry, g.material);
    } else mesh = g.clone();
    const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), ws = new THREE.Vector3();
    g.matrixWorld.decompose(wp, wq, ws);
    mesh.position.copy(wp); mesh.quaternion.copy(wq); mesh.scale.copy(ws); mesh.castShadow = true;
    if (g.isSkinnedMesh) { mesh.position.y = Math.max(mesh.position.y, TILE + 0.4); }
    g.visible = false; L.add(mesh);
    const v = new THREE.Vector3(dir.x * rand(1, 2.5) * power + rand(-0.8, 0.8), rand(2.5, 4.5), dir.z * rand(1, 2.5) * power + rand(-0.8, 0.8));
    fling(arena, mesh, v, new THREE.Vector3(rand(-12, 12), rand(-8, 8), rand(-12, 12)), { floor: TILE + 0.04 });
  }
  trimScars(arena);
}

// A broken blade left on the board, for armies without separate weapon models.
function brokenBlade(arena, pos, dir) {
  const L = scarLayer(arena), g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#c8ccd2', metalness: 0.8, roughness: 0.3 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.26, 0.012), steel); blade.position.y = 0.13;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.03), new THREE.MeshStandardMaterial({ color: '#8a6a2a', metalness: 0.6 }));
  g.add(blade, guard); g.position.set(pos.x, 0.9, pos.z); g.traverse((o) => { o.castShadow = true; }); L.add(g);
  fling(arena, g, new THREE.Vector3(dir.x * 2 + rand(-1, 1), 3, dir.z * 2 + rand(-1, 1)), new THREE.Vector3(rand(-10, 10), rand(-6, 6), rand(-10, 10)));
  trimScars(arena);
}

// Classic pieces shatter into shards.
function shatter(arena, piece) {
  const pos = piece.group.position, white = piece.white;
  const mat = new THREE.MeshStandardMaterial({ color: white ? '#f3e6cc' : '#2b2422', roughness: 0.4 });
  const L = scarLayer(arena);
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(new THREE.TetrahedronGeometry(rand(0.04, 0.12)), mat);
    m.position.set(pos.x + rand(-0.15, 0.15), TILE + rand(0.1, 0.9), pos.z + rand(-0.15, 0.15)); m.castShadow = true;
    (i < 8 ? L : arena.fxLayer).add(m); // a few shards stay on the board
    const a = rand(0, Math.PI * 2), s = rand(1, 3.5);
    fling(arena, m, new THREE.Vector3(Math.cos(a) * s, rand(2, 5), Math.sin(a) * s), new THREE.Vector3(rand(-9, 9), rand(-9, 9), 0)).then(() => { if (i >= 8) m.removeFromParent(); });
  }
  piece.group.visible = false;
}

// A glowing spell bolt (bishops, mages, ranged attackers).
function projectile(arena, from, to, color) {
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true }));
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.35, depthWrite: false }));
  const light = new THREE.PointLight(color, 5, 4);
  const g = new THREE.Group(); g.add(orb, halo, light); arena.fxLayer.add(g);
  const d = from.distanceTo(to);
  let last = 0;
  return tween(arena, Math.max(0.35, d / 6), (k) => {
    g.position.lerpVectors(from, to, k); g.position.y += Math.sin(k * Math.PI) * 0.5;
    halo.scale.setScalar(1 + Math.sin(k * 30) * 0.2);
    if (k - last > 0.08) { last = k; burst(arena, g.position.clone(), { n: 6, color, grav: 0, life: 0.35, spread: 0.4, upMin: -0.2, upMax: 0.3, size: 0.06 }); }
  }).then(() => g.removeFromParent());
}

// ---------------------------------------------------------------- finishing moves
export async function finisher(arena, style, color, pos, attackerPos) {
  const P = new THREE.Vector3(pos.x, TILE, pos.z), add = (m) => { arena.fxLayer.add(m); return m; };
  const glowMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o == null ? 0.8 : o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  S(() => { arena.shake(0.6); vib([60, 40, 120]); });
  if (style === 'smite' || style === 'moonfall') {
    const beam = add(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 14, 24, 1, true), glowMat(color)));
    beam.position.set(P.x, 7, P.z);
    burst(arena, P.clone().setY(0.8), { n: 80, color, light: color, spread: 2.5, size: 0.1 });
    shockwave(arena, P, color, 8);
    await tween(arena, 0.9, (k) => { beam.material.opacity = 0.85 * (1 - k); beam.scale.set(1 + k, 1, 1 + k); });
    beam.removeFromParent();
  } else if (style === 'rage' || style === 'quake') {
    for (let i = 0; i < 3; i++) { shockwave(arena, P, color, 5 + i * 2); await wait(arena, 0.12); }
    if (style === 'quake') {
      const rockM = new THREE.MeshStandardMaterial({ color: '#7a6a58', roughness: 0.9 }), spikes = [];
      for (let i = 0; i < 9; i++) { const c = add(new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.7, 6), rockM)); const a = (i / 9) * Math.PI * 2; c.position.set(P.x + Math.cos(a) * 0.45, TILE - 0.4, P.z + Math.sin(a) * 0.45); c.rotation.set(rand(-0.3, 0.3), 0, rand(-0.3, 0.3)); spikes.push(c); }
      await tween(arena, 0.25, (k) => spikes.forEach((c) => { c.position.y = TILE - 0.4 + k * 0.62; }), easeOut);
      crater(arena, P);
      wait(arena, 1.2).then(() => tween(arena, 0.5, (k) => spikes.forEach((c) => { c.position.y = TILE + 0.22 - k * 0.8; })).then(() => spikes.forEach((c) => c.removeFromParent())));
    } else burst(arena, P.clone().setY(0.6), { n: 60, color, spread: 3, light: color });
  } else if (style === 'storm') {
    for (let i = 0; i < 4; i++) {
      const pts = []; let x = P.x + rand(-0.3, 0.3), z = P.z + rand(-0.3, 0.3);
      for (let y = 12; y >= TILE; y -= 1.1) { pts.push(new THREE.Vector3(x, y, z)); x += rand(-0.4, 0.4); z += rand(-0.4, 0.4); }
      pts.push(P.clone().setY(0.7));
      const bolt = add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true })));
      const fl = add(new THREE.PointLight(color, 12, 10)); fl.position.copy(P).setY(2);
      S(() => Audio.thunder && Audio.thunder());
      await wait(arena, 0.09); bolt.removeFromParent(); fl.removeFromParent(); await wait(arena, 0.05);
    }
    burst(arena, P.clone().setY(0.7), { n: 60, color, light: color });
  } else if (style === 'drain') {
    const n = 40, geo = new THREE.BufferGeometry(), arr = new Float32Array(n * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const pts = add(new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.12, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    const off = Array.from({ length: n }, () => [rand(-0.3, 0.3), rand(0.3, 1.2), rand(-0.3, 0.3), rand(0, 0.4)]);
    await tween(arena, 1.1, (k) => {
      for (let i = 0; i < n; i++) { const kk = THREE.MathUtils.clamp((k - off[i][3]) / 0.6, 0, 1); arr[i * 3] = THREE.MathUtils.lerp(P.x + off[i][0], attackerPos.x, kk); arr[i * 3 + 1] = off[i][1] + Math.sin(kk * Math.PI) * 0.8; arr[i * 3 + 2] = THREE.MathUtils.lerp(P.z + off[i][2], attackerPos.z, kk); }
      geo.attributes.position.needsUpdate = true;
    });
    pts.removeFromParent();
  } else if (style === 'thorns') {
    const m = new THREE.MeshStandardMaterial({ color: '#4a7a2a', roughness: 0.7 }), sp = [];
    for (let i = 0; i < 12; i++) { const c = add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.9, 5), m)); const a = rand(0, Math.PI * 2), d = rand(0, 0.4); c.position.set(P.x + Math.cos(a) * d, TILE - 0.5, P.z + Math.sin(a) * d); c.rotation.set(rand(-0.6, 0.6), 0, rand(-0.6, 0.6)); sp.push(c); }
    await tween(arena, 0.2, (k) => sp.forEach((c) => { c.position.y = TILE - 0.5 + k * 0.9; }), easeOut);
    burst(arena, P.clone().setY(0.7), { n: 40, color, spread: 2, additive: false, size: 0.07 });
    wait(arena, 1).then(() => tween(arena, 0.4, (k) => sp.forEach((c) => { c.scale.setScalar(1 - k); })).then(() => sp.forEach((c) => c.removeFromParent())));
  } else if (style === 'fire') {
    const dir = new THREE.Vector3(P.x - attackerPos.x, 0, P.z - attackerPos.z).normalize();
    for (let i = 0; i < 8; i++) { burst(arena, new THREE.Vector3(attackerPos.x + dir.x * 0.4, 0.9, attackerPos.z + dir.z * 0.4), { n: 25, color: i % 2 ? color : '#ffe08a', dir, grav: -2, life: 0.6, size: 0.14, light: i === 0 ? color : null }); await wait(arena, 0.06); }
    crater(arena, P, '#140a04');
  } else if (style === 'frost') {
    const m = new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.75, metalness: 0.2, roughness: 0.1, emissive: '#204a5a' }), ice = [];
    for (let i = 0; i < 10; i++) { const c = add(new THREE.Mesh(new THREE.OctahedronGeometry(rand(0.12, 0.25)), m)); c.position.set(P.x + rand(-0.3, 0.3), TILE + rand(0.1, 1), P.z + rand(-0.3, 0.3)); c.scale.setScalar(0.01); ice.push(c); }
    await tween(arena, 0.35, (k) => ice.forEach((c) => c.scale.set(k, k * 1.6, k)), easeOut);
    await wait(arena, 0.35);
    ice.forEach((c) => { c.removeFromParent(); });
    burst(arena, P.clone().setY(0.7), { n: 70, color, spread: 3, size: 0.09, light: color });
  } else if (style === 'shadow') {
    burst(arena, P.clone().setY(0.6), { n: 70, color: '#20103a', additive: false, grav: -1, spread: 1.5, life: 1.1, size: 0.2 });
    burst(arena, P.clone().setY(0.8), { n: 30, color, spread: 2.5, light: color });
  } else if (style === 'toxic') {
    burst(arena, P.clone().setY(0.5), { n: 60, color, additive: false, grav: -0.6, spread: 1.2, life: 1.4, size: 0.18 });
  } else if (style === 'tech') {
    const from = new THREE.Vector3(attackerPos.x, 0.9, attackerPos.z), to = P.clone().setY(0.8);
    const beam = add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, from.distanceTo(to), 8), glowMat(color, 1)));
    beam.position.lerpVectors(from, to, 0.5); beam.lookAt(to); beam.rotateX(Math.PI / 2);
    for (let i = 0; i < 5; i++) { sparks(arena, to, true); await wait(arena, 0.08); }
    beam.removeFromParent(); crater(arena, P, '#0a1418');
  }
}

// ---------------------------------------------------------------- movement
export async function travel(arena, piece, x, z, opts) {
  opts = opts || {};
  const g = piece.group, x0 = g.position.x, z0 = g.position.z, dist = Math.hypot(x - x0, z - z0);
  if (dist < 1e-3) return;
  const animated = piece.hasRole('run') && !opts.hop;
  const dur = Math.max(0.28, dist / (opts.speed || (animated ? 3.2 : 5)));
  piece.faceToward(x, z);
  if (animated) piece.play('run', { speed: opts.runSpeed || 1.1 });
  const height = opts.hop ? (opts.height || Math.min(1.4, 0.35 + dist * 0.25)) : 0;
  await tween(arena, dur, (k) => { g.position.x = x0 + (x - x0) * k; g.position.z = z0 + (z - z0) * k; g.position.y = TILE + Math.sin(k * Math.PI) * height; }, animated ? (k) => k : easeInOut);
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

// ---------------------------------------------------------------- camera director
function director(arena, A, V) {
  const ang = Math.atan2(V.x - A.x, V.z - A.z), side = arena.side === 'w' ? 0 : Math.PI;
  const norm = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  // Of the two side-on angles, use the one nearer the player's own view.
  let sideAz = ang + Math.PI / 2; if (Math.abs(norm(sideAz - side)) > Math.PI / 2) sideAz += Math.PI;
  const mid = new THREE.Vector3((A.x + V.x) / 2, 0.85, (A.z + V.z) / 2);
  let orbitU = null;
  const set = (target, dist, pol, az) => { arena.camGoal.target.copy(target); arena.camGoal.dist = dist; arena.camGoal.pol = pol; arena.camGoal.az = az; };
  return {
    wide() { set(mid, Math.max(5.8, 4 + A.distanceTo(V) * 0.55), 1.02, sideAz); },
    overShoulder() { set(new THREE.Vector3(V.x, 0.8, V.z), 4.6, 1.12, ang + Math.PI + 0.42); },
    close(target) { set(new THREE.Vector3(target.x, 0.75, target.z), 3.3, 1.2, sideAz + 0.35); },
    orbit(speed) { this.stop(); orbitU = arena.addUpdater((dt) => { arena.camGoal.az += dt * (speed || 0.4); }); },
    stop() { if (orbitU) { arena.removeUpdater(orbitU); orbitU = null; } },
  };
}

// ---------------------------------------------------------------- the battle
// opts: { mode: 'full'|'quick'|'off', finisher: bool (attacker's army has its finishing move), first: bool }
export async function battle(arena, attacker, victim, toSq, mode, opts) {
  opts = opts || {};
  const A = attacker.group.position.clone(), V = victim.group.position.clone();
  const { x: tx, z: tz } = sqToXZ(toSq);
  victim.group.userData.dying = true;
  const aRace = raceById(attacker.raceId), vRace = raceById(victim.raceId);
  if (mode === 'off') { victim.dispose(); await moveTo(arena, attacker, toSq, { fast: true }); Audio.clash(); return; }

  const full = mode === 'full';
  BattleState.active = true; BattleState.skipping = false;
  const ang = Math.atan2(V.x - A.x, V.z - A.z), dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
  const dist = A.distanceTo(V);
  const at = attacker.type, vt = victim.type;
  const underdog = VAL[vt] - VAL[at] >= 4 && at !== 'k';
  const useFinisher = full && opts.finisher && (VAL[vt] >= 3 || underdog || Math.random() < 0.3);
  const cam = director(arena, A, V);
  const classicA = attacker.raceId === 'classic' || !attacker.hasRole('attack');

  if (full) { cam.wide(); Audio.duck(true); S(() => Audio.duel(true)); }
  arena.roar(0.7);
  S(() => Audio.cry(aRace.cry || 'human', { vol: 0.95 }));
  if (full) setTimeout(() => S(() => Audio.roar(false)), 250);
  victim.faceToward(A.x, A.z);
  if (victim.hasRole('block') && full) setTimeout(() => victim.play('block', { once: true }), 350);

  // One strike: plays the attack, lands the hit at the right moment of the swing.
  const strike = async (who, target, role, heavy) => {
    const d = who.play(role, { once: true, speed: full ? 1 : 1.4 }) || 0.6;
    S(() => Audio.swing());
    await wait(arena, d * 0.42);
    const hp = new THREE.Vector3((who.group.position.x + target.group.position.x) / 2, 0.85, (who.group.position.z + target.group.position.z) / 2);
    S(() => { Audio.clash(); Audio.playSet('grunt', { vol: 0.5 }); arena.shake(heavy ? 0.35 : 0.15); if (BattleState.vibrate) vib(heavy ? 70 : 30); });
    sparks(arena, hp, heavy);
    return d;
  };
  const getHit = (who, from) => {
    if (who.hasRole('hit')) who.play('hit', { once: true });
    S(() => Audio.playSet('hurt', { vol: 0.5 }));
    const back = new THREE.Vector3(who.group.position.x - from.x, 0, who.group.position.z - from.z).normalize();
    bleed(arena, who.group.position, back, raceById(who.raceId), 1);
    // A small stagger backwards.
    const x0 = who.group.position.x, z0 = who.group.position.z;
    tween(arena, 0.25, (k) => { const s = Math.sin(k * Math.PI) * 0.12; who.group.position.x = x0 + back.x * s; who.group.position.z = z0 + back.z * s; });
  };

  // ---- approach, by attacker type
  const stopAt = (reach) => { const s = Math.max(0, dist - reach); return [A.x + dir.x * s, A.z + dir.z * s]; };
  let power = 1; // how hard the final blow knocks the victim
  if (classicA) {
    const [x, z] = stopAt(0.55);
    await travel(arena, attacker, x, z, { hop: !attacker.hasRole('run'), keepRunning: true, height: at === 'n' ? 1.2 : 0.5 });
  } else if (at === 'b' && dist > 1.6) {
    // Bishops fight from range: a few steps, then a spell.
    const [x, z] = stopAt(Math.min(dist, 1.7));
    if (Math.hypot(x - A.x, z - A.z) > 0.1) await travel(arena, attacker, x, z, { speed: 3 });
    attacker.face(ang);
  } else if (at === 'n') {
    // Knights charge: a galloping run that ends in a leap.
    const [x, z] = stopAt(0.95);
    if (full) cam.overShoulder();
    await travel(arena, attacker, x, z, { hop: !attacker.hasRole('run'), speed: full ? 4.6 : 6, runSpeed: 1.5, keepRunning: true });
    S(() => Audio.cry(aRace.cry || 'human', { vol: 0.8 }));
    const x0 = attacker.group.position.x, z0 = attacker.group.position.z;
    await tween(arena, 0.32, (k) => { attacker.group.position.x = x0 + dir.x * 0.25 * k; attacker.group.position.z = z0 + dir.z * 0.25 * k; attacker.group.position.y = TILE + Math.sin(k * Math.PI) * 0.45; });
    attacker.group.position.y = TILE; power = 1.8;
    dust(arena, attacker.group.position, true); S(() => { arena.shake(0.3); vib(40); });
  } else {
    const [x, z] = stopAt(at === 'r' ? 0.8 : 0.72);
    const speed = at === 'r' ? 2.4 : at === 'q' ? 4.6 : at === 'k' ? 2.6 : 3.8;
    if (Math.hypot(x - A.x, z - A.z) > 0.05) await travel(arena, attacker, x, z, { speed: full ? speed : speed * 1.6, runSpeed: at === 'q' ? 1.5 : 1.15 });
    attacker.face(ang);
  }

  // ---- the exchange
  if (classicA) {
    if (attacker.hasRole('attack')) attacker.play('attack', { once: true });
    else await tween(arena, 0.12, (k) => { attacker.body.rotation.x = 0.35 * k; });
    S(() => { Audio.clash(); arena.shake(0.25); vib(40); });
    sparks(arena, V.clone().setY(0.9), true);
  } else if (at === 'b' && dist > 1.6) {
    const d = attacker.play('attack', { once: true }) || 0.8;
    S(() => Audio.play('crowd_shout', { crowd: true, vol: 0.3 }));
    await wait(arena, d * 0.45);
    const col = finisherOf(attacker.raceId).color;
    if (full) cam.close(V);
    await projectile(arena, attacker.group.position.clone().add(new THREE.Vector3(dir.x * 0.3, 0.9, dir.z * 0.3)), V.clone().setY(0.8), col);
    burst(arena, V.clone().setY(0.8), { n: 60, color: col, light: col, spread: 2.5 });
    S(() => { Audio.clash(); arena.shake(0.3); vib(50); });
  } else if (full) {
    // Defenders worth a fight trade blows first; pawns fall quickly.
    const exchange = VAL[vt] >= 3 || Math.random() < 0.4;
    const swings = at === 'q' ? 3 : at === 'r' ? 1 : at === 'k' ? 1 : at === 'p' ? 1 : 2;
    if (exchange && !underdog) cam.orbit(0.35);
    for (let i = 0; i < swings - 1; i++) {
      const role = i % 2 && attacker.hasRole('attack2') ? 'attack2' : 'attack';
      const d = await strike(attacker, victim, role, false);
      if (victim.hasRole('block') && Math.random() < 0.4) { victim.play('block', { once: true }); } else getHit(victim, attacker.group.position);
      await wait(arena, d * 0.45);
    }
    if (exchange && victim.hasRole('attack') && !underdog) {
      S(() => Audio.cry(vRace.cry || 'human', { vol: 0.7 }));
      const d = await strike(victim, attacker, victim.hasRole('attack2') ? 'attack2' : 'attack', false);
      if (attacker.hasRole('block')) attacker.play('block', { once: true }); else getHit(attacker, victim.group.position);
      await wait(arena, d * 0.5);
    }
    cam.stop();
    // The killing blow, close up and in slow motion.
    cam.close(V);
    S(() => Audio.cry(aRace.cry || 'human', { vol: 1 }));
    const finisherRole = attacker.hasRole('attack2') && at !== 'p' ? 'attack2' : 'attack';
    const fd = attacker.play(finisherRole, { once: true, speed: at === 'r' || at === 'k' ? 0.85 : 1 }) || 0.6;
    S(() => Audio.swing());
    await wait(arena, fd * 0.36);
    if (!BattleState.skipping) arena.timeScale = underdog || useFinisher ? 0.18 : 0.28;
    await wait(arena, fd * 0.08);
    S(() => { Audio.clash(); Audio.playSet('hit', { vol: 1 }); arena.shake(0.55); vib([50, 30, 90]); });
    sparks(arena, V.clone().setY(0.9), true);
    power = Math.max(power, at === 'r' || at === 'k' ? 2.2 : at === 'q' ? 1.6 : 1.1);
    if (at === 'r') { shockwave(arena, V, '#ffd9a0', 4); crater(arena, V); }
  } else {
    await strike(attacker, victim, 'attack', true);
  }

  // ---- finishing move, underdog celebrations
  if (useFinisher) {
    S(() => Audio.say('finisher', true));
    const F = attacker.hero && attacker.stars >= 4 ? { style: ['smite', 'storm', 'moonfall', 'rage'][attacker.hero.id.length % 4], color: attacker.hero.aura } : finisherOf(attacker.raceId);
    await finisher(arena, F.style, F.color, V, attacker.group.position);
    power = Math.max(power, 2.4);
  }
  if (underdog && full) S(() => { Audio.say('upset', true); Audio.roar(true); Audio.applause(); arena.roar(1); confetti(arena); });
  else if (full) { arena.roar(1); S(() => Audio.roar(true)); }
  else { arena.roar(0.9); S(() => Audio.roar(false)); }

  await killVictim(arena, victim, vRace, dir, power, full);
  if (!BattleState.skipping) arena.timeScale = 1;
  attacker.body.rotation.x = 0;

  // ---- victory pose and settle on the square
  if (full && !BattleState.skipping && attacker.hasRole('cheer') && (underdog || Math.random() < 0.6)) {
    if (underdog) cam.orbit(1.1);
    const d = attacker.play('cheer', { once: true });
    await wait(arena, Math.min(d, underdog ? 2.2 : 1.2));
    cam.stop();
  }
  await travel(arena, attacker, tx, tz, { hop: !attacker.hasRole('run'), speed: 3 });
  attacker.sq = toSq; attacker.group.userData.sq = toSq;
  attacker.restFacing();
  cam.stop();
  arena.timeScale = 1;
  if (full) { arena.resetFocus(); Audio.duck(false); Audio.duel(false); }
  BattleState.active = false; BattleState.skipping = false;
}

// The defeated piece: death animation, knocked back like a rag doll, gear flying, then it fades away.
async function killVictim(arena, victim, vRace, dir, power, full) {
  S(() => Audio.death(vRace.cry || 'human', { vol: 0.9 }));
  if (victim.raceId === 'classic') { shatter(arena, victim); bleed(arena, victim.group.position, dir, vRace, 1); await wait(arena, 0.5); victim.dispose(); return; }
  const g = victim.group;
  bleed(arena, g.position, dir, vRace, power > 1.5 ? 3 : 2);
  if (victim.gear && victim.gear.length) shedGear(arena, victim, dir, power); else if (power > 1.2 && Math.random() < 0.6) brokenBlade(arena, g.position, dir);
  victim.dead = true;
  const hasDeath = victim.hasRole('death');
  if (hasDeath) victim.play('death', { once: true, thenIdle: false, speed: full ? 1 : 1.5 });
  // Rag-doll knockback: harder blows throw the body further and make it tumble.
  const vel = new THREE.Vector3(dir.x * power * 1.6, 1.2 + power * 1.1, dir.z * power * 1.6);
  const tumble = !hasDeath || power > 1.7;
  const spin = tumble ? new THREE.Vector3(-dir.z * rand(4, 8), rand(-3, 3), dir.x * rand(4, 8)) : new THREE.Vector3(0, rand(-1, 1), 0);
  if (tumble) { vel.y += 1; }
  victim.icon.visible = false;
  await fling(arena, g, vel, spin, { floor: TILE, max: full ? 1.6 : 1 });
  if (!hasDeath && !tumble) await tween(arena, 0.4, (k) => { victim.body.rotation.x = -k * Math.PI / 2; });
  dust(arena, g.position);
  await wait(arena, full ? 0.5 : 0.2);
  await tween(arena, full ? 0.6 : 0.35, (k) => { victim.setOpacity(1 - k); g.position.y = TILE - k * 0.3; });
  victim.dispose();
}

// Petals and ribbons thrown from the stands.
function confetti(arena) {
  const cols = ['#ff4d4d', '#ffd24a', '#4dd2ff', '#7dff6a', '#ff7ae0', '#ffffff'];
  for (let i = 0; i < 6; i++) burst(arena, new THREE.Vector3(rand(-5, 5), 6, rand(-5, 5)), { n: 40, color: cols[i], grav: 1.5, life: 3, spread: 2, upMin: -0.5, upMax: 1, size: 0.12, additive: false });
}

// Winners cheer at the end of the game.
export function celebrate(pieces, winner) {
  pieces.forEach((p) => { if (winner && (p.white ? 'w' : 'b') === winner && p.hasRole('cheer')) setTimeout(() => p.play('cheer', { once: false }), Math.random() * 600); });
}
