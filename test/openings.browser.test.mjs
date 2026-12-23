/**
 * Scene Zero intros in a real browser, over the stand-in SillyTavern with
 * a working chat (test/support/standIn.mjs): a campaign's list of intros,
 * the new story form that drops into Doom Scroll with the intro picked, a
 * story's own copy, a story that is only made and started later, and a
 * story that begins with every intro as swipes of its first message.
 * Skipped when Playwright isn't installed.
 * test/openings.realSillyTavern.test.mjs does the same walk in a real one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const ids = { world: 'w_test000001', campaign: 'c_test000001', other: 'c_test000002', jack: 'char_jack0001', eli: 'char_eli00001', mara: 'char_mara0001', old: 'op_old0000001' };
const OLD = { id: ids.old, title: 'Under the overpass', text: 'The rain has not stopped in nine days.\n\n{{user}} is late.' };

/**
 * A browser on the stand-in with a world as a file from before intros were
 * a campaign's: two campaigns, no stories, one opening saved on the world.
 * `players` is how many player characters the library has.
 */
async function open({ phone = false, players = 1, intros = null } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    await page.evaluate(({ ids, OLD, players, intros }) => {
        const now = 1;
        files[`dwe-world-${ids.world}.json`] = JSON.stringify({
            v: 1, id: ids.world, name: 'Night City', about: 'Rain, neon and debt.', createdAt: now, updatedAt: now, openings: intros ? [] : [OLD],
            campaigns: [{ id: ids.campaign, name: 'Escrow', about: '', createdAt: now, stories: [], openings: intros || [] }, { id: ids.other, name: 'Paper Crown', about: '', createdAt: now, stories: [] }],
        });
        files['dwe-characters.json'] = JSON.stringify({
            version: 1,
            characters: [
                { id: ids.jack, name: 'Jack', kind: 'player', description: 'A courier who owes everyone.', color: '#7fb4ff', created: now, updated: now },
                ...(players > 1 ? [{ id: ids.eli, name: 'Eli', kind: 'player', color: '#86bd5c', created: now, updated: now }] : []),
                { id: ids.mara, name: 'Mara', kind: 'npc', color: '#e0707c', created: now, updated: now },
            ],
        });
        settings.doomsWorldEngine = { worlds: [{ id: ids.world, name: 'Night City', campaigns: 2, updated: now }] };
    }, { ids, OLD, players, intros });
    await page.click('#dwe-menu-open');
    await page.click('.dwe-item-open:has-text("Night City")');
    await page.click('.dwe-item-open:has-text("Escrow")');
    await page.waitForSelector('.dwe-intros');
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, close };
}

const world = (page) => page.evaluate((file) => JSON.parse(files[file]), `dwe-world-${ids.world}.json`);
const count = (page, sel) => page.locator(sel).count();
const NEW = 'form[data-action=story-start]';

test('intros: a campaign\'s list, and a new story that begins with one and opens in Doom Scroll', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        // the opening an older file kept on the world is this campaign's now
        assert.equal(await count(page, '.dwe-intro-row'), 1);
        assert.match(await page.textContent('.dwe-intro-row'), /Under the overpass.*The rain has not stopped in nine days\. \{\{user\}\} is late\./s);

        // an intro is added: its title and its text, lines and all
        await page.click('[data-action=intro-new]');
        await page.waitForSelector('form[data-action=intro-save] input[name=title]:focus');
        await page.click('form[data-action=intro-save] button[type=submit]');
        await page.waitForSelector('text=An intro needs its text');
        await page.fill('form[data-action=intro-save] input[name=title]', 'The noodle bar');
        await page.fill('form[data-action=intro-save] textarea[name=text]', '{{user}} wakes on a bench in the back of Lucky Tan\'s.\n\n<say name="Mara" mood="annoyance">"You\'re late, {{user}}."</say>');
        await page.click('form[data-action=intro-save] button[type=submit]');
        await page.waitForSelector('.dwe-intro-row:has-text("The noodle bar")');
        let w = await world(page);
        assert.deepEqual(w.campaigns[0].openings.map(o => o.title), ['Under the overpass', 'The noodle bar']);
        assert.deepEqual(w.campaigns[1].openings.map(o => o.title), ['Under the overpass'], 'the older opening went to the other campaign as well, and the new one did not');
        assert.deepEqual(w.openings, [], 'the world keeps none');
        const bar = w.campaigns[0].openings[1];

        // a new story: Enter in its name box moves on and starts nothing
        await page.click('text=+ New story');
        await page.waitForSelector(`${NEW} input[name=name]:focus`);
        await page.fill(`${NEW} input[name=name]`, 'The long way back');
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${NEW} input[name=openingId]:focus`);
        assert.equal((await world(page)).campaigns[0].stories.length, 0, 'nothing was made');
        assert.equal(await page.isVisible(`${NEW} textarea[name=opening]`), false, 'the box to write in waits until writing one is the choice');
        assert.equal(await page.isChecked(`${NEW} input[name=players]`), true, 'a lone player character is ticked already');

        // with two intros, every intro as swipes is picked to begin with; another can be chosen
        assert.equal(await page.isChecked(`${NEW} input[name=openingId][value=all]`), true);
        await page.check(`${NEW} input[name=openingId][value=new]`);
        assert.equal(await page.isVisible(`${NEW} textarea[name=opening]`), true);
        await page.check(`${NEW} input[name=openingId][value="${bar.id}"]`);
        assert.equal(await page.isVisible(`${NEW} textarea[name=opening]`), false);

        // picked, and started: straight into Doom Scroll, the intro the narrator's first message, the player's name in it
        await page.click(`${NEW} button[value=start]`);
        await page.waitForSelector('.dwe-chapter');
        const said = await page.textContent('.dwe-ch-messages');
        assert.match(said, /Jack wakes on a bench in the back of Lucky Tan's\./);
        assert.match(said, /You're late, Jack\./);
        assert.ok(!said.includes('{{user}}'));
        const st = await page.evaluate(() => { const file = Object.keys(chats)[0]; return { file, files: Object.keys(chats).length, first: stctx.chat[0], n: stctx.chat.length, name: stctx.name1, lines: chats[file] }; });
        assert.equal(st.files, 1, 'one chat was made');
        assert.equal(st.n, 1);
        assert.equal(st.first.name, 'Narrator');
        assert.equal(st.first.is_user, false);
        assert.equal(st.name, 'Jack', 'played as Jack');
        assert.equal(st.lines[0].user_name, 'Jack');

        // on file: the story with its own copy of the intro as it was written, and its first chapter open
        w = await world(page);
        const story = w.campaigns[0].stories[0];
        assert.equal(story.name, 'The long way back');
        assert.deepEqual(story.opening, { title: 'The noodle bar', text: bar.text, from: bar.id });
        assert.match(story.opening.text, /\{\{user\}\} wakes/, 'the copy keeps {{user}}');
        assert.deepEqual(story.chapters.map(c => [c.status, c.players, c.chat]), [['open', [ids.jack], st.file]]);
        assert.equal(w.campaigns[0].openings.length, 2, 'the campaign\'s list is as it was');

        // the story's screen says how it began; changing the story's copy leaves the campaign's alone
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-intro-own-story');
        assert.match(await page.textContent('.dwe-intro-own-story'), /The noodle bar.*How this story began\./s);
        assert.equal(await count(page, '[data-action=story-intro-pick]'), 0, 'a story under way keeps the intro it began with');
        await page.click('[data-action=story-intro-edit]');
        await page.fill('form[data-action=story-intro-save] textarea[name=text]', 'Jack never did find out whose bench it was.');
        await page.click('form[data-action=story-intro-save] button[type=submit]');
        await page.waitForSelector('.dwe-intro-own-story:has-text("whose bench it was")');
        w = await world(page);
        assert.equal(w.campaigns[0].stories[0].opening.text, 'Jack never did find out whose bench it was.');
        assert.equal(w.campaigns[0].openings[1].text, bar.text, 'the campaign\'s intro is untouched');
        assert.equal(await count(page, '[data-action=story-intro-keep]'), 1, 'its own text can be added to the campaign\'s list');

        // and the other way: the campaign's intro is changed, then deleted, and the story's copy stays
        await page.click('.dwe-crumb:has-text("Escrow")');
        await page.click('.dwe-intro-row:has-text("The noodle bar") [data-action=intro-edit]');
        await page.fill('form[data-action=intro-save] textarea[name=text]', 'Another morning at Lucky Tan\'s.');
        await page.click('form[data-action=intro-save] button[type=submit]');
        await page.waitForSelector('.dwe-intro-row:has-text("Another morning")');
        await page.click('.dwe-intro-row:has-text("The noodle bar") [data-action=intro-delete-ask]');
        assert.match(await page.textContent('.dwe-intro-row .dwe-confirm'), /Delete "The noodle bar"\? Stories that began with it keep their own copy\./);
        assert.equal((await world(page)).campaigns[0].openings.length, 2, 'asking deletes nothing');
        await page.click('[data-action=intro-delete-yes]');
        await page.waitForSelector('.dwe-intro-row:has-text("The noodle bar")', { state: 'detached' });
        w = await world(page);
        assert.deepEqual(w.campaigns[0].openings.map(o => o.title), ['Under the overpass']);
        assert.equal(w.campaigns[0].stories[0].opening.text, 'Jack never did find out whose bench it was.');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('intros: a story that is only made keeps its intro for its first chapter; one written for it can be kept for the campaign', { skip }, async () => {
    const t = await open({ players: 2 });
    const { page } = t;
    try {
        // "Start a story" on an intro's row opens the form with that intro picked
        await page.click('.dwe-intro-row:has-text("Under the overpass") [data-action=story-new-open]');
        await page.waitForSelector(NEW);
        assert.equal(await page.isChecked(`${NEW} input[name=openingId][value="${ids.old}"]`), true);
        assert.equal(await page.isChecked(`${NEW} input[name=players][value="${ids.jack}"]`), false, 'with two player characters, neither is ticked for you');

        // Start without a player is turned down, and the form stays as it was
        await page.click(`${NEW} button[value=start]`);
        await page.waitForSelector('text=Pick at least one player character.');
        assert.equal(await page.isChecked(`${NEW} input[name=openingId][value="${ids.old}"]`), true);

        // one written for this story alone, kept for the campaign too, and the story only made
        await page.check(`${NEW} input[name=openingId][value=new]`);
        await page.fill(`${NEW} textarea[name=opening]`, 'The power goes out below the fortieth floor.\n\n{{user}} are halfway up the stairs.');
        await page.check(`${NEW} input[name=keepOpening]`);
        await page.fill(`${NEW} input[name=name]`, 'Blackout');
        await page.click(`${NEW} button[value=only]`);
        await page.waitForSelector('.dwe-item-open:has-text("Blackout")');
        assert.equal(await count(page, '.dwe-chapter'), 0, 'nothing was started');
        let w = await world(page);
        assert.deepEqual(w.campaigns[0].stories.map(s => [s.name, s.chapters.length, s.opening.from]), [['Blackout', 0, '']]);
        assert.deepEqual(w.campaigns[0].openings.map(o => o.title), ['Under the overpass', 'Blackout'], 'kept among the campaign\'s under the story\'s name');
        assert.equal(await count(page, '.dwe-intro-row'), 2);

        // its screen shows the intro waiting; another can be chosen while it has not begun
        await page.click('.dwe-item-open:has-text("Blackout")');
        await page.waitForSelector('.dwe-intro-own-story');
        assert.match(await page.textContent('.dwe-intro-own-story'), /The power goes out below the fortieth floor\..*This story's first chapter opens with it\./s);
        await page.click('[data-action=story-intro-pick]');
        await page.check(`form[data-action=story-intro-save] input[name=openingId][value="${ids.old}"]`);
        await page.click('form[data-action=story-intro-save] button[type=submit]');
        await page.waitForSelector('.dwe-intro-own-story:has-text("Under the overpass")');
        assert.equal((await world(page)).campaigns[0].stories[0].opening.from, ids.old);

        // the form that starts its first chapter leads with the story's own intro
        await page.click('text=+ Start chapter');
        await page.waitForSelector('form[data-action=chapter-start]');
        assert.equal(await page.isChecked('form[data-action=chapter-start] input[name=openingId][value=story]'), true);
        assert.equal(await page.isVisible('form[data-action=chapter-start] textarea[name=opening]'), false);
        await page.check(`form[data-action=chapter-start] input[name=players][value="${ids.jack}"]`);
        await page.check(`form[data-action=chapter-start] input[name=players][value="${ids.eli}"]`);
        await page.click('form[data-action=chapter-start] button[type=submit]');
        await page.waitForSelector('.dwe-chapter');
        const said = await page.textContent('.dwe-ch-messages');
        assert.match(said, /The rain has not stopped in nine days\./);
        assert.match(said, /Jack and Eli is late\./, 'both names stand where {{user}} was');

        // taking the intro off the story asks first, and leaves the campaign's list alone
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-intro-own-story');
        await page.click('[data-action=story-intro-remove-ask]');
        assert.match(await page.textContent('.dwe-intro-own-story .dwe-confirm'), /Take this intro off the story\? The campaign keeps its own\./);
        await page.click('[data-action=story-intro-remove-yes]');
        await page.waitForSelector('.dwe-intro-own-story', { state: 'detached' });
        w = await world(page);
        assert.equal(w.campaigns[0].stories[0].opening, null);
        assert.equal(w.campaigns[0].openings.length, 2);
        assert.equal(await count(page, 'text=Scene Zero'), 0, 'a story under way with no intro says nothing about one');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('intros: every intro at once, as swipes of the first message, and the story keeps the one showing when it is played on', { skip }, async () => {
    const BAR = { id: 'op_bar0000001', title: 'The noodle bar', text: '{{user}} wakes on a bench in the back of Lucky Tan\'s.' };
    const t = await open({ intros: [OLD, BAR] });
    const { page } = t;
    try {
        await page.click('text=+ New story');
        await page.waitForSelector(NEW);
        assert.equal(await page.isChecked(`${NEW} input[name=openingId][value=all]`), true, 'picked to begin with');
        assert.match(await page.textContent(`${NEW} .dwe-opening:has(input[value=all])`), /All of them, as swipes.*It opens on "Under the overpass"; swipe to the other one\./s);
        assert.equal(await page.isVisible(`${NEW} textarea[name=opening]`), false);
        await page.click(`${NEW} button[value=start]`);
        await page.waitForSelector('.dwe-chapter');

        // the chat opens on the first, the other is a swipe of it, with the name filled in both
        assert.match(await page.textContent('.dwe-ch-messages'), /The rain has not stopped in nine days\..*Jack is late\./s);
        assert.equal(await page.textContent('.dwe-versions'), '1/2');
        const first = await page.evaluate(() => ({ n: stctx.chat.length, m: stctx.chat[0], file: chats[Object.keys(chats)[0]][1] }));
        assert.equal(first.n, 1);
        assert.deepEqual(first.m.swipes, ['The rain has not stopped in nine days.\n\nJack is late.', 'Jack wakes on a bench in the back of Lucky Tan\'s.']);
        assert.equal(first.m.swipe_id, 0);
        assert.deepEqual(first.file.swipes, first.m.swipes, 'written so in the chat\'s file');
        let w = await world(page);
        assert.deepEqual([w.campaigns[0].stories[0].name, w.campaigns[0].stories[0].opening.from], ['Under the overpass', ids.old], 'the first one, for now');

        // a swipe shows the other; past the last it goes back to the first, and nothing is asked of the model
        await page.click('[data-action="chapter-swipe"][data-way="right"]');
        await page.waitForFunction(() => document.querySelector('.dwe-versions').textContent === '2/2');
        assert.match(await page.textContent('.dwe-ch-messages'), /Jack wakes on a bench in the back of Lucky Tan's\./);
        assert.ok(!(await page.textContent('.dwe-ch-messages')).includes('nine days'));
        await page.click('[data-action="chapter-swipe"][data-way="right"]');
        await page.waitForFunction(() => document.querySelector('.dwe-versions').textContent === '1/2');
        assert.match(await page.textContent('.dwe-ch-messages'), /nine days/);
        await page.click('[data-action="chapter-swipe"][data-way="right"]');
        await page.waitForFunction(() => document.querySelector('.dwe-versions').textContent === '2/2');
        assert.deepEqual(await page.evaluate(() => log.filter(l => l.startsWith('generate'))), [], 'no reply was asked for');
        assert.equal(await count(page, '.dwe-ch-failed:not(:empty)'), 0, 'and no failure is said');

        // played on: the narrator gets the one showing, and the story keeps it, its name following the intro's
        await page.evaluate(() => { replies.push('Mara looks up.'); });
        await page.fill('.dwe-ch-box', 'I sit up.');
        await page.click('.dwe-ch-send');
        await page.waitForSelector('.dwe-ch-messages:has-text("Mara looks up.")');
        const asked = await page.evaluate(() => JSON.stringify(sent.at(-1)));
        assert.match(asked, /Lucky Tan's/);
        assert.ok(!asked.includes('nine days'), 'the other intro is not sent');
        await page.waitForFunction((file) => JSON.parse(files[file]).campaigns[0].stories[0].opening.from === 'op_bar0000001', `dwe-world-${ids.world}.json`);
        w = await world(page);
        assert.deepEqual(w.campaigns[0].stories[0].opening, { title: BAR.title, text: BAR.text, from: BAR.id });
        assert.equal(w.campaigns[0].stories[0].name, 'The noodle bar');
        // and the story's screen says so
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-intro-own-story');
        assert.match(await page.textContent('.dwe-intro-own-story'), /The noodle bar.*How this story began\./s);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('intros: one picked opens first, with the others after it as swipes, from the new story form and on a story\'s first chapter', { skip }, async () => {
    const BAR = { id: 'op_bar0000001', title: 'The noodle bar', text: '{{user}} wakes on a bench in the back of Lucky Tan\'s.' };
    const t = await open({ intros: [OLD, BAR] });
    const { page } = t;
    const filled = { old: 'The rain has not stopped in nine days.\n\nJack is late.', bar: 'Jack wakes on a bench in the back of Lucky Tan\'s.' };
    try {
        // Dazia, on a card, 19 Dec 2026: "Yes, picked one first"
        await page.click('text=+ New story');
        await page.waitForSelector(NEW);
        assert.match(await page.textContent(`${NEW} .dwe-intro-swipes`), /Pick one and the story opens on it, with the other intros after it as swipes\./);
        await page.check(`${NEW} input[name=openingId][value="${BAR.id}"]`);
        await page.click(`${NEW} button[value=start]`);
        await page.waitForSelector('.dwe-chapter');
        assert.equal(await page.textContent('.dwe-versions'), '1/2');
        let first = await page.evaluate(() => ({ m: stctx.chat[0], file: chats[Object.keys(chats)[0]][1] }));
        assert.deepEqual(first.m.swipes, [filled.bar, filled.old], 'the one picked first, then the other');
        assert.equal(first.m.swipe_id, 0);
        assert.deepEqual(first.file.swipes, first.m.swipes);
        let w = await world(page);
        assert.deepEqual([w.campaigns[0].stories[0].name, w.campaigns[0].stories[0].opening.from], ['The noodle bar', BAR.id]);

        // swiped to the other and played on: the story keeps that one, its name following
        await page.click('[data-action="chapter-swipe"][data-way="right"]');
        await page.waitForFunction(() => document.querySelector('.dwe-versions').textContent === '2/2');
        assert.deepEqual(await page.evaluate(() => log.filter(l => l.startsWith('generate'))), [], 'no reply was asked for');
        await page.evaluate(() => { replies.push('Mara looks up.'); });
        await page.fill('.dwe-ch-box', 'I shake the rain off.');
        await page.click('.dwe-ch-send');
        await page.waitForSelector('.dwe-ch-messages:has-text("Mara looks up.")');
        await page.waitForFunction(([file, id]) => JSON.parse(files[file]).campaigns[0].stories[0].opening.from === id, [`dwe-world-${ids.world}.json`, ids.old]);
        w = await world(page);
        assert.equal(w.campaigns[0].stories[0].name, 'Under the overpass');

        // a story only made with one picked keeps it; its first chapter opens on it, with the other after it
        await page.click('.dwe-ch-back');
        await page.click('.dwe-crumb:has-text("Escrow")');
        await page.click('text=+ New story');
        await page.waitForSelector(NEW);
        await page.fill(`${NEW} input[name=name]`, 'Later');
        await page.check(`${NEW} input[name=openingId][value="${ids.old}"]`);
        await page.click(`${NEW} button[value=only]`);
        await page.waitForSelector('.dwe-item-open:has-text("Later")');
        w = await world(page);
        assert.equal(w.campaigns[0].stories[1].opening.from, ids.old);
        await page.click('.dwe-item-open:has-text("Later")');
        await page.click('text=+ Start chapter');
        await page.waitForSelector('form[data-action=chapter-start]');
        assert.equal(await page.isChecked('form[data-action=chapter-start] input[name=openingId][value=story]'), true);
        assert.equal(await count(page, 'form[data-action=chapter-start] .dwe-intro-swipes'), 1);
        await page.click('form[data-action=chapter-start] button[type=submit]');
        await page.waitForSelector('.dwe-chapter');
        first = await page.evaluate(() => stctx.chat[0]);
        assert.deepEqual(first.swipes, [filled.old, filled.bar], 'the story\'s own first, then the campaign\'s other');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('intros on a phone: the new story form fits the screen, and starting from it lands in Doom Scroll', { skip }, async () => {
    const t = await open({ phone: true });
    const { page } = t;
    try {
        await page.click('text=+ New story');
        await page.waitForSelector(NEW);
        await page.check(`${NEW} input[name=openingId][value=new]`);
        await page.fill(`${NEW} textarea[name=opening]`, 'A one-off, typed on a phone, for {{user}}.');
        const fits = await page.evaluate(() => { const r = document.getElementById('dwe-root'); return { page: r.scrollWidth <= r.clientWidth, form: document.querySelector('form[data-action=story-start]').getBoundingClientRect().right <= window.innerWidth + 0.5 }; });
        assert.deepEqual(fits, { page: true, form: true }, 'nothing runs off the side');
        // Escape in the form closes the form, not the app
        await page.focus(`${NEW} input[name=name]`);
        await page.keyboard.press('Escape');
        await page.waitForSelector(NEW, { state: 'detached' });
        assert.equal(await count(page, '.dwe-intros'), 1, 'still on the campaign');

        // no name given and none needed: started with the one-off
        await page.click('text=+ New story');
        await page.check(`${NEW} input[name=openingId][value=new]`);
        await page.fill(`${NEW} textarea[name=opening]`, 'A one-off, typed on a phone, for {{user}}.');
        await page.click(`${NEW} button[value=start]`);
        await page.waitForSelector('.dwe-chapter');
        assert.match(await page.textContent('.dwe-ch-messages'), /A one-off, typed on a phone, for Jack\./);
        const w = await world(page);
        assert.deepEqual(w.campaigns[0].stories.map(s => [s.name, s.opening.text, s.chapters.length]), [['', 'A one-off, typed on a phone, for {{user}}.', 1]]);
        assert.equal(w.campaigns[0].openings.length, 1, 'a one-off is not added to the campaign\'s list unless asked');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});
