import test from 'node:test';
import assert from 'node:assert/strict';
import { makeNoteReader, noteTagsIn, attrsOf } from '../src/noteTags.js';
import { blocksOf, plainText, withoutNotes, NOTE_TAGS } from '../src/speech.js';
import { partsOf } from '../src/chapterScreens.js';
import { makeCast } from '../src/cast.js';
import { esc } from '../src/html.js';

/** Three made-up tags: a paired one that draws a row, a single one the player's message may carry too, and a paired one that draws nothing. */
const TAGS = {
    items: { draw: (note) => `<b class="t-items">${esc(note.inner.trim())}</b>` },
    check: { single: true, own: true, draw: (note, { own }) => `<i class="t-check">${esc(attrsOf(note.attrs).who || '')}${own ? ' (own)' : ''}</i>` },
    here: { draw: () => '' },
};
const cast = makeCast({ characters: [] }, [], []);
const reply = (mes, extra = {}) => ({ name: 'Narrator', is_user: false, is_system: false, mes, ...extra });

test('note tags: a paired tag gives what lies between, a single one its attributes, each where it stood', () => {
    const r = makeNoteReader(TAGS);
    assert.deepEqual(r.names, ['items', 'check', 'here']);
    const pieces = r.cut('Rain. <check who="Jack" stat=grit/> More rain.\n\n<Items>+1 iron key; -1 torch</ITEMS> The end.');
    assert.deepEqual(pieces, [
        { text: 'Rain. ' },
        { note: { tag: 'check', attrs: 'who="Jack" stat=grit', inner: '', raw: '<check who="Jack" stat=grit/>', closed: true } },
        { text: ' More rain.\n\n' },
        { note: { tag: 'items', attrs: '', inner: '+1 iron key; -1 torch', raw: '<Items>+1 iron key; -1 torch</ITEMS>', closed: true } },
        { text: ' The end.' },
    ]);
    assert.deepEqual(attrsOf('who="Jack" stat=grit why=\'a locked door\' DC="12"'), { who: 'Jack', stat: 'grit', why: 'a locked door', dc: '12' });
    assert.deepEqual(r.cut('<check who="Jack"> and on'), [{ note: { tag: 'check', attrs: 'who="Jack"', inner: '', raw: '<check who="Jack">', closed: true } }, { text: ' and on' }], 'a single tag needs no slash');
    assert.deepEqual(r.cut('<items/> after').map(p => (p.note ? p.note.inner : p.text)), ['', ' after'], 'a paired tag closed in itself holds nothing and takes nothing after it');
    assert.equal(r.strip('One <items>x</items>two <check/>three</items>'), 'One two three', 'the words alone, a stray closing tag gone too');
    assert.deepEqual(r.cut(''), []);
    assert.deepEqual(r.cut('No tags here, only 2 < 3.'), [{ text: 'No tags here, only 2 < 3.' }]);
});

test('note tags: a forgotten closing tag ends with its paragraph, and a tag still being written is held back', () => {
    const r = makeNoteReader(TAGS);
    const loose = r.cut('Words.\n<items>+1 rope\n-1 coin\n\nA new paragraph.');
    assert.deepEqual(loose.map(p => (p.note ? [p.note.inner, p.note.closed] : p.text)), ['Words.\n', ['+1 rope\n-1 coin', false], '\n\nA new paragraph.']);
    assert.deepEqual(r.cut('Words. <items>+1 ro', { streaming: true }), [{ text: 'Words. ' }], 'not shown until it closes');
    assert.deepEqual(r.cut('Words. <items>+1 rope</items>', { streaming: true }).map(p => !!p.note), [false, true], 'shown once it has');
    assert.deepEqual(r.cut('A <check who="Jack"/> B <items>half', { streaming: true }).map(p => (p.note ? p.note.tag : p.text)), ['A ', 'check', ' B '], 'what came before a tag being written still shows');
    assert.equal(r.held('Words. <items'), 'Words. ');
    assert.equal(r.held('Words. <check who="Jack" stat="gr'), 'Words. ', 'the start of a tag whose > has not arrived');
    assert.equal(r.held('Words. </ite'), 'Words. ');
    assert.equal(r.held('Words. <check who="Jack"/>'), 'Words. <check who="Jack"/>', 'a whole tag is left for cut');
    assert.equal(r.held('2 < 3 is true'), '2 < 3 is true');
});

test('note tags: in the player\'s own message only the tags listed for it are read', () => {
    const r = makeNoteReader(TAGS);
    assert.deepEqual(r.cut('I try the door. <check who="Jack"/> <items>+1 key</items>', { own: true }).map(p => (p.note ? p.note.tag : p.text)),
        ['I try the door. ', 'check', ' <items>+1 key</items>']);
    assert.equal(r.strip('Hi <check/> <items>x</items>', { own: true }), 'Hi  <items>x</items>');
});

test('note tags: a part reads its own tag out of a message, and code is left alone', () => {
    assert.deepEqual(noteTagsIn('One.\n<items>+1 key</items>\n```\n<items>+9 fake</items>\n```\n<items>-1 torch</items>', 'items').map(n => n.inner), ['+1 key', '-1 torch']);
    assert.deepEqual(noteTagsIn('<check who="Jack"/> then <check who="Eli"/>', 'check', { single: true }).map(n => attrsOf(n.attrs).who), ['Jack', 'Eli']);
    assert.deepEqual(noteTagsIn('nothing', 'items'), []);
    assert.deepEqual(noteTagsIn('<itemsx>no</itemsx>', 'items'), [], 'a longer name is another tag');
    assert.deepEqual(makeNoteReader({}).cut('<items>x</items>'), [{ text: '<items>x</items>' }], 'no tags listed, nothing read');
    assert.deepEqual(makeNoteReader({ 'bad name': {}, UPPER: {} }).names, [], 'only plain lower-case names are tags');
});

test('blocks: a note tag is a block of its own, where it stood, between the speech and narration round it', () => {
    const text = 'Jack tries the lock.\n\n<check who="Jack"/>\n\n<say name="Mara" mood="joy">"Nice."</say> <items>+1 iron key</items>\n\nIt opens.<here>Mara; Rook</here>';
    const blocks = blocksOf(text, { noteTags: TAGS });
    assert.deepEqual(blocks.map(b => (b.kind === 'note' ? `note:${b.note.tag}` : b.kind)), ['narration', 'note:check', 'speech', 'note:items', 'narration', 'note:here']);
    assert.equal(blocks[3].note.inner, '+1 iron key');
    assert.equal(blocks[3].html, '', 'drawing is the owning part\'s work');
    assert.deepEqual(blocksOf(text).map(b => b.kind), blocksOf(text, { noteTags: NOTE_TAGS }).map(b => b.kind));
    // while it streams: a tag being written never shows, nor does its half-written start
    assert.deepEqual(blocksOf('Rain. <items>+1 ke', { streaming: true, noteTags: TAGS }).map(b => [b.kind, b.html]), [['narration', 'Rain.']]);
    assert.deepEqual(blocksOf('Rain. <chec', { streaming: true, noteTags: TAGS }).map(b => [b.kind, b.html]), [['narration', 'Rain.']]);
    // the player's own message: only what is listed for it; a note that was never sent: nothing
    assert.deepEqual(blocksOf('Go. <check who="Jack"/> <items>x</items>', { speech: false, own: true, noteTags: TAGS }).map(b => b.kind), ['narration', 'note', 'narration']);
    assert.deepEqual(blocksOf('Go. <check who="Jack"/>', { speech: false, noteTags: TAGS }).map(b => b.kind), ['narration']);
    // inside a code fence a tag is code
    assert.deepEqual(blocksOf('```\n<items>+1</items>\n```', { noteTags: TAGS }).map(b => b.kind), ['code']);
});

test('Doom Scroll: a note tag is drawn by its part as a small row, and one that draws nothing leaves no row and no words', () => {
    const parts = partsOf(reply('It opens.\n\n<items>+1 iron <key></items>\n\n<here>Mara</here>'), cast, { noteTags: TAGS });
    assert.equal(parts.length, 2);
    assert.equal(parts[1].key, 'dwe-row dwe-tagnote dwe-tagnote-items');
    assert.equal(parts[1].html, '<div class="dwe-row dwe-tagnote dwe-tagnote-items"><div class="dwe-row-main"><div class="dwe-row-text dwe-txt"><b class="t-items">+1 iron &lt;key&gt;</b></div></div></div>');
    assert.equal(parts[1].text, '<b class="t-items">+1 iron &lt;key&gt;</b>');
    assert.ok(!parts.some(p => p.html.includes('Mara')), 'the tag that draws nothing shows nothing');

    // a reply that is nothing but tags which draw nothing has no rows, and never shows the tag as text
    assert.deepEqual(partsOf(reply('<here>Mara; Rook</here>'), cast, { noteTags: TAGS }), []);
    assert.deepEqual(partsOf(reply('<here>Mara; Rook</here>'), cast, { streaming: true, noteTags: TAGS }).map(p => p.key), ['typing'], 'still waiting for words while it streams');
    // a tag nobody listed is still only text
    assert.match(partsOf(reply('<unknown>x</unknown>'), cast, { noteTags: TAGS })[0].html, /&lt;unknown&gt;x&lt;\/unknown&gt;/);

    // the same speaker either side of a note is named again after it
    const around = partsOf(reply('<say name="Mara">"One."</say>\n\n<check who="Jack"/>\n\n<say name="Mara">"Two."</say>'), cast, { noteTags: TAGS });
    assert.deepEqual(around.map(p => /dwe-row-(new|again)/.exec(p.key)?.[1] || 'note'), ['new', 'note', 'new']);

    // the player's own message: its tag is drawn among its paragraphs
    const own = partsOf({ name: 'Jack', is_user: true, mes: 'I try the door.\n\n<check who="Jack"/>' }, cast, { noteTags: TAGS });
    assert.deepEqual(own.map(p => p.key), ['dwe-par', 'dwe-par dwe-tagnote dwe-tagnote-check']);
    assert.equal(own[1].html, '<div class="dwe-par dwe-tagnote dwe-tagnote-check dwe-txt"><i class="t-check">Jack (own)</i></div>');
});

test('the plain words of a message leave its note tags out', () => {
    assert.equal(plainText('Rain. <say name="Mara">"Hi."</say> <items>+1 key</items><check who="x"/>', { noteTags: TAGS }), 'Rain. "Hi."');
    assert.equal(withoutNotes('A <items>x</items>B', { noteTags: TAGS }), 'A B');
    assert.equal(plainText('Rain. <say name="Mara">"Hi."</say>'), 'Rain. "Hi."');
});
