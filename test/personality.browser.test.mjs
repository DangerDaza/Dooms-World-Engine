/**
 * A character's Personality tab, and what the narrator is told from it, in
 * a real browser over the stand-in SillyTavern with a working chat
 * (test/support/standIn.mjs). Skipped when Playwright isn't installed.
 * test/personality.realSillyTavern.test.mjs looks at what a real
 * SillyTavern sends its model.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const said = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes, extra: {} });
const OPENING = said('The rain has not stopped in nine days.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>');
const CAST = [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', description: 'A courier who owes everyone.', personality: 'Never sent: Jack is played.', color: '#7fb4ff' },
    { id: 'char_mara0001', name: 'Mara', kind: 'npc', pronouns: 'she/her', aliases: ['The Fixer'], color: '#e0707c', personality: 'Dry and guarded.', dialogue: '"You\'re late. Again."\n"I do trades, not favours."' },
    { id: 'char_hope0001', name: 'Hope', kind: 'npc', personality: 'Sunny, and a terrible liar.', quotes: Array.from({ length: 7 }, (_, i) => `Hope line ${i + 1}.`) },
    { id: 'char_rook0001', name: 'Rook', kind: 'npc' },
];

async function open({ messages = [OPENING], phone = false } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages, characters: CAST });
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

const library = (page) => page.evaluate(() => JSON.parse(files['dwe-characters.json']));
const count = (page, sel) => page.locator(sel).count();
const cast = (page) => page.evaluate(() => prompts['dwe-cast']);
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy'));

async function openPersonality(page, name) {
    await page.click('#dwe-menu-open');
    await page.click('.dwe-tab:has-text("Characters")');
    await page.click(`.dwe-item-open:has-text("${name}")`);
    await page.click('.dwe-subtabs .dwe-tab:has-text("Personality")');
    await page.waitForSelector('form[data-action=personality-save]');
}

test('personality tab: a description and quotes, a box each, saved together', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await openPersonality(page, 'Mara');
        // her older example lines are her first quotes, one to a box, with an empty box after them
        assert.deepEqual(await page.locator('textarea[name=quote]').evaluateAll(els => els.map(e => e.value)), ['"You\'re late. Again."', '"I do trades, not favours."', '']);
        assert.equal(await page.inputValue('textarea[name=personality]'), 'Dry and guarded.');
        assert.match(await page.textContent('.dwe-told'), /Mara \(she\/her\)\nPersonality: Dry and guarded\.\nThings Mara would say:\n- "You're late\. Again\."/);

        // type in the empty box, ask for another: what is typed stays, the new box is the one being typed in
        await page.fill('textarea[name=personality]', 'Dry and guarded. Warms up slowly.');
        await page.fill('textarea[aria-label="Quote 3"]', 'Money first.');
        await page.click('[data-action=quote-add]');
        assert.equal(await count(page, 'textarea[name=quote]'), 4);
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Quote 4');
        await page.keyboard.type('Nobody is late twice.');
        assert.equal(await page.inputValue('textarea[name=personality]'), 'Dry and guarded. Warms up slowly.');
        assert.equal(await count(page, 'text=Not saved yet'), 1);

        // take the second one away: the others stay as typed, and nothing is saved yet
        await page.click('[aria-label="Remove quote 2"]');
        assert.deepEqual(await page.locator('textarea[name=quote]').evaluateAll(els => els.map(e => e.value)), ['"You\'re late. Again."', 'Money first.', 'Nobody is late twice.']);
        assert.deepEqual((await library(page)).characters[1].dialogue, CAST[1].dialogue, 'the file is as it was');

        await page.click('button[type=submit]:has-text("Save")');
        await page.waitForSelector('.dwe-saved');
        const mara = (await library(page)).characters.find(c => c.name === 'Mara');
        assert.equal(mara.personality, 'Dry and guarded. Warms up slowly.');
        assert.deepEqual(mara.quotes, ['"You\'re late. Again."', 'Money first.', 'Nobody is late twice.']);
        assert.ok(!('dialogue' in mara), 'the example lines live on as quotes only');
        assert.equal(await count(page, 'text=Not saved yet'), 0);
        assert.match(await page.textContent('.dwe-told'), /- "Money first\."\n- "Nobody is late twice\."/);
        assert.equal(await count(page, 'textarea[name=quote]'), 4, 'the saved quotes and an empty box');

        // the Identity tab has no box for example lines any more, and keeps what it had
        await page.click('.dwe-subtabs .dwe-tab:has-text("Identity")');
        assert.equal(await count(page, 'textarea[name=dialogue]'), 0);
        await page.click('button[type=submit]:has-text("Save")');
        await page.waitForSelector('.dwe-saved');
        assert.deepEqual((await library(page)).characters.find(c => c.name === 'Mara').quotes.length, 3, 'saving the Identity tab leaves the quotes alone');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('personality tab on a phone: nothing runs off the side, and the boxes can be tapped', { skip }, async () => {
    const t = await open({ phone: true });
    const { page } = t;
    try {
        await openPersonality(page, 'Hope');
        assert.equal(await count(page, 'textarea[name=quote]'), 8);
        const wide = await page.evaluate(() => { const r = document.getElementById('dwe-root'); return r.scrollWidth - r.clientWidth; });
        assert.ok(wide <= 0, `the page is ${wide}px wider than the phone`);
        const remove = await page.locator('[aria-label="Remove quote 1"]').boundingBox();
        assert.ok(remove.width >= 40 && remove.height >= 40, 'a finger can hit Remove');
        await page.tap('[aria-label="Remove quote 1"]');
        assert.equal(await count(page, 'textarea[name=quote]'), 7);
        await page.tap('button[type=submit]:has-text("Save")');
        await page.waitForSelector('.dwe-saved');
        assert.equal((await library(page)).characters.find(c => c.name === 'Hope').quotes[0], 'Hope line 2.');
        assert.match(await page.textContent('.dwe-told'), /Hope has 6 quotes\. 5 go out each time/);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('in a chapter: whoever is in the scene is told to the narrator, the player\'s new message counted', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await enterSeeded(page);
        // on opening the chapter: Mara spoke in the opening
        let told = await cast(page);
        assert.deepEqual([told.where, told.depth], [1, 4], 'inside the chat, four messages from the end');
        assert.match(told.text, /^Notes on characters who have come up in the story just now\./);
        assert.match(told.text, /\n\nMara \(she\/her\)\nPersonality: Dry and guarded\.\nThings Mara would say:\n- "You're late\. Again\."\n- "I do trades, not favours\."$/);
        assert.ok(!told.text.includes('Jack'), 'the character being played is not described to the narrator this way');
        assert.ok(!told.text.includes('Hope'));

        // the player names Hope: she is in the scene for the very reply that message asks for
        await page.evaluate(() => { replies.push('<say name="Mara" mood="neutral">"She is inside."</say>'); });
        await page.fill('.dwe-ch-box', 'I hope this works. "Where is Hope?" I ask.');
        await page.click('.dwe-ch-send');
        await idle(page);
        told = await cast(page);
        assert.match(told.text, /\n\nHope\nPersonality: Sunny, and a terrible liar\.\nThings Hope would say:\n- "Hope line 6\."\n- "Hope line 7\."\n- "Hope line 1\."\n- "Hope line 2\."\n- "Hope line 3\."\n\nMara \(she\/her\)/, 'the most recently named first, and five of her seven quotes: the second handful, on the player\'s first message');
        assert.ok(!told.text.includes('Rook'), 'nothing is written about him, so he has no block');

        // plain words are not names
        await page.evaluate(() => { replies.push('Rain.', 'Rain.', 'Rain.', 'Rain.', 'Rain.'); });
        for (let i = 0; i < 5; i++) {
            await page.fill('.dwe-ch-box', 'i hope so.');
            await page.click('.dwe-ch-send');
            await idle(page);
        }
        told = await cast(page);
        assert.equal(told.text, '', 'nobody named in the last few messages: nothing is sent');

        // switched off in Settings: nothing is told from the next reply on
        await page.evaluate(() => { replies.push('<say name="Mara" mood="neutral">"Hm."</say>'); });
        await page.fill('.dwe-ch-box', 'I look at Mara.');
        await page.click('.dwe-ch-send');
        await idle(page);
        assert.match((await cast(page)).text, /Mara \(she\/her\)/);
        await page.click('.dwe-ch-back');
        await page.click('.dwe-brand');
        await page.click('.dwe-tab:has-text("Settings")');
        await page.click('.dwe-set-row[data-section="narrator"]');    // Settings is a list of sections: Personalities is in "What the narrator is told"
        assert.match(await page.textContent('.dwe-setting:has-text("Personalities")'), /On\. While a character is in the scene, the narrator is told their personality and up to 5 quotes/);
        await page.click('[data-action=personality-fewer]');
        assert.match(await page.textContent('.dwe-setting:has-text("Personalities")'), /up to 4 quotes/);
        await page.click('[data-action=personality-toggle]');
        assert.match(await page.textContent('.dwe-setting:has-text("Personalities")'), /Switched off/);
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.personality), { on: false, quotes: 4 });
        await page.click('.dwe-tab:has-text("Worlds")');
        await enterSeededAgain(page);
        await page.evaluate(() => { replies.push('Rain.'); });
        await page.fill('.dwe-ch-box', 'I wait with Mara.');
        await page.click('.dwe-ch-send');
        await idle(page);
        assert.equal((await cast(page)).text, '');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

/** From the Worlds screen back into the seeded chapter. */
async function enterSeededAgain(page) {
    await page.click('.dwe-item-open:has-text("Night City")');
    await page.click('.dwe-item-open:has-text("Escrow")');
    await page.click('.dwe-item-open:has-text("Jack")');
    await page.click('.dwe-item-open:has-text("The deal")');
    await page.waitForSelector('.dwe-chapter');
}
