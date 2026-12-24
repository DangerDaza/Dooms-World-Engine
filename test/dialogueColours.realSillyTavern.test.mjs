/**
 * Who is speaking, marked three ways, inside a real SillyTavern with a
 * stand-in model. Skipped unless a SillyTavern is at hand (set DWE_ST_DIR;
 * test/support/realSt.mjs says how to get one).
 *
 * What only a real SillyTavern can show:
 * - where the rule and its one-line reminder land in the request it builds
 *   (the reminder near the end, the player's message still the last thing
 *   the narrator reads);
 * - that the colours the narrator is told don't depend on what it sees of
 *   its own earlier replies: the Regex script below, marked "only the
 *   prompt", takes every tag out of those, and the taken colours (a
 *   stranger's too) still go out with every reply;
 * - that the one tag for name and colour both is drawn in its colour on
 *   SillyTavern's own screen, which is what makes it "as DES does".
 *
 * The script is the one in the SillyTavern this was built for.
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
const OPENING = 'The rain has not stopped in nine days. One lamp lights the loading dock.\n\n<font color=#e0707c name="Mara" mood="annoyance">"You\'re late, Jack."</font>';
const LIBRARY = {
    version: 1,
    attributes: [],
    characters: [
        { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', created: 1, updated: 1 },
        { id: 'char_mara0001', name: 'Mara', kind: 'npc', color: '#e0707c', created: 1, updated: 1 },
        { id: 'char_chiyo001', name: 'Chiyo', kind: 'npc', created: 1, updated: 1 },    // no colour saved
    ],
};

/** "Clean HTML (From Outgoing Prompt)": takes every tag out of the replies the model is sent, and is marked to touch only the prompt. */
const CLEAN_HTML = {
    id: 'dwe-test-clean-html',
    scriptName: 'Clean HTML (From Outgoing Prompt)',
    findRegex: '/\\s?<(?!\\!--)(?:"[^"]*"|\'[^\']*\'|[^\'">])*>/g',
    replaceString: '',
    trimStrings: [],
    placement: [2],
    disabled: false,
    markdownOnly: false,
    promptOnly: true,
    runOnEdit: true,
    substituteRegex: 0,
    minDepth: null,
    maxDepth: null,
};
const withTheScript = (settings) => { settings.extension_settings = { ...settings.extension_settings, regex: [CLEAN_HTML] }; };

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
const marking = (page) => page.evaluate(() => (SillyTavern.getContext().extensionSettings.doomsWorldEngine || {}).marking);

/** Sends a message and waits for the reply. Answers the request the model was sent, as text, and as its messages. */
async function send(page, model, text, reply) {
    const before = model.state.requests.length;
    model.state.replies.push(reply);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await until(() => model.state.requests.length > before, 'the model to be asked');
    await until(() => model.state.open === 0, 'the model to finish');
    await idle(page);
    const request = model.state.requests[before];
    return { told: model.textOf(request), messages: request.messages || [] };
}

async function seedLibrary(dataRoot) {
    const files = path.join(dataRoot, 'default-user', 'user', 'files');
    await mkdir(files, { recursive: true });
    await writeFile(path.join(files, 'dwe-characters.json'), JSON.stringify(LIBRARY));
}

async function startChapter(page) {
    await page.evaluate(() => document.getElementById('dwe-menu-open').click());
    await page.waitForSelector('#dwe-root');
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
}

/** Picks a way of marking in Settings, by way of the D button, and comes back to the chat. */
async function pickInSettings(page, way) {
    await page.click('#dwe-d .dwe-d-button');
    await page.click('#dwe-d .dwe-d-item[data-do="settings"]');
    await page.click(`${R}.dwe-set-row[data-section="cast-chat"]`);    // Settings is a list of sections: this is in "Doom Scroll"
    await page.waitForSelector(`${R}.dwe-setting:has-text("Who is speaking")`);
    await page.check(`${R}input[data-action=setting-marking][value=${way}]`);
    await page.waitForFunction((w) => (SillyTavern.getContext().extensionSettings.doomsWorldEngine || {}).marking === w, way);
    await page.click('#dwe-d .dwe-d-button');
    await page.click('#dwe-d .dwe-d-item[data-do="back"]');
    await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
}

/** The speakers' rows of the newest message: [name, the colour its words are drawn in]. */
const spoken = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-ch-messages > .dwe-msg:last-child .dwe-say')]
    .map(row => [row.querySelector('.dwe-row-name')?.textContent || '', getComputedStyle(row.querySelector('.dwe-row-text')).color]));

const MARA = 'rgb(224, 112, 124)';     // #e0707c, her dialogue colour in the Workshop
const GUARD = 'rgb(34, 170, 102)';     // #22aa66, the colour the narrator gave him
const REMINDER = '[Every line said aloud in this reply goes inside its speaker\'s';

// The narrator writes Mara in a colour that is not hers, and gives a guard one of his own.
const FIRST = 'Mara pushes off the wall.\n\n<font color=#101010 name="Mara" mood="annoyance">"Nine days of rain and you pick tonight?"</font>\n\nA guard steps out of the booth.\n\n<font color=#22aa66 name="Guard" mood="anger">"Dock\'s closed."</font>';
const SECOND = '<font color=#22aa66 name="Guard" mood="neutral">"I said closed."</font>';

test('who is speaking, three ways: the narrator is told the colours with every reply, and the toggle in Settings is taken up at once', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 15, chunk: 8 });
    const st = await startSillyTavern({ modelUrl: model.url, settings: withTheScript });
    await seedLibrary(st.dataRoot);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await startChapter(page);

        await t.test('where nothing was chosen: by name and colour both, with the taken colours and the reminder near the end', async () => {
            assert.equal(await marking(page), undefined, 'nothing is saved until something is chosen');
            assert.deepEqual(await spoken(page), [['Mara', MARA]], 'the opening, marked both ways, is hers');
            const { told, messages } = await send(page, model, 'I shake the rain off my jacket.', FIRST);
            assert.ok(told.includes('Mark who is speaking, by name and by colour.'), told);
            assert.ok(told.includes('<font color=#5f9ea0 name="Mara" mood="amusement">"You\'re late."</font>'), 'the rule is not something the script touches');
            assert.match(told, /These colours are taken:\n- Jack: #7fb4ff\n- Mara: #e0707c(\n|$)/, 'the Workshop\'s colours for who plays and whoever the story has named');
            assert.ok(!told.includes('Chiyo'), 'nobody the story has not named');
            assert.ok(told.includes('"You\'re late, Jack."') && !told.includes('name="Mara" mood="annoyance"'), 'the script is at work: the opening went out without its tag');
            assert.ok(told.includes(`${REMINDER} <font color=#… name="…" mood="…"> tag`), 'the rule is said again in one line');
            const reminderAt = messages.findIndex(m => String(m.content).includes(REMINDER));
            assert.ok(reminderAt > messages.findIndex(m => String(m.content).includes('"You\'re late, Jack."')), `the reminder is near the end of the chat, after the opening:\n${JSON.stringify(messages.slice(-3))}`);
            assert.ok(String(messages.at(-1).content).includes('I shake the rain off my jacket.') && !String(messages.at(-1).content).includes(REMINDER), 'and the player\'s message is still the last thing read');

            assert.deepEqual(await spoken(page), [['Mara', MARA], ['Guard', GUARD]], 'Mara in her Workshop colour, not the one the line was written in; the guard in the colour he was given');
            const chat = await page.evaluate(() => SillyTavern.getContext().chat.map(m => m.mes));
            assert.equal(chat[2], FIRST, 'the reply is kept as it was written');
        });

        await t.test('a stranger keeps their colour: it is told with the next reply, though the script hid the tag it was written in', async () => {
            const { told } = await send(page, model, 'I show him the manifest.', SECOND);
            assert.match(told, /These colours are taken:\n- Jack: #7fb4ff\n- Mara: #e0707c\n- Guard: #22aa66(\n|$)/);
            assert.ok(told.includes('"Dock\'s closed."') && !told.includes('name="Guard" mood="anger"'), 'the narrator was not shown its own earlier mark');
            assert.deepEqual(await spoken(page), [['Guard', GUARD]]);
        });

        await t.test('SillyTavern\'s own screen shows the colours, since they are in the text itself', async () => {
            await page.click('#dwe-d .dwe-d-button');
            await page.click('#dwe-d .dwe-d-item[data-do="own"]');
            await page.waitForSelector('#chat .mes .mes_text', { state: 'visible' });
            const colours = await page.evaluate(() => [...document.querySelectorAll('#chat .mes[is_user="false"] .mes_text font')].map(f => [f.getAttribute('color'), f.textContent.trim().slice(0, 12)]));
            assert.deepEqual(colours.map(c => String(c[0]).toLowerCase()), ['#e0707c', '#101010', '#22aa66', '#22aa66'], JSON.stringify(colours));
            const shown = await page.evaluate(() => { const f = [...document.querySelectorAll('#chat .mes[is_user="false"] .mes_text font')].pop(); return getComputedStyle(f.querySelector('q') || f).color; });
            assert.equal(shown, GUARD, 'and the quoted words wear the colour');
            await page.click('#dwe-d .dwe-d-button');
            await page.click('#dwe-d .dwe-d-item[data-do="cast"]');
            await page.waitForSelector('.dwe-chapter .dwe-ch-box', { timeout: 30000 });
        });

        await t.test('By colour, picked in Settings: the narrator is asked for the colour alone', async () => {
            await pickInSettings(page, 'colours');
            const { told } = await send(page, model, 'I look at Mara.', 'Mara shrugs. <font color=#e0707c>"He means it."</font>');
            assert.ok(told.includes('Mark who is speaking with colour.') && !told.includes('by name and by colour'), told);
            assert.match(told, /These colours are taken:\n- Jack: #7fb4ff\n- Mara: #e0707c\nGive anyone else/, 'the Workshop\'s colours; a colour alone has no name to list a stranger under');
            assert.ok(told.includes(`${REMINDER} <font color=#…> tag`), 'the reminder follows the choice');
            assert.deepEqual(await spoken(page), [['Mara', MARA]], 'a line in a colour alone is found by the colour');
        });

        await t.test('By name, picked in a chapter\'s options: nothing about colours is said, and Doom Scroll colours the lines itself', async () => {
            await page.click('.dwe-ch-menu');
            await page.check('input[name=marking][value=names]');
            await page.waitForFunction(() => (SillyTavern.getContext().extensionSettings.doomsWorldEngine || {}).marking === 'names');
            await page.keyboard.press('Escape');
            const { told } = await send(page, model, 'I ask her who he is.', '<say name="Mara" mood="amusement">"Nobody you want to know."</say> <say name="Chiyo" mood="joy">"Hello!"</say>');
            assert.ok(told.includes('inside a say tag that names the speaker') && !/colour/.test(told.slice(told.indexOf('Mark who is speaking'), told.indexOf('Mark who is speaking') + 400)), told);
            assert.ok(!told.includes('These colours are taken'));
            assert.ok(told.includes(`${REMINDER} <say name="…" mood="…"> tag`));
            const rows = await spoken(page);
            assert.deepEqual([rows[0], rows[1][0]], [['Mara', MARA], 'Chiyo']);
            assert.notEqual(rows[1][1], 'rgb(0, 0, 0)', 'someone with no colour saved still has one');

            // and the same choice shows in Settings
            await page.click('#dwe-d .dwe-d-button');
            await page.click('#dwe-d .dwe-d-item[data-do="settings"]');
            await page.click(`${R}.dwe-set-row[data-section="cast-chat"]`);
            await page.waitForSelector(`${R}.dwe-setting:has-text("Who is speaking")`);
            assert.equal(await page.isChecked(`${R}input[data-action=setting-marking][value=names]`), true);
        });

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
