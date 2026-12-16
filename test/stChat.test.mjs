import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStChat } from '../src/stChat.js';
import { makeFailWatch } from '../src/replyFails.js';

/** A SillyTavern context and page with just what src/stChat.js touches. */
function setup({ drawn = [0, 1, 2], fails = null } = {}) {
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
    const chat = makeStChat(() => ctx, { doc, log: { warn() {}, error() {} }, fails });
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
    assert.equal(await t.chat.send('Taken, then the model failed'), true, 'SillyTavern has the message; why the reply failed is kept for `failure()`');
    assert.equal(t.chat.failure(), null, 'with no watch handed in, nothing is said of a failure');
    t.chat.forgetFailure();
    t.chat.onFailure(() => {})();
});

/** As `setup`, with the failure watch and the three events of SillyTavern's it is told by. `generate` does what `script` says. */
function watched(script) {
    const t = setup({ fails: makeFailWatch() });
    Object.assign(t.ctx.eventTypes, { GENERATE_AFTER_DATA: 'generate_after_data', MESSAGE_RECEIVED: 'message_received', GENERATION_STOPPED: 'generation_stopped' });
    const say = (name, ...a) => t.ctx.eventSource.emit(t.ctx.eventTypes[name], ...a);
    t.ctx.generate = async (type) => { t.box.value = ''; return script(type, say, t.ctx.chat); };
    t.ctx.swipe.to = async () => script('swipe', say, t.ctx.chat);
    t.hearing = () => ['generate_after_data', 'message_received', 'generation_stopped'].map(e => (t.listeners[e] || []).length);
    return t;
}

test('a reply that fails is told to the watch: SillyTavern\'s "ended" comes either way, so these are the only signs', async () => {
    // Refused before a word: the player's message is in the chat, SillyTavern throws.
    const t = watched(async (type, say, chat) => {
        chat.push({ mes: 'I open the door.', is_user: true });
        await say('GENERATE_AFTER_DATA', {}, false);
        assert.deepEqual(t.hearing(), [1, 1, 1], 'listening while the reply is asked for');
        throw new Error('Got response status 429');
    });
    const told = [];
    t.chat.onFailure(() => told.push(1));
    assert.equal(await t.chat.send('I open the door.'), true, 'the message was taken');
    assert.deepEqual(t.hearing(), [0, 0, 0], 'and not a moment longer');
    const fail = t.chat.failure();
    assert.deepEqual([fail.kind, fail.type, fail.after, fail.head], ['failed', 'normal', 'own', 'No reply came.']);
    assert.equal(told.length, 1);
    t.chat.forgetFailure();
    assert.equal(t.chat.failure(), null);
});

test('a reply that worked, one stopped on purpose, a dry run and a slash command leave no failure', async () => {
    let t = watched(async (type, say, chat) => { await say('GENERATE_AFTER_DATA', {}, false); chat.push({ mes: 'The door opens.', is_user: false }); await say('MESSAGE_RECEIVED', chat.length - 1, type); return 'The door opens.'; });
    await t.chat.send('I open the door.');
    assert.equal(t.chat.failure(), null);
    t = watched(async (type, say, chat) => { await say('GENERATE_AFTER_DATA', {}, false); chat.push({ mes: 'The', is_user: false }); await say('GENERATION_STOPPED'); return undefined; });
    await t.chat.regenerate();
    assert.equal(t.chat.failure(), null, 'stopped by the player, or by the dice at a roll');
    t = watched(async (type, say) => { await say('GENERATE_AFTER_DATA', {}, true); return undefined; });
    await t.chat.continueReply();
    assert.equal(t.chat.failure(), null, 'a dry run only puts the prompt together: nothing was asked');
    t = watched(async () => undefined);
    await t.chat.send('/echo hi');
    assert.equal(t.chat.failure(), null);
});

test('a reply that broke off with no error, a failed Regenerate, Continue and swipe, and a message never taken', async () => {
    let t = watched(async (type, say, chat) => { await say('GENERATE_AFTER_DATA', {}, false); chat.push({ mes: 'The door cr', is_user: false }); await say('MESSAGE_RECEIVED', chat.length - 1, type); return undefined; });
    await t.chat.send('');
    assert.deepEqual([t.chat.failure().head, t.chat.failure().wrote], ['The reply broke off part way.', true]);
    t = watched(async (type, say, chat) => { chat.pop(); await say('GENERATE_AFTER_DATA', {}, false); throw new Error('Got response status 500'); });
    await assert.rejects(t.chat.regenerate(), /status 500/, 'what SillyTavern throws is thrown on');
    assert.deepEqual([t.chat.failure().type, t.chat.failure().after], ['regenerate', 'own'], 'SillyTavern threw the old reply away first');
    t = watched(async (type, say) => { await say('GENERATE_AFTER_DATA', {}, false); throw new Error('Got response status 500'); });
    await assert.rejects(t.chat.continueReply());
    assert.deepEqual([t.chat.failure().type, t.chat.failure().head], ['continue', 'The reply was not carried on.']);
    t = watched(async (type, say) => { await say('GENERATE_AFTER_DATA', {}, false); return undefined; });
    await t.chat.swipe('right');
    assert.deepEqual([t.chat.failure().type, t.chat.failure().head], ['swipe', 'No new version was written.'], 'a swipe that failed throws nothing and answers nothing');
    t = watched(async (type, say, chat) => { await say('GENERATE_AFTER_DATA', {}, false); await say('MESSAGE_RECEIVED', chat.length - 1, 'swipe'); return undefined; });
    await t.chat.swipe('right');
    assert.equal(t.chat.failure(), null, 'and one that worked answers nothing too: the reply handed over is the sign');
    t = watched(async () => { throw new Error('Server unreachable'); });
    t.ctx.generate = async () => { throw new Error('Server unreachable'); };    // the box is left as it was
    assert.equal(await t.chat.send('Lost?'), false);
    assert.deepEqual([t.chat.failure().kind, t.chat.failure().head], ['unsent', 'Your message was not sent.']);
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
