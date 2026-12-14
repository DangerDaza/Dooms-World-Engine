/**
 * The space limits and the prompt viewer inside a real SillyTavern, with a
 * stand-in model: what the model is actually sent, and what the viewer
 * says was sent. A world with a long description is put in SillyTavern's
 * files, a lorebook of four always-on entries among SillyTavern's own
 * lorebooks, where the world links it by name, and a chapter is started
 * through the app's own screens, and each request the model gets is read:
 * with the limits on, the description is cut at the end of a sentence and
 * the two lowest entries are left out; the viewer shows the same, in
 * SillyTavern's own token counts; with the limits off, everything goes.
 * Skipped unless a SillyTavern is at hand: set DWE_ST_DIR
 * (test/support/realSt.mjs says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';
import { makeBook, addEntry } from '../src/lorebooks.js';
import { sillyTavernFromBook } from '../src/lorebookSillyTavern.js';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const D = '#dwe-d .dwe-d-button';
const CONTEXT = 4000;
const REPLY_LENGTH = 500;
const ROOM = CONTEXT - REPLY_LENGTH;    // what SillyTavern leaves for the prompt

const ids = { world: 'w_pvreal0001', campaign: 'c_pvreal0001', story: 's_pvreal0001', jack: 'char_pvreal01' };
const BOOK = 'City notes';    // a lorebook is its name in SillyTavern

/** A paragraph of plain sentences, each one different, so a cut can be found and nothing repeats. */
const sentences = (about, n) => Array.from({ length: n }, (_, i) => `${about} fact ${i + 1} is that the ${['harbour', 'market', 'old wall', 'north gate', 'canal', 'tower'][i % 6]} keeps its own ${['hours', 'laws', 'debts', 'ghosts', 'songs'][i % 5]} and nobody argues with number ${i + 1}.`).join(' ');

const WORLD_ABOUT = sentences('Night City', 20);    // close to the longest a description can be (2,000 characters), and more than a tenth of the room
const STORY_ABOUT = 'Jack owes Mara a favour and tonight she collects.';
const ENTRIES = [
    { title: 'The Glen', order: 400, content: sentences('Glen', 6) },
    { title: 'The Combat Zone', order: 300, content: sentences('Combat Zone', 6) },
    { title: 'Heywood', order: 200, content: sentences('Heywood', 6) },
    { title: 'Pacifica', order: 100, content: sentences('Pacifica', 6) },
];

/** The library as files in SillyTavern's user files, the lorebook as SillyTavern's own file holds one, and the short list of worlds for the settings. */
function library(now = Date.now()) {
    const world = {
        v: 1, id: ids.world, name: 'Night City', type: 'city', colours: '', seed: 2077, about: WORLD_ABOUT, lorebooks: [BOOK], createdAt: now, updatedAt: now, openings: [],
        campaigns: [{ id: ids.campaign, name: 'Escrow', about: '', lorebooks: [], createdAt: now, stories: [{ id: ids.story, name: 'The long run', about: STORY_ABOUT, lorebooks: [], createdAt: now, chapters: [] }] }],
    };
    const book = sillyTavernFromBook(ENTRIES.reduce((b, e) => addEntry(b, { ...e, keys: [], always: true }).book, makeBook(BOOK)));
    return {
        files: {
            [`dwe-world-${ids.world}.json`]: world,
            'dwe-characters.json': { v: 1, attributes: [], characters: [{ id: ids.jack, kind: 'player', name: 'Jack', color: '#7fb4ff', description: 'A courier who is never quite on time.', lorebooks: [], createdAt: now, updatedAt: now }] },
        },
        book,
        index: { v: 1, worlds: [{ id: world.id, name: world.name, type: world.type, colours: world.colours, seed: world.seed, updatedAt: now, campaigns: 1, stories: 1, chapters: 0 }] },
    };
}

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });

/** Sends what the player typed and gives back the request the model got for it. */
async function send(page, model, text, reply = 'Rain on the glass.') {
    const before = model.state.requests.length;
    model.state.replies.push(reply);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await until(() => model.state.requests.length > before, 'the model to be asked');
    await idle(page);
    return model.state.requests[before];
}

/** A section of the viewer: what it says it used, and its pieces. */
const section = (page, id) => page.evaluate((sid) => {
    const el = document.querySelector(`#dwe-root .dwe-pv-section[data-section="${sid}"]`);
    if (!el) return null;
    const piece = (li) => ({
        title: li.querySelector('.dwe-pv-title').textContent,
        out: li.classList.contains('dwe-pv-piece-out'),
        cut: !!li.querySelector('.dwe-pv-chip-cut'),
        missing: !!li.querySelector('.dwe-pv-chip-missing'),
        size: Number(li.querySelector('.dwe-pv-size').textContent.replace(/,/g, '')),
        text: li.querySelector('.dwe-pv-text').textContent,
    });
    return { use: el.querySelector('.dwe-pv-use').textContent, pieces: [...el.querySelectorAll('.dwe-pv-piece')].map(piece) };
}, id);

const openViewer = async (page) => {
    await page.click(D);
    await page.click('#dwe-d [data-do=prompt]');
    await page.waitForSelector(`${R}.dwe-pv-section`);
};

test('space limits and the prompt viewer in a real SillyTavern: what the model is sent, and what the viewer says', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 5, chunk: 12 });
    const lib = library();
    const st = await startSillyTavern({
        modelUrl: model.url,
        settings: (s) => {
            s.oai_settings.openai_max_context = CONTEXT;
            s.oai_settings.openai_max_tokens = REPLY_LENGTH;
            s.extension_settings = { ...s.extension_settings, doomsWorldEngine: lib.index };
        },
    });
    const files = path.join(st.dataRoot, 'default-user', 'user', 'files');
    await mkdir(files, { recursive: true });
    for (const [name, value] of Object.entries(lib.files)) await writeFile(path.join(files, name), JSON.stringify(value));
    const worlds = path.join(st.dataRoot, 'default-user', 'worlds');
    await mkdir(worlds, { recursive: true });
    await writeFile(path.join(worlds, `${BOOK}.json`), JSON.stringify(lib.book));
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        for (const name of ['Night City', 'Escrow', 'The long run']) await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        await page.click(`${R}>> text=+ Start chapter`);
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'The deal');
        await page.fill('textarea[name=opening]', 'The rain has not stopped in nine days.');
        await page.click(`${R}>> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter', { timeout: 30000 });

        // 1. the limits are on from the start: the request is held to the shares
        let asked = await send(page, model, 'I shrug. "Traffic."');
        let text = model.textOf(asked);
        assert.match(text, /You are the narrator of an ongoing roleplay/, 'the narrator\'s task is always sent');
        assert.match(text, /in a font tag that gives the speaker's colour, their name and their mood/, 'and so are the speaking rules');
        assert.ok(text.includes('World: Night City') && text.includes('Campaign: Escrow') && text.includes('Story: The long run'), 'every name of the setting is there');
        assert.ok(text.includes(STORY_ABOUT), 'the story\'s description outlasts the world\'s');
        assert.ok(text.includes('Night City fact 1 is that'), 'the world\'s description starts');
        assert.ok(!text.includes('Night City fact 20 is that'), 'and is cut before its end');
        const kept = text.match(/Night City fact (\d+) is that[^.]*\./g);
        assert.ok(text.includes(`${kept.at(-1)}\nCampaign: Escrow`), `it stops at the end of a sentence: ${kept.at(-1)}`);
        assert.ok(text.includes(ENTRIES[0].content) && text.includes(ENTRIES[1].content), 'the two highest lorebook entries are sent whole');
        assert.ok(!text.includes('Heywood fact') && !text.includes('Pacifica fact'), 'the two lowest are left out');

        // 2. the viewer says the same, in SillyTavern's own counts
        await openViewer(page);
        assert.match(await page.textContent(`${R}.dwe-pv-sizes`), new RegExp(`room for ${ROOM.toLocaleString('en-US')}`), 'the room is SillyTavern\'s: its context less the reply');
        const tenth = Math.floor(ROOM / 10);
        const lore = await section(page, 'lorebooks');
        assert.deepEqual(lore.pieces.map(p => [p.title, p.out]), [['The Glen', false], ['The Combat Zone', false], ['Heywood', true], ['Pacifica', true]]);
        const counted = await page.evaluate(async (entries) => {
            const count = (text) => SillyTavern.getContext().getTokenCountAsync(text);
            const wrapping = await count('a') - 1;    // what its counter adds to any text for the message it would be wrapped in
            return Promise.all(entries.map(async e => await count(e.content) - wrapping));
        }, ENTRIES);
        assert.deepEqual(lore.pieces.map(p => p.size), counted, 'sizes are what SillyTavern\'s counter says the text is');
        assert.ok(counted[0] + counted[1] <= tenth && counted[0] + counted[1] + counted[2] > tenth, `two fit a tenth of the room and three do not: ${counted} against ${tenth}`);
        assert.match(lore.use, new RegExp(`^${(counted[0] + counted[1]).toLocaleString('en-US')} tokens of the ${tenth.toLocaleString('en-US')} it may take \\(10% of the context\\)`));
        const setting = await section(page, 'setting');
        const world = setting.pieces.find(p => p.title === 'World: description');
        assert.equal(world.cut, true, 'the world\'s description is marked as cut short');
        assert.ok(text.includes(world.text.split('It was cut there')[0].trim().slice(0, 200)));
        const used = Number(setting.use.match(/^([\d,]+) tokens/)[1].replace(/,/g, ''));
        assert.ok(used <= tenth && used > tenth * 0.7, `the setting fills its share and no more: ${used} of ${tenth}`);
        for (const id of ['rules', 'setting', 'lorebooks']) {
            const s = await section(page, id);
            assert.deepEqual(s.pieces.filter(p => p.missing).map(p => p.title), [], `${id}: everything said to be sent is in the request`);
        }
        assert.equal(await page.locator(`${R}.dwe-pv-chip-missing`).count(), 0);

        // 3. limits switched off in Settings: the next request holds all of it, and the viewer says there is no limit
        await page.click(`${R}>> text=Change the shares`);
        await page.click(`${R}[data-action=limits-toggle]`);
        await page.waitForSelector(`${R}.dwe-limits:has-text("Switched off")`);
        await page.click(D);
        await page.click('#dwe-d [data-do=prompt]');
        await page.click(`${R}>> text=Back to the chapter`);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
        asked = await send(page, model, 'I look down the street.');
        text = model.textOf(asked);
        assert.ok(text.includes(WORLD_ABOUT), 'the whole description');
        for (const e of ENTRIES) assert.ok(text.includes(e.content), `${e.title} is sent`);
        await openViewer(page);
        assert.match((await section(page, 'lorebooks')).use, /No limit: the space limits are switched off\./);
        assert.equal(await page.locator(`${R}.dwe-pv-piece-out`).count(), 0);
        assert.equal(await page.locator(`${R}.dwe-pv-chip-cut`).count(), 0);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
