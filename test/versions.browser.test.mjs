/**
 * A character's versions in a real browser, over the stand-in SillyTavern
 * page: making a campaign's version from the strip, giving it its own
 * text and picture, going between it and Base, removing it, and the strip
 * on a phone. Skipped when Playwright isn't installed.
 *
 * The worlds and the library are put straight into the stand-in's files
 * and the test goes to the character's page by route, so nothing here
 * depends on how the Characters list looks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { serveStandIn, ROOT } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-${name}.png`) });

const ids = { eld: 'w_vers00eld1', city: 'w_vers0city1', wine: 'c_vers0wine1', descent: 'c_vers0desc1', escrow: 'c_vers0escr1', mara: 'char_versmara1', jack: 'char_versjack1' };
const campaign = (id, name, icon = '') => ({ id, name, icon, about: '', lorebooks: [], createdAt: 1, stories: [] });
const WORLDS = [
    { v: 1, id: ids.eld, name: 'The Eld', about: '', lorebooks: [], createdAt: 1, updatedAt: 1, openings: [], campaigns: [campaign(ids.wine, 'Bloodwine', 'chalice'), campaign(ids.descent, 'First Descent', 'skull')] },
    { v: 1, id: ids.city, name: 'Night City', about: '', lorebooks: [], createdAt: 1, updatedAt: 1, openings: [], campaigns: [campaign(ids.escrow, 'Escrow', 'briefcase')] },
];
const BASE_PIC = `dwe-portrait-${ids.mara}-1.png`;
const JOY = `dwe-expr-${ids.mara}-joy-1.png`;
const LIBRARY = {
    v: 1, attributes: [],
    characters: [
        { id: ids.mara, kind: 'npc', name: 'Mara', aliases: ['The Fixer'], pronouns: 'she/her', color: '#e0707c', description: 'A fixer who has never once been early and never once been wrong.', personality: 'Dry and exact.', quotes: ['"You\'re late."'], appearance: 'Red coat, rain in her hair.', portrait: BASE_PIC, expressions: { joy: JOY }, voice: { source: 'stock', id: 'Kore', note: 'dry' }, createdAt: 1, updatedAt: 1 },
        { id: ids.jack, kind: 'player', name: 'Jack', color: '#7fb4ff', description: 'A courier.', createdAt: 1, updatedAt: 1 },
    ],
};

/** A plain bust in a colour, standing in for a saved picture file. */
const bust = (tint) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 128"><rect width="100" height="128" fill="#1b1e26"/><path d="M8 128 Q10 92 38 86 L62 86 Q90 92 92 128 Z" fill="${tint}"/><ellipse cx="50" cy="50" rx="21" ry="25" fill="#d9a98a"/><path d="M27 50 Q24 18 50 18 Q76 18 73 50 Q70 32 50 30 Q32 32 27 50 Z" fill="#3a1420"/></svg>`;
/** A 1 by 1 PNG, for a picture "uploaded" in the test. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const goTo = (page, route) => page.evaluate((r) => {
    const b = document.createElement('button');
    b.dataset.action = 'go';
    b.dataset.route = JSON.stringify(r);
    document.getElementById('dwe-root').append(b);
    b.click();
}, route);

async function open(browser, context, library = LIBRARY) {
    const server = await serveStandIn();
    const page = await browser.newPage(context);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    // Saved pictures are drawn as stand-in busts: red for the first picture a character had, violet for any later one.
    await page.route('**/user/files/dwe-*', (route) => {
        const file = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
        if (!/\.(png|jpe?g|webp|gif)$/i.test(file)) return route.fallback();
        return route.fulfill({ contentType: 'image/svg+xml', body: bust(/-1\.png$/.test(file) ? '#e0707c' : '#8f6ae0') });
    });
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    await page.evaluate(({ worlds, library }) => {
        for (const w of worlds) files[`dwe-world-${w.id}.json`] = JSON.stringify(w);
        files['dwe-characters.json'] = JSON.stringify(library);
        settings.doomsWorldEngine = { v: 1, worlds: worlds.map(w => ({ id: w.id, name: w.name, updatedAt: 1, campaigns: w.campaigns.length, stories: 0, chapters: 0 })) };
    }, { worlds: WORLDS, library });
    await page.click('#dwe-menu-open');
    await page.waitForSelector('#dwe-root');
    const saved = () => page.evaluate(() => JSON.parse(files['dwe-characters.json']));
    const mara = async () => (await saved()).characters.find(c => c.name.startsWith('Mara'));
    const tiles = () => page.locator('#dwe-root .dwe-vstrip-row .dwe-vtile:not(.dwe-vtile-add) .dwe-vtile-name').allInnerTexts();
    const here = () => page.locator('#dwe-root .dwe-vtile-here .dwe-vtile-name').innerText();
    return { page, errors, saved, mara, tiles, here, close: async () => { await page.close(); server.close(); } };
}

test('versions: make one for a campaign, give it its own text and picture, go back to Base, and remove it after being asked', { skip }, async () => {
    const browser = await chromium.launch();
    const t = await open(browser, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: SCALE });
    const { page } = t;
    try {
        await goTo(page, { level: 'character', characterId: ids.mara });
        await page.waitForSelector('#dwe-root .dwe-vstrip [data-action="version-add-open"]');    // the worlds were read: campaigns can be offered
        assert.deepEqual(await t.tiles(), ['Base']);
        assert.equal(await t.here(), 'Base');

        // The form offers every campaign, by world
        await page.click('#dwe-root [data-action="version-add-open"]');
        await page.waitForSelector('#dwe-root form.dwe-vstrip-form');
        assert.equal(await page.evaluate(() => document.activeElement.name), 'campaign', 'ready to pick the campaign');
        assert.deepEqual(await page.locator('#dwe-root select[name=campaign] optgroup').evaluateAll(els => els.map(g => [g.label, [...g.children].map(o => o.textContent)])), [['Night City', ['Escrow']], ['The Eld', ['Bloodwine', 'First Descent']]]);
        await page.selectOption('#dwe-root select[name=campaign]', ids.wine);
        await shot(page, 'versions-new');
        await page.click('#dwe-root form.dwe-vstrip-form button[type=submit]');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Bloodwine")');
        assert.deepEqual(await t.tiles(), ['Base', 'Bloodwine']);
        assert.match(await page.locator('#dwe-root .dwe-vstrip-note').innerText(), /Mara in Bloodwine, a campaign of The Eld\./);
        assert.equal(await page.locator('#dwe-root .dwe-sub').first().innerText(), 'NPC · Bloodwine version');
        let saved = await t.mara();
        assert.deepEqual(saved.versions.map(v => [v.campaign, v.world, v.description, v.portrait]), [[ids.wine, ids.eld, LIBRARY.characters[0].description, BASE_PIC]], 'a copy of Base, sharing its picture');

        // Its own description; the name, changed here, is everyone's
        await page.fill('#dwe-root textarea[name=description]', 'A court vampire who collects debts in blood.');
        await page.fill('#dwe-root input[name=name]', 'Mara Vale');
        await page.click('#dwe-root form.dwe-sheet button[type=submit]');
        await page.waitForSelector('#dwe-root .dwe-saved');
        assert.equal(await t.here(), 'Bloodwine', 'saving stays on the version');
        saved = await t.mara();
        assert.deepEqual([saved.name, saved.description, saved.versions[0].description], ['Mara Vale', LIBRARY.characters[0].description, 'A court vampire who collects debts in blood.']);

        // Its own picture: Base's file is left alone
        await page.setInputFiles('#dwe-root input[data-action="char-portrait"]', { name: 'court.png', mimeType: 'image/png', buffer: PNG });
        await page.waitForFunction((base) => { const c = JSON.parse(files['dwe-characters.json']).characters[0]; return c.versions[0].portrait && c.versions[0].portrait !== base; }, BASE_PIC);
        saved = await t.mara();
        assert.equal(saved.portrait, BASE_PIC);
        assert.equal(await t.here(), 'Bloodwine');
        const pics = await page.locator('#dwe-root .dwe-vstrip-row .dwe-vtile-pic').evaluateAll(els => els.map(e => e.getAttribute('src')));
        assert.deepEqual(pics, [`/user/files/${BASE_PIC}`, `/user/files/${saved.versions[0].portrait}`], 'each tile shows its own picture');
        await page.waitForFunction(() => [...document.querySelectorAll('#dwe-root .dwe-vstrip-row img')].every(i => i.complete && i.naturalWidth > 0));
        await page.evaluate(() => { document.getElementById('dwe-root').scrollTop = 0; });
        await shot(page, 'versions-campaign');

        // The Personality tab is the version's own too: it starts with Base's, and saving changes only the version
        await page.click('#dwe-root .dwe-subtabs .dwe-tab:has-text("Personality")');
        await page.waitForSelector('#dwe-root form[data-action="personality-save"]');
        assert.equal(await t.here(), 'Bloodwine');
        assert.equal(await page.locator('#dwe-root textarea[name=quote]').first().inputValue(), '"You\'re late."');
        await page.fill('#dwe-root textarea[name=personality]', 'Cold, patient, amused.');
        await page.locator('#dwe-root textarea[name=quote]').first().fill('"Kneel."');
        await page.click('#dwe-root form[data-action="personality-save"] button[type=submit]');
        await page.waitForSelector('#dwe-root .dwe-saved');
        saved = await t.mara();
        assert.deepEqual([saved.personality, saved.quotes, saved.versions[0].personality, saved.versions[0].quotes], ['Dry and exact.', ['"You\'re late."'], 'Cold, patient, amused.', ['"Kneel."']]);

        // A box added and not saved on one version is not carried to another (a saved quote always has one empty box after it)
        await page.click('#dwe-root [data-action="quote-add"]');
        await page.waitForFunction(() => document.querySelectorAll('#dwe-root textarea[name=quote]').length === 3);
        await page.click('#dwe-root .dwe-vstrip-row button.dwe-vtile:has-text("Base")');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Base")');
        assert.equal(await page.locator('#dwe-root textarea[name=personality]').inputValue(), 'Dry and exact.');
        assert.equal(await page.locator('#dwe-root textarea[name=quote]').count(), 2);
        await page.click('#dwe-root .dwe-vstrip-row button.dwe-vtile:has-text("Bloodwine")');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Bloodwine")');
        assert.equal(await page.locator('#dwe-root textarea[name=personality]').inputValue(), 'Cold, patient, amused.');

        // The other tabs keep the version; mood pictures and voice are its own copy
        await page.click('#dwe-root .dwe-subtabs .dwe-tab:has-text("Voice")');
        await page.waitForSelector('#dwe-root form[data-action="voice-save"]');
        assert.equal(await t.here(), 'Bloodwine');
        await page.selectOption('#dwe-root select[name=voice]', 'stock:Puck');
        await page.click('#dwe-root form[data-action="voice-save"] button[type=submit]');
        await page.waitForSelector('#dwe-root .dwe-saved');
        saved = await t.mara();
        assert.deepEqual([saved.voice.id, saved.versions[0].voice.id], ['Kore', 'Puck']);

        // Base, from the strip, on the same tab, with its own voice
        await page.click('#dwe-root .dwe-vstrip-row button.dwe-vtile:has-text("Base")');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Base")');
        assert.equal(await page.locator('#dwe-root select[name=voice]').inputValue(), 'stock:Kore');
        assert.match(await page.locator('#dwe-root .dwe-vstrip-note').innerText(), /Base: who Mara Vale is wherever a campaign has no version of its own\./);
        await page.click('#dwe-root .dwe-subtabs .dwe-tab:has-text("Identity")');
        assert.equal(await page.locator('#dwe-root textarea[name=description]').inputValue(), LIBRARY.characters[0].description);

        // A second version, copied from the first
        await page.click('#dwe-root .dwe-vstrip-row button.dwe-vtile:has-text("Bloodwine")');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Bloodwine")');
        await page.click('#dwe-root [data-action="version-add-open"]');
        assert.deepEqual(await page.locator('#dwe-root select[name=campaign] option').allInnerTexts(), ['Escrow', 'First Descent'], 'a campaign with a version is not offered again');
        assert.equal(await page.locator('#dwe-root select[name=from]').inputValue(), ids.wine, 'the version being looked at is what a new one copies');
        await page.selectOption('#dwe-root select[name=campaign]', ids.escrow);
        await page.click('#dwe-root form.dwe-vstrip-form button[type=submit]');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Escrow")');
        saved = await t.mara();
        assert.deepEqual(saved.versions.map(v => [v.campaign, v.world, v.description]), [[ids.wine, ids.eld, 'A court vampire who collects debts in blood.'], [ids.escrow, ids.city, 'A court vampire who collects debts in blood.']]);
        const shared = saved.versions[0].portrait;
        assert.equal(saved.versions[1].portrait, shared);

        // Removing asks first; the picture the other version still uses stays, and so does Base
        await page.evaluate((f) => { files[f] = 'picture'; }, shared);
        await page.click('#dwe-root [data-action="version-remove-ask"]');
        assert.match(await page.locator('#dwe-root .dwe-vstrip .dwe-confirm').innerText(), /Remove the Escrow version of Mara Vale\? Escrow goes back to Base, and pictures only this version uses are deleted\./);
        await page.click('#dwe-root .dwe-vstrip [data-action="delete-no"]');
        assert.deepEqual(await t.tiles(), ['Base', 'Bloodwine', 'Escrow'], 'kept');
        await page.click('#dwe-root [data-action="version-remove-ask"]');
        await page.click('#dwe-root [data-action="version-remove-yes"]');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Base")');
        assert.deepEqual(await t.tiles(), ['Base', 'Bloodwine']);
        assert.equal(await page.evaluate((f) => f in files, shared), true, 'Bloodwine still shows that picture');
        await page.click('#dwe-root .dwe-vstrip-row button.dwe-vtile:has-text("Bloodwine")');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Bloodwine")');
        await page.click('#dwe-root [data-action="version-remove-ask"]');
        await page.click('#dwe-root [data-action="version-remove-yes"]');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Base")');
        await page.waitForSelector('#dwe-root [data-action="version-add-open"]');
        assert.deepEqual(await t.tiles(), ['Base']);
        assert.equal(await page.evaluate((f) => f in files, shared), false, 'the last version to use it is gone, and so is the file');
        saved = await t.mara();
        assert.deepEqual([saved.versions, saved.portrait, saved.description], [[], BASE_PIC, LIBRARY.characters[0].description], 'Base is as it always was');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
        await browser.close();
    }
});

test('versions from DES: the copy asks where each DES campaign goes, and brings its versions over', { skip }, async () => {
    const browser = await chromium.launch();
    const t = await open(browser, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: SCALE }, { v: 1, attributes: [], characters: [] });
    const { page } = t;
    const pic = `data:image/png;base64,${PNG.toString('base64')}`;
    try {
        // DES, with "Bloodwine" its active campaign (its versions are in the stores, Base waits behind) and a second campaign with a version kept aside
        await page.evaluate((pic) => {
            settings['third-party/Dooms-Enhancement-Suite'] = {
                lorebook: { activeCampaignId: 'camp_wine', campaigns: { camp_wine: { name: 'Bloodwine' }, camp_run: { name: 'The Kessler run' } } },
                userCharacters: { Jack: { injection: { description: 'A courier.' } } },
                characterInjection: { Mara: { description: 'Mara of the court.' }, Rook: { description: 'Muscle for hire.' } },
                npcAvatars: { Mara: pic },
                characterColors: { Mara: '#e0707c' },
                knownCharacters: { Mara: {}, Rook: {} },
                campaignBaseShadow: { Mara: { injection: { description: 'Mara the fixer.' }, avatar: pic } },
                campaignProfiles: { camp_wine: { Mara: { injection: { description: 'Mara of the court.' } } }, camp_run: { Mara: { injection: { description: 'Mara on the Kessler run.' } }, Rook: { injection: { description: 'Rook on the Kessler run.' } } } },
            };
        }, pic);
        await goTo(page, { level: 'des-copy' });
        await page.waitForSelector('#dwe-root select[name="campaign:camp_wine"]');
        assert.equal(await page.locator('#dwe-root select[name="campaign:camp_wine"]').inputValue(), `c:${ids.eld}:${ids.wine}`, 'the campaign of the same name is picked');
        assert.equal(await page.locator('#dwe-root select[name="campaign:camp_run"]').inputValue(), 'new:n', 'no campaign here has the other one\'s name: it would be made new');
        assert.match((await page.locator('#dwe-root .dwe-vimport').first().innerText()).replace(/\s+/g, ' '), /Bloodwine: 1 character version .*The Kessler run: 2 character versions/);
        await page.selectOption('#dwe-root select[name="campaign:camp_run"]', `c:${ids.city}:${ids.escrow}`);
        await page.waitForFunction(() => !/new campaign/.test(document.querySelector('#dwe-root .dwe-import-go').textContent));    // the plan followed the choice
        await shot(page, 'versions-import');
        await page.click('#dwe-root form[data-action="des-copy-run"] button[type=submit]');
        await page.waitForSelector('#dwe-root .dwe-import-progress:has-text("Done.")');
        assert.match(await page.locator('#dwe-root .dwe-body').innerText(), /3 characters and 3 campaign versions/);
        const saved = await t.saved();
        const mara = saved.characters.find(c => c.name === 'Mara');
        assert.equal(mara.description, 'Mara the fixer.');
        assert.deepEqual(mara.versions.map(v => [v.campaign, v.world, v.description, v.portrait === mara.portrait, v.imported.pending]), [
            [ids.wine, ids.eld, 'Mara of the court.', true, false],
            [ids.escrow, ids.city, 'Mara on the Kessler run.', false, false],
        ], 'each version where it was sent, and the same picture is one file');
        assert.match(mara.portrait, /^dwe-portrait-/);
        assert.deepEqual(saved.characters.find(c => c.name === 'Rook').versions.map(v => [v.campaign, v.description]), [[ids.escrow, 'Rook on the Kessler run.']]);

        // The versions show on the character's page; a second look at the import finds nothing left to bring
        await goTo(page, { level: 'character', characterId: mara.id });
        await page.waitForSelector('#dwe-root .dwe-vstrip-row');
        assert.deepEqual(await t.tiles(), ['Base', 'Bloodwine', 'Escrow']);
        await goTo(page, { level: 'des-copy' });
        await page.waitForSelector('#dwe-root .dwe-saved:has-text("Everything from DES is already here.")');
        assert.equal(await page.locator('#dwe-root select[name="campaign:camp_run"]').inputValue(), `c:${ids.city}:${ids.escrow}`, 'where its versions went is remembered');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
        await browser.close();
    }
});

test('versions on a phone: many tiles scroll inside their own row, and the page never scrolls sideways', { skip }, async () => {
    const browser = await chromium.launch();
    const many = JSON.parse(JSON.stringify(LIBRARY));
    many.characters[0].versions = [
        { campaign: ids.wine, world: ids.eld, description: 'A court vampire.', portrait: `dwe-portrait-${ids.mara}-2.png`, expressions: {} },
        { campaign: ids.descent, world: ids.eld, description: 'A guide below.', portrait: '', expressions: {} },
        { campaign: ids.escrow, world: ids.city, description: 'The fixer.', portrait: BASE_PIC, expressions: {} },
        { campaign: 'c_vers0gone1', world: 'w_vers0gone1', description: 'From a campaign since deleted.', portrait: '', expressions: {} },
    ];
    const t = await open(browser, { viewport: { width: 390, height: 780 }, deviceScaleFactor: Math.max(SCALE, 2), isMobile: true, hasTouch: true }, many);
    const { page } = t;
    try {
        await goTo(page, { level: 'character', characterId: ids.mara, version: ids.wine });
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Bloodwine")');
        await page.waitForFunction(() => /deleted/.test(document.querySelector('#dwe-root .dwe-vstrip-row').textContent));    // the worlds were read
        assert.deepEqual(await t.tiles(), ['Base', 'Bloodwine', 'First Descent', 'Escrow', 'A campaign that was deleted']);
        assert.equal(await page.locator('#dwe-root [data-action="version-add-open"]').count(), 0, 'every campaign has its version: nothing to offer');
        const sizes = await page.evaluate(() => {
            const row = document.querySelector('#dwe-root .dwe-vstrip-row');
            const root = document.getElementById('dwe-root');
            return { rowWide: row.scrollWidth > row.clientWidth, pageWide: root.scrollWidth > root.clientWidth, doc: document.documentElement.scrollWidth > window.innerWidth };
        });
        assert.deepEqual(sizes, { rowWide: true, pageWide: false, doc: false });
        await page.waitForFunction(() => [...document.querySelectorAll('#dwe-root .dwe-vstrip-row img')].every(i => i.complete && i.naturalWidth > 0));
        await shot(page, 'versions-phone');

        // The last tile is reached by scrolling the row, and a version whose campaign is gone can still be opened and removed
        await page.locator('#dwe-root .dwe-vstrip-row button.dwe-vtile:has-text("A campaign that was deleted")').scrollIntoViewIfNeeded();
        await page.click('#dwe-root .dwe-vstrip-row button.dwe-vtile:has-text("A campaign that was deleted")');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("A campaign that was deleted")');
        assert.equal(await page.locator('#dwe-root textarea[name=description]').inputValue(), 'From a campaign since deleted.');
        await page.click('#dwe-root [data-action="version-remove-ask"]');
        assert.match(await page.locator('#dwe-root .dwe-vstrip .dwe-confirm').innerText(), /Base is kept/);
        await page.click('#dwe-root [data-action="version-remove-yes"]');
        await page.waitForSelector('#dwe-root .dwe-vtile-here:has-text("Base")');
        assert.deepEqual((await t.mara()).versions.map(v => v.campaign), [ids.wine, ids.descent, ids.escrow]);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
        await browser.close();
    }
});
