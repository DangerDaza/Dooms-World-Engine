import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeNotes, hasPreset, withPreset, withoutPreset, noteForNew, noteWhere, makeAuthorNotes, firstWords, STARTING, MAX_PRESETS } from '../src/authorNotes.js';
import { notePanelHtml, authorNotesSetting } from '../src/authorNoteScreens.js';
import { chatLines } from '../src/chapters.js';

const memHome = (start) => { let v = start; return { get: () => v, set: (x) => { v = x; }, peek: () => v }; };

test('author notes: nothing saved starts with "Do not parrot the user."; malformed presets are dropped', () => {
    assert.deepEqual(normalizeNotes(undefined).presets, STARTING.map(p => ({ ...p })));
    assert.deepEqual(normalizeNotes({ presets: [] }).presets, [], 'an emptied list stays empty');
    const got = normalizeNotes({ presets: [{ id: 'an_aaaa1111', name: '', text: '  Short replies.  ', always: true }, { id: 'bad', text: 'x' }, { id: 'an_bbbb2222', text: '' }, { id: 'an_aaaa1111', text: 'again' }] }).presets;
    assert.deepEqual(got, [{ id: 'an_aaaa1111', name: 'Short replies.', text: 'Short replies.', always: true }]);
    assert.equal(firstWords('Keep replies under three paragraphs and never speak for the user'), 'Keep replies under three paragraphs and…');
});

test('author notes: a preset goes in as its own line and comes out leaving the rest as typed', () => {
    const p = 'Do not parrot the user.';
    assert.equal(withPreset('', p), p);
    assert.equal(withPreset('Keep it grim.', p), `Keep it grim.\n${p}`);
    assert.equal(withPreset(`Keep it grim.\n${p}`, p), `Keep it grim.\n${p}`, 'never twice');
    assert.equal(hasPreset(`Keep it grim.\n  ${p}  \nMore.`, p), true, 'spaces round a line do not matter');
    assert.equal(hasPreset(`Keep it grim. ${p}`, p), false, 'inside another line is not the preset');
    assert.equal(withoutPreset(`Keep it grim.\n${p}\nMore.`, p), 'Keep it grim.\nMore.');
    assert.equal(withoutPreset(p, p), '');
    assert.equal(withoutPreset(`Top\n\n${p}\n\nBottom`, p), 'Top\n\nBottom', 'no double gap left behind');
    const two = 'Line one.\nLine two.';
    const note = withPreset('Mine.', two);
    assert.equal(hasPreset(note, two), true);
    assert.equal(withoutPreset(note, two), 'Mine.');
});

test('author notes: a new chapter starts with SillyTavern\'s default, then the presets marked always', () => {
    const presets = [{ id: 'an_1111aaaa', text: 'A.', always: true }, { id: 'an_2222bbbb', text: 'B.', always: false }, { id: 'an_3333cccc', text: 'C.', always: true }];
    assert.equal(noteForNew(presets, 'Default.'), 'Default.\nA.\nC.');
    assert.equal(noteForNew(presets.map(p => ({ ...p, always: false })), ''), '');
    const header = chatLines({ userName: 'Jack', opening: 'Hi', ref: { worldId: 'w', chapterId: 'ch' }, metadata: { note_prompt: 'A.' } })[0];
    assert.equal(header.chat_metadata.note_prompt, 'A.');
});

test('author notes: where SillyTavern puts the note, in words', () => {
    assert.equal(noteWhere({}), '');
    assert.equal(noteWhere({ note_position: 1, note_depth: 4, note_interval: 1 }), 'sent 4 messages from the end of the chat');
    assert.equal(noteWhere({ note_position: 1, note_depth: 0, note_interval: 3 }), 'sent at the very end of the chat, every 3 replies');
    assert.equal(noteWhere({ note_position: 2, note_interval: 1 }), 'sent before the story string');
    assert.match(noteWhere({ note_position: 1, note_depth: 4, note_interval: 0 }), /not sent at all/);
});

test('author notes: presets are made, changed, moved and deleted, and every change is saved', () => {
    const home = memHome(undefined);
    let n = 0;
    const notes = makeAuthorNotes({ home, random: () => ((n++ % 36) / 36) });
    assert.equal(notes.list().length, 1);
    notes.act('an-new');
    assert.equal(notes.ui().editing, 'new');
    assert.equal(notes.submit('new', (k) => ({ name: '', text: '', always: '' })[k]), null, 'nothing to save');
    assert.match(notes.ui().error, /Write what the preset says/);
    const made = notes.submit('new', (k) => ({ name: 'Short', text: 'Keep replies short.', always: 'on' })[k]);
    assert.ok(/^an_[a-z0-9]{10}$/.test(made.id));
    assert.deepEqual(home.peek().presets.map(p => [p.name, p.always]), [['Do not parrot', false], ['Short', true]]);
    assert.equal(notes.ui().editing, '', 'the form closes');
    notes.act('an-up', made.id);
    assert.deepEqual(notes.list().map(p => p.name), ['Short', 'Do not parrot']);
    notes.act('an-edit', made.id);
    notes.submit(made.id, (k) => ({ name: 'Short', text: 'Two paragraphs at most.', always: '' })[k]);
    assert.deepEqual(notes.find(made.id), { id: made.id, name: 'Short', text: 'Two paragraphs at most.', always: false });
    notes.act('an-remove-ask', made.id);
    assert.equal(notes.ui().asking, made.id);
    notes.act('an-remove-no');
    assert.equal(notes.list().length, 2, 'asking first: nothing gone yet');
    notes.act('an-remove-ask', made.id);
    notes.act('an-remove-yes', made.id);
    assert.deepEqual(notes.list().map(p => p.name), ['Do not parrot']);
    assert.equal(notes.act('an-use', 'x'), false, 'putting one into a note is the panel\'s own');
    home.set({ presets: Array.from({ length: MAX_PRESETS }, (_, i) => ({ id: `an_full${String(i).padStart(4, '0')}`, text: `P${i}` })) });
    assert.equal(notes.submit('new', (k) => ({ text: 'One more' })[k] || ''), null);
    assert.match(notes.ui().error, /most there can be/);
});

test('author notes: the panel and the Settings block', () => {
    const presets = normalizeNotes(undefined).presets;
    const ui = { editing: '', asking: '', draft: null, error: '' };
    const on = notePanelHtml({ note: 'Grim.\nDo not parrot the user.', presets, ui, where: 'sent 4 messages from the end of the chat' });
    assert.match(on, /data-an-note[^>]*>Grim\.\nDo not parrot the user\.<\/textarea>/);
    assert.match(on, /aria-pressed="true"[^>]*>✓ In the note/);
    assert.match(on, /sent 4 messages from the end of the chat/);
    const off = notePanelHtml({ note: '', presets, ui });
    assert.match(off, /aria-pressed="false"[^>]*>Use</);
    assert.match(off, /data-action="an-keep" disabled/);
    const block = authorNotesSetting({ presets: [{ ...presets[0], always: true }], ui });
    assert.match(block, /Author’s Note presets/);
    assert.match(block, /1 preset kept; one goes into every new chapter by itself/);
    assert.doesNotMatch(block, /an-use/, 'Settings has no note to put one in');
    assert.match(block, /data-action="an-up"/);
    const hostile = notePanelHtml({ note: '<script>x</script>', presets: [{ id: 'an_xxxx1111', name: '<b>', text: '<i>', always: false }], ui });
    assert.doesNotMatch(hostile, /<script>|<b>|<i>/);
});
