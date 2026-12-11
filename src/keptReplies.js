/**
 * Replies that keep going when the page goes away (a locked phone).
 *
 * SillyTavern cancels a reply the moment the page's connection closes.
 * When Dooms World Engine's server plugin is installed, a reply is asked
 * for through it instead: the plugin keeps the reply running on the
 * SillyTavern machine and keeps every byte. This module is the page's
 * half. It stands in for `fetch` on SillyTavern's four reply routes and
 * hands SillyTavern an ordinary Response, whose body it fills from the
 * plugin. When the connection is lost it reconnects and carries on from
 * the byte it had reached, so SillyTavern never sees the gap.
 *
 * No SillyTavern imports: `fetchFn` and the rest are passed in. Without
 * the plugin, or switched off, every request goes through untouched.
 */

export const PLUGIN_BASE = '/api/plugins/dooms-world-engine';
export const PROTOCOL = 1;

/** SillyTavern's reply routes, and the plugin's name for each. */
export const KEPT = Object.freeze({
    '/api/backends/chat-completions/generate': 'chat-completions',
    '/api/backends/text-completions/generate': 'text-completions',
    '/api/backends/kobold/generate': 'kobold',
    '/api/novelai/generate': 'novelai',
});

/** Which kind of reply a request asks for, or '' when it isn't one to keep. */
export function targetOf(input, init, origin = '') {
    if (!init || String(init.method || 'GET').toUpperCase() !== 'POST' || typeof init.body !== 'string') return '';
    let path = typeof input === 'string' ? input : (input && typeof input.href === 'string' ? input.href : '');
    if (origin && path.startsWith(`${origin}/`)) path = path.slice(origin.length);
    const query = path.indexOf('?');
    if (query >= 0) path = path.slice(0, query);
    return Object.prototype.hasOwnProperty.call(KEPT, path) ? KEPT[path] : '';
}

/** What `fetch` itself throws when its signal fires. */
const abortReason = (signal) => (signal.reason !== undefined ? signal.reason : new DOMException('The operation was aborted.', 'AbortError'));

/** The plugin has no more of this reply to give. */
class Lost extends Error {
    constructor(reason) { super(`reply lost: ${reason}`); this.reason = reason; }
}

function defaultId() {
    const bytes = new Uint8Array(15);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
}

const decode = (text) => { try { return decodeURIComponent(text || ''); } catch { return ''; } };

/**
 * @param {object} deps
 * @param {typeof fetch} deps.fetchFn        the page's real fetch
 * @param {() => object} deps.headers        SillyTavern's request headers
 * @param {() => boolean} [deps.on]          the person's switch
 * @param {(target: string) => object|null} [deps.tag]  a note kept with the reply (which chat it is for)
 * @param {string} [deps.origin]             the page's origin, so full addresses match too
 * @param {{ back?(): void, broken?(reason: string): void }} [deps.notify]
 */
export function makeKeeper({
    fetchFn, headers = () => ({}), on = () => true, tag = () => null, origin = '', notify = {},
    wait = (ms) => new Promise(resolve => setTimeout(resolve, ms)),
    newId = defaultId, now = () => Date.now(), log = console,
    patienceMs = 5 * 60 * 1000, probeMs = 1500, armMs = 20 * 1000, base = PLUGIN_BASE,
}) {
    let plugin = null;      // Promise of 'ready' | 'missing' | 'old' | 'unknown'
    let known = 'unknown';
    let broken = '';        // why the plugin can't be used, once found out
    let armed = null;       // a waiting reply the next request should pick up: { id, target, until }
    const active = new Map();   // replies being followed by this page, by id

    async function look() {
        try {
            const res = await fetchFn(`${base}/status`, { headers: headers(), cache: 'no-store' });
            if (res.status === 404) return 'missing';
            if (!res.ok) return 'unknown';
            const body = await res.json();
            return body && body.protocol === PROTOCOL ? 'ready' : 'old';
        } catch { return 'unknown'; }
    }

    /** Whether the server plugin is there. Asked once, and again after an answer that settled nothing. */
    function check(again = false) {
        if (again) { plugin = null; broken = ''; }
        if (!plugin) {
            const mine = look().then((state) => {
                known = state;
                if (state === 'unknown' && plugin === mine) plugin = null;
                return state;
            });
            plugin = mine;
        }
        return plugin;
    }

    const quietly = (path, method) => fetchFn(`${base}${path}`, { method, headers: headers(), keepalive: true }).catch(() => {});

    /** Starts a reply on the plugin. Answers whether the plugin has it. */
    async function start(id, target, init) {
        const own = Object.fromEntries(new Headers(init.headers || {}).entries());
        const note = tag(target);
        if (note) own['x-dwe-tag'] = encodeURIComponent(JSON.stringify(note));
        let res = null;
        try {
            res = await fetchFn(`${base}/replies?to=${target}&id=${id}`, { method: 'POST', headers: own, body: init.body, signal: init.signal });
        } catch { res = null; }
        if (init.signal && init.signal.aborted) { quietly(`/replies/${id}/stop`, 'POST'); throw abortReason(init.signal); }
        if (res) {
            if (res.status === 404) { known = 'missing'; plugin = Promise.resolve('missing'); }
            return res.ok;
        }
        // No answer at all: the request may still have arrived (the phone locked as it left). Ask.
        for (let i = 0; i < 8; i += 1) {
            await wait(Math.min(300 * 2 ** i, 4000));
            if (init.signal && init.signal.aborted) { quietly(`/replies/${id}/stop`, 'POST'); throw abortReason(init.signal); }
            try {
                const seen = await fetchFn(`${base}/replies/${id}`, { headers: headers(), cache: 'no-store' });
                if (seen.ok) return true;
                if (seen.status === 404) return false;
            } catch { /* still no connection */ }
        }
        return false;
    }

    /** Follows one reply on the plugin, from its first byte to its last, through any number of lost connections. */
    function follow(id, signal) {
        let received = 0;           // bytes handed to SillyTavern so far
        let reader = null;          // the connection being read
        let cut = () => {};         // drops the request in flight
        let wake = null;            // ends a wait early
        let waited = 0;             // time spent waiting for the server since it last answered
        let over = false;

        const sleep = (ms) => new Promise((resolve) => { wake = resolve; wait(ms).then(resolve); });

        async function ask(path) {
            for (let tries = 0; ; tries += 1) {
                if (signal && signal.aborted) throw abortReason(signal);
                const control = new AbortController();
                cut = () => control.abort();
                let res = null;
                try { res = await fetchFn(`${base}/replies/${id}${path}`, { headers: headers(), cache: 'no-store', signal: control.signal }); } catch { res = null; }
                if (signal && signal.aborted) throw abortReason(signal);
                if (over) throw new Lost('closed');
                if (res && res.ok) { waited = 0; return res; }
                if (res && [401, 403, 404, 409, 410].includes(res.status)) throw new Lost('gone');
                if (res && res.status === 502) {
                    const why = await res.json().catch(() => ({}));
                    throw new Lost(String((why && why.error) || 'failed'));
                }
                if (waited >= patienceMs) throw new Lost('unreachable');
                const ms = Math.min(250 * 2 ** Math.min(tries, 5), 5000);
                waited += ms;
                await sleep(ms);
            }
        }

        /** Connects to the reply's bytes from `from`. Resolves once SillyTavern's own answer has begun. */
        async function open(from) {
            reader = null;
            const res = await ask(`/stream?from=${from}`);
            reader = res.body.getReader();
            return res;
        }

        function close() {
            over = true;
            active.delete(id);
            if (signal) signal.removeEventListener('abort', onAbort);
        }

        function onAbort() {
            quietly(`/replies/${id}/stop`, 'POST');
            if (wake) wake();
            cut();
        }
        if (signal) signal.addEventListener('abort', onAbort);

        active.set(id, {
            /** The page is back: don't sit out a wait, and drop a connection that has gone quiet. */
            kick() {
                if (wake) wake();
                const seen = received;
                const was = reader;
                wait(probeMs).then(() => { if (!over && received === seen && reader === was) cut(); });
            },
        });

        async function pump(controller) {
            try {
                for (;;) {
                    let chunk = null;
                    try {
                        const part = await reader.read();
                        chunk = part.done ? null : part.value;
                    } catch { chunk = null; }
                    if (over) return;
                    if (signal && signal.aborted) throw abortReason(signal);
                    if (chunk) { received += chunk.byteLength; controller.enqueue(chunk); continue; }
                    // The connection ended. Either the reply is finished, or the connection was lost on the way.
                    const info = await (await ask('')).json();
                    if (info.state !== 'running' && info.size <= received) {
                        if (info.state !== 'done') throw new Lost(info.state);
                        close();
                        controller.close();
                        quietly(`/replies/${id}`, 'DELETE');
                        return;
                    }
                    if (info.size > received && notify.back) notify.back();
                    await open(received);
                }
            } catch (err) {
                if (over) return;
                close();
                // A lost reply looks to SillyTavern exactly like a lost connection does today.
                controller.error(err instanceof Lost ? new TypeError('network error') : err);
            }
        }

        function response(head) {
            const status = Number(head.headers.get('X-Dwe-Status')) || 502;
            const type = decode(head.headers.get('X-Dwe-Type'));
            const bodiless = [204, 205, 304].includes(status);
            const body = new ReadableStream({
                start(controller) { pump(controller); },
                cancel() {
                    if (over) return;
                    close();
                    cut();
                    quietly(`/replies/${id}/stop`, 'POST');
                },
            });
            const init = { status: status >= 200 && status <= 599 ? status : 502, headers: type ? { 'Content-Type': type } : {} };
            try {
                return new Response(bodiless ? null : body, { ...init, statusText: decode(head.headers.get('X-Dwe-Status-Text')) });
            } catch {
                return new Response(bodiless ? null : body, init);
            }
        }

        return { open, close, response };
    }

    /** `fetch`, with SillyTavern's reply routes sent through the plugin. */
    async function keptFetch(input, init) {
        const target = targetOf(input, init, origin);
        if (!target || broken || !on()) return fetchFn(input, init);
        const signal = init.signal || null;
        if (signal && signal.aborted) return fetchFn(input, init);

        let id = '';
        const waiting = armed && armed.target === target && armed.until > now() ? armed : null;
        if (waiting) {
            armed = null;
            id = waiting.id;
            await quietly(`/replies/${id}/taken`, 'POST');
        } else {
            if ((await check()) !== 'ready') return fetchFn(input, init);
            id = newId();
            if (!(await start(id, target, init))) return fetchFn(input, init);
        }

        const reply = follow(id, signal);
        let head = null;
        try {
            head = await reply.open(0);
        } catch (err) {
            reply.close();
            if (err instanceof Lost && err.reason === 'no-route' && !waiting) {
                // The plugin could not reach SillyTavern from the inside, so nothing was asked of the model yet.
                broken = 'no-route';
                log.warn('[Dooms World Engine] the server plugin could not reach SillyTavern; replies go the usual way until the page is reloaded');
                if (notify.broken) notify.broken(broken);
                return fetchFn(input, init);
            }
            throw err instanceof Lost ? new TypeError('Failed to fetch') : err;
        }
        return reply.response(head);
    }

    return {
        fetch: keptFetch,
        check,

        /** 'ready' | 'missing' | 'old' | 'unknown' | 'broken', as last found out. */
        state: () => (broken ? 'broken' : known),

        /** Replies this page is following right now. */
        following: () => active.size,

        /** The page is visible or online again: check on every reply being followed. */
        wake() { for (const reply of active.values()) reply.kick(); },

        /** This user's kept replies, as the plugin lists them; [] when it can't be asked. */
        async waiting() {
            if (broken || !on() || (await check()) !== 'ready') return [];
            try {
                const res = await fetchFn(`${base}/replies`, { headers: headers(), cache: 'no-store' });
                const body = res.ok ? await res.json() : null;
                return body && Array.isArray(body.replies) ? body.replies : [];
            } catch { return []; }
        },

        /** The next request for this kind of reply picks this waiting one up instead of asking anew. */
        arm(reply) { armed = { id: reply.id, target: reply.target, until: now() + armMs }; },
        disarm(id) { if (armed && armed.id === id) armed = null; },
    };
}
