/* NetHack 3.6  webrecover.c - crash recovery for the browser port */
/* nethack-iso, 2026.  NetHack may be freely redistributed.  See license for details. */

/*
 * util/recover.c is normally a separate program.  A closed browser tab is
 * this port's most common "crash", so its restore_savefile() is linked in.
 */
#define main recover_main
#define lock recover_lock
#define savename recover_savename
#define set_levelfile_name recover_set_levelfile_name
#define open_levelfile recover_open_levelfile
#define create_savefile recover_create_savefile
#define copy_bytes recover_copy_bytes
#define restore_savefile recover_restore_savefile
#include "../../util/recover.c"

#include <emscripten.h>

/* turn <base>.0, <base>.1, ... into save/<base>; returns 0 on success */
EMSCRIPTEN_KEEPALIVE int
web_recover(char *base)
{
    if (chdir("/play") < 0)
        return -1;
    return recover_restore_savefile(base);
}
