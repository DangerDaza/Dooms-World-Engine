/**
 * The prompt viewer and the space limits on a page, over the stand-in
 * SillyTavern (test/support/standIn.mjs): a reply's prompt is kept to its
 * shares, the viewer shows what was sent and what was cut, the ways into
 * it, changing a share in Settings, and how it sits on a phone. Skipped
 * when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const OPENING = { name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped in nine days.', extra: {} };
const SENTENCE = 'Jack grew up in the Glen, three floors under the waterline. ';
const LONG = SENTENCE.repeat(30).trim();    // 1,799 characters: about 450 of the stand-in's tokens
const PEOPLE = [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', pronouns: 'he/him', description: LONG, color: '#7fb4ff', created: 1, updated: 1 },
    { id: 'char_mara0001', name: 'Mara', kind: 'npc', color: '#e0707c', created: 1, updated: 1 },
];
const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };
const D = '#dwe-d .dwe-d-button';

async function open({ context = { viewport: { width: 1100, height: 800 } }, phone = false, room = 2000 } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(context);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-d');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    await seedChapter(page, { messages: [OPENING], characters: PEOPLE });
    await page.evaluate((n) => { window.context = n; }, room);
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, close, server };
}

/** Sends a message in the chapter view and waits for the reply to be written. */
async function send(page, text) {
    const before = await page.evaluate(() => window.sent.length);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await page.waitForFunction((n) => window.sent.length > n && document.body.dataset.generating === 'false', before);
}
const lastRequest = (page) => page.evaluate(() => window.sent[window.sent.length - 1].map(m => m.content).join('\n'));
const sections = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-pv-section[data-section]')].map(s => s.dataset.section));
const useOf = (page, id) => page.textContent(`.dwe-pv-section[data-section="${id}"] .dwe-pv-use`);

test('prompt viewer: a reply\'s prompt keeps to its shares, and the viewer shows what was sent, cut short and left out', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await enterSeeded(page);
        await send(page, 'I shake the rain off.');

        // what the model was sent: the rules whole, the player's description cut at a sentence, within 10% of 2,000 tokens
        const request = await lastRequest(page);
        assert.match(request, /You are the narrator of an ongoing roleplay\./);
        assert.match(request, /Mark who is speaking, by name and by colour\./);
        assert.match(request, /\[Every line said aloud in this reply goes inside its speaker's <font color=#… name="…" mood="…"> tag/, 'and the reminder, which is a rule too');
        assert.match(request, /World: Night City\nCampaign: Escrow\nStory: Jack\nChapter: The deal/);
        assert.ok(!request.includes('Rain, neon and debt.'), 'the world\'s description is the first thing the setting gives up');
        const described = request.split('- Jack (he/him): ')[1].split('\n')[0];
        assert.ok(described.length > 300 && described.length < LONG.length, `cut, not dropped: ${described.length}`);
        assert.ok(described.endsWith('under the waterline.'), 'cut at the end of a sentence');

        // the way in from the chapter's options
        await page.click('.dwe-ch-menu');
        await page.click('.dwe-ch-options [data-action="prompt-open"]');
        await page.waitForSelector('.dwe-pv .dwe-pv-top');
        assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Prompt viewer');
        assert.match(await page.textContent('.dwe-pv-when'), /The deal\s*Night City › Escrow › Jack.*for a new reply\./s);
        assert.match(await page.textContent('.dwe-pv-sizes'), /^[\d,]+ tokens added by Dooms World Engine · room for 2,000 · the whole prompt was about [\d,]+$/);
        assert.deepEqual(await sections(page), ['rules', 'setting', 'trackers']);    // 'trackers': what Jack carries (nothing yet) is told too
        assert.match(await useOf(page, 'rules'), /Always sent whole\./);
        const used = Number((await useOf(page, 'setting')).match(/^(\d+) tokens of the 200 it may take \(10% of the context\)\.$/)[1]);
        assert.ok(used > 150 && used <= 200, `the setting used ${used} of its 200`);
        assert.match(await page.textContent('.dwe-pv-flag'), /1 piece was cut short and 1 piece was left out to keep sections within their shares\./);
        assert.equal(await page.locator('.dwe-pv-flag-bad').count(), 0, 'everything written is in the request the model got');
        assert.equal(await page.locator('.dwe-pv-chip-missing').count(), 0);
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dwe-pv-section[data-section="setting"] .dwe-pv-title')].map(e => e.textContent)), ['World', 'Campaign', 'Story', 'Chapter', 'Player characters, played by the user:', 'Jack', 'World: description']);
        assert.equal(await page.textContent('.dwe-pv-section[data-section="setting"] .dwe-pv-chip-cut'), 'Cut short');
        assert.match(await page.textContent('.dwe-pv-section[data-section="setting"] .dwe-pv-outhead'), /Left out to stay within the share \(1\)/);

        // the text is folded away until asked for, and the cut piece shows what was not sent
        assert.equal(await page.locator('.dwe-pv details[open]').count(), 0);
        await page.click('.dwe-pv-section[data-section="setting"] .dwe-pv-sum:has-text("Jack")');
        const shown = await page.textContent('.dwe-pv-section[data-section="setting"] details[open] .dwe-pv-text:not(.dwe-pv-text-lost)');
        assert.equal(shown, `- Jack (he/him): ${described}`, 'exactly what the model got');
        const lost = await page.textContent('.dwe-pv-section[data-section="setting"] details[open] .dwe-pv-text-lost');
        assert.equal(`${shown} ${lost}`, `- Jack (he/him): ${LONG}`, 'and the rest of it, marked as not sent');
        await page.click('[data-action="prompt-all"]');
        assert.equal(await page.locator('.dwe-pv details:not([open])').count(), 0);
        assert.match(await page.textContent('.dwe-pv-written'), /Narrator and setting\s*with the narrator's card, before the chat/);

        // back to the chapter: the same chat, not opened again
        await page.evaluate(() => { window.opens = 0; const real = stctx.openCharacterChat; stctx.openCharacterChat = async (...a) => { window.opens++; return real(...a); }; });
        await page.click('.dwe-pv-top [data-action="go"]:has-text("Back to the chapter")');
        await page.waitForSelector('.dwe-chapter');
        assert.equal(await page.evaluate(() => window.opens), 0);
        assert.equal(await page.locator('.dwe-ch-messages > .dwe-msg').count(), 3);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('prompt viewer: from the D button on SillyTavern\'s own screen, and it follows the newest reply', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.click(D);
        assert.ok(!(await page.textContent('#dwe-d .dwe-d-menu')).includes('Prompt viewer'), 'no chapter is open yet');
        await page.keyboard.press('Escape');
        await enterSeeded(page);
        await send(page, 'First.');
        await page.click(D);
        await page.click('#dwe-d .dwe-d-item[data-do="own"]');    // SillyTavern's own screen, the chapter's chat still open there
        await page.waitForSelector('#dwe-root', { state: 'detached' });
        await page.click(D);
        await page.click('#dwe-d .dwe-d-item:has-text("Prompt viewer")');
        await page.waitForSelector('.dwe-pv .dwe-pv-top');
        assert.match(await page.textContent('.dwe-pv-when'), /for a new reply\./);
        await page.click(D);
        assert.ok(!(await page.textContent('#dwe-d .dwe-d-menu')).includes('Prompt viewer'), 'not offered while it is the screen that is up');
        await page.keyboard.press('Escape');

        // a reply asked for while the viewer is up: it shows that one
        await page.evaluate(() => stctx.generate('regenerate'));
        await page.waitForFunction(() => /asked for again/.test(document.querySelector('.dwe-pv-when').textContent));
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('space limits: a share changed in Settings is in force at once, and switched off nothing is cut', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await enterSeeded(page);
        await send(page, 'First.');
        const narrator = () => page.evaluate(() => window.prompts['dwe-narrator'].text);
        assert.ok(!(await narrator()).includes(LONG));

        await page.click(D);
        await page.click('#dwe-d .dwe-d-item:has-text("Settings")');
        await page.click('.dwe-set-row[data-section="narrator"]');    // Settings is a list of sections: "Space in the prompt" is in "What the narrator is told"
        await page.waitForSelector('.dwe-limits');
        assert.match(await page.textContent('.dwe-limits .dwe-setting-status'), /^On\. .*Together they can take up to 55%, so at least 45% is always left for the chat itself\.$/);
        assert.match(await page.textContent('.dwe-limits .dwe-setting-about'), /A prompt here has room for 2,000 tokens/);
        assert.match(await page.textContent('.dwe-limits .dwe-limit-row:has-text("Setting and player characters") .dwe-limit-now'), /^up to 200 tokens here · the last reply used \d+$/);

        // typed into the box
        const box = '.dwe-limits input[data-id="setting"]';
        await page.fill(box, '40');
        await page.locator(box).blur();
        await page.waitForFunction((whole) => window.prompts['dwe-narrator'].text.includes(whole), LONG);
        assert.equal(await page.evaluate(() => window.settings.doomsWorldEngine.limits.shares.setting), 40);
        assert.equal(await page.inputValue(box), '40');
        assert.match(await page.textContent('.dwe-limits .dwe-setting-status'), /up to 85%, so at least 15%/);
        assert.match(await page.textContent('.dwe-limits .dwe-error'), /These shares add up to 85% of the context\./);
        assert.match(await narrator(), /Rain, neon and debt\./, 'with room for it, the world\'s description is back');

        // the steppers, and back to the start
        await page.click('.dwe-limits [data-action="limit-less"][data-id="setting"]');
        assert.equal(await page.inputValue(box), '39');
        await page.click('.dwe-limits [data-action="limit-more"][data-id="canon"]');
        assert.equal(await page.inputValue('.dwe-limits input[data-id="canon"]'), '11');
        await page.click('.dwe-limits [data-action="limits-reset"]');
        assert.equal(await page.inputValue(box), '10');
        assert.equal(await page.locator('.dwe-limits [data-action="limits-reset"]').count(), 0);
        await page.waitForFunction((whole) => !window.prompts['dwe-narrator'].text.includes(whole), LONG);

        // switched off: everything whole again
        await page.click('.dwe-limits [data-action="limits-toggle"]');
        assert.match(await page.textContent('.dwe-limits .dwe-setting-status'), /^Switched off\./);
        await page.waitForFunction((whole) => window.prompts['dwe-narrator'].text.includes(whole), LONG);

        // and the viewer says so for the next reply
        await page.click(D);
        await page.click('#dwe-d .dwe-d-item:has-text("Back to the chapter")');
        await page.waitForSelector('.dwe-chapter');
        await send(page, 'Second.');
        assert.ok((await lastRequest(page)).includes(LONG));
        await page.click('.dwe-ch-menu');
        await page.click('.dwe-ch-options [data-action="prompt-open"]');
        await page.waitForSelector('.dwe-pv .dwe-pv-top');
        assert.match(await page.textContent('.dwe-pv-top'), /The space limits are switched off, so nothing was cut or left out\./);
        assert.match(await useOf(page, 'setting'), /No limit: the space limits are switched off\./);
        assert.equal(await page.locator('.dwe-pv-chip-cut').count(), 0);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('prompt viewer: the last prompt is still there after the page was loaded again', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await enterSeeded(page);
        await send(page, 'First.');
        await page.reload();
        await page.waitForSelector('#dwe-d');
        await page.click(D);
        await page.click('#dwe-d .dwe-d-item:has-text("Settings")');
        await page.click('.dwe-set-row[data-section="narrator"]');    // Settings is a list of sections: "Space in the prompt" is in "What the narrator is told"
        await page.waitForSelector('.dwe-limits');
        await page.click('.dwe-limits [data-action="go"]:has-text("Open the prompt viewer")');
        await page.waitForSelector('.dwe-pv .dwe-pv-top');
        assert.match(await page.textContent('.dwe-pv-when'), /The deal\s*Night City › Escrow › Jack/);
        assert.deepEqual(await sections(page), ['rules', 'setting', 'trackers']);    // 'trackers': what Jack carries (nothing yet) is told too
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('prompt viewer and space limits: on a phone nothing runs off the side', { skip }, async () => {
    const t = await open({ context: PHONE, phone: true });
    const { page } = t;
    try {
        await enterSeeded(page);
        await send(page, 'I shake the rain off.');
        await page.tap('.dwe-ch-menu');
        await page.tap('.dwe-ch-options [data-action="prompt-open"]');
        await page.waitForSelector('.dwe-pv .dwe-pv-top');
        await page.tap('[data-action="prompt-all"]');
        const fits = () => page.evaluate(() => { const r = document.getElementById('dwe-root'); return { wide: r.scrollWidth, room: r.clientWidth, over: [...r.querySelectorAll('.dwe-body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 0.5).length }; });
        let f = await fits();
        assert.ok(f.wide <= f.room, `the viewer is ${f.wide} wide in ${f.room}`);
        assert.equal(f.over, 0);
        const sum = await page.evaluate(() => document.querySelector('.dwe-pv-sum').getBoundingClientRect().height);
        assert.ok(sum >= 40, 'a piece\'s row is tall enough for a finger');

        await page.tap('.dwe-pv-top [data-action="go"]:has-text("Change the shares")');
        await page.waitForSelector('.dwe-limits');
        f = await fits();
        assert.ok(f.wide <= f.room, `Settings is ${f.wide} wide in ${f.room}`);
        assert.equal(f.over, 0);
        const step = await page.evaluate(() => { const r = document.querySelector('.dwe-limit-step').getBoundingClientRect(); return [r.width, r.height]; });
        assert.ok(step[0] >= 40 && step[1] >= 40, 'the steppers are big enough for a finger');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
