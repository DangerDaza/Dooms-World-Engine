/**
 * The notification log: every passing notice SillyTavern puts up (its
 * "toasts": errors, warnings, information, and things done), kept after the
 * notice is gone, newest first (Dazia, 22 Dec 2026: "bring over the
 * notification log from Des and we need it to be the most recent at the
 * top"). Written fresh from what DES's log did.
 *
 * Pure. It is handed SillyTavern's `toastr` to listen to (`listenTo`), and
 * a small `home` ({ get(), set(list) }) to keep the list in, which index.js
 * makes over the browser's localStorage so a reload keeps it.
 *
 * The notices still show exactly as they always do: each of the four is
 * passed on to SillyTavern's own, untouched, and nothing here can stop one.
 */

/** The kinds, in the order the screen names them. */
export const LEVELS = Object.freeze(['error', 'warning', 'info', 'success']);

/** What each kind is called on the screen and in what is copied. */
export const LEVEL_WORDS = Object.freeze({ error: 'Error', warning: 'Warning', info: 'Info', success: 'Done' });

/** How many are kept; the oldest go first. */
export const MOST = 200;

/** The longest a notice's words may be, so one huge error can't fill the browser's storage. */
export const LONGEST = 4000;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/**
 * A notice's words as plain text. SillyTavern sometimes hands a notice
 * HTML (with `escapeHtml: false`), and sometimes an object: tags are taken
 * out, a line break kept as one, and anything else written out as JSON.
 */
export function plainText(value) {
    if (value === null || value === undefined) return '';
    let text;
    if (typeof value === 'string') text = value;
    else if (value instanceof Error) text = value.message || String(value);
    else if (typeof value === 'object') { try { text = JSON.stringify(value, null, 2); } catch { text = String(value); } }
    else text = String(value);
    text = text
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|li|h\d)>/gi, '\n')
        .replace(/<[^>]*>/g, '')
        .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+\d*);/gi, (all, name) => {
            const low = name.toLowerCase();
            if (ENTITIES[low] !== undefined) return ENTITIES[low];
            if (low.startsWith('#x')) { const n = parseInt(low.slice(2), 16); return Number.isFinite(n) ? String.fromCodePoint(n) : all; }
            if (low.startsWith('#')) { const n = parseInt(low.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : all; }
            return all;
        })
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return text.length > LONGEST ? `${text.slice(0, LONGEST)}…` : text;
}

/** One kept notice, or null when it is not one. */
export function normalizeNotice(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const level = LEVELS.includes(raw.level) ? raw.level : null;
    const at = Number(raw.at);
    if (!level || !Number.isFinite(at) || at <= 0) return null;
    const text = typeof raw.text === 'string' ? raw.text.slice(0, LONGEST + 1) : '';
    const title = typeof raw.title === 'string' ? raw.title.slice(0, LONGEST + 1) : '';
    if (!text && !title) return null;
    const out = { at, level, title, text };
    if (Number.isInteger(raw.times) && raw.times > 1) out.times = raw.times;
    return out;
}

/** A kept list, newest first, anything malformed dropped. */
export function normalizeNotices(raw) {
    return (Array.isArray(raw) ? raw : []).map(normalizeNotice).filter(Boolean).slice(0, MOST);
}

const two = (n) => String(n).padStart(2, '0');

/** "14:05:09". */
export const clockOf = (ms) => { const d = new Date(ms); return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };

/** "2026-12-22", in the browser's own time. */
export const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

/** The list as text, newest first, as Copy all puts it on the clipboard. */
export function noticesAsText(list) {
    if (!list.length) return '(no notifications)';
    return list.map(n => {
        const label = `[${dayOf(n.at)} ${clockOf(n.at)}] [${LEVEL_WORDS[n.level].toUpperCase()}]${n.times ? ` (x${n.times})` : ''}`;
        return n.title && n.text ? `${label} ${n.title}: ${n.text}` : `${label} ${n.title || n.text}`;
    }).join('\n');
}

/** The same notice again within this long counts once more on the last row, rather than a row of its own. */
export const SAME_WITHIN = 10000;

/**
 * @param {object} [deps]
 * @param {{ get(): any, set(list: object[]): void }|null} [deps.home]  where the list is kept between visits
 * @param {() => number} [deps.now]
 */
export function makeNoticeLog({ home = null, now = () => Date.now() } = {}) {
    let list = [];
    try { list = normalizeNotices(home ? home.get() : []); } catch { list = []; }
    const hearers = new Set();
    let undo = null;

    function keep() {
        try { if (home) home.set(list); } catch { /* the browser refused (full, or private): the list stays for this visit */ }
        for (const fn of hearers) { try { fn(); } catch { /* one hearer failing must not stop the others */ } }
    }

    function add(level, message, title) {
        if (!LEVELS.includes(level)) return;
        const text = plainText(message);
        const head = plainText(title);
        if (!text && !head) return;
        const at = now();
        const last = list[0];
        if (last && last.level === level && last.text === text && last.title === head && at - last.at < SAME_WITHIN) {
            list = [{ ...last, at, times: (last.times || 1) + 1 }, ...list.slice(1)];
        } else {
            list = [{ at, level, title: head, text }, ...list].slice(0, MOST);
        }
        keep();
    }

    return {
        add,
        /** The notices, newest first. */
        list: () => list.slice(),
        /** How many errors came in after `since` (a time in ms). */
        errorsSince: (since) => list.filter(n => n.level === 'error' && n.at > since).length,
        clear() { list = []; keep(); },
        /** Calls fn whenever the list changes; answers what stops it. */
        onChange(fn) { hearers.add(fn); return () => hearers.delete(fn); },

        /**
         * Starts copying every notice `toastr` puts up from now on. Each of
         * its four is replaced by one that writes the notice down and then
         * calls the one it replaced, exactly as it was called, and answers
         * what that answered. Nothing a notice is can break the notice.
         * Answers what puts the four back (only where nothing has replaced
         * them since).
         */
        listenTo(toastr) {
            if (undo || !toastr || typeof toastr !== 'object' && typeof toastr !== 'function') return () => {};
            const was = {};
            const ours = {};
            for (const level of LEVELS) {
                const original = toastr[level];
                if (typeof original !== 'function') continue;
                was[level] = original;
                ours[level] = function (message, title, ...rest) {
                    try { add(level, message, title); } catch { /* never in the notice's way */ }
                    return original.call(this, message, title, ...rest);
                };
                toastr[level] = ours[level];
            }
            undo = () => {
                for (const level of Object.keys(was)) if (toastr[level] === ours[level]) toastr[level] = was[level];
                undo = null;
            };
            return undo;
        },
    };
}
