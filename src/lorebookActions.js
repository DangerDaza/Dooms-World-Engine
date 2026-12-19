/**
 * What the buttons and boxes on the Lorebooks screens do: SillyTavern's
 * books and their entries, and attaching books to a world, campaign,
 * story or character.
 *
 * The books are SillyTavern's own; what is changed here is changed in
 * SillyTavern (src/lorebookStore.js). The links are ours: a world,
 * campaign, story or character names the books it uses.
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
 *
 * Several books can be ticked in the list (Shift or Ctrl with a click, or
 * the Select button) and attached to, or taken off, the places ticked in
 * one list. Which books are ticked is kept here, not in the app's `ui`,
 * so it outlasts opening a book to look inside it.
 */

import { updateBook, addEntry, updateEntry, removeEntry, findEntry, keysFromText, entryLabel, roughTokens, indexEntryOf, carryOn, entryIdOf, uidOfEntryId, ENTRY_SORTS } from './lorebooks.js';
import { setLinked, placesOf, attachedTo, attachBook, attachBooks, detachBooks, repointBooks } from './lorebookLinks.js';
import { limitedToCards } from './lorebookSillyTavern.js';
import { updateCharacter, findCharacter } from './library.js';
import { versionOf, setVersionBooks } from './versions.js';
import { LORE_LEVELS } from './lorebookScreens.js';
import { bookRows, booksShown, leftFoot, entryRows, saveMark, sizeMark, entryName, footLine, count, SHOWS, LOOSE } from './loreLibraryScreens.js';
import { makeLorePage } from './lorePage.js';

/** How long after the last keystroke an entry is written, in milliseconds. */
export const SAVE_AFTER = 600;

/**
 * @param {object} host  { setUi(patch), draw(), change(fn, failMessage), go(route), route(), world(), setWorld(w), herePath(), library(), setLibrary(l), root?() }
 * @param {object} deps
 * @param {object} deps.books        SillyTavern's lorebooks (src/lorebookStore.js)
 * @param {object} deps.worlds       the world store
 * @param {object} deps.characters   the character library store
 * @param {() => boolean} [deps.feeds]  whether this SillyTavern can take lorebook entries from us
 * @param {object} [deps.move]       the one-time move of the old library (src/lorebookMove.js)
 * @param {(form: object) => { get(name: string): any, getAll(name: string): any[] }} [deps.readForm]  a form's fields; tests pass their own
 * @param {{ put(part: string, html: string): void, narrow(input: object): void }} [deps.page]  the page's small changes (src/lorePage.js); tests pass their own
 * @param {(fn: Function, ms: number) => any} [deps.setTimer]  and deps.clearTimer: the clock for writing after typing stops
 */
export function makeLorebookActions(host, { books, worlds, characters, feeds = null, move = null, readForm = (form) => new FormData(form), page = null, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (t) => clearTimeout(t), now = () => Date.now(), log = console }) {
    let index = books ? null : [];    // SillyTavern's books, once listed
    let failed = false;     // they could not be listed
    let loading = null;
    let inTab = false;      // a Lorebooks screen is up: the list was read afresh when it was entered
    let book = null;        // the book on screen, with everything typed so far
    let bookGone = false;
    let bookNote = null;    // { on, limited }: how SillyTavern itself uses the open book

    let view = { find: '', show: 'all', entryFind: '', sort: 'book' };    // what the library screen is narrowed to
    let folded = {};        // the list's folders the person has opened or shut: { key: true (shut) | false (open) }
    let everyWorld = [];    // the worlds that could be read, for the tags and for attaching
    let places = null;      // every place a book can be attached; null until the worlds are read
    let used = null;        // where each book is attached
    let missed = 0;         // worlds whose file could not be read

    let save = '';          // how the entry on screen stands: '', 'saving', 'saved' or 'failed'
    let unsaved = false;    // `book` holds changes that are not written yet
    let timer = null;       // the wait after the last keystroke
    let queue = Promise.resolve();    // writes of books, one after another

    let picking = false;    // books are being ticked in the list, to attach or detach several at once
    let picked = [];        // the ticked books' names, in the order they were ticked
    let anchor = '';        // the book a Shift-click runs from: the last one clicked
    let said = '';          // what the last change to several things did, said once
    let sayNext = '';       // the same, for the screen about to open

    const screen = page || makeLorePage(() => (host.root ? host.root() : null));
    const relist = async (fresh = false) => { index = await books.list({ fresh }); };
    const bookLevel = (route) => route.level === 'lorebook' || route.level === 'lore-entry';
    const libraryLevel = (route) => route.level === 'lorebooks' || bookLevel(route);
    const state = () => ({ index, failed, book, bookGone, bookNote, feeds: feeds ? feeds() : null, view, folded, places, used, missed, save, picking, picked, said, moved: move ? move.view() : null });

    /** Lists SillyTavern's books once (after the old library has been moved); every screen that names books needs it. Redraws when it arrives. */
    function ensureIndex(fresh = false) {
        if ((index && !fresh) || !books) return Promise.resolve();
        if (!loading) {
            loading = (async () => {
                if (move) await move.settled();
                index = await books.list({ fresh: true });
                failed = false;
            })().catch((err) => {
                log.error('[Dooms World Engine] listing SillyTavern\'s lorebooks failed', err);
                if (!index) failed = true;
            }).finally(() => { loading = null; host.draw(); });
        }
        return loading;
    }

    async function openBook(id) {
        if (book && book.id === id) return;
        // Read in its turn among the writes: a change to this book may still be on its way to
        // SillyTavern, and nothing may be written between this read and the book being held here.
        queue = queue.then(async () => {
            let found = null;
            let note = null;
            try {
                found = await books.load(id);
                if (found) {
                    const [uses, data] = await Promise.all([books.uses(id), books.raw(id)]);
                    note = { on: !!(uses && uses.on), limited: data ? limitedToCards(data) : 0 };
                }
            } catch (err) { log.error('[Dooms World Engine] reading a lorebook failed', err); }
            if (host.route().bookId !== id) return;    // they moved on while it loaded
            book = found;
            bookGone = !found;
            bookNote = note;
            touched();    // its line in the list can say how many entries it has, now that it was read
        });
        await queue;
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

    /** The book's line in the list, kept up before it is written, so counts never lag. */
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
                if (!saved) {    // SillyTavern has no such book any more
                    if (book && book.id === copy.id) { book = null; bookGone = true; unsaved = false; save = ''; }
                    await relist(true);
                    host.setUi({ error: `"${copy.name}" is no longer in SillyTavern, so the last change to it was not saved.` });
                    return;
                }
                await relist();
                if (book && book.id === copy.id) {
                    const held = book;
                    book = held === copy ? saved.book : carryOn(saved.book, copy, held, saved.renumbered);    // more was typed meanwhile: it stays, and its own write follows
                    const route = host.route();
                    const uid = route.level === 'lore-entry' ? uidOfEntryId(route.entryId) : null;
                    if (uid !== null && saved.renumbered.has(uid)) host.go({ level: 'lore-entry', bookId: book.id, entryId: entryIdOf(saved.renumbered.get(uid)) });    // SillyTavern had given that number away meanwhile
                }
                touched();
                if (!unsaved) save = 'saved';
            } catch (err) {
                log.error('[Dooms World Engine] saving a lorebook failed', err);
                if (book && book.id === copy.id) { unsaved = true; save = 'failed'; } else host.setUi({ error: `The last change to "${copy.name}" could not be saved. Check the connection to SillyTavern, then make the change again.` });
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

    // ─── Books changed away from these screens ─────────────────────────────

    /** One step among the writes, in its turn. Answers what the step answers; a step that fails does not hold up the ones after it. */
    function inTurn(step) {
        const run = queue.then(step);
        queue = run.then(() => {}, () => {});
        return run;
    }

    /** The Lorebooks tab, when it is up, shown again after a book changed behind it. `before` is the book on screen as it was. */
    function shownAgain(before = null) {
        const route = host.route();
        if (!libraryLevel(route)) return;
        // The open entry itself changed: its boxes are drawn again, with what was typed and what was added both in them.
        if (before && book && route.level === 'lore-entry' && JSON.stringify(findEntry(before, route.entryId)) !== JSON.stringify(findEntry(book, route.entryId))) { host.draw(); return; }
        screen.put('books', bookRows(state(), route));
        if (before) { screen.put('entries', entryRows(state(), route)); showSave(); }
    }

    /**
     * The lorebooks for something that writes books away from these screens
     * (memory keeps a story's Canon book: src/memoryRun.js; Copy from DES).
     * Its writes take their turn in the same queue as the screen's, and a
     * book that is open on the screen is changed there, where what was
     * typed is, so neither can land on top of the other.
     */
    const outside = {
        list: (opts) => books.list(opts),
        names: (opts) => books.names(opts),

        async load(id) {
            await queue;
            return book && book.id === id ? book : books.load(id);
        },

        /** Makes a new book in SillyTavern from one of ours (its id is the name it gets). Answers it as saved. */
        add: (made) => inTurn(async () => {
            const saved = await books.create(made.id, made);
            await relist();
            shownAgain();
            return saved;
        }),

        /** Changes a book: `fn` gives the changed book, or the same one for no change. Answers the book as it stands, or null when there is no such book. */
        async alter(id, fn) {
            let held = false;
            let result = null;
            await inTurn(async () => {
                if (book && book.id === id) {
                    held = true;
                    const before = book;
                    if (alter(fn)) shownAgain(before);
                    return;
                }
                const found = await books.load(id);
                if (!found) return;
                const next = fn(found);
                if (!next || next === found) { result = found; return; }
                const saved = await books.save(next);
                result = saved ? saved.book : null;
                await relist();
                shownAgain();
            });
            if (!held) return result;
            await write();
            if (save === 'failed') throw new Error('The lorebook could not be saved');
            return book;
        },
    };

    // ─── Links ─────────────────────────────────────────────────────────────

    /** Changes links to books in every place (`to`: a name to the name it should be, or to '' to take it off) and writes what changed. Answers how many links changed. */
    async function repoint(to) {
        if (!places) await readPlaces();
        const changed = repointBooks(everyWorld, host.library(), to, now());
        try {
            for (const w of changed.worlds) {
                const saved = await worlds.update(w.id, (current) => repointBooks([current], null, to, now()).worlds[0] || current);
                const open = host.world();
                if (saved && open && open.id === saved.id) host.setWorld(saved);
            }
            if (changed.library) host.setLibrary(await characters.save(changed.library));
        } finally {
            await readPlaces();    // whatever was written, the tags say what is so now
        }
        return changed.links;
    }

    // ─── Books ─────────────────────────────────────────────────────────────

    async function addBook(name) {
        let made = null;
        await host.change(async () => {
            made = await inTurn(() => books.create(name));
            await relist();
        }, 'The lorebook could not be made. Check the connection to SillyTavern, then try again.');
        if (made) {
            if (!(LOOSE in folded)) folded = { ...folded, [LOOSE]: false };    // a new book is not attached yet: its folder is opened, and stays open, so the book is seen in the list
            host.go({ level: 'lorebook', bookId: made.id });
        } else host.setUi({ adding: true, typed: name });    // refused or failed: the form stays, with what was typed
    }

    /** The open book's note and name. A new name renames SillyTavern's book, and every link here follows it. */
    async function saveBook(form) {
        const data = readForm(form);
        const name = String(data.get('name') || '').trim();
        if (!book) return;
        const from = book.id;
        if (alter(b => updateBook(b, { about: String(data.get('about') || '') }))) write();
        if (!name || name === from) { host.setUi({ bookEditing: false }); return; }
        let renamed = false;
        const ok = await host.change(async () => {
            await write();    // everything typed lands under the old name first
            if (save === 'failed') throw new Error('The lorebook could not be saved before its rename');
            const next = await inTurn(() => books.rename(from, name));
            renamed = true;
            if (book && book.id === from) { book = next; bookGone = false; }
            picked = picked.map(x => (x === from ? name : x));
            if (anchor === from) anchor = name;
            await relist();
            await repoint(new Map([[from, name]]));
        }, 'The lorebook could not be renamed. Check the connection to SillyTavern, then try again.');
        if (ok) host.go({ level: 'lorebook', bookId: name });
        else if (renamed) {    // the book has its new name, but not every link followed
            host.setUi({ error: `The book is now called "${name}", but not everything that used it could be told. What still names "${from}" shows it as not found; open that and point its links at "${name}".` });
            host.go({ level: 'lorebook', bookId: name });
        } else host.setUi({ bookEditing: true, typed: name });    // refused or failed: the form stays, with what was typed
    }

    /** Deletes a book from SillyTavern, and takes it off everything it was attached to. */
    async function deleteBook(id) {
        const ok = await host.change(async () => {
            if (book && book.id === id) { unsaved = false; if (timer != null) { clearTimer(timer); timer = null; } }
            await queue;
            await inTurn(() => books.remove(id));
            if (book && book.id === id) { book = null; save = ''; }
            await relist();
            keepPicked();
        }, 'The lorebook could not be deleted. Check the connection to SillyTavern, then try again.');
        if (!ok) return;
        try {
            await repoint(new Map([[id, '']]));
        } catch (err) {
            log.warn('[Dooms World Engine] a deleted lorebook is still named where it was attached; it is simply not used', err);
        }
        host.go({ level: 'lorebooks' });
    }

    /** Points every link to a book SillyTavern no longer has at another book. */
    async function repointMissing(from, to) {
        if (!from || !to || from === to || !(index || []).some(b => b.id === to)) { host.setUi({ error: 'Choose the lorebook these links should point at.' }); return; }
        let n = 0;
        const ok = await host.change(async () => { n = await repoint(new Map([[from, to]])); }, 'The links could not all be changed. Nothing was lost; the tags show where each book is attached now. Try again.');
        if (!ok) return;
        sayNext = `Pointed ${count(n, 'link')} at "${to}".`;
        host.go({ level: 'lorebook', bookId: to });
    }

    /** Removes every link to a book SillyTavern no longer has. */
    async function dropMissing(from) {
        if (!from) return;
        let n = 0;
        const ok = await host.change(async () => { n = await repoint(new Map([[from, '']])); }, 'The links could not all be removed. Nothing was lost; try again.');
        if (!ok) return;
        sayNext = `Removed ${count(n, 'link')} to "${from}".`;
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
            const next = updateEntry(b, id, fields);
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
            const r = addEntry(b, {});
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
        alter(b => updateEntry(b, id, { enabled: !e.enabled }));
        write();
        host.draw();
    }

    function deleteEntry(id) {
        if (!alter(b => removeEntry(b, id))) return;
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

    /** A character's Lorebooks tab: Base's books, or a campaign version's (its own, or Base's again). */
    async function saveCharacterBooks(id, form) {
        const ids = ticked(form);
        const version = form.dataset ? form.dataset.version || '' : '';
        const own = readForm(form).get('books-from') !== 'base';
        const ok = await host.change(async () => {
            const library = host.library();
            const next = version && versionOf(findCharacter(library, id), version)
                ? setVersionBooks(library, id, version, own ? ids : null, now())
                : updateCharacter(library, id, { lorebooks: ids }, now());
            host.setLibrary(await characters.save(next));
        });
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

    // ─── Several books at once ─────────────────────────────────────────────

    /** The list and the bar under it, refreshed in place: the row that was clicked keeps the keyboard. */
    function showPicks() {
        screen.put('books', bookRows(state(), host.route()));
        screen.put('left-foot', leftFoot(state()));
    }

    function stopPicking() {
        picking = false;
        picked = [];
        anchor = '';
    }

    /** Ticked books that have since been deleted are forgotten. */
    function keepPicked() {
        if (!index) return;
        const here = new Set(index.map(b => b.id));
        picked = picked.filter(id => here.has(id));
        if (!here.has(anchor)) anchor = '';
    }

    /**
     * Ticks or unticks one book. With Shift, ticks every book in the list
     * from the last one clicked (or, to begin with, the open book) to this one.
     */
    function pick(id, shift) {
        if (!index || !index.some(b => b.id === id)) return;
        const starting = !picking;
        if (starting) {
            picking = true;
            picked = [];
            anchor = shift ? host.route().bookId || '' : '';
        }
        said = '';
        const shown = booksShown(state());
        const from = shown.indexOf(anchor);
        const to = shown.indexOf(id);
        if (shift && from >= 0 && to >= 0 && from !== to) {
            for (const each of shown.slice(Math.min(from, to), Math.max(from, to) + 1)) if (!picked.includes(each)) picked.push(each);
        } else {
            picked = picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id];
            anchor = id;
        }
        if (starting) host.setUi({ adding: false, bulk: '' });    // the list changes from rows to tick boxes, and the middle panel says what to do
        else showPicks();
    }

    function pickAll() {
        if (!picking) return;
        for (const id of booksShown(state())) if (!picked.includes(id)) picked.push(id);
        showPicks();
    }

    /** Attaches the ticked books to the places ticked in the form, or takes them off those places, and writes what changed. */
    async function saveBulk(form) {
        if (!places || !picking) return;
        keepPicked();
        const detach = form.dataset.mode === 'detach';
        const keys = readForm(form).getAll('place').map(String);
        const ids = (index || []).filter(b => picked.includes(b.id)).map(b => b.id);    // in the list's order, whatever order they were ticked in
        if (!ids.length) return;
        if (!keys.length) { host.setUi({ error: detach ? 'Tick at least one thing to take the lorebooks off.' : 'Tick at least one place to attach the lorebooks to.' }); return; }
        let touchedPlaces = 0;
        const ok = await host.change(async () => {
            const changed = (detach ? detachBooks : attachBooks)(everyWorld, host.library(), ids, keys, now());
            const were = new Map((places || []).map(p => [p.key, p.books]));
            try {
                for (const w of changed.worlds) {
                    const saved = await worlds.save(w);
                    const open = host.world();
                    if (open && open.id === saved.id) host.setWorld(saved);
                }
                if (changed.library) host.setLibrary(await characters.save(changed.library));
            } finally {
                await readPlaces();    // whatever was written, the tags say what is so now
                touchedPlaces = (places || []).filter(p => keys.includes(p.key) && (were.get(p.key) || []).join('\n') !== p.books.join('\n')).length;
            }
        }, detach
            ? 'The lorebooks could not be taken off everything you ticked. Nothing was lost; the tags show where each is attached now. Try again.'
            : 'The lorebooks could not be attached to everything you ticked. Nothing was lost; the tags show where each is attached now. Try again.');
        if (!ok) return;    // they are still ticked, to try again
        const what = count(ids.length, 'lorebook');
        said = !touchedPlaces ? (detach ? 'Nothing changed: none of those lorebooks was attached there.' : 'Nothing changed: those lorebooks were already attached there.')
            : detach ? `Detached ${what} from ${count(touchedPlaces, 'place')}.` : `Attached ${what} to ${count(touchedPlaces, 'place')}.`;
        stopPicking();
        host.draw();
    }

    // ─── The move of the old library ───────────────────────────────────────

    if (move) {
        move.onChange(() => {    // it ended, or its report was put away: the list is SillyTavern's as it now stands
            if (books) books.refresh();
            index = null;
            places = null;
            used = null;
            if (libraryLevel(host.route())) { ensureIndex(); readPlaces().then(() => host.draw(), () => {}); } else host.draw();
        });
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

        /** Books were written away from these screens (a world's file was brought in): the list, the book held here and where books are attached are read again when next needed. */
        forget() { if (books) books.refresh(); index = books ? null : []; failed = false; book = null; bookGone = false; bookNote = null; places = null; used = null; },

        /** Called when a screen outside the Lorebooks tab opens: what was typed is written now, and ticked books are let go. */
        left() { write(); stopPicking(); said = ''; sayNext = ''; inTab = false; },

        /** Called when a Lorebooks screen is opened. Writes what was typed, clears the last book at once, then reads what the screen needs from SillyTavern. */
        entered(route) {
            write();
            if (!libraryLevel(route)) stopPicking();
            said = sayNext;    // said once: gone at the next screen
            sayNext = '';
            if (bookLevel(route) && (!book || book.id !== route.bookId)) { book = null; bookGone = false; bookNote = null; view = { ...view, entryFind: '' }; }
            if (!bookLevel(route)) { bookGone = false; }
            if (!unsaved && save !== 'failed') save = '';
            const fresh = libraryLevel(route) && !inTab;    // coming to the tab: SillyTavern's list is read again, a book made there since is on it
            inTab = libraryLevel(route);
            return (async () => {
                await ensureIndex(fresh);
                const jobs = [];
                if (bookLevel(route)) jobs.push(openBook(route.bookId));
                if (libraryLevel(route)) jobs.push(readPlaces().catch((err) => { log.error('[Dooms World Engine] reading where lorebooks are attached failed', err); }));
                await Promise.all(jobs);
            })();
        },

        input,
        change: input,

        /**
         * A click with Shift or Ctrl held, before anything else acts on it: on a
         * book's row in the Lorebooks tab it ticks the book in place of opening it.
         * Answers true when it did.
         */
        held(btn, keys) {
            const id = btn && btn.dataset ? btn.dataset.pick || '' : '';
            if (!id || !keys || !(keys.shiftKey || keys.ctrlKey || keys.metaKey)) return false;
            pick(id, !!keys.shiftKey);
            return true;
        },

        click(action, btn, keys = null) {
            const id = btn.dataset.id || '';
            switch (action) {
                case 'lore-select': picking = true; picked = []; anchor = ''; said = ''; host.setUi({ adding: false, bulk: '' }); return true;
                case 'lore-pick': pick(id, !!(keys && keys.shiftKey)); return true;
                case 'lore-pick-all': pickAll(); return true;
                case 'lore-pick-cancel': stopPicking(); host.setUi({ bulk: '' }); return true;
                case 'lore-fold': if (id) { folded = { ...folded, [id]: btn.dataset.folded !== '1' }; screen.put('books', bookRows(state(), host.route())); } return true;
                case 'bulk-open': keepPicked(); if (picking && picked.length) host.setUi({ bulk: btn.dataset.mode === 'detach' ? 'detach' : 'attach', attaching: false, bookEditing: false, confirming: '', error: '' }); return true;
                case 'bulk-cancel': host.setUi({ bulk: '', error: '' }); return true;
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
                case 'links-drop-yes': dropMissing(id); return true;
                case 'lore-move-seen': if (move) move.seen(); return true;
                case 'lore-move-again': if (move) { move.again(); host.draw(); } return true;
                default: return false;
            }
        },

        submit(action, form) {
            const id = form.dataset.id || '';
            switch (action) {
                case 'book-add': { const name = String(readForm(form).get('name') || '').trim(); if (name) addBook(name); return true; }
                case 'book-save': saveBook(form); return true;
                case 'book-attach-save': saveAttach(form); return true;
                case 'bulk-save': saveBulk(form); return true;
                case 'entry-save': typed(form); if (unsaved) save = 'saving'; write(); showSave(); return true;    // Enter, or "Try again": written now
                case 'links-save': saveLinks(form); return true;
                case 'links-repoint': repointMissing(id, String(readForm(form).get('to') || '')); return true;
                case 'char-books-save': saveCharacterBooks(id, form); return true;
                default: return false;
            }
        },

        /** Answers once everything typed has been written. For tests, and for anything that must not run ahead of a write. */
        settled: () => write(),

        /** The lorebooks for writers outside these screens: { list(), names(), load(name), add(book), alter(name, fn) }. */
        outside,
    };
}
