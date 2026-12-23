/**
 * The D button on a page (src/dButton.js), over the stand-in SillyTavern
 * (test/support/standIn.mjs): its menu from SillyTavern's screen and from
 * inside the app, the way back from Settings, dragging it, switching it
 * off, and how it sits on a phone. Skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const OPENING = { name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped in nine days.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>', extra: {} };
const REPLY = 'Mara pushes off the wall and looks you over.\n\n<say name="Mara" mood="amusement">"Nine days of rain and you pick tonight?"</say> She flicks a chip between her fingers.\n\n<say name="Mara" mood="neutral">"The buyer is inside."</say>';

const PHONE = { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true };

async function open({ context = { viewport: { width: 1100, height: 800 } }, phone = false } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(context);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-d');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages: [OPENING] });
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

const D = '#dwe-d .dwe-d-button';
const offered = (page) => page.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].map(b => b.textContent));
const menuUp = (page) => page.evaluate(() => !document.querySelector('#dwe-d .dwe-d-menu').hidden);
const appUp = (page) => page.evaluate(() => document.body.classList.contains('dwe-open') && !!document.getElementById('dwe-root')?.isConnected);
const pick = (page, label) => page.click(`#dwe-d .dwe-d-item:has-text("${label}")`);
const OWN = 'Show SillyTavern\'s own screen';    // the menu's last line while the app is up
const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; }, sel);
const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
const place = (page) => page.evaluate(() => ({ side: document.getElementById('dwe-d').dataset.side, kept: JSON.parse(localStorage.getItem('dwe-d-place') || 'null') }));

/** Presses on the button, carries it to (x, y) and lets go. */
async function carry(page, x, y) {
    const from = await box(page, D);
    await page.mouse.move(from.left + from.width / 2, from.top + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.left + from.width / 2 - 20, from.top + from.height / 2 + 20, { steps: 3 });
    await page.mouse.move(x, y, { steps: 8 });
    await page.mouse.up();
}

test('the D button: from SillyTavern\'s screen it opens the app, or goes straight to the Workshop or Settings', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        assert.equal(await page.isVisible(D), true, 'it is there on SillyTavern\'s own screen');
        assert.equal(await page.getAttribute(D, 'aria-expanded'), 'false');
        assert.equal(await menuUp(page), false);

        await page.click(D);
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Workshop', 'Settings', 'Notifications']);
        assert.equal(await page.getAttribute(D, 'aria-expanded'), 'true');

        // a press anywhere else puts the menu away, and so does a second press on the button
        await page.mouse.click(300, 500);
        assert.equal(await menuUp(page), false);
        await page.click(D);
        await page.click(D);
        assert.equal(await menuUp(page), false);
        assert.equal(await appUp(page), false, 'nothing was opened by any of that');

        // with the app up, the Tab key reaches the app's own screen before it reaches the button
        await page.click('#dwe-menu-open');
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => !!document.activeElement.closest('#dwe-root')), true);
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Shift+Tab');
        assert.equal(await page.evaluate(() => !!document.activeElement.closest('#dwe-d')), true, 'and the button is the stop after its last');
        await page.click('#dwe-root .dwe-close');

        // straight to Settings
        await page.click(D);
        await pick(page, 'Settings');
        await page.waitForSelector('#dwe-root .dwe-title');
        assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Settings');
        assert.equal(await page.isVisible('#sheld'), false, 'SillyTavern is hidden underneath');
        assert.equal(await page.isVisible(D), true, 'the button stays up over the app');
        assert.equal(await page.evaluate(() => document.getElementById('dwe-d').inert), false, 'and can be used');
        await page.click('#dwe-root .dwe-set-row[data-section="phone"]');    // Settings is a list of sections: the D button's own switch is in "Phone and controls"
        assert.match(await page.textContent('#dwe-root .dwe-set-pane'), /The D button/);

        // it came from SillyTavern, so there is nowhere in the app to go back to
        await page.click(D);
        assert.deepEqual(await offered(page), ['Worlds', 'Workshop', 'Notifications', OWN]);

        // Escape puts the menu away and leaves the app up; the next Escape is the app's own
        await page.keyboard.press('Escape');
        assert.equal(await menuUp(page), false);
        assert.equal(await appUp(page), true, 'the app is still up');
        assert.equal(await page.evaluate(() => document.activeElement === document.querySelector('#dwe-d .dwe-d-button')), true, 'and the button has the keyboard again');
        await page.keyboard.press('Escape');
        assert.equal(await appUp(page), false);
        assert.equal(await page.isVisible('#sheld'), true);

        // "Open Dooms World Engine" shows the app where it was left; "Show SillyTavern's own screen" puts it away
        await page.click(D);
        await pick(page, 'Open Dooms World Engine');
        assert.equal(await appUp(page), true);
        assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Settings');
        await page.click('#dwe-root .dwe-tab:has-text("Worlds")');
        await page.click(D);
        assert.deepEqual(await offered(page), ['Workshop', 'Settings', 'Notifications', OWN]);
        await pick(page, OWN);
        assert.equal(await appUp(page), false);
        assert.equal(await page.isVisible('#sheld'), true);
        assert.equal(await page.isVisible(D), true);

        // straight to the Workshop: the app comes up on the Characters screen, which says that is what it is
        await page.click(D);
        await pick(page, 'Workshop');
        await page.waitForSelector('#dwe-root .dwe-title');
        assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Characters');
        assert.match(await page.textContent('#dwe-root .dwe-sub'), /^The Workshop: /);
        await page.waitForSelector('#dwe-root .dwe-item-open:has-text("Mara")');
        await page.click(D);
        assert.deepEqual(await offered(page), ['Worlds', 'Settings', 'Notifications', OWN]);
        await pick(page, OWN);

        // by keyboard: Enter opens the menu on its first choice, the arrows walk it
        await page.focus(D);
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Open Dooms World Engine');
        await page.keyboard.press('ArrowDown');
        assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Worlds', 'it was left in the Workshop, so the way to the top is offered too');
        await page.keyboard.press('ArrowDown');
        assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Workshop');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Open Dooms World Engine');
        await page.keyboard.press('ArrowUp');
        assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Notifications');
        await page.keyboard.press('ArrowUp');
        assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Settings');
        await page.keyboard.press('Enter');
        await page.waitForSelector('#dwe-root .dwe-title');
        assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Settings');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('the D button: Settings and the Workshop from inside a chapter, and back to the chapter while its reply is still being written', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await enterSeeded(page);
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        await page.evaluate(() => { window.opens = 0; const real = stctx.openCharacterChat; stctx.openCharacterChat = async (...a) => { window.opens++; return real(...a); }; });

        // a slow reply is on its way
        await page.evaluate((reply) => { replies.push(reply); pace.ms = 50; pace.chars = 2; }, REPLY);    // some five seconds of writing
        await page.fill('.dwe-ch-box', 'I shake the rain off.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => document.body.dataset.generating === 'true' && document.querySelectorAll('.dwe-ch-messages > .dwe-msg').length >= 3);

        await page.click(D);
        assert.deepEqual(await offered(page), ['Worlds', 'Workshop', 'Settings', 'Prompt viewer', 'Notifications', OWN]);
        await pick(page, 'Settings');
        await page.waitForSelector('#dwe-root .dwe-title');
        assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Settings');
        assert.equal(await page.locator('.dwe-chapter').count(), 0);

        // on to the Workshop from there: the way back is still to the chapter
        await page.click(D);
        assert.deepEqual(await offered(page), ['Worlds', 'Back to the chapter', 'Workshop', 'Prompt viewer', 'Notifications', OWN]);
        await pick(page, 'Workshop');
        await page.waitForSelector('#dwe-root .dwe-item-open:has-text("Mara")');
        assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Characters');
        await page.click('#dwe-root .dwe-item-open:has-text("Mara")');
        await page.waitForSelector('#dwe-root form.dwe-sheet');

        await page.click(D);
        assert.deepEqual(await offered(page), ['Worlds', 'Back to the chapter', 'Settings', 'Prompt viewer', 'Notifications', OWN]);
        await pick(page, 'Back to the chapter');
        await page.waitForSelector('.dwe-chapter');
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        assert.equal(await page.evaluate(() => document.body.dataset.generating), 'true', 'the reply was still being written all the while');

        await page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-send').hidden && !document.querySelector('.dwe-ch-busy'));
        assert.equal(await page.evaluate(() => stctx.chat.length), 3);
        assert.equal(await page.evaluate(() => stctx.chat[2].mes), REPLY, 'and it finished whole');
        assert.equal(await page.evaluate(() => [...document.querySelectorAll('.dwe-ch-messages > .dwe-msg:last-child .dwe-say .dwe-row-text')].map(e => e.textContent).join('|')), '"Nine days of rain and you pick tonight?"|"The buyer is inside."');
        assert.equal(await page.evaluate(() => window.opens), 0, 'the chat was never opened a second time');

        // once they have moved on by themselves, the way back is no longer offered
        await page.click(D);
        await pick(page, 'Settings');
        await page.click('#dwe-root .dwe-tab:has-text("Worlds")');
        await page.click(D);
        assert.deepEqual(await offered(page), ['Back to the chat', 'Workshop', 'Settings', 'Prompt viewer', 'Notifications', OWN], 'the chapter is still SillyTavern\'s chat: the menu leads back to it from any screen');
        await pick(page, 'Settings');
        await page.click(D);
        assert.deepEqual(await offered(page), ['Worlds', 'Back to the chat', 'Workshop', 'Prompt viewer', 'Notifications', OWN], 'from Worlds, "Worlds" is the way back: it is not offered twice');
        await pick(page, 'Worlds');
        await page.waitForSelector('#dwe-root .dwe-tab-here:has-text("Worlds")');
        assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Worlds');

        // from a character's sheet to Settings, and back to the sheet
        await page.click('#dwe-root .dwe-tab:has-text("Characters")');
        await page.click('#dwe-root .dwe-item-open:has-text("Jack")');
        await page.waitForSelector('#dwe-root form.dwe-sheet');
        await page.click(D);
        assert.deepEqual(await offered(page), ['Worlds', 'Back to the chat', 'Settings', 'Prompt viewer', 'Notifications', OWN]);
        await pick(page, 'Settings');
        await page.click(D);
        assert.deepEqual(await offered(page), ['Worlds', 'Back to the chat', 'Back to the character', 'Workshop', 'Prompt viewer', 'Notifications', OWN]);
        await pick(page, 'Back to the character');
        await page.waitForSelector('#dwe-root form.dwe-sheet');
        assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Jack');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('the D button: dragged to where it is wanted it stays there, and Settings switches it off', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        // where it starts: the right edge, a fifth of the way down, off the edge by a scrollbar's width
        const start = await box(page, D);
        assert.equal(Math.round(1100 - start.right), 18);
        assert.equal(Math.round(start.width), 40);
        assert.ok(start.top > 120 && start.top < 200, `a fifth of the way down (${start.top})`);
        assert.deepEqual(await place(page), { side: 'right', kept: null });

        // carried to the lower left: it comes to rest on the left edge at that height, and that was not a tap
        await carry(page, 200, 600);
        assert.equal(await menuUp(page), false, 'a drag does not open the menu');
        const left = await box(page, D);
        assert.equal(Math.round(left.left), 18);
        assert.ok(Math.abs(left.top + 20 - 600) < 3, `at the height it was let go (${left.top})`);
        const kept = await place(page);
        assert.equal(kept.side, 'left');
        assert.equal(kept.kept.side, 'left');
        assert.ok(kept.kept.y > 0.74 && kept.kept.y < 0.8, `kept as a part of the way down (${kept.kept.y})`);

        // a tap still works after a drag, and the menu opens towards the middle of the screen
        await page.click(D);
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Workshop', 'Settings', 'Notifications']);
        const menu = await box(page, '#dwe-d .dwe-d-menu');
        assert.ok(menu.left >= left.right && menu.bottom <= left.bottom + 1 && menu.top >= 0, 'beside the button, growing upwards');
        await page.keyboard.press('Escape');

        // a short wobble of the pointer is still a tap
        const at = await box(page, D);
        await page.mouse.move(at.left + 20, at.top + 20);
        await page.mouse.down();
        await page.mouse.move(at.left + 23, at.top + 22);
        await page.mouse.up();
        assert.equal(await menuUp(page), true);
        await page.keyboard.press('Escape');

        // it is there again after the page is loaded anew, and follows the screen when its size changes
        await page.reload();
        await page.waitForSelector('#dwe-d');
        const again = await box(page, D);
        assert.equal(Math.round(again.left), 18);
        assert.ok(Math.abs(again.top - left.top) < 2);
        await page.setViewportSize({ width: 1100, height: 400 });
        const short = await box(page, D);
        assert.ok(short.bottom <= 400 - 6 && short.top > 200, `still on the screen, as far down as before (${short.top})`);
        await page.setViewportSize({ width: 1100, height: 800 });

        // carried past the corner, it stops at the end of its travel
        await carry(page, 1099, 799);
        const corner = await box(page, D);
        assert.equal(Math.round(1100 - corner.right), 18);
        assert.equal(Math.round(800 - corner.bottom), 6);
        assert.deepEqual((await place(page)).kept, { side: 'right', y: 1 });

        // switched off in Settings: gone from both screens, and the setting is saved
        await page.click(D);
        await pick(page, 'Settings');
        await page.click('#dwe-root .dwe-set-row[data-section="phone"]');
        await page.waitForSelector('#dwe-root [data-action="d-toggle"]');
        assert.match(await page.textContent('#dwe-root'), /The D button\s*On\. A small D floats at the edge of the screen/);

        // to the other edge without a drag (on some phones a swipe in from the edge is the system's own), keeping its height
        assert.equal(await page.textContent('#dwe-root [data-action="d-side"]'), 'Move it to the left edge');
        await page.click('#dwe-root [data-action="d-side"]');
        assert.equal(Math.round((await box(page, D)).left), 18);
        assert.equal(Math.round(800 - (await box(page, D)).bottom), 6);
        assert.deepEqual((await place(page)).kept, { side: 'left', y: 1 });
        assert.equal(await page.textContent('#dwe-root [data-action="d-side"]'), 'Move it to the right edge');
        await page.click('#dwe-root [data-action="d-side"]');
        assert.deepEqual((await place(page)).kept, { side: 'right', y: 1 });
        assert.equal(Math.round(1100 - (await box(page, D)).right), 18);
        await page.click('#dwe-root [data-action="d-toggle"]');
        assert.equal(await page.isVisible(D), false);
        assert.match(await page.textContent('#dwe-root'), /Switched off\. From Doom Scroll, the ‹ at the top left leads to the story or to Worlds/);
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.dButton), { hidden: true });
        await page.click('#dwe-root .dwe-close');
        assert.equal(await page.isVisible(D), false, 'nor over SillyTavern');

        // the wand menu and the Settings tab are still the way in; switched on, it is back where it was
        await page.click('#dwe-menu-open');
        await page.click('#dwe-root .dwe-tab:has-text("Settings")');
        await page.click('#dwe-root .dwe-set-row[data-section="phone"]');
        await page.click('#dwe-root [data-action="d-toggle"]');
        assert.equal(await page.isVisible(D), true);
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.dButton), { hidden: false });
        assert.equal(Math.round(800 - (await box(page, D)).bottom), 6);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('the D button: on a phone it is a slim tab on the edge, clear of the app\'s own buttons', { skip }, async () => {
    const t = await open({ context: PHONE, phone: true });
    const { page } = t;
    try {
        // on the edge itself, and only as wide as the margin beside the words
        const face = await box(page, '#dwe-d .dwe-d-face');
        assert.equal(Math.round(face.right), 390);
        assert.equal(Math.round(face.width), 24);
        const hit = await box(page, D);
        assert.ok(hit.width >= 40 && hit.height >= 44, 'what a finger can hit is bigger than what is seen');

        // a tap opens the menu, and all of it is on the screen
        await page.tap(D);
        assert.deepEqual(await offered(page), ['Open Dooms World Engine', 'Workshop', 'Settings', 'Notifications']);
        const menu = await box(page, '#dwe-d .dwe-d-menu');
        assert.ok(menu.left >= 0 && menu.right <= face.left && menu.bottom <= 760, 'beside the tab, on the screen');
        await page.tap('#dwe-d .dwe-d-item:has-text("Settings")');
        await page.waitForSelector('#dwe-root .dwe-title');

        // on the top screens it sits clear of the close button and of the tabs
        for (const sel of ['#dwe-root .dwe-close', '#dwe-root .dwe-tabs']) assert.ok(apart(await box(page, '#dwe-d .dwe-d-face'), await box(page, sel)), `clear of ${sel}`);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'the page is no wider for it');

        // in a chapter: clear of the header's buttons and of the message box
        await page.tap('#dwe-root .dwe-tab:has-text("Worlds")');
        for (const name of ['Night City', 'Escrow', 'Jack', 'The deal']) await page.tap(`.dwe-item-open:has-text("${name}")`);
        await page.waitForSelector('.dwe-chapter');
        for (const sel of ['.dwe-ch-head', '.dwe-ch-compose']) assert.ok(apart(await box(page, '#dwe-d .dwe-d-face'), await box(page, sel)), `clear of ${sel}`);
        const words = await box(page, '.dwe-ch-messages .dwe-row-text');
        assert.ok(words.right <= (await box(page, '#dwe-d .dwe-d-face')).left + 12, 'it covers the margin, not the words');

        // carried to the left edge, the tab turns round and the menu opens the other way
        await carry(page, 40, 500);
        assert.equal((await place(page)).side, 'left');
        const turned = await box(page, '#dwe-d .dwe-d-face');
        assert.equal(Math.round(turned.left), 0);
        await page.tap(D);
        assert.deepEqual(await offered(page), ['Worlds', 'Workshop', 'Settings', 'Prompt viewer', 'Notifications', OWN]);
        const other = await box(page, '#dwe-d .dwe-d-menu');
        assert.ok(other.left >= turned.right && other.right <= 390);
        await page.tap('#dwe-d .dwe-d-item:has-text("Settings")');
        await page.tap(D);
        await page.tap('#dwe-d .dwe-d-item:has-text("Back to the chapter")');
        await page.waitForSelector('.dwe-chapter');

        // the smallest phones: the menu still fits
        await page.setViewportSize({ width: 320, height: 560 });
        await page.tap(D);
        const small = await box(page, '#dwe-d .dwe-d-menu');
        assert.ok(small.left >= 0 && small.right <= 320 && small.top >= 0 && small.bottom <= 560);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
