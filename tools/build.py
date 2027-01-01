#!/usr/bin/env python
"""Build the NetHack 5.0.1 engine to WebAssembly.

  python tools/build.py host     build/run makedefs, gather the Lua levels -> data
  python tools/build.py engine   compile the game and the web window port -> web/engine/
  python tools/build.py          both

Needs an activated Emscripten SDK; its folder is read from EMSDK or defaults to ~/Codes/emsdk.
"""
import os, sys, subprocess, shutil, glob, hashlib
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENG = os.path.join(ROOT, 'engine')
BLD = os.path.join(ROOT, 'build')
EMSDK = os.environ.get('EMSDK') or os.path.join(os.path.expanduser('~'), 'Codes', 'emsdk')
EMCC = [sys.executable, '-E', os.path.join(EMSDK, 'upstream', 'emscripten', 'emcc.py')]
ENV = dict(os.environ, EM_CONFIG=os.path.join(EMSDK, '.emscripten'), PYTHONIOENCODING='utf-8')
NODE = shutil.which('node')

DEFS = ['-DCROSS_TO_WASM', '-DNOTTYGRAPHICS', '-DWEB_GRAPHICS', '-DDEFAULT_WINDOW_SYS="web"',
        '-DHACKDIR="/nethack"', '-DVAR_PLAYGROUND="/play"', '-DSYSCF', '-DSYSCF_FILE="/nethack/sysconf"',
        '-DNOMAIL', '-DNOSHELL', '-DNOSUSPEND', '-DNOCRASHREPORT', '-DNOPANICTRACE', '-DNO_SIGNAL',
        '-DCONFIG_ERROR_SECURE=FALSE',
        # the C library's stubs know no users; win/web/winweb.c has the one local player
        '-Dgetpwuid=web_getpwuid', '-Dgetpwnam=web_getpwnam']
LUA = os.path.join(ENG, 'nhlua', 'lua', 'src')
CFLAGS = ['-std=gnu99', '-w', '-I' + os.path.join(ENG, 'include'), '-I' + LUA] + DEFS

GAME = '''allmain alloc apply artifact attrib ball bones botl calendar cfgfiles cmd coloratt date dbridge decl detect
dig display dlb do do_name do_wear dog dogmove dokick dothrow drawing dungeon earlyarg eat end engrave exper
explode extralev files fountain getpos glyphs hack hacklib hackperm iactions insight invent isaac64 light lock
mail makemon mcastu mdlib mhitm mhitu minion mklev mkmap mkmaze mkobj mkroom mon mondata monmove monst mplayer
mthrowu muse music nhlobj nhlsel nhlua nhmd4 o_init objects objnam options pager pickup pline polyself potion
pray priest quest questpgr read rect region report restore revision rip rnd role rumors save selvar sfbase
sfstruct shk shknam sit sounds sp_lev spell stairs steal steed strutil symbols sys teleport timeout topten
track trap u_init uhitm utf8map vault version vision weapon were wield windows wizard wizcmds worm worn write
zap'''.split()
LUASRC = '''lapi lcode lctype ldebug ldo ldump lfunc lgc llex lmem lobject lopcodes lparser lstate lstring ltable
ltm lundump lvm lzio lauxlib lbaselib lcorolib ldblib liolib lmathlib loadlib loslib lstrlib ltablib lutf8lib
linit'''.split()


def run(cmd, cwd=None):
    r = subprocess.run(cmd, cwd=cwd, env=ENV, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode:
        raise SystemExit('FAILED: %s\n%s%s' % (' '.join(cmd[-6:]), r.stdout[-3000:], r.stderr[-6000:]))
    return r.stdout + r.stderr


def compile_all(srcs, outdir, flags):
    os.makedirs(outdir, exist_ok=True)
    hdr = max(os.path.getmtime(h) for h in glob.glob(os.path.join(ENG, 'include', '*.h')))
    tag = hashlib.md5(' '.join(flags).encode()).hexdigest()[:6]
    objs, todo = [], []
    for s in srcs:
        o = os.path.join(outdir, os.path.splitext(os.path.basename(s))[0] + '.' + tag + '.o')
        objs.append(o)
        if not os.path.exists(o) or os.path.getmtime(o) < max(hdr, os.path.getmtime(s)):
            todo.append((s, o))
    with ThreadPoolExecutor(max_workers=max(2, (os.cpu_count() or 4) - 2)) as ex:
        list(ex.map(lambda t: run(EMCC + flags + ['-c', t[0], '-o', t[1]]), todo))
    print('  compiled %d of %d' % (len(todo), len(srcs)))
    return objs


def link_tool(name, srcs):
    objs = compile_all(srcs, os.path.join(BLD, 'host'), CFLAGS + ['-O1'])
    out = os.path.join(BLD, 'host', name + '.js')
    run(EMCC + objs + ['-o', out, '-sNODERAWFS=1', '-sEXIT_RUNTIME=1', '-sALLOW_MEMORY_GROWTH=1', '-sSTACK_SIZE=1MB'])
    return lambda *a, cwd: run([NODE, out] + list(a), cwd=cwd)


def host():
    e = lambda *p: os.path.join(ENG, *p)
    makedefs = link_tool('makedefs', [e('util', 'makedefs.c'), e('util', 'panic.c')]
                         + [e('src', x + '.c') for x in ('monst', 'objects', 'date', 'alloc', 'hacklib')])
    for flag in '-d', '-r', '-h', '-1', '-2', '-3':
        makedefs(flag, cwd=e('dat'))
    # the read-only playground
    pg = os.path.join(BLD, 'nethack')
    shutil.rmtree(pg, ignore_errors=True)
    os.makedirs(pg)
    names = '''bogusmon data engrave epitaph rumors oracles cmdhelp help hh history keyhelp opthelp optmenu
      usagehlp wizhelp symbols tribute license'''.split()
    levels = glob.glob(e('dat', '*.lua'))
    for f in [e('dat', n) for n in names] + levels:
        shutil.copy2(f, pg)
    shutil.copy2(os.path.join(ENG, 'win', 'web', 'sysconf'), pg)
    print('data files: %d (%d in Lua)' % (len(os.listdir(pg)), len(levels)))


def engine(debug=False):
    e = lambda *p: os.path.join(ENG, *p)
    srcs = [e('src', g + '.c') for g in GAME] + [e('sys', 'share', 'posixregex.c'), e('sys', 'unix', 'unixmain.c'),
            e('sys', 'unix', 'unixunix.c'), e('win', 'web', 'winweb.c'), e('win', 'web', 'webrecover.c')] \
        + [os.path.join(LUA, x + '.c') for x in LUASRC]
    opt = ['-O1', '-g2'] if debug else ['-O2']
    objs = compile_all(srcs, os.path.join(BLD, 'debug' if debug else 'game'), CFLAGS + opt)
    out = os.path.join(BLD, 'debug') if debug else os.path.join(ROOT, 'web', 'engine')
    os.makedirs(out, exist_ok=True)
    print(run(EMCC + objs + opt + ['-o', os.path.join(out, 'nethack.mjs'),
        '-sMODULARIZE=1', '-sEXPORT_ES6=1', '-sEXPORT_NAME=createNetHack', '-sENVIRONMENT=web,node',
        '-sASYNCIFY=1', '-sASYNCIFY_STACK_SIZE=262144', '-sSTACK_SIZE=1MB', '-sALLOW_MEMORY_GROWTH=1',
        '-sINVOKE_RUN=0', '-sEXIT_RUNTIME=1', '-sFORCE_FILESYSTEM=1', '-lidbfs.js',
        '-sASSERTIONS=' + ('2' if debug else '0'),
        '-sEXPORTED_FUNCTIONS=_main,_malloc,_free,_web_recover',
        '-sEXPORTED_RUNTIME_METHODS=FS,IDBFS,callMain,UTF8ToString,stringToUTF8,HEAP32,ENV,lengthBytesUTF8',
        '--preload-file', os.path.join(BLD, 'nethack') + '@/nethack']))
    for f in os.listdir(out):
        if f.startswith('nethack'):
            print('  %-16s %8d KB' % (f, os.path.getsize(os.path.join(out, f)) // 1024))


what = sys.argv[1:] or ['host', 'engine']
if 'host' in what: host()
if 'engine' in what: engine()
if 'debug' in what: engine(True)
