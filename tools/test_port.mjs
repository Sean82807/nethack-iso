// Checks of the port that need a scripted player: save, restore, crash recovery, every special level.
import create from '../web/engine/nethack.mjs';
import fs from 'fs';
const bin = fs.readFileSync(new URL('../web/engine/nethack.wasm', import.meta.url));
let fails = 0; const ok = (c, t) => { console.log((c ? 'ok   ' : 'FAIL ') + t); if (!c) fails++; };
// Runs one session. script(api) is an async function; returns the playground files afterwards.
async function session(files, args, script, setup) {
  let want, menus, wins = {}, S = { msgs: [], text: [], st: {}, inv: [], lev: {} }, over; const ended = new Promise(r => over = r);
  const ask = (kind, d) => new Promise(r => { const q = { kind, ...d, answer: r }; const w = want; want = null; if (w) w(q); else pend = q; }); let pend = null;
  const api = { S, next: () => Promise.race([pend ? Promise.resolve([pend, pend = null][0]) : new Promise(r => want = r), ended.then(() => ({ kind: 'end' }))]) };
  // type(str): answer top-level key requests, dismissing everything else
  api.type = async (str, h = {}) => { const ks = [...str]; for (;;) { const q = api.q || await api.next(); api.q = null; if (q.kind === 'end') return 'end';
    if (q.kind === 'key') { if (!ks.length) { api.q = q; return; } q.answer(ks.shift().charCodeAt(0)); }
    else if (q.kind === 'yn') q.answer({ ch: (h.yn?.(q.q) || (ks.length ? ks.shift() : q.r?.includes('n') ? 'n' : '\x1b')).charCodeAt(0) });
    else if (q.kind === 'line') q.answer(h.line?.(q.q) ?? null);
    else if (q.kind === 'ext') q.answer(S.ext.indexOf(h.ext)); else if (q.kind === 'menu') q.answer(h.menu?.(q.items) || null); else q.answer(); } };
  const nh = new Proxy({ poskey: top => ask('key', { top }), yn: (q, r) => ask('yn', { q, r }), getlin: q => ask('line', { q }), extCmd: () => ask('ext'),
    menuStart(w) { wins[w].items = []; }, menuAdd(w, i) { wins[w].items.push(i); }, winCreate(w, t) { wins[w] = { t, items: [] }; },
    menuSelect: (w, how) => ask('menu', { how, items: wins[w].items }), putstr(w, a, t) { (wins[w]?.t === 1 ? S.msgs : S.text).push(t); }, raw(t) { S.msgs.push('RAW ' + t); },
    status(f, v) { S.st[f] = v.trim(); }, level(l) { S.lev = l; }, cells(c, a, b, x, y) { S.x = x; S.y = y; S.c = Int32Array.from(c); }, extDef(i, n) { (S.ext ||= [])[i] = n; },
    invBegin() { S.inv = []; }, invItem(l, n) { S.inv.push(String.fromCharCode(l) + ' ' + n); }, playerSelection: () => 10 | 0 << 8 | 0 << 16 | 1 << 20, askName: () => 'Kim' },
    { get: (t, k) => t[k] || (() => {}) });
  const M = await create({ nh, noInitialRun: true, wasmBinary: bin, locateFile: p => new URL('../web/engine/' + p, import.meta.url).pathname.slice(1), print() {}, printErr: t => S.msgs.push('ERR ' + t), onExit: over, preRun: [m => { m.ENV.USER = 'player'; m.ENV.HOME = '/home/web_user'; }] });
  M.FS.mkdirTree('/home/web_user'); M.FS.writeFile('/home/web_user/.nethackrc', 'OPTIONS=!tutorial,time,showexp,autopickup,pickup_types:$\n');
  M.FS.mkdirTree('/play/save'); for (const f of ['perm', 'record', 'logfile', 'xlogfile']) M.FS.writeFile('/play/' + f, '');
  for (const f in files) M.FS.writeFile(f, files[f]);
  const snap = () => { const o = {}; for (const d of ['/play', '/play/save']) for (const f of M.FS.readdir(d)) { const p = d + '/' + f; if (f[0] !== '.' && !M.FS.isDir(M.FS.stat(p).mode)) o[p] = M.FS.readFile(p).slice(); } return o; };
  if (setup) S.setup = setup(M); try { M.callMain(args); } catch (e) { if (e?.name !== 'ExitStatus') throw e; }
  await script(api, snap); return snap();
}
process.on('unhandledRejection', e => { console.log('FAIL rejected', e?.stack || e); process.exit(1); });
setTimeout(() => { console.log('FAIL timeout'); process.exit(1); }, 58000);
const part = process.argv[2];
if (!part || part === 'save') {
  let a, b, crash;
  const f1 = await session({}, ['-uKim'], async (p, snap) => { await p.type('sssssssssssssssssssss' + 's'.repeat(20)); a = { inv: p.S.inv.join(), x: p.S.x, y: p.S.y, st: JSON.stringify(p.S.st) }; crash = snap(); await p.type('S', { yn: () => 'y' }); });
  ok(f1['/play/save/0Kim'] && !f1['/play/0Kim.0'], 'saving leaves a save file and no level files');
  const f2 = await session(f1, ['-uKim'], async (p) => { await p.type(''); b = { inv: p.S.inv.join(), x: p.S.x, y: p.S.y, st: JSON.stringify(p.S.st) }; ok(p.S.msgs.some(m => /Restoring|welcome back/i.test(m)), 'restore greets the hero'); });
  ok(a.inv.length > 20 && JSON.stringify(a) === JSON.stringify(b), 'restored hero matches: inventory, position, status'); if (JSON.stringify(a) !== JSON.stringify(b)) console.log(a, b);
  ok(crash['/play/0Kim.0'] && crash['/play/0Kim.1'] && !crash['/play/save/0Kim'], 'an open game has checkpoint files');
  await session(crash, ['-uKim'], async (p) => { ok(p.S.setup === 0, 'recovery of a killed game succeeds'); await p.type(''); b = { inv: p.S.inv.join(), x: p.S.x, y: p.S.y }; ok(b.inv === a.inv && b.x === a.x, 'recovered hero matches'); },
    M => { const s = M.stringToUTF8, p = M._malloc(32); s('0Kim', p, 32); const r = M._web_recover(p); M._free(p); return r; });
}
if (!part || part === 'levels') {
  const names = 'oracle bigrm rogue medusa castle valley juiblex orcus asmodeus baalz wizard1 wizard2 wizard3 fakewiz1 fakewiz2 sanctum knox tower1 tower2 tower3 minefill minetn minend soko1 soko2 soko3 soko4 earth air fire water astral'.split(' ');
  await session({}, ['-uKim', '-D'], async (p) => {
    const h = { yn: q => /die|Do you want/i.test(q) ? 'n' : 'y' }, seen = {};
    await p.type(''); let bad = 0;
    // ^V accepts a depth number: walk the whole main dungeon and Gehennom
    for (let d = 1; d <= 50; d++) { await p.type('\x16', { ...h, line: () => '' + d }); seen[p.S.lev.name + ':' + p.S.lev.dlevel] = 1; if (p.S.msgs.some(m => /impossible|Cannot open|panic|disorder/i.test(m))) { bad++; console.log(d, p.S.msgs.filter(m => /impossible|Cannot|panic|disorder/i.test(m))); p.S.msgs.length = 0; } }
    if (process.argv[3]) console.log(p.S.msgs.slice(0, 30), p.S.st, seen);
    ok(Object.keys(seen).length > 25 && !bad, 'level teleport through ' + Object.keys(seen).length + ' levels without internal errors');
    // the menu form of ^V reaches the special levels by name
    const reach = new Set(); let n = 0;
    for (let i = 0; i < 40; i++) { await p.type('\x16', { ...h, line: () => '?', menu: items => { const s = items.filter(x => x.selectable); n = s.length; if (i >= n) return null; reach.add(s[i].text.trim()); return [{ idx: s[i].idx }]; } }); if (i >= n) break; }
    const err = p.S.msgs.filter(m => /impossible|Cannot open|panic|disorder/i.test(m));
    ok(reach.size > 15 && !err.length, 'special levels by menu: ' + reach.size + ' ' + [...reach].slice(-4).join(' / ')); if (err.length) console.log(err);
  });
}
if (!part || part === 'stairs') await session({}, ['-uKim', '-D'], async p => {
  // the message about the stairs comes while the old map is still in the buffer: none of it may be taken for the new level
  const known = () => { const o = new Set(), a = p.S.c; for (let i = 0; i < 80 * 21; i++) if (a[i * 5 + 1] > 0) o.add(i); return o; }, h = { yn: q => /die/i.test(q) ? 'n' : 'y' };
  await p.type('\x06', h); let bad = [], n = 0;
  for (const k of '>><>><>>') { const at = () => p.S.lev.dlevel + '/' + p.S.lev.dnum, from = at(); for (let i = 0; i < 12 && at() === from; i++) { await p.type('\x14' + k + '.', h); const b = p.S.c[(p.S.y * 80 + p.S.x) * 5 + 1]; if (k === '>' ? b === 24 || b === 83 : b === 23 || b === 82) await p.type(k, h); } if (at() === from) continue; n++; const a = known(); await p.type('\x12', h); const seen = [...a].filter(i => !(p.S.c[i * 5 + 3] & 1) && p.S.c[i * 5] === p.S.c[5]).length; if (seen) bad.push(k + seen); await p.type('\x06', h); }
  ok(n > 3 && !bad.length, 'the map starts afresh after ' + n + ' stairs ' + bad.join(' '));
});
console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
