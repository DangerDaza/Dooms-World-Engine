/**
 * Author's Note presets inside a real SillyTavern, with a stand-in model:
 * what the model is actually sent. A preset marked Always in Settings is in
 * a new chapter's note, words typed in the chapter's Note panel go out with
 * the next reply, and a preset taken out with a tap no longer does.
 * SillyTavern sends what its own Author's Note box holds, so this is the
 * test that the panel writes the note where SillyTavern reads it. Skipped
 * unless a SillyTavern is at hand: set DWE_ST_DIR (test/support/realSt.mjs
 * says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const PARROT = 'Do not parrot the user.';

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });

async function send(page, model, text, reply) {
    const before = model.state.requests.length;
    model.state.replies.push(reply);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await until(() => model.state.requests.length > before, 'the model to be asked');
    await idle(page);
    return model.textOf(model.state.requests[before]);
}

test('author note presets in a real SillyTavern: what the model is sent', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 5, chunk: 12 });
    const st = await startSillyTavern({ modelUrl: model.url });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');

        // The starting preset, marked Always in Settings.
        await page.click(`${R}.dwe-tab:has-text("Settings")`);
        await page.click(`${R}.dwe-set-row[data-section="narrator"]`);
        await page.click(`${R}.dwe-an-settings [data-preset="an_startparrot"] [data-action="an-edit"]`);
        await page.check(`${R}.dwe-an-form [name="always"]`);
        await page.click(`${R}.dwe-an-form [type="submit"]`);
        await page.waitForSelector(`${R}.dwe-an-settings .dwe-setting-status:has-text("one goes into every new chapter")`);

        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await page.click(`${R}>> text=+ New player character`);
        await page.fill(`${R}.dwe-input`, 'Jack');
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${R}form[data-action=char-save]`);
        await page.click(`${R}.dwe-crumb:has-text("Characters")`);
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        for (const [button, name] of [['+ New world', 'Night City'], ['+ New campaign', 'Escrow'], ['+ New story', 'Jack']]) {
            await page.click(`${R}>> text=${button}`);
            await page.fill(`${R}.dwe-input`, name);
            if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');
            await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        }
        await page.click(`${R}>> text=+ Start chapter`);
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'The deal');
        await page.fill('textarea[name=opening]', 'The rain has not stopped in nine days.');
        await page.click(`${R}>> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter', { timeout: 30000 });

        // 1. A new chapter starts with the Always preset in its note, and SillyTavern sends it.
        assert.equal(await page.evaluate(() => SillyTavern.getContext().chatMetadata.note_prompt), PARROT);
        let text = await send(page, model, 'I shake the rain off my coat.', 'The bar is warm.');
        assert.ok(text.includes(PARROT), `the note goes out: ${text}`);

        // 2. Typed in the Note panel: out with the next reply.
        await page.click('[data-action="an-panel"]');
        await page.click('[data-an-note]');
        await page.keyboard.press('End');
        await page.keyboard.type('\nKeep it noir.');
        await page.waitForSelector('[data-an-saved]:has-text("Saved.")');
        assert.equal(await page.evaluate(() => document.getElementById('extension_floating_prompt').value), `${PARROT}\nKeep it noir.`, 'SillyTavern\'s own box says the same');
        text = await send(page, model, 'I order a drink.', 'The bartender nods.');
        assert.ok(text.includes(`${PARROT}\nKeep it noir.`), `both lines go out: ${text}`);

        // 3. The preset taken out with a tap: no longer sent.
        await page.click('[data-preset="an_startparrot"] [data-action="an-use"]');
        text = await send(page, model, 'I wait.', 'Nobody comes.');
        assert.ok(!text.includes(PARROT), 'taken out');
        assert.ok(text.includes('Keep it noir.'), 'the rest stays');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
