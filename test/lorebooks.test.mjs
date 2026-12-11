import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../src/lorebooks.js';
import { makeLorebookStore } from '../src/lorebookStore.js';
import { linkedAt, setLinked, linkedAbove, booksInPlay } from '../src/lorebookLinks.js';
import { bookFromSillyTavern, entriesForSillyTavern, handOver, isSillyTavernBook, sillyTavernBookLabel } from '../src/lorebookSillyTavern.js';
import { makeLoreFeed } from '../src/lorePlay.js';
import { makeLorebookActions, linkDesCharacters } from '../src/lorebookActions.js';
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
    assert.deepEqual(B.indexEntryOf(book), { id: book.id, name: 'Eld lore', entries: 2, always: 1, off: 1, from: '', updatedAt: 4 });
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

async function desk({ source = null, library = emptyLibrary() } = {}) {
    const disk = makeMemoryDisk();
    let settings = {};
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
        async go(route) { state.route = route; state.ui = {}; state.went.push(route); if (actions.owns(route.level)) await actions.entered(route); },
        route: () => state.route,
        world: () => state.world,
        setWorld(w) { state.world = w; },
        herePath: () => (state.route.level === 'campaign' ? [state.route.campaignId] : state.route.level === 'story' ? [state.route.campaignId, state.route.storyId] : []),
        library: () => state.library,
        setLibrary(l) { state.library = l; },
    };
    let clock = 100;
    actions = makeLorebookActions(host, { books, worlds, characters, source, feeds: () => true, readForm, now: () => ++clock, random: rnd, log: quiet });
    return { actions, state, books, worlds, characters, host, disk };
}

test('making a book, adding and changing entries, deleting', async () => {
    const d = await desk();
    await d.actions.entered({ level: 'lorebooks' });
    assert.deepEqual(d.actions.state().index, []);
    assert.equal(d.actions.submit('book-add', form({ name: '  Eld lore ' })), true);
    await settle();
    const bookId = d.state.route.bookId;
    assert.equal(d.state.route.level, 'lorebook', 'a new book opens straight away');
    assert.equal(d.actions.state().book.name, 'Eld lore');

    d.actions.submit('entry-save', form({ title: 'The Eld', keys: 'Eld, Eldish', content: 'An old kingdom.', enabled: 'on', alsoKeys: '', alsoRule: 'any', order: '', place: 'depth', depth: '2', role: 'user' }, { id: 'new', book: bookId }));
    await settle();
    assert.deepEqual(d.state.route, { level: 'lorebook', bookId }, 'back to the book once the entry is added');
    const made = d.actions.state().book.entries[0];
    assert.deepEqual([made.title, made.keys, made.always, made.enabled, made.order, made.place, made.depth, made.role], ['The Eld', ['Eld', 'Eldish'], false, true, 100, 'depth', 2, 'user'], 'a blank order is the usual one');

    d.state.route = { level: 'lore-entry', bookId, entryId: made.id };
    d.actions.submit('entry-save', form({ title: 'The Eld', keys: 'Eld', content: 'A fallen kingdom.', always: 'on', alsoRule: 'any', order: '7', place: 'before', depth: '4', role: 'system' }, { id: made.id, book: bookId }));
    await settle();
    const saved = (await d.books.load(bookId)).entries[0];
    assert.deepEqual([saved.content, saved.always, saved.enabled, saved.order, saved.id], ['A fallen kingdom.', true, false, 7, made.id], 'an unticked box is off');
    assert.equal(d.state.ui.saved, true);
    assert.deepEqual(d.actions.state().index.map(b => [b.name, b.entries, b.off]), [['Eld lore', 1, 1]], 'the list keeps up');

    d.actions.submit('book-save', form({ name: 'Eld', about: 'Notes' }, { id: bookId }));
    await settle();
    assert.deepEqual([(await d.books.load(bookId)).name, d.actions.state().index[0].name], ['Eld', 'Eld']);

    d.actions.submit('entries-find', form({ q: ' fallen ' }));
    await settle();
    assert.deepEqual(d.state.route, { level: 'lorebook', bookId, q: 'fallen' });

    assert.equal(d.actions.click('entry-delete-yes', { dataset: { id: made.id } }), true);
    await settle();
    assert.equal((await d.books.load(bookId)).entries.length, 0);
    d.actions.click('book-delete-yes', { dataset: { id: bookId } });
    await settle();
    assert.deepEqual([d.state.route.level, d.actions.state().index.length, await d.books.load(bookId)], ['lorebooks', 0, null]);
    assert.equal(d.actions.click('something-else', { dataset: {} }), false);
    assert.equal(d.actions.submit('something-else', form({})), false);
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
