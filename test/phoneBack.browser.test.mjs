/**
 * The phone's Back button (src/phoneBack.js) in a real browser, pressed
 * as the browser's own Back (Playwright's goBack, which is the browser
 * walking its history, not the page calling history.back()): it closes
 * what is open, leads back to the chat in play, stays there (or asks once
 * and then leaves, when set to), and brings Doom Scroll back over
 * SillyTavern's own screen. A desk keeps the browser's own Back. Over the stand-in
 * SillyTavern (test/support/standIn.mjs). Skipped when Playwright isn't
 * installed. The parts that need no page are in test/phoneBack.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';
import { makeFinger } from './support/touch.mjs';
import { DEPTH } from '../src/phoneBack.js';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };
const DESK = { viewport: { width: 1280, height: 800 } };
const OPENING = { name: 'Narrator', is_user: false, is_system: false, extra: {}, mes: 'The rain has not stopped in nine days.' };

async function open({ context = PHONE, settings = null } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const ctx = await browser.newContext(context);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(`${server.url}/before.html`).catch(() => {});    // a page the tab was on before SillyTavern: where leaving lands
    const before = page.url();
    await page.goto(server.url);
    await page.waitForSelector('#dwe-d', { state: 'attached' });
    if (context.isMobile) await page.evaluate(() => document.body.classList.add('phone'));
    await seedChapter(page, { messages: [OPENING] });
    if (settings) await page.evaluate((s) => { Object.assign(window.settings.doomsWorldEngine, s); }, settings);
    await enterSeeded(page);
    const finger = context.hasTouch ? await makeFinger(page) : null;
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, close, before, finger };
}

const step = (page) => page.evaluate(() => (history.state && history.state.dweBack) || 0);
const title = (page) => page.evaluate(() => { const h = document.querySelector('#dwe-root .dwe-title'); return h ? h.textContent : ''; });
const onChapter = (page) => page.evaluate(() => !!document.querySelector('#dwe-root .dwe-chapter') && document.body.classList.contains('dwe-open'));
const menuUp = (page) => page.evaluate(() => { const m = document.querySelector('#dwe-d .dwe-d-menu'); return !!m && !m.hidden; });
const toasts = (page) => page.evaluate(() => window.toasts.map(t => t.text));
/** The browser's own Back, and a moment for the page to hear it. */
async function back(page) {
    await page.goBack({ waitUntil: 'commit' });
    await page.waitForTimeout(150);
}

test('phone Back: closes the D menu, stays in the chat, and leads back to the chat from Worlds', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        assert.equal(await onChapter(page), true);
        assert.equal(await step(page), DEPTH, 'the taps that opened the chapter put the steps on');

        await page.tap('#dwe-d .dwe-d-button');
        await page.waitForFunction(() => { const m = document.querySelector('#dwe-d .dwe-d-menu'); return m && !m.hidden; });
        await page.waitForTimeout(450);    // the menu takes no press for a moment after it opens
        await back(page);
        assert.equal(await menuUp(page), false, 'Back puts the D menu away');
        assert.equal(await onChapter(page), true, 'and only that');

        // with nothing left to close, Back in the chat does nothing (Dazia: "default to do nothing")
        await back(page);
        assert.equal(await onChapter(page), true, 'still in the chat');
        assert.deepEqual(await toasts(page), [], 'and nothing is said');
        assert.notEqual(page.url(), t.before, 'still on SillyTavern');

        // from Worlds, with the chapter still in play, Back leads straight back to the chat
        await page.tap('#dwe-d .dwe-d-button');
        await page.waitForTimeout(450);
        await page.tap('#dwe-d .dwe-d-item:has-text("Worlds")');
        await page.waitForSelector('#dwe-root .dwe-worlds-stage');
        await back(page);
        await page.waitForFunction(() => !!document.querySelector('#dwe-root .dwe-chapter'));
        assert.equal(await onChapter(page), true, 'Worlds to the chat');

        // and from SillyTavern's own screen too
        await page.tap('#dwe-d .dwe-d-button');
        await page.waitForTimeout(450);
        await page.tap('#dwe-d [data-do="own"]');
        await page.waitForFunction(() => !document.body.classList.contains('dwe-open'));
        await back(page);
        await page.waitForFunction(() => document.body.classList.contains('dwe-open'));
        assert.equal(await onChapter(page), true, 'SillyTavern\'s own screen to Doom Scroll');
        assert.notEqual(page.url(), t.before);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('phone Back: set to leave, Back in the chat asks once, and then leaves', { skip }, async () => {
    const t = await open({ settings: { gestures: { inChat: 'leave' } } });
    const { page } = t;
    try {
        assert.equal(await onChapter(page), true);
        await back(page);
        assert.deepEqual(await toasts(page), ['Press Back again to leave SillyTavern.'], 'it asks once');
        assert.equal(await step(page), 0, 'and the steps are walked back over');
        assert.equal(await onChapter(page), true, 'nothing else changed');

        // a tap meanwhile puts the steps back on: Back asks again rather than leaving
        await page.tap('#dwe-root .dwe-ch-messages');
        assert.equal(await step(page), DEPTH);
        await back(page);
        assert.equal((await toasts(page)).length, 2, 'it asks again');
        assert.notEqual(page.url(), t.before);

        await page.goBack({ waitUntil: 'commit' });
        assert.equal(page.url(), t.before, 'the next Back leaves');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('phone Back: in a chapter, Back closes a side page and the options before leading away', { skip }, async () => {
    const t = await open();
    const { page, finger } = t;
    try {
        // Cast View brought in as the whole screen by a swipe: Back puts it away and stays in the chapter
        await finger.drag(60, 300, 300, 300);
        await page.waitForTimeout(400);
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-cv').dataset.slide || ''), 'open');
        await back(page);
        await page.waitForTimeout(350);
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-cv').dataset.slide || ''), '', 'Back puts the side page away');
        assert.equal(await onChapter(page), true);

        // the chapter's options: Back closes them
        await page.tap('.dwe-ch-menu');
        assert.equal(await page.evaluate(() => !document.querySelector('.dwe-ch-options').hidden), true);
        await back(page);
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-ch-options').hidden), true, 'Back closes the options');
        assert.equal(await onChapter(page), true);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('phone Back: from a Settings section Back leads to the chat; switched off, Back leaves at once', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.tap('#dwe-d .dwe-d-button');
        await page.waitForTimeout(450);
        await page.tap('#dwe-d .dwe-d-item:has-text("Settings")');
        await page.tap('.dwe-set-row[data-section="phone"]');
        await page.waitForSelector('.dwe-setting-back');
        assert.ok((await page.textContent('.dwe-setting-back .dwe-setting-status')).startsWith('On.'));
        assert.match(await page.textContent('.dwe-setting-inchat'), /does nothing/, 'in the chat it starts on doing nothing');
        await page.tap('.dwe-setting-back [data-action="gesture-inchat-leave"]');
        assert.match(await page.textContent('.dwe-setting-inchat'), /next press leaves/);
        assert.equal(await page.evaluate(() => window.settings.doomsWorldEngine.gestures.inChat), 'leave');
        await page.tap('.dwe-setting-back [data-action="gesture-inchat-stay"]');
        await back(page);
        await page.waitForFunction(() => !!document.querySelector('#dwe-root .dwe-chapter'));
        assert.equal(await onChapter(page), true, 'a section to the chat');
        await page.tap('#dwe-d .dwe-d-button');
        await page.waitForTimeout(450);
        await page.tap('#dwe-d .dwe-d-item:has-text("Settings")');
        await page.tap('.dwe-set-row[data-section="phone"]');
        await page.tap('.dwe-setting-back [data-action="gesture-back"]');
        assert.ok((await page.textContent('.dwe-setting-back .dwe-setting-status')).startsWith('Switched off.'));
        await page.waitForTimeout(200);
        assert.equal(await step(page), 0, 'switching it off walks our steps back over');
        await page.tap('.dwe-setting-back .dwe-setting-status');
        assert.equal(await step(page), 0, 'and taps put none back');
        await page.goBack({ waitUntil: 'commit' });
        assert.equal(page.url(), t.before, 'Back leaves, as the browser does by itself');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('phone Back: a desk keeps the browser\'s own Back', { skip }, async () => {
    const t = await open({ context: DESK });
    const { page } = t;
    try {
        assert.equal(await onChapter(page), true);
        assert.equal(await step(page), 0, 'no steps of ours with a mouse');
        await page.goBack({ waitUntil: 'commit' });
        assert.equal(page.url(), t.before);
    } finally { await t.close(); }
});
