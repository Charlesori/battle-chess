// The 3D world: a chess board on a stone dais in an open-air stadium, surrounded by nature, with cheering crowds in pavilions.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function noise2(x, z) { return Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) * Math.cos(z * 0.09 + Math.sin(x * 0.05)) + 0.5 * Math.sin(x * 0.23 + z * 0.19); }

export function sqToXZ(s) { return { x: (s & 7) - 3.5, z: (s >> 3) - 3.5 }; }

// Applies the time of day and the weather to a theme, returning a new theme object.
const C = (c) => new THREE.Color(c);
const mixC = (a, b, k) => '#' + C(a).lerp(C(b), k).getHexString();
export function withEnv(base, env) {
  const t = Object.assign({}, base);
  if (base.night) return weather(t, env.weather); // themes that are always night (moonlit) keep their look
  if (env.time === 'night') {
    Object.assign(t, { night: true, sky: [mixC(base.sky[0], '#0a1430', 0.88), mixC(base.sky[1], '#1c2848', 0.85)], fog: mixC(base.fog, '#141c30', 0.85),
      sun: '#9fb4ff', sunI: 0.55, hemi: [mixC(base.hemi[0], '#3a4a80', 0.8), mixC(base.hemi[1], '#101820', 0.8)], hemiI: 0.45,
      particles: ['pollen', 'dust'].includes(base.particles) ? 'fireflies' : base.particles });
  } else if (env.time === 'dusk' || env.time === 'dawn') {
    const glow = env.time === 'dusk' ? '#ff8a4a' : '#ffb08a', top = env.time === 'dusk' ? '#5a4a8a' : '#7a9ad0';
    Object.assign(t, { sky: [mixC(base.sky[0], top, 0.7), mixC(base.sky[1], glow, 0.65)], fog: mixC(base.fog, glow, 0.45), sun: glow, sunI: base.sunI * 0.65,
      hemi: [mixC(base.hemi[0], glow, 0.4), base.hemi[1]], hemiI: base.hemiI * 0.75, lowSun: true });
  }
  return weather(t, env.weather);
}
function weather(t, w) {
  if (w === 'cloudy' || w === 'rain' || w === 'storm' || w === 'fog') {
    const k = w === 'cloudy' ? 0.45 : w === 'fog' ? 0.55 : w === 'rain' ? 0.65 : 0.8, grey = t.night ? '#202630' : '#8a929c';
    t.sky = [mixC(t.sky[0], grey, k), mixC(t.sky[1], grey, k)]; t.fog = mixC(t.fog, grey, k);
    t.sunI = t.sunI * (1 - k * 0.6); t.hemiI = t.hemiI * (1 - k * 0.2); t.clouds = true;
  }
  if (w === 'fog') { t.fogNear = 8; t.fogFar = 60; }
  if (w === 'rain' || w === 'storm') { t.fogNear = Math.min(t.fogNear, 30); t.fogFar = Math.min(t.fogFar, 130); if (['pollen', 'petals', 'fireflies', 'dust'].includes(t.particles)) t.particles = 'none'; }
  return t;
}

export class Arena {
  constructor(canvas, quality) {
    this.canvas = canvas;
    this.quality = quality || 'high';
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality !== 'low', powerPreference: 'high-performance', precision: 'highp' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2.5 : this.quality === 'medium' ? 1.75 : 1.25));
    r.shadowMap.enabled = this.quality !== 'low';
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    // A near plane well away from the camera keeps depth precise on phone GPUs (no flicker between close surfaces).
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.8, 450);
    // Soft studio reflections so materials show their shape instead of looking flat.
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    this.clock = new THREE.Clock();
    this.cam = { az: 0, pol: 0.95, dist: 14.5, target: new THREE.Vector3(0, 0, 0.3) };
    this.camGoal = { az: 0, pol: 0.95, dist: 14.5, target: new THREE.Vector3(0, 0, 0.3) };
    this.mode = '3d';
    this.side = 'w';
    this.updaters = new Set();
    this.shakeT = 0;
    this.cheer = 0.15;
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.boardGroup = new THREE.Group(); this.scene.add(this.boardGroup);
    this.pieceLayer = new THREE.Group(); this.scene.add(this.pieceLayer);
    this.fxLayer = new THREE.Group(); this.scene.add(this.fxLayer);
    this.lights();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  lights() {
    this.hemi = new THREE.HemisphereLight('#ffffff', '#445533', 0.9); this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#ffffff', 2.4);
    sun.position.set(12, 22, 8);
    sun.castShadow = this.quality !== 'low';
    sun.shadow.mapSize.set(this.quality === 'high' ? 2048 : 1024, this.quality === 'high' ? 2048 : 1024);
    const sc = sun.shadow.camera; sc.left = -7; sc.right = 7; sc.top = 7; sc.bottom = -7; sc.near = 8; sc.far = 50;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; sun.shadow.radius = 3;
    this.scene.add(sun); this.scene.add(sun.target);
    this.fill = new THREE.DirectionalLight('#ffffff', 0.35); this.fill.position.set(-10, 8, -12); this.scene.add(this.fill);
    // Rim light from behind the board: outlines the pieces against the board.
    this.rim = new THREE.DirectionalLight('#cfe0ff', 0.9); this.rim.position.set(-4, 6, -14); this.scene.add(this.rim);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Fit the whole board on narrow portrait screens.
    this.fitScale = this.camera.aspect < 0.75 ? 0.75 / this.camera.aspect : 1;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- world building
  // env: { time: 'day'|'dawn'|'dusk'|'night', weather: 'clear'|'cloudy'|'rain'|'storm'|'snow'|'fog' }
  setTheme(base, env) {
    this.env = env || { time: 'day', weather: 'clear' };
    const t = withEnv(base, this.env);
    this.theme = t;
    this.world.clear();
    this.updaters.forEach((u) => u.world && this.updaters.delete(u));
    this.scene.fog = new THREE.Fog(t.fog, t.fogNear, t.fogFar);
    this.renderer.setClearColor(t.sky[1]);
    this.hemi.color.set(t.hemi[0]); this.hemi.groundColor.set(t.hemi[1]); this.hemi.intensity = t.hemiI;
    this.sun.color.set(t.sun); this.sun.intensity = t.sunI; this.sun.position.set(12, t.lowSun ? 8 : 22, t.lowSun ? 14 : 8);
    this.scene.environmentIntensity = t.night ? 0.25 : 0.6;
    this.rim.intensity = t.night ? 0.6 : 0.9;
    this.hemi.intensity = t.hemiI * 0.75;
    this.fill.intensity = t.night ? 0.5 : 0.35; this.fill.color.set(t.night ? '#8090ff' : '#ffffff');
    this.buildSky(t); this.buildGround(t); this.buildMountains(t); this.buildStadium(t); this.buildTrees(t); this.buildFlowers(t); this.buildParticles(t);
    if (t.lava) this.buildLava();
    this.buildWeather(t, this.env.weather);
    this.buildBoard(t);
  }

  // Rain, snow and lightning on top of the theme's own particles.
  buildWeather(t, w) {
    if (w === 'rain' || w === 'storm') {
      const n = w === 'storm' ? 1400 : 900, pos = new Float32Array(n * 6);
      for (let i = 0; i < n; i++) { const x = rand(-28, 28), y = rand(0, 24), z = rand(-28, 28); pos.set([x, y, z, x - 0.05, y - 0.55, z], i * 6); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m = new THREE.LineBasicMaterial({ color: '#b8c8e0', transparent: true, opacity: 0.45 });
      this.world.add(new THREE.LineSegments(g, m));
      this.addUpdater((dt) => {
        for (let i = 0; i < n; i++) { let y = pos[i * 6 + 1] - dt * 22; if (y < 0) y += 24; pos[i * 6 + 1] = y; pos[i * 6 + 4] = y - 0.55; }
        g.attributes.position.needsUpdate = true;
      }, true);
      if (w === 'storm') {
        const flash = new THREE.AmbientLight('#dfe8ff', 0); this.world.add(flash);
        let next = rand(4, 10), f = 0;
        this.addUpdater((dt) => {
          next -= dt; if (next < 0) { f = 1; next = rand(5, 14); if (this.onThunder) this.onThunder(); }
          f = Math.max(0, f - dt * 3); flash.intensity = f > 0.6 ? 3 : f > 0.3 ? 0 : f * 4;
        }, true);
      }
    }
    if (w === 'snow' && t.particles !== 'snow') {
      const n = 700, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) pos.set([rand(-30, 30), rand(0, 20), rand(-30, 30)], i * 3);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.world.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.16, transparent: true, opacity: 0.9, depthWrite: false })));
      this.addUpdater((dt, time) => { for (let i = 0; i < n; i++) { let y = pos[i * 3 + 1] - dt * 1.2; pos[i * 3] += Math.sin(time + i) * dt * 0.4; if (y < 0) y = 20; pos[i * 3 + 1] = y; } g.attributes.position.needsUpdate = true; }, true);
    }
  }

  buildSky(t) {
    const g = new THREE.SphereGeometry(400, 32, 16);
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(t.sky[0]) }, bot: { value: new THREE.Color(t.sky[1]) }, night: { value: t.night ? 1 : 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bot; uniform float night; varying vec3 vP; float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,45.164)))*43758.5453);} void main(){ float y = clamp(vP.y*1.4,0.0,1.0); vec3 c = mix(bot, top, pow(y,0.7)); if(night>0.5){ vec3 q = floor(vP*240.0); float s = step(0.997, h(q)) * y; c += vec3(s); } gl_FragColor = vec4(c,1.0); }' });
    const sky = new THREE.Mesh(g, m); this.world.add(sky);
    // Sun or moon disc.
    const disc = new THREE.Mesh(new THREE.CircleGeometry(t.night ? 9 : 12, 32), new THREE.MeshBasicMaterial({ color: t.night ? '#f4f6ff' : '#fff8e0', fog: false, transparent: true, opacity: t.night ? 0.95 : 0.8 }));
    disc.position.set(120, t.lowSun ? 40 : 140, -260); if (t.clouds) disc.visible = false; disc.lookAt(0, 0, 0); this.world.add(disc);
    // Drifting clouds.
    if (!t.night || t.clouds) {
      const cm = new THREE.MeshLambertMaterial({ color: t.clouds ? (t.night ? '#3a4050' : '#a8aeb6') : '#ffffff', transparent: true, opacity: 0.9 });
      const clouds = new THREE.Group();
      for (let i = 0; i < (t.clouds ? 34 : 14); i++) {
        const c = new THREE.Group();
        for (let j = 0; j < 5; j++) { const s = new THREE.Mesh(new THREE.SphereGeometry(rand(4, 8), 8, 6), cm); s.position.set(j * 6 - 12 + rand(-2, 2), rand(-1, 2), rand(-3, 3)); s.scale.y = 0.55; c.add(s); }
        const a = rand(0, Math.PI * 2), d = rand(120, 220); c.position.set(Math.cos(a) * d, rand(55, 90), Math.sin(a) * d); clouds.add(c);
      }
      this.world.add(clouds);
      this.addUpdater((dt) => { clouds.rotation.y += dt * 0.004; }, true);
    }
  }

  buildGround(t) {
    const size = 520, seg = 96;
    const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, col = [], c1 = new THREE.Color(t.ground), c2 = new THREE.Color(t.ground2), ch = new THREE.Color(t.hills), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z);
      const rise = THREE.MathUtils.smoothstep(d, 36, 90);
      const y = -0.05 + rise * (6 + noise2(x, z) * 5) + THREE.MathUtils.smoothstep(d, 120, 250) * 18;
      pos.setY(i, y);
      tmp.copy(c1).lerp(c2, (noise2(x * 2.1, z * 1.7) + 1.5) / 3).lerp(ch, rise * 0.6);
      col.push(tmp.r, tmp.g, tmp.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const ground = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    ground.receiveShadow = true; this.world.add(ground);
    // The arena field: a mown oval with stripes.
    const fg = new THREE.CircleGeometry(30, 64); fg.rotateX(-Math.PI / 2); fg.scale(1, 1, 0.8);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const x = cv.getContext('2d');
    const fc = new THREE.Color(t.field);
    for (let i = 0; i < 16; i++) { const k = i % 2 ? 1 : 0.9; x.fillStyle = '#' + fc.clone().multiplyScalar(k).getHexString(); x.fillRect(0, i * 16, 256, 16); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2);
    const field = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    field.position.y = 0.04; field.receiveShadow = true; this.world.add(field);
  }

  buildMountains(t) {
    const m = new THREE.MeshLambertMaterial({ color: t.mountains, flatShading: true });
    const snow = new THREE.MeshLambertMaterial({ color: '#f4f8fb', flatShading: true });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rand(-0.1, 0.1), d = rand(190, 240), h = rand(40, 95), rad = rand(30, 55);
      const geo = new THREE.ConeGeometry(rad, h, 7, 3); const p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) if (p.getY(k) < h / 2 - 1) { p.setX(k, p.getX(k) * rand(0.85, 1.15)); p.setZ(k, p.getZ(k) * rand(0.85, 1.15)); }
      geo.computeVertexNormals();
      const mt = new THREE.Mesh(geo, m); mt.position.set(Math.cos(a) * d, h / 2 + 10, Math.sin(a) * d); this.world.add(mt);
      if (t.snowcaps && h > 60) { const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.32, h * 0.3, 7), snow); cap.position.copy(mt.position); cap.position.y += h * 0.36; this.world.add(cap); }
    }
  }

  buildStadium(t) {
    const stone = new THREE.MeshStandardMaterial({ color: t.stone, roughness: 0.95 });
    const wood = new THREE.MeshStandardMaterial({ color: t.wood, roughness: 0.9 });
    // Stone dais under the board, with steps.
    for (let i = 0; i < 3; i++) {
      const s = 11.2 + i * 1.6, step = new THREE.Mesh(new THREE.BoxGeometry(s, 0.22, s), stone);
      step.position.y = -0.11 - i * 0.22 + 0.14; /* top step sits below the board frame: no shared surfaces, no flicker */ step.receiveShadow = true; step.castShadow = i === 0; this.world.add(step);
    }
    // Corner braziers.
    const fireMat = new THREE.MeshBasicMaterial({ color: '#ffb347' });
    this.flames = [];
    for (const [x, z] of [[-6.6, -6.6], [6.6, -6.6], [-6.6, 6.6], [6.6, 6.6]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 1.6, 8), stone); post.position.set(x, 0.8 + 0.2, z); post.castShadow = true; this.world.add(post);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.22, 0.3, 10), new THREE.MeshStandardMaterial({ color: '#3a3330', metalness: 0.6, roughness: 0.5 })); bowl.position.set(x, 1.9, z); this.world.add(bowl);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 8), fireMat); fl.position.set(x, 2.35, z); this.world.add(fl); this.flames.push(fl);
      const pl = new THREE.PointLight('#ff9a3a', t.night ? 6 : 1.5, 9, 1.6); pl.position.set(x, 2.5, z); this.world.add(pl);
    }
    this.addUpdater((dt, time) => { this.flames.forEach((f, i) => { f.scale.set(1 + Math.sin(time * 9 + i) * 0.1, 1 + Math.sin(time * 13 + i * 2) * 0.2, 1 + Math.cos(time * 11 + i) * 0.1); }); }, true);
    // Four pavilions with tiered seating and roofs.
    this.crowdSeats = [];
    const pavilions = [{ a: 0, d: 17 }, { a: Math.PI, d: 17 }, { a: Math.PI / 2, d: 19 }, { a: -Math.PI / 2, d: 19 }];
    const bannerMats = t.banner.map((c) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
    this.banners = [];
    for (const [pi, pv] of pavilions.entries()) {
      const grp = new THREE.Group();
      const width = pi < 2 ? 20 : 15, tiers = 5;
      for (let k = 0; k < tiers; k++) {
        const tier = new THREE.Mesh(new THREE.BoxGeometry(width, 0.6 + k * 0.6, 1.3), k % 2 ? wood : stone);
        tier.position.set(0, (0.6 + k * 0.6) / 2, k * 1.3); tier.castShadow = tier.receiveShadow = true; grp.add(tier);
        for (let sx = -width / 2 + 0.7; sx < width / 2 - 0.5; sx += 0.75) this.crowdSeats.push({ grp, x: sx + rand(-0.12, 0.12), y: 0.6 + k * 0.6, z: k * 1.3 + 0.15 });
      }
      // Back wall, roof posts and roof.
      const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 4.5, 0.4), wood); wall.position.set(0, 2.25, tiers * 1.3 - 0.4); wall.castShadow = true; grp.add(wall);
      for (const px of [-width / 2, -width / 6, width / 6, width / 2]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6.5, 6), wood); post.position.set(px, 3.25, -0.4); post.castShadow = true; grp.add(post); }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 1.2, 0.25, tiers * 1.3 + 1.8), new THREE.MeshStandardMaterial({ color: t.banner[pi % 2], roughness: 0.8 }));
      roof.position.set(0, 6.6, tiers * 0.65 - 0.4); roof.rotation.x = -0.12; roof.castShadow = true; grp.add(roof);
      // Pennants along the roof edge.
      for (let bx = -width / 2; bx <= width / 2; bx += 2.5) {
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.1, 1, 4), bannerMats[(bx / 2.5 | 0) & 1]); flag.position.set(bx, 5.9, -1.2); grp.add(flag); this.banners.push(flag);
      }
      grp.position.set(Math.sin(pv.a) * pv.d, 0, Math.cos(pv.a) * pv.d); grp.rotation.y = pv.a; this.world.add(grp);
    }
    this.addUpdater((dt, time) => { this.banners.forEach((b, i) => { b.rotation.y = Math.sin(time * 2 + i) * 0.25; b.rotation.x = Math.sin(time * 3 + i * 0.7) * 0.08; }); }, true);
    this.buildCrowd(t);
  }

  buildCrowd(t) {
    const n = this.quality === 'low' ? Math.min(this.crowdSeats.length, 260) : this.crowdSeats.length;
    const seats = this.crowdSeats.sort(() => Math.random() - 0.5).slice(0, n);
    const bodyG = new THREE.CylinderGeometry(0.2, 0.26, 0.75, 6); bodyG.translate(0, 0.375, 0);
    const headG = new THREE.SphereGeometry(0.17, 8, 6);
    const armG = new THREE.BoxGeometry(0.09, 0.45, 0.09); armG.translate(0, 0.22, 0);
    const bodies = new THREE.InstancedMesh(bodyG, new THREE.MeshLambertMaterial(), n);
    const heads = new THREE.InstancedMesh(headG, new THREE.MeshLambertMaterial(), n);
    const arms = new THREE.InstancedMesh(armG, new THREE.MeshLambertMaterial(), n * 2);
    const shirts = ['#c0392b', '#2980b9', '#27ae60', '#f1c40f', '#8e44ad', '#e67e22', '#ecf0f1', '#34495e', '#16a085', '#d35400', ...t.banner, ...t.banner];
    const skins = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a0d080', '#9ab0d0'];
    const c = new THREE.Color();
    this.fans = seats.map((s, i) => {
      bodies.setColorAt(i, c.set(pick(shirts))); heads.setColorAt(i, c.set(pick(skins)));
      arms.setColorAt(i * 2, c.set(pick(skins))); arms.setColorAt(i * 2 + 1, c);
      const wp = new THREE.Vector3(s.x, s.y, s.z); s.grp.localToWorld(wp);
      return { p: wp, ry: s.grp.rotation.y + Math.PI, ph: rand(0, 10), sp: rand(4, 7), ex: rand(0.6, 1.2) };
    });
    [bodies, heads, arms].forEach((m) => { m.instanceColor.needsUpdate = true; m.castShadow = false; this.world.add(m); });
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), E = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0);
    this.addUpdater((dt, time) => {
      const ch = this.cheer;
      for (let i = 0; i < this.fans.length; i++) {
        const f = this.fans[i], bounce = Math.max(0, Math.sin(time * f.sp + f.ph)) * 0.18 * ch * f.ex + Math.sin(time * 1.3 + f.ph) * 0.01;
        Q.setFromAxisAngle(up, f.ry); P.copy(f.p); P.y += bounce;
        M.compose(P, Q, S); bodies.setMatrixAt(i, M);
        P.y += 0.9; M.compose(P, Q, S); heads.setMatrixAt(i, M);
        const raise = ch > 0.5 ? 2.6 + Math.sin(time * f.sp * 1.3 + f.ph) * 0.4 : 0.15 + ch * 1.5 * Math.max(0, Math.sin(time * 2 + f.ph));
        for (const side of [-1, 1]) {
          E.set(0, f.ry, side * raise, 'YXZ'); Q.setFromEuler(E);
          P.copy(f.p); P.y += 0.68 + bounce; P.x += Math.cos(f.ry) * 0.25 * side; P.z -= Math.sin(f.ry) * 0.25 * side;
          M.compose(P, Q, S); arms.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), M);
        }
      }
      bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = arms.instanceMatrix.needsUpdate = true;
      this.cheer += (0.15 - this.cheer) * Math.min(1, dt * 0.35);
    }, true);
  }

  buildTrees(t) {
    const count = this.quality === 'low' ? 140 : 320;
    const trunkMat = new THREE.MeshLambertMaterial({ color: t.id === 'winter' ? '#4a3a2a' : '#6a4a2a' });
    const kinds = {
      pine: () => { const g = new THREE.ConeGeometry(1.6, 4.5, 7); g.translate(0, 4.2, 0); const g2 = new THREE.ConeGeometry(1.2, 3, 7); g2.translate(0, 6.2, 0); return [g, g2]; },
      tree: () => { const g = new THREE.IcosahedronGeometry(2.1, 0); g.translate(0, 4.2, 0); return [g]; },
      birch: () => { const g = new THREE.IcosahedronGeometry(1.5, 0); g.scale(1, 1.5, 1); g.translate(0, 4.8, 0); return [g]; },
      palm: () => { const gs = []; for (let i = 0; i < 6; i++) { const g = new THREE.ConeGeometry(0.5, 3.2, 4); g.rotateZ(Math.PI / 2 + 0.5); g.translate(1.5, 5.2, 0); g.rotateY(i * Math.PI / 3); gs.push(g); } return gs; },
      dead: () => { const g = new THREE.CylinderGeometry(0.05, 0.12, 2, 4); g.rotateZ(0.8); g.translate(0.6, 3.4, 0); const g2 = g.clone(); g2.rotateY(2.2); return [g, g2]; },
      crystal: () => { const g = new THREE.OctahedronGeometry(1.4, 0); g.scale(0.6, 2.2, 0.6); g.translate(0, 3.2, 0); return [g]; },
    };
    const M = new THREE.Matrix4(), c = new THREE.Color();
    for (const kind of t.trees) {
      const n = Math.floor(count / t.trees.length);
      const trunkG = new THREE.CylinderGeometry(0.18, 0.3, kind === 'palm' ? 5.2 : 3, 5); trunkG.translate(0, kind === 'palm' ? 2.6 : 1.5, 0);
      const trunks = kind === 'crystal' ? null : new THREE.InstancedMesh(trunkG, trunkMat, n);
      const parts = kinds[kind]().map((g) => new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(kind === 'crystal' ? { emissive: '#6040a0', emissiveIntensity: 0.6, flatShading: true } : { flatShading: true }), n));
      for (let i = 0; i < n; i++) {
        let x, z, d;
        do { x = rand(-150, 150); z = rand(-150, 150); d = Math.hypot(x, z); } while (d < 32 || (Math.abs(x) < 14 && Math.abs(z) < 30 && d < 40));
        const s = rand(0.7, 1.5), y = THREE.MathUtils.smoothstep(d, 36, 90) * (6 + noise2(x, z) * 5) - 0.1;
        M.makeRotationY(rand(0, 6.28)).scale(new THREE.Vector3(s, s * rand(0.85, 1.2), s)).setPosition(x, y, z);
        if (trunks) trunks.setMatrixAt(i, M);
        const col = c.set(pick(t.foliage)).offsetHSL(0, 0, rand(-0.05, 0.05));
        parts.forEach((p) => { p.setMatrixAt(i, M); p.setColorAt(i, col); });
      }
      if (trunks) { trunks.castShadow = true; this.world.add(trunks); }
      parts.forEach((p) => { p.castShadow = true; p.instanceColor.needsUpdate = true; this.world.add(p); });
    }
  }

  buildFlowers(t) {
    const n = this.quality === 'low' ? 300 : 900;
    const g = new THREE.IcosahedronGeometry(0.12, 0);
    const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ emissive: t.night ? '#202040' : '#000000' }), n);
    const M = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      let x, z, d; do { x = rand(-60, 60); z = rand(-60, 60); d = Math.hypot(x, z); } while (d < 9 || (Math.abs(x) < 12 && Math.abs(z) < 26 && d > 14 && d < 28));
      const y = THREE.MathUtils.smoothstep(d, 36, 90) * (6 + noise2(x, z) * 5) + 0.08;
      M.makeTranslation(x, y, z); m.setMatrixAt(i, M); m.setColorAt(i, c.set(pick(t.flowers)));
    }
    m.instanceColor.needsUpdate = true; this.world.add(m);
  }

  buildParticles(t) {
    if (!t.particles || t.particles === 'none') return;
    const n = 400, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos[i * 3] = rand(-30, 30); pos[i * 3 + 1] = rand(0, 18); pos[i * 3 + 2] = rand(-30, 30); vel.push(rand(0.5, 1.5)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const colors = { pollen: '#fff7a0', leaves: '#e07a2a', snow: '#ffffff', dust: '#e8d0a0', petals: '#ffb6d0', fireflies: '#c8ff70', embers: '#ff7a2a', sparkles: '#c8f0ff' };
    const sizes = { snow: 0.18, leaves: 0.22, petals: 0.2, fireflies: 0.16, embers: 0.12, sparkles: 0.14, pollen: 0.07, dust: 0.08 };
    const glow = ['fireflies', 'embers', 'sparkles'].includes(t.particles);
    const m = new THREE.PointsMaterial({ color: colors[t.particles], size: sizes[t.particles], transparent: true, opacity: 0.85, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending });
    const pts = new THREE.Points(g, m); this.world.add(pts);
    const fall = ['snow', 'leaves', 'petals'].includes(t.particles), rise = t.particles === 'embers';
    this.addUpdater((dt, time) => {
      for (let i = 0; i < n; i++) {
        let y = pos[i * 3 + 1];
        if (fall) { y -= dt * vel[i] * 0.8; pos[i * 3] += Math.sin(time + i) * dt * 0.5; }
        else if (rise) y += dt * vel[i];
        else { y += Math.sin(time * vel[i] + i) * dt * 0.3; pos[i * 3] += Math.cos(time * 0.5 + i) * dt * 0.2; }
        if (y < 0) y = 18; if (y > 18) y = 0.2;
        pos[i * 3 + 1] = y;
      }
      g.attributes.position.needsUpdate = true;
      if (glow) m.opacity = 0.6 + Math.sin(time * 3) * 0.3;
    }, true);
  }

  buildLava() {
    const g = new THREE.RingGeometry(31, 38, 64); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color: '#ff5a1a' });
    const lava = new THREE.Mesh(g, m); lava.position.y = 0.05; lava.scale.z = 0.8; this.world.add(lava);
    this.addUpdater((dt, time) => { m.color.setHSL(0.04 + Math.sin(time * 0.8) * 0.02, 1, 0.5 + Math.sin(time * 1.7) * 0.06); }, true);
  }

  buildBoard(t) {
    this.boardGroup.clear();
    // Polished stone tiles with veins, slightly bevelled and separated by a thin groove.
    const tileTex = (base, vein) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
      c.fillStyle = base; c.fillRect(0, 0, 256, 256);
      const img = c.getImageData(0, 0, 256, 256), d = img.data, bc = new THREE.Color(base), vc = new THREE.Color(vein);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const n = noise2(x * 0.9, y * 0.9) * 0.5 + noise2(x * 3.1 + 40, y * 2.7) * 0.25;
        const v = Math.pow(Math.abs(Math.sin((x * 0.035 + y * 0.02) + n * 3.2)), 18) * 0.55 + (Math.random() - 0.5) * 0.04 + n * 0.06;
        const i = (y * 256 + x) * 4; d[i] = 255 * THREE.MathUtils.clamp(bc.r + (vc.r - bc.r) * v, 0, 1); d[i + 1] = 255 * THREE.MathUtils.clamp(bc.g + (vc.g - bc.g) * v, 0, 1); d[i + 2] = 255 * THREE.MathUtils.clamp(bc.b + (vc.b - bc.b) * v, 0, 1);
      }
      c.putImageData(img, 0, 0);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); return tx;
    };
    const lc = new THREE.Color(t.light), dc = new THREE.Color(t.dark);
    const lightTex = tileTex(t.light, '#' + lc.clone().multiplyScalar(0.72).getHexString()), darkTex = tileTex(t.dark, '#' + dc.clone().lerp(new THREE.Color('#ffffff'), 0.25).getHexString());
    const light = new THREE.MeshStandardMaterial({ map: lightTex, roughness: 0.28, metalness: 0.02 });
    const dark = new THREE.MeshStandardMaterial({ map: darkTex, roughness: 0.32, metalness: 0.02 });
    const tileG = new RoundedBoxGeometry(0.97, 0.2, 0.97, 2, 0.025);
    for (let s = 0; s < 64; s++) {
      const { x, z } = sqToXZ(s), isDark = ((s >> 3) + (s & 7)) & 1;
      const tile = new THREE.Mesh(tileG, isDark ? dark : light); tile.position.set(x, 0.34, z); tile.rotation.y = (s % 4) * Math.PI / 2; tile.receiveShadow = true; this.boardGroup.add(tile);
    }
    // Grout under the tiles, a carved wooden frame and a gold inlay.
    const grout = new THREE.Mesh(new THREE.BoxGeometry(8.04, 0.1, 8.04), new THREE.MeshStandardMaterial({ color: '#1a120c', roughness: 0.9 })); grout.position.y = 0.33; this.boardGroup.add(grout);
    const frameM = new THREE.MeshStandardMaterial({ color: t.frame, roughness: 0.45, metalness: 0.05 });
    const frame = new THREE.Mesh(new RoundedBoxGeometry(9.0, 0.32, 9.0, 3, 0.08), frameM); frame.position.y = 0.24; frame.receiveShadow = frame.castShadow = true; this.boardGroup.add(frame);
    const goldM = new THREE.MeshStandardMaterial({ color: '#d4a93a', roughness: 0.25, metalness: 0.9 });
    for (const [w, d, x, z] of [[8.2, 0.05, 0, 4.1], [8.2, 0.05, 0, -4.1], [0.05, 8.2, 4.1, 0], [0.05, 8.2, -4.1, 0]]) { const g = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), goldM); g.position.set(x, 0.405, z); this.boardGroup.add(g); }
    // Engraved coordinates around the frame.
    const lbl = (txt, x, z) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
      c.fillStyle = t.light; c.font = 'bold 44px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 32, 34);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), new THREE.MeshBasicMaterial({ map: tx, transparent: true, opacity: 0.85 }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.41, z); this.boardGroup.add(m); return m;
    };
    this.coordLabels = [];
    for (let i = 0; i < 8; i++) {
      this.coordLabels.push(lbl('abcdefgh'[i], i - 3.5, 4.25), lbl('abcdefgh'[i], i - 3.5, -4.25));
      this.coordLabels.push(lbl(String(8 - i), -4.25, i - 3.5), lbl(String(8 - i), 4.25, i - 3.5));
    }
    this.orientLabels();
    this.hl = new THREE.Group(); this.boardGroup.add(this.hl);
  }

  orientLabels() { (this.coordLabels || []).forEach((m) => { m.rotation.z = this.side === 'b' ? Math.PI : 0; }); }

  // ---------------------------------------------------------------- highlights
  clearHighlights() { if (this.hl) this.hl.clear(); }
  markSquare(s, color, opacity, kind) {
    const { x, z } = sqToXZ(s);
    let m;
    if (kind === 'dot') m = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
    else if (kind === 'ring') m = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.47, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
    else m = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.452, z); m.renderOrder = 2; m.material.depthWrite = false;
    m.material.polygonOffset = true; m.material.polygonOffsetFactor = -4; m.material.polygonOffsetUnits = -4;
    this.hl.add(m); return m;
  }

  // ---------------------------------------------------------------- camera
  setSide(side) { this.side = side; this.camGoal.az = side === 'w' ? 0 : Math.PI; this.orientLabels(); }
  setMode(mode) {
    this.mode = mode;
    if (mode === 'top') Object.assign(this.camGoal, { pol: 0.001, dist: 12.6 }); else Object.assign(this.camGoal, { pol: 0.95, dist: 14.5 });
    this.camGoal.target.set(0, 0, mode === 'top' ? 0 : 0.3);
    this.camGoal.az = this.side === 'w' ? 0 : Math.PI;
  }
  focus(pos, dist, pol, azOffset) {
    this.camGoal.target.copy(pos); this.camGoal.dist = dist; this.camGoal.pol = pol;
    if (azOffset != null) this.camGoal.az = (this.side === 'w' ? 0 : Math.PI) + azOffset;
  }
  resetFocus() { this.setMode(this.mode); }
  orbit(dx, dy) {
    if (this.mode === 'top') { this.camGoal.az -= dx * 0.006; return; }
    this.camGoal.az -= dx * 0.006; this.camGoal.pol = THREE.MathUtils.clamp(this.camGoal.pol - dy * 0.004, 0.25, 1.35);
  }
  zoom(f) { this.camGoal.dist = THREE.MathUtils.clamp(this.camGoal.dist * f, 7, 26); }
  shake(t) { this.shakeT = Math.max(this.shakeT, t); }
  roar(level) { this.cheer = Math.max(this.cheer, level); }

  updateCamera(dt) {
    const k = 1 - Math.exp(-dt * 4.5), c = this.cam, g = this.camGoal;
    let daz = g.az - c.az; while (daz > Math.PI) daz -= Math.PI * 2; while (daz < -Math.PI) daz += Math.PI * 2;
    c.az += daz * k; c.pol += (g.pol - c.pol) * k; c.dist += (g.dist - c.dist) * k; c.target.lerp(g.target, k);
    const d = c.dist * (this.fitScale || 1);
    const sp = Math.sin(c.pol), x = c.target.x + Math.sin(c.az) * sp * d, z = c.target.z + Math.cos(c.az) * sp * d, y = c.target.y + Math.cos(c.pol) * d;
    this.camera.position.set(x, y, z);
    if (this.shakeT > 0) { this.shakeT -= dt; const a = this.shakeT * 0.25; this.camera.position.x += rand(-a, a); this.camera.position.y += rand(-a, a); }
    // In top view, keep "up" on screen pointing away from the player.
    if (c.pol < 0.05) this.camera.up.set(-Math.sin(c.az), 0, -Math.cos(c.az)); else this.camera.up.set(0, 1, 0);
    this.camera.lookAt(c.target);
  }

  // ---------------------------------------------------------------- picking
  pickSquare(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    // Prefer hitting a piece, then fall back to the board plane.
    const hits = this.raycaster.intersectObjects(this.pieceLayer.children, true);
    for (const h of hits) { let o = h.object; while (o && o.userData.sq == null) o = o.parent; if (o && o.userData.sq != null && !o.userData.dying) return o.userData.sq; }
    const p = new THREE.Vector3(); this.plane.constant = -0.44;
    if (!this.raycaster.ray.intersectPlane(this.plane, p)) return -1;
    const f = Math.floor(p.x + 4), row = Math.floor(p.z + 4);
    if (f < 0 || f > 7 || row < 0 || row > 7) return -1;
    return row * 8 + f;
  }

  addUpdater(fn, world) { fn.world = !!world; this.updaters.add(fn); return fn; }
  removeUpdater(fn) { this.updaters.delete(fn); }

  loop() {
    requestAnimationFrame(this.loop);
    if (this.paused) return;
    const dt = Math.min(this.clock.getDelta(), 0.05) * (this.timeScale || 1), time = this.clock.elapsedTime;
    this.updaters.forEach((u) => u(dt, time));
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
