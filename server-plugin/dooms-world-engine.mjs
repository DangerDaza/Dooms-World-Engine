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
 */

import http from 'node:http';
import https from 'node:https';

export const info = {
    id: 'dooms-world-engine',
    name: 'Dooms World Engine',
    description: 'Keeps replies going when the page that asked for them goes away, such as a locked phone.',
};

/** Raised when the page and the plugin must change together. */
export const PROTOCOL = 1;

/** The only places a reply may be asked for: SillyTavern's own generation routes. */
export const TARGETS = Object.freeze({
    'chat-completions': '/api/backends/chat-completions/generate',
    'text-completions': '/api/backends/text-completions/generate',
    'kobold': '/api/backends/kobold/generate',
    'novelai': '/api/novelai/generate',
});

const DEFAULTS = Object.freeze({
    keepMs: 12 * 60 * 60 * 1000,   // a finished reply waits this long to be collected (it is only text)
    endedKeepMs: 10 * 60 * 1000,   // one that failed or was stopped waits this long
    takenMs: 60 * 1000,            // a reply a page picked up is that page's until it has been gone this long
    maxRunMs: 60 * 60 * 1000,      // a reply still running after this is stopped
    maxBytes: 32 * 1024 * 1024,    // per reply
    maxPerUser: 12,
    sweepMs: 30 * 1000,
    routeRetryMs: 60 * 1000,       // how long "can't reach SillyTavern from the inside" is believed before trying again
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
        const here = { ok: true, name: info.name, protocol: PROTOCOL };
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

    const sweep = setInterval(() => {
        const now = Date.now();
        for (const r of [...replies.values()]) {
            if (r.state === 'running') { if (now - r.started > limits.maxRunMs) end(r, 'failed', 'too-long'); continue; }
            if (r.watchers.size) continue;
            if (now - r.ended > (r.state === 'done' ? limits.keepMs : limits.endedKeepMs)) replies.delete(r.id);
        }
    }, limits.sweepMs);
    if (typeof sweep.unref === 'function') sweep.unref();

    cleanup = () => {
        clearInterval(sweep);
        for (const r of [...replies.values()]) drop(r);
    };
    log.log(`[Dooms World Engine] server plugin ready: replies keep going when the page goes away (protocol ${PROTOCOL})`);
}

export async function exit() {
    cleanup();
}

export default { info, init, exit };
