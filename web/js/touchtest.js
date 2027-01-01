// Development aid: plays with synthetic touches on a phone-sized page. In the console: await (await import('./js/touchtest.js')).touch()
import { zz, key, layer, cmd } from './devtest.js';
export async function touch() {
  const errs = []; addEventListener('error', e => errs.push(e.message)); addEventListener('unhandledrejection', e => errs.push(String(e.reason)));
  const cap = Element.prototype.setPointerCapture; Element.prototype.setPointerCapture = () => {}; // refuses made-up pointers
  const w = window.nhWorld, u = window.nhUI, V = document.querySelector('#view'), St = document.querySelector('#stick'), o = { stick: [] };
  St.hidden = false; // off by default
  const P = (el, t, x, y, id = 1) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0 }));
  const tap = async (x, y, hold = 60) => { const el = document.elementFromPoint(x, y); P(el, 'pointerdown', x, y); await zz(hold); P(el, 'pointerup', x, y); el.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true })); await zz(700); return el.id || el.className || el.tagName; };
  const esc = async () => { for (let i = 0; i < 5 && u.stack.length; i++) await key('Escape'); }, pos = () => [w.ux, w.uy], r = St.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const spot = want => { let best; for (let y = 0; y < 21; y++) for (let x = 1; x < 80; x++) { const [sx, sy] = w.project(x, .05, y), D = Math.max(Math.abs(x - w.ux), Math.abs(y - w.uy)); if (want(w.bg(x, y)) && !w.describe(x, y) && D >= 2 && D <= 6 && sx > 10 && sx < innerWidth - 10 && document.elementFromPoint(sx, sy) === V && (!best || D > best.D)) best = { x, y, sx, sy, D }; } return best; };
  for (let a = 0; a < 8; a++) { const p = pos(), dx = Math.cos(a * Math.PI / 4) * 50, dy = Math.sin(a * Math.PI / 4) * 50, want = w.dirFromScreen(dx, dy), t = w.describe(p[0] + want[0], p[1] + want[1]); P(St, 'pointerdown', cx, cy, 5); P(St, 'pointermove', cx + dx, cy + dy, 5); await zz(180); P(St, 'pointerup', cx + dx, cy + dy, 5); await zz(500); await esc(); const q = pos(); o.stick.push(`${a * 45}° want ${want} got ${[q[0] - p[0], q[1] - p[1]]} (${t || 'floor'})`); }
  { const p = pos(); P(St, 'pointerdown', cx, cy, 5); P(St, 'pointermove', cx + 50, cy + 25, 5); await zz(1500); P(St, 'pointerup', cx + 50, cy + 25, 5); await zz(300); const q = pos(); await zz(700); o.hold = { from: p, to: q, stopped: q.join() === pos().join() }; await esc(); }
  { const s = spot(b => b === 19 || b === 20); if (s) { const p = pos(); await tap(s.sx, s.sy); await zz(1500); const menu = layer().slice(0, 60); await esc(); o.tap = { from: p, want: [s.x, s.y], got: pos(), menu }; } }
  { const n = u.msgs.length, [sx, sy] = w.project(w.ux, .05, w.uy); P(V, 'pointerdown', sx, sy); await zz(750); P(V, 'pointerup', sx, sy); await zz(600); o.look = [u.msgs.slice(n), layer().slice(0, 60)]; await esc(); }
  { const z = w.zoom; P(V, 'pointerdown', 150, 350, 1); P(V, 'pointerdown', 220, 350, 2); P(V, 'pointermove', 100, 350, 1); P(V, 'pointermove', 270, 350, 2); P(V, 'pointerup', 100, 350, 1); P(V, 'pointerup', 270, 350, 2); o.pinch = [z, +w.zoom.toFixed(2)]; w.setZoom(z); }
  o.buttons = {}; for (const b of document.querySelectorAll('#acts button')) { const q = b.getBoundingClientRect(), n = u.msgs.length; await tap(q.left + q.width / 2, q.top + q.height / 2); o.buttons[b.innerText.trim()] = [u.stack.length, !!u.posing, (layer().trim().split('\n')[0] || u.msgs.slice(n).join('|')).slice(0, 50)]; await esc(); if (u.posing) await key('Escape'); }
  Element.prototype.setPointerCapture = cap; o.tap2 = tap; o.errs = errs; o.left = u.stack.length; window.__tap = tap; delete o.tap2; return o;
}
