/**
 * A reply carried on keeps its marks, inside a real SillyTavern with a
 * stand-in model. Skipped unless a SillyTavern is at hand (set DWE_ST_DIR;
 * test/support/realSt.mjs says how to get one).
 *
 * What only a real SillyTavern can show. Its Continue does not carry on
 * from the reply as the chat holds it: it carries on from the copy it made
 * for the prompt, and writes that copy back as the reply. A person's own
 * Regex scripts marked "only the prompt" have been run on that copy, and a
 * common one takes every tag out of what the model is sent. With such a
 * script, each Continue (the button, and the one the dice ask for after a
 * roll) took out of the saved reply who was speaking, the roll, and the
 * hidden quest and scene blocks, for good.
 *
 * The script and the setting below are the ones in the SillyTavern this
 * was found in.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';
import { readRolls } from '../src/dice.js';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const OPENING = 'The rain has not stopped in nine days. One lamp lights the loading dock.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>';
const LIBRARY = {
    version: 1,
    attributes: [
        { id: 'attr_dex00001', name: 'Dexterity', abbr: 'DEX', skills: [{ id: 'sk_stealth01', name: 'Stealth' }] },
    ],
    characters: [
        { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', created: 1, updated: 1, stats: { scores: { attr_dex00001: 16 }, skills: ['sk_stealth01'], saves: ['attr_dex00001'] } },
        { id: 'char_mara0001', name: 'Mara', kind: 'npc', color: '#e0707c', created: 1, updated: 1 },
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

const withTheScript = (settings) => {
    settings.extension_settings = { ...settings.extension_settings, regex: [CLEAN_HTML] };
    settings.power_user = { ...settings.power_user, collapse_newlines: true };
};

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const chatOf = (page) => page.evaluate(() => SillyTavern.getContext().chat.map(m => ({ user: !!m.is_user, mes: m.mes, at: m.swipe_id, versions: m.swipes || [] })));
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
const send = async (page, text) => { await page.fill('.dwe-ch-box', text); await page.click('.dwe-ch-send'); };

/** Waits until the model has been asked `more` further times and SillyTavern has finished with the last reply. */
async function asked(page, model, more, act) {
    const before = model.state.requests.length;
    await act();
    await until(() => model.state.requests.length >= before + more, `the model to be asked ${more} more time(s)`);
    await until(() => model.state.open === 0, 'the model to finish');
    await idle(page);
    await page.waitForTimeout(150);    // a reply carried on starts a moment after the one before it ends
    await idle(page);
    return model.state.requests.slice(before).map(r => model.textOf(r));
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

/** The die, made to order: a d20 asks the page for one 32-bit number, and gets the next face from window.faces. */
const orderDice = (page) => page.evaluate(() => {
    window.faces = [];
    const real = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (cell) => {
        if (cell instanceof Uint32Array && cell.length === 1 && window.faces.length) { cell[0] = window.faces.shift() - 1; return cell; }
        return real(cell);
    };
});

/** The chapter's chat file as SillyTavern saved it: its messages' text. */
async function savedChat(dataRoot) {
    const dir = path.join(dataRoot, 'default-user', 'chats', 'dooms-world-engine-stage');
    const name = (await readdir(dir)).find(n => n.startsWith('The deal') && n.endsWith('.jsonl'));
    const lines = (await readFile(path.join(dir, name), 'utf8')).trim().split('\n').map(l => JSON.parse(l));
    return lines.slice(1).map(m => m.mes);
}

/** The speakers' rows of the newest message: [name, the colour its words are drawn in]. */
const spoken = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-ch-messages > .dwe-msg:last-child .dwe-say')]
    .map(row => [row.querySelector('.dwe-row-name')?.textContent || '', getComputedStyle(row.querySelector('.dwe-row-text')).color]));

const MARA = 'rgb(224, 112, 124)';    // #e0707c, her dialogue colour in the Workshop

const SCENE = '<scene>\nTime: 9:55 PM\nPlace: The loading dock\nCast:\n- Mara | Mood: annoyed | Doing: checking the time\n</scene>';
const FIRST = `Mara pushes off the wall.\n\n<say name="Mara" mood="annoyance">"Nine days of rain and you pick tonight?"</say>\n\nShe flicks a credit chip between her fingers.\n\n${SCENE}`;
const MORE = 'A van pulls in behind you.\n\n<say name="Mara" mood="fear">"That is not my buyer."</say>';
const CALL = 'Jack edges along the wall.\n\n<say name="Mara" mood="annoyance">"Quietly."</say>\n\n<check who="Jack" stat="Dexterity" skill="Stealth" difficulty="hard" why="The guard turns round"/>\n\nHe makes it across unseen. '.concat('The night goes on and on. '.repeat(12));
const AFTER = 'A bottle rolls under his boot.\n\n<say name="Mara" mood="anger">"I said quietly."</say>';

test('a reply carried on keeps who is speaking, its roll and its hidden blocks, whatever the person\'s own Regex scripts take out of the prompt', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 25, chunk: 6 });
    const st = await startSillyTavern({ modelUrl: model.url, settings: withTheScript });
    await seedLibrary(st.dataRoot);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await orderDice(page);
        await startChapter(page);

        await t.test('the script is at work: the model is sent the earlier replies with their tags taken out', async () => {
            model.state.replies.push(FIRST);
            const [told] = await asked(page, model, 1, () => send(page, 'I shake the rain off my jacket.'));
            assert.ok(told.includes('"You\'re late, Jack."') && !told.includes('<say name="Mara" mood="annoyance">"You\'re late'), 'the opening went out without its tag');
            const chat = await chatOf(page);
            assert.ok(chat[2].mes.includes('<say name="Mara" mood="annoyance">"Nine days of rain'), chat[2].mes);
            assert.deepEqual(await spoken(page), [['Mara', MARA]]);
        });

        await t.test('Continue: the reply keeps its marks, and what was added follows them', async () => {
            const before = (await chatOf(page))[2].mes;
            // A reply that came with thinking: SillyTavern puts the thinking in front of the copy it carries on from, and cuts it off again by its length.
            await page.evaluate(() => { const m = SillyTavern.getContext().chat[2]; m.extra = m.extra || {}; m.extra.reasoning = 'Mara is on edge tonight. Keep her short with him.'; m.extra.reasoning_duration = 1200; });
            model.state.replies.push(MORE);
            const [told] = await asked(page, model, 1, () => page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-continue]'));
            assert.ok(told.includes('<say name="Mara" mood="annoyance">"Nine days of rain and you pick tonight?"</say>'), 'the model is sent the reply it carries on as it was written');
            assert.ok(!told.includes('<say name="Mara" mood="annoyance">"You\'re late'), 'and every other message as the script leaves it');
            assert.ok(told.includes('Mara is on edge tonight. Keep her short with him.'), 'SillyTavern did put the thinking in front, so the cut it makes was put to the test');
            const chat = await chatOf(page);
            assert.equal(chat.length, 3);
            assert.ok(chat[2].mes.startsWith(before), `the reply as it stood is still there, mark for mark:\n${chat[2].mes}`);
            assert.ok(chat[2].mes.includes('<say name="Mara" mood="fear">"That is not my buyer."</say>'), chat[2].mes);
            assert.ok(chat[2].mes.includes('<scene>') && chat[2].mes.includes('</scene>'), 'the scene block is still a block');
            assert.equal(chat[2].versions[chat[2].at], chat[2].mes, 'SillyTavern\'s own record of this version is the same text');
            assert.deepEqual(await spoken(page), [['Mara', MARA], ['Mara', MARA]]);
            assert.equal(await page.locator('.dwe-ch-messages > .dwe-msg:last-child').getByText('Time: 9:55 PM').count(), 0, 'and the scene block is not among the words');
            assert.deepEqual(await savedChat(st.dataRoot), chat.map(m => m.mes), 'what SillyTavern saved is the same');
        });

        await t.test('a roll the narrator calls for: carried on by the dice, the reply keeps the roll and its speakers', async () => {
            model.state.replies.push(CALL, AFTER);
            await page.evaluate(() => { window.faces.push(14); });
            const [, second] = await asked(page, model, 2, () => send(page, 'I keep to the wall and slip past the guard.'));
            assert.match(second, /\[Dice\. This roll was made by the game's own dice and is final:\n- Jack, Dexterity \(Stealth\) check against DC 20 \(Hard\): d20 14, \+5, total 19\./);
            const chat = await chatOf(page);
            assert.equal(chat.length, 5);
            const rolls = readRolls(chat[4].mes);
            assert.deepEqual([rolls.length, rolls[0] && rolls[0].rolled, rolls[0] && rolls[0].fields.total], [1, true, '19'], chat[4].mes);
            assert.ok(chat[4].mes.includes('<say name="Mara" mood="annoyance">"Quietly."</say>'), chat[4].mes);
            assert.ok(chat[4].mes.includes('<say name="Mara" mood="anger">"I said quietly."</say>'), chat[4].mes);
            assert.ok(!chat[4].mes.includes('The night goes on'), 'the reply was stopped at its call');
            assert.deepEqual(await spoken(page), [['Mara', MARA], ['Mara', MARA]]);
            assert.equal(await page.locator('.dwe-ch-messages > .dwe-msg:last-child .dwe-roll').count(), 1);
            assert.deepEqual(await savedChat(st.dataRoot), chat.map(m => m.mes), 'what SillyTavern saved holds the roll and the marks');
        });

        await t.test('without streaming it is the same', async () => {
            await page.evaluate(() => window.jQuery('#stream_toggle').prop('checked', false).trigger('input').trigger('change'));
            const before = (await chatOf(page))[4].mes;
            model.state.replies.push('The guard\'s torch swings round.');
            await asked(page, model, 1, () => page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-continue]'));
            const chat = await chatOf(page);
            assert.ok(chat[4].mes.startsWith(before), chat[4].mes);
            assert.ok(chat[4].mes.includes('The guard\'s torch swings round.'), chat[4].mes);
            assert.deepEqual(await savedChat(st.dataRoot), chat.map(m => m.mes));
            await page.evaluate(() => window.jQuery('#stream_toggle').prop('checked', true).trigger('input').trigger('change'));
        });

        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});
