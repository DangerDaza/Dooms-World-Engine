/**
 * Cast View's keeper (src/castKeeper.js) with the chapter in play
 * (src/play.js) and the prompt registry (src/prompts.js): the one answer
 * to who is in the scene, what the narrator is asked and told, and what
 * the person does to the list.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePlay } from '../src/play.js';
import { makeCastKeeper } from '../src/castKeeper.js';
import { buildPrompts } from '../src/prompts.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makeWorld, addCampaign, addStory, addChapter, locateChapter } from '../src/model.js';
import { emptyLibrary, addCharacter } from '../src/library.js';
import { chapterRef } from '../src/chapters.js';

const say = (name, line) => `<say name="${name}" mood="neutral">"${line}"</say>`;
const reply = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes });
const own = (mes) => ({ name: 'Jack', is_user: true, is_system: false, mes });
const here = (...who) => `<scene>\nTime: noon\nCast: ${who.length ? who.join('; ') : 'none'}\n</scene>`;

async function setup({ prefs = {} } = {}) {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const characters = makeLibraryStore(disk);
    let lib = emptyLibrary();
    const ids = {};
    for (const [name, kind] of [['Jack', 'player'], ['Mara', 'npc'], ['Rook', 'npc'], ['Sable', 'npc'], ['Hope', 'npc']]) {
        const made = addCharacter(lib, { name, kind }, 1);
        lib = made.library;
        ids[name] = made.character.id;
    }
    await characters.save(lib);
    let w = makeWorld('W', 1);
    const c = addCampaign(w, 'C', 2); w = c.world;
    const s = addStory(w, c.campaign.id, 'S', 3); w = s.world;
    const ch = addChapter(w, c.campaign.id, s.story.id, { title: 'One', players: [ids.Jack], chat: 'One - x' }, 4); w = ch.world;
    w = await store.save(w);
    const chat = [];
    let busy = false;
    const applied = [];
    const st = {
        userName: () => 'Dazia',
        async setUserName() {},
        currentRef: () => chapterRef(w.id, c.campaign.id, s.story.id, ch.chapter.id),
        async applyPrompts(p) { applied.push(p ? buildPrompts(p) : null); },
        chat: { messages: () => chat, busy: () => busy },
    };
    let before = '';
    let saved = prefs;
    const quiet = { error() {}, warn() {} };
    const play = makePlay({ store, characters, st, nameBefore: { get: () => before, set: (n) => { before = n; } }, log: quiet });
    const keeper = makeCastKeeper({ store, characters, st, play, prefs: { get: () => saved, set: (v) => { saved = v; } }, now: () => 5, log: quiet });
    play.sceneFrom((record, messages) => keeper.scene(record, messages));
    play.addPart((record) => keeper.part(record));
    const text = (key) => { const e = (applied.at(-1) || []).find(x => x.key === key); return e ? e.text : ''; };
    const chapter = async () => locateChapter(await store.load(w.id), ch.chapter.id).chapter;
    return { play, keeper, store, characters, chat, applied, text, ids, chapter, prefs: () => saved, setBusy: (v) => { busy = v; } };
}

const names = (list) => list.map(c => c.name);

test('who is in the scene has one answer: Cast View\'s list, with whoever the player\'s new message names first', async () => {
    const t = await setup();
    t.chat.push(reply(`${say('Mara', 'Late.')} ${here('Mara', 'Rook', 'Guard')}`));
    await t.play.sync();
    assert.deepEqual(names(t.play.current().scene).sort(), ['Mara', 'Rook'], 'the block\'s cast that the Workshop knows; the guard is nobody\'s character, the player is never in it');
    assert.deepEqual(names(t.play.scene()).sort(), ['Mara', 'Rook']);

    t.chat.push(own('I hope Sable is inside.'));
    await t.play.beforeGeneration();
    const scene = names(t.play.current().scene);
    assert.equal(scene[0], 'Sable', 'named just now, she comes first, before the narrator has said a word of her');
    assert.deepEqual([...scene].sort(), ['Mara', 'Rook', 'Sable'], '"I hope" is not Hope');
});

test('a reply being asked for again doesn\'t count: the scene is the one before it', async () => {
    const t = await setup();
    t.chat.push(reply(`${say('Mara', 'Late.')} ${here('Mara')}`), own('I wait.'), reply(`${say('Rook', 'Him?')} ${here('Rook')}`));
    await t.play.sync();
    assert.deepEqual(names(t.play.current().scene), ['Rook']);
    t.keeper.starting('regenerate');
    await t.play.beforeGeneration('regenerate');
    assert.deepEqual(names(t.play.current().scene), ['Mara']);
    t.keeper.ended();
});

test('someone hidden from Cast View is still told to the narrator while the story has them', async () => {
    const t = await setup();
    t.chat.push(reply(`${say('Mara', 'Late.')} ${here('Mara', 'Rook')}`));
    await t.play.sync();
    assert.equal(await t.keeper.hide(t.ids.Mara), true);
    assert.deepEqual(names(t.keeper.list().here), ['Jack', 'Rook']);
    assert.deepEqual(names(t.keeper.list().hidden), ['Mara']);
    assert.deepEqual(names(t.play.current().scene).sort(), ['Mara', 'Rook']);
    assert.deepEqual((await t.chapter()).cast, { in: [], out: [t.ids.Mara] }, 'kept on the chapter, in its world\'s file');
    assert.equal(await t.keeper.show(t.ids.Mara), true);
    assert.deepEqual(names(t.keeper.list().here), ['Jack', 'Mara', 'Rook']);
});

test('the narrator is asked for the block with the chosen fields, and not at all when the tracker is off', async () => {
    const t = await setup();
    await t.play.sync();
    const rule = t.text('dwe-here');
    assert.match(rule, /<scene>\nTime: /);
    assert.match(rule, /\| Thinks: /);
    assert.match(rule, /none to Jack/);

    await t.keeper.setFields('scene', t.keeper.fields().scene.filter(f => f.id !== 'weather'));
    await t.keeper.setFields('person', []);
    assert.deepEqual(t.prefs().scene, ['time', 'date', 'place']);
    assert.deepEqual(t.prefs().person, []);
    assert.ok(!t.text('dwe-here').includes('Weather'), 'the prompts were written again at once');
    assert.match(t.text('dwe-here'), /Cast: Name; Name/);

    await t.keeper.setFrom('chat');
    assert.equal(t.keeper.from(), 'chat');
    assert.equal(t.text('dwe-here'), '');
    await t.keeper.setFrom('something else');
    assert.equal(t.keeper.from(), 'tracker', 'anything unknown is the tracker');
    assert.notEqual(t.text('dwe-here'), '');
});

test('settings from before the tracker ("narrator") mean the tracker', async () => {
    const t = await setup({ prefs: { from: 'narrator' } });
    await t.play.sync();
    assert.equal(t.keeper.from(), 'tracker');
    assert.match(t.text('dwe-here'), /<scene>/);
});

test('someone brought in: here at once, kept on the chapter, and the narrator is told until a reply has answered', async () => {
    const t = await setup();
    t.chat.push(reply(`${say('Mara', 'Late.')} ${here('Mara')}`));
    await t.play.sync();
    assert.equal(t.text('dwe-arrivals'), '');

    assert.equal(await t.keeper.bring(t.ids.Sable), true);
    assert.deepEqual(names(t.keeper.list().here), ['Jack', 'Mara', 'Sable']);
    assert.equal(t.keeper.list().here[2].arriving, true);
    assert.deepEqual((await t.chapter()).cast, { in: [{ id: t.ids.Sable, at: 1 }], out: [] });
    assert.match(t.text('dwe-arrivals'), /^\[Sable comes into the scene now\./, 'the prompts were written again at once');
    assert.ok(names(t.play.current().scene).includes('Sable'), 'and what is kept about her is told with them');

    t.chat.push(own('I look up.'));
    await t.play.beforeGeneration();
    assert.match(t.text('dwe-arrivals'), /Sable comes into the scene now/);

    t.chat.push(reply(`${say('Sable', 'Evening.')} ${here('Mara', 'Sable')}`));
    await t.play.beforeGeneration();
    assert.equal(t.text('dwe-arrivals'), '', 'the narrator has answered');

    t.keeper.starting('swipe');
    await t.play.beforeGeneration('swipe');
    assert.match(t.text('dwe-arrivals'), /Sable comes into the scene now/, 'that reply written again must bring her in again');
    await t.keeper.ended();
    assert.equal(t.text('dwe-arrivals'), '', 'once that reply is written the note is gone, without waiting for the next reply to start');
});

test('someone the narrator made up can be added to the Workshop, as an NPC by that name', async () => {
    const t = await setup();
    t.chat.push(reply(`${say('Guard', 'Halt.')} ${here('Guard')}`));
    await t.play.sync();
    const guard = t.keeper.list().here[1];
    assert.equal(guard.character, null);
    const made = await t.keeper.adopt(guard.key);
    assert.equal(made.name, 'Guard');
    assert.equal(made.kind, 'npc');
    const now = t.keeper.list().here[1];
    assert.equal(now.id, made.id);
    assert.ok((await t.characters.load()).characters.some(c => c.id === made.id && /^#[0-9a-f]{6}$/i.test(c.color)), 'saved with a colour of their own');
    assert.equal(await t.keeper.adopt('~nobody'), null);
    assert.equal(await t.keeper.adopt(t.ids.Mara), null, 'only someone the library doesn\'t know');
});

test('the keeper says when its list may have changed, and answers nothing when no chapter is in play', async () => {
    const t = await setup();
    assert.equal(t.keeper.list(), null);
    assert.equal(await t.keeper.bring(t.ids.Sable), false);
    assert.deepEqual(t.keeper.part(null), {});
    assert.deepEqual(t.keeper.scene(null, []), []);
    let told = 0;
    t.keeper.onChange(() => { told++; });
    await t.play.sync();
    assert.ok(told >= 1);
    const before = told;
    await t.keeper.hide(t.ids.Rook);
    assert.ok(told > before);
});

test('a finished chapter\'s cast: its players, then everyone it had, and the scene as its last block left it', async () => {
    const t = await setup();
    await t.play.sync();
    const record = t.play.current();
    const messages = [reply(`${say('Mara', 'Late.')} <scene>\nTime: noon\nCast: Mara; Rook\n</scene>`), own('I go.'), reply(`Alone. <scene>\nTime: dusk\nCast: none\n</scene>`)];
    const list = t.keeper.listRead(record, messages);
    assert.deepEqual(names(list.here), ['Jack', 'Mara', 'Rook']);
    assert.deepEqual(list.earlier, []);
    assert.deepEqual(list.scene, { time: 'dusk' });
});
