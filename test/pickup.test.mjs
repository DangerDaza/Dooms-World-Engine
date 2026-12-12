import test from 'node:test';
import assert from 'node:assert/strict';
import { choose, tagOf, fingerprint, hash, targetOfApi, makePickup, waitingElsewhere, chatNameOf } from '../src/pickup.js';

const user = (mes, send_date = 'd1') => ({ is_user: true, mes, send_date });
const char = (mes, send_date = 'd2') => ({ is_user: false, mes, send_date });
const KEY = 'c:dooms-world-engine-stage.png|Chapter 1 - ch_abc';
const kept = (tag, extra = {}) => ({ id: 'r1', target: 'chat-completions', state: 'done', taken: false, attached: 0, started: 10, tag, ...extra });
const here = (messages, extra = {}) => ({ key: KEY, messages, browser: 'b1', target: 'chat-completions', ...extra });

test('a fingerprint tells messages apart without keeping their words', () => {
    assert.equal(fingerprint(user('hello')), fingerprint(user('hello')));
    assert.notEqual(fingerprint(user('hello')), fingerprint(user('hello!')));
    assert.notEqual(fingerprint(user('hello')), fingerprint(char('hello', 'd1')));
    assert.notEqual(fingerprint(user('hello', 'd1')), fingerprint(user('hello', 'd9')));
    assert.equal(fingerprint(undefined), 'none');
    assert.ok(!fingerprint(user('a secret thing')).includes('secret'));
    assert.equal(hash('abc'), hash('abc'));
    assert.deepEqual(tagOf({ key: KEY, type: 'normal', messages: [char('Opening'), user('I knock.')], browser: 'b1' }),
        { chat: KEY, type: 'normal', length: 2, last: fingerprint(user('I knock.')), browser: 'b1' });
    assert.deepEqual(tagOf({ key: KEY, type: 'normal', messages: [user('I knock.')], browser: 'b1', tab: 't1', at: 5000, group: true }),
        { chat: KEY, type: 'normal', length: 1, last: fingerprint(user('I knock.')), browser: 'b1', tab: 't1', at: 5000, group: true });
    assert.equal(targetOfApi('openai'), 'chat-completions');
    assert.equal(targetOfApi('textgenerationwebui'), 'text-completions');
    assert.equal(targetOfApi('koboldhorde'), '');
});

test('a kept reply is picked up when the chat still ends where it did', () => {
    const chat = [char('Opening'), user('I knock.')];
    const tag = tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' });
    assert.equal(choose([kept(tag)], here(chat)).how, 'normal');
    assert.equal(choose([kept(tag, { state: 'running' })], here(chat)).how, 'normal', 'still being written counts too');
    assert.equal(choose([kept({ ...tag, type: 'continue' })], here(chat)).how, 'continue');
    assert.equal(choose([kept({ ...tag, type: 'regenerate' })], here(chat)).how, 'normal', 'the old reply was already gone from the saved chat');
});

test('it is left alone when anything about it doesn\'t fit', () => {
    const chat = [char('Opening'), user('I knock.')];
    const tag = tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' });
    assert.equal(choose([kept(tag)], here([...chat, char('The door opens.')])), null, 'the chat has moved on');
    assert.equal(choose([kept(tag)], here([char('Opening'), user('I knock twice.')])), null, 'the last message was edited');
    assert.equal(choose([kept(tag)], here(chat, { key: 'c:other.png|Chat' })), null, 'another chat');
    assert.equal(choose([kept(tag)], here(chat, { browser: 'b2' })), null, 'another browser asked for it');
    assert.equal(choose([kept(tag)], here(chat, { target: 'text-completions' })), null, 'the connection in use has changed');
    assert.equal(choose([kept(tag, { taken: true })], here(chat)), null, 'already picked up');
    assert.equal(choose([kept(tag, { attached: 1 })], here(chat)), null, 'a page is reading it now');
    assert.equal(choose([kept({ ...tag, tab: 't1' }, { attached: 1 })], here(chat, { tab: 't2' })), null, 'a page in another tab is reading it now');
    assert.equal(choose([kept({ ...tag, tab: 't1' }, { attached: 1, taken: true })], here(chat, { tab: 't1' })), null, 'picked up by a page since');
    assert.equal(choose([kept(tag, { state: 'failed' })], here(chat)), null);
    assert.equal(choose([kept(tag, { state: 'stopped' })], here(chat)), null);
    assert.equal(choose([kept({ ...tag, type: 'swipe' })], here(chat)), null, 'a new swipe can\'t be asked for again yet');
    assert.equal(choose([kept({ ...tag, type: 'quiet' })], here(chat)), null);
    assert.equal(choose([kept({ ...tag, group: true })], here(chat)), null, 'a group picks who speaks; not replayed');
    assert.equal(choose([kept({})], here(chat)), null);
    assert.equal(choose(null, here(chat)), null);
    assert.equal(choose([kept(tag)], here(chat, { browser: '' })), null);
});

test('a regenerate whose old reply is still in the saved chat replaces it, as was asked', () => {
    const before = [char('Opening'), user('I knock.')];
    const AT = Date.parse('2026-12-11T10:00:00.000Z');
    const tag = tagOf({ key: KEY, type: 'regenerate', messages: before, browser: 'b1', at: AT });
    const old = { ...char('The old reply.'), gen_finished: '2026-12-11T09:58:00.000Z' };
    assert.equal(choose([kept(tag)], here([...before, old])).how, 'regenerate');
    assert.equal(choose([kept(tag)], here([...before, char('A greeting that never says when it was written.')])).how, 'regenerate');
    assert.equal(choose([kept({ ...tag, type: 'normal' })], here([...before, old])), null, 'only for a regenerate');
    assert.equal(choose([kept(tag)], here([...before, user('Another message.')])), null, 'never removes the person\'s own message');
    assert.equal(choose([kept(tag)], here([char('Opening'), user('Changed.'), old])), null);
});

test('a regenerate never removes a reply written since it was asked for', () => {
    const before = [char('Opening'), user('I knock.')];
    const AT = Date.parse('2026-12-11T10:00:00.000Z');
    const tag = tagOf({ key: KEY, type: 'regenerate', messages: before, browser: 'b1', at: AT });
    // The new reply arrived and was saved, but the plugin was never told, so it still holds its copy.
    const delivered = { ...char('The new reply.'), gen_finished: '2026-12-11T10:00:41.000Z' };
    assert.equal(choose([kept(tag)], here([...before, delivered])), null, 'that is this very reply');
    assert.equal(choose([kept(tag)], here([...before, { ...delivered, gen_finished: new Date(AT + 41000) }])), null, 'also before the chat was saved, when the time is still a date');
    assert.equal(choose([kept(tag)], here([...before, { ...delivered, gen_finished: new Date(AT) }])), null);
    const { at, ...unsure } = tag;
    assert.equal(choose([kept(unsure)], here([...before, { ...char('The old reply.'), gen_finished: '2026-12-11T09:58:00.000Z' }])), null, 'nor when the reply doesn\'t say when it was asked for');
});

test('a page that went away may still be counted as reading; the tab it was in knows better', () => {
    const chat = [char('Opening'), user('I knock.')];
    const tag = tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1', tab: 't1' });
    const read = kept(tag, { state: 'running', attached: 1 });
    assert.equal(choose([read], here(chat, { tab: 't1' })).how, 'normal', 'asked for in this very tab: that page is gone, whatever the count says');
    assert.equal(choose([read], here(chat, { tab: 't2' })), null);
    assert.equal(choose([read], here(chat)), null);
    assert.equal(choose([read], here(chat, { tab: 't2', evenIfRead: true })).how, 'normal', 'it would fit, were nobody reading');
    assert.equal(choose([kept(tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' }), { attached: 1 })], here(chat, { tab: '' })), null, 'no tab id on either side proves nothing');
});

test('the newest fitting reply wins', () => {
    const chat = [user('I knock.')];
    const tag = tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' });
    assert.equal(choose([kept(tag, { id: 'old', started: 1 }), kept(tag, { id: 'new', started: 5 }), kept(tag, { id: 'mid', started: 3 })], here(chat)).reply.id, 'new');
});

/** A stand-in for the SillyTavern side and the keeper. */
function world({ chat, waiting = [], connected = true, api = 'openai' }) {
    const handlers = {};
    const w = {
        chat, waiting, connected, api, generated: [], armed: [], disarmed: [], following: 0, typing: false, told: 0, elsewhere: [], now: 1000,
        st: {
            onGeneration(name, fn) { handlers[name] = fn; },
            onChatChanged(fn) { handlers.chat = fn; },
            onConnected(fn) { handlers.connected = fn; },
            chatNow: () => ({ key: w.key === undefined ? KEY : w.key, messages: w.chat, group: Boolean(w.group) }),
            api: () => w.api,
            connected: () => w.connected,
            async generate(type, options) { w.generated.push([type, options]); },
        },
        keeper: {
            following: () => w.following,
            async waiting() { return w.waiting; },
            arm(r) { w.armed.push(r.id); },
            disarm(id) { w.disarmed.push(id); },
        },
        emit: (name, ...args) => handlers[name](...args),
    };
    w.pickup = makePickup({ st: w.st, keeper: w.keeper, browser: 'b1', tab: 't1', now: () => w.now, typing: () => w.typing, notify: { pickedUp() { w.told += 1; }, elsewhere(name) { w.elsewhere.push(name); } }, wait: async () => { if (w.onWait) w.onWait(); }, log: { warn() {} } });
    return w;
}

test('each reply in a chat leaves with a note saying where the chat stood', () => {
    const w = world({ chat: [char('Opening'), user('I knock.')] });
    assert.equal(w.pickup.take(), null, 'no reply was asked for');
    w.emit('started', 'normal', {}, false);
    assert.equal(w.pickup.take(), null, 'its request isn\'t leaving yet (something else\'s is)');
    w.emit('afterData', {}, false);
    assert.deepEqual(w.pickup.take(), tagOf({ key: KEY, type: 'normal', messages: w.chat, browser: 'b1', tab: 't1', at: 1000 }));
    assert.equal(w.pickup.take(), null, 'one note per reply: a later background request gets none');

    w.emit('started', undefined, {}, false);
    w.emit('afterData', {}, false);
    assert.equal(w.pickup.take().type, 'normal');

    for (const type of ['quiet', 'impersonate']) {
        w.emit('started', type, {}, false);
        w.emit('afterData', {}, false);
        assert.equal(w.pickup.take(), null, `${type} is not a reply in the chat`);
    }
    w.emit('started', 'normal', {}, true);
    w.emit('afterData', {}, true);
    assert.equal(w.pickup.take(), null, 'a dry run sends nothing');

    w.emit('started', 'swipe', {}, false);
    w.emit('ended');
    w.emit('afterData', {}, false);
    assert.equal(w.pickup.take(), null, 'the reply ended before its request left');

    w.group = true;
    w.emit('started', 'normal', {}, false);
    w.emit('afterData', {}, false);
    assert.equal(w.pickup.take().group, true);
});

test('opening a chat with a reply waiting asks for it again, once', async () => {
    const chat = [char('Opening'), user('I knock.')];
    const w = world({ chat, waiting: [kept(tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' }))] });
    await w.pickup.look();
    assert.deepEqual(w.armed, ['r1']);
    assert.deepEqual(w.generated, [['normal', { automatic_trigger: true }]]);
    assert.deepEqual(w.disarmed, ['r1'], 'whatever happened, a later request is never answered from it by mistake');
    assert.equal(w.told, 1);
});

test('a continue and a regenerate are asked for as what they were', async () => {
    const chat = [char('Opening'), user('I knock.'), char('The door')];
    const a = world({ chat, waiting: [kept(tagOf({ key: KEY, type: 'continue', messages: chat, browser: 'b1' }))] });
    await a.pickup.look();
    assert.deepEqual(a.generated, [['continue', {}]]);
    const b = world({ chat, waiting: [kept(tagOf({ key: KEY, type: 'regenerate', messages: chat.slice(0, 2), browser: 'b1', at: 900 }))] });
    await b.pickup.look();
    assert.deepEqual(b.generated, [['regenerate', {}]]);
});

test('nothing is asked for when no reply fits, when a reply is under way, or outside a chat', async () => {
    const chat = [char('Opening'), user('I knock.')];
    const fitting = [kept(tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' }))];
    const none = world({ chat, waiting: [] });
    await none.pickup.look();
    const busy = world({ chat, waiting: fitting });
    busy.following = 1;
    await busy.pickup.look();
    const writing = world({ chat, waiting: fitting });
    writing.emit('started', 'normal', {}, false);
    await writing.pickup.look();
    const outside = world({ chat, waiting: fitting });
    outside.key = '';
    await outside.pickup.look();
    for (const w of [none, busy, writing, outside]) { assert.deepEqual(w.generated, []); assert.deepEqual(w.armed, []); }
});

test('a reply counts as under way from when its request leaves until SillyTavern says it ended', async () => {
    const chat = [char('Opening'), user('I knock.')];
    const fitting = [kept(tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' }))];

    // Started and never sent (nothing connected, say): SillyTavern never says it ended. It only counts for a while.
    const stuck = world({ chat, waiting: fitting });
    stuck.emit('started', 'normal', {}, false);
    stuck.now += 29000;
    await stuck.pickup.look();
    assert.deepEqual(stuck.generated, [], 'it may still be getting ready');
    stuck.now += 2000;
    await stuck.pickup.look();
    assert.equal(stuck.generated.length, 1, 'it never left: nothing is under way');

    // Sent: under way however long it takes, until it ends.
    const sent = world({ chat, waiting: fitting });
    sent.emit('started', 'normal', {}, false);
    sent.emit('afterData', {}, false);
    sent.now += 20 * 60 * 1000;
    await sent.pickup.look();
    assert.deepEqual(sent.generated, []);
    sent.emit('ended');
    await sent.pickup.look();
    assert.equal(sent.generated.length, 1);

    // A dry run (SillyTavern counting words) is nothing under way.
    const dry = world({ chat, waiting: fitting });
    dry.emit('started', 'normal', {}, true);
    dry.emit('afterData', {}, true);
    await dry.pickup.look();
    assert.equal(dry.generated.length, 1);
});

test('a reply a vanished page is still counted as reading is waited for, a little', async () => {
    const chat = [char('Opening'), user('I knock.')];
    const tag = tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1', tab: 'another-tab' });
    const w = world({ chat, waiting: [kept(tag, { state: 'running', attached: 1 })] });
    let waits = 0;
    w.onWait = () => { waits += 1; if (waits === 4) w.waiting = [kept(tag, { state: 'running', attached: 0 })]; };
    await w.pickup.look();
    assert.equal(waits, 4, 'the settling wait, then three looks');
    assert.deepEqual(w.armed, ['r1']);

    const live = world({ chat, waiting: [kept(tag, { state: 'running', attached: 1 })] });
    let looks = 0;
    live.onWait = () => { looks += 1; };
    await live.pickup.look();
    assert.deepEqual(live.generated, [], 'a page that really is reading it keeps it');
    assert.ok(looks > 5 && looks < 40, 'and the looking ends');

    const mine = world({ chat, waiting: [kept({ ...tag, tab: 't1' }, { state: 'running', attached: 1 })] });
    let none = 0;
    mine.onWait = () => { none += 1; };
    await mine.pickup.look();
    assert.deepEqual(mine.armed, ['r1']);
    assert.equal(none, 1, 'asked for in this very tab: no waiting needed');
});

test('it waits for the connection to the model, and for the person to stop typing', async () => {
    const chat = [char('Opening'), user('I knock.')];
    const w = world({ chat, waiting: [kept(tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' }))], connected: false });
    let waits = 0;
    w.typing = true;
    w.onWait = () => { waits += 1; if (waits === 3) w.connected = true; if (waits === 5) w.typing = false; };
    await w.pickup.look();
    assert.equal(waits, 5);
    assert.equal(w.generated.length, 1);

    const never = world({ chat, waiting: [kept(tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' }))], connected: false });
    await never.pickup.look();
    assert.deepEqual(never.generated, [], 'and gives up quietly if it never comes');
});

test('a model connected long after the chat opened: the kept reply is looked for again then', async () => {
    const chat = [char('Opening'), user('I knock.')];
    const w = world({ chat, waiting: [kept(tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' }))], connected: false });
    await w.pickup.look();    // the chat was opened by itself as the page loaded, with no model connected: it gives up after a while
    assert.deepEqual(w.generated, []);
    w.connected = true;
    w.emit('connected');
    for (let i = 0; i < 50 && !w.generated.length; i++) await new Promise(r => setTimeout(r, 0));
    assert.equal(w.generated.length, 1, 'picked up once the model is connected, with no chat opened again');
    assert.equal(w.told, 1);
});

test('it lets go if the chat changes while it waits', async () => {
    const chat = [char('Opening'), user('I knock.')];
    const w = world({ chat, waiting: [kept(tagOf({ key: KEY, type: 'normal', messages: chat, browser: 'b1' }))], connected: false });
    let waits = 0;
    w.onWait = () => { waits += 1; if (waits === 2) { w.chat = [...chat, user('Hello?')]; w.connected = true; } };
    await w.pickup.look();
    assert.deepEqual(w.generated, []);
});

test('a reply waiting in another chat is pointed out once, by the chat\'s name', async () => {
    const other = 'c:dooms-world-engine-stage.png|The Flooded Road - ch_xyz';
    const there = kept(tagOf({ key: other, type: 'normal', messages: [user('Hello')], browser: 'b1' }), { id: 'r9' });
    assert.equal(chatNameOf(other), 'The Flooded Road - ch_xyz');
    assert.deepEqual(waitingElsewhere([there], { key: KEY, browser: 'b1' }).map(r => r.id), ['r9']);
    assert.deepEqual(waitingElsewhere([there], { key: other, browser: 'b1' }), [], 'not when it is the open chat');
    assert.deepEqual(waitingElsewhere([there], { key: KEY, browser: 'b2' }), [], 'not another browser\'s');
    assert.deepEqual(waitingElsewhere([{ ...there, taken: true }, { ...there, state: 'failed' }, { ...there, attached: 1 }, kept({ type: 'quiet' })], { key: KEY, browser: 'b1' }), []);

    const w = world({ chat: [char('Opening')], waiting: [there] });
    await w.pickup.look();
    await w.pickup.look();
    assert.deepEqual(w.elsewhere, ['The Flooded Road - ch_xyz']);
    assert.deepEqual(w.generated, [], 'and nothing is asked for in the wrong chat');

    const home = world({ chat: [], waiting: [there] });
    home.key = '';
    await home.pickup.look();
    assert.deepEqual(home.elsewhere, ['The Flooded Road - ch_xyz'], 'also with no chat open at all');
});
