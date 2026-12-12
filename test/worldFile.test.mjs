/**
 * A world as one file: what goes with a world, how the file is read, and
 * what bringing it in would do (src/worldFile.js). Writing one and
 * bringing one in, against memory, is in test/worldFileRun.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    FILE_MARK, FILE_VERSION, FILE_EXT, MAX_PICTURE, COPY_MARK,
    idsIn, worldIds, chaptersOf, rekey, castOf, charactersFor, forWorld, picturesOf, booksFor, withoutChapters,
    fileNameFor, lineOf, headOf, textLines, pictureOf, chatOf, inspectFile, sameRecord, reId, mergeStats,
    mergeCharacter, withoutMissingPictures, planImport, freeName, keptMetadata,
} from '../src/worldFile.js';
import { normalizeWorld, locateChapter } from '../src/model.js';
import { normalizeCharacter, findCharacter } from '../src/library.js';
import { normalizeAttributes, normalizeSheet } from '../src/stats.js';
import { makeNameScanner } from '../src/cast.js';
import { home, nightCity, counter, PNG, PNG2 } from './support/worldFileHome.mjs';

const lines = (...records) => records.map(lineOf).join('');
const head = (over = {}) => ({ dwe: FILE_MARK, v: FILE_VERSION, exportedAt: 5, world: { id: 'w_aaaa000001', name: 'Eld' }, with: { chapters: true, pictures: true, characters: 'world' }, ...over });

/** A small world written by hand, so every id in it is known. */
const eld = () => normalizeWorld({
    id: 'w_aaaa000001', name: 'Eld', about: 'Old hills.', lorebooks: ['lb_hills00001', 'lb_gone000001'], createdAt: 1, updatedAt: 2,
    campaigns: [{
        id: 'c_aaaa000001', name: 'Bloodwine', lorebooks: ['lb_wine000001'], createdAt: 1,
        stories: [{
            id: 's_aaaa000001', name: 'The road', lorebooks: [], createdAt: 1,
            chapters: [
                { id: 'ch_aaaa000001', title: 'Dusk', status: 'ended', players: ['char_raeth00001'], chat: 'Dusk - ch_aaaa000001', startedAt: 3, endedAt: 4 },
                { id: 'ch_aaaa000002', title: 'Night', status: 'open', players: ['char_raeth00001', 'char_nobody0001'], chat: 'Night - ch_aaaa000002', startedAt: 5 },
            ],
        }],
    }],
    openings: [{ id: 'op_aaaa000001', title: 'Rain', text: 'It rains.' }],
});
const person = (id, name, more = {}) => normalizeCharacter({ id, name, kind: 'npc', createdAt: 1, updatedAt: 1, ...more });
const libraryOf = (...characters) => ({ v: 1, characters, attributes: [] });
const emptyHere = (over = {}) => ({ worldHere: null, library: libraryOf(), bookList: [], sameBooks: new Map(), onDisk: new Set(), ...over });
const book = (id, name, more = {}) => ({ id, name, about: '', entries: [], createdAt: 1, updatedAt: 1, ...more });

// ─── Ids ───────────────────────────────────────────────────────────────────

test('ids: every id a record names is found, as a value or as a key, and nothing that only looks like one', () => {
    const ids = idsIn({ a: 'char_raeth00001', list: ['lb_hills00001'], scores: { attr_might00001: 12 }, text: 'see w_aaaa000001 there', file: 'dwe-portrait-char_mara000001-1.png', not: ['each_item0001', 'Xc_aaaa000001', 'c_ab'] });
    assert.deepEqual([...ids].sort(), ['attr_might00001', 'char_mara000001', 'char_raeth00001', 'lb_hills00001', 'w_aaaa000001']);
    assert.deepEqual([...idsIn(undefined)], []);
});

test('ids: a world owns its own id and those of its campaigns, stories, chapters and openings, and no one else\'s', () => {
    const w = eld();
    assert.deepEqual([...worldIds(w)].sort(), ['c_aaaa000001', 'ch_aaaa000001', 'ch_aaaa000002', 'op_aaaa000001', 's_aaaa000001', 'w_aaaa000001']);
    assert.deepEqual(chaptersOf(w).map(x => [x.campaign.name, x.story.name, x.chapter.title, x.number]), [['Bloodwine', 'The road', 'Dusk', 1], ['Bloodwine', 'The road', 'Night', 2]]);
});

test('ids: changing ids reaches values and keys alike, and leaves everything else as it was', () => {
    const map = new Map([['c_aaaa000001', 'c_new0000001'], ['attr_might00001', 'attr_power00001']]);
    const before = { campaign: 'c_aaaa000001', other: 'c_zzzz000001', nested: [{ byCampaign: { c_aaaa000001: { n: 1 } } }], scores: { attr_might00001: 14 }, n: 3, yes: true, none: null, text: 'about c_aaaa000001' };
    assert.deepEqual(rekey(before, map), { campaign: 'c_new0000001', other: 'c_zzzz000001', nested: [{ byCampaign: { c_new0000001: { n: 1 } } }], scores: { attr_power00001: 14 }, n: 3, yes: true, none: null, text: 'about c_aaaa000001' });
    assert.equal(rekey(before, new Map()), before, 'nothing to change: the same record back');
    assert.equal(rekey(before, null), before);
});

test('ids: a second copy of a world gets a new id for everything it owns, of the same kind, and keeps what it points at', () => {
    const w = eld();
    const { world, idMap } = reId(w, counter(3));
    assert.deepEqual([...idMap.keys()].sort(), [...worldIds(w)].sort());
    for (const [from, to] of idMap) {
        assert.notEqual(from, to);
        assert.equal(to.slice(0, to.indexOf('_')), from.slice(0, from.indexOf('_')), 'a campaign stays a campaign');
    }
    assert.equal(new Set(idMap.values()).size, idMap.size, 'no two share a new id');
    const again = normalizeWorld(world);
    assert.ok(again, 'still a world');
    for (const id of worldIds(w)) assert.equal(worldIds(again).has(id), false, `${id} is gone from the copy`);
    assert.deepEqual(chaptersOf(again).map(x => x.chapter.players), [['char_raeth00001'], ['char_raeth00001', 'char_nobody0001']], 'who plays is not the world\'s to rename');
    assert.deepEqual(again.lorebooks, w.lorebooks);
    assert.equal(again.campaigns[0].stories[0].chapters[1].title, 'Night');
    assert.deepEqual(w, eld(), 'the world it was made from is untouched');
});

// ─── What goes with a world ────────────────────────────────────────────────

test('who goes with a world: those who play in it, those tied to it by id, those its text names, and nobody else', () => {
    const w = eld();
    const raeth = person('char_raeth00001', 'Raeth');
    const versioned = { ...person('char_vers000001', 'Vessa'), versions: [{ campaign: 'c_aaaa000001', world: 'w_aaaa000001', description: 'In Bloodwine she is a smuggler.' }] };
    const elsewhere = { ...person('char_else000001', 'Orrin'), versions: [{ campaign: 'c_other00001', world: 'w_other00001' }] };
    const named = person('char_named00001', 'Hask');
    const stranger = person('char_strange001', 'Nobody');
    const cast = castOf(w, libraryOf(raeth, versioned, elsewhere, named, stranger), new Set(['char_named00001']));
    assert.deepEqual(cast.map(x => [x.character.name, x.why]), [['Raeth', 'plays'], ['Vessa', 'tied'], ['Orrin', ''], ['Hask', 'named'], ['Nobody', '']]);
    assert.deepEqual(charactersFor(cast, 'world').map(c => c.name), ['Raeth', 'Vessa', 'Hask']);
    assert.deepEqual(charactersFor(cast, 'tied').map(c => c.name), ['Raeth', 'Vessa']);
    assert.deepEqual(charactersFor(cast, 'all').map(c => c.name), ['Raeth', 'Vessa', 'Orrin', 'Hask', 'Nobody']);
    assert.deepEqual(charactersFor(cast).map(c => c.name), ['Raeth', 'Vessa', 'Hask'], 'the world\'s own, unless told otherwise');
});

test('who goes with a world: a character leaves with its versions for this world only', () => {
    const w = eld();
    const c = { ...person('char_vers000001', 'Vessa'), versions: [{ campaign: 'c_aaaa000001', world: 'w_aaaa000001', description: 'here' }, { campaign: 'c_other00001', world: 'w_other00001', description: 'elsewhere' }, 'junk'] };
    assert.deepEqual(forWorld(c, w).versions, [{ campaign: 'c_aaaa000001', world: 'w_aaaa000001', description: 'here' }]);
    assert.equal(c.versions.length, 3, 'the character itself is not changed');
    const plain = { id: 'char_plain00001', name: 'Plain' };    // a record from before characters had versions
    assert.equal(forWorld(plain, w), plain, 'a character without versions goes as it is');
});

test('pictures: only files named for the character itself count, wherever in the record they are written', () => {
    const c = {
        id: 'char_mara000001',
        portrait: 'dwe-portrait-char_mara000001-1.png',
        expressions: { joy: 'dwe-expr-char_mara000001-joy-2.webp', stolen: 'dwe-expr-char_jack000001-joy-2.png' },
        versions: [{ campaign: 'c_aaaa000001', portrait: 'dwe-portrait-char_mara000001-9.JPG', expressions: { joy: 'dwe-expr-char_mara000001-joy-2.webp' } }],
        description: 'dwe-characters.json and dwe-world-w_aaaa000001.json are not pictures; nor is ../dwe-portrait-char_mara000001-1.png',
        notes: ['dwe-portrait-char_mara000001-1.png.exe', 'settings.json'],
    };
    assert.deepEqual(picturesOf(c).sort(), ['dwe-expr-char_mara000001-joy-2.webp', 'dwe-portrait-char_mara000001-1.png', 'dwe-portrait-char_mara000001-9.JPG']);
});

test('lorebooks: the ones the world or its characters point at, in the list\'s order, and only ones on the list', () => {
    const w = eld();
    const c = person('char_raeth00001', 'Raeth', { lorebooks: ['lb_raeth00001'] });
    const list = [{ id: 'lb_raeth00001', name: 'A' }, { id: 'lb_other00001', name: 'B' }, { id: 'lb_wine000001', name: 'C' }, { id: 'lb_hills00001', name: 'D' }];
    assert.deepEqual(booksFor(w, [c], list), ['lb_raeth00001', 'lb_wine000001', 'lb_hills00001']);
    assert.deepEqual(booksFor(w, [], list), ['lb_wine000001', 'lb_hills00001'], 'a character left behind takes its books with it');
});

test('a world without its chapters keeps its campaigns, stories, descriptions and openings', () => {
    const w = eld();
    const bare = withoutChapters(w);
    assert.deepEqual(chaptersOf(bare), []);
    assert.equal(bare.campaigns[0].stories[0].name, 'The road');
    assert.equal(bare.campaigns[0].openings.length, 1, 'an opening kept on the world, as older files have them, is the campaign\'s now');
    assert.equal(bare.openings.length, 0);
    assert.equal(chaptersOf(w).length, 2, 'the world itself is not changed');
});

// ─── Writing ───────────────────────────────────────────────────────────────

test('the file\'s name: the world\'s name and the day, with nothing a computer refuses', () => {
    const day = new Date(2026, 11, 5, 9, 30).getTime();
    assert.equal(fileNameFor({ name: 'Night City' }, day), `Night City 2026-12-05.${FILE_EXT}`);
    assert.equal(fileNameFor({ name: 'A/B\\C: "D" <E> | F? *' }, day), `A B C D E F 2026-12-05.${FILE_EXT}`);
    assert.equal(fileNameFor({ name: '' }, day), `World 2026-12-05.${FILE_EXT}`);
    assert.equal(fileNameFor({ name: '...' }, day), `World 2026-12-05.${FILE_EXT}`);
    assert.equal(fileNameFor({ name: 'x'.repeat(200) }, day).length, 60 + ` 2026-12-05.${FILE_EXT}`.length);
});

test('the first line says what the file is and what it was made with', () => {
    assert.deepEqual(headOf({ id: 'w_aaaa000001', name: 'Eld', about: 'not here' }, { chapters: false, pictures: true, who: 'tied' }, 99), { dwe: FILE_MARK, v: FILE_VERSION, exportedAt: 99, world: { id: 'w_aaaa000001', name: 'Eld' }, with: { chapters: false, pictures: true, characters: 'tied' } });
    assert.equal(headOf({ id: 'w_aaaa000001', name: 'Eld' }, { who: 'everyone' }, 1).with.characters, 'world');
    assert.equal(lineOf({ a: 'two\nlines' }), '{"a":"two\\nlines"}\n', 'one record, one line, whatever it holds');
});

// ─── Reading ───────────────────────────────────────────────────────────────

const collect = async (source) => { const out = []; for await (const l of textLines(source)) out.push(l); return out; };

test('reading lines: the same lines however the text arrives, with blank ones left out', async () => {
    const text = '{"a":1}\n\n{"b":"é漢"}\r\n   \n{"c":3}';
    const want = ['{"a":1}', '{"b":"é漢"}\r', '{"c":3}'];
    assert.deepEqual(await collect(text), want);
    assert.deepEqual(await collect(new Blob([text])), want);
    assert.deepEqual(await collect({ text: async () => text }), want, 'something that only gives its text');
    async function* drip() { for (const ch of text) yield ch; }
    assert.deepEqual(await collect(drip()), want, 'a character at a time');
    const bytes = new TextEncoder().encode(text);
    const pieces = [];
    for (let i = 0; i < bytes.length; i += 3) pieces.push(bytes.slice(i, i + 3));    // cuts é and 漢 in the middle
    const stream = { stream: () => new Blob(pieces).stream() };
    assert.deepEqual(await collect(stream), want);
    assert.deepEqual(await collect(''), []);
});

test('reading lines: how far it has read is told as it goes', async () => {
    const text = lines({ a: 1 }, { b: 2 });
    const seen = [];
    for await (const l of textLines(new Blob([text]), n => seen.push(n))) void l;
    assert.equal(seen[seen.length - 1], text.length);
});

test('a file that is not one of ours is refused with the reason, before anything is read from it', async () => {
    assert.deepEqual(await inspectFile(''), { ok: false, error: 'empty' });
    assert.deepEqual(await inspectFile('   \n\n'), { ok: false, error: 'empty' });
    assert.deepEqual(await inspectFile('PK\u0003\u0004 not text at all'), { ok: false, error: 'not-ours' });
    assert.deepEqual(await inspectFile(lines({ user_name: 'Jack', character_name: 'Narrator' }, { mes: 'a SillyTavern chat' })), { ok: false, error: 'not-ours' });
    assert.deepEqual(await inspectFile(lines(head({ dwe: 'dooms-world-engine/character' }))), { ok: false, error: 'not-ours' });
    assert.deepEqual(await inspectFile(lines(head({ v: 'one' }))), { ok: false, error: 'not-ours' });
    assert.deepEqual(await inspectFile(lines(head({ v: 0 }))), { ok: false, error: 'not-ours' });
    assert.deepEqual(await inspectFile(lines(head({ v: FILE_VERSION + 1 }), { kind: 'world', world: eld() })), { ok: false, error: 'newer' });
    assert.deepEqual(await inspectFile(lines(head())), { ok: false, error: 'no-world' });
    assert.deepEqual(await inspectFile(lines(head(), { kind: 'world', world: { id: 'not an id' } }, { kind: 'end' })), { ok: false, error: 'no-world' });
    assert.deepEqual(await inspectFile('[1,2,3]\n'), { ok: false, error: 'not-ours' });
});

test('reading a file: the small things are kept, the big ones counted, and what can\'t be read is left out and counted', async () => {
    const mara = person('char_mara000001', 'Mara');
    const text = lines(
        head(),
        { kind: 'world', world: eld() },
        { kind: 'world', world: { ...eld(), name: 'A second world' } },          // only the first counts
        { kind: 'stats', attributes: [{ id: 'attr_might00001', name: 'Might' }, { id: 'nope' }] },
        { kind: 'lorebook', book: book('lb_hills00001', 'Hills') },
        { kind: 'lorebook', book: book('lb_hills00001', 'Hills again') },        // the same id twice
        { kind: 'lorebook', book: { name: 'no id' } },
        { kind: 'character', character: mara },
        { kind: 'character', character: { id: 'bad' } },
        { kind: 'chat', chapter: 'ch_aaaa000001', header: { user_name: 'Raeth' }, messages: [{ mes: 'one' }, null, { no: 'mes' }, { mes: 'two' }] },
        { kind: 'chat', chapter: 'not-a-chapter', messages: [] },
        { kind: 'picture', name: 'dwe-portrait-char_mara000001-1.png', of: 'char_mara000001', data: PNG },
        { kind: 'picture', name: 'dwe-portrait-char_mara000001-2.png', of: 'char_jack000001', data: PNG },   // says it is someone else's
        { kind: 'canon-memory', of: 'char_mara000001', facts: [] },             // a kind from a later version
        { kind: 'quests', list: [] },
        'just a string',
        { kind: 'end', counts: {} },
    ) + '{"kind":"character","character":{"id":"char_cut\n';
    const found = await inspectFile(text);
    assert.equal(found.ok, true);
    assert.equal(found.world.name, 'Eld');
    assert.deepEqual(found.head, { v: 1, exportedAt: 5, world: { id: 'w_aaaa000001', name: 'Eld' }, with: { chapters: true, pictures: true, characters: 'world' } });
    assert.deepEqual(found.attributes.map(a => a.name), ['Might']);
    assert.deepEqual(found.books.map(b => b.name), ['Hills']);
    assert.deepEqual(found.characters.map(c => c.name), ['Mara']);
    assert.deepEqual([...found.chats], [['ch_aaaa000001', { messages: 2 }]]);
    assert.deepEqual([...found.pictures], [['dwe-portrait-char_mara000001-1.png', { of: 'char_mara000001', size: Math.floor(PNG.length * 3 / 4) }]]);
    assert.equal(found.unknown, 2, 'kinds this version does not know');
    assert.equal(found.damaged, 8, 'the second world, the repeated and the id-less book, the bad character, the bad chat, the mislabelled picture, the bare string and the cut line');
    assert.equal(found.complete, true);
});

test('reading a file: one that was cut short is still read, and says so', async () => {
    const whole = lines(head(), { kind: 'world', world: eld() }, { kind: 'character', character: person('char_mara000001', 'Mara') }, { kind: 'end' });
    const cut = whole.slice(0, whole.indexOf('{"kind":"character"') + 30);
    const found = await inspectFile(new Blob([cut]));
    assert.equal(found.ok, true);
    assert.equal(found.complete, false);
    assert.equal(found.world.name, 'Eld');
    assert.equal(found.characters.length, 0);
    assert.equal(found.damaged, 1);
});

test('reading a file: a head with odd or missing parts is read as the usual choices', async () => {
    const found = await inspectFile(lines({ dwe: FILE_MARK, v: 1, exportedAt: 'yesterday', world: 'Eld', with: { characters: 'everyone', pictures: false } }, { kind: 'world', world: eld() }));
    assert.deepEqual(found.head, { v: 1, exportedAt: 0, world: { id: '', name: '' }, with: { chapters: true, pictures: false, characters: 'world' } });
    assert.equal(found.complete, false);
});

test('a picture line is trusted only when it is a picture of the character it names, in base64 of a fair size', () => {
    const good = { name: 'dwe-expr-char_mara000001-joy-2.webp', of: 'char_mara000001', data: PNG };
    assert.deepEqual(pictureOf({ kind: 'picture', ...good }), good);
    const bad = (over, why) => assert.equal(pictureOf({ ...good, ...over }), null, why);
    bad({ of: 'char_jack000001' }, 'another character');
    bad({ name: 'dwe-characters.json' }, 'the library\'s own file');
    bad({ name: 'dwe-world-w_aaaa000001.json' }, 'a world\'s file');
    bad({ name: '../dwe-portrait-char_mara000001-1.png' }, 'a path');
    bad({ name: 'dwe-portrait-char_mara000001-1.png/../../x' }, 'a path after it');
    bad({ name: 'dwe-portrait-char_mara000001-1.svg' }, 'not a kind of picture we keep');
    bad({ name: 'dwe-portrait-char_mara000001-1.png.html' }, 'a second ending');
    bad({ data: '' }, 'nothing in it');
    bad({ data: 'not base64!!' }, 'not base64');
    bad({ data: 'QUJD\nQUJD' }, 'a line break in it');
    bad({ data: 'QUJ' }, 'not a whole number of groups');
    bad({ data: 123 }, 'not text');
    bad({ name: 5 }, 'no name');
    assert.equal(pictureOf({ ...good, data: 'A'.repeat(MAX_PICTURE + 4) }), null, 'too big');
    assert.equal(pictureOf(null), null);
    assert.equal(pictureOf('dwe-portrait-char_mara000001-1.png'), null);
});

test('a chat line is trusted only for a chapter, and only its real messages are kept', () => {
    assert.deepEqual(chatOf({ chapter: 'ch_aaaa000001', header: { user_name: 'J' }, messages: [{ mes: 'a', extra: { x: 1 } }, 'text', null, { mes: 5 }, { name: 'x' }] }), { chapter: 'ch_aaaa000001', header: { user_name: 'J' }, messages: [{ mes: 'a', extra: { x: 1 } }] });
    assert.deepEqual(chatOf({ chapter: 'ch_aaaa000001', header: 'nope', messages: [] }), { chapter: 'ch_aaaa000001', header: null, messages: [] });
    assert.equal(chatOf({ chapter: 'w_aaaa000001', messages: [] }), null);
    assert.equal(chatOf({ chapter: 'ch_aaaa000001' }), null);
    assert.equal(chatOf(null), null);
});

// ─── Putting things together ───────────────────────────────────────────────

test('two records are the same whenever each was saved, and different for anything else', () => {
    const a = person('char_mara000001', 'Mara', { description: 'A fixer.' });
    assert.equal(sameRecord(a, { ...a, updatedAt: 999 }), true);
    assert.equal(sameRecord(a, { ...a, description: 'A fixer!' }), false);
});

test('the stat list: what the incoming sheets use is matched by id, then by name, and added only while there is room', () => {
    const mine = normalizeAttributes([
        { id: 'attr_might00001', name: 'Might', skills: [{ id: 'sk_climb000001', name: 'Climb' }] },
        { id: 'attr_wits000001', name: 'Wits', skills: [] },
    ]);
    const theirs = normalizeAttributes([
        { id: 'attr_might00001', name: 'Strength', skills: [{ id: 'sk_climb000001', name: 'Climbing' }, { id: 'sk_lift0000001', name: 'Lift' }, { id: 'sk_unused00001', name: 'Unused' }] },
        { id: 'attr_brain00001', name: 'wits', skills: [{ id: 'sk_spot0000001', name: 'Spot' }] },
        { id: 'attr_charm00001', name: 'Charm', skills: [{ id: 'sk_flirt000001', name: 'Flirt' }] },
        { id: 'attr_unused0001', name: 'Luck', skills: [] },
    ]);
    const sheet = normalizeSheet({ scores: { attr_might00001: 14, attr_brain00001: 12, attr_charm00001: 16 }, skills: ['sk_climb000001', 'sk_lift0000001', 'sk_spot0000001'], saves: [] });
    const r = mergeStats(mine, theirs, [sheet]);
    assert.deepEqual(r.attributes.map(a => [a.id, a.name, a.skills.map(s => s.name)]), [
        ['attr_might00001', 'Might', ['Climb', 'Lift']],      // mine keeps its name; the skill the sheet uses is added, the unused one is not
        ['attr_wits000001', 'Wits', ['Spot']],               // theirs under the same name stands for mine
        ['attr_charm00001', 'Charm', ['Flirt']],             // new, and used: added whole
    ]);
    assert.deepEqual([...r.map], [['attr_brain00001', 'attr_wits000001']]);
    assert.equal(r.added, 3, 'Lift, Spot and Charm');
    assert.deepEqual(mergeStats(mine, theirs, []), { attributes: mine, map: new Map(), added: 0 }, 'nobody coming in: the list stays');

    const full = normalizeAttributes(Array.from({ length: 20 }, (_, i) => ({ id: `attr_full${String(i).padStart(6, '0')}`, name: `Stat ${i}` })));
    const noRoom = mergeStats(full, theirs, [sheet]);
    assert.equal(noRoom.attributes.length, 20);
    assert.equal(noRoom.added, 0);
});

test('a character from a file and the one here: mine stays unless the file\'s was asked for, and versions for other campaigns are never lost', () => {
    const mine = { ...person('char_mara000001', 'Mara', { description: 'mine' }), versions: [{ campaign: 'c_aaaa000001', world: 'w_aaaa000001', description: 'my Bloodwine' }, { campaign: 'c_other00001', world: 'w_other00001', description: 'elsewhere' }] };
    const theirs = { ...person('char_mara000001', 'Mara', { description: 'theirs' }), versions: [{ campaign: 'c_aaaa000001', world: 'w_aaaa000001', description: 'their Bloodwine' }, { campaign: 'c_aaaa000002', world: 'w_aaaa000001', description: 'their second campaign' }] };
    const campaigns = (c) => c.versions.map(v => `${v.campaign}:${v.description}`);

    assert.deepEqual(mergeCharacter(null, theirs), theirs, 'new here: the file\'s, as it is');

    const kept = mergeCharacter(mine, theirs, 'mine');
    assert.equal(kept.description, 'mine');
    assert.deepEqual(campaigns(kept), ['c_aaaa000001:my Bloodwine', 'c_other00001:elsewhere', 'c_aaaa000002:their second campaign'], 'only the version I had none of is added');

    const taken = mergeCharacter(mine, theirs, 'theirs');
    assert.equal(taken.description, 'theirs');
    assert.deepEqual(campaigns(taken), ['c_other00001:elsewhere', 'c_aaaa000001:their Bloodwine', 'c_aaaa000002:their second campaign'], 'my version for another world stays');

    const same = { ...theirs, versions: [theirs.versions[0]] };
    assert.equal(mergeCharacter(mine, same, 'mine'), mine, 'nothing to add: mine itself, untouched');

    const idMap = new Map([['c_aaaa000001', 'c_copy000001'], ['c_aaaa000002', 'c_copy000002'], ['w_aaaa000001', 'w_copy000001']]);
    const beside = mergeCharacter(mine, theirs, 'mine', idMap);
    assert.deepEqual(campaigns(beside), ['c_aaaa000001:my Bloodwine', 'c_other00001:elsewhere', 'c_copy000001:their Bloodwine', 'c_copy000002:their second campaign'], 'a copy\'s versions are for the copy\'s campaigns');
    assert.deepEqual(beside.versions.slice(2).map(v => v.world), ['w_copy000001', 'w_copy000001']);

    // records from before characters had versions
    const plainMine = { id: 'char_mara000001', name: 'Mara', description: 'mine' };
    const plainTheirs = { id: 'char_mara000001', name: 'Mara', description: 'theirs' };
    assert.equal(mergeCharacter(plainMine, plainTheirs, 'mine'), plainMine);
    assert.deepEqual(mergeCharacter(plainMine, plainTheirs, 'theirs'), plainTheirs, 'characters without versions gain no empty list');
    assert.deepEqual(mergeCharacter(null, plainTheirs), plainTheirs);
    assert.deepEqual(mergeCharacter(plainMine, theirs, 'mine').versions.length, 2, 'mine had none: it gains the file\'s');
});

test('a picture that can\'t be had is never named: mine stays in its place, or the place is left empty', () => {
    const record = {
        portrait: 'dwe-portrait-char_mara000001-2.png',
        expressions: { joy: 'dwe-expr-char_mara000001-joy-2.png', anger: 'dwe-expr-char_mara000001-anger-2.png', fear: 'dwe-expr-char_mara000001-fear-2.png' },
        versions: [{ campaign: 'c_aaaa000001', portrait: 'dwe-portrait-char_mara000001-7.png' }, { campaign: 'c_aaaa000002', portrait: 'dwe-portrait-char_mara000001-8.png' }],
    };
    const mine = { portrait: 'dwe-portrait-char_mara000001-1.png', expressions: { anger: 'dwe-expr-char_mara000001-anger-1.png' }, versions: [{ campaign: 'c_aaaa000001', portrait: 'dwe-portrait-char_mara000001-6.png' }] };
    const have = new Set(['dwe-expr-char_mara000001-joy-2.png']);
    assert.deepEqual(withoutMissingPictures(record, mine, n => have.has(n)), {
        portrait: 'dwe-portrait-char_mara000001-1.png',
        expressions: { joy: 'dwe-expr-char_mara000001-joy-2.png', anger: 'dwe-expr-char_mara000001-anger-1.png' },
        versions: [{ campaign: 'c_aaaa000001', portrait: 'dwe-portrait-char_mara000001-6.png' }, { campaign: 'c_aaaa000002', portrait: '' }],
    });
    assert.deepEqual(withoutMissingPictures(record, null, () => false), { portrait: '', expressions: {}, versions: [{ campaign: 'c_aaaa000001', portrait: '' }, { campaign: 'c_aaaa000002', portrait: '' }] });
    assert.deepEqual(withoutMissingPictures(record, mine, () => true), record, 'everything can be had: as it was');
});

// ─── What bringing a file in would do ──────────────────────────────────────

/** What a file of Eld holds, as inspectFile would give it. */
function foundEld({ characters = [], books = [], attributes = [], chats = ['ch_aaaa000001', 'ch_aaaa000002'], pictures = [] } = {}) {
    return {
        ok: true, head: head(), world: eld(), attributes: normalizeAttributes(attributes), books, characters,
        chats: new Map(chats.map(id => [id, { messages: 2 }])),
        pictures: new Map(pictures.map(([name, of]) => [name, { of, size: 10 }])),
        unknown: 0, damaged: 0, complete: true,
    };
}

test('plan: a world that is not here is added as it is, with nothing pointing at what is neither in the file nor here', () => {
    const raeth = person('char_raeth00001', 'Raeth', { lorebooks: ['lb_hills00001', 'lb_missing0001'] });
    const found = foundEld({ characters: [raeth], books: [book('lb_hills00001', 'Hills')] });
    const plan = planImport(found, emptyHere({ bookList: [{ id: 'lb_wine000001', name: 'Wine' }] }), {}, { now: 777 });
    assert.equal(plan.mode, 'add');
    assert.equal(plan.idMap.size, 0);
    assert.equal(plan.world.id, 'w_aaaa000001');
    assert.equal(plan.world.name, 'Eld');
    assert.equal(plan.world.updatedAt, 777);
    assert.deepEqual(plan.world.lorebooks, ['lb_hills00001'], 'lb_gone000001 is nowhere, so the link goes');
    assert.deepEqual(plan.world.campaigns[0].lorebooks, ['lb_wine000001'], 'a book that is here already stays linked');
    const chapters = chaptersOf(plan.world).map(x => x.chapter);
    assert.deepEqual(chapters.map(c => c.chat), ['', ''], 'no chapter names a chat until its chat is written');
    assert.deepEqual(chapters.map(c => c.players), [['char_raeth00001'], ['char_raeth00001']], 'a player nobody has is taken off');
    assert.deepEqual(chapters.map(c => c.status), ['ended', 'open']);
    assert.deepEqual(plan.characters.added.map(c => c.name), ['Raeth']);
    assert.deepEqual(plan.characters.added[0].lorebooks, ['lb_hills00001']);
    assert.deepEqual(plan.library.characters.map(c => c.name), ['Raeth']);
    assert.deepEqual(plan.books.write.map(b => b.name), ['Hills']);
    assert.deepEqual([plan.books.added, plan.books.same, plan.books.differ.length], [1, 0, 0]);
    assert.deepEqual([...plan.chats], [['ch_aaaa000001', 'ch_aaaa000001'], ['ch_aaaa000002', 'ch_aaaa000002']]);
    assert.deepEqual(found.world, eld(), 'the plan changes nothing it was given');
});

test('plan: a world that is here comes in beside it under new ids, unless replacing was chosen', () => {
    const found = foundEld();
    const here = emptyHere({ worldHere: { id: 'w_aaaa000001', name: 'Eld (mine)' } });
    const copy = planImport(found, here, {}, { now: 5, random: counter(11) });
    assert.equal(copy.mode, 'copy');
    assert.equal(copy.world.name, `Eld${COPY_MARK}`);
    assert.equal(copy.idMap.size, 6);
    for (const id of worldIds(eld())) assert.equal(worldIds(copy.world).has(id), false, `${id} is not reused`);
    assert.deepEqual([...copy.chats.keys()], ['ch_aaaa000001', 'ch_aaaa000002'], 'the file\'s chapters…');
    for (const [from, to] of copy.chats) {
        assert.equal(to, copy.idMap.get(from), '…each for its new chapter');
        assert.ok(locateChapter(copy.world, to));
    }
    assert.equal(planImport(found, here, { world: 'something else' }, { random: counter(1) }).mode, 'copy', 'anything but the word "replace" is a copy');

    const replace = planImport(found, here, { world: 'replace' }, { now: 5 });
    assert.equal(replace.mode, 'replace');
    assert.equal(replace.world.id, 'w_aaaa000001');
    assert.equal(replace.world.name, 'Eld');
    assert.equal(replace.idMap.size, 0);

    const long = { ...found, world: { ...eld(), name: 'N'.repeat(80) } };
    const named = planImport(long, here, {}, { random: counter(2) });
    assert.equal(named.world.name.length, 80);
    assert.ok(named.world.name.endsWith(COPY_MARK));
});

test('plan: a character that is here stays mine; one that differs is only replaced when the file\'s was chosen', () => {
    const mineSame = person('char_same000001', 'Same', { description: 'equal' });
    const mineDiff = person('char_diff000001', 'Differs', { description: 'mine', portrait: 'dwe-portrait-char_diff000001-1.png', expressions: { joy: 'dwe-expr-char_diff000001-joy-1.png' } });
    const stranger = person('char_stay000001', 'Not in the file', { description: 'stays' });
    const theirsDiff = person('char_diff000001', 'Differs', { description: 'theirs', portrait: 'dwe-portrait-char_diff000001-2.png', expressions: { joy: 'dwe-expr-char_diff000001-joy-1.png', fear: 'dwe-expr-char_diff000001-fear-2.png' } });
    const fresh = person('char_new0000001', 'New', { portrait: 'dwe-portrait-char_new0000001-1.png', expressions: { joy: 'dwe-expr-char_new0000001-joy-1.png' } });
    const found = foundEld({
        characters: [{ ...mineSame, updatedAt: 500 }, theirsDiff, fresh],
        pictures: [['dwe-portrait-char_diff000001-2.png', 'char_diff000001'], ['dwe-expr-char_diff000001-fear-2.png', 'char_diff000001'], ['dwe-portrait-char_new0000001-1.png', 'char_new0000001']],
    });
    const here = emptyHere({ library: libraryOf(mineSame, mineDiff, stranger), onDisk: new Set(['dwe-expr-char_diff000001-joy-1.png']) });

    const keep = planImport(found, here, {});
    assert.equal(keep.characters.take, 'mine');
    assert.equal(keep.characters.same, 1);
    assert.deepEqual(keep.characters.differ, [{ id: 'char_diff000001', name: 'Differs' }]);
    assert.deepEqual(keep.characters.added.map(c => c.id), ['char_new0000001']);
    assert.deepEqual(keep.characters.changed, [], 'mine is left exactly as it is');
    assert.equal(findCharacter(keep.library, 'char_diff000001'), mineDiff);
    assert.equal(findCharacter(keep.library, 'char_same000001'), mineSame);
    assert.equal(findCharacter(keep.library, 'char_stay000001'), stranger);
    assert.deepEqual(keep.library.characters.map(c => c.id), ['char_same000001', 'char_diff000001', 'char_stay000001', 'char_new0000001'], 'the new one goes at the end');
    assert.deepEqual([...keep.pictures.write], ['dwe-portrait-char_new0000001-1.png'], 'only the new character\'s picture is written');
    assert.deepEqual(keep.pictures.remove, []);
    assert.equal(keep.pictures.missing, 1, 'the new character\'s mood picture is not in the file');
    assert.deepEqual(keep.characters.added[0].expressions, {}, 'and so is not named');

    const take = planImport(found, here, { characters: 'theirs' });
    assert.equal(take.characters.take, 'theirs');
    assert.deepEqual(take.characters.changed.map(c => [c.id, c.description]), [['char_diff000001', 'theirs']]);
    assert.equal(take.characters.gained, 0);
    assert.deepEqual([...take.pictures.write].sort(), ['dwe-expr-char_diff000001-fear-2.png', 'dwe-portrait-char_diff000001-2.png', 'dwe-portrait-char_new0000001-1.png']);
    assert.deepEqual(take.pictures.remove, ['dwe-portrait-char_diff000001-1.png'], 'the picture only my old one used; the mood picture both name stays');
    assert.equal(findCharacter(take.library, 'char_same000001'), mineSame, 'the same one is never rewritten');
    assert.equal(findCharacter(take.library, 'char_stay000001'), stranger);
});

test('plan: a file that changes no character leaves the library alone', () => {
    const mine = person('char_same000001', 'Same');
    const plan = planImport(foundEld({ characters: [mine] }), emptyHere({ library: libraryOf(mine) }), { characters: 'theirs' });
    assert.equal(plan.library, null);
    assert.deepEqual([plan.characters.same, plan.characters.added.length, plan.characters.changed.length], [1, 0, 0]);
    assert.deepEqual([...plan.pictures.write], []);
});

test('plan: a picture named by a character in the file but belonging to another is never written', () => {
    const thief = person('char_new0000001', 'New', { portrait: 'dwe-portrait-char_new0000001-1.png' });
    const found = foundEld({ characters: [thief], pictures: [['dwe-portrait-char_new0000001-1.png', 'char_other00001']] });
    const plan = planImport(found, emptyHere(), {});
    assert.deepEqual([...plan.pictures.write], []);
    assert.equal(plan.characters.added[0].portrait, '');
    assert.equal(plan.pictures.missing, 1);
});

test('plan: a lorebook that is here is left alone unless it differs and the file\'s was chosen', () => {
    const same = book('lb_same000001', 'Same');
    const mineDiff = book('lb_diff000001', 'Differs', { about: 'mine' });
    const theirsDiff = book('lb_diff000001', 'Differs', { about: 'theirs' });
    const fresh = book('lb_new0000001', 'New');
    const unread = book('lb_unread00001', 'Unreadable here');
    const found = foundEld({ books: [{ ...same, updatedAt: 99 }, theirsDiff, fresh, unread] });
    const here = emptyHere({
        bookList: [{ id: 'lb_same000001', name: 'Same' }, { id: 'lb_diff000001', name: 'Differs' }, { id: 'lb_unread00001', name: 'Unreadable here' }],
        sameBooks: new Map([['lb_same000001', same], ['lb_diff000001', mineDiff], ['lb_unread00001', null]]),
    });
    const keep = planImport(found, here, {});
    assert.deepEqual(keep.books.write.map(b => b.id), ['lb_new0000001']);
    assert.deepEqual([keep.books.added, keep.books.same], [1, 1]);
    assert.deepEqual(keep.books.differ.map(b => b.id), ['lb_diff000001', 'lb_unread00001'], 'a book of mine that can\'t be read counts as different, never as the same');
    const take = planImport(found, here, { lorebooks: 'theirs' });
    assert.deepEqual(take.books.write.map(b => b.id), ['lb_diff000001', 'lb_new0000001', 'lb_unread00001']);
    assert.equal(take.books.take, 'theirs');
});

test('plan: an incoming character\'s sheet is moved onto the stat list that is here, and one kept as mine brings no stats', () => {
    const attributes = [{ id: 'attr_brawn00001', name: 'might', skills: [{ id: 'sk_haul0000001', name: 'Haul' }] }, { id: 'attr_charm00001', name: 'Charm', skills: [] }];
    const fresh = person('char_new0000001', 'New', { stats: { scores: { attr_brawn00001: 15, attr_charm00001: 13 }, skills: ['sk_haul0000001'], saves: ['attr_brawn00001'] } });
    const mineDiff = person('char_diff000001', 'Differs', { description: 'mine' });
    const theirsDiff = person('char_diff000001', 'Differs', { description: 'theirs', stats: { scores: { attr_luck000001: 18 }, skills: [], saves: [] } });
    const found = foundEld({ characters: [fresh, theirsDiff], attributes: [...attributes, { id: 'attr_luck000001', name: 'Luck', skills: [] }] });
    const library = { v: 1, characters: [mineDiff], attributes: normalizeAttributes([{ id: 'attr_might00001', name: 'Might', skills: [] }]) };
    const plan = planImport(found, emptyHere({ library }), {});
    assert.deepEqual(plan.library.attributes.map(a => [a.id, a.name, a.skills.map(s => s.name)]), [['attr_might00001', 'Might', ['Haul']], ['attr_charm00001', 'Charm', []]], 'Luck is only on the sheet of the one I kept as mine');
    assert.equal(plan.stats.added, 2);
    assert.deepEqual(plan.characters.added[0].stats, { scores: { attr_charm00001: 13, attr_might00001: 15 }, skills: ['sk_haul0000001'], saves: ['attr_might00001'] });
});

/** Characters keep `versions` once the per-campaign versions work is in; until then the merge is checked on its own above. */
const hasVersions = Array.isArray(normalizeCharacter({ id: 'char_probe00001', versions: [] }).versions);

test('plan: a version the file has for a campaign mine has none for is added, whatever was chosen, and counts as nothing replaced', { skip: !hasVersions && 'characters have no versions yet' }, () => {
    const mine = normalizeCharacter({ ...person('char_mara000001', 'Mara', { description: 'same' }), versions: [] });
    const theirs = normalizeCharacter({ ...person('char_mara000001', 'Mara', { description: 'same' }), versions: [{ campaign: 'c_aaaa000001', world: 'w_aaaa000001', description: 'In Bloodwine.' }] });
    const plan = planImport(foundEld({ characters: [theirs] }), emptyHere({ library: libraryOf(mine) }), {});
    assert.equal(plan.characters.gained, 1);
    assert.equal(plan.characters.changed.length, 1);
    assert.equal(plan.characters.changed[0].versions.length, 1);
});

// ─── Small things ──────────────────────────────────────────────────────────

test('who a text names, for the export: a name counts only with its first letter as the Workshop writes it', () => {
    const library = libraryOf(person('char_hope000001', 'Hope', { aliases: ['the Fixer'] }), person('char_will000001', 'Will'));
    const scan = makeNameScanner(library, { sameCase: true });
    assert.deepEqual([...scan('I hope so. Hope nods; the Fixer will not.')], ['char_hope000001']);
    assert.deepEqual([...scan('Will she? she will. The Fixer shrugs.')], ['char_will000001'], 'an alias written another way does not count either');
    assert.deepEqual([...makeNameScanner(library)('i hope so')], ['char_hope000001'], 'without it, any letter case counts');
});

test('a chat\'s name: the one wanted when it is free, or the next number, whatever the capitals', () => {
    assert.equal(freeName('Dusk - ch_aaaa000001', new Set()), 'Dusk - ch_aaaa000001');
    assert.equal(freeName('Dusk - ch_aaaa000001', new Set(['dusk - ch_aaaa000001'])), 'Dusk - ch_aaaa000001 (2)');
    assert.equal(freeName('Dusk', new Set(['dusk', 'dusk (2)', 'dusk (3)'])), 'Dusk (4)');
});

test('only a chat\'s author\'s note comes along from its header', () => {
    const header = { user_name: 'J', chat_metadata: { note_prompt: 'Keep it noir.', note_interval: 2, note_position: 1, note_depth: 4, note_role: 0, dwe: { worldId: 'w_x' }, tainted: true, variables: { a: 1 }, objective: { x: 1 }, timedWorldInfo: {}, note_extra: 'no', quick_reply: 'no' } };
    assert.deepEqual(keptMetadata(header), { note_prompt: 'Keep it noir.', note_interval: 2, note_position: 1, note_depth: 4, note_role: 0 });
    assert.deepEqual(keptMetadata({ chat_metadata: { note_prompt: { evil: 1 }, note_depth: [4] } }), {}, 'only text and numbers');
    assert.deepEqual(keptMetadata(null), {});
    assert.deepEqual(keptMetadata({ chat_metadata: 'x' }), {});
});

test('a real world from a home in memory: who goes with it, as the export finds them', async () => {
    const h = home();
    const t = await nightCity(h);
    const library = await h.characters.load();
    const cast = castOf(t.world, library, new Set([t.mara]));
    assert.deepEqual(cast.map(x => [x.character.name, x.why]), [['Jack', 'plays'], ['Mara', 'named'], ['Rook', '']]);
    assert.deepEqual(picturesOf(findCharacter(library, t.mara)).sort(), [t.smile, t.portrait].sort());
    assert.deepEqual(booksFor(t.world, charactersFor(cast), await h.lorebooks.list()).sort(), [t.cityBook, t.maraBook].sort());
    assert.equal(PNG2 !== PNG, true);
});
