/**
 * Memory in a real browser over the stand-in SillyTavern with a working
 * chat (test/support/standIn.mjs): a pass after enough messages and what
 * it files, the quill's panel in the chapter, what the narrator is then
 * told, a character's Memory tab in the Workshop, and Settings. Skipped
 * when Playwright isn't installed. test/memory.realSillyTavern.test.mjs
 * looks at what a real SillyTavern sends its model.
 *
 * The stand-in answers a pass with the next of window.answers ('{}' when
 * there is none) and keeps what was asked in window.asked.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { serveStandIn, seedChapter, enterSeeded } from './support/standIn.mjs';
import { findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const said = (mes) => ({ name: 'Narrator', is_user: false, is_system: false, mes, extra: {} });
const told = (mes) => ({ name: 'Jack', is_user: true, is_system: false, mes, extra: {} });
const OPENING = [
    said('The rain has not stopped in nine days.\n\n<say name="Mara" mood="annoyance">"You\'re late, Jack."</say>'),
    told('"I had to lose a tail," I tell Mara.'),
    said('Mara snorts and pushes the back door of the Gilded Eel open.'),
];
const CAST = [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', description: 'A courier who owes everyone.', color: '#7fb4ff' },
    { id: 'char_mara0001', name: 'Mara', kind: 'npc', aliases: ['The Fixer'], color: '#e0707c' },
    { id: 'char_renn0001', name: 'Renn', kind: 'npc' },
];
const ANSWER = {
    history: ['Jack reached the Gilded Eel late, after losing a tail.'],
    canon: [
        { name: 'The Gilded Eel', kind: 'place', keys: ['Gilded Eel', 'Eel'], text: 'A gambling den on the east docks. Mara works out of its back room.' },
        { name: 'Old Tom', kind: 'person', keys: ['Tom'], text: 'The doorman of the Gilded Eel.' },
    ],
    characters: [
        { name: 'Mara', facts: ['Mara runs her trade from the back of the Gilded Eel.'] },
        { name: 'Jack', facts: ['Jack is being followed by someone he does not know.'] },
        { name: 'Nobody Known', facts: ['Is not in the Workshop.'] },
    ],
    relationships: [{ from: 'Mara', to: 'Jack', now: 'Annoyed with him, but still gives him work.', facts: ['Jack kept Mara waiting in the rain.'] }],
};
const CHAT = 'The deal - ch_test00001';
const QUILL = '.dwe-ch-tool[data-drawer="memory"]';

async function open({ messages = OPENING, phone = false, memory = { on: true, every: 2, read: 4 } } = {}) {
    const server = await serveStandIn();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 800 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForSelector('#dwe-menu-open');
    if (phone) await page.evaluate(() => document.body.classList.add('phone'));
    const ids = await seedChapter(page, { messages, characters: CAST });
    if (memory) await page.evaluate((m) => { settings.doomsWorldEngine.memory = m; }, memory);
    const close = async () => { await browser.close(); server.close(); };
    return { page, errors, ids, close };
}

const count = (page, sel) => page.locator(sel).count();
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy'));
const file = (page, name) => page.evaluate((n) => (n in files ? JSON.parse(files[n]) : null), name);
const memoryOf = (page, id) => file(page, `dwe-memory-${id}.json`);
const mark = (page) => page.evaluate((c) => chats[c][0].chat_metadata.dwe_memory || null, CHAT);
const canonBook = (page) => page.evaluate(() => {
    const line = JSON.parse(files['dwe-lorebooks.json'] || '{"books":[]}').books.find(b => b.canonOf);
    return line ? JSON.parse(files[`dwe-lorebook-${line.id}.json`]) : null;
});
const wide = (page) => page.evaluate(() => { const r = document.getElementById('dwe-root'); return r.scrollWidth - r.clientWidth; });

/** The player says `text`, the narrator answers `reply`, and both are waited for. */
async function send(page, text, reply = 'Rain.') {
    await page.evaluate((r) => { replies.push(r); }, reply);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await idle(page);
}

/** Waits until the passes have read `upTo` messages and filed what they found. */
const read = (page, upTo, passes = null) => page.waitForFunction(({ c, upTo, passes }) => {
    const m = chats[c][0].chat_metadata.dwe_memory;
    return !!m && m.upTo === upTo && (passes === null || (m.passes || []).length === passes);
}, { c: CHAT, upTo, passes });

async function openMemoryTab(page, name) {
    await page.click('#dwe-menu-open');
    await page.click('.dwe-tab:has-text("Characters")');
    await page.click(`.dwe-item-open:has-text("${name}")`);
    await page.click('.dwe-subtabs .dwe-tab:has-text("Memory")');
    await page.waitForSelector('.dwe-mem-char [data-action=mem-part-open], .dwe-mem-char .dwe-mem-part');
}

test('memory: after enough messages one request notes what happened, and files it with the story and the characters', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await page.evaluate((a) => { answers.push(JSON.stringify(a)); }, ANSWER);
        await enterSeeded(page);
        assert.equal(await count(page, QUILL), 1, 'the quill is at the top of the chapter');
        assert.equal(await page.locator(`${QUILL} .dwe-ch-tool-count`).isHidden(), true);
        assert.equal(await page.evaluate(() => asked.length), 0, 'opening a chapter asks nothing');

        await send(page, 'I follow Mara inside.', '<say name="Mara" mood="neutral">"Inside. Now."</say>');
        await read(page, 4, 1);

        // one request, outside the chat: the settled messages, and not the reply that can still be swiped
        const requests = await page.evaluate(() => asked);
        assert.equal(requests.length, 1);
        assert.match(requests[0].systemPrompt, /^You keep the records of an ongoing roleplay story\./);
        assert.match(requests[0].prompt, /Narrator: The rain has not stopped in nine days\./);
        assert.match(requests[0].prompt, /Mara: "You're late, Jack\."/, 'a spoken line is under its speaker\'s name, without marks');
        assert.match(requests[0].prompt, /Jack: I follow Mara inside\./);
        assert.ok(!requests[0].prompt.includes('Inside. Now.'), 'the newest reply waits until it is answered');
        assert.ok(!requests[0].prompt.includes('<say'));
        assert.equal(await page.evaluate(() => stctx.chat.length), 5, 'nothing was added to the chat');

        // with the characters, in the part for this campaign
        const mara = await memoryOf(page, ids.mara);
        assert.equal(mara.parts.length, 1);
        assert.deepEqual([mara.parts[0].scope, mara.parts[0].world, mara.parts[0].label], [ids.campaign, ids.world, 'Night City › Escrow']);
        assert.deepEqual(mara.parts[0].facts.map(f => [f.text, f.by, f.label]), [['Mara runs her trade from the back of the Gilded Eel.', 'pass', 'Jack, The deal']]);
        assert.deepEqual(mara.parts[0].relations.map(r => [r.to, r.now, r.facts.map(f => f.text)]), [[ids.jack, 'Annoyed with him, but still gives him work.', ['Jack kept Mara waiting in the rain.']]]);
        assert.deepEqual((await memoryOf(page, ids.jack)).parts[0].facts.map(f => f.text), ['Jack is being followed by someone he does not know.']);
        assert.equal(await memoryOf(page, 'char_renn0001'), null, 'nobody else gets a file');

        // with the story: a Canon lorebook of its own, attached to the story
        const book = await canonBook(page);
        assert.deepEqual([book.name, book.canonOf], ['Canon: Jack', ids.story]);
        assert.deepEqual(book.entries.map(e => [e.title, e.always, e.order]), [['History: The deal', true, 200], ['The Gilded Eel', false, 100], ['Old Tom', false, 100]]);
        assert.equal(book.entries[0].content, 'What has happened so far in "The deal":\n- Jack reached the Gilded Eel late, after losing a tail.');
        assert.deepEqual(book.entries[1].keys, ['The Gilded Eel', 'Gilded Eel', 'Eel']);
        assert.equal(book.entries[2].content, 'Old Tom: The doorman of the Gilded Eel.', 'someone who is not in the Workshop is kept in the Canon lorebook');
        const world = await file(page, `dwe-world-${ids.world}.json`);
        assert.deepEqual(world.campaigns[0].stories[0].lorebooks, [book.id]);

        // with the chat: how far it has read, and what it filed, to look over
        const kept = await mark(page);
        assert.equal(kept.upTo, 4);
        assert.deepEqual(kept.passes[0].items.map(i => i.kind), ['fact', 'fact', 'standing', 'between', 'history', 'canon', 'canon']);

        // a passing notice that leads to the panel, and a number on the quill
        const notices = await page.evaluate(() => toasts.map(n => [n.text, typeof n.opt.onclick]));
        assert.deepEqual(notices, [['Memory noted 1 history line, 2 canon entries, 2 character facts and 2 relationship changes. Tap here to look it over.', 'function']]);
        assert.equal(await page.textContent(`${QUILL} .dwe-ch-tool-count`), '7');
        assert.equal(await page.locator(`${QUILL} .dwe-ch-tool-count`).isVisible(), true);

        // the next reply is told what Mara remembers, and what has happened to the player's own character
        await send(page, '"What is the job, Mara?" I ask.', '<say name="Mara" mood="neutral">"A parcel."</say>');
        const cast = await page.evaluate(() => prompts['dwe-cast'].text);
        assert.match(cast, /\n\nMara\nWith Jack: Annoyed with him, but still gives him work\. Jack kept Mara waiting in the rain\.\nTheir past: Mara runs her trade from the back of the Gilded Eel\.$/);
        assert.match(cast, /A character's "With" lines are how they see that person now/);
        assert.deepEqual(await page.evaluate(() => [prompts['dwe-player-past'].text, prompts['dwe-player-past'].where, prompts['dwe-player-past'].depth]),
            ['What has happened to the player characters earlier in this campaign. Keep it true:\n- Jack: Jack is being followed by someone he does not know.', 1, 4]);

        // the second pass has nothing new: it is asked with what is on record, files nothing and says nothing
        await read(page, 6, 1);
        const second = (await page.evaluate(() => asked))[1];
        assert.match(second.prompt, /Annoyed with him, but still gives him work\./, 'what is already on record is shown, so it is not noted twice');
        assert.match(second.prompt, /Jack reached the Gilded Eel late, after losing a tail\./);
        assert.equal(await page.evaluate(() => toasts.length), 1);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('memory: the quill opens what was noted, where each thing can be fixed or deleted', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await page.evaluate((a) => { answers.push(JSON.stringify(a)); }, ANSWER);
        await enterSeeded(page);
        await send(page, 'I follow Mara inside.', '<say name="Mara" mood="neutral">"Inside. Now."</say>');
        await read(page, 4, 1);

        await page.click(QUILL);
        await page.waitForSelector('.dwe-ch-drawer .dwe-mem-review');
        assert.equal(await page.textContent('.dwe-ch-drawer-title'), 'Memory');
        assert.equal(await page.getAttribute(QUILL, 'aria-expanded'), 'true');
        assert.equal(await page.locator(`${QUILL} .dwe-ch-tool-count`).isHidden(), true, 'looked at: the number goes');
        assert.equal(await page.textContent('.dwe-mem-pass .dwe-h2'), 'Messages 1 to 4');
        assert.deepEqual(await page.locator('.dwe-mem-kind').allTextContents(), ['History', 'Canon', 'Character facts', 'Relationships']);
        assert.equal(await count(page, '.dwe-mem-review .dwe-mem-item'), 7);

        // fix a fact: the box holds its words and is ready to type in; the character's file follows
        await page.click('.dwe-mem-item:has-text("Mara runs her trade") [data-action=mem-fix-open]');
        assert.equal(await page.evaluate(() => document.activeElement.name), 'text');
        assert.equal(await page.inputValue('.dwe-mem-review textarea[name=text]'), 'Mara runs her trade from the back of the Gilded Eel.');
        await page.fill('.dwe-mem-review textarea[name=text]', 'Mara runs her trade from the cellar of the Gilded Eel.');
        await page.click('.dwe-mem-review button[type=submit]');
        await page.waitForSelector('.dwe-mem-item:has-text("from the cellar") .dwe-mem-tag:has-text("Fixed")');
        assert.deepEqual((await memoryOf(page, ids.mara)).parts[0].facts.map(f => f.text), ['Mara runs her trade from the cellar of the Gilded Eel.']);

        // Escape lets go of a form first, and only then closes the panel
        await page.click('.dwe-mem-item:has-text("Jack is being followed") [data-action=mem-fix-open]');
        await page.keyboard.press('Escape');
        assert.equal(await count(page, '.dwe-mem-review textarea'), 0);
        assert.equal(await page.locator('.dwe-ch-drawer').isVisible(), true);

        // delete a history line: asks first, then the line leaves the Canon lorebook
        const line = '.dwe-mem-item:has-text("Jack reached the Gilded Eel late")';
        await page.click(`${line} [data-action=mem-drop-ask]`);
        assert.match(await page.textContent(`${line} .dwe-confirm`), /Delete this from memory\?/);
        await page.click(`${line} [data-action=mem-drop-no]`);
        assert.match((await canonBook(page)).entries[0].content, /Jack reached the Gilded Eel late/, '"Keep" keeps it');
        await page.click(`${line} [data-action=mem-drop-ask]`);
        await page.click(`${line} [data-action=mem-drop-yes]`);
        await page.waitForSelector(`${line} .dwe-mem-tag:has-text("Deleted")`);
        assert.ok(!(await canonBook(page)).entries[0].content.includes('Jack reached the Gilded Eel late'));
        assert.equal(await count(page, `${line} button`), 0, 'what was deleted has no buttons left');

        // delete a canon entry and how Mara stands with Jack; what happened between them stays
        await page.click('.dwe-mem-item:has-text("Old Tom") [data-action=mem-drop-ask]');
        await page.click('.dwe-mem-item:has-text("Old Tom") [data-action=mem-drop-yes]');
        await page.waitForSelector('.dwe-mem-item:has-text("Old Tom") .dwe-mem-tag:has-text("Deleted")');
        assert.deepEqual((await canonBook(page)).entries.map(e => e.title), ['History: The deal', 'The Gilded Eel']);
        await page.click('.dwe-mem-item:has-text("Annoyed with him") [data-action=mem-drop-ask]');
        await page.click('.dwe-mem-item:has-text("Annoyed with him") [data-action=mem-drop-yes]');
        await page.waitForSelector('.dwe-mem-item:has-text("Annoyed with him") .dwe-mem-tag');
        const rel = (await memoryOf(page, ids.mara)).parts[0].relations[0];
        assert.deepEqual([rel.now, rel.facts.map(f => f.text)], ['', ['Jack kept Mara waiting in the rain.']]);

        // what was fixed and deleted is kept with the chat, so the panel shows the same after the chapter is opened again
        const states = (await mark(page)).passes[0].items.map(i => i.state);
        assert.deepEqual(states, ['changed', '', 'removed', '', 'removed', '', 'removed']);

        // the Canon lorebook is one press away, and it is the story's own
        await page.click('.dwe-mem-review [data-action=go]');
        await page.waitForSelector('.dwe-lore');
        assert.match(await page.textContent('#dwe-root'), /Canon: Jack/);
        assert.match(await page.textContent('#dwe-root'), /The Gilded Eel/);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('memory: the notice opens the chapter with the panel up, also from SillyTavern\'s own screen', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.evaluate((a) => { answers.push(JSON.stringify(a)); }, ANSWER);
        await enterSeeded(page);
        await send(page, 'I follow Mara inside.');
        await read(page, 4, 1);

        // the chapter is up: the panel opens over it
        await page.evaluate(() => toasts[0].opt.onclick());
        await page.waitForSelector('.dwe-ch-drawer .dwe-mem-review');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.querySelector('.dwe-ch-drawer').hidden);

        // the app is put away: the notice brings the chapter back, with the panel
        await page.click('.dwe-chapter [data-action=close]');
        await page.waitForFunction(() => !document.querySelector('.dwe-chapter'));
        await page.evaluate(() => toasts[0].opt.onclick());
        await page.waitForSelector('.dwe-ch-drawer .dwe-mem-review');
        assert.equal(await count(page, '.dwe-mem-review .dwe-mem-item'), 7);

        // from another screen of the app, too
        await page.click('.dwe-chapter [data-action=chapter-drawer-close]');
        await page.click('.dwe-ch-back');
        await page.waitForFunction(() => !document.querySelector('.dwe-chapter'));
        await page.evaluate(() => toasts[0].opt.onclick());
        await page.waitForSelector('.dwe-ch-drawer .dwe-mem-review');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('memory: a pass writes the Canon lorebook while it is open on the Lorebooks tab, and neither loses the other\'s words', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.evaluate((a) => { answers.push(JSON.stringify(a)); }, ANSWER);
        await enterSeeded(page);
        await send(page, 'I follow Mara inside.');
        await read(page, 4, 1);

        // the next pass is slow to be answered; meanwhile the Canon book is opened and an entry is being typed in
        await page.evaluate(() => { answers.push(JSON.stringify({ history: ['Mara named the job: a parcel for the docks.'], canon: [{ name: 'The parcel', kind: 'thing', keys: ['parcel'], text: 'A sealed parcel bound for the east docks.' }] })); });
        await send(page, '"What is the job?" I ask.');
        await page.evaluate(() => { pace.ms = 2500; });
        await page.click(QUILL);
        await page.click('.dwe-mem-review [data-action=go]');
        await page.waitForSelector('.dwe-lore');
        await page.click('.dwe-lore-entry .dwe-lore-row-open:has-text("The Gilded Eel")');
        await page.waitForSelector('textarea[name=content]');
        await page.fill('textarea[name=content]', 'The Gilded Eel: a gambling den on the east docks, and Mara\'s.');
        await read(page, 6, 2);
        await page.waitForFunction(() => Object.keys(files).filter(f => f.startsWith('dwe-lorebook-')).some(f => /and Mara's\./.test(files[f])));

        const book = await canonBook(page);
        assert.deepEqual(book.entries.map(e => e.title), ['History: The deal', 'The Gilded Eel', 'Old Tom', 'The parcel']);
        assert.equal(book.entries[1].content, 'The Gilded Eel: a gambling den on the east docks, and Mara\'s.', 'what was typed is kept');
        assert.match(book.entries[0].content, /- Mara named the job: a parcel for the docks\.$/, 'and so is what the pass added');
        assert.equal(await page.inputValue('textarea[name=content]'), 'The Gilded Eel: a gambling den on the east docks, and Mara\'s.', 'the box being typed in was left alone');
        assert.match(await page.textContent('#dwe-root'), /The parcel/, 'the new entry is on the screen');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('memory: an answer that can\'t be used changes nothing and says so once; switched off, nothing is asked', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await page.evaluate(() => { answers.push('I am sorry, I cannot do that.', new Error('No message generated')); });
        await enterSeeded(page);
        await send(page, 'I follow Mara inside.');
        await page.waitForFunction(() => toasts.length === 1);
        assert.equal(await page.evaluate(() => toasts[0].text), 'Memory was not updated: the model\'s answer was not in the form asked for. It will be tried again as the story goes on.');
        assert.equal(await mark(page), null, 'nothing is marked as read');
        assert.equal(await memoryOf(page, ids.mara), null);
        assert.equal(await canonBook(page), null);
        assert.equal(await page.evaluate(() => stctx.chat.length), 5, 'the reply itself is untouched');

        // tried again once the story has moved on; a second failure in a row is not announced again
        await send(page, 'I wait.');
        await page.waitForFunction(() => asked.length === 2);
        await page.waitForTimeout(300);
        assert.equal(await page.evaluate(() => toasts.length), 1);

        // the panel says how the last update went, and "Update now" can be pressed there
        await page.click(QUILL);
        await page.waitForSelector('.dwe-mem-review');
        assert.match(await page.textContent('.dwe-mem-review [role=status]'), /The last update \(just now\) did not finish: the model gave no answer\./);
        assert.match(await page.textContent('.dwe-mem-review .dwe-empty'), /Nothing has been noted in this chapter yet/);
        await page.evaluate((a) => { answers.push(JSON.stringify(a)); }, ANSWER);
        await page.click('.dwe-mem-review [data-action=mem-run]');
        await page.waitForSelector('.dwe-mem-review .dwe-mem-pass');
        assert.match(await page.textContent('.dwe-mem-pass .dwe-mem-when'), /asked for with "Update now"/);
        assert.equal((await mark(page)).upTo, 7, 'by hand, the newest reply is read too');
        assert.equal(await page.locator(`${QUILL} .dwe-ch-tool-count`).isHidden(), true, 'noted while the panel is open: nothing unseen');

        // switched off in Settings: replies no longer bring a pass
        await page.click('.dwe-chapter [data-action=chapter-drawer-close]');
        await page.click('.dwe-ch-back');
        await page.click('.dwe-brand');
        await page.click('.dwe-tab:has-text("Settings")');
        await page.click('.dwe-mem-setting [data-action=mem-toggle]');
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.memory.on), false);
        await page.click('.dwe-tab:has-text("Worlds")');
        await enterSeeded2(page);
        const before = await page.evaluate(() => asked.length);
        await send(page, 'I look around.');
        await send(page, 'I look around again.');
        await page.waitForTimeout(2200);
        assert.equal(await page.evaluate(() => asked.length), before);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

/** From the Worlds screen back into the seeded chapter. */
async function enterSeeded2(page) {
    await page.click('.dwe-item-open:has-text("Night City")');
    await page.click('.dwe-item-open:has-text("Escrow")');
    await page.click('.dwe-item-open:has-text("Jack")');
    await page.click('.dwe-item-open:has-text("The deal")');
    await page.waitForSelector('.dwe-chapter');
}

test('memory: Settings shows the pace and how the last update went, and "Update now" works from there', { skip }, async () => {
    const t = await open({ memory: null });
    const { page } = t;
    try {
        // before any chapter is open
        await page.click('#dwe-menu-open');
        await page.click('.dwe-tab:has-text("Settings")');
        assert.match(await page.textContent('.dwe-mem-setting [role=status]'), /^On\. It works while a chapter is open/);
        assert.deepEqual([await page.inputValue('.dwe-mem-setting input[name=every]'), await page.inputValue('.dwe-mem-setting input[name=read]')], ['10', '20'], 'every 10 messages, reading the last 20, unless changed');
        assert.equal(await count(page, '.dwe-mem-setting [data-action=mem-run]'), 0);

        // the pace is saved; reading fewer than the pace is put right
        await page.fill('.dwe-mem-setting input[name=every]', '4');
        await page.fill('.dwe-mem-setting input[name=read]', '2');
        await page.click('.dwe-mem-setting button[type=submit]');
        await page.waitForSelector('.dwe-mem-setting .dwe-saved');
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.memory), { on: true, every: 4, read: 4 });
        assert.equal(await page.inputValue('.dwe-mem-setting input[name=read]'), '4');

        // with a chapter open: when the next update comes, and "Update now"
        await page.click('.dwe-tab:has-text("Worlds")');
        await enterSeeded2(page);
        await page.click('.dwe-ch-back');
        await page.click('.dwe-brand');
        await page.click('.dwe-tab:has-text("Settings")');
        assert.match(await page.textContent('.dwe-mem-setting [role=status]'), /^On\. The next update comes after 2 more messages\./);
        await page.evaluate((a) => { answers.push(JSON.stringify(a)); }, ANSWER);
        await page.click('.dwe-mem-setting [data-action=mem-run]');
        await page.waitForFunction(() => /Last update just now: noted 1 history line, 2 canon entries, 2 character facts and 2 relationship changes\./.test(document.querySelector('.dwe-mem-setting [role=status]').textContent));
        assert.equal((await mark(page)).upTo, 3);
        assert.match(await page.textContent('.dwe-mem-setting [role=status]'), /The next update comes after 4 more messages\./);

        // switched off: said plainly, and still there to switch on
        await page.click('.dwe-mem-setting [data-action=mem-toggle]');
        assert.match(await page.textContent('.dwe-mem-setting [role=status]'), /^Switched off\. Nothing new is noted by itself, but "Update now" still works\./);
        assert.equal(await page.textContent('.dwe-mem-setting [data-action=mem-toggle]'), 'Switch on');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('memory tab: a character\'s past and relationships can be started, added to, changed and deleted by hand', { skip }, async () => {
    const t = await open();
    const { page, ids } = t;
    try {
        await openMemoryTab(page, 'Mara');
        assert.match(await page.textContent('.dwe-mem-char .dwe-empty'), /Nothing yet\. Memory writes here once Mara has been in a chapter for a while/);

        // start her history in a campaign: the campaigns are read from the worlds
        await page.click('[data-action=mem-part-open]');
        await page.waitForSelector('form[data-action=mem-part-add]');
        assert.deepEqual(await page.locator('select[name=scope] option').allTextContents(), ['Night City › Escrow']);
        await page.fill('form[data-action=mem-part-add] textarea', 'Mara lost her left eye in the cellar fight.');
        await page.click('form[data-action=mem-part-add] button[type=submit]');
        await page.waitForSelector('.dwe-mem-part');
        assert.equal(await page.textContent('.dwe-mem-part .dwe-h2'), 'Night City › Escrow');
        let part = (await memoryOf(page, ids.mara)).parts[0];
        assert.deepEqual([part.scope, part.world, part.label, part.facts[0].text, part.facts[0].by], [ids.campaign, ids.world, 'Night City › Escrow', 'Mara lost her left eye in the cellar fight.', 'you']);
        assert.equal(await count(page, '[data-action=mem-part-open]'), 1);

        // add a fact, change it, and delete the first after being asked
        await page.click('.dwe-mem-part [data-action=mem-add]:has-text("Add a fact")');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Add a fact');
        await page.keyboard.type('Mara owns the Gilded Eel.');
        await page.click('form[data-action=mem-fact-add] button[type=submit]');
        await page.waitForSelector('.dwe-mem-item:has-text("Mara owns the Gilded Eel.")');
        await page.click('.dwe-mem-item:has-text("Mara owns the Gilded Eel.") [data-action=mem-edit]');
        await page.fill('form[data-action=mem-fact-save] textarea', 'Mara owns half of the Gilded Eel.');
        await page.click('form[data-action=mem-fact-save] button[type=submit]');
        await page.waitForSelector('.dwe-mem-item:has-text("half of the Gilded Eel")');
        await page.click('.dwe-mem-item:has-text("left eye") [data-action=mem-ask]');
        assert.match(await page.textContent('.dwe-mem-item:has-text("left eye") .dwe-confirm'), /Delete this from memory\?/);
        await page.click('.dwe-mem-item:has-text("left eye") [data-action=mem-edit-cancel]');
        assert.equal((await memoryOf(page, ids.mara)).parts[0].facts.length, 2, '"Keep" keeps it');
        await page.click('.dwe-mem-item:has-text("left eye") [data-action=mem-ask]');
        await page.click('.dwe-mem-item:has-text("left eye") [data-action=mem-fact-delete]');
        await page.waitForFunction(() => !document.querySelector('.dwe-mem-char').textContent.includes('left eye'));
        assert.deepEqual((await memoryOf(page, ids.mara)).parts[0].facts.map(f => f.text), ['Mara owns half of the Gilded Eel.']);

        // a relationship: with anyone else in the Workshop, written from her side
        await page.click('.dwe-mem-part [data-action=mem-add]:has-text("Add a relationship")');
        assert.deepEqual(await page.locator('select[name=to] option').allTextContents(), ['Jack', 'Renn']);
        await page.selectOption('select[name=to]', { label: 'Jack' });
        await page.fill('form[data-action=mem-relation-add] textarea', 'Trusts him with her life.');
        await page.click('form[data-action=mem-relation-add] button[type=submit]');
        await page.waitForSelector('.dwe-mem-rel');
        assert.equal(await page.textContent('.dwe-mem-rel .dwe-mem-with'), 'With Jack');
        assert.match(await page.textContent('.dwe-mem-now'), /Now Trusts him with her life\./);
        await page.click('.dwe-mem-rel [data-action=mem-add]');
        await page.keyboard.type('Jack took a blade meant for Mara.');
        await page.click('form[data-action=mem-between-add] button[type=submit]');
        await page.waitForSelector('.dwe-mem-rel .dwe-mem-item:has-text("took a blade")');
        await page.click('.dwe-mem-now [data-action=mem-edit]');
        assert.equal(await page.inputValue('form[data-action=mem-standing-save] textarea'), 'Trusts him with her life.');
        await page.fill('form[data-action=mem-standing-save] textarea', 'Would die for him.');
        await page.click('form[data-action=mem-standing-save] button[type=submit]');
        await page.waitForSelector('.dwe-mem-now:has-text("Would die for him.")');
        part = (await memoryOf(page, ids.mara)).parts[0];
        assert.deepEqual(part.relations.map(r => [r.to, r.now, r.nowBy, r.facts.map(f => f.text)]), [[ids.jack, 'Would die for him.', 'you', ['Jack took a blade meant for Mara.']]]);

        // it is still there after looking at another tab, and it is what the narrator is told in a chapter
        await page.click('.dwe-subtabs .dwe-tab:has-text("Identity")');
        await page.click('.dwe-subtabs .dwe-tab:has-text("Memory")');
        await page.waitForSelector('.dwe-mem-rel');
        await page.click('.dwe-brand');
        await enterSeeded2(page);
        await send(page, 'I nod at Mara.');
        assert.match(await page.evaluate(() => prompts['dwe-cast'].text), /Mara\nWith Jack: Would die for him\. Jack took a blade meant for Mara\.\nTheir past: Mara owns half of the Gilded Eel\./);

        // everything she remembers of Jack is deleted together, after being asked
        await page.click('.dwe-ch-back');
        await page.click('.dwe-brand');
        await page.click('.dwe-tab:has-text("Characters")');
        await page.click('.dwe-item-open:has-text("Mara")');
        await page.click('.dwe-subtabs .dwe-tab:has-text("Memory")');
        await page.waitForSelector('.dwe-mem-rel');
        await page.click('.dwe-mem-rel-foot [data-action=mem-ask]');
        assert.match(await page.textContent('.dwe-mem-rel-foot .dwe-confirm'), /Delete everything Mara remembers of Jack in this campaign\?/);
        await page.click('.dwe-mem-rel-foot [data-action=mem-forget]');
        await page.waitForFunction(() => !document.querySelector('.dwe-mem-rel'));
        assert.deepEqual((await memoryOf(page, ids.mara)).parts[0].relations, []);

        // deleting the character takes their memory file with them
        await page.click('.dwe-subtabs .dwe-tab:has-text("Identity")');
        await page.click('[data-action=delete-ask]');
        await page.click('[data-action=char-delete-yes]');
        await page.waitForFunction((id) => !(`dwe-memory-${id}.json` in files), ids.mara);
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});

test('memory on a phone: the panel and the Memory tab fit, and their buttons can be tapped', { skip }, async () => {
    const t = await open({ phone: true });
    const { page, ids } = t;
    try {
        await page.evaluate((a) => { answers.push(JSON.stringify(a)); }, ANSWER);
        await enterSeeded(page);
        await page.evaluate(() => { replies.push('Rain.'); });
        await page.fill('.dwe-ch-box', 'I follow Mara inside.');
        await page.tap('.dwe-ch-send');
        await idle(page);
        await read(page, 4, 1);

        const quill = await page.locator(QUILL).boundingBox();
        assert.ok(quill.width >= 36 && quill.height >= 36, 'a finger can hit the quill');
        await page.tap(QUILL);
        await page.waitForSelector('.dwe-ch-drawer .dwe-mem-review');
        assert.ok(await wide(page) <= 0, 'nothing runs off the side of the chapter');
        const body = await page.evaluate(() => { const b = document.querySelector('.dwe-ch-drawer-body'); return b.scrollWidth - b.clientWidth; });
        assert.ok(body <= 0, `the panel is ${body}px wider than the phone`);
        const fix = await page.locator('.dwe-mem-review [data-action=mem-fix-open]').first().boundingBox();
        assert.ok(fix.height >= 36, 'a finger can hit Fix');
        await page.tap('.dwe-mem-item:has-text("Mara runs her trade") [data-action=mem-drop-ask]');
        await page.tap('.dwe-mem-item:has-text("Mara runs her trade") [data-action=mem-drop-yes]');
        await page.waitForSelector('.dwe-mem-item:has-text("Mara runs her trade") .dwe-mem-tag:has-text("Deleted")');
        assert.equal(await memoryOf(page, ids.mara).then(m => m.parts[0].facts.length), 0);

        // to the Workshop the way a phone gets there: the D at the edge
        await page.tap('.dwe-chapter [data-action=chapter-drawer-close]');
        await page.tap('#dwe-d .dwe-d-button');
        await page.tap('#dwe-d .dwe-d-item:has-text("Workshop")');
        await page.tap('.dwe-item-open:has-text("Mara")');
        await page.tap('.dwe-subtabs .dwe-tab:has-text("Memory")');
        await page.waitForSelector('.dwe-mem-rel');
        assert.ok(await wide(page) <= 0, 'nothing runs off the side of the Memory tab');
        await page.tap('.dwe-mem-now [data-action=mem-edit]');
        await page.waitForSelector('form[data-action=mem-standing-save]');
        assert.ok(await wide(page) <= 0, 'nor with a form open');
        assert.deepEqual(t.errors, []);
    } finally {
        await t.close();
    }
});
