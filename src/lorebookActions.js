/**
 * What the buttons on the Lorebooks screens do: books and their entries,
 * linking books to a world, campaign, story or character, and the import
 * from SillyTavern.
 *
 * The app (src/app.js) owns the screen and hands this a small `host` to
 * read and change what is on it and redraw. Returns handlers that answer
 * true when an action was theirs.
 */

import { makeBook, updateBook, addEntry, updateEntry, removeEntry, findEntry, keysFromText } from './lorebooks.js';
import { setLinked } from './lorebookLinks.js';
import { bookFromSillyTavern, isSillyTavernBook } from './lorebookSillyTavern.js';
import { updateCharacter } from './library.js';
import { LORE_LEVELS } from './lorebookScreens.js';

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
 * @param {object} host  { setUi(patch), draw(), change(fn, failMessage), go(route), route(), world(), setWorld(w), herePath(), library(), setLibrary(l) }
 * @param {object} deps
 * @param {object} deps.books        the lorebook store (src/lorebookStore.js)
 * @param {object} deps.worlds       the world store
 * @param {object} deps.characters   the character library store
 * @param {{ names(): Promise<string[]>, read(name: string): Promise<object|null> }} [deps.source]  SillyTavern's own lorebooks, for the import
 * @param {() => boolean} [deps.feeds]  whether this SillyTavern can take lorebook entries from us
 * @param {(form: object) => { get(name: string): any, getAll(name: string): any[] }} [deps.readForm]  a form's fields; tests pass their own
 */
export function makeLorebookActions(host, { books, worlds, characters, source = null, feeds = null, readForm = (form) => new FormData(form), now = () => Date.now(), random = Math.random, log = console }) {
    let index = books ? null : [];    // the short list of books, once read
    let failed = false;     // the short list could not be read
    let loading = null;
    let book = null;        // the book on screen
    let bookGone = false;
    let imp = null;         // the import screen's state (see renderLoreImport)

    const relist = async () => { index = await books.list(); };
    const bookLevel = (route) => route.level === 'lorebook' || route.level === 'lore-entry';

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
        let found = null;
        try { found = await books.load(id); } catch (err) { log.error('[Dooms World Engine] loading a lorebook failed', err); }
        if (host.route().bookId !== id) return;    // they moved on while it loaded
        book = found;
        bookGone = !found;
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

    async function saveBook(form) {
        const data = readForm(form);
        const name = String(data.get('name') || '').trim();
        if (!name || !book) return;
        const ok = await host.change(async () => {
            book = await books.save(updateBook(book, { name, about: String(data.get('about') || '') }, now()));
            await relist();
        });
        if (ok) host.setUi({ saved: true });
    }

    async function deleteBook(id) {
        const ok = await host.change(async () => {
            await books.remove(id);
            if (book && book.id === id) book = null;
            await relist();
        });
        if (ok) host.go({ level: 'lorebooks' });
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
            always: data.get('always') != null,
            enabled: data.get('enabled') != null,
            order: number('order'),
            place: text('place'),
            depth: number('depth'),
            role: text('role'),
        };
    }

    async function saveEntry(entryId, form) {
        if (!book || book.id !== form.dataset.book) return;
        const fields = entryFields(form);
        if (entryId === 'new') {
            const r = addEntry(book, fields, now(), random);
            if (!r) { host.setUi({ error: 'This lorebook is full. Delete an entry, or put this one in another book.' }); return; }
            const ok = await host.change(async () => { book = await books.save(r.book); await relist(); });
            if (ok) host.go({ level: 'lorebook', bookId: book.id });
            return;
        }
        const before = findEntry(book, entryId);
        if (!before) { host.setUi({ error: 'That entry is no longer in this lorebook.' }); return; }
        const ok = await host.change(async () => { book = await books.save(updateEntry(book, entryId, fields, now())); await relist(); });
        if (ok) host.setUi({ saved: true });
    }

    async function deleteEntry(entryId) {
        if (!book) return;
        const ok = await host.change(async () => { book = await books.save(removeEntry(book, entryId, now())); await relist(); });
        if (ok) host.go({ level: 'lorebook', bookId: book.id });
    }

    // ─── Links ─────────────────────────────────────────────────────────────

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

    return {
        owns: (level) => LORE_LEVELS.includes(level),
        ensureIndex,
        state: () => ({ index, failed, book, bookGone, imp, feeds: feeds ? feeds() : null }),

        /** Called when a Lorebooks screen is opened. Clears the last book at once, then loads what the screen needs. */
        entered(route) {
            if (bookLevel(route) && (!book || book.id !== route.bookId)) { book = null; bookGone = false; }
            return (async () => {
                await ensureIndex();
                if (bookLevel(route)) await openBook(route.bookId);
                else if (route.level === 'lore-import') await lookAtSillyTavern();
            })();
        },

        click(action, btn) {
            const id = btn.dataset.id || '';
            switch (action) {
                case 'book-delete-yes': deleteBook(id); return true;
                case 'entry-delete-yes': deleteEntry(id); return true;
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
                case 'entry-save': saveEntry(id, form); return true;
                case 'entries-find': host.go({ level: 'lorebook', bookId: host.route().bookId, q: String(readForm(form).get('q') || '').trim() }); return true;
                case 'links-save': saveLinks(form); return true;
                case 'char-books-save': saveCharacterBooks(id, form); return true;
                case 'lore-import-run': runImport(form); return true;
                default: return false;
            }
        },
    };
}
