import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStChat } from '../src/stChat.js';

/** A SillyTavern context and page with just what src/stChat.js touches. */
function setup({ drawn = [0, 1, 2] } = {}) {
    const calls = [];
    const listeners = {};
    const box = { value: '' };
    const body = { dataset: {} };
    const doc = {
        body,
        getElementById: (id) => (id === 'send_textarea' ? box : null),
        querySelector: (sel) => { const m = /mesid="(\d+)"/.exec(sel); return m && drawn.includes(Number(m[1])) ? {} : null; },
    };
    const ctx = {
        chat: [{ mes: 'one', is_user: false, swipes: ['one', 'uno'], swipe_id: 0, extra: { display_text: 'eins' } }, { mes: 'two', is_user: true }, { mes: 'three', is_user: false }],
        chatMetadata: {},
        onlineStatus: 'no_connection',
        eventTypes: { CHAT_CHANGED: 'chat_id_changed', MESSAGE_EDITED: 'message_edited', MESSAGE_UPDATED: 'message_updated', STREAM_TOKEN_RECEIVED: 'stream_token_received' },
        eventSource: {
            on(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
            removeListener(t, fn) { listeners[t] = (listeners[t] || []).filter(f => f !== fn); },
            async emit(t, ...a) { calls.push(['emit', t, ...a]); for (const fn of listeners[t] || []) await fn(...a); },
        },
        shouldSendOnEnter: () => true,
        substituteParams: (s) => s.replaceAll('{{user}}', 'Jack'),
        async generate(type) { calls.push(['generate', type, box.value]); if (ctx.takes) box.value = ''; if (ctx.fails) throw new Error('no model'); },
        stopGeneration() { calls.push(['stop']); },
        updateMessageBlock(i) { calls.push(['redraw', i]); },
        async saveChat() { calls.push(['save']); },
        async reloadCurrentChat() { calls.push(['reload']); },
        async deleteMessage(i) { calls.push(['delete', i]); ctx.chat.splice(i, 1); },
        swipe: { async to(event, direction, opt) { calls.push(['swipe', direction, opt]); } },
        takes: true,
        fails: false,
    };
    const chat = makeStChat(() => ctx, { doc, log: { warn() {}, error() {} } });
    return { chat, ctx, calls, box, body, listeners };
}

test('the messages are SillyTavern\'s own list, and busy follows SillyTavern and what was started here', async () => {
    const t = setup();
    assert.equal(t.chat.messages(), t.ctx.chat, 'never a copy');
    t.ctx.chat = null;
    assert.deepEqual(t.chat.messages(), []);
    assert.equal(t.chat.busy(), false);
    t.body.dataset.generating = 'true';
    assert.equal(t.chat.busy(), true);
    t.body.dataset.generating = 'false';
    let release;
    t.ctx.generate = () => new Promise(r => { release = r; });
    const going = t.chat.regenerate();
    assert.equal(t.chat.busy(), true, 'busy from the moment it is asked, before SillyTavern says so');
    release();
    await going;
    assert.equal(t.chat.busy(), false);
    assert.equal(t.chat.connected(), false);
    t.ctx.onlineStatus = 'Valid';
    assert.equal(t.chat.connected(), true);
    assert.equal(t.chat.sendsOnEnter(), true);
});

test('send goes through SillyTavern\'s own message box, and says when SillyTavern never took the text', async () => {
    const t = setup();
    assert.equal(await t.chat.send('Hello there'), true);
    assert.deepEqual(t.calls, [['generate', 'normal', 'Hello there']]);
    assert.equal(await t.chat.send(''), true, 'no text: only asks for a reply');
    t.ctx.takes = false;
    assert.equal(await t.chat.send('Lost?'), false);
    assert.equal(t.box.value, '', 'and SillyTavern\'s box is not left holding it');
    t.ctx.takes = true;
    t.ctx.fails = true;
    assert.equal(await t.chat.send('Taken, then the model failed'), true, 'SillyTavern has the message; its own notice says what went wrong');
});

test('stop, regenerate, continue and swipe are SillyTavern\'s own', async () => {
    const t = setup();
    t.chat.stop();
    await t.chat.regenerate();
    await t.chat.continueReply();
    assert.equal(t.chat.canSwipe(), true);
    await t.chat.swipe('right');
    assert.deepEqual(t.calls, [['stop'], ['generate', 'regenerate', ''], ['generate', 'continue', ''], ['swipe', 'right', { forceDuration: 0 }]]);
    delete t.ctx.swipe;
    assert.equal(t.chat.canSwipe(), false);
    await t.chat.swipe('left');    // an older SillyTavern: nothing happens, nothing throws
});

test('edit changes the message and the version it is showing, tells SillyTavern, and saves', async () => {
    const t = setup({ drawn: [0] });
    assert.equal(await t.chat.edit(0, 'Hello {{user}}'), true);
    assert.deepEqual([t.ctx.chat[0].mes, t.ctx.chat[0].swipes, t.ctx.chat[0].extra.display_text], ['Hello Jack', ['Hello Jack', 'uno'], undefined]);
    assert.equal(t.ctx.chatMetadata.tainted, true);
    assert.deepEqual(t.calls, [['emit', 'message_edited', 0], ['redraw', 0], ['emit', 'message_updated', 0], ['save']]);
    t.calls.length = 0;
    await t.chat.edit(2, 'changed');
    assert.deepEqual(t.calls.map(c => c[0]), ['emit', 'emit', 'save'], 'a message SillyTavern\'s own screen doesn\'t hold is not redrawn there');
    assert.equal(await t.chat.edit(9, 'x'), false);
});

test('delete: SillyTavern\'s own for a message its screen holds; an older one is taken out, saved and the chat read again', async () => {
    const t = setup({ drawn: [2] });
    assert.equal(await t.chat.remove(2), true);
    assert.deepEqual(t.calls, [['delete', 2]]);
    t.calls.length = 0;
    assert.equal(await t.chat.remove(0), true);
    assert.deepEqual(t.ctx.chat.map(m => m.mes), ['two']);
    assert.deepEqual(t.calls, [['save'], ['reload']]);
    assert.equal(await t.chat.remove(5), false);
});

test('watch hears what SillyTavern has events for, and stops hearing', async () => {
    const t = setup();
    const heard = [];
    const stop = t.chat.watch((what, ...details) => heard.push([what, ...details]));
    await t.ctx.eventSource.emit('stream_token_received', 'tok');
    await t.ctx.eventSource.emit('chat_id_changed', 'file');
    assert.deepEqual(heard, [['STREAM_TOKEN_RECEIVED', 'tok'], ['CHAT_CHANGED', 'file']]);
    stop();
    await t.ctx.eventSource.emit('chat_id_changed', 'file');
    assert.equal(heard.length, 2);
    assert.deepEqual(Object.values(t.listeners).map(l => l.length), [0, 0, 0, 0]);
});
