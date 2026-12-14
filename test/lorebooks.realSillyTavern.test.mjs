/**
 * Lorebooks inside a real SillyTavern, with a stand-in model. The books
 * are SillyTavern's own, so everything here is read on SillyTavern's
 * disk, where it keeps each book as a file:
 *
 * - the books Dooms World Engine kept before are moved once, at the
 *   start: an unchanged copy becomes a link, a changed one is written
 *   beside SillyTavern's book, one that was only here is written under
 *   its own name, and no book SillyTavern had is touched;
 * - what is typed in the Lorebooks tab changes SillyTavern's file, and
 *   only what was changed; SillyTavern's own editor shows it;
 * - a book made, renamed and deleted in the tab is made, renamed and
 *   deleted among SillyTavern's files, and SillyTavern's list keeps up;
 *   one that is switched on in SillyTavern stays on under its new name;
 * - a chapter's reply is told the books linked to it, read by name, and
 *   a book that is also switched on in SillyTavern itself is told once;
 *   nothing is switched on or off in SillyTavern's own list.
 *
 * Skipped unless a SillyTavern is at hand: set DWE_ST_DIR
 * (test/support/realSt.mjs says how to get one).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { makeMockModel } from './support/mockModel.mjs';
import { startSillyTavern, openSillyTavern, findChromium, wanted } from './support/realSt.mjs';
import { makeBook, addEntry } from '../src/lorebooks.js';
import { sillyTavernFromBook, bookFromSillyTavern } from '../src/lorebookSillyTavern.js';

const chromium = findChromium();
const skip = !chromium ? 'Playwright not installed' : !wanted() ? 'no SillyTavern to test in (set DWE_ST_DIR)' : false;

const R = '#dwe-root ';
const TAB = `${R}.dwe-tabs:not(.dwe-subtabs) .dwe-tab:has-text("Lorebooks")`;
const book = (name) => `${R}.dwe-lore-left .dwe-lore-row-open:has-text("${name}") >> nth=0`;
const entry = (name) => `${R}.dwe-lore-mid .dwe-lore-row-open:has-text("${name}")`;
const SAVED = `${R}[data-lore-part=save] .dwe-saved`;

const ids = { world: 'w_lorereal01', campaign: 'c_lorereal01', story: 's_lorereal01', roxy: 'char_lorereal1', eld: 'lb_lorerealeld', bar: 'lb_lorerealbar', house: 'lb_lorerealhouse', table: 'lb_lorerealtable' };

/** A book as SillyTavern's file holds it, made from a name and a few entries. */
const stRecord = (name, entries) => sillyTavernFromBook(entries.reduce((b, fields) => addEntry(b, fields).book, makeBook(name)));

/** SillyTavern's own three books, as they are on its disk before Dooms World Engine has ever started. */
function sillyTavernBooks() {
    const eld = stRecord('Eld Lore', [
        { title: 'The Eld', keys: ['Eld'], content: 'The Eld is an old kingdom.' },
        { title: 'Weather', content: 'It always rains in the Eld.', always: true, order: 10 },
    ]);
    // things SillyTavern keeps that our screens never show: they must still be there after an edit
    eld.entries[0].automationId = 'eld-auto';
    eld.entries[0].group = 'kingdoms';
    eld.originalData = { kept: 'by SillyTavern' };
    return {
        'Eld Lore': eld,
        'Roxy Book': stRecord('Roxy Book', [{ title: 'Roxy', keys: ['Roxy'], content: 'Roxy runs the bar.' }]),
        'Table notes': stRecord('Table notes', [{ title: 'Dice', content: 'The dice are never fudged at this table.', always: true }]),
    };
}

/** What Dooms World Engine kept before the books were SillyTavern's own: four books of its own, and links to them by id. */
function oldLibrary(st, now = Date.now()) {
    const copyOf = (id, name, change = (e) => e) => ({
        v: 1, id, name, about: '', canonOf: '', imported: { from: 'st', name, at: now }, createdAt: now, updatedAt: now,
        entries: bookFromSillyTavern(name, st[name]).entries.map((e, i) => change({ ...e, id: `le_lorereal${String(i).padStart(2, '0')}`, uid: e.uid })),
    });
    const books = [
        copyOf(ids.eld, 'Eld Lore'),                                                                         // as SillyTavern has it: becomes a link
        copyOf(ids.table, 'Table notes'),                                                                    // the same
        copyOf(ids.bar, 'Roxy Book', (e) => ({ ...e, content: 'Roxy sold the bar last winter.' })),          // changed here since: written beside SillyTavern's
        {                                                                                                     // made here: written under its own name
            v: 1, id: ids.house, name: 'House rules', about: 'Things true at this table.', canonOf: '', imported: null, createdAt: now, updatedAt: now,
            entries: [{ id: 'le_lorerealh1', uid: null, title: 'No gods', keys: [], alsoKeys: [], alsoRule: 'any', content: 'There are no gods here.', always: true, enabled: true, order: 100, place: 'before', depth: 4, role: 'system', more: {} }],
        },
    ];
    const world = {
        v: 1, id: ids.world, name: 'The Eld', type: 'realm', colours: '', seed: 7, about: '', lorebooks: [ids.eld, ids.table], createdAt: now, updatedAt: now,
        campaigns: [{ id: ids.campaign, name: 'Bloodwine', about: '', lorebooks: [ids.bar], createdAt: now, stories: [{ id: ids.story, name: 'The debt', about: '', lorebooks: [ids.house], createdAt: now, chapters: [] }] }],
    };
    const files = {
        [`dwe-world-${ids.world}.json`]: world,
        'dwe-characters.json': { v: 1, attributes: [], characters: [{ id: ids.roxy, kind: 'player', name: 'Roxy', color: '#7fb4ff', description: 'She used to run a bar.', lorebooks: [], createdAt: now, updatedAt: now }] },
        'dwe-lorebooks.json': { v: 1, books: books.map(b => ({ id: b.id, name: b.name, entries: b.entries.length, always: 0, off: 0, from: b.imported ? b.imported.name : '', canonOf: '', updatedAt: now })) },
    };
    for (const b of books) files[`dwe-lorebook-${b.id}.json`] = b;
    return { files, index: { v: 1, worlds: [{ id: world.id, name: world.name, type: world.type, colours: world.colours, seed: world.seed, updatedAt: now, campaigns: 1, stories: 1, chapters: 0 }] } };
}

const until = async (check, what, ms = 30000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 50)); }
    throw new Error(`Timed out waiting for ${what}`);
};
const idle = (page) => page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });

/** Sends what the player typed and gives back the request the model got for it. */
async function send(page, model, text, reply = 'Rain on the glass.') {
    const before = model.state.requests.length;
    model.state.replies.push(reply);
    await page.fill('.dwe-ch-box', text);
    await page.click('.dwe-ch-send');
    await until(() => model.state.requests.length > before, 'the model to be asked');
    await idle(page);
    return model.state.requests[before];
}

const times = (text, piece) => text.split(piece).length - 1;
/** The books SillyTavern lists, and the ones switched on in its own list, as its own page has them. */
const listed = (page) => page.evaluate(() => SillyTavern.getContext().getWorldInfoNames().slice().sort());
const switchedOn = (page) => page.evaluate(() => [...document.querySelectorAll('#world_info option:checked')].map(o => o.textContent).sort());

test('lorebooks in a real SillyTavern: the old copies move once, the tab changes SillyTavern\'s own files, and a reply is told the linked books once', { skip, timeout: 600000 }, async () => {
    const model = await makeMockModel({ delayMs: 5, chunk: 12 });
    const stBooks = sillyTavernBooks();
    const lib = oldLibrary(stBooks);
    const st = await startSillyTavern({
        modelUrl: model.url,
        settings: (s) => {
            s.extension_settings = { ...s.extension_settings, doomsWorldEngine: lib.index };
            s.world_info_settings = { ...(s.world_info_settings || {}), world_info: { globalSelect: ['Table notes'] } };    // one book is switched on in SillyTavern itself
        },
    });
    const user = path.join(st.dataRoot, 'default-user');
    const worlds = path.join(user, 'worlds');
    const files = path.join(user, 'user', 'files');
    await mkdir(worlds, { recursive: true });
    await mkdir(files, { recursive: true });
    for (const [name, data] of Object.entries(stBooks)) await writeFile(path.join(worlds, `${name}.json`), JSON.stringify(data));
    for (const [name, value] of Object.entries(lib.files)) await writeFile(path.join(files, name), JSON.stringify(value));
    const onDisk = async () => (await readdir(worlds)).filter(n => n.endsWith('.json')).map(n => n.replace(/\.json$/, '')).sort();
    const bytes = (name) => readFile(path.join(worlds, `${name}.json`));
    const record = async (name) => JSON.parse(await readFile(path.join(worlds, `${name}.json`), 'utf8'));
    const ours = async (name) => JSON.parse(await readFile(path.join(files, name), 'utf8'));
    const oldFiles = async () => (await readdir(files)).filter(n => n.startsWith('dwe-lorebook')).sort();
    const others = (await onDisk()).filter(n => !(n in stBooks));    // whatever books this SillyTavern came with
    const before = { eld: await bytes('Eld Lore'), roxy: await bytes('Roxy Book'), table: await bytes('Table notes'), old: await oldFiles() };

    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    try {
        await openSillyTavern(page, st.url);
        assert.deepEqual(await switchedOn(page), ['Table notes']);
        // SillyTavern's own editor has "Eld Lore" open, as it might when someone was just working in it
        await page.evaluate(() => {
            const select = document.getElementById('world_editor_select');
            select.value = [...select.options].find(o => o.textContent === 'Eld Lore').value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await page.waitForFunction(() => [...document.querySelectorAll('#world_popup_entries_list textarea[name="comment"]')].some(t => t.value === 'The Eld'), null, { timeout: 30000 });

        // 1. the move has run by itself: the Lorebooks tab says what happened, and SillyTavern's disk shows it
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        await page.click(TAB);
        await page.waitForSelector(`${R}.dwe-lore-move:has-text("Your lorebooks are SillyTavern's own now.")`, { timeout: 30000 });
        const report = (await page.innerText(`${R}.dwe-lore-move`)).replace(/\s+/g, ' ');
        assert.match(report, /of the 4 books it kept/);
        assert.match(report, /Everything that was attached is still attached\./);
        assert.deepEqual((await onDisk()).filter(n => !others.includes(n)), ['Eld Lore', 'House rules', 'Roxy Book', 'Roxy Book (from DWE)', 'Table notes']);
        assert.ok(before.eld.equals(await bytes('Eld Lore')) && before.roxy.equals(await bytes('Roxy Book')) && before.table.equals(await bytes('Table notes')), 'no book SillyTavern had was touched, byte for byte');
        assert.deepEqual(Object.values((await record('Roxy Book (from DWE)')).entries).map(e => [e.comment, e.content]), [['Roxy', 'Roxy sold the bar last winter.']]);
        const house = await record('House rules');
        assert.deepEqual([Object.values(house.entries).map(e => [e.comment, e.content, e.constant]), house.extensions.dwe.about], [[['No gods', 'There are no gods here.', true]], 'Things true at this table.']);
        let world = await ours(`dwe-world-${ids.world}.json`);
        assert.deepEqual([world.lorebooks, world.campaigns[0].lorebooks, world.campaigns[0].stories[0].lorebooks], [['Eld Lore', 'Table notes'], ['Roxy Book (from DWE)'], ['House rules']], 'every link is the book\'s name in SillyTavern now');
        assert.deepEqual(await oldFiles(), before.old, 'the old copies are kept as a backup');
        assert.deepEqual((await listed(page)).filter(n => !others.includes(n)), ['Eld Lore', 'House rules', 'Roxy Book', 'Roxy Book (from DWE)', 'Table notes'], 'SillyTavern lists the two it was handed among its own');
        assert.deepEqual(await switchedOn(page), ['Table notes'], 'and nothing was switched on or off in its own list');
        await page.click(`${R}[data-action=lore-move-seen]`);

        // 2. what is typed changes SillyTavern's own file, and only what was changed
        // (the book as SillyTavern holds it at that moment: its own page tidies a book it has loaded, and its editor one it has open)
        const eldBefore = await page.evaluate(async () => JSON.parse(JSON.stringify(await SillyTavern.getContext().loadWorldInfo('Eld Lore'))));
        await page.click(book('Eld Lore'));
        await page.click(entry('The Eld'));
        await page.waitForSelector(`${R}form[data-action=entry-save]`);
        await page.fill(`${R}input[name=title]`, 'The old kingdom');
        await page.fill(`${R}textarea[name=content]`, 'The Eld is an old kingdom, and a wet one.');
        await page.waitForSelector(SAVED);
        await until(async () => (await record('Eld Lore')).entries[0].content === 'The Eld is an old kingdom, and a wet one.', 'SillyTavern\'s file to have what was typed');
        const eldAfter = await record('Eld Lore');
        assert.deepEqual(eldAfter.entries[0], { ...eldBefore.entries[0], comment: 'The old kingdom', content: 'The Eld is an old kingdom, and a wet one.' }, 'everything else SillyTavern keeps on the entry is as it was');
        assert.deepEqual([eldAfter.entries[0].automationId, eldAfter.entries[0].group], ['eld-auto', 'kingdoms']);
        assert.deepEqual([eldAfter.entries[1], eldAfter.originalData], [eldBefore.entries[1], eldBefore.originalData], 'and so is the rest of the book');
        // SillyTavern's own editor, which had the book open, shows what was saved, so it can't write its older copy back
        await page.waitForFunction(() => [...document.querySelectorAll('#world_popup_entries_list textarea[name="comment"]')].some(t => t.value === 'The old kingdom'), null, { timeout: 30000 });
        assert.equal((await page.evaluate(async () => (await SillyTavern.getContext().loadWorldInfo('Eld Lore')).entries[0].content)), 'The Eld is an old kingdom, and a wet one.', 'and SillyTavern\'s own copy in memory is the new one');

        // 3. a book made here is a file of SillyTavern's; so is its rename, and its removal
        await page.click(`${R}[data-action=add-open]`);
        await page.fill(`${R}form[data-action=book-add] input[name=name]`, 'Port: notes');
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${R}.dwe-error:has-text("because SillyTavern keeps each book as a file of that name")`);
        await page.fill(`${R}form[data-action=book-add] input[name=name]`, 'Port notes');
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${R}.dwe-lore-mid .dwe-lore-name:has-text("Port notes")`);
        await until(async () => (await onDisk()).includes('Port notes'), 'SillyTavern to have the new book as a file');
        await page.click(`${R}[data-action=entry-add]`);
        await page.waitForSelector(`${R}form[data-action=entry-save]`);
        await page.keyboard.type('The harbour');
        await page.fill(`${R}textarea[name=content]`, 'The harbour closes at dusk.');
        await page.waitForSelector(SAVED);
        await until(async () => Object.values((await record('Port notes')).entries).some(e => e.comment === 'The harbour' && e.content === 'The harbour closes at dusk.'), 'the new entry to be in SillyTavern\'s file');
        assert.ok((await listed(page)).includes('Port notes'));

        await page.click(book('House rules'));
        await page.waitForSelector(entry('No gods'));
        await page.click(`${R}[data-action=book-edit-open]`);
        await page.fill(`${R}form[data-action=book-save] input[name=name]`, 'Table rules');
        await page.click(`${R}form[data-action=book-save] >> text=Save`);
        await page.waitForSelector(`${R}.dwe-lore-mid .dwe-lore-name:has-text("Table rules")`);
        await until(async () => { const names = await onDisk(); return names.includes('Table rules') && !names.includes('House rules'); }, 'the file to be renamed among SillyTavern\'s');
        assert.deepEqual((await record('Table rules')).entries, house.entries, 'the same book under its new name');
        world = await ours(`dwe-world-${ids.world}.json`);
        assert.deepEqual(world.campaigns[0].stories[0].lorebooks, ['Table rules'], 'the story links it by its new name');
        const names = await listed(page);
        assert.ok(names.includes('Table rules') && !names.includes('House rules'), 'SillyTavern\'s own list follows');

        // a book that is switched on in SillyTavern's own list is still on under its new name, and SillyTavern's settings say so
        await page.click(book('Table notes'));
        await page.waitForSelector(entry('Dice'));
        await page.click(`${R}[data-action=book-edit-open]`);
        await page.fill(`${R}form[data-action=book-save] input[name=name]`, 'Dice notes');
        await page.click(`${R}form[data-action=book-save] >> text=Save`);
        await page.waitForSelector(`${R}.dwe-lore-mid .dwe-lore-name:has-text("Dice notes")`);
        await until(async () => { const names = await onDisk(); return names.includes('Dice notes') && !names.includes('Table notes'); }, 'the switched-on book\'s file to be renamed');
        assert.deepEqual(await switchedOn(page), ['Dice notes'], 'it is switched on under its new name, and nothing else is');
        await until(async () => {
            const kept = JSON.parse(await readFile(path.join(user, 'settings.json'), 'utf8'));
            return JSON.stringify(((kept.world_info_settings || {}).world_info || {}).globalSelect) === JSON.stringify(['Dice notes']);
        }, 'SillyTavern\'s settings to keep it switched on under its new name');
        world = await ours(`dwe-world-${ids.world}.json`);
        assert.deepEqual(world.lorebooks, ['Eld Lore', 'Dice notes'], 'and the world links it by its new name');

        await page.click(book('Port notes'));
        await page.waitForSelector(entry('The harbour'));
        await page.click(`${R}.dwe-lore-mid [data-action=delete-ask]`);
        await page.waitForSelector(`${R}>> text=This is SillyTavern's own book, so it is gone from SillyTavern too.`);
        assert.ok((await onDisk()).includes('Port notes'), 'asking deletes nothing');
        await page.click(`${R}.dwe-btn-danger`);
        await until(async () => !(await onDisk()).includes('Port notes'), 'the file to be gone from SillyTavern');
        await until(async () => !(await listed(page)).includes('Port notes'), 'SillyTavern\'s own list to drop it');
        await page.waitForSelector(`${R}>> text=Pick a lorebook to see its entries.`);
        assert.deepEqual(await switchedOn(page), ['Dice notes']);

        // 4. Settings removes the old copies when asked twice, and nothing of SillyTavern's goes with them
        await page.click(`${R}.dwe-tab:has-text("Settings")`);
        await page.click(`${R}.dwe-set-row[data-section="data"]`);    // Settings is a list of sections: the old copies are in "Your data"
        await page.click(`${R}[data-action=lore-old-remove]`);
        await page.click(`${R}[data-action=lore-old-remove-yes]`);
        await page.waitForSelector(`${R}.dwe-setting-good:has-text("Removed. The old copies are gone.")`);
        assert.deepEqual(await oldFiles(), []);
        assert.deepEqual((await onDisk()).filter(n => !others.includes(n)), ['Dice notes', 'Eld Lore', 'Roxy Book', 'Roxy Book (from DWE)', 'Table rules']);

        // 5. a chapter's reply is told the linked books, read from SillyTavern by name, each once
        await page.click(`${R}.dwe-tab:has-text("Worlds")`);
        for (const name of ['The Eld', 'Bloodwine', 'The debt']) await page.click(`${R}.dwe-item-open:has-text("${name}")`);
        await page.click(`${R}>> text=+ Start chapter`);
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'Last orders');
        await page.fill('textarea[name=opening]', 'The lamps are lit along the quay.');
        await page.click(`${R}>> text=Start chapter`);
        await page.waitForSelector('.dwe-chapter', { timeout: 30000 });
        const asked = await send(page, model, 'I ask the barman about the Eld, and whether Roxy still works here.');
        const text = model.textOf(asked);
        assert.equal(times(text, 'The Eld is an old kingdom, and a wet one.'), 1, 'the world\'s book, as it was just changed, because "Eld" came up');
        assert.equal(times(text, 'It always rains in the Eld.'), 1, 'its always-on entry');
        assert.equal(times(text, 'Roxy sold the bar last winter.'), 1, 'the campaign\'s book, the one written beside SillyTavern\'s');
        assert.equal(times(text, 'There are no gods here.'), 1, 'the story\'s book, under its new name');
        assert.equal(times(text, 'The dice are never fudged at this table.'), 1, 'a linked book that is also switched on in SillyTavern is told once, not twice');
        assert.equal(times(text, 'Roxy runs the bar.'), 0, 'a book of SillyTavern\'s that nothing links and that is not switched on is not told');
        assert.deepEqual(await switchedOn(page), ['Dice notes'], 'nothing was switched on or off in SillyTavern\'s own list for the reply');

        // a change made in SillyTavern's own editor is what the very next reply gets: there is no copy to fall behind
        await page.evaluate(async () => {
            const c = SillyTavern.getContext();
            const data = await c.loadWorldInfo('Roxy Book (from DWE)');
            data.entries[0].content = 'Roxy bought the bar back in the spring.';
            await c.saveWorldInfo('Roxy Book (from DWE)', data, true);
        });
        const next = model.textOf(await send(page, model, 'I ask after Roxy again.'));
        assert.equal(times(next, 'Roxy bought the bar back in the spring.'), 1);
        assert.equal(times(next, 'Roxy sold the bar last winter.'), 0);
        assert.deepEqual(await ours('dwe-lorebooks.json').catch(() => null), null, 'and no copy of a lorebook is kept in our files');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        await st.stop();
        await model.close?.();
    }
});
