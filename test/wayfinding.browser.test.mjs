/**
 * Where the buttons lead, in a real browser over the stand-in SillyTavern
 * (test/support/standIn.mjs), at desk size and at phone size:
 *
 *   - on every screen, each breadcrumb and each tab lands on the screen it
 *     names, and the D button's "Worlds" lands on the top from however deep;
 *   - the app opens again where it was left, and "Worlds" opens it at the top;
 *   - "Make this chat a chapter" is a visit: Cancel goes back to where it
 *     was opened from, and the app is never left parked on it;
 *   - a screen that is slow to arrive never lands on top of a button that
 *     was pressed after it.
 *
 * Skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const ids = {
    city: 'w_way0city01', ash: 'w_way00ash01',
    escrow: 'c_way0escr01', crown: 'c_way0crwn01',
    run: 's_way00run01', eli: 's_way00eli01',
    drop: 'ch_way0drop1', debt: 'ch_way0debt1',
    jack: 'char_wayjack1', mara: 'char_waymara1',
    cityBook: 'City notes', crews: 'Crews and fixers', runBook: 'Run notes', maraBook: 'What Mara wants',    // a lorebook is SillyTavern's own, known by its name
    glen: 'le_0000',                                                                                          // and an entry by its number in the book
    body: 'attr_waybody1',
};

/** A small made-up library: two worlds, a campaign with a finished and an open chapter, two characters, and a lorebook on a world, a campaign, a story and a character. */
function library() {
    const day = 86400000;
    const now = Date.now();
    const chapter = (id, title, extra = {}) => ({ id, title, players: [ids.jack], chat: `${title} - ${id}`, startedAt: now - 3 * day, playedAt: now - day, ...extra });
    const city = {
        v: 1, id: ids.city, name: 'Night City', type: 'city', colours: 'neon', seed: 2077, about: 'Rain, neon and debt.', lorebooks: [ids.cityBook], createdAt: now - 40 * day, updatedAt: now, openings: [],
        campaigns: [
            { id: ids.escrow, name: 'Escrow', icon: 'briefcase', about: 'A deal gone sideways.', lorebooks: [ids.crews], createdAt: now - 30 * day, stories: [
                { id: ids.run, name: 'The long run', about: '', lorebooks: [ids.runBook], createdAt: now - 30 * day, chapters: [
                    chapter(ids.drop, 'The drop', { status: 'ended', endedAt: now - 9 * day, summary: 'A sealed case crosses the Glen.' }),
                    chapter(ids.debt, 'What is owed', { summary: 'Mara calls in the favour.' }),
                ] },
                { id: ids.eli, name: 'Eli Vega', about: '', lorebooks: [], createdAt: now - 12 * day, chapters: [] },
            ] },
            { id: ids.crown, name: 'Paper Crown', about: '', lorebooks: [], createdAt: now - 8 * day, stories: [] },
        ],
    };
    const ash = { v: 1, id: ids.ash, name: 'Ashfall', type: 'planet', colours: 'volcanic', seed: 7, about: '', lorebooks: [], createdAt: now - 200 * day, updatedAt: now - 45 * day, openings: [], campaigns: [] };
    const files = {};
    for (const w of [city, ash]) files[`dwe-world-${w.id}.json`] = JSON.stringify(w);
    const count = (w) => ({ campaigns: w.campaigns.length, stories: w.campaigns.reduce((n, c) => n + c.stories.length, 0), chapters: w.campaigns.reduce((n, c) => n + c.stories.reduce((m, s) => m + s.chapters.length, 0), 0) });
    files['dwe-characters.json'] = JSON.stringify({
        v: 1,
        attributes: [{ id: ids.body, name: 'Body', abbr: 'BODY', skills: [{ id: 'sk_wayathl001', name: 'Athletics' }] }],
        characters: [
            { id: ids.jack, kind: 'player', name: 'Jack', color: '#7fb4ff', description: 'A courier.', lorebooks: [], createdAt: now, updatedAt: now },
            { id: ids.mara, kind: 'npc', name: 'Mara', color: '#e0707c', lorebooks: [ids.maraBook], createdAt: now, updatedAt: now },
        ],
    });
    // SillyTavern's own lorebooks, which are the only ones there are.
    const books = { [ids.cityBook]: { entries: { 0: { uid: 0, comment: 'The Glen', key: ['Glen'], keysecondary: [], content: 'The oldest district still standing.', order: 100, position: 0, displayIndex: 0 } } } };
    for (const name of [ids.crews, ids.runBook, ids.maraBook]) books[name] = { entries: {} };
    const ref = (chapterId) => ({ worldId: ids.city, campaignId: ids.escrow, storyId: ids.run, chapterId });
    const line = (name, is_user, mes) => ({ name, is_user, is_system: false, mes, extra: {} });
    const chats = {
        [`The drop - ${ids.drop}`]: [{ user_name: 'Jack', character_name: 'Narrator', chat_metadata: { dwe: ref(ids.drop) } }, line('Narrator', false, 'The rain has not stopped.'), line('Jack', true, 'I shake the rain off.')],
        [`What is owed - ${ids.debt}`]: [{ user_name: 'Jack', character_name: 'Narrator', chat_metadata: { dwe: ref(ids.debt) } }, line('Narrator', false, 'Mara is waiting.')],
    };
    return { files, chats, books, index: { v: 1, worlds: [city, ash].map(w => ({ id: w.id, name: w.name, type: w.type, colours: w.colours, seed: w.seed, updatedAt: w.updatedAt, ...count(w) })) } };
}

const W = { worldId: ids.city };
const C = { ...W, campaignId: ids.escrow };
const S = { ...C, storyId: ids.run };

/** Every screen: its route, and the title it shows once it is up; and, for a screen that needs it, what SillyTavern is given first. */
const SCREENS = [
    ['Worlds', { level: 'worlds' }, 'Worlds'],
    ['a world', { level: 'world', ...W }, 'Night City'],
    ['a world with nothing in it', { level: 'world', worldId: ids.ash }, 'Ashfall'],
    ['a world whose file is gone', { level: 'world', worldId: 'w_way0gone01' }, 'World'],
    ['a campaign', { level: 'campaign', ...C }, 'Escrow'],
    ['a campaign with no stories', { level: 'campaign', ...W, campaignId: ids.crown }, 'Paper Crown'],
    ['a campaign that is gone', { level: 'campaign', ...W, campaignId: 'c_way0gone01' }, 'Night City'],
    ['a story', { level: 'story', ...S }, 'The long run'],
    ['a story with no chapters', { level: 'story', ...C, storyId: ids.eli }, 'Eli Vega'],
    ['a story that is gone', { level: 'story', ...C, storyId: 's_way0gone01' }, 'Escrow'],
    ['the open chapter', { level: 'chapter', ...S, chapterId: ids.debt }, 'What is owed'],
    ['a finished chapter', { level: 'chapter', ...S, chapterId: ids.drop }, 'The dropFinished'],
    ['Characters', { level: 'characters' }, 'Characters'],
    ['a character', { level: 'character', characterId: ids.jack }, 'Jack'],
    ['a character\'s stats', { level: 'character', characterId: ids.jack, tab: 'stats' }, 'Jack'],
    ['a character\'s memory', { level: 'character', characterId: ids.jack, tab: 'memory' }, 'Jack'],
    ['a character that is gone', { level: 'character', characterId: 'char_waygone1' }, 'Character'],
    ['the stat list', { level: 'stats' }, 'Stat list'],
    ['the stat list, from a character', { level: 'stats', back: ids.jack }, 'Stat list'],
    ['Copy from DES', { level: 'des-copy' }, 'Copy from DES'],
    ['Lorebooks', { level: 'lorebooks' }, 'Lorebooks'],
    ['a lorebook', { level: 'lorebook', bookId: ids.cityBook }, 'Lorebooks'],
    ['a lorebook entry', { level: 'lore-entry', bookId: ids.cityBook, entryId: ids.glen }, 'Lorebooks'],
    ['Settings', { level: 'settings' }, 'Settings'],    // the list of its sections; each section's page is checked to be the one asked for, below
    ['Settings: Look', { level: 'settings', section: 'look' }, 'Settings'],
    ['Settings: Doom Scroll', { level: 'settings', section: 'cast-chat' }, 'Settings'],
    ['Settings: Playing a chapter', { level: 'settings', section: 'play' }, 'Settings'],
    ['Settings: What the narrator is told', { level: 'settings', section: 'narrator' }, 'Settings'],
    ['Settings: Image generation', { level: 'settings', section: 'images' }, 'Settings'],
    ['Settings: Reading aloud', { level: 'settings', section: 'voice' }, 'Settings'],
    ['Settings: Phone and controls', { level: 'settings', section: 'phone' }, 'Settings'],
    ['Settings: Your data', { level: 'settings', section: 'data' }, 'Settings'],
    ['Make this chat a chapter', { level: 'adopt-chat' }, 'Make this chat a chapter'],
    ['Export a world', { level: 'world-export', ...W }, 'Export Night City'],
    ['Import a world', { level: 'world-import' }, 'Import a world'],
    ['an ordinary chat in Doom Scroll', { level: 'chat' }, 'Seraphina', (page) => ordinaryChat(page)],
    ['the prompt viewer', { level: 'prompt' }, 'Prompt viewer'],
    ['the notification log', { level: 'notices' }, 'Notifications'],
];

const SIZES = {
    desk: { viewport: { width: 1280, height: 800 } },
    phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
};

const R = '#dwe-root ';
const D = '#dwe-d .dwe-d-button';
const item = (text) => `${R}.dwe-item-open:has-text("${text}")`;

async function open(size = 'desk') {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(SIZES[size]);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-d');
    if (size === 'phone') await page.evaluate(() => document.body.classList.add('phone'));
    await page.evaluate(({ files, chats, books, index }) => {
        Object.assign(window.files, files);
        Object.assign(window.worldInfo, books);
        Object.assign(window.chats, chats);
        settings.doomsWorldEngine = index;
        stctx.characters.push({ name: 'Narrator', avatar: 'dooms-world-engine-stage.png' });
    }, library());
    return { page, errors, close: async () => { await browser.close(); server.close(); } };
}

/** The screen that is up: its title, and the tab it is under when it shows the tabs. "SillyTavern" when the app is away. */
const where = (page) => page.evaluate(() => {
    const root = document.getElementById('dwe-root');
    if (!document.body.classList.contains('dwe-open') || !root || !root.isConnected) return { title: 'SillyTavern', tab: '' };
    const title = root.querySelector('.dwe-title, .dwe-ch-title');
    const tab = root.querySelector('.dwe-head-row .dwe-tab-here');
    return { title: title ? title.textContent.trim() : '', tab: tab ? tab.textContent.trim() : '' };
});

/** Waits until the screen with that title is up and has finished loading. */
async function arrive(page, title) {
    await page.waitForFunction((want) => {
        const root = document.getElementById('dwe-root');
        if (want === 'SillyTavern') return !document.body.classList.contains('dwe-open');
        if (!document.body.classList.contains('dwe-open') || !root) return false;
        const t = root.querySelector('.dwe-title, .dwe-ch-title');
        if (!t || t.textContent.trim() !== want || root.classList.contains('dwe-opening')) return false;
        return ![...root.querySelectorAll('.dwe-body > .dwe-empty')].some(p => /^Loading/.test(p.textContent));
    }, title, { timeout: 10000 });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/**
 * Takes the app straight to a screen, the way any of its own buttons does: a button carrying the route, pressed.
 * Waits for the screen with that title; with no title, only presses.
 */
async function jump(page, route, title = '') {
    await page.evaluate((r) => {
        const b = document.createElement('button');
        b.hidden = true;
        b.dataset.action = 'go';
        b.dataset.route = JSON.stringify(r);
        document.getElementById('dwe-root').appendChild(b);
        b.click();
        b.remove();
    }, route);
    if (title) await arrive(page, title);
}

/** The section of Settings whose page was asked for and is up; '' for the list of sections (and anywhere else). */
const chosenSection = (page) => page.evaluate(() => { const main = document.querySelector('#dwe-root .dwe-settings'); return main && main.hasAttribute('data-chosen') ? main.dataset.section : ''; });

/** The labels of the controls matching `sel` that can be seen and pressed. */
const seen = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter(el => el.offsetWidth > 0 && el.offsetHeight > 0).map(el => el.textContent.trim()), sel);

/** Presses the control matching `sel` whose label is exactly `label`. */
async function press(page, sel, label) {
    const all = page.locator(sel);
    for (let i = 0; i < await all.count(); i++) {
        const one = all.nth(i);
        if (await one.isVisible() && (await one.textContent()).trim() === label) { await one.click(); return; }
    }
    assert.fail(`no "${label}" to press`);
}

const offered = async (page) => {
    await page.click(D);
    const labels = await page.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].map(b => b.textContent));
    await page.click(D);
    return labels;
};
const pick = async (page, label) => { await page.click(D); await page.click(`#dwe-d .dwe-d-item:has-text("${label}")`); };
const OWN = 'Show SillyTavern\'s own screen';    // the D button's last line while the app is up: SillyTavern's own screen, kept until the app is opened again

/** An ordinary SillyTavern chat with Seraphina, open underneath: one that could be made a chapter. */
const ordinaryChat = (page) => page.evaluate(async () => {
    await stctx.closeChat();
    stctx.chatId = 'Tavern night';
    stctx.characterId = '0';
    stctx.chat.push({ name: 'Seraphina', is_user: false, is_system: false, mes: 'Welcome, traveller.', extra: {} });
    await stctx.eventSource.emit(stctx.eventTypes.CHAT_CHANGED, 'Tavern night');
});

/** Goes through every screen at one size, pressing each crumb, each tab and the D button's "Worlds". */
async function everyScreen(size) {
    const t = await open(size);
    const { page } = t;
    const at = (name) => `${size}, ${name}`;
    try {
        await page.click('#dwe-menu-open');
        await arrive(page, 'Worlds');
        for (const [name, route, title, before] of SCREENS) {
            if (before) await before(page);
            await jump(page, route, title);
            // a section of Settings has the title of Settings itself, so the section that is up is asked for by name
            const section = route.level === 'settings' ? route.section || '' : null;
            if (section !== null) assert.equal(await chosenSection(page), section, `${at(name)}: the section that was asked for`);

            // breadcrumbs: each one that can be pressed names a screen, and leads to it
            const crumbs = await seen(page, `${R}button.dwe-crumb`);
            for (const label of crumbs) {
                await jump(page, route, title);
                await press(page, `${R}button.dwe-crumb`, label);
                await arrive(page, label);
                assert.equal((await where(page)).title, label, `${at(name)}: the "${label}" crumb`);
                if (section) assert.equal(await chosenSection(page), '', `${at(name)}: the "${label}" crumb leads to the list of sections`);
            }

            // Settings: the list's rows each lead to their section; a section has the list beside it on a desk, and a crumb back to it on a phone
            if (section === '') {
                const rows = await page.evaluate(() => [...document.querySelectorAll('#dwe-root .dwe-set-row')].filter(el => el.offsetWidth > 0).map(el => el.dataset.section));
                assert.equal(rows.length, 8, `${at(name)}: its eight sections`);
                for (const id of rows) {
                    await jump(page, route, title);
                    await page.click(`${R}.dwe-set-row[data-section="${id}"]`);
                    assert.equal(await chosenSection(page), id, `${at(name)}: the row of "${id}"`);
                }
                await jump(page, route, title);
            } else if (section) {
                await jump(page, route, title);
                assert.deepEqual(crumbs, size === 'phone' ? ['Settings'] : [], `${at(name)}: the way back to the list`);
                assert.equal((await seen(page, `${R}.dwe-set-row`)).length, size === 'phone' ? 0 : 8, `${at(name)}: the list beside the section`);
            }

            // the tabs, on the screens that have them
            await jump(page, route, title);
            const tabs = await seen(page, `${R}.dwe-head-row button.dwe-tab`);
            for (const label of tabs) {
                await jump(page, route, title);
                await press(page, `${R}.dwe-head-row button.dwe-tab`, label);
                await arrive(page, label);
                assert.deepEqual(await where(page), { title: label, tab: label }, `${at(name)}: the "${label}" tab`);
            }

            // a way up without the D button: a crumb, a tab, or the name in the top bar
            await jump(page, route, title);
            if (route.level !== 'worlds') {
                const brand = await seen(page, `${R}.dwe-brand`);
                const up = route.level === 'chat' ? await seen(page, `${R}.dwe-ch-back`) : [];    // an ordinary chat has no world to name in crumbs: its ‹ is the way up
                assert.ok(crumbs.length + tabs.length + brand.length + up.length > 0, `${at(name)}: something on the screen leads up`);
                if (brand.length) {
                    await page.click(`${R}.dwe-brand`);
                    await arrive(page, 'Worlds');
                    await jump(page, route, title);
                }
                if (up.length) {
                    await page.click(`${R}.dwe-ch-back`);
                    await arrive(page, 'Worlds');
                    assert.deepEqual(await where(page), { title: 'Worlds', tab: 'Worlds' }, `${at(name)}: its ‹`);
                    await jump(page, route, title);
                }
            }

            // the D button: "Worlds" from every screen but Worlds itself, and it lands there
            const menu = await offered(page);
            if (route.level === 'worlds') {
                assert.equal(menu.includes('Worlds'), false, `${at(name)}: not offered where they already are`);
            } else {
                assert.equal(menu[0], 'Worlds', `${at(name)}: the D button's first line`);
                await pick(page, 'Worlds');
                await arrive(page, 'Worlds');
                assert.deepEqual(await where(page), { title: 'Worlds', tab: 'Worlds' }, `${at(name)}: the D button's "Worlds"`);
                assert.equal(await page.locator(`${R}.dwe-slide-here`).count(), 1, `${at(name)}: a world is in the middle of the row`);
            }
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `${size}: the page never grew wider than the screen`);
        assert.deepEqual(t.errors, [], size);
    } finally { await t.close(); }
}

test('on every screen, each breadcrumb and tab lands on the screen it names, and the D button\'s "Worlds" on the top, at desk and phone size', { skip }, async () => {
    await Promise.all(Object.keys(SIZES).map(everyScreen));    // the two sizes side by side: each has its own browser and its own stand-in
});

test('the chapter view: its line of crumbs starts at Worlds where there is room, and the D button leads there on a phone', { skip }, async () => {
    for (const size of Object.keys(SIZES)) {
        const t = await open(size);
        const { page } = t;
        try {
            await page.click('#dwe-menu-open');
            for (const name of ['Night City', 'Escrow', 'The long run', 'What is owed']) await page.click(item(name));
            await arrive(page, 'What is owed');
            const crumbs = await seen(page, `${R}.dwe-ch-where button.dwe-crumb`);
            if (size === 'desk') {
                assert.deepEqual(crumbs, ['Worlds', 'Night City', 'Escrow', 'The long run']);
                await press(page, `${R}.dwe-ch-where button.dwe-crumb`, 'Worlds');
            } else {
                assert.deepEqual(crumbs, ['Night City', 'Escrow', 'The long run'], 'a phone keeps the room for the names');
                assert.equal(await page.evaluate(() => { const row = document.querySelector('.dwe-ch-where'); return row.scrollWidth <= row.clientWidth; }), true, 'and the line fits');
                await pick(page, 'Worlds');
            }
            await arrive(page, 'Worlds');
            assert.equal(await page.locator('.dwe-chapter').count(), 0, 'the chapter view was put away');
            assert.deepEqual(t.errors, []);
        } finally { await t.close(); }
    }
});

test('down and across: spheres, cards, rows and Continue lead down, and a lorebook leads to each place it is attached to and back', { skip }, async () => {
    const t = await open('phone');
    const { page } = t;
    try {
        await page.click('#dwe-menu-open');
        await arrive(page, 'Worlds');

        // a sphere at the side comes to the middle first and opens on the next press; the one in the middle opens at once
        await page.click(item('Ashfall'));
        await page.waitForSelector(`${R}.dwe-slide-here:has-text("Ashfall")`);
        assert.equal((await where(page)).title, 'Worlds');
        await page.click(item('Ashfall'));
        await arrive(page, 'Ashfall');
        await press(page, `${R}button.dwe-crumb`, 'Worlds');
        await arrive(page, 'Worlds');
        await page.click(item('Night City'));
        await page.waitForSelector(`${R}.dwe-slide-here:has-text("Night City")`);
        await page.click(`${R}.dwe-worlds-tools .dwe-btn-main`);    // "Open", under the row
        await arrive(page, 'Night City');

        // a campaign's card, then "Continue" on the campaign: the open chapter, whose back arrow is its story
        await page.click(item('Escrow'));
        await arrive(page, 'Escrow');
        await page.click(`${R}.dwe-toc-continue-go`);
        await arrive(page, 'What is owed');
        assert.equal(await page.locator(`${R}.dwe-ch-box`).count(), 1, 'to be played');
        await page.click(`${R}.dwe-ch-back`);
        await arrive(page, 'The long run');

        // the chapter rows: the finished one is read, the open one is played
        await page.click(item('The drop'));
        await arrive(page, 'The dropFinished');
        assert.equal(await page.locator(`${R}.dwe-ch-box`).count(), 0, 'only read');
        await page.click(`${R}.dwe-btn:has-text("Back to the chapters")`);
        await arrive(page, 'The long run');
        await page.click(item('What is owed'));
        await arrive(page, 'What is owed');
        await press(page, `${R}.dwe-ch-where button.dwe-crumb`, 'Escrow');
        await arrive(page, 'Escrow');

        // a story that doesn't hold the open chapter points to it
        await page.click(item('Eli Vega'));
        await arrive(page, 'Eli Vega');
        await page.click(`${R}.dwe-toc-continue-go`);
        await arrive(page, 'What is owed');

        // a lorebook's row on a story's screen opens that book; each tag on the book leads to the place it names
        await page.click(`${R}.dwe-ch-back`);
        await arrive(page, 'The long run');
        await page.click(`${R}.dwe-links .dwe-lore-row-open:has-text("Run notes")`);
        await arrive(page, 'Lorebooks');
        await page.waitForSelector(`${R}.dwe-lore-name:has-text("Run notes")`);
        for (const [book, name, tag, title] of [[ids.cityBook, 'City notes', 'World Night City', 'Night City'], [ids.crews, 'Crews and fixers', 'Campaign Escrow', 'Escrow'], [ids.runBook, 'Run notes', 'Story The long run', 'The long run'], [ids.maraBook, 'What Mara wants', 'Character Mara', 'Mara']]) {
            await jump(page, { level: 'lorebook', bookId: book }, 'Lorebooks');
            await page.waitForSelector(`${R}.dwe-lore-name:has-text("${name}")`);
            await page.waitForSelector(`${R}.dwe-lore-where button.dwe-lore-tag`);
            assert.deepEqual((await seen(page, `${R}.dwe-lore-where button.dwe-lore-tag`)).map(text => text.replace(/\s+/g, ' ')), [tag], name);
            await page.click(`${R}.dwe-lore-where button.dwe-lore-tag`);
            await arrive(page, title);
        }
        assert.equal(await page.textContent(`${R}.dwe-subtabs .dwe-tab-here`), 'Lorebooks', 'a character\'s tag opens the character on its lorebooks');

        // the phone's Lorebooks tab shows one panel at a time: each has its way back
        await jump(page, { level: 'lore-entry', bookId: ids.cityBook, entryId: ids.glen }, 'Lorebooks');
        await page.waitForSelector(`${R}form[data-action="entry-save"]`);
        await press(page, `${R}.dwe-lore-back`, 'City notes');
        await page.waitForSelector(`${R}.dwe-lore-row-open:has-text("The Glen")`);
        await press(page, `${R}.dwe-lore-back`, 'Lorebooks');
        await page.waitForSelector(`${R}.dwe-lore-row-open:has-text("Crews and fixers")`);
        assert.equal(await page.locator(`${R}main[data-depth]`).getAttribute('data-depth'), '1', 'the list of books, alone');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('away and back: the app opens where it was left, "Worlds" opens it at the top, and a chapter is never opened by that', { skip }, async () => {
    const t = await open('phone');
    const { page } = t;
    try {
        // never opened: "open" is Worlds already, so "Worlds" is not offered beside it
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Workshop', 'Settings', 'Notifications']);

        // left deep in a world
        await page.click('#dwe-menu-open');
        for (const name of ['Night City', 'Escrow', 'The long run']) await page.click(item(name));
        await arrive(page, 'The long run');
        await page.click(`${R}.dwe-close`);
        await arrive(page, 'SillyTavern');
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Worlds', 'Workshop', 'Settings', 'Notifications']);
        await pick(page, 'Open Dooms World Engine');
        await arrive(page, 'The long run');

        // "Worlds" from SillyTavern's screen: the top, with the row laid out and a world in the middle
        await page.keyboard.press('Escape');
        await arrive(page, 'SillyTavern');
        await pick(page, 'Worlds');
        await arrive(page, 'Worlds');
        assert.equal(await page.textContent(`${R}.dwe-slide-here .dwe-slide-name`), 'Night City');
        const middle = await page.evaluate(() => { const r = document.querySelector('#dwe-root .dwe-slide-here').getBoundingClientRect(); return (r.left + r.right) / 2; });
        assert.ok(Math.abs(middle - 195) < 12, `the middle sphere is in the middle of the screen (${middle})`);
        assert.equal(await page.locator(`${R}.dwe-slide-here [data-rest]`).count(), 0, 'and it is drawn, not a plain ball');
        await page.click(`${R}.dwe-close`);
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Workshop', 'Settings', 'Notifications'], 'left on Worlds now');

        // left in the open chapter, for SillyTavern's own screen: back to it, by "open" and by the Chapter button over SillyTavern's chat
        await pick(page, 'Open Dooms World Engine');
        for (const name of ['Night City', 'Escrow', 'The long run', 'What is owed']) await page.click(item(name));
        await arrive(page, 'What is owed');
        assert.equal(await page.locator(`${R}.dwe-close`).count(), 0, 'Doom Scroll has no ✕: the D button\'s last line is the way to SillyTavern\'s own screen');
        await pick(page, OWN);
        await arrive(page, 'SillyTavern');
        await page.click('#dwe-back');
        await arrive(page, 'What is owed');
        await pick(page, OWN);
        await arrive(page, 'SillyTavern');
        await pick(page, 'Open Dooms World Engine');
        await arrive(page, 'What is owed');

        // "Worlds" from the chapter while the app is away: the top, and the chapter's chat stays as it is underneath
        await pick(page, OWN);
        await page.evaluate(() => { window.opens = 0; const real = stctx.openCharacterChat; stctx.openCharacterChat = async (...a) => { window.opens++; return real(...a); }; });
        await pick(page, 'Worlds');
        await arrive(page, 'Worlds');
        assert.equal(await page.locator('.dwe-chapter').count(), 0);

        // ✕ on Worlds leads back to the chapter in Doom Scroll, and opens no chat to get there
        await page.click(`${R}.dwe-close`);
        await arrive(page, 'What is owed');
        assert.equal(await page.evaluate(() => window.opens), 0, 'the chat was already SillyTavern\'s: it was only shown');

        // SillyTavern has moved to another chat while its own screen was up: the app opens on the chapter's story, and opens no chat by itself
        await pick(page, OWN);
        await arrive(page, 'SillyTavern');
        assert.equal(await page.isVisible('#dwe-back'), true, 'the Chapter button is over SillyTavern\'s chat');
        await ordinaryChat(page);
        assert.equal((await where(page)).title, 'SillyTavern', 'SillyTavern\'s own screen was asked for: the new chat stays on it');
        await pick(page, 'Open Dooms World Engine');
        await arrive(page, 'The long run');
        assert.equal(await page.evaluate(() => window.opens), 0, 'no chat was opened by coming back');
        assert.equal(await page.evaluate(() => stctx.chatId), 'Tavern night');

        // a finished chapter being read is still up when the app comes back
        await page.click(item('The drop'));
        await arrive(page, 'The dropFinished');
        assert.equal(await page.locator(`${R}.dwe-close`).count(), 0);
        await pick(page, OWN);
        await arrive(page, 'SillyTavern');
        await pick(page, 'Open Dooms World Engine');
        await arrive(page, 'The dropFinished');
        assert.equal(await page.locator('.dwe-ch-reading').count(), 1);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('"Make this chat a chapter" is a visit: Cancel goes back to where it was opened from, and the app is never left on it', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await ordinaryChat(page);
        await arrive(page, 'Seraphina');    // the chat SillyTavern opened comes up in Doom Scroll

        // from SillyTavern's own screen, asked for from the D button: Cancel puts that screen back, and the app opens next where it was before (the chat)
        await pick(page, OWN);
        await arrive(page, 'SillyTavern');
        await pick(page, 'Make this chat a chapter');
        await page.waitForSelector(`${R}form[data-action="adopt-save"]`);
        await page.click(`${R}[data-action="adopt-cancel"]`);
        await arrive(page, 'SillyTavern');
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Worlds', 'Show this chat in Doom Scroll', 'Make this chat a chapter', 'Workshop', 'Settings', 'Notifications']);
        await page.evaluate(() => stctx.eventSource.emit(stctx.eventTypes.CHAT_CHANGED, 'Tavern night'));    // SillyTavern reads the chat again
        await page.waitForTimeout(150);
        assert.equal((await where(page)).title, 'SillyTavern', 'SillyTavern\'s own screen is still kept after the visit');
        await pick(page, 'Open Dooms World Engine');
        await arrive(page, 'Seraphina');

        // from Doom Scroll: Cancel, and ✕ on the form, both lead back to the chat
        await pick(page, 'Make this chat a chapter');
        await page.waitForSelector(`${R}form[data-action="adopt-save"]`);
        await page.click(`${R}[data-action="adopt-cancel"]`);
        await arrive(page, 'Seraphina');
        await pick(page, 'Make this chat a chapter');
        await page.waitForSelector(`${R}form[data-action="adopt-save"]`);
        await page.click(`${R}.dwe-close`);
        await arrive(page, 'Seraphina');
        await pick(page, 'Worlds');
        await arrive(page, 'Worlds');
        assert.equal(await page.locator(`${R}.dwe-slide-here`).count(), 1);

        // from inside the app, deep in a world: Cancel is back to that screen
        for (const name of ['Night City', 'Escrow', 'The long run']) await page.click(item(name));
        await arrive(page, 'The long run');
        await pick(page, 'Make this chat a chapter');
        await page.waitForSelector(`${R}form[data-action="adopt-save"]`);
        assert.deepEqual(await offered(page), ['Worlds', 'Back to the chat', 'Workshop', 'Settings', 'Notifications', OWN]);
        await page.click(`${R}[data-action="adopt-cancel"]`);
        await arrive(page, 'The long run');
        assert.equal(await page.locator(item('What is owed')).count(), 1, 'with its chapters');

        // put away while it was up: SillyTavern, and the app opens next on the story again, not on the form
        await pick(page, 'Make this chat a chapter');
        await page.waitForSelector(`${R}form[data-action="adopt-save"]`);
        await pick(page, OWN);
        await arrive(page, 'SillyTavern');
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Worlds', 'Show this chat in Doom Scroll', 'Make this chat a chapter', 'Workshop', 'Settings', 'Notifications']);
        await page.click('#dwe-menu-open');    // SillyTavern's own menu entry opens it the same way
        await arrive(page, 'The long run');
        assert.equal(await page.locator(item('What is owed')).count(), 1);

        // from a lorebook: put away for SillyTavern's own screen, and opened again on that lorebook, read afresh
        await jump(page, { level: 'lorebook', bookId: ids.cityBook }, 'Lorebooks');
        await page.waitForSelector(`${R}.dwe-lore-row-open:has-text("The Glen")`);
        await pick(page, 'Make this chat a chapter');
        await page.waitForSelector(`${R}form[data-action="adopt-save"]`);
        await pick(page, OWN);
        await arrive(page, 'SillyTavern');
        await pick(page, 'Open Dooms World Engine');
        await arrive(page, 'Lorebooks');
        await page.waitForSelector(`${R}.dwe-lore-row-open:has-text("The Glen")`);

        // on to the Workshop from the form: "Make this chat a chapter" is the way back, so no second line leads there
        await pick(page, 'Make this chat a chapter');
        await page.waitForSelector(`${R}form[data-action="adopt-save"]`);
        await pick(page, 'Workshop');
        await arrive(page, 'Characters');
        assert.deepEqual(await offered(page), ['Worlds', 'Back to the chat', 'Make this chat a chapter', 'Settings', 'Notifications', OWN]);

        // with no chat to make a chapter of, its one button says where it leads
        await page.evaluate(() => stctx.closeChat());
        await jump(page, { level: 'adopt-chat' }, 'Make this chat a chapter');
        assert.deepEqual(await seen(page, `${R}.dwe-body button`), ['Back to SillyTavern']);
        await page.click(`${R}.dwe-body button`);
        await arrive(page, 'SillyTavern');
        await pick(page, 'Open Dooms World Engine');
        await arrive(page, 'Characters');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('the last button pressed wins: a screen that is slow to arrive never lands on top of it', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.click('#dwe-menu-open');
        for (const name of ['Night City', 'Escrow', 'The long run']) await page.click(item(name));
        await arrive(page, 'The long run');

        // a chapter whose chat takes SillyTavern a while to open; meanwhile, the D button's "Worlds"
        await page.evaluate(() => {
            const real = stctx.openCharacterChat;
            stctx.openCharacterChat = async (...a) => { await new Promise(r => { window.letChatOpen = r; }); return real(...a); };
        });
        await page.click(item('What is owed'));
        await page.waitForFunction(() => typeof window.letChatOpen === 'function');
        await pick(page, 'Worlds');
        await arrive(page, 'Worlds');
        await page.evaluate(() => window.letChatOpen());
        await page.waitForFunction(() => stctx.chat.length === 1 && stctx.chat[0].mes === 'Mara is waiting.');
        await page.waitForTimeout(150);
        assert.deepEqual(await where(page), { title: 'Worlds', tab: 'Worlds' }, 'still on Worlds once the chat has opened');
        assert.equal(await page.locator('.dwe-chapter').count(), 0);
        await page.evaluate(() => { delete window.letChatOpen; });

        // the chapter is one press away, as it was
        for (const name of ['Night City', 'Escrow', 'The long run', 'What is owed']) await page.click(item(name));
        await arrive(page, 'What is owed');
        await page.click(`${R}.dwe-ch-back`);
        await arrive(page, 'The long run');
        await page.click(`${R}.dwe-crumb:has-text("Worlds")`);
        await arrive(page, 'Worlds');

        // two worlds asked for one after the other, the first one's file arriving last: the second is the one shown
        await page.evaluate((slow) => {
            const real = window.fetch;
            window.fetch = async (url, opt) => {
                const res = await real(url, opt);
                if (String(url).includes(slow)) await new Promise(r => { window.letWorldLoad = r; });
                return res;
            };
        }, `dwe-world-${ids.ash}.json`);    // a world not read yet: one read before is kept, and comes at once
        await jump(page, { level: 'world', worldId: ids.ash });
        await page.waitForFunction(() => typeof window.letWorldLoad === 'function');
        assert.equal(await page.textContent(`${R}.dwe-body`), 'Loading…');
        await press(page, `${R}button.dwe-crumb`, 'Worlds');    // the way back is there while it loads
        await arrive(page, 'Worlds');
        await jump(page, { level: 'world', worldId: ids.city }, 'Night City');
        await page.evaluate(() => window.letWorldLoad());
        await page.waitForTimeout(150);
        assert.equal((await where(page)).title, 'Night City', 'the world asked for last');
        assert.equal(await page.textContent(`${R}.dwe-crumb-here`), 'Night City');
        assert.equal(await page.locator(item('Escrow')).count(), 1, 'with its own campaigns');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
