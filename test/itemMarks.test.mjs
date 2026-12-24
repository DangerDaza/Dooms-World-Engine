import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readItems, changesOf, saidIn, signatureOf, makeChangeReader, itemsNoteHtml, MAX_CHANGES } from '../src/itemMarks.js';
import { blocksOf, withoutNotes, plainText, NOTE_TAGS } from '../src/speech.js';

const short = (inner) => readItems(inner).changes.map(c => `${c.who}|${c.sign > 0 ? '+' : '-'}${c.count}|${c.name}${c.note ? `|${c.note}` : ''}`);

test('the form the narrator is asked for', () => {
    assert.deepEqual(short('Jack +1 iron key (opens the cellar); Jack -2 arrows; party +30 silver coins'), ['Jack|+1|Iron key|opens the cellar', 'Jack|-2|Arrows', 'party|+30|Silver coins']);
    assert.deepEqual(readItems('Jack +1 iron key').unread, []);
});

test('who can be left out, written with a colon, or be a pack', () => {
    assert.deepEqual(short('+1 rope'), ['|+1|Rope']);
    assert.deepEqual(short('Jack: +1 rope'), ['Jack|+1|Rope']);
    assert.deepEqual(short("Jack's pack +1 rope"), ["Jack's pack|+1|Rope"]);
    assert.deepEqual(short('Mary-Jane +1 rope'), ['Mary-Jane|+1|Rope']);
    assert.deepEqual(short('party: -3 rations'), ['party|-3|Rations']);
});

test('how many: a number, a number with x, a word, or nothing for one', () => {
    assert.deepEqual(short('+3 torches'), ['|+3|Torches']);
    assert.deepEqual(short('+ 3 torches'), ['|+3|Torches']);
    assert.deepEqual(short('+3x torches'), ['|+3|Torches']);
    assert.deepEqual(short('+3 x torches'), ['|+3|Torches']);
    assert.deepEqual(short('+torches x3'), ['|+3|Torches']);
    assert.deepEqual(short('+x3 torches'), ['|+3|Torches']);
    assert.deepEqual(short('+an iron key'), ['|+1|Iron key']);
    assert.deepEqual(short('+two daggers'), ['|+2|Daggers']);
    assert.deepEqual(short('-the letter'), ['|-1|Letter']);
    assert.deepEqual(short('+iron key'), ['|+1|Iron key']);
    assert.deepEqual(short('+1 9mm pistol'), ['|+1|9mm pistol']);
    assert.deepEqual(short('+2 of the red pills'), ['|+2|The red pills']);
    assert.deepEqual(short('+250000 credits'), ['|+99999|Credits'], 'no more than a stack can hold');
});

test('signs: plus, hyphen, and the minus and dash a model may write', () => {
    assert.deepEqual(short('Jack −1 torch'), ['Jack|-1|Torch']);
    assert.deepEqual(short('Jack –1 torch'), ['Jack|-1|Torch']);
    assert.deepEqual(short('Jack - 1 torch'), ['Jack|-1|Torch']);
    assert.deepEqual(short('Jack +1 map - torn'), ['Jack|+1|Map - torn'], 'a dash inside a name is not a sign');
    assert.deepEqual(short('Jack +1 pitch-soaked torch'), ['Jack|+1|Pitch-soaked torch']);
});

test('entries are told apart by semicolons, lines, bars, and a comma before a new sign', () => {
    assert.deepEqual(short('Jack +1 key\nEli -1 torch'), ['Jack|+1|Key', 'Eli|-1|Torch']);
    assert.deepEqual(short('Jack +1 key | Eli -1 torch'), ['Jack|+1|Key', 'Eli|-1|Torch']);
    assert.deepEqual(short('Jack +1 key, Eli -1 torch'), ['Jack|+1|Key', 'Eli|-1|Torch']);
    assert.deepEqual(short('+1 key, +2 torches, -1 rope'), ['|+1|Key', '|+2|Torches', '|-1|Rope']);
    assert.deepEqual(short('party +1 key, rusty and old'), ['party|+1|Key, rusty and old'], 'a comma inside a name stays');
    assert.deepEqual(short('- Jack +1 key\n- Eli -2 arrows\n* party +5 coins\n1. +1 rope'), ['Jack|+1|Key', 'Eli|-2|Arrows', 'party|+5|Coins', '|+1|Rope'], 'list marks are not signs');
    assert.deepEqual(short('- 2 arrows'), ['|-2|Arrows'], 'a dash before a number alone is a minus');
});

test('notes, quotes and stray marks', () => {
    assert.deepEqual(short('Jack +1 "Widowmaker" (her father\'s revolver).'), ['Jack|+1|Widowmaker|her father\'s revolver']);
    assert.deepEqual(short('Jack +1 key (brass) (old)'), ['Jack|+1|Key (brass)|old']);
    assert.deepEqual(short('Jack +1 <b>key</b>'), ['Jack|+1|Key']);
    assert.equal(readItems(`Jack +1 ${'very '.repeat(40)}long name`).changes[0].name.length <= 60, true);
});

test('written in words, when the narrator forgot the signs', () => {
    assert.deepEqual(short('Jack gains 2 torches; Eli loses the iron key'), ['Jack|+2|Torches', 'Eli|-1|Iron key']);
    assert.deepEqual(short('Jack: gained 1 rope'), ['Jack|+1|Rope']);
    assert.deepEqual(short('added: 2 arrows; used: 1 potion'), ['|+2|Arrows', '|-1|Potion']);
    assert.deepEqual(readItems('Jack takes his time').changes, [], 'not a count, not a change');
    assert.deepEqual(readItems('Jack takes his time').unread, ['Jack takes his time']);
});

test('nothing said is nothing', () => {
    for (const inner of ['', 'none', 'None.', 'no changes', 'n/a', '-', '—', 'nothing', 'unchanged']) {
        assert.deepEqual(readItems(inner), { changes: [], unread: [] }, inner);
        assert.equal(itemsNoteHtml({ inner }), '', inner);
    }
    assert.equal(changesOf('She shrugs. <items>none</items>'), null);
    assert.equal(changesOf('No tag here, only +1 key.'), null);
});

test('no more than a dozen entries from one reply', () => {
    const many = Array.from({ length: 20 }, (_, i) => `+1 thing ${i}`).join('; ');
    assert.equal(readItems(many).changes.length, MAX_CHANGES);
    assert.equal(changesOf(`<items>${many}</items><items>+1 more</items>`).changes.length, MAX_CHANGES);
});

test('a message: every tag, wherever it stands, but not inside a code block', () => {
    const said = changesOf('The door gives.\n\n<items>Jack +1 iron key</items>\n\nLater.\n\n<items>party -2 rations</items>');
    assert.deepEqual(said.changes.map(c => c.name), ['Iron key', 'Rations']);
    assert.equal(said.sig, 'jack +1 iron key; party -2 rations');
    assert.equal(changesOf('```\n<items>+1 key</items>\n```'), null);
    assert.deepEqual(changesOf('<ITEMS>+1 key</ITEMS>').changes.map(c => c.name), ['Key']);
    assert.deepEqual(changesOf('Text.\n<items>+1 key\n+1 rope\n\nMore story.').changes.map(c => c.name), ['Key', 'Rope'], 'a forgotten closing tag runs to the end of the paragraph');
});

test('the mark of a reply is the same however the tag is spaced, and differs when what it says does', () => {
    const a = changesOf('<items>Jack +1 iron key; Jack -2 arrows</items>').sig;
    assert.equal(changesOf('Edited words. <items>\n  JACK  +1  Iron Key\n  Jack -2 arrows\n</items>').sig, a);
    assert.notEqual(changesOf('<items>Jack +2 iron key; Jack -2 arrows</items>').sig, a);
    assert.notEqual(changesOf('<items>Eli +1 iron key; Jack -2 arrows</items>').sig, a);
    const long = Array.from({ length: 12 }, (_, i) => ({ who: 'Jack', sign: 1, count: 1, name: `A very long item name number ${i}`, note: 'with a note as well' }));
    assert.ok(signatureOf(long).length < 260);
    assert.notEqual(signatureOf(long), signatureOf([...long.slice(0, 11), { ...long[11], count: 2 }]));
});

test('a chat: replies only, by their place, and never a version not written yet', () => {
    const chat = [
        { is_user: false, mes: 'Opening. <items>Jack +1 knife</items>' },
        { is_user: true, mes: 'I take it. <items>Jack +5 gold</items>' },
        { is_user: false, mes: 'Nothing changes here.' },
        { is_user: false, mes: '<items>none</items>' },
        { is_user: false, mes: '<items>Jack +9 gold</items>', swipes: ['a', 'b'], swipe_id: 2 },
        { is_user: false, mes: '<items>party +2 rope</items>', swipes: ['a', '<items>party +2 rope</items>'], swipe_id: 1 },
        null,
    ];
    assert.deepEqual(saidIn(chat).map(s => [s.at, s.sig]), [[0, 'jack +1 knife'], [5, 'party +2 rope']]);
    assert.deepEqual(saidIn(null), []);
});

test('a reader that remembers answers the same and reads a text once', () => {
    const read = makeChangeReader(2);
    const text = '<items>Jack +1 key</items>';
    const first = read(text);
    assert.equal(read(text), first, 'the same record, not read again');
    assert.equal(read('no tag'), null);
    read('<items>+1 a</items>');
    read('<items>+1 b</items>');
    assert.notEqual(read(text), first, 'forgotten once the room ran out, and read again');
    assert.deepEqual(read(text), first);
});

test('in Doom Scroll the tag is a small row, never words', () => {
    assert.ok(NOTE_TAGS.items, 'the items tag is on the list');
    const text = 'The lock clicks.\n\n<items>Jack +1 iron key (opens the cellar); Jack -2 arrows; party +30 silver coins; ???</items>';
    const blocks = blocksOf(text, { streaming: false });
    const note = blocks.find(b => b.kind === 'note');
    assert.equal(note.note.tag, 'items');
    const html = NOTE_TAGS.items.draw(note.note, {});
    assert.match(html, /dwe-items-said/);
    assert.match(html, /<span class="dwe-items-said-who">Jack<\/span> <span class="dwe-items-said-one" data-sign="plus"><b>\+1<\/b> Iron key<\/span>, <span class="dwe-items-said-one" data-sign="minus"><b>−2<\/b> Arrows<\/span>/);
    assert.match(html, /<span class="dwe-items-said-who">party<\/span> <span class="dwe-items-said-one" data-sign="plus"><b>\+30<\/b> Silver coins<\/span>/);
    assert.match(html, /1 entry not understood/);
    assert.equal(withoutNotes(text).trim(), 'The lock clicks.');
    assert.equal(plainText(text).includes('iron key'), false);
    assert.equal(itemsNoteHtml({ inner: 'Jack +1 <script>alert(1)</script>' }).includes('<script'), false);
    const sly = itemsNoteHtml({ inner: 'a"b>c<img src=x> +1 key & <more' });
    assert.equal(sly.includes('<img'), false);
    assert.match(sly, /a&quot;b&gt;c/);
    assert.match(sly, /Key &amp; &lt;more/);
});

test('while a reply is being written, a tag that has not closed is held back', () => {
    const blocks = blocksOf('The lock clicks.\n\n<items>Jack +1 iron k', { streaming: true });
    assert.equal(blocks.some(b => b.kind === 'note'), false);
    assert.equal(blocks.map(b => b.html || '').join('').includes('iron'), false);
});
