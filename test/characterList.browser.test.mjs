/**
 * The Workshop's front screen in a real browser, over the stand-in
 * SillyTavern (test/support/standIn.mjs), with as many characters as a
 * real library holds: the tiles on a desk and on a phone, pictures fetched
 * only near the screen, the find box narrowing without a redraw, the
 * choice of who is shown, the choice of a world or campaign, and the list
 * keeping its place while a character is looked at. Skipped when
 * Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';
const R = '#dwe-root ';
const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 128"><rect width="100" height="128" fill="#345"/><circle cx="50" cy="48" r="24" fill="#ca9"/></svg>';

/** 428 people: every 17th a player character, every 9th without a picture, a few with names that need cutting or care. */
function crowd(n = 428) {
    const first = ['Ada', 'Bram', 'Cass', 'Dov', 'Esme', 'Finn', 'Greta', 'Hale', 'Iris', 'Joss', 'Kira', 'Lorne', 'Mina', 'Nico', 'Oona', 'Pax', 'Quill', 'Rhea', 'Soren', 'Tamsin', 'Ulric', 'Vesper', 'Wren', 'Xan', 'Yara', 'Zoë'];
    const last = ['Ashdown', 'Blackwood', 'Calloway', 'Dray', 'Evermoor', 'Flameveil', 'Graves', 'Holloway', 'Ironwood', 'Jessamine', 'Kessler', 'Lark', 'Marrow', 'Nightingale', 'Oakhart', 'Pike', 'Quince', 'Ravensworth-Montgomery', 'Stone', 'Thorne', 'Underhill', 'Vance', 'Whitlock'];
    return Array.from({ length: n }, (_, i) => {
        const id = `char_crowd${String(i).padStart(5, '0')}`;
        return {
            id, kind: i % 17 === 3 ? 'player' : 'npc', name: `${first[i % first.length]} ${last[(i * 7 + Math.floor(i / first.length)) % last.length]}`,
            aliases: i === 0 ? ['The Nightjar'] : [], color: i % 13 === 6 ? '' : '#7fb4ff', portrait: i % 9 === 4 ? '' : `dwe-portrait-${id}-1.png`, createdAt: 1, updatedAt: 1,
        };
    });
}

/** A browser on the stand-in with the crowd in its library and the app open on the Characters list. `asked` counts the pictures fetched. */
async function open({ phone = false, characters = crowd(), worlds = null, hold = false } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const asked = new Set();
    await page.route('**/user/files/dwe-portrait-*', (route) => {
        const file = new URL(route.request().url()).pathname.split('/').pop();
        asked.add(file);
        return file.includes('crowd00002') ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ contentType: 'image/svg+xml', body: PICTURE });    // one picture's file has gone missing
    });
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    await page.evaluate((list) => { files['dwe-characters.json'] = JSON.stringify({ v: 1, attributes: [], characters: list }); }, characters);
    if (worlds) {
        await page.evaluate(({ worlds, hold }) => {
            for (const w of worlds) files[`dwe-world-${w.id}.json`] = JSON.stringify(w);
            settings.doomsWorldEngine = { v: 1, worlds: worlds.map(w => ({ id: w.id, name: w.name, updatedAt: 1, campaigns: w.campaigns.length, stories: 0, chapters: 0 })) };
            if (!hold) return;
            const real = window.fetch;    // the worlds' files are kept waiting until the test lets them through
            const gate = new Promise((resolve) => { window.letWorldsThrough = resolve; });
            window.fetch = async (url, options) => { if (String(url).includes('dwe-world-')) await gate; return real(url, options); };
        }, { worlds, hold });
    }
    await page.click('#dwe-menu-open');
    await page.click(`${R}.dwe-tab:has-text("Characters")`);
    await page.waitForSelector(`${R}.dwe-tile`);
    return { page, errors, asked, close: async () => { await browser.close(); server.close(); } };
}

const shownTiles = (page) => page.locator(`${R}.dwe-tile:not([hidden])`).count();
const scrollTop = (page) => page.evaluate(() => document.getElementById('dwe-root').scrollTop);
const sideways = (page) => page.evaluate(() => { const el = document.getElementById('dwe-root'); return el.scrollWidth - el.clientWidth; });
/** How many tiles sit in the first row of the first grid. */
const acrossOf = (page) => page.evaluate(() => {
    const tiles = [...document.querySelectorAll('#dwe-root .dwe-roster-grid')[0].children];
    return tiles.filter(t => t.getBoundingClientRect().top === tiles[0].getBoundingClientRect().top).length;
});

test('the Workshop list: 428 characters as tiles, pictures fetched only near the screen, found as you type', { skip }, async () => {
    const { page, errors, asked, close } = await open();
    try {
        assert.equal(await page.locator(`${R}.dwe-tile`).count(), 428);
        assert.equal(await page.locator(`${R}img.dwe-tile-img`).count(), 380);
        assert.ok(await acrossOf(page) >= 6, 'a desk shows many across');
        assert.equal(await sideways(page), 0, 'and the page never scrolls sideways');
        assert.match(await page.textContent(`${R}[data-roster-group="player"] .dwe-h2`), /Player characters\s*25/);
        assert.match(await page.textContent(`${R}[data-roster-group="npc"] .dwe-h2`), /NPCs\s*403/);

        // a tile: the picture, tall like a portrait, and the name under it
        const shape = await page.evaluate(() => {
            const tile = document.querySelector('#dwe-root .dwe-tile');
            const pic = tile.querySelector('.dwe-tile-pic').getBoundingClientRect();
            const name = tile.querySelector('.dwe-tile-name').getBoundingClientRect();
            return { tall: pic.height / pic.width, under: name.top >= pic.bottom, text: tile.querySelector('.dwe-tile-name').textContent, mark: getComputedStyle(tile.querySelector('.dwe-tile-open'), '::after').content };
        });
        assert.ok(Math.abs(shape.tall - 5 / 4) < 0.05, `the picture is 4 wide by 5 high, as every picture of a character is (${shape.tall})`);
        assert.equal(shape.under, true);
        assert.equal(shape.text, 'Ada Ravensworth-Montgomery');
        assert.equal(shape.mark, 'none', 'no list-row arrow on a tile');

        // only the pictures near the screen were asked for
        await page.waitForFunction(() => document.querySelector('#dwe-root img.dwe-tile-img').complete);
        await page.waitForTimeout(300);
        assert.ok(asked.size > 0 && asked.size < 250, `${asked.size} of 380 pictures fetched with the list at its top`);
        assert.equal(await page.evaluate(() => [...document.querySelectorAll('#dwe-root img.dwe-tile-img')].every(i => i.loading === 'lazy')), true);

        // typing narrows the tiles where they stand: the box is never replaced, so a phone keeps its keyboard
        await page.evaluate(() => { window.findBox = document.querySelector('#dwe-root .dwe-roster-find'); window.firstTile = document.querySelector('#dwe-root .dwe-tile'); });
        await page.click(`${R}.dwe-roster-find`);
        await page.keyboard.type('zoe');
        assert.equal(await shownTiles(page), 16, '"zoe" finds every Zoë');
        assert.equal(await page.evaluate(() => document.activeElement === window.findBox && window.findBox.isConnected && window.firstTile.isConnected), true, 'nothing was redrawn');
        assert.match(await page.textContent(`${R}[data-roster-group="npc"] .dwe-roster-count`), /^15 of 403$/);
        assert.match(await page.textContent(`${R}[data-roster-group="player"] .dwe-roster-count`), /^1 of 25$/);
        await page.keyboard.type(' ash');
        assert.deepEqual(await page.locator(`${R}.dwe-tile:not([hidden]) .dwe-tile-name`).allTextContents(), ['Zoë Ashdown']);
        assert.equal(await page.isVisible(`${R}[data-roster-group="player"]`), false, 'a group with nobody left is put away');
        await page.fill(`${R}.dwe-roster-find`, 'nightjar');
        assert.deepEqual(await page.locator(`${R}.dwe-tile:not([hidden]) .dwe-tile-name`).allTextContents(), ['Ada Ashdown'], 'found by another name they go by');
        await page.fill(`${R}.dwe-roster-find`, 'nobody here');
        assert.equal(await shownTiles(page), 0);
        assert.equal(await page.isVisible(`${R}.dwe-roster-none`), true);
        await page.click(`${R}[data-action="roster-clear"]`);
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root .dwe-tile:not([hidden])').length === 428);
        assert.equal(await page.inputValue(`${R}.dwe-roster-find`), '');
        assert.equal(await page.isVisible(`${R}.dwe-roster-none`), false);

        // who is shown: those with a picture, those without
        await page.selectOption(`${R}.dwe-roster-pick`, 'without');
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root .dwe-tile').length === 48);
        assert.equal(await page.locator(`${R}img.dwe-tile-img`).count(), 0);
        assert.equal(await page.inputValue(`${R}.dwe-roster-pick`), 'without');
        await page.fill(`${R}.dwe-roster-find`, 'esme');
        assert.equal(await shownTiles(page), 2, 'the find box narrows what the choice leaves: two of the sixteen called Esme have no picture');
        await page.fill(`${R}.dwe-roster-find`, '');
        await page.selectOption(`${R}.dwe-roster-pick`, 'with');
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root .dwe-tile').length === 380);
        await page.selectOption(`${R}.dwe-roster-pick`, 'all');
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root .dwe-tile').length === 428);

        // a picture whose file has gone missing leaves a plain tile, not a broken one
        const missing = await page.evaluate(async () => {
            const img = document.querySelector('#dwe-root img.dwe-tile-img[src*="crowd00002"]');
            img.loading = 'eager';
            await new Promise(r => { if (img.complete) r(); else { img.onload = r; img.onerror = r; } });
            const box = img.closest('.dwe-tile-pic').getBoundingClientRect();
            return { broken: img.naturalWidth === 0, tall: box.height / box.width, name: img.closest('.dwe-tile').querySelector('.dwe-tile-name').textContent };
        });
        assert.equal(missing.broken, true);
        assert.ok(Math.abs(missing.tall - 5 / 4) < 0.05, 'its tile keeps its shape');
        assert.equal(missing.name, 'Cass Oakhart');

        // the list keeps what was typed and its place while a character is looked at
        await page.fill(`${R}.dwe-roster-find`, 'a');
        const narrowed = await shownTiles(page);
        await page.evaluate(() => { document.getElementById('dwe-root').scrollTop = 2400; });
        const left = await scrollTop(page);
        assert.ok(left > 1000, 'far enough down to tell');
        const opened = await page.evaluate(() => {
            const el = document.getElementById('dwe-root');
            const mid = el.getBoundingClientRect().height / 2;
            const tile = [...el.querySelectorAll('.dwe-tile:not([hidden])')].find(t => t.getBoundingClientRect().top > mid - 60);
            tile.querySelector('.dwe-tile-open').click();
            return tile.querySelector('.dwe-tile-name').textContent;
        });
        await page.waitForSelector(`${R}form[data-action="char-save"]`);
        assert.equal(await page.inputValue(`${R}input[name="name"]`), opened);
        assert.equal(await scrollTop(page), 0, 'the character\'s page starts at its top');
        await page.click(`${R}.dwe-tab:has-text("Voice")`);
        await page.click(`${R}.dwe-crumb:has-text("Characters")`);
        await page.waitForSelector(`${R}.dwe-tile:not([hidden])`);
        assert.equal(await page.inputValue(`${R}.dwe-roster-find`), 'a');
        assert.equal(await shownTiles(page), narrowed);
        assert.equal(await scrollTop(page), left, 'back where it was left');
        // from another tab it starts afresh
        await page.evaluate(() => { document.getElementById('dwe-root').scrollTop = 0; });
        await page.click(`${R}.dwe-tab:has-text("Settings")`);
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await page.waitForSelector(`${R}.dwe-tile`);
        assert.equal(await page.inputValue(`${R}.dwe-roster-find`), '');
        assert.equal(await shownTiles(page), 428);

        // a new character from the bar: the form stands in its place, and Escape puts the bar back
        await page.click(`${R}[data-action="add-open"][data-kind="npc"]`);
        await page.waitForSelector(`${R}form[data-action="add-save"] input[name="name"]:focus`);
        assert.equal(await page.locator(`${R}.dwe-roster-find`).count(), 0);
        await page.keyboard.press('Escape');
        await page.waitForSelector(`${R}.dwe-roster-find`);
        await page.click('text=+ New player character');
        await page.fill('.dwe-input', 'Aaron Zed');    // the first box on the screen is the new name's, as on every list
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${R}form[data-action="char-save"]`);
        await page.click(`${R}.dwe-crumb:has-text("Characters")`);
        await page.waitForSelector(`${R}.dwe-item-open:has-text("Aaron Zed")`);
        assert.equal(await page.locator(`${R}[data-roster-group="player"] .dwe-tile`).first().locator('.dwe-tile-name').textContent(), 'Aaron Zed');
        assert.match(await page.textContent(`${R}[data-roster-group="player"] .dwe-roster-count`), /^26$/);
        assert.deepEqual(errors, []);
    } finally {
        await close();
    }
});

test('the Workshop list on a phone: three tiles across, nothing wider than the screen, a tap opens a character', { skip }, async () => {
    const { page, errors, close } = await open({ phone: true });
    try {
        assert.equal(await acrossOf(page), 3);
        assert.equal(await sideways(page), 0);
        const fits = await page.evaluate(() => [...document.querySelectorAll('#dwe-root .dwe-roster-bar *, #dwe-root .dwe-tile')].every(el => { const b = el.getBoundingClientRect(); return b.left >= 0 && b.right <= window.innerWidth + 0.5; }));
        assert.equal(fits, true, 'the bar and every tile are inside the screen');
        assert.equal(await page.evaluate(() => [...document.querySelectorAll('#dwe-root .dwe-roster-new')].every(b => b.getBoundingClientRect().height < 50)), true, 'the "new" buttons keep to one line');
        assert.ok(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#dwe-root .dwe-roster-find')).fontSize)) >= 16, 'the find box is not zoomed into when tapped');

        // names of every length stay inside their tile
        const spill = await page.evaluate(() => [...document.querySelectorAll('#dwe-root .dwe-tile')].filter(t => { const n = t.querySelector('.dwe-tile-name').getBoundingClientRect(); const b = t.getBoundingClientRect(); return n.left < b.left || n.right > b.right || n.bottom > b.bottom; }).length);
        assert.equal(spill, 0);

        await page.tap(`${R}.dwe-roster-find`);
        await page.keyboard.type('rhea');
        assert.equal(await shownTiles(page), 16);
        assert.equal(await page.evaluate(() => document.activeElement === document.querySelector('#dwe-root .dwe-roster-find')), true, 'the box keeps the keyboard while tiles are narrowed');
        await page.tap(`${R}.dwe-tile:not([hidden]) .dwe-tile-open`);
        await page.waitForSelector(`${R}form[data-action="char-save"]`);
        assert.match(await page.inputValue(`${R}input[name="name"]`), /^Rhea /);
        await page.tap(`${R}.dwe-crumb:has-text("Characters")`);
        await page.waitForSelector(`${R}.dwe-tile:not([hidden])`);
        assert.equal(await page.inputValue(`${R}.dwe-roster-find`), 'rhea');
        assert.equal(await sideways(page), 0);
        assert.deepEqual(errors, []);
    } finally {
        await close();
    }
});

// ─── Where: a world, one of its campaigns, or no campaign yet ───────────────

const place = { eld: 'w_tile00eld1', city: 'w_tile0city1', wine: 'c_tile0wine1', descent: 'c_tile0desc1', escrow: 'c_tile0escr1' };
const campaignOf = (id, name) => ({ id, name, icon: '', about: '', lorebooks: [], createdAt: 1, stories: [] });
const WORLDS = [
    { v: 1, id: place.eld, name: 'The Eld', about: '', lorebooks: [], createdAt: 1, updatedAt: 1, openings: [], campaigns: [campaignOf(place.wine, 'Bloodwine'), campaignOf(place.descent, 'First Descent')] },
    { v: 1, id: place.city, name: 'Night City', about: '', lorebooks: [], createdAt: 1, updatedAt: 1, openings: [], campaigns: [campaignOf(place.escrow, 'Escrow')] },
];
/** 60 people: every 5th has a version for Bloodwine with a picture of its own, every 7th one for Escrow. */
function placedCrowd() {
    return crowd(60).map((c, i) => ({
        ...c,
        versions: [
            ...(i % 5 === 0 ? [{ campaign: place.wine, world: place.eld, portrait: `dwe-portrait-${c.id}-2.png`, description: 'As Bloodwine has them.', createdAt: 2, updatedAt: 2 }] : []),
            ...(i % 7 === 0 ? [{ campaign: place.escrow, world: place.city, portrait: c.portrait, description: 'As Escrow has them.', createdAt: 3, updatedAt: 3 }] : []),
        ],
    }));
}

test('the Workshop list by world and campaign: the choice arrives without a redraw, narrows the tiles, and opens a character on that version', { skip }, async () => {
    const { page, errors, close } = await open({ characters: placedCrowd(), worlds: WORLDS, hold: true });
    const where = `${R}select.dwe-roster-where`;
    const pick = async (value, tilesLeft) => { await page.selectOption(where, value); await page.waitForFunction((n) => document.querySelectorAll('#dwe-root .dwe-tile').length === n, tilesLeft); };
    try {
        // Until the worlds' files are read there is nothing to choose, and the tiles are already up
        assert.equal(await page.locator(`${R}.dwe-tile`).count(), 60);
        assert.equal(await page.locator(where).count(), 0);
        assert.equal(await page.locator(`${R}[data-roster-part="where"]`).count(), 1);

        // Someone is typing when the campaigns arrive: only the choice is put in
        await page.click(`${R}.dwe-roster-find`);
        await page.keyboard.type('a');
        await page.evaluate(() => { window.firstTile = document.querySelector('#dwe-root .dwe-tile'); window.findBox = document.querySelector('#dwe-root .dwe-roster-find'); window.letWorldsThrough(); });
        await page.waitForSelector(where);
        assert.deepEqual(await page.evaluate(() => [window.firstTile.isConnected, document.activeElement === window.findBox, window.findBox.value]), [true, true, 'a'], 'no tile was drawn again and the find box kept its place');
        assert.deepEqual(await page.locator(`${where} optgroup`).evaluateAll(els => els.map(g => [g.label, [...g.children].map(o => o.textContent)])), [
            ['Night City', ['All of Night City (9)', 'Escrow (9)']],
            ['The Eld', ['All of The Eld (12)', 'Bloodwine (12)', 'First Descent (0)']],
        ]);
        assert.deepEqual(await page.locator(`${where} > option`).allTextContents(), ['Everywhere', 'No campaign yet (41)']);
        await page.fill(`${R}.dwe-roster-find`, '');

        // A campaign: who has a version for it, each as that campaign has them
        await pick(`c:${place.wine}`, 12);
        assert.equal(await page.locator(where).inputValue(), `c:${place.wine}`);
        const pictures = await page.locator(`${R}img.dwe-tile-img`).evaluateAll(els => els.map(e => e.getAttribute('src')));
        assert.equal(pictures.length, 12);
        assert.ok(pictures.every(src => /-2\.png$/.test(src)), 'the pictures Bloodwine has of them');

        // Opened from here, a character opens on that campaign's version; back on the list, the choice is kept
        const name = await page.locator(`${R}.dwe-tile .dwe-tile-name`).first().innerText();
        await page.locator(`${R}.dwe-tile-open`).first().click();
        await page.waitForSelector(`${R}.dwe-vtile-here`);
        assert.match(await page.locator(`${R}.dwe-vtile-here`).innerText(), /Bloodwine/);
        assert.equal(await page.inputValue(`${R}form[data-action="char-save"] textarea[name="description"]`), 'As Bloodwine has them.');
        await page.click(`${R}.dwe-crumb:has-text("Characters")`);
        await page.waitForSelector(where);
        assert.equal(await page.locator(where).inputValue(), `c:${place.wine}`);
        assert.equal(await page.locator(`${R}.dwe-tile`).count(), 12);
        assert.equal(await page.locator(`${R}.dwe-tile .dwe-tile-name`).first().innerText(), name);

        // A world: everyone in any of its campaigns, as Base
        await pick(`w:${place.eld}`, 12);
        assert.ok((await page.locator(`${R}img.dwe-tile-img`).evaluateAll(els => els.map(e => e.getAttribute('src')))).every(src => /-1\.png$/.test(src)));
        await pick(`w:${place.city}`, 9);
        await pick('none', 41);

        // With the other ways of narrowing
        await pick(`c:${place.escrow}`, 9);
        await page.selectOption(`${R}select[data-roster-input="show"]`, 'without');
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root .dwe-tile').length < 9);
        assert.equal(await page.locator(`${R}img.dwe-tile-img`).count(), 0);
        assert.equal(await page.locator(where).inputValue(), `c:${place.escrow}`, 'one choice does not undo the other');
        await page.selectOption(`${R}select[data-roster-input="show"]`, 'all');
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root .dwe-tile').length === 9);

        // Nobody there yet: it says how someone gets there, and "Show everyone" brings them all back
        await pick(`c:${place.descent}`, 0);
        assert.match(await page.locator(`${R}.dwe-roster-none`).innerText(), /Nobody is in First Descent yet\. A character joins a campaign when they have a version for it/);
        await page.click(`${R}[data-action="roster-clear"]`);
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root .dwe-tile').length === 60);
        assert.equal(await page.locator(where).inputValue(), '');

        // On a phone the bar still fits
        await page.setViewportSize({ width: 390, height: 760 });
        assert.equal(await sideways(page), 0, 'nothing wider than the screen');
        const edge = await page.locator(where).evaluate(el => el.getBoundingClientRect().right);
        assert.ok(edge <= 390, `the choice ends inside the screen (${edge})`);
        assert.deepEqual(errors, []);
    } finally {
        await close();
    }
});
