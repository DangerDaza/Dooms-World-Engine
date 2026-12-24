/**
 * Making an ordinary chat a chapter inside a real SillyTavern, with a
 * stand-in model: SillyTavern's own Seraphina chat, a reply from the model,
 * then the D button's "Make this chat a chapter". Checks the chapter's file
 * on disk, that the chat it came from is byte for byte as it was, and that
 * the chapter plays on in Doom Scroll. Skipped unless a SillyTavern is at
 * hand: set DWE_ST_DIR (test/support/realSt.mjs says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const R = '#dwe-root ';
const D = '#dwe-d .dwe-d-button';

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 100)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true', null, { timeout: 60000 });

/** A player character, and a world, campaign and story, through the app's own screens; then back to SillyTavern. */
async function makePlaces(page) {
    await page.evaluate(() => document.getElementById('dwe-menu-open').click());
    await page.waitForSelector('#dwe-root');
    await page.click(`${R}.dwe-tab:has-text("Characters")`);
    await page.click(`${R}>> text=+ New player character`);
    await page.fill(`${R}.dwe-input`, 'Jack');
    await page.keyboard.press('Enter');
    await page.waitForSelector(`${R}form.dwe-sheet`);
    await page.click(`${R}.dwe-tab:has-text("Worlds")`).catch(async () => { await page.click(`${R}.dwe-crumb:has-text("Characters")`); await page.click(`${R}.dwe-tab:has-text("Worlds")`); });
    for (const [button, name] of [['+ New world', 'The Eld'], ['+ New campaign', 'Bloodwine'], ['+ New story', 'Scene zero']]) {
        await page.click(`${R}>> text=${button}`);
        await page.fill(`${R}.dwe-input`, name);
        if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');    // a new story's form can start it as well: this makes it and stays on the campaign
        await page.click(`${R}.dwe-item-open:has-text("${name}")`);
    }
    await page.click(`${R}[data-action=close]`);
}

test('an ordinary chat made a chapter, in a real SillyTavern', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 10, chunk: 8 });
    const st = await startSillyTavern({ modelUrl: model.url });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await makePlaces(page);

        // SillyTavern's own Seraphina, her chat, and one exchange with the model
        await page.evaluate(async () => {
            const c = SillyTavern.getContext();
            const i = c.characters.findIndex(x => x.name === 'Seraphina');
            if (i < 0) throw new Error('no Seraphina in this SillyTavern');
            await c.selectCharacterById(i);
        });
        await until(() => page.evaluate(() => SillyTavern.getContext().chat.length >= 1), 'Seraphina\'s greeting');
        // her chat comes up in Doom Scroll; this exchange is written on SillyTavern's own screen, asked for from the D button
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box', { timeout: 30000 });
        await page.click(D);
        await page.click('#dwe-d [data-do=own]');
        await page.waitForFunction(() => !document.body.classList.contains('dwe-open'));
        await page.fill('#send_textarea', 'I wake up in the forest.');
        await page.click('#send_but');
        await until(() => page.evaluate(() => SillyTavern.getContext().chat.length >= 3), 'the model\'s reply');
        await idle(page);
        await page.waitForTimeout(1500);    // SillyTavern saves the chat after a reply
        const before = await page.evaluate(() => { const c = SillyTavern.getContext(); return { id: c.getCurrentChatId(), folder: c.characters[c.characterId].avatar.replace(/\.png$/, ''), chat: JSON.parse(JSON.stringify(c.chat)) }; });
        const seraphinaDir = path.join(st.dataRoot, 'default-user', 'chats', before.folder);
        const original = await readFile(path.join(seraphinaDir, `${before.id}.jsonl`), 'utf8');

        // Cancel first: back to SillyTavern's own screen on the same chat, and the app opens next where it was left (the chat, in Doom Scroll), not on the form
        await page.click(D);
        await page.click('#dwe-d [data-do=adopt]');
        await page.waitForSelector('form[data-action=adopt-save]');
        await page.click(`${R}[data-action=adopt-cancel]`);
        await page.waitForFunction(() => !document.body.classList.contains('dwe-open'));
        assert.equal(await page.evaluate(() => SillyTavern.getContext().getCurrentChatId()), before.id);
        await page.click(D);
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].map(b => b.textContent)), ['Open Dooms World Engine', 'Worlds', 'Show this chat in Doom Scroll', 'Make this chat a chapter', 'Workshop', 'Settings']);
        await page.click('#dwe-d [data-do=open]');
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
        assert.equal(await page.locator('.dwe-chapter .dwe-msg').count(), 3);
        assert.equal(await page.locator('form[data-action=adopt-save]').count(), 0);

        // from that deep, the D button's "Worlds" is the top
        await page.click(D);
        await page.click('#dwe-d [data-do=worlds]');
        await page.waitForSelector(`${R}.dwe-tab-here:has-text("Worlds")`);
        await page.waitForSelector(`${R}.dwe-slide-here:has-text("The Eld")`);
        await page.click(`${R}[data-action=close]`);    // ✕ leads back to the chat
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');

        await page.click(D);
        await page.click('#dwe-d [data-do=adopt]');
        await page.waitForSelector('form[data-action=adopt-save]');
        assert.match(await page.textContent(`${R}.dwe-head`), /with Seraphina, 3 messages/);
        assert.match(await page.inputValue('select[name=place]'), /^w_[a-z0-9]+\|c_[a-z0-9]+\|s_[a-z0-9]+$/);
        await page.fill('input[name=title]', 'Chapter 1');
        await page.click(`${R}>> text=Make it a chapter`);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
        assert.equal(await page.locator('.dwe-chapter .dwe-msg').count(), 3);

        // the chapter's own file on the stage card: its header, then the same messages
        const ctx = await page.evaluate(() => { const c = SillyTavern.getContext(); return { id: c.getCurrentChatId(), ref: c.chatMetadata.dwe, name1: c.name1, chat: JSON.parse(JSON.stringify(c.chat)) }; });
        assert.ok(ctx.ref && /^ch_/.test(ctx.ref.chapterId), 'SillyTavern has the chapter open');
        assert.equal(ctx.name1, 'Jack');
        assert.deepEqual(ctx.chat.map(m => m.mes), before.chat.map(m => m.mes));
        const stageDir = path.join(st.dataRoot, 'default-user', 'chats', 'dooms-world-engine-stage');
        assert.ok((await readdir(stageDir)).includes(`${ctx.id}.jsonl`));    // beside it may be the empty chat SillyTavern makes when a card is first opened
        const file = (await readFile(path.join(stageDir, `${ctx.id}.jsonl`), 'utf8')).trim().split('\n').map(l => JSON.parse(l));
        assert.deepEqual(file[0].chat_metadata.dwe, ctx.ref);
        assert.deepEqual(file.slice(1).map(m => [m.name, m.is_user, m.mes]), before.chat.map(m => [m.name, m.is_user, m.mes]));

        // it plays on, and the chat it came from is as it was
        await page.fill('.dwe-ch-box', 'I put the fire out.');
        await page.click('.dwe-ch-send');
        await until(() => page.evaluate(() => SillyTavern.getContext().chat.length >= 5), 'a reply in the chapter');
        await idle(page);
        await page.waitForTimeout(1500);
        assert.equal(await readFile(path.join(seraphinaDir, `${before.id}.jsonl`), 'utf8'), original, 'Seraphina\'s chat file is untouched');

        // from inside the chapter, "Worlds" is the top; the chapter is still SillyTavern's open chat and one press away
        await page.click(D);
        await page.click('#dwe-d [data-do=worlds]');
        await page.waitForSelector(`${R}.dwe-tab-here:has-text("Worlds")`);
        assert.equal(await page.locator('.dwe-chapter').count(), 0);
        assert.equal(await page.evaluate(() => SillyTavern.getContext().getCurrentChatId()), ctx.id);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
