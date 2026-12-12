/**
 * Quests in a real browser, over the stand-in SillyTavern with a working
 * chat (test/support/standIn.mjs): the Quests part of a story's screen,
 * the quests in the chapter view's drawer, what the narrator points out,
 * and the cut to a quest. Skipped when Playwright isn't installed.
 * test/quests.realSillyTavern.test.mjs does the cut inside a real
 * SillyTavern when one is at hand.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const OPENING = { name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped in nine days.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>', extra: {} };
const NOTED = 'Mara pushes off the wall.\n\n<say name="Mara" mood="amusement">"The buyer wants his ledger back before dawn."</say>\n\nShe nods at the door.\n\n<quests>\nnew: Get the buyer\'s ledger back\ndone: Meet Mara\n</quests>';

const quest = (id, title, more = {}) => ({ id, title, details: '', main: false, status: 'open', from: 'player', addedAt: 5, addedIn: '', endedAt: 0, endedIn: '', outcome: '', ...more });
const TWO = { v: 1, narrator: 'suggest', cut: null, answered: [], list: [quest('q_debt000001', 'Pay off the debt', { main: true, details: 'Forty thousand by the end of the month.' }), quest('q_mara000001', 'Meet Mara')] };

/** A browser on the stand-in with a chapter seeded, the story's quests set, and the story's screen or the chapter up. */
async function open({ quests = null, messages = [OPENING], phone = false, enter = true } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1200, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages });
    if (quests) await page.evaluate(({ ids, quests }) => { const k = `dwe-world-${ids.world}.json`; const w = JSON.parse(files[k]); w.campaigns[0].stories[0].quests = quests; files[k] = JSON.stringify(w); }, { ids, quests });
    await page.click('#dwe-menu-open');
    await page.click('.dwe-item-open:has-text("Night City")');
    await page.click('.dwe-item-open:has-text("Escrow")');
    await page.click('.dwe-item-open:has-text("Jack")');
    await page.waitForSelector('.dwe-quests');
    if (enter) { await page.click('.dwe-item-open:has-text("The deal")'); await page.waitForSelector('.dwe-chapter .dwe-quest-button'); }
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

/** The story's quests as the world's file has them. */
const stored = (page, ids) => page.evaluate((ids) => JSON.parse(files[`dwe-world-${ids.world}.json`]).campaigns[0].stories[0].quests, ids);
const titles = (page, sel = '.dwe-quest-list:not(.dwe-quest-list-over)') => page.evaluate((s) => [...document.querySelectorAll(`${s} > .dwe-quest .dwe-quest-title`)].map(e => e.textContent), sel);
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-send').hidden && !document.querySelector('.dwe-ch-busy'));
const sideways = (page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.getElementById('dwe-root').scrollWidth) - innerWidth);
/** Waits until the world's file says so: a quest change is saved a moment after its press. */
const saved = (page, ids, check) => page.waitForFunction(({ ids, check }) => new Function('q', `return ${check}`)(JSON.parse(files[`dwe-world-${ids.world}.json`]).campaigns[0].stories[0].quests || { list: [] }), { ids, check });

test('quests: on a story\'s screen they are added, changed, completed, reopened and deleted', { skip }, async () => {
    const t = await open({ enter: false });
    const { page, ids } = t;
    try {
        assert.match(await page.textContent('.dwe-quests'), /No open quests yet\. Add one, or let the narrator point one out as you play\./);
        assert.equal(await page.locator('.dwe-h2:has-text("Quests")').count(), 1);

        // adding: the form opens with the keyboard in its title, Enter saves, and the first quest is the main one
        await page.click('.dwe-quest-add');
        assert.equal(await page.evaluate(() => document.activeElement.name), 'title');
        await page.keyboard.type('Pay off the debt');
        await page.fill('.dwe-quest-form textarea[name=details]', 'Forty thousand by the end of the month.');
        await page.focus('.dwe-quest-form input[name=title]');
        await page.keyboard.press('Enter');
        await page.waitForSelector('.dwe-quest-main');
        assert.deepEqual(await titles(page), ['Pay off the debt']);
        assert.equal(await page.textContent('.dwe-quest-main .dwe-quest-tag'), 'Main quest');
        assert.equal(await page.locator('.dwe-quest-form').count(), 0, 'the form shuts');

        await page.click('.dwe-quest-add');
        await page.fill('.dwe-quest-form input[name=title]', 'Meet Mara');
        await page.click('.dwe-quest-form button[type=submit]');
        await page.waitForFunction(() => document.querySelectorAll('.dwe-quest-list > .dwe-quest').length === 2);
        await saved(page, ids, 'q.list.length === 2');
        assert.deepEqual((await stored(page, ids)).list.map(q => [q.title, q.main, q.status, q.from, /^q_[A-Za-z0-9]{10}$/.test(q.id)]), [['Pay off the debt', true, 'open', 'player', true], ['Meet Mara', false, 'open', 'player', true]]);

        // Escape in the form shuts the form, not the app, and what was typed is not saved
        await page.click('.dwe-quest-add');
        await page.keyboard.type('Never mind');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.dwe-quest-form').count(), 0);
        assert.equal(await page.isVisible('.dwe-quests'), true, 'the app is still up');
        assert.deepEqual(await titles(page), ['Pay off the debt', 'Meet Mara']);

        // changing one
        await page.click('.dwe-quest:has-text("Meet Mara") [data-action="quest-edit-open"]');
        assert.equal(await page.inputValue('.dwe-quest-form input[name=title]'), 'Meet Mara');
        await page.fill('.dwe-quest-form input[name=title]', 'Meet Mara at the Afterglow');
        await page.click('.dwe-quest-form button[type=submit]');
        await page.waitForSelector('.dwe-quest-title:has-text("Meet Mara at the Afterglow")');

        // More: the main quest is whichever the player says
        await page.click('.dwe-quest:has-text("Meet Mara") [data-action="quest-more"]');
        await page.click('.dwe-quest-extra [data-action="quest-main"]');
        await page.waitForSelector('.dwe-quest-main:has-text("Meet Mara at the Afterglow")');
        assert.equal(await page.locator('.dwe-quest-main').count(), 1, 'only one main quest');

        // completing: it moves to the ended quests, folded away, and can be opened again
        await page.click('.dwe-quest:has-text("Pay off the debt") [data-action="quest-done"]');
        await page.waitForSelector('.dwe-quest-fold');
        assert.match(await page.textContent('.dwe-quest-fold'), /Ended quests \(1\)/);
        assert.deepEqual(await titles(page), ['Meet Mara at the Afterglow']);
        assert.equal(await page.locator('.dwe-quest-over').count(), 0);
        await page.click('.dwe-quest-fold');
        assert.equal(await page.textContent('.dwe-quest-over .dwe-quest-tag'), 'Completed');
        await page.click('.dwe-quest-over [data-action="quest-reopen"]');
        await page.waitForFunction(() => document.querySelectorAll('.dwe-quest-list:not(.dwe-quest-list-over) > .dwe-quest').length === 2);

        // deleting asks first
        await page.click('.dwe-quest:has-text("Pay off the debt") [data-action="quest-more"]');
        await page.click('.dwe-quest-extra [data-action="quest-delete-ask"]');
        assert.match(await page.textContent('.dwe-quest-extra .dwe-confirm'), /Delete "Pay off the debt" for good\?/);
        await page.click('.dwe-quest-extra [data-action="quest-cancel"]');
        assert.equal((await titles(page)).length, 2, 'Keep keeps it');
        await page.click('.dwe-quest:has-text("Pay off the debt") [data-action="quest-more"]');
        await page.click('.dwe-quest-extra [data-action="quest-delete-ask"]');
        await page.click('.dwe-quest-extra [data-action="quest-delete-yes"]');
        await page.waitForFunction(() => document.querySelectorAll('.dwe-quest-list > .dwe-quest').length === 1);
        await saved(page, ids, 'q.list.length === 1');

        // the narrator's switch
        await page.click('.dwe-quest-narrator');
        await saved(page, ids, 'q.narrator === "off"');

        // another part of the screen saving its own copy of the world afterwards does not undo any of it
        await page.click('[data-action="about-open"]');
        await page.fill('textarea[name=about]', 'Jack owes everyone.');
        await page.click('form[data-action="about-save"] button[type=submit]');
        await page.waitForFunction((ids) => JSON.parse(files[`dwe-world-${ids.world}.json`]).campaigns[0].stories[0].about === 'Jack owes everyone.', ids);
        const after = await stored(page, ids);
        assert.deepEqual(after.list.map(q => [q.title, q.main]), [['Meet Mara at the Afterglow', true]]);
        assert.equal(after.narrator, 'off');
        assert.equal(await sideways(page), 0);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('quests: in a chapter, the drawer beside the chat, and what the narrator points out is offered and never taken unasked', { skip }, async () => {
    const t = await open({ quests: TWO });
    const { page, ids } = t;
    try {
        assert.equal(await page.textContent('.dwe-quest-button .dwe-ch-tool-count'), '2');
        assert.equal(await page.isVisible('.dwe-ch-drawer'), false, 'shut until asked for');

        // the panel opens beside the chat; the message box stays; Escape shuts it and nothing else
        await page.click('.dwe-quest-button');
        await page.waitForSelector('.dwe-quest-drawer');
        assert.equal(await page.textContent('.dwe-ch-drawer-title'), 'Quests');
        const where = await page.evaluate(() => {
            const p = document.querySelector('.dwe-ch-drawer').getBoundingClientRect();
            const s = document.querySelector('.dwe-ch-scroll').getBoundingClientRect();
            return { beside: p.left >= s.right - 1, width: p.width, box: document.querySelector('.dwe-ch-compose').getBoundingClientRect().height > 0 };
        });
        assert.deepEqual([where.beside, where.box], [true, true]);
        assert.ok(where.width >= 300 && where.width <= 520, `a panel, not the screen (${where.width})`);
        assert.equal(await page.getAttribute('.dwe-quest-button', 'aria-expanded'), 'true');
        assert.deepEqual(await titles(page, '.dwe-quest-drawer .dwe-quest-list'), ['Pay off the debt', 'Meet Mara']);
        assert.equal(await page.locator('.dwe-quest-drawer [data-action="quest-cut-open"]').count(), 2, 'Cut to it is a button on each quest');

        // Escape shuts what is nearest: a question of the quests' first, then the drawer, and the chapter stays
        await page.click('.dwe-quest-drawer [data-action="quest-more"] >> nth=0');
        assert.equal(await page.locator('.dwe-quest-extra').count(), 1);
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.dwe-quest-extra').count(), 0);
        assert.equal(await page.isVisible('.dwe-ch-drawer'), true);
        await page.keyboard.press('Escape');
        assert.equal(await page.isVisible('.dwe-ch-drawer'), false);
        assert.equal(await page.locator('.dwe-quest-drawer').count(), 0);
        assert.equal(await page.getAttribute('.dwe-quest-button', 'aria-expanded'), 'false');
        assert.equal(await page.locator('.dwe-chapter').count(), 1, 'the chapter is still up');

        // a reply that notes quests: the tag never shows, not even while it is written
        await page.evaluate((reply) => {
            replies.push(reply); pace.ms = 12; pace.chars = 3;
            window.leaked = [];
            new MutationObserver(() => { const text = document.querySelector('.dwe-ch-messages').textContent; if (/quests>|<quest|new:|done:/.test(text)) leaked.push(text.slice(-80)); })
                .observe(document.querySelector('.dwe-ch-messages'), { subtree: true, childList: true, characterData: true });
        }, NOTED);
        await page.fill('.dwe-ch-box', 'I shake the rain off.');
        await page.click('.dwe-ch-send');
        await page.waitForSelector('.dwe-quest-bar');
        await idle(page);
        assert.deepEqual(await page.evaluate(() => leaked), [], 'nothing of the tag was ever on the page');
        assert.match(await page.evaluate(() => stctx.chat.at(-1).mes), /<quests>\nnew: Get the buyer's ledger back\ndone: Meet Mara\n<\/quests>$/, 'the message itself is as the narrator wrote it');
        assert.equal(await page.evaluate(() => [...document.querySelectorAll('.dwe-ch-messages > .dwe-msg:last-child .dwe-nar .dwe-row-text')].at(-1).textContent), 'She nods at the door.');
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-ch-messages > .dwe-msg:last-child .dwe-tagnote-quests').textContent.replace(/\s+/g, ' ').trim()), 'Quest pointed out: Get the buyer\'s ledger backPointed out as completed: Meet Mara', 'one quiet line where the tag stood');

        // the narrator was told the quests, and how to note one
        const told = await page.evaluate(() => [prompts['dwe-quests'].text, prompts['dwe-quest-rules'].text, prompts['dwe-quest-cut'].text]);
        assert.match(told[0], /Main quest: Pay off the debt \(Forty thousand by the end of the month\.\)|Main quest: Pay off the debt/);
        assert.match(told[0], /Meet Mara/);
        assert.match(told[1], /inside a quests tag/);
        assert.equal(told[2], '', 'no cut is on');

        // offered above the message box; nothing has changed yet
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dwe-quest-bar .dwe-quest-offer-text')].map(e => e.textContent.replace(/\s+/g, ' ').trim())), ['New quest? Get the buyer\'s ledger back', 'Completed? Meet Mara']);
        assert.equal(await page.locator('.dwe-quest-button.dwe-quest-button-new').count(), 1, 'the button says something was pointed out');
        assert.deepEqual((await stored(page, ids)).list.map(q => `${q.title}:${q.status}`), ['Pay off the debt:open', 'Meet Mara:open'], 'a note changes nothing by itself');
        const bar = await page.evaluate(() => { const b = document.querySelector('.dwe-quest-bar').getBoundingClientRect(); const c = document.querySelector('.dwe-ch-compose').getBoundingClientRect(); return b.bottom <= c.top + 1; });
        assert.equal(bar, true, 'over the message box');

        // Add takes the new quest; Not yet turns the other down, and it is not offered again
        await page.click('.dwe-quest-bar [data-action="quest-offer-yes"] >> nth=0');
        await page.waitForFunction(() => document.querySelector('.dwe-quest-button .dwe-ch-tool-count').textContent === '3');
        await saved(page, ids, 'q.list.length === 3');
        assert.deepEqual((await stored(page, ids)).list.map(q => [q.title, q.from, q.main]).at(-1), ['Get the buyer\'s ledger back', 'narrator', false]);
        assert.equal(await page.locator('.dwe-quest-bar .dwe-quest-offer').count(), 1);
        await page.click('.dwe-quest-bar [data-action="quest-offer-no"]');
        await page.waitForFunction(() => !document.querySelector('.dwe-quest-bar'));
        await saved(page, ids, 'q.answered.length === 2');
        assert.equal((await stored(page, ids)).list.find(q => q.title === 'Meet Mara').status, 'open');
        assert.equal(await page.locator('.dwe-quest-button.dwe-quest-button-new').count(), 0);

        // a form someone is typing in is not wiped when a reply comes in
        await page.click('.dwe-quest-button');
        await page.click('.dwe-quest-drawer .dwe-quest-add');
        await page.fill('.dwe-quest-drawer input[name=title]', 'Half a quest');
        await page.evaluate(() => { replies.push('The door opens.\n\n<quests>\nnew: Follow the buyer\n</quests>'); pace.ms = 5; stctx.generate('normal'); });
        await page.waitForFunction(() => stctx.chat.length === 4 && document.body.dataset.generating !== 'true');
        assert.equal(await page.inputValue('.dwe-quest-drawer input[name=title]'), 'Half a quest', 'what was typed is still there');
        await page.click('.dwe-quest-drawer .dwe-quest-form button[type=submit]');
        await page.waitForSelector('.dwe-quest-drawer .dwe-quest-offer');
        assert.match(await page.textContent('.dwe-quest-drawer .dwe-quest-offers'), /New quest\? Follow the buyer/, 'in the drawer what was pointed out sits above the list');
        assert.equal(await page.locator('.dwe-quest-bar').count(), 0, 'and not twice on the screen');
        await page.click('.dwe-quest-drawer [data-action="quest-offer-yes"]');
        await page.waitForFunction(() => document.querySelector('.dwe-quest-button .dwe-ch-tool-count').textContent === '5');
        assert.deepEqual(await titles(page, '.dwe-quest-drawer .dwe-quest-list'), ['Pay off the debt', 'Meet Mara', 'Get the buyer\'s ledger back', 'Half a quest', 'Follow the buyer']);

        // completing in the drawer records the chapter it ended in
        await page.click('.dwe-quest-drawer .dwe-quest:has-text("Meet Mara") [data-action="quest-done"]');
        await saved(page, ids, 'q.list.some(x => x.status === "done")');
        assert.equal((await stored(page, ids)).list.find(q => q.title === 'Meet Mara').endedIn, ids.chapter);

        // leaving and coming back: what was turned down stays turned down
        await page.click('[data-action="chapter-drawer-close"]');
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-quests');
        assert.equal((await titles(page)).length, 4, 'the story\'s screen has the same quests');
        await page.click('.dwe-item-open:has-text("The deal")');
        await page.waitForSelector('.dwe-chapter .dwe-quest-button');
        assert.equal(await page.textContent('.dwe-quest-button .dwe-ch-tool-count'), '4');
        assert.equal(await page.locator('.dwe-quest-bar').count(), 0);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('quests: Cut to it asks for the skip, keeps it through a new version of the reply, and ends with the next message', { skip }, async () => {
    const t = await open({ quests: TWO });
    const { page, ids } = t;
    try {
        await page.click('.dwe-quest-button');
        await page.click('.dwe-quest-drawer .dwe-quest:has-text("Meet Mara") [data-action="quest-cut-open"]');
        assert.match(await page.textContent('.dwe-quest-cutform .dwe-quest-ask'), /The next reply skips ahead to this quest/);
        assert.equal(await page.evaluate(() => document.activeElement.name), 'when');

        // no model connected: it says so and asks for nothing
        await page.evaluate(() => { stctx.onlineStatus = 'no_connection'; });
        await page.click('.dwe-quest-cutform button[type=submit]');
        await page.waitForSelector('.dwe-quest-drawer .dwe-error');
        assert.match(await page.textContent('.dwe-quest-drawer .dwe-error'), /isn't connected to a model/);
        assert.equal(await page.evaluate(() => log.filter(l => l.startsWith('generate')).length), 0);
        assert.equal((await stored(page, ids)).cut, null);
        await page.evaluate(() => { stctx.onlineStatus = 'Valid'; });

        // the cut: a reply is asked for with no message of the player's, and it carries the instruction
        await page.evaluate(() => { replies.push('Two days of rain and bad sleep pass.\n\nThe Afterglow\'s sign buzzes overhead.'); window.seen = []; const set = stctx.setExtensionPrompt; stctx.setExtensionPrompt = (key, text, ...rest) => { if (key === 'dwe-quest-cut') seen.push(text); return set(key, text, ...rest); }; });
        await page.fill('.dwe-quest-cutform input[name=when]', 'by nightfall');
        await page.click('.dwe-quest-cutform button[type=submit]');
        await page.waitForFunction(() => stctx.chat.length === 2);
        await idle(page);
        assert.equal(await page.isVisible('.dwe-ch-drawer'), false, 'the drawer shuts so the reply is seen');
        assert.deepEqual(await page.evaluate(() => [stctx.chat.length, stctx.chat.at(-1).is_user, log.filter(l => l.startsWith('generate'))]), [2, false, ['generate normal']]);
        const cut = await page.evaluate(() => prompts['dwe-quest-cut']);
        assert.match(cut.text, /^\[Skip ahead to a quest\. Jack chose to go straight to this quest: "Meet Mara"\./);
        assert.match(cut.text, /The quest begins by nightfall\./);
        assert.match(cut.text, /Do not play the quest or settle any part of it in this reply\./);
        assert.match(await page.evaluate(() => prompts['dwe-quests'].text), /Main quest: Meet Mara/, 'the quest cut to is the main quest now');
        assert.deepEqual((await stored(page, ids)).list.map(q => `${q.title}:${q.main}`), ['Pay off the debt:false', 'Meet Mara:true']);

        // a new version of that reply is still the cut
        await page.evaluate(() => { replies.push('A day and a night go by.\n\nMara is already at the bar.'); });
        await page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action="chapter-regenerate"]');
        await page.waitForFunction(() => stctx.chat.at(-1).mes.startsWith('A day and a night'));
        await idle(page);
        assert.match(await page.evaluate(() => seen.at(-1)), /^\[Skip ahead to a quest/, 'asked for again with the cut');
        await page.click('.dwe-quest-button');
        assert.match(await page.textContent('.dwe-quest-cutting'), /Cutting to "Meet Mara"\./);

        // the player's next message ends it, before that message's reply is asked for
        await page.click('[data-action="chapter-drawer-close"]');
        await page.fill('.dwe-ch-box', 'I take the stool beside her.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => stctx.chat.length === 4);
        await idle(page);
        assert.equal(await page.evaluate(() => seen.at(-1)), '', 'the reply to it was asked for without the cut');
        assert.equal((await stored(page, ids)).cut, null);
        await page.click('.dwe-quest-button');
        assert.equal(await page.locator('.dwe-quest-cutting').count(), 0);

        // a cut can be called off by hand
        await page.evaluate(() => { replies.push('Morning comes grey.'); });
        await page.click('.dwe-quest-drawer .dwe-quest:has-text("Pay off the debt") [data-action="quest-cut-open"]');
        await page.click('.dwe-quest-cutform button[type=submit]');
        await page.waitForFunction(() => stctx.chat.length === 5);
        await idle(page);
        await saved(page, ids, '!!q.cut');
        await page.click('.dwe-quest-button');
        await page.click('[data-action="quest-cut-cancel"]');
        await saved(page, ids, 'q.cut === null');
        await page.waitForFunction(() => !document.querySelector('.dwe-quest-cutting'));
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('quests: on a phone the drawer takes the whole screen, and nothing scrolls sideways', { skip }, async () => {
    const t = await open({ quests: TWO, phone: true, messages: [OPENING, { name: 'Narrator', is_user: false, is_system: false, mes: NOTED, extra: {} }] });
    const { page } = t;
    try {
        await page.waitForSelector('.dwe-quest-bar');
        assert.equal(await sideways(page), 0);
        const shut = await page.evaluate(() => { const b = document.querySelector('.dwe-quest-bar').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.bottom <= document.querySelector('.dwe-ch-compose').getBoundingClientRect().top + 1; });
        assert.equal(shut, true, 'what was pointed out fits the screen, over the message box');
        const head = await page.evaluate(() => [...document.querySelectorAll('.dwe-ch-head > *')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
        assert.equal(head, true, 'the header still fits with the Quests button in it');

        await page.click('.dwe-quest-button');
        await page.waitForSelector('.dwe-quest-drawer');
        const up = await page.evaluate(() => { const p = document.querySelector('.dwe-ch-drawer').getBoundingClientRect(); const bar = document.getElementById('top-bar').getBoundingClientRect(); return [p.left, p.top - bar.bottom, p.width, p.bottom]; });
        assert.deepEqual(up, [0, 0, 390, 760], 'the whole screen under SillyTavern\'s top bar');
        assert.equal(await sideways(page), 0);
        const tools = await page.evaluate(() => [...document.querySelectorAll('.dwe-quest-drawer .dwe-quest-tools .dwe-btn')].every(b => { const r = b.getBoundingClientRect(); return r.right <= innerWidth && r.height >= 32; }));
        assert.equal(tools, true, 'every button is on the screen and big enough for a thumb');
        assert.equal(await page.locator('.dwe-quest-drawer .dwe-quest-offer').count(), 2, 'what was pointed out is at the top of the drawer');

        await page.click('[data-action="chapter-drawer-close"]');
        assert.equal(await page.isVisible('.dwe-ch-drawer'), false);
        assert.equal(await page.locator('.dwe-quest-bar').count(), 1, 'and back over the message box once the drawer is shut');

        // the story's screen
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-quests');
        await page.click('.dwe-quests [data-action="quest-more"] >> nth=0');
        assert.equal(await sideways(page), 0);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});
