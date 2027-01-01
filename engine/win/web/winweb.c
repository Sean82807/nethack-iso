/* NetHack 5.0  winweb.c - window port for a browser front end */
/* nethack-iso, 2026.  NetHack may be freely redistributed.  See license for details. */

/*
 * The game itself is the unmodified 5.0.1 core compiled to WebAssembly.
 * This file implements struct window_procs by forwarding to a JavaScript
 * object, Module.nh.  Calls that wait for the player are EM_ASYNC_JS, so
 * Asyncify suspends the C stack until the page answers.
 *
 * Nothing here changes game rules, and nothing the hero could not know is
 * handed to the page: see sync_map().
 *
 * The page numbers map symbols, glyphs and status conditions in its own
 * compact way (enum page_cmap, page_glyph(), page_cond[] below), which is
 * independent of the core's numbering.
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
EM_JS(void, js_def_mon, (int i, const char *name, int cls, int color, int size, int f1, int f2, int lvl, const char *male, const char *fem), {
    Module.nh.defMon(i, UTF8ToString(name), cls, color, size, f1 >>> 0, f2 >>> 0, lvl, UTF8ToString(male), UTF8ToString(fem));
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
#define CF_FEMALE 0x80

static struct webcell cells[ROWNO][COLNO];
static int gbuf_web[ROWNO][COLNO]; /* last print_glyph() per location */
static int known_bg[ROWNO][COLNO];
static d_level known_lev = { -1, -1 };
static d_level gbuf_lev;  /* the level that gbuf_web shows */
static boolean defs_sent = FALSE;
static int last_ckpt_dnum = -1, last_ckpt_dlev = -1;
static long last_ckpt_move = -1L;


/* map symbols as the page knows them: the first 65 and the effects after them
   keep the order they had in NetHack 3.6, later additions follow */
enum page_cmap {
    PC_stone = 0, PC_vwall = 1, PC_ndoor = 12, PC_room = 19, PC_darkroom = 20, PC_corr = 21, PC_litcorr = 22,
    PC_upstair = 23, PC_altar = 27, PC_grave = 28, PC_pool = 32, PC_ice = 33, PC_lava = 34, PC_vodbridge = 35,
    PC_air = 39, PC_cloud = 40, PC_water = 41, PC_arrow_trap = 42, PC_vbeam = 65, PC_digbeam = 69, PC_goodpos = 78,
    PC_engroom = 79, PC_engrcorr, PC_lavawall, PC_brupstair, PC_brdnstair, PC_brupladder, PC_brdnladder,
    PC_trapped_door, PC_trapped_chest, PC_CMAPS
};

static int
page_cmap(int c)
{
    if (c < S_engroom)
        return c; /* stone, walls, doors, bars, tree, floor */
    if (c == S_engroom)
        return PC_engroom;
    if (c == S_engrcorr)
        return PC_engrcorr;
    if (c == S_corr || c == S_litcorr)
        return PC_corr + (c - S_corr);
    if (c >= S_upstair && c <= S_dnladder)
        return PC_upstair + (c - S_upstair);
    if (c >= S_brupstair && c <= S_brdnladder)
        return PC_brupstair + (c - S_brupstair);
    if (c >= S_altar && c <= S_lava)
        return PC_altar + (c - S_altar);
    if (c == S_lavawall)
        return PC_lavawall;
    if (c >= S_vodbridge && c <= S_water)
        return PC_vodbridge + (c - S_vodbridge);
    if (c == S_trapped_door)
        return PC_trapped_door;
    if (c == S_trapped_chest)
        return PC_trapped_chest;
    if (c >= S_arrow_trap && c <= S_vibrating_square)
        return PC_arrow_trap + (c - S_arrow_trap);
    if (c >= S_vbeam && c <= S_goodpos)
        return PC_vbeam + (c - S_vbeam);
    return PC_stone;
}

/* glyph ranges as the page knows them; sexes and branch specific walls are
   folded together */
enum page_offsets {
    PG_MON = 0, PG_PET = PG_MON + NUMMONS, PG_INVIS = PG_PET + NUMMONS, PG_DETECT = PG_INVIS + 1,
    PG_BODY = PG_DETECT + NUMMONS, PG_RIDDEN = PG_BODY + NUMMONS, PG_OBJ = PG_RIDDEN + NUMMONS,
    PG_CMAP = PG_OBJ + NUM_OBJECTS, PG_EXPL = PG_CMAP + PC_CMAPS, PG_ZAP = PG_EXPL + 7 * MAXEXPCHARS,
    PG_SWALLOW = PG_ZAP + NUM_ZAP * 4, PG_WARNING = PG_SWALLOW + NUMMONS * 8,
    PG_STATUE = PG_WARNING + WARNCOUNT, PG_MAX = PG_STATUE + NUMMONS
};

/* returns the page's number, or -1; *fl gets CF_PILE and CF_FEMALE */
static int
page_glyph(int g, int *fl)
{
    int i, dummy;
    static const struct { int off, count, page, sex; } ranges[] = {
        { GLYPH_MON_MALE_OFF, NUMMONS, PG_MON, 0 }, { GLYPH_MON_FEM_OFF, NUMMONS, PG_MON, CF_FEMALE },
        { GLYPH_PET_MALE_OFF, NUMMONS, PG_PET, 0 }, { GLYPH_PET_FEM_OFF, NUMMONS, PG_PET, CF_FEMALE },
        { GLYPH_INVIS_OFF, 1, PG_INVIS, 0 },
        { GLYPH_DETECT_MALE_OFF, NUMMONS, PG_DETECT, 0 }, { GLYPH_DETECT_FEM_OFF, NUMMONS, PG_DETECT, CF_FEMALE },
        { GLYPH_BODY_OFF, NUMMONS, PG_BODY, 0 },
        { GLYPH_RIDDEN_MALE_OFF, NUMMONS, PG_RIDDEN, 0 }, { GLYPH_RIDDEN_FEM_OFF, NUMMONS, PG_RIDDEN, CF_FEMALE },
        { GLYPH_OBJ_OFF, NUM_OBJECTS, PG_OBJ, 0 },
        { GLYPH_ZAP_OFF, NUM_ZAP * 4, PG_ZAP, 0 },
        { GLYPH_SWALLOW_OFF, NUMMONS * 8, PG_SWALLOW, 0 },
        { GLYPH_EXPLODE_OFF, 7 * MAXEXPCHARS, PG_EXPL, 0 },
        { GLYPH_WARNING_OFF, WARNCOUNT, PG_WARNING, 0 },
        { GLYPH_STATUE_MALE_OFF, NUMMONS, PG_STATUE, 0 }, { GLYPH_STATUE_FEM_OFF, NUMMONS, PG_STATUE, CF_FEMALE },
        { GLYPH_OBJ_PILETOP_OFF, NUM_OBJECTS, PG_OBJ, CF_PILE },
        { GLYPH_BODY_PILETOP_OFF, NUMMONS, PG_BODY, CF_PILE },
        { GLYPH_STATUE_MALE_PILETOP_OFF, NUMMONS, PG_STATUE, CF_PILE },
        { GLYPH_STATUE_FEM_PILETOP_OFF, NUMMONS, PG_STATUE, CF_PILE | CF_FEMALE },
    };

    if (!fl)
        fl = &dummy;
    for (i = 0; i < SIZE(ranges); i++)
        if (g >= ranges[i].off && g < ranges[i].off + ranges[i].count) {
            *fl |= ranges[i].sex;
            return ranges[i].page + (g - ranges[i].off);
        }
    if (glyph_is_cmap(g)) /* this macro's range includes the zaps, done above */
        return PG_CMAP + page_cmap(glyph_to_cmap(g));
    if (g == GLYPH_UNEXPLORED || g == GLYPH_NOTHING)
        return PG_CMAP + PC_stone;
    return -1;
}

/* monster, object and symbol tables; object appearances are shuffled per
   game, so this has to wait until the game has been started or restored */
static void
send_defs(void)
{
    int i;
    int lay[] = { NUMMONS, NUM_OBJECTS, PG_MON, PG_PET, PG_INVIS, PG_DETECT, PG_BODY, PG_RIDDEN, PG_OBJ,
                  PG_CMAP, PG_EXPL, PG_ZAP, PG_SWALLOW, PG_WARNING, PG_STATUE, PG_MAX,
                  CORPSE, STATUE, BOULDER, GOLD_PIECE };

    js_def_layout(lay, SIZE(lay));
    for (i = 0; i < NUMMONS; i++)
        js_def_mon(i, pmname(&mons[i], NEUTRAL), mons[i].mlet, mons[i].mcolor, mons[i].msize,
                   (int) mons[i].mflags1, (int) mons[i].mflags2, mons[i].mlevel, pmname(&mons[i], MALE),
                   pmname(&mons[i], FEMALE));
    for (i = 0; i < NUM_OBJECTS; i++) {
        const char *nm = OBJ_NAME(objects[i]), *ds = OBJ_DESCR(objects[i]);

        /* an unidentified type is known to the page by appearance only */
        js_def_obj(i, (ds && !objects[i].oc_name_known) ? "" : (nm ? nm : ""), ds ? ds : "", objects[i].oc_class,
                   objects[i].oc_color, objects[i].oc_material, objects[i].oc_skill);
    }
    /* index 0 comes last: several core symbols share the page's "stone" */
    for (i = MAXPCHARS - 1; i >= 0; i--)
        if (i == S_stone || page_cmap(i) != PC_stone)
            js_def_cmap(page_cmap(i), defsyms[i].explanation, defsyms[i].color);
    defs_sent = TRUE;
}

static void
send_level(void)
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
    if (svl.level.flags.arboreal) f |= 0x10000;
    if (Underwater) f |= 0x20000;
    if (u.uswallow) f |= 0x40000;
    if (Blind) f |= 0x80000;
    if (Hallucination) f |= 0x100000;
    js_level(u.uz.dnum, u.uz.dlevel, depth(&u.uz), f, svd.dungeons[u.uz.dnum].dname);
}

static void
send_hero(void)
{
    int st = 0;

    if (Levitation || Flying) st |= 1;
    if (Invis) st |= 2;
    if (u.usteed) st |= 4;
    if (u.utrap) st |= 8;
    if (u.usleep || (gm.multi < 0 && !u.uinvulnerable)) st |= 16;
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
sync_map(void)
{
    int x, y;

    if (!program_state.something_worth_saving && !program_state.gameover)
        return; /* level isn't there yet */
    if (!defs_sent)
        send_defs();
    /* goto_level() has moved the hero but not yet redrawn: what is in the
       buffer is still the level that was left */
    if (gbuf_lev.dnum != u.uz.dnum || gbuf_lev.dlevel != u.uz.dlevel)
        return;
    if (known_lev.dnum != u.uz.dnum || known_lev.dlevel != u.uz.dlevel) {
        known_lev = u.uz;
        for (y = 0; y < ROWNO; y++)
            for (x = 0; x < COLNO; x++)
                known_bg[y][x] = -1;
    }
    for (y = 0; y < ROWNO; y++)
        for (x = 1; x < COLNO; x++) {
            struct webcell *c = &cells[y][x];
            int g = gbuf_web[y][x], cm = glyph_is_cmap(g) ? glyph_to_cmap(g) : -1, r = levl[x][y].glyph;
            boolean see = !u.uswallow && cansee(x, y);
            struct monst *m;

            c->under = -1;
            c->id = 0;
            c->flags = see ? CF_SEE : 0;
            c->glyph = page_glyph(g, &c->flags);
            if (cm >= 0 && cm <= S_water) {
                known_bg[y][x] = page_cmap(cm);
            } else if (see) {
                int b = back_to_glyph(x, y);

                known_bg[y][x] = glyph_is_cmap(b) ? page_cmap(glyph_to_cmap(b)) : -1;
            } else if (r == GLYPH_UNEXPLORED) {
                known_bg[y][x] = -1; /* never seen, or forgotten */
            } else if (known_bg[y][x] <= PC_stone && levl[x][y].seenv && !u.uswallow) {
                /* only on entering a remembered level */
                switch (svl.lastseentyp[x][y]) {
                case STONE: case SCORR:
                    break;
                case CORR:
                    known_bg[y][x] = PC_corr;
                    break;
                case DOOR:
                    known_bg[y][x] = PC_ndoor;
                    break;
                case STAIRS: case LADDER: case FOUNTAIN: case ALTAR: case THRONE:
                case SINK: case GRAVE: case ICE: case LAVAPOOL: case LAVAWALL: case POOL: case MOAT:
                case AIR: case CLOUD: case WATER: case TREE: {
                    int b = back_to_glyph(x, y);

                    if (levl[x][y].typ == svl.lastseentyp[x][y] && glyph_is_cmap(b)) {
                        known_bg[y][x] = page_cmap(glyph_to_cmap(b));
                        break;
                    }
                } /*FALLTHRU*/
                default:
                    if (svl.lastseentyp[x][y] >= ROOM)
                        known_bg[y][x] = PC_darkroom;
                    break;
                }
            }
            /* a remembered engraving that something stands on */
            if (cm < 0 && glyph_is_cmap(r) && is_cmap_engraving(glyph_to_cmap(r)))
                known_bg[y][x] = page_cmap(glyph_to_cmap(r));
            c->bg = known_bg[y][x];
            if (((c->bg >= PC_ndoor && c->bg < PC_ndoor + 5) || (c->bg >= PC_vodbridge && c->bg < PC_air))
                && levl[x][y].horizontal)
                c->flags |= CF_HORIZ;
            if (see && levl[x][y].lit)
                c->flags |= CF_LIT;
            if (glyph_is_object(g) && see && OBJ_AT(x, y) && svl.level.objects[x][y]->nexthere)
                c->flags |= CF_PILE;
            if (glyph_is_monster(g) || glyph_is_invisible(g) || glyph_is_warning(g)) {
                if (glyph_is_object(r) || (glyph_is_cmap(r) && is_cmap_trap(glyph_to_cmap(r))))
                    c->under = page_glyph(r, (int *) 0);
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
send_inventory(void)
{
    struct obj *o;

    if (!program_state.something_worth_saving)
        return;
    js_inv(-1, "", 0, 0, 0, 0);
    for (o = gi.invent; o; o = o->nobj)
        js_inv(o->invlet, doname(o), page_glyph(obj_to_glyph(o, rn2_on_display_rng), (int *) 0), o->oclass, (int) o->owornmask,
               (int) o->quan);
    js_inv(0, "", 0, 0, 0, 0);
}

static boolean inv_dirty = TRUE;

/* everything the page needs before the player is asked for something */
static void
sync_all(void)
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
checkpoint(void)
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
    last_ckpt_move = svm.moves;
    last_ckpt_dnum = u.uz.dnum;
    last_ckpt_dlev = u.uz.dlevel;
    js_persist();
}

/* called by moveloop() just before it asks for a command */
void
web_before_command(void)
{
    if (last_ckpt_move < 0L || svm.moves >= last_ckpt_move + 8L || svm.moves < last_ckpt_move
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
introff(void)
{
}

void
intron(void)
{
}

int
dosuspend(void)
{
    Norep("Suspend command not available.");
    return ECMD_OK;
}

/* --------------------------------------------------------- window_procs */

static void
web_init_nhwindows(int *argcp, char **argv)
{
    int i;

    for (i = 0; extcmdlist[i].ef_txt; i++)
        js_ext_def(i, extcmdlist[i].ef_txt, extcmdlist[i].ef_desc, extcmdlist[i].key, extcmdlist[i].flags);
    iflags.toptenwin = TRUE;
    iflags.window_inited = TRUE;
    js_init();
}

static void
web_player_selection(void)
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
web_askname(void)
{
    js_askname(svp.plname, PL_NSIZ);
}

static void
web_noop(void)
{
}

static void
web_exit_nhwindows(const char *str)
{
    js_exit(str);
    js_persist();
}

static void
web_suspend_nhwindows(const char *str)
{
}

static winid
web_create_nhwindow(int type)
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
web_clear_nhwindow(winid win)
{
    int x, y;

    if (win < 1 || win >= MAXWEBWIN || !wins[win].type)
        return;
    if (wins[win].type == NHW_MAP) {
        for (y = 0; y < ROWNO; y++)
            for (x = 0; x < COLNO; x++)
                gbuf_web[y][x] = GLYPH_UNEXPLORED;
        gbuf_lev = u.uz;
    }
    wins[win].nitems = 0;
    js_win_clear(win);
}

static void
web_display_nhwindow(winid win, boolean blocking)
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
web_destroy_nhwindow(winid win)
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
web_curs(winid win, int x, int y)
{
    if (win == WIN_MAP)
        js_cursor(x, y);
}

/* remember messages for the save file's message history */
#define HISTSIZE 60
static char *hist[HISTSIZE];
static int hist_next = 0, hist_iter = -1;

static void
hist_add(const char *s)
{
    if (hist[hist_next])
        free((genericptr_t) hist[hist_next]);
    hist[hist_next] = dupstr(s);
    hist_next = (hist_next + 1) % HISTSIZE;
}

static void
web_putstr(winid win, int attr, const char *str)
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
web_getmsghistory(boolean init)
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
web_putmsghistory(const char *msg, boolean restoring)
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
web_display_file(const char *fname, boolean complain)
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
        if ((p = strchr(buf, '\n')) != 0)
            *p = '\0';
        putstr(w, ATR_NONE, tabexpand(buf));
    }
    (void) dlb_fclose(f);
    display_nhwindow(w, TRUE);
    destroy_nhwindow(w);
}

static void
web_start_menu(winid win, unsigned long mbehavior)
{
    wins[win].nitems = 0;
    js_menu_start(win);
}

static void
web_add_menu(winid win, const glyph_info *gi_, const ANY_P *id, char ch, char gch, int attr, int clr, const char *str,
             unsigned itemflags)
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
    js_menu_add(win, w->nitems, gi_ ? page_glyph(gi_->glyph, (int *) 0) : -1, ch, gch, attr, str,
                (itemflags & MENU_ITEMFLAGS_SELECTED) != 0, id->a_void != 0);
    w->nitems++;
}

static void
web_end_menu(winid win, const char *prompt)
{
    js_menu_end(win, prompt);
}

static int
web_select_menu(winid win, int how, menu_item **selected)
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
            (*selected)[i].itemflags = MENU_ITEMFLAGS_NONE;
        }
    }
    free((genericptr_t) r);
    return n;
}

static void
web_update_inventory(int arg)
{
    inv_dirty = TRUE;
}

static win_request_info *
web_ctrl_nhwindow(winid win, int request, win_request_info *wri)
{
    return (win_request_info *) 0;
}

static void
web_wait_synch(void)
{
    sync_map();
    js_wait();
}

#ifdef CLIPPING
static void
web_cliparound(int x, int y)
{
}
#endif

static void
web_print_glyph(winid win, coordxy x, coordxy y, const glyph_info *glyph, const glyph_info *bkglyph)
{
    if (isok(x, y))
        gbuf_web[y][x] = glyph->glyph;
}

static void
web_raw_print(const char *s)
{
    js_raw(s, 0);
}

static void
web_raw_print_bold(const char *s)
{
    js_raw(s, 1);
}

#define WEB_KEY_CHECKPOINT (-2)

static int
web_nh_poskey(coordxy *x, coordxy *y, int *mod)
{
    int k, kx = 0, ky = 0;

    inv_dirty = TRUE; /* not every change of an item is announced */
    sync_all();
    for (;;) {
        k = js_poskey(&kx, &ky, mod, iflags.in_parse);
        if (k != WEB_KEY_CHECKPOINT) {
            *x = (coordxy) kx;
            *y = (coordxy) ky;
            return k;
        }
        /* the page is being hidden; it may never come back */
        if (iflags.in_parse && !gm.multi)
            checkpoint();
    }
}

static int
web_nhgetch(void)
{
    coordxy x, y;
    int mod, k;

    do {
        k = web_nh_poskey(&x, &y, &mod);
    } while (k == 0); /* clicks aren't wanted here */
    return k;
}

static int
web_doprev_message(void)
{
    js_prevmsg();
    return 0;
}

static char
web_yn_function(const char *q, const char *resp, char def)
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
web_getlin(const char *q, char *buf)
{
    sync_all();
    js_getlin(q, buf, BUFSZ);
}

static int
web_get_ext_cmd(void)
{
    return js_ext_cmd();
}

static void
web_number_pad(int state)
{
}

static void
web_delay_output(void)
{
    sync_map();
    js_delay();
}

static void
web_outrip(winid win, int how, time_t when)
{
    char buf[BUFSZ];

    formatkiller(buf, sizeof buf, how, FALSE);
    js_rip(svp.plname, (int) gd.done_money, buf, (int) (yyyymmdd(when) / 10000L));
}

static void
web_preference_update(const char *pref)
{
}

static void
web_status_enablefield(int fld, const char *nm, const char *fmt, boolean enable)
{
    js_status_enable(fld, enable);
}

/* conditions as the page knows them, most serious first */
static int
page_cond(unsigned long m)
{
    static const unsigned long bits[] = {
        BL_MASK_STONE, BL_MASK_SLIME, BL_MASK_STRNGL, BL_MASK_FOODPOIS, BL_MASK_TERMILL, BL_MASK_BLIND,
        BL_MASK_DEAF, BL_MASK_STUN, BL_MASK_CONF, BL_MASK_HALLU, BL_MASK_LEV, BL_MASK_FLY, BL_MASK_RIDE,
        /* not in 3.6 */
        BL_MASK_GRAB, BL_MASK_INLAVA, BL_MASK_ELF_IRON, BL_MASK_HELD, BL_MASK_TRAPPED, BL_MASK_TETHERED,
        BL_MASK_PARLYZ, BL_MASK_SLEEPING, BL_MASK_UNCONSC, BL_MASK_WOUNDEDL, BL_MASK_SLIPPERY, BL_MASK_ICY,
        BL_MASK_SUBMERGED, BL_MASK_HOLDING
    };
    int i, r = 0;

    for (i = 0; i < SIZE(bits); i++)
        if (m & bits[i])
            r |= 1 << i;
    return r;
}

static void
web_status_update(int fld, genericptr_t ptr, int chg, int percent, int color, unsigned long *colormasks)
{
    char buf[BUFSZ];

    switch (fld) {
    case BL_RESET:
    case BL_FLUSH:
        js_status_flush();
        break;
    case BL_CONDITION:
        js_condition(ptr ? page_cond(*(unsigned long *) ptr) : 0);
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
web_nhbell(void)
{
    js_bell();
}

struct window_procs web_procs = {
    WPID(web),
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
    .win_outrip = web_outrip,
    .win_preference_update = web_preference_update,
    .win_getmsghistory = web_getmsghistory,
    .win_putmsghistory = web_putmsghistory,
    .win_status_init = web_noop,
    .win_status_finish = web_noop,
    .win_status_enablefield = web_status_enablefield,
    .win_status_update = web_status_update,
    .win_can_suspend = genl_can_suspend_no,
    .win_ctrl_nhwindow = web_ctrl_nhwindow,
};
