/**
 * The chapter list in a real browser, over the stand-in SillyTavern with a
 * working chat (test/support/standIn.mjs): the rows, Continue, editing a
 * summary, finishing and reopening, a finished chapter opened to read, and
 * a new chapter finishing the open one. Skipped when Playwright isn't
 * installed. test/realSillyTavern.test.mjs does the parts that lean on
 * SillyTavern itself in a real one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const OPENING = { name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped in nine days.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>', extra: {} };
const FILE = 'The deal - ch_test00001';

/** A browser on the stand-in with one started chapter, and the app open on its story. */
async function open({ messages = [OPENING], phone = false, at = 'story' } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages });
    await page.click('#dwe-menu-open');
    await page.click('.dwe-item-open:has-text("Night City")');
    await page.click('.dwe-item-open:has-text("Escrow")');
    if (at === 'story') {
        await page.click('.dwe-item-open:has-text("Jack")');
        await page.waitForSelector('.dwe-toc-row');
    }
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

/** The saved chapters of the seeded story, as the world's file has them. */
const saved = (page, ids) => page.evaluate((file) => JSON.parse(files[file]).campaigns[0].stories[0].chapters, `dwe-world-${ids.world}.json`);
const count = (page, sel) => page.locator(sel).count();
/** The words of one element as written (not as a style may capitalise them), a space between each piece. */
const rowText = (page, sel) => page.locator(sel).evaluate((el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const parts = [];
    while (walk.nextNode()) { const t = walk.currentNode.nodeValue.replace(/\s+/g, ' ').trim(); if (t) parts.push(t); }
    return parts.join(' ');
});
const logged = (page, what) => page.evaluate((w) => log.filter(l => l.startsWith(w)), what);

test('chapter list: Continue, a summary, finishing, reading the finished chapter, and reopening it', { skip }, async () => {
    const t = await open({ at: 'campaign' });
    const { page, ids } = t;
    try {
        // the campaign's screen leads with the chapter that is open
        assert.match(await rowText(page, '.dwe-toc-continue'), /Where you left off The deal Chapter 1 of "Jack".*Continue/);
        await page.click('.dwe-toc-continue-go');
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        assert.equal(await page.evaluate(() => stctx.name1), 'Jack', 'the chapter is in play');
        assert.equal(await count(page, '.dwe-ch-reading'), 0);

        // its story: one row, the open one
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-toc-row');
        assert.equal(await count(page, '.dwe-toc-row'), 1);
        assert.equal(await rowText(page, '.dwe-toc-here'), '1 The deal No summary yet Last played today · as Jack Continue Edit Finish');
        assert.equal(await count(page, '.dwe-toc-continue'), 0, 'the row says it; no second button');
        assert.ok((await saved(page, ids))[0].playedAt > 1, 'opening it was kept as when it was last played');

        // a summary, typed in
        await page.click('.dwe-toc-here >> text=Edit');
        await page.fill('form[data-action=toc-edit-save] input[name=summary]', 'Jack is late to meet Mara.');
        await page.fill('form[data-action=toc-edit-save] input[name=title]', 'The deal in the rain');
        await page.click('form[data-action=toc-edit-save] >> text=Save');
        await page.waitForSelector('.dwe-toc-sum:has-text("Jack is late to meet Mara.")');
        assert.equal(await page.textContent('.dwe-toc-here .dwe-item-name'), 'The deal in the rain');
        assert.deepEqual((await saved(page, ids)).map(ch => [ch.title, ch.summary, ch.status]), [['The deal in the rain', 'Jack is late to meet Mara.', 'open']]);

        // Finish asks first, and "Keep playing" changes nothing
        await page.click('.dwe-toc-here >> text=Finish');
        assert.match(await page.textContent('.dwe-toc-ask'), /Finish "The deal in the rain"\? It stays in this list to read, and can no longer be played\./);
        await page.click('text=Keep playing');
        assert.equal(await count(page, '.dwe-toc-here'), 1);
        assert.equal((await saved(page, ids))[0].status, 'open');

        // finishing: the row is locked, SillyTavern's chat is closed and the person's own name is back
        await page.click('.dwe-toc-here >> text=Finish');
        await page.fill('form[data-action=toc-finish-save] input[name=summary]', 'Mara takes the case.');
        await page.click('text=Finish without a note');
        await page.waitForSelector('.dwe-toc-done');
        assert.equal(await count(page, '.dwe-toc-here'), 0);
        assert.equal(await rowText(page, '.dwe-toc-done'), '1 The deal in the rain Finished Mara takes the case. Last played today · as Jack Read Edit Reopen');
        const done = (await saved(page, ids))[0];
        assert.equal(done.status, 'ended');
        assert.ok(done.endedAt > 1);
        assert.deepEqual(await logged(page, 'close'), ['close'], 'its chat was closed in SillyTavern');
        assert.equal(await page.evaluate(() => stctx.name1), 'Dazia');
        assert.equal(await page.evaluate(() => stctx.chat.length), 0);
        assert.equal(await page.evaluate(() => prompts['dwe-narrator'].text), '', 'and nothing of the chapter is left in the prompt');

        // reading it: from its file, never as SillyTavern's chat; no box, no buttons on a message
        await page.click('.dwe-toc-done .dwe-toc-main');
        await page.waitForSelector('.dwe-chapter.dwe-ch-reading');
        assert.deepEqual(await logged(page, 'read'), [`read ${FILE}`]);
        assert.equal(await page.evaluate(() => stctx.chat.length), 0, 'SillyTavern has no chat open');
        assert.equal(await page.evaluate(() => stctx.name1), 'Dazia');
        assert.match(await page.textContent('.dwe-ch-title'), /The deal in the rain\s*Finished/);
        assert.equal(await page.textContent('.dwe-msg .dwe-nar .dwe-row-text'), 'The rain has not stopped in nine days.');
        assert.equal(await page.textContent('.dwe-msg .dwe-say .dwe-row-text'), '"You\'re late, Jack."');
        assert.equal(await count(page, '.dwe-ch-box'), 0, 'no message box');
        assert.equal(await count(page, '.dwe-ch-send'), 0);
        assert.equal(await page.locator('.dwe-msg-foot button:visible').count(), 0, 'no edit, delete, swipe or regenerate');
        assert.match(await page.textContent('.dwe-ch-closed'), /This chapter is finished\. You can read it here, but not add to it or change it\./);
        await page.keyboard.type('hello');
        await page.keyboard.press('Enter');
        assert.deepEqual(await logged(page, 'generate'), [], 'nothing typed here reaches the model');

        // SillyTavern opening that chat by itself puts nothing in play either
        await page.evaluate(async (file) => { await stctx.openCharacterChat(file); }, FILE);
        assert.equal(await page.evaluate(() => stctx.name1), 'Dazia');
        assert.equal(await page.isVisible('#dwe-back'), false);
        assert.equal(await count(page, '.dwe-chapter.dwe-ch-reading'), 1, 'and the chapter being read stays up');
        await page.evaluate(async () => { await stctx.closeChat(); });

        // back, and a mistaken Finish undone: with no chapter open, Reopen puts it back in play
        await page.click('.dwe-ch-closed >> text=Back to the chapters');
        await page.waitForSelector('.dwe-toc-done');
        await page.click('.dwe-toc-done >> text=Reopen');
        await page.waitForSelector('.dwe-toc-here');
        assert.deepEqual((await saved(page, ids)).map(ch => [ch.status, ch.endedAt]), [['open', 0]]);
        await page.click('.dwe-toc-here .dwe-toc-main');
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        assert.equal(await count(page, '.dwe-ch-reading'), 0);
        assert.equal(await page.evaluate(() => stctx.name1), 'Jack');
        assert.equal(await page.evaluate(() => stctx.chat.length), 1);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('chapter list: starting a chapter finishes the open one, which then cannot be reopened', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await page.click('text=+ Start chapter');
        await page.waitForSelector('form[data-action=chapter-start]');
        assert.match(await page.textContent('.dwe-toc-note'), /This finishes "The deal", the chapter open now\. It stays in its list to read\./);
        await page.fill('form[data-action=chapter-start] input[name=title]', 'Owed');
        await page.fill('form[data-action=chapter-start] textarea[name=opening]', 'Morning, and the rain again.');
        await page.click('form[data-action=chapter-start] >> text=Start chapter');
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        assert.equal(await page.textContent('.dwe-ch-title'), 'Owed');

        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-toc-here');
        assert.deepEqual((await saved(page, ids)).map(ch => [ch.title, ch.status]), [['The deal', 'ended'], ['Owed', 'open']]);
        assert.equal(await count(page, '.dwe-toc-row'), 2);
        assert.match(await rowText(page, '.dwe-toc-row:nth-child(1)'), /^1 The deal Finished .* Read Edit$/, 'in order, the finished one first, with no Reopen while another is open');
        assert.match(await rowText(page, '.dwe-toc-row:nth-child(2)'), /^2 Owed No summary yet Last played today · as Jack Continue Edit Finish$/);

        // the finished one opens to read while the other stays SillyTavern's chat, in play
        await page.click('.dwe-toc-done .dwe-toc-main');
        await page.waitForSelector('.dwe-chapter.dwe-ch-reading');
        assert.equal(await page.textContent('.dwe-msg .dwe-nar .dwe-row-text'), 'The rain has not stopped in nine days.');
        assert.equal(await page.evaluate(() => stctx.chat[0].mes), 'Morning, and the rain again.', 'SillyTavern still holds the open chapter');
        assert.equal(await page.evaluate(() => stctx.name1), 'Jack');
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-toc-here');

        // in the campaign's other story, the open chapter is one button away, and a chapter started there says what it finishes
        await page.click('.dwe-crumb:has-text("Escrow")');
        await page.click('text=+ New story');
        await page.fill('form[data-action=story-start] input[name=name]', 'Mara');
        await page.click('form[data-action=story-start] button[value=only]');    // made, not started: the open chapter stays open
        await page.click('.dwe-item-open:has-text("Mara")');
        await page.waitForSelector('.dwe-toc-continue');
        assert.match(await rowText(page, '.dwe-toc-continue'), /Open in another story Owed Chapter 2 of "Jack".*Continue/);
        await page.click('text=+ Start chapter');
        assert.match(await page.textContent('.dwe-toc-note'), /This finishes "Owed" in the story "Jack", the chapter open now\./);
        await page.click('.dwe-toc-continue-go');
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        assert.equal(await page.textContent('.dwe-ch-title'), 'Owed');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('chapter list: a long finished chapter is read from its start, a page at a time, on a phone too', { skip }, async () => {
    const messages = Array.from({ length: 95 }, (_, i) => (i % 2
        ? { name: 'Jack', is_user: true, is_system: false, mes: `I count ${i}.`, extra: {} }
        : { name: 'Narrator', is_user: false, is_system: false, mes: `Line ${i} of the night.`, extra: {}, swipe_id: 0, swipes: [`Line ${i} of the night.`, 'Another way.'] }));
    const t = await open({ messages, phone: true });
    const { page, ids } = t;
    try {
        // the rows fit a phone
        assert.equal(await page.evaluate(() => { const r = document.getElementById('dwe-root'); return r.scrollWidth <= r.clientWidth; }), true, 'nothing runs off the side');
        assert.equal(await page.evaluate(() => { const go = document.querySelector('.dwe-toc-here .dwe-toc-go').getBoundingClientRect(); return go.right <= innerWidth && go.width > 0; }), true);

        await page.click('.dwe-toc-here >> text=Finish');
        await page.click('text=Finish without a note');
        await page.waitForSelector('.dwe-toc-done');
        assert.equal((await saved(page, ids))[0].summary, '', 'a summary is not asked for');

        await page.click('.dwe-toc-done .dwe-toc-main');
        await page.waitForSelector('.dwe-chapter.dwe-ch-reading');
        const drawn = () => page.evaluate(() => [...document.querySelectorAll('.dwe-ch-messages > .dwe-msg')].map(a => Number(a.dataset.i)));
        assert.deepEqual(await drawn(), Array.from({ length: 40 }, (_, i) => i), 'the first page, from the first message');
        assert.equal(await page.textContent('.dwe-ch-shown'), 'Showing the first 40 of 95 messages.');
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-ch-scroll').scrollTop), 0, 'and it starts at the top');
        assert.equal(await page.locator('.dwe-msg-foot button:visible').count(), 0, 'no version arrows on a message with several versions');

        await page.click('.dwe-ch-later');
        assert.equal((await drawn()).length, 80);
        assert.equal(await page.textContent('.dwe-ch-shown'), 'Showing the first 80 of 95 messages.');
        await page.click('.dwe-ch-later');
        assert.equal((await drawn()).length, 95);
        assert.equal(await page.isVisible('.dwe-ch-later'), false, 'nothing more to show');
        assert.equal(await page.isVisible('.dwe-ch-shown'), false);
        assert.equal(await page.textContent('.dwe-ch-messages > .dwe-msg:last-child .dwe-row-text'), 'Line 94 of the night.');
        assert.deepEqual(await logged(page, 'generate'), []);
        assert.deepEqual(await logged(page, 'delete'), []);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
