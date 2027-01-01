// Keyboard, mouse, touch and the on-screen stick.
const K = c => c.charCodeAt(0), $ = s => document.querySelector(s), LET = (x, y) => 'ykuh.lbjn'[(y + 1) * 3 + x + 1];
export function input(ui, engine, world) {
  const act = (...k) => { ui.acted(); engine.send(...k); };
  const step = (c, rep) => { if (rep && (engine.busy || engine.q.length)) return; if (!ui.posing) engine.aim(K(c)); act(c); };
  addEventListener('keydown', e => {
    if (!engine.started || engine.done && !ui.stack.length) return; const typing = e.target.tagName === 'INPUT'; if (e.metaKey || e.key === 'F5' || e.key === 'F12' || e.key === 'F11') return; if (!typing) e.preventDefault();
    if (ui.onKey(e)) return; if (typing || ['Shift', 'Control', 'Alt', 'CapsLock', 'HangulMode', 'Process'].includes(e.key)) return;
    if (!e.ctrlKey && !e.altKey) { const d = ui.keyDir(e); if (d) { if (e.shiftKey && d !== '.' && (e.key.startsWith('Arrow') || e.code.startsWith('Numpad'))) { engine.aim(K(d)); return act(d.toUpperCase()); } return step(d, e.repeat); } }
    if (e.repeat) return; if (e.key === 'Escape') return act(27); if (e.key === 'Enter') return ui.posing ? act('.') : act(10); if (e.key === ' ') return act(ui.posing ? '.' : 's');
    let c = e.key; if (c.length !== 1) return; if (!/[\x20-\x7e]/.test(c)) { const m = /^Key([A-Z])$/.exec(e.code); if (!m) return; c = e.shiftKey ? m[1] : m[1].toLowerCase(); } // Korean keyboard layout
    if (e.ctrlKey) return act(K(c) & 31); if (e.altKey) return act(K(c) | 128); if (c === 'i' && !ui.posing) return ui.bag(); act(c);
  });
  // ------------------------------------------------------------ map
  const v = $('#view'), pts = new Map(); let down, long, pinch;
  const at = e => ui.posing && world.figureAt(e.clientX, e.clientY) || world.pick(e.clientX, e.clientY); // aiming at a figure's body means its square
  const look = c => { ui.acted(); engine.send(';', { arg: { x: c.x, y: c.y, mod: 1 } }); };
  const click = c => { if (c.x < 1 || c.x > 79 || c.y < 0 || c.y > 20) return; ui.acted(); const dx = Math.sign(c.x - world.ux), dy = Math.sign(c.y - world.uy); if (!ui.posing && Math.max(Math.abs(c.x - world.ux), Math.abs(c.y - world.uy)) === 1) engine.dir = [dx, dy]; if (engine.q.length > 1) return; engine.send({ x: c.x, y: c.y, mod: 1 }); };
  v.addEventListener('contextmenu', e => e.preventDefault());
  v.addEventListener('pointerdown', e => { v.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = [Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), world.zoom]; down = null; clearTimeout(long); return; } down = { x: e.clientX, y: e.clientY, b: e.button, moved: false }; if (e.pointerType !== 'mouse') long = setTimeout(() => { if (down && !down.moved) { const c = world.pick(down.x, down.y); down = null; look(c); } }, 520); });
  v.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, e); if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; world.setZoom(pinch[1] * pinch[0] / Math.max(20, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY))); return; }
    if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y; if (down.moved || Math.hypot(dx, dy) > 9) { if (!down.moved) { down.moved = true; clearTimeout(long); down.p = world.pick(down.x, down.y); down.q = world.pan.clone(); } const a = world.pick(down.x, down.y), b = world.pick(e.clientX, e.clientY); world.pan.set(down.q.x - (b.fx - a.fx), down.q.y - (b.fy - a.fy)); ui.tip(); } return; }
    if (e.pointerType !== 'mouse' || !engine.started) return; const c = at(e), ok = c.x > 0 && c.x < 80 && c.y >= 0 && c.y < 21; world.hover.visible = ok; if (ok) { world.hover.position.set(c.x, .05, c.y); ui.tip(world.describe(c.x, c.y), e.clientX, e.clientY); } else ui.tip();
  });
  const up = e => { pts.delete(e.pointerId); clearTimeout(long); if (pinch) { if (!pts.size) pinch = null; return; } const d = down; down = null; if (!d || d.moved || !engine.started || engine.done) return; const c = at(e); d.b === 2 ? look(c) : click(c); };
  v.addEventListener('pointerup', up); v.addEventListener('pointercancel', e => { pts.delete(e.pointerId); down = null; clearTimeout(long); if (!pts.size) pinch = null; }); v.addEventListener('pointerleave', () => { world.hover.visible = false; ui.tip(); });
  v.addEventListener('wheel', e => { e.preventDefault(); world.setZoom(world.zoom * Math.exp(e.deltaY * .0011)); }, { passive: false });
  // ------------------------------------------------------------ stick: tilt towards where the hero should go on screen
  const s = $('#stick'), nub = s.firstElementChild; let id = null, tilt = null, next = 0;
  const move = e => { const r = s.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, l = Math.hypot(x, y), m = r.width * .36, k = l > m ? m / l : 1; nub.style.transform = `translate(${x * k}px,${y * k}px)`; tilt = l > r.width * .16 ? world.dirFromScreen(x, y) : null; };
  s.addEventListener('pointerdown', e => { id = e.pointerId; s.setPointerCapture(id); next = 0; move(e); }); s.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); }); const end = () => { id = null; tilt = null; nub.style.transform = ''; }; s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end);
  return now => { if (!tilt || now < next || engine.busy || engine.q.length || ui.stack.length && !ui.posing) return; const first = !next; next = now + (first ? 260 : 165); step(LET(...tilt)); };
}
