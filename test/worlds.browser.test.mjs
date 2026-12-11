/**
 * The Worlds screen in a real browser, over the stand-in SillyTavern
 * (test/support/standIn.mjs): the row of spheres, moving through it with
 * the arrows, the keyboard and a finger, and making, changing and deleting
 * a world. Skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { serveStandIn, ROOT } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;    // 2 for pictures meant to be looked at
const shot = async (page, name) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(ROOT, 'test', `out-${name}.png`) }); };    // after the app has faded in

/** Worlds put straight into the stand-in's files and index, newest first: [name, look] where look may be left out (an old world). */
async function seed(page, worlds) {
    await page.evaluate((list) => {
        const index = [];
        list.forEach(([name, look], i) => {
            const id = `w_seeded${String(i).padStart(4, '0')}`;
            const updatedAt = Date.now() - i * 86400000;
            window.files[`dwe-world-${id}.json`] = JSON.stringify({ v: 1, id, name, ...(look || {}), about: '', lorebooks: [], createdAt: 1, updatedAt, campaigns: [], openings: [] });
            index.push({ id, name, updatedAt, campaigns: 0, stories: 0, chapters: 0, ...(look || {}) });
        });
        window.settings.doomsWorldEngine = { ...(window.settings.doomsWorldEngine || {}), worlds: index };
    }, worlds);
}

async function open({ worlds = [], phone = false, viewport = { width: 1280, height: 800 }, reducedMotion = null } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const context = await browser.newContext(phone
        ? { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: Math.max(2, SCALE) }
        : { viewport, deviceScaleFactor: SCALE, ...(reducedMotion ? { reducedMotion } : {}) });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open', { state: 'attached' });
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    if (worlds.length) await seed(page, worlds);
    await page.evaluate(() => document.getElementById('dwe-menu-open').click());
    await page.waitForSelector('.dwe-slides');
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, close };
}

/** A finger put down at `from`, dragged `dx` sideways in `steps` moves, and lifted. */
async function swipe(page, cdp, from, dx, steps) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
    for (let i = 1; i <= steps; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + dx * i / steps, y: from.y }] });
        await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** The name under the sphere in the middle. */
const middle = (page) => page.evaluate(() => document.querySelector('.dwe-slide-here .dwe-slide-name').textContent);
const untilMiddle = (page, name) => page.waitForFunction((n) => {
    const here = document.querySelector('.dwe-slide-here');
    if (!here || here.querySelector('.dwe-slide-name').textContent !== n) return false;
    const row = document.querySelector('.dwe-slides').getBoundingClientRect();
    const box = here.getBoundingClientRect();
    return Math.abs((box.left + box.width / 2) - (row.left + row.width / 2)) < 2;    // and it has come to rest there
}, name);
const names = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-slide .dwe-slide-name')].map(e => e.textContent));
const worldFiles = (page) => page.evaluate(() => Object.keys(files).filter(n => n.startsWith('dwe-world-')).map(n => JSON.parse(files[n])));
/** Which spheres have movement, by the name under them: { running: [...], paused: [...] }. */
const moving = (page) => page.evaluate(() => {
    const out = { running: new Set(), paused: new Set() };
    for (const a of document.getAnimations()) {
        const el = a.effect && a.effect.target;
        if (!el || !el.classList.contains('dwe-orb-move')) continue;
        out[a.playState === 'running' ? 'running' : 'paused'].add(el.closest('.dwe-slide').querySelector('.dwe-slide-name').textContent);
    }
    return { running: [...out.running], paused: [...out.paused].sort() };
});

test('worlds: an empty row, then a new world with a kind, colours and shapes of its own', { skip }, async () => {
    const { page, errors, close } = await open();
    try {
        assert.match(await page.textContent('.dwe-worlds-panel'), /No worlds yet\. Make your first one\./);
        assert.deepEqual(await names(page), ['New world']);
        assert.equal(await page.locator('.dwe-slide-here.dwe-slide-new').count(), 1, 'the empty sphere stands in the middle');
        assert.equal(await page.isDisabled('.dwe-worlds-prev') && await page.isDisabled('.dwe-worlds-next'), true, 'nowhere to go yet');

        // The form: the empty sphere shows what is being chosen
        await page.click('text=+ New world');
        await page.waitForSelector('.dwe-world-form');
        assert.equal(await page.evaluate(() => document.activeElement.name), 'name', 'ready to type the name');
        await page.waitForSelector('.dwe-slide-new .dwe-orb-planet');
        const row = await page.evaluateHandle(() => document.querySelector('.dwe-slides'));
        await page.click('label.dwe-kind:has-text("City")');
        await page.waitForSelector('.dwe-slide-new .dwe-orb-city');
        assert.match(await page.textContent('.dwe-kind-hint'), /city/i);
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dwe-colours input')].map(i => [i.value, i.checked])), [['neon', true], ['amber', false], ['acid', false], ['crimson', false], ['gaslight', false], ['frost', false]]);
        const neon = await page.innerHTML('.dwe-slide-new .dwe-orb');
        await page.click('label.dwe-colour:has-text("Amber")');
        await page.waitForFunction((was) => document.querySelector('.dwe-slide-new .dwe-orb').innerHTML !== was, neon);
        const amber = await page.innerHTML('.dwe-slide-new .dwe-orb');
        assert.match(amber, /#ffb347/, 'the sphere wears the colours chosen');
        const seedBefore = await page.inputValue('.dwe-world-form [name=seed]');
        await page.click('text=Shuffle');
        await page.waitForFunction((was) => document.querySelector('.dwe-world-form [name=seed]').value !== was, seedBefore);
        const seed = Number(await page.inputValue('.dwe-world-form [name=seed]'));
        assert.notEqual(await page.innerHTML('.dwe-slide-new .dwe-orb'), amber, 'and other shapes after a shuffle');
        assert.equal(await page.evaluate((r) => r === document.querySelector('.dwe-slides'), row), true, 'the row was never drawn again for any of that');
        await shot(page, 'worlds-new');

        await page.fill('.dwe-world-form [name=name]', 'Night City');
        await page.keyboard.press('Enter');
        await untilMiddle(page, 'Night City');
        const [file] = await worldFiles(page);
        assert.deepEqual([file.name, file.type, file.colours, file.seed], ['Night City', 'city', 'amber', seed]);
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.worlds.map(w => [w.name, w.type, w.colours, w.seed])), [['Night City', 'city', 'amber', seed]], 'the index says how to draw it without opening the file');
        assert.deepEqual(await names(page), ['New world', 'Night City']);
        assert.equal(await page.locator('.dwe-slide-here .dwe-orb-city').count(), 1);
        assert.equal(await page.locator('.dwe-slide-new .dwe-orb-empty').count(), 1, 'the empty sphere is empty again');
        assert.equal(await page.locator('.dwe-world-form').count(), 0);
        assert.match(await page.textContent('.dwe-worlds-meta'), /0 campaigns · 0 stories · 0 chapters · changed today/);

        // Cancel gives a new world up and goes back to where the row was
        await page.click('.dwe-slide-new .dwe-slide-open');
        await page.waitForSelector('.dwe-world-form');
        await untilMiddle(page, 'New world');
        await page.keyboard.press('Escape');
        await untilMiddle(page, 'Night City');
        assert.equal(await page.locator('.dwe-world-form').count(), 0);
        assert.equal((await worldFiles(page)).length, 1);
        assert.equal(await page.locator('.dwe-slide-new .dwe-orb-empty').count(), 1);

        // A world made by just typing a name and pressing Enter is a planet
        await page.click('text=+ New world');
        await page.fill('.dwe-input', 'The Eld');
        await page.keyboard.press('Enter');
        await untilMiddle(page, 'The Eld');
        assert.equal(await page.locator('.dwe-slide-here .dwe-orb-planet').count(), 1);
        assert.equal((await worldFiles(page)).find(w => w.name === 'The Eld').type, 'planet');
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('worlds: arrows, keys and clicks move the row; the middle sphere opens; edit and delete', { skip }, async () => {
    const { page, errors, close } = await open({ worlds: [
        ['The Eld', { type: 'planet', colours: 'green', seed: 11 }],
        ['Night City', { type: 'city', colours: 'neon', seed: 12 }],
        ['The Hollow Court', { type: 'realm', colours: 'arcane', seed: 13 }],
        ['Bloodwine', null],    // saved before there were kinds
    ] });
    try {
        await untilMiddle(page, 'The Eld');
        assert.deepEqual(await names(page), ['New world', 'The Eld', 'Night City', 'The Hollow Court', 'Bloodwine']);
        assert.equal(await page.locator('.dwe-slide[data-id="w_seeded0003"] .dwe-orb-planet').count(), 1, 'an old world is a planet');
        assert.equal(await page.textContent('.dwe-slide[data-id="w_seeded0003"] .dwe-slide-kind'), 'Planet');
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.dwe-slide-here .dwe-slide-open')).cursor), 'pointer');

        // Only the sphere in the middle moves; its neighbours wait where they are
        assert.deepEqual(await moving(page), { running: ['The Eld'], paused: ['New world', 'Night City', 'The Hollow Court'].filter(n => n !== 'New world').sort() });

        // The arrows at the sides of the screen
        const arrows = await page.evaluate(() => ['.dwe-worlds-prev', '.dwe-worlds-next'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(innerWidth - r.right)]; }));
        assert.ok(arrows[0][0] < 40 && arrows[1][1] < 40, `the arrows sit at the edges of the screen (${JSON.stringify(arrows)})`);
        await page.click('.dwe-worlds-next');
        await untilMiddle(page, 'Night City');
        assert.match(await page.textContent('.dwe-worlds-meta'), /changed yesterday/);
        assert.deepEqual((await moving(page)).running, ['Night City']);
        await page.click('.dwe-worlds-prev');
        await untilMiddle(page, 'The Eld');

        // The arrow keys, Home and End
        await page.keyboard.press('ArrowRight');
        await untilMiddle(page, 'Night City');
        await page.keyboard.press('End');
        await untilMiddle(page, 'Bloodwine');
        assert.equal(await page.isDisabled('.dwe-worlds-next'), true);
        await page.keyboard.press('Home');
        await untilMiddle(page, 'New world');
        assert.equal(await page.isDisabled('.dwe-worlds-prev'), true);
        assert.match(await page.textContent('.dwe-worlds-panel'), /A new world starts here/);
        await page.keyboard.press('ArrowRight');
        await untilMiddle(page, 'The Eld');

        // A sphere at the side comes to the middle when clicked; the one in the middle opens
        const row = await page.evaluateHandle(() => document.querySelector('.dwe-slides'));
        await page.click('.dwe-slide-open:has-text("The Hollow Court")');
        await untilMiddle(page, 'The Hollow Court');
        assert.equal(await page.locator('.dwe-slides').count(), 1, 'still on the Worlds screen');
        await page.click('.dwe-slide-open:has-text("The Hollow Court")');
        await page.waitForSelector('text=No campaigns in this world yet.');
        assert.equal(await page.textContent('.dwe-crumb-here'), 'The Hollow Court');
        await page.click('.dwe-crumb:has-text("Worlds")');
        await untilMiddle(page, 'The Hollow Court');

        // Enter on a sphere opens it, wherever it stands; the arrow keys take the focus with them
        await page.focus('.dwe-slide-open:has-text("The Hollow Court")');
        await page.keyboard.press('ArrowLeft');
        await untilMiddle(page, 'Night City');
        assert.equal(await page.evaluate(() => document.activeElement.textContent.includes('Night City')), true);
        await page.keyboard.press('Enter');
        await page.waitForSelector('.dwe-crumb-here:has-text("Night City")');
        await page.click('.dwe-brand');
        await untilMiddle(page, 'Night City');

        // The Open button does the same
        await page.click('.dwe-worlds-tools >> text=Open');
        await page.waitForSelector('.dwe-crumb-here:has-text("Night City")');
        await page.click('.dwe-crumb:has-text("Worlds")');
        await untilMiddle(page, 'Night City');

        // Edit: another kind, other colours, another name
        const kept = await page.evaluateHandle(() => document.querySelector('.dwe-slides'));
        await page.click('.dwe-worlds-tools >> text=Edit');
        await page.waitForSelector('.dwe-world-form');
        assert.equal(await page.inputValue('.dwe-world-form [name=name]'), 'Night City');
        assert.equal(await page.isChecked('.dwe-kind input[value=city]') && await page.isChecked('.dwe-colours input[value=neon]'), true);
        assert.equal(await page.evaluate((r) => r === document.querySelector('.dwe-slides'), kept), true, 'opening the form leaves the row standing');
        await page.click('label.dwe-kind:has-text("Land")');
        await page.waitForSelector('.dwe-slide-here .dwe-orb-land');
        await page.click('label.dwe-colour:has-text("Winter")');
        await page.click('text=Cancel');
        await page.waitForSelector('.dwe-slide-here .dwe-orb-city');
        assert.equal((await worldFiles(page)).find(w => w.name === 'Night City').type, 'city', 'Cancel changed nothing');
        await page.click('.dwe-worlds-tools >> text=Edit');
        await page.click('label.dwe-kind:has-text("Land")');
        await page.click('label.dwe-colour:has-text("Winter")');
        await page.fill('.dwe-world-form [name=name]', 'Frosthold');
        await page.click('.dwe-world-form >> text=Save');
        await untilMiddle(page, 'Frosthold');
        const saved = (await worldFiles(page)).find(w => w.id === 'w_seeded0001');
        assert.deepEqual([saved.name, saved.type, saved.colours, saved.seed], ['Frosthold', 'land', 'winter', 12]);
        assert.equal(await page.locator('.dwe-slide-here .dwe-orb-land').count(), 1);
        assert.equal(await page.textContent('.dwe-slide-here .dwe-slide-kind'), 'Land');
        assert.equal((await names(page))[1], 'Frosthold', 'what changed last comes first');
        await shot(page, 'worlds');

        // Delete asks first
        await page.click('.dwe-worlds-tools >> text=Delete');
        await page.waitForSelector('text=Delete "Frosthold" and everything in it?');
        await page.click('text=Keep');
        await page.waitForSelector('.dwe-worlds-meta');
        assert.equal((await worldFiles(page)).length, 4);
        await page.click('.dwe-worlds-tools >> text=Delete');
        await page.click('.dwe-btn-danger');
        await untilMiddle(page, 'The Eld');
        assert.deepEqual(await names(page), ['New world', 'The Eld', 'The Hollow Court', 'Bloodwine']);
        assert.equal((await worldFiles(page)).some(w => w.name === 'Frosthold'), false, 'its file is gone');

        // Putting the app away and bringing it back keeps the place in the row
        await page.keyboard.press('ArrowRight');
        await untilMiddle(page, 'The Hollow Court');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('#dwe-root').count(), 0);
        await page.keyboard.press('ArrowRight');    // nothing of ours listens while it is away
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await untilMiddle(page, 'The Hollow Court');
        assert.deepEqual((await moving(page)).running, ['The Hollow Court']);
        void row;
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('worlds: on a phone the row is swiped, the next world shows at the edge, and a long row is drawn as it comes', { skip }, async () => {
    const many = Array.from({ length: 14 }, (_, i) => [`World ${i + 1}`, { type: ['planet', 'city', 'realm', 'land', 'station'][i % 5], colours: '', seed: 100 + i }]);
    const { page, errors, close } = await open({ phone: true, worlds: many });
    try {
        await untilMiddle(page, 'World 1');
        assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('dwe-root')).touchAction), 'pan-y');
        assert.equal(await page.evaluate(() => getComputedStyle(document.body).touchAction), 'none', 'as SillyTavern has it on a phone');

        // The sphere fits the screen, and its neighbours show at the edges
        const boxes = await page.evaluate(() => {
            const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width }; };
            return { here: box('.dwe-slide-here .dwe-orb'), next: box('.dwe-slide-here + .dwe-slide .dwe-orb'), screen: innerWidth };
        });
        assert.ok(boxes.here.left > 40 && boxes.here.right < boxes.screen - 40, `the middle sphere is whole (${JSON.stringify(boxes.here)})`);
        assert.ok(boxes.next.left < boxes.screen - 24, `the next sphere shows at the edge (${JSON.stringify(boxes.next)})`);
        assert.ok(boxes.next.width < boxes.here.width * 0.85, 'and is smaller');

        // Far spheres wait as plain balls until the row brings them near
        assert.equal(await page.locator('.dwe-slide .dwe-orb').count(), 15);
        assert.equal(await page.locator('.dwe-slide [data-rest]').count(), 10);
        await shot(page, 'worlds-phone');

        // A swipe with a finger moves the row, though SillyTavern has touch scrolling off on the body
        const cdp = await page.context().newCDPSession(page);
        const at = await page.evaluate(() => { const r = document.querySelector('.dwe-slide-here .dwe-orb').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
        await swipe(page, cdp, { x: at.x + 60, y: at.y }, -200, 20);
        await untilMiddle(page, 'World 2');
        for (let i = 0; i < 3; i++) {    // and quick ones carry it further along
            const before = await middle(page);
            await swipe(page, cdp, { x: 320, y: at.y }, -300, 5);
            await page.waitForFunction((b) => document.querySelector('.dwe-slide-here .dwe-slide-name').textContent !== b, before);
            await page.waitForTimeout(500);
        }
        const reached = await middle(page);
        await untilMiddle(page, reached);
        assert.ok(Number(reached.split(' ')[1]) >= 5, `swipes go several worlds along (${reached})`);
        assert.ok(await page.locator('.dwe-slide [data-rest]').count() < 10, 'and the spheres it reached were drawn');
        assert.equal(await page.locator('.dwe-slide-here [data-rest]').count(), 0);
        assert.equal((await moving(page)).running.join(), reached);

        // A tap on the sphere at the side brings it to the middle; a tap on the middle one opens it
        const next = `World ${Number(reached.split(' ')[1]) + 1}`;
        const side = await page.evaluate(() => {    // the part of the next sphere that shows, clear of the arrow over it
            const orb = document.querySelector('.dwe-slide-here + .dwe-slide .dwe-orb').getBoundingClientRect();
            const arrow = document.querySelector('.dwe-worlds-next').getBoundingClientRect();
            return { x: Math.round((orb.left + innerWidth) / 2), y: Math.round(arrow.top - 14), name: document.querySelector('.dwe-slide-here + .dwe-slide .dwe-slide-name').textContent };
        });
        assert.equal(side.name, next);
        await page.touchscreen.tap(side.x, side.y);
        await untilMiddle(page, next);
        await page.tap('.dwe-slide-here .dwe-slide-open');
        await page.waitForSelector(`.dwe-crumb-here:has-text("${next}")`);

        // The form fits a phone
        await page.click('.dwe-crumb:has-text("Worlds")');
        await untilMiddle(page, next);
        await page.tap('.dwe-worlds-tools >> text=Edit');
        await page.waitForSelector('.dwe-world-form');
        assert.equal(await page.evaluate(() => document.getElementById('dwe-root').scrollWidth <= innerWidth), true, 'nothing is wider than the screen');
        assert.equal(await page.evaluate(() => [...document.querySelectorAll('.dwe-world-form .dwe-kind')].every(k => { const r = k.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })), true);
        await shot(page, 'worlds-phone-edit');
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('worlds: nothing moves by itself for someone who has asked for less motion', { skip }, async () => {
    const { page, errors, close } = await open({ reducedMotion: 'reduce', worlds: [['The Eld', { type: 'planet', colours: 'green', seed: 11 }], ['Night City', { type: 'city', colours: 'neon', seed: 12 }]] });
    try {
        await untilMiddle(page, 'The Eld');
        assert.deepEqual(await moving(page), { running: [], paused: [] });
        await page.click('.dwe-worlds-next');
        await untilMiddle(page, 'Night City');
        assert.deepEqual(errors, []);
    } finally { await close(); }
});
