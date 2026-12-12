import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../src/lorebooks.js';
import { makeLorebookStore } from '../src/lorebookStore.js';
import { linkedAt, setLinked, linkedAbove, booksInPlay, placesOf, attachedTo, attachBook, attachBooks, detachBooks } from '../src/lorebookLinks.js';
import { bookFromSillyTavern, entriesForSillyTavern, handOver, isSillyTavernBook, sillyTavernBookLabel } from '../src/lorebookSillyTavern.js';
import { makeLoreFeed } from '../src/lorePlay.js';
import { makeLorebookActions, linkDesCharacters, SAVE_AFTER } from '../src/lorebookActions.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makeWorld, addCampaign, addStory, addChapter, normalizeWorld } from '../src/model.js';
import { emptyLibrary, addCharacter, updateCharacter, normalizeLibrary } from '../src/library.js';
import { chapterRef } from '../src/chapters.js';

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const quiet = { log() {}, warn() {}, error() {} };

/** A SillyTavern lorebook file, as SillyTavern keeps it. */
const ST_FILE = () => ({
    entries: {
        0: { uid: 0, key: ['Eld', 'Eldish'], keysecondary: ['king'], comment: 'The Eld', content: 'An old kingdom.', constant: false, selective: true, selectiveLogic: 3, order: 50, position: 4, depth: 2, role: 1, disable: false, probability: 40, useProbability: true, sticky: 3, group: 'places', characterFilter: { isExclude: false, names: ['Seraphina'], tags: [] }, displayIndex: 1 },
        5: { uid: 5, key: [], keysecondary: ['ignored'], comment: 'Weather', content: 'It always rains.', constant: true, selective: false, order: 100, position: 0, disable: true, probability: 100, displayIndex: 0 },
        9: { uid: 9, key: 'wine, /blood(wine)?/i', comment: '', content: 'Bloodwine is banned.', displayIndex: 2 },
        junk: 'not an entry',
    },
});

// ─── Books and entries ─────────────────────────────────────────────────────

test('keywords: commas split them, a pattern keeps its own commas', () => {
    assert.deepEqual(B.keysFromText(' dragon, the old king ,, /wyr(m|ms),x/i, dragon '), ['dragon', 'the old king', '/wyr(m|ms),x/i']);
    assert.deepEqual(B.keysFromText('/never closed, plain'), ['/never closed', 'plain'], 'a pattern that never ends is plain words');
    assert.equal(B.keysToText(['a', 'b c']), 'a, b c');
    assert.deepEqual(B.keysFromText(''), []);
});

test('an entry is made safe, and only real SillyTavern settings that differ from its defaults are kept', () => {
    const e = B.normalizeEntry({
        id: 'le_aaaa1111', title: '  The   Eld ', keys: ['Eld', 'Eld', '', 7], alsoRule: 'sometimes', content: 'Line one\r\nLine two', always: 'yes', order: 12.6, place: 'nowhere', depth: -3, role: 'narrator',
        more: { probability: 40, useProbability: true, sticky: 3, group: ' places ', caseSensitive: null, triggers: ['normal', 'BAD ONE'], made_up: 1, scanDepth: 'deep' },
    });
    assert.deepEqual(e, {
        id: 'le_aaaa1111', title: 'The Eld', keys: ['Eld'], alsoKeys: [], alsoRule: 'any', content: 'Line one\nLine two', always: false, enabled: true,
        order: 13, place: 'before', depth: 0, role: 'system', more: { probability: 40, sticky: 3, group: 'places', triggers: ['normal'] }, uid: null,
    });
    assert.equal(B.normalizeEntry({ id: 'x' }), null);
    assert.equal(B.normalizeEntry({ id: 'le_aaaa1111' }).order, B.DEFAULT_ORDER);
});

test('a book gains, changes and loses entries, and survives a save', () => {
    let book = B.makeBook('  Eld   lore ', 1, rnd);
    assert.match(book.id, /^lb_[a-z0-9]{10}$/);
    assert.equal(book.name, 'Eld lore');
    const a = B.addEntry(book, { title: 'The Eld', keys: ['Eld'], content: 'An old kingdom.' }, 2, rnd);
    const b = B.addEntry(a.book, { content: 'It always rains.\nEvery day.', always: true }, 3, rnd);
    book = B.updateEntry(b.book, a.entry.id, { enabled: false, keys: ['Eld', 'Eldish'] }, 4);
    assert.deepEqual(book.entries.map(e => [e.title, e.keys, e.enabled, e.always]), [['The Eld', ['Eld', 'Eldish'], false, false], ['', [], true, true]]);
    assert.equal(book.updatedAt, 4);
    assert.equal(B.updateEntry(book, 'le_gone0000', { title: 'x' }, 9), book, 'an entry that is not there changes nothing');
    assert.equal(B.entryLabel(book.entries[0]), 'The Eld');
    assert.equal(B.entryLabel(book.entries[1]), 'It always rains.', 'no title or keywords: how its text starts');
    assert.deepEqual(B.searchEntries(book, 'ELD kingdom').map(e => e.title), ['The Eld']);
    assert.equal(B.searchEntries(book, '  ').length, 2);
    assert.deepEqual(B.indexEntryOf(book), { id: book.id, name: 'Eld lore', entries: 2, always: 1, off: 1, from: '', canonOf: '', updatedAt: 4 });
    assert.deepEqual(B.normalizeBook(JSON.parse(JSON.stringify(book))), book);
    const renamed = B.updateBook(book, { name: 'Eld', about: ' For the Eld campaigns. ' }, 5);
    assert.deepEqual([renamed.name, renamed.about, renamed.entries.length, renamed.id], ['Eld', 'For the Eld campaigns.', 2, book.id]);
    assert.equal(B.removeEntry(renamed, a.entry.id, 6).entries.length, 1);
    assert.equal(B.normalizeBook({ id: 'w_aaaa1111', name: 'a world' }), null);
});

// ─── Storage ───────────────────────────────────────────────────────────────

test('each book is its own file, with one short list beside them', async () => {
    const disk = makeMemoryDisk();
    const store = makeLorebookStore(disk);
    assert.deepEqual(await store.list(), [], 'no list file yet is an empty library');
    const zed = await store.save(B.makeBook('Zed', 1, rnd));
    const eld = await store.save(B.addEntry(B.makeBook('Eld', 2, rnd), { title: 'Secret', content: 'Hidden text.' }, 2, rnd).book);
    assert.ok(disk.files.has(B.bookFileName(eld.id)) && disk.files.has(B.bookFileName(zed.id)));
    assert.deepEqual((await store.list()).map(b => [b.name, b.entries]), [['Eld', 1], ['Zed', 0]], 'by name');
    assert.ok(!disk.files.get(B.BOOKS_FILE).includes('Hidden text'), 'entries stay in the book file, not the list');
    const again = makeLorebookStore(disk);
    assert.equal((await again.load(eld.id)).entries[0].title, 'Secret');
    assert.equal(await again.load('lb_missing00'), null);
    disk.files.set(B.bookFileName('lb_broken000'), '{not json');
    assert.equal(await again.load('lb_broken000'), null);
    await again.remove(eld.id);
    assert.deepEqual((await again.list()).map(b => b.name), ['Zed']);
    assert.ok(!disk.files.has(B.bookFileName(eld.id)));
});

test('a list file that cannot be read is an error, never an empty library saved over the real one', async () => {
    const disk = makeMemoryDisk({ [B.BOOKS_FILE]: '{broken' });
    const store = makeLorebookStore(disk);
    await assert.rejects(store.list(), /could not be read/);
    await assert.rejects(store.save(B.makeBook('New', 1, rnd)));
    assert.equal(disk.files.get(B.BOOKS_FILE), '{broken');
    assert.equal(disk.files.size, 1, 'and no stray book file was written');
});

test('a failed write leaves the list as it was', async () => {
    const disk = makeMemoryDisk();
    const store = makeLorebookStore(disk);
    await store.save(B.makeBook('Kept', 1, rnd));
    disk.write = async () => { throw new Error('offline'); };
    await assert.rejects(store.save(B.makeBook('Lost', 2, rnd)));
    assert.deepEqual((await store.list()).map(b => b.name), ['Kept']);
});

// ─── Links ─────────────────────────────────────────────────────────────────

function eldWorld() {
    let world = makeWorld('The Eld', 1, rnd);
    const c = addCampaign(world, 'Bloodwine', 2, rnd);
    const s = addStory(c.world, c.campaign.id, 'Mara', 3, rnd);
    return { world: s.world, campaign: c.campaign, story: s.story };
}

test('a world, campaign and story each link to books by id, and own none', () => {
    const { world, campaign, story } = eldWorld();
    let w = setLinked(world, [], ['lb_world0001', 'lb_world0001', 'nonsense', 'char_aaaa1111'], 10);
    w = setLinked(w, [campaign.id], ['lb_camp00001'], 11);
    w = setLinked(w, [campaign.id, story.id], ['lb_story0001', 'lb_world0001'], 12);
    assert.deepEqual(linkedAt(w, []), ['lb_world0001'], 'real ids only, each once');
    assert.deepEqual(linkedAt(w, [campaign.id]), ['lb_camp00001']);
    assert.deepEqual(linkedAt(w, [campaign.id, story.id]), ['lb_story0001', 'lb_world0001']);
    assert.deepEqual(linkedAt(w, ['c_gone0000']), []);
    assert.equal(w.updatedAt, 12);
    assert.equal(setLinked(w, ['c_gone0000'], ['lb_world0001'], 13), w, 'nothing there, nothing changed');
    assert.deepEqual(linkedAbove(w, [campaign.id, story.id]), [{ from: 'world', ids: ['lb_world0001'] }, { from: 'campaign', ids: ['lb_camp00001'] }]);
    assert.deepEqual(linkedAbove(w, []), []);
    assert.deepEqual(normalizeWorld(JSON.parse(JSON.stringify(w))), w, 'links survive a save');
    assert.deepEqual(normalizeWorld({ id: 'w_aaaa1111', name: 'Old file' }).lorebooks, [], 'a world saved before lorebooks existed has none');
});

test('a chapter uses its world\'s, campaign\'s, story\'s and players\' books, each once', () => {
    const { world, campaign, story } = eldWorld();
    let w = setLinked(world, [], ['lb_world0001'], 10);
    w = setLinked(w, [campaign.id], ['lb_camp00001', 'lb_world0001'], 11);
    w = setLinked(w, [campaign.id, story.id], ['lb_story0001'], 12);
    const c = w.campaigns[0];
    const players = [{ lorebooks: ['lb_mara00001', 'lb_story0001'] }, null, { lorebooks: [] }];
    assert.deepEqual(booksInPlay({ world: w, campaign: c, story: c.stories[0], players }), [
        { id: 'lb_world0001', from: 'world' }, { id: 'lb_camp00001', from: 'campaign' }, { id: 'lb_story0001', from: 'story' }, { id: 'lb_mara00001', from: 'character' },
    ]);
    assert.deepEqual(booksInPlay(), []);
    const lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const linked = updateCharacter(lib.library, lib.character.id, { lorebooks: ['lb_mara00001', 'bad', 'lb_mara00001'] }, 2);
    assert.deepEqual(linked.characters[0].lorebooks, ['lb_mara00001']);
    assert.deepEqual(normalizeLibrary(JSON.parse(JSON.stringify(linked))), linked);
});

// ─── From SillyTavern ──────────────────────────────────────────────────────

test('a SillyTavern lorebook comes across entry for entry, in the order its editor shows', () => {
    const r = bookFromSillyTavern('Eld Lore', ST_FILE(), { now: 5, random: rnd });
    assert.deepEqual([r.copied, r.limited], [3, 1]);
    assert.deepEqual(r.book.imported, { from: 'st', name: 'Eld Lore', at: 5 });
    assert.equal(r.book.name, 'Eld Lore');
    const [weather, eld, wine] = r.book.entries;
    assert.deepEqual([weather.title, weather.always, weather.enabled, weather.alsoKeys, weather.uid], ['Weather', true, false, [], 5], 'a second list that was switched off there is not in force here');
    assert.deepEqual({ ...eld, id: '' }, {
        id: '', title: 'The Eld', keys: ['Eld', 'Eldish'], alsoKeys: ['king'], alsoRule: 'all', content: 'An old kingdom.', always: false, enabled: true,
        order: 50, place: 'depth', depth: 2, role: 'user', more: { probability: 40, group: 'places', sticky: 3 }, uid: 0,
    });
    assert.deepEqual([wine.keys, wine.place, wine.order], [['wine', '/blood(wine)?/i'], 'before', 100], 'keywords kept as one line of text are split');
    assert.equal(isSillyTavernBook({ entries: {} }), true);
    assert.equal(isSillyTavernBook({ nothing: 1 }), false);
    assert.equal(isSillyTavernBook(null), false);
});

test('copying a book again brings it up to date and keeps what was added here', () => {
    const first = bookFromSillyTavern('Eld Lore', ST_FILE(), { now: 5, random: rnd }).book;
    const renamed = B.updateBook(first, { name: 'Eld (mine)', about: 'My note' }, 6);
    const mine = B.addEntry(renamed, { title: 'Added here', content: 'Mine.' }, 7, rnd);
    const file = ST_FILE();
    delete file.entries[5];
    file.entries[0].content = 'A fallen kingdom.';
    file.entries[12] = { uid: 12, key: ['Mara'], comment: 'Mara', content: 'New in SillyTavern.', displayIndex: 9 };
    const r = bookFromSillyTavern('Eld Lore', file, { now: 9, random: rnd, into: mine.book });
    assert.deepEqual([r.book.id, r.book.name, r.book.about], [first.id, 'Eld (mine)', 'My note'], 'the same book, with its name and note');
    assert.deepEqual(r.book.entries.map(e => e.title), ['The Eld', '', 'Mara', 'Added here']);
    assert.equal(r.book.entries[0].id, first.entries[1].id, 'an entry copied before keeps its id');
    assert.equal(r.book.entries[0].content, 'A fallen kingdom.');
    assert.equal(new Set(r.book.entries.map(e => e.id)).size, 4);
    assert.deepEqual([r.book.imported.at, r.book.createdAt], [9, 5]);
});

// ─── To SillyTavern's lorebook engine ──────────────────────────────────────

test('books are handed to SillyTavern as entries it can scan, switched-off ones left out', () => {
    const book = bookFromSillyTavern('Eld Lore', ST_FILE(), { now: 5, random: rnd }).book;
    const out = entriesForSillyTavern([book]);
    assert.deepEqual(out.map(e => e.comment), ['The Eld', '']);
    const [eld, wine] = out;
    assert.equal(eld.world, 'Eld Lore (Dooms World Engine)');
    assert.deepEqual(
        [eld.key, eld.keysecondary, eld.selective, eld.selectiveLogic, eld.constant, eld.disable, eld.order, eld.position, eld.depth, eld.role, eld.content],
        [['Eld', 'Eldish'], ['king'], true, 3, false, false, 50, 4, 2, 1, 'An old kingdom.'],
    );
    assert.deepEqual([eld.probability, eld.sticky, eld.group, eld.useProbability, eld.cooldown, eld.vectorized], [40, 3, 'places', true, null, false], 'its own settings, and SillyTavern\'s defaults for the rest');
    assert.ok(Number.isSafeInteger(eld.uid) && eld.uid !== wine.uid);
    assert.equal(entriesForSillyTavern([book])[0].uid, eld.uid, 'an entry keeps its number from one reply to the next');
    assert.deepEqual([wine.triggers, wine.position, wine.role], [[], 0, 0]);
    assert.notEqual(wine.triggers, entriesForSillyTavern([book])[1].triggers, 'no list is shared between entries');
    assert.equal('characterFilter' in eld, false, 'where a book applies is decided by links, not by SillyTavern cards');
    assert.equal(sillyTavernBookLabel({ name: '' }), 'Untitled lorebook (Dooms World Engine)');
});

test('a book that is itself switched on in SillyTavern is left to SillyTavern, so nothing is told twice', () => {
    const copied = bookFromSillyTavern('Eld Lore', ST_FILE(), { now: 5, random: rnd }).book;
    const own = B.addEntry(B.makeBook('House rules', 1, rnd), { content: 'No gods.', always: true }, 2, rnd).book;
    const lists = { globalLore: [{ uid: 0, world: 'Eld Lore', content: 'An old kingdom.' }], characterLore: [], chatLore: [], personaLore: [] };
    const r = handOver(lists, [copied, own]);
    assert.deepEqual(r, { added: 1, used: [own.id], skipped: [copied.id] });
    assert.deepEqual(lists.chatLore.map(e => e.content), ['No gods.']);
    assert.equal(lists.globalLore.length, 1, 'SillyTavern\'s own lists are left as they were');
    const fresh = { globalLore: [], characterLore: [], chatLore: [], personaLore: [] };
    assert.equal(handOver(fresh, [copied, own]).added, 3);
    assert.deepEqual(handOver(null, [own]), { added: 0, used: [], skipped: [] });
    assert.deepEqual(handOver({ globalLore: [] }, [own]), { added: 0, used: [], skipped: [] }, 'a SillyTavern with no chat list gets nothing rather than an error');
});

// ─── In play ───────────────────────────────────────────────────────────────

async function chapterSetup() {
    const disk = makeMemoryDisk();
    let settings = {};
    const store = makeStore(disk, { get: () => settings, set: (i) => { settings = { ...settings, ...i }; } });
    const characters = makeLibraryStore(disk);
    const lorebooks = makeLorebookStore(disk);
    const book = async (name, content) => lorebooks.save(B.addEntry(B.makeBook(name, 1, rnd), { content, always: true }, 1, rnd).book);
    const [worldBook, storyBook, maraBook, unused] = [await book('World', 'The Eld is old.'), await book('Story', 'Mara owes a debt.'), await book('Mara', 'Mara is tall.'), await book('Unused', 'Never told.')];
    const lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    await characters.save(updateCharacter(lib.library, lib.character.id, { lorebooks: [maraBook.id] }, 2));
    const { world, campaign, story } = eldWorld();
    const ch = addChapter(world, campaign.id, story.id, { title: 'One', players: [lib.character.id] }, 5, rnd);
    let w = setLinked(ch.world, [], [worldBook.id, 'lb_deleted00'], 6);
    w = setLinked(w, [campaign.id, story.id], [storyBook.id], 7);
    await store.save(w);
    const ref = chapterRef(w.id, campaign.id, story.id, ch.chapter.id);
    return { store, characters, lorebooks, ref, unused };
}

test('a reply in a chapter gets that chapter\'s books; any other chat gets none', async () => {
    const { store, characters, lorebooks, ref } = await chapterSetup();
    let open = ref;
    const feed = makeLoreFeed({ store, characters, lorebooks, st: { currentRef: () => open }, log: quiet });
    const lists = { globalLore: [], characterLore: [], chatLore: [], personaLore: [] };
    const r = await feed.fill(lists);
    assert.equal(r.added, 3);
    assert.deepEqual(lists.chatLore.map(e => e.content), ['The Eld is old.', 'Mara owes a debt.', 'Mara is tall.'], 'world, then story, then the player\'s own; a deleted book is skipped');
    open = null;
    const other = { globalLore: [], characterLore: [], chatLore: [], personaLore: [] };
    assert.equal((await feed.fill(other)).added, 0);
    assert.deepEqual(other.chatLore, []);
    open = { ...ref, worldId: 'w_gone00000' };
    assert.equal((await feed.fill({ chatLore: [] })).added, 0, 'a chapter whose world is gone gets none');
});

test('a reply never fails over lorebooks', async () => {
    const { store, characters, ref } = await chapterSetup();
    const lorebooks = { load: async () => { throw new Error('offline'); } };
    const feed = makeLoreFeed({ store, characters, lorebooks, st: { currentRef: () => ref }, log: quiet });
    const lists = { chatLore: [] };
    assert.deepEqual(await feed.fill(lists), { added: 0, used: [], skipped: [] });
    assert.deepEqual(lists.chatLore, []);
});

// ─── What the buttons do ───────────────────────────────────────────────────

/** A form as the actions read it: { fields: { name: value | [values] }, dataset }. */
const form = (fields, dataset = {}) => ({ fields, dataset });
const readForm = (f) => ({
    get: (k) => (k in f.fields ? (Array.isArray(f.fields[k]) ? f.fields[k][0] : f.fields[k]) : null),
    getAll: (k) => (k in f.fields ? [].concat(f.fields[k]) : []),
});
const settle = () => new Promise(r => setTimeout(r, 5));

/**
 * The actions with everything round them made of memory: the three stores,
 * a host that notes what it was asked, the page's small changes as a list
 * (`puts`), and a clock that only moves when `tick()` is called.
 */
async function desk({ source = null, library = emptyLibrary(), index = {} } = {}) {
    const disk = makeMemoryDisk();
    let settings = { ...index };
    const worlds = makeStore(disk, { get: () => settings, set: (i) => { settings = { ...settings, ...i }; } });
    const characters = makeLibraryStore(disk);
    await characters.save(library);
    const books = makeLorebookStore(disk);
    const state = { route: { level: 'lorebooks' }, ui: {}, world: null, library: await characters.load(), draws: 0, went: [] };
    let actions = null;
    const host = {
        setUi(patch) { state.ui = { ...state.ui, ...patch }; state.draws++; },
        draw() { state.draws++; },
        async change(fn) { try { await fn(); state.ui = {}; return true; } catch (err) { state.ui = { error: String(err.message) }; return false; } },
        async go(route) { state.route = route; state.ui = {}; state.went.push(route); if (actions.owns(route.level)) await actions.entered(route); else actions.left(); },
        route: () => state.route,
        world: () => state.world,
        setWorld(w) { state.world = w; },
        herePath: () => (state.route.level === 'campaign' ? [state.route.campaignId] : state.route.level === 'story' ? [state.route.campaignId, state.route.storyId] : []),
        library: () => state.library,
        setLibrary(l) { state.library = l; },
    };
    let clock = 100;
    const puts = [];
    const page = { put: (part, html) => puts.push([part, html]), narrow: (input) => puts.push(['narrow', input.value]) };
    const timers = [];
    const setTimer = (fn, ms) => { const t = { fn, ms, gone: false }; timers.push(t); return t; };
    const clearTimer = (t) => { t.gone = true; };
    /** Lets the wait after the last keystroke run out. */
    const tick = () => { for (const t of timers.filter(x => !x.gone)) { t.gone = true; t.fn(); } };
    const waiting = () => timers.filter(t => !t.gone).map(t => t.ms);
    actions = makeLorebookActions(host, { books, worlds, characters, source, feeds: () => true, readForm, page, setTimer, clearTimer, now: () => ++clock, random: rnd, log: quiet });
    /** What is in a book's file right now, whatever is held in memory. */
    const onDisk = (bookId) => JSON.parse(disk.files.get(`dwe-lorebook-${bookId}.json`));
    return { actions, state, books, worlds, characters, host, disk, puts, tick, waiting, onDisk };
}

/** A box in an entry's form, as the page hands it over when it is typed in. */
const box = (fields, entryId, bookId) => ({ dataset: {}, closest: () => form(fields, { id: entryId, book: bookId }) });
const FIELDS = { title: '', keys: '', content: '', when: 'keys', alsoKeys: '', alsoRule: 'any', order: '100', place: 'before', depth: '4', role: 'system' };

test('making a book, a new entry, typing into it, switching it off, deleting', async () => {
    const d = await desk();
    await d.actions.entered({ level: 'lorebooks' });
    assert.deepEqual(d.actions.state().index, []);
    assert.equal(d.actions.submit('book-add', form({ name: '  Eld lore ' })), true);
    await settle();
    const bookId = d.state.route.bookId;
    assert.equal(d.state.route.level, 'lorebook', 'a new book opens straight away');
    assert.equal(d.actions.state().book.name, 'Eld lore');

    // A new entry is made at once, empty, and opened to be typed into.
    assert.equal(d.actions.click('entry-add', { dataset: { id: bookId } }), true);
    await settle();
    const made = d.actions.state().book.entries[0];
    assert.deepEqual(d.state.route, { level: 'lore-entry', bookId, entryId: made.id });
    assert.deepEqual([made.title, made.keys, made.content, made.enabled, d.onDisk(bookId).entries.length], ['', [], '', true, 1]);

    // Typing changes the book held here at once; its file follows when the typing stops.
    d.puts.length = 0;
    assert.equal(d.actions.input(box({ ...FIELDS, title: 'The Eld', keys: 'Eld, Eldish', content: 'An old kingdom.', order: '', place: 'depth', depth: '2', role: 'user' }, made.id, bookId)), true);
    const typed = d.actions.state().book.entries[0];
    assert.deepEqual([typed.title, typed.keys, typed.always, typed.enabled, typed.order, typed.place, typed.depth, typed.role], ['The Eld', ['Eld', 'Eldish'], false, true, 100, 'depth', 2, 'user'], 'a blank order is the usual one, and the switch is not the form\'s to change');
    assert.equal(d.actions.state().save, 'saving');
    assert.equal(d.onDisk(bookId).entries[0].title, '', 'not written on every keystroke');
    assert.deepEqual(d.waiting(), [SAVE_AFTER]);
    assert.deepEqual(d.puts.map(p => p[0]), ['save', 'size', 'entry-name', 'entries'], 'only the parts round the box are refreshed');
    assert.match(d.puts[3][1], /The Eld/);
    assert.equal(d.state.draws, 0 + d.state.draws, 'and nothing is redrawn');
    const drawsBefore = d.state.draws;
    d.actions.input(box({ ...FIELDS, title: 'The Eld', keys: 'Eld, Eldish', content: 'A fallen kingdom.', when: 'always', order: '7', place: 'depth', depth: '2', role: 'user' }, made.id, bookId));
    assert.deepEqual(d.waiting(), [SAVE_AFTER], 'more typing starts the wait again');
    assert.equal(d.state.draws, drawsBefore, 'typing never redraws the screen, so the box being typed in is never replaced');
    d.tick();
    await settle();
    const saved = d.onDisk(bookId).entries[0];
    assert.deepEqual([saved.content, saved.always, saved.order, saved.id], ['A fallen kingdom.', true, 7, made.id]);
    assert.equal(d.actions.state().save, 'saved');
    assert.deepEqual(d.actions.state().index.map(b => [b.name, b.entries, b.always]), [['Eld lore', 1, 1]], 'the list keeps up');
    d.puts.length = 0;
    d.actions.input(box({ ...FIELDS, title: 'The Eld ', keys: 'Eld, Eldish', content: 'A fallen kingdom.', when: 'always', order: '7', place: 'depth', depth: '2', role: 'user' }, made.id, bookId));
    assert.deepEqual([d.puts, d.waiting()], [[], []], 'a keystroke that changes nothing writes nothing');

    // The switch on a row.
    assert.equal(d.actions.click('entry-toggle', { dataset: { id: made.id } }), true);
    assert.equal(d.actions.state().book.entries[0].enabled, false, 'off at once');
    await settle();
    assert.deepEqual([d.onDisk(bookId).entries[0].enabled, d.actions.state().index[0].off], [false, 1]);
    d.actions.click('entry-toggle', { dataset: { id: made.id } });
    await settle();
    assert.equal(d.onDisk(bookId).entries[0].enabled, true);

    // The book's own name.
    d.actions.click('book-edit-open', { dataset: {} });
    assert.equal(d.state.ui.bookEditing, true);
    d.actions.submit('book-save', form({ name: 'Eld', about: 'Notes' }, { id: bookId }));
    assert.deepEqual([d.actions.state().book.name, d.actions.state().index[0].name, d.state.ui.bookEditing], ['Eld', 'Eld', false], 'renamed at once, in the list too');
    await settle();
    assert.deepEqual([d.onDisk(bookId).name, d.onDisk(bookId).about], ['Eld', 'Notes']);

    assert.equal(d.actions.click('entry-delete-yes', { dataset: { id: made.id } }), true);
    await settle();
    assert.deepEqual([d.state.route, d.onDisk(bookId).entries.length], [{ level: 'lorebook', bookId }, 0]);
    d.actions.click('book-delete-yes', { dataset: { id: bookId } });
    await settle();
    assert.deepEqual([d.state.route.level, d.actions.state().index.length, await d.books.load(bookId)], ['lorebooks', 0, null]);
    assert.equal(d.actions.click('something-else', { dataset: {} }), false);
    assert.equal(d.actions.submit('something-else', form({})), false);
    assert.equal(d.actions.input({ dataset: {}, closest: () => null }), false, 'a box on another screen is not theirs');
});

test('what is typed is never lost: writes land in order, leaving a screen writes at once, and a failed write is tried again', async () => {
    const d = await desk();
    const book = await d.books.save(B.addEntry(B.makeBook('Eld', 1, rnd), { title: 'One' }, 2, rnd).book);
    const other = await d.books.save(B.makeBook('Other', 1, rnd));
    const id = book.entries[0].id;
    await d.host.go({ level: 'lore-entry', bookId: book.id, entryId: id });
    const type = (content) => d.actions.input(box({ ...FIELDS, title: 'One', content }, id, book.id));

    // A slow write and a quick one after it: the older copy never lands on top of the newer.
    const write = d.disk.write.bind(d.disk);
    const landed = [];
    let slow = 30;
    d.disk.write = async (name, text) => {
        const wait = slow;
        slow = 0;
        if (wait) await new Promise(r => setTimeout(r, wait));
        if (name.startsWith('dwe-lorebook-')) landed.push(JSON.parse(text).entries[0].content);
        return write(name, text);
    };
    type('first');
    d.tick();
    type('second');
    d.tick();
    await d.actions.settled();
    assert.deepEqual(landed, ['first', 'second']);
    assert.equal(d.onDisk(book.id).entries[0].content, 'second');
    assert.equal(d.actions.state().save, 'saved');

    // Moving to another book, or to another tab, writes what was typed without waiting.
    type('third');
    await d.host.go({ level: 'lorebook', bookId: other.id });
    assert.equal(d.onDisk(book.id).entries[0].content, 'third');
    assert.equal(d.actions.state().book.id, other.id);
    await d.host.go({ level: 'lore-entry', bookId: book.id, entryId: id });
    assert.equal(d.actions.state().book.entries[0].content, 'third', 'and coming back shows it');
    type('fourth');
    d.actions.ensureIndex();    // what the app calls when a screen that is not theirs opens
    await d.actions.settled();
    assert.equal(d.onDisk(book.id).entries[0].content, 'fourth');

    // A write that fails says so, keeps what was typed, and goes again.
    d.disk.write = async () => { throw new Error('offline'); };
    type('fifth');
    d.puts.length = 0;
    d.tick();
    await d.actions.settled();
    assert.equal(d.actions.state().save, 'failed');
    assert.equal(d.actions.state().book.entries[0].content, 'fifth', 'still on screen');
    assert.match(d.puts.find(p => p[0] === 'save')[1], /Not saved yet/);
    assert.match(d.puts.find(p => p[0] === 'foot')[1], /A change is not saved yet/);
    assert.equal(d.onDisk(book.id).entries[0].content, 'fourth');
    d.disk.write = write;
    d.actions.submit('entry-save', form({ ...FIELDS, title: 'One', content: 'fifth' }, { id, book: book.id }));    // "Try again", or Enter
    await d.actions.settled();
    assert.deepEqual([d.actions.state().save, d.onDisk(book.id).entries[0].content], ['saved', 'fifth']);

    // A book that is full says so and adds nothing.
    let full = B.makeBook('Full', 1, rnd);
    full = { ...full, entries: Array.from({ length: B.MAX_ENTRIES }, (_, i) => B.normalizeEntry({ id: `le_full${String(i).padStart(6, '0')}` })) };
    await d.books.save(full);
    await d.host.go({ level: 'lorebook', bookId: full.id });
    d.actions.click('entry-add', { dataset: { id: full.id } });
    assert.match(d.state.ui.error, /This lorebook is full/);
    assert.equal(d.actions.state().book.entries.length, B.MAX_ENTRIES);
});

test('the list of books narrows as it is typed in, and the entries are found and sorted in place', async () => {
    const d = await desk();
    let book = B.makeBook('Eld', 1, rnd);
    book = B.addEntry(book, { title: 'Zed', content: 'short' }, 2, rnd).book;
    book = B.addEntry(book, { title: 'Abe', content: 'a much longer piece of text' }, 3, rnd).book;
    await d.books.save(book);
    await d.books.save(B.makeBook('Roxy', 1, rnd));
    await d.host.go({ level: 'lorebook', bookId: book.id });
    const names = (html) => [...html.matchAll(/dwe-lore-row-name">([^<]*)</g)].map(m => m[1]);
    const last = (part) => d.puts.filter(p => p[0] === part).pop()[1];
    const draws = d.state.draws;

    assert.equal(d.actions.input({ dataset: { loreInput: 'find' }, value: 'rox' }), true);
    assert.deepEqual(names(last('books')), ['Roxy']);
    assert.equal(d.actions.state().view.find, 'rox', 'and a later redraw keeps it');
    d.actions.input({ dataset: { loreInput: 'find' }, value: '' });
    assert.deepEqual(names(last('books')), ['Eld', 'Roxy']);

    d.actions.input({ dataset: { loreInput: 'entry-find' }, value: 'longer' });
    assert.deepEqual(names(last('entries')), ['Abe']);
    d.actions.input({ dataset: { loreInput: 'entry-find' }, value: '' });
    assert.equal(d.actions.change({ dataset: { loreInput: 'sort' }, value: 'title' }), true);
    assert.deepEqual(names(last('entries')), ['Abe', 'Zed']);
    d.actions.change({ dataset: { loreInput: 'sort' }, value: 'size' });
    assert.deepEqual(names(last('entries')), ['Abe', 'Zed']);
    d.actions.change({ dataset: { loreInput: 'sort' }, value: 'nonsense' });
    assert.deepEqual([names(last('entries')), d.actions.state().view.sort], [['Zed', 'Abe'], 'book']);
    assert.equal(d.state.draws, draws, 'none of that redraws the screen');

    assert.equal(d.actions.input({ dataset: { loreInput: 'pick-find' }, value: 'el' }), true);
    assert.deepEqual(d.puts.pop(), ['narrow', 'el'], 'a tick list is narrowed where it stands, ticks untouched');

    d.actions.click('lore-show', { dataset: { show: 'unused' } });
    assert.deepEqual([d.actions.state().view.show, d.state.draws], ['unused', draws + 1]);
    d.actions.click('lore-show', { dataset: { show: 'nonsense' } });
    assert.equal(d.actions.state().view.show, 'all');

    d.actions.input({ dataset: { loreInput: 'entry-find' }, value: 'longer' });
    await d.host.go({ level: 'lorebooks' });
    await d.host.go({ level: 'lorebook', bookId: book.id });
    assert.equal(d.actions.state().view.entryFind, 'longer', 'the same book keeps what was being looked for');
    d.actions.click('entry-add', { dataset: {} });
    assert.equal(d.actions.state().view.entryFind, '', 'a new entry is never hidden by it');
});

test('opening a book that is gone says so, and a slow book never lands on another screen', async () => {
    const d = await desk();
    await d.host.go({ level: 'lorebook', bookId: 'lb_gone00000' });
    assert.deepEqual([d.actions.state().book, d.actions.state().bookGone], [null, true]);
    const a = await d.books.save(B.makeBook('A', 1, rnd));
    const b = await d.books.save(B.makeBook('B', 1, rnd));
    const first = d.host.go({ level: 'lorebook', bookId: a.id });
    await d.host.go({ level: 'lorebook', bookId: b.id });
    await first;
    assert.equal(d.actions.state().book.id, b.id);
});

test('ticking books on a world, campaign or story, and on a character', async () => {
    const lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const d = await desk({ library: lib.library });
    const { world, campaign, story } = eldWorld();
    d.state.world = await d.worlds.save(world);
    const a = await d.books.save(B.makeBook('A', 1, rnd));
    const b = await d.books.save(B.makeBook('B', 1, rnd));

    d.state.route = { level: 'world', worldId: world.id };
    d.actions.click('links-open', { dataset: {} });
    assert.equal(d.state.ui.linking, true);
    d.actions.submit('links-save', form({ books: [a.id, b.id] }));
    await settle();
    assert.deepEqual(d.state.world.lorebooks, [a.id, b.id]);
    assert.equal(d.state.ui.linking, undefined, 'the picker closes once saved');

    d.state.route = { level: 'story', worldId: world.id, campaignId: campaign.id, storyId: story.id };
    d.actions.submit('links-save', form({ books: b.id }));
    await settle();
    assert.deepEqual((await d.worlds.load(world.id)).campaigns[0].stories[0].lorebooks, [b.id], 'and it is saved in the world\'s file');
    d.actions.submit('links-save', form({}));
    await settle();
    assert.deepEqual(d.state.world.campaigns[0].stories[0].lorebooks, [], 'unticking everything unlinks');
    assert.deepEqual(d.state.world.lorebooks, [a.id, b.id]);

    d.actions.submit('char-books-save', form({ books: [a.id] }, { id: lib.character.id }));
    await settle();
    assert.deepEqual((await d.characters.load()).characters[0].lorebooks, [a.id]);
    assert.equal(d.state.ui.saved, true);
});

test('every place a book can be attached is listed top down, and a book is attached to exactly the places ticked', () => {
    const { world, campaign, story } = eldWorld();
    const other = makeWorld('Ashfall', 1, rnd);
    let lib = addCharacter(emptyLibrary(), { name: 'Roxy', kind: 'npc' }, 1, rnd);
    lib = addCharacter(lib.library, { name: 'Mara', kind: 'player' }, 2, rnd);
    const [roxy, mara] = [lib.library.characters[0].id, lib.character.id];
    const a = 'lb_aaaaaaaaaa';
    const b = 'lb_bbbbbbbbbb';
    const places = placesOf([world, other, null], lib.library);
    assert.deepEqual(places.map(p => [p.kind, p.name, p.inside]), [
        ['world', 'Ashfall', ''],
        ['world', 'The Eld', ''], ['campaign', 'Bloodwine', 'The Eld'], ['story', 'Mara', 'The Eld › Bloodwine'],
        ['character', 'Mara', ''], ['character', 'Roxy', ''],
    ], 'worlds by name with what is in them, then characters, the played ones first');
    assert.deepEqual(places.map(p => p.key), [other.id, world.id, `${world.id}/${campaign.id}`, `${world.id}/${campaign.id}/${story.id}`, mara, roxy]);
    assert.deepEqual(places[2].route, { level: 'campaign', worldId: world.id, campaignId: campaign.id });
    assert.deepEqual(places[4].route, { level: 'character', characterId: mara, tab: 'lorebooks' });

    const first = attachBook([world, other], lib.library, a, [world.id, `${world.id}/${campaign.id}/${story.id}`, mara], 50);
    assert.deepEqual(first.worlds.map(w => w.id), [world.id], 'only what changed comes back to be saved');
    const w1 = first.worlds[0];
    assert.deepEqual([w1.lorebooks, w1.campaigns[0].lorebooks, w1.campaigns[0].stories[0].lorebooks, w1.updatedAt], [[a], [], [a], 50]);
    assert.deepEqual(first.library.characters.map(c => c.lorebooks), [[], [a]]);
    const used = attachedTo(placesOf([w1, other], first.library));
    assert.deepEqual(used.get(a).map(p => p.kind), ['world', 'story', 'character']);
    assert.equal(used.has(b), false);

    const second = attachBook([setLinked(w1, [], [b, a], 51), other], first.library, a, [`${world.id}/${campaign.id}`, other.id], 60);
    const w2 = second.worlds.find(w => w.id === world.id);
    assert.deepEqual([w2.lorebooks, w2.campaigns[0].lorebooks, w2.campaigns[0].stories[0].lorebooks], [[b], [a], []], 'other books stay where they are');
    assert.deepEqual(second.worlds.find(w => w.id === other.id).lorebooks, [a]);
    assert.deepEqual(second.library.characters.map(c => c.lorebooks), [[], []]);
    assert.deepEqual(attachBook([w2], second.library, a, [`${world.id}/${campaign.id}`], 70), { worlds: [], library: null }, 'nothing to save when nothing changed');
    assert.deepEqual(attachBook([world], null, a, [world.id], 70).library, null, 'with no character library read, characters are left alone');
});

test('attaching from the Lorebooks tab writes each world and the characters, the tags keep up, and a deleted book is taken off everything', async () => {
    const lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const lost = { id: 'w_lost000001', name: 'Lost', updatedAt: 1, campaigns: 0, stories: 0, chapters: 0 };
    const d = await desk({ library: lib.library, index: { v: 1, worlds: [lost] } });
    const { world, campaign } = eldWorld();
    d.state.world = await d.worlds.save(world);
    const a = await d.books.save(B.makeBook('A', 1, rnd));
    const b = await d.books.save(B.makeBook('B', 1, rnd));

    await d.host.go({ level: 'lorebook', bookId: a.id });
    let st = d.actions.state();
    assert.deepEqual([st.places.map(p => p.kind), [...st.used.keys()], st.missed], [['world', 'campaign', 'story', 'character'], [], 1], 'a world whose file cannot be read is counted, not guessed at');

    assert.equal(d.actions.click('book-attach-open', { dataset: {} }), true);
    assert.equal(d.state.ui.attaching, true);
    assert.equal(d.actions.submit('book-attach-save', form({ place: [world.id, `${world.id}/${campaign.id}`, lib.character.id] }, { id: a.id })), true);
    await settle();
    const saved = await d.worlds.load(world.id);
    assert.deepEqual([saved.lorebooks, saved.campaigns[0].lorebooks, saved.campaigns[0].stories[0].lorebooks], [[a.id], [a.id], []]);
    assert.deepEqual((await d.characters.load()).characters[0].lorebooks, [a.id]);
    assert.deepEqual([d.state.world.lorebooks, d.state.library.characters[0].lorebooks], [[a.id], [a.id]], 'the world and the characters the app holds are the saved ones');
    assert.deepEqual(d.actions.state().used.get(a.id).map(p => p.kind), ['world', 'campaign', 'character']);
    assert.equal(d.state.ui.attaching, undefined, 'the list of places closes once saved');

    d.actions.submit('book-attach-save', form({ place: lib.character.id }, { id: a.id }));
    await settle();
    assert.deepEqual([(await d.worlds.load(world.id)).lorebooks, d.actions.state().used.get(a.id).map(p => p.kind)], [[], ['character']], 'unticked places let go of it');
    d.actions.click('book-attach-cancel', { dataset: {} });
    assert.equal(d.state.ui.attaching, false);

    // Attached on the world's own screen meanwhile: the tags are read afresh each time the tab opens.
    d.state.route = { level: 'world', worldId: world.id };
    d.actions.submit('links-save', form({ books: [b.id] }));
    await settle();
    await d.host.go({ level: 'lorebooks' });
    assert.deepEqual(d.actions.state().used.get(b.id).map(p => p.name), ['The Eld']);

    // Deleting a book takes it off whatever it was attached to.
    await d.host.go({ level: 'lorebook', bookId: b.id });
    d.actions.click('book-delete-yes', { dataset: { id: b.id } });
    await settle();
    assert.deepEqual([(await d.worlds.load(world.id)).lorebooks, d.state.world.lorebooks, d.actions.state().used.has(b.id), d.state.route.level], [[], [], false, 'lorebooks']);

    // A write that fails part way says so, and the tags show what is so.
    const write = d.disk.write.bind(d.disk);
    d.disk.write = async (name, text) => { if (name.startsWith('dwe-world-')) throw new Error('offline'); return write(name, text); };
    await d.host.go({ level: 'lorebook', bookId: a.id });
    d.actions.submit('book-attach-save', form({ place: [world.id, lib.character.id] }, { id: a.id }));
    await settle();
    assert.match(d.state.ui.error, /offline/);
    assert.deepEqual(d.actions.state().used.get(a.id).map(p => p.kind), ['character']);
});

test('several books go onto every place ticked, or come off it, and nothing else moves', () => {
    const { world, campaign, story } = eldWorld();
    const other = makeWorld('Ashfall', 1, rnd);
    let lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const mara = lib.character.id;
    lib = addCharacter(lib.library, { name: 'Roxy', kind: 'npc' }, 2, rnd);
    const roxy = lib.character.id;
    const [a, b, c] = ['lb_aaaaaaaaaa', 'lb_bbbbbbbbbb', 'lb_cccccccccc'];
    const camp = `${world.id}/${campaign.id}`;
    const start = setLinked(setLinked(world, [], [c, a], 5), [campaign.id, story.id], [c], 6);

    const on = attachBooks([start, other, null], lib.library, [a, b, a], [world.id, camp, mara, 'w_nosuch0000'], 50);
    assert.deepEqual(on.worlds.map(w => w.id), [world.id], 'only what changed comes back to be saved');
    const w1 = on.worlds[0];
    assert.deepEqual([w1.lorebooks, w1.campaigns[0].lorebooks, w1.campaigns[0].stories[0].lorebooks, w1.updatedAt], [[c, a, b], [a, b], [c], 50], 'added after what was there, none doubled, and the story was not ticked');
    assert.deepEqual(on.library.characters.map(ch => ch.lorebooks), [[a, b], []]);
    assert.deepEqual(attachBooks([w1], on.library, [a, b], [world.id, camp, mara], 60), { worlds: [], library: null }, 'nothing to save when they are all there already');

    const off = detachBooks([w1, other], on.library, [a, c], [world.id, `${camp}/${story.id}`, mara, roxy], 70);
    assert.deepEqual(off.worlds.map(w => w.id), [world.id]);
    const w2 = off.worlds[0];
    assert.deepEqual([w2.lorebooks, w2.campaigns[0].lorebooks, w2.campaigns[0].stories[0].lorebooks, w2.updatedAt], [[b], [a, b], [], 70], 'the campaign was not ticked, so it keeps both');
    assert.deepEqual(off.library.characters.map(ch => ch.lorebooks), [[b], []], 'a character with none of them is left alone');
    assert.deepEqual(detachBooks([w2], off.library, [a, c], [world.id, mara], 80), { worlds: [], library: null });
    assert.deepEqual(attachBooks([world], null, [a], [world.id, mara], 90).library, null, 'with no character library read, characters are left alone');
    assert.deepEqual(attachBooks([world], lib.library, [], [world.id], 90), { worlds: [], library: null });
});

test('ticking several books: Shift takes the run, Attach adds them to every place ticked, Detach takes them off', async () => {
    const lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const mara = lib.character.id;
    const d = await desk({ library: lib.library });
    const { world, campaign } = eldWorld();
    d.state.world = await d.worlds.save(world);
    const camp = `${world.id}/${campaign.id}`;
    const made = [];
    for (const name of ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm']) made.push((await d.books.save(B.makeBook(name, 1, rnd))).id);
    const [alder, birch, cedar, dogwood, elm] = made;
    await d.host.go({ level: 'lorebooks' });
    const row = (id) => ({ dataset: { pick: id } });      // a book's row while nothing is being ticked
    const box = (id) => ({ dataset: { id } });            // the same row as a tick box
    const st = () => d.actions.state();

    // A plain click is not ours. Shift or Ctrl on a book's row starts ticking in place of opening it.
    assert.equal(d.actions.held(row(birch), {}), false);
    assert.equal(d.actions.held({ dataset: {} }, { shiftKey: true }), false, 'only on a book\'s row');
    assert.equal(st().picking, false);
    assert.equal(d.actions.held(row(birch), { ctrlKey: true }), true);
    assert.deepEqual([st().picking, st().picked, d.state.ui.bulk], [true, [birch], '']);

    // From here every click ticks; Shift takes the whole run from the last one clicked, in place, with no redraw.
    d.puts.length = 0;
    const draws = d.state.draws;
    assert.equal(d.actions.click('lore-pick', box(dogwood), { shiftKey: true }), true);
    assert.deepEqual(st().picked, [birch, cedar, dogwood]);
    assert.deepEqual([d.puts.map(p => p[0]), d.state.draws], [['books', 'left-foot'], draws]);
    assert.match(d.puts[0][1], new RegExp(`aria-checked="true" data-action="lore-pick" data-id="${cedar}"`));
    assert.match(d.puts[1][1], /3 lorebooks selected/);
    d.actions.click('lore-pick', box(cedar));
    d.actions.click('lore-pick', box(alder), {});
    assert.deepEqual(st().picked, [birch, dogwood, alder], 'a plain click unticks one or ticks one');
    d.actions.click('lore-pick', box(cedar), { shiftKey: true });
    assert.deepEqual(st().picked, [birch, dogwood, alder, cedar], 'a run upward or downward, and what was ticked stays ticked');

    // A run is made of the books the list shows.
    d.actions.click('lore-pick-cancel', { dataset: {} });
    assert.deepEqual([st().picking, st().picked], [false, []]);
    d.actions.input({ dataset: { loreInput: 'find' }, value: 'd' });    // Alder, Cedar, Dogwood
    d.actions.held(row(alder), { shiftKey: true });
    d.actions.click('lore-pick', box(dogwood), { shiftKey: true });
    assert.deepEqual(st().picked, [alder, cedar, dogwood], 'Birch is not in the list, so not in the run');
    d.actions.input({ dataset: { loreInput: 'find' }, value: '' });
    d.actions.click('lore-pick-all', { dataset: {} });
    assert.deepEqual(st().picked, [alder, cedar, dogwood, birch, elm]);
    d.actions.click('lore-pick-cancel', { dataset: {} });

    // Shift with a book open: the run starts at the open book.
    await d.host.go({ level: 'lorebook', bookId: cedar });
    d.actions.held(row(elm), { shiftKey: true });
    assert.deepEqual(st().picked, [cedar, dogwood, elm]);

    // Attach: nothing ticked is not a change; the ticked places each gain all three.
    d.actions.click('bulk-open', { dataset: { mode: 'attach' } });
    assert.equal(d.state.ui.bulk, 'attach');
    d.actions.submit('bulk-save', form({}, { mode: 'attach' }));
    await settle();
    assert.match(d.state.ui.error, /Tick at least one place/);
    assert.equal(st().picked.length, 3);
    assert.equal(d.actions.submit('bulk-save', form({ place: [world.id, camp, mara] }, { mode: 'attach' })), true);
    await settle();
    let saved = await d.worlds.load(world.id);
    assert.deepEqual([saved.lorebooks, saved.campaigns[0].lorebooks, saved.campaigns[0].stories[0].lorebooks], [[cedar, dogwood, elm], [cedar, dogwood, elm], []]);
    assert.deepEqual((await d.characters.load()).characters[0].lorebooks, [cedar, dogwood, elm]);
    assert.deepEqual([d.state.world.lorebooks.length, d.state.library.characters[0].lorebooks.length], [3, 3], 'the world and the characters the app holds are the saved ones');
    assert.deepEqual([st().picking, st().picked, st().said, d.state.ui.bulk], [false, [], 'Attached 3 lorebooks to 3 places.', undefined]);
    assert.deepEqual(st().used.get(elm).map(p => p.kind), ['world', 'campaign', 'character']);

    // Again where two of them already are: only the place that changed is counted.
    assert.equal(d.actions.click('lore-select', { dataset: {} }), true);
    assert.deepEqual([st().picking, st().picked, st().said], [true, [], '']);
    d.actions.click('bulk-open', { dataset: { mode: 'attach' } });
    assert.equal(d.state.ui.bulk, '', 'nothing ticked, nothing to attach');
    d.actions.click('lore-pick', box(elm));
    d.actions.click('lore-pick', box(alder));
    d.actions.click('bulk-open', { dataset: { mode: 'attach' } });
    d.actions.submit('bulk-save', form({ place: [world.id] }, { mode: 'attach' }));
    await settle();
    assert.deepEqual([(await d.worlds.load(world.id)).lorebooks, st().said], [[cedar, dogwood, elm, alder], 'Attached 2 lorebooks to 1 place.']);
    d.actions.click('lore-select', { dataset: {} });
    d.actions.click('lore-pick', box(elm));
    d.actions.click('bulk-open', { dataset: { mode: 'attach' } });
    d.actions.submit('bulk-save', form({ place: [world.id] }, { mode: 'attach' }));
    await settle();
    assert.equal(st().said, 'Nothing changed: those lorebooks were already attached there.');

    // Detach: the ticked books come off the ticked places and stay everywhere else.
    d.actions.click('lore-select', { dataset: {} });
    d.actions.click('lore-pick', box(cedar));
    d.actions.click('lore-pick', box(elm));
    d.actions.click('bulk-open', { dataset: { mode: 'detach' } });
    assert.equal(d.state.ui.bulk, 'detach');
    d.actions.submit('bulk-save', form({ place: [world.id, mara] }, { mode: 'detach' }));
    await settle();
    saved = await d.worlds.load(world.id);
    assert.deepEqual([saved.lorebooks, saved.campaigns[0].lorebooks, (await d.characters.load()).characters[0].lorebooks], [[dogwood, alder], [cedar, dogwood, elm], [dogwood]]);
    assert.deepEqual([st().picking, st().said], [false, 'Detached 2 lorebooks from 2 places.']);
    assert.deepEqual(st().used.get(cedar).map(p => p.kind), ['campaign']);
    await d.host.go({ level: 'lorebooks' });
    assert.equal(st().said, '', 'said once: gone at the next screen');

    // A write that fails says so and leaves the books ticked, to try again.
    d.actions.click('lore-select', { dataset: {} });
    d.actions.click('lore-pick', box(birch));
    d.actions.click('bulk-open', { dataset: { mode: 'attach' } });
    const write = d.disk.write.bind(d.disk);
    d.disk.write = async (name, text) => { if (name.startsWith('dwe-world-')) throw new Error('offline'); return write(name, text); };
    d.actions.submit('bulk-save', form({ place: [world.id, mara] }, { mode: 'attach' }));
    await settle();
    assert.match(d.state.ui.error, /offline/);
    assert.deepEqual([st().picking, st().picked, st().said], [true, [birch], '']);
    assert.equal(st().used.has(birch), false, 'and the tags show what is so');
    d.disk.write = write;

    // A ticked book that is deleted is no longer ticked; leaving the tab lets go of the rest.
    d.actions.click('lore-pick', box(alder));
    await d.host.go({ level: 'lorebook', bookId: birch });
    assert.deepEqual(st().picked, [birch, alder], 'opening a book to look inside keeps what is ticked');
    d.actions.click('book-delete-yes', { dataset: { id: birch } });
    await settle();
    assert.deepEqual([st().picking, st().picked], [true, [alder]]);
    await d.host.go({ level: 'characters' });
    assert.deepEqual([st().picking, st().picked], [false, []]);
});

test('the import copies the ticked SillyTavern books, updates ones already here, and links DES characters to theirs', async () => {
    let lib = addCharacter(emptyLibrary(), { name: 'Roxy', kind: 'npc' }, 1, rnd);
    const roxy = lib.character.id;
    lib = { library: updateCharacter(lib.library, roxy, { imported: { from: 'des', key: 'npc:roxy', name: 'Roxy', lorebook: 'Roxy Book' } }, 2) };
    const files = { 'Eld Lore': ST_FILE(), 'Roxy Book': { entries: { 0: { uid: 0, key: ['Roxy'], comment: 'Roxy', content: 'Roxy runs the bar.' } } }, Broken: { nothing: true }, Offline: null };
    const reads = [];
    const source = { names: async () => ['Roxy Book', 'Eld Lore', 'Broken', 'Offline', 'Roxy Book', ''], read: async (name) => { reads.push(name); if (name === 'Offline') throw new Error('offline'); return files[name]; } };
    const d = await desk({ source, library: lib.library });

    await d.host.go({ level: 'lore-import' });
    let imp = d.actions.state().imp;
    assert.equal(imp.status, 'ready');
    assert.deepEqual(imp.books, [{ name: 'Broken', here: false }, { name: 'Eld Lore', here: false }, { name: 'Offline', here: false }, { name: 'Roxy Book', here: false }]);
    assert.deepEqual(reads, [], 'looking reads no book');

    d.actions.click('lore-import-pick', { dataset: { pick: 'none' } });
    assert.equal(d.actions.state().imp.pick, 'none');
    d.actions.submit('lore-import-run', form({}));
    assert.match(d.state.ui.error, /Tick at least one/);

    d.actions.submit('lore-import-run', form({ book: ['Eld Lore', 'Roxy Book', 'Broken', 'Offline', 'Not A Book'] }));
    await settle();
    imp = d.actions.state().imp;
    assert.equal(imp.status, 'done');
    assert.deepEqual(imp.result, { added: 2, updated: 0, entries: 4, limited: 1, linked: 1, missed: ['Broken', 'Offline'] });
    assert.deepEqual(d.actions.state().index.map(b => [b.name, b.from, b.entries]), [['Eld Lore', 'Eld Lore', 3], ['Roxy Book', 'Roxy Book', 1]]);
    const roxyBook = d.actions.state().index[1].id;
    assert.deepEqual((await d.characters.load()).characters[0].lorebooks, [roxyBook], 'Roxy is linked to the book DES had for her');
    assert.ok(!reads.includes('Not A Book'), 'only books SillyTavern listed are read');

    // Again: nothing new unless ticked; a ticked one is brought up to date, not doubled.
    await d.host.go({ level: 'lore-import' });
    assert.deepEqual(d.actions.state().imp.books.filter(b => b.here).map(b => b.name), ['Eld Lore', 'Roxy Book']);
    files['Roxy Book'].entries[1] = { uid: 1, key: ['bar'], comment: 'The bar', content: 'It never closes.' };
    d.state.library = updateCharacter(d.state.library, roxy, { lorebooks: [] }, 3);
    await d.characters.save(d.state.library);
    d.actions.submit('lore-import-run', form({ book: 'Roxy Book' }));
    await settle();
    assert.deepEqual(d.actions.state().imp.result, { added: 0, updated: 1, entries: 2, limited: 0, linked: 1, missed: [] });
    assert.equal(d.actions.state().index.length, 2);
    assert.equal((await d.books.load(roxyBook)).entries.length, 2);
});

test('the import says so when SillyTavern has no lorebooks or cannot list them', async () => {
    const none = await desk({ source: { names: async () => [], read: async () => null } });
    await none.host.go({ level: 'lore-import' });
    assert.equal(none.actions.state().imp.status, 'none');
    const down = await desk({ source: { names: async () => { throw new Error('offline'); }, read: async () => null } });
    await down.host.go({ level: 'lore-import' });
    assert.equal(down.actions.state().imp.status, 'unreachable');
    const outside = await desk();
    await outside.host.go({ level: 'lore-import' });
    assert.equal(outside.actions.state().imp.status, 'none');
});

test('a DES character is linked to its book only while it has no books of its own', () => {
    let lib = addCharacter(emptyLibrary(), { name: 'Roxy', kind: 'npc' }, 1, rnd);
    const withBook = (books) => updateCharacter(lib.library, lib.character.id, { lorebooks: books, imported: { from: 'des', key: 'npc:roxy', name: 'Roxy', lorebook: 'Roxy Book' } }, 2);
    const index = [{ id: 'lb_roxy00001', from: 'Roxy Book' }, { id: 'lb_other0001', from: '' }];
    assert.deepEqual(linkDesCharacters(withBook([]), index, 3).library.characters[0].lorebooks, ['lb_roxy00001']);
    assert.equal(linkDesCharacters(withBook(['lb_other0001']), index, 3).linked, 0, 'a choice already made is left alone');
    assert.equal(linkDesCharacters(withBook([]), [{ id: 'lb_other0001', from: 'Another Book' }], 3).linked, 0);
});
