/**
 * Personalities inside a real SillyTavern, with a stand-in model: what the
 * model is actually sent. Characters with a personality and quotes are
 * made through the app's own screens, a chapter is started, and each
 * request the model gets is read: the notes on whoever is in the scene are
 * there, inside the chat and after the narrator's setup; someone named
 * only in the player's new message is in that very request; a plain word
 * that is also a name brings nobody in; and with the switch off nothing is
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
const OPENING = 'The rain has not stopped in nine days. Mara waits under the awning of the noodle bar.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>';
const NOTES = 'Notes on characters who have come up in the story just now.';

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

async function newCharacter(page, button, name, { personality = '', quotes = [] } = {}) {
    await page.click(`${R}>> text=${button}`);
    await page.fill(`${R}.dwe-input`, name);
    await page.keyboard.press('Enter');
    await page.waitForSelector(`${R}form[data-action=char-save]`);
    if (personality || quotes.length) {
        await page.click(`${R}.dwe-subtabs .dwe-tab:has-text("Personality")`);
        await page.waitForSelector(`${R}form[data-action=personality-save]`);
        await page.fill(`${R}textarea[name=personality]`, personality);
        for (let i = 0; i < quotes.length; i++) {
            if (await page.locator(`${R}textarea[aria-label="Quote ${i + 1}"]`).count() === 0) await page.click(`${R}[data-action=quote-add]`);
            await page.fill(`${R}textarea[aria-label="Quote ${i + 1}"]`, quotes[i]);
        }
        await page.click(`${R}button[type=submit]:has-text("Save")`);
        await page.waitForSelector(`${R}.dwe-saved`);
    }
    await page.click(`${R}.dwe-crumb:has-text("Characters")`);
}

test('personalities in a real SillyTavern: what the model is sent', { skip, timeout: 600000 }, async () => {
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
        await newCharacter(page, '+ New player character', 'Jack', { personality: 'Jack is played, so this is never sent.' });
        await newCharacter(page, '+ New NPC', 'Mara', { personality: 'Dry and guarded. Loyal once won over.', quotes: ['You\'re late. Again.', 'I do trades, not favours.', 'Money first.', 'Nobody is late twice.'] });
        await newCharacter(page, '+ New NPC', 'Hope', { personality: 'Sunny, and a terrible liar.', quotes: ['Oh, that? That was nothing!'] });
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
        await page.fill('textarea[name=opening]', OPENING);
        await page.click(`${R}>> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter', { timeout: 30000 });

        // 1. Mara spoke in the opening: her notes go out with the first reply, inside the chat
        let asked = await send(page, model, 'I shrug. "Traffic."', '<say name="Mara" mood="annoyance">"Traffic."</say> She does not believe it.');
        let text = model.textOf(asked);
        assert.ok(text.includes(`${NOTES} Being listed here does not mean a character is present. Whenever one of them speaks or acts, keep them true to their notes. The quotes are examples of a character's voice, not lines to reuse: write new lines that sound like them.`), 'what the notes are for');
        assert.ok(text.includes('Mara\nPersonality: Dry and guarded. Loyal once won over.\nThings Mara would say:\n- "You\'re late. Again."\n- "I do trades, not favours."\n- "Money first."\n- "Nobody is late twice."'), `Mara's notes: ${text}`);
        assert.ok(!text.includes('never sent'), 'nothing of the kind about the character being played');
        assert.ok(!text.includes('Sunny'), 'Hope has not come up');
        const notes = asked.messages.findIndex(m => String(m.content).includes(NOTES));
        const setup = asked.messages.findIndex(m => String(m.content).includes('You are the narrator of an ongoing roleplay'));
        const last = asked.messages.length - 1;
        assert.equal(asked.messages[notes].role, 'system');
        assert.ok(setup >= 0 && notes > setup, 'after the narrator\'s setup, not in it');
        assert.ok(!String(asked.messages[setup].content).includes(NOTES));
        assert.ok(String(asked.messages[last].content).includes('"Traffic."'), 'the player\'s message is still the last thing read');
        assert.equal(asked.messages.filter(m => String(m.content).includes(NOTES)).length, 1, 'said once');

        // 2. someone named only in the player's new message is in the request that message asks for
        asked = await send(page, model, 'I look past her. "Is Hope around?"', '<say name="Mara" mood="neutral">"Inside."</say>');
        text = model.textOf(asked);
        assert.ok(text.includes('Hope\nPersonality: Sunny, and a terrible liar.\nThings Hope would say:\n- "Oh, that? That was nothing!"\n\nMara\nPersonality: Dry and guarded.'), `Hope first, then Mara: ${text}`);

        // 3. with a few messages in the chat, the notes sit four messages from the end
        asked = await send(page, model, 'I nod and follow Mara in.', 'The bar is warm and loud.');
        const at = asked.messages.findIndex(m => String(m.content).includes(NOTES));
        assert.equal(asked.messages.slice(at + 1).filter(m => m.role !== 'system').length, 4, 'four messages of the chat come after the notes (what other parts add near the end, such as the items carried, is not counted)');

        // 4. a plain word that is also a name brings nobody in
        for (const line of ['i hope so.', 'i hope the rain stops.', 'i hope it does.', 'still i hope.', 'hope is all there is.', 'one more for hope.']) asked = await send(page, model, line, 'Rain on the glass.');
        assert.ok(!model.textOf(asked).includes(NOTES), 'nobody named in the last few messages: no notes at all');

        // 5. asking for the reply again leaves out whoever only the old reply named
        asked = await send(page, model, 'i wait.', 'Hope bursts in, laughing.');
        const before = model.state.requests.length;
        model.state.replies.push('Nobody comes.');
        await page.evaluate(() => SillyTavern.getContext().generate('regenerate'));
        await until(() => model.state.requests.length > before, 'the model to be asked again');
        await idle(page);
        assert.ok(!model.textOf(model.state.requests[before]).includes('Sunny'), 'the reply being replaced does not put Hope in the scene');

        // 6. switched off in Settings: nothing is sent, though Mara is named
        await page.click('.dwe-ch-back');
        await page.click(`${R}.dwe-brand`);
        await page.click(`${R}.dwe-tab:has-text("Settings")`);
        await page.click(`${R}.dwe-set-row[data-section="narrator"]`);    // Settings is a list of sections: Personalities is in "What the narrator is told"
        await page.click(`${R}[data-action=personality-toggle]`);
        await page.waitForSelector(`${R}.dwe-setting:has-text("Switched off. Personalities and quotes stay")`);
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        for (const name of ['Night City', 'Escrow', 'Jack', 'The deal']) await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
        asked = await send(page, model, 'I ask Mara what she thinks.', '<say name="Mara" mood="neutral">"I think you talk too much."</say>');
        assert.ok(!model.textOf(asked).includes(NOTES) && !model.textOf(asked).includes('Dry and guarded'), 'off means off');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
