/**
 * The dice in a real browser, over the stand-in SillyTavern with a working
 * chat (test/support/standIn.mjs): a call the narrator makes is rolled
 * where it stands and the reply carried on, the player's own roll rides on
 * the message they send, and the Dice settings. Skipped when Playwright
 * isn't installed. test/dice.realSillyTavern.test.mjs runs the same inside
 * a real SillyTavern when one is at hand.
 *
 * The die is made to order here: the page's source of chance is replaced
 * for the one kind of number a d20 asks for, so `faces` says what comes up.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { serveStandIn, seedChapter, enterSeeded, ROOT } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';
import { readRolls, writeRoll, rollCall, normalizeRules, CHECK } from '../src/dice.js';
import { normalizeLibrary } from '../src/library.js';
import { makeCast } from '../src/cast.js';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const says = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes, extra: {} });
const OPENING = says('The rain has not stopped in nine days. One lamp lights the loading dock.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>');

const LIBRARY = {
    version: 1,
    attributes: [
        { id: 'attr_str00001', name: 'Strength', abbr: 'STR', skills: [{ id: 'sk_athletic1', name: 'Athletics' }] },
        { id: 'attr_dex00001', name: 'Dexterity', abbr: 'DEX', skills: [{ id: 'sk_stealth01', name: 'Stealth' }, { id: 'sk_sleight01', name: 'Sleight of hand' }] },
        { id: 'attr_cha00001', name: 'Charisma', abbr: 'CHA', skills: [{ id: 'sk_deceive01', name: 'Deception' }] },
    ],
    characters: [
        { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', created: 1, updated: 1, stats: { scores: { attr_dex00001: 16, attr_str00001: 8 }, skills: ['sk_stealth01'], saves: ['attr_dex00001'] } },
        { id: 'char_mara0001', name: 'Mara', kind: 'npc', aliases: ['The Fixer'], color: '#e0707c', created: 1, updated: 1, stats: { scores: { attr_cha00001: 18 }, skills: ['sk_deceive01'], saves: [] } },
    ],
};

/** A browser on the stand-in with a chapter and a library with stats seeded, and the chapter entered. */
async function open({ messages = [OPENING], phone = false, settings = null, finished = false, library = LIBRARY } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages });
    await page.evaluate(({ library, settings, finished, ids }) => {
        files['dwe-characters.json'] = JSON.stringify(library);
        if (settings) window.settings.doomsWorldEngine.dice = settings;
        if (finished) {
            const name = `dwe-world-${ids.world}.json`;
            const world = JSON.parse(files[name]);
            world.campaigns[0].stories[0].chapters[0].status = 'ended';
            files[name] = JSON.stringify(world);
        }
        // The die, made to order: a d20 asks for one 32-bit number, and gets the next face from this list.
        window.faces = [];
        const real = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = (cell) => {
            if (cell instanceof Uint32Array && cell.length === 1 && faces.length) { cell[0] = faces.shift() - 1; return cell; }
            return real(cell);
        };
        // What the narrator would be told: the verdict as it stands when each reply begins to arrive.
        window.told = [];
        let fresh = false;
        stctx.eventSource.on(stctx.eventTypes.GENERATION_STARTED, () => { fresh = true; });
        stctx.eventSource.on(stctx.eventTypes.STREAM_TOKEN_RECEIVED, () => { if (fresh) { fresh = false; told.push(prompts['dwe-dice-verdict'].text); } });
    }, { library, settings, finished, ids });
    await enterSeeded(page);
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

/** Into the seeded chapter from the Worlds screen, with the app already up. */
async function intoChapter(page) {
    for (const name of ['Night City', 'Escrow', 'Jack', 'The deal']) await page.click(`.dwe-item-open:has-text("${name}")`);
    await page.waitForSelector('.dwe-chapter');
}

/** A roll as the dice themselves would have written it into a message, with this face up. */
function rolledTag(kind, fields, face) {
    const library = normalizeLibrary(LIBRARY);
    const cast = makeCast(library, [library.characters[0]]);
    return writeRoll(kind, rollCall(kind, fields, { find: cast.find, attributes: library.attributes, rules: normalizeRules({}) }, () => face - 1), { sealed: true });
}

const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-send').hidden && !document.querySelector('.dwe-ch-busy'));
const chatOf = (page) => page.evaluate(() => stctx.chat.map(m => m.mes));
const logOf = (page) => page.evaluate(() => log.filter(l => l === 'stop' || l.startsWith('generate')));
const rollsOn = (page, sel = '.dwe-ch-messages > .dwe-msg:last-child') => page.evaluate((s) => [...document.querySelectorAll(`${s} .dwe-roll`)].map(e => ({
    cls: e.className.replace('dwe-roll ', ''),
    who: e.querySelector('.dwe-roll-who').textContent,
    what: e.querySelector('.dwe-roll-what').textContent,
    sum: e.querySelector('.dwe-roll-sum').textContent.replace(/\s+/g, ' ').trim(),
    out: e.querySelector('.dwe-roll-out')?.textContent || '',
    colour: e.style.getPropertyValue('--dwe-char'),
})), sel);
const send = async (page, text) => { await page.fill('.dwe-ch-box', text); await page.click('.dwe-ch-send'); };
const pick = (page, name, value) => page.click(`.dwe-dice-pick input[name=${name}][value="${value}"]`);

const CALL = 'Jack edges along the wall, one eye on the lamp.\n\n<check who="Jack" stat="Dexterity" skill="Stealth" difficulty="hard" why="The guard turns round"/>\n\nHe makes it across unseen, as if the dice had nothing to say about it.';
const AFTER = '\n\nA bottle rolls under his boot. The guard\'s head snaps round.\n\n<say name="Guard" mood="anger">"Who\'s there?"</say>';

test('dice: a call the narrator makes is rolled where it stands, what ran past it is dropped, and the reply carries on', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        assert.match(await page.evaluate(() => prompts['dwe-dice-rules'].text), /call for a roll at that moment instead of deciding how it goes\. Write one tag and end your reply right there:\n<check who="Mara" stat="Strength" skill="Athletics" difficulty="hard"/);
        assert.match(await page.evaluate(() => prompts['dwe-dice-rules'].text), /stat: Strength, Dexterity or Charisma\./);
        assert.equal(await page.evaluate(() => prompts['dwe-dice-verdict'].text), '');

        await page.evaluate(({ CALL, AFTER }) => { replies.push(CALL, AFTER); faces.push(14); pace.ms = 12; pace.chars = 5; }, { CALL, AFTER });
        await send(page, 'I keep to the wall and slip past the guard.');
        await page.waitForFunction(() => log.includes('generate continue'));
        await idle(page);

        // The reply was stopped at its call, and asked to carry on once.
        assert.deepEqual(await logOf(page), ['generate normal', 'stop', 'generate continue']);
        const chat = await chatOf(page);
        assert.equal(chat.length, 3);
        const rolls = readRolls(chat[2]);
        assert.equal(rolls.length, 1);
        assert.deepEqual([rolls[0].rolled, rolls[0].fields.who, rolls[0].fields.d20, rolls[0].fields.mod, rolls[0].fields.prof, rolls[0].fields.total, rolls[0].fields.dc, rolls[0].fields.result],
            [true, 'Jack', '14', '3', '2', '19', '20', 'failure'], 'rolled on Jack\'s own sheet: Dexterity 16, Stealth practised');
        assert.ok(chat[2].startsWith('Jack edges along the wall, one eye on the lamp.\n\n<check who="Jack" stat="Dexterity" skill="Stealth" difficulty="Hard" why="The guard turns round" d20="14"'), chat[2]);
        assert.ok(!chat[2].includes('as if the dice had nothing to say'), 'what the narrator wrote past its own call is gone');
        assert.ok(chat[2].endsWith(AFTER), 'and the reply went on from the roll');

        // The narrator was told nothing for the first reply, and the roll with its margin for the second.
        const told = await page.evaluate(() => told);
        assert.equal(told.length, 2);
        assert.equal(told[0], '');
        assert.match(told[1], /^\[Dice\. This roll was made by the game's own dice and is final:\n- Jack, Dexterity \(Stealth\) check against DC 20 \(Hard\): d20 14, \+5, total 19\. FAILURE by 1, a near miss\./);
        assert.match(told[1], /At stake: The guard turns round\./);
        assert.match(told[1], /Carry on your reply from exactly where it stopped/);

        // In Doom Scroll: the roll's box where the call stood, then the story after it.
        assert.deepEqual(await rollsOn(page), [{ cls: 'dwe-roll-fail', who: 'Jack', what: 'Dexterity (Stealth) check', sum: 'd20 14 +5 = 19 vs DC 20 (Hard)', out: 'Failed', colour: '#7fb4ff' }]);
        const order = await page.evaluate(() => [...document.querySelectorAll('.dwe-ch-messages > .dwe-msg:last-child .dwe-msg-body > *')].map(e => (e.querySelector('.dwe-roll') ? 'roll' : e.classList.contains('dwe-say') ? 'says' : 'narration')));
        assert.deepEqual(order, ['narration', 'roll', 'narration', 'says']);
        assert.equal(await page.locator('.dwe-ch-messages').getByText('check who=').count(), 0, 'the tag itself is never shown as words');

        // The roll is in the chat's file, so it is there after a reload, on another device, in a copy.
        const saved = await page.evaluate(() => Object.values(chats)[0].at(-1).mes);
        assert.equal(saved, chat[2]);
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-dice-narrator-call.png') });

        // The player's next message has nothing left to play out: the roll was narrated.
        await page.evaluate(() => { replies.push('Jack freezes.'); });
        await send(page, 'I hold my breath.');
        await page.waitForFunction(() => stctx.chat.length === 5);
        await idle(page);
        assert.equal((await page.evaluate(() => told)).at(-1), '');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('dice: a result the narrator writes itself is rolled for real, and "wait for me" stops at the roll', { skip }, async () => {
    const t = await open({ settings: { carryOn: false } });
    const { page } = t;
    try {
        // The narrator pretends the dice were kind. Its numbers are thrown away and the die is thrown.
        const forged = 'Mara smiles.\n\n<check who="Mara" stat="Charisma" skill="Deception" difficulty="medium" d20="20" mod="9" total="29" dc="15" result="success" seal="abc123"/>';
        await page.evaluate((forged) => { replies.push(forged); faces.push(3); }, forged);
        await send(page, 'I ask where the parcel went.');
        await page.waitForFunction(() => stctx.chat.length === 3);
        await idle(page);
        const chat = await chatOf(page);
        const [roll] = readRolls(chat[2]);
        assert.deepEqual([roll.rolled, roll.fields.d20, roll.fields.mod, roll.fields.prof, roll.fields.total, roll.fields.result], [true, '3', '4', '2', '9', 'failure']);
        assert.deepEqual(await rollsOn(page), [{ cls: 'dwe-roll-fail', who: 'Mara', what: 'Charisma (Deception) check', sum: 'd20 3 +6 = 9 vs DC 15 (Medium)', out: 'Failed', colour: '#e0707c' }]);
        assert.deepEqual(await logOf(page), ['generate normal'], 'the rules say wait: nothing was carried on');

        // The roll waits for the player: it is played out in the reply to their next message.
        await page.evaluate(() => { replies.push('She looks away first.'); });
        await send(page, 'I wait her out.');
        await page.waitForFunction(() => stctx.chat.length === 5);
        await idle(page);
        assert.match((await page.evaluate(() => told)).at(-1), /- Mara, Charisma \(Deception\) check against DC 15 \(Medium\): d20 3, \+6, total 9\. FAILURE by 6/);

        // Continue does the same from the button.
        await page.evaluate(() => { replies.push('Go on.\n\n<save who="Jack" stat="Dexterity" difficulty="easy" why="The crate tips"/>', ' It misses him by a hand.'); faces.push(12); });
        await send(page, 'I duck.');
        await page.waitForFunction(() => stctx.chat.length === 7);
        await idle(page);
        assert.deepEqual((await rollsOn(page)).map(r => [r.what, r.sum, r.out]), [['Dexterity saving throw', 'd20 12 +5 = 17 vs DC 10 (Easy)', 'Passed']]);
        await page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-continue]');
        await page.waitForFunction(() => stctx.chat.at(-1).mes.endsWith('It misses him by a hand.'));
        await idle(page);
        assert.match((await page.evaluate(() => told)).at(-1), /Jack, Dexterity saving throw against DC 10 \(Easy\): d20 12, \+5, total 17\. SUCCESS by 7[\s\S]*Carry on your reply/);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('dice: the player\'s own roll is picked by the message box, waits, and is rolled when the message is sent', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        // The die button sits by Send. It opens the picker, which starts on the first stat and the usual difficulty.
        assert.equal(await page.locator('.dwe-ch-compose .dwe-dice-open').count(), 1);
        await page.click('.dwe-dice-open');
        await page.waitForSelector('form.dwe-dice-pick');
        assert.equal(await page.getAttribute('.dwe-dice-open', 'aria-expanded'), 'true');
        assert.equal(await page.locator('.dwe-dice-pick input[name=who]').count(), 0, 'one player: nobody to pick');
        assert.equal(await page.textContent('.dwe-dice-sum'), 'Jack rolls a d20 −1 against 15.');
        await pick(page, 'attributeId', 'attr_dex00001');
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dwe-dice-pick input[name=how]')].map(i => i.nextElementSibling.textContent.trim().replace(/\s*●$/, ''))), ['Plain roll', 'Stealth', 'Sleight of hand', 'Saving throw'], 'the skills follow the stat');
        assert.equal(await page.evaluate(() => document.activeElement.value), 'attr_dex00001', 'the choice just made keeps the focus across the redraw');
        await pick(page, 'how', 'sk_stealth01');
        await pick(page, 'difficulty', 'hard');
        assert.equal(await page.textContent('.dwe-dice-sum'), 'Jack rolls a d20 +5 against 20. +3 Dexterity, +2 practised.');

        // Escape closes the picker and nothing else.
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.dwe-dice-pick').count(), 0);
        assert.equal(await page.isVisible('.dwe-chapter'), true);

        // Picked again, with what could go wrong, and set to wait.
        await page.click('.dwe-dice-open');
        await pick(page, 'attributeId', 'attr_dex00001');
        await pick(page, 'how', 'sk_stealth01');
        await pick(page, 'difficulty', 'hard');
        await page.click('.dwe-dice-more summary');
        await pick(page, 'edge', 'advantage');
        await page.fill('.dwe-dice-pick input[name=why]', 'The guard hears him');
        await page.click('.dwe-dice-pick button[type=submit]');
        await page.waitForSelector('.dwe-dice-wait');
        assert.equal(await page.textContent('.dwe-dice-wait strong'), 'Dexterity (Stealth) check, Hard, with advantage');
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-dice-open').classList.contains('dwe-dice-set')), true);
        assert.equal(await page.evaluate(() => document.activeElement.classList.contains('dwe-ch-box')), true, 'back in the message box, ready to write');
        assert.equal(await page.evaluate(() => stctx.chat.length), 1, 'nothing is rolled or sent yet');
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-dice-waiting.png') });

        // A slash command is SillyTavern's own: the roll goes on waiting.
        await send(page, '/echo hello');
        await page.waitForFunction(() => log.includes('slash /echo hello'));
        await idle(page);
        assert.equal(await page.locator('.dwe-dice-wait').count(), 1);

        // SillyTavern refuses the message: the words come back without the roll's tag, and the roll waits again, unrolled.
        await page.evaluate(() => { window.realGenerate = stctx.generate; stctx.generate = async () => {}; faces.push(2, 2); });
        await send(page, 'I slip past the guard.');
        await page.waitForSelector('.dwe-ch-error:not([hidden])');
        assert.equal(await page.inputValue('.dwe-ch-box'), 'I slip past the guard.');
        assert.equal(await page.locator('.dwe-dice-wait').count(), 1);
        assert.equal(await page.evaluate(() => stctx.chat.length), 1);
        await page.evaluate(() => { stctx.generate = window.realGenerate; faces.length = 0; });

        // Sent for real: rolled now, with advantage, and the tag rides on the message.
        await page.evaluate(() => { replies.push('The guard never turns his head.'); faces.push(6, 17); pace.ms = 30; });
        await page.click('.dwe-ch-send');
        await page.waitForSelector('.dwe-ch-sending .dwe-roll, .dwe-msg-own .dwe-roll');    // the roll shows with the message at once, before SillyTavern has answered
        await page.waitForFunction(() => stctx.chat.length === 3);
        await idle(page);
        const chat = await chatOf(page);
        assert.ok(chat[1].startsWith('I slip past the guard.\n\n<check who="Jack" stat="Dexterity" skill="Stealth" difficulty="Hard" edge="advantage" why="The guard hears him" d20="6,17"'), chat[1]);
        const [roll] = readRolls(chat[1]);
        assert.deepEqual([roll.rolled, roll.fields.total, roll.fields.result], [true, '22', 'success']);
        assert.deepEqual(await rollsOn(page, '.dwe-ch-messages > .dwe-msg-own'), [{ cls: 'dwe-roll-pass', who: 'Jack', what: 'Dexterity (Stealth) check', sum: 'd20 17 +5 = 22 vs DC 20 (Hard)', out: 'Passed', colour: '#7fb4ff' }]);
        assert.match(await page.textContent('.dwe-msg-own .dwe-roll-notes'), /Advantage: the higher of 6 and 17/);
        assert.equal(await page.textContent('.dwe-msg-own .dwe-par:not(.dwe-tagnote)'), 'I slip past the guard.');
        assert.equal(await page.locator('.dwe-dice-wait').count(), 0, 'the roll was used');
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-dice-open').classList.contains('dwe-dice-set')), false);
        const told = await page.evaluate(() => told);
        assert.match(told.at(-1), /- Jack, Dexterity \(Stealth\) check against DC 20 \(Hard\): d20 17 \(the higher of 6 and 17, advantage\), \+5, total 22\. SUCCESS by 2/, 'the narrator had the result before it wrote a word');
        assert.doesNotMatch(told.at(-1), /Carry on your reply/);

        // Asked for again, the reply plays out the same roll: it is not rolled twice.
        await page.evaluate(() => { replies.push('Not a sound.'); faces.push(1); });
        await page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-regenerate]');
        await page.waitForFunction(() => stctx.chat.at(-1).mes === 'Not a sound.');
        await idle(page);
        assert.match((await page.evaluate(() => told)).at(-1), /total 22\. SUCCESS by 2/);
        assert.equal((await chatOf(page))[1], chat[1]);
        assert.deepEqual(await page.evaluate(() => faces), [1], 'no die was thrown for it');
        await page.evaluate(() => { faces.length = 0; });

        // The next pick starts from the last one, and a waiting roll can be dropped.
        await page.click('.dwe-dice-open');
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-dice-pick input[name=how]:checked').value), 'sk_stealth01');
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-dice-pick input[name=edge]:checked').value), '', 'but an edge is for one roll');
        await page.click('.dwe-dice-pick button[type=submit]');
        await page.click('.dwe-dice-wait [data-action=dice-drop]');
        assert.equal(await page.locator('.dwe-dice-wait').count(), 0);
        await page.evaluate(() => { replies.push('Quiet.'); });
        await send(page, 'I listen.');
        await page.waitForFunction(() => stctx.chat.length === 5);
        await idle(page);
        assert.equal(readRolls((await chatOf(page))[3]).length, 0, 'a dropped roll is not rolled');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('dice: on a phone the picker fits, and its button is never under the fold', { skip }, async () => {
    const t = await open({ phone: true });
    const { page } = t;
    try {
        const die = await page.locator('.dwe-dice-open').boundingBox();
        assert.ok(die.width >= 44 && die.height >= 44, 'the die button is big enough for a thumb');
        assert.ok(die.x + die.width <= 390 && die.y + die.height <= 760);
        await page.tap('.dwe-dice-open');
        await page.waitForSelector('form.dwe-dice-pick');
        await page.tap('.dwe-dice-more summary');
        const fits = await page.evaluate(() => {
            const box = (sel) => document.querySelector(sel).getBoundingClientRect();
            const picker = box('.dwe-dice-pick');
            const submit = box('.dwe-dice-pick button[type=submit]');
            const body = document.querySelector('.dwe-dice-pick-body');
            return {
                within: picker.top >= 0 && picker.bottom <= innerHeight && picker.left >= 0 && picker.right <= innerWidth,
                submit: submit.bottom <= innerHeight && submit.top >= 0,
                scrolls: body.scrollHeight > body.clientHeight,
                sideways: document.documentElement.scrollWidth > innerWidth || body.scrollWidth > body.clientWidth,
                box: box('.dwe-ch-box').bottom <= innerHeight,
            };
        });
        assert.deepEqual(fits, { within: true, submit: true, scrolls: true, sideways: false, box: true });
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-dice-picker-phone.png') });
        await page.tap('.dwe-dice-pick button[type=submit]');
        await page.waitForSelector('.dwe-dice-wait');
        const chip = await page.locator('.dwe-dice-wait').boundingBox();
        assert.ok(chip.x >= 0 && chip.x + chip.width <= 390);

        // Settings on a phone: every button of the Dice section is on the screen, none runs off its edge.
        await page.tap('.dwe-ch-back');
        await page.waitForSelector('.dwe-item-open');
        await page.tap('.dwe-crumb:has-text("Worlds")');
        await page.tap('.dwe-tab:has-text("Settings")');
        await page.tap('.dwe-set-row[data-section="play"]');    // Settings is a list of sections: Dice is in "Playing a chapter"
        await page.waitForSelector('.dwe-dice-setting');
        const off = await page.evaluate(() => [...document.querySelectorAll('.dwe-dice-setting [data-action]')].filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).map(b => b.dataset.action));
        assert.deepEqual(off, [], 'no button of the Dice settings is cut off');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('dice: Settings switches them, and a finished chapter still shows its rolls', { skip }, async () => {
    const rolled = `Jack jumps.\n\n${rolledTag(CHECK, { who: 'Jack', stat: 'Strength', difficulty: 'hard' }, 19)}\n\nHe lands short.`;
    const t = await open({ messages: [OPENING, says(rolled)] });
    const { page } = t;
    try {
        assert.equal(await page.locator('.dwe-roll').count(), 1);
        assert.equal(await page.locator('.dwe-dice-open').count(), 1);

        // Settings, Dice: the numbers move, and the main switch takes the dice out of play.
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-item-open');
        await page.click('.dwe-crumb:has-text("Worlds")');
        await page.click('.dwe-tab:has-text("Settings")');
        await page.click('.dwe-set-row[data-section="play"]');
        await page.waitForSelector('.dwe-dice-setting');
        await page.click('[data-action="dice-more-hard"]');
        await page.click('[data-action="dice-more-hard"]');
        await page.click('[data-action="dice-usual-hard"]');
        assert.equal(await page.textContent('.dwe-dice-setting output[aria-label="Hard"]'), '22');
        assert.equal(await page.getAttribute('[data-action="dice-usual-hard"]', 'aria-pressed'), 'true');
        assert.deepEqual(await page.evaluate(() => [settings.doomsWorldEngine.dice.dc.hard, settings.doomsWorldEngine.dice.usual]), [22, 'hard']);
        assert.match(await page.evaluate(() => prompts['dwe-dice-rules'].text), /Write one tag/, 'the chapter is still SillyTavern\'s open chat, and its prompts follow');
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-dice-settings.png'), fullPage: true });

        await page.click('[data-action="dice-narrator"]');
        assert.equal(await page.evaluate(() => prompts['dwe-dice-rules'].text), '', 'the narrator is no longer told how to call for a roll');
        assert.equal(await page.locator('[data-action="dice-carry-on"]').count(), 0);
        await page.click('[data-action="dice-narrator"]');
        await page.click('[data-action="dice-on"]');
        assert.equal(await page.locator('.dwe-dice-setting [data-action]').count(), 1);
        assert.equal(await page.evaluate(() => prompts['dwe-dice-rules'].text + prompts['dwe-dice-verdict'].text), '');

        // Back in the chapter: no die button, a call is left alone, and the roll already made still shows.
        await page.click('.dwe-tab:has-text("Worlds")');
        await intoChapter(page);
        assert.equal(await page.locator('.dwe-dice-open').count(), 0);
        assert.equal(await page.locator('.dwe-roll').count(), 1);
        await page.evaluate(() => { replies.push('Go.\n\n<check who="Jack" stat="Dexterity"/>\n\nAnd on he goes.'); });
        await send(page, 'I run.');
        await page.waitForFunction(() => stctx.chat.length === 4);
        await idle(page);
        assert.deepEqual(await logOf(page), ['generate normal']);
        assert.ok((await chatOf(page))[3].endsWith('And on he goes.'));
        assert.deepEqual((await rollsOn(page)).map(r => r.cls), ['dwe-roll-wait'], 'drawn as a call nobody rolled, never as words');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }

    const read = await open({ messages: [OPENING, says(rolled)], finished: true });
    try {
        await read.page.waitForSelector('.dwe-roll');
        assert.deepEqual((await rollsOn(read.page)).map(r => [r.who, r.sum, r.out]), [['Jack', 'd20 19 −1 = 18 vs DC 20 (Hard)', 'Failed']]);
        assert.equal(await read.page.locator('.dwe-dice-open').count(), 0, 'nothing is rolled in a chapter that is only read');
        assert.deepEqual(read.errors, []);
    } finally {
        await read.close();
    }
});

test('dice and items in one reply: the items note at the call is kept and counted, what came after the cut is not', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        const reply = 'Jack lifts the key off its hook and goes for the gate.\n\n<check who="Jack" stat="Dexterity" skill="Stealth" why="The hinge squeals"/>\n<items>Jack +1 iron key (opens the cellar)</items>\n\nHe is through before anyone looks up, and lifts a purse on the way.\n\n<items>Jack +1 purse</items>';
        const after = '\n\nThe hinge squeals. Heads turn.';
        await page.evaluate(({ reply, after }) => { replies.push(reply, after); faces.push(4); pace.ms = 12; pace.chars = 5; }, { reply, after });
        await send(page, 'I take the key and slip out through the gate.');
        await page.waitForFunction(() => log.includes('generate continue'));
        await idle(page);

        // The items note straight after the call did not stop the reply; the words after it did. The note is still there, the purse is not.
        assert.deepEqual(await logOf(page), ['generate normal', 'stop', 'generate continue']);
        const chat = await chatOf(page);
        assert.match(chat[2], /gate\.\n<items>Jack \+1 iron key \(opens the cellar\)<\/items>\n\n<check [^>]*seal="[^"]+"\/>\n\nThe hinge squeals\. Heads turn\.$/, 'the note moved in front of the call, so the reply was carried on from the roll');
        assert.ok(!chat[2].includes('purse'));
        assert.match((await page.evaluate(() => told)).at(-1), /Jack, Dexterity \(Stealth\) check against DC 15 \(Medium\): d20 4, \+5, total 9\. FAILURE/, 'a roll with a note after it is still played out');

        // The pack holds what the reply as it stands says, and nothing from the words that were dropped.
        const pack = () => page.evaluate((jack) => {
            const kept = files['dwe-items-c_test000001.json'] ? JSON.parse(files['dwe-items-c_test000001.json']) : null;
            return kept ? (kept.packs[jack] || []).map(x => `${x.count} ${x.name.toLowerCase()}`) : null;
        }, ids.jack);
        await page.waitForFunction((jack) => { const f = files['dwe-items-c_test000001.json']; return !!f && (JSON.parse(f).packs[jack] || []).length > 0; }, ids.jack);
        assert.deepEqual(await pack(), ['1 iron key']);
        const drawn = await page.evaluate(() => [...document.querySelectorAll('.dwe-ch-messages > .dwe-msg:last-child .dwe-msg-body > *')].map(e => (e.querySelector('.dwe-roll') ? 'roll' : e.textContent.trim().slice(0, 12))));
        assert.equal(drawn.filter(d => d === 'roll').length, 1);
        assert.equal(await page.locator('.dwe-ch-messages').getByText('<items>').count(), 0, 'neither tag is shown as words');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});
