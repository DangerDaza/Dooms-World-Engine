/**
 * Ending a chapter in a real browser, over the stand-in SillyTavern with a
 * working chat (test/support/standIn.mjs): End chapter from the chapter's
 * options, the sheet with the model's note, End and start the next chapter
 * with its opening written from the note, the new chapter carrying the note
 * into its prompt, and End it with a note from the chapter list. Skipped
 * when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const MESSAGES = [
    { name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped in nine days.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>', extra: {} },
    { name: 'Jack', is_user: true, is_system: false, mes: 'Sorry. Tomorrow night, the club on Ninth?', extra: {} },
    { name: 'Narrator', is_user: false, is_system: false, mes: '<say name="Mara">"Fine. Bring the money this time."</say> She turns away.', extra: {} },
];
const NOTE = [
    'SUMMARY: Jack is late and Mara sets a meeting.',
    'PLANS:',
    '- Jack and Mara meet at the club on Ninth tomorrow night',
    'THREADS:',
    '- Jack owes Mara money',
    'NOW:',
    '- Mara: at the stall, annoyed with Jack',
    'LEFT OFF: The noodle stall, in the rain.',
    'LINES:',
    '- Mara: "Bring the money this time."',
    '- Mara: "A line she never said."',
].join('\n');
const OPENING_TEXT = 'The club on Ninth hums. {user} pushes through the door; Mara is already there.';

async function open(viewport = { width: 1200, height: 820 }) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    const ids = await seedChapter(page, { messages: MESSAGES });
    // memory off, so the model is asked only for the note and the opening
    await page.evaluate(() => { settings.doomsWorldEngine.memory = { on: false }; });
    return { page, errors, ids, close: async () => { await browser.close(); server.close(); } };
}

const chapters = (page, ids) => page.evaluate((file) => JSON.parse(files[file]).campaigns[0].stories[0].chapters, `dwe-world-${ids.world}.json`);

test('ending a chapter: the sheet, then End and start the next chapter, which carries the note', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await enterSeeded(page);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        await page.evaluate(({ note, opening }) => { answers.push(note, opening); }, { note: NOTE, opening: OPENING_TEXT });

        await page.click('.dwe-chapter [data-action="chapter-options"]');
        await page.click('[data-action="handoff-open"]');
        await page.waitForSelector('form[data-action="handoff-sheet"]');

        const plans = await page.inputValue('form[data-action="handoff-sheet"] [name="plans"]');
        assert.match(plans, /club on Ninth tomorrow night/);
        const lines = await page.inputValue('form[data-action="handoff-sheet"] [name="lines"]');
        assert.match(lines, /Bring the money this time/);
        assert.doesNotMatch(lines, /never said/, 'a line not in the chapter is dropped');
        assert.equal(await page.inputValue('form[data-action="handoff-sheet"] [name="summary"]'), 'Jack is late and Mara sets a meeting.');
        const noteAsk = await page.evaluate(() => asked[0]);
        assert.ok(noteAsk.prompt.includes('Tomorrow night'), 'the chapter\'s words are sent for the note');

        // a change made on the summary is what is kept
        assert.equal(await page.locator('.dwe-ho-page').count(), 1, 'End chapter is a page of its own');
        await page.click('.dwe-ho-more > summary');
        await page.fill('form[data-action="handoff-sheet"] [name="threads"]', 'Jack owes Mara money\nWho followed Jack?');
        await page.click('[data-action="handoff-to-canon"]');
        await page.waitForSelector('form[data-action="handoff-canon"]');
        assert.match(await page.textContent('form[data-action="handoff-canon"]'), /switched off/, 'memory is off here, and the Canon screen says so');
        await page.click('[data-action="handoff-next"]');
        await page.waitForSelector('form[data-action="handoff-next-form"]');
        await page.waitForFunction(() => {
            const box = document.querySelector('form[data-action="handoff-next-form"] [name="opening"]');
            return box && box.value.includes('club on Ninth hums');
        });
        const bridgeAsk = await page.evaluate(() => asked[1]);
        assert.ok(bridgeAsk.prompt.includes('Bring the money this time'), 'the opening is written from the last messages');
        assert.doesNotMatch(bridgeAsk.prompt, /\bJack\b/, 'the player is sent as {user}, so no name reaches the model');

        await page.click('[data-action="handoff-start"]');
        await page.waitForFunction((first) => {
            const saved = JSON.parse(files[`dwe-world-${first}.json`]).campaigns[0].stories[0].chapters;
            return saved.length === 2 && saved[1].status === 'open';
        }, ids.world);
        const saved = await chapters(page, ids);
        assert.equal(saved[0].status, 'ended');
        assert.equal(saved[0].summary, 'Jack is late and Mara sets a meeting.');
        assert.deepEqual(saved[0].handoff.threads, ['Jack owes Mara money', 'Who followed Jack?']);
        assert.deepEqual(saved[1].carried.threads, ['Jack owes Mara money', 'Who followed Jack?']);
        assert.equal(saved[1].carried.scene, '');

        // the new chapter is in play, opens on the written opening, and tells the narrator the note
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        await page.waitForFunction(() => chat.length && chat[0].mes.includes('club on Ninth hums'));
        assert.match(await page.evaluate(() => chat[0].mes), /Jack pushes through the door/);
        await page.waitForFunction(() => (prompts['dwe-carried']?.text || '').includes('Plans in motion'));
        assert.match(await page.evaluate(() => prompts['dwe-carried'].text), /club on Ninth tomorrow night/);

        // Notes from last chapter: the carried note can be changed in play
        await page.click('.dwe-chapter [data-action="chapter-options"]');
        await page.click('[data-action="handoff-carried"]');
        await page.waitForSelector('form[data-action="handoff-carried-save"]');
        await page.fill('form[data-action="handoff-carried-save"] [name="plans"]', '');
        await page.fill('form[data-action="handoff-carried-save"] [name="threads"]', 'Jack owes Mara money');
        await page.click('form[data-action="handoff-carried-save"] [type="submit"]');
        await page.waitForFunction((first) => JSON.parse(files[`dwe-world-${first}.json`]).campaigns[0].stories[0].chapters[1].carried.plans.length === 0, ids.world);

        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('ending a chapter: End chapter alone finishes it with the note, and the next chapter offers to carry on', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await enterSeeded(page);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        await page.evaluate((note) => { answers.push(note); }, NOTE);
        await page.click('.dwe-chapter [data-action="chapter-options"]');
        await page.click('[data-action="handoff-open"]');
        await page.waitForSelector('form[data-action="handoff-sheet"]');
        await page.click('[data-action="handoff-to-canon"]');
        await page.click('[data-action="handoff-end"]');
        await page.waitForSelector('.dwe-toc-row');
        const saved = await chapters(page, ids);
        assert.equal(saved[0].status, 'ended');
        assert.match(saved[0].handoff.plans[0], /club on Ninth/);

        // the chapter form's first choice is to carry on, and Write one for me writes from the note
        await page.click('[data-action="start-open"]');
        await page.waitForSelector('[name="openingId"]');
        assert.equal(await page.locator('[name="openingId"]:checked, select[name="openingId"]').first().evaluate(el => el.value), 'carry');
        await page.evaluate((o) => { answers.push(o); }, OPENING_TEXT);
        await page.click('[data-action="intro-write"]');
        await page.waitForFunction(() => [...document.querySelectorAll('textarea[name="opening"]')].some(b => b.value.includes('club on Ninth hums')));
        const ask = await page.evaluate(() => asked[asked.length - 1]);
        assert.ok(ask.prompt.includes('Bring the money this time'), 'the old chat is read for the opening');
        await page.click('form[data-action="chapter-start"] [type="submit"]');
        await page.waitForFunction((first) => JSON.parse(files[`dwe-world-${first}.json`]).campaigns[0].stories[0].chapters.length === 2, ids.world);
        const after = await chapters(page, ids);
        assert.match(after[1].carried.plans[0], /club on Ninth/, 'the new chapter carries the note');
        await page.waitForFunction(() => chat.length && chat[0].mes.includes('club on Ninth hums'));
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('ending a chapter: Finish on the list offers End it with a note, which opens the sheet in the chapter', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.click('#dwe-menu-open');
        await page.click('.dwe-item-open:has-text("Night City")');
        await page.click('.dwe-item-open:has-text("Escrow")');
        await page.click('.dwe-item-open:has-text("Jack")');
        await page.waitForSelector('.dwe-toc-row');
        await page.evaluate((note) => { answers.push(note); }, NOTE);
        await page.click('.dwe-toc-here >> text=Finish');
        await page.click('[data-action="toc-end-inside"]');
        await page.waitForSelector('form[data-action="handoff-sheet"]', { timeout: 10000 });
        assert.match(await page.inputValue('form[data-action="handoff-sheet"] [name="plans"]'), /club on Ninth/);
        await page.click('[data-action="handoff-cancel"]');
        await page.waitForSelector('form[data-action="handoff-sheet"]', { state: 'detached' });
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

const MEMORY = JSON.stringify({
    history: ['Jack was late and Mara set a meeting at the club on Ninth.'],
    canon: [{ name: 'The club on Ninth', kind: 'place', keys: ['club'], text: 'A club on Ninth Street.' }],
    characters: [{ name: 'Mara', facts: ['Mara runs a noodle stall.'] }],
    relationships: [],
});

test('ending a chapter: Canon reads first with its bars, its lines can be fixed or deleted, and End and continue here goes straight on', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await page.evaluate(() => { settings.doomsWorldEngine.memory = { on: true }; });
        await enterSeeded(page);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        await page.evaluate(({ mem, note, opening }) => { answers.push(mem, note, opening); }, { mem: MEMORY, note: NOTE, opening: OPENING_TEXT });
        await page.click('.dwe-chapter [data-action="chapter-options"]');
        await page.click('[data-action="handoff-open"]');
        await page.waitForSelector('form[data-action="handoff-sheet"]');
        await page.click('[data-action="handoff-to-canon"]');
        await page.waitForSelector('form[data-action="handoff-canon"] .dwe-ho-item');
        const text = await page.textContent('form[data-action="handoff-canon"]');
        assert.match(text, /History/);
        assert.match(text, /Canon entries/);
        assert.match(text, /About people/);
        const items = page.locator('form[data-action="handoff-canon"] .dwe-ho-item');
        const count = await items.count();
        assert.ok(count >= 3, `${count} lines`);

        // fix the history line
        const history = items.first();
        await history.locator('textarea').fill('Jack was late; Mara set a meeting at the club on Ninth, tomorrow night.');
        await history.locator('[data-action="handoff-canon-save"]').click();
        await page.waitForSelector('form[data-action="handoff-canon"] [role="status"]:has-text("Saved")');
        assert.ok(await page.evaluate(() => Object.values(worldInfo).some(b => JSON.stringify(b).includes('tomorrow night.'))), 'the Canon lorebook changed');

        // delete the fact about Mara
        const fact = page.locator('form[data-action="handoff-canon"] .dwe-ho-item:has-text("noodle stall")');
        await fact.locator('[data-action="handoff-canon-drop"]').click();
        await page.waitForSelector('form[data-action="handoff-canon"] [role="status"]:has-text("Deleted")');
        assert.equal(await page.locator('form[data-action="handoff-canon"] .dwe-ho-item:has-text("noodle stall")').count(), 0);

        await page.click('[data-action="handoff-continue"]');
        await page.waitForFunction((first) => {
            const saved = JSON.parse(files[`dwe-world-${first}.json`]).campaigns[0].stories[0].chapters;
            return saved.length === 2 && saved[1].status === 'open';
        }, ids.world);
        const saved = await chapters(page, ids);
        assert.equal(saved[0].status, 'ended');
        assert.deepEqual(saved[1].players, saved[0].players, 'the same players');
        await page.waitForFunction(() => chat.length && chat[0].mes.includes('club on Ninth hums'));
        assert.equal(await page.locator('.dwe-ho-page').count(), 0, 'the page is put away');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('ending a chapter: a summary that could not be written says so and offers Try again', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await enterSeeded(page);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        await page.evaluate((note) => { answers.push('   ', note); }, NOTE);
        await page.click('.dwe-chapter [data-action="chapter-options"]');
        await page.click('[data-action="handoff-open"]');
        await page.waitForSelector('.dwe-ho-failed');
        assert.match(await page.textContent('.dwe-ho-failed'), /could not be written/);
        await page.click('.dwe-ho-failed [data-action="handoff-again"]');
        await page.waitForFunction(() => (document.querySelector('form[data-action="handoff-sheet"] [name="plans"]')?.value || '').includes('club on Ninth'));
        assert.equal(await page.locator('.dwe-ho-failed').count(), 0);
        await page.keyboard.press('Escape');
        await page.waitForSelector('.dwe-ho-page', { state: 'detached' });
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
