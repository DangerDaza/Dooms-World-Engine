/**
 * Scene Zero intros inside a real SillyTavern, with a stand-in model: an
 * intro is added to a campaign, a new story is started with it from the
 * campaign's own form, and it lands in Doom Scroll with the intro as the
 * narrator's first message, the player's name in it, in a chat on the
 * stage card that SillyTavern itself reads back; and the narrator is told
 * it on the first reply. Then the two ways an intro arrives without being
 * typed: "Write one for me", where SillyTavern's own way of asking a model
 * outside the chat is what carries the request (and would put the person's
 * name in place of `{{user}}` if the request let it), and "Copy from a
 * SillyTavern character", read from a card SillyTavern itself made, which
 * is left byte for byte as it was. Last, a story begun with every intro
 * at once: SillyTavern keeps them as swipes of the first message and goes
 * round them without asking the model, and the story keeps the one that
 * was showing when it was played on. Skipped unless a SillyTavern is at hand: set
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
const WRITTEN = 'The storm has the docks to itself, and {{user}} is early for once.\n\n<say name="Mara" mood="surprise">"You? On time?"</say>';
const CARD = {
    name: 'Vex',
    first: '*{{char}} does not get up.* "Close the door, {{user}}."',
    more: ['The broker\'s office is empty, and the safe is open.', '<USER> finds {{char}} on the roof, counting drones.'],
};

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

        await t.test('a new story: pick the intro, pick who plays, and it opens in Doom Scroll with the intro as the first message', async () => {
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

        await t.test('write one for me: SillyTavern asks the model outside the chat, no name is put in, and the scene lands in the box', async () => {
            const FORM = `${R}form[data-action=intro-save]`;
            await page.click(`${R}.dwe-crumb:has-text("Escrow")`);
            await page.waitForSelector(`${R}.dwe-intros`);
            await page.click(`${R}[data-action=intro-new]`);
            await page.fill(`${FORM} input[name=title]`, 'Dockside');
            await page.fill(`${FORM} textarea[name=text]`, 'A storm. {{user}} is early for once.');
            const row = await page.evaluate(() => {
                const says = getComputedStyle(document.querySelector('#dwe-root .dwe-intro-write-says'));
                const undo = getComputedStyle(document.querySelector('#dwe-root [data-action=intro-write-undo]'));
                return { shadow: says.textShadow, undo: undo.display };
            });
            assert.deepEqual(row, { shadow: 'none', undo: 'none' }, 'SillyTavern\'s styles stay off the row, and there is nothing to put back yet');

            // the chapter's chat is still SillyTavern's open chat, played as Jack: that is the name SillyTavern would put in
            const chat = await page.evaluate(() => { const c = SillyTavern.getContext(); return { length: c.chat.length, name1: c.name1 }; });
            assert.equal(chat.name1, 'Jack');
            model.state.replies.push(`Here is the opening scene:\n\n${WRITTEN.replaceAll('{{user}}', '{user}')}`);
            const before = model.state.requests.length;
            await page.click(`${FORM} [data-action=intro-write]`);
            await until(async () => (await page.inputValue(`${FORM} textarea[name=text]`)) === WRITTEN, 'the scene to land in the box, with the name left open as {{user}}');
            const sent = model.state.requests.slice(before).map(r => model.textOf(r)).filter(text => text.includes('You write the opening scene of a roleplay story'));
            assert.equal(sent.length, 1, 'asked once');
            assert.match(sent[0], /World: Night City/);
            assert.match(sent[0], /Campaign: Escrow/);
            assert.match(sent[0], /It is called: Dockside/);
            assert.match(sent[0], /A storm\. \{user\} is early for once\./, 'the notes, with the name still open');
            assert.match(sent[0], /write \{user\}, exactly so/);
            assert.ok(!/Jack|\{\{/.test(sent[0]), 'SillyTavern put no name into the request');
            assert.equal(await page.evaluate(() => SillyTavern.getContext().chat.length), chat.length, 'nothing was added to the chat');
            assert.equal(await page.isVisible(`${FORM} [data-action=intro-write-undo]`), true);
            await shot(page, 'written');

            await page.click(`${FORM} button[type=submit]`);
            await page.waitForSelector(`${R}.dwe-intro-row:has-text("Dockside")`);
            await until(async () => (await onDisk()).openings.length === 2, 'the written intro to be saved');
            assert.equal((await onDisk()).openings[1].text, WRITTEN);
        });

        await t.test('copy from a SillyTavern character: a real card\'s greetings become intros, and the card is only read', async () => {
            const FORM = `${R}form[data-action=intro-cards]`;
            // a card made the way SillyTavern makes one
            const avatar = await page.evaluate(async (card) => {
                const c = SillyTavern.getContext();
                const res = await fetch('/api/characters/create', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: card.name, file_name: 'Vex', description: 'A broker with one good eye.', first_mes: card.first, alternate_greetings: card.more, tags: [] }) });
                const name = await res.text();
                await c.getCharacters();
                return name;
            }, CARD);
            assert.equal(avatar, 'Vex.png');
            const user = path.join(st.dataRoot, 'default-user');
            const file = path.join(user, 'characters', avatar);
            const bytes = await readFile(file);
            const folders = (await readdir(path.join(user, 'chats'))).sort();

            await page.click(`${R}[data-action=intro-cards-open]`);
            await page.waitForSelector(`${FORM} select[name=card]`);
            const offered = await page.$$eval('#dwe-root form[data-action=intro-cards] option', els => els.map(e => e.value));
            assert.ok(offered.includes('Vex.png'));
            assert.ok(!offered.includes('dooms-world-engine-stage.png'), 'the stage card is ours, not a character');
            const looks = await page.evaluate(() => {
                const pick = document.querySelector('#dwe-root form[data-action=intro-cards] select').getBoundingClientRect();
                const sheet = document.querySelector('#dwe-root form[data-action=intro-cards]').getBoundingClientRect();
                return pick.width > 200 && pick.right <= sheet.right;
            });
            assert.equal(looks, true, 'the choice of a character keeps to the form');
            await page.selectOption(`${FORM} select[name=card]`, 'Vex.png');
            await page.click(`${FORM} button[value=show]`);
            await page.waitForSelector(`${FORM} input[name=greet]`);
            assert.deepEqual(await page.$$eval('#dwe-root form[data-action=intro-cards] .dwe-opening strong', els => els.map(e => e.textContent)), ['Vex: first message', 'Vex: greeting 2', 'Vex: greeting 3']);
            const tick = await page.evaluate(() => { const b = document.querySelector('#dwe-root form[data-action=intro-cards] input[name=greet]').getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; });
            assert.ok(tick[0] >= 16 && tick[0] <= 24 && tick[0] === tick[1], `a tick box of ours (${tick})`);
            await shot(page, 'card-intros');

            await page.click(`${FORM} button[value=copy]`);
            await page.waitForSelector(`${R}.dwe-intro-row:has-text("Vex: greeting 3")`);
            await until(async () => (await onDisk()).openings.length === 5, 'the card\'s intros to be saved');
            assert.deepEqual((await onDisk()).openings.slice(2).map(o => [o.title, o.text]), [
                ['Vex: first message', '*Vex does not get up.* "Close the door, {{user}}."'],
                ['Vex: greeting 2', 'The broker\'s office is empty, and the safe is open.'],
                ['Vex: greeting 3', '{{user}} finds Vex on the roof, counting drones.'],
            ]);
            assert.ok((await readFile(file)).equals(bytes), 'the card is byte for byte as it was');
            assert.deepEqual((await readdir(path.join(user, 'chats'))).sort(), folders, 'and no chat folder was made or removed by reading it');
            assert.equal(await page.evaluate(() => { const c = SillyTavern.getContext(); return (c.characters[c.characterId] || {}).avatar; }), 'dooms-world-engine-stage.png', 'SillyTavern is still on the chapter\'s chat');
        });

        await t.test('every intro at once: swipes of the first message that SillyTavern goes round without asking the model, and the story keeps the one showing', async () => {
            const RIGHT = '.dwe-ch-messages [data-action="chapter-swipe"][data-way="right"]';
            const LEFT = '.dwe-ch-messages [data-action="chapter-swipe"][data-way="left"]';
            const at = (n) => page.waitForFunction((v) => (document.querySelector('.dwe-versions') || {}).textContent === v, n, { timeout: 15000 });
            await page.click(`${R}>> text=+ New story`);
            await page.waitForSelector(`${NEW} input[name=name]:focus`);
            assert.equal(await page.isChecked(`${NEW} input[name=openingId][value=all]`), true, 'picked to begin with, as the campaign has five');
            assert.match(await page.textContent(`${NEW} .dwe-opening:has(input[value=all])`), /It opens on "The noodle bar"; swipe to the other 4\./);
            await page.evaluate(() => { const r = document.getElementById('dwe-root'); r.scrollTop = document.querySelector('form[data-action=story-start]').offsetTop - 120; });
            await shot(page, 'all-as-swipes');
            await page.click(`${NEW} button[value=start]`);
            await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
            await idle(page);

            // SillyTavern's own chat: one message with five versions, the first showing, the name in each
            const own = await page.evaluate(() => { const c = SillyTavern.getContext(); const m = c.chat[0]; return { n: c.chat.length, id: m.swipe_id, swipes: m.swipes, mes: m.mes, tainted: !!c.chatMetadata.tainted }; });
            assert.deepEqual([own.n, own.id, own.swipes.length, own.tainted], [1, 0, 5, false]);
            assert.equal(own.mes, INTRO.replaceAll('{{user}}', 'Jack'));
            assert.equal(own.swipes[1], WRITTEN.replaceAll('{{user}}', 'Jack'));
            assert.equal(own.swipes[4], 'Jack finds Vex on the roof, counting drones.');
            assert.equal(await page.textContent('.dwe-versions'), '1/5');

            // round the versions: right to the next, left from the first to the last, right from the last back to the first
            const asked = model.state.requests.length;
            await page.click(RIGHT); await at('2/5');
            assert.match(await page.textContent('.dwe-ch-messages'), /The storm has the docks to itself, and Jack is early for once\./);
            await page.click(LEFT); await at('1/5');
            await page.click(LEFT); await at('5/5');
            assert.match(await page.textContent('.dwe-ch-messages'), /Jack finds Vex on the roof/);
            await page.click(RIGHT); await at('1/5');
            assert.match(await page.textContent('.dwe-ch-messages'), /Lucky Tan's/);
            for (const n of ['2/5', '3/5', '4/5']) { await page.click(RIGHT); await at(n); }
            assert.match(await page.textContent('.dwe-ch-messages'), /The broker's office is empty, and the safe is open\./);
            assert.equal(model.state.requests.length, asked, 'the model was never asked');
            assert.equal(await page.evaluate(() => SillyTavern.getContext().chat.length), 1);
            assert.equal(await page.locator('.dwe-ch-failed:not(:empty)').count(), 0, 'and no failure is said');
            await shot(page, 'swiped-intro');

            // played on: the narrator is sent the one showing, and the story keeps it on SillyTavern's disk
            model.state.replies.push(REPLY);
            await page.fill('.dwe-ch-box', 'I check the safe.');
            await page.click('.dwe-ch-send');
            await until(() => model.state.requests.length > asked, 'the model to be asked');
            await idle(page);
            const sent = model.textOf(model.state.requests.at(-1));
            assert.match(sent, /The broker's office is empty, and the safe is open\./);
            assert.ok(!/Lucky Tan's|counting drones|The storm has the docks/.test(sent), 'none of the other versions is sent');
            await until(async () => ((await onDisk()).stories.at(-1).opening || {}).title === 'Vex: greeting 2', 'the story to keep the intro that was showing');
            const story = (await onDisk()).stories.at(-1);
            assert.equal(story.opening.text, CARD.more[0]);
            assert.equal(story.name, 'Vex: greeting 2', 'a story named after its intro takes the new one\'s name');
            const chatFile = path.join(st.dataRoot, 'default-user', 'chats', 'dooms-world-engine-stage', `${story.chapters[0].chat}.jsonl`);
            const lines = (await readFile(chatFile, 'utf8')).trim().split('\n').map(l => JSON.parse(l));
            assert.equal(lines[1].swipes.length, 5, 'the other versions stay in the chat, as SillyTavern keeps them');
            assert.equal(lines[1].mes, CARD.more[0]);
        });

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
