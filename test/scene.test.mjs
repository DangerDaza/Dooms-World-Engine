/**
 * Who is in the scene (src/scene.js), and the chapter in play carrying it
 * to the prompts (src/play.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneOf, makeSceneScanner, SCENE_MESSAGES } from '../src/scene.js';
import { makeNameScanner } from '../src/cast.js';
import { makePlay } from '../src/play.js';
import { buildPrompts } from '../src/prompts.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makeWorld, addCampaign, addStory, addChapter, setChapter, finishChapter } from '../src/model.js';
import { normalizeLibrary } from '../src/library.js';
import { chapterRef } from '../src/chapters.js';

const library = normalizeLibrary({ characters: [
    { id: 'char_jack000001', kind: 'player', name: 'Jack' },
    { id: 'char_mara000001', kind: 'npc', name: 'Mara Voss', aliases: ['Mara', 'the Fixer'], personality: 'Dry.', quotes: ['You\'re late.'] },
    { id: 'char_hope000001', kind: 'npc', name: 'Hope', personality: 'Sunny.' },
    { id: 'char_will000001', kind: 'npc', name: 'Will', personality: 'Stubborn.' },
    { id: 'char_eli0000001', kind: 'player', name: 'Eli Vega', aliases: ['Eli'], personality: 'Careful.' },
    { id: 'char_rook000001', kind: 'npc', name: 'Rook' },
] });
const [jack, mara, hope, will, eli, rook] = library.characters;
const said = (mes, extra = {}) => ({ name: 'Narrator', is_user: false, is_system: false, mes, ...extra });
const typed = (mes) => ({ name: 'Jack', is_user: true, is_system: false, mes });
const names = (list) => list.map(c => c.name);

test('a name counts only with its capital when asked: "I hope so" is not Hope', () => {
    const loose = makeNameScanner(library);
    const strict = makeNameScanner(library, { sameCase: true });
    const text = 'I hope Will shows. "He will," says the fixer, and Mara nods at HOPE.';
    assert.deepEqual([...loose(text)].sort(), [hope.id, mara.id, will.id].sort());
    assert.deepEqual([...strict('I hope he will come.')], [], 'plain words');
    assert.deepEqual([...strict('Hope waves. Will does not.')].sort(), [hope.id, will.id].sort());
    assert.deepEqual([...strict('"Ask the Fixer," she says.')], [mara.id], 'an alias is matched as the Workshop writes its first letter');
    assert.deepEqual([...strict('"Ask The Fixer," she says.')], []);
    assert.deepEqual([...strict('HOPE!')], [hope.id], 'shouting is still her name');
    assert.deepEqual([...strict('<say name="Mara Voss" mood="joy">"Hi."</say>')], [mara.id], 'the speaker marks name people too');
});

test('the scene is everyone named in the last few messages, the most recently named first, never the chapter\'s players', () => {
    const messages = [
        said('Rook left town a week ago.'),
        said('filler one'), said('filler two'), said('filler three'),
        said('Hope leans on the bar while Eli counts the money.'),
        said('<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>'),
        typed('I shrug at Mara and ask where Will is.'),
    ];
    assert.equal(SCENE_MESSAGES, 6);
    assert.deepEqual(names(sceneOf(library, { players: [jack], messages })), ['Mara Voss', 'Will', 'Hope', 'Eli Vega'], 'Rook was named too long ago; Jack is played');
    assert.deepEqual(names(sceneOf(library, { players: [jack, eli], messages })), ['Mara Voss', 'Will', 'Hope'], 'a player character is only left out of the chapters they are played in');
    assert.deepEqual(names(sceneOf(library, { players: [jack], messages, last: 1 })), ['Mara Voss', 'Will'], 'only the newest message');
    assert.deepEqual(names(sceneOf(library, { players: [jack], messages, last: 99 })), ['Mara Voss', 'Will', 'Hope', 'Eli Vega', 'Rook']);
    assert.deepEqual(sceneOf(library, { players: [jack], messages, last: 0 }), []);
    assert.deepEqual(sceneOf(library, { messages: [typed('i hope so, will you?')] }), [], 'words that are also names');
    assert.deepEqual(sceneOf(null, { messages }), []);
    assert.deepEqual(sceneOf(library), []);
    assert.equal(sceneOf(library, { messages })[0], mara, 'the answer is the library\'s own records');
});

test('a hidden message is not part of the story, and does not use up one of the few messages read', () => {
    const messages = [
        said('Rook waits by the door.'),
        said('Hope was here.', { is_system: true }),
        said('one'), said('two'), said('three'), said('four'), typed('five'),
    ];
    assert.deepEqual(names(sceneOf(library, { messages })), ['Rook']);
    assert.deepEqual(names(sceneOf(library, { messages: [null, { mes: 7 }, said('Will.')] })), ['Will']);
});

test('a kept reader of names is made once for a library, and again when the library changes', () => {
    const scanner = makeSceneScanner();
    const first = scanner(library);
    assert.equal(scanner(library), first);
    const other = normalizeLibrary({ characters: [{ id: 'char_new0000001', name: 'Nyx' }] });
    assert.notEqual(scanner(other), first);
    assert.deepEqual(names(sceneOf(other, { messages: [said('Nyx and Mara.')], scan: scanner(other) })), ['Nyx']);
});

// ─── The chapter in play ───────────────────────────────────────────────────

async function setup({ chat = [], sending = undefined } = {}) {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const characters = makeLibraryStore(disk);
    await characters.save(library);
    let w = makeWorld('W', 1);
    const c = addCampaign(w, 'C', 2); w = c.world;
    const s = addStory(w, c.campaign.id, 'S', 3); w = s.world;
    const made = addChapter(w, c.campaign.id, s.story.id, { title: 'One', players: [jack.id] }, 4);
    w = await store.save(setChapter(made.world, made.chapter.id, { chat: 'One - file' }, 5));
    const ref = chapterRef(w.id, c.campaign.id, s.story.id, made.chapter.id);
    const told = [];
    let open = ref;
    const st = {
        userName: () => 'Dazia',
        async setUserName() {},
        currentRef: () => open,
        chat: { messages: () => chat },
        applyPrompts(play) { told.push(play ? { scene: names(play.scene), turn: play.turn, cast: buildPrompts(play).find(p => p.key === 'dwe-cast').text } : null); },
    };
    let before = '';
    const play = makePlay({
        store, characters, st, nameBefore: { get: () => before, set: (n) => { before = n; } },
        ...(sending === undefined ? {} : { personality: { get: () => sending } }), log: { error() {}, warn() {} },
    });
    return { play, st, told, chat, store, world: w, chapterId: made.chapter.id, setOpen: (r) => { open = r; } };
}

test('the chapter in play knows its scene and whose turn it is, and the prompts are written from them', async () => {
    const t = await setup({ chat: [said('The rain has not stopped.'), typed('I look for Mara.'), said('<say name="Mara" mood="annoyance">"You\'re late."</say> Hope laughs.')] });
    await t.play.sync();
    assert.deepEqual(names(t.play.current().scene), ['Mara Voss', 'Hope']);
    assert.deepEqual(names(t.play.scene()), ['Mara Voss', 'Hope']);
    assert.equal(t.play.current().turn, 1);
    assert.deepEqual(t.play.current().personality, { on: true, quotes: 5 });
    assert.match(t.told.at(-1).cast, /Mara Voss\nPersonality: Dry\.\nThings Mara Voss would say:\n- "You're late\."\n\nHope\nPersonality: Sunny\.$/);

    // the player's new message is not in the chat when SillyTavern starts on a reply; it is by the second call
    await t.play.beforeGeneration('normal');
    assert.deepEqual(t.told.at(-1).scene, ['Mara Voss', 'Hope']);
    t.chat.push(typed('I ask Will what he thinks.'));
    await t.play.beforeGeneration();
    assert.deepEqual(t.told.at(-1).scene, ['Will', 'Mara Voss', 'Hope']);
    assert.equal(t.told.at(-1).turn, 2);
    assert.match(t.told.at(-1).cast, /\n\nWill\nPersonality: Stubborn\.\n\nMara Voss\n/);
});

test('a reply asked for again, or swiped, is written without the reply it takes the place of', async () => {
    const t = await setup({ chat: [said('The bar is quiet.'), typed('I wait.'), said('Rook walks in with Hope.')] });
    await t.play.beforeGeneration('regenerate');
    assert.deepEqual(t.told.at(-1).scene, [], 'the reply being replaced named them; the story before it did not');
    await t.play.beforeGeneration('swipe');
    assert.deepEqual(t.told.at(-1).scene, []);
    await t.play.beforeGeneration('continue');
    assert.deepEqual(t.told.at(-1).scene, ['Rook', 'Hope'], 'a reply being carried on is part of the story');
    t.chat.push(typed('I nod to Hope.'));
    await t.play.beforeGeneration('regenerate');
    assert.deepEqual(t.told.at(-1).scene, ['Hope', 'Rook'], 'the player\'s own message is never the one replaced');
    await t.play.beforeGeneration({ not: 'a word' });
    assert.deepEqual(t.told.at(-1).scene, ['Hope', 'Rook'], 'whatever else an event hands over is ignored');
});

test('the sending choices reach the prompt, as they stand at each reply', async () => {
    let sending = { on: true, quotes: 1 };
    const t = await setup({ chat: [said('Mara waits.')], sending: null });
    const play = makePlay({ store: t.store, characters: { load: async () => library }, st: t.st, nameBefore: { get: () => '', set() {} }, personality: { get: () => sending }, log: { error() {}, warn() {} } });
    await play.beforeGeneration();
    assert.match(t.told.at(-1).cast, /Things Mara Voss would say:/);
    sending = { on: false, quotes: 1 };
    await play.beforeGeneration();
    assert.equal(t.told.at(-1).cast, '', 'switched off: the entry is written empty');
});

test('what a part fetches about who is here is waited for first, each time the prompts are written', async () => {
    const order = [];
    const t = await setup({ chat: [said('Mara waits.')] });
    const applied = t.st.applyPrompts;
    t.st.applyPrompts = (play) => { order.push(play ? `prompts with ${play.memory || 'no memory'}` : 'prompts cleared'); return applied(play); };
    // a part (src/play.js addPart) is handed the chapter in play with its scene already known
    t.play.addPart(async (play) => { await new Promise(r => setTimeout(r, 5)); order.push(`fetched for ${names(play.scene).join(', ')}`); return { memory: 'memory' }; });
    t.play.addPart(() => { throw new Error('a store that is down'); });
    await t.play.sync();
    await t.play.beforeGeneration('normal');
    await t.play.setMarking('names');
    await t.play.refresh();
    assert.deepEqual(order, Array(4).fill(['fetched for Mara Voss', 'prompts with memory']).flat(), 'and one that fails stops nothing');
    t.chat.push(typed('I turn to Rook.'));
    await t.play.beforeGeneration();
    assert.deepEqual(order.slice(-2), ['fetched for Rook, Mara Voss', 'prompts with memory'], 'the part sees the scene the reply is written in');
    t.setOpen(null);
    await t.play.beforeGeneration();
    await t.play.sync();
    assert.deepEqual(order.slice(-2), ['prompts cleared', 'prompts cleared'], 'no chapter in play: nothing to fetch');
});

test('a finished chapter is not in play: no scene, no prompts', async () => {
    const t = await setup({ chat: [said('Mara waits.')] });
    await t.store.update(t.world.id, (w) => finishChapter(w, t.chapterId, {}, 9));
    await t.play.sync();
    assert.equal(t.play.current(), null);
    assert.deepEqual(t.play.scene(), []);
    assert.equal(t.told.at(-1), null);
});
