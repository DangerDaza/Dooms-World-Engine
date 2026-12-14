/**
 * Memory's own screens in a real browser: the Memory section of Settings,
 * a character's Memory tab in the Workshop, and both the panel and the
 * tab on a phone. Over the stand-in SillyTavern
 * (test/support/memoryPage.mjs); skipped when Playwright isn't installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { enterSeeded } from './support/standIn.mjs';
import { skip, said, told, ANSWER, QUILL, open, count, idle, file, memoryOf, mark, wide, send, read, openMemoryTab, enterSeeded2 } from './support/memoryPage.mjs';

test('memory: Settings shows the pace and how the last update went, and "Update now" works from there', { skip }, async () => {
    const t = await open({ memory: null });
    const { page } = t;
    try {
        // before any chapter is open
        await page.click('#dwe-menu-open');
        await page.click('.dwe-tab:has-text("Settings")');
        await page.click('.dwe-set-row[data-section="narrator"]');    // Settings is a list of sections: Memory is in "What the narrator is told"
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
        await page.click('.dwe-set-row[data-section="narrator"]');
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
