// Development aid: drives the page like a player. In the console: Object.assign(window, await import('./js/devtest.js'))
export const zz = ms => new Promise(r => setTimeout(r, ms));
export const key = async (k, o = {}) => { dispatchEvent(new KeyboardEvent('keydown', { key: k, code: '', bubbles: true, ...o })); await zz(120); };
export const typ = async s => { const i = document.querySelector('.panel input'); if (!i) return; i.value = s; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await zz(500); };
export const layer = () => document.querySelector('#layer').innerText;
export const last = (n = 3) => window.nhUI.msgs.slice(-n).join('|');
export const cmd = async (k, ...answers) => { window.nhUI.command(k); await zz(350); for (const a of answers) { if (document.querySelector('.panel input')) await typ(a); else await key(a); await zz(200); } return last(); };
export const resume = async n => { [...document.querySelectorAll('#title .save .btn')].find(b => b.textContent.startsWith(n))?.click(); await zz(3000); return last(); };
export const begin = async (name, role) => { const i = document.querySelector('#title input:not([type=checkbox])'); i.value = name; [...document.querySelectorAll('#title .btn')].at(-1).click(); await zz(1200); const r = [...document.querySelectorAll('#pick .opts button')]; r[role]?.click(); await zz(300); [...document.querySelectorAll('#pick .btn')].at(-1)?.click(); await zz(2500); for (let i = 0; i < 4 && window.nhUI.stack.length; i++) { await key('Escape'); await zz(300); } return last(); };
export const go = async re => { await cmd('^v', '?'); const b = [...document.querySelectorAll('.panel button.row')].find(x => re.test(x.innerText)); if (!b) return 'none'; b.click(); await zz(1300); for (let k = 0; k < 4 && window.nhUI.stack.length; k++) { await key('Escape'); await zz(300); } await cmd('^f'); await zz(500); return last(1); };
// random play through the real page: keys, clicks on the map, buttons in dialogs
export const soak = async (ms = 50000) => {
  const R = n => Math.random() * n | 0, pickOf = a => a[R(a.length)], t0 = performance.now(), w = window.nhWorld, u = window.nhUI, e = window.nhEngine; let n = 0, stuck = 0, lastT = ''; const seen = new Set();
  while (performance.now() - t0 < ms && !e.done) {
    n++; const b = [...document.querySelectorAll('#layer .back:last-child button')].filter(b => !/✕/.test(b.textContent)), q = layer();
    if (u.stack.length) { seen.add(q.split('\n')[0].slice(0, 50)); if (/Die\?/.test(q)) await key('n'); else if (/Really (quit|save)|Save bones/.test(q)) await key('n'); else if (document.querySelector('.panel input')) await typ(pickOf(['', 'a', 'Elbereth'])); else if (b.length && R(3)) pickOf(b).click(); else await key('Escape'); }
    else if (!document.querySelector('#dirs').hidden) await key(pickOf([...'hjklyubn.<>']));
    else if (u.posing) { await key(pickOf([...'hjklyubn'])); await key('.'); }
    else { const r = R(12); if (r < 6) await key(pickOf([...'hjklyubn'])); else if (r < 8) e.send({ x: Math.max(1, Math.min(79, w.ux + R(13) - 6)), y: Math.max(0, Math.min(20, w.uy + R(9) - 4)), mod: 1 }); else if (r < 9) await go(pickOf([/oracle/, /bigrm/, /minetn/, /medusa/, /castle/, /valley/, /juiblex/, /wizard1/, /soko1/, /rogue/, /Wiz-goal/, /tower2/])); else if (r < 10) await cmd('^g', pickOf([...'abcdefhijklmnopqrstuvwxyzABCDEFGHJKLMNOPQRSTUVWXYZ&;:'])); else await cmd(pickOf([',', 'e', 'q', 'r', 'z', 'w', 'W', 'T', 'P', 'd', 's', '^d', 't', 'f', 'Z', 'o', 'c', 'i', '#pray', '#loot', '#dip', 'E', 'a', ';', ':', '^o', '^x', '\\', '+'])); }
    const T = e.st[16] + layer() + last(1); stuck = T === lastT ? stuck + 1 : 0; lastT = T; if (stuck > 40) break; await zz(25);
  }
  return JSON.stringify({ n, turns: e.st[16], lev: e.st[20], hp: e.st[18], stuck, done: !!e.done, prompts: [...seen].slice(0, 40), last: last(3), q: e.q.length, layer: layer().slice(0, 200) });
};
