/**
 * Items in a real browser, over the stand-in SillyTavern with a working
 * chat (test/support/standIn.mjs): the narrator's tag, every way a chat
 * changes, the panel, a phone, and Settings. Skipped when Playwright isn't
 * installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const OPENING = { name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped in nine days. Mara slides a phone across the table.\n\n<say name="Mara" mood="neutral">"One number in it. Don\'t lose it."</say>\n\n<items>Jack +1 burner phone (one number in it)</items>', extra: {} };
const FILE = 'dwe-items-c_test000001.json';

async function open({ messages = [OPENING], phone = false, settings = null } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 820 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages });
    if (settings) await page.evaluate((s) => { settings.doomsWorldEngine = { ...settings.doomsWorldEngine, items: s }; }, settings);
    await enterSeeded(page);
    return { page, errors, ids, close: async () => { await browser.close(); server.close(); } };
}

const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-send').hidden && !document.querySelector('.dwe-ch-busy'));
/** What the file says each holder has: { Jack: ['1 Burner phone'], stash: [...] }. */
const kept = (page, ids) => page.evaluate(({ file, jack }) => {
    const s = files[file] ? JSON.parse(files[file]) : null;
    const list = (stacks) => (stacks || []).map(x => `${x.count} ${x.name}`);
    return s ? { jack: list(s.packs[jack]), stash: list(s.stash) } : null;
}, { file: FILE, jack: ids.jack });
const waitKept = (page, ids, want) => page.waitForFunction(({ file, jack, want }) => {
    const s = files[file] ? JSON.parse(files[file]) : null;
    const list = (stacks) => (stacks || []).map(x => `${x.count} ${x.name}`);
    return !!s && JSON.stringify({ jack: list(s.packs[jack]), stash: list(s.stash) }) === JSON.stringify(want);
}, { file: FILE, jack: ids.jack, want });
const boxes = (page, holder) => page.evaluate((h) => [...document.querySelectorAll(`.dwe-items-holder[data-holder="${h}"] .dwe-items-box[data-action="items-open"]`)].map(b => `${b.querySelector('.dwe-items-box-count')?.textContent || 1} ${b.querySelector('.dwe-items-box-name').textContent}`), holder);
const say = async (page, text, reply) => {
    await page.evaluate((r) => { replies.push(r); }, reply);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await page.waitForFunction(() => document.body.dataset.generating === 'true');
    await idle(page);
};

test('items: the narrator\'s tag fills the pack, shows as a small row, and the narrator is told what is carried', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        // on entering: the opening's tag is in the pack, in the file, and in the prompt
        await waitKept(page, ids, { jack: ['1 Burner phone'], stash: [] });
        assert.match(await page.evaluate(() => prompts['dwe-items'].text), /^\[Items carried now\]\nJack: Burner phone \(one number in it\)$/);
        assert.deepEqual(await page.evaluate(() => [prompts['dwe-items'].where, prompts['dwe-items'].depth]), [1, 1], 'inside the chat, one message from its end');
        assert.match(await page.evaluate(() => prompts['dwe-item-rules'].text), /end your reply with one items tag[\s\S]*<items>Jack \+1 iron key/);

        // in Doom Scroll the tag is a row of its own and never words
        const row = page.locator('.dwe-msg .dwe-tagnote-items');
        assert.equal(await row.count(), 1);
        assert.equal((await row.innerText()).replace(/\s+/g, ' ').trim(), 'Jack +1 Burner phone');
        assert.equal(await page.locator('.dwe-ch-messages').evaluate(el => el.textContent.includes('<items>') || el.textContent.includes('one number in it)')), false);

        // the button: a pack, with what is new on it
        const button = page.locator('.dwe-ch-head .dwe-items-button');
        assert.equal(await button.count(), 1);
        assert.equal(await button.getAttribute('aria-label'), 'Items: 1 kind carried, 1 new change');
        assert.equal(await button.locator('.dwe-ch-tool-count').innerText(), '1');

        // a reply that adds, takes away and puts something in the stash: nothing moves until it is whole
        await page.evaluate(() => { replies.push('Mara counts out the chips and takes the phone back.\n\n<say name="Mara" mood="amusement">"Changed my mind."</say>\n\n<items>Jack +2 stims (military grade); Jack -1 burner phone; party +300 eddies</items>'); pace.ms = 20; pace.chars = 5; });
        await page.fill('.dwe-ch-box', 'I hold out my hand.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => document.body.dataset.generating === 'true' && stctx.chat.length === 3 && stctx.chat[2].mes.includes('<items>Jack +2 st'));
        assert.deepEqual(await kept(page, ids), { jack: ['1 Burner phone'], stash: [] }, 'half a tag changes nothing');
        assert.equal(await page.locator('.dwe-ch-messages').evaluate(el => el.textContent.includes('stims')), false, 'and is not shown as words while it is written');
        await idle(page);
        await waitKept(page, ids, { jack: ['2 Stims'], stash: ['300 Eddies'] });
        assert.equal((await page.locator('.dwe-msg[data-i="2"] .dwe-tagnote-items').innerText()).replace(/\s+/g, ' ').trim(), 'Jack +2 Stims, −1 Burner phone · party +300 Eddies');
        await page.waitForFunction(() => /Stims x2 \(military grade\)/.test(prompts['dwe-items'].text));
        assert.equal(await page.evaluate(() => prompts['dwe-items'].text), '[Items carried now]\nJack: Stims x2 (military grade)\nParty stash: Eddies x300');
        assert.equal(await button.locator('.dwe-ch-tool-count').innerText(), '4');

        // the panel: packs as boxes, and the recent changes; looking at it clears the number
        await button.click();
        await page.waitForSelector('.dwe-ch-drawer:not([hidden]) .dwe-items');
        assert.equal(await page.textContent('.dwe-ch-drawer-title'), 'Items');
        assert.equal(await button.getAttribute('aria-expanded'), 'true');
        assert.deepEqual(await boxes(page, ids.jack), ['2 Stims']);
        assert.deepEqual(await boxes(page, 'stash'), ['300 Eddies']);
        assert.equal(await button.locator('.dwe-ch-tool-count').count(), 0);
        assert.deepEqual(await page.locator('.dwe-items-log-line').allInnerTexts(), ['Party stash: +300 Eddies', 'Jack: −1 Burner phone', 'Jack: +2 Stims', 'Jack: +1 Burner phone']);
        assert.equal(await page.locator('.dwe-items-holder[data-holder="stash"] .dwe-items-box').count(), 8);
        assert.equal(await page.locator(`.dwe-items-holder[data-holder="${ids.jack}"] .dwe-items-box`).count(), 16);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('items: asking again, swiping, editing and deleting each leave the pack as the chat now says', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await waitKept(page, ids, { jack: ['1 Burner phone'], stash: [] });
        await say(page, 'I check my pockets.', 'A lighter, and lint. <items>Jack +1 lighter</items>');
        await waitKept(page, ids, { jack: ['1 Burner phone', '1 Lighter'], stash: [] });

        // asked again: the old reply's lighter goes before the new prompt is built, and the new reply's coin arrives
        await page.evaluate(() => { window.seen = []; replies.push('Only a coin. <items>Jack +1 silver coin</items>'); const set = stctx.setExtensionPrompt; stctx.setExtensionPrompt = (k, text, ...r) => { if (k === 'dwe-items') seen.push(text); return set(k, text, ...r); }; });
        await page.evaluate(() => stctx.generate('regenerate'));
        await waitKept(page, ids, { jack: ['1 Burner phone', '1 Silver coin'], stash: [] });
        assert.equal(await page.evaluate(() => seen[0]), '[Items carried now]\nJack: Burner phone (one number in it)', 'the reply was written from a list without the lighter');

        // a new version by swiping, then back to the first
        await page.evaluate(() => { replies.push('A folded map. <items>Jack +1 map of the docks</items>'); });
        await page.evaluate(() => stctx.swipe.to(null, 'right'));
        await waitKept(page, ids, { jack: ['1 Burner phone', '1 Map of the docks'], stash: [] });
        await page.evaluate(() => stctx.swipe.to(null, 'left'));
        await waitKept(page, ids, { jack: ['1 Burner phone', '1 Silver coin'], stash: [] });

        // edited in the chapter view: the tag now says something else
        await page.locator('.dwe-msg[data-i="2"] [data-action="chapter-tools"]').click();
        await page.locator('.dwe-msg[data-i="2"] [data-action="chapter-edit"]').click();
        await page.fill('.dwe-ch-editbox', 'Only coins. <items>Jack +3 silver coins; party +1 crowbar</items>');
        await page.locator('.dwe-msg[data-i="2"] form[data-action="chapter-edit-save"] [type="submit"]').click();
        await waitKept(page, ids, { jack: ['1 Burner phone', '3 Silver coins'], stash: ['1 Crowbar'] });

        // deleted: its changes go with it
        await page.evaluate(() => stctx.deleteMessage(2));
        await waitKept(page, ids, { jack: ['1 Burner phone'], stash: [] });
        assert.equal(await page.evaluate(() => prompts['dwe-items'].text), '[Items carried now]\nJack: Burner phone (one number in it)');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('items: the panel adds, changes, hands over and removes by hand, and removing asks first', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await waitKept(page, ids, { jack: ['1 Burner phone'], stash: [] });
        await page.click('.dwe-items-button');
        await page.waitForSelector('.dwe-items[data-mode="list"]');

        // add
        await page.click(`.dwe-items-holder[data-holder="${ids.jack}"] .dwe-items-box-add`);
        await page.waitForSelector('.dwe-items[data-mode="new"]');
        await page.click('.dwe-items-form [type="submit"]');
        assert.equal(await page.locator('.dwe-items[data-mode="new"]').count(), 1, 'a form with no name is not sent');
        const autoFace = () => page.locator('.dwe-items-auto .dwe-icon-face svg').innerHTML();
        const plain = await autoFace();
        await page.fill('.dwe-items-form [name="name"]', 'Lockpicks');
        await page.fill('.dwe-items-form [name="count"]', '3');
        await page.waitForFunction((was) => document.querySelector('.dwe-items-auto .dwe-icon-face svg').innerHTML !== was, plain);    // the symbol the name picks shows once the name is typed
        assert.equal(await page.inputValue('.dwe-items-form [name="name"]'), 'Lockpicks', 'and what was typed is still there');
        await page.fill('.dwe-items-form [name="note"]', 'bent, but they work');
        await page.click('.dwe-items-form [type="submit"]');
        await page.waitForSelector('.dwe-items[data-mode="list"]');
        assert.deepEqual(await boxes(page, ids.jack), ['1 Burner phone', '3 Lockpicks']);
        await waitKept(page, ids, { jack: ['1 Burner phone', '3 Lockpicks'], stash: [] });
        await page.waitForFunction(() => /Lockpicks x3 \(bent, but they work\)/.test(prompts['dwe-items'].text), null, { timeout: 5000 });
        assert.equal(await page.locator('.dwe-items-log').count() + await page.locator('.dwe-items-log-line:has-text("Lockpicks")').count(), 1, 'what is done by hand is not in the story\'s changes');

        // open it: use one, add one
        await page.click('.dwe-items-box:has-text("Lockpicks")');
        await page.waitForSelector('.dwe-items[data-mode="item"]');
        assert.equal(await page.textContent('.dwe-items-card-name'), 'Lockpicks');
        assert.match(await page.textContent('.dwe-items-card-where'), /^3 in Jack's pack$/);
        await page.click('[data-action="items-less"]');
        await page.waitForFunction(() => document.querySelector('.dwe-items-card-where').textContent.startsWith('2 in'));
        await page.click('[data-action="items-more"]');
        await page.click('[data-action="items-more"]');
        await page.waitForFunction(() => document.querySelector('.dwe-items-card-where').textContent.startsWith('4 in'));

        // change its name, note and symbol
        await page.fill('.dwe-items-form [name="name"]', 'Lockpick set');
        await page.check('.dwe-items-form [name="icon"][value="wrench"]', { force: true });
        await page.click('.dwe-items-form [type="submit"]');
        await page.waitForSelector('.dwe-items[data-mode="list"]');
        assert.deepEqual(await boxes(page, ids.jack), ['1 Burner phone', '4 Lockpick set']);
        assert.equal(await page.evaluate((f) => JSON.parse(files[f]).packs.char_jack0001.find(s => s.name === 'Lockpick set').icon, FILE), 'wrench');

        // hand some over to the stash
        await page.click('.dwe-items-box:has-text("Lockpick set")');
        await page.fill('.dwe-items-move [name="count"]', '1');
        await page.selectOption('.dwe-items-move [name="to"]', 'stash');
        await page.click('.dwe-items-move [type="submit"]');
        await waitKept(page, ids, { jack: ['1 Burner phone', '3 Lockpick set'], stash: ['1 Lockpick set'] });
        await page.waitForFunction(() => document.querySelector('.dwe-items-card-where')?.textContent.startsWith('3 in'));

        // remove asks first, and Keep keeps
        await page.click('[data-action="items-remove"]');
        assert.match(await page.textContent('.dwe-items-remove .dwe-confirm'), /^Remove Lockpick set from Jack's pack\? It can't be brought back\.$/);
        await page.click('[data-action="items-remove-no"]');
        assert.equal(await page.locator('[data-action="items-remove-yes"]').count(), 0);
        await page.click('[data-action="items-remove"]');
        await page.click('[data-action="items-remove-yes"]');
        await page.waitForSelector('.dwe-items[data-mode="list"]');
        await waitKept(page, ids, { jack: ['1 Burner phone'], stash: ['1 Lockpick set'] });

        // Escape steps back from an item to the list, then closes the panel
        await page.click('.dwe-items-box:has-text("Burner phone")');
        await page.waitForSelector('.dwe-items[data-mode="item"]');
        await page.keyboard.press('Escape');
        await page.waitForSelector('.dwe-items[data-mode="list"]');
        await page.keyboard.press('Escape');
        await page.waitForSelector('.dwe-ch-drawer', { state: 'hidden' });
        assert.equal(await page.getAttribute('.dwe-items-button', 'aria-expanded'), 'false');
        assert.equal(await page.isVisible('.dwe-chapter'), true);

        // a full stash says so and keeps what was typed
        await page.click('.dwe-items-button');
        for (const name of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
            await page.click('.dwe-items-holder[data-holder="stash"] .dwe-items-box-add');
            await page.fill('.dwe-items-form [name="name"]', name);
            await page.click('.dwe-items-form [type="submit"]');
            await page.waitForSelector('.dwe-items[data-mode="list"]');
        }
        assert.equal(await page.locator('.dwe-items-holder[data-holder="stash"] .dwe-items-box-add').count(), 0, 'no + in a full stash');
        assert.match(await page.textContent('.dwe-items-holder[data-holder="stash"] .dwe-items-holder-count'), /8 of 8, full/);
        await page.click('.dwe-items-box:has-text("Burner phone")');
        await page.selectOption('.dwe-items-move [name="to"]', 'stash');
        await page.click('.dwe-items-move [type="submit"]');
        await page.waitForSelector('.dwe-items-form .dwe-confirm');
        assert.match(await page.textContent('.dwe-items-form .dwe-confirm'), /^The party stash is full\./);
        assert.equal(await page.inputValue('.dwe-items-form [name="name"]'), 'Burner phone');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('items: on a phone the panel takes the screen, four boxes to a row, and nothing scrolls sideways', { skip }, async () => {
    const t = await open({ phone: true });
    const { page, ids } = t;
    try {
        await waitKept(page, ids, { jack: ['1 Burner phone'], stash: [] });
        assert.equal(await page.locator('.dwe-ch-head .dwe-items-button').isVisible(), true);
        const head = await page.evaluate(() => { const h = document.querySelector('.dwe-ch-head').getBoundingClientRect(); const b = document.querySelector('.dwe-items-button').getBoundingClientRect(); return { inside: b.left >= h.left && b.right <= h.right, size: [Math.round(b.width), Math.round(b.height)] }; });
        assert.equal(head.inside, true);
        assert.ok(head.size[0] >= 40 && head.size[1] >= 40, 'big enough for a thumb');
        await page.click('.dwe-items-button');
        await page.waitForSelector('.dwe-items[data-mode="list"]');
        const shape = await page.evaluate(() => {
            const d = document.querySelector('.dwe-ch-drawer').getBoundingClientRect();
            const row = [...document.querySelectorAll('.dwe-items-holder:first-child .dwe-items-box')].slice(0, 5).map(b => b.getBoundingClientRect());
            const bar = document.getElementById('top-bar').getBoundingClientRect();
            return { drawer: [d.left, d.top - bar.bottom, d.width, d.bottom], sameRow: row.slice(0, 4).every(r => r.top === row[0].top), wraps: row[4].top > row[0].top, square: Math.abs(row[0].width - row[0].height) < 1, box: Math.round(row[0].width), sideways: document.documentElement.scrollWidth > innerWidth || document.querySelector('.dwe-ch-drawer-body').scrollWidth > document.querySelector('.dwe-ch-drawer-body').clientWidth };
        });
        assert.deepEqual(shape.drawer, [0, 0, 390, 760], 'the whole screen under SillyTavern\'s top bar');
        assert.equal(shape.sameRow && shape.wraps && shape.square, true);
        assert.ok(shape.box >= 70, `a box is ${shape.box}px wide`);
        assert.equal(shape.sideways, false);
        await page.click('.dwe-items-box-add');
        await page.waitForSelector('.dwe-items[data-mode="new"]');
        assert.equal(await page.evaluate(() => { const b = document.querySelector('.dwe-ch-drawer-body'); return b.scrollWidth > b.clientWidth; }), false, 'the form fits');
        await page.click('.dwe-ch-drawer-close');
        await page.waitForSelector('.dwe-ch-drawer', { state: 'hidden' });
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('items: Settings switches it off and on, and sets how the narrator and the packs behave', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await waitKept(page, ids, { jack: ['1 Burner phone'], stash: [] });
        const toSettings = async () => { await page.click('#dwe-d .dwe-d-button'); await page.click('.dwe-d-menu [data-do="settings"]'); await page.click('.dwe-set-row[data-section="play"]'); await page.waitForSelector('.dwe-items-setting'); };    // Settings is a list of sections: Items is in "Playing a chapter"
        const toChapter = async () => { await page.click('#dwe-d .dwe-d-button'); await page.click('.dwe-d-menu [data-do="back"]'); await page.waitForSelector('.dwe-chapter'); };
        await toSettings();
        assert.match(await page.textContent('.dwe-items-setting .dwe-setting-status'), /^On\. Each player character has a pack/);

        // sizes
        await page.click('[data-action="items-pack-24"]');
        assert.equal(await page.getAttribute('[data-action="items-pack-24"]', 'aria-pressed'), 'true');
        await page.click('[data-action="items-stash-4"]');
        assert.deepEqual(await page.evaluate(() => [settings.doomsWorldEngine.items.packSlots, settings.doomsWorldEngine.items.stashSlots]), [24, 4]);

        // the narrator may not change things: no rules, still told what is carried
        await page.click('[data-action="items-narrator"]');
        assert.match(await page.textContent('.dwe-items-setting .dwe-setting-status'), /^On, by hand only\./);
        await page.waitForFunction(() => prompts['dwe-item-rules'].text === '');
        assert.match(await page.evaluate(() => prompts['dwe-items'].text), /Burner phone/);
        await page.click('[data-action="items-narrator"]');
        await page.waitForFunction(() => prompts['dwe-item-rules'].text !== '');

        // off: nothing told, no button in the chapter, the tag still never shows as words
        await page.click('.dwe-items-setting [data-action="items-toggle"]');
        assert.match(await page.textContent('.dwe-items-setting .dwe-setting-status'), /^Switched off\./);
        assert.equal(await page.locator('[data-action="items-narrator"]').count(), 0);
        await page.waitForFunction(() => prompts['dwe-items'].text === '' && prompts['dwe-item-rules'].text === '');
        await toChapter();
        assert.equal(await page.locator('.dwe-items-button').count(), 0);
        assert.equal(await page.locator('.dwe-ch-messages').evaluate(el => el.textContent.includes('<items>')), false);

        // on again: the pack is as it was, with the new number of boxes
        await toSettings();
        await page.click('.dwe-items-setting [data-action="items-toggle"]');
        await page.waitForFunction(() => /Burner phone/.test(prompts['dwe-items'].text));
        await toChapter();
        await page.click('.dwe-items-button');
        await page.waitForSelector('.dwe-items[data-mode="list"]');
        assert.equal(await page.locator(`.dwe-items-holder[data-holder="${ids.jack}"] .dwe-items-box`).count(), 24);
        assert.equal(await page.locator('.dwe-items-holder[data-holder="stash"] .dwe-items-box').count(), 4);
        assert.deepEqual(await boxes(page, ids.jack), ['1 Burner phone']);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});
