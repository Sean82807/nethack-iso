// Drives the engine without a browser: a random player that checks the port, not the strategy.
//   node tools/headless.mjs [seed] [commands] [role index] [wizard]
import create from '../web/engine/nethack.mjs';
import fs from 'fs';
const [seed = 1, limit = 2000, role = 0, wiz = ''] = process.argv.slice(2);
let s = +seed * 7919 + 1; const rnd = n => (s = (s * 1103515245 + 12345) & 0x7fffffff, (s >> 8) % n);
let nm = 381, cmds = 0, msgs = [], maxDepth = 0, last = null, calls = {}, wins = {}, ext = [], combos = [], done = null, texts = 0;
const count = k => calls[k] = (calls[k] || 0) + 1;
const finish = why => { if (done) return; done = why; report(); process.exit(0); };
const keys = 'hjklyubnhjklyubnhjklyubnHJKLYUBN>>>>ss.,iaeqrwzdtPTWRoc#<:$@^\\+OCGFS'.replace('S', '');
const nh = new Proxy({
  poskey(top) { if (++cmds > +limit) { finish('limit'); return new Promise(() => {}); }
    if (rnd(40) === 0) return { x: 1 + rnd(79), y: rnd(21), mod: 1 };
    if (rnd(300) === 0) return -2;
    return top ? keys.charCodeAt(rnd(keys.length)) : (rnd(4) ? '.'.charCodeAt(0) : 27); },
  yn(q, r, d) { msgs.push('? ' + q); if (/Really (quit|save)|direction/.test(q)) return { ch: /direction/.test(q) ? 'hjklyubn.'.charCodeAt(rnd(9)) : 110 };
    if (!r) return { ch: rnd(2) ? 97 + rnd(20) : 27 }; const c = r.split('\x1b')[0]; return { ch: c.charCodeAt(rnd(c.length)) || 27 }; },
  getlin: q => ['Elbereth', 'x', null, 'fido'][rnd(4)],
  extDef(i, n) { ext[i] = n; }, extCmd() { const i = rnd(90); msgs.push('#' + ext[i]); return i; },
  menuStart(w) { wins[w].items = []; }, menuAdd(w, i) { wins[w].items.push(i); },
  winCreate(w, t) { wins[w] = { t, items: [] }; }, winDestroy(w) { delete wins[w]; },
  menuSelect(w, how) { const it = wins[w].items.filter(i => i.selectable); if (!how || !it.length || rnd(4) === 0) return null; return [{ idx: it[rnd(it.length)].idx }]; },
  putstr(w, a, t) { if (wins[w]?.t === 1) msgs.push(t); else texts++; },
  raw(t) { msgs.push('RAW ' + t); },
  cells(c, cols, rows, ux, uy) { last = { c: Int32Array.from(c), cols, rows, ux, uy }; },
  level(l) { maxDepth = Math.max(maxDepth, l.depth); this.lev = l; },
  roleCombo(...a) { combos.push(a); },
  playerSelection() { const c = combos.filter(c => c[0] === +role), [r, a, g, l] = c[rnd(c.length)]; return r | a << 8 | g << 16 | l << 20; },
  glyphLayout(a) { nm = a[0]; }, askName: () => 'Bot', exit(t) { setTimeout(() => finish('exit ' + t), 50); }, rip(...a) { msgs.push('RIP ' + a.join(' | ')); },
}, { get(t, k) { if (typeof k === 'string') count(k); return t[k] || (() => {}); } });
function report() {
  if (last && !process.env.QUIET) for (let y = 0; y < 21; y++) { let l = ''; for (let x = 1; x < 80; x++) { const o = (y * last.cols + x) * 5, g = last.c[o], bg = last.c[o + 1];
    l += x === last.ux && y === last.uy ? '@' : g < nm * 2 ? 'm' : bg <= 0 ? ' ' : ' |-------||.++++#T..##<><>_|\\#{}.}  ++ '[bg] || (bg > 41 ? '^' : '?'); } console.log(l); }
  console.log(JSON.stringify({ seed, role, done, cmds, maxDepth, lev: nh.lev?.name, msgs: msgs.length, tail: msgs.slice(-4), kinds: Object.keys(calls).length }));
  const bad = msgs.filter(m => /impossible|program in disorder|RAW .*(panic|error)/i.test(m)); if (bad.length) console.log('BAD', [...new Set(bad)]);
}
process.on('unhandledRejection', e => { console.log('REJECT', seed, e?.stack || e); report(); process.exit(1); });
const M = await create({ nh, noInitialRun: true, wasmBinary: fs.readFileSync(new URL('../web/engine/nethack.wasm', import.meta.url)), locateFile: p => new URL('../web/engine/' + p, import.meta.url).pathname.slice(1), print: t => msgs.push('OUT ' + t), printErr: t => msgs.push('ERR ' + t), onExit: c => finish('onExit ' + c), preRun: [m => { m.ENV.USER = 'bot'; m.ENV.HOME = '/home/web_user'; }] });
M.FS.mkdirTree('/home/web_user'); M.FS.writeFile('/home/web_user/.nethackrc', 'OPTIONS=!tutorial,time,showexp,autopickup,pickup_types:$\n'); M.FS.mkdirTree('/play/save'); for (const f of ['perm', 'record', 'logfile', 'xlogfile']) M.FS.writeFile('/play/' + f, '');
globalThis.M = M;
try { M.callMain(['-uBot' + (wiz ? '' : ''), ...(wiz ? ['-D'] : [])]); } catch (e) { if (e?.name !== 'ExitStatus') { console.log('THROW', e?.stack || e); process.exit(1); } }
setTimeout(() => finish('timeout'), 40000);
