/**
 * The server plugin, over real connections to a stand-in SillyTavern.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startStandIn, HEADERS, streamed } from './helpers/standInServer.mjs';
import { readTag, info, TARGETS } from '../server-plugin/dooms-world-engine.mjs';

const CHAT = '/api/backends/chat-completions/generate';
const WORDS = ['The ', 'rain ', 'had ', 'not ', 'stopped ', 'for ', 'three ', 'days.'];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const end = Date.now() + ms; while (!(await fn())) { if (Date.now() > end) throw new Error('timed out waiting'); await sleep(10); } };

const startReply = (st, id, body, extra = {}) => fetch(`${st.url}${st.prefix}/replies?to=chat-completions&id=${id}`, { method: 'POST', headers: { ...HEADERS, ...extra }, body: JSON.stringify(body) });
const statusOf = async (st, id, extra = {}) => (await fetch(`${st.url}${st.prefix}/replies/${id}`, { headers: { ...HEADERS, ...extra } })).json();

/** Reads a kept reply from `from` over a plain connection, which can be cut by hand. */
function readStream(st, id, from = 0) {
    const state = { text: '', status: 0, headers: null, ended: false, req: null };
    state.done = new Promise((resolve) => {
        state.req = http.get(`${st.url}${st.prefix}/replies/${id}/stream?from=${from}`, { headers: HEADERS }, (res) => {
            state.status = res.statusCode;
            state.headers = res.headers;
            res.on('data', (c) => { state.text += c.toString('utf8'); });
            res.on('end', () => { state.ended = true; resolve(state); });
            res.on('error', () => resolve(state));
            res.on('close', () => resolve(state));
        });
        state.req.on('error', () => resolve(state));
    });
    return state;
}

test('SillyTavern alone gives up a reply when the page\'s connection closes', async () => {
    const st = await startStandIn({ plugin: false });
    try {
        const control = new AbortController();
        const res = await fetch(`${st.url}${CHAT}`, { method: 'POST', headers: HEADERS, body: JSON.stringify({ stream: true, words: WORDS, gap: 20 }), signal: control.signal });
        const reader = res.body.getReader();
        await reader.read();
        control.abort();
        await until(() => st.calls[0].aborted);
        assert.equal(st.calls[0].finished, false);
    } finally { await st.close(); }
});

test('a reply started through the plugin streams in full, with SillyTavern\'s own status', async () => {
    const st = await startStandIn();
    try {
        const status = await fetch(`${st.url}${st.prefix}/status`, { headers: HEADERS });
        assert.deepEqual(await status.json(), { ok: true, name: info.name, protocol: 1, voices: 1, pictures: 1, inside: true });
        assert.equal(status.headers.get('x-dwe'), '1', 'every answer of the plugin\'s is marked as its own');
        assert.equal((await startReply(st, 'reply-aaaa-0001', { stream: true, words: WORDS, gap: 5 })).status, 200);
        const got = await readStream(st, 'reply-aaaa-0001').done;
        assert.equal(got.status, 200);
        assert.equal(got.headers['x-dwe-status'], '200');
        assert.equal(got.headers['x-dwe'], '1');
        assert.equal(got.headers['content-type'], undefined, 'no type, like SillyTavern\'s own streams, so nothing holds the bytes back');
        assert.equal(got.text, streamed(WORDS));
        assert.equal(st.calls.length, 1);
        assert.equal(st.calls[0].viaPlugin, true);
        assert.equal(st.calls[0].path, TARGETS['chat-completions']);
        assert.deepEqual(st.calls[0].body.words, WORDS, 'SillyTavern gets the page\'s request as it was');
        const info1 = await statusOf(st, 'reply-aaaa-0001');
        assert.equal(info1.state, 'done');
        assert.equal(info1.size, Buffer.byteLength(streamed(WORDS)));
    } finally { await st.close(); }
});

test('the reply keeps going when the page\'s connection is cut, and the rest is waiting from the byte it reached', async () => {
    const st = await startStandIn();
    try {
        await startReply(st, 'reply-aaaa-0002', { stream: true, words: WORDS, gap: 25 });
        const first = readStream(st, 'reply-aaaa-0002');
        await until(() => first.text.length > 0);
        first.req.destroy();                    // the phone locks
        await first.done;
        assert.ok(first.text.length < streamed(WORDS).length, 'the page only got the start');
        await until(() => st.calls[0].finished);  // with nobody connected at all
        assert.equal(st.calls[0].aborted, false, 'SillyTavern was never told to stop');
        assert.equal((await statusOf(st, 'reply-aaaa-0002')).state, 'done');
        const rest = await readStream(st, 'reply-aaaa-0002', Buffer.byteLength(first.text)).done;
        assert.equal(first.text + rest.text, streamed(WORDS));
        assert.equal(st.calls.length, 1, 'and the model was asked once');
    } finally { await st.close(); }
});

test('a reply that is not streamed waits whole, however often the page drops off', async () => {
    const st = await startStandIn();
    try {
        await startReply(st, 'reply-aaaa-0003', { stream: false, words: WORDS, gap: 15 });
        const first = readStream(st, 'reply-aaaa-0003');
        await sleep(30);
        first.req.destroy();
        await first.done;
        assert.equal(first.status, 0, 'nothing had come back yet');
        const got = await readStream(st, 'reply-aaaa-0003').done;
        assert.equal(got.headers['x-dwe-status'], '200');
        assert.equal(decodeURIComponent(got.headers['x-dwe-type']), 'application/json');
        assert.equal(JSON.parse(got.text).choices[0].message.content, WORDS.join(''));
    } finally { await st.close(); }
});

test('stop stops the reply in SillyTavern too', async () => {
    const st = await startStandIn();
    try {
        await startReply(st, 'reply-aaaa-0004', { stream: true, words: WORDS, gap: 30 });
        const reading = readStream(st, 'reply-aaaa-0004');
        await until(() => reading.text.length > 0);
        const res = await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0004/stop`, { method: 'POST', headers: HEADERS });
        assert.equal((await res.json()).state, 'stopped');
        await until(() => st.calls[0].aborted);
        await reading.done;
        assert.equal(reading.ended, true, 'the page\'s connection is closed cleanly');
        assert.ok(reading.text.length < streamed(WORDS).length);
    } finally { await st.close(); }
});

test('SillyTavern\'s refusals come through as they are', async () => {
    const st = await startStandIn();
    try {
        await startReply(st, 'reply-aaaa-0005', { stream: true, fail: 400 });
        const got = await readStream(st, 'reply-aaaa-0005').done;
        assert.equal(got.status, 200);
        assert.equal(got.headers['x-dwe-status'], '400');
        assert.equal(decodeURIComponent(got.headers['x-dwe-status-text']), 'Nope');
        assert.deepEqual(JSON.parse(got.text), { error: { message: 'bad key' } });
    } finally { await st.close(); }
});

test('only SillyTavern\'s reply routes can be asked for, and only with a proper id and body', async () => {
    const st = await startStandIn();
    try {
        const post = (query, body = '{}') => fetch(`${st.url}${st.prefix}/replies?${query}`, { method: 'POST', headers: HEADERS, body });
        assert.equal((await post('to=secrets&id=reply-aaaa-0006')).status, 400);
        assert.equal((await post('to=../../api/secrets/view&id=reply-aaaa-0006')).status, 400);
        assert.equal((await post('to=__proto__&id=reply-aaaa-0006')).status, 400);
        assert.equal((await post('to=chat-completions&id=short')).status, 400);
        assert.equal((await post('to=chat-completions&id=reply-aaaa-0006', 'not json')).status, 400);
        assert.equal(st.calls.length, 0);
    } finally { await st.close(); }
});

test('one user never sees or stops another\'s reply', async () => {
    const st = await startStandIn();
    try {
        await startReply(st, 'reply-aaaa-0007', { stream: true, words: WORDS, gap: 20 }, { 'x-test-user': 'dazia' });
        const other = { ...HEADERS, 'x-test-user': 'someone-else' };
        assert.equal((await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0007`, { headers: other })).status, 404);
        assert.equal((await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0007/stream`, { headers: other })).status, 404);
        assert.equal((await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0007/stop`, { method: 'POST', headers: other })).status, 404);
        assert.deepEqual((await (await fetch(`${st.url}${st.prefix}/replies`, { headers: other })).json()).replies, []);
        assert.equal((await startReply(st, 'reply-aaaa-0007', { stream: true, words: WORDS }, { 'x-test-user': 'someone-else' })).status, 409);
        assert.equal((await statusOf(st, 'reply-aaaa-0007', { 'x-test-user': 'dazia' })).state, 'running');
    } finally { await st.close(); }
});

test('starting the same reply twice asks the model once', async () => {
    const st = await startStandIn();
    try {
        await startReply(st, 'reply-aaaa-0008', { stream: true, words: WORDS, gap: 5 });
        const again = await startReply(st, 'reply-aaaa-0008', { stream: true, words: WORDS, gap: 5 });
        assert.deepEqual(await again.json(), { id: 'reply-aaaa-0008', again: true });
        await readStream(st, 'reply-aaaa-0008').done;
        assert.equal(st.calls.length, 1);
    } finally { await st.close(); }
});

test('a new reply for a chat drops the older ones kept for it', async () => {
    const st = await startStandIn();
    try {
        const tag = (extra) => ({ 'x-dwe-tag': encodeURIComponent(JSON.stringify({ chat: 'c:stage.png|Chapter 1', type: 'normal', length: 3, last: 'u.abc', browser: 'b1', ...extra })) });
        await startReply(st, 'reply-aaaa-0009', { stream: true, words: WORDS, gap: 40 }, tag());
        await until(() => st.calls.length === 1);
        await startReply(st, 'reply-aaaa-0010', { stream: true, words: WORDS, gap: 5 }, tag({ length: 4 }));
        await until(() => st.calls[0].aborted);
        const list = (await (await fetch(`${st.url}${st.prefix}/replies`, { headers: HEADERS })).json()).replies;
        assert.deepEqual(list.map(r => r.id), ['reply-aaaa-0010']);
        assert.deepEqual(list[0].tag, { chat: 'c:stage.png|Chapter 1', type: 'normal', last: 'u.abc', browser: 'b1', length: 4 });
        assert.equal(list[0].target, 'chat-completions');

        // Also when the older one is dropped the moment it was started: nothing of it is left running.
        await startReply(st, 'reply-aaaa-0020', { stream: true, words: WORDS, gap: 40 }, tag({ length: 5 }));
        await startReply(st, 'reply-aaaa-0021', { stream: true, words: WORDS, gap: 5 }, tag({ length: 6 }));
        await readStream(st, 'reply-aaaa-0021').done;
        await until(() => st.calls.every(c => c.aborted || c.finished));
        assert.deepEqual((await (await fetch(`${st.url}${st.prefix}/replies`, { headers: HEADERS })).json()).replies.map(r => r.id), ['reply-aaaa-0021']);
    } finally { await st.close(); }
});

test('finished replies are forgotten after a while, stopped ones sooner, and at once when the page says so', async () => {
    const st = await startStandIn({ limits: { keepMs: 150, endedKeepMs: 20, sweepMs: 10 } });
    try {
        for (const id of ['reply-aaaa-0011', 'reply-aaaa-0013']) {
            await startReply(st, id, { stream: true, words: ['a'], gap: 1 });
            await readStream(st, id).done;
        }
        await startReply(st, 'reply-aaaa-0012', { stream: true, words: WORDS, gap: 50 });
        await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0012/stop`, { method: 'POST', headers: HEADERS });
        await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0013`, { method: 'DELETE', headers: HEADERS });
        assert.equal((await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0013`, { headers: HEADERS })).status, 404);
        await sleep(80);
        assert.equal((await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0012`, { headers: HEADERS })).status, 404, 'stopped: forgotten soon');
        assert.equal((await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0011`, { headers: HEADERS })).status, 200, 'finished and not collected: still waiting');
        await sleep(200);
        assert.equal((await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0011`, { headers: HEADERS })).status, 404);
    } finally { await st.close(); }
});

test('a reply a page picked up is that page\'s while it reads and for a while after, then anyone\'s again', async () => {
    const st = await startStandIn({ limits: { takenMs: 80 } });
    try {
        await startReply(st, 'reply-aaaa-0014', { stream: true, words: WORDS, gap: 40 });
        assert.equal((await statusOf(st, 'reply-aaaa-0014')).taken, false);
        const res = await fetch(`${st.url}${st.prefix}/replies/reply-aaaa-0014/taken`, { method: 'POST', headers: HEADERS });
        assert.equal((await res.json()).taken, true);
        const reading = readStream(st, 'reply-aaaa-0014');
        await sleep(160);
        const during = await statusOf(st, 'reply-aaaa-0014');
        assert.equal(during.attached, 1);
        assert.equal(during.taken, true, 'still its own long after picking it up, because it is still reading');
        reading.req.destroy();          // that page goes away too, before it had it all
        await reading.done;
        await until(async () => (await statusOf(st, 'reply-aaaa-0014')).attached === 0);
        assert.equal((await statusOf(st, 'reply-aaaa-0014')).taken, true, 'it may only have lost its connection');
        await sleep(140);
        assert.equal((await statusOf(st, 'reply-aaaa-0014')).taken, false, 'gone long enough: offered again');
        await until(async () => (await statusOf(st, 'reply-aaaa-0014')).state !== 'running');
        assert.equal((await statusOf(st, 'reply-aaaa-0014')).state, 'done', 'and it was never stopped');
    } finally { await st.close(); }
});

test('it finds its own way to SillyTavern from the inside, and says so when there is none', async () => {
    const st = await startStandIn({ limits: { port: 1 } });      // nothing listens there
    try {
        assert.equal((await (await fetch(`${st.url}${st.prefix}/status`, { headers: HEADERS })).json()).inside, false);
        assert.equal((await startReply(st, 'reply-aaaa-0015', { stream: true, words: WORDS })).status, 200);
        const got = await readStream(st, 'reply-aaaa-0015').done;
        assert.equal(got.status, 502);
        assert.equal(got.headers['x-dwe'], '1');
        assert.deepEqual(JSON.parse(got.text), { error: 'no-route', state: 'failed' });
        assert.equal(st.calls.length, 0, 'SillyTavern never heard of it, so the page may ask the usual way');
    } finally { await st.close(); }
});

test('a reply cut off inside SillyTavern is not mistaken for one that never started', async () => {
    const st = await startStandIn();
    try {
        await startReply(st, 'reply-aaaa-0016', { stream: true, words: WORDS, gap: 5, dieAfter: 3 });
        const got = await readStream(st, 'reply-aaaa-0016').done;
        assert.equal(got.status, 200);
        assert.ok(got.text.length > 0 && got.text.length < streamed(WORDS).length);
        const info1 = await statusOf(st, 'reply-aaaa-0016');
        assert.equal(info1.state, 'failed');
        assert.match(info1.error, /^cut/, 'the model was asked: the page must not ask it again by itself');
    } finally { await st.close(); }
});

test('the note kept with a reply is cut down to short plain values', () => {
    const enc = (v) => encodeURIComponent(JSON.stringify(v));
    assert.deepEqual(readTag(enc({ chat: 'k', type: 'normal', length: 2, last: 'u.1', browser: 'b', group: true, extra: 'x', nested: { a: 1 } })), { chat: 'k', type: 'normal', last: 'u.1', browser: 'b', length: 2, group: true });
    assert.deepEqual(readTag(enc({ chat: 'k', tab: 't1', at: 1765400000000 })), { chat: 'k', tab: 't1', at: 1765400000000 });
    assert.deepEqual(readTag(enc({ chat: 'x'.repeat(500), length: -1, type: 5, at: 'now', tab: 7 })), {});
    assert.deepEqual(readTag('%%%'), {});
    assert.deepEqual(readTag(undefined), {});
    assert.deepEqual(readTag(enc([1, 2])), {});
});
