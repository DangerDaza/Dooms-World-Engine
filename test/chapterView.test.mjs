/**
 * The chapter view in a real browser, over the stand-in SillyTavern with a
 * working chat (test/support/standIn.mjs). Skipped when Playwright isn't
 * installed. test/realSillyTavern.test.mjs runs the same view inside a real
 * SillyTavern when one is at hand.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { serveStandIn, seedChapter, enterSeeded, ROOT } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const OPENING = { name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped in nine days.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>', extra: {} };
const REPLY = 'Mara pushes off the wall and looks you over.\n\n<say name="Mara" mood="amusement">"Nine days of rain and *you* pick tonight?"</say> She flicks a chip between her fingers.\n\n<say name="Mara" mood="neutral">"The buyer is inside."</say>\n\nA man in a grey coat looks up.\n\n<say name="Guard" mood="anger">"That him?"</say>';

/** A browser on the stand-in with a chapter seeded and entered. */
async function open({ messages = [OPENING], marking = '', characters = null, viewport = { width: 1100, height: 800 }, phone = false, enter = true } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages, marking, characters });
    if (enter) await enterSeeded(page);
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-send').hidden && !document.querySelector('.dwe-ch-busy'));
const chatOf = (page) => page.evaluate(() => stctx.chat.map(m => m.mes));
const drawn = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-ch-messages > .dwe-msg')].map(a => Number(a.dataset.i)));
const lines = (page, sel = '.dwe-ch-messages > .dwe-msg:last-child') => page.evaluate((s) => [...document.querySelectorAll(`${s} .dwe-say`)].map(e => [e.querySelector('.dwe-row-name')?.textContent || '', e.querySelector('.dwe-row-text').textContent, e.style.getPropertyValue('--dwe-char')]), sel);

test('chapter view: the chat as Doom Scroll, drawn live while a reply streams', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        // what is there on entering, from SillyTavern's own list
        assert.equal(await page.textContent('.dwe-ch-title'), 'The deal');
        assert.equal(await page.textContent('.dwe-msg .dwe-nar .dwe-row-text'), 'The rain has not stopped in nine days.');
        assert.deepEqual(await lines(page), [['Mara', '"You\'re late, Jack."', '#e0707c']]);
        assert.equal(await page.getAttribute('.dwe-ch-box', 'placeholder'), 'Write as Jack');
        assert.equal(await page.isVisible('#sheld'), false, 'SillyTavern is hidden underneath');
        assert.equal(await page.evaluate(() => document.getElementById('sheld').inert), true, 'and inert');
        assert.match(await page.evaluate(() => prompts['dwe-speech'].text), /in a font tag that gives the speaker's colour, their name and their mood/, 'where nothing was chosen, speakers are marked by name and colour both');
        assert.match(await page.evaluate(() => prompts['dwe-speech-again'].text), /^\[Every line said aloud in this reply goes inside its speaker's <font color=#… name="…" mood="…"> tag/, 'and the rule is said again near the end of the chat');

        // send: the player's row is up at once, then the reply grows in place
        await page.evaluate((reply) => { replies.push(reply); pace.ms = 25; pace.chars = 4; }, REPLY);
        await page.fill('.dwe-ch-box', 'I shake the rain off. "Traffic."');
        await page.click('.dwe-ch-send');
        await page.waitForSelector('.dwe-msg-own');
        assert.equal(await page.inputValue('.dwe-ch-box'), '', 'the box is cleared');
        await page.waitForFunction(() => document.body.dataset.generating === 'true' && document.querySelectorAll('.dwe-ch-messages > .dwe-msg[data-i="2"] .dwe-say').length >= 1);

        // mid-stream: a spoken line is already drawn, Stop has replaced Send
        const mid = await page.evaluate(() => {
            const last = document.querySelector('.dwe-ch-messages > .dwe-msg:last-child');
            last.querySelector('.dwe-msg-body > :first-child').dataset.kept = 'yes';    // must still be this very element at the end
            window.touched = new Set();
            new MutationObserver((list) => {
                for (const r of list) {
                    const at = (r.target.nodeType === 1 ? r.target : r.target.parentElement).closest('.dwe-msg');
                    touched.add(at ? at.dataset.i : 'list');
                }
            }).observe(document.querySelector('.dwe-ch-messages'), { subtree: true, childList: true, characterData: true, attributes: true });
            return {
                text: last.querySelector('.dwe-say .dwe-row-text').textContent,
                name: last.querySelector('.dwe-say .dwe-row-name').textContent,
                written: stctx.chat.at(-1).mes.length,
                stop: !document.querySelector('.dwe-ch-stop').hidden,
                send: !document.querySelector('.dwe-ch-send').hidden,
            };
        });
        assert.equal(mid.name, 'Mara');
        assert.ok('"Nine days of rain and you pick tonight?"'.startsWith(mid.text.replace(/"$/, '')) || mid.text === '"Nine days of rain and you pick tonight?"', `mid-stream line: ${mid.text}`);
        assert.ok(mid.written < REPLY.length, 'the reply was still being written');
        assert.deepEqual([mid.stop, mid.send], [true, false]);

        await idle(page);
        assert.deepEqual(await lines(page), [
            ['Mara', '"Nine days of rain and you pick tonight?"', '#e0707c'],
            ['Mara', '"The buyer is inside."', '#e0707c'],
            ['Guard', '"That him?"', await page.evaluate(() => document.querySelector('.dwe-ch-messages > .dwe-msg:last-child .dwe-say:last-child').style.getPropertyValue('--dwe-char'))],
        ]);
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-ch-messages > .dwe-msg:last-child .dwe-msg-body > :first-child').dataset.kept), 'yes', 'earlier blocks of the reply were never drawn again');
        assert.deepEqual(await page.evaluate(() => [...touched]), ['2'], 'while it streamed, nothing but the newest message was touched');
        assert.deepEqual(await page.evaluate(() => stctx.chat.map(m => [m.name, m.is_user])), [['Narrator', false], ['Jack', true], ['Narrator', false]]);
        assert.equal((await chatOf(page))[2], REPLY, 'SillyTavern\'s message is the model\'s text, untouched');
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dwe-msg-own .dwe-row-name, .dwe-msg-own .dwe-par')].map(e => e.textContent)), ['Jack', 'I shake the rain off. "Traffic."']);
        assert.match(await page.textContent('.dwe-ch-messages > .dwe-msg:last-child .dwe-msg-foot'), /1\/1.*Regenerate.*Continue/);

        // an empty message only asks the narrator to go on
        await page.evaluate(() => { replies.push('Thunder.'); pace.ms = 2; });
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => stctx.chat.length === 4);
        await idle(page);
        assert.deepEqual((await chatOf(page)).slice(3), ['Thunder.']);

        // text that could be markup is only ever text
        await page.evaluate(() => { replies.push('Look: <img src=x onerror="window.hacked=1"> <say name="Bad" mood="x">"<script>window.hacked=2</script>"</say>'); });
        await page.fill('.dwe-ch-box', '<img src=x onerror="window.hacked=3">');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => stctx.chat.length === 6);
        await idle(page);
        assert.equal(await page.evaluate(() => window.hacked), undefined);
        assert.equal(await page.evaluate(() => document.querySelectorAll('.dwe-ch-messages img[src="x"], .dwe-ch-messages script').length), 0);
        assert.deepEqual((await lines(page))[0].slice(0, 2), ['Bad', '"<script>window.hacked=2</script>"']);
        assert.equal(await page.textContent('.dwe-ch-messages > .dwe-msg:last-child .dwe-nar .dwe-row-text'), 'Look:');
        // a picture is a block of the model's HTML (src/richHtml.js): with no cleaner handed in, as here, it is shown as text
        assert.equal(await page.textContent('.dwe-ch-messages > .dwe-msg:last-child .dwe-nar-html .dwe-row-text'), '<img src=x onerror="window.hacked=1">');
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-chapter.png') });
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('chapter view: stop, regenerate, versions, continue, edit and delete all go through SillyTavern', { skip }, async () => {
    const t = await open({ messages: [OPENING, { name: 'Jack', is_user: true, mes: 'I nod.', extra: {} }, { name: 'Narrator', is_user: false, mes: 'First take.', extra: {}, swipe_id: 0, swipes: ['First take.'] }] });
    const { page } = t;
    try {
        await page.evaluate(() => { pace.ms = 3; log.length = 0; });

        // regenerate: the old reply goes, a new one is written in its place
        await page.evaluate(() => replies.push('<say name="Mara" mood="anger">"Second take."</say>'));
        await page.click('[data-action=chapter-regenerate]');
        await page.waitForFunction(() => stctx.chat.at(-1).mes.includes('Second take.'));
        await idle(page);
        assert.deepEqual(await page.evaluate(() => log.filter(l => l !== 'save')), ['generate regenerate']);
        assert.deepEqual(await lines(page), [['Mara', '"Second take."', '#e0707c']]);
        assert.deepEqual(await drawn(page), [0, 1, 2]);

        // next version past the last one writes a new reply; back shows the earlier one again
        await page.evaluate(() => replies.push('Third take.'));
        await page.click('[data-action=chapter-swipe][data-way=right]');
        await page.waitForFunction(() => stctx.chat.at(-1).mes === 'Third take.');
        await idle(page);
        assert.equal(await page.textContent('.dwe-versions'), '2/2');
        await page.click('[data-action=chapter-swipe][data-way=left]');
        await page.waitForFunction(() => document.querySelector('.dwe-versions')?.textContent === '1/2');
        assert.deepEqual(await lines(page), [['Mara', '"Second take."', '#e0707c']]);
        assert.deepEqual(await page.evaluate(() => stctx.chat.at(-1).swipes), ['<say name="Mara" mood="anger">"Second take."</say>', 'Third take.']);

        // continue adds to the same reply
        await page.evaluate(() => replies.push(' She leaves.'));
        await page.click('[data-action=chapter-continue]');
        await page.waitForFunction(() => stctx.chat.at(-1).mes.endsWith('She leaves.'));
        await idle(page);
        assert.equal(await page.textContent('.dwe-ch-messages > .dwe-msg:last-child .dwe-nar .dwe-row-text'), 'She leaves.');

        // stop cuts a reply short and keeps what was written
        await page.evaluate(() => { replies.push('word '.repeat(200)); pace.ms = 20; });
        await page.fill('.dwe-ch-box', 'I wait.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => document.body.dataset.generating === 'true' && stctx.chat.length === 5 && stctx.chat[4].mes.length > 10 && stctx.chat[4].mes !== '...');
        await page.click('.dwe-ch-stop');
        await idle(page);
        const cut = (await chatOf(page))[4];
        assert.ok(cut.length > 10 && cut.length < 1000, 'stopped part-way');
        assert.equal(await page.textContent('.dwe-ch-messages > .dwe-msg:last-child .dwe-nar .dwe-row-text'), cut.trim());
        await page.evaluate(() => { pace.ms = 3; });

        // edit: the text as written, saved through SillyTavern; Cancel and Escape leave it alone
        await page.click('.dwe-msg-own[data-i="1"] [data-action=chapter-tools]');
        await page.click('.dwe-msg-own[data-i="1"] [data-action=chapter-edit]');
        assert.equal(await page.inputValue('.dwe-ch-editbox'), 'I nod.');
        await page.fill('.dwe-ch-editbox', 'changed my mind');
        await page.keyboard.press('Escape');
        assert.equal(await page.locator('.dwe-ch-editbox').count(), 0, 'Escape closes the edit, not the app');
        assert.equal(await page.isVisible('.dwe-chapter'), true);
        assert.equal((await chatOf(page))[1], 'I nod.');
        await page.click('.dwe-ch-messages > .dwe-msg[data-i="2"] [data-action=chapter-tools]');
        await page.click('.dwe-ch-messages > .dwe-msg[data-i="2"] [data-action=chapter-edit]');
        assert.match(await page.inputValue('.dwe-ch-editbox'), /^<say name="Mara" mood="anger">/, 'the marks are there to edit');
        await page.fill('.dwe-ch-editbox', '<say name="Mara" mood="joy">"Edited, {{user}}."</say>');
        await page.evaluate(() => { log.length = 0; });
        await page.click('.dwe-ch-editform button[type=submit]');
        await page.waitForFunction(() => stctx.chat[2].mes.includes('Edited'));
        await page.waitForFunction(() => !document.querySelector('.dwe-ch-editbox'));
        assert.equal((await chatOf(page))[2], '<say name="Mara" mood="joy">"Edited, Jack."</say>');
        assert.equal(await page.evaluate(() => stctx.chat[2].swipes[0]), '<say name="Mara" mood="joy">"Edited, Jack."</say>', 'the version showing is the one changed');
        assert.deepEqual(await page.evaluate(() => log), ['redraw 2', 'save']);
        assert.deepEqual(await lines(page, '.dwe-ch-messages > .dwe-msg[data-i="2"]'), [['Mara', '"Edited, Jack."', '#e0707c']]);

        // delete asks first; Keep keeps
        await page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-tools]');
        await page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-delete-ask]');
        assert.match(await page.textContent('.dwe-ch-messages > .dwe-msg:last-child .dwe-msg-foot'), /Delete this message\?/);
        await page.click('[data-action=chapter-delete-no]');
        assert.equal((await chatOf(page)).length, 5);
        await page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-tools]');
        await page.click('.dwe-ch-messages > .dwe-msg:last-child [data-action=chapter-delete-ask]');
        await page.evaluate(() => { log.length = 0; });
        await page.click('[data-action=chapter-delete-yes]');
        await page.waitForFunction(() => stctx.chat.length === 4);
        await page.waitForFunction(() => document.querySelectorAll('.dwe-ch-messages > .dwe-msg').length === 4);
        assert.deepEqual(await page.evaluate(() => log), ['delete 4', 'save']);
        assert.deepEqual(await drawn(page), [0, 1, 2, 3]);

        // while a reply is being written nothing else can be started
        await page.evaluate(() => { replies.push('slow '.repeat(40)); pace.ms = 25; log.length = 0; });
        await page.click('.dwe-ch-send');
        await page.waitForSelector('.dwe-ch-busy');
        assert.equal(await page.isVisible('.dwe-ch-messages > .dwe-msg[data-i="1"] [data-action=chapter-tools]'), false, 'message buttons are out of the way');
        await page.evaluate(() => document.querySelector('.dwe-ch-compose').requestSubmit());    // a second send while one is running does nothing
        await page.keyboard.press('Escape');    // Escape while a reply is written stops it
        await idle(page);
        assert.deepEqual(await page.evaluate(() => log.filter(l => l !== 'save')), ['generate normal', 'stop']);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('chapter view: a long chat draws only its latest messages, and older ones on request', { skip }, async () => {
    const messages = [];
    for (let i = 0; i < 200; i++) {
        messages.push(i % 2
            ? { name: 'Jack', is_user: true, mes: `Message ${i}: I answer.`, extra: {} }
            : { name: 'Narrator', is_user: false, mes: `Message ${i}: the rain goes on.\n\n<say name="Mara" mood="neutral">"Line ${i}."</say>`, extra: {} });
    }
    const t = await open({ messages, enter: false });
    const { page } = t;
    try {
        await page.evaluate(() => { shown = 40; });    // SillyTavern's own screen holds the latest 40
        await enterSeeded(page);
        assert.deepEqual([(await drawn(page)).length, (await drawn(page))[0]], [30, 170]);
        assert.equal(await page.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); return Math.abs(s.scrollHeight - s.scrollTop - s.clientHeight) <= 2; }), true, 'it opens on the newest message');

        // Show earlier adds a page above; what was being read stays put
        await page.evaluate(() => { document.querySelector('.dwe-ch-scroll').scrollTop = 0; });
        const before = await page.evaluate(() => document.querySelector('.dwe-msg[data-i="170"]').getBoundingClientRect().top);
        await page.click('.dwe-ch-earlier');
        assert.deepEqual([(await drawn(page)).length, (await drawn(page))[0]], [60, 140]);
        const after = await page.evaluate(() => document.querySelector('.dwe-msg[data-i="170"]').getBoundingClientRect().top);
        assert.ok(Math.abs(after - before) <= 2, `the message being read moved ${after - before}px`);
        assert.equal(await page.isVisible('.dwe-ch-latest'), true);

        // an older message SillyTavern's own screen doesn't hold: taken out, saved, and the chat read again
        await page.evaluate(() => { log.length = 0; });
        await page.click('.dwe-msg[data-i="141"] [data-action=chapter-tools]');
        await page.click('.dwe-msg[data-i="141"] [data-action=chapter-delete-ask]');
        await page.click('[data-action=chapter-delete-yes]');
        await page.waitForFunction(() => stctx.chat.length === 199 && log.includes('reload'));
        await page.waitForFunction(() => document.querySelector('.dwe-msg[data-i="141"] .dwe-nar .dwe-row-text')?.textContent === 'Message 142: the rain goes on.');
        assert.deepEqual(await page.evaluate(() => log), ['save', 'reload']);
        assert.equal(await page.isVisible('.dwe-chapter'), true, 'the view stays up through SillyTavern reading the chat again');
        assert.equal(await page.evaluate(() => chats[Object.keys(chats)[0]].length), 200, 'saved: the header and 199 messages');

        // everything can be reached, and then there is nothing earlier to show
        for (let i = 0; i < 5; i++) await page.click('.dwe-ch-earlier');
        assert.deepEqual([(await drawn(page)).length, (await drawn(page))[0]], [199, 0]);
        assert.equal(await page.isVisible('.dwe-ch-earlier'), false);

        // back at the newest, a long sitting lets the oldest go again
        await page.click('.dwe-ch-latest');
        await page.evaluate(() => { replies.push('And on.'); pace.ms = 2; });
        await page.fill('.dwe-ch-box', 'I go on.');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => stctx.chat.length === 201);
        await idle(page);
        const kept = await drawn(page);
        assert.ok(kept.length <= 62 && kept.at(-1) === 200, `drawn after trimming: ${kept.length}`);
        assert.equal(await page.isVisible('.dwe-ch-earlier'), true);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('chapter view: reading earlier text is never pulled down; Latest goes back to following', { skip }, async () => {
    const messages = [];
    for (let i = 0; i < 12; i++) messages.push({ name: 'Narrator', is_user: false, mes: `Paragraph ${i}. `.repeat(30), extra: {} });
    const t = await open({ messages, viewport: { width: 900, height: 600 } });
    const { page } = t;
    try {
        const gap = () => page.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); return Math.round(s.scrollHeight - s.scrollTop - s.clientHeight); });
        await page.evaluate(() => { replies.push('More and more. '.repeat(120)); pace.ms = 10; pace.chars = 12; });
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => document.body.dataset.generating === 'true' && stctx.chat.at(-1).mes.length > 200);
        assert.ok(await gap() <= 2, 'at the bottom, new text is followed');

        await page.mouse.move(450, 300);
        await page.mouse.wheel(0, -400);
        await page.waitForFunction(() => !document.querySelector('.dwe-ch-latest').hidden);
        const top = await page.evaluate(() => document.querySelector('.dwe-ch-scroll').scrollTop);
        await page.waitForFunction((len) => stctx.chat.at(-1).mes.length > len + 300, await page.evaluate(() => stctx.chat.at(-1).mes.length));
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-ch-scroll').scrollTop), top, 'scrolled up: the page stays where the reader put it');
        assert.ok(await gap() > 300);

        await page.click('.dwe-ch-latest');
        assert.ok(await gap() <= 2);
        assert.equal(await page.isVisible('.dwe-ch-latest'), false);
        await idle(page);
        assert.ok(await gap() <= 2, 'and follows to the end');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('Doom Scroll: the look brought over from DES, as rows and as cards, swapped from the options', { skip }, async () => {
    const characters = [
        { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', created: 1, updated: 1 },
        { id: 'char_mara0001', name: 'Mara', kind: 'npc', color: '#e0707c', portrait: 'dwe-portrait-char_mara0001-1.png', created: 1, updated: 1 },
        { id: 'char_vex00001', name: 'Vex', kind: 'npc', color: '#4ba6d6', bubble: { fill: true }, created: 1, updated: 1 },
    ];
    const messages = [
        OPENING,
        { name: 'Jack', is_user: true, is_system: false, mes: 'I nod.', extra: {} },
        { name: 'Narrator', is_user: false, is_system: false, mes: '<say name="Vex">"Pay up."</say>', extra: {} },
    ];
    const t = await open({ messages, characters });
    const { page } = t;
    /** Computed styles of the first element a selector finds. */
    const css = (sel, ...props) => page.evaluate(({ sel, props }) => { const c = getComputedStyle(document.querySelector(sel)); return props.map(k => c[k]); }, { sel, props });
    const say = '.dwe-msg[data-i="0"] .dwe-say';
    try {
        // rows: the speaker's colour down the left edge, their words in it, the portrait floated beside them
        assert.equal(await page.locator('.dwe-chapter.dwe-look-rows').count(), 1, 'rows unless chosen otherwise');
        assert.deepEqual(await css(say, 'borderLeftWidth', 'borderLeftColor', 'paddingLeft', 'paddingRight', 'borderTopWidth', 'marginTop'), ['3px', 'rgb(224, 112, 124)', '16px', '16px', '1px', '12px']);
        assert.deepEqual(await css(`${say} .dwe-row-pic`, 'float', 'width', 'height', 'borderTopLeftRadius', 'marginRight'), ['left', '120px', '153px', '6px', '12px']);
        assert.deepEqual(await css(`${say} .dwe-row-text`, 'color'), ['rgb(224, 112, 124)']);
        assert.deepEqual(await css(`${say} .dwe-row-name`, 'fontWeight'), ['600']);
        assert.deepEqual(await css(`${say} .dwe-row-role`, 'display'), ['none'], 'the Speaking tag is for cards');
        assert.equal(await page.textContent('.dwe-msg[data-i="0"] .dwe-nar .dwe-row-name'), 'Narrator');
        assert.deepEqual(await css('.dwe-msg[data-i="0"] .dwe-nar .dwe-row-text', 'color', 'fontStyle'), ['rgb(153, 153, 153)', 'italic']);
        assert.deepEqual(await css('.dwe-msg[data-i="0"] .dwe-nar', 'borderTopWidth', 'marginTop'), ['0px', '0px'], 'the first row of a message has no line over it');
        assert.deepEqual(await css('.dwe-msg[data-i="1"] .dwe-own', 'borderLeftColor'), ['rgb(233, 69, 96)'], 'the player\'s own row has the accent edge');
        assert.deepEqual(await css('.dwe-msg[data-i="1"] .dwe-own .dwe-row-name', 'color'), ['rgb(233, 69, 96)']);
        assert.equal(await page.textContent('.dwe-msg[data-i="1"] .dwe-own .dwe-row-name'), 'Jack');
        // a filled line: the whole row in the fill, name and words in its ink
        const filled = '.dwe-msg[data-i="2"] .dwe-say-filled';
        const [fill] = await css(filled, 'backgroundColor');
        const [ink] = await css(`${filled} .dwe-row-text`, 'color');
        assert.equal(fill, 'rgb(75, 166, 214)');
        assert.deepEqual(await css(`${filled} .dwe-row-name`, 'color'), [ink]);
        assert.equal(await page.evaluate((v) => { const probe = document.createElement('i'); probe.style.color = 'hsl(21 65% 88%)'; document.body.append(probe); const c = getComputedStyle(probe).color; probe.remove(); return c === v; }, ink), true, 'the ink is the fill\'s opposite hue, light on a dark fill');
        // a long line runs beside the portrait and then under it
        await page.evaluate(() => { document.querySelector('.dwe-msg[data-i="0"] .dwe-say .dwe-row-text').textContent = 'word '.repeat(400); });
        const [box, pic] = await page.evaluate(() => ['.dwe-msg[data-i="0"] .dwe-say .dwe-row-text', '.dwe-msg[data-i="0"] .dwe-say .dwe-row-pic'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, bottom: r.bottom }; }));
        assert.ok(box.left <= pic.left + 1 && box.bottom > pic.bottom + 40, 'the words wrap under the picture at full width');

        // cards: only the styles change, nothing is drawn again
        await page.evaluate(() => { document.querySelector('.dwe-msg[data-i="2"] .dwe-say').dataset.kept = 'yes'; });
        await page.click('.dwe-ch-menu');
        assert.equal(await page.isChecked('input[name=look][value=rows]'), true);
        await page.check('input[name=look][value=cards]');
        assert.deepEqual(await page.evaluate(() => [...document.querySelector('.dwe-chapter').classList].filter(c => c.startsWith('dwe-look-'))), ['dwe-look-cards']);
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.look), 'cards', 'kept in the settings');
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-msg[data-i="2"] .dwe-say').dataset.kept), 'yes');
        assert.deepEqual(await css('.dwe-msg[data-i="0"] .dwe-say', 'paddingLeft', 'borderTopLeftRadius', 'backgroundColor', 'borderTopWidth', 'borderLeftColor', 'marginTop', 'transitionDuration'), ['14px', '6px', 'rgba(255, 255, 255, 0.03)', '1px', 'rgb(224, 112, 124)', '0px', '0s']);    // no fade: fading rows cost frames while scrolling
        assert.deepEqual(await css('.dwe-msg[data-i="0"] .dwe-say .dwe-row-role', 'display', 'textTransform'), ['block', 'uppercase']);    // shown now (a flex item, so a block)
        assert.equal(await page.textContent('.dwe-msg[data-i="0"] .dwe-say .dwe-row-role'), 'Speaking');
        assert.equal(await page.textContent('.dwe-msg[data-i="1"] .dwe-own .dwe-row-role'), 'You');
        assert.deepEqual(await css('.dwe-msg[data-i="0"] .dwe-say .dwe-row-name', 'fontWeight'), ['700']);
        assert.deepEqual(await css(filled, 'backgroundColor'), ['rgb(75, 166, 214)']);

        // the choice is still there after leaving the chapter and coming back
        await page.click('.dwe-ch-back');
        await page.click('.dwe-item-open:has-text("The deal")');
        await page.waitForSelector('.dwe-chapter.dwe-look-cards');
        await page.click('.dwe-ch-menu');
        assert.equal(await page.isChecked('input[name=look][value=cards]'), true);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('chapter view: speakers by name, by colour or by both, swapped from the options', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.evaluate(() => { pace.ms = 2; });
        await page.click('.dwe-ch-menu');
        assert.deepEqual(await page.locator('input[name=marking]').evaluateAll(list => list.map(i => i.value)), ['names', 'colours', 'both']);
        assert.equal(await page.isChecked('input[name=marking][value=both]'), true, 'both unless chosen otherwise');
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.marking), undefined, 'and nothing is saved until something is chosen');
        assert.match(await page.evaluate(() => prompts['dwe-speech'].text), /These colours are taken:\n- Jack: #7fb4ff\n- Mara: #e0707c$/, 'with both, the colours go out with the rule');
        await page.check('input[name=marking][value=colours]');
        await page.waitForFunction(() => /Mark who is speaking with colour/.test(prompts['dwe-speech'].text));
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.marking), 'colours', 'kept in the settings');
        assert.match(await page.evaluate(() => prompts['dwe-speech'].text), /These colours are taken:\n- Jack: #7fb4ff\n- Mara: #e0707c\n/, 'Mara is in the chapter\'s text, so her colour is given');
        await page.keyboard.press('Escape');
        assert.equal(await page.isVisible('.dwe-ch-options'), false, 'Escape closes the options');
        assert.equal(await page.isVisible('.dwe-chapter'), true);

        // a coloured line is its speaker's when one present character has that colour; a colour nobody has shows as Unknown
        await page.evaluate(() => replies.push('Mara nods. <font color=#E0707C>"Good."</font> A man grunts. <font color=#22aa66>"Sit."</font> The sign glows <font color=#ff0000>red</font>.'));
        await page.fill('.dwe-ch-box', 'I sit.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => stctx.chat.length === 3);
        await idle(page);
        assert.deepEqual(await lines(page), [['Mara', '"Good."', '#e0707c'], ['Unknown', '"Sit."', '#22aa66']]);
        assert.equal(await page.evaluate(() => document.querySelector('.dwe-ch-messages > .dwe-msg:last-child .dwe-nar:last-child span[style]').style.color), 'rgb(255, 0, 0)', 'colour that isn\'t speech is only colour');
        assert.deepEqual(await lines(page, '.dwe-ch-messages > .dwe-msg:first-child'), [['Mara', '"You\'re late, Jack."', '#e0707c']], 'lines marked by name still show');

        // and back
        await page.click('.dwe-ch-menu');
        await page.check('input[name=marking][value=names]');
        await page.waitForFunction(() => /say tag/.test(prompts['dwe-speech'].text));
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.marking), 'names');
        await page.waitForFunction(() => document.querySelector('.dwe-ch-messages > .dwe-msg:last-child .dwe-say .dwe-row-name').textContent === 'Unknown');    // the view draws the change on its next frame: wait for it, not for luck
        assert.deepEqual(await lines(page), [['Unknown', '"Good."', '#e0707c'], ['Unknown', '"Sit."', '#22aa66']], 'lines marked by colour still show; without the colour list a known colour is not matched');
        assert.ok(!/colour/.test(await page.evaluate(() => prompts['dwe-speech'].text)), 'by name, the narrator is told nothing of colours');

        // both at once: the name finds the speaker, and a character the Workshop knows keeps their own colour whatever the line was written in
        await page.check('input[name=marking][value=both]');    // the options are still open
        await page.waitForFunction(() => /by name and by colour/.test(prompts['dwe-speech'].text));
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.marking), 'both');
        assert.match(await page.evaluate(() => prompts['dwe-speech-again'].text), /<font color=#… name="…" mood="…"> tag/, 'the reminder follows the choice');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.querySelector('.dwe-ch-messages > .dwe-msg:last-child .dwe-say .dwe-row-name').textContent === 'Mara');
        assert.deepEqual(await lines(page), [['Mara', '"Good."', '#e0707c'], ['Unknown', '"Sit."', '#22aa66']], 'a line in a colour alone finds its speaker again');
        await page.evaluate(() => replies.push('<font color=#111111 name="Mara" mood="joy">"Better."</font> The guard at the door turns. <font color=#22AA66 name="Guard" mood="anger">"Quiet."</font>'));
        await page.fill('.dwe-ch-box', 'I wait.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => stctx.chat.length === 5);
        await idle(page);
        assert.deepEqual(await lines(page), [['Mara', '"Better."', '#e0707c'], ['Guard', '"Quiet."', '#22aa66']], 'Mara in her Workshop colour, not the one written; the guard, whom the Workshop doesn\'t know, in the colour he was written in');
        const rule = () => page.evaluate(() => sent[sent.length - 1].find(m => m.role === 'system' && /^Mark who is speaking/.test(m.content)).content);
        assert.match(await rule(), /These colours are taken:\n- Jack: #7fb4ff\n- Mara: #e0707c$/, 'that reply was asked for before the guard had spoken');

        // and from the next reply on the narrator is told the guard's colour, so he keeps it
        await page.evaluate(() => replies.push('<font color=#22aa66 name="Guard" mood="neutral">"Move along."</font>'));
        await page.fill('.dwe-ch-box', 'I stand.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => stctx.chat.length === 7);
        await idle(page);
        assert.match(await page.evaluate(() => prompts['dwe-speech'].text), /These colours are taken:\n- Jack: #7fb4ff\n- Mara: #e0707c\n- Guard: #22aa66$/);
        const request = await page.evaluate(() => sent[sent.length - 1]);
        assert.match(await rule(), /- Guard: #22aa66$/, 'it is in what was sent, with the rule');
        const reminderAt = request.findIndex(m => m.role === 'system' && /^\[Every line said aloud/.test(m.content));
        assert.ok(reminderAt > request.findIndex(m => m.content === 'I wait.'), 'the reminder is near the end of the chat');
        assert.deepEqual([request[request.length - 1].role, request[request.length - 1].content], ['user', 'I stand.'], 'and what the player wrote is still the last thing the narrator reads');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('chapter view: leaving and coming back, on a phone-sized screen', { skip }, async () => {
    const t = await open({ phone: true, enter: false });
    const { page } = t;
    try {
        // The view hears a reply's tokens, and so do the dice, which only look whether the reply has made a call, to stop it there
        // (src/dicePlay.js). The parts that hear the chat while the view is away (items) hear whole events alone.
        const tokens = () => page.evaluate(() => stctx.eventSource.count('stream_token_received'));
        assert.equal(await tokens(), 1, 'with no chapter up, the dice alone');
        const watching = async () => await tokens() - 1;    // the view's own
        await enterSeeded(page);
        assert.equal(await watching(), 1);
        assert.deepEqual(await page.evaluate(() => { const r = document.querySelector('.dwe-chapter').getBoundingClientRect(); const bar = document.getElementById('top-bar').getBoundingClientRect(); return [r.top - bar.bottom, r.bottom, bar.top]; }), [0, 760, 0], 'fills the screen under SillyTavern\'s top bar');
        assert.equal(await page.evaluate(() => { const b = document.querySelector('.dwe-ch-compose').getBoundingClientRect(); return b.bottom <= 760 && b.top > 600; }), true, 'the message box sits at the bottom');

        // on a phone Enter makes a new line; a half-written message survives leaving
        await page.fill('.dwe-ch-box', 'Half a thought');
        await page.focus('.dwe-ch-box');
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => stctx.chat.length), 1, 'nothing was sent');
        await page.keyboard.press('Escape');
        assert.equal(await page.isVisible('.dwe-chapter'), true, 'Escape while writing never closes the app');

        // back to the story: the view stops listening to SillyTavern altogether
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-item-open:has-text("The deal")');
        assert.equal(await watching(), 0);
        await page.click('.dwe-item-open:has-text("The deal")');
        await page.waitForSelector('.dwe-chapter');
        assert.match(await page.inputValue('.dwe-ch-box'), /^Half a thought/);
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-chapter-phone.png') });

        // the D button's last line shows SillyTavern's own screen on the same chat; its button comes back to the chapter
        assert.equal(await page.locator('.dwe-chapter .dwe-close').count(), 0, 'the chapter view has no ✕');
        await page.tap('#dwe-d .dwe-d-button');
        await page.tap('#dwe-d .dwe-d-item:has-text("Show SillyTavern\'s own screen")');
        await page.waitForSelector('#dwe-root', { state: 'detached' });
        assert.equal(await watching(), 0);
        assert.equal(await page.isVisible('#dwe-back'), true);
        await page.click('#dwe-back');
        await page.waitForSelector('.dwe-chapter');
        assert.equal(await page.isVisible('#dwe-back'), false);

        // not connected: said plainly, and the message stays in the box
        await page.evaluate(() => { stctx.onlineStatus = 'no_connection'; });
        await page.fill('.dwe-ch-box', 'Anyone there?');
        await page.click('.dwe-ch-send');
        assert.match(await page.textContent('.dwe-ch-error'), /isn't connected to a model/);
        assert.equal(await page.inputValue('.dwe-ch-box'), 'Anyone there?');
        assert.equal(await page.evaluate(() => stctx.chat.length), 1);
        await page.evaluate(() => { stctx.onlineStatus = 'Valid'; });

        // SillyTavern closes the chat underneath (a slash command can): back to the story, not a dead view
        await page.evaluate(() => stctx.closeChat());
        await page.waitForSelector('.dwe-item-open:has-text("The deal")');
        assert.equal(await page.locator('.dwe-chapter').count(), 0);
        assert.equal(await watching(), 0);

        // and when it moves to a chat that is no chapter, that chat takes the chapter's place in Doom Scroll, as it is
        await page.click('.dwe-item-open:has-text("The deal")');
        await page.waitForSelector('.dwe-chapter .dwe-ch-box');
        await page.evaluate(async () => { stctx.chatMetadata = {}; await stctx.eventSource.emit('chat_id_changed'); });
        await page.waitForSelector('.dwe-chapter.dwe-ch-ordinary');
        assert.equal(await watching(), 1);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});
