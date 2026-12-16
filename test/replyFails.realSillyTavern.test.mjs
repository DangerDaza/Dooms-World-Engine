/**
 * A reply that fails, inside a real SillyTavern with a stand-in model.
 * Skipped unless a SillyTavern is at hand (set DWE_ST_DIR;
 * test/support/realSt.mjs says how to get one).
 *
 * What only a real SillyTavern can show: what it throws, answers and puts
 * on the screen when a reply goes wrong, which src/replyFails.js reads to
 * say why. If a newer SillyTavern says these things another way, this is
 * where it shows. Five ways a reply goes wrong, each asked for again from
 * the note:
 *
 *   the service refuses before a word (SillyTavern shows a passing notice);
 *   an error page arrives in place of an answer (SillyTavern shows nothing);
 *   an error arrives part way through the reply;
 *   the connection to SillyTavern drops while the reply is written
 *   (nothing thrown, nothing shown);
 *   Regenerate, another version and Continue fail.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const OPENING = 'The rain has not stopped in nine days. One lamp lights the loading dock.';
const LIBRARY = { version: 1, characters: [{ id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', created: 1, updated: 1 }] };
const RATE = { error: { message: 'Rate limit exceeded: free-models-per-day. Add credits to unlock more.', code: 429 } };
const TUNNEL = '<!DOCTYPE html><html><head><title>502 Bad Gateway</title></head><body><h1>Bad gateway</h1></body></html>';

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const chatOf = (page) => page.evaluate(() => SillyTavern.getContext().chat.map(m => `${m.is_user ? 'me' : 'ai'}:${m.mes}`));
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
const send = async (page, text) => { await page.fill('.dwe-ch-box', text); await page.click('.dwe-ch-send'); };
const text = (page, sel) => page.locator(sel).first().innerText();
const count = (page, sel) => page.locator(sel).count();
const note = (page) => page.waitForSelector('.dwe-ch-failed .dwe-fail', { timeout: 30000 });
const ways = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-fail-ways button')].map(b => b.textContent));
const way = (page, label) => page.click(`.dwe-fail-ways button:has-text("${label}")`);
/** How many times the player's words are in a request to the model. */
const timesIn = (model, request, words) => model.textOf(request).split(words).length - 1;

/**
 * The page's connection drops while the next reply is written, as a phone's does when it locks or its signal goes:
 * after `chunks` pieces of the reply, reading the rest fails the way a lost connection does. Put in over everything
 * else on the page, so Dooms World Engine and SillyTavern both see what a real drop would show them.
 */
const dropNextReply = (page, chunks) => page.evaluate((chunks) => {
    const inner = window.fetch;
    window.fetch = async (input, init) => {
        const res = await inner(input, init);
        if (!String(input).includes('/api/backends/chat-completions/generate') || !res.body) return res;
        window.fetch = inner;
        const reader = res.body.getReader();
        let n = 0;
        const body = new ReadableStream({
            async pull(controller) {
                const part = await reader.read();
                if (part.done) { controller.close(); return; }
                if (++n > chunks) { reader.cancel().catch(() => {}); controller.error(new TypeError('network error')); return; }
                controller.enqueue(part.value);
            },
        });
        return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
    };
}, chunks);

async function seedLibrary(dataRoot) {
    const files = path.join(dataRoot, 'default-user', 'user', 'files');
    await mkdir(files, { recursive: true });
    await writeFile(path.join(files, 'dwe-characters.json'), JSON.stringify(LIBRARY));
}

async function startChapter(page) {
    await page.evaluate(() => document.getElementById('dwe-menu-open').click());
    await page.waitForSelector('#dwe-root');
    for (const [button, name] of [['+ New world', 'Night City'], ['+ New campaign', 'Escrow'], ['+ New story', 'Jack']]) {
        await page.click(`${R}>> text=${button}`);
        await page.fill(`${R}.dwe-input`, name);
        if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');
        await page.click(`${R}.dwe-item-open:has-text("${name}")`);
    }
    await page.click(`${R}>> text=+ Start chapter`);
    await page.waitForSelector('form[data-action=chapter-start]');
    await page.fill('input[name=title]', 'The deal');
    await page.fill('textarea[name=opening]', OPENING);
    await page.click(`${R}>> text=Start chapter`);
    await page.waitForSelector('.dwe-chapter', { timeout: 30000 });
}

test('a reply that fails in a real SillyTavern: the note says why, and asking again never adds the message twice', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 20, chunk: 6 });
    const st = await startSillyTavern({ modelUrl: model.url });
    await seedLibrary(st.dataRoot);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await startChapter(page);
        await idle(page);

        // ── Refused before a word: SillyTavern shows a notice for a few seconds and throws its words away ──
        model.state.failures.push({ status: 429, body: RATE });
        await send(page, 'I open the door.');
        await note(page);
        await idle(page);
        assert.deepEqual(await chatOf(page), [`ai:${OPENING}`, 'me:I open the door.']);
        assert.equal(await text(page, '.dwe-fail-head'), 'No reply came.');
        assert.match(await text(page, '.dwe-fail-why'), /too many requests were sent/);
        await page.waitForFunction(() => /said: “Rate limit exceeded: free-models-per-day/.test(document.querySelector('.dwe-fail-said')?.textContent || ''));
        assert.deepEqual(await ways(page), ['Send again', 'Dismiss']);
        await page.click('.dwe-fail-details summary');
        const raw = await text(page, '.dwe-fail-raw');
        assert.match(raw, /The request was answered: 429/, 'what the request was answered was read off the answer itself');
        assert.match(raw, /SillyTavern's notice: Chat Completion API/, 'and SillyTavern\'s own notice was read off the page');
        assert.match(raw, /SillyTavern stopped with: /);
        await page.waitForFunction(() => !document.querySelector('#toast-container .toast-error'), null, { timeout: 30000 });
        assert.equal(await count(page, '.dwe-fail'), 1, 'SillyTavern\'s notice is gone; the note is still there');
        // Send again: one more request, with the message in it once.
        model.state.replies.push('The door opens onto the yard.');
        const before = model.state.requests.length;
        await way(page, 'Send again');
        await page.waitForSelector('.dwe-msg-reply:has-text("The door opens onto the yard.")', { timeout: 30000 });
        await idle(page);
        assert.deepEqual(await chatOf(page), [`ai:${OPENING}`, 'me:I open the door.', 'ai:The door opens onto the yard.']);
        assert.equal(model.state.requests.length, before + 1);
        assert.equal(timesIn(model, model.state.requests[before], 'I open the door.'), 1);
        assert.equal(await count(page, '.dwe-fail'), 0);

        // ── An error page in place of an answer: SillyTavern shows no notice at all ──
        model.state.failures.push({ status: 502, body: TUNNEL });
        await send(page, 'I step out.');
        await note(page);
        await idle(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'No reply came.');
        assert.equal((await chatOf(page)).pop(), 'me:I step out.');
        assert.deepEqual(await ways(page), ['Send again', 'Dismiss']);
        // Put away: the message itself then offers it, as it does after a reload.
        await page.click('[data-action="chapter-fail-dismiss"]');
        await page.waitForFunction(() => !document.querySelector('.dwe-fail'));
        model.state.replies.push('Mud to the ankles.');
        await page.click('.dwe-msg-own .dwe-tool-again');
        await page.waitForSelector('.dwe-msg-reply:has-text("Mud to the ankles.")', { timeout: 30000 });
        await idle(page);
        assert.equal((await chatOf(page)).filter(m => m === 'me:I step out.').length, 1);
        assert.equal(timesIn(model, model.state.requests[model.state.requests.length - 1], 'I step out.'), 1);

        // ── An error part way through: the reply is there, cut short ──
        model.state.replies.push('A dog barks twice and then thinks better of it.');
        model.state.failures.push({ after: 18, error: 'Overloaded' });
        await send(page, 'I cross the yard.');
        await note(page);
        await idle(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'This reply may be cut short.');
        assert.equal(await text(page, '.dwe-fail-said'), 'SillyTavern said: “Overloaded”');
        assert.deepEqual(await ways(page), ['Carry on from here', 'Ask again', 'Dismiss']);
        assert.equal((await chatOf(page)).pop(), 'ai:A dog barks twice');
        model.state.replies.push('A dog barks twice and then thinks better of it.');
        await way(page, 'Ask again');
        await page.waitForSelector('.dwe-msg-reply:has-text("thinks better of it.")', { timeout: 30000 });
        await idle(page);
        assert.deepEqual((await chatOf(page)).slice(-2), ['me:I cross the yard.', 'ai:A dog barks twice and then thinks better of it.']);
        assert.equal(await count(page, '.dwe-fail'), 0);

        // ── The connection to SillyTavern drops while the reply is written: nothing thrown, nothing shown ──
        model.state.replies.push('The far gate stands open, and beyond it the road runs down to the river where the lamps are lit.');
        await page.waitForFunction(() => !document.querySelector('#toast-container .toast-error'), null, { timeout: 30000 });    // the notice about the reply before this one
        await dropNextReply(page, 4);
        await send(page, 'I make for the gate.');
        await note(page);
        await idle(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'The reply broke off part way.');
        assert.match(await text(page, '.dwe-fail-why'), /stopped before it was finished, and nothing said why/);
        assert.equal(await count(page, '.dwe-fail-said'), 0, 'nobody said anything: not the service, not SillyTavern');
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#toast-container .toast-error')].map(t => t.textContent)), [], 'SillyTavern shows no notice for it');
        assert.deepEqual(await ways(page), ['Carry on from here', 'Ask again', 'Dismiss']);
        const part = (await chatOf(page)).pop();
        assert.ok(part.startsWith('ai:The far gate') && part.length < 60, part);
        await until(() => model.state.open === 0, 'the model to be done with the dropped reply');
        model.state.replies.push(' The road runs down to the river.');
        await way(page, 'Carry on from here');
        await page.waitForSelector('.dwe-msg-reply:has-text("runs down to the river.")', { timeout: 30000 });
        await idle(page);
        const whole = (await chatOf(page)).pop();
        assert.ok(whole.startsWith(part) && whole.endsWith('The road runs down to the river.'), whole);
        assert.equal((await chatOf(page)).filter(m => m === 'me:I make for the gate.').length, 1);
        assert.equal(await count(page, '.dwe-fail'), 0);

        // ── Continue, another version and Regenerate that fail each offer the right thing again ──
        model.state.failures.push({ status: 500, body: { error: { message: 'Internal server error' } } });
        await page.click('[data-action="chapter-continue"]');
        await note(page);
        await idle(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'The reply was not carried on.');
        assert.deepEqual(await ways(page), ['Carry on from here', 'Dismiss']);
        assert.equal((await chatOf(page)).pop(), whole, 'the reply stands as it was');
        assert.equal(await page.isVisible('.dwe-ch-error'), false);

        model.state.failures.push({ status: 500, body: { error: { message: 'Internal server error' } } });
        await page.click('[data-action="chapter-swipe"][data-way="right"]');
        await note(page);
        await idle(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'No new version was written.');
        assert.deepEqual(await ways(page), ['Try another version', 'Dismiss']);
        assert.equal((await chatOf(page)).pop(), whole, 'SillyTavern went back to the version before');
        model.state.replies.push('The gate is chained.');
        await way(page, 'Try another version');
        await page.waitForSelector('.dwe-msg-reply:has-text("The gate is chained.")', { timeout: 30000 });
        await idle(page);
        assert.equal(await text(page, '.dwe-versions'), '2/2');
        assert.equal(await count(page, '.dwe-fail'), 0, 'a version that worked leaves no note, though SillyTavern\'s swipe answers nothing either way');

        model.state.failures.push({ status: 401, body: { error: { message: 'No auth credentials found' } } });
        await page.click('[data-action="chapter-regenerate"]');
        await note(page);
        await idle(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'No reply came.');
        assert.deepEqual(await ways(page), ['Send again', 'Dismiss'], 'SillyTavern threw the reply away before it asked');
        assert.equal((await chatOf(page)).pop(), 'me:I make for the gate.');
        model.state.replies.push('The gate swings wide.');
        await way(page, 'Send again');
        await page.waitForSelector('.dwe-msg-reply:has-text("The gate swings wide.")', { timeout: 30000 });
        await idle(page);
        assert.equal((await chatOf(page)).filter(m => m === 'me:I make for the gate.').length, 1);

        // ── A reply the player stops did not fail ──
        model.state.delayMs = 120;
        model.state.replies.push('The road is long and the night is longer, and the river keeps its own counsel all the way down to the sea.');
        await send(page, 'I walk on.');
        await page.waitForSelector('.dwe-msg-reply:has-text("The road is")', { timeout: 30000 });
        await page.click('.dwe-ch-stop');
        await idle(page);
        await page.waitForTimeout(500);
        assert.equal(await count(page, '.dwe-fail'), 0);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
