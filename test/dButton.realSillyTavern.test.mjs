/**
 * The D button inside a real SillyTavern (src/dButton.js): that
 * SillyTavern's own styles leave its shape alone, that it sits over the
 * chat but under SillyTavern's own drawers and popups, and that it stays
 * up over the app. Skipped unless a SillyTavern is at hand: set DWE_ST_DIR
 * to an installed copy (test/support/realSt.mjs says how to get one).
 * DWE_SHOT_SCALE=2 saves sharper pictures (test/out-d-….png).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted, ROOT } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;

const D = '#dwe-d .dwe-d-button';
const FACE = '#dwe-d .dwe-d-face';
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-d-${name}.png`) });
const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; }, sel);
/** Whether the button's face is what is on top at its own middle, or something else covers it. */
const onTop = (page) => page.evaluate(() => { const r = document.querySelector('#dwe-d .dwe-d-face').getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!el && !!el.closest('#dwe-d'); });
const look = (page) => page.evaluate(() => {
    const face = getComputedStyle(document.querySelector('#dwe-d .dwe-d-face'));
    const item = document.querySelector('#dwe-d .dwe-d-item');
    return { shadow: face.textShadow, weight: face.fontWeight, item: item ? { shadow: getComputedStyle(item).textShadow, border: getComputedStyle(item).borderTopWidth } : null };
});

test('the D button in a real SillyTavern', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel();
    const st = await startSillyTavern({ modelUrl: model.url });
    const browser = await chromium.launch();
    try {
        await t.test('on a computer: a round button in the margin, over the chat and over the app', async () => {
            const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: SCALE });
            const errors = [];
            page.on('pageerror', e => errors.push(String(e)));
            await openSillyTavern(page, st.url);
            await page.waitForSelector(D);

            const face = await box(page, FACE);
            assert.deepEqual([Math.round(face.width), Math.round(face.height), Math.round(1280 - face.right)], [40, 40, 18], 'SillyTavern\'s styles have not bent it');
            assert.equal(await onTop(page), true, 'nothing of SillyTavern\'s covers it');
            assert.deepEqual(await look(page), { shadow: 'none', weight: '800', item: null });
            await shot(page, 'st-desktop');

            await page.click(D);
            assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].map(b => b.textContent)), ['Open Dooms World Engine', 'Workshop', 'Settings']);
            assert.deepEqual((await look(page)).item, { shadow: 'none', border: '0px' });
            await shot(page, 'st-desktop-menu');

            await page.click('#dwe-d .dwe-d-item:has-text("Settings")');
            await page.waitForSelector('#dwe-root .dwe-title');
            assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Settings');
            assert.equal(await onTop(page), true, 'it is over the app');
            assert.equal(await page.isVisible('#sheld'), false);
            await page.click('#dwe-root .dwe-set-row[data-section="phone"]');    // the D button's own settings are in Phone and controls
            await page.waitForSelector('#dwe-root [data-action="d-toggle"]');
            await page.waitForFunction(() => !document.querySelector('#dwe-root [data-action="keep-check"][disabled]'));
            await shot(page, 'settings-desktop');

            // a SillyTavern popup takes the whole page, the button included; Escape then closes the popup, not the app
            await page.evaluate(() => { const c = SillyTavern.getContext(); c.callGenericPopup('A question from SillyTavern', c.POPUP_TYPE.TEXT); });
            await page.waitForSelector('dialog[open]');
            assert.equal(await onTop(page), false, 'under SillyTavern\'s popup');
            await page.keyboard.press('Escape');
            await page.waitForFunction(() => !document.querySelector('dialog[open]'));
            assert.equal(await page.evaluate(() => document.body.classList.contains('dwe-open')), true);
            assert.equal(await onTop(page), true);

            // switched off, and on again
            await page.click('#dwe-root [data-action="d-toggle"]');
            assert.equal(await page.isVisible(D), false);
            assert.equal(await page.evaluate(() => SillyTavern.getContext().extensionSettings.doomsWorldEngine.dButton.hidden), true);
            await page.click('#dwe-root [data-action="d-toggle"]');
            assert.equal(await page.isVisible(D), true);

            // "Worlds" is the way to the top from any screen of the app
            await page.click(D);
            assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].map(b => b.textContent)), ['Worlds', 'Workshop', 'Show SillyTavern\'s own screen']);
            await shot(page, 'settings-desktop-menu');
            await page.click('#dwe-d .dwe-d-item:has-text("Worlds")');
            await page.waitForSelector('#dwe-root .dwe-tab-here:has-text("Worlds")');
            assert.equal(await page.textContent('#dwe-root .dwe-title'), 'Worlds');

            await page.click(D);
            await page.click('#dwe-d .dwe-d-item:has-text("Show SillyTavern\'s own screen")');
            assert.equal(await page.isVisible('#sheld'), true);
            assert.equal(await page.isVisible(D), true);
            assert.deepEqual(errors, []);
            await page.close();
        });

        await t.test('on a phone: a slim tab on the edge, under SillyTavern\'s own drawers', async () => {
            const page = await browser.newPage({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: SCALE });
            const errors = [];
            page.on('pageerror', e => errors.push(String(e)));
            await openSillyTavern(page, st.url);
            await page.waitForSelector(D);

            const face = await box(page, FACE);
            assert.deepEqual([Math.round(face.width), Math.round(face.height), Math.round(390 - face.right)], [24, 52, 0]);
            assert.equal(await onTop(page), true);
            await shot(page, 'st-phone');

            // one of SillyTavern's drawers fills a phone's screen: the button is underneath it, not in its way
            await page.tap('#extensions-settings-button .drawer-toggle');
            await page.waitForSelector('#extensions-settings-button .drawer-content.openDrawer');
            await page.waitForTimeout(400);    // the drawer slides open
            assert.equal(await onTop(page), false, 'under the open drawer');
            await shot(page, 'st-phone-drawer');
            await page.tap('#extensions-settings-button .drawer-toggle');
            await page.waitForFunction(() => !document.querySelector('#extensions-settings-button .drawer-content.openDrawer'));
            await page.waitForTimeout(400);
            assert.equal(await onTop(page), true);

            await page.tap(D);
            const menu = await box(page, '#dwe-d .dwe-d-menu');
            assert.ok(menu.left >= 0 && menu.right <= face.left, 'the menu is on the screen, beside the tab');
            await shot(page, 'st-phone-menu');
            await page.tap('#dwe-d .dwe-d-item:has-text("Open Dooms World Engine")');
            await page.waitForSelector('#dwe-root .dwe-title');
            assert.equal(await onTop(page), true);
            await shot(page, 'app-phone');

            // left on another screen and put away: "Worlds" opens the app at the top, straight from SillyTavern's screen
            await page.tap('#dwe-root .dwe-tab:has-text("Settings")');
            await page.waitForSelector('#dwe-root .dwe-tab-here:has-text("Settings")');
            await page.tap('#dwe-root .dwe-close');
            await page.tap(D);
            assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].map(b => b.textContent)), ['Open Dooms World Engine', 'Worlds', 'Workshop', 'Settings']);
            await shot(page, 'st-phone-menu-worlds');
            await page.tap('#dwe-d .dwe-d-item:has-text("Worlds")');
            await page.waitForSelector('#dwe-root .dwe-tab-here:has-text("Worlds")');
            assert.equal(await page.evaluate(() => document.body.classList.contains('dwe-open')), true);
            assert.equal(await onTop(page), true);
            assert.deepEqual(errors, []);
            await page.close();
        });
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
