/**
 * The one-time move of the lorebooks Dooms World Engine used to keep for
 * itself (src/lorebookOld.js) to SillyTavern's own books, which are the
 * only lorebooks there are since 13 Dec 2026 (Dazia: link SillyTavern's
 * books, no copies). It runs by itself the first time Dooms World Engine
 * starts after that update, and says what it did on the Lorebooks tab.
 *
 * For each old book:
 * - a copy of a SillyTavern book that still says what SillyTavern's book
 *   says is dropped for a link to SillyTavern's book;
 * - a copy that was changed here is written to SillyTavern as a new book
 *   with "(from DWE)" on its name, and SillyTavern's own is left alone;
 * - a book made here (a story's Canon book too), or one whose original is
 *   gone from SillyTavern, is written to SillyTavern under its own name,
 *   with "(from DWE)" on it when another book already has that name.
 * Then every link (they were ids) is pointed at the book's name.
 *
 * Three rules: no book of SillyTavern's is ever written over; the old
 * files are only read (they stay as a backup until the person has them
 * removed in Settings); and a move that was cut short can simply run
 * again (a book it already wrote is found and linked, not written twice).
 */

import { fileSafeName, sameBookName, entryFields, normalizeBook, MAX_UID } from './lorebooks.js';
import { bookFromSillyTavern, sillyTavernFromBook, sameBookData, isSillyTavernBook } from './lorebookSillyTavern.js';
import { repointBooks, placesOf } from './lorebookLinks.js';
import { isOldBookId } from './lorebookOld.js';

/** What goes on the name of a book written beside one of the same name. */
export const MOVED_MARK = 'from DWE';
const MOST_ROWS = 3000;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const DID = Object.freeze(['linked', 'written', 'found', 'unreadable']);
const WHY = Object.freeze(['', 'changed', 'own', 'gone']);

/** What the settings keep of the move (`lorebookMove`). */
export function normalizeMoveState(raw) {
    const r = isObj(raw) ? raw : {};
    const report = [];
    for (const row of Array.isArray(r.report) ? r.report : []) {
        if (!isObj(row) || !DID.includes(row.did)) continue;
        report.push({ old: typeof row.old === 'string' ? row.old.slice(0, 200) : '', did: row.did, name: typeof row.name === 'string' ? row.name.slice(0, 200) : '', why: WHY.includes(row.why) ? row.why : '', note: row.note === true });
        if (report.length >= MOST_ROWS) break;
    }
    const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
    return {
        done: r.done === true,          // every old book has a home in SillyTavern and every link is a name
        at: Number.isFinite(r.at) ? r.at : 0,
        seen: r.seen === true,          // the person has put the report away
        report,                         // what became of each old book; emptied once seen
        books: count(r.books),          // how many old books there were
        links: count(r.links),          // how many links were pointed at a name
        dropped: count(r.dropped),      // links to books that were already gone, taken away
        unread: count(r.unread),        // worlds that could not be read, whose links are still to be moved
        failed: typeof r.failed === 'string' ? r.failed.slice(0, 300) : '',
    };
}

/** SillyTavern's record for an old book, as Dooms World Engine had it: its entries in its order, each keeping the number it had in SillyTavern when it had one. */
export function recordOfOld(old) {
    const taken = new Set();
    const numbered = old.entries.map((e) => {
        if (e.uid === null || e.uid > MAX_UID || taken.has(e.uid)) return null;
        taken.add(e.uid);
        return e.uid;
    });
    let next = taken.size ? Math.max(...taken) + 1 : 0;
    const entries = old.entries.map((e, i) => ({ ...entryFields(e), uid: numbered[i] === null ? next++ : numbered[i] }));
    return sillyTavernFromBook(normalizeBook({ id: 'book', about: old.about, canonOf: old.canonOf, entries }));
}

const shown = (entries) => JSON.stringify(entries.map(e => entryFields(e)));

/** Whether an old book still says what a SillyTavern record says: the same entries, in the same order. */
export function sameAsSillyTavern(old, data) {
    const theirs = bookFromSillyTavern('book', data);
    return !!theirs && shown(old.entries) === shown(theirs.entries);
}

/**
 * Where one old book goes.
 * @param {object} old  src/lorebookOld.js normalizeOldBook
 * @param {string[]} names  the names SillyTavern has, and those this move is about to use
 * @param {(name: string) => Promise<object|null>} read  SillyTavern's record of a book
 * @returns {Promise<{ did: 'linked'|'written'|'found', name: string, why: string, record?: object }>}
 */
export async function placeOf(old, names, read) {
    const called = (n) => names.find(x => sameBookName(x, n)) || '';
    const original = old.from ? called(old.from) : '';
    let why = old.from ? 'gone' : 'own';
    if (original) {
        const theirs = await read(original);
        if (isSillyTavernBook(theirs) && sameAsSillyTavern(old, theirs)) return { did: 'linked', name: original, why: '' };
        why = 'changed';
    }
    const record = recordOfOld(old);
    const own = fileSafeName(old.name) || fileSafeName(old.from) || 'Lorebook';
    const room = own.slice(0, 100).trim();
    for (let n = 0; n < 500; n++) {
        if (n === 0 && original && sameBookName(own, original)) continue;    // that name is SillyTavern's own book, which says something else
        const name = n === 0 ? own : n === 1 ? `${room} (${MOVED_MARK})` : `${room} (${MOVED_MARK} ${n})`;
        const there = called(name);
        if (!there) return { did: 'written', name, why, record };
        const theirs = await read(there);
        if (isSillyTavernBook(theirs) && sameBookData(theirs, record)) return { did: 'found', name: there, why };    // written by an earlier run of this move
    }
    return { did: 'written', name: `${room} (${MOVED_MARK} ${Date.now()})`, why, record };
}

/**
 * @param {object} deps
 * @param {object} deps.old         the old library (src/lorebookOld.js makeOldLorebooks)
 * @param {object} deps.lorebooks   SillyTavern's lorebooks (src/lorebookStore.js)
 * @param {object} deps.store       worlds
 * @param {object} deps.characters  the character library
 * @param {{ get(): any, set(value: any): void }} deps.prefs  the settings' `lorebookMove`
 */
export function makeLorebookMove({ old, lorebooks, store, characters, prefs, now = () => Date.now(), log = console }) {
    let running = null;
    let busy = false;
    let backup = null;    // whether the old files are still on disk; null until looked for
    const listeners = [];
    const state = () => normalizeMoveState(prefs.get());
    const told = () => { for (const fn of listeners) { try { fn(); } catch (err) { log.warn('[Dooms World Engine] a listener of the lorebook move failed', err); } } };

    async function move() {
        const ids = await old.ids();
        backup = ids.length > 0 || await old.any();
        if (!ids.length) {
            prefs.set({ ...state(), done: true, at: now(), seen: true, report: [], failed: '' });    // there never was an old library: nothing to say
            return;
        }
        const taken = await lorebooks.names({ fresh: true });
        const to = new Map();
        const report = [];
        for (const id of ids) {
            const book = await old.load(id);
            if (!book) { to.set(id, ''); report.push({ old: '', did: 'unreadable', name: '', why: '', note: false }); continue; }
            const place = await placeOf(book, taken, (name) => lorebooks.raw(name));
            if (place.did === 'written') {
                await lorebooks.put(place.name, place.record);
                taken.push(place.name);
            }
            to.set(id, place.name);
            report.push({ old: book.name || book.from, did: place.did === 'found' ? 'written' : place.did, name: place.name, why: place.why, note: place.did === 'linked' && !!book.about });
        }

        // Every link was an id: each becomes its book's name. A link to a book that was already gone goes.
        const worlds = [];
        let unread = 0;
        for (const line of store.list()) {
            let world = null;
            try { world = await store.load(line.id); } catch (err) { log.warn('[Dooms World Engine] a world could not be read for the lorebook move', err); }
            if (world) worlds.push(world); else unread++;
        }
        const library = await characters.load();
        let dropped = 0;
        for (const p of placesOf(worlds, library)) {
            for (const id of p.books) if (isOldBookId(id) && !to.has(id)) { to.set(id, ''); }
        }
        for (const p of placesOf(worlds, library)) for (const id of p.books) if (to.get(id) === '') dropped++;
        const changed = repointBooks(worlds, library, to, now());
        for (const world of changed.worlds) await store.update(world.id, (current) => repointBooks([current], null, to, now()).worlds[0] || current);
        if (changed.library) await characters.save(changed.library);
        prefs.set({ done: unread === 0, at: now(), seen: false, report, books: ids.length, links: changed.links - dropped, dropped, unread, failed: '' });
    }

    function run() {
        if (running) return running;
        running = (async () => {
            busy = true;
            if (state().done) {
                if (backup === null) { try { backup = await old.any(); } catch { backup = false; } }
                return;
            }
            try {
                await move();
            } catch (err) {
                log.error('[Dooms World Engine] the lorebooks could not be moved to SillyTavern', err);
                prefs.set({ ...state(), done: false, failed: err && err.said ? err.message : 'The lorebooks kept in Dooms World Engine could not all be moved to SillyTavern.' });
            }
        })().finally(() => { busy = false; told(); });
        return running;
    }

    return {
        /** Starts the move when it has not run; answers once it is over, however it ended. Never throws. */
        settled: () => run(),

        /** Runs it again after it failed or was cut short. */
        again() { if (!state().done) { running = null; } return run(); },

        /** For the Lorebooks tab and Settings: how the move stands. */
        view() { return { ...state(), running: busy, backup: backup === true }; },

        /** The report was read: it is put away, and its rows let go. */
        seen() { const s = state(); prefs.set({ ...s, seen: true, report: [] }); told(); },

        /** Removes the old library's files for good (Settings asks first). Answers how many books' files went. */
        async removeBackup() {
            const n = await old.removeAll();
            backup = false;
            told();
            return n;
        },

        /** Calls fn when the move ended or its state changed, so a screen can be drawn again. */
        onChange(fn) { listeners.push(fn); },
    };
}
