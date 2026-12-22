import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makeLorebookStore, makeMemoryBooks } from '../src/lorebookStore.js';
import { makeMemoryStore } from '../src/memoryStore.js';
import { makeMemory, booksOver, summaryOf, MAX_PEOPLE } from '../src/memoryRun.js';
import { castPart, standingPart, pastPart, playersPast, playersPastPieces } from '../src/memoryPrompt.js';
import { castPieces, castText, CAST_PARTS } from '../src/castPrompt.js';
import { REGISTRY } from '../src/prompts.js';
import { gather, makePlan } from '../src/promptPlan.js';
import { MARK_KEY } from '../src/memoryPass.js';
import { memoryFileName, partOf, relationWith } from '../src/memory.js';
import * as M from '../src/model.js';
import * as L from '../src/library.js';

const quiet = { error() {}, warn() {}, log() {} };

const ANSWER = {
    history: ['Jack and Mara struck a deal in the cellar.'],
    canon: [{ name: 'The Gilded Eel', kind: 'place', keys: ['Eel'], text: 'A gambling den on the east docks.' }],
    characters: [{ name: 'Mara', facts: ['Mara lost her left eye in the cellar fight.'] }],
    relationships: [{ from: 'Mara', to: 'Jack', now: 'Trusts him with her life.', facts: ['Jack took a blade meant for Mara.'] }],
};

/** A chat of `count` messages: the narrator first, then the player, in turns. */
function talk(count, from = 0) {
    const out = [];
    for (let i = from; i < from + count; i++) {
        out.push(i % 2
            ? { name: 'Jack', is_user: true, mes: `I talk to Mara, line ${i}.` }
            : { name: 'Narrator', is_user: false, mes: `Mara nods. <say name="Mara" mood="joy">"Fine, ${i}."</say>` });
    }
    return out;
}

/** A world with one open chapter played by Jack, a library with Jack, Mara and Renn, and a stand-in SillyTavern. */
async function setup({ answer = ANSWER, messages = 11, people = [], st: stBooks = {} } = {}) {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (v) => { index = { ...index, ...v }; } });
    const characters = makeLibraryStore(disk);
    const source = makeMemoryBooks(stBooks);    // SillyTavern's own lorebooks
    const lorebooks = makeLorebookStore(source, { log: quiet });
    const memories = makeMemoryStore(disk);

    let library = L.emptyLibrary();
    const add = (name, kind) => { const r = L.addCharacter(library, { name, kind }); library = r.library; return r.character; };
    const jack = add('Jack', 'player');
    const mara = add('Mara', 'npc');
    const renn = add('Renn', 'npc');
    const extra = people.map(name => add(name, 'npc'));
    await characters.save(library);

    let world = M.makeWorld('The Eld');
    const c = M.addCampaign(world, 'Bloodwine'); world = c.world;
    const s = M.addStory(world, c.campaign.id, 'Free them'); world = s.world;
    const ch = M.addChapter(world, c.campaign.id, s.story.id, { title: 'The Belt Parcel', players: [jack.id] }); world = ch.world;
    await store.save(world);

    const state = {
        ref: { worldId: world.id, campaignId: c.campaign.id, storyId: s.story.id, chapterId: ch.chapter.id },
        chat: talk(messages),
        meta: {},
        busy: false,
        answer,
        asked: [],
        said: [],
        changedWorlds: [],
        prefs: undefined,
        clock: 1000,
    };
    const st = {
        currentRef: () => state.ref,
        chat: { messages: () => state.chat, busy: () => state.busy },
        meta: (k) => state.meta[k],
        setMeta: (k, v) => { state.meta[k] = JSON.parse(JSON.stringify(v)); },
        ask: async (request) => {
            state.asked.push(request);
            const a = typeof state.answer === 'function' ? await state.answer(request) : state.answer;
            return typeof a === 'string' ? a : JSON.stringify(a);
        },
    };
    const memory = makeMemory({
        store, characters, memories, books: booksOver(lorebooks), st,
        prefs: { get: () => state.prefs, set: (v) => { state.prefs = v; } },
        say: (text, review) => state.said.push({ text, review: !!review }),
        worldChanged: (id) => state.changedWorlds.push(id),
        wait: async () => {}, now: () => state.clock++, log: quiet,
    });
    const canonBook = async () => {
        const line = (await lorebooks.list()).find(b => b.canonOf === s.story.id);
        return line ? lorebooks.load(line.id) : null;
    };
    const memoryOf = async (character) => partOf(await memories.load(character.id), c.campaign.id);
    return { disk, store, characters, source, lorebooks, memories, memory, st, state, world, campaign: c.campaign, story: s.story, chapter: ch.chapter, jack, mara, renn, extra, canonBook, memoryOf };
}

const mark = (t) => t.state.meta[MARK_KEY];

// ─── A pass, start to finish ───────────────────────────────────────────────

test('after enough messages one request is sent, and what it finds is filed in its two homes', async () => {
    const t = await setup();
    assert.deepEqual(t.memory.view(), { on: true, every: 10, read: 20, running: false, last: null, chapter: true, left: 0 });
    await t.memory.afterReply();

    assert.equal(t.state.asked.length, 1, 'one request does it all');
    const { system, prompt, maxTokens } = t.state.asked[0];
    assert.ok(system.includes('"relationships"') && maxTokens > 0);
    assert.match(prompt, /STORY: Free them\nCHAPTER: The Belt Parcel/);
    assert.match(prompt, /Jack \(played by the user\)/);
    assert.match(prompt, /\nMara\n {2}On record: nothing yet\./, 'Mara is named in the messages, so she is asked about');
    assert.doesNotMatch(prompt, /Renn/, 'Renn is not in these messages');
    assert.match(prompt, /line 9\./);
    assert.doesNotMatch(prompt, /Fine, 10\./, 'the newest reply is left out: it can still be swiped');

    // With the character: a file of her own, in this campaign's part.
    const part = await t.memoryOf(t.mara);
    assert.deepEqual(part.facts.map(f => [f.text, f.by, f.label, f.src.ch]), [['Mara lost her left eye in the cellar fight.', 'pass', 'Free them, The Belt Parcel', t.chapter.id]]);
    assert.equal(part.label, 'The Eld › Bloodwine');
    const withJack = relationWith(part, t.jack.id);
    assert.equal(withJack.now, 'Trusts him with her life.');
    assert.deepEqual(withJack.facts.map(f => f.text), ['Jack took a blade meant for Mara.']);
    assert.ok(t.disk.files.has(memoryFileName(t.mara.id)));
    assert.ok(!t.disk.files.has(memoryFileName(t.jack.id)), 'nothing was said of Jack, so he has no file');
    const library = await t.characters.load();
    assert.equal(JSON.stringify(library).includes('cellar fight'), false, 'the library file is not touched');

    // With the story: its Canon lorebook, made now, marked and attached.
    const book = await t.canonBook();
    assert.equal(book.name, 'Canon - Free them', 'a real book in SillyTavern, named after the story');
    assert.deepEqual(t.source.names(), ['Canon - Free them']);
    assert.deepEqual(t.source.record('Canon - Free them').extensions.dwe.canonOf, t.story.id, 'marked inside its own file as this story\'s');
    assert.deepEqual(book.entries.map(e => [e.title, e.always, e.order]), [['History: The Belt Parcel', true, 200], ['The Gilded Eel', false, 100]]);
    assert.equal(book.entries[0].content, 'What has happened so far in "The Belt Parcel":\n- Jack and Mara struck a deal in the cellar.');
    assert.deepEqual(book.entries[1].keys, ['The Gilded Eel', 'Eel']);
    const world = await t.store.load(t.world.id);
    assert.deepEqual(world.campaigns[0].stories[0].lorebooks, [book.id], 'the story\'s chapters use it from now on');
    assert.deepEqual(world.lorebooks, [], 'the world and the campaign are left alone');
    assert.deepEqual(t.state.changedWorlds, [t.world.id]);

    // With the chat: how far it has read, and what it filed, to look over.
    assert.equal(mark(t).upTo, 10);
    assert.equal(mark(t).history, book.entries[0].id);
    assert.equal(mark(t).passes.length, 1);
    assert.deepEqual([mark(t).passes[0].from, mark(t).passes[0].to, mark(t).passes[0].byHand], [1, 10, false]);
    assert.deepEqual(mark(t).passes[0].items.map(i => i.kind).sort(), ['between', 'canon', 'fact', 'history', 'standing']);

    assert.deepEqual(t.state.said, [{ text: 'Memory noted 1 history line, 1 canon entry, 1 character fact and 2 relationship changes.', review: true }]);
    const view = t.memory.view();
    assert.deepEqual([view.running, view.last.ok, view.last.counts.all, view.left], [false, true, 5, 10]);
});

test('a story\'s Canon book never takes the name of a book SillyTavern already has, and is found by its mark whatever it is called', async () => {
    const theirs = { entries: { 0: { uid: 0, key: ['x'], comment: 'Theirs', content: 'A book of the person\'s own that happens to have the name.' } } };
    const t = await setup({ st: { 'Canon - Free them': theirs } });
    await t.memory.afterReply();
    assert.deepEqual(t.source.names(), ['Canon - Free them', 'Canon - Free them (2)']);
    assert.deepEqual(t.source.record('Canon - Free them'), theirs, 'the book that was there is not touched');
    assert.deepEqual((await t.store.load(t.world.id)).campaigns[0].stories[0].lorebooks, ['Canon - Free them (2)']);
    assert.equal((await t.canonBook()).name, 'Canon - Free them (2)');

    // Renamed in SillyTavern's own editor: the story's link still says the old name, but the mark is in the book.
    t.source.data.set('The story so far', t.source.data.get('Canon - Free them (2)'));
    t.source.data.delete('Canon - Free them (2)');
    t.lorebooks.refresh();
    t.state.chat = talk(21);
    t.state.answer = { ...ANSWER, history: ['The Watch raided the Eel.'], canon: [] };
    await t.memory.afterReply();
    assert.deepEqual(t.source.names(), ['Canon - Free them', 'The story so far'], 'no second Canon book is started');
    const book = await t.lorebooks.load('The story so far');
    assert.deepEqual(book.entries.map(e => e.title), ['History: The Belt Parcel', 'The Gilded Eel']);
    assert.match(book.entries[0].content, /struck a deal in the cellar\.\n- The Watch raided the Eel\.$/, 'and the history carries on in it');

    // Something the first pass filed is put right in the book as it is called now.
    const item = mark(t).passes[0].items.find(i => i.kind === 'canon');
    assert.equal(item.book, 'Canon - Free them (2)', 'the list remembers the name it had then');
    assert.equal(await t.memory.fix(item.id, 'The Gilded Eel is a tea house.'), true);
    assert.equal((await t.lorebooks.load('The story so far')).entries[1].content, 'The Gilded Eel is a tea house.');
    assert.deepEqual(t.source.record('Canon - Free them'), theirs);
});

test('no request is sent before one is due, while it is switched off, or with no chapter open', async () => {
    const early = await setup({ messages: 9 });
    await early.memory.afterReply();
    assert.equal(early.state.asked.length, 0);
    assert.equal(early.memory.view().left, 2);

    const off = await setup();
    off.memory.set({ on: false });
    await off.memory.afterReply();
    assert.equal(off.state.asked.length, 0);
    assert.deepEqual(off.state.prefs, { on: false, every: 10, read: 20 });

    const away = await setup();
    away.state.ref = null;
    await away.memory.afterReply();
    assert.equal(away.state.asked.length, 0);
    assert.deepEqual([away.memory.view().chapter, away.memory.view().left, away.memory.passes()], [false, null, null]);

    const busy = await setup();
    busy.state.busy = true;
    await busy.memory.afterReply();
    assert.equal(busy.state.asked.length, 0, 'another reply is being written: the pass waits for it');
});

test('a finished chapter is never read', async () => {
    const t = await setup();
    await t.store.update(t.world.id, (w) => M.finishChapter(w, t.chapter.id));
    await t.memory.afterReply();
    assert.equal(t.state.asked.length, 0);
    assert.equal(mark(t), undefined);
});

test('the next pass is told what is already on record, and adds to the same entries', async () => {
    const t = await setup();
    await t.memory.afterReply();
    t.state.chat.push(...talk(10, 11).map(m => (m.is_user ? { ...m, mes: `${m.mes} We head to the Eel.` } : m)));
    t.state.answer = {
        history: ['The Watch raided the Eel.'],
        canon: [{ name: 'The Gilded Eel', kind: 'place', keys: [], text: 'A gambling den on the east docks, raided by the Watch.' }],
        characters: [{ name: 'Mara', facts: ['Mara lost her left eye in the cellar fight.', 'Mara owes the Watch a favour.'] }],
        relationships: [{ from: 'Mara', to: 'Jack', facts: ['Jack hid Mara from the Watch.'] }],
    };
    await t.memory.afterReply();
    assert.equal(t.state.asked.length, 2);
    const { prompt } = t.state.asked[1];
    assert.match(prompt, /On record:\n {2}- Mara lost her left eye in the cellar fight\./);
    assert.match(prompt, /With Jack: Trusts him with her life\.\n {4}- Jack took a blade meant for Mara\./);
    assert.match(prompt, /History so far, the latest last:\n- Jack and Mara struck a deal in the cellar\./);
    assert.match(prompt, /Canon entries these messages touch:\n- The Gilded Eel: A gambling den on the east docks\./);
    assert.match(prompt, /line 1\./, 'reads the last 20, so it sees the ten before as well');

    const part = await t.memoryOf(t.mara);
    assert.deepEqual(part.facts.map(f => f.text), ['Mara lost her left eye in the cellar fight.', 'Mara owes the Watch a favour.'], 'a fact said again is kept once');
    const withJack = relationWith(part, t.jack.id);
    assert.equal(withJack.now, 'Trusts him with her life.', 'no new standing was given, so the old one holds');
    assert.equal(withJack.facts.length, 2);
    const book = await t.canonBook();
    assert.equal(book.entries.length, 2);
    assert.deepEqual(book.entries[0].content.split('\n').slice(1), ['- Jack and Mara struck a deal in the cellar.', '- The Watch raided the Eel.']);
    assert.equal(book.entries[1].content, 'The Gilded Eel: A gambling den on the east docks, raided by the Watch.');
    assert.equal((await t.lorebooks.list()).length, 1, 'still one Canon book');
    assert.deepEqual([mark(t).upTo, mark(t).passes.length], [20, 2]);
    const second = mark(t).passes[1].items;
    assert.equal(second.find(i => i.kind === 'canon').before, 'The Gilded Eel: A gambling den on the east docks.');
    assert.equal(second.some(i => i.kind === 'standing'), false);
});

test('someone who is not in the Workshop gets no character memory, and a Workshop character gets no canon entry', async () => {
    const t = await setup({ answer: {
        history: [],
        canon: [
            { name: 'Mara', kind: 'person', keys: ['Mara'], text: 'Mara runs the cellar under the Eel.' },
            { name: 'Old Tam', kind: 'person', keys: [], text: 'Old Tam keeps the door of the Eel.' },
        ],
        characters: [{ name: 'Old Tam', facts: ['Old Tam lost a finger.'] }],
        relationships: [
            { from: 'Mara', to: 'Old Tam', now: 'Pays him.' },
            { from: 'Mara', to: 'Mara', now: 'Likes herself.' },
        ],
    } });
    await t.memory.afterReply();
    const part = await t.memoryOf(t.mara);
    assert.deepEqual(part.facts.map(f => f.text), ['Mara runs the cellar under the Eel.'], 'what was said of Mara went with Mara');
    assert.deepEqual(part.relations, []);
    const book = await t.canonBook();
    assert.deepEqual(book.entries.map(e => e.title), ['Old Tam'], 'Old Tam is only in the Canon book');
    assert.equal(t.memory.view().last.skipped, 3, 'a fact and two relationships had nowhere to go');
    assert.deepEqual([...t.disk.files.keys()].filter(k => k.startsWith('dwe-memory-')), [memoryFileName(t.mara.id)]);
});

test('a pass is asked about the players first and no more than twelve people', async () => {
    const names = Array.from({ length: 14 }, (_, i) => `Guest${String.fromCharCode(65 + i)}`);
    const t = await setup({ people: names, answer: { history: [], canon: [], characters: [], relationships: [] } });
    t.state.chat = talk(11).map((m, i) => (i === 0 ? { ...m, mes: `${m.mes} ${names.join(', ')} are all here.` } : m));
    await t.memory.afterReply();
    const block = t.state.asked[0].prompt.split('ALREADY ON RECORD')[0];
    assert.equal((block.match(/On record:/g) || []).length, MAX_PEOPLE);
    assert.ok(block.indexOf('Jack (played by the user)') < block.indexOf('Mara'));
    assert.deepEqual(t.state.said, [], 'nothing found, nothing said');
    assert.equal(mark(t).upTo, 10);
    assert.equal(mark(t).passes.length, 0, 'an empty pass leaves nothing to look over');
    assert.equal(await t.canonBook(), null, 'and no book is made for nothing');
});

// ─── When a pass goes wrong ────────────────────────────────────────────────

test('a pass that fails says so once, files nothing, and is tried again as the story goes on', async () => {
    const t = await setup({ answer: () => { throw new Error('offline'); } });
    await t.memory.afterReply();
    assert.equal(t.state.asked.length, 1);
    assert.deepEqual(t.state.said, [{ text: 'Memory was not updated: the model could not be reached. It will be tried again as the story goes on.', review: false }]);
    assert.equal(mark(t), undefined, 'nothing is marked as read');
    assert.deepEqual([t.memory.view().last.ok, t.memory.view().last.why], [false, 'the model could not be reached']);

    await t.memory.afterReply();
    assert.equal(t.state.asked.length, 1, 'not again until the story has moved on');
    t.state.chat.push(...talk(2, 11));
    await t.memory.afterReply();
    assert.equal(t.state.asked.length, 2, 'two messages on, it is tried again');
    t.state.chat.push(...talk(2, 13));
    await t.memory.afterReply();
    assert.equal(t.state.asked.length, 3);
    assert.equal(t.state.said.length, 1, 'only the first failure in a row is announced');

    // Three in a row: now only at the usual pace.
    t.state.chat.push(...talk(2, 15));
    await t.memory.afterReply();
    assert.equal(t.state.asked.length, 3);
    t.state.chat.push(...talk(8, 17));
    t.state.answer = ANSWER;
    await t.memory.afterReply();
    assert.equal(t.state.asked.length, 4);
    assert.equal(t.memory.view().last.ok, true);
    assert.equal(mark(t).upTo, 24);
    assert.equal(t.state.said.length, 2);
});

test('an answer that is not the JSON asked for, or no answer at all, files nothing', async () => {
    const odd = await setup({ answer: 'I would rather continue the story: Mara smiled.' });
    await odd.memory.afterReply();
    assert.match(odd.state.said[0].text, /the model's answer was not in the form asked for/);
    assert.equal(mark(odd), undefined);
    assert.equal(await odd.canonBook(), null);

    const silent = await setup({ answer: '   ' });
    await silent.memory.afterReply();
    assert.match(silent.state.said[0].text, /the model gave no answer/);
});

test('an answer that comes after another chat was opened is thrown away', async () => {
    const t = await setup();
    t.state.answer = () => { t.state.ref = { ...t.state.ref, chapterId: 'ch_another001' }; t.state.meta = {}; return ANSWER; };
    await t.memory.afterReply();
    assert.equal(t.state.asked.length, 1);
    assert.deepEqual(t.state.meta, {}, 'the other chat\'s mark is not written');
    assert.equal(await t.canonBook(), null);
    assert.equal(t.disk.files.has(memoryFileName(t.mara.id)), false);
    assert.match(t.state.said[0].text, /another chat was opened before the answer came/);
});

test('a character whose memory file cannot be read is left alone, and the rest is still filed', async () => {
    const t = await setup();
    t.disk.files.set(memoryFileName(t.mara.id), '{ this is not JSON');
    await t.memory.afterReply();
    assert.equal(t.disk.files.get(memoryFileName(t.mara.id)), '{ this is not JSON', 'never written over');
    assert.equal((await t.canonBook()).entries.length, 2);
    assert.equal(mark(t).upTo, 10, 'the messages are not read a second time');
    assert.deepEqual([t.memory.view().last.ok, t.memory.view().last.why], [false, 'some of what it found could not be saved']);
    assert.match(t.state.said[0].text, /could not be saved/);
});

test('two passes never run at once', async () => {
    const t = await setup();
    let release;
    t.state.answer = () => new Promise((resolve) => { release = () => resolve(ANSWER); });
    const first = t.memory.afterReply();
    await new Promise(r => setTimeout(r, 5));
    assert.equal(t.memory.view().running, true);
    assert.deepEqual(await t.memory.runNow(), { ran: false, why: 'running' });
    release();
    await first;
    assert.equal(t.state.asked.length, 1);
    assert.equal(t.memory.view().running, false);
});

// ─── By hand ───────────────────────────────────────────────────────────────

test('"Update now" reads the latest messages at once, the newest reply included, even when switched off', async () => {
    const t = await setup({ messages: 5 });
    t.memory.set({ on: false });
    const seen = [];
    t.memory.watch(() => seen.push(t.memory.view().running));
    assert.deepEqual(await t.memory.runNow(), { ran: true, why: '' });
    assert.match(t.state.asked[0].prompt, /Fine, 4\./);
    assert.deepEqual([mark(t).upTo, mark(t).passes[0].byHand, mark(t).passes[0].from, mark(t).passes[0].to], [5, true, 1, 5]);
    assert.deepEqual(seen, [true, false], 'the screen is told when it starts and when it ends');

    t.state.answer = { history: [], canon: [], characters: [], relationships: [] };
    await t.memory.runNow();
    assert.equal(t.state.said[t.state.said.length - 1].text, 'Memory read the latest messages and found nothing new to note.');

    const empty = await setup({ messages: 0 });
    assert.deepEqual(await empty.memory.runNow(), { ran: false, why: 'not-due' });
});

// ─── Looking over what a pass filed ────────────────────────────────────────

test('each thing a pass filed can be reworded where it was filed', async () => {
    const t = await setup();
    await t.memory.afterReply();
    const items = t.memory.passes()[0].items;
    const of = (kind) => items.find(i => i.kind === kind);

    assert.equal(await t.memory.fix(of('fact').id, 'Mara lost her RIGHT eye in the cellar fight.'), true);
    assert.equal(await t.memory.fix(of('standing').id, 'Owes him her life and resents it.'), true);
    assert.equal(await t.memory.fix(of('between').id, 'Jack took a bullet meant for Mara.'), true);
    assert.equal(await t.memory.fix(of('history').id, 'Jack and Mara struck a deal on the roof.'), true);
    assert.equal(await t.memory.fix(of('canon').id, 'The Gilded Eel is a tea house on the east docks.'), true);

    const part = await t.memoryOf(t.mara);
    assert.deepEqual(part.facts.map(f => [f.text, f.by]), [['Mara lost her RIGHT eye in the cellar fight.', 'you']]);
    const withJack = relationWith(part, t.jack.id);
    assert.deepEqual([withJack.now, withJack.nowBy], ['Owes him her life and resents it.', 'you']);
    assert.deepEqual(withJack.facts.map(f => f.text), ['Jack took a bullet meant for Mara.']);
    const book = await t.canonBook();
    assert.equal(book.entries[0].content, 'What has happened so far in "The Belt Parcel":\n- Jack and Mara struck a deal on the roof.');
    assert.equal(book.entries[1].content, 'The Gilded Eel is a tea house on the east docks.');

    const after = t.memory.passes()[0].items;
    assert.deepEqual(after.map(i => i.state), ['changed', 'changed', 'changed', 'changed', 'changed']);
    assert.equal(after.find(i => i.kind === 'history').text, 'Jack and Mara struck a deal on the roof.');

    assert.equal(await t.memory.fix(of('history').id, 'Jack and Mara struck a deal in the attic.'), true, 'and reworded again, from what it says now');
    assert.match((await t.canonBook()).entries[0].content, /in the attic\.$/);
    assert.equal(await t.memory.fix(of('fact').id, '   '), false, 'empty words change nothing');
    assert.equal(await t.memory.fix('mi_missing001', 'x'), false);
});

test('each thing a pass filed can be taken out again, and what was there before comes back', async () => {
    const t = await setup();
    await t.memory.afterReply();
    t.state.chat.push(...talk(10, 11).map(m => (m.is_user ? { ...m, mes: `${m.mes} We head to the Eel.` } : m)));
    t.state.answer = {
        history: ['The Watch raided the Eel.'],
        canon: [{ name: 'The Gilded Eel', kind: 'place', keys: [], text: 'A burnt-out shell.' }, { name: 'The Watch', kind: 'group', keys: [], text: 'The city guard.' }],
        characters: [{ name: 'Mara', facts: ['Mara owes the Watch a favour.'] }],
        relationships: [{ from: 'Mara', to: 'Jack', now: 'Hates him.', facts: ['Jack sold Mara out.'] }],
    };
    await t.memory.afterReply();
    const items = t.memory.passes()[0].items;    // the newest pass comes first
    assert.equal(items.length, 6);
    for (const item of items) assert.equal(await t.memory.drop(item.id), true, item.kind);

    const part = await t.memoryOf(t.mara);
    assert.deepEqual(part.facts.map(f => f.text), ['Mara lost her left eye in the cellar fight.']);
    const withJack = relationWith(part, t.jack.id);
    assert.deepEqual([withJack.now, withJack.nowBy], ['Trusts him with her life.', 'pass'], 'the standing from the pass before is back');
    assert.deepEqual(withJack.facts.map(f => f.text), ['Jack took a blade meant for Mara.']);
    const book = await t.canonBook();
    assert.deepEqual(book.entries.map(e => e.title), ['History: The Belt Parcel', 'The Gilded Eel'], 'the entry this pass made is gone');
    assert.equal(book.entries[1].content, 'The Gilded Eel: A gambling den on the east docks.', 'the entry it changed says what it said before');
    assert.deepEqual(book.entries[0].content.split('\n').slice(1), ['- Jack and Mara struck a deal in the cellar.']);

    assert.deepEqual(t.memory.passes()[0].items.map(i => i.state), Array(6).fill('removed'));
    assert.equal(await t.memory.drop(items[0].id), false, 'what is out can\'t be taken out twice');
    assert.equal(await t.memory.fix(items[0].id, 'x'), false);
    assert.deepEqual(t.memory.passes()[1].items.map(i => i.state), Array(5).fill(''), 'the pass before is untouched');
});

// ─── Telling the AI ────────────────────────────────────────────────────────

test('before a reply, the memory of everyone in the scene is read, and each is told how they stand with the others there', async () => {
    const t = await setup();
    await t.memory.afterReply();
    const play = { campaign: t.campaign, players: [t.jack], scene: [t.mara, t.jack] };
    play.memory = await t.memory.inScene(play);
    assert.deepEqual([...play.memory.keys()].sort(), [t.jack.id, t.mara.id].sort());
    assert.equal(castPart(t.mara, play), 'With Jack: Trusts him with her life. Jack took a blade meant for Mara.\nTheir past: Mara lost her left eye in the cellar fight.');
    assert.equal(castPart(t.jack, play), '', 'nothing is on record for Jack');
    assert.equal(castPart(t.renn, play), '');

    // Renn walks in: Mara has nothing on him, and what she has on Jack is not told when Jack is not there.
    const alone = { campaign: t.campaign, players: [], scene: [t.mara, t.renn] };
    alone.memory = await t.memory.inScene(alone);
    assert.equal(castPart(t.mara, alone), 'Their past: Mara lost her left eye in the cellar fight.');

    // Another campaign keeps its own history.
    const elsewhere = { campaign: { id: 'c_nightcity1' }, players: [t.jack], scene: [t.mara] };
    elsewhere.memory = await t.memory.inScene(elsewhere);
    assert.equal(castPart(t.mara, elsewhere), '');

    assert.equal(castPart(t.mara, null), '');
    assert.equal((await t.memory.inScene(null)).size, 0);

    // In the cast prompt it is two parts of a character's block, both under "relationships": how they stand with the others, then their past.
    assert.deepEqual([standingPart, pastPart].map(p => [p.key, p.section, typeof p.rule]), [['relationships', 'relationships', 'string'], ['past', 'relationships', 'string']]);
    assert.ok(CAST_PARTS.includes(standingPart) && CAST_PARTS.indexOf(pastPart) === CAST_PARTS.indexOf(standingPart) + 1);
    assert.equal(standingPart.build(t.mara, play), 'With Jack: Trusts him with her life. Jack took a blade meant for Mara.');
    assert.equal(pastPart.build(t.mara, play), 'Their past: Mara lost her left eye in the cellar fight.');
    assert.equal([standingPart.build(t.mara, play), pastPart.build(t.mara, play)].join('\n'), castPart(t.mara, play));
    assert.equal(standingPart.build(t.mara, alone), '');
    assert.equal(pastPart.build(t.jack, play), '');
    assert.match(castText(play), /^Notes on characters[^\n]*"With" lines[^\n]*"Their past"[^\n]*\n\nMara\nWith Jack: Trusts him with her life\. Jack took a blade meant for Mara\.\nTheir past: Mara lost her left eye in the cellar fight\.$/);
    assert.deepEqual(castPieces(play).filter(p => p.part).map(p => [p.part, p.section, p.rank]), [['relationships', 'relationships', undefined], ['past', 'relationships', 2]]);
});

test('when memory is over its share of the prompt, how people stand with each other is kept longest and the cast\'s past goes first', async () => {
    const t = await setup({ answer: {
        history: [], canon: [],
        characters: [
            { name: 'Mara', facts: ['Mara lost her left eye in the cellar fight.'] },
            { name: 'Renn', facts: ['Renn was thrown out of the Watch.'] },
            { name: 'Jack', facts: ['Jack owns the Gilded Eel now.'] },
        ],
        relationships: [
            { from: 'Mara', to: 'Jack', now: 'Trusts him with her life.', facts: [] },
            { from: 'Renn', to: 'Jack', now: 'Wants him gone.', facts: [] },
        ],
    } });
    t.state.chat[8].mes = 'Renn steps out of the dark beside Mara.';
    await t.memory.afterReply();
    const play = { world: { name: 'W' }, campaign: t.campaign, story: { name: 'S' }, chapter: { title: 'One' }, players: [t.jack], scene: [t.mara, t.renn] };
    play.memory = await t.memory.inScene(play);
    const mine = REGISTRY.filter(e => ['dwe-cast', 'dwe-player-past'].includes(e.key));
    assert.deepEqual(mine.map(e => e.section), ['personality', 'relationships'], 'the players\' past names its section, so it is not counted as "everything else"');
    const sizeOf = (text) => text.length;
    const fit = (room) => makePlan(gather(play, mine), { sizeOf, room: { relationships: room } });
    const text = (plan, key) => plan.prompts.find(p => p.key === key).text;
    const states = (plan) => Object.fromEntries(plan.pieces.filter(p => p.section === 'relationships' && !p.head).map(p => [p.label, p.state]));

    const all = fit(10000);
    assert.match(text(all, 'dwe-cast'), /\n\nMara\nWith Jack: Trusts him with her life\.\nTheir past: Mara lost her left eye in the cellar fight\.\n\nRenn\nWith Jack: Wants him gone\.\nTheir past: Renn was thrown out of the Watch\.$/);
    assert.equal(text(all, 'dwe-player-past'), 'What has happened to the player characters earlier in this campaign. Keep it true:\n- Jack: Jack owns the Gilded Eel now.');
    assert.deepEqual(states(all), { 'Mara: relationships': 'sent', 'Mara: past': 'sent', 'Renn: relationships': 'sent', 'Renn: past': 'sent', 'Jack: past': 'sent' });
    assert.equal(all.pieces.filter(p => p.section === 'other').length, 0, 'nothing of memory falls under "everything else"');

    // One line short of everything: the past of whoever was named longest ago is what goes.
    const used = (plan) => plan.sections.find(s => s.id === 'relationships').used;
    assert.deepEqual(states(fit(used(all) - 10)), { 'Mara: relationships': 'sent', 'Mara: past': 'sent', 'Renn: relationships': 'sent', 'Renn: past': 'out', 'Jack: past': 'sent' });

    // Room for the standing lines and the players' past, and no more: the cast's own past is what goes.
    const sum = (pieces) => pieces.reduce((total, p) => total + p.size, 0);
    const players = all.pieces.filter(p => p.key === 'dwe-player-past');
    const withoutCastPast = fit(sum(all.pieces.filter(p => p.label.endsWith(': relationships') || (p.head && p.key === 'dwe-cast' && p.section === 'relationships'))) + sum(players) + 5);
    assert.deepEqual(states(withoutCastPast), { 'Mara: relationships': 'sent', 'Mara: past': 'out', 'Renn: relationships': 'sent', 'Renn: past': 'out', 'Jack: past': 'sent' });
    assert.match(text(withoutCastPast, 'dwe-cast'), /\n\nMara\nWith Jack: Trusts him with her life\.\n\nRenn\nWith Jack: Wants him gone\.$/);
    assert.match(text(withoutCastPast, 'dwe-player-past'), /- Jack: Jack owns the Gilded Eel now\.$/);

    // Less still: the players' past goes next, heading and all, and the standing lines are the last to go.
    const standing = all.pieces.filter(p => p.label.endsWith(': relationships'));
    const names = all.pieces.filter(p => p.head && ['Mara', 'Renn'].includes(p.label));
    const onlyStanding = fit(sum([...standing, ...names]) + 5);
    assert.deepEqual(states(onlyStanding), { 'Mara: relationships': 'sent', 'Mara: past': 'out', 'Renn: relationships': 'sent', 'Renn: past': 'out', 'Jack: past': 'out' });
    assert.equal(text(onlyStanding, 'dwe-player-past'), '', 'a heading is never left with nothing under it');

    // And with room for one character only, it is the one named most recently.
    const one = fit(standing[0].size + names[0].size + 5);
    assert.match(text(one, 'dwe-cast'), /\n\nMara\nWith Jack: Trusts him with her life\.$/);
    assert.doesNotMatch(text(one, 'dwe-cast'), /Renn/);
});

test('the player characters\' own past is told in a prompt of its own, and never how they feel', async () => {
    const t = await setup({ answer: {
        history: [], canon: [],
        characters: [{ name: 'Jack', facts: ['Jack lost two fingers to the Watch.', 'Jack owns the Gilded Eel now.'] }],
        relationships: [{ from: 'Jack', to: 'Mara', now: 'Is falling for her.', facts: ['Jack lied to Mara about the parcel.'] }],
    } });
    await t.memory.afterReply();
    const play = { campaign: t.campaign, players: [t.jack], scene: [t.mara] };
    assert.equal(playersPast(play), '', 'nothing until the memory has been read');
    play.memory = await t.memory.inScene(play);
    assert.equal(playersPast(play), 'What has happened to the player characters earlier in this campaign. Keep it true:\n- Jack: Jack lost two fingers to the Watch. Jack owns the Gilded Eel now.');
    assert.doesNotMatch(playersPast(play), /falling|lied/, 'how the player character stands with anyone is the player\'s to play');
    assert.equal(playersPast({ campaign: t.campaign, players: [], scene: [t.mara] }), '');
    assert.equal(playersPast(null), '');
    // As pieces: a heading, and a line for each player, each a list item so it is sent whole or not at all.
    assert.deepEqual(playersPastPieces(play).map(p => [Boolean(p.head), p.label, p.text.slice(0, 7)]), [[true, 'About the players\' past', 'What ha'], [false, 'Jack: past', '- Jack:']]);
    assert.deepEqual(playersPastPieces(null), []);
});

test('a character\'s memory that cannot be read tells nothing and stops nothing', async () => {
    const t = await setup();
    t.disk.files.set(memoryFileName(t.mara.id), 'broken');
    const play = { campaign: t.campaign, players: [t.jack], scene: [t.mara] };
    play.memory = await t.memory.inScene(play);
    assert.equal(castPart(t.mara, play), '');
});

// ─── Small things ──────────────────────────────────────────────────────────

test('the settings are kept as the person set them, within bounds', async () => {
    const t = await setup();
    let told = 0;
    t.memory.watch(() => { told += 1; });
    t.memory.set({ every: 6, read: 4 });
    assert.deepEqual(t.memory.settings(), { on: true, every: 6, read: 6 });
    assert.deepEqual(t.state.prefs, { on: true, every: 6, read: 6 });
    assert.equal(told, 1);
    assert.equal(t.memory.view().left, 0);
});

test('what a pass noted is said in a few words', () => {
    assert.equal(summaryOf({ history: 0, canon: 0, facts: 0, relationships: 0 }), 'nothing new');
    assert.equal(summaryOf({ history: 2, canon: 0, facts: 0, relationships: 0 }), '2 history lines');
    assert.equal(summaryOf({ history: 1, canon: 2, facts: 0, relationships: 0 }), '1 history line and 2 canon entries');
    assert.equal(summaryOf({ history: 1, canon: 1, facts: 3, relationships: 1 }), '1 history line, 1 canon entry, 3 character facts and 1 relationship change');
});

test('reading to the end of a chapter goes a page at a time, with a state for each page', async () => {
    const t = await setup({ messages: 4 });
    t.state.chat = talk(40).map(m => ({ ...m, mes: `${m.mes} ${'z'.repeat(2000)}` }));
    const steps = [];
    const got = await t.memory.catchUp({ onStep: (s) => steps.push(s) });
    assert.equal(got.ran, true);
    assert.ok(got.pages >= 3, `${got.pages} pages`);
    assert.equal(t.state.asked.length, got.pages, 'one request a page');
    assert.deepEqual(steps.at(-1), Array(got.pages).fill('done'));
    assert.ok(steps.some(s => s.includes('run')));
    assert.match(t.state.asked.at(-1).prompt, /Fine, 38\./, 'the last page reads to the end');
    assert.equal(mark(t).upTo, 40, 'memory has read the whole chapter');
});

test('a page that fails stops the reading and says which', async () => {
    const t = await setup({ messages: 4 });
    t.state.chat = talk(40).map(m => ({ ...m, mes: `${m.mes} ${'z'.repeat(2000)}` }));
    let n = 0;
    t.state.answer = () => { n++; if (n === 2) throw new Error('lost'); return ANSWER; };
    const steps = [];
    const got = await t.memory.catchUp({ onStep: (s) => steps.push(s) });
    assert.equal(got.ran, false);
    assert.deepEqual(steps.at(-1).slice(0, 3), ['done', 'failed', 'skipped']);
});
