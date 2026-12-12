/**
 * Scene Zero intros inside a real SillyTavern, with a stand-in model: an
 * intro is added to a campaign, a new story is started with it from the
 * campaign's own form, and it lands in Cast Chat with the intro as the
 * narrator's first message, the player's name in it, in a chat on the
 * stage card that SillyTavern itself reads back; and the narrator is told
 * it on the first reply. Skipped unless a SillyTavern is at hand: set
 * DWE_ST_DIR to an installed copy (test/support/realSt.mjs says how to get
 * one). DWE_SHOT_SCALE=2 saves sharper pictures (test/out-intros-….png).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted, ROOT } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;

const R = '#dwe-root ';
const NEW = `${R}form[data-action=story-start]`;
const INTRO = '{{user}} wakes on a bench in the back of Lucky Tan\'s, with a stranger\'s case under one arm.\n\n<say name="Mara" mood="annoyance">"You\'re late, {{user}}."</say>';
const REPLY = 'Mara does not look up from the case.\n\n<say name="Mara" mood="neutral">"Sit down. We have a problem."</say>';

const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-intros-${name}.png`) });
const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });

test('Scene Zero intros in a real SillyTavern', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 15, chunk: 6 });
    const st = await startSillyTavern({ modelUrl: model.url });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SCALE });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    /** The first campaign as the world's file on SillyTavern's disk has it. */
    const onDisk = async () => {
        const dir = path.join(st.dataRoot, 'default-user', 'user', 'files');
        const name = (await readdir(dir)).find(n => n.startsWith('dwe-world-'));
        return JSON.parse(await readFile(path.join(dir, name), 'utf8')).campaigns[0];
    };
    try {
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        // a player character, a world and a campaign, through the app's own screens
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await page.click(`${R}>> text=+ New player character`);
        await page.fill(`${R}.dwe-input`, 'Jack');
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${R}form.dwe-sheet`);
        await page.click(`${R}.dwe-crumb:has-text("Characters")`);
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        for (const [button, name] of [['+ New world', 'Night City'], ['+ New campaign', 'Escrow']]) {
            await page.click(`${R}>> text=${button}`);
            await page.fill(`${R}.dwe-input`, name);
            await page.keyboard.press('Enter');
            await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        }
        await page.waitForSelector(`${R}.dwe-intros`);

        await t.test('a campaign\'s intros: one is added, and SillyTavern\'s own styles stay out of the list and the form', async () => {
            await page.click(`${R}[data-action=intro-new]`);
            await page.fill(`${R}form[data-action=intro-save] input[name=title]`, 'The noodle bar');
            await page.fill(`${R}form[data-action=intro-save] textarea[name=text]`, INTRO);
            const form = await page.evaluate(() => {
                const head = getComputedStyle(document.querySelector('#dwe-root .dwe-intro-head'));
                const box = document.querySelector('#dwe-root form[data-action=intro-save] textarea').getBoundingClientRect();
                const sheet = document.querySelector('#dwe-root form[data-action=intro-save]').getBoundingClientRect();
                return { shadow: head.textShadow, margin: `${head.marginTop} ${head.marginBottom}`, wide: box.width > sheet.width * 0.8 };
            });
            assert.deepEqual(form, { shadow: 'none', margin: '0px 0px', wide: true });
            await page.click(`${R}form[data-action=intro-save] button[type=submit]`);
            await page.waitForSelector(`${R}.dwe-intro-row:has-text("The noodle bar")`);
            const row = await page.evaluate(() => {
                const name = getComputedStyle(document.querySelector('#dwe-root .dwe-intro-row .dwe-item-name'));
                const row = document.querySelector('#dwe-root .dwe-intro-row');
                return { shadow: name.textShadow, pad: getComputedStyle(row).paddingLeft, tools: row.querySelectorAll('.dwe-item-tools .dwe-btn').length };
            });
            assert.deepEqual(row, { shadow: 'none', pad: '14px', tools: 3 });
            await until(async () => (await onDisk()).openings.length === 1, 'the intro to be saved with the world');
            assert.equal((await onDisk()).openings[0].text, INTRO);
        });

        await t.test('a new story: pick the intro, pick who plays, and it opens in Cast Chat with the intro as the first message', async () => {
            await page.click(`${R}>> text=+ New story`);
            await page.waitForSelector(`${NEW} input[name=name]:focus`);
            await page.fill(`${NEW} input[name=name]`, 'The long way back');
            const intro = (await onDisk()).openings[0];
            // the radio buttons are ours, not SillyTavern's, and the box to write in waits for its choice
            const looks = await page.evaluate(() => {
                const radio = document.querySelector('#dwe-root form[data-action=story-start] input[type=radio]').getBoundingClientRect();
                return { radio: [Math.round(radio.width), Math.round(radio.height)], box: getComputedStyle(document.querySelector('#dwe-root form[data-action=story-start] .dwe-intro-own')).display };
            });
            assert.ok(looks.radio[0] >= 16 && looks.radio[0] <= 24 && looks.radio[0] === looks.radio[1], `a round choice (${looks.radio})`);
            assert.equal(looks.box, 'none');
            await page.check(`${NEW} input[name=openingId][value="${intro.id}"]`);
            assert.equal(await page.isChecked(`${NEW} input[name=players]`), true, 'the one player character is ticked already');
            await page.evaluate(() => { const r = document.getElementById('dwe-root'); r.scrollTop = document.querySelector('form[data-action=story-start]').offsetTop - 120; });
            await shot(page, 'new-story');

            await page.click(`${NEW} button[value=start]`);
            await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
            await idle(page);
            const said = await page.textContent('.dwe-ch-messages');
            assert.match(said, /Jack wakes on a bench in the back of Lucky Tan's/);
            assert.match(said, /You're late, Jack\./);
            assert.ok(!said.includes('{{user}}'));
            assert.equal(await page.locator('.dwe-ch-messages > .dwe-msg').count(), 1, 'the intro and nothing else');

            // SillyTavern's own chat is that one message, from the narrator, on the stage card: no greeting of a card's was added
            const own = await page.evaluate(() => { const c = SillyTavern.getContext(); return { chat: c.chat.map(m => ({ name: m.name, user: !!m.is_user, mes: m.mes })), name1: c.name1, card: (c.characters[c.characterId] || {}).avatar, ref: c.chatMetadata.dwe }; });
            assert.equal(own.chat.length, 1);
            assert.deepEqual({ name: own.chat[0].name, user: own.chat[0].user }, { name: 'Narrator', user: false });
            assert.equal(own.chat[0].mes, INTRO.replaceAll('{{user}}', 'Jack'));
            assert.equal(own.name1, 'Jack', 'played as Jack');
            assert.equal(own.card, 'dooms-world-engine-stage.png');

            // on SillyTavern's disk: the story with its own copy of the intro as written, and its first chapter open
            await until(async () => (await onDisk()).stories.length === 1, 'the story to be saved');
            const campaign = await onDisk();
            const story = campaign.stories[0];
            assert.equal(story.name, 'The long way back');
            assert.deepEqual(story.opening, { title: 'The noodle bar', text: INTRO, from: intro.id });
            assert.equal(story.chapters.length, 1);
            assert.equal(story.chapters[0].status, 'open');
            assert.deepEqual(own.ref, { worldId: own.ref.worldId, campaignId: campaign.id, storyId: story.id, chapterId: story.chapters[0].id });
            const chatFile = path.join(st.dataRoot, 'default-user', 'chats', 'dooms-world-engine-stage', `${story.chapters[0].chat}.jsonl`);
            const lines = (await readFile(chatFile, 'utf8')).trim().split('\n').map(l => JSON.parse(l));
            assert.equal(lines[0].user_name, 'Jack');
            assert.equal(lines[1].mes, INTRO.replaceAll('{{user}}', 'Jack'));
            await shot(page, 'cast-chat');
        });

        await t.test('the narrator is told the intro on the first reply', async () => {
            model.state.replies.push(REPLY);
            const before = model.state.requests.length;
            await page.fill('.dwe-ch-box', 'I sit up and push the case away. "Whose is this?"');
            await page.click('.dwe-ch-send');
            await until(() => model.state.requests.length > before, 'the model to be asked');
            await idle(page);
            const asked = model.textOf(model.state.requests.at(-1));
            assert.match(asked, /Jack wakes on a bench in the back of Lucky Tan's/);
            assert.ok(!asked.includes('{{user}}'));
            assert.match(await page.textContent('.dwe-ch-messages'), /Sit down\. We have a problem\./);
        });

        await t.test('the story\'s screen says how it began', async () => {
            await page.click('.dwe-ch-back');
            await page.waitForSelector(`${R}.dwe-intro-own-story`);
            assert.match(await page.textContent(`${R}.dwe-intro-own-story`), /The noodle bar.*How this story began\./s);
            const quote = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('#dwe-root .dwe-intro-own-story .dwe-about-text')); return { shadow: s.textShadow, space: s.whiteSpace }; });
            assert.deepEqual(quote, { shadow: 'none', space: 'pre-wrap' });
            await shot(page, 'story');
        });

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
