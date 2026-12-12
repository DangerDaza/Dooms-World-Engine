/**
 * What other parts of the app add to the chapter in play (src/play.js
 * addPart), and writing its prompts again after their own data changed
 * (refresh).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePlay } from '../src/play.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makeWorld, addCampaign, addStory, addChapter, setAbout, finishChapter } from '../src/model.js';
import { emptyLibrary, addCharacter } from '../src/library.js';
import { chapterRef } from '../src/chapters.js';

async function setup() {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const characters = makeLibraryStore(disk);
    const jack = addCharacter(emptyLibrary(), { name: 'Jack', kind: 'player' }, 1);
    await characters.save(jack.library);
    let w = makeWorld('W', 1);
    const c = addCampaign(w, 'C', 2); w = c.world;
    const s = addStory(w, c.campaign.id, 'S', 3); w = s.world;
    const ch = addChapter(w, c.campaign.id, s.story.id, { title: 'One', players: [jack.character.id], chat: 'One - x' }, 4); w = ch.world;
    w = await store.save(w);
    let meta = { dwe: chapterRef(w.id, c.campaign.id, s.story.id, ch.chapter.id) };
    const applied = [];    // each time the prompts were written: what the chapter in play held
    const warned = [];
    const st = {
        userName: () => 'Dazia',
        async setUserName() {},
        currentRef: () => meta.dwe || null,
        applyPrompts(p) { applied.push(p ? { ...p } : null); },
    };
    let before = '';
    const play = makePlay({ store, characters, st, nameBefore: { get: () => before, set: (n) => { before = n; } }, log: { error() {}, warn: (...a) => warned.push(a) } });
    return { play, store, st, applied, warned, w, chapterId: ch.chapter.id, setMeta: (m) => { meta = m; } };
}

test('a part adds what it knows to the chapter in play each time it is read: on opening, before a reply, on refresh', async () => {
    const t = await setup();
    let carried = ['rope'];
    const seen = [];
    t.play.addPart((play, ref) => { seen.push([play.chapter.title, play.players.map(p => p.name).join(), ref.chapterId]); return { items: [...carried] }; });
    t.play.addPart(async () => ({ quests: 2 }));

    await t.play.sync();
    assert.deepEqual(t.play.current().items, ['rope']);
    assert.equal(t.play.current().quests, 2, 'a part may be async, and several add side by side');
    assert.deepEqual(seen[0], ['One', 'Jack', t.chapterId], 'a part is handed the chapter in play and where it is');
    assert.deepEqual(t.applied.at(-1).items, ['rope'], 'the prompts are built from it');

    carried = ['rope', 'iron key'];
    await t.play.beforeGeneration();
    assert.deepEqual(t.applied.at(-1).items, ['rope', 'iron key']);

    carried = ['rope'];
    const writes = t.applied.length;
    const now = await t.play.refresh();
    assert.deepEqual(now.items, ['rope']);
    assert.equal(t.applied.length, writes + 1, 'refresh writes the prompts again');
    assert.deepEqual(t.applied.at(-1).items, ['rope']);
    assert.equal(t.play.current(), now);
});

test('refresh reads the world again, so a change saved to it since is in the prompts', async () => {
    const t = await setup();
    await t.play.sync();
    assert.equal(t.play.current().world.about, '');
    await t.store.update(t.w.id, (world) => setAbout(world, [], 'It rains.', 9));
    await t.play.refresh();
    assert.equal(t.play.current().world.about, 'It rains.');
    assert.equal(t.applied.at(-1).world.about, 'It rains.');
});

test('a part that fails is left out and the chapter still plays; with no chapter open, refresh does nothing', async () => {
    const t = await setup();
    t.play.addPart(() => { throw new Error('items file unreadable'); });
    t.play.addPart(() => ({ quests: 1 }));
    await t.play.sync();
    assert.equal(t.play.current().chapter.title, 'One');
    assert.equal(t.play.current().quests, 1);
    assert.equal(t.warned.length, 1);

    t.setMeta({});
    await t.play.sync();
    const writes = t.applied.length;
    assert.equal(await t.play.refresh(), null);
    assert.equal(t.applied.length, writes, 'nothing is written for a chat that is no chapter');
});

test('a finished chapter is not in play, so no part is asked about it', async () => {
    const t = await setup();
    let asked = 0;
    t.play.addPart(() => { asked++; return {}; });
    await t.store.update(t.w.id, (world) => finishChapter(world, t.chapterId, {}, 9));
    await t.play.sync();
    assert.equal(t.play.current(), null);
    assert.equal(asked, 0);
    const read = await t.play.read(await t.store.load(t.w.id), t.chapterId).catch(() => null);    // reading it needs SillyTavern's file; only that no part ran matters here
    assert.equal(read, null);
    assert.equal(asked, 0);
});

test('refresh leaves the chapter in play alone when SillyTavern opened another chat meanwhile', async () => {
    const t = await setup();
    await t.play.sync();
    const first = t.play.current();
    t.play.addPart(async () => { t.setMeta({}); return {}; });    // the chat changes while the chapter is being read
    const writes = t.applied.length;
    assert.equal(await t.play.refresh(), first);
    assert.equal(t.applied.length, writes);
});
