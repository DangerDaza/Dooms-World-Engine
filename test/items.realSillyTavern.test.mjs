/**
 * Items inside a real SillyTavern, with a stand-in model: what the model
 * is actually sent, and what its replies do to a pack. A chapter is
 * started through the app's own screens and each request the model gets is
 * read: the rules and the list of what is carried are there; a reply that
 * hands an item over puts it in the pack, in the next request and on the
 * panel; asking for a reply again gives back what the old one changed,
 * before the new one is asked for; and with the switch off nothing is
 * sent. Skipped unless a SillyTavern is at hand: set DWE_ST_DIR
 * (test/support/realSt.mjs says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const OPENING = 'The rain has not stopped in nine days. Mara waits under the awning of the noodle bar.';
const RULES = 'Items. The player characters carry items';
const CARRIED = '[Items carried now]';

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });

/** Sends what the player typed and gives back the request the model got for it. */
async function send(page, model, text, reply) {
    const before = model.state.requests.length;
    model.state.replies.push(reply);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await until(() => model.state.requests.length > before, 'the model to be asked');
    await idle(page);
    return model.state.requests[before];
}

/** The block that lists what is carried, as the model was sent it: '' when it was not. */
function carriedIn(model, asked) {
    const text = model.textOf(asked);
    const at = text.indexOf(CARRIED);
    if (at < 0) return '';
    const lines = text.slice(at).split('\n');
    const end = lines.findIndex((l, i) => i > 0 && !/^[^:\n]+: /.test(l));
    return lines.slice(0, end < 0 ? lines.length : end).join('\n');
}

/** What the Items panel's boxes hold, as "Name" or "Name x3", pack by pack. */
const boxes = (page) => page.evaluate(() => [...document.querySelectorAll('#dwe-root .dwe-items-box[data-action="items-open"]')].map((b) => {
    const count = b.querySelector('.dwe-items-box-count');
    return `${b.querySelector('.dwe-items-box-name').textContent}${count ? ` x${count.textContent}` : ''}`;
}));

test('items in a real SillyTavern: what the model is sent, and what its replies do to a pack', { skip, timeout: 600000 }, async () => {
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
            if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');    // a new story's form can start it as well: this makes it and stays on the campaign
            await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        }
        await page.click(`${R}>> text=+ Start chapter`);
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'The deal');
        const jack = page.locator('form[data-action=chapter-start] input[name=players]').first();    // a pack belongs to a character the chapter is played by
        if (!(await jack.isChecked())) await jack.check();
        await page.fill('textarea[name=opening]', OPENING);
        await page.click(`${R}>> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter', { timeout: 30000 });
        await page.waitForSelector(`${R}.dwe-items-button`);

        // 1. the first request: how to record a change, and a list that says nothing is carried, with the player's message still last
        let asked = await send(page, model, 'I shrug. "Traffic."', 'Mara slides a key across the table and counts out coins for the job.\n\n<items>Jack +1 iron key (opens the cellar); party +30 silver coins</items>');
        let text = model.textOf(asked);
        assert.ok(text.includes(RULES), `the rules: ${text}`);
        assert.ok(text.includes('<items>Jack +1 iron key (opens the cellar); Jack -2 arrows; party +30 silver coins</items>'), 'the example names the character who is played');
        assert.equal(carriedIn(model, asked), `${CARRIED}\nJack: nothing`);
        const last = asked.messages.length - 1;
        assert.ok(String(asked.messages[last].content).includes('"Traffic."'), 'the player\'s message is still the last thing read');
        assert.equal(asked.messages.filter(m => String(m.content).includes(CARRIED)).length, 1, 'listed once');

        // 2. that reply's tag is never shown; Doom Scroll draws a row in its place, and the pack and the stash have what it gave
        await page.waitForSelector(`${R}.dwe-items-button .dwe-ch-tool-count`);
        const reply = page.locator(`${R}.dwe-ch-messages > .dwe-msg`).last();
        assert.ok(!(await reply.innerText()).includes('<items>'), 'the tag is not text');
        assert.match((await reply.locator('.dwe-items-said').innerText()).replace(/\s+/g, ' '), /Jack \+1 Iron key.*party \+30 Silver coins/);
        await page.click(`${R}.dwe-items-button`);
        await page.waitForSelector(`${R}.dwe-items[data-mode="list"]`);
        assert.deepEqual(await boxes(page), ['Iron key', 'Silver coins x30']);

        // 3. the next request lists them; this reply uses the key up
        asked = await send(page, model, 'I pocket the key and head for the cellar.', 'The lock gives, and the key snaps off in it.\n\n<items>Jack -1 iron key</items>');
        assert.equal(carriedIn(model, asked), `${CARRIED}\nJack: Iron key (opens the cellar)\nParty stash: Silver coins x30`);
        await until(async () => (await boxes(page)).join() === 'Silver coins x30', 'the key to leave the pack');

        // 4. asking for that reply again gives the key back before the new reply is asked for, and the new one keeps it
        let before = model.state.requests.length;
        model.state.replies.push('The lock gives without a sound.');
        await page.evaluate(() => SillyTavern.getContext().generate('regenerate'));
        await until(() => model.state.requests.length > before, 'the model to be asked again');
        await idle(page);
        assert.equal(carriedIn(model, model.state.requests[before]), `${CARRIED}\nJack: Iron key (opens the cellar)\nParty stash: Silver coins x30`, 'the reply being replaced has given its change back');
        await until(async () => (await boxes(page)).join() === 'Iron key,Silver coins x30', 'the key to be back in the pack');

        // 5. a change made by hand reaches the next request
        await page.click(`${R}.dwe-items-box:has-text("Silver coins")`);
        await page.waitForSelector(`${R}.dwe-items[data-mode="item"]`);
        await page.click(`${R}[data-action="items-less"]`);
        await page.click(`${R}[data-action="items-back"]`);
        await until(async () => (await boxes(page)).join() === 'Iron key,Silver coins x29', 'one coin to be spent');
        asked = await send(page, model, 'I pay the doorman a coin.', 'He steps aside.');
        assert.equal(carriedIn(model, asked), `${CARRIED}\nJack: Iron key (opens the cellar)\nParty stash: Silver coins x29`);

        // 6. deleting the reply that gave the key takes the key with it
        await page.evaluate(async () => {
            const c = SillyTavern.getContext();
            const at = c.chat.findIndex(m => String(m.mes).includes('<items>Jack +1 iron key'));
            await c.deleteMessage(at);
        });
        await until(async () => (await boxes(page)).join() === '', 'the key and the coins to go with the reply that gave them');

        // 7. switched off in Settings: nothing is sent and the pack button is gone
        await page.click(`${R}[data-action="chapter-drawer-close"]`);
        await page.click('.dwe-ch-back');
        await page.click(`${R}.dwe-brand`);
        await page.click(`${R}.dwe-tab:has-text("Settings")`);
        await page.click(`${R}.dwe-set-row[data-section="play"]`);    // Settings is a list of sections: Items is in "Playing a chapter"
        await page.click(`${R}[data-action=items-toggle]`);
        await page.waitForSelector(`${R}.dwe-items-setting:has-text("Switched off")`);
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        for (const name of ['Night City', 'Escrow', 'Jack', 'The deal']) await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
        assert.equal(await page.locator(`${R}.dwe-items-button`).count(), 0);
        asked = await send(page, model, 'I look around.', 'An empty cellar.\n\n<items>Jack +1 lantern</items>');
        text = model.textOf(asked);
        assert.ok(!text.includes(RULES) && !text.includes(CARRIED), 'off means off');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
