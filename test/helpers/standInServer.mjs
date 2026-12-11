/**
 * A stand-in for SillyTavern's server, for tests: the four reply routes,
 * behaving as SillyTavern's do (a reply is cancelled the moment the
 * connection that asked for it closes), and the server plugin mounted
 * where SillyTavern mounts it.
 */

import http from 'node:http';
import { init, info, TARGETS } from '../../server-plugin/dooms-world-engine.mjs';

/** Just enough of an Express router for the plugin: get, post, delete, and `:name` in paths. */
function makeRouter() {
    const routes = [];
    const add = (method) => (path, handler) => { routes.push({ method, parts: path.split('/').filter(Boolean), handler }); };
    return {
        get: add('GET'), post: add('POST'), delete: add('DELETE'),
        match(method, pathname) {
            const parts = pathname.split('/').filter(Boolean);
            for (const route of routes) {
                if (route.method !== method || route.parts.length !== parts.length) continue;
                const params = {};
                if (route.parts.every((p, i) => (p.startsWith(':') ? ((params[p.slice(1)] = decodeURIComponent(parts[i])), true) : p === parts[i]))) return { handler: route.handler, params };
            }
            return null;
        },
    };
}

const readBody = (req) => new Promise((resolve) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null')); } catch { resolve(undefined); } });
    req.on('error', () => resolve(undefined));
});

export const line = (word) => `data: ${JSON.stringify({ choices: [{ delta: { content: word } }] })}\n\n`;
export const DONE = 'data: [DONE]\n\n';
/** What a streamed reply of these words looks like in full. */
export const streamed = (words) => words.map(line).join('') + DONE;

/**
 * @param {object} [opt]
 * @param {boolean} [opt.plugin]   whether the server plugin is installed
 * @param {object} [opt.limits]    the plugin's limits
 */
export async function startStandIn({ plugin = true, limits = {} } = {}) {
    const router = makeRouter();
    const calls = [];           // every reply SillyTavern was asked for: { path, body, aborted, finished, viaPlugin }
    const sockets = new Set();
    const reading = new Set();  // connections a page has open to the plugin right now
    let handle = 'default-user';
    if (plugin) await init(router, { log: { log() {}, warn() {} }, ...limits });
    const prefix = `/api/plugins/${info.id}`;
    const replyPaths = new Set(Object.values(TARGETS));

    function reply(req, res, body) {
        // The page's own requests carry x-test-page; the plugin passes on only what SillyTavern needs, so its own don't.
        const call = { path: req.url, body, aborted: false, finished: false, viaPlugin: !req.headers['x-test-page'] };
        calls.push(call);
        if (req.headers['x-csrf-token'] !== 'token' || !String(req.headers.cookie || '').includes('session=1')) {
            call.finished = true;
            res.writeHead(403, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'forbidden' }));
            return;
        }
        if (body.fail) {
            call.finished = true;
            res.writeHead(body.fail, 'Nope', { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { message: 'bad key' } }));
            return;
        }
        const words = Array.isArray(body.words) ? body.words : [];
        const gap = body.gap || 0;
        let timer = null;
        // As SillyTavern does: the reply is given up the moment the asking connection closes.
        req.socket.on('close', () => { if (!call.finished) { call.aborted = true; clearTimeout(timer); } });
        if (!body.stream) {
            timer = setTimeout(() => {
                call.finished = true;
                res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { content: words.join('') } }] }));
            }, gap * words.length);
            return;
        }
        res.writeHead(200);
        res.flushHeaders();
        let i = 0;
        const next = () => {
            if (call.aborted) return;
            // `dieAfter`: SillyTavern itself goes down partway through, taking its connection with it.
            if (body.dieAfter && i >= body.dieAfter) { call.finished = true; req.socket.destroy(); return; }
            if (i < words.length) { res.write(line(words[i])); i += 1; timer = setTimeout(next, gap); return; }
            call.finished = true;
            res.end(DONE);
        };
        timer = setTimeout(next, gap);
    }

    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url, 'http://x');
        req.query = Object.fromEntries(url.searchParams.entries());
        req.user = { profile: { handle: req.headers['x-test-user'] || handle } };
        if (req.method === 'POST') req.body = await readBody(req);
        if (url.pathname.startsWith(`${prefix}/`)) {
            const found = router.match(req.method, url.pathname.slice(prefix.length));
            if (found) {
                reading.add(req.socket);
                res.on('close', () => reading.delete(req.socket));
                req.params = found.params;
                found.handler(req, res);
                return;
            }
        }
        if (req.method === 'POST' && replyPaths.has(url.pathname)) { reply(req, res, req.body || {}); return; }
        res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    });
    server.on('connection', (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    return {
        url: `http://127.0.0.1:${port}`,
        port,
        prefix,
        calls,
        setUser(next) { handle = next; },
        /** Drops every connection that is reading a kept reply or waiting on the plugin, as a locked phone does. */
        cut() {
            const n = reading.size;
            for (const socket of [...reading]) socket.destroy();
            return n;
        },
        async close() {
            for (const socket of sockets) socket.destroy();
            await new Promise(resolve => server.close(resolve));
        },
    };
}

/** What SillyTavern's page sends with every request. */
export const HEADERS = Object.freeze({ 'Content-Type': 'application/json', 'X-CSRF-Token': 'token', Cookie: 'session=1' });
