// Jointed human figures: shapes, body, head, hair, headgear and cloth shared by the costumes in people.js. Same space as build.js: feet on y=0, facing +Z, the right hand at -X.
import { mix, dark, light, LEG, ARM, TAIL, HEAD, WEAPON, CLOTH } from './build.js';
import { heldWeapon } from './monsters.js';

export const PI = Math.PI, TAU = 2 * PI, INK = 0x1a1226, GOLD = 0xf2c14e, STEEL = 0xc4cfe2, SKIN = 0xeab48c, FUR = 0x8a5f3e, LEATHER = 0x6a3f28, RED = 0xc8323a;
export const lerp = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, sp = (x, e) => Math.sign(x) * Math.abs(x) ** e;
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), len = a => Math.hypot(...a) || 1, unit = a => a.map(x => x / len(a)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------------------------------------------------------------- shapes
// a body given by level rings [y, half width, depth in front, depth behind, centre z], bottom to top; e < 1 makes it boxier
export function loft(rings, e = .86) {
  const n = rings.length - 1, slope = (i, k) => { const a = rings[Math.max(0, i - 1)], b = rings[Math.min(n, i + 1)]; return ((b[k] || 0) - (a[k] || 0)) / (b[0] - a[0] || 1); };
  const ring = y => { let i = 0; while (i < n - 1 && y > rings[i + 1][0]) i++; const a = rings[i], b = rings[i + 1], h = b[0] - a[0], t = cl((y - a[0]) / h), q = t * t, c = q * t; return [1, 2, 3, 4].map(k => (2 * c - 3 * q + 1) * (a[k] || 0) + (c - 2 * q + t) * h * slope(i, k) + (3 * q - 2 * c) * (b[k] || 0) + (c - q) * h * slope(i + 1, k)); };
  return { y0: rings[0][0], y1: rings[n][0], ring, at(a, y, g = 0) { const [w, f, k, z] = ring(y), s = sp(Math.sin(a), e), c = sp(Math.cos(a), e); return [s * (w + g), y, z + c * ((Math.cos(a) > 0 ? f : k) + g)]; },
    front(x, y, g = 0) { const w = ring(y)[0] + g, s = cl(x / w, -.98, .98); return this.at(Math.asin(sp(s, 1 / e)), y, g); } };
}
export const shell = (b, L, y0, y1, g, color, o = {}) => b.surf(o.seg || 18, o.n || 10, (u, v) => { const y = lerp(y0, y1, v); return L.at(u * TAU, y, typeof g === 'function' ? g(u * TAU, v) : g); }, color, o);
// a smooth curve through points, t in 0..1
export function curve(P) { const n = P.length - 1; return t => { const x = cl(t) * n, i = Math.min(n - 1, x | 0), f = x - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)]; return [0, 1, 2].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); }; }
// a tube along a curve; r(t) = radius or [across, along ref]; ref = the side its thin axis looks to
export function sweep(b, C, r, color, o = {}) {
  const t0 = o.t0 ?? 0, t1 = o.t1 ?? 1, ref = o.ref || [0, 0, 1], F = new Map(), frame = t => { let f = F.get(t); if (!f) { const T = unit(sub(C(Math.min(1, t + .01)), C(Math.max(0, t - .01)))), X = unit(cross(ref, T)); F.set(t, f = [C(t), X, cross(T, X)]); } return f; };
  return b.surf(o.seg || 9, o.n || 8, (u, v) => { const t = lerp(t0, t1, v), [p, X, Y] = frame(t), a = u * TAU, R = r(t, v), A = Array.isArray(R) ? R[0] : R, B = Array.isArray(R) ? R[1] : R; return add(add(p, X, Math.cos(a) * A), Y, Math.sin(a) * B); }, typeof color === 'function' ? (u, v) => color(lerp(t0, t1, v), u) : color, { ...o, w: o.w && ((u, v) => o.w(lerp(t0, t1, v))) });
}
// a pointed strand of hair, fur or cloth
export const lock = (b, P, w, color, o = {}) => sweep(b, curve(P), t => { const k = w * (o.blunt ? Math.min(1, (1.02 - t) * 5) : Math.sin(PI * (.26 + .74 * t)) ** .8 + .01); return [k, k * (o.thin ?? .5)]; }, color, { seg: 6, n: 6, ...o });
// flat painted polygon lying on a surface: no ink, so that small features stay clean
export function decal(b, L, pts, color, o = {}) { const P = pts.map(([x, y]) => L.front(x, y, o.lift ?? .003)), n = P.map((p, i) => unit([p[0] * .5, .05, .1])); let area = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }); if (area < 0) P.reverse(); for (let i = 1; i < P.length - 1; i++) b.tri([P[0], P[i], P[i + 1]], [n[0], n[i], n[i + 1]], color, { ...o, ink: 0 }); }
export const stroke = (b, L, pts, w, color, o = {}) => { const C = curve(pts.map(([x, y]) => [x, y, 0])); sweep(b, t => { const p = C(t); return L.front(p[0], p[1], .001); }, t => w * Math.sin(PI * (.12 + .8 * t)), color, { seg: 4, n: 6, ink: 0, ...o }); };

// ---------------------------------------------------------------- body
// P: w = breadth, arm, leg = thickness, H = hip height, female, pose
export function frameOf(P) {
  const H = P.H, w = P.w, f = P.female, d = P.depth || 1, k = P.torso || 1, y = v => H + v * k;
  const T = loft([[y(-.07), .085 * w, .07, .08], [y(-.02), (f ? .128 : .122) * w, .085 * d, .1 * d], [y(.03), (f ? .126 : .126) * w, .085 * d, .096 * d], [y(.10), (f ? .096 : .117) * w, .077 * d, .08 * d], [y(.18), (f ? .113 : .137) * w, (f ? .09 : .092) * d, .086 * d], [y(.265), (f ? .139 : .172) * w, (f ? .122 : .116) * d, .1 * d], [y(.33), (f ? .143 : .182) * w, (f ? .1 : .108) * d, .102 * d, -.004], [y(.385), (f ? .125 : .158) * w, .074 * d, .088 * d, -.008], [y(.42), (f ? .07 : .09) * w, .054, .066, -.006], [y(.445), .047 * (w * .4 + .6), .046, .05, 0], [y(.52), .044 * (w * .4 + .6), .044, .046, .01]], .84);
  const sx = (f ? .152 : .19) * w, sy = y(.355), hy = y(.445) + .158, hz = .018;
  return { T, H, w, y, sx, sy, hy, hz, neck: [0, y(.44), 0], S: s => [s * sx, sy, -.008] };
}
export const limbW = (a, c) => t => smooth(a, c, t);
export const ROUND = (A, B, C) => curve([A, add(A, sub(B, A), .5), B, add(B, sub(C, B), .5), C]);
export function legs(b, P, F, look) {
  b.both(s => {
    const st = P.stance[s > 0 ? 1 : 0], k = F.H / .56, hip = [s * .066 * F.w, F.H, 0], an = [s * st[0], .085, st[1]], mid = add(hip, sub(an, hip), .47), kn = add(mid, [s * .012, 0, .034]), C = ROUND(hip, kn, an), q = P.leg, o = { a: LEG, ph: s > 0 ? 0 : PI, piv: hip, joint: [kn[0], kn[1], kn[2] - .03], w: limbW(.42, .58), seg: 10, amp: P.stride || 1 };
    const r = t => q * (t < .5 ? lerp(.083, .054, smooth(0, .5, t)) : lerp(.054, .033, smooth(.62, 1, t)) + .011 * Math.sin(PI * cl((t - .5) * 2.4)));
    sweep(b, C, r, look.leg, { ...o, n: 14 }); look.more?.(s, C, r, o);
    // foot: heel to toe, turned a little outwards
    const yaw = s * st[2], cs = Math.cos(yaw), sn = Math.sin(yaw), g = look.foot || 1, L = loft([[0, .044, .135, .05], [.022, .05, .142, .054], [.05, .045, .105, .05], [.082, .038, .05, .045], [.12, .037, .04, .042]], .8), cap = look.shoe;
    b.surf(12, 7, (u, v) => { const p = v < .08 ? L.at(u * TAU, .0) : L.at(u * TAU, lerp(0, .12, (v - .08) / .92)), m = v < .01 ? 0 : 1, x = p[0] * g * m, z = p[2] * g * m; return [an[0] + x * cs + z * sn, p[1] * (.9 + .1 * g), an[2] + z * cs - x * sn]; }, (u, v) => v < .3 ? dark(cap, .35) : cap, { ...o, w: () => 1 });
  });
}
// one arm; look(C, r, o) dresses it. Returns the grip
export function arm(b, P, F, s, [E, W], skin, look) {
  const S = F.S(s), C = ROUND(S, E, W), q = P.arm, o = { a: ARM, ph: s > 0 ? PI : 0, piv: S, joint: E, w: limbW(.42, .58), seg: 9, amp: P.armAmp?.[s > 0 ? 1 : 0] ?? .8 };
  const r = t => q * (t < .5 ? .05 + .012 * Math.sin(PI * cl(t * 2.1)) - .012 * smooth(.3, .5, t) : .038 + .012 * Math.sin(PI * cl((t - .46) * 2.1)) - .01 * smooth(.7, 1, t));
  sweep(b, C, r, skin, { ...o, n: 14 });
  const d = unit(sub(W, E)), h = add(W, d, .03), g = look.glove ?? (typeof skin === 'function' ? skin(1) : skin), k = Math.sqrt(q);
  b.ball(h, [.036 * k, .04 * k, .043 * k], g, { ...o, w: 1, seg: 9 }); b.ball(add(h, [-s * .026 * k, .012, .026 * k]), [.017 * k, .024 * k, .02 * k], g, { ...o, w: 1, seg: 6, ink: .3 });
  look.more?.(C, r, o, h); return { grip: h, E, S, o };
}
// like b.group, but the joints given in o stay where they are
export function put(b, f, xf, o) { const n = b.v.length, m = b.b.length; b.group(f, xf); for (let i = n; i < b.v.length; i++) b.v[i] = o.piv[i % 3]; for (let i = m; i < b.b.length; i += 4) for (let k = 0; k < 3; k++) b.b[i + k] = (o.joint || [0, 0, 0])[k]; }
export const nod = F => { const a = -.13, [, y] = F.neck; return { r: [a, 0, 0], at: [0, y - y * Math.cos(a), -y * Math.sin(a)] }; }; // the face looks up a little, towards the camera
export const shoulderCap = (b, F, s, r, color, o) => b.ball(add(F.S(s), [s * .006, -.004, 0]), r, color, { ...o, w: 0, seg: 10 });
export const cuff = (b, C, r, o, t0, t1, g, color, rim, e = .25) => sweep(b, C, (t, v) => r(t) + g * (1 + (v < .02 || v > .98 ? -1 : 0)), t => { const v = (t - t0) / (t1 - t0); return rim !== undefined && (v < e || v > 1 - e) ? rim : typeof color === 'function' ? color(v) : color; }, { ...o, t0, t1, n: 9 });

export function hold(b, F, A, kind, r, c = {}, o = {}) {
  const n = b.a.length, m = b.b.length; b._mark = n; const long = { spear: 1, trident: 1, polearm: 1, quarterstaff: 1 }[kind];
  if (o.make) b.group(o.make, { at: A.grip, r }); else { heldWeapon(b, kind, A.grip, { piv: A.S, r, ph: A.o.ph }, c); if (long) b.group(B => { const q = kind === 'quarterstaff' ? .035 : .024; B.cyl([0, -.82, 0], q, q, .3, c.wood || 0x8a5530); }, { at: A.grip, r }); }
  for (let i = n; i < b.a.length; i += 3) { b.a[i] = WEAPON; b.a[i + 1] = A.o.ph; b.a[i + 2] = A.o.amp; for (let k = 0; k < 3; k++) b.v[i + k] = A.S[k]; }
  for (let i = m; i < b.b.length; i += 4) { b.b[i] = A.E[0]; b.b[i + 1] = A.E[1]; b.b[i + 2] = A.E[2]; b.b[i + 3] = 1; }
}
// how the right arm carries each kind of weapon: elbow and wrist from the shoulder, turn of the weapon, then the swing (see uSwing)
export const CARRY = {
  shoulder: { E: [-.05, -.17, .05], W: [.03, -.05, .17], r: [-.86, 0, .16], swing: [-.25, .5, 1.9, -.5] },
  tall: { E: [-.07, -.175, .0], W: [-.10, -.10, .155], r: [.04, 0, .05], swing: [.25, -.7, 1.2, -.35] },
  ready: { E: [-.075, -.18, -.05], W: [-.115, -.245, .115], r: [.95, 0, .32], swing: [-1.9, -.6, .95, -.4] },
  bow: { E: [-.085, -.18, .0], W: [-.12, -.24, .14], r: [.1, 0, .1], swing: [0, -1.1, 0, -.3] },
  empty: { E: [-.07, -.19, -.03], W: [-.085, -.34, .05], r: [0, 0, 0], swing: [.5, -1.5, -.2, -.45] },
};
export const carryOf = k => !k ? 'empty' : /greatsword|battleaxe/.test(k) ? 'shoulder' : /spear|staff|trident|polearm/.test(k) ? 'tall' : /bow/.test(k) ? 'bow' : 'ready';

// ---------------------------------------------------------------- head
export function head(b, P, F, f) {
  const r = P.head || .132, y = v => F.hy + v * r, N = { a: HEAD, piv: F.neck }, j = P.female ? .88 : f.jaw || 1, z = F.hz, sk = f.skin;
  const L = loft([[y(-1.12), .03 * r, .03 * r, .03 * r, z + .42 * r], [y(-1.06), .26 * r * j, .26 * r, .2 * r, z + .38 * r], [y(-.86), .5 * r * j, .5 * r, .5 * r, z + .27 * r], [y(-.5), .74 * r * (j * .5 + .5), .74 * r, .72 * r, z + .12 * r], [y(-.05), .87 * r, .88 * r, .9 * r, z], [y(.35), .9 * r, .9 * r, .97 * r, z - .03 * r], [y(.72), .72 * r, .72 * r, .8 * r, z - .06 * r], [y(.95), .38 * r, .38 * r, .44 * r, z - .06 * r], [y(1.03), .02 * r, .02 * r, .02 * r, z - .06 * r]], .92);
  const X = v => v * r, q = (x, v) => [X(x), y(v)];
  shell(b, L, L.y0, L.y1, 0, sk, { ...N, n: 14, seg: 18, up: .34 });
  const shadow = mix(sk, 0x7a2c3c, .42), eye = f.eye ?? 0x3a5a8c, line = 0x2a1620, brow = f.brow ?? (f.hair !== undefined ? dark(f.hair, .45) : line), a = f.mean ? .1 : -.02;
  b.both(s => {
    const E = pts => pts.map(([x, v]) => q(s * x, v));
    decal(b, L, E([[.13, .02], [.6, .1], [.58, -.2], [.3, -.28], [.15, -.2]]), shadow, { ...N, lift: .002 }); // socket
    decal(b, L, E([[.17, -.09], [.3, .01], [.52, .02], [.58, -.04], [.46, -.16], [.26, -.16]]), 0xfff6ea, { ...N, glow: .3, lift: .004 });
    decal(b, L, E([[.28, .03], [.44, .04], [.45, -.09], [.39, -.16], [.31, -.15], [.27, -.07]]), f.eyeGlow ? eye : dark(eye, .5), { ...N, glow: f.eyeGlow ? 1 : .1, lift: .0055 });
    decal(b, L, E([[.13, -.06], [.3, .09], [.54, .1], [.68, .04 + (P.female ? .06 : 0)], [.53, .03], [.3, .015]]), line, { ...N, lift: .0065 }); // lid
    decal(b, L, E([[.1, .15 - a], [.13, .28 - a], [.45, .36 + a * .4], [.74, .24 + a], [.46, .25 + a * .4]].map(([x, v]) => [x, P.female ? v + .02 : v])), brow, { ...N, lift: .007 });
    if (!f.noEars) { const e = f.ears === 'point'; lock(b, [L.at(s * 1.55, y(-.16), -.004), add(L.at(s * 1.6, y(.02), 0), [s * .012, 0, -.01]), add(L.at(s * 1.75, y(.14), 0), [s * (e ? .075 : .016), e ? .03 : .008, -.02 - (e ? .03 : 0)])], r * .2, sk, { ...N, ref: [s, 0, .2], ink: .5, blunt: !e }); }
  });
  // nose: a ridge with a lit and a shaded side
  const nb = L.front(0, y(.06), .002), nt = add(L.front(0, y(-.3), 0), [0, 0, r * .26]), nd = L.front(0, y(-.4), 0); b.both(s => { const nl = L.front(s * X(.17), y(-.36), .0), n = unit([s * .8, .25, .6]), t = s > 0 ? [nb, nt, nl] : [nb, nl, nt], u = s > 0 ? [nl, nt, nd] : [nl, nd, nt]; b.tri(t, [n, n, n], sk, { ...N, ink: 0 }); b.tri(u, [[0, -.6, .6], [0, -.6, .6], [0, -.6, .6]], shadow, { ...N, ink: 0 }); });
  if (!f.beard) { const m = P.female ? .17 : .22, d = f.mean ? -.03 : .02; decal(b, L, [q(-m, -.62 + d), q(0, -.6), q(m, -.62 + d), q(m * .5, P.female ? -.71 : -.68), q(-m * .5, P.female ? -.71 : -.68)], P.female ? 0xb04050 : dark(shadow, .35), { ...N, lift: .003 }); }
  if (f.tusks) b.both(s => b.cone(L.front(s * X(.24), y(-.68), .0), r * .07, r * .3, 0xefe3c4, { ...N, ink: .4 }));
  return { L, r, y, z, N, X, q, sk, helm: P.helm };
}
// hair close to the skull, from a hairline e(angle) in head units up to the crown
export const cap = (b, h, e, g, color, o = {}) => b.surf(20, 8, (u, v) => { const a = u * TAU, y = lerp(e(a), 1.03, Math.sin(v * PI / 2)), p = h.L.at(a, h.y(y), g * h.r * (.55 + .45 * Math.min(1, v * 4)) * Math.sqrt(1 - v ** 5)); return [p[0], p[1] + g * h.r * .9 * v, p[2]]; }, color, { ...h.N, ...o });
export const hairline = (front, side, back) => a => { const c = Math.cos(a); return c > .45 ? lerp(side, front, smooth(.45, .8, c)) : lerp(back, side, smooth(-.5, .45, c)); };
export const onHead = (h, a, v, g = 0) => h.L.at(a, h.y(v), g * h.r);

// ---------------------------------------------------------------- cloth
export function cloak(b, F, c, inner, o = {}) {
  const top = F.y(.40), bot = o.len ?? .05, W = F.sx, N = { a: TAIL, amp: .32, piv: [0, top, -.04], open: true }, f = g => (u, v) => { const t = (u - .5) * 2, fold = Math.cos(t * PI * 3.5) * .022 * v ** .7, half = lerp(W * .98, W * 1.05 + .12, v ** .8), a = t * lerp(1.5, 1.15, v), y = lerp(top + .02 * (1 - t * t), bot + .03 * Math.abs(t), v); return [Math.sin(a) / Math.sin(1.5) * half * (1 + g * .4), y, -(.05 + .055 * smooth(0, .14, v) + .07 * v + .07 * v * v) * (.45 + .55 * Math.cos(a)) - .045 - fold - g]; };
  b.surf(20, 9, f(.008), (u, v) => o.trim !== undefined && v > .93 ? o.trim : c, N); b.surf(20, 9, f(-.002), inner, { ...N, flip: true });
}
// skirt or robe hanging from the waist; folds deepen towards the hem
export function drape(b, F, y0, y1, r0, r1, color, o = {}) {
  const n = o.folds ?? 9, dz = o.dz ?? .82; b.surf(o.seg || 36, o.n || 8, (u, v) => { const a = u * TAU, k = v, f = 1 + (o.deep ?? .07) * (1 - k) * Math.cos(a * n + (o.ph || 0)), R = lerp(r1, r0, k ** (o.pow ?? .8)) * f; return [Math.sin(a) * R, lerp(y1 + (o.ragged ? .03 * Math.cos(a * n * 2) : 0), y0, k), Math.cos(a) * R * dz + (o.z || 0)]; }, color, { a: CLOTH, piv: [0, F.H, 0], ...o });
  if (o.lining !== undefined) b.surf(o.seg || 36, 2, (u, v) => { const a = u * TAU, R = lerp(r1, r0, (v * .4) ** .8) * .95; return [Math.sin(a) * R, lerp(y1 + .004, y0, v * .4), Math.cos(a) * R * dz + (o.z || 0)]; }, o.lining, { a: CLOTH, piv: [0, F.H, 0], flip: true, ink: 0 });
}
export const fluff = (b, pts, r, color, o = {}) => pts.forEach((p, i) => b.ball(p, [r * (1 + .18 * (i % 2)), r * .85, r], i % 3 ? color : light(color, .18), { seg: 7, ink: .75, ...o }));
export const belt = (b, F, y0, y1, g, color, rim) => shell(b, F.T, F.y(y0), F.y(y1), (a, v) => g * (v < .02 || v > .98 ? 0 : 1), (u, v) => rim !== undefined && (v < .22 || v > .78) ? rim : color, { n: 7, ink: .6 });

// ---------------------------------------------------------------- costumes
export const isMail = s => /plate|mail|splint|bronze|mithril/.test(s || ''), metal = s => /bronze/.test(s) ? 0xd09a50 : /crystal/.test(s) ? 0xc0f4ff : /mithril/.test(s) ? 0xe8f4ff : /ring|chain|orc/.test(s) ? 0x8a93a8 : STEEL;
export function shieldOn(b, F, A, s, o = {}) {
  const c = o.c ?? 0xb23a3a, c2 = o.c2 ?? 0xe9dcc0, R = o.R || .2, rim = o.rim ?? GOLD, N = { ...A.o, w: 1, amp: A.o.amp };
  put(b, B => { B.surf(24, 9, (u, v) => { const a = u * TAU, k = 1 - v, q = R * k; return [Math.sin(a) * q, -Math.cos(a) * q, .055 * (1 - k * k) + (k > .999 ? -.012 : 0)]; }, (u, v) => v < .16 ? rim : o.plain ? c : (Math.floor(u * 4) & 1) ? c : c2, N); B.ball([0, 0, .05], [.05, .05, .032], rim, N); B.surf(24, 1, (u, v) => { const a = u * TAU; return [Math.sin(a) * R * v, -Math.cos(a) * R * v, -.012]; }, 0x5a3826, N); }, { at: add(A.grip, [s * .01, .025, .05]), r: [-.08, s * .5, 0] }, A.o);
}

// ---------------------------------------------------------------- pieces of costume
export const pauldron = (b, c, s, o, st, rim = GOLD, k = 1) => { for (let i = 1; i >= 0; i--) put(b, B => B.surf(12, 6, (u, v) => { const a = u * TAU, t = v * PI * .5, q = (.078 - i * .004) * k; return [Math.sin(a) * Math.cos(t) * q, Math.sin(t) * q * .82, Math.cos(a) * Math.cos(t) * q * 1.06]; }, (u, v) => v < .2 ? rim : st, { ...o, w: 0 }), { at: add(c, [s * .014 * i, -.026 * i, 0]), r: [0, 0, -s * (.5 + .22 * i)] }, o); };
export const helmet = (b, h, e, st, rim, g = .2) => { cap(b, h, e, g, st, { ink: 1 }); b.surf(22, 3, (u, v) => { const a = u * TAU, p = h.L.at(a, h.y(e(a) + .2 * v), h.r * (g + .04 + .03 * Math.sin(PI * v))); return [p[0], p[1] + h.r * .03, p[2]]; }, rim, { ...h.N, ink: .5 }); };
export const armour = (b, F, name, rim = LEATHER, g = .012) => { const c = metal(name); shell(b, F.T, F.y(.0), F.y(.39), (a, v) => v < .02 || v > .98 ? .001 : g, (u, v) => v < .07 || v > .93 ? rim : !/ring|chain|scale|mithril|orc/.test(name) ? c : (Math.floor(u * 44) + Math.floor(v * 22)) % 2 ? c : dark(c, .22), { n: 22, seg: 44 }); };
export const muscles = (b, P, F, mus) => { const T = F.T, y = F.y, S = (p, w = .0055) => b.both(s => stroke(b, T, p.map(([x, v]) => [s * x * F.w, y(v)]), w, mus)); stroke(b, T, [[0, y(.34)], [0, y(.28)], [0, y(.23)]], .005, mus); if (!P.female) S([[.006, .232], [.05, .218], [.1, .235], [.135, .28]], .007); stroke(b, T, [[0, y(.2)], [0, y(.12)], [0, y(.06)]], .0045, mus); S([[.01, .178], [.03, .174], [.052, .18]]); S([[.01, .133], [.03, .129], [.05, .135]]); S([[.055, .2], [.064, .13], [.05, .065]], .004); S([[.02, .385], [.06, .392], [.11, .4]], .005); };
// strap from the left shoulder to the right hip, front and back
export const strap = (b, F, g, color, w = .02) => { const T = F.T; const st = curve([[.13 * F.w, F.y(.385), 0], [.05 * F.w, F.y(.3), 0], [-.05 * F.w, F.y(.2), 0], [-.11 * F.w, F.y(.1), 0]]); for (const back of [0, 1]) sweep(b, t => { const p = st(t), q = T.front(p[0], p[1], g); return back ? [q[0], q[1], -q[2] - .005] : q; }, () => [w, .007], color, { n: 10, seg: 6, ref: [0, 0, back ? -1 : 1], ink: .5 }); };
export const fullBeard = (b, h, c, k = 1) => { const r = h.r; b.surf(14, 6, (u, v) => { const a = lerp(-1.5, 1.5, u), t = Math.abs(a) / 1.5, y = lerp(-1.18 + .25 * t, lerp(-.66, -.1, smooth(.25, 1, t)), v), p = h.L.at(a, h.y(Math.max(-1.05, y)), r * .1 * Math.sin(PI * cl(v * .8 + .1)) + .002); return [p[0], h.y(y), p[2]]; }, c, { ...h.N, open: true, ink: .6 });
    for (let i = -2; i <= 2; i++) { const p = onHead(h, i * .36, -.85, .06); lock(b, [p, add(p, [0, -r * .3, r * .08]), add(p, [-i * r * .07, -r * (.72 - Math.abs(i) * .12) * k, r * .02])], r * .23, i % 2 ? c : light(c, .15), { ...h.N, ref: [i * .3, 0, 1], ink: .5 }); } b.both(s => lock(b, [onHead(h, s * .03, -.43, .1), onHead(h, s * .3, -.5, .12), onHead(h, s * .52, -.78, .1)], r * .13, light(c, .1), { ...h.N, ref: [s * .3, 0, 1], ink: .3 })); };
export function bell(b, F, A, s, robe, deep, rim = GOLD, k = 1, top = robe) { const W = sub(A.grip, unit(sub(A.grip, A.E)).map(x => x * .03)), C = ROUND(A.S, A.E, W), dn = [0, -1, 0]; shoulderCap(b, F, s, .06, top, A.o);
    const rr = t => t < .5 ? .07 : lerp(.07, .1 * k, smooth(.5, .95, t)); sweep(b, t => add(C(t), dn, .035 * smooth(.5, .95, t)), t => [rr(t) * 1.05, rr(t) * .8], t => t > .87 ? rim : robe, { ...A.o, t0: .02, t1: .94, n: 16, seg: 12, ref: [1, 0, 0] });
    sweep(b, t => add(C(t), dn, .035 * smooth(.5, .95, t)), t => [rr(t), rr(t) * .75], deep, { ...A.o, t0: .7, t1: .935, n: 4, seg: 12, ref: [1, 0, 0], flip: true, ink: 0 }); }
export const mantle = (b, F, color, rim = GOLD, y0 = .27, g = 0) => b.surf(28, 5, (u, v) => { const a = u * TAU, y = lerp(F.y(y0), F.y(.435), v), w = lerp(F.sx + .075 + g, .06, v ** 1.25), d = lerp(.135 + g, .058, v ** 1.2); return [Math.sin(a) * w, y + .014 * Math.cos(a * 8) * (1 - v), Math.cos(a) * d - .005]; }, (u, v) => v < .2 ? rim : color, { ink: 1 });
// long hair: n strands down the back, and one beside each cheek; L in head units
export const hairBack = (b, h, hair, L = 1.9, o = {}) => { const r = h.r, n = o.n || 9; for (let i = 0; i < n; i++) { const a = PI + (i - (n - 1) / 2) * (o.gap || .36), p = onHead(h, a, o.v || 0, .06), d = [Math.sin(a), 0, Math.cos(a)]; lock(b, [p, add(add(p, d, r * .22), [0, -r * .5, 0]), add(add(p, d, r * .3), [0, -r * L * .6, 0]), add(add(p, d, r * .26), [0, -r * (L + (i % 2) * .25), 0])], r * (o.w || .34), i % 2 ? hair : dark(hair, .1), { ...h.N, ref: unit(d), ink: .55, n: 7 }); } };
export const hairSides = (b, h, hair, L = 1.05, w = .22) => { const r = h.r; b.both(s => lock(b, [onHead(h, s * .75, .5, .06), onHead(h, s * 1.1, 0, .12), onHead(h, s * 1.12, L * -.6 / 1.05, .16), onHead(h, s * 1.0, -L, .3)], r * w, hair, { ...h.N, ref: [s, 0, .5], ink: .5 })); };
// pointed hat with a bent tip and a drooping brim
export function pointedHat(b, h, F, hat, deep, band = 0xb0395a) { const r = h.r; const hy = .5, tilt = -.3; put(b, B => {
    B.surf(28, 6, (u, v) => { const a = u * TAU, q = lerp(1.0, 1.82, v) * r, w = .055 * r * Math.sin(a * 2 + .6) * v; return [Math.sin(a) * q, -.2 * r * v * v + w * 2 - .03 * r, Math.cos(a) * q * .96]; }, (u, v) => v > .88 ? GOLD : hat, { ...h.N, flip: true }); B.surf(28, 4, (u, v) => { const a = u * TAU, q = lerp(.9, 1.81, v) * r, w = .055 * r * Math.sin(a * 2 + .6) * v; return [Math.sin(a) * q, -.2 * r * v * v + w * 2 - lerp(.07, .031, v) * r, Math.cos(a) * q * .96]; }, deep, h.N);
    const C = curve([[0, -.06 * r, 0], [0, .55 * r, -.05 * r], [.05 * r, 1.2 * r, -.22 * r], [.12 * r, 1.75 * r, -.62 * r], [.22 * r, 1.95 * r, -1.25 * r]]); sweep(B, C, t => r * (1.17 * (1 - t) ** .85 + .03) * (1 + .05 * Math.sin(t * 24)), t => t < .17 ? (t > .035 && t < .14 ? band : GOLD) : hat, { ...h.N, n: 18, seg: 14, ref: [0, 0, 1] });
    const st = (x, y, s) => { const P5 = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, q = (i % 2 ? .42 : 1) * s; P5.push([x + Math.sin(a) * q, y + Math.cos(a) * q]); } const zc = .99 - y * .62, c0 = [x * r, y * r, zc * r]; for (let i = 0; i < 10; i++) { const p = P5[i], q = P5[(i + 1) % 10], f = p => [p[0] * r, p[1] * r, (.99 - p[1] * .62 - p[0] * p[0] * .6) * r + .004]; B.tri([c0.map((v, k) => k === 2 ? v + .004 : v), f(q), f(p)], [[0, .4, 1], [0, .4, 1], [0, .4, 1]], GOLD, { ...h.N, glow: .25, ink: 0 }); } }; st(.02, .6, .2); st(-.34, .98, .1); st(.3, .95, .09);
  }, { at: [0, h.y(hy), F.hz - .02 * r], r: [tilt, 0, .05] }, h.N); }
// a painted patch anywhere around a body, centred on angle a and height y
export const paint = (b, L, a, y, pts, g, color, o = {}) => { const w = L.ring(y)[0] || .1, P = pts.map(([x, v]) => L.at(a + x / w, y + v, g)), n = [Math.sin(a), .1, Math.cos(a)]; for (let i = 1; i < P.length - 1; i++) b.tri([P[0], P[i], P[i + 1]], [n, n, n], color, { ...o, ink: 0 }); };
export const disc = (r, n = 8, k = 1) => Array.from({ length: n }, (_, i) => [Math.sin(-i / n * TAU) * r, Math.cos(i / n * TAU) * r * k]);
export const raised = (L, g) => ({ front: (x, y, l = 0) => L.front(x, y, g + l) });
// both arms: the right one carries the weapon, the left one a shield or rests as o.left says ([elbow, wrist] from the shoulder)
export function arms(b, P, F, skin, look, o = {}) { const K = o.carry || CARRY[carryOf(P.weapon)], q = (s, [E, W]) => arm(b, P, F, s, [add(F.S(s), E), add(F.S(s), W)], skin, look); return { K, R: q(-1, [K.E, K.W]), L: q(1, P.shield ? [[.06, -.18, .02], [.02, -.17, .17]] : o.left || [[.07, -.19, -.02], [.075, -.33, .07]]) }; }
// open coat or cloth wrapped round the torso: a from o.a0(v) to o.a1(v), y from y0 to y1(a)
export function wrap(b, F, y0, y1, g, color, o = {}) {
  const T = F.T, A0 = o.a0 || (() => 0), A1 = o.a1 || (v => TAU - A0(v)), top = typeof y1 === 'function' ? y1 : () => y1, f = q => (u, v) => { const a = lerp(A0(v), A1(v), u); return T.at(a, lerp(y0, top(a), v), q * (v > .98 ? .5 : 1)); };
  b.surf(o.seg || 26, o.n || 10, f(g), color, { open: true, ink: .8, ...o }); if (o.lining !== undefined) b.surf(o.seg || 26, 5, f(g - .006), o.lining, { open: true, flip: true, ink: 0 });
  if (o.edge !== undefined) for (const e of [0, 1]) sweep(b, t => f(g + .002)(e, t), () => [.012, .006], o.edge, { n: 10, seg: 6, ink: .5 });
}
// hanging strip of cloth in front of (or behind) a skirt: from y0 down to y1, z0 to z1
export const panel = (b, F, x, w, y0, y1, z0, z1, color, o = {}) => { const k = o.back ? -1 : 1, f = (u, v) => [x + (u - .5) * w * lerp(1, o.flare || 1.1, v), lerp(y0, y1, v) - (o.point && v > .9 ? o.point * (1 - Math.abs(u - .5) * 2) : 0), k * lerp(z0, z1, v ** .85)]; b.surf(4, 6, f, color, { a: CLOTH, piv: [0, F.H, 0], open: true, flip: k > 0, ink: .6, ...o }); };
// long robe with a front panel, as worn by healers and priests; returns z of its front at a height
export function gown(b, P, F, g, c, o) {
  const deep = o.deep, r0 = .128, r1 = o.r1 || .215, hem = .014, y0 = F.y(.11); legs(b, P, F, { leg: () => deep, shoe: o.shoe }); shell(b, F.T, F.T.y0, F.T.y1, .004, (u, v) => v > .9 ? g.skin : c, { n: 16 });
  drape(b, F, y0, hem, r0, r1, (u, v) => v < .07 ? o.trim : v < .1 && o.trim2 !== undefined ? o.trim2 : c, { folds: 8, deep: .09, pow: .95, n: 15, seg: 56, dz: .88, lining: deep });
  return y => { const k = (y - hem) / (y0 - hem); return lerp(r1, r0, k ** .95) * .88 * (1 + .09 * (1 - k)) + .006; };
}
// hair falling over the forehead from a parting
export const bangs = (b, h, c, o = {}) => { const n = o.n || 6, part = o.part ?? .25, k = o.flat || h.helm ? .35 : 1, r = h.r; for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1, a = x * (o.wide || 1.1), e = (o.to ?? .3) - (o.drop ?? .25) * x * x + (i % 2) * .05; lock(b, [onHead(h, part * .6, .96, .02 * k), onHead(h, lerp(part * .6, a, .55), .8, .2 * k), onHead(h, a, .5, .2 * (k + 1) / 2), onHead(h, a * 1.06 + (o.sweep || 0), e, .1)], r * (o.w || .26) * (k + 2) / 3, i % 2 ? c : light(c, .14), { ...h.N, ref: unit([Math.sin(a), .5, Math.cos(a)]), ink: .5, n: 7 }); } };
// short hair: combed back over the crown and cropped at the neck
export const shortHair = (b, h, c, o = {}) => { const r = h.r, z = h.z; cap(b, h, hairline(.55, -.1, -.75), .1, c); b.both(s => lock(b, [onHead(h, s * 1.15, .45, .06), onHead(h, s * 1.3, .05, .1), onHead(h, s * 1.25, -.35, .03)], r * .17, c, { ...h.N, ref: [s, 0, .3], ink: .4 }));
  if (o.top !== 0 && !h.helm) for (let i = 0; i < 6; i++) { const x = (i - 2.5) / 2.5, k = o.top || 1; lock(b, [onHead(h, x * .75, .55, .06), [x * r * .62, h.y(.95 + .16 * k), z + r * .5], [x * r * .68, h.y(1.02 + .1 * k - (i % 2) * .06), z - r * .25], [x * r * .66, h.y(.62), z - r * .9]], r * .28, i % 2 ? c : light(c, .15), { ...h.N, ref: [x * .3, .9, .3], ink: .5, n: 7 }); }
  for (let i = 0; i < 9; i++) { const a = PI + (i - 4) * .37, e = -.78 + (i % 2) * .1; lock(b, [onHead(h, a, .5, .05), onHead(h, a, .05, .13), onHead(h, a, -.4, .1), onHead(h, a * 1, e, .03)], r * .27, i % 2 ? c : light(c, .1), { ...h.N, ref: [Math.sin(a), .2, Math.cos(a)], ink: .5, n: 7 }); } };
export const stubble = (b, h, c) => b.surf(14, 4, (u, v) => { const a = lerp(-1.45, 1.45, u), t = Math.abs(a) / 1.45, y = lerp(-1.03, lerp(-.72, -.2, smooth(.25, 1, t)), v); return h.L.at(a, h.y(y), .0015); }, c, { ...h.N, open: true, ink: 0 });
// brimmed hat; prof = crown as [radius, height] in head units, curl lifts the sides of the brim
export const brimHat = (b, h, F, c, o) => { const r = h.r, R = o.brim || 1.75, curl = o.curl || 0, prof = curve(o.prof.map(p => [...p, 0])), y = (a, v) => (curl * Math.sin(a) ** 2 - (o.droop || .12) * Math.max(0, Math.cos(a)) - (o.fall || 0)) * v * v * r; put(b, B => {
  for (const q of [0, 1]) B.surf(28, 4, (u, v) => { const a = u * TAU, w = lerp(.95, R, v) * r; return [Math.sin(a) * w, y(a, v) - q * .05 * r, Math.cos(a) * w * 1.04]; }, q ? dark(c, .3) : (u, v) => o.weave && Math.floor(v * 4) % 2 ? dark(c, .1) : c, { ...h.N, flip: !q });
  B.surf(22, 12, (u, v) => { const a = u * TAU, p = prof(v), f = Math.max(0, Math.cos(a)), k = 1 - (o.pinch || 0) * Math.abs(Math.sin(a * 2)) * f * v; return [Math.sin(a) * p[0] * r * k, p[1] * r - (o.dent || 0) * r * smooth(.6, 1, v) * (1 - Math.abs(Math.sin(a))), Math.cos(a) * p[0] * r * 1.1]; }, (u, v) => v < (o.bandTo || .3) ? o.band : o.weave && Math.floor(v * 12) % 2 ? dark(c, .1) : c, h.N); }, { at: [0, h.y(o.y ?? .46), F.hz - .02 * r], r: [o.tilt ?? -.16, 0, o.roll || 0] }, h.N); };
// hood with an open face and a tip at the back
export function hood(b, h, F, c, inner, rim, o = {}) {
  const r = h.r, z = F.hz, y = v => h.y(v), H = loft([[y(-1.75), 1.12 * r, .78 * r, 1.0 * r, z], [y(-1.1), 1.04 * r, .9 * r, 1.0 * r, z], [y(-.3), 1.14 * r, 1.06 * r, 1.14 * r, z], [y(.45), 1.14 * r, 1.14 * r, 1.22 * r, z - .03 * r], [y(.95), .84 * r, .9 * r, 1.0 * r, z - .08 * r], [y(1.28), .34 * r, .4 * r, .55 * r, z - .2 * r], [y(1.36), .01 * r, .01 * r, .01 * r, z - .3 * r]], .95);
  const op = v => .98 * Math.sqrt(cl((.74 - v) / .7)) * lerp(.3, 1, smooth(-1.75, -.8, v)), at = (u, v, g) => { const q = v < .625 ? lerp(.74, -1.75, (1 - v / .625) ** 1.8) : lerp(.74, 1.36, (v - .625) / .375), e = op(q), a = lerp(e, TAU - e, u), p = H.at(a, y(q), g), t = smooth(.2, 1, q) * Math.max(0, -Math.cos(a)) * (o.tip ?? .35) * r; return [p[0], p[1] - t * .1, p[2] - t]; };
  b.surf(26, 16, (u, v) => at(u, v, 0), c, { ...h.N, open: true }); b.surf(26, 16, (u, v) => at(u, v, -.07 * r), inner, { ...h.N, open: true, flip: true, ink: 0 });
  const E = t => { const k = Math.abs(t * 2 - 1), v = lerp(.74, -1.7, k ** 1.4), e = op(v) * (t < .5 ? -1 : 1); return H.at(e, y(v), .0); }; sweep(b, E, () => [.085 * r, .07 * r], rim, { ...h.N, n: 26, seg: 6, ink: .5 });
}
