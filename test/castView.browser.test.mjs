/**
 * Cast View in a real browser, over the stand-in SillyTavern with a working
 * chat (test/support/standIn.mjs): the scene and who is in it beside the
 * chat, kept in step while a reply is written, and everything its buttons
 * do. Skipped when Playwright isn't installed.
 * test/castView.realSillyTavern.test.mjs runs the scene tracker inside a
 * real SillyTavern when one is at hand.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const now = 1;
const IDS = { jack: 'char_jack0001', mara: 'char_mara0001', rook: 'char_rook0001', sable: 'char_sabl0001' };
const CHARACTERS = [
    { id: IDS.jack, name: 'Jack', kind: 'player', description: 'A courier who owes everyone.', color: '#7fb4ff', created: now, updated: now },
    { id: IDS.mara, name: 'Mara', kind: 'npc', aliases: ['The Fixer'], pronouns: 'she/her', description: 'A fixer who has never once been early.', color: '#e0707c', created: now, updated: now },
    { id: IDS.rook, name: 'Rook', kind: 'npc', color: '#cfae3c', created: now, updated: now },
    { id: IDS.sable, name: 'Sable', kind: 'npc', color: '#a97bf0', created: now, updated: now },
];
const say = (name, mood, line) => `<say name="${name}" mood="${mood}">"${line}"</say>`;
const scene = (time, place, ...cast) => `<scene>\nTime: ${time}\nWeather: Heavy rain\nPlace: ${place}\nCast:\n${cast.map(c => `- ${c}`).join('\n')}\n</scene>`;
const OPENING = {
    name: 'Narrator', is_user: false, is_system: false, extra: {},
    mes: `The rain has not stopped in nine days.\n\n${say('Mara', 'annoyance', 'You\'re late, Jack.')}\n\n${say('Guard', 'neutral', 'Arms out.')}\n\n${scene('9:40 PM', 'Under the Kessler overpass', 'Mara | Mood: wary | Doing: checking the time | Wearing: grey raincoat | Thinks: He had better have it.', 'Guard | Mood: bored | Doing: scanning for weapons')}`,
};
const REPLY = `The door opens before either of you reaches it.\n\n${say('Rook', 'neutral', 'That him? He is smaller than you said.')}\n\n${say('Mara', 'amusement', 'He is faster than he looks.')}\n\nInside, the air is warm.\n\n${scene('9:55 PM', 'The back room', 'Mara | Mood: amused | Doing: leaning on the door', 'Rook | Mood: unimpressed | Doing: watching Jack\'s hands')}`;

async function open({ messages = [OPENING], phone = false, finished = false, settings = null } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages, characters: CHARACTERS });
    if (settings) await page.evaluate((s) => { Object.assign(window.settings.doomsWorldEngine, s); }, settings);
    if (finished) {
        await page.evaluate((id) => {
            const name = `dwe-world-${id}.json`;
            const world = JSON.parse(files[name]);
            const chapter = world.campaigns[0].stories[0].chapters[0];
            chapter.status = 'ended';
            chapter.endedAt = 2;
            files[name] = JSON.stringify(world);
        }, ids.world);
    }
    await enterSeeded(page);
    await page.waitForSelector('.dwe-cv');
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-send').hidden && !document.querySelector('.dwe-ch-busy'));
const cards = (page, row = '.dwe-cv-here') => page.evaluate((r) => [...document.querySelectorAll(`${r} .dwe-cv-card`)].map(c => c.title), row);
const facts = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-cv-scene .dwe-cv-fact')].map(f => `${f.querySelector('.dwe-cv-fact-label').textContent}: ${f.querySelector('.dwe-cv-fact-value').textContent}`));
const prompt = (page, key) => page.evaluate((k) => (prompts[k] ? prompts[k].text : ''), key);
const storyText = (page) => page.evaluate(() => document.querySelector('.dwe-ch-messages').textContent);
const count = (page, sel) => page.locator(sel).count();
const kept = (page, ids) => page.evaluate((id) => JSON.parse(files[`dwe-world-${id}.json`]).campaigns[0].stories[0].chapters[0].cast, ids.world);
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 10000 });

test('Cast View: the scene and who is in it, read from the hidden block, which is never among the words', { skip }, async () => {
    const { page, errors, close } = await open();
    try {
        assert.deepEqual(await cards(page), ['Jack', 'Mara', 'Guard']);
        assert.deepEqual(await facts(page), ['Time: 9:40 PM', 'Weather: Heavy rain', 'Place: Under the Kessler overpass']);
        assert.equal(await page.textContent('.dwe-cv-count'), '3 here');
        assert.equal(await page.textContent('.dwe-cv-toggle .dwe-cv-badge'), '3');
        const text = await storyText(page);
        assert.ok(text.includes('You\'re late, Jack.'));
        for (const hiddenWord of ['Cast:', 'scene>', 'Weather:', 'checking the time', 'Mood:']) assert.ok(!text.includes(hiddenWord), `"${hiddenWord}" is shown among the words`);
        assert.equal(await count(page, '.dwe-cv-you'), 1, 'the player\'s own card is marked');
        assert.equal(await count(page, '.dwe-cv-stranger'), 1, 'the guard is nobody the Workshop knows');

        // the narrator is asked for the block
        const rule = await prompt(page, 'dwe-here');
        assert.match(rule, /<scene>\nTime: /);
        assert.match(rule, /none to Jack/);

        // one character's sheet: what the tracker said of her, then what the Workshop knows
        await page.click('.dwe-cv-here .dwe-cv-card[title="Mara"]');
        await page.waitForSelector('.dwe-cv-detail');
        const sheet = await page.textContent('.dwe-cv-detail');
        for (const word of ['Mara', 'she/her', 'wary', 'checking the time', 'grey raincoat', 'He had better have it.', 'A fixer who has never once been early.', 'Open in the Workshop', 'Hide']) assert.ok(sheet.includes(word), `the sheet lacks "${word}"`);
        assert.equal(await page.getAttribute('.dwe-cv-here .dwe-cv-card[title="Mara"]', 'aria-current'), 'true');
        await page.keyboard.press('Escape');
        assert.equal(await count(page, '.dwe-cv-detail'), 0, 'Escape closes the sheet');
        assert.equal(await count(page, '.dwe-chapter'), 1, 'and not the chapter');

        // the player's own sheet has nothing to hide or bring in
        await page.click('.dwe-cv-here .dwe-cv-card[title="Jack"]');
        assert.equal(await count(page, '.dwe-cv-detail [data-action="cast-hide"]'), 0);
        await page.click('.dwe-cv-x');
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('Cast View: kept in step while a reply is written, and the newest block has the last word', { skip }, async () => {
    const { page, errors, close } = await open();
    try {
        await page.evaluate((reply) => { replies.push(reply); pace.ms = 12; pace.chars = 5; }, REPLY);
        await page.fill('.dwe-ch-box', 'I hold my arms out.');
        await page.click('.dwe-ch-send');
        // Rook speaks: he is here at once, before the block has said so
        await until(page, () => [...document.querySelectorAll('.dwe-cv-here .dwe-cv-card')].some(c => c.title === 'Rook'));
        const during = await cards(page);
        assert.ok(during.includes('Guard'), 'the last finished block still stands while the new one is written');
        await until(page, () => !!document.querySelector('.dwe-cv-here .dwe-cv-speaking'));
        // while the block itself is written, nothing of it shows and nobody is made of half a name
        const seen = await page.evaluate(async () => {
            const out = new Set();
            const leaked = [];
            while (document.body.dataset.generating === 'true') {
                for (const c of document.querySelectorAll('.dwe-cv .dwe-cv-card')) out.add(c.title);
                const text = document.querySelector('.dwe-ch-messages').textContent;
                if (/Cast:|scene>|Mood:|Time:/.test(text)) leaked.push(text.slice(-80));
                await new Promise(r => setTimeout(r, 15));
            }
            return { names: [...out], leaked };
        });
        assert.deepEqual(seen.leaked, [], 'the block showed among the words while it was written');
        for (const name of seen.names) assert.ok(['Jack', 'Mara', 'Guard', 'Rook'].includes(name), `a card for "${name}" was made while the reply was written`);
        await idle(page);
        await until(page, () => document.querySelectorAll('.dwe-cv-here .dwe-cv-card').length === 3);
        assert.deepEqual(await cards(page), ['Jack', 'Mara', 'Rook'], 'the guard was left at the door');
        assert.deepEqual(await facts(page), ['Time: 9:55 PM', 'Weather: Heavy rain', 'Place: The back room']);
        assert.equal(await count(page, '.dwe-cv-speaking'), 0, 'nobody is speaking once the reply is done');
        assert.equal(await page.textContent('.dwe-cv-was-toggle'), 'Earlier in this chapter · 1');
        await page.click('.dwe-cv-was-toggle');
        assert.deepEqual(await cards(page, '.dwe-cv-was'), ['Guard']);

        // Mara's mood picture follows what she last spoke with; her coat is still on though the new block left it out
        await page.click('.dwe-cv-here .dwe-cv-card[title="Mara"]');
        const sheet = await page.textContent('.dwe-cv-detail');
        assert.ok(sheet.includes('amused') && sheet.includes('leaning on the door') && sheet.includes('grey raincoat'), sheet);
        await page.click('.dwe-cv-x');

        // only the newest block would be sent, and the chat itself keeps both
        const sent = await page.evaluate(() => {
            const copy = stctx.chat.map(m => ({ ...m }));
            window.dweBeforePrompt(copy, 4096, () => {}, 'normal');
            return { sent: copy.map(m => m.mes.includes('<scene>')), kept: stctx.chat.map(m => m.mes.includes('<scene>')), first: copy[0].mes };
        });
        assert.deepEqual(sent.sent, [false, false, true]);
        assert.deepEqual(sent.kept, [true, false, true]);
        assert.ok(sent.first.includes('Arms out.') && !sent.first.includes('Cast:'));
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('Cast View: bring someone in, hide and show, and add someone the narrator made up', { skip }, async () => {
    const { page, errors, ids, close } = await open();
    try {
        // bring Sable in: found by typing, here at once, and the narrator is told
        await page.click('.dwe-cv-add');
        await page.waitForSelector('.dwe-cv-manage');
        assert.equal(await page.evaluate(() => document.activeElement.classList.contains('dwe-cv-find')), true, 'the box is ready to type in on a wide screen');
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dwe-cv-found .dwe-cv-row-name')].map(e => e.textContent)), ['Rook', 'Sable'], 'everyone in the Workshop who is not here');
        await page.keyboard.type('sa');
        await until(page, () => document.querySelectorAll('.dwe-cv-found .dwe-cv-row').length === 1);
        assert.equal(await page.inputValue('.dwe-cv-find'), 'sa', 'the box was not drawn again under the typing');
        await page.click('.dwe-cv-found .dwe-cv-row:has-text("Sable")');
        await page.waitForSelector('.dwe-cv-here .dwe-cv-card[title="Sable"].dwe-cv-arriving');
        assert.deepEqual(await cards(page), ['Jack', 'Mara', 'Guard', 'Sable']);
        assert.equal(await page.textContent('.dwe-cv-here .dwe-cv-card[title="Sable"] .dwe-cv-tag'), 'Arriving');
        await until(page, () => /Sable comes into the scene now/.test(prompts['dwe-arrivals']?.text || ''));
        assert.deepEqual(await kept(page, ids), { in: [{ id: IDS.sable, at: 1 }], out: [] });
        assert.equal(await count(page, '.dwe-cv-manage'), 0, 'the sheet closes once she is in');

        // the narrator answers: she is no longer arriving, and is not announced again
        await page.evaluate((reply) => { replies.push(reply); pace.ms = 2; pace.chars = 40; }, `${say('Sable', 'neutral', 'Evening.')}\n\n${scene('10 PM', 'The back room', 'Mara', 'Sable', 'Guard')}`);
        await page.fill('.dwe-ch-box', 'I look up.');
        await page.click('.dwe-ch-send');
        await idle(page);
        await until(page, () => !document.querySelector('.dwe-cv-arriving'));
        await until(page, () => (prompts['dwe-arrivals']?.text || '') === '');    // the note is gone once the reply is written

        // hide Mara: off Cast View, kept on the chapter, and back with "Show again"
        await page.click('.dwe-cv-here .dwe-cv-card[title="Mara"]');
        await page.click('.dwe-cv-detail [data-action="cast-hide"]');
        await until(page, () => ![...document.querySelectorAll('.dwe-cv-here .dwe-cv-card')].some(c => c.title === 'Mara'));
        assert.deepEqual((await kept(page, ids)).out, [IDS.mara]);
        await page.click('.dwe-cv-add');
        await page.waitForSelector('.dwe-cv-manage');
        assert.ok((await page.textContent('.dwe-cv-manage-body')).includes('Hidden from Cast View'));
        await page.click('.dwe-cv-manage-body [data-action="cast-show"]');
        await until(page, () => [...document.querySelectorAll('.dwe-cv-here .dwe-cv-card')].some(c => c.title === 'Mara'));
        assert.deepEqual((await kept(page, ids)).out, []);
        await page.click('.dwe-cv-x');

        // the guard is nobody the Workshop knows: one press adds him
        await page.click('.dwe-cv-here .dwe-cv-card[title="Guard"]');
        assert.ok((await page.textContent('.dwe-cv-detail')).includes('Not in the Workshop'));
        await page.click('.dwe-cv-detail [data-action="cast-adopt"]');
        await until(page, () => JSON.parse(files['dwe-characters.json']).characters.some(c => c.name === 'Guard'));
        await until(page, () => !!document.querySelector('.dwe-cv-detail [data-action="go"]'));
        assert.equal(await count(page, '.dwe-cv-here .dwe-cv-stranger'), 0);
        const guard = await page.evaluate(() => JSON.parse(files['dwe-characters.json']).characters.find(c => c.name === 'Guard'));
        assert.equal(guard.kind, 'npc');
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('Cast View: the scene\'s sheet chooses what the tracker keeps, and the narrator is asked for just that', { skip }, async () => {
    const { page, errors, close } = await open();
    try {
        await page.click('.dwe-cv-scene');
        await page.waitForSelector('.dwe-cv-scene-sheet');
        assert.equal(await page.getAttribute('.dwe-cv-scene', 'aria-expanded'), 'true');
        const ticked = () => page.evaluate(() => [...document.querySelectorAll('.dwe-cv-scene-setup input[data-action="cast-field"]')].map(i => `${i.dataset.kind}:${i.value}:${i.checked ? 'on' : 'off'}`));
        assert.deepEqual(await ticked(), ['scene:time:on', 'scene:date:on', 'scene:weather:on', 'scene:place:on', 'person:mood:on', 'person:doing:on', 'person:wearing:on', 'person:thinks:on']);

        // untick the weather: gone from what is asked and from what is shown; the tick box keeps the key focus
        await page.focus('.dwe-cv-scene-setup input[value="weather"]');
        await page.keyboard.press('Space');
        await until(page, () => !(prompts['dwe-here']?.text || '').includes('Weather:'));
        assert.deepEqual(await facts(page), ['Time: 9:40 PM', 'Place: Under the Kessler overpass']);
        assert.equal(await page.evaluate(() => document.activeElement.value), 'weather', 'the key focus stayed on the box that was ticked');
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.castView.scene), ['time', 'date', 'place']);

        // a field of the person's own, with what the narrator should put there
        await page.fill('.dwe-cv-add-field[data-kind="scene"] input', 'Moon phase: new, waxing, full or waning');
        await page.press('.dwe-cv-add-field[data-kind="scene"] input', 'Enter');
        await until(page, () => (prompts['dwe-here']?.text || '').includes('Moon phase: new, waxing, full or waning'));
        assert.equal(await page.inputValue('.dwe-cv-add-field[data-kind="scene"] input'), '');
        assert.ok((await ticked()).includes('scene:moon phase:on'));
        await page.fill('.dwe-cv-add-field[data-kind="scene"] input', 'MOON PHASE');
        await page.click('.dwe-cv-add-field[data-kind="scene"] button');
        await page.waitForSelector('.dwe-cv-scene-sheet .dwe-error');
        assert.match(await page.textContent('.dwe-cv-scene-sheet .dwe-error'), /already tracked/);

        // a detail of each character, off and on again
        await page.click('.dwe-cv-scene-setup input[data-kind="person"][value="thinks"]');
        await until(page, () => !(prompts['dwe-here']?.text || '').includes('Thinks:'));
        await page.click('.dwe-cv-x');
        await page.click('.dwe-cv-here .dwe-cv-card[title="Mara"]');
        assert.ok(!(await page.textContent('.dwe-cv-detail')).includes('He had better have it.'), 'her thought is no longer shown');
        await page.click('.dwe-cv-x');

        // a reply with the new field: shown as soon as the narrator reports it
        await page.evaluate((reply) => { replies.push(reply); pace.ms = 2; pace.chars = 60; }, `Clouds part.\n\n<scene>\nTime: 10 PM\nMoon phase: full\nPlace: The yard\nCast: Mara\n</scene>`);
        await page.fill('.dwe-ch-box', 'I look up.');
        await page.click('.dwe-ch-send');
        await idle(page);
        await until(page, () => document.querySelectorAll('.dwe-cv-scene .dwe-cv-fact').length === 3);
        assert.deepEqual(await facts(page), ['Time: 10 PM', 'Place: The yard', 'Moon phase: full']);

        // the tracker off: nothing is asked, the chat is read; and on again
        await page.click('.dwe-cv-scene');
        await page.click('.dwe-cv-scene-setup input[name="cast-from"][value="chat"]');
        await until(page, () => (prompts['dwe-here']?.text ?? 'x') === '');
        await until(page, () => !document.querySelector('.dwe-cv-scene-setup input[data-action="cast-field"]'));    // no tick boxes while it is off
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.castView.from), 'chat');
        await page.click('.dwe-cv-scene-setup input[name="cast-from"][value="tracker"]');
        await until(page, () => (prompts['dwe-here']?.text || '').includes('<scene>'));
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('Cast View: folded away with its button, and it stays so', { skip }, async () => {
    const { page, errors, close } = await open();
    try {
        assert.equal(await page.getAttribute('.dwe-chapter', 'data-cv'), 'open');
        assert.equal(await page.getAttribute('.dwe-cv-toggle', 'aria-expanded'), 'true');
        const wide = await page.evaluate(() => document.querySelector('.dwe-ch-scroll').getBoundingClientRect().width);
        await page.click('.dwe-cv-toggle');
        assert.equal(await page.getAttribute('.dwe-chapter', 'data-cv'), 'closed');
        assert.equal(await page.isVisible('.dwe-cv'), false);
        assert.ok(await page.evaluate(() => document.querySelector('.dwe-ch-scroll').getBoundingClientRect().width) > wide, 'the chat takes the room');
        assert.equal(await page.evaluate(() => localStorage.getItem('dwe-cast-open')), '0');
        assert.equal(await page.textContent('.dwe-cv-toggle .dwe-cv-badge'), '3', 'the button still says how many are here');
        // leave the chapter and come back: still folded
        await page.click('.dwe-ch-back');
        await page.click('.dwe-item-open:has-text("The deal")');
        await page.waitForSelector('.dwe-chapter');
        assert.equal(await page.getAttribute('.dwe-chapter', 'data-cv'), 'closed');
        await page.click('.dwe-cv-toggle');
        assert.equal(await page.isVisible('.dwe-cv'), true);
        assert.deepEqual(await cards(page), ['Jack', 'Mara', 'Guard']);
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('Cast View on a phone: a row of faces above the message box, sheets over the chat, and the page never scrolls sideways', { skip }, async () => {
    const { page, errors, close } = await open({ phone: true });
    try {
        const box = (sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, width: r.width }; }, sel);
        const row = await box('.dwe-cv');
        const messages = await box('.dwe-ch-scroll');
        const write = await box('.dwe-ch-box');
        assert.ok(row.top >= messages.bottom - 1 && row.bottom <= write.top + 1, 'the row sits between the messages and the message box');
        assert.ok(row.height < 80, `the row is ${row.height}px tall`);
        assert.deepEqual(await cards(page), ['Jack', 'Mara', 'Guard']);
        assert.equal(await page.isVisible('.dwe-cv-plus'), true);
        assert.equal(await page.isVisible('.dwe-cv-add'), false, 'the wide screen\'s button is not here');
        assert.equal(await page.isVisible('.dwe-cv-scene'), true);
        const face = await box('.dwe-cv-here .dwe-cv-card');
        assert.ok(face.width >= 44 && face.height >= 44, 'a face is big enough for a thumb');
        const sideways = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth || document.querySelector('.dwe-chapter').scrollWidth > window.innerWidth);
        assert.equal(await sideways(), false);

        await page.tap('.dwe-cv-here .dwe-cv-card[title="Mara"]');
        await page.waitForSelector('.dwe-cv-detail');
        const sheet = await box('.dwe-cv-sheet');
        assert.ok(sheet.bottom <= row.top + 1 && sheet.top >= 0, 'the sheet opens upward from the row, over the chat');
        assert.ok((await page.textContent('.dwe-cv-detail')).includes('checking the time'));
        assert.equal(await sideways(), false);
        await page.tap('.dwe-cv-x');

        // the + tile: bring someone in; the box is not typed in by itself, so the keyboard doesn't cover the sheet it opened
        await page.tap('.dwe-cv-plus');
        await page.waitForSelector('.dwe-cv-manage');
        assert.equal(await page.evaluate(() => document.activeElement.classList.contains('dwe-cv-find')), false);
        assert.ok((await page.textContent('.dwe-cv-manage-body')).includes('Sable'));
        await page.tap('.dwe-cv-found .dwe-cv-row:has-text("Sable")');
        await page.waitForSelector('.dwe-cv-here .dwe-cv-card[title="Sable"].dwe-cv-arriving');

        // the scene's tile opens its sheet, with the tick boxes
        await page.tap('.dwe-cv-scene');
        await page.waitForSelector('.dwe-cv-scene-sheet .dwe-cv-field');
        assert.ok((await page.textContent('.dwe-cv-scene-facts')).includes('Under the Kessler overpass'));
        assert.equal(await sideways(), false);
        await page.tap('.dwe-cv-x');

        // typing a message: the row steps aside where the keyboard takes the room
        const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
        await page.focus('.dwe-ch-box');
        assert.equal(await page.isVisible('.dwe-cv'), !coarse);
        await page.evaluate(() => document.activeElement.blur());
        assert.equal(await page.isVisible('.dwe-cv'), true);
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('Cast View on a finished chapter: everyone it had and the scene as it ended, with nothing that could change it', { skip }, async () => {
    const second = { name: 'Narrator', is_user: false, is_system: false, extra: {}, mes: `${say('Rook', 'neutral', 'Go.')}\n\n${scene('Midnight', 'The street', 'Rook')}` };
    const { page, errors, ids, close } = await open({ messages: [OPENING, { name: 'Jack', is_user: true, is_system: false, mes: 'I go in.', extra: {} }, second], finished: true });
    try {
        assert.equal(await page.textContent('.dwe-cv-title'), 'In this chapter');
        assert.deepEqual(await cards(page), ['Jack', 'Mara', 'Guard', 'Rook'], 'the players, then everyone the chapter had, in the order they came');
        assert.equal(await page.textContent('.dwe-cv-count'), '4 characters');
        assert.deepEqual(await facts(page), ['Time: Midnight', 'Weather: Heavy rain', 'Place: The street']);
        assert.equal(await count(page, '.dwe-cv [data-action="cast-manage"]'), 0, 'nobody can be brought in');
        assert.ok(!(await storyText(page)).includes('Cast:'));
        await page.click('.dwe-cv-here .dwe-cv-card[title="Guard"]');
        await page.waitForSelector('.dwe-cv-detail');
        assert.equal(await count(page, '.dwe-cv-detail [data-action="cast-hide"], .dwe-cv-detail [data-action="cast-adopt"], .dwe-cv-detail [data-action="cast-bring"]'), 0);
        await page.click('.dwe-cv-x');
        await page.click('.dwe-cv-scene');
        await page.waitForSelector('.dwe-cv-scene-sheet');
        assert.equal(await count(page, '.dwe-cv-scene-setup'), 0, 'and the tracker is not set from here');
        assert.equal(await kept(page, ids).then(c => c === undefined || (c.in.length === 0 && c.out.length === 0)), true);
        assert.deepEqual(errors, []);
    } finally { await close(); }
});

test('Cast View with settings from before the tracker, and a chat with no blocks at all', { skip }, async () => {
    const plain = { name: 'Narrator', is_user: false, is_system: false, extra: {}, mes: `Rook counts the door twice.\n\n${say('Mara', 'neutral', 'Sable sent me.')}` };
    const { page, errors, close } = await open({ messages: [plain], settings: { castView: { from: 'narrator' } } });
    try {
        assert.deepEqual(await cards(page), ['Jack', 'Mara', 'Rook'], 'whoever spoke or was named in the telling; Sable was only talked about');
        assert.match(await prompt(page, 'dwe-here'), /<scene>/, '"narrator" from before the tracker means the tracker');
        assert.equal(await count(page, '.dwe-cv-scene .dwe-cv-fact'), 0);
        assert.ok((await page.textContent('.dwe-cv-scene')).includes('Filled in by the next reply'));
        assert.deepEqual(errors, []);
    } finally { await close(); }
});
