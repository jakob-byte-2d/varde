// Stua, bordet, brettet og steinene. Mål i mm, med z opp, som i CNC-modellen. 1 enhet i scenen er 100 mm.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CELLS, STONES } from './rules.js';

const U = 0.01, PITCH = 40, ROW = PITCH * Math.sqrt(3) / 2;
const THICK = 20, DISH_R = 42, DISH_D = 34, DISH = DISH_R - Math.sqrt(DISH_R ** 2 - (DISH_D / 2) ** 2);
const ON_BOARD = THICK - DISH + 0.73, TIER = 10.54, FLOOR = -420;
const v = (x, y, z) => new T.Vector3(x * U, z * U, -y * U);
export const cellPos = (i, level = 0) => v((CELLS[i].q + CELLS[i].r / 2) * PITCH, CELLS[i].r * ROW, ON_BOARD + level * TIER);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---------- teksturer ---------- */
const canvas = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
};
const wood = (base, grain, { size = 512, lines = 150, planks = 0, strength = 0.2 } = {}) => canvas(size, size, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const strip = (y0, y1) => {
    g.save(); g.beginPath(); g.rect(0, y0, w, y1 - y0); g.clip();
    g.fillStyle = rnd() < 0.5 ? '#000' : '#fff'; g.globalAlpha = rnd() * 0.09; g.fillRect(0, y0, w, y1 - y0);
    const a = 2 + rnd() * 5, p = rnd() * 6, n = Math.round(lines * (y1 - y0) / h);
    g.strokeStyle = grain;
    for (let i = 0; i < n; i++) {
      const y = y0 + rnd() * (y1 - y0); g.globalAlpha = strength * (0.25 + rnd()); g.lineWidth = 0.4 + rnd() * rnd() * 3;
      g.beginPath();
      // Hele perioder, så teksturen kan gjentas uten skjøt.
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + a * Math.sin(p + x / w * Math.PI * 2) + a * 0.4 * Math.sin(p * 2 + y * 0.05 + x / w * Math.PI * 4));
      g.stroke();
    }
    g.restore();
  };
  if (!planks) return strip(0, h);
  for (let k = 0; k < planks; k++) {
    const y0 = k * h / planks, y1 = (k + 1) * h / planks; strip(y0, y1);
    g.fillStyle = '#2b1a0e'; g.globalAlpha = 0.45; g.fillRect(0, y0, w, 1.5); g.fillRect((k * 0.37 % 1) * w, y0, 1.5, y1 - y0); g.globalAlpha = 1;
  }
});
const weave = (base, a = 0.09) => canvas(128, 128, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { g.fillStyle = (x + y) % 8 ? '#000' : '#fff'; g.globalAlpha = rnd() * a; g.fillRect(x, y, 4, 4); }
});
const planar = (geo, mm, ox = 0, oy = 0) => {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / (mm * U) + ox; uv[i * 2 + 1] = (p.getZ(i) + p.getY(i) * 0.6) / (mm * U) + oy; }
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); return geo;
};

const tone = (g, f) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.fill(f(i), i * 3, i * 3 + 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };

/* ---------- stein og brett, samme form som fresemodellen ---------- */
const stoneProfile = () => {
  const D = 33, H = 12, DR = 45, CR = 40, FOOT = 14, de = D / 2 - 3, drop = Math.sqrt(DR ** 2 - FOOT ** 2 / 4), top = drop - Math.sqrt(DR ** 2 - de ** 2);
  const ce = D / 2 - 3.2, cd = CR - Math.sqrt(CR ** 2 - ce ** 2), lean = Math.asin(de / DR), sr = 3 / (1 - Math.sin(lean)), belly = top + sr * Math.cos(lean);
  const pts = [[0, 0], [FOOT / 2, 0]];
  for (let i = 1; i <= 5; i++) { const x = FOOT / 2 + (de - FOOT / 2) * i / 5; pts.push([x, drop - Math.sqrt(DR ** 2 - x * x)]); }
  for (let i = 1; i <= 6; i++) { const a = lean + (Math.PI / 2 - lean) * i / 6; pts.push([D / 2 - sr + sr * Math.sin(a), belly - sr * Math.cos(a)]); }
  const up = H - belly, ur = (up * up + 3.2 * 3.2) / 6.4, amax = Math.asin(Math.min(1, up / ur));
  for (let i = 1; i <= 7; i++) { const a = amax * i / 7; pts.push([D / 2 - ur + ur * Math.cos(a), belly + ur * Math.sin(a)]); }
  pts.push([ce - 0.5, H - 0.05]);
  for (let i = 5; i >= 0; i--) { const x = (ce - 1) * i / 5; pts.push([x, H - cd + CR - Math.sqrt(CR ** 2 - x * x)]); }
  return { pts, ce, belly };
};
const stoneShape = () => {
  const { pts, ce, belly } = stoneProfile(), g = new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x * U, y * U)), 40);
  // Litt mørkere nede i skålen og under magen, der lyset ikke når.
  return tone(g, i => { const j = i % pts.length, [x, y] = pts[j]; return j >= pts.length - 7 ? 0.74 + 0.2 * (x / ce) ** 2 : y < belly ? 0.62 + 0.38 * y / belly : 1; });
};
const hexRing = (inset) => { // sekskant 290 mm over flatene med 16 mm hjørner, trukket innover
  const out = [], R = 16, c = (145 - R) / Math.cos(Math.PI / 6);
  for (let k = 0; k < 6; k++) for (let i = 0; i <= 5; i++) {
    const a = k * Math.PI / 3 + (i / 5 - 0.5) * Math.PI / 3;
    out.push([c * Math.cos(k * Math.PI / 3) + (R - inset) * Math.cos(a), c * Math.sin(k * Math.PI / 3) + (R - inset) * Math.sin(a)]);
  }
  return out;
};
const boardGeometry = () => {
  const rings = [[0, 0], [0, THICK - 8]];
  for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; rings.push([8 - 8 * Math.cos(a), THICK - 8 + 8 * Math.sin(a)]); }
  const pos = [], idx = [], n = hexRing(0).length;
  for (const [inset, z] of rings) for (const [x, y] of hexRing(inset)) pos.push(x * U, z * U, -y * U);
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
  const side = new T.BufferGeometry(); side.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); side.setIndex(idx); side.computeVertexNormals();
  const shape = new T.Shape(hexRing(8).map(([x, y]) => new T.Vector2(x * U, y * U)));
  for (const c of CELLS) { const h = new T.Path(); h.absarc((c.q + c.r / 2) * PITCH * U, c.r * ROW * U, DISH_D / 2 * U, 0, Math.PI * 2, true); shape.holes.push(h); }
  const top = new T.ShapeGeometry(shape, 20); top.rotateX(-Math.PI / 2); top.translate(0, THICK * U, 0);
  const bowlPts = []; for (let i = 0; i <= 8; i++) { const x = DISH_D / 2 * i / 8; bowlPts.push(new T.Vector2(x * U, (THICK - DISH + DISH_R - Math.sqrt(DISH_R ** 2 - x * x)) * U)); }
  const bowl = tone(new T.LatheGeometry(bowlPts, 40), i => 0.66 + 0.26 * ((i % 9) / 8) ** 2);
  tone(side, () => 1); tone(top, () => 1);
  const bowls = CELLS.map(c => bowl.clone().translate((c.q + c.r / 2) * PITCH * U, 0, -c.r * ROW * U));
  return planar(mergeGeometries([side, top, ...bowls].map(g => { const x = g.index ? g.toNonIndexed() : g; x.deleteAttribute('uv'); return x; })), 330);
};

// Enklere former til fysikken. Steinene griper i hverandre langs kanten av skålen, så her får de en
// bred fot og en flat topp i stablehøyden. Gropene får flat bunn i høyden der steinen hviler.
export const bodyShapes = () => {
  const LIP = 13, stone = [[12.5, 0, TIER], [16.5, 3, 8]].map(a => a.map(x => x * U));
  // Tre bord på kryss blir akkurat sekskanten.
  const slabs = [0, 1, 2].map(k => ({ size: [290 / Math.sqrt(3) * U, ON_BOARD * U, 290 * U], yaw: k * Math.PI / 3 }));
  const vertices = [], indices = [], M = 18;
  for (const c of CELLS) {
    const n = vertices.length / 3, cx = (c.q + c.r / 2) * PITCH, cy = c.r * ROW;
    for (const [r, z] of [[LIP, ON_BOARD - 0.02], [DISH_D / 2, THICK]]) for (let i = 0; i < M; i++) { const a = i / M * Math.PI * 2; vertices.push((cx + r * Math.cos(a)) * U, z * U, -(cy + r * Math.sin(a)) * U); }
    for (let i = 0; i < M; i++) { const k = (i + 1) % M; indices.push(n + i, n + k, n + M + i, n + k, n + M + k, n + M + i); }
  }
  const n = vertices.length / 3, shape = new T.Shape(hexRing(8).map(([x, y]) => new T.Vector2(x * U, y * U)));
  for (const c of CELLS) { const h = new T.Path(); h.absarc((c.q + c.r / 2) * PITCH * U, c.r * ROW * U, DISH_D / 2 * U, 0, Math.PI * 2, true); shape.holes.push(h); }
  const top = new T.ShapeGeometry(shape, 9), p = top.attributes.position;
  for (let i = 0; i < p.count; i++) vertices.push(p.getX(i), THICK * U, -p.getY(i)); for (const k of top.index.array) indices.push(n + k);
  return { stone, slabs, dishes: { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) } };
};

export class Room {
  constructor(host, { low = false } = {}) {
    this.low = low; this.host = host;
    const r = this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.06;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false;
    host.appendChild(r.domElement);
    this.scene = new T.Scene(); this.scene.background = new T.Color('#4d5a52');
    const pm = new T.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.28; pm.dispose();
    this.camera = new T.PerspectiveCamera(40, 1, 0.3, 90);
    const c = this.controls = new OrbitControls(this.camera, r.domElement);
    c.enablePan = false; c.enableDamping = true; c.dampingFactor = 0.09; c.minPolarAngle = 0.12; c.maxPolarAngle = 1.32; c.minAzimuthAngle = -1.15; c.maxAzimuthAngle = 1.15; c.minDistance = 3.2; c.maxDistance = 15;
    c.addEventListener('change', () => this.wake(120)); c.addEventListener('start', () => { this.touched = true; });
    this.flight = []; this.until = 0; this.turned = false;
    this.lights(); this.furnish(); this.game();
    new ResizeObserver(() => this.resize()).observe(host); this.resize(true);
    const loop = now => { requestAnimationFrame(loop); this.frame(now); }; requestAnimationFrame(loop);
    r.domElement.addEventListener('webglcontextrestored', () => { this.shadow(); });
  }

  /* ---------- tegning bare når noe skjer, så mobilen sparer strøm ---------- */
  wake(ms = 60) { this.until = Math.max(this.until, performance.now() + ms); }
  shadow() { this.renderer.shadowMap.needsUpdate = true; this.wake(); }
  frame(now) {
    if (document.hidden) return;
    if (this.flight.length) {
      this.flight = this.flight.filter(f => {
        const k = Math.min(1, Math.max(0, (now - f.start) / f.ms)); f.step(k); if (k < 1) return true; f.done?.(); return false;
      });
      this.shadow();
    }
    if (this.toy && !this.tidying) {
      const sec = Math.min(0.05, (now - (this.before ?? now)) / 1000);
      if (this.toy.advance(sec)) { this.follow(); this.shadow(); }
    }
    this.before = now;
    if (now > this.until) return;
    this.controls.update(); this.renderer.render(this.scene, this.camera);
  }
  tween(ms, step, delay = 0) {
    return new Promise(done => {
      const f = { start: performance.now() + delay, ms, step, done }; this.flight.push(f); this.wake(ms + delay + 100);
      // Nettleseren tegner ikke når fanen ligger i bakgrunnen. Da skal spillet likevel gå videre.
      setTimeout(() => { if (this.flight.includes(f)) { this.flight = this.flight.filter(x => x !== f); step(1); done(); this.shadow(); } }, ms + delay + 600);
    });
  }
  resize(first) {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.low ? 1.25 : 2)); this.renderer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (first || !this.touched) this.home(true); this.wake();
  }
  // wide viser hele stua bak startmenyen.
  home(now, wide = this.wide) {
    this.wide = wide;
    const a = this.camera.aspect, t = Math.tan(this.camera.fov * Math.PI / 360), tall = a < 0.8;
    const dist = wide ? (tall ? 15 : 13) : Math.min(15, Math.max(2.75 / t, 1.8 / (t * a))), el = (wide ? 17 : tall ? 43 : 31) * Math.PI / 180;
    const target = wide ? v(tall ? 20 : -260, 250, 150) : v(0, tall ? 25 : 12, tall ? 15 : 22), az = wide ? (tall ? 0.08 : 0.2) : 0;
    const pos = target.clone().add(new T.Vector3(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist));
    this.touched = false;
    if (now) { this.camera.position.copy(pos); this.controls.target.copy(target); this.controls.update(); return this.wake(); }
    const p0 = this.camera.position.clone(), t0 = this.controls.target.clone();
    this.tween(1100, k => { const e = k * k * (3 - 2 * k); this.camera.position.lerpVectors(p0, pos, e); this.controls.target.lerpVectors(t0, target, e); });
  }

  lights() {
    const s = this.scene;
    s.add(new T.HemisphereLight('#dfe9ef', '#8a6a4c', 0.55));
    const sun = new T.DirectionalLight('#ffe2bd', 2.1); sun.position.copy(v(-560, 760, 900)); sun.target.position.copy(v(0, 0, 0)); s.add(sun, sun.target);
    sun.castShadow = true; const c = sun.shadow.camera; c.left = -7.4; c.right = 7.4; c.top = 6; c.bottom = -6; c.near = 2; c.far = 30;
    sun.shadow.mapSize.setScalar(this.low ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; sun.shadow.radius = 3;
    const lamp = new T.PointLight('#ffb870', 60, 40, 2); lamp.position.copy(v(1000, 1350, 850)); s.add(lamp);
    const fill = new T.DirectionalLight('#cfd9e2', 0.4); fill.position.copy(v(300, -900, 700)); s.add(fill);
  }

  furnish() {
    const s = this.scene, low = this.low;
    const M = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.75, ...o });
    const add = (geo, mat, x, y, z, o = {}) => {
      const m = new T.Mesh(geo, mat); m.position.copy(v(x, y, z)); if (o.turn) m.rotation.y = o.turn; if (o.tilt) m.rotation.x = o.tilt; if (o.roll) m.rotation.z = o.roll;
      m.castShadow = !!o.cast; m.receiveShadow = o.receive !== false; (o.in || s).add(m); return m;
    };
    const box = (w, d, h, r, mat, x, y, z, o) => add(r ? new RoundedBoxGeometry(w * U, h * U, d * U, low ? 2 : 4, r * U) : new T.BoxGeometry(w * U, h * U, d * U), mat, x, y, z + h / 2, o);
    const cyl = (r1, r2, h, mat, x, y, z, o) => add(new T.CylinderGeometry(r2 * U, r1 * U, h * U, 36), mat, x, y, z + h / 2, o);
    const lathe = (pts, mat, x, y, z, o) => add(new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(a * U, b * U)), 44), mat, x, y, z, o);
    const blob = canvas(128, 128, (g, w) => { const q = g.createRadialGradient(64, 64, 6, 64, 64, 64); q.addColorStop(0, 'rgba(20,12,6,.62)'); q.addColorStop(0.55, 'rgba(20,12,6,.32)'); q.addColorStop(1, 'rgba(20,12,6,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
    const under = (w, d, x, y, z = FLOOR + 14) => { const m = add(new T.PlaneGeometry(w * U, d * U), new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }), x, y, z, { receive: false }); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; return m; };

    // Rom
    const floor = wood('#b98d5f', '#5b3a1e', { size: 1024, planks: 9, lines: 240 }); floor.repeat.set(3.2, 3.6);
    const f = add(new T.PlaneGeometry(52, 45), M('#fff', { map: floor, roughness: 0.55 }), 0, -250, FLOOR); f.rotation.x = -Math.PI / 2;
    const wall = M('#6f8074', { roughness: 0.95 }), side = M('#e4ded0', { roughness: 0.95 });
    add(new T.PlaneGeometry(52, 26), wall, 0, 2000, FLOOR + 1300);
    for (const k of [-1, 1]) add(new T.PlaneGeometry(45, 26), side, k * 2600, -250, FLOOR + 1300, { turn: -k * Math.PI / 2 });
    const back = add(new T.PlaneGeometry(52, 26), side, 0, -2500, FLOOR + 1300); back.rotation.y = Math.PI;
    const roof = add(new T.PlaneGeometry(52, 45), side, 0, -250, FLOOR + 2600); roof.rotation.x = Math.PI / 2;
    box(5200, 18, 110, 0, M('#eee9dd'), 0, 1990, FLOOR);

    // Vindu med vinterkveld utenfor
    const outside = canvas(512, 512, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#9fc0d6'); q.addColorStop(0.55, '#f3e3c8'); q.addColorStop(0.72, '#f7cf9f'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      for (const [y, c, a] of [[330, '#93a8ad', 26], [372, '#6b8583', 34], [420, '#48605a', 30]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 7) g.lineTo(x, y - a * (0.5 + 0.5 * Math.sin(x * 0.013 + y)) - (x / 7 % 2 ? 0 : 9 + rnd() * 16)); g.lineTo(w, h); g.fill(); }
      g.fillStyle = '#eef1ee'; g.fillRect(0, 452, w, 60);
      g.strokeStyle = '#f2efe8'; for (const x of [70, 392, 452]) { g.lineWidth = 11; g.beginPath(); g.moveTo(x, 470); g.lineTo(x + 5, 0); g.stroke(); g.fillStyle = '#39413e'; for (let i = 0; i < 16; i++) g.fillRect(x - 5 + rnd() * 6, rnd() * 460, 3 + rnd() * 5, 2); }
    });
    const white = M('#f3efe6', { roughness: 0.5 });
    add(new T.PlaneGeometry(13, 12.5), new T.MeshBasicMaterial({ map: outside }), -900, 1992, 1000);
    for (const x of [-1570, -900, -230]) box(46, 60, 1320, 5, white, x, 1985, 345);
    for (const z of [335, 980, 1625]) box(1380, 60, 44, 5, white, -900, 1985, z);
    box(1500, 190, 34, 8, white, -900, 1910, 305);
    const linen = M('#efe6d3', { roughness: 1, side: T.DoubleSide, transparent: true, opacity: 0.93 });
    for (const k of [-1, 1]) {
      const g = new T.PlaneGeometry(4.6, 20.2, 48, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.22 * Math.sin(p.getX(i) * 9.2)); g.computeVertexNormals();
      add(g, linen, -900 + k * 830, 1925, 620);
    }
    cyl(9, 9, 2350, M('#3b3a36', { roughness: 0.4 }), -900, 1925, 1640 - 1175 + 0, {}).rotation.z = Math.PI / 2;
    s.children.at(-1).position.copy(v(-900, 1925, 1640));

    // Teppe
    const rug = canvas(512, 384, (g, w, h) => { g.fillStyle = '#d9cfbb'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8b6d4d'; g.lineWidth = 3; g.globalAlpha = 0.55; g.strokeRect(20, 20, w - 40, h - 40); g.strokeRect(30, 30, w - 60, h - 60); for (let y = 66; y < h - 50; y += 42) { g.beginPath(); for (let x = 50; x <= w - 50; x += 21) g.lineTo(x, y + (x / 21 % 2 < 1 ? 0 : 15)); g.stroke(); } g.globalAlpha = 0.05; g.fillStyle = '#000'; for (let i = 0; i < 9000; i++) g.fillRect(rnd() * w, rnd() * h, 2, 1); });
    const rm = add(new RoundedBoxGeometry(26, 0.12, 19, 2, 0.05), [0, 0, M('#fff', { map: rug, roughness: 1 }), 0, 0, 0].map(m => m || M('#cbbfa8', { roughness: 1 })), 0, 300, FLOOR + 6); rm.receiveShadow = true;

    // Salongbord i valnøtt
    const walnut = wood('#7a5033', '#2e1a0e', { size: 1024, lines: 330, strength: 0.24 }), wm = M('#fff', { map: walnut, roughness: 0.42 });
    const topGeo = planar(new RoundedBoxGeometry(12.4, 0.34, 7.2, 5, 0.14), 900);
    add(topGeo, wm, 0, 50, -17, {}); under(1500, 1000, 0, 50);
    for (const x of [-530, 530]) for (const y of [-240, 340]) cyl(13, 21, 390, wm, x, y, FLOOR + 10);
    box(1000, 24, 40, 6, wm, 0, 50, -75);

    // Sofa
    const sofa = M('#fff', { map: weave('#84917f', 0.13), roughness: 1 }); sofa.map.repeat.set(20, 20); const legs = M('#6b4a30');
    under(2700, 1300, -150, 1330);
    box(2200, 930, 230, 60, sofa, -150, 1330, FLOOR + 130);
    for (const x of [-670, 370]) { box(1010, 760, 170, 75, sofa, x, 1240, FLOOR + 330); box(1000, 250, 470, 105, sofa, x, 1640, FLOOR + 420, { tilt: -0.17 }); }
    box(2200, 200, 720, 80, sofa, -150, 1780, FLOOR + 130);
    for (const x of [-1290, 990]) box(210, 980, 510, 85, sofa, x, 1330, FLOOR + 130);
    for (const x of [-1240, 940]) for (const y of [920, 1740]) cyl(14, 22, 140, legs, x, y, FLOOR);
    const cushion = (x, y, z, c, roll) => { const g = new T.SphereGeometry(2.35, 32, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / 2.35, b = p.getY(i) / 2.35, k = w => Math.sign(w) * Math.pow(Math.abs(w), 0.52); p.setXYZ(i, k(a) * 2.25, k(b) * 2.25, p.getZ(i) * 0.36); } g.computeVertexNormals(); const m = M('#fff', { map: weave(c, 0.14), roughness: 1 }); m.map.repeat.set(22, 12); add(g, m, x, y, z, { tilt: -0.3, roll }); };
    cushion(-960, 1440, 280, '#c4803f', 0.14); cushion(-560, 1470, 275, '#ded3bd', -0.1); cushion(640, 1450, 280, '#5f7a78', -0.16);
    // Pledd over armlenet
    const throwMat = M('#fff', { map: weave('#c9a46d', 0.3), roughness: 1 }); throwMat.map.repeat.set(5, 5);
    box(260, 420, 26, 12, throwMat, 990, 1180, FLOOR + 632); box(26, 420, 300, 12, throwMat, 873, 1180, FLOOR + 350);

    // Lenestol
    const chair = new T.Group(); chair.position.copy(v(1530, 560, FLOOR)); chair.rotation.y = -1.15; s.add(chair); under(1200, 1200, 1530, 560);
    const cm = M('#fff', { map: weave('#cdb48d'), roughness: 1 }), ci = { in: chair }; cm.map.repeat.set(9, 9);
    box(660, 640, 170, 70, cm, 0, 0, 260, ci); box(680, 190, 640, 85, cm, 0, 330, 330, { ...ci, tilt: -0.24 });
    for (const x of [-370, 370]) { box(56, 700, 42, 18, legs, x, 10, 560, ci); for (const y of [-280, 300]) cyl(15, 20, 570, legs, x, y, 0, ci); }

    // Gulvlampe
    const brass = M('#b98f4a', { metalness: 0.85, roughness: 0.32 }); under(500, 500, 1180, 1640);
    cyl(150, 140, 24, brass, 1180, 1640, FLOOR); cyl(9, 9, 1370, brass, 1180, 1640, FLOOR + 20);
    lathe([[210, 0], [140, 270]], new T.MeshBasicMaterial({ color: '#ffd9a0', side: T.DoubleSide }), 1180, 1640, FLOOR + 1290, { receive: false });
    // Myk lysflekk på veggen bak lampa
    const glow = canvas(128, 128, (g, w) => { const q = g.createRadialGradient(64, 64, 4, 64, 64, 64); q.addColorStop(0, 'rgba(255,160,80,.5)'); q.addColorStop(1, 'rgba(255,150,70,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
    add(new T.PlaneGeometry(17, 17), new T.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending }), 1180, 1985, 1080, { receive: false });

    // Bilde på veggen
    const print = canvas(256, 340, (g, w, h) => { g.fillStyle = '#f1ebdc'; g.fillRect(0, 0, w, h); g.translate(w / 2, h - 46); g.strokeStyle = '#4c6656'; g.fillStyle = '#5d7a67'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-14, -120, 6, -238); g.stroke(); for (let i = 0; i < 9; i++) for (const k of [-1, 1]) { g.save(); g.translate(-8 + i * 1.4, -30 - i * 23); g.rotate(k * (1.05 - i * 0.05)); g.beginPath(); g.ellipse(0, -36 + i * 2, 11 - i * 0.6, 37 - i * 2.4, 0, 0, 7); g.fill(); g.restore(); } });
    box(560, 24, 740, 6, legs, 400, 1985, 760); add(new T.PlaneGeometry(5, 6.8), M('#fff', { map: print, roughness: 0.9 }), 400, 1971, 1130);

    // Bokhylle
    const oak = M('#fff', { map: wood('#c99f6c', '#7a5430') }); under(1000, 600, 2060, 1830);
    for (const x of [1660, 2460]) box(26, 290, 1900, 4, oak, x, 1840, FLOOR);
    const shelves = [0, 1, 2, 3, 4, 5].map(i => FLOOR + 50 + i * 364); for (const z of shelves) box(800, 290, 26, 4, oak, 2060, 1840, z);
    box(800, 12, 1900, 0, oak, 2060, 1980, FLOOR);
    const books = []; const tones = ['#8a4b36', '#d8c9a8', '#3f5a57', '#b98a45', '#5a4a5e', '#e9e2d2', '#76886f', '#2f3f4c'];
    for (const z of shelves.slice(0, 5)) { let x = 1690; const end = 2150 + rnd() * 270; while (x < end) { const w = 18 + rnd() * 30, h = 190 + rnd() * 95; books.push([x + w / 2, z + 26, w - 1.5, h, tones[Math.floor(rnd() * tones.length)]]); x += w; } }
    const bi = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), M('#fff', { roughness: 0.85 }), books.length), mt = new T.Matrix4();
    books.forEach(([x, z, w, h, c], i) => { mt.makeScale(w * U, h * U, 1.75).setPosition(v(x, 1830, z + h / 2)); bi.setMatrixAt(i, mt); bi.setColorAt(i, new T.Color(c)); }); s.add(bi);
    lathe([[0, 0], [60, 0], [85, 60], [70, 130], [35, 170], [42, 190]], M('#e8e1d2', { roughness: 0.4, side: T.DoubleSide }), 2370, 1800, shelves[2] + 26);

    // Fikenplante
    under(700, 700, -1850, 1560);
    lathe([[0, 0], [150, 0], [190, 330], [172, 330], [165, 290], [0, 290]], M('#c8bfae', { roughness: 0.85 }), -1850, 1560, FLOOR);
    cyl(16, 9, 900, legs, -1850, 1560, FLOOR + 280, { roll: 0.04 });
    const ls = new T.Shape(); ls.moveTo(0, 0); ls.bezierCurveTo(1, 0.45, 0.95, 1.7, 0, 2.3); ls.bezierCurveTo(-0.95, 1.7, -1, 0.45, 0, 0);
    const lg = new T.ShapeGeometry(ls, 8), lp = lg.attributes.position; for (let i = 0; i < lp.count; i++) lp.setZ(i, 0.16 * lp.getX(i) ** 2 - 0.09 * lp.getY(i) ** 2); lg.computeVertexNormals();
    const count = low ? 34 : 62, leaves = new T.InstancedMesh(lg, M('#fff', { side: T.DoubleSide, roughness: 0.5 }), count), o = new T.Object3D();
    for (let i = 0; i < count; i++) { const a = i * 2.4, h = i / count; o.position.copy(v(-1850 + 34 * Math.cos(a), 1560 + 34 * Math.sin(a), FLOOR + 640 + h * 620)); o.rotation.set(0.5 + (1 - h) * 0.75 + rnd() * 0.25, a, 0, 'YXZ'); o.scale.setScalar(0.85 + rnd() * 0.65 - h * 0.25); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix); leaves.setColorAt(i, new T.Color().setHSL(0.33 + rnd() * 0.03, 0.3, 0.2 + rnd() * 0.13)); } s.add(leaves);

    // På bordet: kopper, bok, briller og telys
    const mug = (x, y, c, turn) => {
      const g = new T.Group(); g.position.copy(v(x, y, 0)); g.rotation.y = turn; s.add(g); const m = M(c, { roughness: 0.35, side: T.DoubleSide }), i = { in: g, cast: true };
      lathe([[0, 0], [33, 0], [38, 5], [40, 88], [37.5, 90], [36, 86], [34, 9], [0, 8]], m, 0, 0, 0, i);
      const h = add(new T.TorusGeometry(0.25, 0.05, 12, 28, Math.PI * 1.15), m, 40, 0, 46, i); h.rotation.z = -Math.PI * 0.57;
      const c2 = add(new T.CircleGeometry(0.355, 36), M('#3a2113', { roughness: 0.12 }), 0, 0, 68, { in: g }); c2.rotation.x = -Math.PI / 2;
    };
    mug(300, 175, '#e0d8c8', 0.5); mug(-330, 20, '#7f9186', 2.6);
    const cover = M('#5f7672', { roughness: 0.6 }), bk = new T.Group(); bk.position.copy(v(440, -30, 0)); bk.rotation.y = 0.24; s.add(bk); const bo = { in: bk, cast: true };
    box(150, 215, 3, 1, cover, 0, 0, 0, bo); box(144, 207, 20, 1, M('#efe8d8'), -1, 0, 3, bo); box(150, 215, 3, 1, cover, 0, 0, 23, bo);
    const wire = M('#3a2c22', { roughness: 0.35 }); for (const x of [-27, 27]) { const l = add(new T.TorusGeometry(0.2, 0.017, 10, 32), wire, x, -20, 32, bo); l.rotation.x = -1.25; } box(14, 3, 3, 1, wire, 0, -20, 37, bo); for (const x of [-48, 48]) box(3, 95, 3, 1, wire, x, 30, 27, bo);
    lathe([[0, 0], [62, 0], [66, 9], [62, 10], [58, 4], [0, 4]], brass, -260, 262, 0, { cast: true });
    cyl(31, 31, 92, M('#f1e8d6', { roughness: 0.6 }), -260, 262, 4, { cast: true }); cyl(1.2, 1.2, 13, wire, -260, 262, 96);
    const fl = new T.LatheGeometry([[0, 0], [4.2, 5], [5.2, 11], [3.4, 20], [0, 32]].map(([a, b]) => new T.Vector2(a * U, b * U)), 20);
    this.flame = add(fl, new T.MeshBasicMaterial({ color: '#ffe1a0' }), -260, 262, 104, { receive: false });
    this.halo = new T.Sprite(new T.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); this.halo.scale.setScalar(1.3); this.halo.position.copy(v(-260, 262, 120)); s.add(this.halo);
    this.candle = new T.PointLight('#ff9c45', 1.6, 7, 2); this.candle.position.copy(v(-260, 262, 150)); s.add(this.candle);
  }
  lit(on) { this.flame.visible = this.halo.visible = on; this.candle.intensity = on ? 1.6 : 0; this.wake(); }

  /* ---------- brett og steiner ---------- */
  game() {
    const g = this.table = new T.Group(); this.scene.add(g);
    const oak = wood('#d3aa73', '#8a5a2d', { size: 1024, lines: 260, strength: 0.17 });
    const board = new T.Mesh(boardGeometry(), new T.MeshStandardMaterial({ map: oak, vertexColors: true, roughness: 0.5, side: T.DoubleSide })); board.castShadow = board.receiveShadow = true;
    const slab = this.board = new T.Group(); slab.add(board); g.add(slab);
    const slot = new T.Shape(); slot.absarc(0.52, 0, 0.015, -Math.PI / 2, Math.PI / 2, false); slot.absarc(-0.52, 0, 0.015, Math.PI / 2, Math.PI * 1.5, false);
    const sg = new T.ShapeGeometry(slot, 8), dark = new T.MeshStandardMaterial({ color: '#6b4424', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }), my = 128.96;
    [[0], [-3, 3], [-5.5, 0, 5.5]].forEach((rows, k) => { for (const turn of [k * 60, k * 60 + 180]) for (const d of rows) { const a = (turn + 90) * Math.PI / 180, m = new T.Mesh(sg, dark); m.position.copy(v((my + d) * Math.cos(a), (my + d) * Math.sin(a), THICK + 0.06)); m.rotation.set(-Math.PI / 2, 0, turn * Math.PI / 180); m.receiveShadow = true; slab.add(m); } });

    const base = stoneShape(), geos = [0, 1, 2, 3].map(i => planar(base.clone(), 90, i * 0.27, i * 0.41));
    const mat = [wood('#e6cd9f', '#a97c45', { strength: 0.16 }), wood('#55321f', '#1d0f07', { strength: 0.3 })].map((map, i) => new T.MeshStandardMaterial({ map, vertexColors: true, roughness: i ? 0.42 : 0.5, side: T.DoubleSide }));
    const gold = mat.map(m => { const c = m.clone(); c.color.set('#ffa62b'); c.emissive = new T.Color('#ff8a00'); c.emissiveIntensity = 0.42; return c; });
    this.mat = mat; this.gold = gold;
    this.stones = [0, 1].map(who => Array.from({ length: STONES }, (_, i) => { const m = new T.Mesh(geos[i % 4], mat[who]); m.castShadow = m.receiveShadow = true; m.userData = { who, yaw: rnd() * 6 }; m.rotation.y = m.userData.yaw; g.add(m); return m; }));
    const ring = new T.RingGeometry(0.152, 0.183, 44); ring.rotateX(-Math.PI / 2);
    this.rings = CELLS.map(() => { const m = new T.Mesh(ring, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.visible = false; m.renderOrder = 3; g.add(m); return m; });
    const disc = new T.CircleGeometry(0.2, 20); disc.rotateX(-Math.PI / 2); const none = new T.MeshBasicMaterial({ visible: false });
    this.discs = CELLS.map((_, i) => { const m = new T.Mesh(disc, none); m.position.copy(cellPos(i)); m.userData = { cell: i }; m.position.y = THICK * U; g.add(m); return m; });
    this.ghostStone = new T.Mesh(geos[0], mat.map(m => { const c = m.clone(); c.transparent = true; c.opacity = 0.62; return c; })[0]); this.ghostMat = [this.ghostStone.material, mat[1].clone()]; this.ghostMat[1].transparent = true; this.ghostMat[1].opacity = 0.68; this.ghostStone.visible = false; g.add(this.ghostStone);
    this.ray = new T.Raycaster();
  }
  // De ubrukte steinene ligger i små stabler på hver sin side av brettet.
  reservePos(who, i) { const s = [[-96, 0], [-53, 5], [-8, -4], [35, 3]], k = i < 10 ? Math.floor(i / 5) : 2 + Math.floor((i - 10) / 4), l = i < 10 ? i % 5 : (i - 10) % 4, e = who ? -1 : 1; return v(s[k][0] * e, (-188 + s[k][1]) * e, l * TIER); }
  seat(dark) { this.table.rotation.y = dark ? Math.PI : 0; this.shadow(); }
  // Legger alle steinene rett på plass, uten bevegelse.
  set(state) {
    this.flight = []; this.raised = undefined; this.arrange(state); this.settle(); this.clear();
  }
  arrange(state) {
    this.cells = CELLS.map(() => []); this.reserve = [this.stones[0].slice(), this.stones[1].slice()];
    state.towers.forEach((t, i) => t.forEach(who => this.cells[i].push(this.reserve[who].pop())));
  }
  settle() {
    this.stones.flat().forEach(m => m.rotation.set(0, m.userData.yaw, 0)); this.board.position.set(0, 0, 0); this.board.quaternion.identity();
    for (const who of [0, 1]) this.reserve[who].forEach((m, i) => { m.position.copy(this.reservePos(who, i)); m.userData.cell = -1; m.material = this.mat[who]; });
    this.cells.forEach((t, c) => t.forEach((m, l) => { m.position.copy(cellPos(c, l)); m.userData.cell = c; m.material = this.mat[m.userData.who]; })); this.shadow();
  }
  async move(state, quick) { // state er stillingen etter trekket
    this.clear(); const l = state.last, who = 1 - state.turn; let moving;
    if (l.from === undefined) moving = [this.reserve[who].pop()]; else { moving = this.cells[l.from]; this.cells[l.from] = []; }
    const base = this.cells[l.to].length, starts = moving.map(m => m.position.clone()), ends = moving.map((_, i) => cellPos(l.to, base + i));
    this.cells[l.to].push(...moving); moving.forEach(m => { m.userData.cell = l.to; });
    const far = starts[0].distanceTo(ends[0]), lift = 0.35 + far * 0.16 + base * 0.05;
    await this.tween(quick ? 1 : 420 + far * 65, k => { const e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2; moving.forEach((m, i) => { m.position.lerpVectors(starts[i], ends[i], e); m.position.y += lift * Math.sin(Math.PI * Math.min(1, k * 1.02)); }); });
    this.settle();
  }
  clear() { this.rings.forEach(r => { r.visible = false; }); this.ghostStone.visible = false; if (this.raised !== undefined) { const c = this.raised; this.raised = undefined; this.cells[c].forEach((m, l) => { m.position.copy(cellPos(c, l)); m.userData.cell = c; }); this.shadow(); } this.wake(); }
  ring(cell, color, opacity = 1) { const r = this.rings[cell], n = this.cells[cell].length; r.position.copy(cellPos(cell, n)); r.position.y = n ? r.position.y + 0.022 : (THICK + 0.25) * U; r.scale.setScalar(n ? 0.86 : 1); r.material.color.set(color); r.material.opacity = opacity; r.visible = true; this.wake(); }
  raise(cell) { this.raised = cell; this.cells[cell].forEach((m, l) => { m.position.copy(cellPos(cell, l)); m.position.y += 0.07; }); this.shadow(); }
  // Viser tårnet svevende over målet til hoppet er bekreftet.
  hover(from, to) { this.raised = from; const n = this.cells[to].length; this.cells[from].forEach((m, l) => { m.position.copy(cellPos(to, n + l)); m.position.y += 0.13; m.userData.cell = to; }); this.shadow(); }
  ghost(cell, who) { const g = this.ghostStone; g.visible = cell >= 0; if (g.visible) { g.material = this.ghostMat[who]; g.position.copy(cellPos(cell)); } this.wake(); }
  glow(chain) { chain.forEach((c, i) => { const m = this.cells[c].at(-1); this.tween(1, () => {}, 200 + i * 130).then(() => { if (this.cells[c].at(-1) === m) { m.material = this.gold[m.userData.who]; this.wake(); } }); }); }
  /* ---------- lek med brettet ---------- */
  async play(load, state, knock) {
    const { start } = await load(); this.set(state);
    const turned = this.table.rotation.y, box = (w, d, h, x, y, z, o = {}) => ({ size: [w * U, h * U, d * U], at: [x, y, z + h / 2], yaw: 0, ...o }), rod = (r, h, x, y, z, o = {}) => ({ r: r * U, h: h * U, at: [x, y, z + h / 2], yaw: 0, ...o });
    // Bordet, tingene på det, sofaen, gulvet og veggene stopper steinene.
    const fixed = [box(1240, 720, 60, 0, 50, -60), box(5400, 4700, 200, 0, -250, FLOOR - 188, { grip: 0.8 }), box(5400, 200, 2700, 0, 2100, FLOOR), box(5400, 200, 2700, 0, -2600, FLOOR), box(200, 4700, 2700, -2700, -250, FLOOR), box(200, 4700, 2700, 2700, -250, FLOOR),
      box(2300, 930, 390, -150, 1330, FLOOR + 100, { grip: 0.9 }), box(2300, 300, 760, -150, 1700, FLOOR + 130), rod(40, 90, 300, 175, 0), rod(40, 90, -330, 20, 0), box(150, 215, 30, 440, -30, 0, { yaw: 0.24 }), rod(64, 9, -260, 262, 0), rod(31, 92, -260, 262, 4)]
      .map(f => { const p = v(...f.at).applyAxisAngle(new T.Vector3(0, 1, 0), -turned); return { ...f, at: p.toArray(), yaw: f.yaw - turned }; });
    this.meshes = this.stones.flat();
    this.toy = await start({ ...bodyShapes(), fixed, onKnock: knock, stones: this.meshes.map(m => ({ at: m.position.toArray(), q: { x: 0, y: Math.sin(m.userData.yaw / 2), z: 0, w: Math.cos(m.userData.yaw / 2) } })) });
    this.wake();
  }
  follow() { const put = (o, [p, q]) => { o.position.set(p.x, p.y, p.z); o.quaternion.set(q.x, q.y, q.z, q.w); }; this.meshes.forEach((m, i) => put(m, this.toy.pose(i))); put(this.board, this.toy.pose(-1)); }
  aim(x, y) { const b = this.renderer.domElement.getBoundingClientRect(); this.ray.setFromCamera(new T.Vector2((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), this.camera); }
  // Steiner løftes litt og flyttes bortover. Brettet følger fingeren oppover og kan vippes.
  grab(x, y) {
    if (!this.toy || this.tidying) return false; this.aim(x, y);
    const hit = this.ray.intersectObjects([...this.meshes, this.board], true)[0]; if (!hit) return false;
    const i = this.meshes.indexOf(hit.object), n = new T.Vector3(); this.camera.getWorldDirection(n); this.plane = new T.Plane();
    if (i >= 0) { const c = hit.object.getWorldPosition(new T.Vector3()), up = Math.max(0.55, c.y + 0.45); this.plane.setFromNormalAndCoplanarPoint(new T.Vector3(0, 1, 0), new T.Vector3(0, hit.point.y, 0)); this.offset = c.clone().sub(hit.point); this.lift = up - hit.point.y - this.offset.y; }
    else { this.plane.setFromNormalAndCoplanarPoint(n.setY(n.y * 0.35).normalize(), hit.point); this.offset = new T.Vector3(); this.lift = 0; }
    const at = hit.point.clone().add(this.offset).add(new T.Vector3(0, this.lift, 0)); this.toy.hold(i, this.table.worldToLocal(at), i < 0 ? this.board.worldToLocal(hit.point.clone()) : null); this.wake(); return true;
  }
  dragTo(x, y) { if (!this.toy) return; this.aim(x, y); const p = this.ray.ray.intersectPlane(this.plane, new T.Vector3()); if (!p) return; p.add(this.offset); p.y += this.lift; p.set(Math.max(-22, Math.min(22, p.x)), Math.max(-4, Math.min(8, p.y)), Math.max(-16, Math.min(20, p.z))); this.toy.drag(this.table.worldToLocal(p)); this.wake(); }
  release() { this.toy?.drop(); }
  // Alt glir tilbake dit det hører hjemme.
  async tidy(state) {
    if (!this.toy || this.tidying) return; this.release(); this.tidying = true; this.arrange(state);
    const goal = new Map(); for (const who of [0, 1]) this.reserve[who].forEach((m, i) => goal.set(m, this.reservePos(who, i))); this.cells.forEach((t, c) => t.forEach((m, l) => goal.set(m, cellPos(c, l)))); goal.set(this.board, new T.Vector3());
    const list = [...goal].map(([m, p]) => ({ m, p, p0: m.position.clone(), q0: m.quaternion.clone(), q: new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), m.userData.yaw ?? 0) }));
    await this.tween(900, k => { const e = k * k * (3 - 2 * k); for (const { m, p, p0, q0, q } of list) { m.position.lerpVectors(p0, p, e); m.position.y += Math.sin(Math.PI * k) * (m === this.board ? 0.1 : 0.5 + Math.min(1.4, p0.distanceTo(p) * 0.14)); m.quaternion.slerpQuaternions(q0, q, e); } });
    if (this.toy) { for (const { m, p, q } of list) this.toy.place(m === this.board ? -1 : this.meshes.indexOf(m), p.toArray(), q); } this.tidying = false; this.wake();
  }
  endPlay(state) { this.toy?.stop(); this.toy = null; this.tidying = false; this.set(state); }
  pick(x, y) { // gir grop, -1 for ingenting
    const b = this.renderer.domElement.getBoundingClientRect(); this.ray.setFromCamera(new T.Vector2((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), this.camera);
    const hit = this.ray.intersectObjects([...this.stones.flat(), ...this.discs], false)[0]; return hit ? hit.object.userData.cell ?? -1 : -1;
  }
}
