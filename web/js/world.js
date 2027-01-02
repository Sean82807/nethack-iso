// The diorama: turns the engine's 80x21 cells into floating halls, lights and moving figures.
import * as THREE from 'three';
import { Build, dark, light } from './build.js';
import { NHC, themeFor } from './palette.js';
import { COLS, ROWS, STUB, G, applyTheme, vec, modelMats, instInk, instModel, floorMat, wallMat, ghostWall, ghostMats, fluidMat, backdrop, ringMat, cursorMat, dotMat, moteMat } from './shaders.js';
import { species, hero as heroGeo } from './monsters.js';
import { object, feature } from './objects.js';

const N = COLS * ROWS, PI = Math.PI, UP = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3(); // DIR: from what is looked at to the camera
const HOME = PI / 4, TILT = Math.atan(1.27 / Math.SQRT2), LOW = .5, HIGH = 1.2; // the quarter view: where the camera stands (south-east) and how high; limits of the height
const KEY = G.uKeyDir.value.clone(), AROUND = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const EXPL = [0x5a4a8a, 0x90e050, 0x9a7040, 0x50a0ff, 0xd070ff, 0xff7a20, 0x90e8ff]; // explosion types in display.h order
const ZAP = [0xff60ff, 0xff7a20, 0x90e8ff, 0xb090ff, 0xffffff, 0xffff70, 0x90e050, 0xa0ff40]; // missile fire cold sleep death lightning poison acid
const isWall = b => b >= 1 && b <= 11, isDoor = b => b >= 12 && b <= 16, isCorr = b => b === 21 || b === 22 || b === 80, isFluid = b => b >= 32 && b <= 34 || b >= 39 && b <= 41 || b === 81, isHall = b => b >= 17 && !isCorr(b), isGate = b => b >= 13 && b <= 16 || b === 18 || b === 37 || b === 38;
const CLEAR = .28; // opacity of a wall with something behind it
const hash = (x, y) => { let h = x * 374761393 + y * 668265263; h = (h ^ h >> 13) * 1274126177; return ((h ^ h >> 16) >>> 0) / 4294967296; };
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
const swingAt = p => p < .3 ? -ease(p / .3) : p < .55 ? 2 * ease((p - .3) / .25) - 1 : 1 - ease((p - .55) / .45); // wind up, strike, recover

export class World {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setClearColor(0, 0);
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 160); this.zoom = 11.5; this.at = new THREE.Vector3(40, 0, 10); this.pan = new THREE.Vector2(); this.shake = 0;
    this.yaw = this.yawTo = HOME; this.tilt = this.tiltTo = TILT; this.was = this.at.clone(); this.scene.add(backdrop());
    this.lt = new Float32Array(N * 4); this.ln = new Float32Array(N * 4); this.lb = new Uint8Array(N * 4);
    this.tex = new THREE.DataTexture(this.lb, COLS, ROWS, THREE.RGBAFormat); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.needsUpdate = true; G.uLight.value = this.tex;
    this.cells = new Int32Array(N * 5).fill(-1); this.lit = new Uint8Array(N); this.ux = this.uy = 0; this.level = { flags: 0, dnum: -1, dlevel: -1 }; this.hero = null;
    this.geo = new Map(); this.icons = new Map(); this.ents = new Map(); this.feat = new Map(); this.items = new Map(); this.walls = new Map(); this.tall = new Map(); this.fade = new Map(); this.hides = new Set(); this.gone = []; this.lights = []; this.fx = []; this.flash = []; this.theme = null; this.t = 0; this.lay = null; this.mons = []; this.objs = [];
    this.mObj = modelMats(); this.mStatue = modelMats({ tint: [0xb8bcd0, 1] }); this.mCorpse = modelMats({ tint: [0x9a7078, .45] }); this.mDetect = modelMats({ tint: [0xff70c0, .6], alpha: .6 }); this.mIcon = modelMats({ lit: 1.08 });
    this.terrain(); this.particles(); this.face();
    this.cursor = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.16).rotateX(-PI / 2), cursorMat()); this.cursor.visible = false; this.cursor.renderOrder = 12; this.hover = new THREE.Mesh(this.cursor.geometry, cursorMat()); this.hover.material.uniforms.uC.value.set(1, 1, 1, .35); this.hover.visible = false; this.hover.renderOrder = 12; this.scene.add(this.cursor, this.hover);
    this.ringGeo = new THREE.PlaneGeometry(1.1, 1.1).rotateX(-PI / 2); this.setTheme('dungeon'); this.resize();
  }
  resize() { const c = this.r.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight, pr = Math.min(devicePixelRatio || 1, w * h > 1.6e6 ? 1.5 : 2); this.r.setPixelRatio(pr); this.r.setSize(w, h, false); this.w = w; this.h = h; this.r.getDrawingBufferSize(G.uRes.value); this.fit(); }
  fit() { const a = this.w / this.h, H = Math.max(this.zoom, this.zoom * .74 / a) / 2, c = this.cam; c.left = -H * a; c.right = H * a; c.top = H; c.bottom = -H; c.updateProjectionMatrix(); const px = G.uRes.value.y / (2 * H); this.dots.material.uniforms.uPx.value = px; this.motes.material.uniforms.uPx.value = px; G.uInk.value = Math.max(.013, 1.35 * G.uRes.value.y / this.h / px); }
  setZoom(z) { this.zoom = Math.max(6, Math.min(26, z)); this.fit(); }
  setTheme(n) { if (n === this.themeName) return; this.themeName = n; this.theme = applyTheme(n); this.motes.material.uniforms.uC.value.copy(vec(this.theme.mote)).multiplyScalar(.8); this.motes.geometry.setDrawRange(0, this.theme.moteN * 2); for (const [k, g] of this.geo) if (k[0] === 'f') { g.geo.dispose(); this.geo.delete(k); } this.clearFeatures(); this.dirty = true; }

  // ------------------------------------------------------------ engine data
  setDefs(lay, mons, objs) { const [nm, no, mon, pet, invis, detect, body, ridden, obj, cmap, expl, zap, swal, warn, stat, max, corpse, statue, boulder, gold] = lay; this.lay = { mon, pet, invis, detect, body, ridden, obj, cmap, expl, zap, swal, warn, stat, max, corpse, statue, boulder, gold, no }; this.mons = mons; this.objs = objs; for (const k of [...this.geo.keys()]) if (k[0] === 'o') this.geo.delete(k); this.icons.clear(); }
  decode(g) {
    const L = this.lay; if (!L || g < 0 || g >= L.max) return null;
    if (g >= L.stat) return { k: 'statue', i: g - L.stat }; if (g >= L.warn) return { k: 'warn', i: g - L.warn }; if (g >= L.swal) return { k: 'swallow', i: g - L.swal >> 3, d: g - L.swal & 7 }; if (g >= L.zap) return { k: 'zap', i: g - L.zap >> 2, d: g - L.zap & 3 }; if (g >= L.expl) return { k: 'expl', i: (g - L.expl) / 9 | 0 };
    if (g >= L.cmap) return { k: 'cmap', i: g - L.cmap }; if (g >= L.obj) return { k: 'obj', i: g - L.obj }; if (g >= L.ridden) return { k: 'mon', i: g - L.ridden, ridden: true }; if (g >= L.body) return { k: 'body', i: g - L.body }; if (g >= L.detect) return { k: 'mon', i: g - L.detect, detect: true }; if (g >= L.invis) return { k: 'invis', i: 0 }; if (g >= L.pet) return { k: 'mon', i: g - L.pet, pet: true }; return { k: 'mon', i: g - L.mon };
  }
  setLevel(l) {
    const p = this.level, moved = p.dnum !== l.dnum || p.dlevel !== l.dlevel; this.level = l; this.setTheme(themeFor(l));
    if (moved) { this.lit.fill(0); this.lt.fill(0); this.cells.fill(-1); this.clearFeatures(); this.walls.clear(); this.fade.clear(); this.hides.clear(); for (const e of this.ents.values()) this.drop(e); this.ents.clear(); for (const m of this.items.values()) this.scene.remove(m); this.items.clear(); this.heroSnap = true; this.dirty = true; }
  }
  clearFeatures() { for (const f of this.feat.values()) this.scene.remove(f.m); this.feat.clear(); }
  setCells(a, ux, uy) { // called often; the scene is updated once per frame
    if (!this.pend) this.pend = new Int32Array(N * 5); this.pend.set(a); this.nux = ux; this.nuy = uy; this.fresh = true;
    if (ux !== this.ux || uy !== this.uy) this.pan.set(0, 0);
    this.fx.length = 0; for (let i = 0; i < N; i++) { const g = this.pend[i * 5], d = this.lay && g >= this.lay.cmap + 65 ? this.decode(g) : null; if (!d || d.k === 'warn' || d.k === 'statue') continue; const x = i % COLS, y = i / COLS | 0;
      if (d.k === 'expl') this.fx.push([x, y, EXPL[d.i] || 0xff7a20, 2]); else if (d.k === 'zap') this.fx.push([x, y, ZAP[d.i] || 0xffffff, 1]); else if (d.k === 'cmap' && d.i < 79 && d.i !== 78) this.fx.push([x, y, d.i === 77 ? 0x90ff50 : d.i >= 73 ? 0x80d0ff : d.i >= 71 ? 0xf0c060 : d.i === 70 ? 0xffffff : 0xfff0a0, 1]); }
    for (const f of this.fx) this.sparks(f[0], .45, f[1], f[2], f[3] * 5, 1.6, .35);
  }
  setHero(h) { const k = JSON.stringify(h); if (k === this.heroKey) return; this.heroKey = k; this.hero = h; this.heroDirty = true; }

  // ------------------------------------------------------------ geometry cache
  get(k, f) { let g = this.geo.get(k); if (!g) this.geo.set(k, g = f()); return g; }
  // ranks that differ only by sex (dwarf lord, dwarf lady) share a figure; a few have their own
  monGeo(i, fem) { const m = this.mons[i], f = fem && /^(succubus|priestess|cavewoman|high priestess)$/.test(m.fem); return this.get('m' + i + (f ? 'f' : ''), () => { const s = species({ ...m, name: (f ? m.fem : m.male) || m.name }); s.geo = s.make(); return s; }); }
  objGeo(i) { return this.get('o' + i, () => object(this.objs[i])); }
  figure(geo, mats, s = 1) { const g = new THREE.Group(), a = new THREE.Mesh(geo, mats.body), b = new THREE.Mesh(geo, mats.ink); g.add(a, b); g.scale.setScalar(s); return g; }

  // ------------------------------------------------------------ terrain
  terrain() {
    const box = (w, h, d, y) => new Build().box([0, y, 0], [w, h, d], 0xffffff).done(), inst = (geo, ...mats) => { const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4)); g.setAttribute('iDat', new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4)); g.instanceCount = 0; for (const mat of mats) { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = mat.userData.order || 0; this.scene.add(m); } return { g, n: 0 }; };
    const split = (a, b) => { const A = new Build(); A.box([0, a, 0], [1, -a, 1], 0xffffff); A.box([0, 0, 0], [1, b, 1], 0xffffff); return A.done(); }, ink = instInk(), w = wallMat();
    const sc = new Build(); sc.box([0, .62, .52], [.12, .16, .1], 0x5a4a5c); sc.lathe([0, .74, .6], [[.03, -.08], [.1, 0], [.12, .05]], 0xf2c14e); for (let i = 0; i < 4; i++) sc.cone([Math.sin(i * 2) * .03, .78, .6 + Math.cos(i * 2) * .03], .07 - i * .008, .22 + i * .05, i % 2 ? 0xffd060 : 0xff8020, { a: 9, ph: i, glow: 1, piv: [0, 0, 0] });
    const pl = new Build(); pl.box([0, -.7, 0], [1.1, .7, 1.1], 0xffffff); pl.box([0, 0, 0], [1.1, 1, 1.1], 0xffffff);
    const block = split(-.8, 1), post = pl.done(), gw = ghostWall(); this.T = { gwall: inst(block, ...gw), gpillar: inst(post, ...gw), floor: inst(box(1, .5, 1, -.5), floorMat()), path: inst(box(.94, .4, .94, -.42), floorMat(), ink), wall: inst(block, w, ink), pillar: inst(post, w, ink), fluid: inst(box(1, .5, 1, -.62), fluidMat()), sconce: inst(sc.done(), instModel(), ink) };
  }
  put(k, x, y, z, rot, a, b, c, d) { const t = this.T[k], p = t.g.attributes.iPos.array, q = t.g.attributes.iDat.array, i = t.n++ * 4; p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = rot; q[i] = a; q[i + 1] = b; q[i + 2] = c; q[i + 3] = d; }
  top(x, y) { return { 23: .46, 82: .46, 27: .52, 28: .1, 29: .42, 30: .4, 31: .3 }[this.bg(x, y)] || 0; } // height of what one stands on
  bg(x, y) { return x < 1 || y < 0 || x >= COLS || y >= ROWS ? -1 : this.cells[(y * COLS + x) * 5 + 1]; }
  rebuild() {
    const was = new Map(this.walls), [sx, sz] = this.side; this.dirty = false; for (const k in this.T) this.T[k].n = 0; this.lights = []; this.walls.clear(); this.tall.clear(); const keep = new Set(), hall = (x, y) => isHall(this.bg(x, y)), rough = this.theme.pattern === 'rough';
    for (let y = 0; y < ROWS; y++) for (let x = 1; x < COLS; x++) {
      const i = y * COLS + x, b = this.cells[i * 5 + 1], fl = this.cells[i * 5 + 3], s = hash(x, y); if (b <= 0) continue;
      const edge = f => (f(x, y - 1) ? 1 : 0) + (f(x + 1, y) ? 2 : 0) + (f(x, y + 1) ? 4 : 0) + (f(x - 1, y) ? 8 : 0);
      if (isWall(b)) {
        const front = this.ahead.some(([a, b]) => hall(x + a, y + b)), back = this.ahead.some(([a, b]) => hall(x - a, y - b)); let h = front && !back ? 1.3 : front ? .42 : .12;
        if (rough) h *= .72 + s * .55; const corner = b >= 3 && b <= 7 || (b >= 8 && s > .3); const post = corner && !rough, top = post ? h + (h > 1 ? .14 : .08) : h; this.walls.set(i, { post, h: top, s, now: was.get(i)?.now ?? top }); if (h > .3) this.tall.set(i, [.5, .5, top, 0]);
        if (h > .85 && !corner && !rough || h > .9 && rough && s > .8) { const q = [[0, sz], [sx, 0]].find(([a, b]) => (a || b) && hall(x + a, y + b)); if (q && this.lit[i + q[0] + q[1] * COLS] && (q[1] ? x : y) % 5 === 2) { this.put('sconce', x, .06, y, Math.atan2(...q), 1, 0, 0, s); this.lights.push([x + q[0] * .8, y + q[1] * .8, this.theme.fire, .75, 3.2, s * 9]); } }
        continue;
      }
      if (isFluid(b)) { const k = b === 33 ? 2 : b === 34 || b === 81 ? 1 : b === 39 ? 3 : b === 40 ? 4 : 0; this.put('fluid', x, k === 2 ? .1 : 0, y, 0, 1, k, edge((X, Y) => { const n = this.bg(X, Y); return n > 0 && !isFluid(n); }), s); if (k === 1 && (x + y) % 2 === 0) this.lights.push([x, y, 0xff6a20, .5, 2.2, s * 9]); if (b === 81) this.place(i, b, x, y, fl, keep); continue; }
      if (isCorr(b)) { this.put('path', x, -.02 - s * .05, y, 0, 1, 1, 0, s); if (b === 80) this.place(i, b, x, y, fl, keep); continue; }
      const stub = isDoor(b) ? 1 : 0; this.put('floor', x, 0, y, 0, 1, stub, stub ? 0 : edge((X, Y) => { const n = this.bg(X, Y); return n <= 0 || isWall(n) || isCorr(n); }), s);
      if (b === 19 || b === 20) continue;
      if (b >= 12 && b <= 38 || b >= 79) this.place(i, b, x, y, fl, keep);
    }
    for (const [k, f] of this.feat) if (!keep.has(k)) { this.scene.remove(f.m); this.feat.delete(k); }
    this.layWalls(); this.flush(Object.keys(this.T)); this.reveal();
  }
  flush(ks) { for (const k of ks) { const t = this.T[k]; t.g.instanceCount = t.n; for (const a of ['iPos', 'iDat']) t.g.attributes[a].needsUpdate = true; } }
  // a faded wall is a solid stub with a see-through upper part
  layWalls() {
    const T = this.T; T.wall.n = T.pillar.n = T.gwall.n = T.gpillar.n = 0;
    for (const [i, w] of this.walls) { const f = this.fade.get(i), k = w.post ? 'pillar' : 'wall', x = i % COLS, y = i / COLS | 0; this.put(k, x, 0, y, 0, f ? STUB : w.now, +w.post, 0, w.s); if (f) this.put('g' + k, x, 0, y, 0, w.now, +w.post, f, w.s); }
    for (const [k, f] of this.feat) if (f.u || this.fade.has(k)) this.fadeGate(f, this.fade.get(k) || 1);
  }
  fadeGate(f, a) {
    if (!f.u) { const g = ghostMats(), geo = f.m.children[0].geometry; f.u = g.u; for (const mat of g.all) { const m = new THREE.Mesh(geo, mat); m.renderOrder = mat.userData.order; f.m.add(m); } }
    f.u.uAlpha.value = a; f.m.children.forEach((c, k) => { c.visible = k < 2 ? a >= 1 : a < 1; });
  }
  // finds the walls, doors and trees between the camera and a figure or an item: rays from points on it against the blocks nearby
  reveal() {
    const H = this.hides; H.clear(); const hit = new Map(), D = [DIR.x, DIR.z].map(v => Math.abs(v) < 1e-6 ? 1e-6 : v), fl = Math.hypot(DIR.x, DIR.z), cx = DIR.x / fl, cz = DIR.z / fl, far = 1.4 * fl / DIR.y + 1.3, near = [];
    for (let z = -4; z < 5; z++) for (let x = -4; x < 5; x++) { const l = x * cx + z * cz; if (l > -.8 && l < far && Math.abs(x * cz - z * cx) < 1.5) near.push([x, z]); } // squares a ray can cross before it is above the walls
    const test = (x, z, y0, h, r) => {
      let n = 0; hit.clear(); const X = Math.round(x), Z = Math.round(z);
      for (const v of [.12, .5, .95]) for (const l of [-.7, 0, .7]) {
        const px = x + l * r * cz * Math.SQRT2, pz = z - l * r * cx * Math.SQRT2, py = y0 + h * v; let any = false;
        for (const [dx, dz] of near) {
          const i = (Z + dz) * COLS + X + dx, b = X + dx >= 0 && X + dx < COLS && Z + dz >= 0 && Z + dz < ROWS && this.tall.get(i); if (!b) continue; const ox = X + dx - px, oz = Z + dz - pz;
          const bx = b[0] * Math.sign(D[0]), bz = b[1] * Math.sign(D[1]);
          if (Math.max(0, (ox - bx) / D[0], (oz - bz) / D[1], (b[3] - py) / DIR.y) < Math.min((ox + bx) / D[0], (oz + bz) / D[1], (b[2] - py) / DIR.y)) { any = true; hit.set(i, 1); }
        }
        if (any) n++;
      }
      if (n > 1) for (const i of hit.keys()) H.add(i);
    };
    for (const e of this.ents.values()) { const b = e.f.children[0].geometry.boundingBox, s = (e.spec.s || 1) * .82; test(e.x, e.y, this.top(e.x, e.y) + e.fly + (e.lift || 0), b.max.y * s, Math.min(.42, (b.max.x - b.min.x) * s / 2)); }
    for (const [i, m] of this.items) { const u = m.userData; if (!u.size) { const b = new THREE.Box3().setFromObject(u.f); u.size = [b.max.y - m.position.y, Math.min(.42, (b.max.x - b.min.x) / 2)]; } test(i % COLS, i / COLS | 0, m.position.y, ...u.size); }
  }
  fadeWalls(dt) {
    const F = this.fade, k = 1 - Math.exp(-dt * 10); let n = 0; for (const i of this.hides) if (!F.has(i)) F.set(i, .999);
    for (const [i, a] of F) { const to = this.hides.has(i) ? CLEAR : 1; if (a === to) continue; const b = a + (to - a) * k; n++; if (Math.abs(b - to) > .008) F.set(i, b); else if (to === 1) F.delete(i); else F.set(i, to); }
    for (const w of this.walls.values()) if (w.now !== w.h) { n++; w.now = Math.abs(w.h - w.now) < .01 ? w.h : w.now + (w.h - w.now) * k; } // rises or sinks when the camera goes around
    if (n) { this.layWalls(); this.flush(['wall', 'pillar', 'gwall', 'gpillar']); }
  }
  place(i, cm, x, y, fl, keep) {
    const horiz = fl & 0x40, rot = isDoor(cm) || cm === 17 || cm >= 35 && cm <= 38 ? (horiz || cm === 17 && isWall(this.bg(x - 1, y)) ? PI / 2 : 0) : cm === 28 || cm === 29 || cm === 30 ? PI / 4 : cm === 25 || cm === 84 ? PI / 4 : 0, key = i + (cm > 41 ? N : 0); keep.add(key);
    const old = this.feat.get(key), g = this.get('f' + cm, () => feature(cm, this.theme)); if (g.light) this.lights.push([x, y, g.light, .8, 2.6, i]);
    if (isGate(cm)) { const b = g.geo.boundingBox, a = Math.max(-b.min.x, b.max.x), c = Math.max(-b.min.z, b.max.z); this.tall.set(i, [...rot ? [c, a] : [a, c], b.max.y, cm === 18 ? .7 : 0]); } // a tree hides things with its crown only
    if (old && old.cm === cm && old.rot === rot) return; if (old) this.scene.remove(old.m); const m = this.figure(g.geo, this.mObj); m.position.set(x, .01, y); m.rotation.y = rot; this.scene.add(m); this.feat.set(key, { cm, rot, m });
  }

  // ------------------------------------------------------------ figures and items
  drop(e) { this.scene.remove(e.g); }
  make(geo, spec, extra = {}) {
    const g = new THREE.Group(), mats = modelMats({ alpha: spec.alpha, ...extra }), f = this.figure(geo, mats, (spec.s || 1) * .82), ring = new THREE.Mesh(this.ringGeo, ringMat()); ring.position.y = .02; ring.scale.setScalar(Math.max(.75, Math.min(1.5, (spec.s || 1) * .95))); mats.u.uPh.value = Math.random() * 6; if (geo.userData.swing) mats.u.uSwing.value.set(...geo.userData.swing); g.add(ring, f); this.scene.add(g);
    return { g, f, ring, u: mats.u, spec, x: 0, y: 0, px: 0, pz: 0, fx: 0, fz: 0, mt: 1, yaw: PI / 4, ty: PI / 4, atk: 0, ax: 0, az: 0, born: this.t, fly: spec.fly || 0 };
  }
  moveTo(e, x, y, snap) { if (snap) { e.fx = e.px = x; e.fz = e.pz = y; e.mt = 1; } else if (e.x !== x || e.y !== y) { const d = Math.max(Math.abs(x - e.px), Math.abs(y - e.pz)); e.fx = e.px; e.fz = e.pz; e.mt = d > 6 ? 1 : 0; e.dur = d > 2 ? .22 : .15; e.ty = Math.atan2(x - e.px, y - e.pz); if (d > 6) { this.sparks(x, .4, y, 0xb080ff, 16, 1.4, .5); e.px = x; e.pz = y; } } e.x = x; e.y = y; }
  ringOf(e, c) { const u = e.ring.material.uniforms.uC.value; if (c === undefined) u.w = 0; else { const v = vec(c); u.set(v.x, v.y, v.z, .85); } }
  syncFigures() {
    const seen = new Set(), C = this.cells, sw = this.level.flags & 0x40000, wantItems = new Map();
    for (let i = 0; i < N; i++) {
      const g = C[i * 5], x = i % COLS, y = i / COLS | 0, d = this.decode(g), fl = C[i * 5 + 3], und = C[i * 5 + 2]; if (!d || !x) continue;
      if (und >= 0) wantItems.set(i, [und, 0]);
      if (d.k === 'obj' || d.k === 'body' || d.k === 'statue' || d.k === 'cmap' && (d.i >= 42 && d.i <= 64 || d.i >= 86)) { wantItems.set(i, [g, fl & 4]); continue; }
      if (d.k === 'swallow') { wantItems.set(i, [g, 0]); continue; }
      if (d.k !== 'mon' && d.k !== 'invis' && d.k !== 'warn' || x === this.ux && y === this.uy && !sw) continue;
      const id = C[i * 5 + 4]; let key = id ? 'i' + id : 'c' + i + ':' + g, e = this.ents.get(key), gk = d.k + d.i + (d.detect ? 'd' : '') + (fl & 0x80 ? 'f' : '');
      if (e && e.gk !== gk) { this.drop(e); this.ents.delete(key); this.sparks(x, .5, y, 0xd0a0ff, 14, 1.2, .5); e = null; }
      if (!e) {
        if (d.k === 'mon') { const s = this.monGeo(d.i, fl & 0x80); e = this.make(s.geo, s, d.detect ? { tint: [0xff70c0, .5] } : {}); } else e = this.make(this.get('x' + d.k + d.i, () => ({ geo: wisp(d) })).geo, { s: 1, alpha: .75, fly: .1, light: [d.k === 'warn' ? [0xffffff, 0xff4040, 0xff4040, 0xff4040, 0xff60ff, 0xff60ff][d.i] : 0xa0b0ff, .5] });
        e.gk = gk; e.name = d.k === 'mon' ? this.nameOf(d.i, fl & 0x80) : ''; e.mon = d.k === 'mon' ? d.i : -1; this.moveTo(e, x, y, true); e.ty = e.yaw = Math.atan2(this.ux - x || .7, this.uy - y || .7); this.ents.set(key, e);
      } else this.moveTo(e, x, y);
      this.ringOf(e, d.k !== 'mon' ? undefined : fl & 0x10 || d.pet ? 0x50ff9a : fl & 8 ? 0x60b8ff : 0xff5848); e.tame = fl & 0x10; seen.add(key);
    }
    for (const [k, e] of this.ents) if (!seen.has(k) && k !== 'hero') { this.ents.delete(k); e.end = this.t; e.killed = this.t - (this.killAt || -9) < .8 && Math.max(Math.abs(e.x - this.ux), Math.abs(e.y - this.uy)) < 9; if (e.killed) this.sparks(e.x, .5, e.y, 0xffb050, 22, 2.2, .6); this.gone.push(e); }
    this.syncHero(sw);
    for (const [i, m] of this.items) { const w = wantItems.get(i); if (!w || w[0] !== m.userData.g || w[1] !== m.userData.pile) { this.scene.remove(m); this.items.delete(i); } }
    for (const [i, [g, pile]] of wantItems) { let m = this.items.get(i); if (!m && (m = this.item(g))) { m.userData.g = g; m.userData.pile = pile; const x = i % COLS, y = i / COLS | 0; m.position.set(x, this.top(x, y), y); if (pile) { const r = new THREE.Mesh(this.ringGeo, ringMat()); r.position.y = .025; r.material.uniforms.uC.value.set(1, .8, .35, .9); m.add(r); } this.scene.add(m); this.items.set(i, m); } }
  }
  item(g) {
    const d = this.decode(g); if (!d) return null; const o = new THREE.Group(); let f;
    if (d.k === 'cmap') { f = this.figure(this.get('f' + d.i, () => feature(d.i, this.theme)).geo, this.mObj); }
    else if (d.k === 'obj') { const s = this.objGeo(d.i), big = this.objs[d.i].cls === 14 || /chest|box/.test(this.objs[d.i].name + this.objs[d.i].descr); f = this.figure(s.geo, this.mObj, s.s * (big ? 1 : .86)); f.rotation.y = big ? 0 : PI / 4; if (!big) { o.userData.bob = Math.random() * 6; } o.userData.light = s.light; const r = new THREE.Mesh(this.ringGeo, ringMat()); r.position.y = .02; r.scale.setScalar(big ? 1.1 : .7); o.add(r); }
    else if (d.k === 'swallow') { const c = NHC[this.mons[d.i]?.color ?? 1]; f = this.figure(this.get('w' + d.i, () => { const b = new Build(); b.ball([0, .3, 0], [.62, .75, .62], c, { a: 6 }); b.ball([0, .5, 0], [.4, .6, .4], light(c), { a: 6, glow: .2 }); return { geo: b.done() }; }).geo, this.mObj); }
    else { const s = this.monGeo(d.i), st = d.k === 'statue'; f = this.figure(s.geo, st ? this.mStatue : this.mCorpse, s.s * (st ? .74 : .66)); if (st) { f.rotation.y = PI / 4; f.position.y = .12; o.add(this.figure(this.get('xped', () => ({ geo: new Build().box([0, 0, 0], [.56, .12, .56], 0x9a9aac).done() })).geo, this.mObj)); } else { const h = s.geo.boundingBox.max.y * s.s * .66; f.rotation.set(0, PI / 4, PI / 2 - .12, 'YXZ'); f.position.set(h * .35, .16, -h * .35); } }
    o.add(f); o.userData.f = f; return o;
  }
  syncHero(sw) {
    let e = this.ents.get('hero'); const h = this.hero; if (!h) return;
    if (this.heroDirty || !e) {
      this.heroDirty = false; const nm = i => i >= 0 ? (this.objs[i]?.name || this.objs[i]?.descr || '?') : '', steed = h.st & 4 ? this.decode(this.cells[(this.uy * COLS + this.ux) * 5]) : null, poly = h.poly >= 0 && this.mons[h.poly];
      const key = JSON.stringify([h.role, h.race, h.female, h.poly, h.wep, h.shield, h.helm, h.cloak, h.armor, h.st & 6, steed?.ridden ? steed.i : -1]);
      if (!e || e.key !== key) { const old = e, eq = { wep: nm(h.wep), shield: nm(h.shield), helm: nm(h.helm), cloak: nm(h.cloak), armor: nm(h.armor) }, spec = poly ? { ...this.monGeo(h.poly) } : { s: 1.1 }; if (h.st & 2) spec.alpha = .5; const geo = poly ? spec.geo : heroGeo(h.role, h.race, h.female, eq);
        e = this.make(geo, spec); e.key = key; e.name = 'you'; if (steed?.ridden) { const s = this.monGeo(steed.i); const m = modelMats(); e.steed = this.figure(s.geo, m, s.s * .82); e.su = m.u; e.g.add(e.steed); e.lift = s.geo.boundingBox.max.y * s.s * .4; }
        if (old) { Object.assign(e, { x: old.x, y: old.y, px: old.px, pz: old.pz, fx: old.fx, fz: old.fz, mt: old.mt, dur: old.dur, yaw: old.yaw, ty: old.ty }); this.drop(old); } else this.heroSnap = true; e.born = -9; this.ents.set('hero', e); this.ringOf(e, 0xffd060); this.onHeroModel?.(geo, spec); }
    }
    e.fly = (e.spec.fly || 0) + (h.st & 1 ? .28 : 0); e.g.visible = true; this.moveTo(e, this.ux, this.uy, this.heroSnap); if (this.heroSnap) { this.at.set(this.ux, 0, this.uy); this.heroSnap = false; }
  }
  // the figure on the title and character screens, before there is a game
  showHero(role, race, female) { const old = this.ents.get('hero'), k = 't' + [role, race, female]; if (old?.key === k) return; if (old) this.drop(old); const e = this.make(heroGeo(role, race, female, null), { s: 1.25 }); e.key = k; this.ux = this.nux; this.uy = this.nuy; this.moveTo(e, this.ux, this.uy, true); e.yaw = PI / 4 + 2.2; e.ty = PI / 4; this.ringOf(e, 0xffd060); this.ents.set('hero', e); this.sparks(this.ux, .4, this.uy, this.theme.trim, 24, 1.6, .7); }
  lunge(e, dx, dz) { if (!e) return; const l = Math.hypot(dx, dz) || 1; e.atk = 1; e.ax = dx / l; e.az = dz / l; e.ty = Math.atan2(dx, dz); }
  heroLunge(dx, dy) { this.lunge(this.ents.get('hero'), dx, dy); const e = this.entAt(this.ux + dx, this.uy + dy); if (e) this.later(.09, () => { e.hit = 1; this.sparks(e.x - dx * .3, .55, e.y - dy * .3, 0xffe0a0, 9, 2, .3); }); }
  monLunge(text) { let best = null; for (const [k, e] of this.ents) if (k !== 'hero' && Math.max(Math.abs(e.x - this.ux), Math.abs(e.y - this.uy)) <= 1 && (e.name && text.includes(e.name) || !best && /^It /.test(text))) best = e; if (best) this.lunge(best, this.ux - best.x, this.uy - best.y); return best; }
  entAt(x, y) { for (const [k, e] of this.ents) if (k !== 'hero' && e.x === x && e.y === y) return e; return null; }
  hurt(n) { const e = this.ents.get('hero'); if (e) { e.hit = 1; this.shake = Math.min(.35, .08 + n * .012); this.sparks(e.x, .6, e.y, 0xff4050, 12, 2, .4); } }
  heal() { const e = this.ents.get('hero'); if (e) this.sparks(e.x, .3, e.y, 0x70ffa0, 14, 1, .8, 1.5); }
  later(s, f) { this.flash.push([this.t + s, f]); }

  // ------------------------------------------------------------ particles
  particles() {
    const n = this.pn = 700, g = new THREE.BufferGeometry(); this.pp = new Float32Array(n * 3); this.pc = new Float32Array(n * 4); this.ps = new Float32Array(n); this.pv = new Float32Array(n * 3); this.pl = new Float32Array(n * 2); this.pi = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.pc, 4)); g.setAttribute('aS', new THREE.BufferAttribute(this.ps, 1)); this.dots = new THREE.Points(g, dotMat()); this.dots.frustumCulled = false; this.dots.renderOrder = 8;
    const m = 320, q = new THREE.BufferGeometry(), p = new Float32Array(m * 3).map(() => Math.random() * 28), r = new Float32Array(m * 3).map(() => Math.random()); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('aR', new THREE.BufferAttribute(r, 3)); this.motes = new THREE.Points(q, moteMat()); this.motes.frustumCulled = false; this.motes.renderOrder = 7; this.scene.add(this.dots, this.motes);
  }
  dot(x, y, z, vx, vy, vz, c, s, life) { const i = this.pi = (this.pi + 1) % this.pn; this.pp.set([x, y, z], i * 3); this.pv.set([vx, vy, vz], i * 3); const v = vec(c); this.pc.set([v.x, v.y, v.z, 1], i * 4); this.ps[i] = s; this.pl[i * 2] = this.pl[i * 2 + 1] = life; }
  sparks(x, y, z, c, n, sp, life, up = .6) { for (let k = 0; k < n; k++) { const a = Math.random() * 2 * PI, s = sp * (.3 + Math.random() * .7); this.dot(x + Math.sin(a) * .1, y + (Math.random() - .5) * .3, z + Math.cos(a) * .1, Math.sin(a) * s, (Math.random() * .8 + up * .5) * sp * .8, Math.cos(a) * s, c, .12 + Math.random() * .2, life * (.6 + Math.random() * .7)); } }
  stepDots(dt) { const { pp, pv, pl, pc } = this; for (let i = 0; i < this.pn; i++) { if (pl[i * 2] <= 0) continue; pl[i * 2] -= dt; const k = i * 3, a = Math.max(0, pl[i * 2] / pl[i * 2 + 1]); pp[k] += pv[k] * dt; pp[k + 1] += pv[k + 1] * dt; pp[k + 2] += pv[k + 2] * dt; pv[k] *= 1 - dt * 2.5; pv[k + 2] *= 1 - dt * 2.5; pv[k + 1] -= dt * 1.6; pc[i * 4 + 3] = a; if (a <= 0) this.ps[i] = 0; } for (const a of ['position', 'aC', 'aS']) this.dots.geometry.attributes[a].needsUpdate = true; }

  // ------------------------------------------------------------ light
  lighting(dt, snap) {
    const T = this.ln, C = this.cells, F = this.level.flags, un = F & 0x20000, sw = F & 0x40000, t = this.t;
    for (let i = 0; i < N; i++) { const b = C[i * 5 + 1], g = C[i * 5], f = C[i * 5 + 3], j = i * 4, x = i % COLS, y = i / COLS | 0, near = Math.max(Math.abs(x - this.ux), Math.abs(y - this.uy)) < 2; let v = 0, l = 0; const thing = x && this.lay && g !== this.lay.cmap && g >= 0;
      if (b > 0 || thing) { if (sw) { v = near ? 1 : .12; l = near ? .7 : .1; } else if (f & 1) { v = 1; l = f & 2 ? .92 : .40; if (f & 2) this.lit[i] = 1; } else { v = .5; l = .74; } } T[j] = T[j + 1] = T[j + 2] = l; T[j + 3] = v; }
    const add = (x, y, c, p, R, seed) => { const v = vec(c), fl = p * (.88 + .12 * Math.sin(t * 9 + seed) * Math.sin(t * 5.3 + seed * 2)), x0 = Math.max(0, Math.ceil(x - R)), x1 = Math.min(COLS - 1, Math.floor(x + R)), y0 = Math.max(0, Math.ceil(y - R)), y1 = Math.min(ROWS - 1, Math.floor(y + R)); for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) { const j = (Y * COLS + X) * 4; if (T[j + 3] < .9) continue; const d = 1 - Math.hypot(X - x, Y - y) / R; if (d <= 0) continue; const a = fl * d * d * (3 - 2 * d); T[j] += v.x * a; T[j + 1] += v.y * a; T[j + 2] += v.z * a; } };
    for (const l of this.lights) add(...l); const h = this.ents.get('hero'); if (h) add(h.px, h.pz, un ? 0x60b0ff : 0xffc078, .62, 3.9, 1);
    for (const [q, e] of this.ents) if (e.spec.light && q !== 'hero') add(e.px, e.pz, e.spec.light[0], e.spec.light[1] * .7, 2.4, e.x); for (const [i, m] of this.items) if (m.userData.light) add(i % COLS, i / COLS | 0, m.userData.light, .38, 1.7, i); for (const f of this.fx) add(f[0], f[1], f[2], 1.2, 2.4, 0);
    // unexplored neighbours borrow the light next to them so that edges stay bright
    const L = this.lt, a = snap ? 1 : 1 - Math.exp(-dt * 9), B = this.lb;
    for (let i = 0; i < N; i++) { const j = i * 4; let r = T[j], g = T[j + 1], b = T[j + 2], v = T[j + 3]; if (v === 0) { const x = i % COLS, y = i / COLS | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= COLS || Y >= ROWS) continue; const q = (Y * COLS + X) * 4; if (T[q + 3] > v) { v = T[q + 3]; r = T[q]; g = T[q + 1]; b = T[q + 2]; } } v *= .999; }
      L[j] += (r - L[j]) * a; L[j + 1] += (g - L[j + 1]) * a; L[j + 2] += (b - L[j + 2]) * a; L[j + 3] += (v - L[j + 3]) * a * .8; B[j] = Math.min(255, L[j] * 127); B[j + 1] = Math.min(255, L[j + 1] * 127); B[j + 2] = Math.min(255, L[j + 2] * 127); B[j + 3] = Math.min(255, L[j + 3] * 255); }
    this.tex.needsUpdate = true;
  }

  // ------------------------------------------------------------ per frame
  // the point of view: yaw goes around the hero, tilt up and down; both glide to where they were sent
  turn(a, b = 0) { this.yawTo += a; this.tiltTo = Math.max(LOW, Math.min(HIGH, this.tiltTo + b)); }
  turnStep(n) { this.yawTo = (Math.round(this.yawTo / HOME) + n) * HOME; }
  quarter() { this.yawTo = HOME + Math.round((this.yawTo - HOME) / (2 * PI)) * 2 * PI; this.tiltTo = TILT; }
  get turned() { return Math.abs(Math.sin((this.yawTo - HOME) / 2)) > .01 || Math.abs(this.tiltTo - TILT) > .01; }
  glide(dt) {
    const a = this.yawTo - this.yaw, b = this.tiltTo - this.tilt, k = 1 - Math.exp(-dt * 16); if (!a && !b) return; const y = this.yaw;
    this.yaw = Math.abs(a) < .001 ? this.yawTo : y + a * k; this.tilt = Math.abs(b) < .001 ? this.tiltTo : this.tilt + b * k; G.uCam.value.x -= (this.yaw - y) * 9; this.face(); if (!this.dirty) this.reveal();
  }
  face() { // everything that depends on the angle; the light goes around with the camera, so that what one sees is lit alike from everywhere
    const c = Math.cos(this.tilt), t = this.yaw - HOME, C = Math.cos(t), S = Math.sin(t), o = Math.round(this.yaw / HOME) & 7; DIR.set(Math.sin(this.yaw) * c, Math.sin(this.tilt), Math.cos(this.yaw) * c); G.uView.value.copy(DIR);
    G.uKeyDir.value.set(KEY.x * C + KEY.z * S, KEY.y, KEY.z * C - KEY.x * S); G.uSide.value.set(.35 * C, -.35 * S);
    if (o !== this.oct) { this.oct = o; this.side = [Math.round(Math.sin(o * HOME)), Math.round(Math.cos(o * HOME))]; this.ahead = AROUND.filter(([x, z]) => x * this.side[0] + z * this.side[1] > 0); this.dirty = true; }
    this.onView?.();
  }
  // by how many eighths of a circle arrow keys turn; free: up is straight up on the screen, else the nearest of north, east, south, west
  keyTurn(free) { const a = -this.yawTo / PI; return free ? Math.round(a * 4 - 2) + 2 : Math.round(a * 2 - 75 / 90) * 2 + 2; }
  frame(dt) {
    dt = Math.min(dt, .1); this.t += dt; G.uTime.value = this.t; this.glide(dt);
    if (this.fresh) { this.fresh = false; const A = this.pend, C = this.cells; for (let i = 0; i < N; i++) if (A[i * 5 + 1] !== C[i * 5 + 1] || (A[i * 5 + 3] ^ C[i * 5 + 3]) & 0x42) { this.dirty = true; break; } C.set(A); this.ux = this.nux; this.uy = this.nuy; for (let i = 0; i < N; i++) if ((C[i * 5 + 3] & 3) === 3) this.lit[i] = 1; this.syncFigures(); if (!this.dirty) this.reveal(); this.onCells?.(); }
    if (this.dirty) this.rebuild();
    this.fadeWalls(dt);
    this.flash = this.flash.filter(([t, f]) => t > this.t || (f(), false));
    for (const e of this.ents.values()) this.pose(e, dt); this.gone = this.gone.filter(e => { const k = (this.t - e.end) / (e.killed ? .45 : .22); if (k >= 1) { this.drop(e); return false; } this.pose(e, dt); e.f.scale.setScalar((e.spec.s || 1) * .82 * (1 - k * k)); if (e.killed) { e.u.uFlash.value = 1 - k; e.f.rotation.z = k * 1.2; } return true; });
    for (const m of this.items.values()) if (m.userData.bob !== undefined) { const f = m.userData.f; f.position.y = .10 + Math.sin(this.t * 1.7 + m.userData.bob) * .035; f.rotation.y = this.yaw; }
    this.stepDots(dt); this.lighting(dt);
    const h = this.ents.get('hero'), tx = (h ? h.px : 40) + this.pan.x, tz = (h ? h.pz : 10) + this.pan.y, a = 1 - Math.exp(-dt * 6.5); this.at.x += (tx - this.at.x) * a; this.at.z += (tz - this.at.z) * a; this.shake *= Math.exp(-dt * 9);
    this.aim(); this.motes.material.uniforms.uAt.value.set(this.at.x, this.at.z); this.motes.visible = this.lay !== null || this.showMotes; this.r.render(this.scene, this.cam);
  }
  aim() { const s = this.shake, q = Math.random; this.cam.position.set(this.at.x + (this.offX || 0) + (q() - .5) * s, .35 + (q() - .5) * s, this.at.z + (this.offZ || 0) + (q() - .5) * s).addScaledVector(DIR, 60); this.cam.up.copy(UP); this.cam.lookAt(this.cam.position.x - DIR.x, this.cam.position.y - DIR.y, this.cam.position.z - DIR.z); this.cam.updateMatrixWorld(); const x = this.at.x - this.was.x, z = this.at.z - this.was.z, C = Math.cos(this.yaw), S = Math.sin(this.yaw); this.was.copy(this.at); G.uCam.value.x += x * C - z * S; G.uCam.value.y = 10 + 10 * Math.tanh((S * (this.at.x - COLS / 2) + C * (this.at.z - ROWS / 2)) / 20); }
  pose(e, dt) {
    if (e.mt < 1) { e.mt = Math.min(1, e.mt + dt / (e.dur || .15)); const k = ease(e.mt); e.px = e.fx + (e.x - e.fx) * k; e.pz = e.fz + (e.y - e.fz) * k; } else { e.px = e.x; e.pz = e.y; }
    const mv = e.mt < 1 ? 1 : 0; e.mv = (e.mv || 0) + (mv - (e.mv || 0)) * Math.min(1, dt * 14); e.atk = Math.max(0, e.atk - dt * 4.2); e.hit = Math.max(0, (e.hit || 0) - dt * 5); const L = Math.sin(e.atk * PI);
    let d = e.ty - e.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); e.yaw += d * Math.min(1, dt * 13); const hop = mv ? Math.sin(e.mt * PI) * .09 : 0, b = Math.min(1, (this.t - e.born) * 5);
    const tp = this.top(e.x, e.y); e.top ??= tp; e.top += (tp - e.top) * Math.min(1, dt * 12); e.g.position.set(e.px + e.ax * L * .34, e.top, e.pz + e.az * L * .34); const y = (e.lift || 0) + e.fly + (e.fly ? Math.sin(this.t * 2.2 + e.u.uPh.value) * .05 : 0) + hop; e.f.position.y = y; e.f.rotation.y = e.yaw; if (!e.end) e.f.scale.setScalar((e.spec.s || 1) * .82 * (.4 + .6 * b)); if (e.steed) { e.steed.rotation.y = e.yaw; e.steed.position.y = hop; e.su.uMove.value = e.mv; }
    e.u.uMove.value = e.mv; e.u.uAtk.value = e.f.children[0].geometry.userData.swing ? swingAt(1 - e.atk) : L; e.u.uFlash.value = e.hit * .8;
  }

  // ------------------------------------------------------------ picking and pictures
  pick(cx, cy) { const v = new THREE.Vector3(cx / this.w * 2 - 1, 1 - cy / this.h * 2, -1).unproject(this.cam), t = v.y / DIR.y; v.addScaledVector(DIR, -t); return { x: Math.round(v.x), y: Math.round(v.z), fx: v.x, fy: v.z }; }
  project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
  // the figure drawn under a screen point; ok(dx, dy) filters by offset from the hero
  figureAt(mx, my, ok = () => true) {
    let best = null, min = this.h / (this.cam.top - this.cam.bottom) * this.cam.zoom * .38; for (const e of this.ents.values()) { if (!ok(e.x - this.ux, e.y - this.uy)) continue; const h = (e.top || 0) + e.f.position.y, [ax, ay] = this.project(e.px, h, e.pz), [bx, by] = this.project(e.px, h + .8 * (e.spec.s || 1), e.pz), k = Math.max(0, Math.min(1, ((mx - ax) * (bx - ax) + (my - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1))), l = Math.hypot(mx - ax - k * (bx - ax), my - ay - k * (by - ay)); if (l < min) { min = l; best = e; } } return best;
  }
  dirFromScreen(dx, dy) { return AROUND[Math.round((Math.atan2(dy, dx) - this.yaw) / (PI / 4)) & 7]; }
  picture(geo, { size = 96, yaw = .55, pitch = .38, head = false, u = {} } = {}) {
    const s = new THREE.Scene(), f = this.figure(geo, this.mIcon), bb = geo.boundingBox, c = bb.getCenter(new THREE.Vector3()), R = head ? .27 : Math.max(bb.max.y - bb.min.y, (bb.max.x - bb.min.x) * .95, (bb.max.z - bb.min.z) * .8) * .56; if (head) c.set(0, head, 0); f.position.set(-60 - c.x, -c.y, -60 - c.z); const p = new THREE.Group(); p.add(f); s.add(p); f.rotation.y = 0;
    const cam = new THREE.OrthographicCamera(-R, R, R, -R, .1, 40), D = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); cam.position.set(-60, 0, -60).addScaledVector(D, 12); cam.lookAt(-60, 0, -60);
    const rt = this.rt?.width === size ? this.rt : (this.rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 })), ink = G.uInk.value, res = G.uRes.value.clone(), vw = G.uView.value.clone(), kd = G.uKeyDir.value.clone(), sd = G.uSide.value.clone(); G.uInk.value = R * .032; G.uView.value.copy(D); G.uKeyDir.value.copy(KEY); G.uSide.value.set(.35, 0); this.mIcon.u.uPh.value = 0; this.r.setRenderTarget(rt); this.r.clear(); this.r.render(s, cam); const px = new Uint8Array(size * size * 4); this.r.readRenderTargetPixels(rt, 0, 0, size, size, px); this.r.setRenderTarget(null); G.uInk.value = ink; G.uRes.value.copy(res); G.uView.value.copy(vw); G.uKeyDir.value.copy(kd); G.uSide.value.copy(sd);
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d'), im = x.createImageData(size, size); for (let y = 0; y < size; y++) im.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4); x.putImageData(im, 0, 0); return cv.toDataURL();
  }
  icon(g) { // small portrait for any glyph, or null
    if (this.icons.has(g)) return this.icons.get(g); const d = this.decode(g); let u = null;
    try { if (d?.k === 'obj') u = this.picture(this.objGeo(d.i).geo, { yaw: .15, pitch: .3 }); else if (d && (d.k === 'mon' || d.k === 'body' || d.k === 'statue')) u = this.picture(this.monGeo(d.i).geo); else if (d?.k === 'cmap' && (d.i >= 12 && d.i < 65 || d.i >= 79)) { const b = feature(d.i, this.theme); u = this.picture(b.geo); b.geo.dispose(); } } catch (e) { console.warn('icon', g, e); }
    this.icons.set(g, u); return u;
  }
  nameOf(i, fem) { const m = this.mons[i]; return (fem ? m.fem : m.male) || m.name; }
  describe(x, y) { const i = (y * COLS + x) * 5, g = this.cells[i], d = this.decode(g), f = this.cells[i + 3]; if (!d) return ''; if (x === this.ux && y === this.uy) return 'you'; const o = j => { const q = this.objs[j]; return q.name && q.descr && q.name !== q.descr ? q.name : q.name || q.descr; };
    if (d.k === 'mon') return (f & 0x10 || d.pet ? 'tame ' : f & 8 ? 'peaceful ' : '') + this.nameOf(d.i, f & 0x80); if (d.k === 'invis') return 'unseen monster'; if (d.k === 'warn') return 'warned of a monster'; if (d.k === 'body') return this.mons[d.i].name + ' corpse'; if (d.k === 'statue') return 'statue of ' + this.mons[d.i].name; if (d.k === 'obj') return o(d.i) + (f & 4 ? ' …' : ''); if (d.k === 'cmap' && d.i > 11 && (d.i < 65 || d.i >= 79) && ![19, 20, 21, 22].includes(d.i)) return this.cmap?.[d.i] || ''; return ''; }
}
function wisp(d) { const b = new Build(), c = d.k === 'warn' ? [0xf0f0ff, 0xff8080, 0xff5050, 0xff3030, 0xe040ff, 0xb020ff][d.i] : 0xa8b8ff; for (let i = 0; i < 4; i++) b.tube([[0, .15 + i * .12, 0], [Math.sin(i * 1.7) * .2, .3 + i * .14, Math.cos(i * 1.7) * .2], [Math.sin(i * 1.7 + 1) * .24, .5 + i * .12, Math.cos(i * 1.7 + 1) * .24]], [.07, .01], c, { a: 7, amp: .5, glow: .7, ph: i }); b.ball([0, .6, 0], .17, c, { a: 6, glow: .8 }); b.both(s => b.ball([s * .065, .63, .14], .035, 0x1a1226, { a: 6 })); return b.done(); }
