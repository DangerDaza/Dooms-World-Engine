/**
 * Lorebooks, read from SillyTavern and written back to it. The books are
 * SillyTavern's own (its World Info files); Dooms World Engine keeps no
 * copy of any, only links to them by name (src/lorebookLinks.js).
 *
 * `source` is how SillyTavern is reached (`st.books` in
 * src/sillytavern.js), so tests run this against memory
 * (`makeMemoryBooks`). Everything written goes through SillyTavern's own
 * save, so its World Info editor shows the change at once.
 *
 * A book is only ever changed, never written whole over SillyTavern's:
 * a save puts the differences between the book as it was read and the
 * book as it is now into SillyTavern's record as it stands at that
 * moment (`putIntoSillyTavern`), so settings and entries the screens
 * never showed, and anything SillyTavern's own editor changed meanwhile,
 * stay as they are.
 */

import { bookFromSillyTavern, putIntoSillyTavern, sillyTavernFromBook, marksOf, isSillyTavernBook } from './lorebookSillyTavern.js';
import { indexEntryOf, unreadLine, sortedBooks, nameProblem, fitsAFile, sameBookName, normalizeBook, isBookName } from './lorebooks.js';

/** An error whose message is a sentence for the person, to be shown as it is. */
export const refusal = (sentence) => Object.assign(new Error(sentence), { said: true });

const clone = (v) => JSON.parse(JSON.stringify(v));

/**
 * @param {object} source  SillyTavern's lorebooks:
 *   names() the names it holds now (no request), list() every book as { name, extensions } (one request),
 *   read(name) a book's record (a copy), write(name, data), remove(name),
 *   and where it can: refresh(), uses(name) → { on, cards, personas }, keepOn(name), onChanged(fn(name, data))
 */
export function makeLorebookStore(source, { log = console } = {}) {
    let listed = null;            // [{ name, canonOf }], as SillyTavern last listed them
    const bases = new Map();      // name → the book as last read or written here: what a save's changes are measured against
    const seen = new Map();       // name → its line with counts, for books that have been read
    let line = Promise.resolve();
    /** One write at a time, in the order asked. */
    const inTurn = (fn) => { const next = line.then(fn, fn); line = next.catch(() => {}); return next; };

    const namesNow = () => { try { return (source.names() || []).filter(isBookName); } catch { return []; } };
    const has = (name) => namesNow().includes(name);

    async function listing(fresh = false) {
        if (listed && !fresh) return listed;
        let rows = null;
        try { rows = await source.list(); } catch (err) { log.warn('[Dooms World Engine] SillyTavern\'s lorebooks could not be listed', err); }
        if (!Array.isArray(rows)) rows = namesNow().map(name => ({ name, extensions: {} }));
        const next = [];
        for (const r of rows) if (r && isBookName(r.name) && !next.some(x => x.name === r.name)) next.push({ name: r.name, canonOf: marksOf({ extensions: r.extensions }).canonOf });
        if (typeof source.refresh === 'function' && next.some(r => !has(r.name))) {    // made somewhere else since SillyTavern last looked
            try { await source.refresh(); } catch (err) { log.warn('[Dooms World Engine] SillyTavern\'s lorebook list was not refreshed', err); }
        }
        const names = new Set(next.map(r => r.name));
        for (const n of [...seen.keys()]) if (!names.has(n)) { seen.delete(n); bases.delete(n); }
        listed = next;
        return listed;
    }

    /** SillyTavern's record of a book (a copy), or null when it has no book of that name. */
    async function raw(name) {
        if (!isBookName(name)) return null;
        if (!has(name)) {
            if (listed) return null;
            await listing();    // nothing was listed yet: SillyTavern may not have been asked
            if (!has(name)) return null;
        }
        const data = await source.read(name);
        return isSillyTavernBook(data) ? data : null;
    }

    function remember(name, book) {
        bases.set(name, book);
        seen.set(name, indexEntryOf(book));
        if (listed) {
            const at = listed.find(r => r.name === name);
            if (at) at.canonOf = book.canonOf; else listed.push({ name, canonOf: book.canonOf });
        }
        return book;
    }

    function forget(name) {
        bases.delete(name);
        seen.delete(name);
        if (listed) listed = listed.filter(r => r.name !== name);
    }

    if (typeof source.onChanged === 'function') {
        source.onChanged((name, data) => {    // SillyTavern saved a book (its own editor, or us): keep the counts right
            if (!isBookName(name) || !isSillyTavernBook(data)) return;
            const book = bookFromSillyTavern(name, data);
            if (!book) return;
            seen.set(name, indexEntryOf(book));
            const at = listed ? listed.find(r => r.name === name) : null;
            if (at) at.canonOf = book.canonOf;
        });
    }

    /** The name already taken that `name` would be the same file as, or ''. */
    const takenBy = (names, name) => names.find(n => sameBookName(n, name)) || '';
    const freshNames = async () => (await listing(true)).map(r => r.name);

    async function load(name) {
        const data = await raw(name);
        const book = data ? bookFromSillyTavern(name, data) : null;
        return book ? remember(name, book) : null;
    }

    return {
        /** Every book SillyTavern has, by name: { id, name, entries, always, off, canonOf }. The counts are null for a book that has not been read yet. */
        async list({ fresh = false } = {}) {
            return sortedBooks((await listing(fresh)).map(r => (seen.has(r.name) ? { ...seen.get(r.name), canonOf: r.canonOf } : unreadLine(r.name, r.canonOf))));
        },

        /** Every book's name. */
        async names({ fresh = false } = {}) { return (await listing(fresh)).map(r => r.name); },

        /** Whether SillyTavern has a book of exactly that name now. */
        has,

        raw,

        /** A book as the screens show it, or null when SillyTavern has no book of that name. */
        load,

        /**
         * Puts what was changed in `book` into SillyTavern's book. Answers
         * { book, renumbered }: the book as SillyTavern now has it, and
         * the entries that got another number than they had here; or null
         * when SillyTavern no longer has the book.
         */
        save(book) {
            return inTurn(async () => {
                const clean = normalizeBook(book);
                if (!clean) throw new Error('Not a lorebook');
                const name = clean.id;
                const data = await raw(name);
                if (!data) return null;
                const put = putIntoSillyTavern(data, bases.get(name) || bookFromSillyTavern(name, data), clean);
                const fresh = bookFromSillyTavern(name, put.data);
                if (put.changed) await source.write(name, put.data);
                return { book: remember(name, fresh), renumbered: put.renumbered };
            });
        },

        /** Makes a new book in SillyTavern. Refuses, in words, a name it can't have or that is taken (capitals aside). */
        create(name, fields = {}) {
            return inTurn(async () => {
                const problem = nameProblem(name);
                if (problem) throw refusal(problem);
                const taken = takenBy(await freshNames(), name);
                if (taken) throw refusal(`SillyTavern already has a lorebook called "${taken}". Choose another name.`);
                const book = normalizeBook({ ...fields, id: name, entries: fields.entries || [] });
                const data = sillyTavernFromBook(book);
                const fresh = bookFromSillyTavern(name, data);
                await source.write(name, data);
                return remember(name, fresh);
            });
        },

        /**
         * Writes a whole SillyTavern record as a book: a new one, or, only
         * with `replace`, in place of the one of that name. For a book that
         * arrives whole (a world's file, the move of the old library).
         */
        put(name, data, { replace = false } = {}) {
            return inTurn(async () => {
                if (!fitsAFile(name)) throw refusal(nameProblem(name) || 'SillyTavern cannot keep a file of that name.');
                if (!isSillyTavernBook(data)) throw new Error('Not a SillyTavern lorebook');
                const taken = takenBy(await freshNames(), name);
                if (taken && (!replace || taken !== name)) throw refusal(`SillyTavern already has a lorebook called "${taken}".`);
                const copy = clone(data);
                const fresh = bookFromSillyTavern(name, copy);
                await source.write(name, copy);
                return remember(name, fresh);
            });
        },

        /**
         * Gives a book another name: SillyTavern keeps a book as a file of
         * its name, so the book is written under the new name and the old
         * file removed. Links in Dooms World Engine are the caller's to
         * move (src/lorebookActions.js). Refuses, in words, when the name
         * can't be had or SillyTavern itself links the book.
         */
        rename(from, to) {
            return inTurn(async () => {
                const problem = nameProblem(to);
                if (problem) throw refusal(problem);
                const names = await freshNames();
                if (!names.includes(from) || !has(from)) throw refusal('That lorebook is no longer in SillyTavern.');
                if (from === to) return load(from);
                if (sameBookName(from, to)) throw refusal('Those two names differ only in their capitals, and SillyTavern keeps both as one file. Give it another name first.');
                const taken = takenBy(names, to);
                if (taken) throw refusal(`SillyTavern already has a lorebook called "${taken}". Choose another name.`);
                const uses = typeof source.uses === 'function' ? await source.uses(from) : { on: false, cards: 0, personas: 0 };
                if (uses.cards || uses.personas) {
                    const what = [uses.cards ? `${uses.cards} of its characters` : '', uses.personas ? `${uses.personas} of its personas` : ''].filter(Boolean).join(' and ');
                    throw refusal(`SillyTavern itself links this book to ${what}, and those links would be lost. Rename it in SillyTavern's World Info instead, then point the links here at its new name.`);
                }
                const data = await source.read(from);
                if (!isSillyTavernBook(data)) throw refusal('That lorebook could not be read.');
                const fresh = bookFromSillyTavern(to, data);
                await source.write(to, data);
                await source.remove(from);
                if (uses.on && typeof source.keepOn === 'function') {
                    try { await source.keepOn(to); } catch (err) { log.warn('[Dooms World Engine] the renamed lorebook was not kept switched on in SillyTavern', err); }
                }
                forget(from);
                return remember(to, fresh);
            });
        },

        /** Removes the book from SillyTavern. It is gone for SillyTavern too. */
        remove(name) {
            return inTurn(async () => {
                if (has(name)) await source.remove(name);
                forget(name);
            });
        },

        /** How SillyTavern itself uses a book: { on, cards, personas }. */
        async uses(name) {
            if (typeof source.uses !== 'function') return { on: false, cards: 0, personas: 0 };
            try { return await source.uses(name); } catch { return { on: false, cards: 0, personas: 0 }; }
        },

        /** Reads SillyTavern's list again next time. */
        refresh() { listed = null; },
    };
}

/**
 * SillyTavern's lorebooks in memory, for tests: the same `source` the
 * store takes. `books` is { name: record }.
 */
export function makeMemoryBooks(books = {}) {
    const data = new Map(Object.entries(books).map(([name, record]) => [name, JSON.stringify(record)]));
    const listeners = [];
    const on = new Set();
    return {
        data,
        writes: [],
        removed: [],
        on,
        linked: new Map(),    // name → { cards, personas }, for a book SillyTavern itself links
        record(name) { return data.has(name) ? JSON.parse(data.get(name)) : null; },
        names: () => [...data.keys()],
        async list() { return [...data.entries()].map(([name, text]) => ({ name, extensions: JSON.parse(text).extensions || {} })); },
        async read(name) { return data.has(name) ? JSON.parse(data.get(name)) : { entries: {} }; },    // as SillyTavern does: a book it lacks reads as an empty one
        async write(name, record) {
            data.set(name, JSON.stringify(record));
            this.writes.push(name);
            for (const fn of listeners) fn(name, JSON.parse(data.get(name)));
        },
        async remove(name) { data.delete(name); on.delete(name); this.removed.push(name); },
        async uses(name) { return { on: on.has(name), cards: 0, personas: 0, ...(this.linked.get(name) || {}) }; },
        async keepOn(name) { on.add(name); },
        onChanged(fn) { listeners.push(fn); },
    };
}
