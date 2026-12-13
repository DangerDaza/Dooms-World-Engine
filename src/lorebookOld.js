/**
 * The lorebooks Dooms World Engine kept for itself before it linked to
 * SillyTavern's (13 Dec 2026): one file per book in SillyTavern's user
 * files (`dwe-lorebook-<id>.json`), and a short list of them
 * (`dwe-lorebooks.json`). Nothing writes these any more. They are read
 * once, by the move (src/lorebookMove.js), and stay where they are as a
 * backup until the person has them removed from Settings.
 *
 * Takes the same "disk" object as src/store.js.
 */

import { entryFields, storyId, MAX_ENTRIES, MAX_BOOK_ABOUT } from './lorebooks.js';

export const OLD_BOOKS_FILE = 'dwe-lorebooks.json';
const OLD_ID = /^lb_[a-z0-9]{4,32}$/;
/** An id of a book as Dooms World Engine used to keep them (`lb_…`): what a link held before it held a name. */
export const isOldBookId = (v) => typeof v === 'string' && OLD_ID.test(v);
export const oldBookFile = (id) => `dwe-lorebook-${id}.json`;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * A book as it was kept: { id, name, about, canonOf, from, entries }.
 * `from` is the SillyTavern book it was copied from ('' for one made
 * here), and an entry's `uid` its number in that book (null for an entry
 * added here). Null for anything that is not one.
 */
export function normalizeOldBook(raw) {
    if (!isObj(raw) || !isOldBookId(raw.id)) return null;
    const entries = [];
    for (const e of Array.isArray(raw.entries) ? raw.entries : []) {
        if (!isObj(e)) continue;
        entries.push({ uid: Number.isInteger(e.uid) && e.uid >= 0 ? e.uid : null, ...entryFields(e) });
        if (entries.length >= MAX_ENTRIES) break;
    }
    const imported = isObj(raw.imported) && raw.imported.from === 'st' && typeof raw.imported.name === 'string' ? raw.imported.name.trim().slice(0, 200) : '';
    return {
        id: raw.id,
        name: typeof raw.name === 'string' ? raw.name.replace(/\s+/g, ' ').trim().slice(0, 120) : '',
        about: typeof raw.about === 'string' ? raw.about.replace(/\r\n/g, '\n').trim().slice(0, MAX_BOOK_ABOUT) : '',
        canonOf: storyId(raw.canonOf),
        from: imported,
        entries,
    };
}

/**
 * @param {{ read(name: string): Promise<string|null>, remove(name: string): Promise<void> }} disk
 */
export function makeOldLorebooks(disk) {
    /** The ids on the old list; [] when there never was one. Throws when the list is there and can't be read. */
    async function ids() {
        const raw = await disk.read(OLD_BOOKS_FILE);
        if (raw == null) return [];
        let parsed;
        try { parsed = JSON.parse(raw); } catch { throw new Error('The old lorebook list file could not be read'); }
        const out = [];
        for (const b of isObj(parsed) && Array.isArray(parsed.books) ? parsed.books : []) if (isObj(b) && isOldBookId(b.id) && !out.includes(b.id)) out.push(b.id);
        return out;
    }

    return {
        ids,

        /** Whether there is anything of the old library left on disk. */
        async any() { return (await disk.read(OLD_BOOKS_FILE)) != null; },

        /** An old book, or null when its file is missing or unreadable. */
        async load(id) {
            const raw = await disk.read(oldBookFile(id));
            if (raw == null) return null;
            try { const book = normalizeOldBook(JSON.parse(raw)); return book && book.id === id ? book : null; } catch { return null; }
        },

        /** Removes every old book's file and then the list. Answers how many books' files went. */
        async removeAll() {
            const all = await ids();
            for (const id of all) await disk.remove(oldBookFile(id));
            await disk.remove(OLD_BOOKS_FILE);
            return all.length;
        },
    };
}
