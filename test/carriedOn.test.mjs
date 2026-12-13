/**
 * A reply being carried on is sent as the chat holds it (src/carriedOn.js).
 * The lists here are made the way SillyTavern makes its own for a prompt:
 * a copy of each message with the text changed, the rest shared.
 * test/continueMarks.realSillyTavern.test.mjs shows the same in a real
 * SillyTavern, where the reply would otherwise be written back stripped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepWritten, thoughtsBefore } from '../src/carriedOn.js';

const WRAP = { prefix: '<think>\n', suffix: '\n</think>', separator: '\n\n' };
const noTags = (s) => s.replace(/\s?<[^>]*>/g, '');

const say = (mes, more = {}) => ({ name: 'Narrator', is_user: false, is_system: false, send_date: '2026-12-13T02:12:31.244Z', mes, extra: {}, ...more });
const own = (mes) => ({ name: 'Jack', is_user: true, is_system: false, send_date: '2026-12-13T02:11:03.440Z', mes, extra: {} });

/** SillyTavern's list for one prompt: every message copied, its text as the person's scripts leave it, thinking in front of the newest on a Continue. */
function copiesOf(messages, { type = 'continue', clean = noTags, wrap = WRAP } = {}) {
    return messages.map((m, i) => {
        const thoughts = m.extra && m.extra.reasoning;
        const lead = type === 'continue' && i === messages.length - 1 && thoughts ? `${wrap.prefix}${thoughts}${wrap.suffix}${wrap.separator}` : '';
        return { ...m, mes: lead + clean(m.mes), index: i };
    });
}

const REPLY = 'Mara pushes off the wall.\n\n<say name="Mara" mood="annoyance">"Quietly."</say>\n\n<check who="Jack" stat="Dexterity" d20="14" total="19" seal="x1"/>\n\n<scene>\nTime: 9:55 PM\n</scene>';

test('a Continue: the newest copy gets the reply back as it was written', () => {
    const chat = [say('The rain. <say name="Mara">"You\'re late."</say>'), own('I slip past.'), say(REPLY)];
    const copies = copiesOf(chat);
    const stripped = copies[2];
    assert.ok(!stripped.mes.includes('<say'), 'the script took the marks out of the copy');

    assert.equal(keepWritten(copies, chat, 'continue', WRAP), true);
    assert.equal(copies[2].mes, REPLY);
    assert.notEqual(copies[2], stripped, 'a new copy, in the same place');
    assert.equal(stripped.mes, noTags(REPLY), 'the copy SillyTavern made is not written to');
    assert.equal(copies[2].index, 2, 'and everything else the copy held is still on it');
    assert.equal(chat[2].mes, REPLY, 'the chat itself is never changed');
    assert.equal(copies[0].mes, 'The rain."You\'re late."', 'every other message goes out as the scripts leave it');
});

test('any other kind of reply leaves the list alone', () => {
    const chat = [say('<say name="Mara">"You\'re late."</say>'), own('I slip past.')];
    for (const type of ['normal', 'regenerate', 'swipe', 'quiet', 'impersonate', undefined]) {
        const copies = copiesOf(chat, { type });
        const before = copies.slice();
        assert.equal(keepWritten(copies, chat, type, WRAP), false, String(type));
        assert.deepEqual(copies, before);
    }
});

test('a copy that is the same as the reply is left as it is', () => {
    const chat = [own('I slip past.'), say('Nothing stirs.')];
    const copies = copiesOf(chat);
    const before = copies[1];
    assert.equal(keepWritten(copies, chat, 'continue', WRAP), false);
    assert.equal(copies[1], before);
});

test('thinking in front of the copy stays in front, letter for letter', () => {
    const thoughts = 'Mara is on edge.\n\nKeep her short with him.';
    const chat = [own('I slip past.'), say(REPLY, { extra: { reasoning: thoughts, reasoning_duration: 1200 } })];
    const copies = copiesOf(chat);
    const lead = `<think>\n${thoughts}\n</think>\n\n`;
    assert.equal(copies[1].mes, lead + noTags(REPLY));

    assert.equal(keepWritten(copies, chat, 'continue', WRAP), true);
    assert.equal(copies[1].mes, lead + REPLY);
    assert.equal(copies[1].mes.slice(lead.length), REPLY, 'cut by its length, as SillyTavern cuts it, the reply is whole');
});

test('thinking with nothing wrapped round it', () => {
    const chat = [say(REPLY, { extra: { reasoning: 'Short with him.' } })];
    const bare = { prefix: '', suffix: '', separator: '' };
    const copies = copiesOf(chat, { wrap: bare });
    assert.equal(keepWritten(copies, chat, 'continue', bare), true);
    assert.equal(copies[0].mes, `Short with him.${REPLY}`);
});

test('SillyTavern\'s mark for thinking it has no words for counts as none', () => {
    const chat = [say(REPLY, { extra: { reasoning: '​' } })];
    const copies = [{ ...chat[0], mes: noTags(REPLY) }];
    assert.equal(keepWritten(copies, chat, 'continue', WRAP), true);
    assert.equal(copies[0].mes, REPLY);
});

test('when it can\'t be told where the thinking ends, the copy is left alone', () => {
    const chat = [say(REPLY, { extra: { reasoning: 'Mara is on edge... Keep her short.' } })];

    // A script of the person's changed the thinking on its way into the prompt.
    const changed = [{ ...chat[0], mes: `<think>\nMara is on edge… Keep her short.\n</think>\n\n${noTags(REPLY)}` }];
    const before = changed[0];
    assert.equal(thoughtsBefore(changed[0], chat[0], WRAP), null);
    assert.equal(keepWritten(changed, chat, 'continue', WRAP), false);
    assert.equal(changed[0], before);

    // No thinking was put in front at all (SillyTavern leaves it off another speaker's reply in a group).
    const none = [{ ...chat[0], mes: noTags(REPLY) }];
    assert.equal(keepWritten(none, chat, 'continue', WRAP), false);
    assert.equal(none[0].mes, noTags(REPLY));

    // The copy is the thinking and nothing else: SillyTavern is carrying on the thinking itself.
    const only = [{ ...chat[0], mes: '<think>\nMara is on edge... Keep her short.' }];
    assert.equal(keepWritten(only, chat, 'continue', WRAP), false);
});

test('only the copy of the chat\'s own newest message is ever changed', () => {
    const chat = [own('I slip past.'), say(REPLY)];

    // The newest message is not sent (a note, hidden from the model): the newest copy is of another message.
    const hidden = [...chat, { name: 'Note', is_user: false, is_system: true, send_date: 'later', mes: 'A note.', extra: {} }];
    const copies = copiesOf(chat);
    const before = copies.slice();
    assert.equal(keepWritten(copies, hidden, 'continue', WRAP), false);
    assert.deepEqual(copies, before);

    // Same words, another message.
    const twin = [own('I slip past.'), say(REPLY)];
    const others = copiesOf(twin);
    assert.equal(keepWritten(others, chat, 'continue', WRAP), false);
    assert.equal(others[1].mes, noTags(REPLY));

    // The list holds the message itself, not a copy of it: nothing to put right, and nothing is written to.
    const itself = [chat[0], chat[1]];
    assert.equal(keepWritten(itself, chat, 'continue', WRAP), false);
    assert.equal(chat[1].mes, REPLY);
});

test('nothing to work on is nothing done', () => {
    assert.equal(keepWritten(null, [], 'continue'), false);
    assert.equal(keepWritten([], [say('x')], 'continue'), false);
    assert.equal(keepWritten([{ mes: 'x' }], [], 'continue'), false);
    assert.equal(keepWritten([{ mes: 'x' }], null, 'continue'), false);
    const chat = [say(REPLY)];
    assert.equal(keepWritten([{ ...chat[0], mes: null }], chat, 'continue'), false);
    assert.equal(keepWritten([{ ...chat[0], mes: 'x' }], [{ ...chat[0], mes: undefined }], 'continue'), false);
});

test('the player\'s own message carried on is kept whole too', () => {
    const chat = [say('The rain.'), own('I press into the doorway. <check who="Jack" stat="Dexterity" d20="20" seal="x2"/>')];
    const copies = copiesOf(chat);
    assert.equal(keepWritten(copies, chat, 'continue'), true);
    assert.equal(copies[1].mes, chat[1].mes);
});
