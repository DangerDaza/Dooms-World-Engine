/**
 * The phone's Back button inside a real SillyTavern, at a phone's size,
 * pressed as the browser's own Back: it shuts one of SillyTavern's
 * drawers and cancels one of its popups, goes up from a tab of DWE's to
 * Worlds, asks once at the top through SillyTavern's own notice, and the
 * next Back leaves. Skipped unless a SillyTavern is at hand: set
 * DWE_ST_DIR (test/support/realSt.mjs says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const step = (page) => page.evaluate(() => (history.state && history.state.dweBack) || 0);
async function back(page) {
    await page.goBack({ waitUntil: 'commit' });
    await page.waitForTimeout(400);
}

test('the phone\'s Back in a real SillyTavern: its drawer, its popup, up to Worlds with no chat open, the question, then leaving', { skip, timeout: 300000 }, async () => {
    const model = await makeMockModel({ delayMs: 5, chunk: 12 });
    const st = await startSillyTavern({ modelUrl: model.url });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        const home = page.url();
        // (Playwright runs a page.evaluate as though the person had touched the page, so steps may already be on here.)

        // one of SillyTavern's drawers: the tap that opens it puts the steps on, and Back shuts it
        await page.tap('#extensions-settings-button .drawer-toggle');
        await page.waitForSelector('#extensions-settings-button .drawer-content.openDrawer');
        assert.ok(await step(page) > 0);
        await back(page);
        assert.equal(await page.locator('#extensions-settings-button .drawer-content.openDrawer').count(), 0, 'Back shuts SillyTavern\'s drawer');
        assert.equal(page.url(), home);

        // one of SillyTavern's popups: Back cancels it, as Escape does
        await page.tap('#extensions-settings-button .drawer-toggle');
        await page.waitForSelector('#extensions-settings-button .drawer-content.openDrawer');
        await page.tap('#extensions-settings-button .drawer-toggle');
        await page.waitForFunction(() => !document.querySelector('#extensions-settings-button .drawer-content.openDrawer'));
        const answer = page.evaluate(() => SillyTavern.getContext().callGenericPopup('Back test', SillyTavern.getContext().POPUP_TYPE.CONFIRM).then(r => String(r)));
        await page.waitForSelector('dialog[open]');
        await back(page);
        await page.waitForFunction(() => !document.querySelector('dialog[open]'));
        assert.notEqual(await answer, '1', 'cancelled, never confirmed');
        assert.equal(page.url(), home);

        // DWE's Settings tab goes up to Worlds; on Worlds Back asks, through SillyTavern's own notice
        await page.tap('#dwe-d .dwe-d-button');
        await page.waitForTimeout(450);
        await page.tap('#dwe-d .dwe-d-item:has-text("Settings")');
        await page.waitForSelector(`${R}.dwe-set-rail`);
        await back(page);
        await page.waitForSelector(`${R}.dwe-worlds-stage`);
        await back(page);
        await page.waitForSelector('#toast-container .toast:has-text("Press Back again to leave SillyTavern.")');
        assert.equal(await step(page), 0);
        assert.equal(page.url(), home);
        assert.equal(await page.locator(`${R}.dwe-worlds-stage`).count(), 1, 'still on Worlds');

        await page.goBack({ waitUntil: 'commit' });
        assert.notEqual(page.url(), home, 'the next Back leaves');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
