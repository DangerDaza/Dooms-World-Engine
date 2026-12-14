/**
 * "Write one for me" and "Copy from a SillyTavern character" in a real
 * browser, over the stand-in SillyTavern (test/support/standIn.mjs): the
 * model is asked outside the chat and its answer lands in the box without
 * the form being redrawn, and a card's greetings are read and copied into
 * a campaign's intros. Skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const ids = { world: 'w_test000001', campaign: 'c_test000001', jack: 'char_jack0001', mara: 'char_mara0001' };

/** A browser on the stand-in, on a campaign with no stories and no intros, one player character and one other. */
async function open({ phone = false } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    await page.evaluate(({ ids }) => {
        const now = 1;
        files[`dwe-world-${ids.world}.json`] = JSON.stringify({
            v: 1, id: ids.world, name: 'Night City', about: 'Rain, neon and debt.', createdAt: now, updatedAt: now,
            campaigns: [{ id: ids.campaign, name: 'Escrow', about: 'A deal gone sideways.', createdAt: now, stories: [] }],
        });
        files['dwe-characters.json'] = JSON.stringify({
            version: 1,
            characters: [
                { id: ids.jack, name: 'Jack', kind: 'player', description: 'A courier who owes everyone.', color: '#7fb4ff', created: now, updated: now },
                { id: ids.mara, name: 'Mara', kind: 'npc', description: 'A fixer with a long memory.', color: '#e0707c', created: now, updated: now },
            ],
        });
        settings.doomsWorldEngine = { worlds: [{ id: ids.world, name: 'Night City', campaigns: 1, updated: now }] };
    }, { ids });
    await page.click('#dwe-menu-open');
    await page.click('.dwe-item-open:has-text("Night City")');
    await page.click('.dwe-item-open:has-text("Escrow")');
    await page.waitForSelector('.dwe-intros');
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, close };
}

const world = (page) => page.evaluate((file) => JSON.parse(files[file]), `dwe-world-${ids.world}.json`);
const count = (page, sel) => page.locator(sel).count();
const INTRO = 'form[data-action=intro-save]';
const NEW = 'form[data-action=story-start]';
const WRITE = '[data-action=intro-write]';
const UNDO = '[data-action=intro-write-undo]';
const SCENE = '{{user}} steps out on forty, and the lift does not wait.\n\n<say name="Mara" mood="annoyance">"You took the stairs last time, {{user}}."</say>';
/** The scene as a model writes it: the name left open the way it was asked to, with one pair of braces. */
const AS_WRITTEN = SCENE.replaceAll('{{user}}', '{user}');

test('write one for me: the model\'s scene lands in the box, and nothing else in the form moves', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.click('[data-action=intro-new]');
        await page.waitForSelector(`${INTRO} input[name=title]:focus`);
        await page.fill(`${INTRO} input[name=title]`, 'Fortieth');
        await page.fill(`${INTRO} textarea[name=text]`, 'Mara waits by the lift.');
        assert.equal(await page.isVisible(`${INTRO} ${UNDO}`), false, 'nothing to put back yet');
        assert.match(await page.textContent(`${INTRO} .dwe-intro-write-says`), /Anything already in the box is taken as notes/);

        // the model takes a moment: the button says so, and the form can still be typed in
        await page.evaluate((scene) => { pace.ms = 400; answers.push(`Here is the opening scene:\n\n${scene}`); }, AS_WRITTEN);
        await page.click(`${INTRO} ${WRITE}`);
        await page.waitForSelector(`${INTRO} ${WRITE}:disabled`);
        assert.equal(await page.textContent(`${INTRO} ${WRITE}`), 'Writing…');
        assert.match(await page.textContent(`${INTRO} .dwe-intro-write-says`), /This can take a minute/);
        const titleBox = await page.evaluateHandle((sel) => document.querySelector(sel), `${INTRO} input[name=title]`);
        await page.fill(`${INTRO} input[name=title]`, 'Fortieth floor');
        await page.waitForSelector(`${INTRO} ${WRITE}:not(:disabled)`);
        assert.equal(await page.inputValue(`${INTRO} textarea[name=text]`), SCENE, 'the scene alone, without the model\'s own first line, and the name left open as {{user}}');
        assert.equal(await page.inputValue(`${INTRO} input[name=title]`), 'Fortieth floor', 'what was typed meanwhile is still there');
        assert.equal(await page.evaluate((el) => el.isConnected, titleBox), true, 'the form was not redrawn');
        assert.equal(await page.textContent(`${INTRO} ${WRITE}`), 'Write one for me');
        assert.match(await page.textContent(`${INTRO} .dwe-intro-write-says`), /^Written\./);

        // what the model was asked: outside the chat, with the campaign, the notes, and the one named in them
        const asked = await page.evaluate(() => structuredClone(window.asked));
        assert.equal(asked.length, 1);
        assert.match(asked[0].prompt, /World: Night City\nRain, neon and debt\./);
        assert.match(asked[0].prompt, /Campaign: Escrow\nA deal gone sideways\./);
        assert.match(asked[0].prompt, /People the notes name:\n- Mara: A fixer with a long memory\./);
        assert.match(asked[0].prompt, /It is called: Fortieth\n/);
        assert.match(asked[0].prompt, /Mara waits by the lift\./);
        // the stand-in puts the person's name in place of {{user}}, as SillyTavern does: the request must give it nowhere to
        assert.match(asked[0].systemPrompt, /write \{user\}, exactly so/);
        assert.ok(!/Dazia|\{\{/.test(asked[0].systemPrompt + asked[0].prompt), 'no name of the person\'s went to the model');
        assert.match(asked[0].systemPrompt, /<font color=#5f9ea0 name="Mara" mood="amusement">/, 'marked the way replies are');
        assert.equal(await page.evaluate(() => stctx.chat.length), 0, 'nothing was added to a chat');

        // the way back, and forward again
        assert.equal(await page.isVisible(`${INTRO} ${UNDO}`), true);
        await page.click(`${INTRO} ${UNDO}`);
        assert.equal(await page.inputValue(`${INTRO} textarea[name=text]`), 'Mara waits by the lift.');
        assert.equal(await page.textContent(`${INTRO} ${UNDO}`), 'Put back what was written');
        await page.click(`${INTRO} ${UNDO}`);
        assert.equal(await page.inputValue(`${INTRO} textarea[name=text]`), SCENE);
        assert.equal(await page.textContent(`${INTRO} ${UNDO}`), 'Put back what I had');

        // a model that can't be reached changes nothing in the box, and says so
        await page.evaluate(() => { pace.ms = 8; answers.push(new Error('no connection')); });
        await page.click(`${INTRO} ${WRITE}`);
        await page.waitForSelector(`${INTRO} .dwe-intro-write-bad`);
        assert.match(await page.textContent(`${INTRO} .dwe-intro-write-says`), /could not be asked.*Nothing in the box was changed/);
        assert.equal(await page.inputValue(`${INTRO} textarea[name=text]`), SCENE);

        // saved like any intro
        await page.click(`${INTRO} button[type=submit]`);
        await page.waitForSelector('.dwe-intro-row:has-text("Fortieth floor")');
        const w = await world(page);
        assert.deepEqual(w.campaigns[0].openings.map(o => [o.title, o.text]), [['Fortieth floor', SCENE]]);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('write one for me on the new story form: written, started, and played under the player\'s name', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.click('text=+ New story');
        await page.waitForSelector(`${NEW} input[name=name]:focus`);
        await page.fill(`${NEW} input[name=name]`, 'The long way back');
        assert.equal(await count(page, `${NEW} input[type=radio]`), 0, 'no intros yet: only the box to write in');
        // this model wrote the player's name out once, and left it open once
        await page.evaluate((scene) => { answers.push(scene.replace('{user}', 'Jack')); }, AS_WRITTEN);
        await page.click(`${NEW} ${WRITE}`);
        await page.waitForFunction((sel) => document.querySelector(sel).value.length > 0, `${NEW} textarea[name=opening]`);
        assert.equal(await page.inputValue(`${NEW} textarea[name=opening]`), SCENE, 'the one player\'s name is left open either way');
        assert.equal(await page.inputValue(`${NEW} input[name=name]`), 'The long way back');
        const asked = await page.evaluate(() => structuredClone(window.asked));
        assert.match(asked[0].prompt, /Story: The long way back/);
        assert.match(asked[0].prompt, /The player character, written as \{user\}:\n- Jack: A courier who owes everyone\./, 'the one ticked to play');
        assert.match(asked[0].prompt, /Nothing in particular was asked for/);

        await page.check(`${NEW} input[name=keepOpening]`);
        await page.click(`${NEW} button[value=start]`);
        await page.waitForSelector('.dwe-chapter');
        const first = await page.evaluate(() => stctx.chat[0].mes);
        assert.equal(first, SCENE.replaceAll('{{user}}', 'Jack'), 'the names go in when the chat is written');
        assert.match(await page.textContent('.dwe-chapter'), /Jack steps out on forty/);
        const w = await world(page);
        assert.equal(w.campaigns[0].stories[0].opening.text, SCENE, 'the story\'s copy keeps {{user}}');
        assert.deepEqual(w.campaigns[0].openings.map(o => o.text), [SCENE], 'and it was kept in the campaign\'s intros, as ticked');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('copy from a SillyTavern character, on a phone: its greetings are read, ticked and copied, and the card is untouched', { skip }, async () => {
    const t = await open({ phone: true });
    const { page } = t;
    try {
        const card = {
            name: 'Kessler', avatar: 'Kessler.png', first_mes: '*{{char}} looks up.* "You are awake, {{user}}."',
            data: { name: 'Kessler', first_mes: '*{{char}} looks up.* "You are awake, {{user}}."', alternate_greetings: ['The glade is quiet tonight, and {{char}} is not alone.', '', 'A third way in.'] },
        };
        await page.evaluate((c) => { stctx.characters.push(c, { name: 'A very long name for a character that would push a narrow page wider if it were let', avatar: 'long.png', first_mes: '' }); }, card);
        const before = await page.evaluate(() => JSON.stringify(stctx.characters));

        await page.click('[data-action=intro-cards-open]');
        await page.waitForSelector('form[data-action=intro-cards] select[name=card]');
        const names = await page.$$eval('form[data-action=intro-cards] option', els => els.map(e => e.textContent));
        assert.deepEqual(names, ['A very long name for a character that would push a narrow page wider if it were let', 'Kessler', 'Seraphina'], 'by name; the stand-in has a Seraphina of its own');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'the page does not scroll sideways');

        // a character with nothing to open with says so, and the form stays
        await page.click('form[data-action=intro-cards] button[value=show]');
        await page.waitForSelector('text=has no first message and no alternate greetings');
        await page.selectOption('form[data-action=intro-cards] select[name=card]', 'Kessler.png');
        await page.click('form[data-action=intro-cards] button[value=show]');
        await page.waitForSelector('form[data-action=intro-cards] input[name=greet]');
        assert.deepEqual(await page.$$eval('form[data-action=intro-cards] .dwe-opening strong', els => els.map(e => e.textContent)), ['Kessler: first message', 'Kessler: greeting 2', 'Kessler: greeting 4']);
        assert.equal(await count(page, 'form[data-action=intro-cards] input[name=greet]:checked'), 3, 'all ticked to start with');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);

        await page.uncheck('form[data-action=intro-cards] input[name=greet][value="2"]');
        await page.click('form[data-action=intro-cards] button[value=copy]');
        await page.waitForSelector('.dwe-intro-row:has-text("Kessler: greeting 2")');
        assert.equal(await count(page, 'form[data-action=intro-cards]'), 0, 'the form closes');
        const w = await world(page);
        assert.deepEqual(w.campaigns[0].openings.map(o => [o.title, o.text]), [
            ['Kessler: first message', '*Kessler looks up.* "You are awake, {{user}}."'],
            ['Kessler: greeting 2', 'The glade is quiet tonight, and Kessler is not alone.'],
        ]);
        assert.equal(await page.evaluate(() => JSON.stringify(stctx.characters)), before, 'the cards are as they were');
        assert.deepEqual(await page.evaluate(() => log.filter(l => l.startsWith('read card'))), ['read card long.png', 'read card Kessler.png']);

        // shown again, the ones copied can't be ticked a second time
        await page.click('[data-action=intro-cards-open]');
        await page.selectOption('form[data-action=intro-cards] select[name=card]', 'Kessler.png');
        await page.click('form[data-action=intro-cards] button[value=show]');
        await page.waitForSelector('form[data-action=intro-cards] input[name=greet]');
        assert.equal(await count(page, 'form[data-action=intro-cards] input[name=greet]:disabled'), 2);
        assert.equal(await count(page, 'form[data-action=intro-cards] input[name=greet]:checked'), 1);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('form[data-action=intro-cards]'));
        assert.equal(await count(page, '.dwe-intros'), 1, 'Escape closes the form, not the app');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
