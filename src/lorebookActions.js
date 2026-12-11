/**
 * What the buttons and boxes on the Lorebooks screens do: books and their
 * entries, attaching books to a world, campaign, story or character, and
 * the import from SillyTavern.
 *
 * The app (src/app.js) owns the screen and hands this a small `host` to
 * read and change what is on it and redraw. Returns handlers that answer
 * true when an action was theirs.
 *
 * An entry is saved as it is typed. Each keystroke changes the book held
 * here at once, so the screen is always right, and the book is written a
 * moment after the typing stops. Every write of a book goes through one
 * queue, so an older copy can never land on top of a newer one. While
 * something is being typed nothing is redrawn: only the parts round the
 * box are refreshed (src/lorePage.js).
 */

import { makeBook, updateBook, addEntry, updateEntry, removeEntry, findEntry, keysFromText, entryLabel, roughTokens, indexEntryOf, ENTRY_SORTS } from './lorebooks.js';
import { setLinked, placesOf, attachedTo, attachBook } from './lorebookLinks.js';
import { bookFromSillyTavern, isSillyTavernBook } from './lorebookSillyTavern.js';
import { updateCharacter } from './library.js';
import { LORE_LEVELS } from './lorebookScreens.js';
import { bookRows, entryRows, saveMark, sizeMark, entryName, footLine, SHOWS } from './loreLibraryScreens.js';
import { makeLorePage } from './lorePage.js';

/** How long after the last keystroke an entry is written, in milliseconds. */
export const SAVE_AFTER = 600;

/**
 * The library with each character brought over from DES linked to the book
 * DES had for them, where that book has been copied in and the character
 * has no books yet. { library, linked }.
 */
export function linkDesCharacters(library, index, now = Date.now()) {
    const bookOf = new Map(index.filter(b => b.from).map(b => [b.from, b.id]));
    let next = library;
    let linked = 0;
    for (const c of library.characters) {
        const id = c.imported && c.imported.lorebook ? bookOf.get(c.imported.lorebook) : null;
        if (!id || c.lorebooks.length) continue;
        next = updateCharacter(next, c.id, { lorebooks: [id] }, now);
        linked++;
    }
    return { library: next, linked };
}

/**
 * @param {object} host  { setUi(patch), draw(), change(fn, failMessage), go(route), route(), world(), setWorld(w), herePath(), library(), setLibrary(l), root?() }
 * @param {object} deps
 * @param {object} deps.books        the lorebook store (src/lorebookStore.js)
 * @param {object} deps.worlds       the world store
 * @param {object} deps.characters   the character library store
 * @param {{ names(): Promise<string[]>, read(name: string): Promise<object|null> }} [deps.source]  SillyTavern's own lorebooks, for the import
 * @param {() => boolean} [deps.feeds]  whether this SillyTavern can take lorebook entries from us
 * @param {(form: object) => { get(name: string): any, getAll(name: string): any[] }} [deps.readForm]  a form's fields; tests pass their own
 * @param {{ put(part: string, html: string): void, narrow(input: object): void }} [deps.page]  the page's small changes (src/lorePage.js); tests pass their own
 * @param {(fn: Function, ms: number) => any} [deps.setTimer]  and deps.clearTimer: the clock for writing after typing stops
 */
export function makeLorebookActions(host, { books, worlds, characters, source = null, feeds = null, readForm = (form) => new FormData(form), page = null, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (t) => clearTimeout(t), now = () => Date.now(), random = Math.random, log = console }) {
    let index = books ? null : [];    // the short list of books, once read
    let failed = false;     // the short list could not be read
    let loading = null;
    let book = null;        // the book on screen, with everything typed so far
    let bookGone = false;
    let imp = null;         // the import screen's state (see renderLoreImport)

    let view = { find: '', show: 'all', entryFind: '', sort: 'book' };    // what the library screen is narrowed to
    let everyWorld = [];    // the worlds that could be read, for the tags and for attaching
    let places = null;      // every place a book can be attached; null until the worlds are read
    let used = null;        // where each book is attached
    let missed = 0;         // worlds whose file could not be read

    let save = '';          // how the entry on screen stands: '', 'saving', 'saved' or 'failed'
    let unsaved = false;    // `book` holds changes that are not written yet
    let timer = null;       // the wait after the last keystroke
    let queue = Promise.resolve();    // writes of books, one after another

    const screen = page || makeLorePage(() => (host.root ? host.root() : null));
    const relist = async () => { index = await books.list(); };
    const bookLevel = (route) => route.level === 'lorebook' || route.level === 'lore-entry';
    const libraryLevel = (route) => route.level === 'lorebooks' || bookLevel(route);
    const state = () => ({ index, failed, book, bookGone, imp, feeds: feeds ? feeds() : null, view, places, used, missed, save });

    /** Reads the short list once; every screen that names books needs it. Redraws when it arrives. */
    function ensureIndex() {
        if (index || !books) return Promise.resolve();
        if (!loading) {
            loading = books.list().then((list) => { index = list; failed = false; }, (err) => {
                log.error('[Dooms World Engine] loading the lorebook list failed', err);
                failed = true;
            }).finally(() => { loading = null; host.draw(); });
        }
        return loading;
    }

    async function openBook(id) {
        if (book && book.id === id) return;
        await queue;    // a change to this book may still be on its way to its file
        let found = null;
        try { found = await books.load(id); } catch (err) { log.error('[Dooms World Engine] loading a lorebook failed', err); }
        if (host.route().bookId !== id) return;    // they moved on while it loaded
        book = found;
        bookGone = !found;
    }

    /** Reads every world and the characters, for the tags that say where a book is attached. A world that can't be read is counted, not guessed at. */
    async function readPlaces() {
        let lost = 0;
        const read = await Promise.all(worlds.list().map(w => worlds.load(w.id).then((world) => { if (!world) lost++; return world; }, () => { lost++; return null; })));
        let library = host.library();
        if (!library) {
            try { library = await characters.load(); host.setLibrary(library); } catch (err) { log.error('[Dooms World Engine] loading the character library failed', err); }
        }
        everyWorld = read.filter(Boolean);
        missed = lost;
        places = placesOf(everyWorld, library);
        used = attachedTo(places);
    }

    // ─── Writing the book on screen ────────────────────────────────────────

    /** The parts of the screen that follow the book, refreshed in place. */
    function showSave() {
        screen.put('save', saveMark(state()));
        screen.put('foot', footLine(state()));
    }

    /** The book's line in the short list, kept up before its file is written, so names and counts never lag. */
    function touched() {
        if (book && index) index = index.map(b => (b.id === book.id ? indexEntryOf(book) : b));
    }

    /** Writes the book as it stands, after any write already under way. Answers when it has landed. */
    function write() {
        if (timer != null) { clearTimer(timer); timer = null; }
        if (!unsaved || !book) return queue;
        unsaved = false;
        const copy = book;
        queue = queue.then(async () => {
            try {
                const saved = await books.save(copy);
                await relist();
                if (book === copy) book = saved;
                else touched();    // more was typed meanwhile: the list shows that, and its own write follows
                if (!unsaved) save = 'saved';
            } catch (err) {
                log.error('[Dooms World Engine] saving a lorebook failed', err);
                if (book && book.id === copy.id) { unsaved = true; save = 'failed'; } else host.setUi({ error: `The last change to "${copy.name || 'Untitled lorebook'}" could not be saved. Check the connection to SillyTavern, then make the change again.` });
            }
            showSave();
            screen.put('books', bookRows(state(), host.route()));
        });
        return queue;
    }

    /** Changes the book on screen at once and writes it. `fn` gives the changed book, or the same book for no change. */
    function alter(fn) {
        if (!book) return false;
        const next = fn(book);
        if (!next || next === book) return false;
        book = next;
        unsaved = true;
        save = 'saving';
        touched();
        return true;
    }

    // ─── Books ─────────────────────────────────────────────────────────────

    async function addBook(name) {
        let made = null;
        await host.change(async () => {
            made = await books.save(makeBook(name, now(), random));
            await relist();
        });
        if (made) host.go({ level: 'lorebook', bookId: made.id });
    }

    function saveBook(form) {
        const data = readForm(form);
        const name = String(data.get('name') || '').trim();
        if (!name || !book) return;
        if (alter(b => updateBook(b, { name, about: String(data.get('about') || '') }, now()))) write();
        host.setUi({ bookEditing: false });
    }

    /** Deletes a book, and takes it off everything it was attached to. */
    async function deleteBook(id) {
        const ok = await host.change(async () => {
            if (book && book.id === id) { unsaved = false; if (timer != null) { clearTimer(timer); timer = null; } }
            await queue;
            await books.remove(id);
            if (book && book.id === id) { book = null; save = ''; }
            await relist();
        });
        if (!ok) return;
        try {
            if (!places) await readPlaces();
            await attachEverywhere(id, []);
        } catch (err) {
            log.warn('[Dooms World Engine] a deleted lorebook is still named where it was attached; it is simply not used', err);
        }
        host.go({ level: 'lorebooks' });
    }

    // ─── Entries ───────────────────────────────────────────────────────────

    function entryFields(form) {
        const data = readForm(form);
        const text = (k) => String(data.get(k) || '');
        const number = (k) => (text(k).trim() === '' ? undefined : Number(text(k)));
        return {
            title: text('title'),
            keys: keysFromText(text('keys')),
            alsoKeys: keysFromText(text('alsoKeys')),
            alsoRule: text('alsoRule'),
            content: text('content'),
            always: text('when') === 'always',
            order: number('order'),
            place: text('place'),
            depth: number('depth'),
            role: text('role'),
        };
    }

    /** What an entry's row shows, to tell whether the rows need refreshing. */
    const rowOf = (e) => JSON.stringify([entryLabel(e), e.always, e.keys.slice(0, 6), roughTokens(e.content), e.place, e.depth, e.order]);

    /** Something in the entry's form changed: the book here follows at once, and is written when the typing stops. */
    function typed(form) {
        const id = form.dataset.id || '';
        if (!book || book.id !== form.dataset.book) return;
        const before = findEntry(book, id);
        if (!before) return;
        const fields = entryFields(form);
        if (!alter((b) => {
            const next = updateEntry(b, id, fields, now());
            return JSON.stringify(findEntry(next, id)) === JSON.stringify(before) ? b : next;
        })) return;
        const after = findEntry(book, id);
        if (timer != null) clearTimer(timer);
        timer = setTimer(() => { timer = null; write(); }, SAVE_AFTER);
        screen.put('save', saveMark(state()));
        screen.put('size', sizeMark(after));
        screen.put('entry-name', entryName(after));
        if (rowOf(before) !== rowOf(after)) screen.put('entries', entryRows(state(), host.route()));
    }

    function addBlankEntry() {
        if (!book) return;
        let made = null;
        const fits = alter((b) => {
            const r = addEntry(b, {}, now(), random);
            if (r) made = r.entry;
            return r ? r.book : b;
        });
        if (!fits) { host.setUi({ error: 'This lorebook is full. Delete an entry, or put this one in another book.' }); return; }
        view = { ...view, entryFind: '' };    // or the new, empty entry would be hidden by what was being looked for
        write();
        host.go({ level: 'lore-entry', bookId: book.id, entryId: made.id });
    }

    function toggleEntry(id) {
        const e = book ? findEntry(book, id) : null;
        if (!e) return;
        alter(b => updateEntry(b, id, { enabled: !e.enabled }, now()));
        write();
        host.draw();
    }

    function deleteEntry(id) {
        if (!alter(b => removeEntry(b, id, now()))) return;
        write();
        host.go({ level: 'lorebook', bookId: book.id });
    }

    // ─── Attaching ─────────────────────────────────────────────────────────

    const ticked = (form) => readForm(form).getAll('books').map(String);

    async function saveLinks(form) {
        const world = host.world();
        if (!world) return;
        const ids = ticked(form);
        await host.change(async () => { host.setWorld(await worlds.save(setLinked(world, host.herePath(), ids, now()))); });
    }

    async function saveCharacterBooks(id, form) {
        const ids = ticked(form);
        const ok = await host.change(async () => { host.setLibrary(await characters.save(updateCharacter(host.library(), id, { lorebooks: ids }, now()))); });
        if (ok) host.setUi({ saved: true });
    }

    /** Attaches a book to exactly the places named, and writes each world and the characters that changed. */
    async function attachEverywhere(bookId, keys) {
        const changed = attachBook(everyWorld, host.library(), bookId, keys, now());
        try {
            for (const w of changed.worlds) {
                const saved = await worlds.save(w);
                const open = host.world();
                if (open && open.id === saved.id) host.setWorld(saved);
            }
            if (changed.library) host.setLibrary(await characters.save(changed.library));
        } finally {
            await readPlaces();    // whatever was written, the tags say what is so now
        }
    }

    async function saveAttach(form) {
        if (!places) return;
        const keys = readForm(form).getAll('place').map(String);
        await host.change(() => attachEverywhere(form.dataset.id || '', keys), 'The book could not be attached to everything you ticked. Nothing was lost; its tags show where it is attached now. Try again.');
    }

    // ─── Import from SillyTavern ───────────────────────────────────────────

    const found = (names) => names.map(name => ({ name, here: (index || []).some(b => b.from === name) }));

    /** Lists SillyTavern's lorebooks and shows what an import would do. Changes nothing. */
    async function lookAtSillyTavern() {
        if (imp && imp.status === 'running') return;
        if (!source) { imp = { status: 'none' }; return; }
        imp = { status: 'looking' };
        host.draw();
        try {
            const names = [...new Set((await source.names()).filter(n => typeof n === 'string' && n.trim()))].sort((a, b) => a.localeCompare(b));
            imp = names.length ? { status: 'ready', names, books: found(names), pick: 'new' } : { status: 'none' };
        } catch (err) {
            log.error('[Dooms World Engine] listing SillyTavern\'s lorebooks failed', err);
            imp = { status: 'unreachable' };
        }
    }

    async function runImport(form) {
        if (!source || !imp || !['ready', 'failed'].includes(imp.status)) return;
        const known = new Set(imp.names);
        const names = readForm(form).getAll('book').map(String).filter(n => known.has(n));
        if (!names.length) { host.setUi({ error: 'Tick at least one lorebook to copy.' }); return; }
        const all = imp.names;
        const result = { added: 0, updated: 0, entries: 0, limited: 0, linked: 0, missed: [] };
        imp = { ...imp, status: 'running', progress: { done: 0, total: names.length, name: '' } };
        host.setUi({ error: '' });
        try {
            await write();    // nothing typed is left behind a copy that replaces it
            for (let i = 0; i < names.length; i++) {
                const name = names[i];
                imp = { ...imp, progress: { done: i, total: names.length, name } };
                host.draw();
                let data = null;
                try { data = await source.read(name); } catch (err) { log.warn(`[Dooms World Engine] the SillyTavern lorebook ${name} was not read`, err); }
                if (!isSillyTavernBook(data)) { result.missed.push(name); continue; }
                const line = (await books.list()).find(b => b.from === name);
                const into = line ? await books.load(line.id) : null;
                if (line && !into) await books.remove(line.id);    // its file is gone: clear the line and copy it afresh
                const r = bookFromSillyTavern(name, data, { now: now(), random, into });
                const saved = await books.save(r.book);
                if (book && book.id === saved.id) book = saved;
                if (into) result.updated++; else result.added++;
                result.entries += r.copied;
                result.limited += r.limited;
            }
            await relist();
            const library = host.library() || await characters.load();
            const links = linkDesCharacters(library, index, now());
            if (links.linked) host.setLibrary(await characters.save(links.library));
            result.linked = links.linked;
            imp = { status: 'done', result };
        } catch (err) {
            log.error('[Dooms World Engine] the import from SillyTavern stopped', err);
            try { await relist(); } catch { /* the list on screen stays */ }
            imp = { status: 'failed', names: all, books: found(all), pick: 'new' };
        } finally {
            host.draw();
        }
    }

    // ─── What the app calls ────────────────────────────────────────────────

    /** A box on a Lorebooks screen was typed in, or a choice in one was changed. */
    function input(target) {
        const kind = target && target.dataset ? target.dataset.loreInput : '';
        if (kind === 'find') {
            view = { ...view, find: String(target.value || '') };
            screen.put('books', bookRows(state(), host.route()));
            return true;
        }
        if (kind === 'entry-find') {
            view = { ...view, entryFind: String(target.value || '') };
            screen.put('entries', entryRows(state(), host.route()));
            return true;
        }
        if (kind === 'sort') {
            const sort = String(target.value || '');
            view = { ...view, sort: ENTRY_SORTS.includes(sort) ? sort : 'book' };
            screen.put('entries', entryRows(state(), host.route()));
            return true;
        }
        if (kind === 'pick-find') { screen.narrow(target); return true; }
        const form = target && target.closest ? target.closest('form[data-action="entry-save"]') : null;
        if (!form) return false;
        typed(form);
        return true;
    }

    return {
        owns: (level) => LORE_LEVELS.includes(level),

        /** Called when any other screen opens: it may name books, and whatever was typed here is written now. */
        ensureIndex() { write(); return ensureIndex(); },
        state,

        /** Called when a Lorebooks screen is opened. Writes what was typed, clears the last book at once, then loads what the screen needs. */
        entered(route) {
            write();
            if (bookLevel(route) && (!book || book.id !== route.bookId)) { book = null; bookGone = false; view = { ...view, entryFind: '' }; }
            if (!unsaved && save !== 'failed') save = '';
            return (async () => {
                await ensureIndex();
                const jobs = [];
                if (bookLevel(route)) jobs.push(openBook(route.bookId));
                if (libraryLevel(route)) jobs.push(readPlaces().catch((err) => { log.error('[Dooms World Engine] reading where lorebooks are attached failed', err); }));
                if (route.level === 'lore-import') jobs.push(lookAtSillyTavern());
                await Promise.all(jobs);
            })();
        },

        input,
        change: input,

        click(action, btn) {
            const id = btn.dataset.id || '';
            switch (action) {
                case 'lore-show': view = { ...view, show: SHOWS.includes(btn.dataset.show) ? btn.dataset.show : 'all' }; host.draw(); return true;
                case 'entry-add': addBlankEntry(); return true;
                case 'entry-toggle': toggleEntry(id); return true;
                case 'entry-delete-yes': deleteEntry(id); return true;
                case 'book-edit-open': host.setUi({ bookEditing: true, attaching: false, confirming: '' }); return true;
                case 'book-edit-cancel': host.setUi({ bookEditing: false }); return true;
                case 'book-attach-open': host.setUi({ attaching: true, bookEditing: false, confirming: '' }); return true;
                case 'book-attach-cancel': host.setUi({ attaching: false }); return true;
                case 'book-delete-yes': deleteBook(id); return true;
                case 'links-open': host.setUi({ linking: true }); return true;
                case 'links-cancel': host.setUi({ linking: false }); return true;
                case 'lore-import-pick': if (imp && imp.books) { imp = { ...imp, pick: btn.dataset.pick || 'new' }; host.draw(); } return true;
                default: return false;
            }
        },

        submit(action, form) {
            const id = form.dataset.id || '';
            switch (action) {
                case 'book-add': { const name = String(readForm(form).get('name') || '').trim(); if (name) addBook(name); return true; }
                case 'book-save': saveBook(form); return true;
                case 'book-attach-save': saveAttach(form); return true;
                case 'entry-save': typed(form); if (unsaved) save = 'saving'; write(); showSave(); return true;    // Enter, or "Try again": written now
                case 'links-save': saveLinks(form); return true;
                case 'char-books-save': saveCharacterBooks(id, form); return true;
                case 'lore-import-run': runImport(form); return true;
                default: return false;
            }
        },

        /** Answers once everything typed has been written. For tests, and for anything that must not run ahead of a write. */
        settled: () => write(),
    };
}
