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

/**
 * Not a reply, but kept going the same way: a ComfyUI picture asked for
 * through SillyTavern's own route (by its Image Generation extension, or by
 * Dooms World Engine's own ComfyUI source). Such a picture takes longer
 * than a tunnel waits for an answer (Cloudflare gives up after 100 seconds),
 * and SillyTavern tells ComfyUI to stop the moment the page's connection
 * closes. Through the plugin, no request of the page's waits on it.
 */
export const PICTURES = Object.freeze({
    '/api/sd/comfy/generate': 'comfy',
});

/** The plugin's picture route this page needs (its /status answers `pictures`). */
export const PICTURE_ROUTE = 1;

/**
 * Which kind of reply a request asks for, or '' when it isn't one to keep.
 * With `pictures`, a picture to keep going counts too.
 */
export function targetOf(input, init, origin = '', { pictures = false } = {}) {
    if (!init || String(init.method || 'GET').toUpperCase() !== 'POST' || typeof init.body !== 'string') return '';
    let path = typeof input === 'string' ? input : (input && typeof input.href === 'string' ? input.href : '');
    if (origin && path.startsWith(`${origin}/`)) path = path.slice(origin.length);
    const query = path.indexOf('?');
    if (query >= 0) path = path.slice(0, query);
    if (Object.prototype.hasOwnProperty.call(KEPT, path)) return KEPT[path];
    return pictures && Object.prototype.hasOwnProperty.call(PICTURES, path) ? PICTURES[path] : '';
}

const isPicture = (target) => Object.values(PICTURES).includes(target);

/** What `fetch` itself throws when its signal fires. */
const abortReason = (signal) => (signal.reason !== undefined ? signal.reason : new DOMException('The operation was aborted.', 'AbortError'));

/** The plugin has no more of this reply to give. */
class Lost extends Error {
    constructor(reason, detail = '') { super(`reply lost: ${reason}`); this.reason = reason; this.detail = detail; }
}

function defaultId() {
    const bytes = new Uint8Array(15);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
}

const decode = (text) => { try { return decodeURIComponent(text || ''); } catch { return ''; } };

/**
 * Whether an answer is the plugin's own. Every answer of the plugin's carries
 * this header. One without it came from something on the way (a tunnel's or a
 * proxy's error page, a sign-in page) and says nothing about the reply.
 */
const ours = (res) => Boolean(res && res.headers && res.headers.get('X-Dwe') !== null);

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
    patienceMs = 5 * 60 * 1000, startPatienceMs = 60 * 1000, probeMs = 1500, armMs = 20 * 1000, base = PLUGIN_BASE,
}) {
    let plugin = null;      // Promise of 'ready' | 'missing' | 'old' | 'unknown' | 'broken'
    let known = 'unknown';
    let grumbled = false;   // the person has been told the plugin can't be used
    let pictures = false;   // the plugin keeps pictures going too
    let armed = null;       // a waiting reply the next request should pick up: { id, target, chat, until }
    const active = new Map();   // replies being followed by this page, by id

    async function look() {
        try {
            const res = await fetchFn(`${base}/status`, { headers: headers(), cache: 'no-store' });
            if (!ours(res)) return res.status === 404 ? 'missing' : 'unknown';
            if (!res.ok) return 'unknown';
            const body = await res.json();
            if (!body || body.protocol !== PROTOCOL) return 'old';
            pictures = Number(body.pictures) >= PICTURE_ROUTE;
            // Installed, but it can't reach SillyTavern from the inside, so it can't ask for replies.
            return body.inside === false ? 'broken' : 'ready';
        } catch { return 'unknown'; }
    }

    /** The plugin is there but can't be used. Said once, until it works again. */
    function grumble(reason) {
        known = 'broken';
        plugin = null;
        if (grumbled) return;
        grumbled = true;
        log.warn('[Dooms World Engine] the server plugin could not reach SillyTavern from the inside; replies go the usual way meanwhile');
        if (notify.broken) notify.broken(reason);
    }

    /**
     * Whether the server plugin is there and can be used. Asked once. Asked
     * again after an answer that settled nothing, and each time while it can't
     * be used, so it is taken up again as soon as it can.
     */
    function check(again = false) {
        if (again) plugin = null;
        if (!plugin) {
            const mine = look().then((state) => {
                known = state;
                if (state === 'unknown' && plugin === mine) plugin = null;
                if (state === 'broken') grumble('no-route'); else if (state === 'ready') grumbled = false;
                return state;
            });
            plugin = mine;
        }
        return plugin;
    }

    const quietly = (path, method) => fetchFn(`${base}${path}`, { method, headers: headers(), keepalive: true }).catch(() => {});

    /** Tells the plugin the page has all of a reply. Tried a few times: one left behind could be offered again later. */
    async function forget(id) {
        for (let i = 0; i < 4; i += 1) {
            try {
                const res = await fetchFn(`${base}/replies/${id}`, { method: 'DELETE', headers: headers(), keepalive: true });
                if (ours(res) || res.status === 404) return;
            } catch { /* try again */ }
            await wait(1000 * 2 ** i);
        }
    }

    /**
     * Starts a reply on the plugin. True when the plugin has it, false when it
     * certainly doesn't (so asking SillyTavern the usual way asks the model
     * once). Throws, as a lost connection does, when that can't be found out:
     * better an error the person sees than the model asked twice.
     */
    async function start(id, target, init, note) {
        const own = Object.fromEntries(new Headers(init.headers || {}).entries());
        if (note) own['x-dwe-tag'] = encodeURIComponent(JSON.stringify(note));
        const signal = init.signal || null;
        const stopped = () => { quietly(`/replies/${id}/stop`, 'POST'); return abortReason(signal); };
        let waited = 0;
        for (let tries = 0; ; tries += 1) {
            let res = null;
            try {
                res = await fetchFn(`${base}/replies?to=${target}&id=${id}`, { method: 'POST', headers: own, body: init.body, signal });
            } catch { res = null; }
            if (signal && signal.aborted) throw stopped();
            if (ours(res)) return res.ok;
            if (res && [401, 403, 404].includes(res.status)) {
                // Turned away before the plugin saw it: by SillyTavern itself, or the plugin is not there after all.
                if (res.status === 404) { known = 'missing'; plugin = Promise.resolve('missing'); }
                return false;
            }
            // No answer, or one from something on the way: the request may still have arrived (the phone locked
            // as it left). Sent again it starts nothing new, because the plugin knows the reply by its id.
            if (waited >= startPatienceMs) throw new TypeError('Failed to fetch');
            const ms = Math.min(300 * 2 ** Math.min(tries, 4), 4000);
            waited += ms;
            await wait(ms);
            if (signal && signal.aborted) throw stopped();
        }
    }

    /**
     * Follows one reply on the plugin, from its first byte to its last, through any number of lost connections.
     * `lost(reason, detail)` is told when the reply is lost after SillyTavern was handed its answer.
     */
    function follow(id, signal, lost = null) {
        let received = 0;           // bytes handed to SillyTavern so far
        let reader = null;          // the connection being read
        let cut = () => {};         // drops the request in flight
        let wake = null;            // ends a wait early
        let waited = 0;             // time spent waiting for the server since it last answered
        let over = false;

        const sleep = (ms) => new Promise((resolve) => { wake = resolve; wait(ms).then(resolve); });

        /**
         * Asks the plugin about this reply until the plugin itself answers.
         * Only the plugin's own word ends the asking; no answer, or an error
         * page from something on the way, is waited out. With `whole`, the
         * answer is read here too, so one cut short is asked for again.
         */
        async function ask(path, whole = false) {
            let refused = 0;
            for (let tries = 0; ; tries += 1) {
                if (signal && signal.aborted) throw abortReason(signal);
                const control = new AbortController();
                cut = () => control.abort();
                let res = null;
                let body = null;
                try {
                    res = await fetchFn(`${base}/replies/${id}${path}`, { headers: headers(), cache: 'no-store', signal: control.signal });
                    if (ours(res) && (whole || !res.ok)) body = await res.json();
                } catch { res = null; }
                if (signal && signal.aborted) throw abortReason(signal);
                if (over) throw new Lost('closed');
                if (ours(res)) {
                    if (res.ok && (!whole || body)) { waited = 0; return whole ? body : res; }
                    if (res.status === 502) throw new Lost(String((body && body.error) || 'failed'));
                    if (!res.ok) throw new Lost('gone');
                } else if (res && res.status === 404) {
                    throw new Lost('gone');     // the plugin itself is no longer there
                } else if (res && [401, 403].includes(res.status)) {
                    refused += 1;               // signed out, most likely; a few tries in case it was something on the way
                    if (refused >= 3) throw new Lost('gone');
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
                    const info = await ask('', true);
                    if (info.state !== 'running' && info.size <= received) {
                        if (info.state !== 'done') throw new Lost(info.state, typeof info.error === 'string' ? info.error : '');
                        close();
                        controller.close();
                        forget(id);
                        return;
                    }
                    if (info.size > received && notify.back) notify.back();
                    await open(received);
                }
            } catch (err) {
                if (over) return;
                close();
                // A lost reply looks to SillyTavern exactly like a lost connection does today. Why it was lost is
                // told to whoever asked to hear, so the person can be told (src/replyAnswers.js).
                if (err instanceof Lost && lost) { try { lost(err.reason, err.detail); } catch { /* the hearer's own trouble */ } }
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

    /**
     * `fetch`, with SillyTavern's reply routes sent through the plugin.
     * `heard.lost(reason, detail)`, when given, is told why a reply that was being kept going was lost:
     * SillyTavern itself only ever sees a lost connection.
     */
    async function keptFetch(input, init, heard = null) {
        const lost = heard && typeof heard.lost === 'function' ? heard.lost : null;
        const target = targetOf(input, init, origin, { pictures: true });
        if (!target || !on()) return fetchFn(input, init);
        const signal = init.signal || null;
        if (signal && signal.aborted) return fetchFn(input, init);
        const picture = isPicture(target);
        if (picture && ((await check()) !== 'ready' || !pictures)) return fetchFn(input, init);
        const note = picture ? null : tag(target);   // asked for once: the asking uses it up; a picture belongs to no chat

        let id = '';
        // A waiting reply answers only the request it was meant for: the same kind of reply, for the same chat.
        const waiting = armed && armed.until > now() && armed.target === target && note && note.chat === armed.chat ? armed : null;
        if (waiting) {
            armed = null;
            id = waiting.id;
            await quietly(`/replies/${id}/taken`, 'POST');
            if (signal && signal.aborted) { quietly(`/replies/${id}/stop`, 'POST'); throw abortReason(signal); }
        } else {
            if ((await check()) !== 'ready') return fetchFn(input, init);
            id = newId();
            if (!(await start(id, target, init, note))) return fetchFn(input, init);
        }

        const reply = follow(id, signal, lost);
        let head = null;
        try {
            head = await reply.open(0);
        } catch (err) {
            reply.close();
            if (err instanceof Lost && err.reason === 'no-route' && !waiting) {
                // The plugin could not reach SillyTavern from the inside, so nothing was asked of the model yet.
                grumble('no-route');
                return fetchFn(input, init);
            }
            if (err instanceof Lost && lost) { try { lost(err.reason, err.detail); } catch { /* the hearer's own trouble */ } }
            throw err instanceof Lost ? new TypeError('Failed to fetch') : err;
        }
        return reply.response(head);
    }

    return {
        fetch: keptFetch,
        check,

        /** 'ready' | 'missing' | 'old' | 'unknown' | 'broken', as last found out. */
        state: () => known,

        /** Whether the plugin keeps ComfyUI pictures going too, as last found out. */
        pictures: () => known === 'ready' && pictures,

        /** Replies this page is following right now. */
        following: () => active.size,

        /** The page is visible or online again: check on every reply being followed. */
        wake() { for (const reply of active.values()) reply.kick(); },

        /** This user's kept replies, as the plugin lists them; [] when it can't be asked. */
        async waiting() {
            if (!on() || (await check()) !== 'ready') return [];
            try {
                const res = await fetchFn(`${base}/replies`, { headers: headers(), cache: 'no-store' });
                const body = res.ok && ours(res) ? await res.json() : null;
                return body && Array.isArray(body.replies) ? body.replies : [];
            } catch { return []; }
        },

        /** The next request for this kind of reply in this reply's chat picks it up instead of asking anew. */
        arm(reply) { armed = { id: reply.id, target: reply.target, chat: (reply.tag && reply.tag.chat) || '', until: now() + armMs }; },
        disarm(id) { if (armed && armed.id === id) armed = null; },
    };
}
