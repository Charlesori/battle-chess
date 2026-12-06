// Builds the 3D pieces: animated race models or the carved Classic set, each standing on a team-coloured base.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { raceById } from './races.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
// Some packs ship every weapon variant on one character: keep one loadout.
const HIDE = {
  kk_knight: /^(1H_Sword_Offhand|Badge_Shield|Rectangle_Shield|Spike_Shield|2H_Sword)$/,
  kk_barbarian: /^(1H_Axe_Offhand|2H_Axe|Mug)$/,
  kk_mage: /^(Spellbook|Spellbook_open|1H_Wand)$/,
  kk_rogue: /^(1H_Crossbow|2H_Crossbow)$/, kk_rogue_hooded: /^(1H_Crossbow|2H_Crossbow)$/,
  character_enemy: /^(Shotgun|Knife_1|Knife_2)$/, character_hazmat: /^(Shotgun|Knife_1|Knife_2)$/, character_soldier: /^(Shotgun|Knife_1|Knife_2)$/,
};
export const GEAR = /sword|axe|shield|staff|wand|bow|dagger|hammer|mace|spear|weapon|knife|club|blade|pistol|cutlass|helmet|hat$/i;
export function loadModel(name) {
  if (!cache.has(name)) cache.set(name, new Promise((res, rej) => loader.load('models/' + name + '.glb', (g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; } if (HIDE[name] && HIDE[name].test(o.name)) o.visible = false; });
    // Measure the model once in its rest pose.
    g.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(g.scene, true);
    g.size = box.getSize(new THREE.Vector3()); g.minY = box.min.y; g.center = box.getCenter(new THREE.Vector3());
    res(g);
  }, undefined, rej)));
  return cache.get(name);
}
export async function preloadRace(id) { const r = raceById(id); if (r.classic) return; await Promise.all(Object.values(r.pieces).map((p) => loadModel(p.m).catch(() => null))); }

// Which animation clip plays each role, by name, best match first.
const ROLE = {
  idle: [/^Idle$/, /^Idle_Neutral$/, /^Flying_Idle$/, /_Idle$/, /^Idle/i, /Swim$/, /Flying$/],
  attack: [/^Sword_Slash$/, /^1H_Melee_Attack_Chop$/, /^2H_Melee_Attack_Chop$/, /^Swo$/, /^Staff_Attack$/, /^Spellcast_Shoot$/, /^Weapon$/, /_Attack$/, /^Attack$/, /^Attack_Headbutt$/, /^Headbutt$/, /^Bite_Front$/, /Attack/, /^Punch/, /^Pun$/, /Punch/, /Kick/, /Shoot/, /Bite/, /SwordSlash/],
  attack2: [/^1H_Melee_Attack_Slice_Diagonal$/, /^Unarmed_Melee_Attack_Punch_A$/, /^Punch_Right$/, /^Kick_Right$/, /^Attack_Kick$/, /Attack2$/, /^Dagger_Attack2$/, /^Spell2$/, /^Punch$/, /^Pun$/, /Kick/],
  hit: [/^Hit_A$/, /^HitReact$/, /^HitRecieve$/, /^RecieveHit$/, /Hit/, /Recieve/],
  block: [/^Block$/, /^Duck$/, /^Roll$/, /^Dodge/],
  death: [/^Death_A$/, /^Death$/, /^Dea$/, /Death/],
  run: [/^Running_A$/, /^Run$/, /^Gallop$/, /^Fast_Flying$/, /_Run$/, /Running/, /^Run/, /Walk/, /Flying/, /Swim/],
  cheer: [/^Cheer$/, /^Yes$/, /^Wave$/, /^Dance$/, /^Taunt$/, /Clapping/, /ThumbsUp/, /Dance/, /Hello/],
};
function findClip(clips, role) {
  for (const re of ROLE[role]) { const c = clips.find((x) => re.test(x.name)); if (c) return c; }
  return null;
}

// ---------------------------------------------------------------- Classic carved pieces
const PROFILES = {
  p: [[0, 0], [0.3, 0], [0.3, 0.06], [0.22, 0.12], [0.14, 0.2], [0.1, 0.38], [0.17, 0.42], [0.1, 0.46], [0.15, 0.52], [0.16, 0.6], [0.12, 0.68], [0, 0.71]],
  r: [[0, 0], [0.34, 0], [0.34, 0.07], [0.26, 0.14], [0.2, 0.22], [0.19, 0.56], [0.25, 0.6], [0.25, 0.78], [0.18, 0.78], [0.18, 0.72], [0, 0.72]],
  b: [[0, 0], [0.32, 0], [0.32, 0.07], [0.24, 0.13], [0.15, 0.22], [0.11, 0.5], [0.19, 0.55], [0.11, 0.59], [0.17, 0.7], [0.15, 0.82], [0.07, 0.9], [0.05, 0.95], [0.06, 0.98], [0, 1.0]],
  q: [[0, 0], [0.34, 0], [0.34, 0.07], [0.25, 0.14], [0.16, 0.24], [0.11, 0.6], [0.21, 0.65], [0.12, 0.69], [0.17, 0.8], [0.22, 0.95], [0.12, 0.98], [0.07, 1.03], [0.06, 1.08], [0, 1.1]],
  k: [[0, 0], [0.35, 0], [0.35, 0.07], [0.26, 0.14], [0.17, 0.25], [0.12, 0.64], [0.22, 0.69], [0.13, 0.73], [0.17, 0.86], [0.21, 0.98], [0.1, 1.02], [0, 1.03]],
};
const classicGeo = {};
function classicMesh(type, white) {
  const mat = new THREE.MeshStandardMaterial({ color: white ? '#f3e6cc' : '#2b2422', roughness: 0.35, metalness: 0.08 });
  const g = new THREE.Group();
  if (type === 'n') {
    if (!classicGeo.n) {
      const base = new THREE.LatheGeometry(PROFILES.p.slice(0, 6).map(([r, y]) => new THREE.Vector2(r * 1.1, y)), 24);
      const shape = new THREE.Shape();
      [[-0.16, 0], [0.16, 0], [0.18, 0.18], [0.1, 0.36], [0.2, 0.5], [0.26, 0.62], [0.2, 0.7], [0.02, 0.78], [-0.08, 0.74], [-0.12, 0.62], [-0.04, 0.5], [-0.14, 0.42], [-0.2, 0.2]].forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
      const head = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
      head.translate(0, 0.22, -0.09); head.rotateY(-Math.PI / 2);
      classicGeo.n = [base, head];
    }
    classicGeo.n.forEach((geo) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); });
  } else {
    if (!classicGeo[type]) classicGeo[type] = new THREE.LatheGeometry(PROFILES[type].map(([r, y]) => new THREE.Vector2(r, y)), 28);
    const m = new THREE.Mesh(classicGeo[type], mat); m.castShadow = true; g.add(m);
    if (type === 'k') { const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.05), mat), c2 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.05), mat); c1.position.y = 1.12; c2.position.y = 1.14; g.add(c1, c2); }
    if (type === 'r') for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.09), mat); t.position.set(Math.cos(i * Math.PI / 2) * 0.2, 0.81, Math.sin(i * Math.PI / 2) * 0.2); g.add(t); }
  }
  g.scale.setScalar(1.05);
  return g;
}

// ---------------------------------------------------------------- piece icons (shown above pieces, mainly in top view)
const iconTex = {};
function iconTexture(piece) {
  if (iconTex[piece]) return iconTex[piece];
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => { const c = cv.getContext('2d'); c.beginPath(); c.arc(64, 64, 60, 0, Math.PI * 2); c.fillStyle = piece < 'a' ? 'rgba(255,248,230,0.92)' : 'rgba(30,24,28,0.92)'; c.fill(); c.lineWidth = 6; c.strokeStyle = piece < 'a' ? '#c9a24a' : '#c0392b'; c.stroke(); c.drawImage(img, 14, 10, 100, 100); tex.needsUpdate = true; };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(window.PIECES.svgStandalone(piece));
  return (iconTex[piece] = tex);
}

// ---------------------------------------------------------------- the piece object
export class Piece3D {
  constructor(raceId, piece, sq) {
    this.piece = piece; this.type = piece.toLowerCase(); this.white = piece < 'a'; this.raceId = raceId; this.sq = sq;
    this.group = new THREE.Group(); this.group.userData.sq = sq; this.group.userData.piece = this;
    this.body = new THREE.Group(); this.group.add(this.body);
    this.facing = this.white ? Math.PI : 0;
    this.body.rotation.y = this.facing;
    // Team base: a short disc with a coloured rim.
    const baseMat = new THREE.MeshStandardMaterial({ color: this.white ? '#efe3c6' : '#2a2226', roughness: 0.5, metalness: 0.3 });
    const rimMat = new THREE.MeshStandardMaterial({ color: this.white ? '#d4a93a' : '#b02a2a', emissive: this.white ? '#4a3200' : '#4a0000', roughness: 0.4, metalness: 0.6 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.4, 0.06, 28), baseMat); base.position.y = 0.03; base.receiveShadow = true; base.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.025, 6, 32), rimMat); rim.rotation.x = Math.PI / 2; rim.position.y = 0.06;
    this.baseGroup = new THREE.Group(); this.baseGroup.add(base, rim); this.group.add(this.baseGroup);
    // Icon sprite.
    this.icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTexture(piece), depthTest: false, transparent: true }));
    this.icon.renderOrder = 10; this.icon.scale.setScalar(0.42); this.group.add(this.icon);
    this.ready = this.build();
  }

  async build() {
    const race = raceById(this.raceId);
    if (race.classic) { this.model = classicMesh(this.type, this.white); this.body.add(this.model); this.height = 1.1; this.placeIcon(); return; }
    const spec = race.pieces[this.type];
    let g;
    try { g = await loadModel(spec.m); } catch (e) { this.model = classicMesh(this.type, this.white); this.body.add(this.model); this.height = 1.1; this.placeIcon(); return; }
    const m = SkeletonUtils.clone(g.scene);
    const scale = spec.h / Math.max(0.01, g.size.y);
    const wide = spec.wide || 1;
    m.scale.set(scale * wide, scale, scale * wide);
    m.position.set(-g.center.x * scale * wide, -g.minY * scale + 0.06 + (spec.fly || 0), -g.center.z * scale * wide);
    // Colour: race tint, and darker armour for the black army so the sides read apart.
    const tint = new THREE.Color(spec.tint || '#ffffff');
    if (!this.white) tint.multiplyScalar(0.62);
    m.traverse((o) => {
      if (!o.isMesh) return;
      o.material = (Array.isArray(o.material) ? o.material : [o.material]).map((mt) => { const c = mt.clone(); if (c.color) c.color.multiply(tint); return c; });
      if (o.material.length === 1) o.material = o.material[0];
    });
    this.model = m; this.body.add(m); this.height = spec.h + (spec.fly || 0);
    this.gear = []; m.traverse((o) => { if (o.isMesh && o.visible && GEAR.test(o.name)) this.gear.push(o); });
    this.fly = spec.fly || 0;
    this.mixer = new THREE.AnimationMixer(m);
    this.clips = g.animations;
    this.actions = {};
    for (const role of Object.keys(ROLE)) { const c = findClip(this.clips, role); if (c) this.actions[role] = this.mixer.clipAction(c); }
    if (this.actions.idle) { this.actions.idle.play(); this.actions.idle.time = Math.random() * this.actions.idle.getClip().duration; }
    this.current = this.actions.idle;
    this.placeIcon();
  }

  placeIcon() { this.icon.position.y = (this.height || 1) + 0.38; }
  // mode: 'top' (only in top view), 'always' or 'off'. view: the camera mode.
  setIcons(mode, view) { this.iconMode = mode; this.icon.visible = mode === 'always' || (mode !== 'off' && view === 'top'); this.icon.scale.setScalar(view === 'top' ? 0.62 : 0.4); }

  // Play a role animation. once: play a single time, then return to idle (or hold the last frame).
  play(role, opts) {
    opts = opts || {};
    const a = this.actions && this.actions[role];
    if (!a) return 0;
    const prev = this.current;
    a.reset(); a.enabled = true; a.setEffectiveTimeScale(opts.speed || 1); a.setEffectiveWeight(1);
    if (opts.once) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } else a.setLoop(THREE.LoopRepeat, Infinity);
    a.play();
    if (prev && prev !== a) prev.crossFadeTo(a, opts.fade || 0.18, false);
    this.current = a;
    const dur = a.getClip().duration / (opts.speed || 1);
    if (opts.once && opts.thenIdle !== false) {
      clearTimeout(this._idleT);
      this._idleT = setTimeout(() => { if (this.current === a && !this.dead) this.play('idle'); }, dur * 1000 - 150);
    }
    return dur;
  }
  hasRole(role) { return !!(this.actions && this.actions[role]); }

  face(angle, instant) { this.targetFacing = angle; if (instant) { this.body.rotation.y = angle; this.targetFacing = null; } }
  faceToward(x, z) { const dx = x - this.group.position.x, dz = z - this.group.position.z; if (Math.abs(dx) + Math.abs(dz) > 1e-3) this.face(Math.atan2(dx, dz)); }
  restFacing() { this.face(this.facing); }

  update(dt) {
    if (this.mixer) this.mixer.update(dt);
    if (this.targetFacing != null) {
      let d = this.targetFacing - this.body.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      this.body.rotation.y += d * Math.min(1, dt * 10);
      if (Math.abs(d) < 0.01) this.targetFacing = null;
    }
    if (this.fly && !this.dead) this.body.position.y = Math.sin(performance.now() / 500 + this.sq) * 0.05;
  }

  setOpacity(o) {
    this.group.traverse((x) => { if (x.material) (Array.isArray(x.material) ? x.material : [x.material]).forEach((m) => { m.transparent = o < 1; m.opacity = o; m.depthWrite = o > 0.5; }); });
  }
  dispose() { this.group.removeFromParent(); clearTimeout(this._idleT); if (this.mixer) this.mixer.stopAllAction(); }
}
