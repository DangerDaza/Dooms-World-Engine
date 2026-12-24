/**
 * The model's own HTML in Doom Scroll, inside a real SillyTavern with a
 * stand-in model. Skipped unless a SillyTavern is at hand (set DWE_ST_DIR;
 * test/support/realSt.mjs says how to get one).
 *
 * What only a real SillyTavern can show: that the cleaner Doom Scroll is
 * handed is SillyTavern's own DOMPurify with its hooks, so a block is drawn
 * styled while a script, an event handler and a style block are gone, and a
 * class the model wrote gets SillyTavern's `custom-` in front.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });

const PLATE = 'Rannveig rubs the plate clean with her thumb and holds it up to the lamp.\n<!-- GFX_START -->\n'
    + '<div class="plate" onclick="window.hacked=1" style="font-family: Georgia, serif; background: #2b2b2b; color: #d8d8d8; padding: 12px 18px; border: 2px solid #777; width: 260px;">\n'
    + 'MOURNE\nPROPERTY OF BAM<script>window.hacked=2</script>\n</div>\n<style>#dwe-root { display: none !important; }</style>\n<!-- GFX_END -->\n\n'
    + '<font color=#e0707c name="Rannveig" mood="amusement">"There you are."</font>';

test('the model\'s HTML is drawn in Doom Scroll through SillyTavern\'s own cleaner', { skip, timeout: 300000 }, async () => {
    const model = await makeMockModel({ delayMs: 10, chunk: 12 });
    const st = await startSillyTavern({ modelUrl: model.url });
    const files = path.join(st.dataRoot, 'default-user', 'user', 'files');
    await mkdir(files, { recursive: true });
    await writeFile(path.join(files, 'dwe-characters.json'), JSON.stringify({ version: 1, attributes: [], characters: [
        { id: 'char_bam00001', name: 'BAM', kind: 'player', color: '#7fb4ff', created: 1, updated: 1 },
        { id: 'char_rann0001', name: 'Rannveig', kind: 'npc', color: '#e0707c', created: 1, updated: 1 },
    ] }));
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        for (const [button, name] of [['+ New world', 'Eld'], ['+ New campaign', 'Bloodwine'], ['+ New story', 'Mourne']]) {
            await page.click(`${R}>> text=${button}`);
            await page.fill(`${R}.dwe-input`, name);
            if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');
            await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        }
        await page.click(`${R}>> text=+ Start chapter`);
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'The plate');
        await page.fill('textarea[name=opening]', 'The lamp gutters.');
        await page.click(`${R}>> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter', { timeout: 30000 });

        const before = model.state.requests.length;
        model.state.replies.push(PLATE);
        await page.fill('.dwe-ch-box', 'I show her the plate.');
        await page.click('.dwe-ch-send');
        await until(() => model.state.requests.length > before, 'the model to be asked');
        await until(() => model.state.open === 0, 'the model to finish');
        await idle(page);

        const seen = await page.evaluate(() => {
            const last = document.querySelector('.dwe-ch-messages > .dwe-msg:last-child');
            const box = last.querySelector('.dwe-nar-html .dwe-rich > div');
            return {
                rows: [...last.querySelectorAll('.dwe-row')].map(r => r.className.split(' ').filter(c => /^dwe-(nar|say)/.test(c)).join(' ')),
                text: box && box.innerHTML.replace(/\s+/g, ' ').trim(),
                background: box && getComputedStyle(box).backgroundColor,
                className: box && box.className,
                onclick: box && box.hasAttribute('onclick'),
                scripts: last.querySelectorAll('script, style').length,
                shown: last.textContent,
                rootShown: getComputedStyle(document.getElementById('dwe-root')).display,
                hacked: window.hacked,
            };
        });
        assert.deepEqual(seen.rows, ['dwe-nar', 'dwe-nar dwe-nar-html dwe-nar-bare', 'dwe-say'], JSON.stringify(seen));
        assert.equal(seen.text, 'MOURNE<br>PROPERTY OF BAM', 'a line of its own each, as on SillyTavern\'s screen');
        assert.equal(seen.background, 'rgb(43, 43, 43)', 'its own style is kept');
        assert.equal(seen.className, 'custom-plate', 'SillyTavern\'s hooks ran');
        assert.equal(seen.onclick, false);
        assert.equal(seen.scripts, 0);
        assert.equal(seen.hacked, undefined);
        assert.notEqual(seen.rootShown, 'none', 'the style block was left out');
        assert.ok(!seen.shown.includes('GFX') && !seen.shown.includes('<div'), seen.shown);
        await page.locator('.dwe-ch-messages > .dwe-msg:last-child').screenshot({ path: 'test/out-rich-html.png' });
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
