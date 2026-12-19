import test from 'node:test';
import assert from 'node:assert/strict';
import { chatFileName, chatLines, chapterRef, refOfMetadata, STAGE_NAME } from '../src/chapters.js';
import { buildPrompts, REGISTRY } from '../src/prompts.js';
import { makePlay, joinNames } from '../src/play.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makeWorld, addCampaign, addStory } from '../src/model.js';
import { emptyLibrary, addCharacter } from '../src/library.js';

const ref = chapterRef('w_aaaa1111', 'c_aaaa1111', 's_aaaa1111', 'ch_aaaa1111');

test('chat file names are safe, readable and unique by chapter id', () => {
    assert.equal(chatFileName('The deal: part 1/2', 'ch_aaaa1111'), 'The deal part 1 2 - ch_aaaa1111');
    assert.equal(chatFileName('', 'ch_aaaa1111'), 'Chapter - ch_aaaa1111');
});

test('a chat knows its chapter through its metadata, and nothing else passes for one', () => {
    const lines = chatLines({ userName: 'Jack', opening: '  It rains.  ', ref, now: new Date(0) });
    assert.equal(lines.length, 2);
    assert.deepEqual(refOfMetadata(lines[0].chat_metadata), ref);
    assert.deepEqual([lines[1].name, lines[1].is_user, lines[1].mes], [STAGE_NAME, false, 'It rains.']);
    assert.equal(chatLines({ userName: 'Jack', opening: '', ref }).length, 1, 'no opening, no first message');
    assert.ok(!('swipes' in lines[1]), 'one opening: a message with no swipes, as before');
    // several openings: the others are swipes of the first message, as SillyTavern writes a card's greetings
    const many = chatLines({ userName: 'Jack', opening: ' A. ', more: ['B.', '  ', 'C.'], ref, now: new Date(0) });
    assert.equal(many.length, 2);
    assert.equal(many[1].mes, 'A.');
    assert.equal(many[1].swipe_id, 0);
    assert.deepEqual(many[1].swipes, ['A.', 'B.', 'C.'], 'empty ones left out');
    assert.equal(many[1].swipe_info.length, 3);
    assert.equal(many[1].swipe_info[0].send_date, new Date(0).toISOString());
    assert.equal(refOfMetadata({}), null);
    assert.equal(refOfMetadata({ dwe: { ...ref, chapterId: 'x' } }), null);
    assert.equal(refOfMetadata(null), null);
});

test('the registry builds the narrator prompt, and clears it when no chapter is open', () => {
    const play = { world: { name: 'Night City', about: 'Rain.' }, campaign: { name: 'Escrow', about: '' }, story: { name: 'Jack', about: '' }, chapter: { title: 'The deal' }, players: [{ name: 'Jack', pronouns: 'he/him', description: 'Owes\nmoney.' }] };
    const [p] = buildPrompts(play);
    assert.equal(p.key, 'dwe-narrator');
    assert.match(p.text, /World: Night City\nRain\./);
    assert.match(p.text, /Chapter: The deal/);
    assert.match(p.text, /- Jack \(he\/him\): Owes money\./);
    assert.ok(!/\n{3}/.test(p.text));
    assert.deepEqual(buildPrompts(null).map(e => e.text), REGISTRY.map(() => ''));
});

test('joinNames', () => {
    assert.equal(joinNames(['Jack']), 'Jack');
    assert.equal(joinNames(['Jack', 'Eli']), 'Jack and Eli');
    assert.equal(joinNames(['Jack', '', 'Eli', 'Roxy']), 'Jack, Eli and Roxy');
});

async function setup({ failSave = false } = {}) {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const characters = makeLibraryStore(disk);
    let lib = emptyLibrary();
    const jack = addCharacter(lib, { name: 'Jack', kind: 'player' }, 1); lib = jack.library;
    const eli = addCharacter(lib, { name: 'Eli', kind: 'player' }, 1); lib = eli.library;
    await characters.save(lib);
    let w = makeWorld('W', 1);
    const c = addCampaign(w, 'C', 2); w = c.world;
    const s = addStory(w, c.campaign.id, 'S', 3); w = s.world;
    w = await store.save(w);
    if (failSave) store.save = async () => { throw new Error('disk full'); };
    const calls = [];
    let meta = {};
    let opens = null;    // what SillyTavern's chat metadata is once it has opened a chat file
    let name1 = 'Dazia';
    const st = {
        userName: () => name1,
        async setUserName(n) { name1 = n; calls.push(['name', n]); },
        async createChat(x) { calls.push(['chat', x.fileName, x.userName, x.opening]); },
        async openChat(f) { calls.push(['open', f]); if (opens) meta = opens(f); },
        currentRef: () => meta.dwe || null,
        applyPrompts(p) { calls.push(['prompts', p ? p.chapter.title : null]); },
    };
    let before = '';
    const play = makePlay({ store, characters, st, nameBefore: { get: () => before, set: (n) => { before = n; } }, log: { error() {}, warn() {} } });
    return { play, st, calls, w, cid: c.campaign.id, sid: s.story.id, jack: jack.character, eli: eli.character, setMeta: (m) => { meta = m; }, setOpens: (fn) => { opens = fn; }, name: () => name1, before: () => before };
}

test('start records the chapter, writes its chat, and enter opens it; sync plays as the chapter\'s players', async () => {
    const t = await setup();
    const r = await t.play.start(t.w, t.cid, t.sid, { title: 'One', playerIds: [t.jack.id, t.eli.id, 'char_gone0000'], opening: 'It rains.', keepOpening: true });
    assert.deepEqual(r.chapter.players, [t.jack.id, t.eli.id]);
    assert.equal(r.world.campaigns.find(c => c.id === t.cid).openings[0].text, 'It rains.', 'kept among the campaign\'s intros');
    assert.deepEqual(t.calls[0], ['chat', r.chapter.chat, 'Jack and Eli', 'It rains.']);
    await assert.rejects(t.play.enter(r.world, r.chapter.id), /different chat/, 'a chat that isn\'t the chapter\'s is not entered');
    assert.deepEqual(t.calls[1], ['open', r.chapter.chat]);
    t.setMeta({});
    await t.play.sync();
    assert.equal(t.name(), 'Dazia');

    t.setOpens(() => ({ dwe: chapterRef(r.world.id, t.cid, t.sid, r.chapter.id) }));
    await t.play.enter(r.world, r.chapter.id);    // SillyTavern opened the chapter's chat: it is in play when enter returns
    assert.equal(t.name(), 'Jack and Eli');
    assert.equal(t.before(), 'Dazia');
    assert.equal(t.play.current().chapter.title, 'One');
    await t.play.sync();    // a second sync must not take "Jack and Eli" as the user's own name
    assert.equal(t.before(), 'Dazia');
    t.setMeta({});
    await t.play.sync();
    assert.equal(t.name(), 'Dazia');
    assert.equal(t.before(), '');
    assert.equal(t.play.current(), null);
});

test('start needs a player, and a failed save leaves no chapter behind', async () => {
    const t = await setup();
    await assert.rejects(t.play.start(t.w, t.cid, t.sid, { title: 'x', playerIds: [] }), /player/);
    const f = await setup({ failSave: true });
    await assert.rejects(f.play.start(f.w, f.cid, f.sid, { title: 'x', playerIds: [f.jack.id] }), /disk full/);
});
