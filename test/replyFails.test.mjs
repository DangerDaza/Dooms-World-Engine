/**
 * Why a reply failed (src/replyFails.js), what its request was answered
 * (src/replyAnswers.js) and the note on the page (src/replyFailScreens.js).
 *
 * What SillyTavern throws, answers and shows in each case below is what a
 * real SillyTavern 1.19.1 was seen to do; test/replyFails.realSillyTavern.test.mjs
 * keeps that true.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { saysNothing, saysError, saidIn, sortOf, whyFailed, makeFailWatch } from '../src/replyFails.js';
import { watchAnswers } from '../src/replyAnswers.js';
import { waysOf, failNoteHtml, unsentText, AGAIN_BUTTON } from '../src/replyFailScreens.js';

const own = { kind: 'own', text: 'I open the door.', wrote: false };
const reply = (text, wrote = true) => ({ kind: 'reply', text, wrote });
const apiNotice = (text) => ({ title: 'Chat Completion API', text });
const RATE = '{"error":{"message":"Rate limit exceeded: free-models-per-day. Add credits to unlock more.","code":429}}';

// ─── Reading what was said ─────────────────────────────────────────────

test('text that says nothing: none, or only the dots SillyTavern starts a reply with', () => {
    assert.equal(saysNothing(''), true);
    assert.equal(saysNothing('...'), true);
    assert.equal(saysNothing(' … \n'), true);
    assert.equal(saysNothing(undefined), true);
    assert.equal(saysNothing('No.'), false);
});

test('an answer written as JSON is an error when it carries one, whatever its status', () => {
    assert.equal(saysError(RATE), true);
    assert.equal(saysError('{"error":true}'), true);
    assert.equal(saysError('{"detail":{"error":{"message":"nope"}}}'), true);
    assert.equal(saysError('{"choices":[{"message":{"content":"Hello"}}]}'), false);
    assert.equal(saysError('data: {"choices":[]}'), false, 'a reply that is being written is not JSON');
    assert.equal(saysError('<html>'), false);
    assert.equal(saysError('[{"error":1}]'), false);
});

test('what an answer says went wrong: the message inside JSON, an error page\'s title, or the text itself', () => {
    assert.equal(saidIn(RATE), 'Rate limit exceeded: free-models-per-day. Add credits to unlock more.');
    assert.equal(saidIn('{"error":"Model not found"}'), 'Model not found');
    assert.equal(saidIn('{"error":true,"message":"Unauthorized"}'), 'Unauthorized');
    assert.equal(saidIn('{"error":true}'), '');
    assert.equal(saidIn('<!DOCTYPE html><html><head><title>502 Bad Gateway</title></head><body><h1>Bad gateway</h1></body></html>'), '502 Bad Gateway');
    assert.equal(saidIn('<html><body><h1>Error 524</h1></body></html>'), 'Error 524');
    assert.equal(saidIn('\u001b[31mInvalid CSRF token. Please refresh the page and try again.\u001b[0m'), 'Invalid CSRF token. Please refresh the page and try again.', 'a console\'s colour codes are not words');
    assert.equal(saidIn(''), '');
    assert.equal(saidIn(`{"error":{"message":"${'x'.repeat(900)}"}}`).length, 300, 'kept short');
});

test('the sort of trouble, from the status and the words', () => {
    assert.equal(sortOf(429, ''), 'rate');
    assert.equal(sortOf(0, 'Too Many Requests'), 'rate');
    assert.equal(sortOf(402, ''), 'credit');
    assert.equal(sortOf(400, 'You exceeded your current quota, please check your plan and billing details'), 'credit');
    assert.equal(sortOf(400, 'Invalid API key provided'), 'key', 'SillyTavern hands a service\'s 401 on as a 400');
    assert.equal(sortOf(404, ''), 'model');
    assert.equal(sortOf(400, 'The model `gpt-9` does not exist'), 'model');
    assert.equal(sortOf(400, 'This model\'s maximum context length is 8192 tokens'), 'size');
    assert.equal(sortOf(400, 'The response was blocked by the content filter'), 'filter');
    assert.equal(sortOf(529, 'Overloaded'), 'busy');
    assert.equal(sortOf(524, ''), 'slow');
    assert.equal(sortOf(502, 'request to https://api.example failed, reason: socket hang up'), 'unreached');
    assert.equal(sortOf(500, 'Internal error'), 'theirs');
    assert.equal(sortOf(400, 'messages: roles must alternate'), 'asked');
    assert.equal(sortOf(403, 'Invalid CSRF token. Please refresh the page and try again.'), 'stale');
    assert.equal(sortOf(0, 'something odd'), '');
});

// ─── How a reply failed ────────────────────────────────────────────────

test('the service refused before a word was written: what it said, in plain words, and all of it for the detail', () => {
    const why = whyFailed({ type: 'normal', error: new Error('Got response status 429'), sent: true, answers: [{ status: 429, statusText: 'Too Many Requests', body: RATE }], notices: [apiNotice('Rate limit exceeded: free-models-per-day')], last: own });
    assert.equal(why.kind, 'failed');
    assert.equal(why.head, 'No reply came.');
    assert.match(why.why, /too many requests were sent/);
    assert.equal(why.said, 'Rate limit exceeded: free-models-per-day. Add credits to unlock more.', 'the answer itself, before SillyTavern\'s shorter notice');
    assert.equal(why.by, 'The answer');
    assert.match(why.raw, /^Asked for: A new reply\./);
    assert.match(why.raw, /The request was answered: 429 Too Many Requests/);
    assert.ok(why.raw.includes(RATE));
    assert.match(why.raw, /SillyTavern's notice: Chat Completion API: Rate limit exceeded/);
    assert.match(why.raw, /SillyTavern stopped with: Error: Got response status 429/);
});

test('with only SillyTavern\'s notice to go by, the notice is what was said', () => {
    const why = whyFailed({ type: 'normal', error: new Error('Got response status 400'), sent: true, notices: [apiNotice('Invalid API key provided')], last: own });
    assert.equal(why.said, 'Invalid API key provided');
    assert.equal(why.by, 'SillyTavern');
    assert.match(why.why, /didn't accept the API key/);
});

test('a reply that is not streamed fails with the status as words, and that is enough', () => {
    const why = whyFailed({ type: 'normal', error: new Error('Too Many Requests'), sent: true, notices: [{ title: 'API returned an error', text: 'Too Many Requests' }], last: own });
    assert.match(why.why, /too many requests/);
    assert.equal(why.said, 'Too Many Requests');
});

test('an error page from a tunnel is told from the model\'s service: SillyTavern shows nothing for one', () => {
    const page = '<html><head><title>502 Bad Gateway</title></head><body>cloudflare</body></html>';
    const why = whyFailed({ type: 'normal', error: new Error('Got response status 502'), sent: true, answers: [{ status: 502, statusText: 'Bad Gateway', body: page }], last: own });
    assert.match(why.why, /Something between this device and SillyTavern, such as a tunnel/);
    assert.equal(why.said, '502 Bad Gateway');
    const fromService = whyFailed({ type: 'normal', error: new Error('Got response status 502'), sent: true, answers: [{ status: 502, body: '{"error":{"message":"request failed, reason: socket hang up"}}' }], last: own });
    assert.match(fromService.why, /couldn't reach the model's service/, 'SillyTavern\'s own 502 is JSON, and says what it could not reach');
});

test('a page SillyTavern no longer knows is told to reload', () => {
    const why = whyFailed({ type: 'normal', error: new Error('Got response status 403'), sent: true, answers: [{ status: 403, statusText: 'Forbidden', body: '\u001b[31mInvalid CSRF token. Please refresh the page and try again.\u001b[0m' }], last: own });
    assert.match(why.why, /Reload the page, then send again/);
});

test('the connection dropped while the reply was written: nothing thrown, nothing shown, and still a failure', () => {
    const none = whyFailed({ type: 'normal', sent: true, received: true, last: reply('...') });
    assert.equal(none.kind, 'failed');
    assert.equal(none.head, 'No reply came.');
    assert.match(none.why, /stopped before it was finished, and nothing said why/);
    assert.equal(none.said, '');
    assert.match(none.raw, /ended the reply without finishing it, and without an error/);
    const part = whyFailed({ type: 'normal', sent: true, received: true, last: reply('The door creaks and') });
    assert.equal(part.head, 'The reply broke off part way.');
    const more = whyFailed({ type: 'continue', sent: true, last: reply('The door creaks.', false) });
    assert.equal(more.head, 'The reply was not carried on.');
    const version = whyFailed({ type: 'swipe', sent: true, last: reply('The door creaks.', false) });
    assert.equal(version.head, 'No new version was written.');
});

test('a notice about something else that went wrong meanwhile is never read as the cause', () => {
    const saved = { title: 'Chat could not be saved', text: 'Check the server connection and reload the page to prevent data loss.' };
    const away = whyFailed({ type: 'normal', sent: true, received: true, notices: [saved], last: reply('The door cr') });
    assert.match(away.why, /connection to SillyTavern dropped while the reply was being written, and the chat could not be saved either/);
    assert.equal(away.said, '', 'what it said is about the save, not the reply');
    assert.match(away.raw, /SillyTavern's notice: Chat could not be saved/, 'but it is in the detail');
    const both = whyFailed({ type: 'normal', error: new Error('Got response status 429'), sent: true, notices: [saved, apiNotice('Rate limit exceeded')], last: own });
    assert.equal(both.said, 'Rate limit exceeded');
    const bare = whyFailed({ type: 'normal', error: new Error('boom'), sent: true, notices: [{ title: '', text: 'Streaming is enabled, but the version of Kobold used does not support token streaming.' }], last: own });
    assert.match(bare.said, /^Streaming is enabled/, 'a notice with no heading is taken to be about the reply');
    const kinds = whyFailed({ type: 'normal', error: { error: { message: 'Bad things' } }, sent: true, notices: [{ title: 'Text generation error', text: 'Bad things' }], last: own });
    assert.equal(kinds.said, 'Bad things');
});

test('a reply stopped on purpose did not fail, whatever else is known', () => {
    assert.equal(whyFailed({ type: 'normal', sent: true, stopped: true, last: reply('The door') }), null);
    assert.equal(whyFailed({ type: 'normal', sent: true, stopped: true, error: new Error('aborted'), last: own }), null);
});

test('nothing asked of the model is nothing failed: a slash command, a version only shown', () => {
    assert.equal(whyFailed({ type: 'normal', sent: false, last: own }), null);
    assert.equal(whyFailed({ type: 'swipe', sent: false, last: reply('An older version', true) }), null);
});

test('a finished reply did not fail; SillyTavern\'s swipe answers nothing, so its sign is the reply handed over', () => {
    assert.equal(whyFailed({ type: 'normal', sent: true, received: true, result: 'The door opens.', last: reply('The door opens.') }), null);
    assert.equal(whyFailed({ type: 'swipe', sent: true, received: true, last: reply('Another door opens.') }), null);
    assert.equal(whyFailed({ type: 'swipe', sent: true, received: false, last: reply('...') }).kind, 'failed');
});

test('a reply that came back empty, and one an error was reported about while it was written', () => {
    const empty = whyFailed({ type: 'normal', sent: true, received: true, result: '', last: reply('') });
    assert.equal(empty.kind, 'empty');
    assert.equal(empty.head, 'The reply came back empty.');
    assert.match(empty.why, /The model sent back nothing/);
    const part = whyFailed({ type: 'normal', sent: true, received: true, result: 'The door', notices: [apiNotice('Overloaded')], last: reply('The door') });
    assert.equal(part.kind, 'partial');
    assert.equal(part.head, 'This reply may be cut short.');
    assert.equal(part.said, 'Overloaded');
    assert.equal(whyFailed({ type: 'normal', sent: true, received: true, result: 'The door opens.', notices: [{ title: 'Chat could not be saved', text: 'Check the server connection and reload the page.' }], last: reply('The door opens.') }), null, 'a notice about something else says nothing about the reply');
});

test('a message SillyTavern never took is "not sent", with the reason', () => {
    const why = whyFailed({ type: 'normal', taken: false, error: new Error('Server unreachable'), notices: [{ title: 'ST Server cannot be reached', text: 'Verify that the server is running and accessible.' }], last: reply('Earlier.', false) });
    assert.equal(why.kind, 'unsent');
    assert.equal(why.head, 'Your message was not sent.');
    assert.match(why.why, /SillyTavern's server didn't answer/);
    assert.match(why.raw, /left the message in its box/);
    const silent = whyFailed({ type: 'normal', taken: false, last: reply('Earlier.', false) });
    assert.match(silent.why, /didn't take it, and gave no reason/);
});

test('a reply the server part was keeping going and lost says how it was lost', () => {
    const lost = (reason) => whyFailed({ type: 'normal', error: new TypeError('network error'), sent: true, lost: [reason], last: reply('The door') });
    assert.match(lost('unreachable').why, /didn't come back within five minutes/);
    assert.match(lost('gone').why, /no longer has this reply/);
    assert.match(lost('failed: too-long').why, /longer than Dooms World Engine's server part keeps one going/);
    assert.match(lost('too-big').why, /grew larger/);
    assert.match(lost('failed: cut: ECONNRESET').why, /cut off on SillyTavern's side/);
    assert.match(lost('stopped: dropped').why, /lost on its way from SillyTavern/);
    assert.match(lost('failed: cut: ECONNRESET').raw, /server part lost the reply: failed: cut: ECONNRESET/);
});

test('a request that never got through, and a failure nothing explains', () => {
    const dropped = whyFailed({ type: 'normal', error: new TypeError('Failed to fetch'), sent: true, dropped: ['TypeError: Failed to fetch'], last: own });
    assert.match(dropped.why, /didn't get through to SillyTavern/);
    const unknown = whyFailed({ type: 'normal', error: new Error('Got response status 418'), sent: true, last: own });
    assert.match(unknown.why, /couldn't get a reply, and gave no reason/);
    assert.equal(unknown.said, '', 'SillyTavern\'s bare status is not worth repeating');
    const thrown = whyFailed({ type: 'normal', error: { error: { message: 'Prompt is too long: 250000 tokens > 200000' } }, sent: true, last: own });
    assert.match(thrown.why, /too big for the model/, 'an answer SillyTavern threw as it came is read too');
});

// ─── The watch ─────────────────────────────────────────────────────────

/** Notices handed over by hand, with a count of who is listening. */
function fakeNotices() {
    const hearers = new Set();
    return { listen(fn) { hearers.add(fn); return () => hearers.delete(fn); }, say: (title, text) => { for (const fn of [...hearers]) fn({ title, text }); }, listening: () => hearers.size };
}

test('the watch: a refused reply leaves a failure tied to the chat as the reply left it', () => {
    const notices = fakeNotices();
    const watch = makeFailWatch({ notices });
    const told = [];
    watch.onChange(() => told.push(1));
    const chat = [{ mes: 'Earlier.', is_user: false }, { mes: 'I open the door.', is_user: true }];
    assert.equal(watch.current(chat), null);
    const mine = watch.begin('normal', chat);
    assert.equal(notices.listening(), 1, 'notices are read only while a reply is asked for');
    assert.equal(watch.request(), null, 'no request is expected before SillyTavern says one is leaving');
    watch.sent(mine);
    const note = watch.request();
    assert.ok(note);
    assert.equal(watch.request(), null, 'one request to a reply');
    note.answered({ status: 429, statusText: 'Too Many Requests', body: RATE });
    notices.say('Chat Completion API', 'Rate limit exceeded');
    watch.end(mine, { error: new Error('Got response status 429'), messages: chat });
    assert.equal(notices.listening(), 0);
    assert.equal(told.length, 1);
    const fail = watch.current(chat);
    assert.equal(fail.kind, 'failed');
    assert.equal(fail.type, 'normal');
    assert.equal(fail.after, 'own');
    assert.equal(fail.wrote, false);
    assert.match(fail.why, /too many requests/);
    assert.equal(watch.current(chat), fail, 'worked out once');
    // The chat moves on: the failure is about a chat that is no more.
    chat.push({ mes: 'A reply after all.', is_user: false });
    assert.equal(watch.current(chat), null);
    chat.pop();
    assert.equal(watch.current(chat), null, 'and it does not come back');
});

test('the watch: a reply that worked, or was stopped, leaves nothing', () => {
    const watch = makeFailWatch();
    const chat = [{ mes: 'I open the door.', is_user: true }];
    let mine = watch.begin('normal', chat);
    watch.sent(mine);
    watch.received(mine);
    chat.push({ mes: 'The door opens.', is_user: false });
    watch.end(mine, { result: 'The door opens.', messages: chat });
    assert.equal(watch.current(chat), null);
    mine = watch.begin('regenerate', chat);
    watch.sent(mine);
    watch.stopped(mine);
    chat[1] = { mes: 'The', is_user: false };
    watch.end(mine, { messages: chat });
    assert.equal(watch.current(chat), null);
});

test('the watch: what the reply wrote is told from the chat before and after', () => {
    const watch = makeFailWatch();
    const chat = [{ mes: 'I open the door.', is_user: true }];
    let mine = watch.begin('normal', chat);
    watch.sent(mine);
    chat.push({ mes: 'The door cr', is_user: false, swipe_id: 0 });
    watch.end(mine, { messages: chat });
    let fail = watch.current(chat);
    assert.deepEqual([fail.after, fail.wrote, fail.empty, fail.head], ['reply', true, false, 'The reply broke off part way.']);
    // Carried on, and it fails before a word: the reply stands as it was.
    mine = watch.begin('continue', chat);
    assert.equal(watch.current(chat), null, 'asking again lets the last failure go');
    watch.sent(mine);
    watch.end(mine, { error: new Error('Got response status 500'), messages: chat });
    fail = watch.current(chat);
    assert.deepEqual([fail.type, fail.after, fail.wrote], ['continue', 'reply', false]);
    // Another version is shown: a different version of the same message is a different chat.
    chat[1].swipe_id = 1;
    assert.equal(watch.current(chat), null);
});

test('the watch: an answer read after the reply ended still belongs to it, and the page is told', () => {
    const watch = makeFailWatch();
    const told = [];
    watch.onChange(() => told.push(1));
    const chat = [{ mes: 'I open the door.', is_user: true }];
    const mine = watch.begin('normal', chat);
    watch.sent(mine);
    const note = watch.request();
    watch.end(mine, { error: new Error('Got response status 502'), messages: chat });
    assert.match(watch.current(chat).why, /gave no reason/);
    note.answered({ status: 502, statusText: 'Bad Gateway', body: '<html><title>502 Bad Gateway</title></html>' });
    assert.equal(told.length, 2);
    assert.match(watch.current(chat).why, /tunnel or a proxy/);
    note.lost('gone');
    assert.equal(told.length, 3);
    assert.match(watch.current(chat).why, /no longer has this reply/);
});

test('the watch: a reply asked for while another is under way takes over; the first one\'s end says nothing', () => {
    const notices = fakeNotices();
    const watch = makeFailWatch({ notices });
    const chat = [{ mes: 'I open the door.', is_user: true }];
    const first = watch.begin('normal', chat);
    watch.sent(first);
    const second = watch.begin('continue', chat);
    assert.equal(notices.listening(), 1);
    watch.end(first, { error: new Error('Got response status 500'), messages: chat });
    assert.equal(watch.current(chat), null);
    watch.sent(second);
    watch.end(second, { error: new Error('Got response status 500'), messages: chat });
    assert.equal(watch.current(chat).type, 'continue');
    assert.equal(notices.listening(), 0);
});

test('the watch: put away by the person, and hearers can stop hearing', () => {
    const watch = makeFailWatch();
    let told = 0;
    const stop = watch.onChange(() => { told += 1; });
    const chat = [{ mes: 'I open the door.', is_user: true }];
    const mine = watch.begin('normal', chat);
    watch.sent(mine);
    watch.end(mine, { error: new Error('Got response status 500'), messages: chat });
    assert.ok(watch.current(chat));
    watch.forget();
    assert.equal(watch.current(chat), null);
    assert.equal(told, 2);
    watch.forget();
    assert.equal(told, 2, 'nothing to put away, nothing to tell');
    stop();
    const again = watch.begin('normal', chat);
    watch.sent(again);
    watch.end(again, { error: new Error('Got response status 500'), messages: chat });
    assert.equal(told, 2);
});

// ─── What the request was answered ─────────────────────────────────────

const CHAT = '/api/backends/chat-completions/generate';
const post = (body = {}) => ({ method: 'POST', headers: {}, body: JSON.stringify(body) });
const tick = () => new Promise(r => setTimeout(r, 0));

/** A watch stand-in that hands out one note and keeps what is written on it. */
function fakeFails({ expecting = true } = {}) {
    const seen = { answered: [], dropped: [], lost: [], asked: 0 };
    return { seen, request() { seen.asked += 1; return expecting ? { answered: (a) => seen.answered.push(a), dropped: (e) => seen.dropped.push(e), lost: (...a) => seen.lost.push(a) } : null; } };
}

test('an error answer is read from a copy: SillyTavern still gets the very answer, whole', async () => {
    const fails = fakeFails();
    const answer = new Response(RATE, { status: 429, statusText: 'Too Many Requests', headers: { 'Content-Type': 'application/json' } });
    const watched = watchAnswers(async () => answer, { fails });
    const res = await watched(CHAT, post());
    assert.equal(res, answer, 'the answer itself, not a copy');
    assert.equal(await res.text(), RATE, 'and nobody has read it');
    await tick();
    assert.deepEqual(fails.seen.answered, [{ status: 429, statusText: 'Too Many Requests', body: RATE }]);
});

test('a reply on its way is never read; an error under status 200 is', async () => {
    const fails = fakeFails();
    let n = 0;
    const answers = [
        () => new Response('data: {"choices":[{"delta":{"content":"The"}}]}\n\n', { status: 200, headers: { 'Content-Type': 'text/event-stream' } }),
        () => new Response('{"choices":[{"message":{"content":"The door opens."}}]}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
        () => new Response('{"error":{"message":"Overloaded"}}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    ];
    const watched = watchAnswers(async () => answers[n++](), { fails });
    const stream = await watched(CHAT, post({ stream: true }));
    assert.equal(stream.bodyUsed, false);
    await watched(CHAT, post());
    await watched(CHAT, post());
    await tick();
    assert.deepEqual(fails.seen.answered.map(a => a.body), ['{"error":{"message":"Overloaded"}}']);
});

test('a request that is not for a reply, or that no reply asked for here is waiting on, goes by untouched', async () => {
    const fails = fakeFails();
    const calls = [];
    const watched = watchAnswers(async (...a) => { calls.push(a); return new Response('no', { status: 500 }); }, { fails });
    await watched('/api/chats/save', post());
    await watched(CHAT, { method: 'GET' });
    assert.equal(fails.seen.asked, 0, 'the watch is only asked about a reply\'s request');
    assert.equal(calls[0].length, 2, 'and nothing is added to the call');
    const none = fakeFails({ expecting: false });
    const quiet = watchAnswers(async (...a) => { calls.push(a); return new Response('no', { status: 500 }); }, { fails: none });
    await quiet(CHAT, post());
    await tick();
    assert.equal(none.seen.asked, 1);
    assert.equal(calls[2].length, 2);
    assert.deepEqual(none.seen.answered, []);
    // A full address is the same request.
    const full = fakeFails();
    await watchAnswers(async () => new Response('no', { status: 500 }), { fails: full, origin: 'https://st.example' })(`https://st.example${CHAT}`, post());
    await tick();
    assert.equal(full.seen.answered.length, 1);
});

test('a request that fails is noted and thrown on as it was; one the person stopped is not a failure', async () => {
    const fails = fakeFails();
    const boom = new TypeError('Failed to fetch');
    const watched = watchAnswers(async () => { throw boom; }, { fails });
    await assert.rejects(watched(CHAT, post()), (err) => err === boom);
    assert.deepEqual(fails.seen.dropped, [boom]);
    const stop = new AbortController();
    stop.abort();
    await assert.rejects(watched(CHAT, { ...post(), signal: stop.signal }));
    assert.equal(fails.seen.dropped.length, 1);
});

test('whoever sends the request on is handed a way to say a kept reply was lost', async () => {
    const fails = fakeFails();
    const watched = watchAnswers(async (input, init, heard) => { heard.lost('failed', 'cut: ECONNRESET'); return new Response('', { status: 200, headers: { 'Content-Type': 'text/event-stream' } }); }, { fails });
    await watched(CHAT, post());
    assert.deepEqual(fails.seen.lost, [['failed', 'cut: ECONNRESET']]);
});

// ─── The note ──────────────────────────────────────────────────────────

const failure = (over = {}) => ({ kind: 'failed', head: 'No reply came.', why: 'The model\'s service is overloaded right now.', said: 'Overloaded', by: 'The answer', raw: 'Asked for: A new reply.\nThe request was answered: 529', type: 'normal', after: 'own', wrote: false, empty: false, ...over });
const hows = (fail, opt) => waysOf(fail, opt).map(w => `${w.how}:${w.label}`);

test('what asking again means, by what the failed reply left behind', () => {
    assert.deepEqual(hows(failure()), ['again:Send again'], 'the player\'s message stands unanswered: it is sent again, never added twice');
    assert.deepEqual(hows(failure({ after: 'none' })), ['again:Try again']);
    assert.deepEqual(hows(failure({ after: 'reply', wrote: true })), ['continue:Carry on from here', 'regenerate:Ask again'], 'part of a reply is there');
    assert.deepEqual(hows(failure({ after: 'reply', wrote: true, empty: true })), ['regenerate:Try again'], 'only SillyTavern\'s dots are there');
    assert.deepEqual(hows(failure({ type: 'regenerate' })), ['again:Send again'], 'SillyTavern threw the old reply away before it asked');
    assert.deepEqual(hows(failure({ type: 'regenerate', after: 'reply' })), ['regenerate:Try again'], 'the old reply still stands: asking again must replace it, not follow it');
    assert.deepEqual(hows(failure({ type: 'continue', after: 'reply' })), ['continue:Carry on from here']);
    assert.deepEqual(hows(failure({ type: 'continue', after: 'reply', wrote: true })), ['continue:Carry on from here'], 'never offers to throw away a reply that was whole');
    assert.deepEqual(hows(failure({ type: 'swipe', after: 'reply' }), { canSwipe: true }), ['swipe:Try another version']);
    assert.deepEqual(hows(failure({ type: 'swipe', after: 'reply', wrote: true }), { canSwipe: true }), ['continue:Carry on from here', 'swipe:Try another version'], 'the earlier versions are never thrown away');
    assert.deepEqual(hows(failure({ type: 'swipe', after: 'reply', wrote: true, empty: true }), { canSwipe: true }), ['swipe:Try another version']);
    assert.deepEqual(hows(failure({ after: 'reply' })), ['again:Try again'], 'an empty message asked for a reply after a reply');
    assert.deepEqual(waysOf(null), []);
});

test('the note: what happened, why, what was said, the ways on, and everything as it came behind Details', () => {
    const html = failNoteHtml(failure({ said: 'Overloaded <script>alert(1)</script>', raw: 'line one\n<b>line two</b>' }));
    assert.match(html, /class="dwe-fail dwe-fail-failed" role="alert"/);
    assert.match(html, /<strong class="dwe-fail-head">No reply came\.<\/strong>/);
    assert.ok(html.includes('The model&#39;s service is overloaded right now.'));
    assert.ok(html.includes('The answer said: “Overloaded &lt;script&gt;alert(1)&lt;/script&gt;”'), 'what a service said never reaches the page as markup');
    assert.match(html, /data-action="chapter-retry" data-how="again"[^>]*>Send again<\/button>/);
    assert.match(html, /data-action="chapter-fail-dismiss"/);
    assert.match(html, /<details class="dwe-fail-details"><summary>Details<\/summary><div class="dwe-fail-raw">line one\n&lt;b&gt;line two&lt;\/b&gt;<\/div><\/details>/);
    assert.equal(failNoteHtml(null), '');
    const bare = failNoteHtml(failure({ said: '', raw: '' }));
    assert.equal(bare.includes('dwe-fail-said'), false);
    assert.equal(bare.includes('<details'), false);
    const two = failNoteHtml(failure({ after: 'reply', wrote: true }));
    assert.equal((two.match(/dwe-btn-main/g) || []).length, 1, 'one way stands out');
});

test('a message that was never sent: the words over the box, and the button on an unanswered message', () => {
    assert.equal(unsentText({ why: 'SillyTavern\'s server didn\'t answer.', said: 'Verify that the server is running and accessible.', by: 'SillyTavern' }),
        'Your message was not sent. SillyTavern\'s server didn\'t answer. SillyTavern said: “Verify that the server is running and accessible.” It is back in the box: Send sends it again.');
    assert.equal(unsentText(null), 'Your message was not sent. It is back in the box: Send sends it again.');
    assert.match(AGAIN_BUTTON, /data-action="chapter-again"[^>]*>Send again<\/button>/);
    assert.match(AGAIN_BUTTON, /not added a second time/);
});
