/**
 * Help with the one-time setup of the server part.
 *
 * A page can't do that setup: SillyTavern has no route that changes its
 * config.yaml, writes to its plugins folder or restarts it, on purpose,
 * because a server plugin runs on the computer itself. So the setup is one
 * file to run on that computer (server-plugin/setup.mjs), and this module
 * works out where that file is inside SillyTavern's folder, so Settings can
 * say exactly where to go and what to run.
 *
 * Pure but for what is passed in.
 */

/** Names that can go in a command line as they are. Anything else, and no command is offered. */
const PLAIN = /^[A-Za-z0-9._-]+$/;

/** The extension's folder name, from the address its files are served at (…/third-party/<folder>/index.js). */
export function folderOf(moduleUrl) {
    const found = /\/third-party\/([^/?#]+)\//.exec(String(moduleUrl || ''));
    if (!found) return '';
    try { return decodeURIComponent(found[1]); } catch { return ''; }
}

/**
 * Where the extension's folder is, counted from SillyTavern's own folder:
 * under one user's data ('local'), or with SillyTavern's own files when it
 * was installed for everyone ('global'). '' when that isn't known.
 */
export function placeOf({ folder, type, handle }) {
    if (!folder || !PLAIN.test(folder)) return '';
    if (type === 'local' && handle && PLAIN.test(handle)) return `data/${handle}/extensions/${folder}`;
    if (type === 'global') return `public/scripts/extensions/third-party/${folder}`;
    return '';
}

/** The one command that does the setup, run in a terminal opened in SillyTavern's folder. */
export const commandOf = (place) => (place ? `node ${place}/server-plugin/setup.mjs` : '');

/**
 * @param {object} deps
 * @param {typeof fetch} deps.fetchFn
 * @param {() => object} [deps.headers]   SillyTavern's request headers
 * @param {string} [deps.moduleUrl]       the address the extension's own files are served at
 * @param {((text: string) => Promise<void>)|null} [deps.copy]  puts text on the clipboard, where the browser allows it
 */
export function makeSetupHelp({ fetchFn, headers = () => ({}), moduleUrl = '', copy = null }) {
    const folder = folderOf(moduleUrl);
    let place = '';
    let looking = null;
    let copied = false;

    /** Asks SillyTavern which of its two extension folders this one is in, and whose data it is. */
    async function look() {
        try {
            const ask = (path) => fetchFn(path, { headers: headers(), cache: 'no-store' }).then(res => (res.ok ? res.json() : null));
            const [all, me] = await Promise.all([ask('/api/extensions/discover'), ask('/api/users/me')]);
            const mine = (Array.isArray(all) ? all : []).find(x => x && x.name === `third-party/${folder}`);
            place = placeOf({ folder, type: mine ? mine.type : '', handle: me ? me.handle : '' });
        } catch {
            place = '';
        }
        if (!place) looking = null;     // asked again next time
    }

    return {
        /** What Settings shows: the folder and the command when known, and whether the command was just copied. */
        view: () => ({ place, command: commandOf(place), canCopy: Boolean(copy), copied }),

        /** Finds the folder, once. Resolves when it is known, or can't be. */
        find() {
            if (!folder) return Promise.resolve();
            if (!looking) looking = look();
            return looking;
        },

        /** Puts the command on the clipboard. */
        async copy() {
            const text = commandOf(place);
            copied = false;
            if (!text || !copy) return false;
            try { await copy(text); copied = true; } catch { copied = false; }
            return copied;
        },
    };
}
