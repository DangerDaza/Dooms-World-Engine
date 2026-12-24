/**
 * Every chat in Doom Scroll, in place of SillyTavern's chat area and under
 * its top bar (src/opensIn.js, src/shell.js); SillyTavern's own screen
 * when asked for; the last chat opened again at the start; and an
 * ordinary SillyTavern chat shown as it is (src/plainChat.js). On a page,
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

async function open({ context = { viewport: { width: 1100, height: 800 } }, last = null, change = null } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(context);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-d');
    if (context.isMobile) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages: CHAPTER });
    await page.evaluate(({ last, ordinary, other }) => {
        if (last) settings.doomsWorldEngine.lastChat = last;
        const head = { user_name: 'Dazia', character_name: 'Seraphina', chat_metadata: { note_prompt: 'Keep it moody.' } };
        chats['Seraphina - forest'] = [structuredClone(head), ...ordinary];
        chats['Seraphina - river'] = [structuredClone(head), ...other];
        chats['Seraphina - empty'] = [structuredClone(head)];
    }, { last: typeof last === 'function' ? last(ids) : last, ordinary: ORDINARY, other: OTHER });
    if (change) await page.evaluate(change, ids);
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

/** SillyTavern opens a chat by itself: because one was picked in its own list, over Doom Scroll or on its own screen. */
const stOpens = (page, file, card = '0') => page.evaluate(async ({ file, card }) => { stctx.characterId = card; await stctx.openCharacterChat(file); }, { file, card });
const stOpensChapter = (page) => page.evaluate(async (file) => { stctx.characterId = String(stctx.characters.findIndex(c => c.avatar === 'dooms-world-engine-stage.png')); await stctx.openCharacterChat(file); }, CHAPTER_FILE);

const count = (page, sel) => page.locator(sel).count();
const appUp = (page) => page.evaluate(() => document.body.classList.contains('dwe-open') && !!document.getElementById('dwe-root')?.isConnected);
/** What of SillyTavern is covered: 'chat' (its chat area only, Doom Scroll under its bar), 'all', or '' with the app away. */
const covered = (page) => page.evaluate(() => (!document.body.classList.contains('dwe-open') ? '' : document.body.classList.contains('dwe-under') ? 'chat' : 'all'));
const hidden = (page, id) => page.evaluate((id) => { const el = document.getElementById(id); return el.inert && getComputedStyle(el).display === 'none'; }, id);
const settle = (page) => page.waitForTimeout(150);
const names = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-chapter .dwe-row-name')].map(n => n.textContent));
const atBottom = (page) => page.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); return s.scrollHeight - s.scrollTop - s.clientHeight <= 8; });
const lastChat = (page) => page.evaluate(() => settings.doomsWorldEngine.lastChat);
const D = '#dwe-d .dwe-d-button';
const offered = async (page) => { await page.click(D); const list = await page.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].map(b => b.textContent)); await page.click(D); return list; };
const pick = async (page, label) => { await page.click(D); await page.click(`#dwe-d .dwe-d-item:has-text("${label}")`); };
const OWN = 'Show SillyTavern\'s own screen';
const STAGE_KEY = `c:dooms-world-engine-stage.png|${CHAPTER_FILE}`;
const refOf = (ids) => ({ worldId: ids.world, campaignId: ids.campaign, storyId: ids.story, chapterId: ids.chapter });

test('a chapter SillyTavern opens comes up in Doom Scroll where its chat was: only the chat area is hidden, and its top bar and drawers stay in use over it', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        assert.equal(await appUp(page), false);
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');
        assert.equal(await covered(page), 'chat');
        assert.equal(await hidden(page, 'sheld'), true, 'SillyTavern\'s own chat area is hidden');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), CHAPTER.length);
        assert.equal(await atBottom(page), true, 'at the newest message');
        assert.equal(await page.evaluate(() => stctx.name1), 'Jack', 'the chapter is in play');
        assert.equal(await count(page, '.dwe-ch-head .dwe-close'), 0, 'Doom Scroll is where the chat is: nothing closes it');

        // SillyTavern's bar is up, above Doom Scroll, and nothing of it is switched off
        const bar = await page.evaluate(() => {
            const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), width: Math.round(r.width) }; };
            const z = (sel) => getComputedStyle(document.querySelector(sel)).zIndex;
            return { topBar: box('#top-bar'), holder: box('#top-settings-holder'), head: box('.dwe-ch-head'), root: box('#dwe-root'), inert: [...document.body.children].filter(el => el.inert).map(el => el.id), zRoot: z('#dwe-root'), zD: z('#dwe-d') };
        });
        assert.deepEqual(bar.inert, ['sheld'], 'only the chat area');
        assert.equal(await page.isVisible('#st-button'), true);
        assert.equal(bar.head.top, bar.topBar.bottom, 'Doom Scroll\'s own header starts right under SillyTavern\'s bar');
        assert.deepEqual([bar.root.top, bar.root.left, bar.root.width], [0, 0, 1100], 'the view is the screen\'s width, and the strip either side of the bar is its own');
        assert.ok(Number(bar.zRoot) < Number(bar.zD) && Number(bar.zD) < 2000, 'under SillyTavern\'s drawers and menus, the D button just over Doom Scroll');

        // a drawer of SillyTavern's opens over Doom Scroll and can be used; Escape is the drawer's while it is open
        await page.click('.dwe-ch-menu');
        assert.equal(await page.isVisible('.dwe-ch-options'), true);
        await page.click('#st-button');
        await page.waitForSelector('#st-drawer.openDrawer');
        assert.equal(await page.evaluate(() => { const b = document.getElementById('st-in-drawer'); const r = b.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b; }), true, 'what is in the drawer is on top and can be pressed');
        await page.click('#st-in-drawer');
        await page.keyboard.press('Escape');
        assert.equal(await page.isVisible('.dwe-ch-options'), true, 'Escape was for SillyTavern\'s drawer, not for Doom Scroll under it');
        await page.click('#st-button');
        await page.waitForSelector('#st-drawer:not(.openDrawer)', { state: 'attached' });
        await page.keyboard.press('Escape');
        assert.equal(await page.isHidden('.dwe-ch-options'), true, 'and Doom Scroll\'s again once the drawer is shut');

        // Escape with nothing left to undo never puts Doom Scroll away
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        assert.equal(await covered(page), 'chat');

        // the same chat read again (after a delete, or a setting of SillyTavern's own) stays in Doom Scroll
        await page.evaluate(() => stctx.reloadCurrentChat());
        await settle(page);
        assert.equal(await covered(page), 'chat');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), CHAPTER.length);

        // an ordinary chat picked in SillyTavern's own list, over Doom Scroll, takes the chapter's place
        await stOpens(page, 'Seraphina - forest');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
        assert.equal(await covered(page), 'chat');
        assert.equal(await page.evaluate(() => stctx.name1), 'Dazia');
        assert.equal(await count(page, '.dwe-ch-head .dwe-close'), 0);

        // the chapter, opened again
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter:not(.dwe-ch-ordinary) .dwe-crumb');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('our other screens still cover SillyTavern whole; ✕ and Escape on them lead back to the chat in Doom Scroll', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');

        // to the story: the whole of SillyTavern is covered, its bar included
        await page.click('.dwe-ch-back');
        await page.waitForSelector('#dwe-root .dwe-toc');
        assert.equal(await covered(page), 'all');
        assert.equal(await hidden(page, 'top-settings-holder'), true);
        assert.equal(await hidden(page, 'sheld'), true);
        assert.equal(await page.evaluate(() => Math.round(document.querySelector('#dwe-root .dwe-head-row').getBoundingClientRect().top)), 0, 'the screen starts at the top again');
        assert.equal(await page.getAttribute('.dwe-head .dwe-close', 'aria-label'), 'Back to the chat');

        // ✕: the chapter again, in Doom Scroll, under the bar
        await page.click('.dwe-head .dwe-close');
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');
        assert.equal(await covered(page), 'chat');
        assert.equal(await hidden(page, 'top-settings-holder'), false, 'SillyTavern\'s bar is back');
        assert.equal(await page.isVisible('#st-button'), true);

        // the D button's menu: "Back to the chat" from a screen of ours, and Escape does the same
        await pick(page, 'Settings');
        await page.waitForSelector('.dwe-setting');
        assert.deepEqual(await offered(page), ['Worlds', 'Back to the chapter', 'Workshop', 'Prompt viewer', 'Notifications', OWN]);
        await pick(page, 'Worlds');
        await page.waitForSelector('#dwe-root .dwe-worlds');
        assert.deepEqual(await offered(page), ['Back to the chat', 'Workshop', 'Settings', 'Prompt viewer', 'Notifications', OWN]);
        await page.keyboard.press('Escape');
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        await pick(page, 'Worlds');
        await page.waitForSelector('#dwe-root .dwe-worlds');
        await pick(page, 'Back to the chat');
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');

        // a chat opening under a screen of ours takes nobody off it, and ✕ then leads to that chat
        await pick(page, 'Settings');
        await page.waitForSelector('.dwe-setting');
        await stOpens(page, 'Seraphina - forest');
        await settle(page);
        assert.equal(await count(page, '#dwe-root .dwe-chapter'), 0);
        assert.match(await page.textContent('#dwe-root .dwe-title'), /Settings/);
        await page.click('.dwe-head .dwe-close');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
        assert.equal(await page.textContent('.dwe-ch-file'), 'Seraphina - forest');

        // with no chat open, ✕ puts the app away: SillyTavern's own screen is where the next chat is picked
        await page.click('.dwe-ch-back');
        await page.waitForSelector('#dwe-root .dwe-worlds');
        await page.evaluate(() => stctx.closeChat());
        await settle(page);
        assert.equal(await covered(page), 'all', 'still on Worlds');
        await page.click('.dwe-head .dwe-close');
        assert.equal(await appUp(page), false);
        assert.equal(await hidden(page, 'sheld'), false);
        await stOpens(page, 'Seraphina - river');    // the next chat, picked there
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-row:has-text("by the river")');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('SillyTavern opens one chat and at once another (a pick in its recent chats): Doom Scroll ends on the one picked, and never switches the chat itself', { skip }, async () => {
    const t = await open();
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
        assert.equal((await lastChat(page)).ref.chapterId, 'ch_test00002', 'and the one remembered as the last');

        // two ordinary chats, one after the other, picked over Doom Scroll
        await page.evaluate(async () => { stctx.characterId = '0'; await stctx.openCharacterChat('Seraphina - forest'); await stctx.openCharacterChat('Seraphina - river'); });
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-row:has-text("by the river")');
        await settle(page);
        assert.equal(await page.textContent('.dwe-ch-file'), 'Seraphina - river');
        assert.equal(await page.evaluate(() => stctx.chatId), 'Seraphina - river');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 1);
        assert.deepEqual(await lastChat(page), { key: 'c:Seraphina.png|Seraphina - river', ref: null, card: 'Seraphina.png', group: '' });
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('SillyTavern\'s own screen, from the D button: it stays whatever chat is opened, until Dooms World Engine is opened again', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');
        assert.deepEqual(await offered(page), ['Worlds', 'Workshop', 'Settings', 'Prompt viewer', 'Notifications', OWN]);

        await pick(page, OWN);
        assert.equal(await appUp(page), false);
        assert.equal(await hidden(page, 'sheld'), false, 'SillyTavern\'s own chat screen, as it always was');
        assert.equal(await page.evaluate(() => [...document.body.children].some(el => el.inert || el.hasAttribute('data-dwe-hidden'))), false, 'nothing of SillyTavern is left switched off');
        assert.equal(await page.isVisible('#dwe-back'), true, 'the Chapter button is a way back in');

        // the same chat read again, another chat, and the chapter again: all stay on SillyTavern's own screen
        await page.evaluate(() => stctx.reloadCurrentChat());
        await stOpens(page, 'Seraphina - forest');
        await settle(page);
        assert.equal(await appUp(page), false);
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Worlds', 'Show this chat in Doom Scroll', 'Make this chat a chapter', 'Workshop', 'Settings', 'Notifications']);
        await stOpensChapter(page);
        await settle(page);
        assert.equal(await appUp(page), false);
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Worlds', 'Show this chat in Doom Scroll', 'Workshop', 'Settings', 'Prompt viewer', 'Notifications'], 'a chapter is offered in Doom Scroll as well');

        // "Make this chat a chapter" from there is a visit: Cancel puts SillyTavern's own screen back, and it still stays
        await stOpens(page, 'Seraphina - forest');
        await pick(page, 'Make this chat a chapter');
        await page.waitForSelector('form[data-action=adopt-save]');
        await page.click('[data-action=adopt-cancel]');
        assert.equal(await appUp(page), false);
        await stOpens(page, 'Seraphina - river');
        await settle(page);
        assert.equal(await appUp(page), false, 'still SillyTavern\'s own screen after the visit');

        // the D button brings Doom Scroll back, and from then chats come up in it again
        await pick(page, 'Show this chat in Doom Scroll');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-row:has-text("by the river")');
        assert.equal(await covered(page), 'chat');
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter:not(.dwe-ch-ordinary) .dwe-crumb');

        // the Chapter button on SillyTavern's own screen does the same for a chapter
        await pick(page, OWN);
        assert.equal(await appUp(page), false);
        await page.click('#dwe-back');
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');
        assert.equal(await covered(page), 'chat');
        await stOpens(page, 'Seraphina - forest');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');

        // Settings has the same way out, for when the D button is switched off
        await pick(page, 'Settings');
        await page.click('.dwe-set-row[data-section="cast-chat"]');    // Settings is a list of sections: this is in "Doom Scroll"
        await page.waitForSelector('[data-action=own-screen]');
        assert.equal(await count(page, 'input[name=opensIn]'), 0, 'there is no choice of how chats open any more');
        assert.match(await page.textContent('#dwe-root'), /Every chat opens in Doom Scroll/);
        await page.click('[data-action=own-screen]');
        assert.equal(await appUp(page), false);
        await stOpens(page, 'Seraphina - river');
        await settle(page);
        assert.equal(await appUp(page), false);
        await pick(page, 'Open Dooms World Engine');    // where it was left: Settings
        await page.waitForSelector('.dwe-setting');
        assert.equal(await covered(page), 'all');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('an ordinary chat comes up in Doom Scroll as it is, can be written in, and stays an ordinary chat', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        // SillyTavern opens an ordinary chat
        await stOpens(page, 'Seraphina - forest');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
        assert.equal(await covered(page), 'chat');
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

        // written in from Doom Scroll: SillyTavern sends it and saves it to the same file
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

        // the D button's menu on it, and to Settings and back
        assert.deepEqual(await offered(page), ['Worlds', 'Make this chat a chapter', 'Workshop', 'Settings', 'Notifications', OWN], 'Doom Scroll is not offered where it is already up');
        await pick(page, 'Settings');
        await page.waitForSelector('.dwe-setting');
        await pick(page, 'Back to the chat');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 5);

        // another chat opened underneath takes its place; a chapter is shown as the chapter; none at all, and SillyTavern's screen is back
        await stOpens(page, 'Seraphina - river');
        await page.waitForSelector('.dwe-chapter .dwe-row:has-text("by the river")');
        assert.equal(await page.textContent('.dwe-ch-file'), 'Seraphina - river');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), 1);
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter:not(.dwe-ch-ordinary) .dwe-crumb');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        await stOpens(page, 'Seraphina - forest');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');
        await page.evaluate(() => stctx.closeChat());
        await page.waitForFunction(() => !document.body.classList.contains('dwe-open'));
        assert.equal(await hidden(page, 'sheld'), false, 'with no chat open, SillyTavern\'s own screen is where the next one is picked');

        // an empty chat can be written in too
        await stOpens(page, 'Seraphina - empty');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-none:not([hidden])');
        assert.match(await page.textContent('.dwe-ch-none'), /Nothing has been written yet/);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('an ordinary chat in Doom Scroll: its options lead to making it a chapter, and ‹ to the worlds', { skip }, async () => {
    const t = await open();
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

        // to the chat-to-chapter screen and back: Cancel, its ✕, and the D button all lead to the chat in Doom Scroll
        await page.click('.dwe-ch-options button:has-text("Make this chat a chapter")');
        await page.waitForSelector('form[data-action=adopt-save]');
        assert.equal(await covered(page), 'all');
        assert.match(await page.textContent('.dwe-head'), /"Seraphina - forest" with Seraphina, 3 messages/);
        await page.click('[data-action=adopt-cancel]');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');
        await pick(page, 'Make this chat a chapter');
        await page.waitForSelector('form[data-action=adopt-save]');
        await page.click('.dwe-head .dwe-close');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');
        await pick(page, 'Make this chat a chapter');
        await page.waitForSelector('form[data-action=adopt-save]');
        await pick(page, 'Back to the chat');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');

        await page.click('.dwe-ch-back');
        await page.waitForSelector('#dwe-root .dwe-worlds, #dwe-root .dwe-tabs');
        assert.equal(await count(page, '#dwe-root .dwe-chapter'), 0);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('on a phone: Doom Scroll fits under SillyTavern\'s bar, a long file name is cut short, and a chapter\'s panel opens under the bar too', { skip }, async () => {
    const t = await open({ context: PHONE });
    const { page } = t;
    try {
        await page.evaluate(() => { chats['Seraphina - 2026-12-01@21h04m33s a very long name for a chat file indeed'] = structuredClone(chats['Seraphina - forest']); });
        await stOpens(page, 'Seraphina - 2026-12-01@21h04m33s a very long name for a chat file indeed');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
        const wide = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, screen: window.innerWidth, head: document.querySelector('.dwe-ch-head').scrollWidth, headRoom: document.querySelector('.dwe-ch-head').clientWidth }));
        assert.ok(wide.page <= wide.screen, `the page is ${wide.page}px wide on a ${wide.screen}px screen`);
        assert.ok(wide.head <= wide.headRoom, 'the header keeps to the screen');
        const fit = await page.evaluate(() => {
            const r = (sel) => document.querySelector(sel).getBoundingClientRect();
            return { bar: Math.round(r('#top-bar').bottom), barWidth: Math.round(r('#top-bar').width), head: Math.round(r('.dwe-ch-head').top), menuRight: r('.dwe-ch-menu').right, compose: Math.round(r('.dwe-ch-compose').bottom), screen: window.innerHeight };
        });
        assert.equal(fit.barWidth, 390, 'SillyTavern\'s bar runs the width of a phone');
        assert.equal(fit.head, fit.bar, 'the header sits right under it');
        assert.ok(fit.menuRight <= 390, 'the options button is on the screen');
        assert.equal(fit.compose, fit.screen, 'and the message box at the very bottom');
        assert.equal(await atBottom(page), true);
        await page.tap('#st-button');    // SillyTavern's bar is in reach of a finger
        await page.waitForSelector('#st-drawer.openDrawer');
        await page.tap('#st-button');

        // a chapter: its Quests panel takes the whole screen under the bar, and its ✕ is in reach
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-quest-button');
        await page.tap('.dwe-quest-button');
        await page.waitForSelector('.dwe-ch-drawer:not([hidden])');
        const panel = await page.evaluate(() => {
            const d = document.querySelector('.dwe-ch-drawer').getBoundingClientRect();
            const x = document.querySelector('.dwe-ch-drawer-close');
            const c = x.getBoundingClientRect();
            return { top: Math.round(d.top), bottom: Math.round(d.bottom), bar: Math.round(document.getElementById('top-bar').getBoundingClientRect().bottom), screen: window.innerHeight, closeOnTop: document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2) === x };
        });
        assert.equal(panel.top, panel.bar, 'the panel starts under SillyTavern\'s bar, not behind it');
        assert.equal(panel.bottom, panel.screen);
        assert.equal(panel.closeOnTop, true);
        await page.tap('.dwe-ch-drawer-close');
        await page.waitForSelector('.dwe-ch-drawer', { state: 'hidden' });
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

// ─── The last chat, at the start ────────────────────────────────────────

test('the last chat used is remembered with the settings as chats open', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        assert.equal(await lastChat(page), undefined);
        await stOpensChapter(page);
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');
        assert.deepEqual(await lastChat(page), { key: STAGE_KEY, ref: refOf(t.ids), card: '', group: '' });
        await stOpens(page, 'Seraphina - forest');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');
        assert.deepEqual(await lastChat(page), { key: 'c:Seraphina.png|Seraphina - forest', ref: null, card: 'Seraphina.png', group: '' });
        await page.evaluate(() => stctx.closeChat());
        await settle(page);
        assert.equal((await lastChat(page)).card, 'Seraphina.png', 'closing a chat does not forget it');
        assert.equal(await page.evaluate(() => 'opensIn' in settings.doomsWorldEngine), false, 'the choice this took the place of is not written');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('when the page loads, the last chapter used is opened and comes up in Doom Scroll, without SillyTavern\'s own Auto-load Last Chat', { skip }, async () => {
    const t = await open({ last: (ids) => ({ key: `c:dooms-world-engine-stage.png|The deal - ${ids.chapter}`, ref: { worldId: ids.world, campaignId: ids.campaign, storyId: ids.story, chapterId: ids.chapter }, card: '', group: '' }) });
    const { page } = t;
    try {
        assert.equal(await page.evaluate(() => stctx.powerUserSettings.auto_load_chat), false, 'SillyTavern\'s own switch is off, as it starts out');
        assert.equal(await appUp(page), false);
        await page.evaluate(() => stReady());    // SillyTavern has finished starting
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box');
        assert.equal(await covered(page), 'chat');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        assert.equal(await page.evaluate(() => stctx.chatId), CHAPTER_FILE);
        assert.equal(await page.evaluate(() => stctx.name1), 'Jack', 'the chapter is in play');
        assert.equal(await count(page, '.dwe-chapter .dwe-msg'), CHAPTER.length);
        assert.equal(await atBottom(page), true);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('when the page loads, a last chat that was an ordinary one is opened by its card, and shown once, on the chat SillyTavern ends on', { skip }, async () => {
    const t = await open({ last: { key: 'c:Seraphina.png|Seraphina - river', ref: null, card: 'Seraphina.png', group: '' }, change: () => { stctx.characterId = undefined; cardChats['Seraphina.png'] = 'Seraphina - river'; } });
    const { page } = t;
    try {
        await page.evaluate(() => stReady());
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-row:has-text("by the river")');
        assert.equal(await covered(page), 'chat');
        assert.equal(await page.textContent('.dwe-ch-file'), 'Seraphina - river');
        assert.equal(await page.evaluate(() => stctx.name1), 'Dazia');
        assert.deepEqual(await page.evaluate(() => Object.values(prompts).map(p => p.text).filter(Boolean)), [], 'still an ordinary chat: nothing of ours is sent');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('when the page loads, a last chapter that was finished since, or a card that is gone, opens nothing and says nothing', { skip }, async () => {
    const finished = await open({
        last: (ids) => ({ key: `c:dooms-world-engine-stage.png|The deal - ${ids.chapter}`, ref: { worldId: ids.world, campaignId: ids.campaign, storyId: ids.story, chapterId: ids.chapter } }),
        change: (ids) => { const file = `dwe-world-${ids.world}.json`; const world = JSON.parse(files[file]); world.campaigns[0].stories[0].chapters[0].status = 'ended'; files[file] = JSON.stringify(world); },
    });
    try {
        await finished.page.evaluate(() => stReady());
        await settle(finished.page);
        assert.equal(await appUp(finished.page), false);
        assert.equal(await finished.page.evaluate(() => stctx.chatId), undefined, 'a finished chapter is never opened in SillyTavern');
        assert.equal(await count(finished.page, '#toast-container *'), 0);
        assert.deepEqual(finished.errors, []);
    } finally { await finished.close(); }

    const gone = await open({ last: { key: 'c:Gone.png|Gone - 1', card: 'Gone.png' } });
    try {
        await gone.page.evaluate(() => stReady());
        await settle(gone.page);
        assert.equal(await appUp(gone.page), false);
        assert.equal(await gone.page.evaluate(() => stctx.chatId), undefined);
        await stOpens(gone.page, 'Seraphina - forest');    // and chats come up as usual afterwards
        await gone.page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary');
        assert.deepEqual(gone.errors, []);
    } finally { await gone.close(); }
});

test('where SillyTavern\'s own Auto-load Last Chat is on, the loading is left to it, and the chat it opens comes up in Doom Scroll', { skip }, async () => {
    const t = await open({ last: (ids) => ({ key: `c:dooms-world-engine-stage.png|The deal - ${ids.chapter}`, ref: { worldId: ids.world, campaignId: ids.campaign, storyId: ids.story, chapterId: ids.chapter } }) });
    const { page } = t;
    try {
        await page.evaluate(async () => {
            stctx.powerUserSettings.auto_load_chat = true;
            (await import('/script.js')).setActiveCharacter('Seraphina.png');    // the card SillyTavern counts as last in use
        });
        await page.evaluate(() => stReady());
        await settle(page);
        assert.equal(await page.evaluate(() => stctx.chatId), undefined, 'no chat was opened from here across SillyTavern\'s own');
        assert.equal(await appUp(page), false);
        await stOpens(page, 'Seraphina - forest');    // SillyTavern's own auto-load gets there
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
        assert.equal(await covered(page), 'chat');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
