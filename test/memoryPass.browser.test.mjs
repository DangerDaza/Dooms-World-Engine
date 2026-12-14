/**
 * Memory passes in a real browser, where they could go wrong: a pass that
 * writes the story's Canon lorebook while that book is open and being
 * typed in on the Lorebooks tab, answers that can't be used, and memory
 * switched off. Over the stand-in SillyTavern (test/support/memoryPage.mjs);
 * skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { enterSeeded } from './support/standIn.mjs';
import { skip, ANSWER, QUILL, open, count, memoryOf, mark, canonBook, send, read, enterSeeded2 } from './support/memoryPage.mjs';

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
        await page.waitForFunction(() => /and Mara's\./.test(JSON.stringify(worldInfo['Canon - Jack'] || {})));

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
        await page.click('.dwe-set-row[data-section="narrator"]');    // Settings is a list of sections: Memory is in "What the narrator is told"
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
