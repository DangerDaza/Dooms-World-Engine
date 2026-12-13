/**
 * Writing a world's file and bringing one in, against a home in memory
 * (src/worldFileExport.js, src/worldFileImport.js). The rule every test
 * here leans on: bringing a file in adds, and changes nothing that is
 * already there unless the plan was told to. What the file is and how an
 * import is planned is in test/worldFile.test.mjs; the same in a real
 * SillyTavern is in test/worldFile.realSillyTavern.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { lookAtWorld, contentsFor, buildFile, normalizeOptions, DEFAULT_OPTIONS } from '../src/worldFileExport.js';
import { lookHere, runImport } from '../src/worldFileImport.js';
import { inspectFile, planImport, lineOf, FILE_MARK, COPY_MARK, chaptersOf } from '../src/worldFile.js';
import { fileNameOf } from '../src/store.js';
import { LIBRARY_FILE, findCharacter, updateCharacter, normalizeCharacter } from '../src/library.js';
import { updateBook } from '../src/lorebooks.js';
import { setCampaign, locateChapter } from '../src/model.js';
import { refOfMetadata } from '../src/chapters.js';
import { home, nightCity, snapshot, changes, counter, PNG, PNG2 } from './support/worldFileHome.mjs';

const quiet = { warn() {}, error() {}, log() {} };

/** Night City in a new home, and its file. */
async function exported(options = {}) {
    const a = home();
    const t = await nightCity(a);
    const look = await lookAtWorld(t.world.id, a, { log: quiet });
    const file = await buildFile(look, options, a, { now: 1000, log: quiet });
    return { a, t, look, file, text: await file.blob.text() };
}

/** Reads a file and plans bringing it into a home. */
async function planned(source, h, choices = {}, random = counter(99)) {
    const found = await inspectFile(source);
    assert.equal(found.ok, true);
    const here = await lookHere(found, h);
    return { found, here, plan: planImport(found, here, choices, { now: 2000, random }) };
}

async function bringIn(source, h, choices = {}, random = counter(99)) {
    const p = await planned(source, h, choices, random);
    const result = await runImport(source, p.plan, h, { log: quiet, now: () => 3000 });
    return { ...p, result };
}

const records = (text) => text.split('\n').filter(Boolean).map(l => JSON.parse(l));
const withoutTimes = (world) => JSON.parse(JSON.stringify(world, (k, v) => (k === 'updatedAt' || k === 'chat' ? undefined : v)));

// ─── Export ────────────────────────────────────────────────────────────────

test('export: looking through a world finds its chats and who is in it, and changes nothing', async () => {
    const a = home();
    const t = await nightCity(a);
    const before = snapshot(a);
    const seen = [];
    const look = await lookAtWorld(t.world.id, a, { log: quiet, onProgress: p => seen.push(`${p.done}/${p.total} ${p.name}`) });
    assert.deepEqual(look.cast.map(x => [x.character.name, x.why]), [['Jack', 'plays'], ['Mara', 'named'], ['Rook', '']]);
    assert.equal(look.chats.size, 2);
    assert.equal(look.messages, 3);
    assert.deepEqual(look.unread, []);
    assert.deepEqual(seen, ['0/2 The drop', '1/2 What is owed', '2/2 ']);

    const c = contentsFor(look, DEFAULT_OPTIONS);
    assert.deepEqual(c.counts, { campaigns: 1, stories: 2, openings: 1, chapters: 2, chats: 2, messages: 3, characters: 2, pictures: 2, lorebooks: 2 });
    assert.deepEqual(c.who, { plays: 1, tied: 0, named: 1, all: 3 });
    assert.deepEqual(contentsFor(look, { who: 'tied' }).counts, { campaigns: 1, stories: 2, openings: 1, chapters: 2, chats: 2, messages: 3, characters: 1, pictures: 0, lorebooks: 1 }, 'without Mara: her pictures and her lorebook stay home too');
    assert.equal(contentsFor(look, { who: 'all' }).counts.characters, 3);
    assert.deepEqual(contentsFor(look, { chapters: false, pictures: false }).counts, { campaigns: 1, stories: 2, openings: 1, chapters: 0, chats: 0, messages: 0, characters: 2, pictures: 0, lorebooks: 2 });
    assert.deepEqual(normalizeOptions({ who: 'everybody', chapters: 0 }), { chapters: true, pictures: true, who: 'world' });
    assert.deepEqual(normalizeOptions(null), DEFAULT_OPTIONS);

    await buildFile(look, {}, a, { log: quiet });
    assert.deepEqual(changes(before, snapshot(a)), { added: [], changed: [], gone: [] }, 'making a file only reads');
    await assert.rejects(lookAtWorld('w_nothere0001', a, { log: quiet }), /could not be read/);
});

test('export: the file is one record a line, in the order it is read back in, ending with what it holds', async () => {
    const { t, file, text, a } = await exported();
    assert.match(file.name, /^Night City \d{4}-\d\d-\d\d\.dweworld$/);
    assert.equal(text.endsWith('\n'), true);
    const lines = records(text);
    assert.deepEqual(lines.map(l => l.kind || 'head'), ['head', 'world', 'stats', 'lorebook', 'lorebook', 'character', 'character', 'chat', 'chat', 'picture', 'picture', 'end']);
    assert.deepEqual(lines[0], { dwe: FILE_MARK, v: 2, exportedAt: 1000, world: { id: t.world.id, name: 'Night City' }, with: { chapters: true, pictures: true, characters: 'world' } });
    assert.deepEqual(lines[1].world, t.world, 'the world as its own file holds it');
    assert.deepEqual(lines[2].attributes.map(x => x.name), ['Might', 'Wits']);
    assert.deepEqual(lines.filter(l => l.kind === 'lorebook').map(l => l.name).sort(), ['Mara\'s past', 'The city']);
    for (const l of lines.filter(x => x.kind === 'lorebook')) assert.deepEqual(l.data, a.books.record(l.name), 'a lorebook goes as SillyTavern\'s own record of it, read when the file is made');
    const library = await a.characters.load();
    assert.deepEqual(lines.filter(l => l.kind === 'character').map(l => l.character), [findCharacter(library, t.jack), findCharacter(library, t.mara)], 'characters whole, as the library holds them');
    const chat = lines.find(l => l.kind === 'chat' && l.chapter === t.drop);
    assert.equal(chat.messages.length, 2);
    assert.deepEqual(chat.messages[0].swipes, ['Mara waits under the awning.', 'Nobody is there.'], 'a message goes whole, swipes and all');
    assert.equal(chat.header.chat_metadata.note_prompt, 'Keep it noir.');
    assert.deepEqual(lines.filter(l => l.kind === 'picture').map(l => [l.name, l.of, l.data]).sort(), [[t.smile, t.mara, PNG2], [t.portrait, t.mara, PNG]].sort());
    assert.deepEqual(lines[lines.length - 1].counts, file.counts);
    assert.deepEqual(file.counts, { campaigns: 1, stories: 2, openings: 1, chapters: 2, chats: 2, messages: 3, characters: 2, pictures: 2, lorebooks: 2 });
    assert.deepEqual(file.missing, { lorebooks: [], pictures: 0 });
    assert.equal(text.includes('Rook'), false, 'a character who has nothing to do with the world is not in its file');
    assert.equal(text.includes('Somewhere else'), false, 'nor a lorebook nothing in it links to');
});

test('export: the choices made are the file made', async () => {
    const bare = await exported({ chapters: false, pictures: false, who: 'tied' });
    const lines = records(bare.text);
    assert.deepEqual(lines.map(l => l.kind || 'head'), ['head', 'world', 'stats', 'lorebook', 'character', 'end']);
    assert.deepEqual(lines[0].with, { chapters: false, pictures: false, characters: 'tied' });
    assert.deepEqual(chaptersOf(lines[1].world), [], 'no chapters');
    assert.equal(lines[1].world.campaigns[0].stories.length, 2, 'the stories are still there');
    assert.equal(bare.text.includes('Mara waits'), false, 'and nothing that was played');
    assert.equal(lines[4].character.name, 'Jack');

    const all = await exported({ who: 'all' });
    assert.deepEqual(records(all.text).filter(l => l.kind === 'character').map(l => l.character.name), ['Jack', 'Mara', 'Rook']);
});

test('export: what can\'t be read is left out and named, and the file is still made', async () => {
    const a = home();
    const t = await nightCity(a);
    a.st.chats.delete(t.chat1);                     // deleted in SillyTavern
    await a.disk.remove(t.smile);                   // a picture file that is gone
    a.books.data.delete(t.maraBook);                // a linked lorebook that SillyTavern no longer has
    a.lorebooks.refresh();                          // as a page opened afterwards finds it
    const look = await lookAtWorld(t.world.id, a, { log: quiet });
    assert.deepEqual(look.unread, ['The drop']);
    assert.equal(look.chats.size, 1);
    assert.deepEqual(look.cast.map(x => x.why), ['plays', '', ''], 'Mara was only named in the chat that is gone');
    const file = await buildFile(look, { who: 'all' }, a, { log: quiet });
    assert.deepEqual(file.missing, { lorebooks: ['Mara\'s past'], pictures: 1 });
    assert.equal(file.counts.chats, 1);
    assert.equal(file.counts.pictures, 1);
    assert.equal(file.counts.lorebooks, 1);
    const found = await inspectFile(file.blob);
    assert.equal(found.ok, true);
    assert.equal(found.complete, true);
    assert.equal(found.damaged, 0);
    assert.deepEqual([...found.chats.keys()], [t.owed]);
});

// ─── Import into a home that has none of it ────────────────────────────────

test('import: into an empty home, everything arrives as it left', async () => {
    const { a, t, file } = await exported();
    const b = home();
    const seen = [];
    const { found, plan } = await planned(file.blob, b);
    assert.equal(plan.mode, 'add');
    const result = await runImport(file.blob, plan, b, { log: quiet, now: () => 3000, onProgress: p => seen.push(`${p.done}/${p.total} ${p.what}`) });
    assert.equal(found.complete, true);
    assert.deepEqual({ ...result, world: result.world.id }, { world: t.world.id, chats: 2, pictures: 2, lorebooks: 2, added: 2, changed: 0, noChat: 0 });
    assert.deepEqual(seen, ['0/8 chats', '1/8 chats', '2/8 pictures', '3/8 pictures', '4/8 lorebooks', '5/8 lorebooks', '6/8 characters', '7/8 world', '8/8 ']);

    // the world: the same in everything but when it was saved and what its chats' files are called
    const world = await b.store.load(t.world.id);
    assert.deepEqual(withoutTimes(world), withoutTimes(t.world));
    assert.equal(world.updatedAt, 3000);
    assert.deepEqual(b.store.list().map(w => [w.id, w.name, w.type]), [[t.world.id, 'Night City', 'city']]);

    // the chats: every message whole, on new files the chapters now name
    for (const id of [t.drop, t.owed]) {
        const mine = locateChapter(world, id).chapter;
        const theirs = locateChapter(t.world, id).chapter;
        assert.equal(mine.chat, theirs.chat, 'the name was free here, so it is the same');
        const [header, ...messages] = b.st.chats.get(mine.chat);
        assert.deepEqual(messages, a.st.chats.get(theirs.chat).slice(1));
        assert.deepEqual(refOfMetadata(header.chat_metadata), { worldId: world.id, campaignId: t.campaign.id, storyId: t.story.id, chapterId: id });
        assert.equal(header.user_name, 'Jack');
    }
    const header = b.st.chats.get(t.chat1)[0];
    assert.equal(header.create_date, '2026-12-01T10:00:00.000Z', 'when the chat was made');
    assert.deepEqual(Object.keys(header.chat_metadata).sort(), ['dwe', 'note_depth', 'note_interval', 'note_prompt'], 'the author\'s note comes along, and nothing else from the header');

    // the characters, the stat list, the lorebooks and the pictures
    const mine = await b.characters.load();
    const theirs = await a.characters.load();
    assert.deepEqual(mine.characters, [findCharacter(theirs, t.jack), findCharacter(theirs, t.mara)]);
    assert.deepEqual(mine.attributes, theirs.attributes, 'the stats Jack\'s sheet uses came with him');
    assert.deepEqual(b.books.names().sort(), ['Mara\'s past', 'The city'], 'the lorebooks are made in SillyTavern, under their own names');
    assert.deepEqual(b.books.record(t.cityBook), a.books.record(t.cityBook));
    assert.deepEqual(await b.lorebooks.load(t.cityBook), await a.lorebooks.load(t.cityBook));
    assert.equal(await b.disk.readBase64(t.portrait), PNG);
    assert.equal(await b.disk.readBase64(t.smile), PNG2);
    assert.deepEqual([...b.disk.files.keys()].sort(), [LIBRARY_FILE, t.portrait, t.smile, fileNameOf(t.world.id)].sort(), 'and nothing else was written: no copy of a lorebook is kept beside SillyTavern\'s');
});

test('import: a file made without chapters brings the world with its stories and nothing played', async () => {
    const { t, file } = await exported({ chapters: false });
    const b = home();
    const { result, found } = await bringIn(file.blob, b);
    assert.equal(found.head.with.chapters, false);
    assert.equal(result.chats, 0);
    assert.equal(result.noChat, 0);
    assert.equal(b.st.chats.size, 0);
    const world = await b.store.load(t.world.id);
    assert.deepEqual(world.campaigns[0].stories.map(s => [s.name, s.chapters.length]), [['The long run', 0], ['Side jobs', 0]]);
    assert.equal(world.campaigns[0].openings.length, 1, 'the campaign\'s intros come with it');
});

// ─── Import into a home that has some of it: nothing is written over ───────

test('import: a world that is here already comes in beside it, and not one thing that was here changes', async () => {
    const { t, file } = await exported();
    const b = home();
    await bringIn(file.blob, b);
    const before = snapshot(b);
    const index = JSON.stringify(b.index().worlds.find(w => w.id === t.world.id));

    const { plan, result } = await bringIn(file.blob, b);
    assert.equal(plan.mode, 'copy');
    assert.equal(plan.library, null, 'both characters are here and the same');
    assert.deepEqual([plan.characters.same, plan.books.same, plan.books.write.length, plan.pictures.write.size], [2, 2, 0, 0]);
    assert.deepEqual({ ...result, world: result.world.name }, { world: `Night City${COPY_MARK}`, chats: 2, pictures: 0, lorebooks: 0, added: 0, changed: 0, noChat: 0 });

    const diff = changes(before, snapshot(b));
    assert.deepEqual(diff.changed, [], 'no file and no chat that was here was touched');
    assert.deepEqual(diff.gone, []);
    const copy = result.world;
    assert.equal(diff.added.length, 3);
    assert.ok(diff.added.includes(`file:${fileNameOf(copy.id)}`));
    assert.equal(diff.added.filter(k => k.startsWith('chat:')).length, 2);
    assert.equal(JSON.stringify(b.index().worlds.find(w => w.id === t.world.id)), index, 'my world\'s line in the list is as it was');
    assert.deepEqual(b.store.list().map(w => w.name).sort(), ['Night City', `Night City${COPY_MARK}`]);

    // the copy stands on its own: its own ids, its own chats, the same players and lorebooks
    assert.notEqual(copy.id, t.world.id);
    const mineChapters = chaptersOf(await b.store.load(t.world.id)).map(x => x.chapter);
    const copyChapters = chaptersOf(copy).map(x => x.chapter);
    assert.deepEqual(copyChapters.map(c => [c.title, c.status, c.players]), mineChapters.map(c => [c.title, c.status, c.players]));
    for (const [i, ch] of copyChapters.entries()) {
        assert.notEqual(ch.id, mineChapters[i].id);
        assert.notEqual(ch.chat, mineChapters[i].chat);
        assert.ok(ch.chat.endsWith(ch.id), 'the new chat is named for the new chapter');
        const [header, ...messages] = b.st.chats.get(ch.chat);
        assert.deepEqual(messages, b.st.chats.get(mineChapters[i].chat).slice(1));
        const ref = refOfMetadata(header.chat_metadata);
        assert.equal(ref.worldId, copy.id);
        assert.equal(ref.chapterId, ch.id);
        assert.ok(locateChapter(copy, ref.chapterId), 'the chat knows the chapter it belongs to');
        assert.equal(ref.campaignId, copy.campaigns[0].id);
    }
    assert.deepEqual(copy.lorebooks, [t.cityBook]);
});

test('import: replacing my world is only done when chosen; the chats I had are left where they are', async () => {
    const { t, file } = await exported();
    const b = home();
    await bringIn(file.blob, b);
    let mine = await b.store.load(t.world.id);
    mine = await b.store.save(setCampaign(mine, t.campaign.id, { name: 'Renamed by me' }, 50));
    const before = snapshot(b);

    const { plan, result } = await bringIn(file.blob, b, { world: 'replace' });
    assert.equal(plan.mode, 'replace');
    assert.equal(result.world.id, t.world.id);
    assert.equal(result.world.campaigns[0].name, 'Escrow', 'the file\'s');
    assert.deepEqual(b.store.list().map(w => w.name), ['Night City'], 'still one world');

    const diff = changes(before, snapshot(b));
    assert.deepEqual(diff.changed, [`file:${fileNameOf(t.world.id)}`], 'only the world\'s own file');
    assert.deepEqual(diff.gone, []);
    assert.deepEqual(diff.added.sort(), [`chat:${t.chat1} (2)`, `chat:${t.chat2} (2)`].sort(), 'the file\'s chats are new files beside mine, never on top of them');
    assert.deepEqual(chaptersOf(result.world).map(x => x.chapter.chat), [`${t.chat1} (2)`, `${t.chat2} (2)`]);
    assert.equal(mine.campaigns[0].name, 'Renamed by me');
});

test('import: a character or lorebook of mine that differs stays mine, byte for byte, unless the file\'s is chosen', async () => {
    const { t, file } = await exported();
    const b = home();
    await bringIn(file.blob, b);

    // I change Mara (and give her a new portrait) and the city's book after the import
    const myPortrait = `dwe-portrait-${t.mara}-777.png`;
    await b.disk.writeBase64(myPortrait, 'TUlORQ==');
    await b.disk.remove(t.portrait);
    let lib = await b.characters.load();
    lib = updateCharacter(lib, t.mara, { description: 'My Mara.', portrait: myPortrait }, 60);
    await b.characters.save(lib);
    await b.lorebooks.save(updateBook(await b.lorebooks.load(t.cityBook), { about: 'My notes.' }));
    const before = snapshot(b);

    // keep mine (the default)
    const kept = await bringIn(file.blob, b);
    assert.deepEqual(kept.plan.characters.differ, [{ id: t.mara, name: 'Mara' }]);
    assert.deepEqual(kept.plan.books.differ.map(x => x.id), [t.cityBook]);
    assert.equal(kept.plan.library, null);
    assert.deepEqual([kept.result.added, kept.result.changed, kept.result.lorebooks, kept.result.pictures], [0, 0, 0, 0]);
    const afterKeep = snapshot(b);
    const diff = changes(before, afterKeep);
    assert.deepEqual(diff.changed, []);
    assert.deepEqual(diff.gone, []);
    assert.equal(afterKeep[`file:${LIBRARY_FILE}`], before[`file:${LIBRARY_FILE}`], 'the characters file is the same to the letter');
    assert.equal(afterKeep[`book:${t.cityBook}`], before[`book:${t.cityBook}`], 'and so is SillyTavern\'s book');
    assert.equal(await b.disk.readBase64(t.portrait), null, 'the file\'s portrait was not brought in for a character kept as mine');

    // use the file's
    const taken = await bringIn(file.blob, b, { characters: 'theirs', lorebooks: 'theirs' });
    assert.deepEqual(taken.plan.characters.changed.map(c => c.id), [t.mara]);
    assert.deepEqual([taken.result.changed, taken.result.lorebooks, taken.result.pictures], [1, 1, 1]);
    const mara = findCharacter(await b.characters.load(), t.mara);
    assert.equal(mara.description, 'A fixer.');
    assert.equal(mara.portrait, t.portrait);
    assert.equal(await b.disk.readBase64(t.portrait), PNG);
    assert.equal(await b.disk.readBase64(myPortrait), null, 'the picture only my Mara used is cleared away with her');
    assert.equal(await b.disk.readBase64(t.smile), PNG2, 'the picture both use stays');
    assert.equal((await b.lorebooks.load(t.cityBook)).about, '');
    assert.equal(findCharacter(await b.characters.load(), t.jack).description, 'A courier.');
});

test('import: a picture file that is here under the same name is never written over', async () => {
    const { t, file } = await exported();
    const b = home();
    await b.disk.writeBase64(t.portrait, 'TUlORQ==');    // the same name, another picture
    const { plan, result } = await bringIn(file.blob, b);
    assert.deepEqual([...plan.pictures.write], [t.smile]);
    assert.equal(result.pictures, 1);
    assert.equal(await b.disk.readBase64(t.portrait), 'TUlORQ==');
});

test('import: a chat name that is taken gets the next number, also when SillyTavern won\'t list the chats', async () => {
    const { t, file } = await exported();
    for (const listsChats of [true, false]) {
        const b = home({ listsChats });
        b.st.chats.set(t.chat1.toUpperCase(), [{ user_name: 'someone else\'s' }, { mes: 'mine' }]);    // names are compared whatever their capitals
        b.st.chats.set(`${t.chat1} (2)`, [{ user_name: 'also taken' }]);
        const { result } = await bringIn(file.blob, b);
        assert.deepEqual(chaptersOf(result.world).map(x => x.chapter.chat), [`${t.chat1} (3)`, t.chat2], `listed: ${listsChats}`);
        assert.deepEqual(b.st.chats.get(t.chat1.toUpperCase()), [{ user_name: 'someone else\'s' }, { mes: 'mine' }]);
        assert.equal(b.st.chats.get(`${t.chat1} (3)`).length, 3);
        assert.equal(b.st.asked.length > 0, !listsChats, 'each name is asked about only when there is no list');
    }
});

// ─── When it goes wrong ────────────────────────────────────────────────────

test('import: one that stops halfway leaves no half a world, and run again it finishes', async () => {
    const { t, file } = await exported();
    const b = home();
    const create = b.st.createChat;
    let calls = 0;
    b.st.createChat = async (args) => { if (++calls === 2) throw new Error('the connection dropped'); return create(args); };
    const first = await planned(file.blob, b);
    await assert.rejects(runImport(file.blob, first.plan, b, { log: quiet }), /connection dropped/);
    assert.deepEqual(b.store.list(), [], 'no world appeared');
    assert.equal(await b.disk.read(fileNameOf(t.world.id)), null);
    assert.equal(await b.disk.read(LIBRARY_FILE), null, 'the characters were not reached');
    assert.equal(b.st.chats.size, 1, 'one chat file was made; nothing points at it');

    b.st.createChat = create;
    const { plan, result } = await bringIn(file.blob, b);
    assert.equal(plan.mode, 'add');
    assert.deepEqual([result.chats, result.added, result.noChat], [2, 2, 0]);
    const world = await b.store.load(t.world.id);
    for (const { chapter } of chaptersOf(world)) assert.ok(b.st.chats.has(chapter.chat), `${chapter.title} names a chat that is there`);
    assert.equal(locateChapter(world, t.drop).chapter.chat, `${t.chat1} (2)`, 'the chat left behind by the first try is not reused or written over');
    assert.equal(b.st.chats.get(`${t.chat1} (2)`).length, 3);
});

test('import: stopped at the very last step, the characters and lorebooks are in and the next run only adds the world', async () => {
    const { t, file } = await exported();
    const b = home();
    const write = b.disk.write;
    b.disk.write = async (name, text) => { if (name === fileNameOf(t.world.id)) throw new Error('disk full'); return write(name, text); };
    const first = await planned(file.blob, b);
    await assert.rejects(runImport(file.blob, first.plan, b, { log: quiet }), /disk full/);
    assert.deepEqual(b.store.list(), []);
    assert.equal((await b.characters.load()).characters.length, 2);

    b.disk.write = write;
    const before = snapshot(b);
    const { plan, result } = await bringIn(file.blob, b);
    assert.equal(plan.mode, 'add');
    assert.equal(plan.library, null, 'the characters are here already, the same');
    assert.deepEqual([plan.characters.same, plan.books.same], [2, 2]);
    assert.equal(result.world.id, t.world.id);
    const diff = changes(before, snapshot(b));
    assert.deepEqual(diff.changed, []);
    assert.deepEqual(diff.added.filter(k => k.startsWith('file:')), [`file:${fileNameOf(t.world.id)}`]);
});

test('import: a file cut short brings what it holds; a chapter whose chat is missing comes in without one', async () => {
    const { t, text } = await exported();
    const cut = text.slice(0, text.indexOf('{"kind":"chat"', text.indexOf('{"kind":"chat"') + 1) + 40);    // inside the second chat
    const b = home();
    const { found, plan, result } = await bringIn(cut, b);
    assert.equal(found.complete, false);
    assert.equal(found.damaged, 1);
    assert.deepEqual([...plan.chats.keys()], [t.drop]);
    assert.equal(plan.pictures.missing, 2, 'the pictures were past the cut');
    assert.deepEqual({ ...result, world: result.world.name }, { world: 'Night City', chats: 1, pictures: 0, lorebooks: 2, added: 2, changed: 0, noChat: 1 });
    const world = await b.store.load(t.world.id);
    assert.deepEqual(chaptersOf(world).map(x => [x.chapter.title, !!x.chapter.chat]), [['The drop', true], ['What is owed', false]]);
    const mara = findCharacter(await b.characters.load(), t.mara);
    assert.equal(mara.portrait, '', 'no character names a picture that did not arrive');
    assert.deepEqual(mara.expressions, {});
    assert.equal(mara.description, 'A fixer.');
});

test('import: lines a file has no business holding do nothing', async () => {
    const { t, text } = await exported();
    const rows = text.split('\n').filter(Boolean);
    const end = rows.pop();
    const chat = JSON.parse(rows.find(l => l.includes('"kind":"chat"')));
    const tampered = [
        ...rows,
        lineOf({ kind: 'picture', name: LIBRARY_FILE, of: t.mara, data: PNG }),                                    // not a picture's name
        lineOf({ kind: 'picture', name: `dwe-portrait-${t.rook}-1.png`, of: t.rook, data: PNG }).trim(),              // of a character that is not in the file
        lineOf({ kind: 'picture', name: `dwe-portrait-${t.mara}-666.png`, of: t.mara, data: PNG }).trim(),            // one no record names
        lineOf({ kind: 'picture', name: t.portrait, of: t.mara, data: 'TUlORQ==' }).trim(),                            // a second picture under a name already used
        lineOf({ ...chat, messages: [{ mes: 'a second chat for the same chapter' }] }).trim(),
        lineOf({ kind: 'chat', chapter: 'ch_notinworld1', header: {}, messages: [{ mes: 'for no chapter' }] }).trim(),
        end,
    ].map(l => l.trim()).join('\n');
    const b = home();
    const { found, result } = await bringIn(tampered, b);
    assert.equal(found.damaged, 3, 'the wrongly named picture, the repeated picture and the repeated chat');
    assert.deepEqual([result.chats, result.pictures], [2, 2]);
    assert.equal(b.st.chats.size, 2);
    assert.equal(await b.disk.readBase64(t.portrait), PNG, 'the first picture under a name is the one');
    assert.equal(await b.disk.readBase64(`dwe-portrait-${t.rook}-1.png`), null);
    assert.equal(await b.disk.readBase64(`dwe-portrait-${t.mara}-666.png`), null);
    assert.equal(b.st.chats.get(chaptersOf(result.world)[0].chapter.chat).length, 3, 'the first chat for a chapter is the one');
    assert.equal(JSON.parse(await b.disk.read(LIBRARY_FILE)).characters.length, 2, 'the characters file is still the characters\'');
});

test('import: what is here is read before anything is planned, and a world the list has lost is still found', async () => {
    const { t, file } = await exported();
    const b = home();
    await bringIn(file.blob, b);
    const found = await inspectFile(file.blob);
    const here = await lookHere(found, b);
    assert.equal(here.worldHere.id, t.world.id);
    assert.deepEqual([...here.onDisk].sort(), [t.smile, t.portrait].sort());
    assert.deepEqual([...here.sameBooks.keys()].sort(), [t.cityBook, t.maraBook].sort());

    // a second page of the same home whose list never heard of the world, though its file is there
    const lost = home();
    for (const [name, value] of b.disk.files) lost.disk.files.set(name, value);
    assert.deepEqual(lost.store.list(), []);
    const there = await lookHere(found, lost);
    assert.equal(there.worldHere && there.worldHere.id, t.world.id, 'its file is here, so it is here');
    assert.equal(planImport(found, there, {}, { random: counter(5) }).mode, 'copy', 'and so it is not written over');
});

// ─── A character's versions for campaigns ──────────────────────────────────

/** Characters keep `versions` once the per-campaign versions work is in; until then these have nothing to run on. */
const hasVersions = Array.isArray(normalizeCharacter({ id: 'char_probe00001', versions: [] }).versions);
const needsVersions = { skip: !hasVersions && 'characters have no versions yet' };

test('versions: a character goes with the world its version ties it to, taking that world\'s versions only; a copy gets them for its own campaigns', needsVersions, async () => {
    const a = home();
    const t = await nightCity(a);
    let lib = await a.characters.load();
    lib = updateCharacter(lib, t.rook, { versions: [
        { campaign: t.campaign.id, world: t.world.id, description: 'In Escrow, Rook is a snitch.', createdAt: 1, updatedAt: 1 },
        { campaign: 'c_elsewhere001', world: 'w_elsewhere001', description: 'Somewhere else entirely.', createdAt: 1, updatedAt: 1 },
    ] }, 70);
    await a.characters.save(lib);

    const look = await lookAtWorld(t.world.id, a, { log: quiet });
    assert.deepEqual(look.cast.map(x => [x.character.name, x.why]), [['Jack', 'plays'], ['Mara', 'named'], ['Rook', 'tied']]);
    const file = await buildFile(look, { who: 'tied' }, a, { now: 1000, log: quiet });
    const text = await file.blob.text();
    assert.equal(text.includes('In Escrow, Rook is a snitch.'), true);
    assert.equal(text.includes('Somewhere else entirely.'), false, 'a version for another world stays home');

    // into an empty home
    const b = home();
    await bringIn(file.blob, b);
    const rook = findCharacter(await b.characters.load(), t.rook);
    assert.deepEqual(rook.versions.map(v => [v.campaign, v.world, v.description]), [[t.campaign.id, t.world.id, 'In Escrow, Rook is a snitch.']]);

    // the same file again: the copy's campaign gets its own version, and the one that was here is as it was
    const before = JSON.stringify(rook.versions[0]);
    const { plan, result } = await bringIn(file.blob, b);
    assert.equal(plan.mode, 'copy');
    assert.deepEqual([plan.characters.gained, plan.characters.differ.length, plan.characters.same], [1, 0, 2]);
    const again = findCharacter(await b.characters.load(), t.rook);
    assert.deepEqual(again.versions.map(v => [v.campaign, v.world]), [[t.campaign.id, t.world.id], [result.world.campaigns[0].id, result.world.id]]);
    assert.equal(JSON.stringify(again.versions[0]), before);
    assert.equal(again.versions[1].description, 'In Escrow, Rook is a snitch.');
    assert.equal(again.description, rook.description, 'nothing else about the character changed');
});

test('versions: my version for a campaign stays mine unless the file\'s is chosen, and my versions for other worlds stay either way', needsVersions, async () => {
    const a = home();
    const t = await nightCity(a);
    await a.characters.save(updateCharacter(await a.characters.load(), t.rook, { versions: [{ campaign: t.campaign.id, world: t.world.id, description: 'The file\'s Rook.', createdAt: 1, updatedAt: 1 }] }, 70));
    const look = await lookAtWorld(t.world.id, a, { log: quiet });
    const file = await buildFile(look, { who: 'tied' }, a, { now: 1000, log: quiet });

    const b = home();
    await bringIn(file.blob, b);
    await b.characters.save(updateCharacter(await b.characters.load(), t.rook, { versions: [
        { campaign: t.campaign.id, world: t.world.id, description: 'My Rook.', createdAt: 1, updatedAt: 2 },
        { campaign: 'c_elsewhere001', world: 'w_elsewhere001', description: 'Mine, elsewhere.', createdAt: 1, updatedAt: 2 },
    ] }, 80));

    const kept = await bringIn(file.blob, b, { world: 'replace' });
    assert.deepEqual(kept.plan.characters.differ.map(c => c.id), [t.rook]);
    assert.equal(kept.plan.library, null, 'kept as mine: nothing is written');
    const taken = await bringIn(file.blob, b, { world: 'replace', characters: 'theirs' });
    assert.deepEqual(taken.plan.characters.changed.map(c => c.id), [t.rook]);
    const rook = findCharacter(await b.characters.load(), t.rook);
    assert.deepEqual(rook.versions.map(v => [v.campaign, v.description]).sort(), [[t.campaign.id, 'The file\'s Rook.'], ['c_elsewhere001', 'Mine, elsewhere.']].sort());
});

// ─── A file from before lorebooks were SillyTavern's own ───────────────────

/** A lorebook as a file of version 1 held one: Dooms World Engine's own copy, under an id of its own. */
const oldBook = (id, name, title, content, keys = []) => ({
    v: 1, id, name, about: '', imported: null, canonOf: '', createdAt: 1, updatedAt: 2,
    entries: [{ id: 'le_aaaaaaaaaa', uid: null, title, keys, alsoKeys: [], alsoRule: 'any', content, always: false, enabled: true, order: 100, place: 'before', depth: 4, role: 'system', more: {} }],
});

test('import: a file from before lorebooks were SillyTavern\'s own still comes in: its books are made in SillyTavern, and its links become their names', async () => {
    const { t, text } = await exported({ chapters: false, pictures: false });
    // The same world as version 1 wrote it: every link an id, every book a copy under that id.
    const byId = (v) => JSON.parse(JSON.stringify(v).replaceAll('"The city"', '"lb_city000001"').replaceAll('"Mara\'s past"', '"lb_mara000001"'));
    const now = records(text);
    const v1 = [
        { ...now[0], v: 1 },
        byId(now.find(r => r.kind === 'world')),
        now.find(r => r.kind === 'stats'),
        { kind: 'lorebook', book: oldBook('lb_city000001', 'The city: at night', 'Rain', 'It always rains.', ['rain']) },
        { kind: 'lorebook', book: oldBook('lb_mara000001', 'Mara\'s past', 'The fire', 'She does not talk about it.') },
        ...now.filter(r => r.kind === 'character').map(byId),
        { kind: 'end', counts: {} },
    ].map(lineOf).join('');
    assert.deepEqual(byId(now.find(r => r.kind === 'world')).world.lorebooks, ['lb_city000001'], 'the file really does link by id');

    // Here SillyTavern has "Mara's past" already, saying the same, with a thing or two the old copy never carried.
    const mine = { entries: { 3: { uid: 3, key: [], keysecondary: [], comment: 'The fire', content: 'She does not talk about it.', constant: false, order: 100, position: 0, disable: false, characterFilter: { isExclude: false, names: [], tags: [] }, displayIndex: 0 } }, originalData: { kept: true } };
    const b = home({ stBooks: { 'Mara\'s past': mine } });
    const { found, plan, result } = await bringIn(v1, b);
    assert.equal(found.head.v, 1);
    assert.deepEqual([plan.books.same, plan.books.differ, plan.books.write.map(x => x.name)], [1, [], ['The city - at night']]);
    assert.equal(result.lorebooks, 1);
    assert.deepEqual(b.books.names().sort(), ['Mara\'s past', 'The city - at night'], 'a name a file can\'t have is made into one it can');
    assert.deepEqual(b.books.record('Mara\'s past'), mine, 'SillyTavern\'s own book is left exactly as it was');
    const city = await b.lorebooks.load('The city - at night');
    assert.deepEqual(city.entries.map(e => [e.title, e.keys, e.content]), [['Rain', ['rain'], 'It always rains.']]);
    const world = await b.store.load(t.world.id);
    assert.deepEqual(world.lorebooks, ['The city - at night'], 'the world links the book by the name it has now');
    assert.deepEqual(findCharacter(await b.characters.load(), t.mara).lorebooks, ['Mara\'s past']);
    assert.equal([...b.disk.files.keys()].some(n => n.startsWith('dwe-lorebook')), false, 'and no copy is kept the old way');

    // Again: everything is here, nothing is written a second time.
    const writes = b.books.writes.length;
    const again = await bringIn(v1, b);
    assert.deepEqual([again.plan.books.same, again.plan.books.write.length, b.books.writes.length], [2, 0, writes]);
});
