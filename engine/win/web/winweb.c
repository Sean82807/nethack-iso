/* NetHack 3.6  winweb.c - window port for a browser front end */
/* nethack-iso, 2026.  NetHack may be freely redistributed.  See license for details. */

/*
 * The game itself is the unmodified 3.6.7 core compiled to WebAssembly.
 * This file implements struct window_procs by forwarding to a JavaScript
 * object, Module.nh.  Calls that wait for the player are EM_ASYNC_JS, so
 * Asyncify suspends the C stack until the page answers.
 *
 * Nothing here changes game rules, and nothing the hero could not know is
 * handed to the page: see web_sync_map().
 */

#include "hack.h"
#include "func_tab.h"
#include "dlb.h"
#include <emscripten.h>

/* ---------------------------------------------------------------- JS side */
/* clang-format off */
EM_JS(void, js_init, (void), { Module.nh.init(); });
EM_JS(void, js_exit, (const char *s), { Module.nh.exit(s ? UTF8ToString(s) : ""); });
EM_JS(void, js_win_create, (int w, int type), { Module.nh.winCreate(w, type); });
EM_JS(void, js_win_clear, (int w), { Module.nh.winClear(w); });
EM_JS(void, js_win_destroy, (int w), { Module.nh.winDestroy(w); });
EM_JS(void, js_putstr, (int w, int attr, const char *s), { Module.nh.putstr(w, attr, UTF8ToString(s)); });
EM_ASYNC_JS(void, js_win_display, (int w, int blocking), { await Module.nh.winDisplay(w, !!blocking); });
EM_JS(void, js_menu_start, (int w), { Module.nh.menuStart(w); });
EM_JS(void, js_menu_add, (int w, int idx, int glyph, int ch, int gch, int attr, const char *s, int sel, int selectable), {
    Module.nh.menuAdd(w, { idx: idx, glyph: glyph, ch: ch, gch: gch, attr: attr, text: UTF8ToString(s),
                           selected: !!sel, selectable: !!selectable });
});
EM_JS(void, js_menu_end, (int w, const char *s), { Module.nh.menuEnd(w, s ? UTF8ToString(s) : ""); });
/* resolves to a malloc'd int array: [n, idx, count, idx, count, ...] */
EM_ASYNC_JS(int *, js_menu_select, (int w, int how), {
    const picks = await Module.nh.menuSelect(w, how);
    const n = picks ? picks.length : -1;
    const p = _malloc(4 + 8 * Math.max(n, 0));
    HEAP32[p >> 2] = n;
    for (let i = 0; i < n; i++) {
        HEAP32[(p >> 2) + 1 + 2 * i] = picks[i].idx;
        HEAP32[(p >> 2) + 2 + 2 * i] = picks[i].count === undefined ? -1 : picks[i].count;
    }
    return p;
});
EM_JS(void, js_cells, (int *p, int cols, int rows, int ux, int uy), {
    Module.nh.cells(HEAP32.subarray(p >> 2, (p >> 2) + cols * rows * 5), cols, rows, ux, uy);
});
EM_JS(void, js_level, (int dnum, int dlevel, int depth, int flags, const char *dname), {
    Module.nh.level({ dnum: dnum, dlevel: dlevel, depth: depth, flags: flags, name: UTF8ToString(dname) });
});
EM_JS(void, js_hero, (int role, int race, int female, int poly, int wep, int shield, int helm, int cloak, int armor, int st), {
    Module.nh.hero({ role: role, race: race, female: !!female, poly: poly, wep: wep, shield: shield, helm: helm,
                     cloak: cloak, armor: armor, st: st });
});
EM_JS(void, js_cursor, (int x, int y), { Module.nh.cursor(x, y); });
EM_ASYNC_JS(int, js_poskey, (int *x, int *y, int *mod, int top), {
    const k = await Module.nh.poskey(!!top);
    if (typeof k === "number") return k;
    HEAP32[x >> 2] = k.x; HEAP32[y >> 2] = k.y; HEAP32[mod >> 2] = k.mod;
    return 0;
});
EM_ASYNC_JS(int, js_yn, (const char *q, const char *resp, int def, long *count), {
    const r = await Module.nh.yn(UTF8ToString(q), resp ? UTF8ToString(resp) : null, def);
    if (r.count !== undefined) HEAP32[count >> 2] = r.count;
    return r.ch;
});
EM_ASYNC_JS(void, js_getlin, (const char *q, char *buf, int max), {
    const s = await Module.nh.getlin(UTF8ToString(q));
    stringToUTF8(s === null ? String.fromCharCode(27) : s.replace(/[^\x20-\x7e]/g, "?"), buf, max);
});
EM_ASYNC_JS(int, js_ext_cmd, (void), { return await Module.nh.extCmd(); });
EM_JS(void, js_ext_def, (int i, const char *name, const char *desc, int key, int fl), {
    Module.nh.extDef(i, UTF8ToString(name), UTF8ToString(desc), key, fl);
});
EM_ASYNC_JS(void, js_delay, (void), { await Module.nh.delay(); });
EM_JS(void, js_bell, (void), { Module.nh.bell(); });
EM_JS(void, js_prevmsg, (void), { Module.nh.prevMessages(); });
EM_JS(void, js_raw, (const char *s, int bold), { Module.nh.raw(UTF8ToString(s), !!bold); });
EM_ASYNC_JS(void, js_wait, (void), { await Module.nh.waitSynch(); });
EM_ASYNC_JS(void, js_askname, (char *buf, int max), { stringToUTF8(await Module.nh.askName(), buf, max); });
EM_JS(void, js_role_def, (int kind, int i, const char *a, const char *b, const char *c), {
    Module.nh.roleDef(kind, i, UTF8ToString(a), b ? UTF8ToString(b) : "", c ? UTF8ToString(c) : "");
});
EM_JS(void, js_role_combo, (int r, int rc, int g, int a), { Module.nh.roleCombo(r, rc, g, a); });
/* resolves to role | race<<8 | gend<<16 | align<<20, or -1 to quit */
EM_ASYNC_JS(int, js_player_selection, (void), { return await Module.nh.playerSelection(); });
EM_JS(void, js_status, (int fld, const char *s, int color, int percent), { Module.nh.status(fld, UTF8ToString(s), color, percent); });
EM_JS(void, js_condition, (int mask), { Module.nh.condition(mask); });
EM_JS(void, js_status_enable, (int fld, int on), { Module.nh.statusEnable(fld, !!on); });
EM_JS(void, js_status_flush, (void), { Module.nh.statusFlush(); });
EM_JS(void, js_inv, (int ilet, const char *s, int glyph, int cls, int worn, int quan), {
    if (ilet < 0) Module.nh.invBegin();
    else if (ilet === 0) Module.nh.invEnd();
    else Module.nh.invItem(ilet, UTF8ToString(s), glyph, cls, worn, quan);
});
EM_JS(void, js_rip, (const char *name, int gold, const char *killer, int year), {
    Module.nh.rip(UTF8ToString(name), gold, UTF8ToString(killer), year);
});
EM_JS(void, js_def_layout, (int *p, int n), { Module.nh.glyphLayout(Array.from(HEAP32.subarray(p >> 2, (p >> 2) + n))); });
EM_JS(void, js_def_mon, (int i, const char *name, int cls, int color, int size, int f1, int f2, int lvl), {
    Module.nh.defMon(i, UTF8ToString(name), cls, color, size, f1 >>> 0, f2 >>> 0, lvl);
});
EM_JS(void, js_def_obj, (int i, const char *name, const char *descr, int cls, int color, int mat, int skill), {
    Module.nh.defObj(i, UTF8ToString(name), descr ? UTF8ToString(descr) : "", cls, color, mat, skill);
});
EM_JS(void, js_def_cmap, (int i, const char *expl, int color), { Module.nh.defCmap(i, UTF8ToString(expl), color); });
EM_JS(void, js_persist, (void), { Module.nh.persist(); });
/* clang-format on */

/* ---------------------------------------------------------------- windows */
#define MAXWEBWIN 40

struct webwin {
    int type; /* 0: slot is free */
    int nitems, maxitems;
    anything *ids;
};
static struct webwin wins[MAXWEBWIN];

/* one map location as sent to the page */
struct webcell {
    int glyph; /* what is displayed */
    int bg;    /* known dungeon feature underneath (cmap index), -1: unknown */
    int under; /* remembered object or trap glyph under a displayed monster */
    int flags; /* CF_xxx */
    int id;    /* monster id, for animating movement; 0: none */
};
#define CF_SEE 0x01
#define CF_LIT 0x02
#define CF_PILE 0x04
#define CF_PEACEFUL 0x08
#define CF_TAME 0x10
#define CF_HERO 0x20
#define CF_HORIZ 0x40 /* door or drawbridge spans a horizontal wall */

static struct webcell cells[ROWNO][COLNO];
static int gbuf_web[ROWNO][COLNO]; /* last print_glyph() per location */
static int known_bg[ROWNO][COLNO];
static d_level known_lev = { -1, -1 };
static boolean defs_sent = FALSE;
static int last_ckpt_dnum = -1, last_ckpt_dlev = -1;
static long last_ckpt_move = -1L;


/* monster, object and symbol tables; object appearances are shuffled per
   game, so this has to wait until the game has been started or restored */
static void
send_defs()
{
    int i;
    int lay[] = { NUMMONS, NUM_OBJECTS, GLYPH_MON_OFF, GLYPH_PET_OFF, GLYPH_INVIS_OFF, GLYPH_DETECT_OFF,
                  GLYPH_BODY_OFF, GLYPH_RIDDEN_OFF, GLYPH_OBJ_OFF, GLYPH_CMAP_OFF, GLYPH_EXPLODE_OFF,
                  GLYPH_ZAP_OFF, GLYPH_SWALLOW_OFF, GLYPH_WARNING_OFF, GLYPH_STATUE_OFF, MAX_GLYPH,
                  CORPSE, STATUE, BOULDER, GOLD_PIECE };

    js_def_layout(lay, SIZE(lay));
    for (i = 0; i < NUMMONS; i++)
        js_def_mon(i, mons[i].mname, mons[i].mlet, mons[i].mcolor, mons[i].msize, (int) mons[i].mflags1,
                   (int) mons[i].mflags2, mons[i].mlevel);
    for (i = 0; i < NUM_OBJECTS; i++) {
        const char *nm = OBJ_NAME(objects[i]), *ds = OBJ_DESCR(objects[i]);

        /* an unidentified type is known to the page by appearance only */
        js_def_obj(i, (ds && !objects[i].oc_name_known) ? "" : (nm ? nm : ""), ds, objects[i].oc_class,
                   objects[i].oc_color, objects[i].oc_material, objects[i].oc_skill);
    }
    for (i = 0; i < MAXPCHARS; i++)
        js_def_cmap(i, defsyms[i].explanation, defsyms[i].color);
    defs_sent = TRUE;
}

static void
send_level()
{
    int f = 0;

    if (Inhell) f |= 0x1;
    if (u.uz.dnum == mines_dnum) f |= 0x2;
    if (In_sokoban(&u.uz)) f |= 0x4;
    if (In_quest(&u.uz)) f |= 0x8;
    if (Is_knox(&u.uz)) f |= 0x10;
    if (In_endgame(&u.uz)) f |= 0x20;
    if (u.uz.dnum == tower_dnum || On_W_tower_level(&u.uz)) f |= 0x40;
    if (Is_medusa_level(&u.uz)) f |= 0x80;
    if (Is_juiblex_level(&u.uz)) f |= 0x100;
    if (Is_rogue_level(&u.uz)) f |= 0x200;
    if (Is_stronghold(&u.uz)) f |= 0x400;
    if (Is_astralevel(&u.uz)) f |= 0x800;
    if (Is_airlevel(&u.uz)) f |= 0x1000;
    if (Is_waterlevel(&u.uz)) f |= 0x2000;
    if (Is_firelevel(&u.uz)) f |= 0x4000;
    if (Is_earthlevel(&u.uz)) f |= 0x8000;
    if (level.flags.arboreal) f |= 0x10000;
    if (Underwater) f |= 0x20000;
    if (u.uswallow) f |= 0x40000;
    if (Blind) f |= 0x80000;
    if (Hallucination) f |= 0x100000;
    js_level(u.uz.dnum, u.uz.dlevel, depth(&u.uz), f, dungeons[u.uz.dnum].dname);
}

static void
send_hero()
{
    int st = 0;

    if (Levitation || Flying) st |= 1;
    if (Invis) st |= 2;
    if (u.usteed) st |= 4;
    if (u.utrap) st |= 8;
    if (u.usleep || (multi < 0 && !u.uinvulnerable)) st |= 16;
    if (u.uinvulnerable) st |= 32;
    js_hero(flags.initrole, flags.initrace, flags.female, Upolyd ? u.umonnum : -1,
            uwep ? uwep->otyp : -1, uarms ? uarms->otyp : -1, uarmh ? uarmh->otyp : -1,
            uarmc ? uarmc->otyp : -1, uarm ? uarm->otyp : -1, st);
}

/*
 * Hand the current view to the page.  The displayed glyph is authoritative.
 * The feature underneath is taken from the real level only for locations the
 * hero can see right now; elsewhere it is whatever was last seen there.
 * (The #terrain command gives the player the same information.)
 */
static void
sync_map()
{
    int x, y;

    if (!program_state.something_worth_saving && !program_state.gameover)
        return; /* level isn't there yet */
    if (!defs_sent)
        send_defs();
    if (known_lev.dnum != u.uz.dnum || known_lev.dlevel != u.uz.dlevel) {
        known_lev = u.uz;
        for (y = 0; y < ROWNO; y++)
            for (x = 0; x < COLNO; x++)
                known_bg[y][x] = -1;
    }
    for (y = 0; y < ROWNO; y++)
        for (x = 1; x < COLNO; x++) {
            struct webcell *c = &cells[y][x];
            int g = gbuf_web[y][x], cm = glyph_is_cmap(g) ? glyph_to_cmap(g) : -1;
            boolean see = !u.uswallow && cansee(x, y);
            struct monst *m;

            c->glyph = g;
            c->under = -1;
            c->id = 0;
            c->flags = see ? CF_SEE : 0;
            if (cm >= 0 && cm <= S_water) {
                known_bg[y][x] = cm;
            } else if (see) {
                int b = back_to_glyph(x, y);

                known_bg[y][x] = glyph_is_cmap(b) ? glyph_to_cmap(b) : -1;
            } else if (known_bg[y][x] <= S_stone && levl[x][y].seenv && !u.uswallow) {
                /* only on entering a remembered level */
                switch (lastseentyp[x][y]) {
                case STONE: case SCORR:
                    break;
                case CORR:
                    known_bg[y][x] = S_corr;
                    break;
                case DOOR:
                    known_bg[y][x] = S_ndoor;
                    break;
                case STAIRS: case LADDER: case FOUNTAIN: case ALTAR: case THRONE:
                case SINK: case GRAVE: case ICE: case LAVAPOOL: case POOL: case MOAT:
                case AIR: case CLOUD: case WATER: case TREE: {
                    int b = back_to_glyph(x, y);

                    if (levl[x][y].typ == lastseentyp[x][y] && glyph_is_cmap(b)) {
                        known_bg[y][x] = glyph_to_cmap(b);
                        break;
                    }
                } /*FALLTHRU*/
                default:
                    if (lastseentyp[x][y] >= ROOM)
                        known_bg[y][x] = S_darkroom;
                    break;
                }
            }
            c->bg = known_bg[y][x];
            if (c->bg >= 0 && (is_cmap_door(c->bg) || c->bg == S_ndoor || is_cmap_drawbridge(c->bg))
                && levl[x][y].horizontal)
                c->flags |= CF_HORIZ;
            if (see && levl[x][y].lit)
                c->flags |= CF_LIT;
            if ((g == objnum_to_glyph(BOULDER) || glyph_is_object(g)) && see && OBJ_AT(x, y)
                && level.objects[x][y]->nexthere)
                c->flags |= CF_PILE;
            if (glyph_is_monster(g) || glyph_is_invisible(g) || glyph_is_warning(g)) {
                int r = levl[x][y].glyph;

                if (glyph_is_object(r) || (glyph_is_cmap(r) && is_cmap_trap(glyph_to_cmap(r))))
                    c->under = r;
            }
            if (x == u.ux && y == u.uy && !u.uswallow) {
                if (glyph_is_monster(g))
                    c->flags |= CF_HERO;
            } else if (glyph_is_monster(g) && !u.uswallow && !Hallucination && (m = m_at(x, y)) != 0
                       && canspotmon(m) && M_AP_TYPE(m) == M_AP_NOTHING) {
                c->id = (int) m->m_id;
                if (m->mtame)
                    c->flags |= CF_TAME;
                else if (m->mpeaceful)
                    c->flags |= CF_PEACEFUL;
            }
        }
    send_level();
    send_hero();
    js_cells((int *) cells, COLNO, ROWNO, u.ux, u.uy);
}

static void
send_inventory()
{
    struct obj *o;

    if (!program_state.something_worth_saving)
        return;
    js_inv(-1, "", 0, 0, 0, 0);
    for (o = invent; o; o = o->nobj)
        js_inv(o->invlet, doname(o), obj_to_glyph(o, rn2_on_display_rng), o->oclass, (int) o->owornmask,
               (int) o->quan);
    js_inv(0, "", 0, 0, 0, 0);
}

static boolean inv_dirty = TRUE;

/* everything the page needs before the player is asked for something */
static void
sync_all()
{
    sync_map();
    if (inv_dirty && program_state.something_worth_saving) {
        inv_dirty = FALSE;
        send_inventory();
    }
}

/* ------------------------------------------------------------- autosave */

/* like the checkpoint made on each level change, but on demand */
static void
checkpoint()
{
    if (!flags.ins_chkpt || !program_state.something_worth_saving || program_state.gameover || u.uhp < 1)
        return;
    /* same date-dependent luck adjustment as dosave0(); the restore side
       applies it again */
    if (flags.moonphase == FULL_MOON)
        change_luck(-1);
    if (flags.friday13)
        change_luck(1);
    save_currentstate();
    if (flags.moonphase == FULL_MOON)
        change_luck(1);
    if (flags.friday13)
        change_luck(-1);
    last_ckpt_move = moves;
    last_ckpt_dnum = u.uz.dnum;
    last_ckpt_dlev = u.uz.dlevel;
    js_persist();
}

/* called by moveloop() just before it asks for a command */
void
web_before_command()
{
    if (last_ckpt_move < 0L || moves >= last_ckpt_move + 8L || moves < last_ckpt_move
        || u.uz.dnum != last_ckpt_dnum || u.uz.dlevel != last_ckpt_dlev)
        checkpoint();
}

/* ---------------------- what sys/share/unixtty.c and ioctl.c would provide */
#include <stdarg.h>
#include <pwd.h>

/* the one local player; without an entry debug mode is always refused */
static struct passwd web_pw = { .pw_name = "player", .pw_dir = "/play", .pw_shell = "" };

struct passwd *
getpwuid(uid_t uid)
{
    return &web_pw;
}

struct passwd *
getpwnam(const char *nm)
{
    return &web_pw;
}

void
error(const char *fmt, ...)
{
    char buf[BUFSZ];
    va_list ap;

    va_start(ap, fmt);
    (void) vsnprintf(buf, sizeof buf, fmt, ap);
    va_end(ap);
    if (*buf)
        js_raw(buf, 1);
    js_exit(buf);
    exit(EXIT_FAILURE);
}

void
introff()
{
}

void
intron()
{
}

int
dosuspend()
{
    Norep("Suspend command not available.");
    return 0;
}

/* --------------------------------------------------------- window_procs */

static void
web_init_nhwindows(argcp, argv)
int *argcp;
char **argv;
{
    int i;

    for (i = 0; extcmdlist[i].ef_txt; i++)
        js_ext_def(i, extcmdlist[i].ef_txt, extcmdlist[i].ef_desc, extcmdlist[i].key, extcmdlist[i].flags);
    iflags.toptenwin = TRUE;
    iflags.window_inited = TRUE;
    js_init();
}

static void
web_player_selection()
{
    int r, rc, g, a, pick;

    for (r = 0; roles[r].name.m; r++) {
        js_role_def(0, r, roles[r].name.m, roles[r].name.f, roles[r].filecode);
        for (rc = 0; races[rc].noun; rc++)
            for (g = 0; g < ROLE_GENDERS; g++)
                for (a = 0; a < ROLE_ALIGNS; a++)
                    if (validrace(r, rc) && validgend(r, rc, g) && validalign(r, rc, a))
                        js_role_combo(r, rc, g, a);
    }
    for (rc = 0; races[rc].noun; rc++)
        js_role_def(1, rc, races[rc].noun, races[rc].adj, races[rc].filecode);
    for (g = 0; g < ROLE_GENDERS; g++)
        js_role_def(2, g, genders[g].adj, 0, genders[g].filecode);
    for (a = 0; a < ROLE_ALIGNS; a++)
        js_role_def(3, a, aligns[a].adj, 0, aligns[a].filecode);

    pick = js_player_selection();
    if (pick < 0) {
        clearlocks();
        exit_nhwindows((char *) 0);
        nh_terminate(EXIT_SUCCESS);
    }
    flags.initrole = pick & 0xff;
    flags.initrace = (pick >> 8) & 0xff;
    flags.initgend = (pick >> 16) & 0xf;
    flags.initalign = (pick >> 20) & 0xf;
}

static void
web_askname()
{
    js_askname(plname, PL_NSIZ);
}

static void
web_noop()
{
}

static void
web_exit_nhwindows(str)
const char *str;
{
    js_exit(str);
    js_persist();
}

static void
web_suspend_nhwindows(str)
const char *str;
{
}

static winid
web_create_nhwindow(type)
int type;
{
    int i;

    for (i = 1; i < MAXWEBWIN; i++)
        if (!wins[i].type)
            break;
    if (i == MAXWEBWIN)
        panic("No free web windows");
    wins[i].type = type;
    wins[i].nitems = 0;
    js_win_create(i, type);
    return i;
}

static void
web_clear_nhwindow(win)
winid win;
{
    int x, y;

    if (win < 1 || win >= MAXWEBWIN || !wins[win].type)
        return;
    if (wins[win].type == NHW_MAP) {
        for (y = 0; y < ROWNO; y++)
            for (x = 0; x < COLNO; x++)
                gbuf_web[y][x] = cmap_to_glyph(S_stone);
    }
    wins[win].nitems = 0;
    js_win_clear(win);
}

static void
web_display_nhwindow(win, blocking)
winid win;
BOOLEAN_P blocking;
{
    if (win < 1 || win >= MAXWEBWIN || !wins[win].type)
        return;
    if (wins[win].type == NHW_MAP || blocking || wins[win].type >= NHW_MENU)
        sync_map();
    if (wins[win].type == NHW_MENU || wins[win].type == NHW_TEXT)
        blocking = TRUE;
    js_win_display(win, blocking);
}

static void
web_destroy_nhwindow(win)
winid win;
{
    if (win < 1 || win >= MAXWEBWIN || !wins[win].type)
        return;
    if (wins[win].ids)
        free((genericptr_t) wins[win].ids);
    wins[win].ids = 0;
    wins[win].type = wins[win].nitems = wins[win].maxitems = 0;
    js_win_destroy(win);
}

static void
web_curs(win, x, y)
winid win;
int x, y;
{
    if (win == WIN_MAP)
        js_cursor(x, y);
}

/* remember messages for the save file's message history */
#define HISTSIZE 60
static char *hist[HISTSIZE];
static int hist_next = 0, hist_iter = -1;

static void
hist_add(s)
const char *s;
{
    if (hist[hist_next])
        free((genericptr_t) hist[hist_next]);
    hist[hist_next] = dupstr(s);
    hist_next = (hist_next + 1) % HISTSIZE;
}

static void
web_putstr(win, attr, str)
winid win;
int attr;
const char *str;
{
    if (win < 1 || win >= MAXWEBWIN || !wins[win].type || !str)
        return;
    if (wins[win].type == NHW_MESSAGE) {
        if (!(attr & ATR_NOHISTORY))
            hist_add(str);
        sync_map(); /* so that effects can be matched to what is said */
    }
    js_putstr(win, attr, str);
}

static char *
web_getmsghistory(init)
BOOLEAN_P init;
{
    if (init)
        hist_iter = 0;
    while (hist_iter >= 0 && hist_iter < HISTSIZE) {
        char *s = hist[(hist_next + hist_iter++) % HISTSIZE];

        if (s)
            return s;
    }
    return (char *) 0;
}

static void
web_putmsghistory(msg, restoring)
const char *msg;
BOOLEAN_P restoring;
{
    if (!msg)
        return;
    if (restoring) {
        hist_add(msg);
        js_putstr(WIN_MESSAGE, -1, msg); /* log only */
    } else
        pline("%s", msg);
}

static void
web_display_file(fname, complain)
const char *fname;
BOOLEAN_P complain;
{
    dlb *f = dlb_fopen(fname, "r");
    char buf[BUFSZ], *p;
    winid w;

    if (!f) {
        if (complain)
            pline("Cannot open \"%s\".", fname);
        return;
    }
    w = create_nhwindow(NHW_TEXT);
    while (dlb_fgets(buf, BUFSZ, f)) {
        if ((p = index(buf, '\n')) != 0)
            *p = '\0';
        putstr(w, ATR_NONE, tabexpand(buf));
    }
    (void) dlb_fclose(f);
    display_nhwindow(w, TRUE);
    destroy_nhwindow(w);
}

static void
web_start_menu(win)
winid win;
{
    wins[win].nitems = 0;
    js_menu_start(win);
}

static void
web_add_menu(win, glyph, id, ch, gch, attr, str, presel)
winid win;
int glyph;
const ANY_P *id;
CHAR_P ch, gch;
int attr;
const char *str;
BOOLEAN_P presel;
{
    struct webwin *w = &wins[win];

    if (w->nitems >= w->maxitems) {
        int n = w->maxitems ? w->maxitems * 2 : 64;
        anything *a = (anything *) alloc(n * sizeof *a);

        if (w->ids) {
            (void) memcpy((genericptr_t) a, (genericptr_t) w->ids, w->nitems * sizeof *a);
            free((genericptr_t) w->ids);
        }
        w->ids = a;
        w->maxitems = n;
    }
    w->ids[w->nitems] = *id;
    js_menu_add(win, w->nitems, glyph == NO_GLYPH ? -1 : glyph, ch, gch, attr, str, presel, id->a_void != 0);
    w->nitems++;
}

static void
web_end_menu(win, prompt)
winid win;
const char *prompt;
{
    js_menu_end(win, prompt);
}

static int
web_select_menu(win, how, selected)
winid win;
int how;
menu_item **selected;
{
    int *r, n, i;

    *selected = 0;
    sync_all();
    r = js_menu_select(win, how);
    n = r[0];
    if (n > 0) {
        *selected = (menu_item *) alloc(n * sizeof(menu_item));
        for (i = 0; i < n; i++) {
            (*selected)[i].item = wins[win].ids[r[1 + 2 * i]];
            (*selected)[i].count = r[2 + 2 * i];
        }
    }
    free((genericptr_t) r);
    return n;
}

static void
web_update_inventory()
{
    inv_dirty = TRUE;
}

static void
web_wait_synch()
{
    sync_map();
    js_wait();
}

#ifdef CLIPPING
static void
web_cliparound(x, y)
int x, y;
{
}
#endif

static void
web_print_glyph(win, x, y, glyph, bkglyph)
winid win;
XCHAR_P x, y;
int glyph, bkglyph;
{
    if (isok(x, y))
        gbuf_web[y][x] = glyph;
}

static void
web_raw_print(s)
const char *s;
{
    js_raw(s, 0);
}

static void
web_raw_print_bold(s)
const char *s;
{
    js_raw(s, 1);
}

#define WEB_KEY_CHECKPOINT (-2)

static int
web_nh_poskey(x, y, mod)
int *x, *y, *mod;
{
    int k;

    inv_dirty = TRUE; /* not every change of an item is announced */
    sync_all();
    for (;;) {
        k = js_poskey(x, y, mod, iflags.in_parse);
        if (k != WEB_KEY_CHECKPOINT)
            return k;
        /* the page is being hidden; it may never come back */
        if (iflags.in_parse && !multi)
            checkpoint();
    }
}

static int
web_nhgetch()
{
    int x, y, mod, k;

    do {
        k = web_nh_poskey(&x, &y, &mod);
    } while (k == 0); /* clicks aren't wanted here */
    return k;
}

static int
web_doprev_message()
{
    js_prevmsg();
    return 0;
}

static char
web_yn_function(q, resp, def)
const char *q, *resp;
CHAR_P def;
{
    long n = 0L;
    int c;

    sync_all();
    c = js_yn(q, resp, def, &n);
    if (c == '#')
        yn_number = n;
    return (char) c;
}

static void
web_getlin(q, buf)
const char *q;
char *buf;
{
    sync_all();
    js_getlin(q, buf, BUFSZ);
}

static int
web_get_ext_cmd()
{
    return js_ext_cmd();
}

static void
web_number_pad(state)
int state;
{
}

static void
web_delay_output()
{
    sync_map();
    js_delay();
}

static void
web_outrip(win, how, when)
winid win;
int how;
time_t when;
{
    char buf[BUFSZ];

    formatkiller(buf, sizeof buf, how, FALSE);
    js_rip(plname, (int) done_money, buf, (int) (yyyymmdd(when) / 10000L));
}

static void
web_preference_update(pref)
const char *pref;
{
}

static void
web_status_enablefield(fld, nm, fmt, enable)
int fld;
const char *nm, *fmt;
BOOLEAN_P enable;
{
    js_status_enable(fld, enable);
}

static void
web_status_update(fld, ptr, chg, percent, color, colormasks)
int fld, chg, percent, color;
genericptr_t ptr;
unsigned long *colormasks;
{
    char buf[BUFSZ];

    switch (fld) {
    case BL_RESET:
    case BL_FLUSH:
        js_status_flush();
        break;
    case BL_CONDITION:
        js_condition(ptr ? (int) *(unsigned long *) ptr : 0);
        break;
    case BL_GOLD:
        js_status(fld, decode_mixed(buf, (char *) ptr), color, percent);
        break;
    default:
        js_status(fld, (char *) ptr, color, percent);
        break;
    }
}

static void
web_nhbell()
{
    js_bell();
}

struct window_procs web_procs = {
    .name = "web",
    .wincap = WC_COLOR | WC_HILITE_PET | WC_TILED_MAP | WC_MOUSE_SUPPORT | WC_PLAYER_SELECTION,
    .wincap2 = WC2_HILITE_STATUS | WC2_FLUSH_STATUS | WC2_RESET_STATUS | WC2_SUPPRESS_HIST | WC2_URGENT_MESG,
    .has_color = { 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1 },
    .win_init_nhwindows = web_init_nhwindows,
    .win_player_selection = web_player_selection,
    .win_askname = web_askname,
    .win_get_nh_event = web_noop,
    .win_exit_nhwindows = web_exit_nhwindows,
    .win_suspend_nhwindows = web_suspend_nhwindows,
    .win_resume_nhwindows = web_noop,
    .win_create_nhwindow = web_create_nhwindow,
    .win_clear_nhwindow = web_clear_nhwindow,
    .win_display_nhwindow = web_display_nhwindow,
    .win_destroy_nhwindow = web_destroy_nhwindow,
    .win_curs = web_curs,
    .win_putstr = web_putstr,
    .win_putmixed = genl_putmixed,
    .win_display_file = web_display_file,
    .win_start_menu = web_start_menu,
    .win_add_menu = web_add_menu,
    .win_end_menu = web_end_menu,
    .win_select_menu = web_select_menu,
    .win_message_menu = genl_message_menu,
    .win_update_inventory = web_update_inventory,
    .win_mark_synch = web_noop,
    .win_wait_synch = web_wait_synch,
#ifdef CLIPPING
    .win_cliparound = web_cliparound,
#endif
    .win_print_glyph = web_print_glyph,
    .win_raw_print = web_raw_print,
    .win_raw_print_bold = web_raw_print_bold,
    .win_nhgetch = web_nhgetch,
    .win_nh_poskey = web_nh_poskey,
    .win_nhbell = web_nhbell,
    .win_doprev_message = web_doprev_message,
    .win_yn_function = web_yn_function,
    .win_getlin = web_getlin,
    .win_get_ext_cmd = web_get_ext_cmd,
    .win_number_pad = web_number_pad,
    .win_delay_output = web_delay_output,
    .win_start_screen = web_noop,
    .win_end_screen = web_noop,
    .win_outrip = web_outrip,
    .win_preference_update = web_preference_update,
    .win_getmsghistory = web_getmsghistory,
    .win_putmsghistory = web_putmsghistory,
    .win_status_init = web_noop,
    .win_status_finish = web_noop,
    .win_status_enablefield = web_status_enablefield,
    .win_status_update = web_status_update,
    .win_can_suspend = genl_can_suspend_no,
};
