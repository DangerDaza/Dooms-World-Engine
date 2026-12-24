/**
 * The cleared view in a real browser (src/clearView.js, clear-view.css):
 * in Doom Scroll three quick taps slide SillyTavern's top bar, the chapter's
 * bar, Cast View and the D button away, and the chat grows into the room;
 * three more, Escape or the phone's Back bring it all back, sliding again.
 * With a real finger (test/support/touch.mjs), over the stand-in
 * SillyTavern. Skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';
import { makeFinger } from './support/touch.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };
const DESK = { viewport: { width: 1280, height: 800 }, hasTouch: true };
const CHARACTERS = [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', created: 1, updated: 1 },
    { id: 'char_mara0001', name: 'Mara', kind: 'npc', color: '#e0707c', created: 1, updated: 1 },
];
const filler = Array.from({ length: 12 }, (_, i) => `The rain goes on, street after street, light after light (${i + 1}).`).join('\n\n');
const OPENING = { name: 'Narrator', is_user: false, is_system: false, extra: {}, mes: `The rain has not stopped in nine days.\n\n${filler}\n\n<say name="Mara" mood="annoyance">"You're late, Jack."</say>` };

async function open(context = PHONE) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const ctx = await browser.newContext(context);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-d', { state: 'attached' });
    if (context.isMobile) await page.evaluate(() => document.body.classList.add('phone'));
    await seedChapter(page, { messages: [OPENING], characters: CHARACTERS });
    await enterSeeded(page);
    await page.waitForSelector('.dwe-cv');
    const finger = await makeFinger(page);
    return { page, errors, close: async () => { await browser.close(); server.close(); }, ...finger };
}

const cleared = (page) => page.evaluate(() => document.body.classList.contains('dwe-clear'));
const top = (page, sel) => page.evaluate((s) => Math.round(document.querySelector(s).getBoundingClientRect().top) || 0, sel);
const seen = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); const c = getComputedStyle(el); return c.display !== 'none' && c.visibility !== 'hidden' && Number(c.opacity) > 0.01; }, sel);
const settle = (page) => page.waitForTimeout(450);    // longer than the slide
const PARTS = ['#top-bar', '#top-settings-holder', '#dwe-d', '.dwe-ch-head', '.dwe-cv'];

test('clear view: three taps in Doom Scroll slide everything but the chat away, smoothly, and three more bring it back', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        const chatTop = await top(page, '.dwe-ch-scroll');
        assert.ok(chatTop > 60, `the chat starts under both bars (${chatTop})`);
        for (const sel of PARTS) assert.equal(await seen(page, sel), true, `${sel} is up to start`);

        await t.knock(200, 300);
        assert.equal(await cleared(page), true);
        await page.waitForTimeout(110);
        const midway = await top(page, '.dwe-ch-scroll');
        assert.ok(midway > 0 && midway < chatTop, `the chat grows into the room as the bars go, not all at once (${midway} of ${chatTop})`);
        await settle(page);
        assert.equal(await top(page, '.dwe-ch-scroll'), 0, 'the chat has the whole top of the screen');
        for (const sel of PARTS) assert.equal(await seen(page, sel), false, `${sel} has gone`);
        assert.equal(await seen(page, '.dwe-ch-compose'), true, 'the message box stays');
        const boxBottom = await page.evaluate(() => Math.round(document.querySelector('.dwe-ch-compose').getBoundingClientRect().bottom));
        assert.equal(boxBottom, 760, 'at the foot of the screen');
        assert.equal(await page.evaluate(() => document.body.classList.contains('dwe-clearing')), false, 'once it has slid, nothing is left sliding');

        await page.waitForTimeout(500);
        await t.knock(200, 300);
        assert.equal(await cleared(page), false);
        await page.waitForTimeout(110);
        const back = await top(page, '.dwe-ch-scroll');
        assert.ok(back > 0 && back < chatTop, `and slides back the same way (${back})`);
        await settle(page);
        assert.equal(await top(page, '.dwe-ch-scroll'), chatTop, 'everything is where it was');
        for (const sel of PARTS) assert.equal(await seen(page, sel), true, `${sel} is back`);
        assert.equal(await page.evaluate(() => { const m = document.querySelector('#dwe-d .dwe-d-menu'); return !!m && !m.hidden; }), false, 'and no menu came up');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('clear view: Escape and the phone\'s Back bring it back, and the open ⋯ options are shut when it clears', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.tap('.dwe-ch-menu');
        await page.waitForSelector('.dwe-ch-options:not([hidden])');
        await page.waitForTimeout(500);
        const spot = await page.evaluate(() => { 
            const view = document.querySelector('.dwe-ch-scroll').getBoundingClientRect();
            for (let y = Math.ceil(view.top) + 8; y < view.bottom - 8; y += 8) {
                const el = document.elementFromPoint(200, y);
                if (el && !el.closest('button, a, [data-action]') && getComputedStyle(el).cursor !== 'pointer') return y;
            }
            return 0;
        });    // on words of the chat that is left under the options
        assert.ok(spot, 'some of the chat shows under the options');
        await t.knock(200, spot);
        assert.equal(await cleared(page), true);
        assert.equal(await page.locator('.dwe-ch-options:not([hidden])').count(), 0, 'the options went with the bar');
        await settle(page);
        await page.keyboard.press('Escape');
        assert.equal(await cleared(page), false);
        assert.equal(await page.evaluate(() => !!document.querySelector('#dwe-root .dwe-chapter')), true, 'and Escape did nothing else');

        await settle(page);
        await t.knock(200, 420);
        assert.equal(await cleared(page), true);
        await settle(page);
        await page.goBack({ waitUntil: 'commit' });
        await page.waitForFunction(() => !document.body.classList.contains('dwe-clear'));
        assert.equal(await page.evaluate(() => !!document.querySelector('#dwe-root .dwe-chapter')), true, 'Back brought it back and stayed on the chapter');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('clear view: with the D menu open, three taps only put the menu away', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.tap('#dwe-d .dwe-d-button');
        await page.waitForSelector('#dwe-d .dwe-d-menu:not([hidden])');
        await t.knock(150, 420);
        await page.waitForTimeout(100);
        assert.equal(await page.locator('#dwe-d .dwe-d-menu:not([hidden])').count(), 0);
        assert.equal(await cleared(page), false, 'the first tap put the menu away, and the rest did not clear the screen');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('clear view: on a wide screen Cast View slides into its side, and leaving Doom Scroll brings everything back', { skip }, async () => {
    const t = await open(DESK);
    const { page } = t;
    try {
        const chatLeft = await page.evaluate(() => Math.round(document.querySelector('.dwe-ch-scroll').getBoundingClientRect().left));
        assert.ok(chatLeft > 100, 'Cast View is the column beside the chat');
        await t.knock(700, 400);
        await settle(page);
        assert.equal(await cleared(page), true);
        assert.equal(await page.evaluate(() => Math.round(document.querySelector('.dwe-ch-scroll').getBoundingClientRect().left) || 0), 0, 'the chat takes the column\'s room');
        assert.equal(await top(page, '.dwe-ch-scroll'), 0);

        // something else takes Doom Scroll's place: everything is back when it returns
        await page.evaluate(() => { document.body.classList.add('dwe-clear'); });
        await page.keyboard.press('Escape');
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d .dwe-d-item[data-do="settings"]');
        await page.waitForSelector('.dwe-set-row');
        await page.evaluate(() => { document.body.classList.add('dwe-clear'); });    // as if it had been left cleared
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d .dwe-d-item[data-do="back"]');
        await page.waitForSelector('.dwe-chapter .dwe-cv');
        assert.equal(await cleared(page), false, 'a change of screen takes the cleared view with it');
        assert.equal(await seen(page, '#top-bar'), true);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
