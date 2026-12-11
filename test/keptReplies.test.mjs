/**
 * The page's half of replies that keep going: SillyTavern's own `fetch`
 * calls, sent through the server plugin, over real connections to a
 * stand-in SillyTavern that are cut the way a locked phone cuts them.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startStandIn, HEADERS, streamed } from './helpers/standInServer.mjs';
import { makeKeeper, targetOf, KEPT } from '../src/keptReplies.js';

const CHAT = '/api/backends/chat-completions/generate';
const WORDS = ['The ', 'rain ', 'had ', 'not ', 'stopped ', 'for ', 'three ', 'days, ', 'and ', 'the ', 'river ', 'was ', 'over ', 'the ', 'road.'];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 4000) => { const end = Date.now() + ms; while (!(await fn())) { if (Date.now() > end) throw new Error('timed out waiting'); await sleep(10); } };
const quiet = { log() {}, warn() {}, debug() {} };

/** The page's fetch: relative addresses go to the stand-in, and every request is marked as the page's own. */
function pageFetch(st, seen = []) {
    return (input, init = {}) => {
        seen.push(`${init.method || 'GET'} ${input}`);
        return fetch(`${st.url}${input}`, { ...init, headers: { ...Object.fromEntries(new Headers(init.headers || {}).entries()), 'x-test-page': '1' } });
    };
}
/** A keeper wired to the stand-in, with waits ten times shorter so tests are quick. */
function keeperFor(st, extra = {}) {
    const seen = [];
    const keeper = makeKeeper({ fetchFn: pageFetch(st, seen), headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 10), log: quiet, ...extra });
    return { keeper, seen };
}
const ask = (keeper, body, extra = {}) => keeper.fetch(CHAT, { method: 'POST', headers: { ...HEADERS }, body: JSON.stringify(body), ...extra });
const kept = async (st) => (await (await fetch(`${st.url}${st.prefix}/replies`, { headers: HEADERS })).json()).replies;

test('only SillyTavern\'s reply routes are kept', () => {
    const init = { method: 'POST', body: '{}' };
    assert.equal(targetOf(CHAT, init), 'chat-completions');
    assert.equal(targetOf('/api/backends/text-completions/generate', init), 'text-completions');
    assert.equal(targetOf('/api/backends/kobold/generate', init), 'kobold');
    assert.equal(targetOf('/api/novelai/generate', init), 'novelai');
    assert.equal(targetOf(`https://st.example${CHAT}`, init, 'https://st.example'), 'chat-completions');
    assert.equal(targetOf(new URL(`https://st.example${CHAT}`), init, 'https://st.example'), 'chat-completions');
    assert.equal(targetOf(`https://elsewhere.example${CHAT}`, init, 'https://st.example'), '');
    assert.equal(targetOf('/api/backends/chat-completions/status', init), '');
    assert.equal(targetOf('/api/chats/save', init), '');
    assert.equal(targetOf(CHAT, { method: 'GET' }), '');
    assert.equal(targetOf(CHAT, { method: 'POST', body: new Uint8Array(2) }), '');
    assert.equal(targetOf(CHAT, undefined), '');
    assert.equal(targetOf('constructor', init), '');
    assert.equal(Object.keys(KEPT).length, 4);
});

test('a streamed reply comes through the plugin whole and is then forgotten', async () => {
    const st = await startStandIn();
    try {
        const { keeper } = keeperFor(st);
        const res = await ask(keeper, { stream: true, words: WORDS, gap: 3 });
        assert.equal(res.ok, true);
        assert.equal(res.status, 200);
        assert.equal(await res.text(), streamed(WORDS));
        assert.equal(st.calls.length, 1);
        assert.equal(st.calls[0].viaPlugin, true);
        assert.equal(keeper.state(), 'ready');
        await until(async () => (await kept(st)).length === 0);
        assert.equal(keeper.following(), 0);
    } finally { await st.close(); }
});

test('cut the connection again and again, and SillyTavern still gets every byte once, in order', async () => {
    const st = await startStandIn();
    try {
        let back = 0;
        const { keeper } = keeperFor(st, { notify: { back() { back += 1; } } });
        const res = await ask(keeper, { stream: true, words: WORDS, gap: 20 });
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let text = decoder.decode((await reader.read()).value, { stream: true });
        const cutter = setInterval(() => st.cut(), 60);     // the phone locks, and locks, and locks
        for (;;) {
            const part = await reader.read();
            if (part.done) break;
            text += decoder.decode(part.value, { stream: true });
        }
        clearInterval(cutter);
        assert.equal(text, streamed(WORDS));
        assert.equal(st.calls.length, 1, 'the model was asked once');
        assert.equal(st.calls[0].aborted, false);
        assert.ok(back >= 1, 'and the person is told it was picked back up');
    } finally { await st.close(); }
});

test('a reply that is not streamed arrives whole though the connection dropped while waiting', async () => {
    const st = await startStandIn();
    try {
        const { keeper } = keeperFor(st);
        const pending = ask(keeper, { stream: false, words: WORDS, gap: 10 });
        await sleep(40);
        assert.ok(st.cut() >= 1);
        const res = await pending;
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('content-type'), 'application/json');
        assert.equal((await res.json()).choices[0].message.content, WORDS.join(''));
        assert.equal(st.calls.length, 1);
        assert.equal(st.calls[0].aborted, false);
    } finally { await st.close(); }
});

test('the Stop button stops the reply on the server and ends the read as fetch would', async () => {
    const st = await startStandIn();
    try {
        const { keeper } = keeperFor(st);
        const control = new AbortController();
        const res = await ask(keeper, { stream: true, words: WORDS, gap: 30 }, { signal: control.signal });
        const reader = res.body.getReader();
        await reader.read();
        control.abort('Clicked stop button');
        await assert.rejects(async () => { for (;;) { if ((await reader.read()).done) break; } }, (err) => err === 'Clicked stop button');
        await until(() => st.calls[0].aborted);
        assert.equal(keeper.following(), 0);
    } finally { await st.close(); }
});

test('SillyTavern\'s refusal reaches SillyTavern\'s page as it would have', async () => {
    const st = await startStandIn();
    try {
        const { keeper } = keeperFor(st);
        const res = await ask(keeper, { stream: true, fail: 400 });
        assert.equal(res.ok, false);
        assert.equal(res.status, 400);
        assert.equal(res.statusText, 'Nope');
        assert.deepEqual(await res.json(), { error: { message: 'bad key' } });
    } finally { await st.close(); }
});

test('without the plugin, switched off, or for other requests, everything goes as it always did', async () => {
    const bare = await startStandIn({ plugin: false });
    const st = await startStandIn();
    try {
        const a = keeperFor(bare);
        assert.equal(await (await ask(a.keeper, { stream: true, words: WORDS })).text(), streamed(WORDS));
        assert.equal(await (await ask(a.keeper, { stream: true, words: WORDS })).text(), streamed(WORDS));
        assert.equal(bare.calls.every(c => !c.viaPlugin), true);
        assert.equal(a.keeper.state(), 'missing');
        assert.equal(a.seen.filter(s => s.includes('/status')).length, 1, 'the plugin is looked for once, not before every reply');

        let on = false;
        const b = keeperFor(st, { on: () => on });
        assert.equal(await (await ask(b.keeper, { stream: true, words: WORDS })).text(), streamed(WORDS));
        assert.equal(st.calls[0].viaPlugin, false);
        assert.deepEqual(b.seen, [`POST ${CHAT}`]);
        assert.deepEqual(await b.keeper.waiting(), []);
        on = true;
        assert.equal((await b.keeper.fetch('/api/chats/save', { method: 'POST', headers: HEADERS, body: '{}' })).status, 404);
        assert.equal(b.seen.length, 2, 'not a reply: passed straight on');
    } finally { await bare.close(); await st.close(); }
});

test('when the plugin can\'t reach SillyTavern from the inside, replies go the usual way and nothing is lost', async () => {
    const st = await startStandIn({ limits: { port: 1 } });
    try {
        let told = '';
        const { keeper, seen } = keeperFor(st, { notify: { broken(why) { told = why; } } });
        assert.equal(await (await ask(keeper, { stream: true, words: WORDS })).text(), streamed(WORDS));
        assert.equal(st.calls.length, 1);
        assert.equal(st.calls[0].viaPlugin, false);
        assert.equal(keeper.state(), 'broken');
        assert.equal(told, 'no-route');
        const before = seen.length;
        await (await ask(keeper, { stream: true, words: WORDS })).text();
        assert.deepEqual(seen.slice(before), [`POST ${CHAT}`], 'and it stops trying the plugin');
    } finally { await st.close(); }
});

test('a start whose answer was lost on the way back is found again, not asked twice', async () => {
    const st = await startStandIn();
    try {
        const real = pageFetch(st);
        let lost = 0;
        const fetchFn = async (input, init = {}) => {
            const res = await real(input, init);
            if (init.method === 'POST' && String(input).includes('/replies?') && !lost) { lost += 1; throw new TypeError('Load failed'); }
            return res;
        };
        const keeper = makeKeeper({ fetchFn, headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 10), log: quiet });
        assert.equal(await (await ask(keeper, { stream: true, words: WORDS, gap: 3 })).text(), streamed(WORDS));
        assert.equal(lost, 1);
        assert.equal(st.calls.length, 1);
        assert.equal(st.calls[0].viaPlugin, true);
    } finally { await st.close(); }
});

test('a connection that went silent without an error is dropped when the page wakes', async () => {
    const st = await startStandIn();
    try {
        const real = pageFetch(st);
        let hung = 0;
        // The first read of the reply connects, then never delivers anything: a frozen page's dead connection.
        const fetchFn = (input, init = {}) => {
            if (String(input).includes('/stream?from=0') && !hung) {
                hung += 1;
                return real(input, init).then(res => new Response(new ReadableStream({
                    start(controller) { init.signal.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError'))); },
                }), { status: 200, headers: res.headers }));
            }
            return real(input, init);
        };
        const keeper = makeKeeper({ fetchFn, headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 10), log: quiet });
        const res = await ask(keeper, { stream: true, words: WORDS, gap: 3 });
        const text = res.text();
        await sleep(150);
        assert.equal(keeper.following(), 1, 'still waiting on the dead connection');
        keeper.wake();
        assert.equal(await text, streamed(WORDS));
        assert.equal(st.calls.length, 1);
    } finally { await st.close(); }
});

test('a reply the plugin no longer has ends as a lost connection does', async () => {
    const st = await startStandIn();
    try {
        const { keeper } = keeperFor(st);
        const res = await ask(keeper, { stream: true, words: WORDS, gap: 30 });
        const reader = res.body.getReader();
        await reader.read();
        const [reply] = await kept(st);
        await fetch(`${st.url}${st.prefix}/replies/${reply.id}`, { method: 'DELETE', headers: HEADERS });   // as a restart of SillyTavern would
        await assert.rejects(async () => { for (;;) { if ((await reader.read()).done) break; } }, TypeError);
        assert.equal(keeper.following(), 0);
    } finally { await st.close(); }
});

test('after a reload, a waiting reply is picked up by the next request instead of asking the model again', async () => {
    const st = await startStandIn();
    try {
        // The page that asked: it starts a reply, reads a little, and is thrown away by the browser.
        let gone = false;
        const real = pageFetch(st);
        const first = makeKeeper({
            fetchFn: (input, init) => (gone ? new Promise(() => {}) : real(input, init)),      // nothing of a dead page gets out
            headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 10), log: quiet,
            tag: () => ({ chat: 'c:stage.png|Chapter 1', type: 'normal', length: 3, last: 'u.abc', browser: 'b1' }),
        });
        const res = await ask(first, { stream: true, words: WORDS, gap: 15 });
        const reader = res.body.getReader();
        await reader.read();
        gone = true;
        st.cut();

        // The page after the reload.
        const { keeper } = keeperFor(st, { patienceMs: 0 });
        await until(async () => (await keeper.waiting()).some(r => !r.attached));
        const [waiting] = await keeper.waiting();
        assert.equal(waiting.attached, 0, 'no page is reading it');
        assert.equal(waiting.tag.chat, 'c:stage.png|Chapter 1');
        assert.equal(waiting.target, 'chat-completions');
        keeper.arm(waiting);
        const again = await ask(keeper, { stream: true, words: ['a ', 'different ', 'request'] });
        assert.equal(await again.text(), streamed(WORDS), 'the kept reply, from its first byte');
        assert.equal(st.calls.length, 1, 'the model was asked once');
        const next = await ask(keeper, { stream: true, words: ['fresh'] });
        assert.equal(await next.text(), streamed(['fresh']), 'and only that one request is answered from it');
    } finally { await st.close(); }
});
