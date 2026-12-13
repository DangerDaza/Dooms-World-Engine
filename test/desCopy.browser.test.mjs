/**
 * "Copy from DES" in a real browser, over the stand-in SillyTavern page:
 * a made-up Doom's Enhancement Suite (test/support/desHome.mjs) with two
 * stories, their chats on narrator cards, its Lore Library and its
 * characters is put into the page, and the copy is run from the Worlds
 * screen's button, through index.js's own wiring (SillyTavern's chats and
 * lorebooks are read the way the real page reads them). Skipped when
 * Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { serveStandIn, ROOT } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';
import { desSettings, desChats, CARDS, ST_BOOKS } from './support/desHome.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-${name}.png`), fullPage: true });
const DES_KEY = 'third-party/Dooms-Enhancement-Suite';
const R = '#dwe-root ';

async function open(browser, context) {
    const server = await serveStandIn();
    const page = await browser.newPage(context);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    await page.evaluate(({ key, des, cards, lines, books }) => {
        settings[key] = des;
        for (const [avatar, card] of Object.entries(cards)) stctx.characters.push({ avatar, name: card.name, description: card.description });
        for (const [where, list] of Object.entries(lines)) chats[where.split('|')[1]] = list;    // the stand-in keeps chats by file name alone
        window.worldInfo = books;
    }, { key: DES_KEY, des: desSettings(), cards: CARDS, lines: desChats(), books: ST_BOOKS });
    await page.click('#dwe-menu-open');
    await page.waitForSelector('#dwe-root');
    /** Everything of DES's the page holds, as text: its settings and its chats. */
    const des = () => page.evaluate(({ key, names }) => JSON.stringify([settings[key], names.map(n => chats[n])]), { key: DES_KEY, names: Object.keys(desChats()).map(k => k.split('|')[1]) });
    const worlds = () => page.evaluate(() => Object.keys(files).filter(n => n.startsWith('dwe-world-')).map(n => JSON.parse(files[n])).sort((a, b) => a.name.localeCompare(b.name)));
    const file = (name) => page.evaluate((n) => (n in files ? JSON.parse(files[n]) : null), name);
    return { page, errors, des, worlds, file, close: async () => { await page.close(); server.close(); } };
}

test('Copy from DES: the preview says what would come, the copy brings it all in, and DES is left as it was', { skip }, async () => {
    const browser = await chromium.launch();
    const t = await open(browser, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: SCALE });
    const { page } = t;
    try {
        const before = await t.des();
        await page.click(`${R}.dwe-btn:has-text("Copy from DES")`);    // on the Worlds screen, beside "Import a world"
        await page.waitForSelector(`${R}form[data-action="des-copy-run"]`);
        assert.equal(await page.locator(`${R}select[name="campaign:camp_eld"]`).inputValue(), 'new:p:hask', 'DES\'s world has no world here yet: one is made for its campaign');
        assert.equal(await page.locator(`${R}select[name="campaign:camp_bw"]`).inputValue(), 'new:n');
        assert.equal(await page.locator(`${R}select[name="campaign:camp_nc"]`).inputValue(), '', 'a DES campaign with nothing in it is left where it is');
        assert.equal(await page.locator(`${R}select[name="story:hask~2"]`).inputValue(), 'd:camp_bw');
        const preview = (await page.locator(`${R}form[data-action="des-copy-run"]`).innerText()).replace(/\s+/g, ' ');
        assert.match(preview, /Before the scenes/);
        assert.match(preview, /The Belt Parcel/);
        assert.match(preview, /The 7 lorebooks DES uses are SillyTavern's own.*nothing is copied.*3 characters.*2 new worlds.*2 new campaigns.*4 chapters/);
        assert.equal(await page.locator(`${R}input[name="settings"]`).isChecked(), true);
        assert.deepEqual(await t.worlds(), [], 'looking writes nothing');
        await shot(page, 'des-copy-preview');

        await page.click(`${R}form[data-action="des-copy-run"] button[type=submit]`);
        await page.waitForSelector(`${R}.dwe-import-progress:has-text("Done.")`);
        const said = (await page.locator(`${R}.dwe-body`).innerText()).replace(/\s+/g, ' ');
        assert.match(said, /DES is as it was/);
        assert.match(said, /2 new worlds and 2 new campaigns/);
        assert.match(said, /4 chapters in 2 new stories/);
        assert.match(said, /SillyTavern's lorebooks attached in 8 places, where DES had them/);
        assert.match(said, /3 quests/);
        assert.equal(await t.des(), before, 'not a letter of DES\'s settings or chats has changed');
        await shot(page, 'des-copy-done');

        // The worlds, with each scene a chapter and its chat a new file on the stage card.
        const [wine, eld] = await t.worlds();
        assert.deepEqual([wine.name, eld.name, eld.about], ['Bloodwine', 'The Eld', 'A cold coast of drowned kings.']);
        const camp = wine.campaigns[0];
        const story = camp.stories[0];
        assert.deepEqual(story.chapters.map(c => [c.title, c.status]), [['Before the scenes', 'ended'], ['The Belt Parcel', 'open']]);
        assert.deepEqual(eld.campaigns[0].stories[0].chapters.map(c => [c.title, c.status]), [['Before the scenes', 'ended'], ['The Long Dark', 'ended']]);
        const first = await page.evaluate((name) => chats[name], story.chapters[0].chat);
        assert.deepEqual(first[0].chat_metadata, { dwe: { worldId: wine.id, campaignId: camp.id, storyId: story.id, chapterId: story.chapters[0].id } }, 'nothing of DES\'s is in the copy\'s header');
        assert.deepEqual(first.slice(1).map(m => [m.name, m.mes]), [['Narrator', 'The gate of Carrow stood open. <font color="#aa3311">"Late,"</font> said Mara.'], ['Raeth', 'I nod. {not data} [ITEM: +1 coin]']], 'the tracker blocks are out of the copy, and the reply that was only one is gone');
        assert.deepEqual(await page.evaluate(() => stctx.characters.filter(c => /stage/i.test(c.avatar)).length), 1, 'the copies are on the stage card');

        // Lorebooks, items, quests, canon and a character's memory.
        // The lorebooks are SillyTavern's own: none is copied or changed, each is attached by its name where DES had it.
        assert.equal(await t.file('dwe-lorebooks.json'), null, 'no library of copies is kept');
        assert.deepEqual(await page.evaluate(() => Object.keys(files).filter(n => n.startsWith('dwe-lorebook'))), []);
        assert.deepEqual(camp.lorebooks.slice().sort(), ['BW Houses', 'BW Lore']);
        assert.deepEqual([wine.lorebooks, eld.lorebooks, eld.campaigns[0].lorebooks], [['House Rules'], ['House Rules'], ['Eld Lore']]);
        assert.deepEqual(story.lorebooks.slice().sort(), ['Canon - Bloodwine - Narrator', 'Scenes Continuity BW'], 'the story keeps DES\'s continuity book and gets a Canon book of its own, a real one in SillyTavern');
        assert.equal(JSON.stringify([wine, eld]).includes('Unrelated'), false, 'a book DES does not use is attached nowhere');
        const stNow = await page.evaluate(() => structuredClone(worldInfo));
        for (const [name, record] of Object.entries(ST_BOOKS)) assert.deepEqual(stNow[name], record, `${name} is as SillyTavern had it`);
        assert.deepEqual(Object.keys(stNow).filter(n => !(n in ST_BOOKS)).sort(), ['Canon - Bloodwine - Narrator', 'Canon - The Eld'], 'the only books the copy made are the stories\' Canon books');
        assert.equal(stNow['Canon - Bloodwine - Narrator'].extensions.dwe.canonOf, story.id);
        const library = await t.file('dwe-characters.json');
        const raeth = library.characters.find(c => c.name === 'Raeth');
        const mara = library.characters.find(c => c.name === 'Mara');
        assert.deepEqual(story.chapters[0].players, [raeth.id]);
        assert.deepEqual(mara.versions.map(v => [v.campaign, v.description]), [[camp.id, 'Mara in Carrow.']]);
        assert.deepEqual(mara.lorebooks, ['Mara Book']);
        const items = await t.file(`dwe-items-${camp.id}.json`);
        assert.deepEqual(items.packs[raeth.id].map(i => [i.name, i.count]), [['Iron key', 1], ['Coins', 42], ['Belt parcel', 1]]);
        assert.deepEqual(story.quests.list.map(q => [q.title, q.status]), [['Reach Carrow', 'done'], ['Free the hoes', 'open'], ['Find the parcel', 'open']]);
        const memory = await t.file(`dwe-memory-${mara.id}.json`);
        assert.match(JSON.stringify(memory), /Owes Raeth a favour\./);
        const kept = await t.file('dwe-des-kept.json');
        assert.deepEqual([kept.from, Object.keys(kept.hub.maps)], ['des', ['hask']]);
        const prefs = await page.evaluate(() => settings.doomsWorldEngine);
        assert.equal(prefs.items.packSlots, 20, 'the settings that match came too');
        assert.ok(prefs.desCopy.settingsAt > 0 && prefs.desCopy.keptAt > 0);

        // The Worlds screen has them, and the open chapter can be continued.
        await page.click(`${R}.dwe-btn:has-text("See your worlds")`);
        await page.waitForSelector(`${R}.dwe-item-open:has-text("Bloodwine")`);
        assert.equal(await page.locator(`${R}.dwe-item-open:has-text("The Eld")`).count(), 1);

        // A second look: nothing is left to bring, and nothing is offered twice.
        await page.click(`${R}.dwe-btn:has-text("Copy from DES")`);
        await page.waitForSelector(`${R}.dwe-saved:has-text("Everything from DES is already here.")`);
        assert.equal(await page.locator(`${R}select[name="campaign:camp_bw"]`).inputValue(), `c:${wine.id}:${camp.id}`, 'where each campaign went is remembered');
        assert.equal(await page.locator(`${R}input[name="settings"]`).isChecked(), false, 'settings are copied once unless asked for again');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
        await browser.close();
    }
});

test('Copy from DES on a phone: the preview fits the screen and never scrolls sideways', { skip }, async () => {
    const browser = await chromium.launch();
    const t = await open(browser, { viewport: { width: 390, height: 780 }, deviceScaleFactor: SCALE, hasTouch: true, isMobile: true });
    const { page } = t;
    try {
        await page.evaluate(() => document.body.classList.add('phone'));
        await page.click(`${R}.dwe-btn:has-text("Copy from DES")`);
        await page.waitForSelector(`${R}form[data-action="des-copy-run"]`);
        const wide = await page.evaluate(() => { const b = document.querySelector('#dwe-root .dwe-body') || document.querySelector('#dwe-root'); return [document.documentElement.scrollWidth, window.innerWidth, b.scrollWidth, b.clientWidth]; });
        assert.ok(wide[0] <= wide[1], `the page is no wider than the screen (${wide[0]} against ${wide[1]})`);
        assert.ok(wide[2] <= wide[3] + 1, `the screen's body does not scroll sideways (${wide[2]} against ${wide[3]})`);
        const boxes = await page.locator(`${R}form[data-action="des-copy-run"] select`).evaluateAll(list => list.map(el => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }));
        assert.ok(boxes.length >= 5 && boxes.every(([l, r]) => l >= 0 && r <= 390), `every choice is inside the screen: ${JSON.stringify(boxes)}`);
        await shot(page, 'des-copy-phone');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
        await browser.close();
    }
});
