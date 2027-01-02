import { World } from './world.js';
import { UI } from './ui.js';
import { Engine } from './engine.js';
import { input } from './input.js';
import { sfx } from './sfx.js';

const load = document.createElement('div'); load.id = 'load'; load.innerHTML = '던전을 깨우는 중<i></i>'; document.body.append(load);
const fail = e => { console.error(e); load.style.opacity = 1; if (!load.isConnected) document.body.append(load); load.innerHTML = '<p>문제가 생겨 멈췄습니다.<br><small style="font-size:13px;color:#a99bb0"></small></p><button class="btn">다시 불러오기</button>'; load.querySelector('small').textContent = e?.message || e; load.querySelector('button').onclick = () => location.reload(); };
addEventListener('unhandledrejection', e => { if (e.reason?.name !== 'ExitStatus') fail(e.reason); else e.preventDefault(); });

const ui = new UI(), world = new World(document.querySelector('#view')), engine = new Engine(ui, world); ui.world = world; ui.engine = engine; ui.sfx = n => ui.opt.sound && sfx(n);
Object.assign(window, { nhWorld: world, nhEngine: engine, nhUI: ui }); // for debugging and tests
const tick = input(ui, engine, world); let last = performance.now(), mm = 0;
world.onHeroModel = geo => ui.portrait(geo); world.onCells = () => { mm = 1; }; world.onView = () => ui.view();
const frame = now => { requestAnimationFrame(frame); tick(now); world.frame((now - last) / 1000); last = now; if (mm && engine.started) { mm = 0; ui.minimap(); } };
addEventListener('resize', () => { world.resize(); if (engine.lay) ui.hud(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && engine.started && !engine.done) engine.hide(); });

// a small floating hall for the title
function stage() { const c = new Int32Array(80 * 21 * 5).fill(-1); for (let y = 6; y < 15; y++) for (let x = 36; x < 45; x++) { const i = (y * 80 + x) * 5, W = x === 36 || y === 6, far = x === 44 || y === 14; c[i + 3] = 3; c[i + 1] = far && (x + y) % 3 === 0 ? -1 : W ? (x === 36 && y === 6 ? 3 : x === 36 ? 1 : 2) : x === 38 && y === 8 ? 27 : x === 42 && y === 8 ? 31 : 19; } world.setCells(c, 40, 10); }
try {
  stage(); world.setZoom(8); requestAnimationFrame(frame);
  await engine.boot(p => load.querySelector('i')?.style.setProperty('--p', p)); load.style.opacity = 0; setTimeout(() => load.remove(), 500);
  world.showHero(11, 0, true); if (innerWidth > 760) { world.offX = 1.6; world.offZ = -1.6; } else { world.offX = world.offZ = 1.2; }
  const [name, flags, tutorial] = await ui.title(engine.heroes()); world.offX = world.offZ = 0; world.setZoom(11.5);
  const wait = setInterval(() => { if (engine.lay && engine.lev) { clearInterval(wait); ui.hud(); } }, 40); engine.start(name, flags, tutorial);
} catch (e) { fail(e); }
