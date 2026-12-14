/**
 * Settings as a list of sections, in a real browser over the stand-in
 * SillyTavern (test/support/standIn.mjs):
 *
 *   - on a desk the list stands beside a section's page and stays in view
 *     while a long section scrolls; each row leads to its page; rows or
 *     cards, chosen here, is what the next chat wears;
 *   - on a phone the list is alone, a section is a page of its own with a
 *     crumb back to the list, and every section fits the screen.
 *
 * Skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';
import { SETTINGS_SECTIONS } from '../src/settingsSections.js';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const R = '#dwe-root ';
const row = (id) => `${R}.dwe-set-row[data-section="${id}"]`;
const SIZES = {
    desk: { viewport: { width: 1280, height: 800 } },
    narrow: { viewport: { width: 880, height: 800 } },    // a small window or a tablet held upright: under the width where the list and a section fit side by side
    phone: { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true },
};

async function open(size = 'desk') {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(SIZES[size]);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-d');
    await seedChapter(page, { messages: [{ name: 'Narrator', is_user: false, is_system: false, mes: 'Rain on the glass.', extra: {} }] });
    return { page, errors, close: async () => { await browser.close(); server.close(); } };
}

const count = (page, sel) => page.locator(sel).count();
const box = (page, sel) => page.locator(sel).first().boundingBox();    // of something that is not about to be drawn again
/** The section whose page was asked for and is up; '' for the list. */
const chosen = (page) => page.evaluate(() => { const main = document.querySelector('#dwe-root .dwe-settings'); return main && main.hasAttribute('data-chosen') ? main.dataset.section : ''; });
const pane = (page) => page.getAttribute(`${R}.dwe-set-pane`, 'data-pane');
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const scrolled = (page) => page.evaluate(() => document.getElementById('dwe-root').scrollTop);
const kept = (page) => page.evaluate(() => settings.doomsWorldEngine);

test('Settings on a desk: the list beside a section, each row leads to its page, and rows or cards is what the next chat wears', { skip }, async () => {
    const t = await open('desk');
    const { page } = t;
    try {
        await page.click('#dwe-menu-open');
        await page.click(`${R}.dwe-tab:has-text("Settings")`);
        await page.waitForSelector(`${R}.dwe-set-rail`);

        // The list, and beside it the first section, with nothing marked as the page asked for
        assert.equal(await chosen(page), '');
        assert.equal(await pane(page), 'look');
        assert.deepEqual(await page.locator(`${R}.dwe-set-row .dwe-set-name`).allTextContents(), SETTINGS_SECTIONS.map(s => s.name));
        assert.equal(await page.isVisible(`${R}.dwe-set-pane`), true);
        const rail = await box(page, `${R}.dwe-set-rail`);
        const beside = await box(page, `${R}.dwe-set-pane`);
        assert.ok(rail.x + rail.width <= beside.x, 'the list is to the left of the section');
        assert.ok(Math.abs(rail.y - beside.y) <= 2, 'and they start level');
        assert.equal(await page.isVisible(`${R}.dwe-head-row .dwe-tabs`), true);
        assert.equal(await count(page, `${R}.dwe-head-row .dwe-crumbs`), 0, 'the list is the top of Settings: no crumbs');
        assert.equal(await page.textContent(`${row('cast-chat')} .dwe-set-status`), 'Speakers marked by name and colour, in rows');
        assert.equal(await page.textContent(`${row('play')} .dwe-set-status`), 'Scene tracker on, items on, dice on');
        await page.waitForFunction(() => document.querySelector('#dwe-root .dwe-set-row[data-section="phone"] .dwe-set-status').textContent === 'The phone-lock fix is not set up yet');    // the stand-in has no server part, and the row says so once it was asked

        // Every row leads to its section, which is then the page that is up
        for (const s of SETTINGS_SECTIONS) {
            await page.click(row(s.id));
            assert.equal(await chosen(page), s.id);
            assert.equal(await pane(page), s.id);
            assert.equal(await page.textContent(`${R}.dwe-set-title`), s.name);
            assert.equal(await page.getAttribute(`${R}.dwe-set-here`, 'data-section'), s.id);
            assert.equal(await page.textContent(`${R}.dwe-title`), 'Settings');
            assert.equal(await page.isVisible(`${R}.dwe-head-row .dwe-tabs`), true, 'the tabs stay');
            assert.equal(await page.isVisible(`${R}.dwe-head-row .dwe-crumbs`), false, 'the crumbs are a narrow screen\'s');
            assert.ok(await sideways(page) <= 0, `${s.id} does not scroll sideways`);
        }

        // A long section scrolls under the top bar while the list stays in view, and another section starts at its top
        await page.click(row('phone'));
        await page.waitForSelector(`${R}[data-action="keep-check"]:not([disabled])`);    // it asks whether the server part is there, and draws the answer
        await page.evaluate(() => { const r = document.getElementById('dwe-root'); r.scrollTop = r.scrollHeight; });
        assert.ok(await scrolled(page) > 100, 'the section is longer than the screen');
        const stuck = await page.evaluate(() => document.querySelector('#dwe-root .dwe-set-row').getBoundingClientRect().top);
        assert.ok(stuck >= 56 && stuck < 200, `the list's first row is still near the top (${Math.round(stuck)})`);
        await page.click(row('cast-chat'));
        assert.equal(await scrolled(page), 0);

        // Rows or cards: chosen here, kept, said on the row, and worn by the next chat
        assert.equal(await page.isChecked(`${R}[data-action="setting-look"][value="rows"]`), true);
        await page.check(`${R}[data-action="setting-look"][value="cards"]`);
        assert.equal((await kept(page)).look, 'cards');
        assert.equal(await page.isChecked(`${R}[data-action="setting-look"][value="cards"]`), true);
        assert.equal(await page.textContent(`${row('cast-chat')} .dwe-set-status`), 'Speakers marked by name and colour, in cards');
        await page.check(`${R}[data-action="setting-marking"][value="names"]`);
        assert.equal((await kept(page)).marking, 'names');
        assert.equal(await page.textContent(`${row('cast-chat')} .dwe-set-status`), 'Speakers marked by name, in cards');
        assert.equal(await chosen(page), 'cast-chat', 'a choice keeps the section up');
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        await page.click(`${R}.dwe-close`);
        await enterSeeded(page);
        assert.equal(await count(page, `${R}.dwe-chapter.dwe-look-cards`), 1);
        assert.equal(await count(page, `${R}.dwe-chapter.dwe-look-rows`), 0);

        // Your data leads to the screens that bring things in
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d .dwe-d-item[data-do="settings"]');
        assert.equal(await chosen(page), '', 'the D button\'s "Settings" is the list');
        await page.click(row('data'));
        await page.click(`${R}.dwe-set-pane [data-action="go"]:has-text("Import a world")`);
        await page.waitForFunction(() => (document.querySelector('#dwe-root .dwe-title') || {}).textContent === 'Import a world');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('Settings under 900px wide: the list alone, a section as a page of its own with a crumb back, and every section fits a phone', { skip }, async () => {
    for (const size of ['phone', 'narrow']) {
        const t = await open(size);
        const { page } = t;
        const at = (words) => `${size}: ${words}`;
        try {
            await page.click('#dwe-menu-open');
            await page.click(`${R}.dwe-tab:has-text("Settings")`);
            await page.waitForSelector(`${R}.dwe-set-rail`);

            // The list alone: every section a row big enough for a finger, none lit, no section showing
            assert.equal(await chosen(page), '');
            assert.equal(await page.isVisible(`${R}.dwe-set-pane`), false, at('no section is showing'));
            assert.equal(await page.isVisible(`${R}.dwe-title`), true);
            const rows = await page.evaluate(() => [...document.querySelectorAll('#dwe-root .dwe-set-row')].map((el) => { const r = el.getBoundingClientRect(); const c = getComputedStyle(el); return { tall: r.height, in: r.left >= 0 && r.right <= innerWidth, lit: c.boxShadow !== 'none' }; }));
            assert.equal(rows.length, 8);
            assert.ok(rows.every(r => r.tall >= 48 && r.in && !r.lit), at(`the rows: ${JSON.stringify(rows)}`));
            assert.ok(await sideways(page) <= 0, at('the list does not scroll sideways'));

            for (const s of SETTINGS_SECTIONS) {
                await page.click(row(s.id));
                assert.equal(await chosen(page), s.id);
                assert.equal(await page.isVisible(`${R}.dwe-set-rail`), false, at(`${s.id}: the list is away`));
                assert.equal(await page.isVisible(`${R}.dwe-head-row .dwe-tabs`), false, at(`${s.id}: the crumbs stand in the tabs' place`));
                assert.deepEqual(await page.locator(`${R}.dwe-head-row .dwe-crumb`).allTextContents(), ['Settings', s.name]);
                assert.equal(await page.isVisible(`${R}.dwe-title`), false, at(`${s.id}: the section's own name is the title`));
                assert.equal(await page.textContent(`${R}.dwe-set-title`), s.name);
                assert.equal(await scrolled(page), 0, at(`${s.id}: it starts at its top`));
                assert.ok(await sideways(page) <= 0, at(`${s.id} does not scroll sideways`));
                const over = await page.evaluate(() => [...document.querySelectorAll('#dwe-root .dwe-set-pane *')].filter(el => el.offsetWidth > 0 && el.getBoundingClientRect().right > innerWidth + 0.5).map(el => el.className || el.tagName));
                assert.deepEqual(over, [], at(`${s.id}: nothing runs off the side`));
                await page.click(`${R}.dwe-head-row button.dwe-crumb:has-text("Settings")`);
                assert.equal(await chosen(page), '', at(`${s.id}: the crumb leads back to the list`));
                assert.equal(await page.isVisible(`${R}.dwe-set-rail`), true);
            }

            // Escape and the ✕ still put Settings away from inside a section
            await page.click(row('play'));
            await page.click(`${R}.dwe-close`);
            await page.waitForFunction(() => !document.body.classList.contains('dwe-open'));
            assert.deepEqual(t.errors, [], size);
        } finally { await t.close(); }
    }
});
