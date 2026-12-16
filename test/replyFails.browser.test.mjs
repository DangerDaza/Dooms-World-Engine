/**
 * A reply that fails, in a real browser over the stand-in SillyTavern
 * (test/support/standIn.mjs, which lets a reply go wrong the ways a real
 * SillyTavern 1.19.1 does): the note under the newest message, what it
 * says, the ways to ask again, that the player's message is never added a
 * second time, and what is left alone (a reply stopped on purpose, an
 * ordinary chat's text). Skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const reply = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes, extra: {}, swipe_id: 0, swipes: [mes] });
const own = (mes) => ({ name: 'Jack', is_user: true, is_system: false, mes, extra: {} });
const START = [reply('The rain has not stopped in nine days.')];
const RATE = JSON.stringify({ error: { message: 'Rate limit exceeded: free-models-per-day. Add credits to unlock more.', code: 429 } });
const TUNNEL = '<!DOCTYPE html><html><head><title>502 Bad Gateway</title></head><body><h1>Bad gateway</h1><p>The web server reported a bad gateway error.</p></body></html>';
const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };

async function open({ messages = START, context = { viewport: { width: 1100, height: 800 } } } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(context);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (context.isMobile) await page.evaluate(() => document.body.classList.add('phone'));
    await seedChapter(page, { messages });
    await page.evaluate(() => { settings.doomsWorldEngine = { ...settings.doomsWorldEngine, memory: { on: false } }; window.noticeMs = 300; });
    await enterSeeded(page);
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, close };
}

const count = (page, sel) => page.locator(sel).count();
const text = (page, sel) => page.locator(sel).first().innerText();
/** The chat as SillyTavern holds it: who wrote each message and its words. */
const chat = (page) => page.evaluate(() => stctx.chat.map(m => `${m.is_user ? 'me' : 'ai'}:${m.mes}`));
const asked = (page) => page.evaluate(() => log.filter(l => l.startsWith('generate ') || l.startsWith('swipe ')));
const wrong = (page, ...how) => page.evaluate((how) => { failures.push(...how); }, how);
const say = async (page, words) => { await page.fill('.dwe-ch-box', words); await page.click('.dwe-ch-send'); };
const note = (page) => page.waitForSelector('.dwe-ch-failed .dwe-fail');
const noNote = (page) => page.waitForFunction(() => !document.querySelector('.dwe-ch-failed .dwe-fail'));
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy'));
const ways = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-fail-ways button')].map(b => b.textContent));

test('a refused reply: the note says why, keeps the raw answer behind Details, and Send again never adds the message twice', { skip }, async () => {
    const { page, errors, close } = await open();
    try {
        await wrong(page, { status: 429, statusText: 'Too Many Requests', body: RATE, title: 'Chat Completion API', text: 'Rate limit exceeded: free-models-per-day' });
        await say(page, 'I open the door.');
        await note(page);
        assert.deepEqual(await chat(page), ['ai:The rain has not stopped in nine days.', 'me:I open the door.'], 'SillyTavern took the message; no reply came');
        assert.equal(await text(page, '.dwe-fail-head'), 'No reply came.');
        assert.match(await text(page, '.dwe-fail-why'), /too many requests were sent/);
        await page.waitForFunction(() => /The answer said/.test(document.querySelector('.dwe-fail-said')?.textContent || ''));    // the answer itself is read a moment after SillyTavern gives up
        assert.equal(await text(page, '.dwe-fail-said'), 'The answer said: “Rate limit exceeded: free-models-per-day. Add credits to unlock more.”');
        assert.deepEqual(await ways(page), ['Send again', 'Dismiss']);
        assert.equal(await page.inputValue('.dwe-ch-box'), '', 'the message is in the chat, not back in the box');
        assert.equal(await page.isVisible('.dwe-ch-error'), false);
        assert.equal(await count(page, '.dwe-tool-again'), 0, 'one Send again at a time: the note has it');
        // The note stands in the list, right under the message that got no reply.
        const under = await page.evaluate(() => { const m = [...document.querySelectorAll('.dwe-ch-messages .dwe-msg')].pop().getBoundingClientRect(); const n = document.querySelector('.dwe-fail').getBoundingClientRect(); return n.top >= m.bottom - 1 && n.top - m.bottom < 40; });
        assert.equal(under, true);
        // Details: everything as it came, and it stays open while the page looks at the chat again.
        assert.equal(await page.isVisible('.dwe-fail-raw'), false);
        await page.click('.dwe-fail-details summary');
        const raw = await text(page, '.dwe-fail-raw');
        assert.match(raw, /Asked for: A new reply\./);
        assert.match(raw, /The request was answered: 429 Too Many Requests/);
        assert.ok(raw.includes('"code":429'));
        assert.match(raw, /SillyTavern's notice: Chat Completion API: Rate limit exceeded/);
        assert.match(raw, /SillyTavern stopped with: Error: Got response status 429/);
        await page.evaluate(() => stctx.eventSource.emit(stctx.eventTypes.MESSAGE_UPDATED, 1));
        await page.waitForTimeout(100);
        assert.equal(await page.isVisible('.dwe-fail-raw'), true);
        await page.waitForFunction(() => !document.querySelector('#toast-container .toast'));
        assert.equal(await count(page, '.dwe-fail'), 1, 'the note stays when SillyTavern\'s own notice has gone');
        // Send again: the reply is asked for, and the message is not added a second time.
        await page.evaluate(() => { replies.push('The door opens onto the yard.'); });
        await page.click('.dwe-fail-ways button:has-text("Send again")');
        await page.waitForSelector('.dwe-msg-reply:has-text("The door opens onto the yard.")');
        await idle(page);
        assert.deepEqual(await chat(page), ['ai:The rain has not stopped in nine days.', 'me:I open the door.', 'ai:The door opens onto the yard.']);
        assert.deepEqual(await asked(page), ['generate normal', 'generate normal']);
        assert.deepEqual(await page.evaluate(() => sent[sent.length - 1].filter(m => m.role === 'user').map(m => m.content)), ['I open the door.'], 'the model reads the message once');
        assert.equal(await count(page, '.dwe-fail'), 0);
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('an error page from a tunnel, which SillyTavern shows no notice for; Dismiss leaves Send again on the message', { skip }, async () => {
    const { page, errors, close } = await open();
    try {
        await wrong(page, { status: 502, statusText: 'Bad Gateway', body: TUNNEL });
        await say(page, 'I open the door.');
        await note(page);
        await page.waitForFunction(() => /tunnel or a proxy/.test(document.querySelector('.dwe-fail-why')?.textContent || ''));
        assert.equal(await text(page, '.dwe-fail-said'), 'The answer said: “502 Bad Gateway”');
        assert.equal(await page.evaluate(() => errorNotices.length), 0, 'SillyTavern itself said nothing');
        await page.click('[data-action="chapter-fail-dismiss"]');
        await noNote(page);
        assert.deepEqual(await chat(page), ['ai:The rain has not stopped in nine days.', 'me:I open the door.'], 'putting the note away changes nothing else');
        // The unanswered message now carries the button itself.
        assert.equal(await count(page, '.dwe-msg-own .dwe-tool-again'), 1);
        await page.evaluate(() => { replies.push('It swings wide.'); });
        await page.click('.dwe-tool-again');
        await page.waitForSelector('.dwe-msg-reply:has-text("It swings wide.")');
        await idle(page);
        assert.deepEqual(await chat(page), ['ai:The rain has not stopped in nine days.', 'me:I open the door.', 'ai:It swings wide.']);
        assert.equal(await count(page, '.dwe-tool-again'), 0, 'answered: nothing to send again');
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('a reply that breaks off with no error at all: carry on from where it stopped, or ask again', { skip }, async () => {
    const { page, errors, close } = await open();
    try {
        await page.evaluate(() => { replies.push('The door creaks and gives way.', ' Beyond it, the yard.'); });
        await wrong(page, { cut: 15 });
        await say(page, 'I open the door.');
        await note(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'The reply broke off part way.');
        assert.match(await text(page, '.dwe-fail-why'), /stopped before it was finished, and nothing said why/);
        assert.equal(await count(page, '.dwe-fail-said'), 0, 'nobody said anything');
        assert.deepEqual(await ways(page), ['Carry on from here', 'Ask again', 'Dismiss']);
        assert.equal(await page.evaluate(() => errorNotices.length), 0);
        await page.click('.dwe-fail-ways button:has-text("Carry on from here")');
        await page.waitForSelector('.dwe-msg-reply:has-text("Beyond it, the yard.")');
        await idle(page);
        assert.deepEqual(await chat(page), ['ai:The rain has not stopped in nine days.', 'me:I open the door.', 'ai:The door creaks Beyond it, the yard.']);
        assert.deepEqual(await asked(page), ['generate normal', 'generate continue']);
        assert.equal(await count(page, '.dwe-fail'), 0);

        // Nothing but SillyTavern's dots arrived: there is nothing to carry on from.
        await wrong(page, { cut: 0 });
        await say(page, 'I step out.');
        await note(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'No reply came.');
        assert.deepEqual(await ways(page), ['Try again', 'Dismiss']);
        assert.equal((await chat(page)).pop(), 'ai:...');
        await page.evaluate(() => { replies.push('Mud to the ankles.'); });
        await page.click('.dwe-fail-ways button:has-text("Try again")');
        await page.waitForSelector('.dwe-msg-reply:has-text("Mud to the ankles.")');
        await idle(page);
        assert.deepEqual((await chat(page)).slice(-2), ['me:I step out.', 'ai:Mud to the ankles.'], 'the empty reply was thrown away, the message kept');
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('an empty reply, and one an error was reported about while it was written', { skip }, async () => {
    const { page, errors, close } = await open();
    try {
        await wrong(page, { empty: true });
        await say(page, 'I open the door.');
        await note(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'The reply came back empty.');
        assert.match(await text(page, '.dwe-fail-why'), /The model sent back nothing/);
        assert.deepEqual(await ways(page), ['Try again', 'Dismiss']);
        await page.evaluate(() => { replies.push('The door creaks and gives way.'); });
        await wrong(page, { midway: 15, title: 'Chat Completion API', text: 'Overloaded' });
        await page.click('.dwe-fail-ways button:has-text("Try again")');
        await page.waitForFunction(() => document.querySelector('.dwe-fail-head')?.textContent === 'This reply may be cut short.');
        assert.equal(await text(page, '.dwe-fail-said'), 'SillyTavern said: “Overloaded”');
        assert.deepEqual(await ways(page), ['Carry on from here', 'Ask again', 'Dismiss']);
        assert.deepEqual(await chat(page), ['ai:The rain has not stopped in nine days.', 'me:I open the door.', 'ai:The door creaks']);
        // Ask again: the cut reply is thrown away and asked for anew.
        await page.evaluate(() => { replies.push('The door will not move.'); });
        await page.click('.dwe-fail-ways button:has-text("Ask again")');
        await page.waitForSelector('.dwe-msg-reply:has-text("The door will not move.")');
        await idle(page);
        assert.deepEqual(await chat(page), ['ai:The rain has not stopped in nine days.', 'me:I open the door.', 'ai:The door will not move.']);
        assert.deepEqual(await asked(page), ['generate normal', 'generate regenerate', 'generate regenerate']);
        assert.equal(await count(page, '.dwe-fail'), 0);
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('Regenerate, Continue and another version that fail each offer the same thing again, and the right one', { skip }, async () => {
    const { page, errors, close } = await open({ messages: [...START, own('I open the door.'), reply('The door opens.')] });
    try {
        // Continue: the reply stands as it was.
        await wrong(page, { status: 500, body: '{"error":{"message":"Internal server error"}}', title: 'Chat Completion API', text: 'Internal server error' });
        await page.click('[data-action="chapter-continue"]');
        await note(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'The reply was not carried on.');
        assert.match(await text(page, '.dwe-fail-why'), /had a problem of its own/);
        assert.deepEqual(await ways(page), ['Carry on from here', 'Dismiss']);
        assert.equal(await page.isVisible('.dwe-ch-error'), false, 'the note says it; the old "That didn\'t work" line stays away');
        await page.evaluate(() => { replies.push(' Cold air comes in.'); });
        await page.click('.dwe-fail-ways button:has-text("Carry on from here")');
        await page.waitForSelector('.dwe-msg-reply:has-text("Cold air comes in.")');
        await idle(page);
        assert.equal((await chat(page)).pop(), 'ai:The door opens. Cold air comes in.');

        // Another version: SillyTavern goes back to the version before and throws nothing.
        await wrong(page, { status: 529, body: '{"error":{"message":"Overloaded"}}', title: 'Chat Completion API', text: 'Overloaded' });
        await page.click('[data-action="chapter-swipe"][data-way="right"]');
        await note(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'No new version was written.');
        assert.match(await text(page, '.dwe-fail-why'), /overloaded right now/);
        assert.deepEqual(await ways(page), ['Try another version', 'Dismiss']);
        assert.equal(await text(page, '.dwe-versions'), '1/1');
        await page.evaluate(() => { replies.push('The door is barred from within.'); });
        await page.click('.dwe-fail-ways button:has-text("Try another version")');
        await page.waitForSelector('.dwe-msg-reply:has-text("The door is barred from within.")');
        await idle(page);
        assert.equal(await text(page, '.dwe-versions'), '2/2');
        assert.equal(await count(page, '.dwe-fail'), 0);

        // Regenerate: SillyTavern throws the reply away before it asks, so the message stands unanswered.
        await wrong(page, { status: 401, body: '{"error":{"message":"No auth credentials found"}}', title: 'Chat Completion API', text: 'No auth credentials found' });
        await page.click('[data-action="chapter-regenerate"]');
        await note(page);
        assert.equal(await text(page, '.dwe-fail-head'), 'No reply came.');
        assert.match(await text(page, '.dwe-fail-why'), /didn't accept the API key/);
        assert.deepEqual(await ways(page), ['Send again', 'Dismiss']);
        assert.equal((await chat(page)).pop(), 'me:I open the door.');
        await page.evaluate(() => { replies.push('It opens at last.'); });
        await page.click('.dwe-fail-ways button:has-text("Send again")');
        await page.waitForSelector('.dwe-msg-reply:has-text("It opens at last.")');
        await idle(page);
        assert.deepEqual(await chat(page), ['ai:The rain has not stopped in nine days.', 'me:I open the door.', 'ai:It opens at last.']);
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('a message SillyTavern never took is back in the box with the reason over it, and Send sends it again', { skip }, async () => {
    const { page, errors, close } = await open();
    try {
        await wrong(page, { before: true });
        await say(page, 'I open the door.');
        await page.waitForSelector('.dwe-ch-error:not([hidden])');
        assert.equal(await text(page, '.dwe-ch-error'), 'Your message was not sent. SillyTavern\'s server didn\'t answer. Check that SillyTavern is still running, and that this device can still reach it. SillyTavern said: “Verify that the server is running and accessible.” It is back in the box: Send sends it again.');
        assert.equal(await page.inputValue('.dwe-ch-box'), 'I open the door.');
        assert.equal(await count(page, '.dwe-fail'), 0, 'nothing is in the chat to put a note under');
        assert.deepEqual(await chat(page), ['ai:The rain has not stopped in nine days.']);
        await page.evaluate(() => { replies.push('The door opens.'); });
        await page.click('.dwe-ch-send');
        await page.waitForSelector('.dwe-msg-reply:has-text("The door opens.")');
        await idle(page);
        assert.deepEqual(await chat(page), ['ai:The rain has not stopped in nine days.', 'me:I open the door.', 'ai:The door opens.']);
        assert.equal(await page.isVisible('.dwe-ch-error'), false);
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('a reply the player stops did not fail: no note; and an unanswered message found on opening offers Send again', { skip }, async () => {
    const { page, errors, close } = await open({ messages: [...START, own('I open the door.')] });
    try {
        // The chat was left with the player's message unanswered (a reply that failed before a reload, say).
        assert.equal(await count(page, '.dwe-fail'), 0, 'why is not kept across a reload');
        assert.equal(await count(page, '.dwe-msg-own .dwe-tool-again'), 1);
        await page.evaluate(() => { pace.ms = 40; replies.push('The door opens slowly, slowly, slowly, and the hinge sings all the way round.'); });
        await page.click('.dwe-tool-again');
        await page.waitForSelector('.dwe-msg-reply:has-text("The door")');
        await page.click('.dwe-ch-stop');
        await idle(page);
        await page.waitForTimeout(150);
        assert.equal(await count(page, '.dwe-fail'), 0, 'stopped on purpose');
        assert.equal(await count(page, '.dwe-tool-again'), 0);
        const all = await chat(page);
        assert.equal(all.length, 3);
        assert.equal(all[1], 'me:I open the door.');
        assert.deepEqual(await asked(page), ['generate normal']);
        // A slash command asks the model nothing, and is no failure either.
        await say(page, '/echo hello');
        await idle(page);
        await page.waitForTimeout(100);
        assert.equal(await count(page, '.dwe-fail'), 0);
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('on a phone the note fits the screen, its buttons are big enough to press, and the page never scrolls sideways', { skip }, async () => {
    const { page, errors, close } = await open({ context: PHONE });
    try {
        await page.evaluate(() => { replies.push('The door creaks and gives way.'); });
        await wrong(page, { midway: 15, title: 'Chat Completion API', text: 'Provider returned error: upstream connect error or disconnect/reset before headers. reset reason: connection termination' });
        await say(page, 'I open the door.');
        await note(page);
        const atBottom = () => page.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); return s.scrollHeight - s.scrollTop - s.clientHeight <= 8; });
        assert.equal(await atBottom(), true, 'the note is the newest of the chat: the list follows it');
        await page.click('.dwe-fail-details summary');
        await page.waitForSelector('.dwe-fail-raw', { state: 'visible' });
        assert.equal(await atBottom(), true, 'and the details, opened, are brought into view');
        const fit = await page.evaluate(() => {
            const n = document.querySelector('.dwe-fail').getBoundingClientRect();
            const buttons = [...document.querySelectorAll('.dwe-fail-ways button')].map(b => b.getBoundingClientRect());
            const s = document.querySelector('.dwe-ch-scroll');
            return { left: n.left, right: n.right, wide: innerWidth, sideways: document.documentElement.scrollWidth > innerWidth || s.scrollWidth > s.clientWidth, low: Math.min(...buttons.map(b => b.height)), inside: buttons.every(b => b.left >= n.left && b.right <= n.right) };
        });
        assert.ok(fit.left >= 0 && fit.right <= fit.wide, JSON.stringify(fit));
        assert.equal(fit.sideways, false);
        assert.ok(fit.low >= 40, `buttons ${fit.low}px high`);
        assert.equal(fit.inside, true);
        assert.deepEqual(errors, []);
    } finally { await close(); }
});
