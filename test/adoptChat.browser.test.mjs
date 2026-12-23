/**
 * Making the open SillyTavern chat a chapter, in a real browser over the
 * stand-in SillyTavern (test/support/standIn.mjs): the D button's line,
 * the screen, the copy, and the chapter opening in Doom Scroll. Skipped
 * when Playwright isn't installed. test/realSillyTavern.test.mjs does it in
 * a real SillyTavern.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const CHAT = [
    { name: 'Seraphina', is_user: false, is_system: false, mes: 'The forest is quiet tonight.', swipes: ['The forest is quiet tonight.', 'Owls call.'], swipe_id: 0, extra: {}, send_date: 'December 1, 2026 9:00pm' },
    { name: 'Jack', is_user: true, is_system: false, mes: 'I light a fire.', extra: {}, send_date: 'December 1, 2026 9:01pm' },
    { name: 'Seraphina', is_user: false, is_system: false, mes: '<say name="Mara">"Put that out."</say>', extra: {}, send_date: 'December 1, 2026 9:02pm' },
];

const count = (page, sel) => page.locator(sel).count();

test('the open chat becomes a chapter: the D button, the screen, the copy, Doom Scroll', { skip }, async () => {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await page.goto(server.url);
        await page.waitForSelector('#dwe-d .dwe-d-button');
        const ids = await seedChapter(page);

        // with no chat open, the D button doesn't offer it
        await page.click('#dwe-d .dwe-d-button');
        assert.equal(await count(page, '[data-do=adopt]'), 0);
        await page.click('#dwe-d .dwe-d-button');

        // an ordinary chat with Seraphina, open in SillyTavern
        await page.evaluate((lines) => {
            stctx.chatId = 'Seraphina - 2026-12-01';
            stctx.chatMetadata = { note_prompt: 'Keep it moody.', variables: { x: 1 } };
            stctx.chat.push(...structuredClone(lines));
        }, CHAT);
        await page.click('#dwe-d .dwe-d-button');
        assert.equal(await page.textContent('[data-do=adopt]'), 'Make this chat a chapter');
        await page.click('[data-do=adopt]');
        await page.waitForSelector('form[data-action=adopt-save]');
        assert.match(await page.textContent('.dwe-head'), /Make this chat a chapter\s*"Seraphina - 2026-12-01" with Seraphina, 3 messages/);
        assert.match(await page.textContent('form[data-action=adopt-save]'), /This finishes "The deal", the chapter open in this campaign now/);
        assert.equal(await page.inputValue('select[name=place]'), `${ids.world}|${ids.campaign}|${ids.story}`);

        // nobody picked: refused, and nothing written
        await page.fill('input[name=title]', 'By the fire');
        assert.ok(await page.isChecked(`input[name=players][value=${ids.jack}]`), 'the only player character is picked already');
        await page.uncheck(`input[name=players][value=${ids.jack}]`);
        await page.click('text=Make it a chapter');
        await page.waitForSelector('.dwe-error:has-text("Pick at least one player character")');
        assert.equal(await page.inputValue('input[name=title]'), 'By the fire', 'what was typed is kept');
        await page.check(`input[name=players][value=${ids.jack}]`);
        await page.click('text=Make it a chapter');

        // it opens in Doom Scroll, with every message
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 3);
        assert.match(await page.textContent('.dwe-chapter'), /Put that out\./);
        assert.equal(await page.evaluate(() => stctx.name1), 'Jack', 'played as the picked character');

        const world = await page.evaluate((f) => JSON.parse(files[f]), `dwe-world-${ids.world}.json`);
        const chapters = world.campaigns[0].stories[0].chapters;
        assert.deepEqual(chapters.map(ch => [ch.title, ch.status]), [['The deal', 'ended'], ['By the fire', 'open']]);
        const file = await page.evaluate((f) => chats[f], chapters[1].chat);
        assert.deepEqual(file[0].chat_metadata, { dwe: { worldId: ids.world, campaignId: ids.campaign, storyId: ids.story, chapterId: chapters[1].id } }, 'only the chapter\'s own line in the header');
        assert.deepEqual(file.slice(1), CHAT, 'every message as it was, swipes included');

        // a chapter's chat is not offered again
        await page.click('#dwe-d .dwe-d-button');
        assert.equal(await count(page, '[data-do=adopt]'), 0);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});

test('a chat that changed under the screen is not copied', { skip }, async () => {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    try {
        await page.goto(server.url);
        await page.waitForSelector('#dwe-d .dwe-d-button');
        const ids = await seedChapter(page);
        await page.evaluate((lines) => { stctx.chatId = 'Seraphina - 1'; stctx.chat.push(...structuredClone(lines)); }, CHAT);
        await page.click('#dwe-d .dwe-d-button');
        await page.click('[data-do=adopt]');
        await page.waitForSelector('form[data-action=adopt-save]');
        await page.evaluate(() => { stctx.chatId = 'Seraphina - 2'; });
        await page.click('text=Make it a chapter');
        await page.waitForSelector('.dwe-error:has-text("different chat open now")');
        const world = await page.evaluate((f) => JSON.parse(files[f]), `dwe-world-${ids.world}.json`);
        assert.equal(world.campaigns[0].stories[0].chapters.length, 1, 'nothing made');

        await page.click('text=Cancel');
        assert.equal(await count(page, '#dwe-root:not([hidden]) form[data-action=adopt-save]'), 0, 'back to SillyTavern');
    } finally {
        await browser.close();
        server.close();
    }
});
