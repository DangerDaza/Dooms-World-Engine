/**
 * Quests inside a real SillyTavern, with a stand-in model: that the
 * narrator is really told the story's quests, that a quest note in a reply
 * is offered and never shown as words, and that a cut to a quest reaches
 * the model for exactly the replies it should. Skipped unless a
 * SillyTavern is at hand: set DWE_ST_DIR to an installed copy
 * (test/support/realSt.mjs says how to get one). DWE_SHOT_SCALE=2 saves
 * sharper pictures (test/out-quests-….png).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted, ROOT } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;

const R = '#dwe-root ';
const OPENING = 'The rain has not stopped in nine days. Mara waits under the awning of the noodle bar, arms folded.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>';
const NOTED = 'Mara pushes off the wall and looks you over.\n\n<say name="Mara" mood="amusement">"The buyer wants his ledger back before dawn. Get it, and we talk about your debt."</say>\n\nShe nods at the door.\n\n<quests>\nnew: Get the buyer\'s ledger back before dawn\ndone: Meet Mara at the noodle bar\n</quests>';
const CUT = 'The night goes in pieces: a tram across the river, an hour under a bridge waiting for the rain to thin, a locksmith who owes Mara a favour.\n\nBy the time the sky greys, the buyer\'s townhouse stands across the street, one window lit.\n\n<say name="Mara" mood="neutral">"Ledger\'s on the second floor. Your move."</say>';

const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-quests-${name}.png`) });
const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
const chatOf = (page) => page.evaluate(() => SillyTavern.getContext().chat.map(m => ({ user: !!m.is_user, mes: m.mes })));
const openTitles = (page, within) => page.evaluate((s) => [...document.querySelectorAll(`${s} .dwe-quest-list:not(.dwe-quest-list-over) > .dwe-quest .dwe-quest-title`)].map(e => e.textContent), within);
const count = (page) => page.evaluate(() => (document.querySelector('.dwe-quest-button .dwe-ch-tool-count') || { textContent: '0' }).textContent);

/** Does something that makes SillyTavern ask the model, and waits until the reply is finished and drawn. Answers what the model was told. */
async function answered(page, model, act) {
    const before = model.state.requests.length;
    await act();
    await until(() => model.state.requests.length > before, 'the model to be asked');
    await idle(page);
    return model.textOf(model.state.requests.at(-1));
}

/** Through the app's own screens: two characters, a world, a campaign, a story, and a started chapter. */
async function startChapter(page) {
    await page.evaluate(() => document.getElementById('dwe-menu-open').click());
    await page.waitForSelector('#dwe-root');
    await page.click(`${R}.dwe-tab:has-text("Characters")`);
    for (const [button, name, color] of [['+ New player character', 'Jack', '#7fb4ff'], ['+ New NPC', 'Mara', '#e0707c']]) {
        await page.click(`${R}>> text=${button}`);
        await page.fill(`${R}.dwe-input`, name);
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${R}form.dwe-sheet`);
        await page.evaluate((c) => { document.querySelector('#dwe-root input[name=color]').value = c; document.querySelector('#dwe-root input[name=colorNone]').checked = false; }, color);
        await page.click(`${R}>> text=Save`);
        await page.waitForSelector(`${R}.dwe-saved`);
        await page.click(`${R}.dwe-crumb:has-text("Characters")`);
    }
    await page.click(`${R}.dwe-tab:has-text("Worlds")`);
    for (const [button, name] of [['+ New world', 'Night City'], ['+ New campaign', 'Escrow'], ['+ New story', 'Jack']]) {
        await page.click(`${R}>> text=${button}`);
        await page.fill(`${R}.dwe-input`, name);
        if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');    // a new story's form can start it as well: this makes it and stays on the campaign
        await page.click(`${R}.dwe-item-open:has-text("${name}")`);
    }
}

async function addQuest(page, within, title, details = '') {
    await page.click(`${within} .dwe-quest-add`);
    await page.fill(`${within} .dwe-quest-form input[name=title]`, title);
    if (details) await page.fill(`${within} .dwe-quest-form textarea[name=details]`, details);
    await page.click(`${within} .dwe-quest-form button[type=submit]`);
    await page.waitForSelector(`${within} .dwe-quest-title:has-text("${title}")`);
}

test('quests in a real SillyTavern', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 15, chunk: 6 });
    const st = await startSillyTavern({ modelUrl: model.url });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: SCALE });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    /** The story's quests as the world's file on SillyTavern's disk has them. */
    const onDisk = async () => {
        const dir = path.join(st.dataRoot, 'default-user', 'user', 'files');
        const name = (await readdir(dir)).find(n => n.startsWith('dwe-world-'));
        return JSON.parse(await readFile(path.join(dir, name), 'utf8')).campaigns[0].stories[0].quests;
    };
    try {
        await openSillyTavern(page, st.url);
        await startChapter(page);

        await t.test('a story\'s screen: quests are added before any chapter is played', async () => {
            await page.waitForSelector(`${R}.dwe-quests`);
            await addQuest(page, `${R}.dwe-quests`, 'Pay off the debt to the Tyger Claws', 'Forty thousand by the end of the month, or they take the bike.');
            await addQuest(page, `${R}.dwe-quests`, 'Meet Mara at the noodle bar');
            assert.deepEqual(await openTitles(page, `${R}.dwe-quests`), ['Pay off the debt to the Tyger Claws', 'Meet Mara at the noodle bar']);
            assert.equal(await page.textContent(`${R}.dwe-quest-main .dwe-quest-title`), 'Pay off the debt to the Tyger Claws', 'the first quest is the main one');
            // SillyTavern's page-wide styles have not reached in: no shadow under the words, and our own tick box
            const looks = await page.evaluate(() => {
                const title = getComputedStyle(document.querySelector('#dwe-root .dwe-quest-title'));
                const details = getComputedStyle(document.querySelector('#dwe-root .dwe-quest-details'));
                const tick = document.querySelector('#dwe-root .dwe-quest-narrator input').getBoundingClientRect();
                return { shadow: title.textShadow, margin: details.marginTop + ' ' + details.marginBottom, tick: [Math.round(tick.width), Math.round(tick.height)] };
            });
            assert.equal(looks.shadow, 'none');
            assert.equal(looks.margin, '0px 0px');
            assert.ok(looks.tick[0] >= 16 && looks.tick[0] <= 24 && looks.tick[0] === looks.tick[1], `a square tick box (${looks.tick})`);
            await page.evaluate(() => { const r = document.getElementById('dwe-root'); r.scrollTop = document.querySelector('.dwe-quests').offsetTop - 140; });
            await shot(page, 'story');
            await until(async () => (await onDisk()).list.length === 2, 'the quests to be saved with the world');
        });

        await t.test('the narrator is told the quests, and a quest note in its reply is offered, not shown', async () => {
            await page.evaluate(() => { document.getElementById('dwe-root').scrollTop = 0; });
            await page.click(`${R}>> text=+ Start chapter`);
            await page.waitForSelector('form[data-action=chapter-start]');
            await page.fill('input[name=title]', 'The deal');
            await page.fill('textarea[name=opening]', OPENING);
            await page.click(`${R}>> text=Start chapter`);
            await page.waitForSelector('.dwe-chapter .dwe-quest-button', { timeout: 30000 });
            assert.equal(await count(page), '2');

            model.state.replies.push(NOTED);
            await page.fill('.dwe-ch-box', 'I shake the rain off my jacket. "Traffic. What did I miss?"');
            const asked = await answered(page, model, () => page.click('.dwe-ch-send'));
            assert.match(asked, /Quests: what the player characters are working toward in this story\./);
            assert.match(asked, /Main quest: Pay off the debt to the Tyger Claws/);
            assert.match(asked, /Forty thousand by the end of the month/);
            assert.match(asked, /- Meet Mara at the noodle bar/);
            assert.match(asked, /inside a quests tag, one line each/);
            assert.ok(!/Skip ahead to a quest/.test(asked), 'no cut was asked for');

            assert.equal((await chatOf(page)).at(-1).mes, NOTED, 'the message is kept as the narrator wrote it');
            const drawn = await page.evaluate(() => document.querySelector('.dwe-ch-messages').textContent);
            assert.ok(!/<quests|quests>|new:|done:/.test(drawn), 'the tag is never shown as words');
            assert.match(await page.textContent('.dwe-ch-messages > .dwe-msg:last-child .dwe-tagnote-quests'), /Quest pointed out: Get the buyer's ledger back before dawn/);

            await page.waitForSelector('.dwe-quest-bar');
            assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dwe-quest-bar .dwe-quest-offer-text')].map(e => e.textContent.replace(/\s+/g, ' ').trim())), ['New quest? Get the buyer\'s ledger back before dawn', 'Completed? Meet Mara at the noodle bar']);
            assert.deepEqual((await onDisk()).list.map(q => q.status), ['open', 'open'], 'nothing changed by itself');
            await shot(page, 'chapter-offers');

            await page.click('.dwe-quest-bar [data-action="quest-offer-yes"] >> nth=0');
            await until(async () => (await onDisk()).list.length === 3, 'the new quest to be saved');
            await page.waitForFunction(() => document.querySelectorAll('.dwe-quest-bar .dwe-quest-offer').length === 1);    // the bar is drawn again a moment after the save: wait for it, not for luck
            assert.match(await page.textContent('.dwe-quest-bar .dwe-quest-offer-text'), /Completed\?/);
            await page.click('.dwe-quest-bar [data-action="quest-offer-yes"]');
            await until(async () => (await onDisk()).list.some(q => q.status === 'done'), 'the quest to be completed');
            const list = (await onDisk()).list;
            assert.deepEqual(list.map(q => [q.title, q.status, q.from]), [
                ['Pay off the debt to the Tyger Claws', 'open', 'player'],
                ['Meet Mara at the noodle bar', 'done', 'player'],
                ['Get the buyer\'s ledger back before dawn', 'open', 'narrator'],
            ]);
            await page.waitForFunction(() => !document.querySelector('.dwe-quest-bar') && document.querySelector('.dwe-quest-button .dwe-ch-tool-count').textContent === '2');    // drawn again a moment after the save
            assert.equal(await page.locator('.dwe-quest-button.dwe-quest-button-new').count(), 0, 'nothing is waiting for an answer any more');
        });

        await t.test('the drawer, beside the chat', async () => {
            await page.click('.dwe-quest-button');
            await page.waitForSelector('.dwe-quest-drawer');
            assert.deepEqual(await openTitles(page, '.dwe-quest-drawer'), ['Pay off the debt to the Tyger Claws', 'Get the buyer\'s ledger back before dawn']);
            const looks = await page.evaluate(() => ({ shadow: getComputedStyle(document.querySelector('.dwe-quest-drawer .dwe-quest-title')).textShadow, beside: document.querySelector('.dwe-ch-drawer').getBoundingClientRect().left >= document.querySelector('.dwe-ch-scroll').getBoundingClientRect().right - 1 }));
            assert.deepEqual(looks, { shadow: 'none', beside: true });
            await page.click('.dwe-quest-drawer [data-action="quest-ended"]');
            await shot(page, 'chapter-drawer');
        });

        await t.test('Cut to it: the next reply is the skip, a new version of it still is, and the player\'s next message ends it', async () => {
            await page.click('.dwe-quest-drawer .dwe-quest:has-text("ledger") [data-action="quest-cut-open"]');
            await page.fill('.dwe-quest-cutform input[name=when]', 'just before dawn');
            await shot(page, 'chapter-cut');
            model.state.replies.push(CUT);
            const before = (await chatOf(page)).length;
            const cut = await answered(page, model, () => page.click('.dwe-quest-cutform button[type=submit]'));
            assert.match(cut, /\[Skip ahead to a quest\. Jack chose to go straight to this quest: "Get the buyer's ledger back before dawn"\./);
            assert.match(cut, /The quest begins just before dawn\./);
            assert.match(cut, /Main quest: Get the buyer's ledger back before dawn/, 'the quest cut to is the main quest now');
            const chat = await chatOf(page);
            assert.deepEqual([chat.length, chat.at(-1).user, chat.at(-1).mes], [before + 1, false, CUT], 'a reply was asked for with no message of the player\'s');
            assert.equal(await page.isVisible('.dwe-ch-drawer'), false, 'the drawer shut so the reply is seen');

            model.state.replies.push('Another night, told differently.\n\n<say name="Mara" mood="neutral">"Second floor. Go."</say>');
            const again = await answered(page, model, () => page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-regenerate]'));
            assert.match(again, /\[Skip ahead to a quest\./, 'asking for that reply again is still the cut');
            if (await page.locator('[data-action=chapter-swipe][data-way=right]').count()) {
                model.state.replies.push('A third telling of the night.');
                const swiped = await answered(page, model, () => page.click('[data-action=chapter-swipe][data-way=right]'));
                assert.match(swiped, /\[Skip ahead to a quest\./, 'and so is a further version of it');
            }
            assert.ok((await onDisk()).cut, 'the cut is still on');

            model.state.replies.push('The lock gives with a soft click.');
            const after = await answered(page, model, async () => { await page.fill('.dwe-ch-box', 'I cross the street and try the side door.'); await page.click('.dwe-ch-send'); });
            assert.ok(!/Skip ahead to a quest/.test(after), 'the reply to the player\'s next message no longer carries the cut');
            assert.match(after, /I cross the street and try the side door\./);
            assert.equal((await onDisk()).cut, null);
        });

        await t.test('after SillyTavern is loaded again, the quests are as they were left', async () => {
            await page.reload();
            await page.waitForSelector('#dwe-menu-open', { state: 'attached', timeout: 120000 });
            await page.waitForFunction(() => !document.getElementById('preloader'), null, { timeout: 60000 });
            await page.evaluate(() => document.getElementById('dwe-menu-open').click());
            await page.waitForSelector('#dwe-root');
            for (const name of ['Night City', 'Escrow', 'Jack']) {    // a page loaded anew starts at Worlds
                const item = page.locator(`${R}.dwe-item-open:has-text("${name}")`).first();
                await item.waitFor({ timeout: 15000 });
                await item.click();
            }
            await page.waitForSelector(`${R}.dwe-quests`);
            assert.deepEqual(await openTitles(page, `${R}.dwe-quests`), ['Get the buyer\'s ledger back before dawn', 'Pay off the debt to the Tyger Claws'], 'the main quest first: the one that was cut to');
            assert.equal(await page.textContent(`${R}.dwe-quest-main .dwe-quest-title`), 'Get the buyer\'s ledger back before dawn');
            assert.match(await page.textContent(`${R}.dwe-quest-fold`), /Ended quests \(1\)/);
        });

        await t.test('on a phone: the offers over the message box and the drawer as the whole screen under SillyTavern\'s bar', async () => {
            const phone = await browser.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: Math.max(SCALE, 2) });
            phone.on('pageerror', e => errors.push(String(e)));
            await openSillyTavern(phone, st.url);
            await phone.evaluate(() => document.getElementById('dwe-menu-open').click());
            await phone.waitForSelector('#dwe-root');
            for (const name of ['Night City', 'Escrow', 'Jack']) {
                const item = phone.locator(`${R}.dwe-item-open:has-text("${name}")`).first();
                await item.waitFor({ timeout: 15000 });
                await item.click();
            }
            await phone.waitForSelector(`${R}.dwe-quests`);
            const sideways = () => phone.evaluate(() => Math.max(document.documentElement.scrollWidth, document.getElementById('dwe-root').scrollWidth) - innerWidth);
            assert.equal(await sideways(), 0);
            await phone.evaluate(() => { const r = document.getElementById('dwe-root'); r.scrollTop = document.querySelector('.dwe-quests').offsetTop - 70; });
            await shot(phone, 'story-phone');
            await phone.evaluate(() => { document.getElementById('dwe-root').scrollTop = 0; });
            await phone.click(`${R}.dwe-item-open:has-text("The deal")`);
            await phone.waitForSelector('.dwe-chapter .dwe-quest-button', { timeout: 30000 });

            model.state.replies.push('The hinge creaks.\n\n<quests>\nnew: Find the safe behind the painting\n</quests>');
            await answered(phone, model, async () => { await phone.fill('.dwe-ch-box', 'I slip inside.'); await phone.click('.dwe-ch-send'); });
            await phone.waitForSelector('.dwe-quest-bar');
            const bar = await phone.evaluate(() => { const b = document.querySelector('.dwe-quest-bar').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.bottom <= document.querySelector('.dwe-ch-compose').getBoundingClientRect().top + 1; });
            assert.equal(bar, true);
            assert.equal(await sideways(), 0);
            await shot(phone, 'chapter-offers-phone');

            await phone.click('.dwe-quest-button');
            await phone.waitForSelector('.dwe-quest-drawer');
            const up = await phone.evaluate(() => { const p = document.querySelector('.dwe-ch-drawer').getBoundingClientRect(); const view = document.querySelector('.dwe-chapter').getBoundingClientRect(); const bar = document.getElementById('top-bar').getBoundingClientRect(); return { box: [Math.round(p.left), Math.round(p.top - view.top), Math.round(p.width), Math.round(p.bottom)], gap: Math.abs(view.top - bar.bottom) }; });
            assert.deepEqual(up.box, [0, 0, 390, 780], 'the whole of the chapter view');
            assert.ok(up.gap < 1, `which starts where SillyTavern's top bar ends (${up.gap}px off)`);
            assert.equal(await sideways(), 0);
            await shot(phone, 'chapter-drawer-phone');
            await phone.close();
        });

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
