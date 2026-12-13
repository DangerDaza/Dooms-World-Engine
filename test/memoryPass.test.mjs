import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/memoryPass.js';
import * as C from '../src/canonBook.js';
import * as R from '../src/memoryReview.js';
import { MAX_FACT, MAX_NOW } from '../src/memory.js';
import { findEntry, indexEntryOf, normalizeBook, updateEntry } from '../src/lorebooks.js';

let n = 0;
const rnd = () => ((n++ * 104729) % 36) / 36;

const said = (i) => ({ name: 'Jack', is_user: true, mes: `I say line ${i}.` });
const told = (i) => ({ name: 'Narrator', is_user: false, mes: `The narrator tells line ${i}.` });
/** A chat of `count` messages that starts with the narrator and takes turns. */
const chat = (count) => Array.from({ length: count }, (_, i) => (i % 2 ? said(i) : told(i)));

// ─── Settings and when a pass is due ───────────────────────────────────────

test('the settings start switched on, every 10 messages reading the last 20', () => {
    assert.deepEqual(P.normalizeSettings(undefined), { on: true, every: 10, read: 20 });
    assert.deepEqual(P.normalizeSettings({ on: false }), { on: false, every: 10, read: 20 });
    assert.deepEqual(P.normalizeSettings({ on: 'yes', every: '6', read: '14' }), { on: false, every: 6, read: 14 });
});

test('a pass never reads fewer messages than it waits for, and the numbers stay in bounds', () => {
    assert.deepEqual(P.normalizeSettings({ every: 30, read: 12 }), { on: true, every: 30, read: 30 });
    assert.deepEqual(P.normalizeSettings({ every: 0, read: -4 }), { on: true, every: P.MIN_EVERY, read: P.MIN_EVERY });
    assert.deepEqual(P.normalizeSettings({ every: 9999, read: 9999 }), { on: true, every: P.MAX_EVERY, read: P.MAX_READ });
    assert.deepEqual(P.normalizeSettings({ every: 'lots', read: '' }), { on: true, every: 10, read: 20 });
    assert.deepEqual(P.normalizeSettings({ every: 40 }), { on: true, every: 40, read: 40 }, 'the reading grows with the waiting when it was never set');
});

test('the newest reply is not settled until the player answers it', () => {
    assert.equal(P.settledCount([]), 0);
    assert.equal(P.settledCount(chat(11)), 10, 'the eleventh is a reply that can still be swiped');
    assert.equal(P.settledCount(chat(12)), 12, 'the player wrote last');
    assert.equal(P.settledCount(chat(11), true), 11, 'asked for by hand: everything');
});

test('a pass is due once enough settled messages have come since the last one', () => {
    const settings = P.normalizeSettings({ every: 10, read: 20 });
    const fresh = P.normalizeMark(undefined);
    assert.equal(P.rangeDue(fresh, chat(9), settings), null);
    assert.equal(P.rangeDue(fresh, [...chat(9), told(9)], settings), null, 'ten messages, but the tenth is a reply still open to a swipe');
    assert.deepEqual(P.rangeDue(fresh, chat(10), settings), { from: 0, to: 10 }, 'the player wrote the tenth');
    assert.deepEqual(P.rangeDue(fresh, chat(11), settings), { from: 0, to: 10 }, 'the eleventh is left for the next pass');
    const read10 = P.normalizeMark({ upTo: 10 });
    assert.equal(P.rangeDue(read10, chat(19), settings), null);
    assert.deepEqual(P.rangeDue(read10, chat(21), settings), { from: 0, to: 20 }, 'reads the last 20, so it sees what the last pass saw as well');
    assert.deepEqual(P.rangeDue(P.normalizeMark({ upTo: 30 }), chat(41), settings), { from: 20, to: 40 });
});

test('by hand a pass reads the latest messages whenever there are any', () => {
    const settings = P.normalizeSettings({});
    assert.equal(P.rangeDue(P.normalizeMark({}), [], settings, true), null);
    assert.deepEqual(P.rangeDue(P.normalizeMark({ upTo: 2 }), chat(3), settings, true), { from: 0, to: 3 });
    assert.deepEqual(P.rangeDue(P.normalizeMark({ upTo: 30 }), chat(31), settings, true), { from: 11, to: 31 });
});

test('when messages were deleted, a pass counts from where the chat ends now', () => {
    const settings = P.normalizeSettings({ every: 4, read: 8 });
    const mark = P.normalizeMark({ upTo: 40 });
    assert.equal(P.rangeDue(mark, chat(7), settings), null, 'six settled messages, counted as read');
    assert.deepEqual(P.rangeDue(P.normalizeMark({ upTo: 2 }), chat(7), settings), { from: 0, to: 6 });
});

test('a chat\'s mark is made safe', () => {
    assert.deepEqual(P.normalizeMark('nonsense'), { upTo: 0, history: '', passes: [] });
    assert.deepEqual(P.normalizeMark({ upTo: -3, history: 'le_<script>', passes: 'no' }), { upTo: 0, history: '', passes: [] });
    assert.deepEqual(P.normalizeMark({ upTo: 12, history: 'le_abcdefghij' }), { upTo: 12, history: 'le_abcdefghij', passes: [] });
});

// ─── What a pass reads ─────────────────────────────────────────────────────

test('messages are read as plain words, each spoken line under its speaker', () => {
    const messages = [
        { name: 'Narrator', is_user: false, mes: 'Rain on the docks. <say name="Mara" mood="anger">"You\'re late."</say> She turns away.' },
        { name: 'Jack', is_user: true, mes: 'I shrug. <font color=#aa3355>"Traffic."</font>' },
        { name: 'SillyTavern', is_user: false, is_system: true, mes: 'A note of SillyTavern\'s own.' },
        { name: 'Narrator', is_user: false, mes: '   ' },
    ];
    const lines = P.linesOf(messages, 0, messages.length);
    assert.equal(lines.length, 2, 'SillyTavern\'s own notes and empty messages are not read');
    assert.equal(lines[0].name, 'Narrator');
    assert.match(lines[0].text, /Rain on the docks\./);
    assert.match(lines[0].text, /Mara: "You're late\."/);
    assert.doesNotMatch(lines[0].text, /<say|mood=/);
    assert.doesNotMatch(lines[1].text, /<font|#aa3355/);
    assert.match(lines[1].text, /"Traffic\."/);
    assert.deepEqual(P.linesOf(messages, 1, 2).map(l => l.name), ['Jack'], 'only the messages asked for');
});

test('tags meant for another part of the app are not read as the story', () => {
    const messages = [
        { name: 'Narrator', is_user: false, mes: 'Mara slides a key across the bar.\n\n<items>+1 Brass key (Jack)</items>\n<quests>Find the buyer</quests>\n<scene>\nTime: Dusk\nCast: Mara | mood: wary\n</scene>' },
        { name: 'Jack', is_user: true, mes: 'I pocket it. <items>typed by hand</items> <check who="Jack" stat="Agility" dc="15" roll="12"/>' },
    ];
    const lines = P.linesOf(messages, 0, messages.length);
    assert.match(lines[0].text, /Mara slides a key across the bar\./);
    assert.doesNotMatch(lines[0].text, /Brass key|Find the buyer|Dusk|wary|<items|<quests|<scene/, 'an item gained, a quest pointed out and the scene tracker\'s block are another part\'s notes');
    assert.match(lines[1].text, /I pocket it\./);
    assert.doesNotMatch(lines[1].text, /<items|<\/items|<check|Agility/, 'no tag is left in what the player wrote, a roll made by hand included');
});

test('a very long message loses its middle, and too many messages lose the oldest', () => {
    const long = { name: 'Narrator', is_user: false, mes: `START ${'word '.repeat(4000)} END` };
    const [line] = P.linesOf([long], 0, 1);
    assert.ok(line.text.length <= P.MAX_MESSAGE);
    assert.match(line.text, /^START/);
    assert.match(line.text, /END$/);
    assert.match(line.text, /part of this message is left out/);
    const many = Array.from({ length: 40 }, (_, i) => ({ name: 'Narrator', is_user: false, mes: `Message ${i}. ${'x'.repeat(5000)}` }));
    const lines = P.linesOf(many, 0, many.length);
    assert.ok(lines.length < 40);
    assert.match(lines[lines.length - 1].text, /^Message 39\./, 'the newest is kept');
    assert.ok(lines.reduce((sum, l) => sum + l.text.length, 0) <= P.MAX_TRANSCRIPT);
});

test('names are found as whole words, and a capitalised name only where the text gives it a capital', () => {
    const library = { characters: [
        { id: 'char_hope000001', name: 'Hope', aliases: [] },
        { id: 'char_mara000001', name: 'Mara Voss', aliases: ['Mara', 'the Widow'] },
        { id: 'char_al00000001', name: 'Al', aliases: [] },
        { id: 'char_x000000001', name: 'X', aliases: [] },
    ] };
    const find = P.makeNameFinder(library);
    assert.deepEqual([...find('I hope so, said the woman.')], [], '"hope" in small letters names nobody');
    assert.deepEqual([...find('So said the widow.')], ['char_mara000001'], 'a name written without a capital is found either way');
    assert.deepEqual([...find('Hope waved at Mara.')].sort(), ['char_hope000001', 'char_mara000001']);
    assert.deepEqual([...find('They call her The Widow now. Also MARA  VOSS.')], ['char_mara000001']);
    assert.deepEqual([...find('Always, Alma, also. X marks it.')], [], 'part of a word is not a name, and one letter is too short');
    assert.deepEqual([...find('"Al?" she asked.')], ['char_al00000001']);
    assert.deepEqual([...P.makeNameFinder({ characters: [] })('Anyone')], []);
});

// ─── The request ───────────────────────────────────────────────────────────

test('the request states every limit it is held to, and shows what is on record', () => {
    const { system, prompt } = P.buildRequest({
        story: 'Free them',
        chapter: 'The Belt Parcel',
        people: [
            { name: 'Jack', aliases: [], player: true, facts: [], with: [] },
            { name: 'Mara', aliases: ['the Widow'], player: false, facts: ['Mara lost her left eye.'], with: [{ name: 'Jack', now: 'Wary of him.', facts: ['Jack lied to Mara about the parcel.'] }] },
        ],
        known: { history: ['Jack reached the docks.'], touched: [{ name: 'The Gilded Eel', text: 'A gambling den.' }], names: ['Old Tam', 'The Belt'] },
        lines: [{ name: 'Narrator', text: 'Mara nods.' }, { name: 'Jack', text: 'I nod back.' }],
    });
    for (const limit of [P.LIMITS.history, P.LIMITS.historyChars, P.LIMITS.canon, P.LIMITS.canonChars, P.LIMITS.keys, P.LIMITS.facts, P.LIMITS.between, MAX_FACT, MAX_NOW]) {
        assert.ok(system.includes(String(limit)), `the request says ${limit}`);
    }
    for (const word of ['"history"', '"canon"', '"characters"', '"relationships"']) assert.ok(system.includes(word));
    assert.match(prompt, /STORY: Free them\nCHAPTER: The Belt Parcel/);
    assert.match(prompt, /Jack \(played by the user\)\n {2}On record: nothing yet\./);
    assert.match(prompt, /Mara \(also called the Widow\)\n {2}On record:\n {2}- Mara lost her left eye\.\n {2}With Jack: Wary of him\.\n {4}- Jack lied to Mara about the parcel\./);
    assert.match(prompt, /History so far, the latest last:\n- Jack reached the docks\./);
    assert.match(prompt, /Canon entries these messages touch:\n- The Gilded Eel: A gambling den\./);
    assert.match(prompt, /Other names on record[^\n]*: Old Tam; The Belt/);
    assert.match(prompt, /THE NEWEST MESSAGES\nNarrator: Mara nods\.\n\nJack: I nod back\./);
    assert.ok(prompt.endsWith('Answer with the JSON object only.'));
});

test('with nobody from the Workshop and nothing on record, the request says so', () => {
    const { prompt } = P.buildRequest({ lines: [{ name: 'Narrator', text: 'Wind.' }] });
    assert.match(prompt, /STORY: Untitled story\nCHAPTER: Untitled chapter/);
    assert.match(prompt, /None\. Leave "characters" and "relationships" empty\./);
    assert.match(prompt, /ALREADY ON RECORD\nNothing yet\./);
});

// ─── Reading the answer ────────────────────────────────────────────────────

test('the JSON is found inside words and code fences, and a stray comma is forgiven', () => {
    assert.deepEqual(P.readJson('Here you go:\n```json\n{"history": ["One.",], "canon": [],}\n```\nAnything else?'), { history: ['One.'], canon: [] });
    assert.deepEqual(P.readJson('{"a": "a brace } and a \\"quote\\" inside a string"}'), { a: 'a brace } and a "quote" inside a string' });
    assert.equal(P.readJson('No JSON here.'), null);
    assert.equal(P.readJson('[1, 2, 3]'), null, 'a list is not an answer');
    assert.equal(P.readJson('{"a": [1, 2}'), null, 'brackets that do not match');
    assert.equal(P.readJson(null), null);
});

test('an answer that was cut short keeps what was whole', () => {
    const cut = '{"history": ["Jack reached the docks.", "Mara sold the par';
    assert.deepEqual(P.readJson(cut), { history: ['Jack reached the docks.'] });
    const deeper = '{"history": ["One."], "canon": [{"name": "The Eel", "kind": "place", "keys": ["Eel"], "text": "A den."}, {"name": "Old Tam", "te';
    assert.deepEqual(P.readJson(deeper), { history: ['One.'], canon: [{ name: 'The Eel', kind: 'place', keys: ['Eel'], text: 'A den.' }] });
    assert.equal(P.readJson('{"hist'), null, 'nothing whole yet');
});

test('an answer is made safe: limits kept, doubles dropped, long text cut at a word', () => {
    const answer = JSON.stringify({
        history: ['One.', 'One.', 'Two.', 3, 'Four.', 'Five.', 'Six.', 'Seven.'],
        canon: [
            { name: 'The Gilded Eel', kind: 'place', keys: ['Eel', 'eel', '/reg(ex)?/i', 'x', 'the den', 'docks', 'gambling', 'more'], text: 'A gambling den on the east docks.' },
            { name: 'the gilded eel', kind: 'place', keys: [], text: 'Said twice.' },
            { name: 'Curfew', kind: 'weather', keys: 'curfew, bells', text: `The city shuts at dusk. ${'Nobody walks after the bells. '.repeat(40)}` },
            { name: '', kind: 'fact', text: 'No name.' },
            { name: 'Empty', kind: 'fact', text: '   ' },
            'not an entry',
        ],
        characters: [{ name: 'Mara', facts: ['A.', 'B.', 'C.', 'D.', 'E.'] }, { name: 'Jack', facts: [] }, { facts: ['Nobody\'s.'] }],
        relationships: [
            { from: 'Mara', to: 'Jack', now: 'Trusts him.', facts: ['One.', 'Two.', 'Three.', 'Four.'] },
            { from: 'Jack', to: 'Mara' },
            { from: 'Jack', to: '', now: 'Nobody.' },
            { from: 'Jack', to: 'Mara', facts: ['Jack owes Mara money.'] },
        ],
    });
    const found = P.readAnswer(answer);
    assert.deepEqual(found.history, ['One.', 'Two.', 'Four.', 'Five.', 'Six.'], 'five at most, each once');
    assert.equal(found.canon.length, 2);
    assert.deepEqual(found.canon[0], { name: 'The Gilded Eel', kind: 'place', keys: ['Eel', 'reg(ex)?', 'the den', 'docks'], text: 'A gambling den on the east docks.' });
    assert.equal(found.canon[1].kind, 'fact', 'a kind that is not on the list is a plain fact');
    assert.deepEqual(found.canon[1].keys, ['curfew', 'bells']);
    assert.ok(found.canon[1].text.length <= P.LIMITS.canonChars);
    assert.match(found.canon[1].text, /[.…]$/, 'cut at the end of a sentence or a word');
    assert.deepEqual(found.characters, [{ name: 'Mara', facts: ['A.', 'B.', 'C.', 'D.'] }]);
    assert.deepEqual(found.relationships, [
        { from: 'Mara', to: 'Jack', now: 'Trusts him.', facts: ['One.', 'Two.', 'Three.'] },
        { from: 'Jack', to: 'Mara', now: '', facts: ['Jack owes Mara money.'] },
    ]);
});

test('an answer with no JSON in it is no answer, and missing lists are empty lists', () => {
    assert.equal(P.readAnswer('I am sorry, I cannot do that.'), null);
    assert.deepEqual(P.readAnswer('{}'), { history: [], canon: [], characters: [], relationships: [] });
    assert.deepEqual(P.readAnswer('{"history": "not a list", "canon": {"name": "x"}}'), { history: [], canon: [], characters: [], relationships: [] });
});

// ─── The story's Canon lorebook ────────────────────────────────────────────

const story = { id: 's_story00001', name: 'Free them' };
const freshBook = () => C.makeCanonBook(story);

test('a story\'s Canon book is an ordinary SillyTavern lorebook, named after its story and marked with it', () => {
    const book = freshBook();
    assert.equal(book.id, 'Canon - Free them', 'a book is known by its name in SillyTavern');
    assert.equal(book.name, 'Canon - Free them');
    assert.equal(book.canonOf, 's_story00001');
    assert.match(book.about, /^Kept by Dooms World Engine's memory/);
    assert.deepEqual(book.entries, []);
    assert.equal(indexEntryOf(book).canonOf, 's_story00001', 'the list says so too');
    assert.equal(normalizeBook({ ...book, canonOf: 'anything else' }).canonOf, '');
    assert.equal(C.canonBookName('  '), 'Canon - Untitled story');
    assert.equal(C.canonBookName('Mara: the debt / part 2?'), 'Canon - Mara - the debt part 2', 'a book\'s name is a file\'s name in SillyTavern, so nothing a file can\'t have');
    assert.equal(C.makeCanonBook(story, 'Canon - Free them 2').id, 'Canon - Free them 2', 'under another name when SillyTavern has a different book of that one');
});

test('history is one always-told entry for each chapter, added to line by line', () => {
    const first = C.applyCanon(freshBook(), { history: ['Jack reached the docks.', 'Mara sold him the parcel.'], canon: [] }, { chapterName: 'The Belt Parcel' });
    assert.equal(first.book.entries.length, 1);
    const entry = findEntry(first.book, first.historyEntryId);
    assert.equal(entry.title, 'History: The Belt Parcel');
    assert.equal(entry.always, true);
    assert.equal(entry.order, C.HISTORY_ORDER);
    assert.equal(entry.content, 'What has happened so far in "The Belt Parcel":\n- Jack reached the docks.\n- Mara sold him the parcel.');
    assert.deepEqual(first.items, [
        { kind: 'history', entry: entry.id, text: 'Jack reached the docks.' },
        { kind: 'history', entry: entry.id, text: 'Mara sold him the parcel.' },
    ]);
    const second = C.applyCanon(first.book, { history: ['mara sold him the parcel.', 'The Watch raided the Eel.'], canon: [] }, { historyEntryId: first.historyEntryId, chapterName: 'The Belt Parcel' });
    assert.equal(second.book.entries.length, 1);
    assert.equal(second.historyEntryId, first.historyEntryId);
    assert.deepEqual(C.historyLines(findEntry(second.book, second.historyEntryId)), ['Jack reached the docks.', 'Mara sold him the parcel.', 'The Watch raided the Eel.']);
    assert.deepEqual(second.items.map(i => i.text), ['The Watch raided the Eel.'], 'a line already there is not filed twice');
});

test('a new chapter starts its own history entry, and a full one carries on in a second', () => {
    const one = C.applyCanon(freshBook(), { history: ['First chapter happened.'] }, { chapterName: 'One' });
    const two = C.applyCanon(one.book, { history: ['Second chapter happened.'] }, { historyEntryId: '', chapterName: 'Two' });
    assert.deepEqual(two.book.entries.map(e => e.title), ['History: One', 'History: Two']);
    assert.notEqual(two.historyEntryId, one.historyEntryId);

    let book = one.book;
    let id = one.historyEntryId;
    const line = `${'A long line of history that fills the entry up. '.repeat(4)}`.trim();
    for (let i = 0; i < 30 && book.entries.length === 1; i++) {
        const next = C.applyCanon(book, { history: [`${i}: ${line}`] }, { historyEntryId: id, chapterName: 'One' });
        book = next.book;
        id = next.historyEntryId;
    }
    assert.deepEqual(book.entries.map(e => e.title), ['History: One', 'History: One (2)']);
    assert.ok(findEntry(book, one.historyEntryId).content.length <= C.HISTORY_FULL);
    assert.equal(id, book.entries[1].id, 'the pass writes to the new entry from now on');
});

test('the history being written sits above the canon entries and older history below them, so the oldest history is what a short prompt loses first', () => {
    const orders = (book) => Object.fromEntries(book.entries.map(e => [e.title, e.order]));
    const one = C.applyCanon(freshBook(), { history: ['First chapter happened.'], canon: [{ name: 'The Gilded Eel', kind: 'place', keys: [], text: 'A gambling den.' }] }, { chapterName: 'One' });
    assert.deepEqual(orders(one.book), { 'History: One': 200, 'The Gilded Eel': 100 });
    const two = C.applyCanon(one.book, { history: ['Second chapter happened.'] }, { historyEntryId: '', chapterName: 'Two' });
    assert.deepEqual(orders(two.book), { 'History: One': 90, 'The Gilded Eel': 100, 'History: Two': 200 });
    const three = C.applyCanon(two.book, { history: ['Third chapter happened.'] }, { historyEntryId: '', chapterName: 'Three' });
    assert.deepEqual(orders(three.book), { 'History: One': 89, 'The Gilded Eel': 100, 'History: Two': 90, 'History: Three': 200 });
    assert.ok(C.OLDER_HISTORY_ORDER < C.CANON_ORDER && C.CANON_ORDER < C.HISTORY_ORDER);

    // An order set by hand on the Lorebooks tab stays while the history is written to the same entry...
    const byHand = updateEntry(three.book, two.historyEntryId, { order: 5 });
    const more = C.applyCanon(byHand, { history: ['And then more happened.'] }, { historyEntryId: three.historyEntryId, chapterName: 'Three' });
    assert.deepEqual(orders(more.book), { 'History: One': 89, 'The Gilded Eel': 100, 'History: Two': 5, 'History: Three': 200 });
    // ...and a pass that files no history changes no order.
    assert.deepEqual(orders(C.applyCanon(byHand, { history: [], canon: [] }, { historyEntryId: three.historyEntryId, chapterName: 'Three' }).book), orders(byHand));

    // A finished chapter that is opened again and played on: its history is the one being written, so it goes back on top.
    const again = C.applyCanon(more.book, { history: ['Back in the first chapter.'] }, { historyEntryId: one.historyEntryId, chapterName: 'One' });
    assert.deepEqual(orders(again.book), { 'History: One': 200, 'The Gilded Eel': 100, 'History: Two': 89, 'History: Three': 90 });

    // An entry is sent whole or not at all, so one is never bigger than a small context's Canon share can hold.
    assert.ok(C.HISTORY_FULL <= 2000);
});

test('a history entry that was deleted on the Lorebooks tab is simply started again', () => {
    const made = C.applyCanon(freshBook(), { history: ['One.'] }, { historyEntryId: 'le_gone000000', chapterName: 'One' });
    assert.equal(made.book.entries.length, 1);
    assert.notEqual(made.historyEntryId, 'le_gone000000');
});

test('canon is one entry for each name, found by its keywords and written again whole when it changes', () => {
    const first = C.applyCanon(freshBook(), { history: [], canon: [
        { name: 'The Gilded Eel', kind: 'place', keys: ['Eel'], text: 'A gambling den on the east docks.' },
        { name: 'Curfew', kind: 'fact', keys: ['curfew', 'bells'], text: 'The city shuts at dusk.' },
        { name: 'Old Tam', kind: 'person', keys: [], text: 'Old Tam keeps the door of the Eel.' },
    ] }, { chapterName: 'One' });
    const [eel, curfew, tam] = first.book.entries;
    assert.deepEqual([eel.title, eel.keys, eel.always, eel.order], ['The Gilded Eel', ['The Gilded Eel', 'Eel'], false, C.CANON_ORDER]);
    assert.equal(eel.content, 'The Gilded Eel: A gambling den on the east docks.', 'an entry reads alone: it names what it is about');
    assert.deepEqual(curfew.keys, ['curfew', 'bells'], 'a plain fact is found by its keywords, not its title');
    assert.equal(curfew.content, 'Curfew: The city shuts at dusk.');
    assert.equal(tam.content, 'Old Tam keeps the door of the Eel.', 'the name is not said twice');
    assert.deepEqual(tam.keys, ['Old Tam']);
    assert.deepEqual(first.items.map(i => [i.kind, i.name, i.before]), [['canon', 'The Gilded Eel', ''], ['canon', 'Curfew', ''], ['canon', 'Old Tam', '']]);

    const second = C.applyCanon(first.book, { canon: [
        { name: 'the gilded eel', kind: 'place', keys: ['the den'], text: 'A gambling den on the east docks. The Watch raided it and it stands empty.' },
        { name: 'Curfew', kind: 'fact', keys: [], text: 'The city shuts at dusk.' },
    ] }, { chapterName: 'One' });
    assert.equal(second.book.entries.length, 3, 'the same name, whatever its letter case, is the same entry');
    const eel2 = findEntry(second.book, eel.id);
    assert.equal(eel2.title, 'The Gilded Eel');
    assert.equal(eel2.content, 'The Gilded Eel: A gambling den on the east docks. The Watch raided it and it stands empty.');
    assert.deepEqual(eel2.keys, ['The Gilded Eel', 'Eel', 'the den']);
    assert.deepEqual(second.items, [{ kind: 'canon', entry: eel.id, name: 'The Gilded Eel', text: eel2.content, before: eel.content }], 'an entry written again the same is not a change');
});

test('a pass is shown the chapter\'s latest history, the entries its messages touch, and the other names', () => {
    let filed = C.applyCanon(freshBook(), {
        history: Array.from({ length: 14 }, (_, i) => `Event ${i + 1} happened.`).slice(0, 5),
        canon: [
            { name: 'The Gilded Eel', kind: 'place', keys: ['Eel'], text: 'A gambling den.' },
            { name: 'Old Tam', kind: 'person', keys: [], text: 'Old Tam keeps the door.' },
            { name: 'Curfew', kind: 'fact', keys: ['bells'], text: 'The city shuts at dusk.' },
        ],
    }, { chapterName: 'One' });
    for (let i = 5; i < 14; i++) filed = C.applyCanon(filed.book, { history: [`Event ${i + 1} happened.`] }, { historyEntryId: filed.historyEntryId, chapterName: 'One' });
    const known = C.knownOf(filed.book, 'They met at the eel when the BELLS rang.', filed.historyEntryId);
    assert.equal(known.history.length, C.SHOWN_HISTORY);
    assert.equal(known.history[known.history.length - 1], 'Event 14 happened.');
    assert.deepEqual(known.touched, [{ name: 'The Gilded Eel', text: 'A gambling den.' }, { name: 'Curfew', text: 'The city shuts at dusk.' }]);
    assert.deepEqual(known.names, ['Old Tam']);
    assert.deepEqual(C.knownOf(null, 'anything'), { history: [], touched: [], names: [] });
    assert.deepEqual(C.knownOf(filed.book, 'nothing named', '').history, [], 'a new chapter starts with no history of its own');
});

test('what a pass filed in the book can be reworded, taken out, or put back as it was', () => {
    const first = C.applyCanon(freshBook(), { history: ['Jack reached the docks.', 'Mara sold him the parcel.'], canon: [{ name: 'The Gilded Eel', kind: 'place', keys: [], text: 'A gambling den.' }] }, { chapterName: 'One' });
    const h = first.historyEntryId;
    const eel = first.book.entries.find(e => e.title === 'The Gilded Eel');

    const reworded = C.changeHistoryLine(first.book, h, 'jack reached the docks.', 'Jack reached the east docks at dusk.');
    assert.deepEqual(C.historyLines(findEntry(reworded, h)), ['Jack reached the east docks at dusk.', 'Mara sold him the parcel.']);
    const without = C.changeHistoryLine(reworded, h, 'Mara sold him the parcel.', '');
    assert.deepEqual(C.historyLines(findEntry(without, h)), ['Jack reached the east docks at dusk.']);
    assert.equal(C.changeHistoryLine(without, h, 'A line that is not there.', 'x'), without, 'nothing to change: the same book back');
    assert.equal(C.changeHistoryLine(without, 'le_9999', 'x', 'y'), without);

    const fixed = C.changeCanon(first.book, eel.id, 'The Gilded Eel is a tea house.');
    assert.equal(findEntry(fixed, eel.id).content, 'The Gilded Eel is a tea house.');
    assert.equal(C.changeCanon(first.book, eel.id, '   '), first.book);

    assert.equal(findEntry(C.undoCanon(first.book, eel.id, ''), eel.id), null, 'an entry the pass made is taken out');
    assert.equal(findEntry(C.undoCanon(fixed, eel.id, eel.content), eel.id).content, eel.content, 'an entry the pass changed goes back to what it said');
    assert.equal(C.undoCanon(first.book, 'le_9999', ''), first.book);
});

test('an entry is its number in SillyTavern\'s book, so a number that names something else now is not believed', () => {
    const first = C.applyCanon(freshBook(), { history: ['Jack reached the docks.'], canon: [{ name: 'The Gilded Eel', kind: 'place', keys: [], text: 'A gambling den.' }, { name: 'Curfew', kind: 'fact', keys: ['bells'], text: 'Curfew is at nine bells.' }] }, { chapterName: 'One' });
    const [history, eel, curfew] = first.book.entries;
    assert.deepEqual([history.id, eel.id, curfew.id], ['le_0000', 'le_0001', 'le_0002'], 'an entry\'s id is made from its number');

    // The book as it reads after SillyTavern's editor gave the entries other numbers: the Eel is 2 now, and Curfew 1.
    const moved = normalizeBook({ ...first.book, entries: [history, { ...curfew, id: undefined, uid: 1 }, { ...eel, id: undefined, uid: 2 }] });
    assert.equal(findEntry(C.changeCanon(moved, eel.id, 'The Gilded Eel is a tea house.', 'The Gilded Eel'), 'le_0002').content, 'The Gilded Eel is a tea house.', 'found by the name it was filed under');
    assert.equal(findEntry(C.changeCanon(moved, eel.id, 'The Gilded Eel is a tea house.', 'The Gilded Eel'), 'le_0001').content, curfew.content, 'and the entry that has its number now is left alone');
    assert.deepEqual(C.undoCanon(moved, eel.id, '', 'The Gilded Eel').entries.map(e => e.title), ['History: One', 'Curfew']);
    assert.equal(C.changeCanon(moved, eel.id, 'x', 'A name nothing has'), moved, 'gone under any number: nothing to change');

    // A history line is looked for in the other history entries when its entry's number is another's now.
    const shifted = normalizeBook({ ...first.book, entries: [{ ...eel, id: undefined, uid: 0 }, { ...history, id: undefined, uid: 5 }] });
    assert.deepEqual(C.historyLines(findEntry(C.changeHistoryLine(shifted, history.id, 'Jack reached the docks.', 'Jack reached the east docks.'), 'le_0005')), ['Jack reached the east docks.']);
    assert.equal(findEntry(C.changeHistoryLine(shifted, history.id, 'Jack reached the docks.', ''), 'le_0000').content, eel.content);

    // And a chapter's history carries on in the entry that has its name, not in whatever has its old number.
    const on = C.applyCanon(shifted, { history: ['The Watch came.'] }, { historyEntryId: history.id, chapterName: 'One' });
    assert.equal(on.historyEntryId, 'le_0005');
    assert.deepEqual(on.book.entries.map(e => e.title), ['The Gilded Eel', 'History: One']);
    assert.deepEqual(C.knownOf(shifted, 'x', history.id, 'One').history, ['Jack reached the docks.']);
});

// ─── The review list ───────────────────────────────────────────────────────

const ITEMS = [
    { kind: 'history', book: 'Canon - Free them', entry: 'le_0000', text: 'Jack reached the docks.' },
    { kind: 'canon', book: 'Canon - Free them', entry: 'le_0001', name: 'The Gilded Eel', text: 'The Gilded Eel: A den.', before: '' },
    { kind: 'fact', char: 'char_mara000001', scope: 'c_bloodwine01', fact: 'mf_fact000001', who: 'Mara', text: 'Mara lost her left eye.' },
    { kind: 'standing', char: 'char_mara000001', scope: 'c_bloodwine01', to: 'char_jack000001', who: 'Mara', whom: 'Jack', text: 'Trusts him.', before: 'Wary of him.', beforeBy: 'you' },
    { kind: 'between', char: 'char_mara000001', scope: '', to: 'char_jack000001', fact: 'mf_fact000002', who: 'Mara', whom: 'Jack', text: 'Jack took a blade meant for Mara.' },
];

test('a pass keeps what it filed, each item with where it went', () => {
    const pass = R.makePass({ from: 1, to: 10, items: ITEMS }, 500, rnd);
    assert.match(pass.id, /^mp_[a-z0-9]{10}$/);
    assert.deepEqual([pass.at, pass.from, pass.to, pass.byHand], [500, 1, 10, false]);
    assert.equal(pass.items.length, 5);
    for (const item of pass.items) assert.match(item.id, /^mi_[a-z0-9]{10}$/);
    assert.equal(new Set(pass.items.map(i => i.id)).size, 5);
    assert.deepEqual(pass.items.map(({ id, state, ...rest }) => rest), ITEMS);
    assert.deepEqual(R.countsOf(pass.items), { history: 1, canon: 1, facts: 1, relationships: 2, all: 5 });
});

test('items that do not say where they went are dropped', () => {
    const bad = [
        { kind: 'history', book: 'Canon - Free them', text: 'No entry.' },
        { kind: 'fact', char: 'char_mara000001', scope: '', who: 'Mara', text: 'No fact id.' },
        { kind: 'standing', char: 'char_mara000001', scope: '', who: 'Mara', text: 'Nobody to stand with.' },
        { kind: 'canon', book: 'Canon - Free them', entry: 'le_0001', name: 'Empty', text: '  ' },
        { kind: 'gossip', text: 'Not a kind.' },
        null,
    ];
    assert.deepEqual(R.makePass({ from: 1, to: 4, items: bad }, 500, rnd).items, []);
    const odd = R.makePass({ from: 1, to: 4, items: [{ ...ITEMS[2], scope: 'not-a-campaign' }] }, 500, rnd).items[0];
    assert.equal(odd.scope, '');
});

test('a chapter keeps its latest passes and lets the oldest go', () => {
    let passes = [];
    for (let i = 0; i < R.KEPT_PASSES + 3; i++) passes = R.withPass(passes, R.makePass({ from: i * 10 + 1, to: i * 10 + 10, items: [ITEMS[0]] }, 500 + i, rnd));
    assert.equal(passes.length, R.KEPT_PASSES);
    assert.equal(passes[0].from, 31, 'the first three were let go');
    assert.equal(passes[passes.length - 1].from, 101);
    assert.deepEqual(R.normalizePasses(JSON.parse(JSON.stringify(passes))), passes, 'survives being saved with the chat');
    assert.deepEqual(R.normalizePasses([{ id: 'nope' }, 'x', null]), []);
});

test('an item is found by its id, and only its words and state can be changed', () => {
    const passes = R.withPass([], R.makePass({ from: 1, to: 10, byHand: true, items: ITEMS }, 500, rnd));
    const target = passes[0].items[3];
    assert.equal(R.findItem(passes, target.id).item, target);
    assert.equal(R.findItem(passes, 'mi_missing001'), null);
    const changed = R.withItem(passes, target.id, { text: 'Owes him her life.', state: 'changed', to: 'char_someone01', before: 'hacked' });
    const after = R.findItem(changed, target.id).item;
    assert.deepEqual([after.text, after.state, after.to, after.before], ['Owes him her life.', 'changed', 'char_jack000001', 'Wary of him.']);
    assert.equal(R.findItem(R.withItem(changed, target.id, { state: 'removed' }), target.id).item.state, 'removed');
    assert.equal(R.withItem(passes, 'mi_missing001', { state: 'removed' })[0], passes[0], 'nothing found: nothing changed');
    assert.equal(passes[0].byHand, true);
});
