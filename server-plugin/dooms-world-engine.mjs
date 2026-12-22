/**
 * Dooms World Engine: the SillyTavern server plugin.
 *
 * Keeps a reply going when the page that asked for it goes away (a locked
 * phone, a dropped connection, a closed tab). SillyTavern on its own
 * cancels a reply the moment the page's connection closes. With this
 * plugin the page asks here instead: the plugin asks SillyTavern on the
 * page's behalf over a connection of its own that stays open, keeps every
 * byte that comes back, and hands them to the page whenever it connects,
 * from whichever byte it had reached.
 *
 * It also asks two voice services for a line read aloud, for the voices
 * SillyTavern's own routes can't play: a voice designed or cloned with
 * Google (SillyTavern only knows Google's standard voices), and Google's
 * standard voices through OpenRouter. The key for each is the one
 * SillyTavern itself keeps, read here on the server from SillyTavern's
 * secrets file for the user who asked, sent to that service and nowhere
 * else, and never handed to the page.
 *
 * One file, no dependencies, so it can be copied into SillyTavern's
 * `plugins` folder by itself. Kept replies live in memory only: nothing is
 * written to disk, and they are forgotten when SillyTavern restarts.
 *
 * Routes, all under /api/plugins/dooms-world-engine and so behind
 * SillyTavern's own sign-in and request checks:
 *   GET    /status                    is the plugin here, which version, and can it reach SillyTavern from the inside
 *   POST   /replies?to=<kind>&id=<id> start a reply; the body is SillyTavern's own request
 *   GET    /replies                   this user's kept replies
 *   GET    /replies/:id               where one reply stands
 *   GET    /replies/:id/stream?from=N the reply's bytes from N, live until it ends
 *   POST   /replies/:id/stop          stop it, as the Stop button does
 *   POST   /replies/:id/taken         a page is picking it up; don't offer it to another meanwhile
 *   DELETE /replies/:id               the page has all of it; forget it
 *   POST   /voice/speak               { service, voice, model, text, note }: one line as sound
 */

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs/promises';
import path from 'node:path';

export const info = {
    id: 'dooms-world-engine',
    name: 'Dooms World Engine',
    description: 'Keeps replies and ComfyUI pictures going when the page that asked for them goes away, such as a locked phone or a tunnel that gives up after 100 seconds, and reads lines aloud in voices SillyTavern\'s own routes can\'t play.',
};

/** Raised when the page and the plugin must change together. */
export const PROTOCOL = 1;

/** What the voice route can do. The page reads it from /status; raised when the route changes in a way a page must know of. */
export const VOICES = 1;

/** What the picture route can do: a ComfyUI picture asked for through SillyTavern is kept going like a reply. Raised when a page must know of a change. */
export const PICTURES = 1;

/**
 * The only services a voice is asked of here: where each lives, and the
 * slot of SillyTavern's secrets that keeps its key. `custom` is a voice
 * designed or cloned with Google, asked of Google itself.
 */
export const VOICE_SERVICES = Object.freeze({
    custom: Object.freeze({ host: 'generativelanguage.googleapis.com', slot: 'api_key_makersuite' }),
    openrouter: Object.freeze({ host: 'openrouter.ai', slot: 'api_key_openrouter' }),
});

/** The only places a reply may be asked for: SillyTavern's own generation routes. */
export const TARGETS = Object.freeze({
    'chat-completions': '/api/backends/chat-completions/generate',
    'text-completions': '/api/backends/text-completions/generate',
    'kobold': '/api/backends/kobold/generate',
    'novelai': '/api/novelai/generate',
    // Not a reply, but just as long: a ComfyUI picture, asked for through SillyTavern's own route, outlasts a tunnel's patience.
    'comfy': '/api/sd/comfy/generate',
});

const DEFAULTS = Object.freeze({
    keepMs: 12 * 60 * 60 * 1000,   // a finished reply waits this long to be collected (it is only text)
    endedKeepMs: 10 * 60 * 1000,   // one that failed or was stopped waits this long
    pictureKeepMs: 15 * 60 * 1000, // a finished picture waits this long: it is large, and only the page that asked for it wants it
    takenMs: 60 * 1000,            // a reply a page picked up is that page's until it has been gone this long
    maxRunMs: 60 * 60 * 1000,      // a reply still running after this is stopped
    maxBytes: 32 * 1024 * 1024,    // per reply
    maxPerUser: 12,
    sweepMs: 30 * 1000,
    routeRetryMs: 60 * 1000,       // how long "can't reach SillyTavern from the inside" is believed before trying again
    voiceMaxText: 4000,            // letters in one line read aloud
    voiceMaxBytes: 32 * 1024 * 1024,
    voiceTimeoutMs: 90 * 1000,
    voiceAtOnce: 6,                // lines one user may have being read at a time
});

const ID = /^[A-Za-z0-9_-]{8,64}$/;
const FORWARDED = ['cookie', 'x-csrf-token', 'authorization', 'user-agent', 'accept-language', 'host'];

let cleanup = () => {};

/** Every answer of the plugin's carries this, so the page can tell it from an error page put in by something on the way. */
const MARK = { 'X-Dwe': String(PROTOCOL) };

function send(res, code, body) {
    const text = JSON.stringify(body);
    res.writeHead(code, { ...MARK, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(text) });
    res.end(text);
}

/** Who is asking: SillyTavern's user handle, so one user never sees another's replies. */
const ownerOf = (req) => String((req.user && req.user.profile && req.user.profile.handle) || 'default-user');

/** The page's note about a reply (which chat it belongs to), cut down to short plain values. */
export function readTag(header) {
    if (typeof header !== 'string' || !header || header.length > 4000) return {};
    let raw = null;
    try { raw = JSON.parse(decodeURIComponent(header)); } catch { return {}; }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const tag = {};
    for (const [key, max] of [['chat', 400], ['type', 24], ['last', 80], ['browser', 40], ['tab', 40]]) {
        if (typeof raw[key] === 'string' && raw[key].length <= max) tag[key] = raw[key];
    }
    if (Number.isInteger(raw.length) && raw.length >= 0) tag.length = raw.length;
    if (Number.isFinite(raw.at) && raw.at > 0) tag.at = raw.at;
    if (raw.group === true) tag.group = true;
    return tag;
}

/** `::ffff:192.168.1.5` is 192.168.1.5. */
const plainAddress = (a) => String(a || '').replace(/^::ffff:/i, '');

// ─── Voices ────────────────────────────────────────────────────────────────

const VOICE_MODEL = /^gemini-[a-z0-9][a-z0-9.-]{0,60}$/;      // it goes into an address on the way to Google
const CUSTOM_VOICE = /^[A-Za-z0-9][\w.:/-]{0,199}$/;
const STOCK_VOICE = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

/**
 * The key SillyTavern keeps in one slot of its secrets, for the user who
 * asked: read from that user's secrets file, where SillyTavern's own
 * routes read it. '' when there is none. A slot holds a list of keys with
 * one marked as in use (an older SillyTavern kept a single text).
 */
export async function keyFor(req, slot) {
    const root = req && req.user && req.user.directories && typeof req.user.directories.root === 'string' ? req.user.directories.root : '';
    if (!root) return '';
    let all = null;
    try { all = JSON.parse(await fs.readFile(path.join(root, 'secrets.json'), 'utf8')); } catch { return ''; }
    const kept = all && typeof all === 'object' ? all[slot] : null;
    if (typeof kept === 'string') return kept.trim();
    if (!Array.isArray(kept)) return '';
    const has = (s) => s && typeof s === 'object' && typeof s.value === 'string' && s.value.trim();
    const one = kept.find(s => has(s) && s.active) || kept.find(has);
    return one ? one.value.trim() : '';
}

/** Raw sound (16-bit, one channel) as a WAV file. */
export function wavFrom(pcm, rate = 24000) {
    const head = Buffer.alloc(44);
    head.write('RIFF', 0, 'ascii');
    head.writeUInt32LE(36 + pcm.length, 4);
    head.write('WAVEfmt ', 8, 'ascii');
    head.writeUInt32LE(16, 16);
    head.writeUInt16LE(1, 20);              // plain samples
    head.writeUInt16LE(1, 22);              // one channel
    head.writeUInt32LE(rate, 24);
    head.writeUInt32LE(rate * 2, 28);
    head.writeUInt16LE(2, 32);
    head.writeUInt16LE(16, 34);
    head.write('data', 36, 'ascii');
    head.writeUInt32LE(pcm.length, 40);
    return Buffer.concat([head, pcm]);
}

/** The kind of sound file these bytes say they are, or '' for bytes with no heading, which is what raw sound is. */
function namedSound(bytes) {
    const at = (offset, word) => bytes.length >= offset + word.length && bytes.toString('latin1', offset, offset + word.length) === word;
    if (at(0, 'RIFF') && at(8, 'WAVE')) return 'audio/wav';
    if (at(0, 'ID3')) return 'audio/mpeg';
    if (at(0, 'OggS')) return 'audio/ogg';
    if (at(0, 'fLaC')) return 'audio/flac';
    return '';
}

/** Sound a browser can play: a file that names itself as it is, raw sound wrapped as a WAV at the rate its type names (Gemini's 24,000 when it names none). */
export function soundFrom(bytes, type = '') {
    if (!bytes || !bytes.length) return null;
    const named = namedSound(bytes);
    if (named) return { bytes, type: named };
    const rate = Number((/rate=(\d{4,6})/i.exec(String(type)) || [])[1]) || 24000;
    return { bytes: wavFrom(bytes, rate), type: 'audio/wav' };
}

/** The sound in one of Google's answers, wherever it sits: the first part that carries sound as base64. */
export function soundIn(answer) {
    const seen = new Set();
    const look = (v, depth) => {
        if (!v || typeof v !== 'object' || depth > 8 || seen.has(v)) return null;
        seen.add(v);
        if (Array.isArray(v)) { for (const x of v) { const hit = look(x, depth + 1); if (hit) return hit; } return null; }
        const type = String(v.mimeType || v.mime_type || '');
        if (typeof v.data === 'string' && v.data.length > 16 && (/^audio\//i.test(type) || v.type === 'audio')) return soundFrom(Buffer.from(v.data, 'base64'), type);
        for (const x of Object.values(v)) { const hit = look(x, depth + 1); if (hit) return hit; }
        return null;
    };
    return look(answer, 0);
}

const jsonOf = (answer) => { try { return JSON.parse(answer.body.toString('utf8')); } catch { return null; } };

/** What a service said when it refused, as one short line with the key taken out should it ever be in there. */
function saidBy(answer, key) {
    const j = jsonOf(answer);
    const e = j && j.error;
    let said = typeof e === 'string' ? e : (e && typeof e.message === 'string' ? e.message : '');
    said = said.replace(/\s+/g, ' ').trim();
    if (key) said = said.split(key).join('(the key)');
    return said.slice(0, 300);
}

/** One request to a voice service, over a connection of the usual kind, so a proxy SillyTavern is set to use for its own requests is used here too. */
function askOutside({ host, path: where, headers, body, signal }, { timeoutMs, maxBytes }) {
    return new Promise((resolve, reject) => {
        const text = JSON.stringify(body);
        // Given up here (too long, too much, or the page went away): the request is ended plainly. Ended with an error
        // of its own, or by handing Node the signal, Node can raise that error where nothing hears it once the answer
        // is all in, and an error nobody hears stops SillyTavern.
        let over = false;
        const giveUp = (why) => { if (over) return; over = true; reject(new Error(why)); out.destroy(); };
        const onAbort = () => giveUp('aborted');
        const settled = () => { over = true; if (signal) signal.removeEventListener('abort', onAbort); };
        const out = https.request({
            host, port: 443, path: where, method: 'POST', timeout: timeoutMs,
            headers: { ...headers, 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) },
        }, (up) => {
            const chunks = [];
            let size = 0;
            up.on('data', (chunk) => {
                if (over) return;
                size += chunk.length;
                if (size > maxBytes) { giveUp('too-big'); return; }
                chunks.push(chunk);
            });
            up.on('end', () => { if (over) return; settled(); resolve({ status: up.statusCode || 502, type: String(up.headers['content-type'] || ''), body: Buffer.concat(chunks) }); });
            up.on('error', (err) => { settled(); reject(err); });
        });
        out.on('timeout', () => giveUp('timeout'));
        out.on('error', (err) => { settled(); reject(err); });
        if (signal) {
            if (signal.aborted) { giveUp('aborted'); return; }
            signal.addEventListener('abort', onAbort, { once: true });
        }
        out.end(text);
    });
}

/** A refusal as the page is told of it: why, in a word the page knows, and what the service said. */
function refusal(answer, key, { custom = false } = {}) {
    const said = saidBy(answer, key);
    if (answer.status === 401 || answer.status === 403 || /api[ _-]?key|unauthori[sz]ed|no auth|credentials/i.test(said)) return { error: 'bad-key', status: answer.status, said };
    if (custom && (answer.status === 404 || (/voice/i.test(said) && /not found|does not exist|doesn't exist|unknown|no such|invalid|not available/i.test(said)))) return { error: 'no-voice', status: answer.status, said };
    if (answer.status === 429 || /quota|rate limit|credits/i.test(said)) return { error: 'spent', status: answer.status, said };
    return { error: 'refused', status: answer.status, said };
}

/**
 * A voice designed or cloned with Google, asked of Google itself with the
 * voice's own id. Asked the way such voices have been played so far
 * (`generateContent`); where Google no longer takes that, the way its
 * guide now gives first (`interactions`). Answers { sound } or { problem }.
 */
async function googleSpeak(key, { voice, model, text, note }, ask) {
    const host = VOICE_SERVICES.custom.host;
    const headers = { 'x-goog-api-key': key };
    const first = await ask({
        host, headers, path: `/v1beta/models/${model}:generateContent`,
        body: {
            contents: [{ role: 'user', parts: [{ text, ...(note ? { speech_metadata: { style: note } } : {}) }] }],
            generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice } } },
        },
    });
    if (first.status >= 200 && first.status < 300) {
        const sound = soundIn(jsonOf(first));
        return sound ? { sound } : { problem: { error: 'empty', status: first.status, said: '' } };
    }
    const problem = refusal(first, key, { custom: true });
    const moved = first.status === 404 || (first.status === 400 && /unknown name|not supported|unsupported|deprecated|no longer/i.test(problem.said));
    if (!moved || problem.error === 'bad-key') return { problem };
    const second = await ask({
        host, headers, path: '/v1beta/interactions',
        body: {
            model,
            input: [{ type: 'user_input', content: [{ type: 'text', text, ...(note ? { annotations: [{ type: 'speech_metadata', style: note }] } : {}) }] }],
            response_format: { type: 'audio' },
            generation_config: { speech_config: [{ voice }] },
        },
    });
    if (second.status >= 200 && second.status < 300) {
        const sound = soundIn(jsonOf(second));
        if (sound) return { sound };
    }
    return { problem };    // the first refusal is the one that says why
}

/**
 * One of Google's standard voices through OpenRouter's speech route, as a
 * WAV. Asked again when OpenRouter refuses the shape of the request and
 * not the request itself: without the note on how to speak, or for raw
 * sound in place of a WAV. Never more than three times, and a refused
 * request costs nothing.
 */
async function openRouterSpeak(key, { voice, model, text, note }, ask) {
    const host = VOICE_SERVICES.openrouter.host;
    const headers = { authorization: `Bearer ${key}` };
    let format = 'wav';
    let noted = Boolean(note);
    let problem = null;
    for (let tries = 0; tries < 3; tries++) {
        const answer = await ask({
            host, headers, path: '/api/v1/audio/speech',
            body: { model: `google/${model}`, input: text, voice, response_format: format, ...(noted ? { instructions: note } : {}) },
        });
        if (answer.status >= 200 && answer.status < 300) {
            const sound = soundFrom(answer.body, answer.type);
            return sound ? { sound } : { problem: { error: 'empty', status: answer.status, said: '' } };
        }
        problem = refusal(answer, key);
        if (answer.status !== 400 || problem.error !== 'refused') break;
        if (format === 'wav' && /response_format|wav|pcm/i.test(problem.said)) { format = 'pcm'; continue; }
        if (noted) { noted = false; continue; }
        break;
    }
    return { problem };
}

/**
 * @param {import('express').Router} router  SillyTavern mounts it at /api/plugins/dooms-world-engine
 * @param {object} [options]  limits, for tests
 */
export async function init(router, options = {}) {
    const limits = { ...DEFAULTS, ...options };
    const log = options.log || console;
    /** @type {Map<string, object>} every kept reply by id */
    const replies = new Map();

    /** A page that picked a reply up has it until it has been gone a while: it may have gone for good before it had it all. */
    const isTaken = (r) => r.taken > 0 && (r.watchers.size > 0 || Date.now() - Math.max(r.taken, r.left) < limits.takenMs);
    const view = (r) => ({
        id: r.id, target: r.target, state: r.state, status: r.status, size: r.size, error: r.error,
        taken: isTaken(r), attached: r.watchers.size, tag: r.tag, started: r.started, ended: r.ended,
    });
    const find = (req) => {
        const r = replies.get(String(req.params.id || ''));
        return r && r.owner === ownerOf(req) ? r : null;
    };
    const tell = (r) => { for (const fn of [...r.watchers]) fn(); for (const fn of r.waiting.splice(0)) fn(); };

    function end(r, state, error = '') {
        if (r.state !== 'running') return;
        r.state = state;
        r.error = error;
        r.ended = Date.now();
        const req = r.request;
        r.request = null;
        if (req && state !== 'done') req.destroy();
        tell(r);
    }

    function drop(r) {
        end(r, 'stopped', 'dropped');
        replies.delete(r.id);
    }

    /** What is needed of the page's request to ask SillyTavern again in its name; read before the request is answered. */
    function originOf(req) {
        const headers = {};
        for (const name of FORWARDED) if (req.headers[name]) headers[name] = req.headers[name];
        return {
            secure: Boolean(req.socket.encrypted),
            port: options.port || req.socket.localPort,
            local: plainAddress(req.socket.localAddress),
            base: String(req.baseUrl || `/api/plugins/${info.id}`),
            headers,
        };
    }

    const request = (origin, host, extra, onResponse) => (origin.secure ? https : http).request({
        host, port: origin.port,
        agent: false,                                              // a connection of its own: never pooled, never sent through a proxy
        ...(origin.secure ? { rejectUnauthorized: false } : {}),    // SillyTavern's own certificate, reached on this machine
        ...extra,
    }, onResponse);

    /**
     * The address that reaches this same SillyTavern from the inside. Found by
     * asking for this plugin's own /status there, in the page's name: first at
     * the address the page's request arrived on, then on the machine's own.
     * Only an address that answers as this plugin is used, so a reply is never
     * started where SillyTavern's whitelist or sign-in would turn it away.
     */
    const routes = new Map();
    function routeFor(origin) {
        const key = `${origin.secure ? 'https' : 'http'}|${origin.port}|${origin.local}`;
        const known = routes.get(key);
        if (known && (known.finding || known.host || Date.now() - known.at < limits.routeRetryMs)) return known.finding || Promise.resolve(known.host);
        const knock = (host) => new Promise((resolve) => {
            const out = request(origin, host, { path: `${origin.base}/status?inside=1`, method: 'GET', headers: origin.headers, timeout: 5000 }, (up) => {
                up.resume();
                resolve(up.statusCode === 200 && up.headers['x-dwe'] !== undefined);
            });
            out.on('timeout', () => out.destroy());
            out.on('error', () => resolve(false));
            out.end();
        });
        const finding = (async () => {
            let found = '';
            for (const host of new Set([origin.local, '127.0.0.1', '::1'].filter(Boolean))) {
                if (await knock(host)) { found = host; break; }
            }
            if (!found) log.warn(`[Dooms World Engine] could not reach SillyTavern from the inside on port ${origin.port}; replies go the usual way meanwhile`);
            routes.set(key, { host: found, at: Date.now(), finding: null });
            return found;
        })();
        routes.set(key, { host: '', at: 0, finding });
        return finding;
    }

    /** Asks SillyTavern itself, from the inside, over a connection that stays open whatever the page does. */
    async function ask(r, origin, body) {
        const host = await routeFor(origin);
        if (r.state !== 'running') return;
        if (!host) { end(r, 'failed', 'no-route'); return; }
        let answered = false;
        const out = request(origin, host, {
            path: TARGETS[r.target], method: 'POST',
            headers: { ...origin.headers, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
        }, (up) => {
            answered = true;
            r.status = up.statusCode || 502;
            r.statusText = up.statusMessage || '';
            r.type = String(up.headers['content-type'] || '');
            tell(r);
            up.on('data', (chunk) => {
                if (r.state !== 'running') return;
                r.chunks.push(chunk);
                r.size += chunk.length;
                if (r.size > limits.maxBytes) { end(r, 'failed', 'too-big'); return; }
                tell(r);
            });
            up.on('end', () => end(r, 'done'));
            up.on('error', (err) => end(r, 'failed', `cut: ${err.code || err.message}`));
            up.on('close', () => end(r, 'failed', 'cut'));
        });
        out.on('error', (err) => {
            if (r.state !== 'running' || r.request !== out) return;
            // Only a connection that was never made means SillyTavern never heard the request. Anything later, it may have.
            const neverMade = !answered && ['ECONNREFUSED', 'EADDRNOTAVAIL', 'EHOSTUNREACH', 'ENETUNREACH', 'EINVAL'].includes(err.code);
            if (neverMade) routes.clear();
            end(r, 'failed', neverMade ? 'no-route' : `cut: ${err.code || err.message}`);
        });
        r.request = out;
        out.end(body);
    }

    router.get('/status', async (req, res) => {
        const here = { ok: true, name: info.name, protocol: PROTOCOL, voices: VOICES, pictures: PICTURES };
        // Asked from the inside, while finding the way in: only that it is here.
        if (req.query && req.query.inside !== undefined) { send(res, 200, here); return; }
        let inside = false;
        try { inside = Boolean(await routeFor(originOf(req))); } catch { inside = false; }
        send(res, 200, { ...here, inside });
    });

    router.post('/replies', (req, res) => {
        const owner = ownerOf(req);
        const target = String(req.query.to || '');
        const id = String(req.query.id || '');
        if (!Object.hasOwn(TARGETS, target)) { send(res, 400, { error: 'unknown-target' }); return; }
        if (!ID.test(id)) { send(res, 400, { error: 'bad-id' }); return; }
        if (!req.body || typeof req.body !== 'object') { send(res, 400, { error: 'no-body' }); return; }
        const existing = replies.get(id);
        if (existing) {
            // The same start, sent again because its answer was lost on the way back.
            if (existing.owner === owner) send(res, 200, { id, again: true }); else send(res, 409, { error: 'id-in-use' });
            return;
        }
        const tag = readTag(req.headers['x-dwe-tag']);
        const mine = [...replies.values()].filter(r => r.owner === owner);
        // One kept reply per chat: a new one means the older ones are no longer wanted.
        if (tag.chat) for (const r of mine) if (r.tag.chat === tag.chat) drop(r);
        const left = mine.filter(r => replies.has(r.id));
        for (const r of left.filter(r => r.state !== 'running').sort((a, b) => a.ended - b.ended).slice(0, Math.max(0, left.length - limits.maxPerUser + 1))) drop(r);
        if ([...replies.values()].filter(r => r.owner === owner).length >= limits.maxPerUser) { send(res, 429, { error: 'too-many' }); return; }

        const r = {
            id, owner, target, tag, state: 'running', status: 0, statusText: '', type: '', error: '',
            chunks: [], size: 0, taken: 0, left: 0, started: Date.now(), ended: 0,
            watchers: new Set(), waiting: [], request: null,
        };
        replies.set(id, r);
        let body = '';
        try { body = JSON.stringify(req.body); } catch { replies.delete(id); send(res, 400, { error: 'bad-body' }); return; }
        const origin = originOf(req);
        send(res, 200, { id });
        ask(r, origin, body);
    });

    router.get('/replies', (req, res) => {
        const owner = ownerOf(req);
        send(res, 200, { replies: [...replies.values()].filter(r => r.owner === owner).map(view) });
    });

    router.get('/replies/:id', (req, res) => {
        const r = find(req);
        if (r) send(res, 200, view(r)); else send(res, 404, { error: 'gone' });
    });

    router.get('/replies/:id/stream', async (req, res) => {
        const r = find(req);
        if (!r) { send(res, 404, { error: 'gone' }); return; }
        let at = Math.max(0, Number.parseInt(String(req.query.from || '0'), 10) || 0);
        let open = true;
        res.on('close', () => { open = false; r.watchers.delete(push); r.left = Date.now(); for (const fn of r.waiting.splice(0)) fn(); });

        // SillyTavern's answer has a status of its own; wait for it before answering.
        while (open && r.state === 'running' && !r.status) await new Promise(resolve => r.waiting.push(resolve));
        if (!open) return;
        if (!r.status) { send(res, 502, { error: r.error || 'failed', state: r.state }); return; }
        if (at > r.size) { send(res, 409, { error: 'ahead', size: r.size }); return; }

        // No Content-Type, as SillyTavern's own streams have none: nothing on the way compresses or holds back the bytes.
        res.writeHead(200, {
            ...MARK,
            'Cache-Control': 'no-store, no-transform',
            'X-Accel-Buffering': 'no',
            'X-Dwe-Status': String(r.status),
            'X-Dwe-Status-Text': encodeURIComponent(r.statusText),
            'X-Dwe-Type': encodeURIComponent(r.type),
        });
        if (typeof res.flushHeaders === 'function') res.flushHeaders();

        let index = 0;      // which chunk `at` falls in
        let before = 0;     // bytes in the chunks before it
        function push() {
            if (!open) return;
            while (index < r.chunks.length) {
                const chunk = r.chunks[index];
                if (at >= before + chunk.length) { before += chunk.length; index += 1; continue; }
                res.write(at > before ? chunk.subarray(at - before) : chunk);
                at = before + chunk.length;
            }
            if (r.state !== 'running') { open = false; r.watchers.delete(push); res.end(); }
        }
        r.watchers.add(push);
        push();
    });

    router.post('/replies/:id/stop', (req, res) => {
        const r = find(req);
        if (!r) { send(res, 404, { error: 'gone' }); return; }
        end(r, 'stopped', 'stopped');
        send(res, 200, view(r));
    });

    router.post('/replies/:id/taken', (req, res) => {
        const r = find(req);
        if (!r) { send(res, 404, { error: 'gone' }); return; }
        r.taken = Date.now();
        send(res, 200, view(r));
    });

    router.delete('/replies/:id', (req, res) => {
        const r = find(req);
        if (r) drop(r);
        send(res, 200, { ok: true });
    });

    // ─── Voices ────────────────────────────────────────────────────────────

    const outside = options.outside || ((request) => askOutside(request, { timeoutMs: limits.voiceTimeoutMs, maxBytes: limits.voiceMaxBytes }));
    const speaking = new Map();    // how many lines each user has being read now

    router.post('/voice/speak', async (req, res) => {
        const b = req.body && typeof req.body === 'object' ? req.body : null;
        if (!b) { send(res, 400, { error: 'no-body' }); return; }
        const service = typeof b.service === 'string' ? b.service : '';
        if (!Object.hasOwn(VOICE_SERVICES, service)) { send(res, 400, { error: 'unknown-service' }); return; }
        const text = typeof b.text === 'string' ? b.text.trim() : '';
        const voice = typeof b.voice === 'string' ? b.voice.trim() : '';
        const model = typeof b.model === 'string' ? b.model.trim() : '';
        const note = typeof b.note === 'string' ? b.note.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
        if (!text || text.length > limits.voiceMaxText) { send(res, 400, { error: 'bad-text' }); return; }
        if (!(service === 'custom' ? CUSTOM_VOICE : STOCK_VOICE).test(voice)) { send(res, 400, { error: 'bad-voice' }); return; }
        if (!VOICE_MODEL.test(model)) { send(res, 400, { error: 'bad-model' }); return; }

        const owner = ownerOf(req);
        if ((speaking.get(owner) || 0) >= limits.voiceAtOnce) { send(res, 429, { error: 'busy' }); return; }
        speaking.set(owner, (speaking.get(owner) || 0) + 1);
        const gone = new AbortController();    // the page went away: the line is no longer wanted
        res.on('close', () => { if (!res.writableEnded) gone.abort(); });
        try {
            const key = await keyFor(req, VOICE_SERVICES[service].slot);
            if (!key) { send(res, 400, { error: 'no-key' }); return; }
            const ask = (request) => outside({ ...request, signal: gone.signal });
            const { sound, problem } = await (service === 'custom' ? googleSpeak : openRouterSpeak)(key, { voice, model, text, note }, ask);
            if (gone.signal.aborted) return;
            // 424, not 502: a tunnel may put a page of its own in place of a 502, and the reason would be lost.
            if (!sound) { send(res, 424, problem || { error: 'refused', status: 0, said: '' }); return; }
            res.writeHead(200, { ...MARK, 'Content-Type': sound.type, 'Cache-Control': 'no-store', 'Content-Length': sound.bytes.length });
            res.end(sound.bytes);
        } catch (err) {
            if (gone.signal.aborted || res.headersSent) return;
            const why = String((err && (err.code || err.message)) || 'failed');
            log.warn(`[Dooms World Engine] a voice service was not reached (${service}): ${why}`);
            send(res, 424, { error: why === 'timeout' ? 'timeout' : why === 'too-big' ? 'too-big' : 'unreached', status: 0, said: '' });
        } finally {
            const left = (speaking.get(owner) || 1) - 1;
            if (left > 0) speaking.set(owner, left); else speaking.delete(owner);
        }
    });

    const sweep = setInterval(() => {
        const now = Date.now();
        for (const r of [...replies.values()]) {
            if (r.state === 'running') { if (now - r.started > limits.maxRunMs) end(r, 'failed', 'too-long'); continue; }
            if (r.watchers.size) continue;
            if (now - r.ended > (r.state !== 'done' ? limits.endedKeepMs : r.target === 'comfy' ? limits.pictureKeepMs : limits.keepMs)) replies.delete(r.id);
        }
    }, limits.sweepMs);
    if (typeof sweep.unref === 'function') sweep.unref();

    cleanup = () => {
        clearInterval(sweep);
        for (const r of [...replies.values()]) drop(r);
    };
    log.log(`[Dooms World Engine] server plugin ready: replies and pictures keep going when the page goes away (protocol ${PROTOCOL}, pictures ${PICTURES}), and voices can be asked for (${VOICES})`);
}

export async function exit() {
    cleanup();
}

export default { info, init, exit };
