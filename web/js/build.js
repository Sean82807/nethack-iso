// Mesh builder: chunky painted parts with vertex colours and per-part animation.
// Models stand on y=0, face +Z and are about one tile (1 unit) wide.
import * as THREE from 'three';

export const hex = c => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
export const mix = (a, b, t) => { const A = hex(a), B = hex(b); return A.reduce((s, v, i) => s | Math.round((v + (B[i] - v) * t) * 255) << (16 - 8 * i), 0); };
export const dark = (c, t = 0.35) => mix(c, 0x120a24, t);
export const light = (c, t = 0.35) => mix(c, 0xfff0d0, t);

// animation kinds, evaluated in the vertex shader (see shaders.js)
export const LEG = 1, ARM = 2, WING = 3, TAIL = 4, HEAD = 5, WOBBLE = 6, SPIN = 7, WEAPON = 8, FLAME = 9, CLOTH = 10;

const M = new THREE.Matrix4(), N = new THREE.Matrix3(), V = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3();

export class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; this.v = []; this.g = []; this.xf = []; this.b = []; this.k = []; }
  // o: {r:[x,y,z] rotation, a:kind, ph:phase, amp, piv:[x,y,z], glow, joint:[x,y,z] elbow or knee, w:[share of its bend per vertex], ink: outline width, 1 = normal}
  tri(vs, ns, color, o) {
    const c = hex(color), an = [o.a || 0, o.ph || 0, o.amp ?? 1], piv = o.piv || [0, 0, 0];
    for (let i = 0; i < vs.length; i++) {
      this.p.push(...vs[i]); this.n.push(...ns[i]); this.c.push(...c); this.a.push(...an); this.v.push(...piv); this.g.push(o.glow || 0); this.b.push(...(o.joint || [0, 0, 0]), o.w ? o.w[i] ?? o.w : 0); this.k.push(o.ink ?? 1);
    }
  }
  // indexed-grid surface from f(u,v) -> [pos, normal]
  grid(nu, nv, f, at, o, color) {
    E.set(...(o.r || [0, 0, 0])); Q.setFromEuler(E); M.compose(V.set(...at), Q, S.set(1, 1, 1)); N.setFromMatrix4(M);
    const P = [];
    for (let i = 0; i <= nu; i++) { P.push([]); for (let j = 0; j <= nv; j++) {
      const [p, n] = f(i / nu, j / nv); V.set(...p).applyMatrix4(M); const pp = V.toArray(); V.set(...n).applyMatrix3(N).normalize(); P[i].push([pp, V.toArray()]); } }
    const vs = [], ns = [];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = P[i][j], b = P[i + 1][j], c = P[i + 1][j + 1], d = P[i][j + 1];
      for (const q of [a, b, c, a, c, d]) { vs.push(q[0]); ns.push(q[1]); } }
    this.tri(vs, ns, color, o); return this;
  }
  ball(at, r, color, o = {}) {
    const [x, y, z] = typeof r === 'number' ? [r, r, r] : r, s = o.seg || 10;
    return this.grid(s, Math.max(5, s * 0.7 | 0), (u, v) => { const t = u * 2 * Math.PI, f = v * Math.PI, a = Math.sin(f) * Math.sin(t), b = -Math.cos(f), c = Math.sin(f) * Math.cos(t);
      return [[a * x, b * y, c * z], [a / x, b / y, c / z]]; }, at, o, color);
  }
  // solid of revolution, profile [[radius, y], ...] bottom to top
  lathe(at, prof, color, o = {}) {
    const n = prof.length - 1, sx = o.sx || 1, sz = o.sz || 1, seg = o.seg || 9;
    return this.grid(seg, n, (u, v) => { const t = u * 2 * Math.PI, i = Math.round(v * n), a = prof[Math.max(0, i - 1)], b = prof[Math.min(n, i + 1)], p = prof[i];
      const dx = b[1] - a[1], dy = a[0] - b[0], sn = Math.sin(t), cs = Math.cos(t);
      return [[p[0] * sn * sx, p[1], p[0] * cs * sz], [sn * dx / sx || 1e-5, dy, cs * dx / sz || 1e-5]]; }, at, o, color);
  }
  cyl(at, r0, r1, h, color, o = {}) { return this.lathe(at, [[0, 0], [r0, 0], [r0, 0.001], [r1, h - 0.001], [r1, h], [0, h]], color, o); }
  cone(at, r, h, color, o = {}) { return this.lathe(at, [[0, 0], [r, 0], [r, 0.001], [r * 0.5, h * 0.5], [0, h]], color, { seg: 7, ...o }); }
  box(at, [w, h, d], color, o = {}) { // centred in x,z; sits on at.y; o.t = top taper
    const t = o.t ?? 1, X = w / 2, Z = d / 2, f = [[-X, 0, Z], [X, 0, Z], [X, 0, -Z], [-X, 0, -Z], [-X * t, h, Z * t], [X * t, h, Z * t], [X * t, h, -Z * t], [-X * t, h, -Z * t]];
    E.set(...(o.r || [0, 0, 0])); Q.setFromEuler(E); M.compose(V.set(...at), Q, S.set(1, 1, 1)); const P = f.map(v => new THREE.Vector3(...v).applyMatrix4(M));
    for (const [a, b, c, e] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]]) {
      const n = P[b].clone().sub(P[a]).cross(P[e].clone().sub(P[a])).normalize().toArray(); const q = [a, b, c, a, c, e].map(i => P[i].toArray()); this.tri(q, q.map(() => n), color, o); }
    return this;
  }
  tube(pts, rad, color, o = {}) {
    const n = pts.length - 1, R = i => typeof rad === 'number' ? rad : Array.isArray(rad) ? rad[0] + (rad[1] - rad[0]) * i / n : rad(i / n), seg = o.seg || 7, P = pts.map(p => new THREE.Vector3(...p)), up = new THREE.Vector3(0.13, 0.99, 0.07);
    const fr = P.map((_, i) => { const t = P[Math.min(n, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize(); const x = t.clone().cross(Math.abs(t.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : up).normalize(); return [x, x.clone().cross(t).negate()]; });
    return this.grid(n, seg, (u, v) => { const i = Math.round(u * n), a = -v * 2 * Math.PI, d = fr[i][0].clone().multiplyScalar(Math.cos(a)).add(fr[i][1].clone().multiplyScalar(Math.sin(a)));
      return [P[i].clone().addScaledVector(d, Math.max(R(i), 0.002)).toArray(), d.toArray()]; }, [0, 0, 0], o, color);
  }
  // flat two-sided shape in a local plane: pts [[x,y],...] convex fan, thickness t
  plate(at, pts, t, color, o = {}) {
    E.set(...(o.r || [0, 0, 0])); Q.setFromEuler(E); M.compose(V.set(...at), Q, S.set(1, 1, 1));
    const f = z => pts.map(([x, y]) => new THREE.Vector3(x, y, z).applyMatrix4(M).toArray()), A = f(t / 2), B = f(-t / 2), nz = V.set(0, 0, 1).applyQuaternion(Q).toArray(), k = pts.length;
    for (let i = 1; i < k - 1; i++) { this.tri([A[0], A[i], A[i + 1]], [nz, nz, nz], color, o); const m = nz.map(v => -v); this.tri([B[0], B[i + 1], B[i]], [m, m, m], color, o); }
    for (let i = 0; i < k; i++) { const j = (i + 1) % k, e = new THREE.Vector3(...A[j]).sub(new THREE.Vector3(...A[i])).cross(new THREE.Vector3(...B[i]).sub(new THREE.Vector3(...A[i]))).normalize().negate().toArray();
      this.tri([A[i], B[i], B[j], A[i], B[j], A[j]], [e, e, e, e, e, e], color, o); }
    return this;
  }
  // smooth surface from f(u, v) -> position; normals are derived. color and o.w may be functions of (u, v); o.up tilts the normals upwards for calmer light
  surf(nu, nv, f, color, o = {}) {
    const P = [], e = 1e-3, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cl = x => Math.min(1 - e, Math.max(e, x)), W = typeof o.w === 'function' ? o.w : () => o.w || 0, K = typeof color === 'function' ? color : () => color;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, c = cl(v), d = o.open ? cl(u) : u, a = sub(f(d + e, c), f(d - e, c)), b = sub(f(d, c + e), f(d, c - e)), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = (Math.hypot(...n) || 1) * (o.flip ? -1 : 1), m = [n[0] / l, n[1] / l + (o.up || 0), n[2] / l], q = Math.hypot(...m) || 1;
      P.push([f(u, v), m.map(x => x / q), W(u, v)]); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const k = i * (nv + 1) + j, a = P[k], b = P[k + nv + 1], c = P[k + nv + 2], d = P[k + 1], q = o.flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
      this.tri(q.map(x => x[0]), q.map(x => x[1]), K((i + .5) / nu, (j + .5) / nv), { ...o, w: q.map(x => x[2]) }); }
    return this;
  }
  both(f) { f(-1); f(1); return this; }
  // everything added by f is scaled/moved afterwards
  group(f, { at = [0, 0, 0], s = 1, r = [0, 0, 0] } = {}) {
    const i0 = this.p.length; f(this); E.set(...r); Q.setFromEuler(E); M.compose(V.set(...at), Q, S.setScalar(s)); N.setFromMatrix4(M);
    for (let i = i0; i < this.p.length; i += 3) { V.set(this.p[i], this.p[i + 1], this.p[i + 2]).applyMatrix4(M).toArray(this.p, i); V.set(this.n[i], this.n[i + 1], this.n[i + 2]).applyMatrix3(N).normalize().toArray(this.n, i); V.set(this.v[i], this.v[i + 1], this.v[i + 2]).applyMatrix4(M).toArray(this.v, i); const j = i / 3 * 4; V.set(this.b[j], this.b[j + 1], this.b[j + 2]).applyMatrix4(M).toArray(this.b, j); }
    return this;
  }
  done() {
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    F('position', this.p, 3); F('normal', this.n, 3); F('aCol', this.c, 3); F('aAnim', this.a, 3); F('aPiv', this.v, 3); F('aGlow', this.g, 1);
    // ink outlines push along normals averaged per position, so that hard-edged boxes don't crack open
    const acc = new Map(), key = i => `${Math.round(this.p[i] * 500)},${Math.round(this.p[i + 1] * 500)},${Math.round(this.p[i + 2] * 500)}`;
    for (let i = 0; i < this.p.length; i += 3) { const k = key(i), v = acc.get(k) || [0, 0, 0]; v[0] += this.n[i]; v[1] += this.n[i + 1]; v[2] += this.n[i + 2]; acc.set(k, v); }
    const o = []; for (let i = 0; i < this.p.length; i += 3) { const v = acc.get(key(i)), l = Math.hypot(...v) || 1; const m = this.k[i / 3] / l; o.push(v[0] * m, v[1] * m, v[2] * m); } F('aOut', o, 3);
    if (this.hip !== undefined) { // jointed figure: height above the hips, for turning and leaning the upper body
      F('aBend', this.b, 4); const up = []; for (let i = 0; i < this.p.length; i += 3) { const k = this.a[i]; up.push(k === LEG ? 0 : Math.max(0, (k === 0 || k === CLOTH ? this.p[i + 1] : this.v[i + 1]) - this.hip)); } F('aUp', up, 1); }
    g.computeBoundingBox(); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.6; return g;
  }
}
