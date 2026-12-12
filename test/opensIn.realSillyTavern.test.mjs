/**
 * Chats opening straight in Cast Chat, inside a real SillyTavern with a
 * stand-in model and its "Auto-load Last Chat" switched on: a chapter
 * SillyTavern opens by itself (as the last chat when the page loads, and
 * picked on its own screen), then, with "Every chat in Cast Chat" chosen,
 * SillyTavern's own Seraphina chat and a group chat, shown as they are,
 * written in, and left ordinary chats on disk.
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
        await page.keyboard.press('Enter');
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

test('chats opening in Cast Chat, in a real SillyTavern', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 10, chunk: 8 });
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => { s.power_user.auto_load_chat = true; } });    // SillyTavern opens the last chat again when its page loads
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        const user = (await stState(page)).name1;
        await startChapter(page);

        await t.test('a chapter opened in the app counts as SillyTavern\'s last chat: the page loaded again brings it back, in Cast Chat', async () => {
            await settingsSaved(page);
            await page.reload();
            await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box', { timeout: 120000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
            assert.deepEqual(await names(page), ['Narrator', 'Mara']);
            await page.waitForFunction(() => !document.getElementById('preloader'), null, { timeout: 60000 });
            assert.equal((await stState(page)).name1, 'Jack');
        });

        await page.click('.dwe-ch-head .dwe-close');
        assert.equal(await appUp(page), false);

        await t.test('nothing chosen: an ordinary chat stays on SillyTavern\'s screen, a chapter comes up in Cast Chat', async () => {
            await stPicks(page, { name: 'Seraphina' });
            await until(async () => (await stState(page)).count >= 1 && !(await stState(page)).ref, 'Seraphina\'s chat');
            await page.waitForTimeout(500);
            assert.equal(await appUp(page), false, 'an ordinary chat is left alone');
            assert.equal((await stState(page)).name1, user);

            await stPicks(page, { avatar: 'dooms-world-engine-stage.png' });
            await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box', { timeout: 30000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
            assert.deepEqual(await names(page), ['Narrator', 'Mara']);
            assert.equal((await stState(page)).name1, 'Jack');
        });

        await t.test('✕ shows the chapter on SillyTavern\'s own screen, and a chat read again doesn\'t bring Cast Chat back', async () => {
            await page.click('.dwe-ch-head .dwe-close');
            assert.equal(await appUp(page), false);
            assert.equal(await page.locator('#chat .mes').count(), 1);
            await page.evaluate(() => SillyTavern.getContext().reloadCurrentChat());
            await page.waitForTimeout(800);
            assert.equal(await appUp(page), false);
        });

        await t.test('the page is loaded again after the chapter was picked on SillyTavern\'s side: it comes up in Cast Chat by itself', async () => {
            await settingsSaved(page);
            await page.reload();
            await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box', { timeout: 120000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
            assert.deepEqual(await names(page), ['Narrator', 'Mara']);
            await page.waitForFunction(() => !document.getElementById('preloader'), null, { timeout: 60000 });
            assert.equal(await page.evaluate(() => { const box = document.querySelector('.dwe-ch-scroll'); return box.scrollHeight - box.scrollTop - box.clientHeight <= 8; }), true);
        });

        await t.test('"Every chat in Cast Chat": Seraphina\'s chat comes up as it is', async () => {
            await pick(page, 'Settings');
            await page.waitForSelector('input[name=opensIn]');
            await page.click('label:has-text("Every chat in Cast Chat")');
            await page.waitForSelector('input[name=opensIn][value=all]:checked');
            await page.click(`${R}.dwe-head .dwe-close`);
            assert.equal(await appUp(page), false);

            await stPicks(page, { name: 'Seraphina' });
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box', { timeout: 30000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'Seraphina');
            assert.equal(await page.textContent('.dwe-ch-kind'), 'SillyTavern chat');
            const shown = await names(page);
            assert.ok(shown.length >= 1 && shown.every(n => n === 'Seraphina'), `her greeting under her own name: ${shown.join(', ')}`);
            const now = await stState(page);
            assert.equal(now.ref, null);
            assert.equal(now.name1, user, 'the user\'s own name, not a player character\'s');
        });

        await t.test('it is written in from Cast Chat, with nothing of ours sent to the model, and stays an ordinary chat on disk', async () => {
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

        await t.test('✕ shows the same chat on SillyTavern\'s own screen; the D button brings Cast Chat back', async () => {
            const count = (await stState(page)).count;
            await page.click('.dwe-ch-head .dwe-close');
            assert.equal(await appUp(page), false);
            assert.equal(await page.locator('#chat .mes').count(), count);
            await page.evaluate(() => SillyTavern.getContext().reloadCurrentChat());
            await page.waitForTimeout(800);
            assert.equal(await appUp(page), false, 'read again by SillyTavern: still its own screen');
            await pick(page, 'Show this chat in Cast Chat');
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
            assert.equal(await page.locator('.dwe-chapter .dwe-msg').count(), count);
        });

        await t.test('the page is loaded again: the last chat, an ordinary one this time, comes up in Cast Chat by itself', async () => {
            await settingsSaved(page);
            await page.reload();
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box', { timeout: 120000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'Seraphina');
            await page.waitForFunction(() => !document.getElementById('preloader'), null, { timeout: 60000 });
        });

        await t.test('a group chat comes up too, each member\'s text under their own name', async () => {
            await page.click('.dwe-ch-head .dwe-close');
            const made = await page.evaluate(async () => {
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
            await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box', { timeout: 30000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'The camp');
            assert.equal((await stState(page)).group, made);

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

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
