/**
 * The page's half of replies that keep going: SillyTavern's own `fetch`
 * calls, sent through the server plugin, over real connections to a
 * stand-in SillyTavern that are cut the way a locked phone cuts them.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { startStandIn, HEADERS, streamed } from './helpers/standInServer.mjs';
import { makeKeeper, targetOf, KEPT } from '../src/keptReplies.js';
import { makeFailWatch } from '../src/replyFails.js';
import { watchAnswers } from '../src/replyAnswers.js';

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
        let down = false;       // the phone is locked: nothing of the page's gets out
        const real = pageFetch(st);
        const fetchFn = (input, init) => (down ? Promise.reject(new TypeError('Load failed')) : real(input, init));
        const keeper = makeKeeper({ fetchFn, headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 10), log: quiet, notify: { back() { back += 1; } } });
        const res = await ask(keeper, { stream: true, words: WORDS, gap: 20 });
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let text = decoder.decode((await reader.read()).value, { stream: true });
        // Locked for a while, long enough for the reply to get ahead of the page.
        down = true;
        st.cut();
        await sleep(120);
        assert.equal(st.calls[0].aborted, false, 'the reply went on without the page');
        down = false;
        const cutter = setInterval(() => st.cut(), 60);     // and then it locks, and locks, and locks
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

/** An answer shaped like the plugin's own. */
const fromPlugin = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'X-Dwe': '1', 'Content-Type': 'application/json' } });
/** An error page put in by something between the page and SillyTavern, such as a tunnel. */
const errorPage = (status = 502) => new Response('<html><body>Bad gateway</body></html>', { status, headers: { 'Content-Type': 'text/html' } });

test('when the plugin can\'t reach SillyTavern from the inside, replies go the usual way and nothing is lost', async () => {
    const st = await startStandIn({ limits: { port: 1 } });
    try {
        const told = [];
        const { keeper, seen } = keeperFor(st, { notify: { broken(why) { told.push(why); } } });
        assert.equal(await (await ask(keeper, { stream: true, words: WORDS })).text(), streamed(WORDS));
        assert.equal(st.calls.length, 1);
        assert.equal(st.calls[0].viaPlugin, false);
        assert.equal(keeper.state(), 'broken');
        const before = seen.length;
        await (await ask(keeper, { stream: true, words: WORDS })).text();
        assert.deepEqual(seen.slice(before), [`GET ${st.prefix}/status`, `POST ${CHAT}`], 'it asks whether that has mended, and starts nothing on the plugin meanwhile');
        assert.deepEqual(told, ['no-route'], 'the person is told once');
        assert.deepEqual(await keeper.waiting(), []);
    } finally { await st.close(); }
});

test('and the plugin is taken up again as soon as it can reach SillyTavern', async () => {
    const st = await startStandIn();
    try {
        const real = pageFetch(st);
        let mended = false;
        const fetchFn = (input, init = {}) => (String(input).endsWith('/status') && !mended
            ? Promise.resolve(fromPlugin({ ok: true, name: 'Dooms World Engine', protocol: 1, inside: false }))
            : real(input, init));
        const keeper = makeKeeper({ fetchFn, headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 10), log: quiet });
        assert.equal(await (await ask(keeper, { stream: true, words: WORDS })).text(), streamed(WORDS));
        assert.equal(st.calls[0].viaPlugin, false);
        assert.equal(keeper.state(), 'broken');
        mended = true;
        assert.equal(await (await ask(keeper, { stream: true, words: WORDS })).text(), streamed(WORDS));
        assert.equal(st.calls[1].viaPlugin, true);
        assert.equal(keeper.state(), 'ready');
    } finally { await st.close(); }
});

test('a reply the plugin could not even start is asked for the usual way, once', async () => {
    const st = await startStandIn({ limits: { port: 1 } });
    try {
        const real = pageFetch(st);
        // The plugin found its way in a moment ago, and it is gone by the time the reply is asked for.
        const fetchFn = (input, init = {}) => (String(input).endsWith('/status')
            ? Promise.resolve(fromPlugin({ ok: true, name: 'Dooms World Engine', protocol: 1, inside: true }))
            : real(input, init));
        const told = [];
        const keeper = makeKeeper({ fetchFn, headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 10), log: quiet, notify: { broken(why) { told.push(why); } } });
        assert.equal(await (await ask(keeper, { stream: true, words: WORDS })).text(), streamed(WORDS));
        assert.equal(st.calls.length, 1);
        assert.equal(st.calls[0].viaPlugin, false);
        assert.equal(keeper.state(), 'broken');
        assert.deepEqual(told, ['no-route']);
    } finally { await st.close(); }
});

test('a reply cut off inside SillyTavern ends as a lost connection; the model is not asked again behind the person\'s back', async () => {
    const st = await startStandIn();
    try {
        const { keeper } = keeperFor(st);
        const res = await ask(keeper, { stream: true, words: WORDS, gap: 5, dieAfter: 3 });
        await assert.rejects(res.text(), TypeError);
        assert.equal(st.calls.length, 1);
        assert.equal(keeper.state(), 'ready');
    } finally { await st.close(); }
});

test('why a kept reply was lost is told to whoever asked to hear; SillyTavern still only sees a lost connection', async () => {
    const st = await startStandIn();
    try {
        const { keeper } = keeperFor(st);
        const lost = [];
        const hear = { lost: (reason, detail) => lost.push([reason, detail]) };
        // Cut off inside SillyTavern while it was written.
        const cut = await keeper.fetch(CHAT, { method: 'POST', headers: { ...HEADERS }, body: JSON.stringify({ stream: true, words: WORDS, gap: 5, dieAfter: 3 }) }, hear);
        await assert.rejects(cut.text(), TypeError);
        assert.equal(lost.length, 1);
        assert.equal(lost[0][0], 'failed');
        assert.match(lost[0][1], /^cut/, 'the server part\'s own word for how it ended');
        // The server part no longer has it, as after a restart of SillyTavern.
        const gone = await keeper.fetch(CHAT, { method: 'POST', headers: { ...HEADERS }, body: JSON.stringify({ stream: true, words: WORDS, gap: 30 }) }, hear);
        const reader = gone.body.getReader();
        await reader.read();
        const reply = (await kept(st)).find(r => r.state === 'running');
        await fetch(`${st.url}${st.prefix}/replies/${reply.id}`, { method: 'DELETE', headers: HEADERS });
        await assert.rejects(async () => { for (;;) { if ((await reader.read()).done) break; } }, TypeError);
        assert.deepEqual(lost[1], ['gone', '']);
        // A reply that arrives whole, and one the person stops, are not lost.
        const whole = await keeper.fetch(CHAT, { method: 'POST', headers: { ...HEADERS }, body: JSON.stringify({ stream: true, words: WORDS, gap: 1 }) }, hear);
        assert.equal(await whole.text(), streamed(WORDS));
        const stop = new AbortController();
        const stopped = await keeper.fetch(CHAT, { method: 'POST', headers: { ...HEADERS }, body: JSON.stringify({ stream: true, words: WORDS, gap: 30 }), signal: stop.signal }, hear);
        const reading = stopped.body.getReader();
        await reading.read();
        stop.abort();
        await assert.rejects(async () => { for (;;) { if ((await reading.read()).done) break; } });
        assert.equal(lost.length, 2);
    } finally { await st.close(); }
});

test('through the server part, a failed reply still says why: the service\'s refusal, and a reply lost on the way', async () => {
    const st = await startStandIn();
    try {
        const { keeper } = keeperFor(st);
        const fails = makeFailWatch();
        const pageFetch = watchAnswers(keeper.fetch, { fails });
        const chat = [{ mes: 'I open the door.', is_user: true }];
        // Refused: SillyTavern's own answer comes back through the server part, status and words.
        let mine = fails.begin('normal', chat);
        fails.sent(mine);
        const refused = await pageFetch(CHAT, { method: 'POST', headers: { ...HEADERS }, body: JSON.stringify({ stream: true, fail: 400 }) });
        assert.deepEqual(await refused.json(), { error: { message: 'bad key' } }, 'SillyTavern reads the answer as it always did');
        fails.end(mine, { error: new Error('Got response status 400'), messages: chat });
        await until(() => fails.current(chat).said === 'bad key');
        assert.equal(fails.current(chat).by, 'The answer');
        assert.match(fails.current(chat).raw, /The request was answered: 400 Nope/);
        // Lost: cut off inside SillyTavern. SillyTavern sees a lost connection; the note knows which kind.
        mine = fails.begin('normal', chat);
        fails.sent(mine);
        const cut = await pageFetch(CHAT, { method: 'POST', headers: { ...HEADERS }, body: JSON.stringify({ stream: true, words: WORDS, gap: 5, dieAfter: 3 }) });
        await assert.rejects(cut.text(), TypeError);
        chat.push({ mes: 'The rain had', is_user: false });
        fails.end(mine, { messages: chat });
        const fail = fails.current(chat);
        assert.equal(fail.head, 'The reply broke off part way.');
        assert.match(fail.why, /cut off on SillyTavern's side/);
        assert.match(fail.raw, /server part lost the reply: failed: cut/);
    } finally { await st.close(); }
});

test('an error page from something on the way is never taken for the plugin\'s answer', async () => {
    const st = await startStandIn();
    try {
        const real = pageFetch(st);
        const pages = { start: 0, stream: 0, status: 0 };
        const fetchFn = async (input, init = {}) => {
            const url = String(input);
            // The start arrives, and its answer is replaced by a gateway error on the way back.
            if (init.method === 'POST' && url.includes('/replies?') && pages.start < 1) { pages.start += 1; await real(input, init); return errorPage(502); }
            // Reads of the reply meet a timeout page, a sign-in page that answers 200, and a refusal, before getting through.
            // Asked where the reply stands, it gets an error page and then the plugin's own answer cut short.
            if (url.includes('/stream?') && pages.stream < 3) { pages.stream += 1; return [errorPage(524), errorPage(200), errorPage(403)][pages.stream - 1]; }
            if (/\/replies\/[^/?]+$/.test(url) && (init.method || 'GET') === 'GET' && pages.status < 2) { pages.status += 1; return pages.status === 1 ? errorPage(520) : new Response('{"state":"do', { status: 200, headers: { 'X-Dwe': '1' } }); }
            return real(input, init);
        };
        const keeper = makeKeeper({ fetchFn, headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 10), log: quiet });
        assert.equal(await (await ask(keeper, { stream: true, words: WORDS, gap: 3 })).text(), streamed(WORDS));
        assert.deepEqual(pages, { start: 1, stream: 3, status: 2 }, 'each was met, and waited out');
        assert.equal(st.calls.length, 1, 'the model was asked once');
        assert.equal(st.calls[0].viaPlugin, true);
        await until(async () => (await kept(st)).length === 0);
    } finally { await st.close(); }
});

test('when it can\'t be found out whether a reply started, the person gets an error, not a second reply', async () => {
    const st = await startStandIn();
    try {
        const real = pageFetch(st);
        let starts = 0;
        const fetchFn = (input, init = {}) => {
            if (init.method === 'POST' && String(input).includes('/replies?')) { starts += 1; return Promise.resolve(errorPage(502)); }
            return real(input, init);
        };
        const keeper = makeKeeper({ fetchFn, headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 50), log: quiet, startPatienceMs: 3000 });
        await assert.rejects(ask(keeper, { stream: true, words: WORDS }), (err) => err instanceof TypeError && err.message === 'Failed to fetch');
        assert.ok(starts > 2, 'it kept trying for a while first');
        assert.equal(st.calls.length, 0, 'and never asked SillyTavern the usual way on top');

        // SillyTavern's own refusal (signed out) is different: the plugin never saw the request, so it goes the usual way.
        const refused = makeKeeper({
            fetchFn: (input, init = {}) => (init.method === 'POST' && String(input).includes('/replies?') ? Promise.resolve(errorPage(403)) : real(input, init)),
            headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 10), log: quiet,
        });
        assert.equal(await (await ask(refused, { stream: true, words: WORDS })).text(), streamed(WORDS));
        assert.equal(st.calls.length, 1);
        assert.equal(st.calls[0].viaPlugin, false);
    } finally { await st.close(); }
});

test('the plugin is told the page has it all, even when the first telling is lost', async () => {
    const st = await startStandIn();
    try {
        const real = pageFetch(st);
        let lost = 0;
        const fetchFn = (input, init = {}) => {
            if (init.method === 'DELETE' && lost < 2) { lost += 1; return Promise.reject(new TypeError('Load failed')); }
            return real(input, init);
        };
        const keeper = makeKeeper({ fetchFn, headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 100), log: quiet });
        assert.equal(await (await ask(keeper, { stream: true, words: WORDS, gap: 2 })).text(), streamed(WORDS));
        await until(async () => (await kept(st)).length === 0);
        assert.equal(lost, 2);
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
        let note = { chat: 'c:stage.png|Chapter 1', type: 'normal', length: 3, last: 'u.abc', browser: 'b1' };
        const { keeper } = keeperFor(st, { patienceMs: 0, tag: () => note });
        await until(async () => (await keeper.waiting()).some(r => !r.attached));
        const [waiting] = await keeper.waiting();
        assert.equal(waiting.attached, 0, 'no page is reading it');
        assert.equal(waiting.tag.chat, 'c:stage.png|Chapter 1');
        assert.equal(waiting.target, 'chat-completions');
        keeper.arm(waiting);

        // Something else asks first: a background request with no chat to its name, and one for another chat.
        note = null;
        assert.equal(await (await ask(keeper, { stream: true, words: ['a ', 'summary'] })).text(), streamed(['a ', 'summary']), 'not answered from the waiting reply');
        note = { chat: 'c:other.png|Another chat', type: 'normal', length: 1, last: 'u.x', browser: 'b1' };
        assert.equal(await (await ask(keeper, { stream: true, words: ['elsewhere'] })).text(), streamed(['elsewhere']));
        assert.equal(st.calls.length, 3);

        note = { chat: 'c:stage.png|Chapter 1', type: 'normal', length: 3, last: 'u.abc', browser: 'b1' };
        keeper.arm((await keeper.waiting()).find(r => r.id === waiting.id));
        const again = await ask(keeper, { stream: true, words: ['a ', 'different ', 'request'] });
        assert.equal(await again.text(), streamed(WORDS), 'the kept reply, from its first byte');
        assert.equal(st.calls.length, 3, 'the model was not asked for it again');
        note = { ...note, length: 4 };
        const next = await ask(keeper, { stream: true, words: ['fresh'] });
        assert.equal(await next.text(), streamed(['fresh']), 'and only that one request is answered from it');
    } finally { await st.close(); }
});

test('Stop pressed just as a waiting reply is picked up stops it', async () => {
    const st = await startStandIn();
    try {
        const note = { chat: 'c:stage.png|Chapter 2', type: 'normal', length: 3, last: 'u.abc', browser: 'b1' };
        const real = pageFetch(st);
        await real(`${st.prefix}/replies?to=chat-completions&id=reply-left-behind`, { method: 'POST', headers: { ...HEADERS, 'x-dwe-tag': encodeURIComponent(JSON.stringify(note)) }, body: JSON.stringify({ stream: true, words: WORDS, gap: 40 }) });
        const control = new AbortController();
        const fetchFn = async (input, init = {}) => {
            const res = await real(input, init);
            if (String(input).endsWith('/taken')) control.abort('Clicked stop button');
            return res;
        };
        const keeper = makeKeeper({ fetchFn, headers: () => ({ ...HEADERS }), wait: (ms) => sleep(ms / 10), log: quiet, tag: () => note });
        keeper.arm((await keeper.waiting())[0]);
        await assert.rejects(ask(keeper, { stream: true, words: ['x'] }, { signal: control.signal }), (err) => err === 'Clicked stop button');
        await until(() => st.calls.length === 1 && st.calls[0].aborted);
        assert.equal(st.calls.length, 1);
        assert.equal(keeper.following(), 0);
    } finally { await st.close(); }
});

const COMFY = '/api/sd/comfy/generate';

test('a ComfyUI picture is kept going like a reply: cut connections, and it still arrives whole, asked for once', async () => {
    const st = await startStandIn();
    try {
        let tags = 0;
        const { keeper } = keeperFor(st, { tag: () => { tags += 1; return { chat: 'c:card|chat' }; } });
        const picture = { words: ['{"format":"png",', '"data":"AAAA"}'], gap: 120 };
        const asking = keeper.fetch(COMFY, { method: 'POST', headers: { ...HEADERS }, body: JSON.stringify(picture) });
        await until(() => st.calls.length === 1);
        await sleep(60);
        st.cut();
        await sleep(60);
        st.cut();
        const res = await asking;
        assert.equal(res.ok, true);
        assert.deepEqual(await res.json(), { choices: [{ message: { content: '{"format":"png","data":"AAAA"}' } }] });
        assert.equal(st.calls.length, 1, 'ComfyUI is asked once');
        assert.equal(st.calls[0].viaPlugin, true);
        assert.equal(st.calls[0].aborted, false);
        assert.equal(tags, 0, 'a picture belongs to no chat, and takes nothing meant for the next reply');
        assert.equal(keeper.pictures(), true);
        assert.equal(targetOf(COMFY, { method: 'POST', body: '{}' }), '', 'not a reply: the failure watch and pickup never count it');
        assert.equal(targetOf(COMFY, { method: 'POST', body: '{}' }, '', { pictures: true }), 'comfy');
    } finally { await st.close(); }
});

test('a plugin from before pictures leaves them to go the usual way', async () => {
    const seen = [];
    const fetchFn = async (url, init = {}) => {
        seen.push(`${init.method || 'GET'} ${url}`);
        if (url.endsWith('/status')) return fromPlugin({ ok: true, protocol: 1, voices: 1, inside: true });
        return new Response('{"format":"png","data":"AAAA"}', { headers: { 'Content-Type': 'application/json' } });
    };
    const keeper = makeKeeper({ fetchFn, headers: () => ({ ...HEADERS }), log: quiet });
    const res = await keeper.fetch(COMFY, { method: 'POST', headers: { ...HEADERS }, body: '{}' });
    assert.deepEqual(await res.json(), { format: 'png', data: 'AAAA' });
    assert.deepEqual(seen.filter(s => !s.endsWith('/status')), [`POST ${COMFY}`]);
    assert.equal(keeper.pictures(), false);
});
