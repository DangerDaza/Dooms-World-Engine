/**
 * A stand-in for a model's API (OpenAI-compatible), for trying things in a
 * real SillyTavern: it streams a known reply slowly and records what
 * became of each request, so a test can tell "finished" from "cancelled
 * after eight words".
 */

import http from 'node:http';

export async function startModel({ words = 60, gap = 150 } = {}) {
    const WORDS = Array.from({ length: words }, (_, i) => `w${i + 1}`);
    const full = WORDS.join(' ');
    const log = [];     // { stream, finished, aborted, sent }
    const sockets = new Set();
    const chunk = (delta, extra = {}) => `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta, ...extra }] })}\n\n`;
    const server = http.createServer((req, res) => {
        if (req.url.endsWith('/models')) { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ object: 'list', data: [{ id: 'trial-model', object: 'model' }] })); return; }
        if (req.method !== 'POST' || !req.url.endsWith('/chat/completions')) { res.writeHead(404).end(); return; }
        const parts = [];
        req.on('data', c => parts.push(c));
        req.on('end', () => {
            const body = JSON.parse(Buffer.concat(parts).toString('utf8'));
            const entry = { stream: Boolean(body.stream), finished: false, aborted: false, sent: 0 };
            log.push(entry);
            let timer = null;
            res.on('close', () => { if (!entry.finished) { entry.aborted = true; clearTimeout(timer); } });
            if (!body.stream) {
                timer = setTimeout(() => {
                    entry.finished = true;
                    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id: 'x', object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: full }, finish_reason: 'stop' }] }));
                }, gap * WORDS.length);
                return;
            }
            res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
            let i = 0;
            const next = () => {
                if (entry.aborted) return;
                if (i < WORDS.length) {
                    res.write(chunk({ content: (i ? ' ' : '') + WORDS[i] }));
                    i += 1;
                    entry.sent = i;
                    timer = setTimeout(next, gap);
                    return;
                }
                res.write(chunk({}, { finish_reason: 'stop' }));
                entry.finished = true;
                res.end('data: [DONE]\n\n');
            };
            next();
        });
    });
    server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return {
        port: server.address().port,
        full,
        log,
        reset() { log.length = 0; },
        /** One line per request: 'stream:finished', 'stream:aborted after 8', 'whole:finished'. */
        saw: () => log.map(e => `${e.stream ? 'stream' : 'whole'}:${e.finished ? 'finished' : e.aborted ? `aborted after ${e.sent}` : `running at ${e.sent}`}`),
        async close() { for (const s of sockets) s.destroy(); await new Promise(resolve => server.close(resolve)); },
    };
}
