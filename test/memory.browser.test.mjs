/**
 * Memory in a real browser over the stand-in SillyTavern with a working
 * chat (test/support/standIn.mjs): a pass after enough messages and what
 * it files, the quill's panel in the chapter, and the notice that opens
 * it. Skipped when Playwright isn't installed. What these tests share is
 * test/support/memoryPage.mjs; test/memoryPass.browser.test.mjs and
 * test/memoryScreens.browser.test.mjs are the rest of them, and
 * test/memory.realSillyTavern.test.mjs looks at what a real SillyTavern
 * sends its model.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { enterSeeded } from './support/standIn.mjs';
import { skip, told, ANSWER, QUILL, open, count, file, memoryOf, mark, canonBook, send, read } from './support/memoryPage.mjs';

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
        assert.deepEqual([book.name, book.canonOf], ['Canon - Jack', ids.story], 'a real SillyTavern book, named for the story and marked as its Canon book');
        assert.deepEqual(book.entries.map(e => [e.title, e.always, e.order]), [['History: The deal', true, 200], ['The Gilded Eel', false, 100], ['Old Tom', false, 100]]);
        assert.equal(book.entries[0].content, 'What has happened so far in "The deal":\n- Jack reached the Gilded Eel late, after losing a tail.');
        assert.deepEqual(book.entries[1].keys, ['The Gilded Eel', 'Gilded Eel', 'Eel']);
        assert.equal(book.entries[2].content, 'Old Tom: The doorman of the Gilded Eel.', 'someone who is not in the Workshop is kept in the Canon lorebook');
        const world = await file(page, `dwe-world-${ids.world}.json`);
        assert.deepEqual(world.campaigns[0].stories[0].lorebooks, ['Canon - Jack'], 'attached to the story by its name');
        assert.deepEqual(await page.evaluate(() => Object.keys(files).filter(f => f.startsWith('dwe-lorebook'))), [], 'and no copy of it is kept here');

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
        await page.waitForSelector('.dwe-lore-mid .dwe-lore-row-open:has-text("The Gilded Eel")');    // the book is read from SillyTavern when it is opened
        assert.match(await page.textContent('#dwe-root'), /Canon - Jack/);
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
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d [data-do="own"]');    // SillyTavern's own screen, asked for: Doom Scroll has no ✕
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
