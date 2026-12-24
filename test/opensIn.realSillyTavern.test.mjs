/**
 * Every chat in Doom Scroll, inside a real SillyTavern with a stand-in model:
 * Doom Scroll stands under SillyTavern's own top bar with only its chat area
 * hidden, so its drawers still open over it; the last chat used comes back
 * by itself when the page loads, with SillyTavern's "Auto-load Last Chat"
 * off (as it starts out) and with it on; SillyTavern's own Seraphina chat
 * and a group chat are shown as they are, written in, and left ordinary
 * chats on disk; and SillyTavern's own screen is there when asked for.
 * Skipped unless a SillyTavern is at hand: set DWE_ST_DIR
 * (test/support/realSt.mjs says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const R = '#dwe-root ';
const D = '#dwe-d .dwe-d-button';
const OPENING = 'The rain has not stopped in nine days.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>';

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 100)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true', null, { timeout: 60000 });
const appUp = (page) => page.evaluate(() => document.body.classList.contains('dwe-open') && !!document.getElementById('dwe-root')?.isConnected);
/** Where things stand on the page: Doom Scroll under SillyTavern's bar, and SillyTavern's chat area behind it. */
const layout = (page) => page.evaluate(() => {
    const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; };
    const sheld = document.getElementById('sheld');
    return { under: document.body.classList.contains('dwe-under'), bar: box('#top-bar'), chapter: box('.dwe-chapter'), sheld: box('#sheld'), sheldInert: !!sheld?.inert, wide: innerWidth, tall: innerHeight, sideways: document.documentElement.scrollWidth - innerWidth };
});
const OWN = 'Show SillyTavern\'s own screen';
const loaded = (page) => page.waitForFunction(() => !document.getElementById('preloader'), null, { timeout: 60000 });
const names = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-chapter .dwe-row-name')].map(n => n.textContent));
const stState = (page) => page.evaluate(() => { const c = SillyTavern.getContext(); return { id: c.getCurrentChatId(), ref: c.chatMetadata.dwe || null, name1: c.name1, count: c.chat.length, group: c.groupId || null }; });
const pick = async (page, label) => { await page.click(D); await page.click(`#dwe-d .dwe-d-item:has-text("${label}")`); };
/** SillyTavern keeps its settings (and which chat was open last) a moment after a change. */
const settingsSaved = (page) => page.waitForTimeout(2500);

/** Through the app's own screens: two characters, a world, a campaign, a story, and a started chapter. */
async function startChapter(page) {
    await page.evaluate(() => document.getElementById('dwe-menu-open').click());
    await page.waitForSelector('#dwe-root');
    await page.click(`${R}.dwe-tab:has-text("Characters")`);
    for (const [button, name, color] of [['+ New player character', 'Jack', '#7fb4ff'], ['+ New NPC', 'Mara', '#e0707c']]) {
        await page.click(`${R}>> text=${button}`);
        await page.fill(`${R}.dwe-input`, name);
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${R}form.dwe-sheet`);
        await page.evaluate((c) => { document.querySelector('#dwe-root input[name=color]').value = c; document.querySelector('#dwe-root input[name=colorNone]').checked = false; }, color);
        await page.click(`${R}>> text=Save`);
        await page.waitForSelector(`${R}.dwe-saved`);
        await page.click(`${R}.dwe-crumb:has-text("Characters")`);
    }
    await page.click(`${R}.dwe-tab:has-text("Worlds")`);
    for (const [button, name] of [['+ New world', 'Night City'], ['+ New campaign', 'Escrow'], ['+ New story', 'Jack']]) {
        await page.click(`${R}>> text=${button}`);
        await page.fill(`${R}.dwe-input`, name);
        if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');    // a new story's form can start it as well: this makes it and stays on the campaign
        await page.click(`${R}.dwe-item-open:has-text("${name}")`);
    }
    await page.click(`${R}>> text=+ Start chapter`);
    await page.waitForSelector('form[data-action=chapter-start]');
    await page.fill('input[name=title]', 'The deal');
    await page.fill('textarea[name=opening]', OPENING);
    await page.click(`${R}>> text=Start chapter`);
    await page.waitForSelector('.dwe-chapter', { timeout: 30000 });
}

/**
 * Picks a character on SillyTavern's side with a tap on its card in SillyTavern's own list, which is also what
 * tells SillyTavern whose chat to open again when the page loads. SillyTavern opens that card's latest chat.
 * The stage card is hidden from that list, but still in it.
 */
const stPicks = (page, find) => page.evaluate((find) => {
    const c = SillyTavern.getContext();
    const i = c.characters.findIndex(x => (find.avatar ? x.avatar === find.avatar : x.name === find.name));
    if (i < 0) throw new Error(`no such card: ${JSON.stringify(find)}`);
    const card = document.querySelector(`#rm_print_characters_block .character_select[data-chid="${i}"], #rm_print_characters_block .character_select[chid="${i}"]`);
    if (!card) throw new Error(`the card of ${JSON.stringify(find)} is not in SillyTavern's list`);
    card.click();
}, find);

test('every chat in Doom Scroll, in a real SillyTavern with its Auto-load Last Chat off', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 10, chunk: 8 });
    const st = await startSillyTavern({ modelUrl: model.url });    // "Auto-load Last Chat" is off, as SillyTavern starts out
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        assert.equal(await page.evaluate(() => SillyTavern.getContext().powerUserSettings.auto_load_chat), false);
        const user = (await stState(page)).name1;
        await startChapter(page);

        await t.test('a chapter stands under SillyTavern\'s top bar: only its chat area is hidden', async () => {
            await page.waitForSelector('.dwe-chapter .dwe-ch-box');
            const at = await layout(page);
            assert.equal(at.under, true);
            assert.ok(at.bar.height > 20, 'SillyTavern\'s bar is on the screen');
            assert.equal(at.chapter.top, at.bar.bottom, 'Doom Scroll starts where the bar ends');
            assert.deepEqual([at.chapter.left, at.chapter.right, at.chapter.bottom], [0, at.wide, at.tall], 'and has the rest of the screen');
            assert.equal(at.sheldInert, true);
            assert.equal(at.sheld.width, 0, 'SillyTavern\'s chat area is not drawn');
            assert.equal(await page.locator('.dwe-ch-head .dwe-close').count(), 0, 'no ✕: there is nothing behind it to go back to');
            assert.equal(await page.isVisible('#top-settings-holder #sys-settings-button .drawer-toggle'), true);
        });

        await t.test('SillyTavern\'s drawers open over Doom Scroll and can be used; a press on Doom Scroll shuts them', async () => {
            await page.click('#sys-settings-button .drawer-toggle');
            await page.waitForSelector('#rm_api_block.openDrawer');
            await page.waitForTimeout(400);    // SillyTavern slides it open
            const over = await page.evaluate(() => { const r = document.getElementById('main_api').getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return at?.id || at?.closest('[id]')?.id; });
            assert.equal(over, 'main_api', 'the connection drawer is on top, and its boxes are the ones under the pointer');
            await page.keyboard.press('Escape');
            assert.equal(await page.locator('.dwe-chapter .dwe-ch-box').count(), 1, 'Escape with a drawer open is SillyTavern\'s');
            assert.equal((await layout(page)).under, true);
            await page.click('.dwe-ch-box');
            await page.waitForSelector('#rm_api_block:not(.openDrawer)', { state: 'attached' });    // a shut drawer is hidden, so it is only ever "visible" while it slides
            assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('dwe-ch-box')), true);

            // the list of characters, on the right
            await page.click('#rightNavHolder .drawer-toggle');
            await page.waitForSelector('#right-nav-panel.openDrawer');
            await page.waitForTimeout(400);
            assert.equal(await page.evaluate(() => { const p = document.getElementById('right-nav-panel').getBoundingClientRect(); return !!document.elementFromPoint(p.left + p.width / 2, p.top + 120)?.closest('#right-nav-panel'); }), true);
            await page.click('.dwe-ch-box');
            await page.waitForSelector('#right-nav-panel:not(.openDrawer)', { state: 'attached' });
        });

        await t.test('a side panel pinned open keeps its room beside Doom Scroll', async () => {
            await page.click('#ai-config-button .drawer-toggle');
            await page.waitForSelector('#left-nav-panel.openDrawer');
            await page.evaluate(() => document.getElementById('lm_button_panel_pin').click());
            await page.waitForSelector('#left-nav-panel.pinnedOpen.openDrawer');
            await page.waitForTimeout(400);
            const beside = await page.evaluate(() => { const p = document.getElementById('left-nav-panel').getBoundingClientRect(); const c = document.querySelector('.dwe-chapter').getBoundingClientRect(); return { panel: Math.round(p.right), chapter: Math.round(c.left), right: Math.round(c.right) }; });
            assert.ok(beside.panel > 100 && beside.chapter >= beside.panel, `Doom Scroll starts at ${beside.chapter}, the panel ends at ${beside.panel}`);
            assert.equal(beside.right, 1100);
            await page.click('.dwe-ch-box');
            await page.waitForTimeout(300);
            assert.equal(await page.locator('#left-nav-panel.pinnedOpen.openDrawer').count(), 1, 'a pinned panel stays');
            await page.evaluate(() => document.getElementById('lm_button_panel_pin').click());
            await page.click('.dwe-ch-box');
            await page.waitForSelector('#left-nav-panel:not(.openDrawer)', { state: 'attached' });
            assert.equal((await layout(page)).chapter.left, 0);
        });

        await t.test('the page is loaded again: the last chapter comes back by itself, in Doom Scroll', async () => {
            await settingsSaved(page);
            await page.reload();
            await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box', { timeout: 120000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
            assert.deepEqual(await names(page), ['Narrator', 'Mara']);
            await loaded(page);
            const now = await stState(page);
            assert.equal(now.name1, 'Jack');
            assert.ok(now.ref, 'the chapter\'s chat is SillyTavern\'s open chat');
            assert.equal((await layout(page)).under, true);
        });

        await t.test('a character picked in SillyTavern\'s own list: the chat takes the chapter\'s place in Doom Scroll, as it is', async () => {
            await stPicks(page, { name: 'Seraphina' });
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box', { timeout: 30000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'Seraphina');
            assert.equal(await page.textContent('.dwe-ch-kind'), 'SillyTavern chat');
            const shown = await names(page);
            assert.ok(shown.length >= 1 && shown.every(n => n === 'Seraphina'), `her greeting under her own name: ${shown.join(', ')}`);
            const now = await stState(page);
            assert.equal(now.ref, null);
            assert.equal(now.name1, user, 'the user\'s own name, not a player character\'s');
            assert.equal((await layout(page)).under, true);
        });

        await t.test('it is written in from Doom Scroll, with nothing of ours sent to the model, and stays an ordinary chat on disk', async () => {
            const before = await stState(page);
            const asked = model.state.requests.length;
            model.state.replies.push('Mara steps out from between the trees.\n\n<font color=#e0707c>"You took your time."</font>');
            await page.fill('.dwe-ch-box', 'I wake up in the forest.');
            await page.click('.dwe-ch-send');
            await until(() => model.state.requests.length > asked, 'the model to be asked');
            await page.waitForSelector('.dwe-chapter .dwe-say:has-text("You took your time.")', { timeout: 30000 });
            await idle(page);
            assert.equal((await stState(page)).count, before.count + 2);
            const last = await page.evaluate(() => [...document.querySelectorAll('.dwe-ch-messages > .dwe-msg:last-child .dwe-row-name')].map(n => n.textContent));
            assert.deepEqual(last, ['Seraphina', 'Mara'], 'the unmarked paragraph is hers; the line in Mara\'s colour is Mara\'s');

            const sent = model.textOf(model.state.requests[model.state.requests.length - 1]);
            assert.match(sent, /I wake up in the forest\./);
            assert.ok(!/narrator of an ongoing roleplay/.test(sent), 'no narrator prompt');
            assert.ok(!/Mark who is speaking/.test(sent), 'no marking rules');

            // regenerate goes through SillyTavern as well
            model.state.replies.push('The trees are silent.');
            await page.click('.dwe-chapter [data-action=chapter-regenerate]');
            await page.waitForSelector('.dwe-chapter .dwe-row:has-text("The trees are silent.")', { timeout: 30000 });
            await idle(page);
            assert.equal((await stState(page)).count, before.count + 2);

            await page.waitForTimeout(1500);    // SillyTavern saves the chat after a reply
            const folder = await page.evaluate(() => { const c = SillyTavern.getContext(); return c.characters[c.characterId].avatar.replace(/\.png$/, ''); });
            const file = (await readFile(path.join(st.dataRoot, 'default-user', 'chats', folder, `${before.id}.jsonl`), 'utf8')).trim().split('\n').map(l => JSON.parse(l));
            assert.equal(file[0].chat_metadata.dwe, undefined, 'no line of ours in the chat\'s header');
            assert.equal(file.length, before.count + 3);
            assert.equal(file[file.length - 2].mes, 'I wake up in the forest.');
            assert.equal(file[file.length - 1].mes, 'The trees are silent.');
        });

        await t.test('"Show SillyTavern\'s own screen" in the D button\'s menu: its screen stays up, whatever chat is opened, until Doom Scroll is asked for', async () => {
            const count = (await stState(page)).count;
            await pick(page, OWN);
            assert.equal(await appUp(page), false);
            const at = await layout(page);
            assert.equal(at.sheldInert, false);
            assert.ok(at.sheld.width > 300, 'SillyTavern\'s chat area is back');
            assert.equal(await page.locator('#chat .mes').count(), count);
            await page.evaluate(() => SillyTavern.getContext().reloadCurrentChat());
            await page.waitForTimeout(800);
            assert.equal(await appUp(page), false, 'read again by SillyTavern: still its own screen');

            await stPicks(page, { avatar: 'dooms-world-engine-stage.png' });    // another chat: the chapter
            await until(async () => !!(await stState(page)).ref, 'the chapter\'s chat');
            await page.waitForTimeout(800);
            assert.equal(await appUp(page), false, 'another chat opened: still its own screen');
            assert.equal(await page.locator('#chat .mes').count(), 1);

            await pick(page, 'Show this chat in Doom Scroll');
            await page.waitForSelector('#dwe-root .dwe-chapter:not(.dwe-ch-ordinary) .dwe-ch-box');
            assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
            assert.equal((await stState(page)).name1, 'Jack');

            // and from then on chats come up in Doom Scroll again
            await stPicks(page, { name: 'Seraphina' });
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box', { timeout: 30000 });
            assert.equal(await page.locator('.dwe-chapter .dwe-msg').count(), count);
        });

        await t.test('another screen of ours covers everything, and its ✕ and Escape lead back to the chat', async () => {
            await pick(page, 'Worlds');
            await page.waitForSelector(`${R}.dwe-slide-here`);
            const at = await layout(page);
            assert.equal(at.under, false);
            assert.equal(at.bar.width, 0, 'SillyTavern\'s bar is behind it');
            await page.click(`${R}.dwe-head .dwe-close`);
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
            assert.equal((await layout(page)).under, true);
            await pick(page, 'Settings');
            await page.click(`${R}.dwe-set-row[data-section="cast-chat"]`);    // Settings is a list of sections: this is in "Doom Scroll"
            await page.waitForSelector(`${R}[data-action="own-screen"]`);
            assert.equal(await page.locator('input[name=opensIn]').count(), 0, 'no choice of how chats open any more');
            await page.keyboard.press('Escape');
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
        });

        await t.test('the page is loaded again: the last chat, an ordinary one this time, comes up in Doom Scroll by itself', async () => {
            const before = await stState(page);
            await settingsSaved(page);
            await page.reload();
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box', { timeout: 120000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'Seraphina');
            await loaded(page);
            const now = await stState(page);
            assert.equal(now.id, before.id, 'the same chat as before');
            assert.equal(now.count, before.count);
            assert.equal(now.name1, user);
        });

        let groupId = '';
        await t.test('a group chat comes up too, each member\'s text under their own name', async () => {
            groupId = await page.evaluate(async () => {
                const c = SillyTavern.getContext();
                const seraphina = c.characters.find(x => x.name === 'Seraphina');
                const res = await fetch('/api/groups/create', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ name: 'The camp', members: [seraphina.avatar], avatar_url: '', allow_self_responses: false, activation_strategy: 0, generation_mode: 0, disabled_members: [], chat_metadata: {}, fav: false, chat_id: 'The camp - first night', chats: ['The camp - first night'] }) });
                if (!res.ok) throw new Error(`making the group answered ${res.status}`);
                const group = await res.json();
                await c.getCharacters();
                const groups = await import('/scripts/group-chats.js');
                await groups.openGroupById(group.id);
                return group.id;
            });
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-title:has-text("The camp")', { timeout: 30000 });
            assert.equal((await stState(page)).group, groupId);

            const asked = model.state.requests.length;
            const count = (await stState(page)).count;
            model.state.replies.push('Seraphina pokes at the embers.');
            await page.fill('.dwe-ch-box', 'I sit by the fire.');
            await page.click('.dwe-ch-send');
            await until(() => model.state.requests.length > asked, 'the model to be asked');
            await page.waitForSelector('.dwe-chapter .dwe-row:has-text("pokes at the embers")', { timeout: 30000 });
            await idle(page);
            assert.equal((await stState(page)).count, count + 2);
            const last = await page.evaluate(() => [...document.querySelectorAll('.dwe-ch-messages > .dwe-msg:last-child .dwe-row-name')].map(n => n.textContent));
            assert.deepEqual(last, ['Seraphina']);
        });

        await t.test('the page is loaded again: the group chat comes back by itself', async () => {
            await page.waitForTimeout(1500);    // SillyTavern saves the chat after a reply
            await settingsSaved(page);
            await page.reload();
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-title:has-text("The camp")', { timeout: 120000 });
            await loaded(page);
            assert.equal((await stState(page)).group, groupId);
            await page.waitForSelector('.dwe-chapter .dwe-row:has-text("pokes at the embers")');
        });

        await t.test('on a phone: Doom Scroll fits under the bar, a drawer covers it, and the D button\'s menu is in reach', async () => {
            await stPicks(page, { avatar: 'dooms-world-engine-stage.png' });
            await page.waitForSelector('#dwe-root .dwe-chapter:not(.dwe-ch-ordinary) .dwe-ch-box', { timeout: 30000 });
            await settingsSaved(page);
            const phone = await browser.newPage({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
            phone.on('pageerror', e => errors.push(`phone: ${e}`));
            try {
                await phone.goto(st.url);
                await phone.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box', { timeout: 120000 });
                await loaded(phone);
                assert.equal(await phone.textContent('.dwe-ch-title'), 'The deal', 'the last chat follows to another device');
                const at = await layout(phone);
                assert.equal(at.under, true);
                assert.deepEqual([at.bar.left, at.bar.width], [0, 390], 'SillyTavern\'s bar runs the width of a phone');
                assert.equal(at.chapter.top, at.bar.bottom);
                assert.deepEqual([at.chapter.left, at.chapter.right, at.chapter.bottom], [0, 390, 760]);
                assert.equal(at.sideways, 0, 'nothing scrolls sideways');
                const box = await phone.evaluate(() => { const r = document.querySelector('.dwe-ch-box').getBoundingClientRect(); return r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });
                assert.equal(box, true, 'the message box is on the screen');

                await phone.tap('#sys-settings-button .drawer-toggle');
                await phone.waitForSelector('#rm_api_block.openDrawer');
                await phone.waitForTimeout(400);
                assert.equal(await phone.evaluate(() => !!document.elementFromPoint(195, 300)?.closest('#rm_api_block')), true, 'the drawer covers Doom Scroll');
                await phone.tap('#sys-settings-button .drawer-toggle');
                await phone.waitForSelector('#rm_api_block:not(.openDrawer)', { state: 'attached' });    // a shut drawer is hidden, so it is only ever "visible" while it slides

                await phone.tap(D);
                await phone.waitForSelector(`#dwe-d .dwe-d-item:has-text("${OWN}")`);
                const menu = await phone.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }));
                assert.equal(menu, true, 'every line of the menu is on the screen');
                await phone.tap(`#dwe-d .dwe-d-item:has-text("${OWN}")`);
                await until(async () => !(await appUp(phone)), 'SillyTavern\'s own screen');
                assert.equal(await phone.locator('#chat .mes').count(), 1);
            } finally {
                await phone.close();
            }
        });

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});

test('with SillyTavern\'s own Auto-load Last Chat on, it opens the last chat and Doom Scroll comes up over it', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 10, chunk: 8 });
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => { s.power_user.auto_load_chat = true; } });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        const user = (await stState(page)).name1;
        await startChapter(page);

        await t.test('a chapter opened in the app counts as SillyTavern\'s last chat: the page loaded again brings it back, in Doom Scroll', async () => {
            await settingsSaved(page);
            await page.reload();
            await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box', { timeout: 120000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
            assert.deepEqual(await names(page), ['Narrator', 'Mara']);
            await loaded(page);
            assert.equal((await stState(page)).name1, 'Jack');
            assert.equal(await page.evaluate(() => { const box = document.querySelector('.dwe-ch-scroll'); return box.scrollHeight - box.scrollTop - box.clientHeight <= 8; }), true);
        });

        await t.test('an ordinary chat picked in SillyTavern\'s list, and the page loaded again: it comes up in Doom Scroll by itself', async () => {
            await stPicks(page, { name: 'Seraphina' });
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box', { timeout: 30000 });
            const before = await stState(page);
            await settingsSaved(page);
            await page.reload();
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box', { timeout: 120000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'Seraphina');
            await loaded(page);
            await page.waitForTimeout(800);    // nothing is opened a second time behind it
            const now = await stState(page);
            assert.equal(now.id, before.id);
            assert.equal(now.name1, user);
            assert.equal(await page.locator('#dwe-root .dwe-chapter.dwe-ch-ordinary').count(), 1);
        });

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
