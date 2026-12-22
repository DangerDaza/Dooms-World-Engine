/** A tunnel's page in answer to a picture's request, put into words before SillyTavern shows it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { plainPictureErrors, notSillyTavern } from '../src/pictureAnswers.js';

const PAGE = '<!DOCTYPE html><html><head><title>trycloudflare.com | 524: A timeout occurred</title></head><body>…</body></html>';
const answering = (res) => async () => res.clone();

test('a tunnel\'s timeout page for a picture becomes a short sentence, with its status kept', async () => {
    const f = plainPictureErrors(answering(new Response(PAGE, { status: 524, headers: { 'Content-Type': 'text/html' } })), { origin: 'https://st.example' });
    for (const url of ['/api/sd/comfy/generate', 'https://st.example/api/sd/generate?x=1']) {
        const res = await f(url, { method: 'POST' });
        assert.equal(res.status, 524);
        const text = await res.text();
        assert.match(text, /gave up waiting before the picture was done \(status 524; a Cloudflare tunnel gives up after 100 seconds\)/);
        assert.match(text, /phone-lock fix/);
        assert.doesNotMatch(text, /</);
    }
});

test('SillyTavern\'s own words, the plugin\'s answers, good answers and other routes are left as they are', async () => {
    const st = plainPictureErrors(answering(new Response('ComfyUI generation did not succeed.', { status: 500, headers: { 'Content-Type': 'text/html' } })));
    assert.equal(await (await st('/api/sd/comfy/generate', {})).text(), 'ComfyUI generation did not succeed.');
    const plugin = plainPictureErrors(answering(new Response('<x>', { status: 502, headers: { 'X-Dwe': '1' } })));
    assert.equal(await (await plugin('/api/sd/comfy/generate', {})).text(), '<x>');
    const fine = plainPictureErrors(answering(new Response('{"format":"png"}')));
    assert.equal(await (await fine('/api/sd/comfy/generate', {})).text(), '{"format":"png"}');
    const other = plainPictureErrors(answering(new Response(PAGE, { status: 524 })));
    assert.equal(await (await other('/api/backends/chat-completions/generate', {})).text(), PAGE);
});

test('a gateway status or a page is the tunnel\'s; anything else is SillyTavern\'s', () => {
    assert.match(notSillyTavern(502, ''), /answered in SillyTavern's place \(status 502\)/);
    assert.match(notSillyTavern(400, '<html>'), /status 400/);
    assert.equal(notSillyTavern(500, 'ComfyUI returned an error.'), '');
    assert.equal(notSillyTavern(404, 'Not found'), '');
});
