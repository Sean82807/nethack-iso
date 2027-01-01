// People: jointed bodies built from smooth surfaces, one costume per role. Same space as build.js: feet on y=0, facing +Z, the right hand at -X.
import { Build, mix, dark, light, LEG, ARM, TAIL, HEAD, WEAPON, CLOTH } from './build.js';
import { heldWeapon } from './monsters.js';

const PI = Math.PI, TAU = 2 * PI, INK = 0x1a1226, GOLD = 0xf2c14e, STEEL = 0xc4cfe2, SKIN = 0xeab48c, FUR = 0x8a5f3e, LEATHER = 0x6a3f28;
const lerp = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, sp = (x, e) => Math.sign(x) * Math.abs(x) ** e;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), len = a => Math.hypot(...a) || 1, unit = a => a.map(x => x / len(a)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------------------------------------------------------------- shapes
// a body given by level rings [y, half width, depth in front, depth behind, centre z], bottom to top; e < 1 makes it boxier
function loft(rings, e = .86) {
  const n = rings.length - 1, slope = (i, k) => { const a = rings[Math.max(0, i - 1)], b = rings[Math.min(n, i + 1)]; return ((b[k] || 0) - (a[k] || 0)) / (b[0] - a[0] || 1); };
  const ring = y => { let i = 0; while (i < n - 1 && y > rings[i + 1][0]) i++; const a = rings[i], b = rings[i + 1], h = b[0] - a[0], t = cl((y - a[0]) / h), q = t * t, c = q * t; return [1, 2, 3, 4].map(k => (2 * c - 3 * q + 1) * (a[k] || 0) + (c - 2 * q + t) * h * slope(i, k) + (3 * q - 2 * c) * (b[k] || 0) + (c - q) * h * slope(i + 1, k)); };
  return { y0: rings[0][0], y1: rings[n][0], ring, at(a, y, g = 0) { const [w, f, k, z] = ring(y), s = sp(Math.sin(a), e), c = sp(Math.cos(a), e); return [s * (w + g), y, z + c * ((Math.cos(a) > 0 ? f : k) + g)]; },
    front(x, y, g = 0) { const w = ring(y)[0] + g, s = cl(x / w, -.98, .98); return this.at(Math.asin(sp(s, 1 / e)), y, g); } };
}
const shell = (b, L, y0, y1, g, color, o = {}) => b.surf(o.seg || 18, o.n || 10, (u, v) => { const y = lerp(y0, y1, v); return L.at(u * TAU, y, typeof g === 'function' ? g(u * TAU, v) : g); }, color, o);
// a smooth curve through points, t in 0..1
function curve(P) { const n = P.length - 1; return t => { const x = cl(t) * n, i = Math.min(n - 1, x | 0), f = x - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)]; return [0, 1, 2].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); }; }
// a tube along a curve; r(t) = radius or [across, along ref]; ref = the side its thin axis looks to
function sweep(b, C, r, color, o = {}) {
  const t0 = o.t0 ?? 0, t1 = o.t1 ?? 1, ref = o.ref || [0, 0, 1], F = new Map(), frame = t => { let f = F.get(t); if (!f) { const T = unit(sub(C(Math.min(1, t + .01)), C(Math.max(0, t - .01)))), X = unit(cross(ref, T)); F.set(t, f = [C(t), X, cross(T, X)]); } return f; };
  return b.surf(o.seg || 9, o.n || 8, (u, v) => { const t = lerp(t0, t1, v), [p, X, Y] = frame(t), a = u * TAU, R = r(t, v), A = Array.isArray(R) ? R[0] : R, B = Array.isArray(R) ? R[1] : R; return add(add(p, X, Math.cos(a) * A), Y, Math.sin(a) * B); }, typeof color === 'function' ? (u, v) => color(lerp(t0, t1, v), u) : color, { ...o, w: o.w && ((u, v) => o.w(lerp(t0, t1, v))) });
}
// a pointed strand of hair, fur or cloth
const lock = (b, P, w, color, o = {}) => sweep(b, curve(P), t => { const k = w * (o.blunt ? Math.min(1, (1.02 - t) * 5) : Math.sin(PI * (.26 + .74 * t)) ** .8 + .01); return [k, k * (o.thin ?? .5)]; }, color, { seg: 6, n: 6, ...o });
// flat painted polygon lying on a surface: no ink, so that small features stay clean
function decal(b, L, pts, color, o = {}) { const P = pts.map(([x, y]) => L.front(x, y, o.lift ?? .003)), n = P.map((p, i) => unit([p[0] * .5, .05, .1])); let area = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }); if (area < 0) P.reverse(); for (let i = 1; i < P.length - 1; i++) b.tri([P[0], P[i], P[i + 1]], [n[0], n[i], n[i + 1]], color, { ...o, ink: 0 }); }
const stroke = (b, L, pts, w, color, o = {}) => { const C = curve(pts.map(([x, y]) => [x, y, 0])); sweep(b, t => { const p = C(t); return L.front(p[0], p[1], .001); }, t => w * Math.sin(PI * (.12 + .8 * t)), color, { seg: 4, n: 6, ink: 0, ...o }); };

// ---------------------------------------------------------------- body
// P: w = breadth, arm, leg = thickness, H = hip height, female, pose
function frameOf(P) {
  const H = P.H, w = P.w, f = P.female, d = P.depth || 1, k = P.torso || 1, y = v => H + v * k;
  const T = loft([[y(-.07), .085 * w, .07, .08], [y(-.02), (f ? .128 : .122) * w, .085 * d, .1 * d], [y(.03), (f ? .126 : .126) * w, .085 * d, .096 * d], [y(.10), (f ? .096 : .117) * w, .077 * d, .08 * d], [y(.18), (f ? .113 : .137) * w, (f ? .09 : .092) * d, .086 * d], [y(.265), (f ? .139 : .172) * w, (f ? .122 : .116) * d, .1 * d], [y(.33), (f ? .143 : .182) * w, (f ? .1 : .108) * d, .102 * d, -.004], [y(.385), (f ? .125 : .158) * w, .074 * d, .088 * d, -.008], [y(.42), (f ? .07 : .09) * w, .054, .066, -.006], [y(.445), .047 * (w * .4 + .6), .046, .05, 0], [y(.52), .044 * (w * .4 + .6), .044, .046, .01]], .84);
  const sx = (f ? .152 : .19) * w, sy = y(.355), hy = y(.445) + .158, hz = .018;
  return { T, H, w, y, sx, sy, hy, hz, neck: [0, y(.44), 0], S: s => [s * sx, sy, -.008] };
}
const limbW = (a, c) => t => smooth(a, c, t);
const ROUND = (A, B, C) => curve([A, add(A, sub(B, A), .5), B, add(B, sub(C, B), .5), C]);
function legs(b, P, F, look) {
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
function arm(b, P, F, s, [E, W], skin, look) {
  const S = F.S(s), C = ROUND(S, E, W), q = P.arm, o = { a: ARM, ph: s > 0 ? PI : 0, piv: S, joint: E, w: limbW(.42, .58), seg: 9, amp: P.armAmp?.[s > 0 ? 1 : 0] ?? .8 };
  const r = t => q * (t < .5 ? .05 + .012 * Math.sin(PI * cl(t * 2.1)) - .012 * smooth(.3, .5, t) : .038 + .012 * Math.sin(PI * cl((t - .46) * 2.1)) - .01 * smooth(.7, 1, t));
  sweep(b, C, r, skin, { ...o, n: 14 });
  const d = unit(sub(W, E)), h = add(W, d, .03), g = look.glove ?? (typeof skin === 'function' ? skin(1) : skin), k = Math.sqrt(q);
  b.ball(h, [.036 * k, .04 * k, .043 * k], g, { ...o, w: 1, seg: 9 }); b.ball(add(h, [-s * .026 * k, .012, .026 * k]), [.017 * k, .024 * k, .02 * k], g, { ...o, w: 1, seg: 6, ink: .3 });
  look.more?.(C, r, o, h); return { grip: h, E, S, o };
}
// like b.group, but the joints given in o stay where they are
function put(b, f, xf, o) { const n = b.v.length, m = b.b.length; b.group(f, xf); for (let i = n; i < b.v.length; i++) b.v[i] = o.piv[i % 3]; for (let i = m; i < b.b.length; i += 4) for (let k = 0; k < 3; k++) b.b[i + k] = (o.joint || [0, 0, 0])[k]; }
const nod = F => { const a = -.13, [, y] = F.neck; return { r: [a, 0, 0], at: [0, y - y * Math.cos(a), -y * Math.sin(a)] }; }; // the face looks up a little, towards the camera
const shoulderCap = (b, F, s, r, color, o) => b.ball(add(F.S(s), [s * .006, -.004, 0]), r, color, { ...o, w: 0, seg: 10 });
const cuff = (b, C, r, o, t0, t1, g, color, rim, e = .25) => sweep(b, C, (t, v) => r(t) + g * (1 + (v < .02 || v > .98 ? -1 : 0)), t => { const v = (t - t0) / (t1 - t0); return rim !== undefined && (v < e || v > 1 - e) ? rim : typeof color === 'function' ? color(v) : color; }, { ...o, t0, t1, n: 9 });

function hold(b, F, A, kind, r, c = {}, o = {}) {
  const n = b.a.length, m = b.b.length; b._mark = n; const long = { spear: 1, trident: 1, polearm: 1, quarterstaff: 1 }[kind];
  if (o.make) b.group(o.make, { at: A.grip, r }); else { heldWeapon(b, kind, A.grip, { piv: A.S, r, ph: A.o.ph }, c); if (long) b.group(B => { const q = kind === 'quarterstaff' ? .035 : .024; B.cyl([0, -.82, 0], q, q, .3, c.wood || 0x8a5530); }, { at: A.grip, r }); }
  for (let i = n; i < b.a.length; i += 3) { b.a[i] = WEAPON; b.a[i + 1] = A.o.ph; b.a[i + 2] = A.o.amp; for (let k = 0; k < 3; k++) b.v[i + k] = A.S[k]; }
  for (let i = m; i < b.b.length; i += 4) { b.b[i] = A.E[0]; b.b[i + 1] = A.E[1]; b.b[i + 2] = A.E[2]; b.b[i + 3] = 1; }
}
// how the right arm carries each kind of weapon: elbow and wrist from the shoulder, turn of the weapon, then the swing (see uSwing)
const CARRY = {
  shoulder: { E: [-.05, -.17, .05], W: [.03, -.05, .17], r: [-.86, 0, .16], swing: [-.25, .5, 1.9, -.5] },
  tall: { E: [-.07, -.175, .0], W: [-.10, -.10, .155], r: [.04, 0, .05], swing: [.25, -.7, 1.2, -.35] },
  ready: { E: [-.075, -.18, -.05], W: [-.115, -.245, .115], r: [.95, 0, .32], swing: [-1.9, -.6, .95, -.4] },
  bow: { E: [-.085, -.18, .0], W: [-.12, -.24, .14], r: [.1, 0, .1], swing: [0, -1.1, 0, -.3] },
  empty: { E: [-.07, -.19, -.03], W: [-.085, -.34, .05], r: [0, 0, 0], swing: [.5, -1.5, -.2, -.45] },
};
const carryOf = k => !k ? 'empty' : /greatsword|battleaxe/.test(k) ? 'shoulder' : /spear|staff|trident|polearm/.test(k) ? 'tall' : /bow/.test(k) ? 'bow' : 'ready';

// ---------------------------------------------------------------- head
function head(b, P, F, f) {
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
  return { L, r, y, N, X, q, sk };
}
// hair close to the skull, from a hairline e(angle) in head units up to the crown
const cap = (b, h, e, g, color, o = {}) => b.surf(20, 8, (u, v) => { const a = u * TAU, y = lerp(e(a), 1.03, Math.sin(v * PI / 2)), p = h.L.at(a, h.y(y), g * h.r * (.55 + .45 * Math.min(1, v * 4)) * Math.sqrt(1 - v ** 5)); return [p[0], p[1] + g * h.r * .9 * v, p[2]]; }, color, { ...h.N, ...o });
const hairline = (front, side, back) => a => { const c = Math.cos(a); return c > .45 ? lerp(side, front, smooth(.45, .8, c)) : lerp(back, side, smooth(-.5, .45, c)); };
const onHead = (h, a, v, g = 0) => h.L.at(a, h.y(v), g * h.r);

// ---------------------------------------------------------------- cloth
function cloak(b, F, c, inner, o = {}) {
  const top = F.y(.40), bot = o.len ?? .05, W = F.sx, N = { a: TAIL, amp: .32, piv: [0, top, -.04], open: true }, f = g => (u, v) => { const t = (u - .5) * 2, fold = Math.cos(t * PI * 3.5) * .022 * v ** .7, half = lerp(W * .98, W * 1.05 + .12, v ** .8), a = t * lerp(1.5, 1.15, v), y = lerp(top + .02 * (1 - t * t), bot + .03 * Math.abs(t), v); return [Math.sin(a) / Math.sin(1.5) * half * (1 + g * .4), y, -(.05 + .055 * smooth(0, .14, v) + .07 * v + .07 * v * v) * (.45 + .55 * Math.cos(a)) - .045 - fold - g]; };
  b.surf(20, 9, f(.008), (u, v) => o.trim !== undefined && v > .93 ? o.trim : c, N); b.surf(20, 9, f(-.002), inner, { ...N, flip: true });
}
// skirt or robe hanging from the waist; folds deepen towards the hem
function drape(b, F, y0, y1, r0, r1, color, o = {}) {
  const n = o.folds ?? 9, dz = o.dz ?? .82; b.surf(o.seg || 36, o.n || 8, (u, v) => { const a = u * TAU, k = v, f = 1 + (o.deep ?? .07) * (1 - k) * Math.cos(a * n + (o.ph || 0)), R = lerp(r1, r0, k ** (o.pow ?? .8)) * f; return [Math.sin(a) * R, lerp(y1 + (o.ragged ? .03 * Math.cos(a * n * 2) : 0), y0, k), Math.cos(a) * R * dz + (o.z || 0)]; }, color, { a: CLOTH, piv: [0, F.H, 0], ...o });
  if (o.lining !== undefined) b.surf(o.seg || 36, 2, (u, v) => { const a = u * TAU, R = lerp(r1, r0, (v * .4) ** .8) * .95; return [Math.sin(a) * R, lerp(y1 + .004, y0, v * .4), Math.cos(a) * R * dz + (o.z || 0)]; }, o.lining, { a: CLOTH, piv: [0, F.H, 0], flip: true, ink: 0 });
}
const fluff = (b, pts, r, color, o = {}) => pts.forEach((p, i) => b.ball(p, [r * (1 + .18 * (i % 2)), r * .85, r], i % 3 ? color : light(color, .18), { seg: 7, ink: .75, ...o }));
const belt = (b, F, y0, y1, g, color, rim) => shell(b, F.T, F.y(y0), F.y(y1), (a, v) => g * (v < .02 || v > .98 ? 0 : 1), (u, v) => rim !== undefined && (v < .22 || v > .78) ? rim : color, { n: 7, ink: .6 });

// ---------------------------------------------------------------- costumes
const isMail = s => /plate|mail|splint|bronze|mithril/.test(s || ''), metal = s => /bronze/.test(s) ? 0xd09a50 : /crystal/.test(s) ? 0xc0f4ff : /mithril/.test(s) ? 0xe8f4ff : /ring|chain|orc/.test(s) ? 0x8a93a8 : STEEL;
function shieldOn(b, F, A, s, o = {}) {
  const c = o.c ?? 0xb23a3a, c2 = o.c2 ?? 0xe9dcc0, R = o.R || .2, rim = o.rim ?? GOLD, N = { ...A.o, w: 1, amp: A.o.amp };
  put(b, B => { B.surf(24, 9, (u, v) => { const a = u * TAU, k = 1 - v, q = R * k; return [Math.sin(a) * q, -Math.cos(a) * q, .055 * (1 - k * k) + (k > .999 ? -.012 : 0)]; }, (u, v) => v < .16 ? rim : o.plain ? c : (Math.floor(u * 4) & 1) ? c : c2, N); B.ball([0, 0, .05], [.05, .05, .032], rim, N); B.surf(24, 1, (u, v) => { const a = u * TAU; return [Math.sin(a) * R * v, -Math.cos(a) * R * v, -.012]; }, 0x5a3826, N); }, { at: add(A.grip, [s * .01, .025, .05]), r: [-.08, s * .5, 0] }, A.o);
}

function valkyrie(b, P, F, g, eq) {
  const blue = 0x3f66b4, deep = 0x274480, cream = 0xe6d9be, st = /leather/.test(eq?.armor) ? 0xa9793f : metal(eq?.armor), T = F.T;
  legs(b, P, F, { leg: t => t < .5 ? 0x4a3a44 : 0x5a3b2c, shoe: 0x5a3b2c, more: (s, C, r, o) => { cuff(b, C, r, o, .56, .93, .014, st, GOLD, .12); b.ball(add(C(.5), [0, .006, .035]), [.043, .05, .034], st, { ...o, w: .5, seg: 9, ink: .6 }); } });
  shell(b, T, T.y0, T.y1, 0, (u, v) => v > .86 ? g.skin : blue, { n: 18 });
  // breastplate with gilded edges
  shell(b, T, F.y(.09), F.y(.375), (a, v) => (v < .02 || v > .98 ? .002 : .014) + .006 * Math.sin(PI * v), (u, v) => v < .09 || v > .91 ? GOLD : st, { n: 12, seg: 22 });
  stroke(b, { front: (x, y, l) => T.front(x, y, .022 + l) }, [[0, F.y(.34)], [0, F.y(.24)], [0, F.y(.13)]], .005, dark(st, .45)); b.both(s => stroke(b, { front: (x, y, l) => T.front(x, y, .02 + l) }, [[s * .015, F.y(.20)], [s * .06, F.y(.185)], [s * .11, F.y(.215)]], .005, dark(st, .4)));
  drape(b, F, F.y(.05), F.H - .2, .135, .2, (u, v) => v < .13 ? GOLD : blue, { folds: 10, lining: deep, amp: 1.4 });
  for (const a of [-.95, -.32, .32, .95, 2.2, -2.2]) { const r0 = .142, r1 = .2, y0 = F.y(.045), y1 = F.H - .135; b.surf(4, 4, (u, v) => { const q = a + (u - .5) * .5 * (1 - .25 * v), R = lerp(r0, r1, v) + .004; return [Math.sin(q) * R, lerp(y0, y1, v) - (v > .9 ? .022 * (1 - Math.abs(u - .5) * 2) : 0), Math.cos(q) * R * .84]; }, (u, v) => v > .75 ? GOLD : st, { a: CLOTH, piv: [0, F.H, 0], open: true, flip: true, ink: .6, amp: 1.4 }); }
  belt(b, F, .035, .085, .018, LEATHER, GOLD); b.ball([0, F.y(.06), T.ring(F.y(.06))[1] + .016], [.03, .027, .012], GOLD, { ink: .5 });
  const k = carryOf(P.weapon), K = CARRY[k], look = { glove: 0x6a4a36, more: (C, r, o) => { cuff(b, C, r, o, .2, .36, .006, blue, blue); cuff(b, C, r, o, .62, .95, .012, st, GOLD, .16); } };
  const R = arm(b, P, F, -1, [add(F.S(-1), K.E), add(F.S(-1), K.W)], g.skin, look), sh = P.shield, Lf = arm(b, P, F, 1, sh ? [add(F.S(1), [.06, -.18, .02]), add(F.S(1), [.02, -.17, .17])] : [add(F.S(1), [.07, -.19, -.02]), add(F.S(1), [.075, -.33, .07])], g.skin, look);
  b.both(s => { const o = (s < 0 ? R : Lf).o, c = add(F.S(s), [s * .012, .006, 0]); shoulderCap(b, F, s, .056, blue, o); for (let i = 1; i >= 0; i--) put(b, B => B.surf(12, 6, (u, v) => { const a = u * TAU, t = v * PI * .5, q = .078 - i * .004; return [Math.sin(a) * Math.cos(t) * q, Math.sin(t) * q * .82, Math.cos(a) * Math.cos(t) * q * 1.06]; }, (u, v) => v < .2 ? GOLD : st, { ...o, w: 0 }), { at: add(c, [s * .014 * i, -.026 * i, 0]), r: [0, 0, -s * (.5 + .22 * i)] }, o); });
  if (P.weapon) hold(b, F, R, P.weapon, K.r, { metal: 0xdfe8f6 }); if (sh) shieldOn(b, F, Lf, 1, P.shield);
  cloak(b, F, 0x7fb2e2, deep, { trim: 0xf4f0e6, len: .1 });
  const fur = []; for (let i = 0; i < 15; i++) { const a = .95 + i / 14 * (TAU - 1.9); fur.push(add(T.at(a, F.y(.41), .01), [0, .008, 0])); } fluff(b, fur, .027, 0xf1eadd);
  b.group(() => { const h = head(b, P, F, g), hair = g.hair;
  cap(b, h, hairline(.5, -.25, -.75), .1, hair); b.both(s => { lock(b, [onHead(h, s * .45, .62, .08), onHead(h, s * .85, .25, .13), onHead(h, s * 1.02, -.3, .14), onHead(h, s * .95, -.85, .2)], h.r * .2, light(hair, .12), { ...h.N, ref: [s * .8, 0, .6], ink: .5 }); });
  // braids, falling forward over the shoulders
  b.both(s => { const a = onHead(h, s * 1.75, -.45, .05), C = curve([a, add(a, [s * .03, -.07, .02]), add(T.at(s * .95, F.y(.33), .05), [0, 0, 0]), T.at(s * .62, F.y(.24), .05), T.at(s * .55, F.y(.14), .055)]); sweep(b, C, t => h.r * (.23 - .07 * t) * (.78 + .32 * Math.abs(Math.sin(t * PI * 6))), t => t > .9 ? GOLD : Math.floor(t * 6) % 2 ? hair : light(hair, .14), { a: TAIL, amp: .12, piv: a, seg: 8, n: 26, ink: .7 }); });
  if (P.helm) { // winged helmet
    cap(b, h, hairline(.42, .12, -.5), .2, st, { ink: 1 }); b.surf(22, 3, (u, v) => { const a = u * TAU, e = hairline(.42, .12, -.5)(a), p = h.L.at(a, h.y(e + .2 * v), h.r * (.24 + .03 * Math.sin(PI * v))); return [p[0], p[1] + h.r * .03, p[2]]; }, GOLD, { ...h.N, ink: .5 });
    decal(b, { front: (x, y, l) => h.L.front(x, y, h.r * .2 + l) }, [h.q(-.1, .6), h.q(0, .2), h.q(.1, .6), h.q(0, .82)], GOLD, h.N);
    b.both(s => { const a = onHead(h, s * 1.5, .45, .26); b.ball(a, [.02, .034, .034], GOLD, { ...h.N, ink: .6, seg: 8 }); for (let i = 0; i < 4; i++) { const L = h.r * (1.75 - i * .3), up = 1.05 - i * .34; lock(b, [add(a, [s * (.012 + i * .003), .012 - i * .012, -.004]), add(a, [s * (.032 + .006 * i), L * .5 * Math.sin(up), -L * .5 * Math.cos(up)]), add(a, [s * .026, L * Math.sin(up + .15), -L * Math.cos(up + .15)])], h.r * .19, i % 2 ? 0xdfe6f2 : 0xffffff, { ...h.N, ref: [s, 0, .15], thin: .3, n: 6, ink: .6 }); } });
  }
  }, nod(F));
  return K.swing;
}

function barbarian(b, P, F, g, eq) {
  const mail = eq && isMail(eq.armor), sk = g.skin, hair = g.hair, T = F.T, mus = mix(sk, 0x6a2030, .5), furD = dark(FUR, .25), brow = 0xc89a4a;
  legs(b, P, F, { leg: t => t < .36 ? sk : t < .5 ? sk : furD, shoe: LEATHER, foot: 1.12, more: (s, C, r, o) => {
    cuff(b, C, r, o, .60, .97, .016, v => Math.floor(v * 7) % 2 ? LEATHER : FUR, FUR, .1); const top = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, q = C(.6), R = r(.6) + .016; top.push([q[0] + Math.sin(a) * R, q[1], q[2] + Math.cos(a) * R]); } top.forEach((p, i) => lock(b, [add(p, [0, .012, 0]), add(p, [(p[0] - C(.6)[0]) * .3, -.02, (p[2] - C(.6)[2]) * .3]), add(p, [(p[0] - C(.6)[0]) * .22, -.062, (p[2] - C(.6)[2]) * .22])], .024, i % 2 ? FUR : light(FUR, .2), { ...o, w: () => 1, ink: .3, ref: unit([p[0] - C(.6)[0], 0, p[2] - C(.6)[2] + 1e-4]) })); } });
  const band = P.female && !mail;
  shell(b, T, T.y0, T.y1, 0, (u, v) => { const y = lerp(T.y0, T.y1, v); return band && y > F.y(.2) && y < F.y(.325) ? LEATHER : sk; }, { n: 20, seg: 22 });
  if (mail) { const c = metal(eq.armor); shell(b, T, F.y(.0), F.y(.39), (a, v) => v < .02 || v > .98 ? .001 : .012, (u, v) => v < .07 || v > .93 ? LEATHER : !/ring|chain|scale|mithril|orc/.test(eq.armor) ? c : (Math.floor(u * 44) + Math.floor(v * 22)) % 2 ? c : dark(c, .22), { n: 22, seg: 44 }); }
  else { const y = F.y, S = (p, w = .0055) => b.both(s => stroke(b, T, p.map(([x, v]) => [s * x * F.w, y(v)]), w, mus)); stroke(b, T, [[0, y(.34)], [0, y(.28)], [0, y(.23)]], .005, mus); if (!P.female) S([[.006, .232], [.05, .218], [.1, .235], [.135, .28]], .007); stroke(b, T, [[0, y(.2)], [0, y(.12)], [0, y(.06)]], .0045, mus); S([[.01, .178], [.03, .174], [.052, .18]]); S([[.01, .133], [.03, .129], [.05, .135]]); S([[.055, .2], [.064, .13], [.05, .065]], .004); S([[.02, .385], [.06, .392], [.11, .4]], .005); }
  // fur kilt: an under layer and ragged locks
  drape(b, F, F.y(.04), F.H - .17, .15 * F.w * .9, .2 * F.w * .9, furD, { folds: 7, deep: .05, lining: dark(FUR, .6), amp: 1.4 });
  for (let j = 1; j >= 0; j--) for (let i = 0; i < 16; i++) { const a = (i + j * .5) / 16 * TAU, R = t => lerp(.142, .205, t) * F.w * .9, p = (t, y) => [Math.sin(a) * R(t), y, Math.cos(a) * R(t) * .84]; lock(b, [p(0, F.y(.055) - j * .07), p(.35, F.y(0) - j * .07), p(.75 + j * .2, F.H - .1 - j * .075 - (i % 3) * .012)], .037, (i + j) % 3 === 0 ? light(FUR, .22) : (i + j) % 3 === 1 ? FUR : dark(FUR, .12), { a: CLOTH, piv: [0, F.H, 0], ref: unit([Math.sin(a), 0, Math.cos(a)]), ink: .5, n: 4, amp: 1.4 }); }
  belt(b, F, .015, .09, .024, LEATHER, 0x8a5a34); const bz = T.ring(F.y(.05))[1]; b.ball([0, F.y(.052), bz + .022], [.046, .04, .016], brow, { ink: .7 }); b.ball([0, F.y(.052), bz + .036], [.022, .02, .01], RED, { ink: 0 });
  // strap across the chest
  const st = curve([[.13 * F.w, F.y(.385), 0], [.05 * F.w, F.y(.3), 0], [-.05 * F.w, F.y(.2), 0], [-.11 * F.w, F.y(.1), 0]]); for (const back of [0, 1]) sweep(b, t => { const p = st(t), q = T.front(p[0], p[1], mail ? .018 : .006); return back ? [q[0], q[1], -q[2] - .005] : q; }, () => [.02, .007], LEATHER, { n: 10, seg: 6, ref: [0, 0, back ? -1 : 1], ink: .5 }); b.ball(T.front(.05 * F.w, F.y(.3), mail ? .026 : .014), [.024, .024, .01], brow, { ink: .5 });
  const k = carryOf(P.weapon), K = CARRY[k], look = { more: (C, r, o) => { cuff(b, C, r, o, .62, .95, .011, v => Math.floor(v * 8) % 3 === 1 ? 0x8a5a34 : LEATHER, brow, .1); cuff(b, C, r, o, .22, .29, .007, brow); } };
  const R = arm(b, P, F, -1, [add(F.S(-1), K.E.map(x => x * 1.08)), add(F.S(-1), K.W.map(x => x * 1.08))], sk, look), Lf = arm(b, P, F, 1, [add(F.S(1), [.1, -.18, -.02]), add(F.S(1), [.085, -.31, .1])], sk, look);
  shoulderCap(b, F, -1, [.07, .072, .07], sk, R.o); shoulderCap(b, F, 1, [.07, .072, .07], sk, Lf.o);
  if (P.weapon) hold(b, F, R, P.weapon, K.r, { metal: 0xcfd8ea, gold: brow });
  if (P.shield) shieldOn(b, F, Lf, 1, P.shield);
  // pelt over the left shoulder
  const c = add(F.S(1), [-.012, .02, -.004]); for (let j = 0; j < 3; j++) for (let i = 0; i < 9; i++) { const a = (i + j * .5) / 9 * TAU, el = [.15, .6, 1.1][j], q = .088, d = [Math.cos(el) * Math.sin(a), Math.sin(el), Math.cos(el) * Math.cos(a)], p = add(c, d, q), out = [Math.sin(a), 0, Math.cos(a)]; if (d[0] < -.55) continue; lock(b, [add(p, [0, .012, 0]), add(add(p, out, .03), [0, -.025, 0]), add(add(p, out, .03), [0, -.085 - (i % 2) * .018, 0])], .036, (i + j) % 3 ? (i % 2 ? FUR : light(FUR, .25)) : dark(FUR, .15), { ...Lf.o, w: () => 0, ref: unit(add(out, [0, .5, 0])), ink: .55, n: 5 }); }
  b.ball(add(c, [0, .004, 0]), [.082, .098, .082], light(FUR, .12), { ...Lf.o, w: 0, ink: .6 });
  b.group(() => { const h = head(b, P, F, g);
  // war paint, mane, beard
  b.both(s => decal(b, h.L, [[.3, -.22], [.5, -.2], [.46, -.62], [.38, -.66]].map(([x, v]) => h.q(s * x, v)), RED, { ...h.N, lift: .004 }));
  cap(b, h, hairline(.5, .1, -.8), .13, hair);
  const strand = (a, v0, L, w, out, c = hair, o = {}) => { const p = onHead(h, a, v0, .03), d = unit([Math.sin(a), 0, Math.cos(a)]), r = h.r; lock(b, [p, add(add(p, d, r * out), [0, r * .12, 0]), add(add(p, d, r * (out * 1.15)), [0, -L * r * .55, 0]), add(add(p, d, r * (out * .9 + .12)), [0, -L * r, 0])], r * w, c, { ...h.N, ref: unit(add(d, [0, .5, 0])), ink: .55, n: 7, ...o }); };
  for (let j = 0; j < (P.helm ? 1 : 2); j++) for (let i = 0; i < 9; i++) { const a = PI + (i - 4) * .42 + (j ? .2 : 0); if (j && i > 7) continue; strand(a, j ? .55 : .05, (j ? 1.3 : 1.35) + (i % 3) * .16, .4, j ? .2 : .1, (i + j) % 3 ? hair : light(hair, .2)); }
  // swept-back crest
  if (!P.helm) for (let i = 0; i < 7; i++) { const x = (i - 3) / 3, p = onHead(h, x * .62, .56, .08), r = h.r; lock(b, [p, add(p, [x * r * .16, r * .34, r * .06]), add(p, [x * r * .34, r * (.7 - .3 * Math.abs(x)), -r * .25]), add(p, [x * r * .5, r * (.95 - .75 * Math.abs(x)) - (i % 2) * r * .14, -r * .85])], r * .27, i % 2 ? hair : light(hair, .2), { ...h.N, ref: [x * .3, .8, .5], ink: .55, n: 7 }); }
  if (!P.helm) for (let i = 0; i < 5; i++) { const x = (i - 2) / 2, r = h.r, p = [x * r * .5, h.y(.98), F.hz + r * .22]; lock(b, [p, add(p, [x * r * .1, r * .34, -r * .22]), add(p, [x * r * .2, r * .3, -r * .8]), add(p, [x * r * .3, -r * .12 - (i % 2) * r * .1, -r * 1.35])], r * .32, i % 2 ? light(hair, .15) : hair, { ...h.N, ref: [x * .2, 1, .2], ink: .55, n: 7 }); }
  if (!P.helm) for (let i = 0; i < 7; i++) { const a = PI + (i - 3) * .5, p = onHead(h, a, .9, .0), d = [Math.sin(a), 0, Math.cos(a)], r = h.r; lock(b, [p, add(add(p, d, r * .25), [0, r * .3, 0]), add(add(p, d, r * .62), [0, r * .12, 0]), add(add(p, d, r * .85), [0, -r * .5, 0])], r * .36, i % 2 ? hair : light(hair, .15), { ...h.N, ref: unit(add(d, [0, .9, 0])), ink: .55, n: 7 }); }
  b.both(s => strand(s * 1.35, .3, 1.15, .24, .14, light(hair, .1)));
  if (g.beard !== undefined) { const r = h.r, c = g.beard; b.surf(14, 6, (u, v) => { const a = lerp(-1.5, 1.5, u), t = Math.abs(a) / 1.5, y = lerp(-1.18 + .25 * t, lerp(-.66, -.1, smooth(.25, 1, t)), v), p = h.L.at(a, h.y(Math.max(-1.05, y)), r * .1 * Math.sin(PI * cl(v * .8 + .1)) + .002); return [p[0], h.y(y), p[2]]; }, c, { ...h.N, open: true, ink: .6 });
    for (let i = -2; i <= 2; i++) { const p = onHead(h, i * .36, -.85, .06); lock(b, [p, add(p, [0, -r * .3, r * .08]), add(p, [-i * r * .07, -r * (.72 - Math.abs(i) * .12), r * .02])], r * .23, i % 2 ? c : light(c, .15), { ...h.N, ref: [i * .3, 0, 1], ink: .5 }); } b.both(s => lock(b, [onHead(h, s * .03, -.43, .1), onHead(h, s * .3, -.5, .12), onHead(h, s * .52, -.78, .1)], r * .13, light(c, .1), { ...h.N, ref: [s * .3, 0, 1], ink: .3 })); }
  if (P.helm) { cap(b, h, hairline(.5, .15, -.35), .22, STEEL); b.surf(22, 3, (u, v) => { const a = u * TAU, p = h.L.at(a, h.y(hairline(.5, .15, -.35)(a) + .18 * v), h.r * (.25 + .03 * Math.sin(PI * v))); return [p[0], p[1] + h.r * .03, p[2]]; }, brow, { ...h.N, ink: .5 }); b.both(s => { const a = onHead(h, s * 1.4, .6, .2); sweep(b, curve([a, add(a, [s * .08, .01, 0]), add(a, [s * .12, .08, .01]), add(a, [s * .1, .15, .03])]), t => h.r * .2 * (1.02 - t), t => t < .2 ? brow : 0xefe3c4, { ...h.N, n: 8, seg: 8, ink: .7 }); }); }
  }, nod(F));
  return K.swing;
}
const RED = 0xc8323a;

function wizard(b, P, F, g, eq) {
  const robe = 0x3b3aa6, deep = 0x24205e, lilac = 0x7a5fd0, T = F.T, cloakC = !eq || eq.cloak ? 0x54409e : undefined, hem = .012, r1 = .225, r0 = .128;
  legs(b, P, F, { leg: () => deep, shoe: 0x6a3c2c });
  shell(b, T, T.y0, T.y1, .004, (u, v) => v > .9 ? g.skin : robe, { n: 16 });
  drape(b, F, F.y(.11), hem, r0, r1, (u, v) => { const a = Math.abs(u - Math.round(u)) * TAU; return v < .07 ? GOLD : a < .3 ? (a > .2 ? GOLD : lilac) : robe; }, { folds: 8, deep: .09, pow: .95, n: 15, seg: 64, dz: .88, lining: deep });
  // crossed collar and sash
  shell(b, T, F.y(.36), F.y(.455), .012, (u, v) => v > .7 ? GOLD : lilac, { n: 5, ink: .6 }); b.both(s => stroke(b, { front: (x, y, l) => T.front(x, y, .008 + l) }, [[s * .05, F.y(.40)], [s * .02, F.y(.28)], [-s * .012, F.y(.13)]], .012, GOLD));
  belt(b, F, .075, .13, .016, 0xb0395a, GOLD); b.ball([0, F.y(.103), T.ring(F.y(.1))[1] + .016], [.024, .024, .012], 0x7df0e6, { glow: .7, ink: .4 });
  const tail = (x, l) => b.surf(3, 5, (u, v) => [x + (u - .5) * lerp(.03, .05, v), lerp(F.y(.09), F.y(.09) - l, v), lerp(.118, .2, v * l * 2.4)], (u, v) => v > .8 ? GOLD : 0xb0395a, { a: CLOTH, piv: [0, F.H, 0], open: true, flip: true, ink: .6 }); tail(.065, .24); tail(.09, .18);
  // book at the hip
  b.box([-.165, F.H - .06, .05], [.035, .12, .09], 0x8a3a2c, { a: CLOTH, piv: [0, F.H, 0], r: [0, .3, .1], ink: .7 }); b.box([-.182, F.H - .035, .05], [.012, .07, .05], GOLD, { a: CLOTH, piv: [0, F.H, 0], r: [0, .3, .1], ink: 0 });
  const under = t => t < .8 ? robe : g.skin, k = carryOf(P.weapon), K = CARRY[k], R = arm(b, P, F, -1, [add(F.S(-1), K.E), add(F.S(-1), K.W)], under, {}), Lf = arm(b, P, F, 1, P.shield ? [add(F.S(1), [.06, -.18, .02]), add(F.S(1), [.02, -.17, .17])] : [add(F.S(1), [.075, -.17, .02]), add(F.S(1), [.1, -.135, .18])], under, {});
  for (const A of [R, Lf]) { // bell sleeves
    const s = A === R ? -1 : 1, W = sub(A.grip, unit(sub(A.grip, A.E)).map(x => x * .03)), C = ROUND(A.S, A.E, W), dn = [0, -1, 0]; shoulderCap(b, F, s, .06, robe, A.o);
    const rr = t => t < .5 ? .07 : lerp(.07, .1, smooth(.5, .95, t)); sweep(b, t => add(C(t), dn, .035 * smooth(.5, .95, t)), t => [rr(t) * 1.05, rr(t) * .8], t => t > .87 ? GOLD : robe, { ...A.o, t0: .02, t1: .94, n: 16, seg: 12, ref: [1, 0, 0] });
    sweep(b, t => add(C(t), dn, .035 * smooth(.5, .95, t)), t => [rr(t), rr(t) * .75], deep, { ...A.o, t0: .7, t1: .935, n: 4, seg: 12, ref: [1, 0, 0], flip: true, ink: 0 }); }
  const staff = B => { B.tube([[0, -.72, 0], [.008, -.3, .006], [-.006, .1, 0], [.006, .42, 0], [0, .62, 0]], t => .019 + .008 * t, 0x7a4a2e); B.cyl([0, .28, 0], .031, .031, .03, GOLD, { ink: .6 }); [0, 1, 2].forEach(i => { const a = i * TAU / 3 + .4, c = Math.sin(a), d = Math.cos(a); B.tube([[0, .58, 0], [c * .065, .66, d * .065], [c * .075, .76, d * .075], [c * .03, .85, d * .03]], [.021, .006], 0x8a5836, { ink: .7 }); }); B.lathe([0, .655, 0], [[0, 0], [.044, .05], [.04, .085], [0, .15]], 0x7df0e6, { glow: 1, seg: 6, ink: .5 }); };
  if (P.weapon) hold(b, F, R, P.weapon, K.r, {}, P.weapon === 'staff' ? { make: staff } : {});
  if (P.shield) shieldOn(b, F, Lf, 1, P.shield);
  // mantle
  b.surf(28, 5, (u, v) => { const a = u * TAU, y = lerp(F.y(.27), F.y(.435), v), w = lerp(F.sx + .075, .06, v ** 1.25), d = lerp(.135, .058, v ** 1.2); return [Math.sin(a) * w, y + .014 * Math.cos(a * 8) * (1 - v), Math.cos(a) * d - .005]; }, (u, v) => v < .2 ? GOLD : cloakC ?? lilac, { ink: 1 });
  if (cloakC !== undefined) cloak(b, F, cloakC, deep, { trim: GOLD, len: .07 });
  b.group(() => { const h = head(b, P, F, { ...g, brow: g.hair }), r = h.r, hair = g.hair;
  cap(b, h, hairline(.55, -.2, -.9), .05, hair);
  for (let i = 0; i < 9; i++) { const a = PI + (i - 4) * .36, p = onHead(h, a, .0, .06), d = [Math.sin(a), 0, Math.cos(a)], L = P.female ? 2.9 : 1.9; lock(b, [p, add(add(p, d, r * .22), [0, -r * .5, 0]), add(add(p, d, r * .3), [0, -r * L * .6, 0]), add(add(p, d, r * .26), [0, -r * (L + (i % 2) * .25), 0])], r * .34, i % 2 ? hair : dark(hair, .1), { ...h.N, ref: unit(d), ink: .55, n: 7 }); }
  b.both(s => lock(b, [onHead(h, s * .75, .5, .06), onHead(h, s * 1.1, 0, .12), onHead(h, s * 1.12, -.6, .16), onHead(h, s * 1.0, -1.05, .3)], r * .22, hair, { ...h.N, ref: [s, 0, .5], ink: .5 }));
  if (g.beard !== undefined) { const c = g.beard, z = F.hz; b.surf(14, 5, (u, v) => { const a = lerp(-1.5, 1.5, u), t = Math.abs(a) / 1.5, y = lerp(-1.1 + .2 * t, lerp(-.66, -.05, smooth(.2, 1, t)), v), p = h.L.at(a, h.y(Math.max(-1.05, y)), r * .12 * Math.sin(PI * cl(v * .8 + .1)) + .002); return [p[0], h.y(y), p[2]]; }, c, { ...h.N, open: true, ink: .6 });
    for (let j = 0; j < 2; j++) for (let i = -2 + j; i <= 2; i++) { const x = (i - j * .5) * .2, L = (j ? 1.75 : 2.35) - Math.abs(i - j * .5) * .42, zf = T.ring(F.y(.3))[1] + .045 + j * .016; lock(b, [onHead(h, x * 1.9, j ? -.72 : -.8, .08), [x * r * 1.2, h.y(-1.35), z + r * (.95 + j * .08)], [x * r * .9, h.y(-1 - L * .55), zf], [x * r * .35 + .006, h.y(-1 - L), zf + .004]], r * .3, (i + j) % 2 ? c : light(dark(c, .12), .05), { ...h.N, ref: [x * .6, 0, 1], ink: .5, n: 8 }); }
    b.both(s => lock(b, [onHead(h, s * .02, -.42, .1), onHead(h, s * .34, -.46, .16), onHead(h, s * .62, -.72, .24), onHead(h, s * .62, -1.0, .36)], r * .15, c, { ...h.N, ref: [s * .3, 0, 1], ink: .4 })); }
  // pointed hat with a bent tip and a drooping brim
  const hy = .5, hat = robe, tilt = -.3; put(b, B => {
    B.surf(28, 6, (u, v) => { const a = u * TAU, q = lerp(1.0, 1.82, v) * r, w = .055 * r * Math.sin(a * 2 + .6) * v; return [Math.sin(a) * q, -.2 * r * v * v + w * 2 - .03 * r, Math.cos(a) * q * .96]; }, (u, v) => v > .88 ? GOLD : hat, { ...h.N, flip: true }); B.surf(28, 4, (u, v) => { const a = u * TAU, q = lerp(.9, 1.81, v) * r, w = .055 * r * Math.sin(a * 2 + .6) * v; return [Math.sin(a) * q, -.2 * r * v * v + w * 2 - lerp(.07, .031, v) * r, Math.cos(a) * q * .96]; }, deep, h.N);
    const C = curve([[0, -.06 * r, 0], [0, .55 * r, -.05 * r], [.05 * r, 1.2 * r, -.22 * r], [.12 * r, 1.75 * r, -.62 * r], [.22 * r, 1.95 * r, -1.25 * r]]); sweep(B, C, t => r * (1.17 * (1 - t) ** .85 + .03) * (1 + .05 * Math.sin(t * 24)), t => t < .17 ? (t > .035 && t < .14 ? 0xb0395a : GOLD) : hat, { ...h.N, n: 18, seg: 14, ref: [0, 0, 1] });
    const st = (x, y, s) => { const P5 = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, q = (i % 2 ? .42 : 1) * s; P5.push([x + Math.sin(a) * q, y + Math.cos(a) * q]); } const zc = .99 - y * .62, c0 = [x * r, y * r, zc * r]; for (let i = 0; i < 10; i++) { const p = P5[i], q = P5[(i + 1) % 10], f = p => [p[0] * r, p[1] * r, (.99 - p[1] * .62 - p[0] * p[0] * .6) * r + .004]; B.tri([c0.map((v, k) => k === 2 ? v + .004 : v), f(q), f(p)], [[0, .4, 1], [0, .4, 1], [0, .4, 1]], GOLD, { ...h.N, glow: .25, ink: 0 }); } }; st(.02, .6, .2); st(-.34, .98, .1); st(.3, .95, .09);
  }, { at: [0, h.y(hy), F.hz - .02 * r], r: [tilt, 0, .05] }, h.N);
  }, nod(F));
  return K.swing;
}

const COSTUME = { Val: valkyrie, Bar: barbarian, Wiz: wizard };
export const dressed = role => role in COSTUME;
// role: Val, Bar or Wiz; race: 0 human, 1 elf, 2 dwarf, 3 gnome, 4 orc; eq as in monsters.js hero(), weapon and shield already sorted out there
export function person(role, race, female, eq, o) {
  const b = new Build(), small = race === 2 || race === 3, big = role === 'Bar';
  const P = { female, H: small ? .4 : big ? .565 : role === 'Wiz' ? .55 : .575, w: (big ? (female ? 1.14 : 1.27) : 1) * (race === 2 ? 1.16 : race === 3 ? .95 : 1), depth: big ? (female ? 1.06 : 1.16) : 1, torso: small ? .9 : 1, arm: big ? (female ? 1.16 : 1.42) : female ? .88 : 1, leg: big ? (female ? 1.12 : 1.25) : female ? .96 : 1, head: small ? .145 : .135, weapon: o.weapon, shield: o.shield, helm: o.helm, stride: role === 'Wiz' ? .45 : .9,
    stance: { Val: [[.085, -.045, .5], [.085, .055, .2]], Bar: [[.13, -.03, .5], [.13, .055, .4]], Wiz: [[.07, 0, .25], [.075, .05, .15]] }[role], armAmp: [carryOf(o.weapon) === 'ready' || !o.weapon ? .7 : .22, o.shield ? .25 : .8] };
  const base = { Val: { hair: 0xf4c552, eye: 0x3f86d8 }, Bar: { hair: 0xd9622a, eye: 0x3a8a5a, mean: true, jaw: 1.08, beard: 0xc4531f }, Wiz: { hair: 0xe9e6f2, eye: 0x5a8cff, beard: 0xf1eefa } }[role], g = { skin: role === 'Bar' ? 0xdd9f74 : SKIN, ...base };
  if (race === 1) Object.assign(g, { skin: 0xf2d0ac, ears: 'point' }); if (race === 3) g.ears = 'point'; if (race === 4) Object.assign(g, { skin: 0x7f9f5a, ears: 'point', tusks: true, mean: true, hair: role === 'Wiz' ? g.hair : 0x3a2a30, beard: undefined }); if (race === 2 && role === 'Val') g.beard = undefined; if (female) g.beard = undefined;
  const F = frameOf(P); b.hip = F.H; const swing = COSTUME[role](b, P, F, g, eq), geo = b.done(); geo.userData.swing = swing; geo.userData.face = F.hy; return geo;
}
