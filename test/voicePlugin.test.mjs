/**
 * The server plugin's voice route: a line read aloud in a voice
 * SillyTavern's own routes can't play, with the key SillyTavern keeps.
 * No service is ever asked: `outside` stands in for both.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { init, exit, keyFor, wavFrom, soundFrom, soundIn, VOICES, VOICE_SERVICES } from '../server-plugin/dooms-world-engine.mjs';

const GOOGLE_KEY = 'google-key-for-tests-0001';
const ROUTER_KEY = 'openrouter-key-for-tests-0002';
const PCM = Buffer.from(new Int16Array([0, 1200, -1200, 2400, -2400, 0, 600, -600]).buffer);

/** A user's folder as SillyTavern keeps it, with a secrets file. */
async function home(secrets) {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dwe-voice-'));
    if (secrets !== null) await fs.writeFile(path.join(root, 'secrets.json'), JSON.stringify(secrets));
    return { root, gone: () => fs.rm(root, { recursive: true, force: true }) };
}
const kept = (value, more = {}) => [{ id: 'a', value: 'an-older-key', label: 'old', active: false }, { id: 'b', value, label: 'now', active: true, ...more }];
const SECRETS = { api_key_makersuite: kept(GOOGLE_KEY), api_key_openrouter: kept(ROUTER_KEY), api_key_elevenlabs: kept('eleven-key') };

/** The plugin with its routes caught, and `outside` answering from `answers` in turn. */
async function plugin(answers = [], limits = {}) {
    const routes = new Map();
    const add = (method) => (where, handler) => routes.set(`${method} ${where}`, handler);
    const asked = [];
    const outside = async (request) => {
        asked.push(request);
        const next = answers.length > 1 ? answers.shift() : answers[0];
        if (typeof next === 'function') return next(request);
        if (next instanceof Error) throw next;
        return next;
    };
    const warnings = [];
    await init({ get: add('GET'), post: add('POST'), delete: add('DELETE') }, { outside, log: { log() {}, warn: (m) => warnings.push(String(m)) }, ...limits });
    /** Asks a route. Answers the response (so its connection can be closed) and, as `done`, what came back. */
    const start = (where, { body = null, root = '', user = 'default-user', query = {} } = {}) => {
        const res = new EventEmitter();
        const got = { status: 0, headers: {}, body: null };
        res.headersSent = false;
        res.writableEnded = false;
        res.writeHead = (status, headers) => { got.status = status; got.headers = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])); res.headersSent = true; return res; };
        res.end = (bytes) => { got.body = bytes === undefined ? Buffer.alloc(0) : Buffer.from(bytes); res.writableEnded = true; };
        const req = { body, query, params: {}, headers: {}, socket: { encrypted: false, localPort: 1, localAddress: '127.0.0.1' }, user: { profile: { handle: user }, directories: { root } } };
        const done = Promise.resolve(routes.get(where)(req, res)).then(() => ({ ...got, json: () => JSON.parse(got.body.toString('utf8')) }));
        return { res, done };
    };
    const call = (where, opt) => start(where, opt).done;
    return { call, start, asked, warnings, speak: (body, opt = {}) => call('POST /voice/speak', { body, ...opt }) };
}

const googleAnswer = (bytes, type = 'audio/L16;codec=pcm;rate=24000') => ({ status: 200, type: 'application/json', body: Buffer.from(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: type, data: bytes.toString('base64') } }] } }] })) });
const refused = (status, message) => ({ status, type: 'application/json', body: Buffer.from(JSON.stringify({ error: { code: status, message } })) });
const CUSTOM = { service: 'custom', voice: 'voice_abc123', model: 'gemini-3.8-flash-tts', text: 'Stay close.', note: 'low and unhurried' };
const ROUTER = { service: 'openrouter', voice: 'Kore', model: 'gemini-3.8-flash-lite-tts', text: 'Stay close.', note: 'low and unhurried' };

test.after(() => exit());

test('the key in use is read from the user\'s own secrets file, in either shape SillyTavern has kept it', async () => {
    const h = await home({ api_key_makersuite: kept(GOOGLE_KEY), api_key_openrouter: 'a-plain-text-key ', empty: [], odd: [{ id: 'x' }, null] });
    try {
        const req = { user: { directories: { root: h.root } } };
        assert.equal(await keyFor(req, 'api_key_makersuite'), GOOGLE_KEY, 'the one marked as in use, not the first');
        assert.equal(await keyFor(req, 'api_key_openrouter'), 'a-plain-text-key');
        assert.equal(await keyFor(req, 'empty'), '');
        assert.equal(await keyFor(req, 'odd'), '');
        assert.equal(await keyFor(req, 'api_key_none'), '');
        assert.equal(await keyFor({ user: { directories: { root: path.join(h.root, 'nobody') } } }, 'api_key_makersuite'), '', 'no file: no key');
        assert.equal(await keyFor({}, 'api_key_makersuite'), '');
    } finally { await h.gone(); }
});

test('raw sound becomes a WAV; a file that names itself is left as it is', () => {
    const wav = wavFrom(PCM, 24000);
    assert.equal(wav.toString('latin1', 0, 4), 'RIFF');
    assert.equal(wav.toString('latin1', 8, 16), 'WAVEfmt ');
    assert.equal(wav.readUInt32LE(4), 36 + PCM.length);
    assert.equal(wav.readUInt32LE(24), 24000);
    assert.equal(wav.readUInt32LE(40), PCM.length);
    assert.deepEqual(wav.subarray(44), PCM);
    assert.equal(soundFrom(PCM, 'audio/L16;rate=16000').bytes.readUInt32LE(24), 16000, 'the rate the type names');
    assert.equal(soundFrom(PCM, 'audio/pcm').bytes.readUInt32LE(24), 24000, 'Gemini\'s rate when it names none');
    assert.deepEqual(soundFrom(wav, 'audio/pcm'), { bytes: wav, type: 'audio/wav' });
    assert.equal(soundFrom(Buffer.from('ID3\u0004rest of an mp3'), '').type, 'audio/mpeg');
    assert.equal(soundFrom(Buffer.alloc(0), 'audio/wav'), null);
});

test('the sound is found in either of Google\'s answers', () => {
    const data = PCM.toString('base64');
    const old = soundIn({ candidates: [{ content: { parts: [{ text: 'no' }, { inlineData: { mimeType: 'audio/L16;rate=24000', data } }] } }] });
    assert.deepEqual(old.bytes.subarray(44), PCM);
    const wav = wavFrom(PCM);
    const now = soundIn({ steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/wav', data: wav.toString('base64') }] }] });
    assert.deepEqual(now, { bytes: wav, type: 'audio/wav' });
    assert.equal(soundIn({ candidates: [{ content: { parts: [{ text: 'only words' }] } }] }), null);
    assert.equal(soundIn(null), null);
});

test('the status says the voice route is here', async () => {
    const p = await plugin();
    const got = await p.call('GET /status', { query: { inside: '1' } });
    assert.deepEqual(got.json(), { ok: true, name: 'Dooms World Engine', protocol: 1, voices: VOICES, pictures: 1 });
});

test('a voice made with Google is asked of Google with its own id and SillyTavern\'s key, and comes back as a WAV', async () => {
    const h = await home(SECRETS);
    try {
        const p = await plugin([googleAnswer(PCM)]);
        const got = await p.speak(CUSTOM, { root: h.root });
        assert.equal(got.status, 200);
        assert.equal(got.headers['content-type'], 'audio/wav');
        assert.equal(got.headers['x-dwe'], '1', 'marked as the plugin\'s own answer');
        assert.equal(got.headers['cache-control'], 'no-store');
        assert.equal(got.body.toString('latin1', 0, 4), 'RIFF');
        assert.deepEqual(got.body.subarray(44), PCM);
        assert.equal(p.asked.length, 1);
        const [ask] = p.asked;
        assert.equal(ask.host, VOICE_SERVICES.custom.host);
        assert.equal(ask.path, '/v1beta/models/gemini-3.8-flash-tts:generateContent');
        assert.deepEqual(ask.headers, { 'x-goog-api-key': GOOGLE_KEY });
        assert.deepEqual(ask.body, {
            contents: [{ role: 'user', parts: [{ text: 'Stay close.', speech_metadata: { style: 'low and unhurried' } }] }],
            generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: 'voice_abc123' } } },
        });
        assert.ok(!got.body.includes(GOOGLE_KEY) && !JSON.stringify(got.headers).includes(GOOGLE_KEY), 'the key never comes back');
    } finally { await h.gone(); }
});

test('with no note on how to speak, none is sent', async () => {
    const h = await home(SECRETS);
    try {
        const p = await plugin([googleAnswer(PCM)]);
        await p.speak({ ...CUSTOM, note: '' }, { root: h.root });
        assert.deepEqual(p.asked[0].body.contents[0].parts, [{ text: 'Stay close.' }]);
    } finally { await h.gone(); }
});

test('where Google no longer takes the older way of asking, the newer one is tried', async () => {
    const h = await home(SECRETS);
    try {
        const wav = wavFrom(PCM);
        const p = await plugin([
            refused(404, 'models/gemini-3.8-flash-tts is not found for API version v1beta, or is not supported for generateContent.'),
            { status: 200, type: 'application/json', body: Buffer.from(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/wav', data: wav.toString('base64') }] }] })) },
        ]);
        const got = await p.speak(CUSTOM, { root: h.root });
        assert.equal(got.status, 200);
        assert.deepEqual(got.body, wav);
        assert.equal(p.asked.length, 2);
        assert.equal(p.asked[1].path, '/v1beta/interactions');
        assert.deepEqual(p.asked[1].body, {
            model: 'gemini-3.8-flash-tts',
            input: [{ type: 'user_input', content: [{ type: 'text', text: 'Stay close.', annotations: [{ type: 'speech_metadata', style: 'low and unhurried' }] }] }],
            response_format: { type: 'audio' },
            generation_config: { speech_config: [{ voice: 'voice_abc123' }] },
        });
        assert.deepEqual(p.asked[1].headers, { 'x-goog-api-key': GOOGLE_KEY });
    } finally { await h.gone(); }
});

test('a voice Google doesn\'t know with this key is said to be that, and a refused key to be that', async () => {
    const h = await home(SECRETS);
    try {
        const unknown = await plugin([refused(400, 'Voice voice_abc123 does not exist in this project.')]);
        const a = await unknown.speak(CUSTOM, { root: h.root });
        assert.equal(a.status, 424, 'never a 502, which a tunnel may answer over');
        assert.equal(a.headers['x-dwe'], '1');
        assert.deepEqual(a.json(), { error: 'no-voice', status: 400, said: 'Voice voice_abc123 does not exist in this project.' });
        assert.equal(unknown.asked.length, 1, 'not asked a second way: Google understood the question');

        const bad = await plugin([refused(400, `API key not valid. Please pass a valid API key. (${GOOGLE_KEY})`)]);
        const b = await bad.speak(CUSTOM, { root: h.root });
        assert.equal(b.status, 424);
        assert.equal(b.json().error, 'bad-key');
        assert.ok(!b.body.includes(GOOGLE_KEY), 'even when the service repeats the key, the page is not told it');
        assert.equal(bad.asked.length, 1);

        const spent = await plugin([refused(429, 'Resource has been exhausted (e.g. check quota).')]);
        assert.equal((await spent.speak(CUSTOM, { root: h.root })).json().error, 'spent');

        const empty = await plugin([{ status: 200, type: 'application/json', body: Buffer.from(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'words only' }] } }] })) }]);
        assert.equal((await empty.speak(CUSTOM, { root: h.root })).json().error, 'empty');
    } finally { await h.gone(); }
});

test('Google\'s standard voices through OpenRouter: its key, its address, a WAV asked for', async () => {
    const h = await home(SECRETS);
    try {
        const wav = wavFrom(PCM);
        const p = await plugin([{ status: 200, type: 'audio/wav', body: wav }]);
        const got = await p.speak(ROUTER, { root: h.root });
        assert.equal(got.status, 200);
        assert.equal(got.headers['content-type'], 'audio/wav');
        assert.deepEqual(got.body, wav);
        const [ask] = p.asked;
        assert.equal(ask.host, 'openrouter.ai');
        assert.equal(ask.path, '/api/v1/audio/speech');
        assert.deepEqual(ask.headers, { authorization: `Bearer ${ROUTER_KEY}` });
        assert.deepEqual(ask.body, { model: 'google/gemini-3.8-flash-lite-tts', input: 'Stay close.', voice: 'Kore', response_format: 'wav', instructions: 'low and unhurried' });
    } finally { await h.gone(); }
});

test('raw sound from OpenRouter is wrapped; a refused shape of request is asked again another way', async () => {
    const h = await home(SECRETS);
    try {
        const raw = await plugin([{ status: 200, type: 'audio/pcm;rate=24000', body: PCM }]);
        const a = await raw.speak(ROUTER, { root: h.root });
        assert.equal(a.headers['content-type'], 'audio/wav');
        assert.deepEqual(a.body.subarray(44), PCM);

        const p = await plugin([
            refused(400, 'Provider rejected the request: response_format "wav" is not supported'),
            refused(400, 'Provider rejected the request: instructions are not supported for this model'),
            { status: 200, type: 'audio/pcm', body: PCM },
        ]);
        const b = await p.speak(ROUTER, { root: h.root });
        assert.equal(b.status, 200);
        assert.deepEqual(p.asked.map(r => [r.body.response_format, 'instructions' in r.body]), [['wav', true], ['pcm', true], ['pcm', false]]);

        const never = await plugin([refused(400, 'Provider rejected the request: something else')]);
        const c = await never.speak({ ...ROUTER, note: '' }, { root: h.root });
        assert.equal(c.status, 424);
        assert.equal(c.json().error, 'refused');
        assert.equal(never.asked.length, 1, 'nothing else to try');

        const auth = await plugin([refused(401, 'No auth credentials found')]);
        assert.equal((await auth.speak(ROUTER, { root: h.root })).json().error, 'bad-key');
        assert.equal(auth.asked.length, 1);
    } finally { await h.gone(); }
});

test('nothing is asked of a service without a key, or with a request that is not a line to read', async () => {
    const none = await home({ api_key_elevenlabs: kept('eleven-key') });
    const h = await home(SECRETS);
    try {
        const p = await plugin([googleAnswer(PCM)]);
        const noKey = await p.speak(CUSTOM, { root: none.root });
        assert.equal(noKey.status, 400);
        assert.deepEqual(noKey.json(), { error: 'no-key' });
        assert.equal((await p.speak(ROUTER, { root: none.root })).json().error, 'no-key');
        const bad = async (patch) => (await p.speak({ ...CUSTOM, ...patch }, { root: h.root })).json().error;
        assert.equal(await bad({ service: 'elevenlabs' }), 'unknown-service');
        assert.equal(await bad({ service: 'https://example.com' }), 'unknown-service');
        assert.equal(await bad({ text: '   ' }), 'bad-text');
        assert.equal(await bad({ text: 'x'.repeat(4001) }), 'bad-text');
        assert.equal(await bad({ voice: '' }), 'bad-voice');
        assert.equal(await bad({ voice: 'a voice with spaces' }), 'bad-voice');
        assert.equal(await bad({ model: 'gemini-3.8/../../x' }), 'bad-model');
        assert.equal(await bad({ model: 'gpt-4o-mini-tts' }), 'bad-model');
        assert.equal((await p.speak({ ...ROUTER, voice: 'voice/with/slashes' }, { root: h.root })).json().error, 'bad-voice');
        assert.equal((await p.call('POST /voice/speak', { body: null, root: h.root })).json().error, 'no-body');
        assert.equal(p.asked.length, 0, 'no service heard any of it');
    } finally { await none.gone(); await h.gone(); }
});

test('a service that can\'t be reached is said so, and one user can\'t have too many lines read at once', async () => {
    const h = await home(SECRETS);
    try {
        const down = await plugin([Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' })]);
        const a = await down.speak(CUSTOM, { root: h.root });
        assert.equal(a.status, 424);
        assert.deepEqual(a.json(), { error: 'unreached', status: 0, said: '' });
        assert.equal(down.warnings.length, 1);
        assert.ok(!down.warnings[0].includes(GOOGLE_KEY));

        let let_go = () => {};
        const held = new Promise((resolve) => { let_go = resolve; });
        const p = await plugin([() => held.then(() => googleAnswer(PCM))], { voiceAtOnce: 2 });
        const one = p.speak(CUSTOM, { root: h.root });
        const two = p.speak(CUSTOM, { root: h.root });
        await new Promise(r => setTimeout(r, 20));
        const three = await p.speak(CUSTOM, { root: h.root });
        assert.equal(three.status, 429);
        assert.equal(three.json().error, 'busy');
        const other = p.speak(CUSTOM, { root: h.root, user: 'someone-else' });
        let_go();
        assert.equal((await one).status, 200);
        assert.equal((await two).status, 200);
        assert.equal((await other).status, 200, 'another user is not held up by them');
        assert.equal((await p.speak(CUSTOM, { root: h.root })).status, 200, 'and the room comes back');
    } finally { await h.gone(); }
});

test('a page that went away is not answered, and the request to the service is given up', async () => {
    const h = await home(SECRETS);
    try {
        let signal = null;
        const p = await plugin([(request) => new Promise((resolve, reject) => {
            signal = request.signal;
            request.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { code: 'ABORT_ERR' })));
        })]);
        const going = p.start('POST /voice/speak', { body: CUSTOM, root: h.root });
        await new Promise(r => setTimeout(r, 20));
        assert.ok(signal && !signal.aborted, 'the service is being asked');
        going.res.emit('close');    // the page's connection closes before anything was answered
        const got = await going.done;
        assert.equal(signal.aborted, true);
        assert.equal(got.status, 0, 'nothing is written to a connection that is gone');
        assert.equal(p.warnings.length, 0);
        const next = await plugin([googleAnswer(PCM)]);
        assert.equal((await next.speak(CUSTOM, { root: h.root })).status, 200);
    } finally { await h.gone(); }
});

test('the request itself: over https to the service\'s own host, as JSON, with a limit on how long and how much', async () => {
    const http = (await import('node:http')).default;
    const https = (await import('node:https')).default;
    const h = await home(SECRETS);
    const seen = [];
    let mode = 'answer';
    let closed = 0;
    // A service on this machine stands in for Google: nothing leaves it.
    const server = http.createServer((req, res) => {
        req.socket.once('close', () => { closed += 1; });
        const chunks = [];
        req.on('data', c => chunks.push(c));
        req.on('end', () => {
            seen.push({ url: req.url, method: req.method, headers: req.headers, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
            if (mode === 'silent') return;    // never answers
            if (mode === 'huge') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(Buffer.alloc(4096, 0x61)); return; }
            const answer = googleAnswer(PCM);
            res.writeHead(200, { 'Content-Type': answer.type });
            res.end(answer.body);
        });
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const real = https.request;
    const went = [];
    https.request = (options, onResponse) => {
        went.push({ host: options.host, port: options.port, path: options.path, method: options.method });
        return http.request({ ...options, host: '127.0.0.1', port: server.address().port }, onResponse);
    };
    try {
        const routes = new Map();
        const add = (method) => (where, handler) => routes.set(`${method} ${where}`, handler);
        const warnings = [];
        await init({ get: add('GET'), post: add('POST'), delete: add('DELETE') }, { log: { log() {}, warn: (m) => warnings.push(String(m)) }, voiceTimeoutMs: 150, voiceMaxBytes: 2048 });
        const speak = async (body, { leaveAfter = 0 } = {}) => {
            const res = new EventEmitter();
            const got = { status: 0, headers: {}, body: null };
            res.headersSent = false;
            res.writableEnded = false;
            res.writeHead = (status, headers) => { got.status = status; got.headers = headers; res.headersSent = true; return res; };
            res.end = (bytes) => { got.body = Buffer.from(bytes); res.writableEnded = true; };
            if (leaveAfter) setTimeout(() => res.emit('close'), leaveAfter);
            await routes.get('POST /voice/speak')({ body, query: {}, params: {}, headers: {}, user: { profile: { handle: 'default-user' }, directories: { root: h.root } } }, res);
            return got;
        };
        const ok = await speak(CUSTOM);
        assert.equal(ok.status, 200);
        assert.deepEqual(ok.body.subarray(44), PCM);
        assert.deepEqual(went[0], { host: 'generativelanguage.googleapis.com', port: 443, path: '/v1beta/models/gemini-3.8-flash-tts:generateContent', method: 'POST' });
        assert.equal(seen[0].headers['x-goog-api-key'], GOOGLE_KEY);
        assert.equal(seen[0].headers['content-type'], 'application/json');
        assert.equal(seen[0].body.generationConfig.speechConfig.voiceConfig.voice, 'voice_abc123');

        mode = 'huge';
        const huge = await speak(CUSTOM);
        assert.equal(huge.status, 424);
        assert.equal(JSON.parse(huge.body.toString('utf8')).error, 'too-big');

        mode = 'silent';
        const late = await speak(CUSTOM);
        assert.equal(late.status, 424);
        assert.equal(JSON.parse(late.body.toString('utf8')).error, 'timeout');
        assert.ok(warnings.every(w => !w.includes(GOOGLE_KEY)));

        // The page goes away while the service is still thinking: the request to the service is closed, and nothing is raised.
        const before = closed;
        const started = Date.now();
        const left = await speak(CUSTOM, { leaveAfter: 30 });
        assert.equal(left.status, 0, 'nothing is written to a page that is gone');
        assert.ok(Date.now() - started < 140, 'given up at once, not when the time ran out');
        await new Promise(r => setTimeout(r, 30));
        assert.ok(closed > before, 'the service\'s connection was closed');
    } finally {
        https.request = real;
        await new Promise(resolve => { server.closeAllConnections(); server.close(resolve); });
        await h.gone();
    }
});
