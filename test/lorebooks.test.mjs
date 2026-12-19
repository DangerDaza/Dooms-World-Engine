import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../src/lorebooks.js';
import { makeLorebookStore, makeMemoryBooks } from '../src/lorebookStore.js';
import { linkedAt, setLinked, linkedAbove, booksInPlay, placesOf, attachedTo, attachBook, attachBooks, detachBooks, repointBooks, missingBooks } from '../src/lorebookLinks.js';
import { bookFromSillyTavern, putIntoSillyTavern, sillyTavernFromBook, sameBookData, sameShown, marksOf, limitedToCards, entriesForSillyTavern, handOver, isSillyTavernBook } from '../src/lorebookSillyTavern.js';
import { makeLoreFeed } from '../src/lorePlay.js';
import { makeLorebookActions, SAVE_AFTER } from '../src/lorebookActions.js';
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
    extensions: { someoneElse: { kept: true } },
});

/** A small SillyTavern record with one always-told entry. */
const told = (content, extra = {}) => ({ entries: { 0: { uid: 0, key: [], comment: '', content, constant: true, ...extra } } });

// ─── Books and entries ─────────────────────────────────────────────────────

test('keywords: commas split them, a pattern keeps its own commas', () => {
    assert.deepEqual(B.keysFromText(' Eld,  Eldish ,, eld '), ['Eld', 'Eldish', 'eld']);
    assert.deepEqual(B.keysFromText('/a,b/i, wine'), ['/a,b/i', 'wine']);
    assert.deepEqual(B.keysFromText(''), []);
    assert.equal(B.keysToText(['a', 'b']), 'a, b');
});

test('a book\'s name is its file\'s name in SillyTavern, so it must be one a computer takes', () => {
    assert.equal(B.nameProblem('Eld Lore'), '');
    assert.match(B.nameProblem('  '), /needs a name/);
    assert.match(B.nameProblem('Canon: Mara'), /cannot contain/);
    assert.match(B.nameProblem('a/b'), /cannot contain/);
    assert.match(B.nameProblem('nul'), /cannot keep a file of that name/);
    assert.match(B.nameProblem('Ends with a dot.'), /cannot keep a file of that name/);
    assert.match(B.nameProblem('x'.repeat(B.MAX_BOOK_NAME + 1)), /letters at most/);
    assert.equal(B.fileSafeName('Canon: Mara\'s debt?'), 'Canon - Mara\'s debt');
    assert.equal(B.fileSafeName('a/b\\c'), 'a b c');
    assert.equal(B.fileSafeName('...'), '');
    assert.equal(B.fileSafeName('con'), 'con book');
    assert.equal(B.nameProblem(B.fileSafeName('  What: is / this?  ')), '', 'a name made safe is one that can be had');
    assert.equal(B.sameBookName('Eld Lore', 'eld lore'), true, 'two names that are one file where capitals don\'t count');
    assert.equal(B.sameBookName('Eld', 'Eld 2'), false);
    assert.equal(B.freeBookName('Eld', ['Other']), 'Eld');
    assert.equal(B.freeBookName('Eld', ['eld', 'Eld (2)']), 'Eld (3)');
    assert.equal(B.freeBookName('Eld', ['Eld'], 'from DWE'), 'Eld (from DWE)');
    assert.equal(B.freeBookName('Eld', ['Eld', 'eld (from dwe)'], 'from DWE'), 'Eld (from DWE 2)');
});

test('an entry is made safe, and only real SillyTavern settings that differ from its defaults are kept', () => {
    const e = B.normalizeEntry({ uid: 3, title: '  The   Eld ', keys: ['Eld', 'Eld', '', 7], alsoRule: 'nonsense', content: 'a\r\nb', always: 'yes', order: '12', place: 'nowhere', depth: -4, role: 'robot', more: { probability: 40, sticky: 3, group: 'places', scanDepth: null, nonsense: true, useProbability: true } });
    assert.deepEqual([e.id, e.uid, e.title, e.keys, e.alsoRule, e.content, e.always, e.enabled, e.order, e.place, e.depth, e.role], ['le_0003', 3, 'The Eld', ['Eld'], 'any', 'a\nb', false, true, 12, 'before', 0, 'system']);
    assert.deepEqual(e.more, { probability: 40, sticky: 3, group: 'places' });
    assert.equal(B.normalizeEntry({ title: 'No number' }), null, 'an entry is its number in SillyTavern\'s book');
    assert.equal(B.normalizeEntry({ id: 'le_0012' }).uid, 12, 'which its id carries');
    assert.equal(B.normalizeEntry({ uid: B.MAX_UID + 1 }), null);
    assert.deepEqual([B.entryIdOf(7), B.uidOfEntryId('le_0007'), B.uidOfEntryId('le_123456'), B.uidOfEntryId('le_abc'), B.uidOfEntryId('lb_0007')], ['le_0007', 7, 123456, null, null]);
});

test('a book is known by its SillyTavern name; it gains, changes and loses entries', () => {
    let book = B.makeBook('Eld Lore', { about: ' Notes ' });
    assert.deepEqual(book, { v: 2, id: 'Eld Lore', name: 'Eld Lore', about: 'Notes', entries: [], canonOf: '' });
    assert.equal(B.makeBook(' spaced '), null, 'not a name SillyTavern would have');
    const one = B.addEntry(book, { title: 'One', content: 'first' });
    const two = B.addEntry(one.book, { title: 'Two' });
    assert.deepEqual([one.entry.uid, two.entry.uid, two.entry.id], [0, 1, 'le_0001'], 'each new entry takes the next number');
    book = B.removeEntry(two.book, one.entry.id);
    const three = B.addEntry(book, { title: 'Three' });
    assert.equal(three.entry.uid, 2, 'a number is not given again while a later entry stands');
    book = B.updateEntry(three.book, two.entry.id, { content: 'changed', uid: 99, id: 'le_0099' });
    assert.deepEqual(B.findEntry(book, two.entry.id).content, 'changed');
    assert.deepEqual(book.entries.map(e => e.uid), [1, 2], 'which entry it is can\'t be changed');
    assert.equal(B.updateEntry(book, 'le_0404', { title: 'x' }), book);
    assert.equal(B.removeEntry(book, 'le_0404'), book);
    assert.deepEqual(B.normalizeBook(JSON.parse(JSON.stringify(book))), book);
    assert.equal(B.updateBook(book, { about: 'new' }).about, 'new');
    assert.equal(B.updateBook(book, { canonOf: 's_abcd123456' }).canonOf, 's_abcd123456');
    assert.equal(B.updateBook(book, { canonOf: 'not a story' }).canonOf, '');
    const full = { ...book, entries: Array.from({ length: B.MAX_ENTRIES }, (_, i) => B.normalizeEntry({ uid: i })) };
    assert.equal(B.addEntry(full, {}), null);
    assert.deepEqual(B.indexEntryOf(B.updateEntry(B.updateEntry(book, 'le_0001', { always: true }), 'le_0002', { enabled: false })), { id: 'Eld Lore', name: 'Eld Lore', entries: 2, always: 1, off: 1, canonOf: '' });
    assert.deepEqual(B.unreadLine('Eld Lore', 's_abcd123456'), { id: 'Eld Lore', name: 'Eld Lore', entries: null, always: null, off: null, canonOf: 's_abcd123456' });
    assert.deepEqual(B.sortedBooks([{ id: 'beta', name: 'beta' }, { id: 'Alpha', name: 'Alpha' }, { id: 'Gamma', name: 'Gamma' }]).map(b => b.id), ['Alpha', 'beta', 'Gamma'], 'by name, capitals aside');
});

test('what was typed while a save was on its way is made again to the book the save gave back', () => {
    let sent = B.addEntry(B.makeBook('Eld'), { title: 'One', content: 'first' }).book;
    sent = B.addEntry(sent, { title: 'Two' }).book;
    const fresh = B.updateEntry(sent, 'le_0000', { order: 7 });    // SillyTavern's editor changed something else meanwhile
    assert.equal(B.carryOn(fresh, sent, sent), fresh, 'nothing typed meanwhile: the saved book as it is');
    let now = B.updateEntry(sent, 'le_0000', { content: 'second' });
    now = B.removeEntry(now, 'le_0001');
    now = B.addEntry(now, { title: 'Three' }).book;
    now = B.updateBook(now, { about: 'a note' });
    const next = B.carryOn(fresh, sent, now);
    assert.deepEqual(next.entries.map(e => [e.uid, e.title, e.content, e.order]), [[0, 'One', 'second', 7], [1, 'Three', '', 100]]);
    assert.equal(next.about, 'a note');
    // The save had to give a new entry another number: what was typed into it since follows it there.
    const withNew = B.addEntry(sent, { title: 'New' });
    const saved = { ...sent, entries: [...sent.entries, { ...withNew.entry, uid: 5, id: 'le_0005' }] };
    const typed = B.updateEntry(withNew.book, withNew.entry.id, { content: 'more' });
    const carried = B.carryOn(saved, withNew.book, typed, new Map([[withNew.entry.uid, 5]]));
    assert.deepEqual(carried.entries.map(e => [e.uid, e.content]), [[0, 'first'], [1, ''], [5, 'more']]);
});

// ─── SillyTavern's shape ───────────────────────────────────────────────────

test('a SillyTavern lorebook is shown entry for entry, in the order its editor shows, each under its own number', () => {
    const book = bookFromSillyTavern('Eld Lore', ST_FILE());
    assert.deepEqual([book.id, book.name, book.canonOf, book.about], ['Eld Lore', 'Eld Lore', '', '']);
    assert.deepEqual(book.entries.map(e => [e.uid, e.id, e.title]), [[5, 'le_0005', 'Weather'], [0, 'le_0000', 'The Eld'], [9, 'le_0009', '']]);
    const [weather, eld, wine] = book.entries;
    assert.deepEqual([eld.keys, eld.alsoKeys, eld.alsoRule, eld.always, eld.enabled, eld.order, eld.place, eld.depth, eld.role], [['Eld', 'Eldish'], ['king'], 'all', false, true, 50, 'depth', 2, 'user']);
    assert.deepEqual(eld.more, { probability: 40, sticky: 3, group: 'places' }, 'settings the screens only show');
    assert.deepEqual([weather.always, weather.enabled, weather.alsoKeys], [true, false, []], 'a second list switched off there is not in force here either');
    assert.deepEqual(wine.keys, ['wine', '/blood(wine)?/i']);
    assert.equal(limitedToCards(ST_FILE()), 1, 'an entry tied to SillyTavern characters is counted, to be said on the screen');
    assert.equal(isSillyTavernBook(ST_FILE()), true);
    assert.equal(isSillyTavernBook({ nothing: true }), false);
    assert.deepEqual(bookFromSillyTavern('Marked', { entries: {}, extensions: { dwe: { canonOf: 's_abcd123456', about: 'Mine' } } }), { v: 2, id: 'Marked', name: 'Marked', about: 'Mine', entries: [], canonOf: 's_abcd123456' });
    assert.deepEqual(bookFromSillyTavern('List', { entries: [{ comment: 'a' }, { comment: 'b', uid: 0 }] }).entries.map(e => [e.uid, e.title]), [[0, 'a'], [1, 'b']], 'a file that keeps a list, and numbers given twice');
});

test('a change is put into SillyTavern\'s own record, and everything else in it stays as it was', () => {
    const data = ST_FILE();
    const base = bookFromSillyTavern('Eld Lore', data);
    const same = putIntoSillyTavern(data, base, base);
    assert.deepEqual([same.changed, same.data], [false, data], 'nothing changed, nothing to write');

    let book = B.updateEntry(base, 'le_0000', { content: 'A fallen kingdom.', always: true, place: 'before' });
    book = B.removeEntry(book, 'le_0009');
    const added = B.addEntry(book, { title: 'New', keys: ['new'], content: 'Added here.' });
    book = B.updateBook(added.book, { about: 'A note', canonOf: 's_abcd123456' });
    const put = putIntoSillyTavern(data, base, book);
    assert.equal(put.changed, true);
    assert.deepEqual(data, ST_FILE(), 'the record handed in is left alone');
    const e0 = put.data.entries[0];
    assert.deepEqual([e0.content, e0.constant, e0.position], ['A fallen kingdom.', true, 0]);
    assert.deepEqual([e0.probability, e0.sticky, e0.group, e0.characterFilter, e0.order, e0.key, e0.depth, e0.displayIndex], [40, 3, 'places', { isExclude: false, names: ['Seraphina'], tags: [] }, 50, ['Eld', 'Eldish'], 2, 1], 'fields that were not changed are not touched');
    assert.deepEqual(put.data.entries[5], data.entries[5], 'an entry that was not changed is exactly as it was');
    assert.equal(9 in put.data.entries, false);
    assert.equal(put.data.entries.junk, 'not an entry', 'even what is not an entry stays');
    const made = put.data.entries[6];
    assert.deepEqual([made.uid, made.comment, made.key, made.content, made.constant, made.disable, made.order, made.position, made.displayIndex], [6, 'New', ['new'], 'Added here.', false, false, 100, 0, 2], 'a new entry is a whole SillyTavern entry, after the others');
    assert.equal('probability' in made && 'depth' in made && 'selectiveLogic' in made, true);
    assert.deepEqual(put.data.extensions, { someoneElse: { kept: true }, dwe: { canonOf: 's_abcd123456', about: 'A note' } }, 'our marks sit beside whatever else the file keeps');
    assert.deepEqual(marksOf(put.data), { canonOf: 's_abcd123456', about: 'A note' });
    assert.deepEqual(bookFromSillyTavern('Eld Lore', put.data), { ...book, entries: [book.entries[0], book.entries[1], book.entries[2]] }, 'and reading it back gives the book as changed');

    const cleared = putIntoSillyTavern(put.data, book, B.updateBook(book, { about: '', canonOf: '' }));
    assert.deepEqual(cleared.data.extensions, { someoneElse: { kept: true } }, 'nothing of ours is left in a book with no mark');
});

test('SillyTavern\'s editor and ours changing one book at the same time both keep their changes', () => {
    const data = ST_FILE();
    const base = bookFromSillyTavern('Eld Lore', data);
    // Meanwhile, in SillyTavern's own editor: an entry added under the next number, another deleted, a third reworded.
    const theirs = JSON.parse(JSON.stringify(data));
    theirs.entries[10] = { uid: 10, key: ['theirs'], comment: 'Theirs', content: 'Added in SillyTavern.', displayIndex: 3 };
    delete theirs.entries[5];
    theirs.entries[9].content = 'Bloodwine is legal now.';
    // Here: an entry added (which took number 10 as well), the first reworded, and nothing done to the one deleted there.
    const added = B.addEntry(base, { title: 'Ours', content: 'Added here.' });
    const book = B.updateEntry(added.book, 'le_0000', { content: 'Changed here.' });
    assert.equal(added.entry.uid, 10);
    const put = putIntoSillyTavern(theirs, base, book);
    assert.deepEqual([...put.renumbered], [[10, 11]], 'our new entry takes the next free number, and the screen is told');
    assert.deepEqual([put.data.entries[10].comment, put.data.entries[11].comment, put.data.entries[11].content], ['Theirs', 'Ours', 'Added here.']);
    assert.equal(put.data.entries[0].content, 'Changed here.');
    assert.equal(put.data.entries[9].content, 'Bloodwine is legal now.', 'what only they changed is theirs');
    assert.equal(5 in put.data.entries, false, 'an entry they deleted and we left alone stays deleted');
    // Changed here after they deleted it: what was typed is not lost, it is written again.
    const kept = putIntoSillyTavern(theirs, base, B.updateEntry(base, 'le_0005', { content: 'It never rains.' }));
    assert.equal(kept.data.entries[5].content, 'It never rains.');
});

test('a book made here is a SillyTavern record, and two records can be told to say the same', () => {
    let book = B.addEntry(B.makeBook('House rules', { about: 'Mine' }), { title: 'Gods', content: 'No gods.', always: true }).book;
    book = B.addEntry(book, { keys: ['wine'], content: 'Wine is dear.', place: 'depth', depth: 2, role: 'assistant' }).book;
    const data = sillyTavernFromBook(book);
    assert.deepEqual(Object.keys(data.entries), ['0', '1']);
    assert.deepEqual([data.entries[0].comment, data.entries[0].constant, data.entries[1].position, data.entries[1].depth, data.entries[1].role, data.entries[1].displayIndex], ['Gods', true, 4, 2, 2, 1]);
    assert.equal('characterFilter' in data.entries[0], false, 'a book made here is tied to no SillyTavern character');
    assert.deepEqual(data.extensions, { dwe: { about: 'Mine' } });
    assert.deepEqual(bookFromSillyTavern('House rules', data), book);
    assert.equal(sameBookData(data, JSON.parse(JSON.stringify(data))), true);
    const shuffled = { extensions: data.extensions, entries: { 1: data.entries[1], 0: Object.fromEntries(Object.entries(data.entries[0]).reverse()) } };
    assert.equal(sameBookData(data, shuffled), true, 'how the file is laid out does not count');
    assert.equal(sameBookData(data, { ...data, entries: { ...data.entries, 1: { ...data.entries[1], probability: 50 } } }), false, 'a setting the screens never show still counts');
    assert.equal(sameBookData(data, { nothing: true }), false);
    const richer = { entries: { 4: { ...data.entries[0], uid: 4, characterFilter: { names: ['Seraphina'] }, displayIndex: 9 }, 7: { ...data.entries[1], uid: 7 } } };
    assert.equal(sameShown(data, richer), true, 'the same words and shown settings, whatever the numbers and whatever else is kept');
    assert.equal(sameShown(data, { entries: { 0: { ...data.entries[0], content: 'Other.' }, 1: data.entries[1] } }), false);
    assert.equal(sameShown(data, null), false);
});

test('books are handed to SillyTavern exactly as its file has them, under the book\'s real name', () => {
    const out = entriesForSillyTavern('Eld Lore', ST_FILE());
    assert.deepEqual(out.map(e => [e.uid, e.world, e.comment]), [[0, 'Eld Lore', 'The Eld'], [5, 'Eld Lore', 'Weather'], [9, 'Eld Lore', '']]);
    assert.deepEqual([out[0].probability, out[0].sticky, out[0].characterFilter, out[1].disable, out[2].key], [40, 3, { isExclude: false, names: ['Seraphina'], tags: [] }, true, 'wine, /blood(wine)?/i'], 'nothing is added, left out or reworded: SillyTavern reads its own file');
    out[0].key.push('changed');
    assert.deepEqual(entriesForSillyTavern('Eld Lore', ST_FILE())[0].key, ['Eld', 'Eldish'], 'each hand-over is a copy of its own');
});

test('a book that is itself switched on in SillyTavern is left to SillyTavern, so nothing is told twice', () => {
    const books = [{ name: 'Eld Lore', data: ST_FILE() }, { name: 'House rules', data: told('No gods.') }];
    const lists = { globalLore: [{ uid: 0, world: 'Eld Lore', content: 'An old kingdom.' }], characterLore: [], chatLore: [], personaLore: [] };
    const r = handOver(lists, books);
    assert.deepEqual(r, { added: 1, used: ['House rules'], skipped: ['Eld Lore'] });
    assert.deepEqual(lists.chatLore.map(e => [e.world, e.content]), [['House rules', 'No gods.']]);
    assert.equal(lists.globalLore.length, 1, 'SillyTavern\'s own lists are left as they were');
    const fresh = { globalLore: [], characterLore: [], chatLore: [], personaLore: [] };
    assert.equal(handOver(fresh, books).added, 4);
    assert.deepEqual(handOver(null, books), { added: 0, used: [], skipped: [] });
    assert.deepEqual(handOver({ globalLore: [] }, books), { added: 0, used: [], skipped: [] }, 'a SillyTavern with no chat list gets nothing rather than an error');
});

// ─── The store: SillyTavern's books ────────────────────────────────────────

test('the list is SillyTavern\'s own: every book it has, nothing kept here', async () => {
    const source = makeMemoryBooks({ 'Eld Lore': ST_FILE(), beta: told('b'), 'Canon - Mara': { entries: {}, extensions: { dwe: { canonOf: 's_abcd123456' } } } });
    const books = makeLorebookStore(source, { log: quiet });
    assert.deepEqual((await books.list()).map(b => [b.id, b.entries, b.canonOf]), [['beta', null, ''], ['Canon - Mara', null, 's_abcd123456'], ['Eld Lore', null, '']], 'listed by name, with no book read; a Canon book is known by its mark');
    assert.deepEqual(await books.names(), ['Eld Lore', 'beta', 'Canon - Mara']);
    const eld = await books.load('Eld Lore');
    assert.deepEqual([eld.id, eld.entries.length], ['Eld Lore', 3]);
    assert.deepEqual((await books.list()).find(b => b.id === 'Eld Lore'), { id: 'Eld Lore', name: 'Eld Lore', entries: 3, always: 0, off: 1, canonOf: '' }, 'a book that has been read shows its counts');
    assert.equal(await books.load('No such book'), null);
    assert.equal(await books.raw('No such book'), null, 'SillyTavern would hand back an empty book; a name it does not list is no book');
    assert.deepEqual(await books.raw('beta'), told('b'));
    assert.deepEqual([books.has('beta'), books.has('Beta')], [true, false]);

    // A book made in SillyTavern's own editor since: there on a fresh look.
    source.data.set('Later', JSON.stringify(told('later')));
    assert.equal((await books.list()).length, 3);
    assert.equal((await books.list({ fresh: true })).length, 4);
    books.refresh();
    assert.deepEqual((await books.names()).includes('Later'), true);

    // SillyTavern saved a book (its own editor): the counts follow without a read.
    await source.write('beta', { entries: { 0: { uid: 0, content: 'b' }, 1: { uid: 1, content: 'c', constant: true } } });
    assert.deepEqual((await books.list()).find(b => b.id === 'beta').entries, 2);
    assert.deepEqual(source.writes, ['beta'], 'and nothing was written by listing or reading');

    const down = makeLorebookStore({ names: () => ['Known'], list: async () => { throw new Error('offline'); }, read: async () => told('x') }, { log: quiet });
    assert.deepEqual((await down.list()).map(b => b.id), ['Known'], 'when the list can\'t be asked for, the names SillyTavern already holds stand in');
});

test('saving a book writes only what changed, through SillyTavern, one write at a time', async () => {
    const source = makeMemoryBooks({ 'Eld Lore': ST_FILE() });
    const books = makeLorebookStore(source, { log: quiet });
    const book = await books.load('Eld Lore');
    assert.deepEqual((await books.save(book)).book, book);
    assert.deepEqual(source.writes, [], 'a save that changes nothing writes nothing');

    // SillyTavern's own editor adds an entry while the book is open here.
    const theirs = source.record('Eld Lore');
    theirs.entries[10] = { uid: 10, comment: 'Theirs', content: 'Added in SillyTavern.' };
    source.data.set('Eld Lore', JSON.stringify(theirs));
    const added = B.addEntry(B.updateEntry(book, 'le_0000', { content: 'Changed here.' }), { title: 'Ours' });
    const saved = await books.save(added.book);
    assert.deepEqual([...saved.renumbered], [[10, 11]]);
    assert.deepEqual(saved.book.entries.map(e => [e.uid, e.title]), [[5, 'Weather'], [0, 'The Eld'], [9, ''], [10, 'Theirs'], [11, 'Ours']], 'the book that comes back is SillyTavern\'s as it now stands');
    const record = source.record('Eld Lore');
    assert.deepEqual([record.entries[0].content, record.entries[0].sticky, record.entries[10].comment, record.entries[11].comment], ['Changed here.', 3, 'Theirs', 'Ours']);

    // The next save is measured against what that save gave back.
    await books.save(B.updateEntry(saved.book, 'le_0011', { content: 'More.' }));
    assert.equal(source.record('Eld Lore').entries[11].content, 'More.');
    assert.equal(source.record('Eld Lore').entries[0].content, 'Changed here.');

    // A book SillyTavern no longer has is not made again by a save.
    await source.remove('Eld Lore');
    assert.equal(await books.save(saved.book), null);
    assert.equal(source.data.has('Eld Lore'), false);

    // Two saves asked for at once land in the order asked.
    const order = [];
    const slowSource = makeMemoryBooks({ A: told('a') });
    const write = slowSource.write.bind(slowSource);
    let wait = 20;
    slowSource.write = async (name, data) => { const ms = wait; wait = 0; if (ms) await new Promise(r => setTimeout(r, ms)); order.push(data.entries[0].content); return write(name, data); };
    const slow = makeLorebookStore(slowSource, { log: quiet });
    const a = await slow.load('A');
    await Promise.all([slow.save(B.updateEntry(a, 'le_0000', { content: 'first' })), slow.save(B.updateEntry(a, 'le_0000', { content: 'second' }))]);
    assert.deepEqual([order, slowSource.record('A').entries[0].content], [['first', 'second'], 'second']);
});

test('making, renaming and deleting act on SillyTavern\'s book, and are refused in words when they can\'t be', async () => {
    const source = makeMemoryBooks({ 'Eld Lore': ST_FILE() });
    const books = makeLorebookStore(source, { log: quiet });
    const made = await books.create('House rules', { about: 'Mine' });
    assert.deepEqual([made.id, made.about, source.record('House rules')], ['House rules', 'Mine', { entries: {}, extensions: { dwe: { about: 'Mine' } } }]);
    const said = async (fn, pattern) => { await assert.rejects(fn, (err) => { assert.equal(err.said, true, 'a sentence for the person'); assert.match(err.message, pattern); return true; }); };
    await said(() => books.create('eld lore'), /already has a lorebook called "Eld Lore"/);
    await said(() => books.create('Canon: Mara'), /cannot contain/);
    await said(() => books.create('  '), /needs a name/);

    // A whole record arrives (a world's file, the move): never over a book that is there, unless told.
    await books.put('Whole', told('whole'));
    assert.deepEqual(source.record('Whole'), told('whole'));
    await said(() => books.put('whole', told('other')), /already has a lorebook called "Whole"/);
    await said(() => books.put('Whole', told('other')), /already has/);
    await books.put('Whole', told('other'), { replace: true });
    assert.deepEqual(source.record('Whole'), told('other'));
    await said(() => books.put('whole', told('x'), { replace: true }), /already has/, 'in place of a book means exactly that book');
    await assert.rejects(() => books.put('Bad', { nothing: true }));

    // A rename: SillyTavern keeps a book as a file of its name, so it is written anew and the old file removed.
    source.on.add('Eld Lore');
    const renamed = await books.rename('Eld Lore', 'The Eld');
    assert.deepEqual([renamed.id, renamed.entries.length, source.data.has('Eld Lore'), source.record('The Eld')], ['The Eld', 3, false, ST_FILE()]);
    assert.deepEqual([...source.on], ['The Eld'], 'a book that was switched on in SillyTavern stays switched on under its new name');
    assert.deepEqual((await books.names()).sort(), ['House rules', 'The Eld', 'Whole']);
    await said(() => books.rename('The Eld', 'the eld'), /differ only in their capitals/);
    await said(() => books.rename('The Eld', 'whole'), /already has a lorebook called "Whole"/);
    await said(() => books.rename('The Eld', 'a/b'), /cannot contain/);
    await said(() => books.rename('Gone', 'Anything'), /no longer in SillyTavern/);
    source.linked.set('The Eld', { cards: 2, personas: 1 });
    await said(() => books.rename('The Eld', 'Eld again'), /links this book to 2 of its characters and 1 of its personas/);
    assert.deepEqual(await books.uses('The Eld'), { on: true, cards: 2, personas: 1 });
    assert.equal(source.data.has('The Eld'), true, 'a refused rename changes nothing');

    await books.remove('Whole');
    assert.deepEqual([source.data.has('Whole'), (await books.names()).includes('Whole'), source.removed.includes('Whole')], [false, false, true]);
    await books.remove('Whole');    // gone already: nothing to do, no error
});

// ─── Links ─────────────────────────────────────────────────────────────────

function eldWorld() {
    let world = makeWorld('The Eld', 1, rnd);
    const c = addCampaign(world, 'Bloodwine', 2, rnd);
    const s = addStory(c.world, c.campaign.id, 'Mara', 3, rnd);
    return { world: s.world, campaign: c.campaign, story: s.story };
}

test('a world, campaign and story each link to SillyTavern\'s books by name, and own none', () => {
    const { world, campaign, story } = eldWorld();
    let w = setLinked(world, [], ['World book', 'World book', '', ' spaced ', 7], 10);
    w = setLinked(w, [campaign.id], ['Campaign book'], 11);
    w = setLinked(w, [campaign.id, story.id], ['Story book', 'World book'], 12);
    assert.deepEqual(linkedAt(w, []), ['World book'], 'real names only, each once');
    assert.deepEqual(linkedAt(w, [campaign.id]), ['Campaign book']);
    assert.deepEqual(linkedAt(w, [campaign.id, story.id]), ['Story book', 'World book']);
    assert.deepEqual(linkedAt(w, ['c_gone0000']), []);
    assert.equal(w.updatedAt, 12);
    assert.equal(setLinked(w, ['c_gone0000'], ['World book'], 13), w, 'nothing there, nothing changed');
    assert.deepEqual(linkedAbove(w, [campaign.id, story.id]), [{ from: 'world', ids: ['World book'] }, { from: 'campaign', ids: ['Campaign book'] }]);
    assert.deepEqual(linkedAbove(w, []), []);
    assert.deepEqual(normalizeWorld(JSON.parse(JSON.stringify(w))), w, 'links survive a save');
    assert.deepEqual(normalizeWorld({ id: 'w_aaaa1111', name: 'Old file' }).lorebooks, [], 'a world saved before lorebooks existed has none');
});

test('a chapter uses its world\'s, campaign\'s, story\'s and players\' books, each once', () => {
    const { world, campaign, story } = eldWorld();
    let w = setLinked(world, [], ['World book'], 10);
    w = setLinked(w, [campaign.id], ['Campaign book', 'World book'], 11);
    w = setLinked(w, [campaign.id, story.id], ['Story book'], 12);
    const c = w.campaigns[0];
    const players = [{ lorebooks: ['Mara', 'Story book'] }, null, { lorebooks: [] }];
    assert.deepEqual(booksInPlay({ world: w, campaign: c, story: c.stories[0], players }), [
        { id: 'World book', from: 'world' }, { id: 'Campaign book', from: 'campaign' }, { id: 'Story book', from: 'story' }, { id: 'Mara', from: 'character' },
    ]);
    assert.deepEqual(booksInPlay(), []);
    const lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const linked = updateCharacter(lib.library, lib.character.id, { lorebooks: ['Mara', '', 'Mara'] }, 2);
    assert.deepEqual(linked.characters[0].lorebooks, ['Mara']);
    assert.deepEqual(normalizeLibrary(JSON.parse(JSON.stringify(linked))), linked);
});

test('links follow a book to its new name, and links that lead nowhere are found, pointed elsewhere or taken off', () => {
    const { world, campaign, story } = eldWorld();
    const other = makeWorld('Ashfall', 1, rnd);
    let w = setLinked(world, [], ['Old name', 'Kept'], 5);
    w = setLinked(w, [campaign.id], ['New name', 'Old name'], 6);
    w = setLinked(w, [campaign.id, story.id], ['Gone'], 7);
    let lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const library = updateCharacter(lib.library, lib.character.id, { lorebooks: ['Old name', 'Gone'] }, 2);
    assert.deepEqual(missingBooks(placesOf([w, other], library), ['Kept', 'New name']), ['Old name', 'Gone'], 'each once, in the order met');
    assert.deepEqual(missingBooks(placesOf([w], library), ['Old name', 'Kept', 'New name', 'Gone']), []);

    const r = repointBooks([w, other, null], library, new Map([['Old name', 'New name'], ['Gone', '']]), 50);
    assert.deepEqual(r.worlds.map(x => x.id), [w.id], 'only what changed comes back to be saved');
    const after = r.worlds[0];
    assert.deepEqual([after.lorebooks, after.campaigns[0].lorebooks, after.campaigns[0].stories[0].lorebooks, after.updatedAt], [['New name', 'Kept'], ['New name'], [], 50], 'a place that would name a book twice names it once');
    assert.deepEqual(r.library.characters[0].lorebooks, ['New name']);
    assert.equal(r.links, 5);
    assert.deepEqual(repointBooks([after], r.library, new Map([['Old name', 'New name']]), 60), { worlds: [], library: null, links: 0 });
    assert.equal(repointBooks([w], null, new Map([['Kept', 'Kept 2']]), 60).library, null, 'with no character library read, characters are left alone');
});

// ─── In play ───────────────────────────────────────────────────────────────

async function chapterSetup() {
    const disk = makeMemoryDisk();
    let settings = {};
    const store = makeStore(disk, { get: () => settings, set: (i) => { settings = { ...settings, ...i }; } });
    const characters = makeLibraryStore(disk);
    const source = makeMemoryBooks({ World: told('The Eld is old.'), Story: told('Mara owes a debt.'), Mara: told('Mara is tall.'), Unused: told('Never told.'), 'Canon - Mara': { ...told('Chapter one happened.'), extensions: { dwe: { canonOf: 's_abcd123456' } } } });
    const lorebooks = makeLorebookStore(source, { log: quiet });
    const lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    await characters.save(updateCharacter(lib.library, lib.character.id, { lorebooks: ['Mara'] }, 2));
    const { world, campaign, story } = eldWorld();
    const ch = addChapter(world, campaign.id, story.id, { title: 'One', players: [lib.character.id] }, 5, rnd);
    let w = setLinked(ch.world, [], ['World', 'Deleted in SillyTavern'], 6);
    w = setLinked(w, [campaign.id, story.id], ['Story', 'Canon - Mara'], 7);
    await store.save(w);
    const ref = chapterRef(w.id, campaign.id, story.id, ch.chapter.id);
    return { store, characters, lorebooks, source, ref };
}

test('a reply in a chapter gets that chapter\'s books, read from SillyTavern by name; any other chat gets none', async () => {
    const { store, characters, lorebooks, source, ref } = await chapterSetup();
    let open = ref;
    const feed = makeLoreFeed({ store, characters, lorebooks, st: { currentRef: () => open }, log: quiet });
    const lists = { globalLore: [], characterLore: [], chatLore: [], personaLore: [] };
    const r = await feed.fill(lists);
    assert.deepEqual([r.added, r.used, r.skipped, r.canon], [4, ['World', 'Story', 'Canon - Mara', 'Mara'], [], ['Canon - Mara']], 'a story\'s Canon book is known by its mark, for its own share of the prompt');
    assert.deepEqual(lists.chatLore.map(e => [e.world, e.content]), [['World', 'The Eld is old.'], ['Story', 'Mara owes a debt.'], ['Canon - Mara', 'Chapter one happened.'], ['Mara', 'Mara is tall.']], 'world, then story, then the player\'s own; a link that leads nowhere is skipped');
    assert.deepEqual(source.writes, [], 'nothing is written, and nothing switched on in SillyTavern');
    assert.deepEqual([...source.on], []);

    // The book is SillyTavern's: a change made in its own editor is in the very next reply.
    source.data.set('World', JSON.stringify(told('The Eld is young.')));
    const next = { globalLore: [], characterLore: [], chatLore: [], personaLore: [] };
    await feed.fill(next);
    assert.equal(next.chatLore[0].content, 'The Eld is young.');

    // A linked book that is also switched on in SillyTavern is already there.
    const twice = { globalLore: [{ uid: 0, world: 'World', content: 'The Eld is young.' }], characterLore: [], chatLore: [], personaLore: [] };
    const t = await feed.fill(twice);
    assert.deepEqual([t.added, t.skipped], [3, ['World']]);

    open = null;
    const other = { globalLore: [], characterLore: [], chatLore: [], personaLore: [] };
    assert.equal((await feed.fill(other)).added, 0);
    assert.deepEqual(other.chatLore, []);
    open = { ...ref, worldId: 'w_gone00000' };
    assert.equal((await feed.fill({ chatLore: [] })).added, 0, 'a chapter whose world is gone gets none');
});

test('a reply never fails over lorebooks, and waits for the old library to be moved first', async () => {
    const { store, characters, lorebooks, ref } = await chapterSetup();
    const broken = { raw: async () => { throw new Error('offline'); } };
    const feed = makeLoreFeed({ store, characters, lorebooks: broken, st: { currentRef: () => ref }, log: quiet });
    const lists = { chatLore: [] };
    const r = await feed.fill(lists);
    assert.deepEqual([r.added, r.used], [0, []]);
    assert.deepEqual(lists.chatLore, []);

    const steps = [];
    const waited = makeLoreFeed({ store, characters, lorebooks: { raw: async (name) => { steps.push(name); return lorebooks.raw(name); } }, st: { currentRef: () => ref }, ready: async () => { await new Promise(res => setTimeout(res, 5)); steps.push('moved'); }, log: quiet });
    await waited.fill({ chatLore: [] });
    assert.equal(steps[0], 'moved', 'links were ids before the move; none is read until they are names');
    const failing = makeLoreFeed({ store, characters, lorebooks, st: { currentRef: () => ref }, ready: async () => { throw new Error('the move failed'); }, log: quiet });
    assert.equal((await failing.fill({ chatLore: [] })).added, 4, 'a move that failed does not cost the reply its books');
});

// ─── What the buttons do ───────────────────────────────────────────────────

/** A form as the actions read it: { fields: { name: value | [values] }, dataset }. */
const form = (fields, dataset = {}) => ({ fields, dataset });
const readForm = (f) => ({
    get: (k) => (k in f.fields ? (Array.isArray(f.fields[k]) ? f.fields[k][0] : f.fields[k]) : null),
    getAll: (k) => (k in f.fields ? [].concat(f.fields[k]) : []),
});
const settle = () => new Promise(r => setTimeout(r, 8));

/**
 * The actions with everything round them made of memory: SillyTavern's
 * books (`st`), the worlds and characters, a host that notes what it was
 * asked, the page's small changes as a list (`puts`), and a clock that
 * only moves when `tick()` is called.
 */
async function desk({ st = {}, library = emptyLibrary(), index = {}, move = null } = {}) {
    const disk = makeMemoryDisk();
    let settings = { ...index };
    const worlds = makeStore(disk, { get: () => settings, set: (i) => { settings = { ...settings, ...i }; } });
    const characters = makeLibraryStore(disk);
    await characters.save(library);
    const source = makeMemoryBooks(st);
    const books = makeLorebookStore(source, { log: quiet });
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
    actions = makeLorebookActions(host, { books, worlds, characters, move, feeds: () => true, readForm, page, setTimer, clearTimer, now: () => ++clock, log: quiet });
    /** What SillyTavern has for a book right now, whatever is held in memory. */
    const inSt = (name) => source.record(name);
    return { actions, state, books, source, worlds, characters, host, disk, puts, tick, waiting, inSt };
}

/** A box in an entry's form, as the page hands it over when it is typed in. */
const box = (fields, entryId, bookId) => ({ dataset: {}, closest: () => form(fields, { id: entryId, book: bookId }) });
const FIELDS = { title: '', keys: '', content: '', when: 'keys', alsoKeys: '', alsoRule: 'any', order: '100', place: 'before', depth: '4', role: 'system' };
const book1 = (title, content = '') => ({ entries: { 0: { uid: 0, key: [], comment: title, content } } });

test('making a book, a new entry, typing into it, switching it off, deleting: all of it in SillyTavern', async () => {
    const d = await desk();
    await d.actions.entered({ level: 'lorebooks' });
    assert.deepEqual(d.actions.state().index, []);
    assert.equal(d.actions.submit('book-add', form({ name: '  Eld lore ' })), true);
    await settle();
    assert.deepEqual(d.state.route, { level: 'lorebook', bookId: 'Eld lore' }, 'a new book opens straight away, under the name SillyTavern has it by');
    assert.deepEqual(d.inSt('Eld lore'), { entries: {} }, 'and it is a real SillyTavern book at once');
    const bookId = 'Eld lore';

    // A new entry is made at once, empty, and opened to be typed into.
    assert.equal(d.actions.click('entry-add', { dataset: { id: bookId } }), true);
    await settle();
    const made = d.actions.state().book.entries[0];
    assert.deepEqual(d.state.route, { level: 'lore-entry', bookId, entryId: 'le_0000' });
    assert.deepEqual([made.title, made.keys, made.content, made.enabled, Object.keys(d.inSt(bookId).entries)], ['', [], '', true, ['0']]);

    // Typing changes the book held here at once; SillyTavern's follows when the typing stops.
    d.puts.length = 0;
    assert.equal(d.actions.input(box({ ...FIELDS, title: 'The Eld', keys: 'Eld, Eldish', content: 'An old kingdom.', order: '', place: 'depth', depth: '2', role: 'user' }, made.id, bookId)), true);
    const typed = d.actions.state().book.entries[0];
    assert.deepEqual([typed.title, typed.keys, typed.always, typed.enabled, typed.order, typed.place, typed.depth, typed.role], ['The Eld', ['Eld', 'Eldish'], false, true, 100, 'depth', 2, 'user'], 'a blank order is the usual one, and the switch is not the form\'s to change');
    assert.equal(d.actions.state().save, 'saving');
    assert.equal(d.inSt(bookId).entries[0].comment, '', 'not written on every keystroke');
    assert.deepEqual(d.waiting(), [SAVE_AFTER]);
    assert.deepEqual(d.puts.map(p => p[0]), ['save', 'size', 'entry-name', 'entries'], 'only the parts round the box are refreshed');
    assert.match(d.puts[3][1], /The Eld/);
    const drawsBefore = d.state.draws;
    d.actions.input(box({ ...FIELDS, title: 'The Eld', keys: 'Eld, Eldish', content: 'A fallen kingdom.', when: 'always', order: '7', place: 'depth', depth: '2', role: 'user' }, made.id, bookId));
    assert.deepEqual(d.waiting(), [SAVE_AFTER], 'more typing starts the wait again');
    assert.equal(d.state.draws, drawsBefore, 'typing never redraws the screen, so the box being typed in is never replaced');
    d.tick();
    await settle();
    const saved = d.inSt(bookId).entries[0];
    assert.deepEqual([saved.content, saved.constant, saved.order, saved.position, saved.depth, saved.role, saved.key, saved.comment], ['A fallen kingdom.', true, 7, 4, 2, 1, ['Eld', 'Eldish'], 'The Eld'], 'written in SillyTavern\'s own words');
    assert.equal(d.actions.state().save, 'saved');
    assert.deepEqual(d.actions.state().index.map(b => [b.name, b.entries, b.always]), [['Eld lore', 1, 1]], 'the list keeps up');
    d.puts.length = 0;
    d.actions.input(box({ ...FIELDS, title: 'The Eld ', keys: 'Eld, Eldish', content: 'A fallen kingdom.', when: 'always', order: '7', place: 'depth', depth: '2', role: 'user' }, made.id, bookId));
    assert.deepEqual([d.puts, d.waiting()], [[], []], 'a keystroke that changes nothing writes nothing');

    // The switch on a row.
    assert.equal(d.actions.click('entry-toggle', { dataset: { id: made.id } }), true);
    assert.equal(d.actions.state().book.entries[0].enabled, false, 'off at once');
    await settle();
    assert.deepEqual([d.inSt(bookId).entries[0].disable, d.actions.state().index[0].off], [true, 1]);
    d.actions.click('entry-toggle', { dataset: { id: made.id } });
    await settle();
    assert.equal(d.inSt(bookId).entries[0].disable, false);

    // The book's note is ours, kept in the book's own file; its name is SillyTavern's file name.
    d.actions.click('book-edit-open', { dataset: {} });
    assert.equal(d.state.ui.bookEditing, true);
    d.actions.submit('book-save', form({ name: 'Eld lore', about: 'Notes' }, { id: bookId }));
    await settle();
    assert.deepEqual([d.inSt(bookId).extensions, d.state.ui.bookEditing], [{ dwe: { about: 'Notes' } }, false]);

    assert.equal(d.actions.click('entry-delete-yes', { dataset: { id: made.id } }), true);
    await settle();
    assert.deepEqual([d.state.route, d.inSt(bookId).entries], [{ level: 'lorebook', bookId }, {}]);
    d.actions.click('book-delete-yes', { dataset: { id: bookId } });
    await settle();
    assert.deepEqual([d.state.route.level, d.actions.state().index.length, d.inSt(bookId), d.source.removed], ['lorebooks', 0, null, [bookId]], 'deleted from SillyTavern itself');
    assert.equal(d.actions.click('something-else', { dataset: {} }), false);
    assert.equal(d.actions.submit('something-else', form({})), false);
    assert.equal(d.actions.input({ dataset: {}, closest: () => null }), false, 'a box on another screen is not theirs');
});

test('a name SillyTavern can\'t give a book is refused in words, and nothing is made', async () => {
    const d = await desk({ st: { 'Eld Lore': ST_FILE() } });
    await d.host.go({ level: 'lorebooks' });
    d.actions.submit('book-add', form({ name: 'eld lore' }));
    await settle();
    assert.match(d.state.ui.error, /SillyTavern already has a lorebook called "Eld Lore"/);
    d.actions.submit('book-add', form({ name: 'What: this?' }));
    await settle();
    assert.match(d.state.ui.error, /cannot contain/);
    assert.deepEqual([d.source.writes, d.state.route.level], [[], 'lorebooks']);
});

test('renaming a book renames SillyTavern\'s, and every link here follows it', async () => {
    const lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const d = await desk({ st: { 'Eld Lore': ST_FILE(), Other: told('o') }, library: updateCharacter(lib.library, lib.character.id, { lorebooks: ['Eld Lore'] }, 2) });
    const { world, campaign } = eldWorld();
    d.state.world = await d.worlds.save(setLinked(setLinked(world, [], ['Eld Lore', 'Other'], 5), [campaign.id], ['Eld Lore'], 6));
    await d.host.go({ level: 'lorebook', bookId: 'Eld Lore' });
    // Something typed just before the rename lands under the old name first, and is in the renamed book.
    d.actions.input(box({ ...FIELDS, title: 'The Eld', keys: 'Eld, Eldish', alsoKeys: 'king', alsoRule: 'all', content: 'Renamed kingdom.', order: '50', place: 'depth', depth: '2', role: 'user' }, 'le_0000', 'Eld Lore'));
    d.actions.submit('book-save', form({ name: 'The Eld', about: '' }, { id: 'Eld Lore' }));
    await settle();
    await settle();
    assert.deepEqual(d.state.route, { level: 'lorebook', bookId: 'The Eld' });
    assert.deepEqual([d.inSt('Eld Lore'), d.inSt('The Eld').entries[0].content, d.inSt('The Eld').entries[0].sticky], [null, 'Renamed kingdom.', 3]);
    const saved = await d.worlds.load(world.id);
    assert.deepEqual([saved.lorebooks, saved.campaigns[0].lorebooks, (await d.characters.load()).characters[0].lorebooks], [['The Eld', 'Other'], ['The Eld'], ['The Eld']]);
    assert.deepEqual([d.state.world.lorebooks, d.state.library.characters[0].lorebooks], [['The Eld', 'Other'], ['The Eld']], 'the world and characters the app holds are the saved ones');
    assert.deepEqual(d.actions.state().index.map(b => b.id), ['Other', 'The Eld']);
    assert.deepEqual(d.actions.state().used.get('The Eld').map(p => p.kind), ['world', 'campaign', 'character']);

    // A name that can't be had is refused and nothing moves.
    d.actions.submit('book-save', form({ name: 'other', about: '' }, { id: 'The Eld' }));
    await settle();
    assert.match(d.state.ui.error, /already has a lorebook called "Other"/);
    assert.equal(d.inSt('The Eld') !== null, true);
    // SillyTavern itself links the book to its own characters: renaming here would lose those links.
    d.source.linked.set('The Eld', { cards: 1, personas: 0 });
    d.actions.submit('book-save', form({ name: 'Eld once more', about: '' }, { id: 'The Eld' }));
    await settle();
    assert.match(d.state.ui.error, /SillyTavern itself links this book to 1 of its characters/);
    assert.deepEqual((await d.worlds.load(world.id)).lorebooks, ['The Eld', 'Other']);
});

test('what is typed is never lost: writes land in order, leaving a screen writes at once, and a failed write is tried again', async () => {
    const d = await desk({ st: { Eld: book1('One'), Other: { entries: {} } } });
    const id = 'le_0000';
    await d.host.go({ level: 'lore-entry', bookId: 'Eld', entryId: id });
    const type = (content) => d.actions.input(box({ ...FIELDS, title: 'One', content }, id, 'Eld'));

    // A slow write and a quick one after it: the older copy never lands on top of the newer.
    const write = d.source.write.bind(d.source);
    const landed = [];
    let slow = 30;
    d.source.write = async (name, data) => {
        const wait = slow;
        slow = 0;
        if (wait) await new Promise(r => setTimeout(r, wait));
        landed.push(data.entries[0].content);
        return write(name, data);
    };
    type('first');
    d.tick();
    type('second');
    d.tick();
    await d.actions.settled();
    assert.deepEqual(landed, ['first', 'second']);
    assert.equal(d.inSt('Eld').entries[0].content, 'second');
    assert.equal(d.actions.state().save, 'saved');

    // Typed while a write was on its way: it stays on screen and its own write follows.
    slow = 30;
    type('third');
    d.tick();
    type('third and more');
    assert.equal(d.actions.state().book.entries[0].content, 'third and more');
    await d.actions.settled();
    assert.equal(d.actions.state().book.entries[0].content, 'third and more', 'the saved book coming back never takes what was typed since');
    d.tick();
    await d.actions.settled();
    assert.equal(d.inSt('Eld').entries[0].content, 'third and more');

    // Moving to another book, or to another tab, writes what was typed without waiting.
    type('fourth');
    await d.host.go({ level: 'lorebook', bookId: 'Other' });
    assert.equal(d.inSt('Eld').entries[0].content, 'fourth');
    assert.equal(d.actions.state().book.id, 'Other');
    await d.host.go({ level: 'lore-entry', bookId: 'Eld', entryId: id });
    assert.equal(d.actions.state().book.entries[0].content, 'fourth', 'and coming back shows it');
    type('fifth');
    d.actions.ensureIndex();    // what the app calls when a screen that is not theirs opens
    await d.actions.settled();
    assert.equal(d.inSt('Eld').entries[0].content, 'fifth');

    // A write that fails says so, keeps what was typed, and goes again.
    d.source.write = async () => { throw new Error('offline'); };
    type('sixth');
    d.puts.length = 0;
    d.tick();
    await d.actions.settled();
    assert.equal(d.actions.state().save, 'failed');
    assert.equal(d.actions.state().book.entries[0].content, 'sixth', 'still on screen');
    assert.match(d.puts.find(p => p[0] === 'save')[1], /Not saved yet/);
    assert.match(d.puts.find(p => p[0] === 'foot')[1], /A change is not saved yet/);
    assert.equal(d.inSt('Eld').entries[0].content, 'fifth');
    d.source.write = write;
    d.actions.submit('entry-save', form({ ...FIELDS, title: 'One', content: 'sixth' }, { id, book: 'Eld' }));    // "Try again", or Enter
    await d.actions.settled();
    assert.deepEqual([d.actions.state().save, d.inSt('Eld').entries[0].content], ['saved', 'sixth']);

    // The book was deleted in SillyTavern while it was open here: said, and not made again.
    await d.source.remove('Eld');
    type('seventh');
    d.tick();
    await d.actions.settled();
    assert.match(d.state.ui.error, /"Eld" is no longer in SillyTavern/);
    assert.deepEqual([d.inSt('Eld'), d.actions.state().bookGone, d.actions.state().index.map(b => b.id)], [null, true, ['Other']]);

    // A book that is full says so and adds nothing.
    await d.source.write('Full', { entries: Object.fromEntries(Array.from({ length: B.MAX_ENTRIES }, (_, i) => [i, { uid: i, content: '' }])) });
    await d.host.go({ level: 'lorebooks' });
    await d.host.go({ level: 'lorebook', bookId: 'Full' });
    d.actions.click('entry-add', { dataset: { id: 'Full' } });
    assert.match(d.state.ui.error, /This lorebook is full/);
    assert.equal(d.actions.state().book.entries.length, B.MAX_ENTRIES);
});

test('SillyTavern\'s editor and the Lorebooks tab on one book: each keeps the other\'s changes', async () => {
    const d = await desk({ st: { 'Eld Lore': ST_FILE() } });
    await d.host.go({ level: 'lorebook', bookId: 'Eld Lore' });
    assert.deepEqual(d.actions.state().bookNote, { on: false, limited: 1 }, 'the screen is told how SillyTavern itself uses the book');
    // In SillyTavern's own editor meanwhile: a new entry, which takes the next number.
    const theirs = d.inSt('Eld Lore');
    theirs.entries[10] = { uid: 10, comment: 'Theirs', content: 'Added in SillyTavern.' };
    d.source.data.set('Eld Lore', JSON.stringify(theirs));
    // Here: a new entry too. It is given the same number, and opened.
    d.actions.click('entry-add', { dataset: { id: 'Eld Lore' } });
    await settle();
    assert.deepEqual(d.state.route, { level: 'lore-entry', bookId: 'Eld Lore', entryId: 'le_0011' }, 'the screen moved to the number SillyTavern\'s book had free');
    assert.deepEqual(d.actions.state().book.entries.map(e => [e.uid, e.title]), [[5, 'Weather'], [0, 'The Eld'], [9, ''], [10, 'Theirs'], [11, '']]);
    assert.deepEqual([d.inSt('Eld Lore').entries[10].comment, d.inSt('Eld Lore').entries[11].content], ['Theirs', '']);
});

test('the list of books narrows as it is typed in, and the entries are found and sorted in place', async () => {
    const d = await desk({ st: { Eld: { entries: { 0: { uid: 0, comment: 'Zed', content: 'short' }, 1: { uid: 1, comment: 'Abe', content: 'a much longer piece of text' } } }, Roxy: { entries: {} } } });
    await d.host.go({ level: 'lorebook', bookId: 'Eld' });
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
    await d.host.go({ level: 'lorebook', bookId: 'Eld' });
    assert.equal(d.actions.state().view.entryFind, 'longer', 'the same book keeps what was being looked for');
    d.actions.click('entry-add', { dataset: {} });
    assert.equal(d.actions.state().view.entryFind, '', 'a new entry is never hidden by it');
});

test('the tab reads SillyTavern\'s list afresh each time it is opened; a book that is gone says so; a slow book never lands on another screen', async () => {
    const d = await desk({ st: { A: { entries: {} }, B: { entries: {} } } });
    await d.host.go({ level: 'lorebooks' });
    assert.deepEqual(d.actions.state().index.map(b => b.id), ['A', 'B']);
    d.source.data.set('Made in SillyTavern', JSON.stringify(told('new')));
    await d.host.go({ level: 'lorebook', bookId: 'A' });
    assert.equal(d.actions.state().index.length, 2, 'moving about inside the tab asks for nothing');
    await d.host.go({ level: 'characters' });
    await d.host.go({ level: 'lorebooks' });
    assert.deepEqual(d.actions.state().index.map(b => b.id), ['A', 'B', 'Made in SillyTavern'], 'coming back to the tab does: a book made in SillyTavern since is there, with no import');

    await d.host.go({ level: 'lorebook', bookId: 'No such book' });
    assert.deepEqual([d.actions.state().book, d.actions.state().bookGone], [null, true]);
    const first = d.host.go({ level: 'lorebook', bookId: 'A' });
    await d.host.go({ level: 'lorebook', bookId: 'B' });
    await first;
    assert.equal(d.actions.state().book.id, 'B');

    // The folders of the list fold where they stand, with no redraw.
    await d.host.go({ level: 'lorebooks' });
    const draws = d.state.draws;
    d.puts.length = 0;
    assert.equal(d.actions.click('lore-fold', { dataset: { id: 'loose', folded: '0' } }), true);
    assert.deepEqual([d.actions.state().folded, d.puts.map(p => p[0]), d.state.draws], [{ loose: true }, ['books'], draws]);
    d.actions.click('lore-fold', { dataset: { id: 'loose', folded: '1' } });
    assert.deepEqual(d.actions.state().folded, { loose: false });
});

test('ticking books on a world, campaign or story, and on a character', async () => {
    const lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const d = await desk({ st: { A: { entries: {} }, B: { entries: {} } }, library: lib.library });
    const { world, campaign, story } = eldWorld();
    d.state.world = await d.worlds.save(world);

    d.state.route = { level: 'world', worldId: world.id };
    d.actions.click('links-open', { dataset: {} });
    assert.equal(d.state.ui.linking, true);
    d.actions.submit('links-save', form({ books: ['A', 'B'] }));
    await settle();
    assert.deepEqual(d.state.world.lorebooks, ['A', 'B']);
    assert.equal(d.state.ui.linking, undefined, 'the picker closes once saved');

    d.state.route = { level: 'story', worldId: world.id, campaignId: campaign.id, storyId: story.id };
    d.actions.submit('links-save', form({ books: 'B' }));
    await settle();
    assert.deepEqual((await d.worlds.load(world.id)).campaigns[0].stories[0].lorebooks, ['B'], 'and it is saved in the world\'s file');
    d.actions.submit('links-save', form({}));
    await settle();
    assert.deepEqual(d.state.world.campaigns[0].stories[0].lorebooks, [], 'unticking everything unlinks');
    assert.deepEqual(d.state.world.lorebooks, ['A', 'B']);

    d.actions.submit('char-books-save', form({ books: ['A'] }, { id: lib.character.id }));
    await settle();
    assert.deepEqual((await d.characters.load()).characters[0].lorebooks, ['A']);
    assert.equal(d.state.ui.saved, true);

    // On a campaign's version: its own books, then Base's again.
    const { addVersion, versionOf } = await import('../src/versions.js');
    d.state.library = await d.characters.save(addVersion(await d.characters.load(), lib.character.id, { campaign: campaign.id, world: world.id }, 4));
    d.actions.submit('char-books-save', form({ books: ['B'], 'books-from': 'own' }, { id: lib.character.id, version: campaign.id }));
    await settle();
    let mara = (await d.characters.load()).characters[0];
    assert.deepEqual([mara.lorebooks, versionOf(mara, campaign.id).lorebooks], [['A'], ['B']], 'Base keeps its own; the version has its own');
    d.actions.submit('char-books-save', form({ books: ['B'], 'books-from': 'base' }, { id: lib.character.id, version: campaign.id }));
    await settle();
    mara = (await d.characters.load()).characters[0];
    assert.deepEqual([mara.lorebooks, versionOf(mara, campaign.id).lorebooks], [['A'], null], 'the same as Base again');
    assert.deepEqual(d.source.writes, [], 'attaching changes only our links, never a book');
});

test('every place a book can be attached is listed top down, and a book is attached to exactly the places ticked', () => {
    const { world, campaign, story } = eldWorld();
    const other = makeWorld('Ashfall', 1, rnd);
    let lib = addCharacter(emptyLibrary(), { name: 'Roxy', kind: 'npc' }, 1, rnd);
    lib = addCharacter(lib.library, { name: 'Mara', kind: 'player' }, 2, rnd);
    const [roxy, mara] = [lib.library.characters[0].id, lib.character.id];
    const a = 'Alder';
    const b = 'Birch';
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
    const d = await desk({ st: { A: { entries: {} }, B: { entries: {} } }, library: lib.library, index: { v: 1, worlds: [lost] } });
    const { world, campaign } = eldWorld();
    d.state.world = await d.worlds.save(world);

    await d.host.go({ level: 'lorebook', bookId: 'A' });
    let st = d.actions.state();
    assert.deepEqual([st.places.map(p => p.kind), [...st.used.keys()], st.missed], [['world', 'campaign', 'story', 'character'], [], 1], 'a world whose file cannot be read is counted, not guessed at');

    assert.equal(d.actions.click('book-attach-open', { dataset: {} }), true);
    assert.equal(d.state.ui.attaching, true);
    assert.equal(d.actions.submit('book-attach-save', form({ place: [world.id, `${world.id}/${campaign.id}`, lib.character.id] }, { id: 'A' })), true);
    await settle();
    const saved = await d.worlds.load(world.id);
    assert.deepEqual([saved.lorebooks, saved.campaigns[0].lorebooks, saved.campaigns[0].stories[0].lorebooks], [['A'], ['A'], []]);
    assert.deepEqual((await d.characters.load()).characters[0].lorebooks, ['A']);
    assert.deepEqual([d.state.world.lorebooks, d.state.library.characters[0].lorebooks], [['A'], ['A']], 'the world and the characters the app holds are the saved ones');
    assert.deepEqual(d.actions.state().used.get('A').map(p => p.kind), ['world', 'campaign', 'character']);
    assert.equal(d.state.ui.attaching, undefined, 'the list of places closes once saved');

    d.actions.submit('book-attach-save', form({ place: lib.character.id }, { id: 'A' }));
    await settle();
    assert.deepEqual([(await d.worlds.load(world.id)).lorebooks, d.actions.state().used.get('A').map(p => p.kind)], [[], ['character']], 'unticked places let go of it');
    d.actions.click('book-attach-cancel', { dataset: {} });
    assert.equal(d.state.ui.attaching, false);

    // Attached on the world's own screen meanwhile: the tags are read afresh each time the tab opens.
    d.state.route = { level: 'world', worldId: world.id };
    d.actions.submit('links-save', form({ books: ['B'] }));
    await settle();
    await d.host.go({ level: 'lorebooks' });
    assert.deepEqual(d.actions.state().used.get('B').map(p => p.name), ['The Eld']);

    // Deleting a book deletes SillyTavern's, and takes it off whatever it was attached to.
    await d.host.go({ level: 'lorebook', bookId: 'B' });
    d.actions.click('book-delete-yes', { dataset: { id: 'B' } });
    await settle();
    assert.deepEqual([(await d.worlds.load(world.id)).lorebooks, d.state.world.lorebooks, d.actions.state().used.has('B'), d.state.route.level, d.inSt('B')], [[], [], false, 'lorebooks', null]);

    // A write that fails part way says so, and the tags show what is so.
    const write = d.disk.write.bind(d.disk);
    d.disk.write = async (name, text) => { if (name.startsWith('dwe-world-')) throw new Error('offline'); return write(name, text); };
    await d.host.go({ level: 'lorebook', bookId: 'A' });
    d.actions.submit('book-attach-save', form({ place: [world.id, lib.character.id] }, { id: 'A' }));
    await settle();
    assert.match(d.state.ui.error, /offline/);
    assert.deepEqual(d.actions.state().used.get('A').map(p => p.kind), ['character']);
});

test('a link to a book SillyTavern no longer has is kept and shown, and can be pointed at another book or removed', async () => {
    const lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const d = await desk({ st: { 'New name': told('n'), Other: told('o') }, library: updateCharacter(lib.library, lib.character.id, { lorebooks: ['Old name', 'Lost'] }, 2) });
    const { world, campaign } = eldWorld();
    d.state.world = await d.worlds.save(setLinked(setLinked(world, [], ['Old name', 'Other'], 5), [campaign.id], ['Lost'], 6));
    await d.host.go({ level: 'lorebooks' });
    assert.deepEqual(missingBooks(d.actions.state().places, d.actions.state().index.map(b => b.id)), ['Old name', 'Lost'], 'renamed or deleted in SillyTavern\'s own editor: the links still say the old names');

    // "Old name" was renamed in SillyTavern: one step points every link at the new name.
    d.actions.submit('links-repoint', form({ to: '' }, { id: 'Old name' }));
    await settle();
    assert.match(d.state.ui.error, /Choose the lorebook/);
    d.actions.submit('links-repoint', form({ to: 'No such book' }, { id: 'Old name' }));
    await settle();
    assert.match(d.state.ui.error, /Choose the lorebook/);
    assert.equal(d.actions.submit('links-repoint', form({ to: 'New name' }, { id: 'Old name' })), true);
    await settle();
    assert.deepEqual([(await d.worlds.load(world.id)).lorebooks, (await d.characters.load()).characters[0].lorebooks], [['New name', 'Other'], ['New name', 'Lost']]);
    assert.deepEqual([d.state.route, d.actions.state().said], [{ level: 'lorebook', bookId: 'New name' }, 'Pointed 2 links at "New name".']);
    assert.deepEqual([d.state.world.lorebooks, d.state.library.characters[0].lorebooks], [['New name', 'Other'], ['New name', 'Lost']]);

    // "Lost" is gone for good: its links are removed, after asking.
    assert.equal(d.actions.click('links-drop-yes', { dataset: { id: 'Lost' } }), true);
    await settle();
    const saved = await d.worlds.load(world.id);
    assert.deepEqual([saved.campaigns[0].lorebooks, (await d.characters.load()).characters[0].lorebooks, d.state.route.level, d.actions.state().said], [[], ['New name'], 'lorebooks', 'Removed 2 links to "Lost".']);
    assert.deepEqual(d.source.writes, [], 'none of it writes a book');
});

test('several books go onto every place ticked, or come off it, and nothing else moves', () => {
    const { world, campaign, story } = eldWorld();
    const other = makeWorld('Ashfall', 1, rnd);
    let lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const mara = lib.character.id;
    lib = addCharacter(lib.library, { name: 'Roxy', kind: 'npc' }, 2, rnd);
    const roxy = lib.character.id;
    const [a, b, c] = ['Alder', 'Birch', 'Cedar'];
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
    const [alder, birch, cedar, dogwood, elm] = ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm'];
    const d = await desk({ st: Object.fromEntries([alder, birch, cedar, dogwood, elm].map(n => [n, { entries: {} }])), library: lib.library });
    const { world, campaign } = eldWorld();
    d.state.world = await d.worlds.save(world);
    const camp = `${world.id}/${campaign.id}`;
    await d.host.go({ level: 'lorebooks' });
    const row = (id) => ({ dataset: { pick: id } });      // a book's row while nothing is being ticked
    const tickBox = (id) => ({ dataset: { id } });        // the same row as a tick box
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
    assert.equal(d.actions.click('lore-pick', tickBox(dogwood), { shiftKey: true }), true);
    assert.deepEqual(st().picked, [birch, cedar, dogwood]);
    assert.deepEqual([d.puts.map(p => p[0]), d.state.draws], [['books', 'left-foot'], draws]);
    assert.match(d.puts[0][1], new RegExp(`aria-checked="true" data-action="lore-pick" data-id="${cedar}"`));
    assert.match(d.puts[1][1], /3 lorebooks selected/);
    d.actions.click('lore-pick', tickBox(cedar));
    d.actions.click('lore-pick', tickBox(alder), {});
    assert.deepEqual(st().picked, [birch, dogwood, alder], 'a plain click unticks one or ticks one');
    d.actions.click('lore-pick', tickBox(cedar), { shiftKey: true });
    assert.deepEqual(st().picked, [birch, dogwood, alder, cedar], 'a run upward or downward, and what was ticked stays ticked');

    // A run is made of the books the list shows.
    d.actions.click('lore-pick-cancel', { dataset: {} });
    assert.deepEqual([st().picking, st().picked], [false, []]);
    d.actions.input({ dataset: { loreInput: 'find' }, value: 'd' });    // Alder, Cedar, Dogwood
    d.actions.held(row(alder), { shiftKey: true });
    d.actions.click('lore-pick', tickBox(dogwood), { shiftKey: true });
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
    d.actions.click('lore-pick', tickBox(elm));
    d.actions.click('lore-pick', tickBox(alder));
    d.actions.click('bulk-open', { dataset: { mode: 'attach' } });
    d.actions.submit('bulk-save', form({ place: [world.id] }, { mode: 'attach' }));
    await settle();
    assert.deepEqual([(await d.worlds.load(world.id)).lorebooks, st().said], [[cedar, dogwood, elm, alder], 'Attached 2 lorebooks to 1 place.']);
    d.actions.click('lore-select', { dataset: {} });
    d.actions.click('lore-pick', tickBox(elm));
    d.actions.click('bulk-open', { dataset: { mode: 'attach' } });
    d.actions.submit('bulk-save', form({ place: [world.id] }, { mode: 'attach' }));
    await settle();
    assert.equal(st().said, 'Nothing changed: those lorebooks were already attached there.');

    // Detach: the ticked books come off the ticked places and stay everywhere else.
    d.actions.click('lore-select', { dataset: {} });
    d.actions.click('lore-pick', tickBox(cedar));
    d.actions.click('lore-pick', tickBox(elm));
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
    d.actions.click('lore-pick', tickBox(birch));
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
    d.actions.click('lore-pick', tickBox(alder));
    await d.host.go({ level: 'lorebook', bookId: birch });
    assert.deepEqual(st().picked, [birch, alder], 'opening a book to look inside keeps what is ticked');
    d.actions.click('book-delete-yes', { dataset: { id: birch } });
    await settle();
    assert.deepEqual([st().picking, st().picked], [true, [alder]]);
    await d.host.go({ level: 'characters' });
    assert.deepEqual([st().picking, st().picked], [false, []]);
    assert.deepEqual(d.source.writes, [], 'attaching and detaching never write a book');
});

test('a writer outside the screens (memory, Copy from DES) shares the screen\'s queue, and a book open on the tab is changed where it is', async () => {
    const d = await desk({ st: { 'Canon - Mara': { entries: { 0: { uid: 0, comment: 'History', content: 'One.' } }, extensions: { dwe: { canonOf: 's_abcd123456' } } } } });
    const out = d.actions.outside;
    assert.deepEqual(await out.names(), ['Canon - Mara']);
    assert.deepEqual((await out.list()).map(b => [b.id, b.canonOf]), [['Canon - Mara', 's_abcd123456']]);

    // Not on screen: read, changed and written through SillyTavern.
    const changed = await out.alter('Canon - Mara', (b) => B.updateEntry(b, 'le_0000', { content: 'One. Two.' }));
    assert.equal(changed.entries[0].content, 'One. Two.');
    assert.equal(d.inSt('Canon - Mara').entries[0].content, 'One. Two.');
    assert.equal(await out.alter('No such book', b => b), null);

    // Open on the tab with something typed: the writer's change and the typing both land.
    await d.host.go({ level: 'lore-entry', bookId: 'Canon - Mara', entryId: 'le_0000' });
    d.actions.input(box({ ...FIELDS, title: 'History, typed', content: 'One. Two.' }, 'le_0000', 'Canon - Mara'));
    const after = await out.alter('Canon - Mara', (b) => B.addEntry(b, { title: 'Mara', content: 'Tall.' }).book);
    await d.actions.settled();
    assert.deepEqual(after.entries.map(e => e.title), ['History, typed', 'Mara']);
    assert.deepEqual([d.inSt('Canon - Mara').entries[0].comment, d.inSt('Canon - Mara').entries[1].comment], ['History, typed', 'Mara']);
    assert.deepEqual(d.actions.state().book.entries.map(e => e.title), ['History, typed', 'Mara']);

    // A new book is made in SillyTavern under the name it is given, and the list has it.
    const made = await out.add(B.updateBook(B.addEntry(B.makeBook('Canon - Other'), { content: 'x', always: true }).book, { canonOf: 's_zzzz000000' }));
    assert.deepEqual([made.id, d.inSt('Canon - Other').extensions, d.actions.state().index.map(b => b.id)], ['Canon - Other', { dwe: { canonOf: 's_zzzz000000' } }, ['Canon - Mara', 'Canon - Other']]);
    await assert.rejects(() => out.add(B.makeBook('canon - other')), /already has a lorebook/);
});

// ─── A campaign version's own books ────────────────────────────────────────

test('a campaign version can have its own books, used in that campaign in place of Base\'s', async () => {
    const V = await import('../src/versions.js');
    const { renderCharacterBooks } = await import('../src/lorebookScreens.js');
    const disk = makeMemoryDisk();
    let settings = {};
    const store = makeStore(disk, { get: () => settings, set: (i) => { settings = { ...settings, ...i }; } });
    const characters = makeLibraryStore(disk);
    const source = makeMemoryBooks({ World: told('The Eld is old.'), Ottla: told('Ottla is an ox girl.'), 'MR - Ottla': told('Ottla of Miros.'), Jack: told('Jack is a player.') });
    const lorebooks = makeLorebookStore(source, { log: quiet });
    const { world, campaign, story } = eldWorld();
    let lib = addCharacter(emptyLibrary(), { name: 'Ottla', kind: 'npc' }, 1, rnd);
    const ottla = lib.character.id;
    lib = addCharacter(lib.library, { name: 'Jack', kind: 'player' }, 1, rnd);
    const jack = lib.character.id;
    let library = updateCharacter(lib.library, ottla, { lorebooks: ['Ottla'] }, 2);
    library = updateCharacter(library, jack, { lorebooks: ['Jack'] }, 2);
    library = V.addVersion(library, ottla, { campaign: campaign.id, world: world.id }, 3);

    // A new version uses Base's books, and an older file's version (no field) reads the same way.
    assert.equal(V.versionOf(library.characters.find(c => c.id === ottla), campaign.id).lorebooks, null);
    assert.deepEqual(V.characterIn(library.characters.find(c => c.id === ottla), campaign.id).lorebooks, ['Ottla']);
    const older = normalizeLibrary(JSON.parse(JSON.stringify(library, (k, v) => (k === 'lorebooks' && v === null ? undefined : v))));
    assert.equal(V.versionOf(older.characters.find(c => c.id === ottla), campaign.id).lorebooks, null);

    // Given its own, they stand in for Base's in that campaign only.
    library = V.setVersionBooks(library, ottla, campaign.id, ['MR - Ottla'], 4);
    const o = library.characters.find(c => c.id === ottla);
    assert.equal(V.ownBooks(o, campaign.id), true);
    assert.deepEqual(V.characterIn(o, campaign.id).lorebooks, ['MR - Ottla']);
    assert.deepEqual(V.characterIn(o, 'c_other00001').lorebooks, ['Ottla']);
    assert.deepEqual(o.lorebooks, ['Ottla'], 'Base keeps its own');
    assert.deepEqual(normalizeLibrary(JSON.parse(JSON.stringify(library))).characters.find(c => c.id === ottla).versions[0].lorebooks, ['MR - Ottla'], 'kept on disk');
    await characters.save(library);

    // In a chapter of that campaign: the player's books, and the scene's characters as the campaign has them.
    const ch = addChapter(world, campaign.id, story.id, { title: 'One', players: [jack] }, 5, rnd);
    await store.save(setLinked(ch.world, [], ['World'], 6));
    const ref = chapterRef(ch.world.id, campaign.id, story.id, ch.chapter.id);
    let scene = { chapterId: ch.chapter.id, ids: [ottla] };
    const feed = makeLoreFeed({ store, characters, lorebooks, st: { currentRef: () => ref }, inScene: () => scene, log: quiet });
    const lists = { globalLore: [], characterLore: [], chatLore: [], personaLore: [] };
    assert.deepEqual((await feed.fill(lists)).used, ['World', 'Jack', 'MR - Ottla'], 'her Miros book, and never the other Ottla\'s');
    scene = { chapterId: 'ch_someother1', ids: [ottla] };
    assert.deepEqual((await feed.fill({ globalLore: [], characterLore: [], chatLore: [], personaLore: [] })).used, ['World', 'Jack'], 'a scene of another chapter counts for nothing');

    // Where it is attached, renaming and deleting the book reach the version too.
    const places = placesOf([ch.world], library);
    const v = places.find(p => p.kind === 'version');
    assert.deepEqual([v.key, v.name, v.books, v.route.version], [`${ottla}@${campaign.id}`, 'Ottla', ['MR - Ottla'], campaign.id]);
    const renamed = repointBooks([], library, new Map([['MR - Ottla', 'Miros - Ottla']]), 7);
    assert.deepEqual(renamed.library.characters.find(c => c.id === ottla).versions[0].lorebooks, ['Miros - Ottla']);
    const off = detachBooks([], library, ['MR - Ottla'], [v.key], 8);
    assert.deepEqual(off.library.characters.find(c => c.id === ottla).versions[0].lorebooks, [], 'an own list can be empty: no books in that campaign');
    assert.deepEqual(V.characterIn(off.library.characters.find(c => c.id === ottla), campaign.id).lorebooks, []);

    // Back to Base's.
    const back = V.setVersionBooks(library, ottla, campaign.id, null, 9);
    assert.deepEqual(V.characterIn(back.characters.find(c => c.id === ottla), campaign.id).lorebooks, ['Ottla']);
    assert.equal(placesOf([ch.world], back).some(p => p.kind === 'version'), false);

    // A version made from one with its own books has them too; one made from Base uses Base's.
    const copy = V.addVersion(library, ottla, { campaign: 'c_copy000001', from: campaign.id }, 10);
    assert.deepEqual(V.versionOf(copy.characters.find(c => c.id === ottla), 'c_copy000001').lorebooks, ['MR - Ottla']);

    // The tab on a version says which it uses.
    const lore = { index: [{ id: 'Ottla', name: 'Ottla', entries: 1 }, { id: 'MR - Ottla', name: 'MR - Ottla', entries: 1 }] };
    const html = renderCharacterBooks(V.characterIn(o, campaign.id), lore, {}, { campaign: campaign.id, name: 'Miros', own: true, base: ['Ottla'] });
    assert.match(html, /data-version="c_/);
    assert.match(html, /value="own" checked/);
    assert.match(html, /value="MR - Ottla" checked/);
});
