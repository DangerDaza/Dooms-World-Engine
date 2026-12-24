/**
 * A world's file in a real browser over the stand-in SillyTavern
 * (test/support/standIn.mjs): Export hands a file to the browser, and
 * Import brings it into another SillyTavern whole, or beside the world
 * that is already there. Skipped when Playwright isn't installed.
 * test/worldFile.realSillyTavern.test.mjs does it in a real SillyTavern.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { serveStandIn, seedChapter } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';
import { PNG } from './support/worldFileHome.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const R = '#dwe-root ';
const PORTRAIT = 'dwe-portrait-char_mara0001-1.png';
const MESSAGES = [
    { name: 'Narrator', is_user: false, is_system: false, mes: 'Mara waits under the overpass.', swipes: ['Mara waits under the overpass.', 'The overpass is empty.'], swipe_id: 0, extra: {} },
    { name: 'Jack', is_user: true, is_system: false, mes: 'I hand her the parcel.', extra: {} },
];
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const count = (page, sel) => page.locator(sel).count();
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const state = (page) => page.evaluate(() => ({ files: { ...files }, chats: JSON.parse(JSON.stringify(chats)), pictures: { ...pictures }, worlds: (settings.doomsWorldEngine && settings.doomsWorldEngine.worlds || []).map(w => ({ id: w.id, name: w.name })) }));

async function openPage(browser, options = {}) {
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 }, acceptDownloads: true, ...options });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    return { page, errors };
}

/** A SillyTavern with Night City in it: one chapter with a chat, Jack who plays, and Mara with a portrait, named in the chat. */
async function withNightCity(page, url) {
    await page.goto(url);
    await page.waitForSelector('#dwe-menu-open');
    const ids = await seedChapter(page, {
        messages: MESSAGES,
        characters: [
            { id: 'char_jack0001', name: 'Jack', kind: 'player', description: 'A courier who owes everyone.', color: '#7fb4ff', createdAt: 1, updatedAt: 1 },
            { id: 'char_mara0001', name: 'Mara', kind: 'npc', description: 'A fixer.', color: '#e0707c', portrait: PORTRAIT, createdAt: 1, updatedAt: 1 },
            { id: 'char_rook0001', name: 'Rook', kind: 'npc', description: 'Has nothing to do with it.', createdAt: 1, updatedAt: 1 },
        ],
    });
    await page.evaluate(({ name, data }) => { files[name] = 'a picture'; pictures[name] = data; }, { name: PORTRAIT, data: PNG });
    await page.click('#dwe-menu-open');
    await page.waitForSelector(`${R}.dwe-slide-here:has-text("Night City")`);
    return ids;
}

/** Presses Export on the world in the middle, makes the file, and answers where the browser saved it. */
async function exportIt(page) {
    await page.click(`${R}.dwe-worlds-tools .dwe-btn:has-text("Export")`);
    await page.waitForSelector(`${R}form[data-action="world-export-run"]`);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click(`${R}form[data-action="world-export-run"] button[type="submit"]`)]);
    await page.waitForSelector(`${R}a.dwe-wfile-save`);
    return { name: download.suggestedFilename(), path: await download.path() };
}

async function pickFile(page, path) {
    await page.setInputFiles(`${R}.dwe-wfile input[type="file"]`, path);
    await page.waitForSelector(`${R}form[data-action="world-import-run"]`);
}

test('a world is saved as one file from the Worlds screen, and comes into another SillyTavern whole', { skip }, async () => {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    try {
        const a = await openPage(browser);
        const ids = await withNightCity(a.page, server.url);
        const before = await state(a.page);

        // the Export screen says what goes in, and nothing is written by looking
        await a.page.click(`${R}.dwe-worlds-tools .dwe-btn:has-text("Export")`);
        await a.page.waitForSelector(`${R}form[data-action="world-export-run"]`);
        assert.equal(await a.page.textContent(`${R}.dwe-title`), 'Export Night City');
        const formText = await a.page.textContent(`${R}form[data-action="world-export-run"]`);
        assert.match(formText, /The 1 chapter and its chat \(2 messages\)/);
        assert.match(formText, /The 2 in this world: 1 plays in it, 1 is named in its chapters/);
        assert.match(formText, /Every character in the Workshop \(3\)/);
        assert.match(formText, /Their pictures \(1\)/);

        // a choice changes what it says, without leaving the form
        await a.page.check(`${R}input[name="who"][value="all"]`);
        await a.page.waitForFunction(() => /Their pictures \(1\)/.test(document.querySelector('#dwe-root form').textContent) && document.querySelector('#dwe-root input[name="who"][value="all"]').checked);
        await a.page.check(`${R}input[name="who"][value="world"]`);
        await a.page.click(`${R}.dwe-wfile .dwe-btn:has-text("Cancel")`);
        await a.page.waitForSelector(`${R}.dwe-slide-here:has-text("Night City")`);

        // the file: handed to the browser under the world's name, one record a line
        const file = await exportIt(a.page);
        assert.match(file.name, /^Night City \d{4}-\d\d-\d\d\.dweworld$/);
        const lines = fs.readFileSync(file.path, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
        assert.deepEqual(lines.map(l => l.kind || 'head'), ['head', 'world', 'stats', 'character', 'character', 'chat', 'picture', 'end']);
        assert.equal(lines[0].dwe, 'dooms-world-engine/world');
        assert.deepEqual(lines.filter(l => l.kind === 'character').map(l => l.character.name), ['Jack', 'Mara']);
        assert.deepEqual(lines.find(l => l.kind === 'chat').messages, MESSAGES);
        assert.deepEqual(lines.find(l => l.kind === 'picture'), { kind: 'picture', name: PORTRAIT, of: 'char_mara0001', data: PNG });
        assert.equal(await a.page.getAttribute(`${R}a.dwe-wfile-save`, 'download'), file.name, 'and offered again on the screen');
        assert.match(await a.page.textContent(`${R}.dwe-wfile`), /1 chapter, with 1 chat \(2 messages\)/);
        assert.deepEqual(await state(a.page), before, 'making the file changed nothing');

        // another SillyTavern, on a phone, with nothing in it
        const b = await openPage(browser, PHONE);
        await b.page.goto(server.url);
        await b.page.waitForSelector('#dwe-menu-open');
        await b.page.evaluate(() => document.body.classList.add('phone'));
        await b.page.click('#dwe-menu-open');
        await b.page.click(`${R}.dwe-worlds-import .dwe-btn`);
        await b.page.waitForSelector(`${R}.dwe-wfile input[type="file"]`, { state: 'attached' });
        assert.equal(await b.page.textContent(`${R}.dwe-title`), 'Import a world');
        assert.equal(await fits(b.page), true, 'the Import screen fits a phone');
        await pickFile(b.page, file.path);
        const review = await b.page.textContent(`${R}form[data-action="world-import-run"]`);
        assert.match(review, /Night City, made today/);
        assert.match(review, /1 campaign, 1 story, 1 chapter with 1 chat/);
        assert.match(review, /"Night City" is not in your worlds yet\. It is added as it is\./);
        assert.match(review, /2 characters are new and are added to your Workshop\./);
        assert.equal(await count(b.page, `${R}form[data-action="world-import-run"] input[type="radio"]`), 0, 'nothing to choose');
        assert.equal(await fits(b.page), true, 'the review fits a phone');
        assert.deepEqual((await state(b.page)).files, {}, 'nothing is written until Import is pressed');

        await b.page.click(`${R}form[data-action="world-import-run"] button[type="submit"]`);
        await b.page.waitForSelector(`${R}.dwe-wfile .dwe-btn:has-text("Open the world")`);
        assert.match(await b.page.textContent(`${R}.dwe-wfile`), /Done\. "Night City" is in your worlds\./);
        assert.equal(await fits(b.page), true);
        const there = await state(b.page);
        assert.deepEqual(there.worlds, [{ id: ids.world, name: 'Night City' }]);
        assert.equal(there.pictures[PORTRAIT], PNG, 'the picture arrived as the bytes it was');
        assert.deepEqual(JSON.parse(there.files['dwe-characters.json']).characters.map(c => [c.name, c.portrait]), [['Jack', ''], ['Mara', PORTRAIT]]);
        const chatNames = Object.keys(there.chats);
        assert.equal(chatNames.length, 1);
        assert.deepEqual(there.chats[chatNames[0]].slice(1), MESSAGES);
        assert.deepEqual(there.chats[chatNames[0]][0].chat_metadata, { dwe: { worldId: ids.world, campaignId: ids.campaign, storyId: ids.story, chapterId: ids.chapter } });

        // and it plays: the chapter opens in Doom Scroll with its messages
        await b.page.click(`${R}.dwe-wfile .dwe-btn:has-text("Open the world")`);
        await b.page.click(`${R}.dwe-item-open:has-text("Escrow")`);
        await b.page.click(`${R}.dwe-item-open:has-text("Jack")`);
        await b.page.click(`${R}.dwe-item-open:has-text("The deal")`);
        await b.page.waitForSelector('.dwe-chapter .dwe-ch-box');
        assert.equal(await count(b.page, '.dwe-chapter .dwe-msg'), 2);
        assert.match(await b.page.textContent('.dwe-chapter'), /Mara waits under the overpass\./);
        assert.equal(await b.page.evaluate(() => stctx.name1), 'Jack', 'played as its player');

        assert.deepEqual(a.errors, []);
        assert.deepEqual(b.errors, []);
    } finally { await browser.close(); server.close(); }
});

test('the same file again: beside my world unless I say otherwise, and in its place only after a question', { skip }, async () => {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    try {
        const { page, errors } = await openPage(browser);
        const ids = await withNightCity(page, server.url);
        const file = await exportIt(page);
        await page.click(`${R}.dwe-wfile .dwe-btn:has-text("Back to Worlds")`);
        const before = await state(page);

        // beside mine: the choice already made
        await page.click(`${R}.dwe-worlds-import .dwe-btn`);
        await pickFile(page, file.path);
        const review = await page.textContent(`${R}form[data-action="world-import-run"]`);
        assert.match(review, /You already have this world: "Night City"/);
        assert.match(review, /2 characters are in your Workshop already, the same as in the file\. Nothing to do\./);
        assert.equal(await page.isChecked(`${R}input[name="world"][value="copy"]`), true);
        await page.click(`${R}form[data-action="world-import-run"] button[type="submit"]`);
        await page.waitForSelector(`${R}.dwe-wfile .dwe-btn:has-text("Open the world")`);
        assert.match(await page.textContent(`${R}.dwe-wfile`), /Done\. "Night City \(imported\)" is in your worlds, beside the one you had\./);
        const after = await state(page);
        assert.deepEqual(after.worlds.map(w => w.name).sort(), ['Night City', 'Night City (imported)']);
        const ours = (files) => Object.keys(files).filter(n => !/^dwe-(worlds|kept)/.test(n));    // the shared list of worlds gains the new one, and copies may be kept (src/keptCopies.js)
        for (const name of ours(before.files)) assert.equal(after.files[name], before.files[name], `${name} is as it was`);
        for (const name of Object.keys(before.chats)) assert.deepEqual(after.chats[name], before.chats[name], `the chat ${name} is as it was`);
        assert.equal(ours(after.files).length, ours(before.files).length + 1, 'one new world file');
        assert.equal(Object.keys(after.chats).length, Object.keys(before.chats).length + 1, 'one new chat file');
        const copy = after.worlds.find(w => w.name === 'Night City (imported)');
        assert.notEqual(copy.id, ids.world);

        // the copy opens and plays as a world of its own
        await page.click(`${R}.dwe-wfile .dwe-btn:has-text("Open the world")`);
        assert.equal(await page.textContent(`${R}.dwe-title`), 'Night City (imported)');
        await page.click(`${R}.dwe-item-open:has-text("Escrow")`);
        await page.click(`${R}.dwe-item-open:has-text("Jack")`);
        await page.click(`${R}.dwe-item-open:has-text("The deal")`);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 2);
        assert.equal(await page.evaluate(() => stctx.chatMetadata.dwe.worldId), copy.id);

        // in place of mine: asked first, and "Go back" does nothing
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d .dwe-d-item:has-text("Worlds")');
        await page.click(`${R}.dwe-worlds-import .dwe-btn`);
        await pickFile(page, file.path);
        await page.check(`${R}input[name="world"][value="replace"]`);
        const asked = await state(page);
        await page.click(`${R}form[data-action="world-import-run"] button[type="submit"]`);
        await page.waitForSelector(`${R}[data-action="world-import-yes"]`);
        assert.match(await page.textContent(`${R}.dwe-confirm`), /This replaces your world "Night City" with what is in the file\. That can't be undone\./);
        assert.equal(await count(page, `${R}form[data-action="world-import-run"] button[type="submit"]`), 0);
        assert.equal(await page.isChecked(`${R}input[name="world"][value="replace"]`), true, 'the choice is still shown as made');
        await page.click(`${R}[data-action="world-import-no"]`);
        await page.waitForSelector(`${R}form[data-action="world-import-run"] button[type="submit"]`);
        assert.deepEqual(await state(page), asked, 'nothing was written');

        // yes: my world's file is the only one that changes, and its old chat stays where it was
        await page.click(`${R}form[data-action="world-import-run"] button[type="submit"]`);
        await page.click(`${R}[data-action="world-import-yes"]`);
        await page.waitForSelector(`${R}.dwe-wfile .dwe-btn:has-text("Open the world")`);
        assert.match(await page.textContent(`${R}.dwe-wfile`), /in place of the one you had/);
        const replaced = await state(page);
        assert.deepEqual(Object.keys(replaced.files).filter(n => !/^dwe-(worlds|kept)/.test(n) && replaced.files[n] !== asked.files[n]), [`dwe-world-${ids.world}.json`]);
        assert.ok(Object.keys(replaced.files).some(n => n.startsWith(`dwe-kept-world-${ids.world}-`)), 'the world as it was is kept as a copy');
        for (const name of Object.keys(asked.chats)) assert.deepEqual(replaced.chats[name], asked.chats[name], `the chat ${name} is as it was`);
        assert.equal(Object.keys(replaced.chats).length, Object.keys(asked.chats).length + 1, 'the file\'s chat came in under a new name');
        assert.equal(replaced.worlds.length, 2);

        // a file that is not a world file
        await page.setInputFiles(`${R}.dwe-wfile input[type="file"]`, { name: 'holiday.txt', mimeType: 'text/plain', buffer: Buffer.from('not a world at all') });
        await page.waitForSelector(`${R}.dwe-error`);
        assert.match(await page.textContent(`${R}.dwe-error`), /That is not a Dooms World Engine world file/);
        assert.deepEqual(await state(page), replaced);
        assert.deepEqual(errors, []);
    } finally { await browser.close(); server.close(); }
});

test('on a phone the Export screen fits, and its choices can be reached', { skip }, async () => {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    try {
        const { page, errors } = await openPage(browser, PHONE);
        await withNightCity(page, server.url);
        await page.evaluate(() => document.body.classList.add('phone'));
        assert.equal(await count(page, `${R}.dwe-worlds-tools .dwe-btn:has-text("Export")`), 1);
        assert.equal(await fits(page), true, 'the Worlds screen with its new buttons');
        const file = await exportIt(page);
        assert.match(file.name, /\.dweworld$/);
        assert.equal(await fits(page), true, 'the finished Export screen');
        await page.click(`${R}[data-action="world-export-again"]`);
        await page.waitForSelector(`${R}form[data-action="world-export-run"]`);
        assert.equal(await fits(page), true, 'the Export form');
        const box = await page.locator(`${R}input[name="who"][value="tied"]`).boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= 390, 'a choice is on the screen, not off its edge');
        await page.uncheck(`${R}input[name="chapters"]`);
        const [download] = await Promise.all([page.waitForEvent('download'), page.click(`${R}form[data-action="world-export-run"] button[type="submit"]`)]);
        const text = fs.readFileSync(await download.path(), 'utf8');
        assert.equal(text.includes('"kind":"chat"'), false, 'made without the chapters');
        assert.equal(JSON.parse(text.split('\n')[0]).with.chapters, false);
        assert.deepEqual(errors, []);
    } finally { await browser.close(); server.close(); }
});
