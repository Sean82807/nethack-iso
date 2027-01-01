// Development aid: contact sheets of every model. In the console: (await import('./js/sheet.js')).sheet('mon', 0, 60)
import { feature } from './objects.js'; import { hero } from './monsters.js';
export function sheet(kind, from = 0, n = 60, size = 100, cols = 12) {
  const w = window.nhWorld; let d = document.querySelector('#sheet'); if (!d) { d = document.createElement('div'); d.id = 'sheet'; document.body.append(d); } d.innerHTML = ''; d.style.cssText = `position:fixed;inset:0;z-index:99;background:#3a4a5a;display:grid;grid-template-columns:repeat(${cols},1fr);overflow:auto;font:10px sans-serif;text-align:center;align-content:start`; const bad = [];
  for (let i = from; i < from + n; i++) { try { let g, t; if (kind === 'mon') { if (!w.mons[i]) break; g = w.monGeo(i).geo; t = w.mons[i].name; } else if (kind === 'obj') { const o = w.objs[i]; if (!o) break; if (!o.name && !o.descr) continue; g = w.objGeo(i).geo; t = o.name || o.descr; } else if (kind === 'hero') { if (i > 25) break; g = hero(i % 13, 0, i > 12, null); t = i % 13; } else { if (i > 87) break; if (i < 12 || i > 18 && i < 23 || i > 64 && i < 79) continue; g = feature(i, w.theme).geo; t = w.cmap[i]; } const c = document.createElement('div'); c.innerHTML = `<img width=${size} height=${size} src="${w.picture(g, { size: 128 })}"><br>${t}`; d.append(c); } catch (e) { bad.push(i + ': ' + e.message); } }
  return bad;
}
