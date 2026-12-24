/**
 * Touch gestures inside a real SillyTavern, at a phone's size, with a
 * stand-in model: that the two side pages stand under SillyTavern's top
 * bar and under its drawers, that a page waiting off the edge never makes
 * the screen wider, that SillyTavern's own swipe gesture (a new version
 * of the last reply) is not set off by a swipe on Doom Scroll, and that
 * three quick taps open the D button's menu over Doom Scroll and over
 * SillyTavern's own screen, but not inside one of its drawers. Skipped
 * unless a SillyTavern is at hand: set DWE_ST_DIR (test/support/realSt.mjs
 * says how to get one). Pictures are saved as test/out-gestures-….png.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted, ROOT } from './support/realSt.mjs';
import { makeFinger } from './support/touch.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;

const R = '#dwe-root ';
const say = (name, mood, line) => `<say name="${name}" mood="${mood}">"${line}"</say>`;
const scene = (time, place, ...cast) => `<scene>\nTime: ${time}\nWeather: Heavy rain\nPlace: ${place}\nCast:\n${cast.map(c => `- ${c}`).join('\n')}\n</scene>`;
const OPENING = `The rain has not stopped in nine days. Mara waits under the awning of the noodle bar.\n\n${say('Mara', 'annoyance', 'You\'re late, Jack.')}`;
const REPLY = `${say('Mara', 'annoyance', 'Traffic.')} She does not believe it, and she lets the word hang in the wet air between you for a while.\n\nThe awning drips. A tram goes by with its windows fogged, and nobody on it looks out.\n\n${say('Guard', 'neutral', 'Arms out.')}\n\n${scene('9:40 PM', 'Under the awning', 'Mara | Mood: wary | Doing: checking the time | Wearing: grey raincoat | Thinks: He had better have it.', 'Guard | Mood: bored | Doing: scanning for weapons')}`;

const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-gestures-${name}.png`) });
const settled = (page) => page.waitForTimeout(330);
const slide = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); return el ? el.dataset.slide || '' : null; }, sel);
const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }; }, sel);
const wide = (page) => page.evaluate(() => ({ screen: window.innerWidth, page: document.documentElement.scrollWidth }));
const menuUp = (page) => page.evaluate(() => { const m = document.querySelector('#dwe-d .dwe-d-menu'); return !!m && !m.hidden; });
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
/** What is on top at a point: 'bar' (SillyTavern's top bar), 'drawer' (one of its drawers), 'page' (a side page), 'app' (anything else of ours), or 'st'. */
const onTop = (page, x, y) => page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return '';
    if (el.closest('.drawer-content')) return 'drawer';
    if (el.closest('#top-bar, #top-settings-holder')) return 'bar';
    if (el.closest('.dwe-side')) return 'page';
    return el.closest('#dwe-root, #dwe-d') ? 'app' : 'st';
}, { x, y });
const versions = (page) => page.evaluate(() => { const c = SillyTavern.getContext().chat; const last = c[c.length - 1]; return { messages: c.length, swipe: last.swipe_id || 0, swipes: (last.swipes || []).length }; });

async function newCharacter(page, button, name) {
    await page.click(`${R}>> text=${button}`);
    await page.fill(`${R}.dwe-input`, name);
    await page.keyboard.press('Enter');
    await page.waitForSelector(`${R}form[data-action=char-save]`);
    await page.click(`${R}.dwe-crumb:has-text("Characters")`);
}

test('touch gestures in a real SillyTavern, at a phone\'s size', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 5, chunk: 12 });
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => { s.power_user = { ...s.power_user, gestures: true }; } });    // SillyTavern's own swipe gesture, on
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: SCALE });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        const finger = await makeFinger(page);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await newCharacter(page, '+ New player character', 'Jack');
        await newCharacter(page, '+ New NPC', 'Mara');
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
        await page.fill('textarea[name=opening]', OPENING);
        await page.click(`${R}>> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter', { timeout: 30000 });
        await page.waitForSelector('.dwe-cv');

        // a reply with a scene block, so the cards have something to say
        model.state.replies.push(REPLY);
        await page.fill('.dwe-ch-box', 'I shrug. "Traffic."');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => SillyTavern.getContext().chat.length === 3, null, { timeout: 30000 });
        await idle(page);
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        await page.waitForFunction(() => document.querySelectorAll('.dwe-cv-here .dwe-cv-card').length === 3);
        const asked = model.state.requests.length;
        const before = await versions(page);
        const bar = await page.evaluate(() => Math.round(document.getElementById('top-bar').getBoundingClientRect().bottom));
        const width = await wide(page);
        assert.equal(width.screen, 390);

        // ── from the left: Cast View, the whole screen under SillyTavern's bar ──
        await finger.drag(60, 300, 230, 306, { hold: true });
        assert.equal(await slide(page, '.dwe-cv'), 'moving');
        assert.deepEqual(await wide(page), width, 'a page under the finger does not make the screen wider');
        await shot(page, 'cast-moving');
        await finger.lift();
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), 'open');
        assert.deepEqual(await box(page, '.dwe-cv'), { left: 0, top: bar, right: 390, bottom: 760 });
        assert.equal(await onTop(page, 195, Math.round(bar / 2)), 'bar', 'SillyTavern\'s top bar is still on top of the screen');
        assert.equal(await onTop(page, 195, 400), 'page');
        const told = await page.evaluate(() => [...document.querySelectorAll('.dwe-cv-here .dwe-cv-card[title="Mara"] .dwe-cv-told-row')].map(r => r.textContent));
        assert.deepEqual(told, ['Moodwary', 'Doingchecking the time', 'Wearinggrey raincoat', 'ThinksHe had better have it.']);
        const look = await page.evaluate(() => {
            const of = (sel) => { const s = getComputedStyle(document.querySelector(sel)); return { shadow: s.textShadow, display: s.display }; };
            return { name: of('.dwe-cv-here .dwe-cv-card[title="Mara"] .dwe-cv-name'), told: of('.dwe-cv-here .dwe-cv-card[title="Mara"] .dwe-cv-told-value'), x: of('.dwe-cv-full-x') };
        });
        assert.equal(look.name.shadow, 'none', 'SillyTavern\'s shadow on every word has not reached the cards');
        assert.equal(look.told.shadow, 'none');
        assert.notEqual(look.x.display, 'none');
        await shot(page, 'cast-full');

        // one of SillyTavern's drawers opens over the page, and what happens in it is SillyTavern's
        await page.tap('#extensions-settings-button .drawer-toggle');
        await page.waitForSelector('#extensions-settings-button .drawer-content.openDrawer');
        await page.waitForTimeout(450);
        assert.equal(await onTop(page, 195, 400), 'drawer', 'the page is under SillyTavern\'s drawer');
        const quiet = await page.evaluate(() => {
            for (let y = 200; y < 700; y += 30) {
                const el = document.elementFromPoint(120, y);
                if (el && el.closest('.drawer-content') && !el.closest('button, a, input, textarea, select, label, .menu_button, .inline-drawer-toggle, .interactable')) return y;
            }
            return 0;
        });
        if (quiet) {
            await finger.knock(120, quiet);
            await page.waitForTimeout(150);
            assert.equal(await menuUp(page), false, 'three taps inside a drawer are the drawer\'s');
        }
        await finger.drag(330, 400, 90, 400);
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), 'open', 'a swipe on the drawer moves nothing of ours');
        await page.tap('#extensions-settings-button .drawer-toggle');
        await page.waitForFunction(() => !document.querySelector('#extensions-settings-button .drawer-content.openDrawer'));
        await page.waitForTimeout(450);
        assert.equal(await onTop(page, 195, 400), 'page');

        // the swipe back
        await finger.drag(320, 400, 80, 400);
        await settled(page);
        assert.equal(await slide(page, '.dwe-cv'), '');
        assert.deepEqual(await wide(page), width);

        // ── from the right: the Atlas's page ──
        await finger.drag(330, 300, 160, 304, { hold: true });
        assert.equal(await slide(page, '.dwe-atlas'), 'moving');
        assert.deepEqual(await wide(page), width, 'a page waiting off the right edge does not make the screen wider');
        await finger.lift();
        await settled(page);
        assert.equal(await slide(page, '.dwe-atlas'), 'open');
        assert.deepEqual(await box(page, '.dwe-atlas'), { left: 0, top: bar, right: 390, bottom: 760 });
        assert.deepEqual(await wide(page), width);
        assert.equal(await onTop(page, 195, Math.round(bar / 2)), 'bar');
        assert.ok((await page.textContent('.dwe-atlas')).includes('Night City'));
        assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.dwe-atlas-about')).textShadow), 'none');
        await shot(page, 'atlas');
        await finger.drag(70, 400, 310, 400);
        await settled(page);
        assert.equal(await slide(page, '.dwe-atlas'), '');

        // SillyTavern's own swipe gesture heard none of it: no new version of the reply, and the model was not asked
        await page.waitForTimeout(600);
        assert.deepEqual(await versions(page), before, 'the last reply is as it was');
        assert.equal(model.state.requests.length, asked, 'and nothing was asked of the model');
        assert.equal(await page.evaluate(() => SillyTavern.getContext().powerUserSettings.gestures), true, 'with SillyTavern\'s own gestures switched on');

        // ── three quick taps in Doom Scroll: SillyTavern's top bar, the chapter's bar, Cast View and the D button slide away ──
        const chatTop = await page.evaluate(() => Math.round(document.querySelector('.dwe-ch-scroll').getBoundingClientRect().top));
        await finger.knock(150, 330);
        await page.waitForFunction(() => document.body.classList.contains('dwe-clear'));
        await page.waitForTimeout(450);
        const gone = (sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return 'missing'; const c = getComputedStyle(el); return c.visibility === 'hidden' || c.display === 'none'; }, sel);
        for (const sel of ['#top-bar', '#top-settings-holder', '#dwe-d', '.dwe-ch-head', '.dwe-cv']) assert.equal(await gone(sel), true, `${sel} has gone`);
        assert.equal(await page.evaluate(() => Math.round(document.querySelector('.dwe-ch-scroll').getBoundingClientRect().top) || 0), 0, 'the chat has the top of the screen, SillyTavern\'s bar and all');
        assert.equal(await page.isVisible('.dwe-ch-box'), true, 'the message box stays');
        await shot(page, 'cleared');
        await page.waitForTimeout(500);
        await finger.knock(150, 330);
        await page.waitForTimeout(450);
        assert.equal(await page.evaluate(() => document.body.classList.contains('dwe-clear')), false);
        assert.equal(await page.evaluate(() => Math.round(document.querySelector('.dwe-ch-scroll').getBoundingClientRect().top)), chatTop, 'three more bring everything back');
        assert.equal(await onTop(page, 195, Math.round(bar / 2)), 'bar', 'SillyTavern\'s bar among it');
        assert.equal(await menuUp(page), false);

        // ── the D button's menu by its button, and three quick taps over SillyTavern's own screen open it ──
        await page.tap('#dwe-d .dwe-d-button');
        assert.equal(await menuUp(page), true);
        assert.equal(await page.evaluate(() => [...document.querySelectorAll('#dwe-d .dwe-d-item')].pop().textContent), 'Show SillyTavern\'s own screen');
        await page.tap('#dwe-d .dwe-d-item[data-do="own"]');
        await page.waitForFunction(() => !document.body.classList.contains('dwe-open'));
        assert.equal(await page.isVisible('#sheld'), true);
        const text = await page.evaluate(() => {
            const el = [...document.querySelectorAll('#chat .mes .mes_text')].pop();
            const r = el.getBoundingClientRect();
            return { x: Math.round(r.left + Math.min(60, r.width / 2)), y: Math.round(Math.min(Math.max(r.top + 12, 80), 600)) };
        });
        await finger.knock(text.x, text.y);
        assert.equal(await menuUp(page), true, 'on SillyTavern\'s own chat as well');
        assert.equal(await page.evaluate(() => document.querySelector('#dwe-d .dwe-d-item').textContent), 'Open Dooms World Engine');
        await shot(page, 'triple-tap-own-screen');
        await page.keyboard.press('Escape');
        assert.equal(await menuUp(page), false);
        assert.deepEqual(await versions(page), before, 'and three taps changed nothing in the chat');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
