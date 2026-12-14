/**
 * A stand-in for a model, for tests against a real SillyTavern: an
 * OpenAI-compatible endpoint that answers with what the test tells it to,
 * a few characters at a time, and keeps every request it was sent.
 */
import http from 'node:http';

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * @param {object} [opt]
 * @param {number} [opt.delayMs]  the wait between pieces of a streamed reply
 * @param {number} [opt.chunk]    characters in each piece
 */
export async function makeMockModel({ delayMs = 10, chunk = 4 } = {}) {
    const state = {
        replies: [],            // what to answer next, first in first out
        fallback: 'Nothing stirs.',
        requests: [],           // every chat request's body
        // A memory pass (src/memoryPass.js) asks the model too, a moment after a reply. It is answered and kept apart,
        // so a test that scripts the narrator's replies and counts its requests is never crossed by one.
        memoryReplies: [],      // what to answer the next memory pass
        memoryFallback: '{}',   // nothing to note
        memoryRequests: [],
        // So does a scene picture (src/scenePics.js), which first asks the model to describe the scene. Kept apart the same way.
        sceneReplies: [],       // what to answer the next request for a scene's description
        sceneFallback: 'A lamp-lit loading dock at night in heavy rain, two people standing under its roof.',
        sceneRequests: [],
        delayMs,
        chunk,
        open: 0,                // replies being streamed right now
    };
    const body = (req) => new Promise((resolve) => { let s = ''; req.on('data', d => { s += d; }); req.on('end', () => resolve(s)); });
    const json = (res, value) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); };

    const server = http.createServer(async (req, res) => {
        if (req.method === 'GET' && req.url.endsWith('/models')) { json(res, { object: 'list', data: [{ id: 'mock', object: 'model' }] }); return; }
        if (req.method === 'POST' && req.url.endsWith('/chat/completions')) {
            const asked = JSON.parse(await body(req) || '{}');
            const begins = (words) => (asked.messages || []).some(m => typeof m.content === 'string' && m.content.startsWith(words));
            const memory = begins('You keep the records of an ongoing roleplay story');
            const scene = !memory && begins('You write the description an image generator draws one picture from');
            if (memory) state.memoryRequests.push(asked); else if (scene) state.sceneRequests.push(asked); else state.requests.push(asked);
            const text = memory
                ? (state.memoryReplies.length ? state.memoryReplies.shift() : state.memoryFallback)
                : scene
                    ? (state.sceneReplies.length ? state.sceneReplies.shift() : state.sceneFallback)
                    : (state.replies.length ? state.replies.shift() : state.fallback);
            if (!asked.stream) { json(res, { choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }); return; }
            res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
            let closed = false;
            res.on('close', () => { closed = true; });
            state.open++;
            for (let i = 0; i < text.length && !closed; i += state.chunk) {
                res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text.slice(i, i + state.chunk) } }] })}\n\n`);
                await sleep(state.delayMs);
            }
            state.open--;
            if (!closed) { res.write('data: [DONE]\n\n'); res.end(); }
            return;
        }
        res.writeHead(404);
        res.end();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return {
        state,
        url: `http://127.0.0.1:${server.address().port}/v1`,
        /** The text of every message in a request, for looking up what the narrator was told. */
        textOf: (request) => (request.messages || []).map(m => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n\n'),
        close: () => new Promise(resolve => { server.closeAllConnections?.(); server.close(resolve); }),
    };
}
