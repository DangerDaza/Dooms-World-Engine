/**
 * The scene tracker and Cast View inside a real SillyTavern, with a
 * stand-in model: what the model is actually sent, and what Cast View
 * makes of what comes back. A chapter is started through the app's own
 * screens and every request the model gets is read: the narrator is asked
 * for the scene block; a reply that carries one fills Cast View and shows
 * nothing of it among the words; only the newest block goes back out,
 * while the chat keeps every one; someone brought in by hand is announced
 * once, last of all, and no more once answered; a reply with no block or a
 * broken one falls back on the chat; and with the tracker switched off
 * nothing is asked. Skipped unless a SillyTavern is at hand: set
 * DWE_ST_DIR (test/support/realSt.mjs says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const say = (name, mood, line) => `<say name="${name}" mood="${mood}">"${line}"</say>`;
const scene = (time, place, ...cast) => `<scene>\nTime: ${time}\nWeather: Heavy rain\nPlace: ${place}\nCast:\n${cast.map(c => `- ${c}`).join('\n')}\n</scene>`;
const OPENING = `The rain has not stopped in nine days. Mara waits under the awning of the noodle bar.\n\n${say('Mara', 'annoyance', 'You\'re late, Jack.')}`;
const RULE = '[Scene tracker. End every reply with the block below';
const ARRIVAL = '[Rook comes into the scene now. Write their arrival into this reply.]';

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
const cards = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-cv-here .dwe-cv-card')].map(c => c.title));
const facts = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-cv-scene .dwe-cv-fact')].map(f => `${f.querySelector('.dwe-cv-fact-label').textContent}: ${f.querySelector('.dwe-cv-fact-value').textContent}`));
const shows = (page, ...names) => page.waitForFunction((want) => JSON.stringify([...document.querySelectorAll('.dwe-cv-here .dwe-cv-card')].map(c => c.title)) === JSON.stringify(want), names, { timeout: 15000 });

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

async function newCharacter(page, button, name) {
    await page.click(`${R}>> text=${button}`);
    await page.fill(`${R}.dwe-input`, name);
    await page.keyboard.press('Enter');
    await page.waitForSelector(`${R}form[data-action=char-save]`);
    await page.click(`${R}.dwe-crumb:has-text("Characters")`);
}

test('the scene tracker in a real SillyTavern: what the model is sent, and what Cast View makes of the answer', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 5, chunk: 12 });
    const st = await startSillyTavern({ modelUrl: model.url });
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        await page.click(`${R}.dwe-tab:has-text("Characters")`);
        await newCharacter(page, '+ New player character', 'Jack');
        await newCharacter(page, '+ New NPC', 'Mara');
        await newCharacter(page, '+ New NPC', 'Rook');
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

        // 0. the opening has no block: Cast View reads the chat, and Mara spoke
        await page.waitForSelector('.dwe-cv');
        await shows(page, 'Jack', 'Mara');
        assert.deepEqual(await facts(page), [], 'nothing is known of the scene yet');

        // 1. the narrator is asked for the block, in its setup and not in the chat; the reply's block fills Cast View and is never among the words
        const first = `${say('Mara', 'annoyance', 'Traffic.')} She does not believe it.\n\n${say('Guard', 'neutral', 'Arms out.')}\n\n${scene('9:40 PM', 'Under the awning', 'Mara | Mood: wary | Doing: checking the time | Wearing: grey raincoat | Thinks: He had better have it.', 'Guard | Mood: bored')}`;
        let asked = await send(page, model, 'I shrug. "Traffic."', first);
        let text = model.textOf(asked);
        assert.ok(text.includes(RULE), `the narrator is asked for the scene block: ${text}`);
        assert.ok(text.includes('<scene>\nTime: '), 'with its lines');
        assert.ok(text.includes('none to Jack'), 'and told to leave the player out');
        assert.equal(asked.messages.filter(m => String(m.content).includes(RULE)).length, 1, 'asked once');
        const setup = asked.messages.findIndex(m => String(m.content).includes('You are the narrator of an ongoing roleplay'));
        const ruleAt = asked.messages.findIndex(m => String(m.content).includes(RULE));
        const chatAt = asked.messages.findIndex(m => m.role !== 'system');
        assert.ok(setup >= 0 && ruleAt >= setup && ruleAt < chatAt, 'with the narrator\'s setup, before the chat');
        assert.ok(String(asked.messages.at(-1).content).includes('"Traffic."'), 'the player\'s message is still the last thing read');
        await shows(page, 'Jack', 'Mara', 'Guard');
        assert.deepEqual(await facts(page), ['Time: 9:40 PM', 'Weather: Heavy rain', 'Place: Under the awning']);
        const words = await page.evaluate(() => document.querySelector('.dwe-ch-messages').textContent);
        assert.ok(words.includes('Arms out.'));
        for (const hidden of ['Cast:', 'scene>', 'Weather:', 'Mood:', 'checking the time']) assert.ok(!words.includes(hidden), `"${hidden}" is shown among the words`);

        // 2. the newest block goes back to the narrator, so it can carry the scene on
        const second = `The door opens.\n\n${say('Mara', 'amusement', 'He is faster than he looks.')}\n\n${scene('9:55 PM', 'The back room', 'Mara | Mood: amused | Doing: leaning on the door')}`;
        asked = await send(page, model, 'I hold my arms out.', second);
        text = model.textOf(asked);
        assert.ok(text.includes('Time: 9:40 PM') && text.includes('- Guard | Mood: bored'), 'the last reply went out with its block');
        await shows(page, 'Jack', 'Mara');
        assert.deepEqual(await facts(page), ['Time: 9:55 PM', 'Weather: Heavy rain', 'Place: The back room']);

        // 3. only the newest: the older block is cut from what is sent, and the chat itself still has both
        asked = await send(page, model, 'I step inside.', `Warm air.\n\n${scene('9:56 PM', 'The back room', 'Mara | Mood: amused')}`);
        text = model.textOf(asked);
        assert.ok(text.includes('Time: 9:55 PM'), 'the newest block is sent');
        assert.ok(!text.includes('Time: 9:40 PM') && !text.includes('- Guard | Mood: bored'), `the older block is not: ${text}`);
        assert.ok(text.includes('Arms out.'), 'the older reply\'s own words still are');
        const keptInChat = await page.evaluate(() => SillyTavern.getContext().chat.filter(m => !m.is_user && String(m.mes).includes('<scene>')).length);
        assert.equal(keptInChat, 3, 'every reply in the chat keeps its block');

        // 4. Mara's coat is still on, though later blocks left it out
        await page.click('.dwe-cv-here .dwe-cv-card[title="Mara"]');
        await page.waitForSelector('.dwe-cv-detail');
        const sheet = await page.textContent('.dwe-cv-detail');
        assert.ok(sheet.includes('amused') && sheet.includes('grey raincoat'), sheet);
        await page.click('.dwe-cv-x');

        // 5. Rook is brought in by hand: the narrator is told with the very next reply, after everything else, and not again
        await page.click('.dwe-cv-add');
        await page.waitForSelector('.dwe-cv-manage');
        await page.click('.dwe-cv-found .dwe-cv-row:has-text("Rook")');
        await page.waitForSelector('.dwe-cv-here .dwe-cv-card[title="Rook"].dwe-cv-arriving');
        asked = await send(page, model, 'I look around the room.', `${say('Rook', 'neutral', 'That him?')}\n\n${scene('9:58 PM', 'The back room', 'Mara | Mood: amused', 'Rook | Mood: unimpressed')}`);
        text = model.textOf(asked);
        assert.ok(text.includes(ARRIVAL), `the arrival is announced: ${text}`);
        const note = asked.messages.findIndex(m => String(m.content).includes(ARRIVAL));
        assert.ok(note >= asked.messages.length - 2, 'at the very end, with the player\'s message');
        await shows(page, 'Jack', 'Mara', 'Rook');
        await page.waitForFunction(() => !document.querySelector('.dwe-cv-arriving'));
        asked = await send(page, model, 'I nod at Rook.', 'Rook grunts. Rain on the glass.');
        assert.ok(!model.textOf(asked).includes(ARRIVAL), 'once answered, the arrival is not announced again');

        // 6. that last reply had no block at all: the scene stands as it was, and the chat says who is here
        await shows(page, 'Jack', 'Mara', 'Rook');
        assert.deepEqual(await facts(page), ['Time: 9:58 PM', 'Weather: Heavy rain', 'Place: The back room']);

        // 7. a block the model broke (never closed, a stray line, no names it should have) costs nothing: no card for nonsense, nothing of it shown
        asked = await send(page, model, 'I sit.', `${say('Mara', 'neutral', 'Sit.')}\n\n<scene>\nTime 10 PM\n**Weather** = Drizzle\nwhatever this is\nCast:\n- Mara | Mood: calm`);
        await shows(page, 'Jack', 'Mara');
        const after = await page.evaluate(() => document.querySelector('.dwe-ch-messages').textContent);
        assert.ok(!after.includes('whatever this is') && !after.includes('Drizzle'), 'a block left open is still not shown among the words');
        assert.deepEqual(await facts(page), ['Time: 10 PM', 'Weather: Drizzle', 'Place: The back room'], 'what could be read of it was');

        // 8. asking for the reply again: the reply being replaced does not go out, block or words
        const before = model.state.requests.length;
        model.state.replies.push(`${say('Mara', 'neutral', 'Stand, then.')}\n\n${scene('10 PM', 'The back room', 'Mara | Mood: calm')}`);
        await page.evaluate(() => SillyTavern.getContext().generate('regenerate'));
        await until(() => model.state.requests.length > before, 'the model to be asked again');
        await idle(page);
        text = model.textOf(model.state.requests[before]);
        assert.ok(!text.includes('whatever this is'), 'the reply being written again is not sent');
        assert.equal((text.match(/<scene>/g) || []).length, 2, 'the rule\'s own example, and the one newest block still in the chat');

        // 9. switched off on the scene's sheet: nothing is asked, and Cast View goes on reading the chat
        await page.click('.dwe-cv-scene');
        await page.waitForSelector('.dwe-cv-scene-setup');
        await page.click('.dwe-cv-scene-setup input[name="cast-from"][value="chat"]');
        await page.waitForFunction(() => !document.querySelector('.dwe-cv-scene-setup .dwe-cv-field'));
        await page.click('.dwe-cv-x');
        asked = await send(page, model, 'I ask Mara what she thinks.', `${say('Mara', 'neutral', 'I think you talk too much.')}`);
        text = model.textOf(asked);
        assert.ok(!text.includes(RULE), 'off means off');
        assert.ok(!text.includes('<scene>'), 'and with nothing asked, no old block is sent either');
        await shows(page, 'Jack', 'Mara');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
