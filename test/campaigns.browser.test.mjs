/**
 * A world's campaign cards in a real browser, over the stand-in
 * SillyTavern page: making, editing and deleting a campaign through the
 * cards and their form, and the row of cards on a phone. Skipped when
 * Playwright isn't installed.
 *
 * The world is put straight into the stand-in's files and the test goes
 * to its screen by route, so nothing here depends on how the Worlds screen
 * above it looks.
 *
 * With DWE_ST_DIR set (test/support/realSt.mjs) the last test does the
 * same on a phone-sized screen inside a real SillyTavern, where its own
 * page-wide styles and touch rules are in play.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { serveStandIn, ROOT } from './support/standIn.mjs';
import { findChromium, wanted, startSillyTavern, openSillyTavern } from './support/realSt.mjs';
import { makeMockModel } from './support/mockModel.mjs';
import { ICONS, iconOf } from '../src/icons.js';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-${name}.png`) });

const WORLD = 'w_cards00001';
const ids = { escrow: 'c_cards00001', crown: 'c_cards00002' };
const story = (id, name, chapters) => ({ id, name, about: '', lorebooks: [], createdAt: 1, chapters: chapters.map((title, i) => ({ id: `ch_${id.slice(2)}${i}`, title, players: [], chat: `${title} - x`, startedAt: 1 })) });
/** "Escrow" is as a file from before symbols has it: no `icon` at all. */
const world = (campaigns = [
    { id: ids.escrow, name: 'Escrow', about: 'A deal gone sideways, and the long way back to even.', lorebooks: [], createdAt: 1, stories: [story('s_cards00001', 'Jack', ['The drop', 'What is owed'])] },
    { id: ids.crown, name: 'Paper Crown', icon: 'crown', about: '', lorebooks: [], createdAt: 2, stories: [] },
]) => ({ v: 1, id: WORLD, name: 'Night City', about: 'Rain, neon and debt.', lorebooks: [], createdAt: 1, updatedAt: 1, openings: [], campaigns });

/** The first line of a symbol's drawing, to tell which one a card or a choice shows. */
const lineOf = (id) => iconOf(id).body.match(/ d="([^"]+)"/)[1];

/** Asks the app to go to a screen, as a button on any screen would: a button carrying the route, pressed once. */
const goTo = (page, route) => page.evaluate((r) => {
    const b = document.createElement('button');
    b.dataset.action = 'go';
    b.dataset.route = JSON.stringify(r);
    document.getElementById('dwe-root').append(b);
    b.click();
}, route);

/** A finger dragged across the screen: real touches, so the browser decides what they scroll, as it does under a thumb. */
async function swipe(page, x0, y0, x1, y1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= 12; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 12, y: y0 + (y1 - y0) * i / 12 }] });
        await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(700);    // the glide after the finger lifts
    await cdp.detach();
}

const PHONE = { viewport: { width: 390, height: 780 }, deviceScaleFactor: Math.max(SCALE, 2), isMobile: true, hasTouch: true };
const FIVE = () => world([
    { id: ids.escrow, name: 'Escrow', icon: 'briefcase', about: 'A deal gone sideways, and the long way back to even.', stories: [story('s_cards00001', 'Jack', ['The drop', 'What is owed'])] },
    { id: ids.crown, name: 'Paper Crown', icon: 'crown', about: '', stories: [] },
    { id: 'c_cards00003', name: 'The Long Dark of Kessler Street, and what came after it for everyone below the fortieth floor', icon: 'moon', about: 'Nine days of rain. '.repeat(40), stories: [story('s_cards00003', 'Mara', ['One'])] },
    { id: 'c_cards00004', name: 'Bloodwine', icon: 'chalice', about: 'A court that only wakes at dusk.', stories: [] },
    { id: 'c_cards00005', name: 'Ashfall', icon: 'radiation', about: '', stories: [] },
]);

async function open(browser, context, w = world()) {
    const server = await serveStandIn();
    const page = await browser.newPage(context);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    await page.evaluate((w) => {
        files[`dwe-world-${w.id}.json`] = JSON.stringify(w);
        settings.doomsWorldEngine = { v: 1, worlds: [{ id: w.id, name: w.name, updatedAt: 1, campaigns: w.campaigns.length, stories: 0, chapters: 0 }] };
    }, w);
    await page.click('#dwe-menu-open');
    await page.waitForSelector('#dwe-root');
    await goTo(page, { level: 'world', worldId: w.id });
    await page.waitForSelector('#dwe-root .dwe-ccards');
    const saved = () => page.evaluate((id) => JSON.parse(files[`dwe-world-${id}.json`]), w.id);
    const card = (name) => page.locator('#dwe-root .dwe-ccard', { hasText: name });
    const symbolOn = (name) => card(name).locator('.dwe-ccard-symbol svg path').first().getAttribute('d');
    return { page, errors, saved, card, symbolOn, close: async () => { await page.close(); server.close(); } };
}

test('campaign cards: make one with a symbol, edit it, and delete one after being asked', { skip }, async () => {
    const browser = await chromium.launch();
    const t = await open(browser, { viewport: { width: 1280, height: 860 }, deviceScaleFactor: SCALE });
    const { page } = t;
    try {
        // The cards as they come: the old campaign wears the plain banner, and says what it holds
        assert.equal(await page.locator('#dwe-root .dwe-ccard:not(.dwe-ccard-new)').count(), 2);
        assert.equal(await t.symbolOn('Escrow'), lineOf('banner'), 'a campaign from before symbols shows the plain banner');
        assert.equal(await t.symbolOn('Paper Crown'), lineOf('crown'));
        assert.match((await t.card('Escrow').innerText()).replace(/\s+/g, ' '), /Escrow A deal gone sideways, and the long way back to even\. 1 story · 2 chapters Edit/);
        assert.match(await t.card('Paper Crown').innerText(), /No description yet\./);
        // Side by side, the same size, taller than wide
        const boxes = await page.locator('#dwe-root .dwe-ccard').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }));
        assert.equal(new Set(boxes.map(b => b.y)).size, 1, 'one row');
        assert.equal(new Set(boxes.map(b => `${b.w}x${b.h}`)).size, 1, 'all the same size');
        assert.ok(boxes[0].h > boxes[0].w * 1.3, `tall cards (${boxes[0].w} by ${boxes[0].h})`);
        assert.ok(boxes[1].x > boxes[0].x + boxes[0].w, 'side by side');
        await shot(page, 'campaign-cards');

        // A new campaign: its name, a symbol, a description
        await page.click('text=+ New campaign');
        await page.waitForSelector('#dwe-root form.dwe-cform');
        assert.equal(await page.evaluate(() => document.activeElement.name), 'name', 'ready to type the name');
        assert.equal(await page.locator('#dwe-root .dwe-ccards').count(), 0, 'the form stands in place of the cards');
        assert.equal(await page.locator('#dwe-root input[name=icon]').count(), ICONS.length);
        assert.equal(await page.locator('#dwe-root input[name=icon]:checked').getAttribute('value'), 'banner');
        await page.fill('#dwe-root .dwe-input', 'Bloodwine');
        // Any symbol can be picked from any other: one after the chosen one, one before it, the last, the first
        for (const [title, id] of [['Chalice', 'chalice'], ['Sword', 'sword'], ['Saucer', 'saucer'], ['Banner', 'banner'], ['Chalice', 'chalice']]) {
            await page.click(`#dwe-root .dwe-icon-pick[title="${title}"]`);
            assert.equal(await page.locator('#dwe-root input[name=icon]:checked').getAttribute('value'), id);
        }
        const over = await page.locator('#dwe-root .dwe-icon-pick input').evaluateAll(els => els.every(e => { const r = e.getBoundingClientRect(); const f = e.nextElementSibling.getBoundingClientRect(); return Math.abs(r.width - f.width) < 1 && Math.abs(r.height - f.height) < 1 && Math.abs(r.left - f.left) < 1 && Math.abs(r.top - f.top) < 1; }));
        assert.equal(over, true, 'each choice lies over its own picture and nothing else, the chosen one too');
        // The chosen symbol's name is shown at the end of the heading's line; the others' names are only read aloud
        const words = await page.locator('#dwe-root .dwe-icon-word').evaluateAll(els => els.filter(e => e.getBoundingClientRect().width > 2).map(e => e.textContent));
        assert.deepEqual(words, ['Chalice']);
        await page.waitForFunction(() => {    // the chosen one is marked (its edge changes colour over a moment)
            const edge = (title) => getComputedStyle(document.querySelector(`#dwe-root .dwe-icon-pick[title="${title}"] .dwe-icon-face`)).borderColor;
            return edge('Chalice') !== edge('Sword') && edge('Sword') === edge('Banner');
        });
        await page.fill('#dwe-root textarea[name=about]', 'An old kingdom under a red moon, and a court that only wakes at dusk.');
        await shot(page, 'campaign-new');
        await page.click('text=Create');
        await page.waitForSelector('#dwe-root .dwe-ccard:has-text("Bloodwine")');
        assert.equal(await t.symbolOn('Bloodwine'), lineOf('chalice'));
        let file = await t.saved();
        assert.deepEqual(file.campaigns.map(c => [c.name, c.icon]), [['Escrow', ''], ['Paper Crown', 'crown'], ['Bloodwine', 'chalice']]);
        assert.equal(file.campaigns[2].about, 'An old kingdom under a red moon, and a court that only wakes at dusk.');
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.worlds.map(w => w.campaigns)), [3], 'the short list of worlds counts it');

        // Just a name and Enter still makes one, with the plain banner
        await page.click('text=+ New campaign');
        await page.fill('#dwe-root .dwe-input', 'Quick');
        await page.keyboard.press('Enter');
        await page.waitForSelector('#dwe-root .dwe-ccard:has-text("Quick")');
        assert.equal(await t.symbolOn('Quick'), lineOf('banner'));
        // Escape leaves the form without making anything
        await page.click('text=+ New campaign');
        await page.fill('#dwe-root .dwe-input', 'Never mind');
        await page.keyboard.press('Escape');
        await page.waitForSelector('#dwe-root .dwe-ccards');
        assert.equal((await t.saved()).campaigns.length, 4);

        // Edit: the form holds what the campaign has; the arrow keys move through the symbols
        await t.card('Bloodwine').locator('.dwe-ccard-edit').click();
        await page.waitForSelector('#dwe-root form.dwe-cform');
        assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Edit campaign', 'an edit starts at its heading, not in a box');
        await page.keyboard.press('Escape');    // Escape there closes the form, not the whole app
        await page.waitForSelector('#dwe-root .dwe-ccards');
        await t.card('Bloodwine').locator('.dwe-ccard-edit').click();
        await page.waitForSelector('#dwe-root form.dwe-cform');
        assert.equal(await page.inputValue('#dwe-root input[name=name]'), 'Bloodwine');
        assert.equal(await page.inputValue('#dwe-root textarea[name=about]'), 'An old kingdom under a red moon, and a court that only wakes at dusk.');
        assert.equal(await page.locator('#dwe-root input[name=icon]:checked').getAttribute('value'), 'chalice');
        await page.focus('#dwe-root input[name=icon]:checked');
        await page.keyboard.press('ArrowRight');
        const next = ICONS[ICONS.findIndex(i => i.id === 'chalice') + 1].id;
        assert.equal(await page.locator('#dwe-root input[name=icon]:checked').getAttribute('value'), next, 'the next symbol along');
        await page.fill('#dwe-root input[name=name]', 'Bloodwine Court');
        await shot(page, 'campaign-edit');
        await page.click('#dwe-root form.dwe-cform >> text=Save');
        await page.waitForSelector('#dwe-root .dwe-ccard:has-text("Bloodwine Court")');
        assert.equal(await t.symbolOn('Bloodwine Court'), lineOf(next));
        file = await t.saved();
        assert.deepEqual([file.campaigns[2].name, file.campaigns[2].icon], ['Bloodwine Court', next]);

        // Delete asks first, in the form, and keeps what was typed while it asks
        await t.card('Escrow').locator('.dwe-ccard-edit').click();
        await page.fill('#dwe-root input[name=name]', 'Escrow, renamed');
        await page.click('text=Delete campaign');
        await page.waitForSelector('text=Delete "Escrow" and everything in it (1 story, 2 chapters)?');
        assert.equal(await page.inputValue('#dwe-root input[name=name]'), 'Escrow, renamed');
        await shot(page, 'campaign-delete');
        await page.click('#dwe-root form.dwe-cform >> text=Keep');
        assert.equal(await page.inputValue('#dwe-root input[name=name]'), 'Escrow, renamed', 'still as typed after Keep');
        assert.equal((await t.saved()).campaigns.length, 4, 'Keep keeps it');
        await page.click('text=Delete campaign');
        await page.click('#dwe-root .dwe-btn-danger');
        await page.waitForSelector('#dwe-root .dwe-ccards');
        assert.equal(await t.card('Escrow').count(), 0);
        file = await t.saved();
        assert.deepEqual(file.campaigns.map(c => c.name), ['Paper Crown', 'Bloodwine Court', 'Quick']);

        // A card opens its campaign, where the stories are
        await page.click('#dwe-root .dwe-item-open:has-text("Bloodwine Court")');
        await page.waitForSelector('text=No stories in this campaign yet');
        assert.match(await page.textContent('#dwe-root .dwe-title'), /Bloodwine Court/);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
        await browser.close();
    }
});

test('campaign cards: on a phone the row swipes sideways, the page does not, and everything can be reached', { skip }, async () => {
    const browser = await chromium.launch();
    const t = await open(browser, PHONE, FIVE());
    const { page } = t;
    try {
        await page.evaluate(() => document.body.classList.add('phone'));    // SillyTavern fixes the body on a phone and turns its touch scrolling off
        const fits = () => page.evaluate(() => { const r = document.getElementById('dwe-root'); return r.scrollWidth <= r.clientWidth && document.documentElement.scrollWidth <= window.innerWidth; });
        assert.equal(await fits(), true, 'the page itself is no wider than the phone');
        const row = await page.locator('#dwe-root .dwe-ccards').evaluate(e => ({ wide: e.scrollWidth, shown: e.clientWidth, left: e.scrollLeft, top: e.getBoundingClientRect().top, height: e.getBoundingClientRect().height }));
        assert.ok(row.wide > row.shown * 2, 'the cards run off to the side');
        const sizes = await page.locator('#dwe-root .dwe-ccard:not(.dwe-ccard-new)').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), Math.round(r.top)]; }));
        assert.equal(new Set(sizes.map(s => s.join('x'))).size, 1, 'every card the same size and in one row, however long its name or description');
        assert.ok(sizes[0][0] < 390 * 0.75 && sizes[0][0] >= 200, 'the next card shows at the edge');
        assert.ok(sizes[0][1] > sizes[0][0] * 1.2, 'still tall');
        await shot(page, 'campaign-cards-phone');

        // A finger: sideways over the cards moves the row, up and down over them moves the page
        await page.evaluate(() => { document.getElementById('dwe-root').scrollTop = 0; });
        const y = Math.round(row.top + row.height / 2);
        await swipe(page, 330, y, 70, y);
        const after = await page.locator('#dwe-root .dwe-ccards').evaluate(e => e.scrollLeft);
        assert.ok(after > 150, `a sideways swipe moved the row (${after})`);
        assert.equal(await page.evaluate(() => document.getElementById('dwe-root').scrollTop), 0, 'and not the page');
        assert.equal(await fits(), true);
        await swipe(page, 200, y, 200, y - 220);
        assert.ok(await page.evaluate(() => document.getElementById('dwe-root').scrollTop) > 20, 'an upward swipe that starts on a card still scrolls the page');
        assert.equal(await page.locator('#dwe-root .dwe-ccards').evaluate(e => e.scrollLeft), after, 'and leaves the row where it was');
        await shot(page, 'campaign-cards-phone-swiped');

        // Edit is always in sight and big enough for a thumb; a tap on it opens the form, not the campaign
        const edit = t.card('Bloodwine').locator('.dwe-ccard-edit');
        await edit.scrollIntoViewIfNeeded();
        const size = await edit.evaluate(e => { const r = e.getBoundingClientRect(); return [r.width, r.height, getComputedStyle(e).opacity, getComputedStyle(e).visibility]; });
        assert.ok(size[0] >= 44 && size[1] >= 40, `a thumb-sized Edit (${size[0]} by ${size[1]})`);
        assert.deepEqual(size.slice(2), ['1', 'visible']);
        await edit.tap();
        await page.waitForSelector('#dwe-root form.dwe-cform');
        assert.equal(await page.inputValue('#dwe-root input[name=name]'), 'Bloodwine');
        assert.notEqual(await page.evaluate(() => document.activeElement.tagName), 'INPUT', 'no keyboard pops up over the symbols');
        assert.equal(await fits(), true, 'the form is no wider than the phone');
        const picks = await page.locator('#dwe-root .dwe-icon-pick').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width), Math.round(r.height)]; }));
        assert.equal(new Set(picks.map(p => p[0])).size, 6, 'six symbols to a row');
        assert.ok(picks.every(p => p[1] >= 44 && p[2] >= 44), 'each one big enough for a thumb');
        for (const [title, id] of [['Skull', 'skull'], ['Sword', 'sword'], ['Skull', 'skull']]) {    // one after the chosen symbol, one before it
            await page.locator(`#dwe-root .dwe-icon-pick[title="${title}"]`).tap();
            assert.equal(await page.locator('#dwe-root input[name=icon]:checked').getAttribute('value'), id);
        }
        await page.evaluate(() => document.querySelector('#dwe-root form.dwe-cform').scrollIntoView());
        await shot(page, 'campaign-edit-phone');
        await page.locator('#dwe-root form.dwe-cform button[type=submit]').tap();
        await page.waitForSelector('#dwe-root .dwe-ccards');
        assert.equal((await t.saved()).campaigns[3].icon, 'skull');

        // The last card makes a new one
        const add = page.locator('#dwe-root .dwe-ccard-add');
        await add.scrollIntoViewIfNeeded();
        await add.tap();
        await page.waitForSelector('#dwe-root form.dwe-cform');
        assert.equal(await page.evaluate(() => document.activeElement.name), 'name');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
        await browser.close();
    }
});

test('campaign cards: inside a real SillyTavern on a phone-sized screen', { skip: skip || (!wanted() && 'no SillyTavern to test in (set DWE_ST_DIR)') }, async () => {
    const model = await makeMockModel({ delayMs: 5, chunk: 8 });
    const w = FIVE();
    const index = { v: 1, worlds: [{ id: w.id, name: w.name, updatedAt: 1, campaigns: w.campaigns.length, stories: 2, chapters: 3 }] };
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => { s.extension_settings = { ...s.extension_settings, doomsWorldEngine: index }; } });
    const folder = path.join(st.dataRoot, 'default-user', 'user', 'files');
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, `dwe-world-${w.id}.json`), JSON.stringify(w));
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage(PHONE);
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        await goTo(page, { level: 'world', worldId: w.id });
        await page.waitForSelector('#dwe-root .dwe-ccards');
        const fits = () => page.evaluate(() => { const r = document.getElementById('dwe-root'); return r.scrollWidth <= r.clientWidth; });
        assert.equal(await fits(), true, 'the page is no wider than the phone');

        // The cards are drawn as they are in the stand-in: SillyTavern's own styles change nothing about them
        const symbol = page.locator('#dwe-root .dwe-ccard:has-text("Bloodwine") .dwe-ccard-symbol svg');
        const drawn = await symbol.evaluate(e => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), fill: c.fill, stroke: c.stroke, shadow: c.filter }; });
        const accent = await page.evaluate(() => { const probe = document.createElement('i'); probe.style.color = 'var(--dwe-accent)'; document.getElementById('dwe-root').append(probe); const c = getComputedStyle(probe).color; probe.remove(); return c; });
        assert.deepEqual([drawn.w, drawn.h, drawn.fill, drawn.shadow], [46, 46, 'none', 'none']);
        assert.equal(drawn.stroke, accent, 'the symbol is drawn in the accent colour');
        const sizes = await page.locator('#dwe-root .dwe-ccard:not(.dwe-ccard-new)').evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.top)}`; }));
        assert.equal(new Set(sizes).size, 1, 'every card the same size, in one row');

        // A thumb moves the row sideways, though SillyTavern turns touch scrolling off for its own page
        const row = await page.locator('#dwe-root .dwe-ccards').evaluate(e => { const r = e.getBoundingClientRect(); return { top: r.top, height: r.height }; });
        const y = Math.round(row.top + row.height / 2);
        await swipe(page, 330, y, 70, y);
        assert.ok(await page.locator('#dwe-root .dwe-ccards').evaluate(e => e.scrollLeft) > 150, 'a sideways swipe moved the row');
        await shot(page, 'campaign-cards-st-phone');

        // The symbols are choices drawn as pictures: none of SillyTavern's tick boxes shows, and a tap picks one
        const edit = page.locator('#dwe-root .dwe-ccard:has-text("Paper Crown") .dwe-ccard-edit');
        await edit.scrollIntoViewIfNeeded();
        await edit.tap();
        await page.waitForSelector('#dwe-root form.dwe-cform');
        assert.equal(await fits(), true, 'the form is no wider than the phone');
        const radios = await page.locator('#dwe-root .dwe-icon-pick input').evaluateAll(els => els.map(e => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); const face = e.nextElementSibling.getBoundingClientRect(); return [c.opacity, Math.abs(r.width - face.width) < 1 && Math.abs(r.height - face.height) < 1 && Math.abs(r.left - face.left) < 1 && Math.abs(r.top - face.top) < 1]; }));
        assert.ok(radios.every(r => r[0] === '0' && r[1]), 'each choice lies unseen over its picture');
        assert.equal(await page.locator('#dwe-root .dwe-icon-pick').evaluateAll(els => new Set(els.map(e => Math.round(e.getBoundingClientRect().left))).size), 6, 'six symbols to a row');
        for (const [title, id] of [['Skull', 'skull'], ['Banner', 'banner'], ['Skull', 'skull']]) {    // one after the chosen symbol (the crown), one before it
            await page.locator(`#dwe-root .dwe-icon-pick[title="${title}"]`).tap();
            assert.equal(await page.locator('#dwe-root input[name=icon]:checked').getAttribute('value'), id);
        }
        await page.fill('#dwe-root textarea[name=about]', 'Everybody wants it. Nobody keeps it.');
        await page.evaluate(() => document.querySelector('#dwe-root form.dwe-cform').scrollIntoView());
        await shot(page, 'campaign-edit-st-phone');
        await page.locator('#dwe-root form.dwe-cform button[type=submit]').tap();
        await page.waitForSelector('#dwe-root .dwe-ccard:has-text("Everybody wants it.")');

        // It is in the world's file on SillyTavern's disk
        const onDisk = async () => JSON.parse(await readFile(path.join(folder, `dwe-world-${w.id}.json`), 'utf8'));
        let file = await onDisk();
        assert.deepEqual([file.campaigns[1].name, file.campaigns[1].icon, file.campaigns[1].about], ['Paper Crown', 'skull', 'Everybody wants it. Nobody keeps it.']);
        assert.equal(file.campaigns[0].stories[0].chapters.length, 2, 'and the rest of the file is as it was');

        // A new one from the last card, and a card opens its campaign
        const add = page.locator('#dwe-root .dwe-ccard-add');
        await add.scrollIntoViewIfNeeded();
        await add.tap();
        await page.fill('#dwe-root input[name=name]', 'Night Market');
        await page.locator('#dwe-root .dwe-icon-pick[title="Moon"]').tap();
        await page.locator('#dwe-root form.dwe-cform button[type=submit]').tap();
        await page.waitForSelector('#dwe-root .dwe-ccard:has-text("Night Market")');
        file = await onDisk();
        assert.deepEqual([file.campaigns.length, file.campaigns[5].name, file.campaigns[5].icon], [6, 'Night Market', 'moon']);
        const made = page.locator('#dwe-root .dwe-item-open:has-text("Night Market")');
        await made.scrollIntoViewIfNeeded();
        await made.tap();
        await page.waitForSelector('text=No stories in this campaign yet');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
