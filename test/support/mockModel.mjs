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
        // And a portrait drawn by itself for a character whose Appearance box is empty (src/autoPortraitsRun.js), which
        // first asks the model to write it, as "Write it for me" does (src/imageWriter.js). Kept apart the same way.
        lookReplies: [],
        lookFallback: 'a person of middle years in plain travelling clothes',
        lookRequests: [],
        // What goes wrong with the narrator's next reply, first in first out, in place of an answer:
        //   { status, body }            the request is refused: that status, with that body (an object is sent as JSON)
        //   { after: n, error: 'why' }  n characters of the reply arrive, then an error in the stream's own form, and it ends
        //   { empty: true }             the reply is finished with nothing in it
        failures: [],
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
            const look = !memory && !scene && begins('You describe how a character looks');
            if (memory) state.memoryRequests.push(asked); else if (scene) state.sceneRequests.push(asked); else if (look) state.lookRequests.push(asked); else state.requests.push(asked);
            const wrong = !memory && !scene && !look && state.failures.length ? state.failures.shift() : null;
            if (wrong && wrong.status) {
                const page = typeof wrong.body === 'string';
                res.writeHead(wrong.status, { 'Content-Type': page ? 'text/html' : 'application/json' });
                res.end(page ? wrong.body : JSON.stringify(wrong.body || {}));
                return;
            }
            const answer = memory
                ? (state.memoryReplies.length ? state.memoryReplies.shift() : state.memoryFallback)
                : scene
                    ? (state.sceneReplies.length ? state.sceneReplies.shift() : state.sceneFallback)
                    : look
                    ? (state.lookReplies.length ? state.lookReplies.shift() : state.lookFallback)
                    : wrong && wrong.empty ? '' : (state.replies.length ? state.replies.shift() : state.fallback);
            // A reply may be a tool call: { text, tool: { name, arguments } } (the words before it, then the call).
            const tool = answer && typeof answer === 'object' ? answer.tool : null;
            const text = answer && typeof answer === 'object' ? String(answer.text || '') : answer;
            const call = tool ? { id: `call_${state.requests.length}`, type: 'function', function: { name: tool.name, arguments: typeof tool.arguments === 'string' ? tool.arguments : JSON.stringify(tool.arguments || {}) } } : null;
            if (!asked.stream) { json(res, { choices: [{ index: 0, message: { role: 'assistant', content: text, ...(call ? { tool_calls: [call] } : {}) }, finish_reason: call ? 'tool_calls' : 'stop' }] }); return; }
            res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
            let closed = false;
            res.on('close', () => { closed = true; });
            state.open++;
            const most = wrong && wrong.after != null ? wrong.after : text.length;
            for (let i = 0; i < most && !closed; i += state.chunk) {
                res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text.slice(i, Math.min(i + state.chunk, most)) } }] })}\n\n`);
                await sleep(state.delayMs);
            }
            state.open--;
            if (!closed && wrong && wrong.after != null) { res.write(`data: ${JSON.stringify({ error: { message: wrong.error || 'Overloaded', type: 'overloaded_error' } })}\n\n`); res.end(); return; }
            if (!closed && call) res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, ...call }] }, finish_reason: 'tool_calls' }] })}\n\n`);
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
