/**
 * The dice inside a real SillyTavern, with a stand-in model. Skipped unless
 * a SillyTavern is at hand: set DWE_ST_DIR to an installed copy
 * (test/support/realSt.mjs says how to get one), or DWE_ST_URL and
 * DWE_ST_DATA for one that is already running.
 *
 * What only a real SillyTavern can show: that a reply really stops at its
 * call, that the roll is in what SillyTavern saves and in what it sends the
 * model next, that carrying on works through its own Continue, with and
 * without streaming, and that its other versions of a reply keep theirs.
 * The second test does the first one's main case again with the server
 * part that keeps replies going (server-plugin/) in between.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted, ROOT } from './support/realSt.mjs';
import { readRolls } from '../src/dice.js';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const OPENING = 'The rain has not stopped in nine days. One lamp lights the loading dock.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>';
const LIBRARY = {
    version: 1,
    attributes: [
        { id: 'attr_str00001', name: 'Strength', abbr: 'STR', skills: [{ id: 'sk_athletic1', name: 'Athletics' }] },
        { id: 'attr_dex00001', name: 'Dexterity', abbr: 'DEX', skills: [{ id: 'sk_stealth01', name: 'Stealth' }] },
        { id: 'attr_cha00001', name: 'Charisma', abbr: 'CHA', skills: [{ id: 'sk_deceive01', name: 'Deception' }] },
    ],
    characters: [
        { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', created: 1, updated: 1, stats: { scores: { attr_dex00001: 16, attr_str00001: 8 }, skills: ['sk_stealth01'], saves: ['attr_dex00001'] } },
        { id: 'char_mara0001', name: 'Mara', kind: 'npc', color: '#e0707c', created: 1, updated: 1, stats: { scores: { attr_cha00001: 18 }, skills: ['sk_deceive01'], saves: [] } },
    ],
};

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const chatOf = (page) => page.evaluate(() => SillyTavern.getContext().chat.map(m => ({ user: !!m.is_user, mes: m.mes, at: m.swipe_id, versions: m.swipes || [] })));
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
const rollsOn = (page, sel = '.dwe-ch-messages > .dwe-msg:last-child') => page.evaluate((s) => [...document.querySelectorAll(`${s} .dwe-roll`)].map(e => [e.querySelector('.dwe-roll-who').textContent, e.querySelector('.dwe-roll-sum').textContent.replace(/\s+/g, ' ').trim(), e.querySelector('.dwe-roll-out')?.textContent || '']), sel);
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

/** The library with its stats is put in SillyTavern's files before the page loads; the rest goes through the app's own screens. */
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
        if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');    // a new story's form can start it as well: this makes it and stays on the campaign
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
const faces = (page, ...list) => page.evaluate((list) => { window.faces.push(...list); }, list);

/** The newest chat file of the stage card, as SillyTavern saved it: its messages' text. */
async function savedChat(dataRoot) {
    const dir = path.join(dataRoot, 'default-user', 'chats', 'dooms-world-engine-stage');
    const name = (await readdir(dir)).find(n => n.startsWith('The deal') && n.endsWith('.jsonl'));
    const lines = (await readFile(path.join(dir, name), 'utf8')).trim().split('\n').map(l => JSON.parse(l));
    return lines.slice(1).map(m => m.mes);
}

const CALL = 'Jack edges along the wall, one eye on the lamp.\n\n<check who="Jack" stat="Dexterity" skill="Stealth" difficulty="hard" why="The guard turns round"/>\n\nHe makes it across unseen, as if the dice had nothing to say about it. '.concat('The night goes on and on. '.repeat(12));
const AFTER = 'A bottle rolls under his boot. The guard\'s head snaps round.\n\n<say name="Guard" mood="anger">"Who\'s there?"</say>';

test('dice in a real SillyTavern', { skip, timeout: 600000 }, async (t) => {
    const model = await makeMockModel({ delayMs: 25, chunk: 6 });
    const st = await startSillyTavern({ modelUrl: model.url });
    await seedLibrary(st.dataRoot);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        await orderDice(page);
        await startChapter(page);

        await t.test('a call the narrator makes stops the reply, is rolled, and the reply is carried on with the result', async () => {
            model.state.replies.push(CALL, AFTER);
            await faces(page, 14);
            const [first, second] = await asked(page, model, 2, () => send(page, 'I keep to the wall and slip past the guard.'));

            // What the model was told: how to call for a roll, and then the roll it must play out.
            assert.match(first, /Write one tag and end your reply right there:\n<check who="Mara" stat="Strength" skill="Athletics" difficulty="hard"/);
            assert.ok(!first.includes('[Dice. This roll'), 'nothing to play out yet');
            assert.match(second, /\[Dice\. This roll was made by the game's own dice and is final:\n- Jack, Dexterity \(Stealth\) check against DC 20 \(Hard\): d20 14, \+5, total 19\. FAILURE by 1, a near miss\./);
            assert.match(second, /Carry on your reply from exactly where it stopped/);
            assert.match(second, /why="The guard turns round" d20="14" mod="3" prof="2" total="19" dc="20" result="failure"/, 'the reply it carries on holds the roll');
            assert.ok(!second.includes('as if the dice had nothing to say'), 'and not what was written past the call');

            const chat = await chatOf(page);
            assert.equal(chat.length, 3);
            const [roll] = readRolls(chat[2].mes);
            assert.deepEqual([readRolls(chat[2].mes).length, roll.rolled, roll.fields.total, roll.fields.result], [1, true, '19', 'failure']);
            assert.ok(chat[2].mes.startsWith('Jack edges along the wall, one eye on the lamp.\n\n<check who="Jack"'), chat[2].mes);
            assert.ok(!chat[2].mes.includes('The night goes on'), 'the reply was stopped: the model never got to the end of it');
            assert.ok(chat[2].mes.includes('The guard\'s head snaps round.'), chat[2].mes);
            assert.ok(chat[2].mes.indexOf('seal="') < chat[2].mes.indexOf('A bottle rolls'), 'the story goes on after the roll');
            assert.equal(chat[2].versions[chat[2].at], chat[2].mes, 'SillyTavern\'s own record of this version is the same text');
            assert.deepEqual(await rollsOn(page), [['Jack', 'd20 14 +5 = 19 vs DC 20 (Hard)', 'Failed']]);
            assert.deepEqual(await savedChat(st.dataRoot), chat.map(m => m.mes), 'what SillyTavern saved holds the roll');
            const own = await page.evaluate(() => document.querySelector('#chat .mes[mesid="2"] .mes_text').innerText);
            assert.ok(own.includes('The guard\'s head snaps round.') && !own.includes('as if the dice had nothing to say') && !own.includes('check who'), `SillyTavern's own screen shows: ${own}`);
        });

        await t.test('the player\'s own roll rides on the message, and the model has the result before it writes', async () => {
            await page.click('.dwe-dice-open');
            await page.click('.dwe-dice-pick input[name=attributeId][value=attr_dex00001]');
            await page.click('.dwe-dice-pick input[name=how][value=sk_stealth01]');
            await page.click('.dwe-dice-pick input[name=difficulty][value=very-hard]');
            await page.click('.dwe-dice-pick button[type=submit]');
            await page.waitForSelector('.dwe-dice-wait');
            model.state.replies.push('The guard walks straight past him.');
            await faces(page, 20);
            const [told] = await asked(page, model, 1, () => send(page, 'I press into the doorway and stop breathing.'));
            assert.match(told, /I press into the doorway and stop breathing\.\n\n<check who="Jack" stat="Dexterity" skill="Stealth" difficulty="Very hard" d20="20"/);
            assert.match(told, /- Jack, Dexterity \(Stealth\) check against DC 25 \(Very hard\): d20 20, \+5, total 25\. A NATURAL 20: it succeeds whatever the total/);
            assert.ok(!told.includes('Carry on your reply'));
            assert.ok(!told.includes('total 19. FAILURE'), 'the roll before it was played out already, and is not told again');
            const chat = await chatOf(page);
            assert.equal(chat.length, 5);
            assert.deepEqual(await rollsOn(page, '.dwe-ch-messages > .dwe-msg-own:nth-last-child(2)'), [['Jack', 'd20 20 +5 = 25 vs DC 25 (Very hard)', 'Natural 20']]);
            assert.equal(await page.locator('.dwe-dice-wait').count(), 0);

            // Another version of the reply is asked for: the same roll is told again, and no die is thrown.
            model.state.replies.push('Nobody sees a thing.');
            await faces(page, 1);
            const [again] = await asked(page, model, 1, () => page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-swipe][data-way=right]'));
            assert.match(again, /d20 20, \+5, total 25\. A NATURAL 20/);
            assert.equal((await chatOf(page))[3].mes, chat[3].mes);
            assert.deepEqual(await page.evaluate(() => window.faces.splice(0)), [1]);
        });

        await t.test('without streaming, the reply is cut at its call before SillyTavern shows or saves it', async () => {
            await page.evaluate(() => window.jQuery('#stream_toggle').prop('checked', false).trigger('input').trigger('change'));
            model.state.replies.push('Mara leans in.\n\n<save who="Jack" stat="Dexterity" against="Mara" with="Charisma" why="He hands over the parcel"/>\n\nAnd of course he hands it over.', 'He keeps hold of it.');
            await faces(page, 9);
            const [, second] = await asked(page, model, 2, () => send(page, 'I keep the parcel behind my back.'));
            assert.match(second, /- Jack, Dexterity saving throw against DC 14 \(Mara's Charisma\): d20 9, \+5, total 14\. SUCCESS by 0/);
            const chat = await chatOf(page);
            assert.equal(chat.length, 7);
            assert.ok(!chat[6].mes.includes('of course he hands it over'), chat[6].mes);
            assert.ok(chat[6].mes.includes('He keeps hold of it.'));
            assert.deepEqual(await rollsOn(page), [['Jack', 'd20 9 +5 = 14 vs DC 14 (Mara\'s Charisma)', 'Passed']]);
            const own = await page.evaluate(() => document.querySelector('#chat .mes[mesid="6"] .mes_text').innerText);
            assert.ok(!own.includes('of course he hands it over') && own.includes('He keeps hold of it.'), `SillyTavern's own screen shows: ${own}`);
            assert.deepEqual(await savedChat(st.dataRoot), chat.map(m => m.mes));
            await page.evaluate(() => window.jQuery('#stream_toggle').prop('checked', true).trigger('input').trigger('change'));
        });

        await t.test('with "wait for me", the reply stops at the roll and the next message plays it out', async () => {
            await page.evaluate(() => { const c = SillyTavern.getContext(); c.extensionSettings.doomsWorldEngine = { ...c.extensionSettings.doomsWorldEngine, dice: { carryOn: false } }; });
            model.state.replies.push('The buyer reaches for the parcel.\n\n<check who="Jack" stat="Strength" difficulty="medium"/>\n\nJack holds on easily.');
            await faces(page, 2);
            const before = model.state.requests.length;
            await asked(page, model, 1, () => send(page, 'I pull it away.'));
            await page.waitForTimeout(600);
            assert.equal(model.state.requests.length, before + 1, 'the model was not asked again by itself');
            const chat = await chatOf(page);
            assert.ok(chat[8].mes.endsWith('/>'), chat[8].mes);
            assert.deepEqual(await rollsOn(page), [['Jack', 'd20 2 −1 = 1 vs DC 15 (Medium)', 'Failed']]);
            model.state.replies.push('The parcel is gone.');
            const [next] = await asked(page, model, 1, () => send(page, 'I swear.'));
            assert.match(next, /- Jack, Strength check against DC 15 \(Medium\): d20 2, −1, total 1\. FAILURE by 14/);
        });

        await t.test('a call followed by a scene block is carried on from the roll, and an empty answer is asked once more', async () => {
            await page.evaluate(() => { const c = SillyTavern.getContext(); c.extensionSettings.doomsWorldEngine = { ...c.extensionSettings.doomsWorldEngine, dice: { carryOn: true } }; });
            const scene = '<scene>\nTime: 9:40 PM\nPlace: the loading dock\n</scene>';
            model.state.replies.push(`Jack tries the side door.\n\n<check who="Jack" stat="Dexterity" difficulty="medium" why="The lock is rusted"/>\n\n${scene}`, '', 'The door gives with a groan.');
            await faces(page, 12);
            const before = (await chatOf(page)).length;
            const [, second, third] = await asked(page, model, 3, () => send(page, 'I try the side door.'));
            for (const text of [second, third]) {
                assert.ok(text.indexOf('</scene>') < text.indexOf('result="failure"'), 'the reply carried on ends on the roll, its scene block in front of it');
                assert.match(text, /Carry on your reply from exactly where it stopped, right after the roll/);
            }
            const chat = await chatOf(page);
            assert.equal(chat.length, before + 2);
            const last = chat.at(-1).mes;
            assert.ok(last.indexOf('seal="') < last.indexOf('The door gives with a groan.'), last);
            assert.ok(last.indexOf('</scene>') < last.indexOf('<check '), last);
        });

        await t.test('with function calling on, the narrator calls the dice tool mid-story and SillyTavern carries the story on from the result, as in DES', async () => {
            await page.evaluate(() => window.jQuery('#openai_function_calling').prop('checked', true).trigger('input'));
            assert.equal(await page.evaluate(() => SillyTavern.getContext().isToolCallingSupported()), true);
            const call = { kind: 'check', who: 'Jack', stat: 'Dexterity', skill: 'Stealth', difficulty: 'Hard', edge: 'none', why: 'The dog wakes' };
            model.state.replies.push({ text: 'Jack lowers himself from the fence, inches above the sleeping dog.', tool: { name: 'dwe_roll', arguments: call } }, 'The dog\'s ear twitches, but it sleeps on.');
            await faces(page, 17);
            const before = (await chatOf(page)).length;
            const [first, second] = await asked(page, model, 2, () => send(page, 'I drop down into the yard.'));
            const req = model.state.requests.at(-2);
            assert.ok((req.tools || []).some(x => x.function && x.function.name === 'dwe_roll'), 'the tool was offered');
            assert.match(first, /call the dwe_roll tool/, 'the narrator was told to call the tool');
            assert.ok(!first.includes('Write one tag and end your reply right there'), 'and not to write a tag');
            assert.match(second, /The game's own dice rolled it, and the result is final:\nJack, Dexterity \(Stealth\) check against DC 20 \(Hard\): d20 17, \+5, total 22\. SUCCESS by 2/, 'the result went back as the tool\'s answer');
            assert.ok(!second.includes('[Dice. This roll'), 'no verdict of the other kind on top');
            const chat = await chatOf(page);
            assert.equal(chat.length, before + 4, 'the player\'s message, the words before the call, the call with its roll, and the story going on');
            assert.equal(chat[before + 1].mes, 'Jack lowers himself from the fence, inches above the sleeping dog.');
            const [roll] = readRolls(chat[before + 2].mes);
            assert.deepEqual([roll.rolled, roll.fields.d20, roll.fields.total, roll.fields.result], [true, '17', '22', 'success'], chat[before + 2].mes);
            assert.equal(chat[before + 3].mes, 'The dog\'s ear twitches, but it sleeps on.');
            assert.deepEqual(await rollsOn(page, '.dwe-ch-messages > .dwe-msg-note:nth-last-child(2)'), [['Jack', 'd20 17 +5 = 22 vs DC 20 (Hard)', 'Passed']]);
            assert.equal(await page.locator('.dwe-ch-messages > .dwe-msg-note:nth-last-child(2) .dwe-note-tag').count(), 0, 'not called kept from the AI');
            assert.deepEqual(await savedChat(st.dataRoot), chat.map(m => m.mes), 'SillyTavern saved the roll with the call');
            await page.evaluate(() => window.jQuery('#openai_function_calling').prop('checked', false).trigger('input'));
        });

        await page.screenshot({ path: path.join(ROOT, 'test', 'out-dice-real-sillytavern.png') });
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close();
    }
});

const ST_DIR = process.env.DWE_ST_DIR || '';
const PLUGIN_AT = ST_DIR ? path.join(ST_DIR, 'plugins', 'dooms-world-engine.mjs') : '';

test('dice in a real SillyTavern, with replies kept going by the server part', { skip: skip || (!ST_DIR && 'needs DWE_ST_DIR, to put the server part in its plugins folder'), timeout: 600000 }, async () => {
    const hadPlugin = existsSync(PLUGIN_AT);
    const before = process.env.SILLYTAVERN_ENABLESERVERPLUGINS;
    await mkdir(path.dirname(PLUGIN_AT), { recursive: true });
    await cp(path.join(ROOT, 'server-plugin', 'dooms-world-engine.mjs'), PLUGIN_AT);
    process.env.SILLYTAVERN_ENABLESERVERPLUGINS = 'true';    // SillyTavern reads its settings from the environment too; its config file is left alone
    const model = await makeMockModel({ delayMs: 25, chunk: 6 });
    let st = null;
    let browser = null;
    try {
        st = await startSillyTavern({ modelUrl: model.url });
        await seedLibrary(st.dataRoot);
        browser = await chromium.launch();
        const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        const went = { started: 0, stopped: 0, direct: 0 };    // how the page asked for replies: through the server part, or SillyTavern's own route
        page.on('request', (r) => {
            if (r.method() !== 'POST') return;
            const at = new URL(r.url()).pathname;
            if (at === '/api/plugins/dooms-world-engine/replies') went.started += 1;
            else if (/^\/api\/plugins\/dooms-world-engine\/replies\/[^/]+\/stop$/.test(at)) went.stopped += 1;
            else if (at === '/api/backends/chat-completions/generate') went.direct += 1;
        });
        await openSillyTavern(page, st.url);
        await orderDice(page);
        const kept = await page.evaluate(async () => (await fetch('/api/plugins/dooms-world-engine/status', { headers: SillyTavern.getContext().getRequestHeaders() })).status);
        assert.equal(kept, 200, 'the server part is running');
        await startChapter(page);

        model.state.replies.push(CALL, AFTER);
        await faces(page, 14);
        const [, second] = await asked(page, model, 2, () => send(page, 'I keep to the wall and slip past the guard.'));
        assert.match(second, /d20 14, \+5, total 19\. FAILURE by 1, a near miss\.[\s\S]*Carry on your reply/);
        await page.waitForTimeout(1500);    // a reply the server part went on writing by itself would land here
        const chat = await chatOf(page);
        assert.equal(chat.length, 3);
        assert.equal(readRolls(chat[2].mes).filter(r => r.rolled).length, 1);
        assert.ok(!chat[2].mes.includes('The night goes on') && !chat[2].mes.includes('as if the dice had nothing to say'), chat[2].mes);
        assert.ok(chat[2].mes.includes('The guard\'s head snaps round.'), chat[2].mes);
        assert.equal(model.state.requests.length, 2, 'the model was asked exactly twice: the reply, and its carrying on');
        assert.deepEqual(await rollsOn(page), [['Jack', 'd20 14 +5 = 19 vs DC 20 (Hard)', 'Failed']]);
        assert.deepEqual(went, { started: 2, stopped: 1, direct: 0 }, 'both went through the server part, and it was told to stop the first at its call');
        assert.deepEqual(errors, []);
    } finally {
        if (browser) await browser.close();
        if (st) await st.stop();
        await model.close();
        if (before === undefined) delete process.env.SILLYTAVERN_ENABLESERVERPLUGINS; else process.env.SILLYTAVERN_ENABLESERVERPLUGINS = before;
        if (!hadPlugin) await rm(PLUGIN_AT, { force: true });
    }
});
