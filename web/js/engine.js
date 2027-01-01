// The page's half of the window port (engine/win/web/winweb.c): receives everything the C game
// draws or says and answers when it asks.
import create from '../engine/nethack.mjs';
const K = c => c.charCodeAt(0);
export const OPTIONS = `OPTIONS=showexp,time,runmode:walk,mention_walls,pickup_types:$,autopickup,!splash_screen,!tips,msghistory:60
OPTIONS=disclose:yi ya yv yg yc yo
OPTIONS=cond_held,cond_trap,cond_tethered,cond_paralyzed,cond_sleep,cond_unconscious,cond_woundedlegs,cond_slip,cond_ice,cond_submerged,cond_holding
BIND=mouse1:mouseaction`;

export class Engine {
  constructor(ui, world) { this.ui = ui; this.world = world; this.q = []; this.wins = {}; this.ext = []; this.mons = []; this.objs = []; this.cmap = []; this.roles = [[], [], [], []]; this.combos = []; this.inv = []; this.st = {}; this.dir = null; this.lines = 0; this.nh = this.port(); }
  // keys are numbers or characters; {arg} entries answer the prompts of the command before them
  send(...ks) { for (const k of ks) this.q.push(typeof k === 'string' ? K(k) : k); this.pump(); }
  pump() { if (this.wait && this.q.length) { const w = this.wait, k = this.take(this.top); if (k === undefined) return; this.wait = null; w(k); } }
  take(top) { while (this.q.length) { let k = this.q.shift(); if (k?.ext) continue; if (k && k.arg !== undefined) { if (top) continue; k = typeof k.arg === 'string' ? K(k.arg) : k.arg; } return k; } }
  get busy() { return !this.wait; }
  async boot(progress) {
    const nh = this.nh; this.M = await create({ nh, noInitialRun: true, locateFile: p => new URL('../engine/' + p, import.meta.url).href, print: t => console.log(t), printErr: t => console.warn(t), onExit: () => this.over(), setStatus: s => { const m = /(\d+)\/(\d+)/.exec(s); if (m) progress(m[1] / m[2] * 100); },
      preRun: [m => { m.ENV.USER = 'player'; m.ENV.HOME = '/home/web_user'; }] });
    this.M.IDBFS.quit = () => {}; // the runtime would close the database under the last save when the game ends
    const F = this.M.FS; F.mkdirTree('/play'); this.idb = false; try { F.mount(this.M.IDBFS, {}, '/play'); await this.sync(true); this.idb = true; } catch (e) { console.warn('no persistent storage', e); }
    F.mkdirTree('/play/save'); for (const f of ['perm', 'record', 'logfile', 'xlogfile']) if (!F.analyzePath('/play/' + f).exists) F.writeFile('/play/' + f, '');
  }
  sync(load) { return new Promise((ok, no) => this.M.FS.syncfs(load, e => e ? no(e) : ok())); }
  persist() { if (!this.idb) return; if (this.syncing) { this.again = true; return; } this.syncing = this.sync(false).catch(e => console.warn('save sync', e)).then(() => { this.syncing = null; if (this.again) { this.again = false; this.persist(); } }); }
  heroes() { const F = this.M.FS, s = new Map(); for (const f of F.readdir('/play/save')) if (/^0\w/.test(f)) s.set(f.slice(1).replace(/\.\w+$/, ''), F.stat('/play/save/' + f).mtime); for (const f of F.readdir('/play')) { const m = /^0(\w+)\.0$/.exec(f); if (m && !s.has(m[1])) s.set(m[1], F.stat('/play/' + f).mtime); } return [...s].sort((a, b) => b[1] - a[1]).map(([name, t]) => ({ name, t })); }
  forget(name) { const F = this.M.FS; for (const d of ['/play/save/', '/play/']) for (const f of F.readdir(d)) if (f === '0' + name || f.startsWith('0' + name + '.')) F.unlink(d + f); this.persist(); }
  start(name, flags = [], tutorial = false) {
    const M = this.M, F = M.FS, base = '0' + (flags.includes('-D') ? 'wizard' : name); // debug mode renames the hero
    if (F.analyzePath('/play/' + base + '.0').exists) { // the last session ended without saving
      const n = M.lengthBytesUTF8(base) + 1, p = M._malloc(n); M.stringToUTF8(base, p, n); let r = 1; try { r = M._web_recover(p); } catch (e) { console.warn('recover', e); } M._free(p);
      if (r) for (const f of F.readdir('/play')) if (f.startsWith(base + '.')) F.unlink('/play/' + f);
    }
    F.writeFile('/home/web_user/.nethackrc', `${OPTIONS}\nOPTIONS=${tutorial ? '' : '!'}tutorial\n`);
    this.started = true; try { M.callMain(['-u' + name, ...flags]); } catch (e) { if (e?.name !== 'ExitStatus') throw e; }
  }
  async over() { if (this.done) return; this.done = true; this.persist(); while (this.syncing) await this.syncing; this.ui.ended(this.bye); }
  hide() { if (this.wait && this.top) { const w = this.wait; this.wait = null; w(-2); } else this.persist(); } // checkpoint: the page may never come back

  port() {
    const self = this, { ui, world } = this;
    return {
      init() {}, exit(s) { self.bye = s; }, persist: () => self.persist(), bell: () => ui.sfx?.('bell'),
      winCreate(w, type) { self.wins[w] = { type, lines: [], items: [] }; }, winClear(w) { const o = self.wins[w]; if (o) { o.lines = []; o.items = []; } }, winDestroy(w) { delete self.wins[w]; },
      putstr(w, attr, t) { const o = self.wins[w]; if (o?.type === 1) { if (attr === -1) ui.log(t, true); else { ui.log(t); self.react(t); } } else o?.lines.push([attr, t]); },
      async winDisplay(w, block) { const o = self.wins[w]; if (!o || o.type < 3) return; if (o.type === 3) { if (block) await ui.pause(); return; } if (o.lines.length) await ui.text(o.lines); },
      menuStart(w) { self.wins[w].items = []; }, menuAdd(w, i) { self.wins[w].items.push(i); }, menuEnd(w, p) { self.wins[w].prompt = p; }, menuSelect: (w, how) => ui.menu(self.wins[w].items, self.wins[w].prompt, how),
      cells(a, c, r, ux, uy) { world.setCells(a, ux, uy); }, level(l) { const p = self.lev; self.lev = l; world.setLevel(l); if (!p || p.dnum !== l.dnum || p.dlevel !== l.dlevel) ui.place(l); }, hero(h) { world.setHero(h); self.heroInfo = h; }, cursor(x, y) { self.cur = { x, y }; },
      poskey(top) { self.top = top; const k = self.take(top); if (k !== undefined) return k; ui.ready(top, self.cur); return new Promise(ok => { self.wait = ok; }); },
      async yn(q, r, d) { const k = self.takeArg(/direction|\?\*/.test(q)); if (k !== undefined) { ui.answered(q, k); self.note(q, k); return { ch: k }; } self.q.length = 0; const a = await ui.ask(q, r, d); self.note(q, a.ch); return a; },
      async getlin(q) { self.q.length = 0; return ui.line(q); }, async extCmd() { const k = self.q[0]; if (k?.ext) { self.q.shift(); return self.ext.findIndex(e => e?.name === k.ext); } return ui.extCmd(self.ext); }, extDef(i, name, desc, key, flags) { self.ext[i] = { name, desc, key, flags }; },
      delay: () => new Promise(ok => setTimeout(ok, 32)), prevMessages: () => ui.history(), raw(t) { if (t.trim()) ui.log(t); }, waitSynch: () => ui.pause(), askName: () => 'Hero',
      roleDef(kind, i, a, b, c) { self.roles[kind][i] = { a, b, c }; }, roleCombo(...a) { self.combos.push(a); }, playerSelection: () => ui.chooseHero(self.roles, self.combos),
      status(f, t, c, p) { self.st[f] = t; if (f === 18) self.hp(parseInt(t, 10)); }, condition(m) { self.st.cond = m; }, statusEnable() {}, statusFlush: () => ui.status(self.st),
      invBegin() { self.ni = []; }, invItem(l, name, glyph, cls, worn, quan) { self.ni.push({ l: String.fromCharCode(l), name, glyph, cls, worn, quan }); }, invEnd() { self.inv = self.ni; ui.inventory?.(self.inv); },
      rip: (...a) => { self.dead = a; ui.rip(...a); }, glyphLayout(a) { self.lay = a; }, defMon(i, name, cls, color, size, f1, f2, lvl, male, fem) { self.mons[i] = { name, cls, color, size, f1, f2, lvl, male, fem }; }, defObj(i, name, descr, cls, color, mat, skill) { self.objs[i] = { name, descr, cls, color, mat, skill }; },
      defCmap(i, t) { self.cmap[i] = t; if (i === 0) { world.setDefs(self.lay, self.mons, self.objs); world.cmap = self.cmap; } },
    };
  }
  takeArg(typed) { while (this.q.length) { const k = this.q.shift(); if (k?.arg !== undefined) return typeof k.arg === 'string' ? K(k.arg) : k.arg; if (typed && typeof k === 'number') return k; } }
  note(q, ch) { if (/direction/i.test(q)) this.aim(ch); }
  aim(k) { const i = 'hykulnjb'.indexOf(String.fromCharCode(k).toLowerCase()); if (i >= 0) this.dir = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]][i]; }
  hp(n) { const o = this.lastHp; this.lastHp = n; if (o === undefined || isNaN(n)) return; if (n < o) { this.world.hurt(o - n); this.ui.float('hero', '-' + (o - n), '#ff5a4a'); this.ui.sfx?.('hurt'); } else if (n - o > 2) { this.world.heal(); this.ui.float('hero', '+' + (n - o), '#7dffb0'); } }
  // body language for what the message window says
  react(t) {
    const w = this.world, u = this.ui;
    if (/^You (kill|destroy)|is (killed|destroyed)|dies|\bkills\b/.test(t)) { w.killAt = w.t; if (this.dir) w.heroLunge(...this.dir); u.sfx?.('kill'); }
    else if (/^You (hit|bite|kick|strike|smite|slash|claw|butt|touch|bash|begin bashing)|^You .*(strike|backstab)/i.test(t)) { if (this.dir) w.heroLunge(...this.dir); u.sfx?.('hit'); }
    else if (/^You (miss|swing)|thin air/.test(t)) { if (this.dir) { w.lunge(w.ents.get('hero'), ...this.dir); const e = w.entAt(w.ux + this.dir[0], w.uy + this.dir[1]); if (e) u.float(e, 'miss', '#cfc6dc'); } u.sfx?.('miss'); }
    else if (/(bites|hits|stings|claws|kicks|butts|touches|swings|thrusts|misses|slashes|strikes|engulfs|just misses)( |!|\.|$)/.test(t) && !/^You /.test(t)) { const e = w.monLunge(t); if (e && /misses/.test(t)) { u.float('hero', 'miss', '#cfc6dc'); u.sfx?.('miss'); } }
    else if (/^Welcome to experience level/.test(t)) { w.sparks(w.ux, .3, w.uy, 0xffd060, 60, 2.4, 1.1, 2); u.float('hero', 'LEVEL UP', '#ffd76a'); u.sfx?.('level'); }
    else if (/^(\$|[a-zA-Z#]) - |gold piece/.test(t)) u.sfx?.('pick'); else if (/door (opens|closes)|WHAMM|crashes open/i.test(t)) u.sfx?.('door');
  }
}
