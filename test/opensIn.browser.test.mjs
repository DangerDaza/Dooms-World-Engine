/**
 * Chats opening straight in Cast Chat (src/opensIn.js) and an ordinary
 * SillyTavern chat shown there as it is (src/plainChat.js), on a page,
 * over the stand-in SillyTavern (test/support/standIn.mjs). Skipped when
 * Playwright isn't installed. test/opensIn.realSillyTavern.test.mjs does
 * it in a real SillyTavern.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const say = (i) => ({ name: 'Narrator', is_user: false, is_system: false, mes: `Line ${i}. The rain keeps on.\n\n<say name="Mara" mood="neutral">"Still here, Jack."</say>`, extra: {} });
const CHAPTER = Array.from({ length: 24 }, (_, i) => say(i + 1));

/** An ordinary chat with Seraphina: plain text, one line marked by name and one by colour (Jack's, whom the text names), and what the user wrote. */
const ORDINARY = [
    { name: 'Seraphina', is_user: false, is_system: false, mes: 'The forest is quiet tonight.\n\n"You are safe here," she says.', extra: {} },
    { name: 'Dazia', is_user: true, is_system: false, mes: 'I light a fire.', extra: {} },
    { name: 'Seraphina', is_user: false, is_system: false, mes: 'Sparks rise. Jack shakes his head.\n\n<say name="Mara">"Put that out."</say>\n\n<font color=#7fb4ff>"No."</font>', extra: {} },
];
const OTHER = [{ name: 'Seraphina', is_user: false, is_system: false, mes: 'A different night, by the river.', extra: {} }];

const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };
const CHAPTER_FILE = 'The deal - ch_test00001';

async function open({ context = { viewport: { width: 1100, height: 800 } }, opensIn = '' } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(context);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-d');
    if (context.isMobile) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages: CHAPTER });
    await page.evaluate(({ opensIn, ordinary, other }) => {
        if (opensIn) settings.doomsWorldEngine.opensIn = opensIn;
        const head = { user_name: 'Dazia', character_name: 'Seraphina', chat_metadata: { note_prompt: 'Keep it moody.' } };
        chats['Seraphina - forest'] = [structuredClone(head), ...ordinary];
        chats['Seraphina - river'] = [structuredClone(head), ...other];
        chats['Seraphina - empty'] = [structuredClone(head)];
    }, { opensIn, ordinary: ORDINARY, other: OTHER });
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

/** SillyTavern opens a chat by itself: at startup, or because one was picked on its own screen. */
const stOpens = (page, file, card = '0') => page.evaluate(async ({ file, card }) => { stctx.characterId = card; await stctx.openCharacterChat(file); }, { file, card });
const stOpensChapter = (page) => page.evaluate(async (file) => { stctx.characterId = String(stctx.characters.findIndex(c => c.avatar === 'dooms-world-engine-stage.png')); await stctx.openCharacterChat(file); }, CHAPTER_FILE);

const count = (page, sel) => page.locator(sel).count();
const appUp = (page) => page.evaluate(() => document.body.classList.contains('dwe-open') && !!document.getElementById('dwe-root')?.isConnected);
const settle = (page) => page.waitForTimeout(150);
const names = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-chapter .dwe-row-name')].map(n => n.textContent));
const atBottom = (page) => page.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); return s.scrollHeight - s.scrollTop - s.clientHeight <= 8; });
const D = '#dwe-d .dwe-d-button';
const offered = async (page) => { await page.click(D); const list = await page.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].map(b => b.textContent)); await page.click(D); return list; };
const pick = async (page, label) => { await page.click(D); await page.click(`#dwe-d .dwe-d-item:has-text("${label}")`); };

test('with nothing chosen, a chapter SillyTavern opens comes up in Cast Chat; ✕ leaves SillyTavern\'s screen up until another chat is opened', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        assert.equal(await appUp(page), false);
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');
        assert.equal(await appUp(page), true);
        assert.equal(await page.evaluate(() => document.getElementById('sheld').inert), true, 'SillyTavern\'s own chat screen is hidden');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), CHAPTER.length);
        assert.equal(await atBottom(page), true, 'at the newest message');
        assert.equal(await page.evaluate(() => stctx.name1), 'Jack', 'the chapter is in play');

        // ✕: SillyTavern's own screen of the same chat, and it stays
        await page.click('.dwe-ch-head .dwe-close');
        assert.equal(await appUp(page), false);
        assert.equal(await page.evaluate(() => document.getElementById('sheld').inert), false);
        await page.evaluate(() => stctx.reloadCurrentChat());    // SillyTavern reads the chat again, as after a delete or one of its own settings
        await settle(page);
        assert.equal(await appUp(page), false, 'the same chat read again doesn\'t bring Cast Chat back');
        assert.equal(await page.isVisible('#dwe-back'), true, 'the Chapter button is still the way in');

        // an ordinary chat is left on SillyTavern's screen
        await stOpens(page, 'Seraphina - forest');
        await settle(page);
        assert.equal(await appUp(page), false);
        assert.equal(await page.evaluate(() => stctx.name1), 'Dazia');

        // the chapter, opened again
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('SillyTavern opens one chat and at once another (a pick in its recent chats): Cast Chat ends on the one picked, and never switches the chat itself', { skip }, async () => {
    const t = await open({ opensIn: 'all' });
    const { page } = t;
    try {
        // a second chapter in play, in another campaign of the same world
        const HEIST = 'The heist - ch_test00002';
        await page.evaluate(({ file, name }) => {
            const world = JSON.parse(files[file]);
            world.campaigns.push({ id: 'c_test000002', name: 'Second run', about: '', created: 1, updated: 1, stories: [{ id: 's_test000002', name: 'Eli', about: '', created: 1, updated: 1,
                chapters: [{ id: 'ch_test00002', title: 'The heist', players: [world.campaigns[0].stories[0].chapters[0].players[0]], chat: name, created: 1, updated: 1 }] }] });
            files[file] = JSON.stringify(world);
            chats[name] = [{ user_name: 'Jack', character_name: 'Narrator', chat_metadata: { dwe: { worldId: world.id, campaignId: 'c_test000002', storyId: 's_test000002', chapterId: 'ch_test00002' } } },
                { name: 'Narrator', is_user: false, is_system: false, mes: 'The vault door is already open.', extra: {} }];
        }, { file: `dwe-world-${t.ids.world}.json`, name: HEIST });

        // two chapters, one after the other
        await page.evaluate(async ({ first, second }) => {
            stctx.characterId = String(stctx.characters.findIndex(c => c.avatar === 'dooms-world-engine-stage.png'));
            await stctx.openCharacterChat(first);
            await stctx.openCharacterChat(second);
        }, { first: CHAPTER_FILE, second: HEIST });
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-row:has-text("The vault door is already open.")');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The heist');
        await settle(page);
        assert.equal(await page.evaluate(() => stctx.chatId), HEIST, 'the chat SillyTavern was asked for is the one left open');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The heist');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 1);

        // two ordinary chats, one after the other
        await page.click('.dwe-ch-head .dwe-close');
        await page.evaluate(async () => { stctx.characterId = '0'; await stctx.openCharacterChat('Seraphina - forest'); await stctx.openCharacterChat('Seraphina - river'); });
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-row:has-text("by the river")');
        await settle(page);
        assert.equal(await page.textContent('.dwe-ch-file'), 'Seraphina - river');
        assert.equal(await page.evaluate(() => stctx.chatId), 'Seraphina - river');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 1);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('switched off, every chat opens on SillyTavern\'s own screen, as before', { skip }, async () => {
    const t = await open({ opensIn: 'off' });
    const { page } = t;
    try {
        await stOpensChapter(page);
        await settle(page);
        assert.equal(await appUp(page), false);
        await page.click('#dwe-back');    // the button is the way in
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');
        await page.click('.dwe-ch-head .dwe-close');

        await stOpens(page, 'Seraphina - forest');
        await settle(page);
        assert.equal(await appUp(page), false);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('with a chat opening under the app, nobody is taken off the screen they are on', { skip }, async () => {
    const t = await open({ opensIn: 'all' });
    const { page } = t;
    try {
        await pick(page, 'Settings');
        await page.waitForSelector('.dwe-setting');
        await stOpens(page, 'Seraphina - forest');
        await stOpensChapter(page);
        await settle(page);
        assert.equal(await count(page, '#dwe-root .dwe-chapter'), 0);
        assert.match(await page.textContent('#dwe-root .dwe-title'), /Settings/);

        // and going back to SillyTavern afterwards shows SillyTavern
        await page.click('.dwe-head .dwe-close');
        await page.evaluate(() => stctx.reloadCurrentChat());
        await settle(page);
        assert.equal(await appUp(page), false);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('"Every chat in Cast Chat", chosen in Settings: an ordinary chat comes up as it is, can be written in, and stays an ordinary chat', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        // the choice, in Settings
        await pick(page, 'Settings');
        await page.waitForSelector('input[name=opensIn]');
        assert.equal(await page.isChecked('input[name=opensIn][value=chapters]'), true, 'what is used when nothing was chosen');
        await page.click('label:has-text("Every chat in Cast Chat")');
        await page.waitForSelector('input[name=opensIn][value=all]:checked');
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.opensIn), 'all');
        await page.click('.dwe-head .dwe-close');

        // SillyTavern opens an ordinary chat
        await stOpens(page, 'Seraphina - forest');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
        assert.equal(await page.textContent('.dwe-ch-title'), 'Seraphina');
        assert.equal(await page.textContent('.dwe-ch-kind'), 'SillyTavern chat');
        assert.equal(await page.textContent('.dwe-ch-file'), 'Seraphina - forest');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 3);
        assert.deepEqual(await names(page), ['Seraphina', 'Seraphina', 'Dazia', 'Seraphina', 'Mara', 'Jack'], 'each unmarked paragraph under the message\'s own name; a named line and a coloured line as their speakers');
        assert.equal(await count(page, '.dwe-chapter .dwe-crumb'), 0);

        // nothing of ours in what is sent, and the user's name is left alone
        const sent = await page.evaluate(() => Object.values(prompts).map(p => p.text));
        assert.ok(sent.length >= 2, 'the prompt entries are there');
        assert.deepEqual(sent.filter(Boolean), [], 'and every one of them is empty, however many parts of the app have one');
        assert.equal(await page.evaluate(() => stctx.name1), 'Dazia');

        // written in from Cast Chat: SillyTavern sends it and saves it to the same file
        await page.evaluate(() => { replies.push('She watches the flames.\n\n<say name="Mara">"Fine. Keep it small."</say>'); });
        await page.fill('.dwe-ch-box', 'I feed the fire.');
        await page.click('.dwe-ch-send');
        await page.waitForSelector('.dwe-chapter .dwe-row:has-text("Keep it small.")');
        await page.waitForFunction(() => document.body.dataset.generating === 'false');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 5);
        assert.deepEqual(await page.evaluate(() => Object.values(prompts).map(p => p.text).filter(Boolean)), [], 'still nothing of ours once a reply was asked for');
        const file = await page.evaluate(() => chats['Seraphina - forest']);
        assert.equal(file.length, 6, 'the header and five messages');
        assert.deepEqual(file[0].chat_metadata, { note_prompt: 'Keep it moody.' }, 'no line of ours in the chat\'s header');
        assert.equal(file[4].mes, 'I feed the fire.');
        const world = await page.evaluate((f) => JSON.parse(files[f]), `dwe-world-${t.ids.world}.json`);
        assert.equal(world.campaigns[0].stories[0].chapters.length, 1, 'no chapter was made of it');

        // ✕ shows it on SillyTavern's own screen; the D button brings Cast Chat back
        await page.click('.dwe-ch-head .dwe-close');
        assert.equal(await appUp(page), false);
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Worlds', 'Show this chat in Cast Chat', 'Make this chat a chapter', 'Workshop', 'Settings']);
        await pick(page, 'Show this chat in Cast Chat');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 5);
        assert.deepEqual(await offered(page), ['Worlds', 'Make this chat a chapter', 'Workshop', 'Settings', 'Back to SillyTavern'], 'not offered where it is already up');

        // to Settings and back to the chat
        await pick(page, 'Settings');
        await page.waitForSelector('.dwe-setting');
        await pick(page, 'Back to the chat');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');

        // another chat opened underneath takes its place; a chapter is shown as the chapter; none at all, and SillyTavern's screen is back
        await stOpens(page, 'Seraphina - river');
        await page.waitForSelector('.dwe-chapter .dwe-row:has-text("by the river")');
        assert.equal(await page.textContent('.dwe-ch-file'), 'Seraphina - river');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 1);
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter:not(.dwe-ch-ordinary) .dwe-crumb');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        await page.click('.dwe-ch-head .dwe-close');
        await stOpens(page, 'Seraphina - forest');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');
        await page.evaluate(() => stctx.closeChat());
        await page.waitForFunction(() => !document.body.classList.contains('dwe-open'));

        // an empty chat can be written in too
        await stOpens(page, 'Seraphina - empty');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-none:not([hidden])');
        assert.match(await page.textContent('.dwe-ch-none'), /Nothing has been written yet/);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('an ordinary chat in Cast Chat: its options lead to making it a chapter, and ‹ to the worlds', { skip }, async () => {
    const t = await open({ opensIn: 'all' });
    const { page } = t;
    try {
        await stOpens(page, 'Seraphina - forest');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');
        await page.click('.dwe-ch-menu');
        assert.match(await page.textContent('.dwe-ch-options'), /adds nothing to what is sent to the model/);
        assert.equal(await count(page, '.dwe-ch-options [data-action=chapter-marking]'), 0);

        // the look is the same choice as a chapter's
        await page.click('.dwe-ch-options label:has-text("Cards")');
        assert.equal(await count(page, '.dwe-chapter.dwe-look-cards'), 1);
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.look), 'cards');

        // Escape undoes the nearest thing, as in a chapter: the options, then a reply being written; never what is being typed
        await page.keyboard.press('Escape');
        assert.equal(await page.isHidden('.dwe-ch-options'), true);
        assert.equal(await appUp(page), true);
        await page.focus('.dwe-ch-box');
        await page.keyboard.type('half a thought');
        await page.keyboard.press('Escape');
        assert.equal(await appUp(page), true, 'Escape while writing never closes the view');
        assert.equal(await page.inputValue('.dwe-ch-box'), 'half a thought');
        await page.fill('.dwe-ch-box', '');
        await page.click('.dwe-ch-menu');

        await page.click('.dwe-ch-options button:has-text("Make this chat a chapter")');
        await page.waitForSelector('form[data-action=adopt-save]');
        assert.match(await page.textContent('.dwe-head'), /"Seraphina - forest" with Seraphina, 3 messages/);

        await pick(page, 'Show this chat in Cast Chat');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');
        await page.click('.dwe-ch-back');
        await page.waitForSelector('#dwe-root .dwe-worlds, #dwe-root .dwe-tabs');
        assert.equal(await count(page, '#dwe-root .dwe-chapter'), 0);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('on a phone: an ordinary chat fits the screen, and its long file name is cut short, not the page widened', { skip }, async () => {
    const t = await open({ context: PHONE, opensIn: 'all' });
    const { page } = t;
    try {
        await page.evaluate(() => { chats['Seraphina - 2026-12-01@21h04m33s a very long name for a chat file indeed'] = structuredClone(chats['Seraphina - forest']); });
        await stOpens(page, 'Seraphina - 2026-12-01@21h04m33s a very long name for a chat file indeed');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
        const wide = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, screen: window.innerWidth, head: document.querySelector('.dwe-ch-head').scrollWidth, headRoom: document.querySelector('.dwe-ch-head').clientWidth }));
        assert.ok(wide.page <= wide.screen, `the page is ${wide.page}px wide on a ${wide.screen}px screen`);
        assert.ok(wide.head <= wide.headRoom, 'the header keeps to the screen');
        const closeBox = await page.evaluate(() => { const r = document.querySelector('.dwe-ch-head .dwe-close').getBoundingClientRect(); return { right: r.right, left: r.left }; });
        assert.ok(closeBox.left > 0 && closeBox.right <= 390, '✕ is on the screen');
        assert.equal(await atBottom(page), true);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
