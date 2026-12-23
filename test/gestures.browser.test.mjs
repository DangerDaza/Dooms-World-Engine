/**
 * Touch gestures in a real browser, with a real finger as far as a test
 * can have one (touch events sent through the browser itself, so its own
 * scrolling, late clicks and touch-action rules all take part): a swipe
 * from the left brings Cast View in as the whole screen, a swipe from the
 * right brings the Atlas's page in, and three quick taps open the D
 * button's menu. Over the stand-in SillyTavern (test/support/standIn.mjs).
 * Skipped when Playwright isn't installed. The parts that need no page
 * are in test/gestures.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';
import { makeFinger } from './support/touch.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const now = 1;
const IDS = { jack: 'char_jack0001', mara: 'char_mara0001', rook: 'char_rook0001' };
const CHARACTERS = [
    { id: IDS.jack, name: 'Jack', kind: 'player', description: 'A courier who owes everyone.', color: '#7fb4ff', created: now, updated: now },
    { id: IDS.mara, name: 'Mara', kind: 'npc', pronouns: 'she/her', description: 'A fixer who has never once been early.', color: '#e0707c', created: now, updated: now },
    { id: IDS.rook, name: 'Rook', kind: 'npc', color: '#cfae3c', created: now, updated: now },
];
const say = (name, mood, line) => `<say name="${name}" mood="${mood}">"${line}"</say>`;
const scene = (time, place, ...cast) => `<scene>\nTime: ${time}\nWeather: Heavy rain\nPlace: ${place}\nCast:\n${cast.map(c => `- ${c}`).join('\n')}\n</scene>`;
const filler = Array.from({ length: 14 }, (_, i) => `The rain goes on, and the ${['gutters', 'lights', 'cars', 'voices'][i % 4]} with it, street after street.`).join('\n\n');
const OPENING = {
    name: 'Narrator', is_user: false, is_system: false, extra: {},
    mes: `The rain has not stopped in nine days.\n\n${filler}\n\n${say('Mara', 'annoyance', 'You\'re late, Jack.')}\n\n${say('Guard', 'neutral', 'Arms out.')}\n\n${scene('9:40 PM', 'Under the Kessler overpass', 'Mara | Mood: wary | Doing: checking the time | Wearing: grey raincoat | Thinks: He had better have it.', 'Guard | Mood: bored | Doing: scanning for weapons')}`,
};
const REPLY = `The door opens before either of you reaches it.\n\n${say('Rook', 'neutral', 'That him? He is smaller than you said.')}\n\n${say('Mara', 'amusement', 'He is faster than he looks.')}\n\n${scene('9:55 PM', 'The back room', 'Mara | Mood: amused | Doing: leaning on the door', 'Rook | Mood: unimpressed | Doing: watching Jack\'s hands')}`;

const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };
const DESK = { viewport: { width: 1280, height: 800 }, hasTouch: true };

async function open({ context = PHONE, settings = null, enter = true, finished = false, before = null } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const ctx = await browser.newContext(context);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-d', { state: 'attached' });
    if (context.isMobile) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages: [OPENING], characters: CHARACTERS });
    if (settings) await page.evaluate((s) => { Object.assign(window.settings.doomsWorldEngine, s); }, settings);
    if (finished) {
        await page.evaluate((id) => {
            const name = `dwe-world-${id}.json`;
            const world = JSON.parse(files[name]);
            const chapter = world.campaigns[0].stories[0].chapters[0];
            chapter.status = 'ended';
            chapter.endedAt = 2;
            files[name] = JSON.stringify(world);
        }, ids.world);
    }
    if (before) await page.evaluate(before);
    if (enter) { await enterSeeded(page); await page.waitForSelector('.dwe-cv'); }
    const finger = await makeFinger(page);
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close, ...finger };
}

const count = (page, sel) => page.locator(sel).count();
const settled = (page) => page.waitForTimeout(330);    // longer than a page takes to slide the rest of the way
const slide = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); return el ? el.dataset.slide || '' : null; }, sel);
const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }; }, sel);
const underBar = (page) => page.evaluate(() => Math.round(document.getElementById('top-bar').getBoundingClientRect().bottom));
const wide = (page) => page.evaluate(() => window.innerWidth);
const menuUp = (page) => page.evaluate(() => { const m = document.querySelector('#dwe-d .dwe-d-menu'); return !!m && !m.hidden; });
const cleared = (page) => page.evaluate(() => document.body.classList.contains('dwe-clear'));    // Doom Scroll with everything but the chat slid away (src/clearView.js)
const menuLines = (page) => page.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].map(b => b.textContent));
const onChapter = (page) => page.evaluate(() => !!document.querySelector('#dwe-root .dwe-chapter') && document.body.classList.contains('dwe-open'));
const told = (page, name) => page.evaluate((n) => { const c = document.querySelector(`.dwe-cv-here .dwe-cv-card[title="${n}"] .dwe-cv-told`); return c ? [...c.querySelectorAll('.dwe-cv-told-row')].map(r => `${r.querySelector('.dwe-cv-told-label').textContent}: ${r.querySelector('.dwe-cv-told-value').textContent}`) : null; }, name);
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-send').hidden && !document.querySelector('.dwe-ch-busy'));
/** A click as a phone sends it for a tap, after the finger is long gone: the click alone, with no press before it. */
const lateClick = (page, x, y) => page.evaluate(({ x, y }) => { document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y, detail: 1 })); }, { x, y });

test('gestures: a swipe from the left brings Cast View in as the whole screen, following the finger, and the swipe back puts it away', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        const row = await box(page, '.dwe-cv');
        const chat = await box(page, '.dwe-ch-scroll');
        assert.ok(row.top > 500, 'Cast View starts as the row above the message box');
        assert.equal(await slide(page, '.dwe-cv'), '');
        await page.evaluate(() => { document.querySelector('.dwe-cv-here .dwe-cv-card[title="Mara"]').dataset.kept = 'yes'; });

        // under the finger, part of the way
        await t.drag(60, 300, 220, 308, { hold: true });
        assert.equal(await slide(page, '.dwe-cv'), 'moving');
        const moving = await box(page, '.dwe-cv');
        assert.ok(moving.right > 100 && moving.right < 200, `it follows the finger: its edge is at ${moving.right}`);
        assert.equal(moving.top, await underBar(page), 'under SillyTavern\'s top bar');
        assert.deepEqual(await box(page, '.dwe-ch-scroll'), chat, 'the chat under it has not moved');
        assert.equal(await wide(page), 390, 'a page waiting off the edge does not make the screen any wider');
        await t.lift();
        await settled(page);

        // the whole screen, with a large card for each one here
        assert.equal(await slide(page, '.dwe-cv'), 'open');
        assert.deepEqual(await box(page, '.dwe-cv'), { left: 0, top: await underBar(page), right: 390, bottom: 760 });
        assert.equal(await page.textContent('.dwe-cv-title'), 'Cast View');
        assert.equal(await page.textContent('.dwe-cv-count'), '3 here');
        assert.deepEqual(await told(page, 'Mara'), ['Mood: wary', 'Doing: checking the time', 'Wearing: grey raincoat', 'Thinks: He had better have it.']);
        assert.deepEqual(await told(page, 'Guard'), ['Mood: bored', 'Doing: scanning for weapons']);
        assert.deepEqual(await told(page, 'Jack'), [], 'the tracker says nothing of the player\'s own character');
        assert.equal(await page.getAttribute('.dwe-cv-here .dwe-cv-card[title="Mara"]', 'data-kept'), 'yes', 'the same cards, changed in place');
        const facts = await page.evaluate(() => [...document.querySelectorAll('.dwe-cv-scene .dwe-cv-fact-value')].map(f => f.textContent));
        assert.deepEqual(facts, ['9:40 PM', 'Heavy rain', 'Under the Kessler overpass']);
        const card = await box(page, '.dwe-cv-here .dwe-cv-card[title="Mara"]');
        assert.ok(card.right - card.left > 340 && card.bottom - card.top >= 100, 'a card is as wide as the screen and tall enough for its picture');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the page never scrolls sideways');
        assert.deepEqual(await box(page, '.dwe-ch-scroll'), chat, 'and the chat is where it was, for when the page goes');

        // a card opens its sheet, as on the row; Escape closes the sheet, then the page
        await page.tap('.dwe-cv-here .dwe-cv-card[title="Mara"]');
        await page.waitForSelector('.dwe-cv-detail');
        assert.ok((await page.textContent('.dwe-cv-detail')).includes('A fixer who has never once been early.'));
        await page.keyboard.press('Escape');
        assert.equal(await count(page, '.dwe-cv-detail'), 0);
        assert.equal(await slide(page, '.dwe-cv'), 'open', 'the page stays for the first Escape');
        await page.keyboard.press('Escape');
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), '');
        assert.equal(await onChapter(page), true, 'and Escape never leads away from the chat');
        assert.deepEqual(await box(page, '.dwe-cv'), row, 'Cast View is the row again');
        assert.deepEqual(await told(page, 'Mara'), [], 'which has no room for what the tracker said');

        // further the same way does nothing; a swipe let go early falls back; the swipe back puts it away
        await t.drag(60, 300, 300, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), 'open');
        await t.drag(60, 300, 300, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), 'open', 'further to the right there is nothing');
        assert.equal(await slide(page, '.dwe-atlas'), '');
        await t.drag(300, 300, 262, 300, { steps: 4, ms: 60, rest: 200 });
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), 'open', 'let go early, it stays');
        await t.drag(300, 300, 80, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), '');
        assert.equal(await count(page, '.dwe-chapter[data-cv-full]'), 0);

        // ✕ puts it away as well
        await t.drag(60, 300, 300, 300);
        await settled(page);
        await page.tap('.dwe-cv-full-x');
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), '');

        // a short flick is enough
        await t.drag(100, 300, 160, 300, { steps: 3, ms: 8, rest: 0 });
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), 'open');
        assert.equal(await wide(page), 390);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('gestures: the whole-screen Cast View scrolls, and keeps step with a reply as it is written', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        // a reply is on its way while the page is brought in
        await page.evaluate((reply) => { replies.push(reply); pace.ms = 25; pace.chars = 6; }, REPLY);
        await page.fill('.dwe-ch-box', 'I hold my arms out.');
        await page.click('.dwe-ch-send');
        await t.drag(60, 300, 300, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), 'open');
        assert.notEqual(await page.evaluate(() => document.activeElement && document.activeElement.className), 'dwe-ch-box', 'the message box lost the focus, so a phone puts its keyboard away');
        await idle(page);
        await page.waitForFunction(() => document.querySelector('.dwe-cv-count').textContent === '3 here' && !!document.querySelector('.dwe-cv-here .dwe-cv-card[title="Rook"]'));
        assert.deepEqual(await told(page, 'Mara'), ['Mood: amused', 'Doing: leaning on the door', 'Wearing: grey raincoat', 'Thinks: He had better have it.'], 'what the newest block said, and what still stands from the one before');
        assert.deepEqual(await told(page, 'Rook'), ['Mood: unimpressed', 'Doing: watching Jack\'s hands']);
        assert.equal(await page.textContent('.dwe-cv-scene .dwe-cv-fact-value'), '9:55 PM');

        // it scrolls up and down under a finger, and that is not a swipe
        await page.setViewportSize({ width: 390, height: 420 });
        const before = await page.evaluate(() => document.querySelector('.dwe-cv-scroll').scrollTop);
        await t.drag(200, 330, 200, 150);
        await page.waitForTimeout(200);
        const after = await page.evaluate(() => document.querySelector('.dwe-cv-scroll').scrollTop);
        assert.ok(after > before, `it scrolled (${before} to ${after})`);
        assert.equal(await slide(page, '.dwe-cv'), 'open');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('gestures: a swipe from the right brings in the Atlas\'s page, which says it is not built yet', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        assert.equal(await slide(page, '.dwe-atlas'), '');
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.dwe-atlas')).display), 'none', 'away, it is not on the page at all');
        await t.drag(330, 300, 170, 304, { hold: true });
        assert.equal(await slide(page, '.dwe-atlas'), 'moving');
        const moving = await box(page, '.dwe-atlas');
        assert.ok(moving.left > 200 && moving.left < 300, `it follows the finger: its edge is at ${moving.left}`);
        assert.equal(await wide(page), 390, 'a page waiting off the right edge does not make the screen any wider');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'nor something that scrolls sideways');
        await t.lift();
        await settled(page);
        assert.equal(await slide(page, '.dwe-atlas'), 'open');
        assert.deepEqual(await box(page, '.dwe-atlas'), { left: 0, top: await underBar(page), right: 390, bottom: 760 });
        assert.equal(await wide(page), 390);
        const words = await page.textContent('.dwe-atlas');
        for (const word of ['Atlas', 'Not built yet', 'Night City', 'This is where the Atlas will be', 'swipe back to the right']) assert.ok(words.includes(word), `the page lacks "${word}"`);
        assert.equal(await slide(page, '.dwe-cv'), '', 'one page at a time');

        // further left there is nothing; the swipe back, ✕ and Escape each put it away
        await t.drag(330, 300, 100, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-atlas'), 'open');
        await t.drag(80, 300, 300, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-atlas'), '');
        assert.equal(await slide(page, '.dwe-cv'), '', 'the swipe that put it away did not bring the other in');

        await t.drag(330, 300, 100, 300);
        await settled(page);
        await page.tap('.dwe-atlas .dwe-side-x');
        await settled(page);
        assert.equal(await slide(page, '.dwe-atlas'), '');

        await t.drag(330, 300, 100, 300);
        await settled(page);
        await page.keyboard.press('Escape');
        await settled(page);
        assert.equal(await slide(page, '.dwe-atlas'), '');
        assert.equal(await onChapter(page), true);

        // straight from one page to the other takes two swipes: back to the chat, then on
        await t.drag(330, 300, 100, 300);
        await settled(page);
        await t.drag(80, 300, 300, 300);
        await settled(page);
        await t.drag(80, 300, 300, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-atlas'), '');
        assert.equal(await slide(page, '.dwe-cv'), 'open');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('gestures: a scroll, a swipe on the message box, a drawer or the D button bring nothing in, and leaving the chapter takes a page with it', { skip }, async () => {
    const t = await open();
    const { page } = t;
    const none = async (why) => {
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), '', why);
        assert.equal(await slide(page, '.dwe-atlas'), '', why);
    };
    try {
        // up and down is the chat's own scroll
        await page.evaluate(() => { document.querySelector('.dwe-ch-scroll').scrollTop = 0; });
        await t.drag(200, 400, 215, 200);
        await none('a scroll');
        assert.ok(await page.evaluate(() => document.querySelector('.dwe-ch-scroll').scrollTop) > 50, 'and the chat did scroll');
        await t.drag(200, 300, 300, 380);
        await none('a slanted drag');

        // the message box: a finger there moves the cursor
        const boxAt = await box(page, '.dwe-ch-box');
        await t.drag(boxAt.left + 20, boxAt.top + 12, boxAt.left + 200, boxAt.top + 12);
        await none('a swipe on the message box');

        // a finger that rested first is selecting words
        await t.tap(100, 300, { held: 650 });
        await page.evaluate(() => getSelection().removeAllRanges());
        await none('a long press');

        // a tool's drawer over the chat
        await page.click('.dwe-ch-tool[data-action^="quest"], .dwe-ch-tool[data-action^="items"]');
        await page.waitForSelector('.dwe-ch-drawer-open');
        await t.drag(60, 400, 300, 400);
        await none('a swipe on a drawer');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('.dwe-ch-drawer-open'));

        // the D button is dragged, not swiped from
        const d = await box(page, '#dwe-d .dwe-d-button');
        await t.drag(d.left + 6, d.top + 20, 120, d.top + 20);
        await none('a drag of the D button');
        assert.equal(await menuUp(page), false);

        // a page that is up when the chapter is left is gone when it is come back to
        await page.evaluate(() => { localStorage.removeItem('dwe-d-place'); });
        await t.drag(330, 300, 100, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-atlas'), 'open');
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d .dwe-d-item[data-do="settings"]');
        await page.waitForSelector('.dwe-set-rail');    // Settings: its list of sections
        await t.drag(60, 300, 300, 300);
        await settled(page);
        assert.equal(await count(page, '.dwe-side[data-slide]'), 0, 'no page on any screen but a chapter');
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d .dwe-d-item[data-do="back"]');
        await page.waitForSelector('.dwe-chapter .dwe-cv');
        await none('back in the chapter');
        await t.drag(60, 300, 300, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), 'open', 'and the swipes work as before');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('gestures: away from Doom Scroll three quick taps open the D button\'s menu, the last tap\'s own click presses nothing, and three more put it away', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        // in Doom Scroll three taps clear the screen (test/clearView.browser.test.mjs), so this is over SillyTavern's own screen
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d .dwe-d-item[data-do="own"]');
        await page.waitForFunction(() => !document.body.classList.contains('dwe-open'));
        // where a line of the menu will come up under the finger
        await page.click('#dwe-d .dwe-d-button');
        const line = await box(page, '#dwe-d .dwe-d-item[data-do="workshop"]');
        await page.click('#dwe-d .dwe-d-button');
        assert.equal(await menuUp(page), false);
        const x = line.left + 40;
        const y = Math.round((line.top + line.bottom) / 2);

        // two taps are not three
        await t.tap(x, y);
        await page.waitForTimeout(70);
        await t.tap(x, y);
        await page.waitForTimeout(600);
        assert.equal(await menuUp(page), false);

        await t.knock(x, y);
        assert.equal(await menuUp(page), true);
        assert.ok((await menuLines(page)).includes('Workshop'));
        await lateClick(page, x, y);    // a phone's click for the third tap, arriving now
        await page.waitForTimeout(450);
        await lateClick(page, x, y);    // or only now, when the menu can be pressed
        await page.waitForTimeout(100);
        assert.equal(await menuUp(page), true, 'the tap that opened the menu pressed no line of it');
        assert.equal(await page.evaluate(() => document.body.classList.contains('dwe-open')), false, 'SillyTavern\'s own screen is still up');
        assert.equal(await count(page, '.dwe-cv-detail, .dwe-ch-drawer-open'), 0, 'and nothing under it');

        // a moment later the same line is pressed like any other
        await page.waitForTimeout(700);
        await page.tap('#dwe-d .dwe-d-item[data-do="workshop"]');
        await page.waitForSelector('.dwe-roster, .dwe-tiles, [data-roster-part]');
        assert.equal(await menuUp(page), false);

        // on any screen of ours, and three more put it away
        await t.knock(200, 500);
        assert.equal(await menuUp(page), true);
        assert.equal(await cleared(page), false, 'nothing is cleared away from Doom Scroll');
        await page.waitForTimeout(500);
        await t.knock(200, 500);
        await page.waitForTimeout(100);
        assert.equal(await menuUp(page), false, 'the first of them put it away, and the third did not bring it back');
        await page.waitForTimeout(1600);
        await t.knock(200, 500);
        assert.equal(await menuUp(page), true, 'later it opens again');
        await page.keyboard.press('Escape');
        assert.equal(await menuUp(page), false);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('gestures: taps on a button or a text box are their own business, slow taps and taps apart are not a triple tap, and a mouse never is', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        const send = await box(page, '.dwe-ch-send');
        await t.knock(send.left + 20, send.top + 12);
        await page.waitForTimeout(150);
        assert.equal(await cleared(page), false, 'three taps on a button press the button, and clear nothing');

        const crumb = await box(page, '.dwe-ch-head');
        await page.evaluate(() => { for (const b of document.querySelectorAll('.dwe-ch-head [data-action]')) b.dataset.was = b.dataset.action; });
        const tool = await box(page, '.dwe-cv-toggle');
        await t.knock(tool.left + 12, tool.top + 12);
        await page.waitForTimeout(150);
        assert.equal(await cleared(page), false, 'and on a button in the header');
        assert.ok(crumb.top >= 0);

        const boxAt = await box(page, '.dwe-ch-box');
        await t.knock(boxAt.left + 30, boxAt.top + 12);
        await page.waitForTimeout(150);
        assert.equal(await cleared(page), false, 'three taps in the message box put the cursor there');
        await page.evaluate(() => document.activeElement && document.activeElement.blur());

        // too slow
        for (let i = 0; i < 3; i++) { await t.tap(200, 250); await page.waitForTimeout(520); }
        assert.equal(await cleared(page), false);
        // too far apart
        for (const x of [80, 200, 320]) { await t.tap(x, 250); await page.waitForTimeout(70); }
        await page.waitForTimeout(150);
        assert.equal(await cleared(page), false);
        // a mouse
        await page.mouse.click(200, 250, { clickCount: 3 });
        await page.waitForTimeout(150);
        assert.equal(await cleared(page), false, 'three clicks select words');
        await page.evaluate(() => getSelection().removeAllRanges());

        // and after all that, a real one still works
        await page.waitForTimeout(500);
        await t.knock(200, 250);
        assert.equal(await cleared(page), true);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('gestures: the triple tap works over SillyTavern\'s own screen, and with the D button switched off', { skip }, async () => {
    const t = await open({ enter: false });
    const { page } = t;
    try {
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d .dwe-d-item[data-do="settings"]');
        await page.click('#dwe-root .dwe-set-row[data-section="phone"]');    // Settings is a list of sections: the D button is in "Phone and controls"
        await page.click('#dwe-root [data-action="d-toggle"]');
        await page.click('#dwe-root .dwe-close');
        await page.waitForFunction(() => !document.body.classList.contains('dwe-open'));
        assert.equal(await page.evaluate(() => document.getElementById('dwe-d').hidden), true, 'the D button is switched off');
        const spot = await page.evaluate(() => {
            for (let y = 120; y < 700; y += 40) {
                const el = document.elementFromPoint(200, y);
                if (el && !el.closest('button, a, input, textarea, select, .menu_button, .interactable, [data-action]') && getComputedStyle(el).cursor !== 'pointer') return y;
            }
            return 0;
        });
        assert.ok(spot, 'somewhere on SillyTavern\'s screen that is not pressed');
        await t.knock(200, spot);
        assert.equal(await menuUp(page), true);
        assert.deepEqual((await menuLines(page)).slice(0, 1), ['Open Dooms World Engine']);
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#dwe-d .dwe-d-button')).display), 'none', 'the menu alone: the button stays switched off');
        const menu = await box(page, '#dwe-d .dwe-d-menu');
        assert.ok(menu.left >= 0 && menu.right <= 390 && menu.top >= 0 && menu.bottom <= 760, 'and all of it is on the screen');

        // a press elsewhere puts all of it away again
        await page.waitForTimeout(450);
        await page.mouse.click(40, 700);
        assert.equal(await menuUp(page), false);
        assert.equal(await page.evaluate(() => document.getElementById('dwe-d').hidden), true);

        // a line of it leads where it says
        await page.waitForTimeout(1600);
        await t.knock(200, spot);
        await page.waitForTimeout(1100);
        await page.tap('#dwe-d .dwe-d-item[data-do="open"]');
        await page.waitForSelector('#dwe-root .dwe-screen, #dwe-root main');
        assert.equal(await page.evaluate(() => document.body.classList.contains('dwe-open')), true);
        assert.equal(await page.evaluate(() => document.getElementById('dwe-d').hidden), true, 'and the button is still off');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('gestures: Settings switches the triple tap and the swipes off and on, each by itself', { skip }, async () => {
    const t = await open();
    const { page } = t;
    const toSettings = async () => { await page.click('#dwe-d .dwe-d-button'); await page.click('#dwe-d .dwe-d-item[data-do="settings"]'); await page.click('.dwe-set-row[data-section="phone"]'); await page.waitForSelector('.dwe-setting-knock'); };    // Settings is a list of sections: the gestures are in "Phone and controls"
    const toChapter = async () => { await page.click('#dwe-d .dwe-d-button'); await page.click('#dwe-d .dwe-d-item[data-do="back"]'); await page.waitForSelector('.dwe-chapter .dwe-cv'); };
    const kept = () => page.evaluate(() => settings.doomsWorldEngine.gestures);
    try {
        await toSettings();
        assert.match(await page.textContent('.dwe-setting-knock .dwe-setting-status'), /^On\. In Doom Scroll, three quick taps on one spot slide everything but the chat away/);
        assert.match(await page.textContent('.dwe-setting-swipes .dwe-setting-status'), /^On\. In a chapter on a phone/);
        await page.click('[data-action="gesture-knock"]');
        assert.match(await page.textContent('.dwe-setting-knock .dwe-setting-status'), /^Switched off/);
        assert.equal(await page.textContent('[data-action="gesture-knock"]'), 'Switch on');
        assert.deepEqual(await kept(), { knock: false, swipes: true, back: true, inChat: 'stay' });
        await t.knock(200, 120);
        await page.waitForTimeout(150);
        assert.equal(await menuUp(page), false, 'switched off, three taps do nothing');

        await toChapter();
        await t.drag(60, 300, 300, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), 'open', 'the swipes have a switch of their own');
        await page.tap('.dwe-cv-full-x');
        await settled(page);

        await toSettings();
        await page.click('[data-action="gesture-swipes"]');
        await page.click('[data-action="gesture-knock"]');
        assert.match(await page.textContent('.dwe-setting-swipes .dwe-setting-status'), /^Switched off/);
        assert.deepEqual(await kept(), { knock: true, swipes: false, back: true, inChat: 'stay' });
        await toChapter();
        await t.drag(60, 300, 300, 300);
        await t.drag(330, 300, 100, 300);
        await settled(page);
        assert.equal(await count(page, '.dwe-side[data-slide]'), 0, 'switched off, a swipe brings nothing in');
        await t.knock(200, 300);
        await page.waitForFunction(() => document.body.classList.contains('dwe-clear'));    // and the triple tap is back: in Doom Scroll it clears the screen
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('gestures: on a wide screen a swipe brings nothing in, and a finished chapter has both pages', { skip }, async () => {
    const wide = await open({ context: DESK });
    try {
        const { page } = wide;
        const column = await box(page, '.dwe-cv');
        await wide.drag(500, 400, 900, 400);
        await wide.drag(900, 400, 500, 400);
        await settled(page);
        assert.equal(await count(page, '.dwe-side[data-slide]'), 0);
        assert.deepEqual(await box(page, '.dwe-cv'), column, 'Cast View stays the column beside the chat');
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.dwe-cv-full-x')).display), 'none', 'with no ✕ of the page\'s');
        await wide.knock(700, 400);
        assert.equal(await cleared(page), true, 'a touch screen of any width has the triple tap');
        assert.deepEqual(wide.errors, []);
    } finally { await wide.close(); }

    const read = await open({ finished: true });
    try {
        const { page } = read;
        await page.waitForSelector('.dwe-chapter');
        await read.drag(60, 300, 300, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), 'open');
        assert.equal(await page.textContent('.dwe-cv-title'), 'In this chapter');
        await read.drag(300, 300, 60, 300);
        await settled(page);
        await read.drag(330, 300, 100, 300);
        await settled(page);
        assert.equal(await slide(page, '.dwe-atlas'), 'open');
        assert.deepEqual(read.errors, []);
    } finally { await read.close(); }
});

test('gestures: an ordinary SillyTavern chat in Doom Scroll has no side pages, and keeps the triple tap', { skip }, async () => {
    const t = await open({ enter: false });
    const { page } = t;
    try {
        await page.evaluate(async () => {
            chats['Seraphina - forest'] = [{ user_name: 'Dazia', character_name: 'Seraphina', chat_metadata: {} }, { name: 'Seraphina', is_user: false, is_system: false, mes: 'The forest is quiet tonight.\n\n"You are safe here," she says.', extra: {} }];
            stctx.characterId = '0';
            await stctx.openCharacterChat('Seraphina - forest');
        });
        await page.waitForSelector('#dwe-root .dwe-chapter.dwe-ch-ordinary .dwe-ch-box');
        assert.equal(await count(page, '.dwe-atlas, .dwe-cv'), 0, 'none of a chapter\'s tools');
        await t.drag(60, 300, 300, 300);
        await t.drag(330, 300, 100, 300);
        await settled(page);
        assert.equal(await count(page, '.dwe-side'), 0);
        await t.knock(200, 400);
        assert.equal(await cleared(page), true, 'it is Doom Scroll, and three taps clear it as they clear a chapter');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
