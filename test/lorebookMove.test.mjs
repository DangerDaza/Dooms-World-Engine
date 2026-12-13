import test from 'node:test';
import assert from 'node:assert/strict';
import { makeOldLorebooks, normalizeOldBook, isOldBookId, oldBookFile, OLD_BOOKS_FILE } from '../src/lorebookOld.js';
import { makeLorebookMove, normalizeMoveState, recordOfOld, sameAsSillyTavern, placeOf, MOVED_MARK } from '../src/lorebookMove.js';
import { makeLorebookStore, makeMemoryBooks } from '../src/lorebookStore.js';
import { bookFromSillyTavern, marksOf } from '../src/lorebookSillyTavern.js';
import { setLinked } from '../src/lorebookLinks.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makeWorld, addCampaign, addStory } from '../src/model.js';
import { emptyLibrary, addCharacter, updateCharacter } from '../src/library.js';
import { makeSettings } from '../src/settings.js';
import { oldBooksBlock } from '../src/settingsScreens.js';

let seed = 23;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const quiet = { log() {}, warn() {}, error() {} };

/** SillyTavern's own "Eld Lore", as its file keeps it. */
const ELD = () => ({
    entries: {
        0: { uid: 0, key: ['Eld'], keysecondary: [], comment: 'The Eld', content: 'An old kingdom.', constant: false, order: 50, position: 0, probability: 40, useProbability: true, sticky: 3, displayIndex: 0 },
        4: { uid: 4, key: [], comment: 'Weather', content: 'It always rains.', constant: true, order: 100, position: 0, displayIndex: 1 },
    },
});

/** An entry as the old library kept one. */
const oldEntry = (id, uid, fields) => ({ id, uid, title: '', keys: [], alsoKeys: [], alsoRule: 'any', content: '', always: false, enabled: true, order: 100, place: 'before', depth: 4, role: 'system', more: {}, ...fields });
/** A book as the old library kept one, in its own file. */
const oldBook = (id, name, entries, extra = {}) => ({ v: 1, id, name, about: '', entries, imported: null, canonOf: '', createdAt: 1, updatedAt: 2, ...extra });
/** The copy of "Eld Lore" the old import made: the same words, under ids of its own. */
const eldCopy = (extra = {}) => oldBook('lb_eldcopy001', 'Eld Lore', [
    oldEntry('le_aaaaaaaaaa', 0, { title: 'The Eld', keys: ['Eld'], content: 'An old kingdom.', order: 50, more: { probability: 40, sticky: 3 } }),
    oldEntry('le_bbbbbbbbbb', 4, { title: 'Weather', content: 'It always rains.', always: true }),
], { imported: { from: 'st', name: 'Eld Lore', at: 1 }, ...extra });

test('an old book is read as it was kept, and anything that is not one is not', () => {
    const book = normalizeOldBook(eldCopy({ about: ' A note ', canonOf: 's_abcd123456' }));
    assert.deepEqual([book.id, book.name, book.about, book.canonOf, book.from], ['lb_eldcopy001', 'Eld Lore', 'A note', 's_abcd123456', 'Eld Lore']);
    assert.deepEqual(book.entries.map(e => [e.uid, e.title, e.always]), [[0, 'The Eld', false], [4, 'Weather', true]]);
    assert.equal(normalizeOldBook(oldBook('lb_own0000001', 'Mine', [oldEntry('le_cccccccccc', null, { content: 'x' })])).entries[0].uid, null, 'an entry added here had no number in SillyTavern');
    assert.equal(normalizeOldBook(oldBook('lb_own0000001', 'Mine', [])).from, '', 'a book made here came from nowhere');
    assert.equal(normalizeOldBook({ id: 'Eld Lore', entries: [] }), null, 'a book of the new kind is not an old one');
    assert.equal(normalizeOldBook(null), null);
    assert.deepEqual([isOldBookId('lb_eldcopy001'), isOldBookId('Eld Lore'), isOldBookId('lb_'), oldBookFile('lb_eldcopy001'), OLD_BOOKS_FILE], [true, false, false, 'dwe-lorebook-lb_eldcopy001.json', 'dwe-lorebooks.json']);
});

test('the old library is only ever read, until the person has its files removed', async () => {
    const disk = makeMemoryDisk({
        [OLD_BOOKS_FILE]: JSON.stringify({ v: 1, books: [{ id: 'lb_eldcopy001', name: 'Eld Lore' }, { id: 'lb_missing001', name: 'Missing' }, { id: 'not an id' }, { id: 'lb_eldcopy001' }] }),
        'dwe-lorebook-lb_eldcopy001.json': JSON.stringify(eldCopy()),
        'dwe-world-w_keepme0001.json': '{}',
    });
    const old = makeOldLorebooks(disk);
    assert.deepEqual(await old.ids(), ['lb_eldcopy001', 'lb_missing001']);
    assert.equal(await old.any(), true);
    assert.equal((await old.load('lb_eldcopy001')).name, 'Eld Lore');
    assert.equal(await old.load('lb_missing001'), null, 'a book whose file is gone');
    disk.files.set('dwe-lorebook-lb_missing001.json', '{ not json');
    assert.equal(await old.load('lb_missing001'), null, 'or can\'t be read');
    assert.equal(await old.removeAll(), 2);
    assert.deepEqual([...disk.files.keys()], ['dwe-world-w_keepme0001.json'], 'the books\' files and the list, and nothing else');
    assert.deepEqual([await old.ids(), await old.any()], [[], false]);
    const none = makeOldLorebooks(makeMemoryDisk());
    assert.deepEqual([await none.ids(), await none.any()], [[], false], 'there never was one');
    await assert.rejects(() => makeOldLorebooks(makeMemoryDisk({ [OLD_BOOKS_FILE]: '{ not json' })).ids(), /could not be read/, 'a list that is there and unreadable is an error, never "no books"');
});

test('an old book becomes a SillyTavern record that keeps each entry\'s number, and an unchanged copy is known as one', () => {
    const copy = normalizeOldBook(eldCopy());
    assert.equal(sameAsSillyTavern(copy, ELD()), true, 'the same words and shown settings, whatever else SillyTavern keeps');
    assert.equal(sameAsSillyTavern(copy, { entries: { ...ELD().entries, 0: { ...ELD().entries[0], content: 'Changed in SillyTavern.' } } }), false);
    const edited = normalizeOldBook(eldCopy({ entries: [...eldCopy().entries, oldEntry('le_cccccccccc', null, { title: 'Added here', content: 'New.' })] }));
    assert.equal(sameAsSillyTavern(edited, ELD()), false, 'an entry added here makes it a book of its own');
    const record = recordOfOld(edited);
    assert.deepEqual(Object.keys(record.entries), ['0', '4', '5'], 'entries keep the numbers they had; one added here takes the next');
    assert.deepEqual([record.entries[0].comment, record.entries[0].probability, record.entries[0].sticky, record.entries[5].comment, record.entries[5].content], ['The Eld', 40, 3, 'Added here', 'New.']);
    assert.deepEqual(bookFromSillyTavern('x', record).entries.map(e => e.title), ['The Eld', 'Weather', 'Added here'], 'in the order they were in');
    const canon = recordOfOld(normalizeOldBook(oldBook('lb_canon00001', 'Canon: Mara', [oldEntry('le_dddddddddd', null, { content: 'It happened.', always: true })], { canonOf: 's_abcd123456', about: 'Kept by memory' })));
    assert.deepEqual(marksOf(canon), { canonOf: 's_abcd123456', about: 'Kept by memory' }, 'a Canon book keeps its mark, inside the book');
    const clash = recordOfOld(normalizeOldBook(oldBook('lb_clash00001', 'Clash', [oldEntry('le_eeeeeeeeee', 2, {}), oldEntry('le_ffffffffff', 2, {}), oldEntry('le_gggggggggg', null, {})])));
    assert.deepEqual(Object.keys(clash.entries), ['2', '3', '4'], 'a number given twice is given once');
});

test('where an old book goes: a link for an unchanged copy, a new book otherwise, and never over a book of SillyTavern\'s', async () => {
    const st = { 'Eld Lore': ELD(), 'House rules': { entries: { 0: { uid: 0, content: 'Theirs.' } } } };
    const read = async (name) => st[name] || null;
    const names = Object.keys(st);
    const copy = normalizeOldBook(eldCopy());
    assert.deepEqual(await placeOf(copy, names, read), { did: 'linked', name: 'Eld Lore', why: '' });
    assert.deepEqual(await placeOf({ ...copy, from: 'eld lore' }, names, read), { did: 'linked', name: 'Eld Lore', why: '' }, 'capitals aside, as a file name is');

    const changed = normalizeOldBook(eldCopy({ entries: [oldEntry('le_aaaaaaaaaa', 0, { title: 'The Eld', content: 'Rewritten here.' })] }));
    const c = await placeOf(changed, names, read);
    assert.deepEqual([c.did, c.name, c.why, c.record.entries[0].content], ['written', `Eld Lore (${MOVED_MARK})`, 'changed', 'Rewritten here.'], 'SillyTavern\'s own stays as it is; ours goes beside it');
    assert.deepEqual((await placeOf(changed, [...names, 'eld lore (from dwe)'], async (n) => (n === 'eld lore (from dwe)' ? { entries: { 0: { uid: 0, content: 'Something else.' } } } : read(n)))).name, `Eld Lore (${MOVED_MARK} 2)`, 'and never over a book that already has that name');

    const own = normalizeOldBook(oldBook('lb_own0000001', 'Mara\'s notes', [oldEntry('le_cccccccccc', null, { content: 'Mine.' })]));
    assert.deepEqual([(await placeOf(own, names, read)).did, (await placeOf(own, names, read)).name, (await placeOf(own, names, read)).why], ['written', 'Mara\'s notes', 'own']);
    const sameName = normalizeOldBook(oldBook('lb_own0000002', 'House rules', [oldEntry('le_cccccccccc', null, { content: 'Mine.' })]));
    assert.equal((await placeOf(sameName, names, read)).name, `House rules (${MOVED_MARK})`, 'made here, but a different book of that name is in SillyTavern');
    const colon = normalizeOldBook(oldBook('lb_canon00001', 'Canon: Mara / the debt?', [], { canonOf: 's_abcd123456' }));
    assert.equal((await placeOf(colon, names, read)).name, 'Canon - Mara the debt', 'a name a file can\'t have is made into one that it can');
    const orphan = normalizeOldBook(eldCopy({ imported: { from: 'st', name: 'Deleted since', at: 1 } }));
    assert.deepEqual([(await placeOf(orphan, names, read)).did, (await placeOf(orphan, names, read)).why], ['written', 'gone'], 'its original is gone from SillyTavern: the copy is the book now');
    assert.equal((await placeOf(orphan, names, read)).name, `Eld Lore (${MOVED_MARK})`);

    // A run that was cut short and runs again: the book it already wrote is found, not written twice.
    const written = { ...st, [c.name]: c.record };
    assert.deepEqual(await placeOf(changed, Object.keys(written), async (n) => written[n] || null), { did: 'found', name: c.name, why: 'changed' });
});

/** A home with an old library, SillyTavern's books, a world and a character that link books by the old ids. */
async function home({ st = { 'Eld Lore': ELD() }, state = undefined } = {}) {
    const edited = eldCopy({ id: 'lb_edited0001', name: 'Roxy Book', imported: { from: 'st', name: 'Roxy Book', at: 1 }, entries: [oldEntry('le_hhhhhhhhhh', 0, { title: 'Roxy', content: 'Roxy runs the bar, and now the docks.' })] });
    const mine = oldBook('lb_mine000001', 'House rules', [oldEntry('le_iiiiiiiiii', null, { content: 'No gods.', always: true })], { about: 'My rules' });
    const canon = oldBook('lb_canon00001', 'Canon: Mara', [oldEntry('le_jjjjjjjjjj', null, { title: 'History', content: 'It began.', always: true })], { canonOf: 's_abcd123456' });
    const disk = makeMemoryDisk({
        [OLD_BOOKS_FILE]: JSON.stringify({ v: 1, books: ['lb_eldcopy001', 'lb_edited0001', 'lb_mine000001', 'lb_canon00001', 'lb_nofile0001'].map(id => ({ id })) }),
        'dwe-lorebook-lb_eldcopy001.json': JSON.stringify(eldCopy({ about: 'A note on the copy' })),
        'dwe-lorebook-lb_edited0001.json': JSON.stringify(edited),
        'dwe-lorebook-lb_mine000001.json': JSON.stringify(mine),
        'dwe-lorebook-lb_canon00001.json': JSON.stringify(canon),
    });
    let settings = {};
    const index = { get: () => settings, set: (i) => { settings = { ...settings, ...i }; } };
    // What was saved before the update is saved by stores of its own: the move starts as a page does, with nothing read yet.
    const before = { store: makeStore(disk, index), characters: makeLibraryStore(disk) };
    let w = makeWorld('The Eld', 1, rnd);
    const c = addCampaign(w, 'Bloodwine', 2, rnd);
    const s = addStory(c.world, c.campaign.id, 'Mara', 3, rnd);
    w = setLinked(s.world, [], ['lb_eldcopy001', 'lb_mine000001', 'lb_deleted001'], 4);
    w = setLinked(w, [c.campaign.id], ['lb_edited0001', 'lb_eldcopy001'], 5);
    w = setLinked(w, [c.campaign.id, s.story.id], ['lb_canon00001', 'lb_nofile0001'], 6);
    await before.store.save(w);
    const lib = addCharacter(emptyLibrary(), { name: 'Roxy', kind: 'npc' }, 1, rnd);
    await before.characters.save(updateCharacter(lib.library, lib.character.id, { lorebooks: ['lb_edited0001'] }, 2));
    const store = makeStore(disk, index);
    const characters = makeLibraryStore(disk);
    const source = makeMemoryBooks({ ...st, 'Roxy Book': { entries: { 0: { uid: 0, comment: 'Roxy', content: 'Roxy runs the bar.' } } } });
    const lorebooks = makeLorebookStore(source, { log: quiet });
    let kept = state;
    const prefs = { get: () => kept, set: (v) => { kept = v; } };
    const old = makeOldLorebooks(disk);
    let clock = 1000;
    const move = makeLorebookMove({ old, lorebooks, store, characters, prefs, now: () => ++clock, log: quiet });
    return { disk, store, characters, source, lorebooks, prefs, old, move, world: w, campaign: c.campaign, story: s.story, character: lib.character.id };
}

test('the move: unchanged copies become links, the rest are written to SillyTavern, every link becomes a name, and nothing of SillyTavern\'s is written over', async () => {
    const h = await home();
    const before = { eld: h.source.record('Eld Lore'), roxy: h.source.record('Roxy Book') };
    const files = [...h.disk.files.keys()].filter(n => n.startsWith('dwe-lorebook'));
    assert.deepEqual(h.move.view().running, false);
    await h.move.settled();

    // SillyTavern's own two books are exactly as they were; three new ones stand beside them.
    assert.deepEqual([h.source.record('Eld Lore'), h.source.record('Roxy Book')], [before.eld, before.roxy]);
    assert.deepEqual([...h.source.data.keys()].sort(), ['Canon - Mara', 'Eld Lore', 'House rules', 'Roxy Book', 'Roxy Book (from DWE)']);
    assert.deepEqual(h.source.writes, ['Roxy Book (from DWE)', 'House rules', 'Canon - Mara']);
    assert.equal(h.source.record('Roxy Book (from DWE)').entries[0].content, 'Roxy runs the bar, and now the docks.');
    assert.deepEqual(marksOf(h.source.record('House rules')), { canonOf: '', about: 'My rules' });
    assert.deepEqual(marksOf(h.source.record('Canon - Mara')), { canonOf: 's_abcd123456', about: '' }, 'a story\'s Canon book is a real SillyTavern book, known by its mark');

    // Every link was an id and is a name now. A link to a book that was already gone, or whose file is lost, goes.
    const w = await h.store.load(h.world.id);
    assert.deepEqual([w.lorebooks, w.campaigns[0].lorebooks, w.campaigns[0].stories[0].lorebooks], [['Eld Lore', 'House rules'], ['Roxy Book (from DWE)', 'Eld Lore'], ['Canon - Mara']]);
    assert.deepEqual((await h.characters.load()).characters[0].lorebooks, ['Roxy Book (from DWE)']);

    // The old files are only read: all still there, as the backup.
    assert.deepEqual([...h.disk.files.keys()].filter(n => n.startsWith('dwe-lorebook')), files);

    // What it did, book by book, for the Lorebooks tab.
    const view = h.move.view();
    assert.deepEqual([view.done, view.seen, view.books, view.links, view.dropped, view.unread, view.failed, view.backup, view.running], [true, false, 5, 6, 2, 0, '', true, false]);
    assert.deepEqual(view.report, [
        { old: 'Eld Lore', did: 'linked', name: 'Eld Lore', why: '', note: true },
        { old: 'Roxy Book', did: 'written', name: 'Roxy Book (from DWE)', why: 'changed', note: false },
        { old: 'House rules', did: 'written', name: 'House rules', why: 'own', note: false },
        { old: 'Canon: Mara', did: 'written', name: 'Canon - Mara', why: 'own', note: false },
        { old: '', did: 'unreadable', name: '', why: '', note: false },
    ]);

    // Run again (the next start): it is done, and does nothing.
    h.source.writes.length = 0;
    const again = makeLorebookMove({ old: h.old, lorebooks: h.lorebooks, store: h.store, characters: h.characters, prefs: h.prefs, log: quiet });
    await again.settled();
    assert.deepEqual([h.source.writes, again.view().done, again.view().backup], [[], true, true]);

    // "Got it" puts the report away; removing the backup is its own step, and touches nothing of SillyTavern's.
    let told = 0;
    h.move.onChange(() => { told++; });
    h.move.seen();
    assert.deepEqual([h.move.view().seen, h.move.view().report, told], [true, [], 1]);
    assert.equal(await h.move.removeBackup(), 5);
    assert.deepEqual([[...h.disk.files.keys()].filter(n => n.startsWith('dwe-lorebook')), h.move.view().backup, told], [[], false, 2]);
    assert.equal(h.source.data.size, 5);
});

test('a move that was cut short runs again and finishes, writing nothing twice', async () => {
    const h = await home();
    const write = h.source.write.bind(h.source);
    let fail = true;
    h.source.write = async (name, data) => { if (fail && name === 'House rules') throw new Error('offline'); return write(name, data); };
    await h.move.settled();    // never throws
    let view = h.move.view();
    assert.deepEqual([view.done, view.failed, h.source.writes], [false, 'The lorebooks kept in Dooms World Engine could not all be moved to SillyTavern.', ['Roxy Book (from DWE)']]);
    assert.deepEqual((await h.store.load(h.world.id)).lorebooks, ['lb_eldcopy001', 'lb_mine000001', 'lb_deleted001'], 'no link is touched until every book has its home');
    await h.move.settled();
    assert.equal(h.move.view().done, false, 'asked again without "Try again", nothing more is tried');

    fail = false;
    await h.move.again();
    view = h.move.view();
    assert.deepEqual([view.done, view.failed, h.source.writes], [true, '', ['Roxy Book (from DWE)', 'House rules', 'Canon - Mara']], 'the book the first run wrote is found, not written a second time');
    assert.deepEqual(view.report.map(r => [r.did, r.name]), [['linked', 'Eld Lore'], ['written', 'Roxy Book (from DWE)'], ['written', 'House rules'], ['written', 'Canon - Mara'], ['unreadable', '']]);
    assert.deepEqual((await h.store.load(h.world.id)).lorebooks, ['Eld Lore', 'House rules']);
    await h.move.again();
    assert.equal(h.source.writes.length, 3, 'done: "again" is nothing to do');
});

test('a world that can\'t be read keeps the move open for it, and someone who never had an old library hears nothing', async () => {
    const h = await home();
    const read = h.disk.read.bind(h.disk);
    h.disk.read = async (name) => { if (name.startsWith('dwe-world-')) throw new Error('offline'); return read(name); };
    await h.move.settled();
    assert.deepEqual([h.move.view().done, h.move.view().unread, h.move.view().failed], [false, 1, '']);
    assert.deepEqual((await h.characters.load()).characters[0].lorebooks, ['Roxy Book (from DWE)'], 'what could be read is moved');
    h.disk.read = read;
    await h.move.again();
    assert.deepEqual([h.move.view().done, h.move.view().unread, (await h.store.load(h.world.id)).lorebooks], [true, 0, ['Eld Lore', 'House rules']]);

    const disk = makeMemoryDisk();
    let kept;
    const fresh = makeLorebookMove({ old: makeOldLorebooks(disk), lorebooks: makeLorebookStore(makeMemoryBooks({}), { log: quiet }), store: makeStore(disk, { get: () => ({}), set() {} }), characters: makeLibraryStore(disk), prefs: { get: () => kept, set: (v) => { kept = v; } }, log: quiet });
    await fresh.settled();
    assert.deepEqual([fresh.view().done, fresh.view().seen, fresh.view().books, fresh.view().backup], [true, true, 0, false]);
    assert.deepEqual(normalizeMoveState(null), { done: false, at: 0, seen: false, report: [], books: 0, links: 0, dropped: 0, unread: 0, failed: '' });
    assert.deepEqual(normalizeMoveState({ done: true, report: [{ did: 'nonsense' }, { did: 'linked', old: 'A', name: 'A', why: 'weird', note: 1 }] }).report, [{ old: 'A', did: 'linked', name: 'A', why: '', note: false }]);
});

test('Settings: the old copies are removed only after asking, and only once the move is done', async () => {
    const h = await home();
    const settings = makeSettings({ lorebookMove: h.move });
    let draws = 0;
    const draw = () => { draws++; };
    const settled = () => new Promise(r => setTimeout(r, 5));
    settings.entered(draw);
    await settled();
    let view = settings.view().oldBooks;
    assert.deepEqual([view.done, view.backup, view.books, view.asking, view.removed], [true, true, 5, false, null]);
    const block = oldBooksBlock(view, 2000);
    assert.match(block, /<h2 class="dwe-h2">Old lorebook copies<\/h2>/);
    assert.match(block, /They were moved to SillyTavern[^<]*, and every link now names SillyTavern&#39;s own book\. The old copies \(5 books\) are still kept as a backup\. Nothing reads them any more\./);
    assert.match(block, /data-action="lore-old-remove">Remove the old copies</);

    assert.equal(settings.click('lore-old-remove', draw), true);
    view = settings.view().oldBooks;
    assert.equal(view.asking, true);
    assert.match(oldBooksBlock(view), /Remove the old copies for good\? SillyTavern's lorebooks are not touched\. This can't be undone\.[\s\S]*data-action="lore-old-remove-yes">Remove them<[\s\S]*data-action="lore-old-keep">Keep them</);
    assert.equal(h.disk.files.has(OLD_BOOKS_FILE), true, 'asking removes nothing');
    assert.equal(settings.click('lore-old-keep', draw), true);
    assert.equal(settings.view().oldBooks.asking, false);

    settings.click('lore-old-remove', draw);
    assert.equal(settings.click('lore-old-remove-yes', draw), true);
    await settled();
    view = settings.view().oldBooks;
    assert.deepEqual([view.removed, view.backup, [...h.disk.files.keys()].filter(n => n.startsWith('dwe-lorebook'))], [5, false, []]);
    assert.match(oldBooksBlock(view), /Removed\. The old copies are gone\. Your lorebooks are SillyTavern's own, and none of them was touched\./);
    assert.equal(h.source.data.size, 5, 'SillyTavern\'s books are all still there');
    settings.entered(draw);
    await settled();
    assert.equal(oldBooksBlock(settings.view().oldBooks), '', 'nothing left to say the next time Settings opens');
    assert.ok(draws > 3);

    // Not done yet: the copies stay, and there is no button.
    const waiting = oldBooksBlock({ done: false, backup: true, books: 0, at: 0, asking: false, busy: false, removed: null, failed: false });
    assert.match(waiting, /They have not all been moved to SillyTavern yet, so the old copies stay\./);
    assert.doesNotMatch(waiting, /lore-old-remove/);
    assert.equal(oldBooksBlock({ done: true, backup: false, removed: null }), '', 'someone who never had old copies sees no section');
    assert.equal(oldBooksBlock(null), '');
    assert.equal(makeSettings({}).click('lore-old-remove', draw), false);
});
