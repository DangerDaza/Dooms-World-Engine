/**
 * The chapter view inside a real SillyTavern, with a stand-in model.
 * Skipped unless a SillyTavern is at hand: set DWE_ST_DIR to an installed
 * copy (test/support/realSt.mjs says how to get one), or DWE_ST_URL and
 * DWE_ST_DATA for one that is already running.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const OPENING = 'The rain has not stopped in nine days. Mara waits under the awning of the noodle bar, arms folded.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>';
const REPLY = 'Mara pushes off the wall and looks you over, slowly.\n\n<say name="Mara" mood="amusement">"Nine days of rain and *you* pick tonight to grow a conscience?"</say> She flicks a credit chip between her fingers.\n\n<say name="Mara" mood="neutral">"The buyer is inside. Don\'t speak unless he asks you something."</say>\n\nA man in a grey coat looks up from his bowl.\n\n<say name="Guard" mood="anger">"That him?"</say>';

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const chatOf = (page) => page.evaluate(() => SillyTavern.getContext().chat.map(m => ({ name: m.name, user: !!m.is_user, mes: m.mes, at: m.swipe_id, versions: (m.swipes || []).length })));
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
const lines = (page, sel = '.dwe-ch-messages > .dwe-msg:last-child') => page.evaluate((s) => [...document.querySelectorAll(`${s} .dwe-say`)].map(e => [e.querySelector('.dwe-row-name')?.textContent || '', e.querySelector('.dwe-row-text').textContent, e.style.getPropertyValue('--dwe-char')]), sel);

/** Does something that makes SillyTavern ask the model, and waits until the reply is finished and drawn. */
async function answered(page, model, act) {
    const before = model.state.requests.length;
    await act();
    await until(() => model.state.requests.length > before, 'the model to be asked');
    await idle(page);
}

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

test('in a real SillyTavern', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 30, chunk: 5 });
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => { s.power_user.chat_truncation = 6; } });    // SillyTavern's own screen draws only the latest 6
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await startChapter(page);

        await t.test('a chapter opens in the chapter view, over SillyTavern\'s own chat', async () => {
            assert.deepEqual(await lines(page), [['Mara', '"You\'re late, Jack."', '#e0707c']]);
            const ctx = await page.evaluate(() => { const c = SillyTavern.getContext(); return { name1: c.name1, stage: c.characters.filter(x => x.avatar === 'dooms-world-engine-stage.png').length, chat: c.chat.length, ref: c.chatMetadata.dwe }; });
            assert.deepEqual([ctx.name1, ctx.stage, ctx.chat], ['Jack', 1, 1]);
            assert.match(ctx.ref.chapterId, /^ch_/);
            assert.equal(await page.isVisible('#sheld'), false, 'SillyTavern\'s screen is hidden');
            assert.equal(await page.evaluate(() => document.getElementById('sheld').inert), true);
        });

        await t.test('a reply is drawn while the model is still writing it', async () => {
            model.state.replies.push(REPLY);
            await page.fill('.dwe-ch-box', 'I shake the rain off my jacket. "Traffic. What did I miss?"');
            await page.click('.dwe-ch-send');
            await page.waitForFunction(() => document.querySelectorAll('.dwe-ch-messages > .dwe-msg[data-i="2"] .dwe-say').length >= 1, null, { timeout: 30000 });
            const mid = await page.evaluate(() => ({ generating: document.body.dataset.generating, text: SillyTavern.getContext().chat.at(-1).mes.length, stop: !document.querySelector('.dwe-ch-stop').hidden }));
            assert.equal(model.state.open, 1, 'the model had not finished');
            assert.deepEqual([mid.generating, mid.stop], ['true', true]);
            assert.ok(mid.text < REPLY.length);
            await idle(page);
            assert.deepEqual((await lines(page)).map(b => b.slice(0, 2)), [
                ['Mara', '"Nine days of rain and you pick tonight to grow a conscience?"'],
                ['Mara', '"The buyer is inside. Don\'t speak unless he asks you something."'],
                ['Guard', '"That him?"'],
            ]);
            const chat = await chatOf(page);
            assert.deepEqual(chat.map(m => [m.name, m.user]), [['Narrator', false], ['Jack', true], ['Narrator', false]]);
            assert.equal(chat[2].mes, REPLY);
            const asked = model.textOf(model.state.requests.at(-1));
            assert.match(asked, /You are the narrator of an ongoing roleplay/);
            assert.match(asked, /World: Night City/);
            assert.match(asked, /in a font tag that gives the speaker's colour, their name and their mood/);
            assert.match(asked, /I shake the rain off my jacket\. "Traffic\. What did I miss\?"/);
        });

        await t.test('regenerate, versions and continue', async () => {
            model.state.replies.push('<say name="Mara" mood="anger">"Don\'t."</say> She turns away.');
            await answered(page, model, () => page.click('[data-action=chapter-regenerate]'));
            let chat = await chatOf(page);
            assert.equal(chat.length, 3);
            assert.equal(chat[2].mes, '<say name="Mara" mood="anger">"Don\'t."</say> She turns away.');

            model.state.replies.push('A third take. <say name="Mara" mood="joy">"Finally."</say>');
            await answered(page, model, () => page.click('[data-action=chapter-swipe][data-way=right]'));
            chat = await chatOf(page);
            assert.deepEqual([chat[2].at, chat[2].versions, chat[2].mes], [1, 2, 'A third take. <say name="Mara" mood="joy">"Finally."</say>']);
            assert.equal(await page.textContent('.dwe-versions'), '2/2');
            await page.click('[data-action=chapter-swipe][data-way=left]');
            await page.waitForFunction(() => document.querySelector('.dwe-versions')?.textContent === '1/2');
            await idle(page);
            assert.deepEqual(await lines(page), [['Mara', '"Don\'t."', '#e0707c']]);

            model.state.replies.push(' <say name="Mara" mood="neutral">"Inside. Now."</say>');
            await answered(page, model, () => page.click('[data-action=chapter-continue]'));
            chat = await chatOf(page);
            assert.match(chat[2].mes, /^<say name="Mara" mood="anger">"Don't\."<\/say> She turns away\.\s+<say name="Mara" mood="neutral">"Inside\. Now\."<\/say>$/);
            assert.deepEqual((await lines(page)).map(b => b[1]), ['"Don\'t."', '"Inside. Now."']);
        });

        await t.test('edit and stop', async () => {
            await page.click('.dwe-msg-own[data-i="1"] [data-action=chapter-tools]');
            await page.click('.dwe-msg-own[data-i="1"] [data-action=chapter-edit]');
            await page.fill('.dwe-ch-editbox', 'I shrug. "Traffic."');
            await page.click('.dwe-ch-editform button[type=submit]');
            await page.waitForFunction(() => !document.querySelector('.dwe-ch-editbox') && SillyTavern.getContext().chat[1].mes === 'I shrug. "Traffic."');
            assert.equal(await page.textContent('.dwe-msg-own[data-i="1"] .dwe-par'), 'I shrug. "Traffic."');
            assert.equal(await page.evaluate(() => document.querySelector('#chat .mes[mesid="1"] .mes_text').innerText.trim()), 'I shrug. "Traffic."', 'SillyTavern\'s own screen has the change too');

            model.state.replies.push('This reply is long and will be cut short. '.repeat(30));
            await page.fill('.dwe-ch-box', 'I walk in.');
            await page.click('.dwe-ch-send');
            await page.waitForFunction(() => { const c = SillyTavern.getContext().chat; return c.length === 5 && c[4].mes.length > 40; }, null, { timeout: 30000 });
            await page.click('.dwe-ch-stop');
            await idle(page);
            const chat = await chatOf(page);
            assert.equal(chat.length, 5);
            assert.ok(chat[4].mes.length > 40 && chat[4].mes.length < 1200, `stopped after ${chat[4].mes.length} characters`);
        });

        await t.test('delete asks first, then goes through SillyTavern\'s own delete', async () => {
            // a longer chat first, for the tests after this one
            for (const text of ['One.', 'Two.', 'Three.']) {
                model.state.replies.push(text);
                await answered(page, model, async () => { await page.fill('.dwe-ch-box', `I count ${text}`); await page.click('.dwe-ch-send'); });
            }
            assert.equal((await chatOf(page)).length, 11);
            await page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-tools]');
            await page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-delete-ask]');
            assert.match(await page.textContent('.dwe-ch-messages > .dwe-msg:last-child .dwe-msg-foot'), /Delete this message\?/);
            await page.click('[data-action=chapter-delete-yes]');
            await page.waitForFunction(() => SillyTavern.getContext().chat.length === 10 && document.querySelectorAll('.dwe-ch-messages > .dwe-msg').length === 10);
            assert.equal((await chatOf(page)).at(-1).mes, 'I count Three.');
        });

        await t.test('speakers by colour, from the options', async () => {
            await page.click('.dwe-ch-menu');
            await page.check('input[name=marking][value=colours]');
            await page.waitForFunction(() => SillyTavern.getContext().extensionSettings.doomsWorldEngine.marking === 'colours');
            await page.click('.dwe-ch-menu');
            model.state.replies.push('Mara nods. <font color=#e0707c>"Good."</font> The man in grey grunts. <font color=#22aa66>"Sit."</font>');
            await answered(page, model, async () => { await page.fill('.dwe-ch-box', 'I sit.'); await page.click('.dwe-ch-send'); });
            const asked = model.textOf(model.state.requests.at(-1));
            assert.match(asked, /Mark who is speaking with colour/);
            assert.match(asked, /- Jack: #7fb4ff\n- Mara: #e0707c/);
            assert.ok(!/inside a say tag/.test(asked));
            assert.deepEqual(await lines(page), [['Mara', '"Good."', '#e0707c'], ['Unknown', '"Sit."', '#22aa66']]);
        });

        let saved = null;
        await t.test('SillyTavern\'s own screen, asked for from the D button, shows the same chat without the speaker marks; its button comes back', async () => {
            assert.equal(await page.locator('.dwe-chapter .dwe-close').count(), 0, 'Doom Scroll has no ✕ of its own');
            await page.click('#dwe-d .dwe-d-button');
            await page.click('#dwe-d .dwe-d-item[data-do="own"]');
            await page.waitForSelector('#dwe-root', { state: 'detached' });
            assert.equal(await page.isVisible('#sheld'), true);
            const shown = await page.evaluate(() => [...document.querySelectorAll('#chat .mes .mes_text')].map(e => e.innerText).join('\n'));
            assert.match(shown, /"Good\."/);
            assert.match(shown, /"Inside\. Now\."/);
            assert.ok(!/<\/?say|<\/?font|name="Mara"/.test(shown), `SillyTavern shows: ${shown}`);
            await page.click('#dwe-back');
            await page.waitForSelector('.dwe-chapter');
            assert.equal((await lines(page)).length, 2);
            saved = await chatOf(page);
            await page.waitForTimeout(1500);    // SillyTavern saves its settings a moment after they change
        });

        await t.test('after the page is loaded again, the chapter comes back by itself, and is entered from its story, with everything as it was', async () => {
            await page.reload();
            await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box', { timeout: 120000 });    // the last chat used, without SillyTavern's "Auto-load Last Chat"
            await page.waitForFunction(() => !document.getElementById('preloader'), null, { timeout: 60000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
            assert.deepEqual(await chatOf(page), saved, 'SillyTavern saved every change');
            await page.click('.dwe-ch-back');
            await page.waitForSelector(`${R}.dwe-toc-here`);
            await page.click(`${R}.dwe-item-open:has-text("The deal")`);
            await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
            assert.deepEqual(await chatOf(page), saved);
            assert.equal(await page.isChecked('input[name=marking][value=colours]'), true, 'the choice of marking was kept');
            assert.deepEqual(await lines(page), [['Mara', '"Good."', '#e0707c'], ['Unknown', '"Sit."', '#22aa66']]);
            assert.equal(await page.evaluate(() => SillyTavern.getContext().name1), 'Jack');
        });

        await t.test('deleting an older message that SillyTavern\'s own screen doesn\'t hold', async () => {
            assert.equal(await page.evaluate(() => !!document.querySelector('#chat .mes[mesid="1"]')), false, 'SillyTavern drew only the latest messages');
            await page.click('.dwe-msg-own[data-i="1"] [data-action=chapter-tools]');
            await page.click('.dwe-msg-own[data-i="1"] [data-action=chapter-delete-ask]');
            await page.click('[data-action=chapter-delete-yes]');
            await page.waitForFunction((n) => SillyTavern.getContext().chat.length === n - 1 && document.querySelectorAll('.dwe-ch-messages > .dwe-msg').length === n - 1, saved.length, { timeout: 30000 });
            await idle(page);
            const chat = await chatOf(page);
            assert.deepEqual(chat.map(m => m.mes), saved.filter((m, i) => i !== 1).map(m => m.mes));
            assert.equal(await page.isVisible('.dwe-chapter'), true, 'the view stayed up while SillyTavern read the chat again');
            assert.equal(await page.evaluate(() => SillyTavern.getContext().name1), 'Jack');
            assert.equal(await page.textContent('.dwe-ch-messages > .dwe-msg[data-i="1"] .dwe-say .dwe-row-text'), '"Don\'t."');
        });

        const stNow = () => page.evaluate(() => { const c = SillyTavern.getContext(); return { name1: c.name1, character: c.characterId ?? null, chat: c.chat.filter(m => !m.is_system).map(m => m.mes), ref: (c.chatMetadata.dwe || {}).chapterId || null }; });
        const rowsOf = () => page.evaluate(() => [...document.querySelectorAll('#dwe-root .dwe-toc-row')].map(r => [r.classList.contains('dwe-toc-here') ? 'open' : 'finished', r.querySelector('.dwe-item-name').textContent, [...r.querySelectorAll('.dwe-item-tools button')].map(b => b.textContent).join(' ')]));
        let told = null;

        await t.test('finishing a chapter closes its chat in SillyTavern, and it then opens only to read', async () => {
            told = await chatOf(page);
            const spoken = await lines(page);
            const asked = model.state.requests.length;
            await page.click('.dwe-ch-back');
            await page.waitForSelector(`${R}.dwe-toc-here`);
            assert.match(await page.textContent(`${R}.dwe-toc-here`), /The deal[\s\S]*Last played today · as Jack[\s\S]*Continue/);
            await page.click(`${R}.dwe-toc-here >> text=Finish`);
            await page.fill('form[data-action=toc-finish-save] input[name=summary]', 'Jack meets the buyer.');
            await page.click(`${R}>> text=Finish without a note`);
            await page.waitForSelector(`${R}.dwe-toc-done`);
            assert.deepEqual(await rowsOf(), [['finished', 'The deal', 'Edit Reopen']]);
            assert.match(await page.textContent(`${R}.dwe-toc-done`), /Finished[\s\S]*Jack meets the buyer\./);
            // SillyTavern is on its welcome page: no character, no chapter, and none of the chapter's messages (it may put a greeting of its own there)
            const closed = (now) => [now.character, now.ref, told.some(m => now.chat.includes(m.mes))];
            let now = await stNow();
            assert.deepEqual(closed(now), [null, null, false], 'SillyTavern has no chat open');
            assert.notEqual(now.name1, 'Jack', 'and the person has their own name back');

            await page.click(`${R}.dwe-toc-done .dwe-toc-main`);
            await page.waitForSelector('.dwe-chapter.dwe-ch-reading', { timeout: 30000 });
            assert.match(await page.textContent('.dwe-ch-title'), /The deal\s*Finished/);
            assert.equal(await page.locator('.dwe-ch-messages > .dwe-msg').count(), told.length, 'every message of the chapter, from its file');
            assert.equal(await page.textContent('.dwe-ch-messages > .dwe-msg[data-i="0"] .dwe-say .dwe-row-text'), '"You\'re late, Jack."');
            assert.deepEqual(await lines(page), spoken, 'drawn as it was when it was played');
            assert.equal(await page.locator('.dwe-ch-box').count(), 0, 'no message box');
            assert.equal(await page.locator('.dwe-msg-foot button:visible').count(), 0, 'nothing to change a message with');
            assert.match(await page.textContent('.dwe-ch-closed'), /This chapter is finished/);
            now = await stNow();
            assert.deepEqual(closed(now), [null, null, false], 'reading it opened nothing in SillyTavern');
            assert.equal(model.state.requests.length, asked, 'and asked the model nothing');
            await page.click('.dwe-ch-closed >> text=Back to the chapters');
            await page.waitForSelector(`${R}.dwe-toc-done`);
        });

        await t.test('reopened, the chapter is played on from where it ended', async () => {
            await page.click(`${R}.dwe-toc-done >> text=Reopen`);
            await page.waitForSelector(`${R}.dwe-toc-here`);
            await page.click(`${R}.dwe-toc-here .dwe-toc-main`);
            await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
            assert.deepEqual(await chatOf(page), told);
            assert.equal((await stNow()).name1, 'Jack');
            model.state.replies.push('Mara looks up. <font color=#e0707c>"Again?"</font>');
            await answered(page, model, async () => { await page.fill('.dwe-ch-box', 'I come back in.'); await page.click('.dwe-ch-send'); });
            assert.deepEqual((await chatOf(page)).slice(told.length).map(m => m.mes), ['I come back in.', 'Mara looks up. <font color=#e0707c>"Again?"</font>']);
            assert.match(model.textOf(model.state.requests.at(-1)), /World: Night City/, 'with the chapter\'s prompts again');
        });

        await t.test('starting another chapter finishes the open one', async () => {
            await page.click('.dwe-ch-back');
            await page.click(`${R}>> text=+ Start chapter`);
            await page.waitForSelector('form[data-action=chapter-start]');
            assert.match(await page.textContent(`${R}.dwe-toc-note`), /This finishes "The deal", the chapter open now\./);
            await page.fill('input[name=title]', 'Owed');
            await page.fill('textarea[name=opening]', 'Morning, and the rain again.');
            await page.click(`${R}form[data-action=chapter-start] >> text=Start chapter`);
            await page.waitForFunction(() => document.querySelector('.dwe-chapter .dwe-ch-title')?.textContent === 'Owed', null, { timeout: 30000 });
            assert.deepEqual((await stNow()).chat, ['Morning, and the rain again.']);
            await page.click('.dwe-ch-back');
            await page.waitForSelector(`${R}.dwe-toc-here`);
            assert.deepEqual(await rowsOf(), [['finished', 'The deal', 'Edit'], ['open', 'Owed', 'Edit Finish']]);

            // the finished one is read while the new one stays SillyTavern's chat
            await page.click(`${R}.dwe-toc-done .dwe-toc-main`);
            await page.waitForSelector('.dwe-chapter.dwe-ch-reading', { timeout: 30000 });
            assert.equal(await page.locator('.dwe-ch-messages > .dwe-msg').count(), told.length + 2);
            assert.equal(await page.textContent('.dwe-ch-messages > .dwe-msg:last-child .dwe-say .dwe-row-text'), '"Again?"');
            const now = await stNow();
            assert.deepEqual([now.name1, now.chat], ['Jack', ['Morning, and the rain again.']]);
            await page.click('.dwe-ch-back');
            await page.waitForSelector(`${R}.dwe-toc-here`);
            await page.click(`${R}.dwe-toc-here .dwe-toc-main`);
            await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
            assert.equal(await page.textContent('.dwe-ch-title'), 'Owed');
        });

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await model.close();
        await st.stop();
    }
});
