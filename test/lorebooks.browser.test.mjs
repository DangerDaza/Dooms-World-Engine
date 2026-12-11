/**
 * Lorebooks in a real browser, over a small stand-in for SillyTavern's
 * page: the user-files API kept in memory, getContext, two lorebooks of
 * SillyTavern's own, and the moment SillyTavern gathers lorebook entries
 * for a reply. Skipped when Playwright isn't installed.
 *
 * The stand-in here is this file's own (test/browser.test.mjs has the one
 * for the rest of the app), so the two can change apart.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
try {
    const require = createRequire(import.meta.url);
    for (const p of [process.env.NODE_PATH, '/opt/node22/lib/node_modules', '/opt/node-tools/node_modules'].filter(Boolean).flatMap(x => x.split(':'))) {
        try { ({ chromium } = require(path.join(p, 'playwright'))); break; } catch { /* next */ }
    }
    if (!chromium) ({ chromium } = require('playwright'));
} catch { chromium = null; }

const PAGE = `<!DOCTYPE html><html><head><link rel="stylesheet" href="/ext/style.css">
<style>html { transform: translateZ(0); } body { margin: 0; height: 100dvh; overflow: hidden; }</style></head><body>
<div id="sheld"><div id="chat">chat</div></div>
<div id="extensionsMenu"></div>
<script>
  window.files = {};
  window.settings = {};
  window.jQuery = (fn) => fn();
  window.chats = {};
  window.prompts = {};
  // SillyTavern's own lorebooks, as its files hold them
  window.worldInfo = {
    'Eld Lore': { entries: {
      0: { uid: 0, key: ['Eld'], keysecondary: [], comment: 'The Eld', content: 'The Eld is an old kingdom.', constant: false, order: 100, position: 0, probability: 60, useProbability: true, displayIndex: 0 },
      1: { uid: 1, key: [], comment: 'Weather', content: 'It always rains in the Eld.', constant: true, order: 10, position: 4, depth: 2, displayIndex: 1 },
    } },
    'Roxy Book': { entries: { 0: { uid: 0, key: ['Roxy'], comment: 'Roxy', content: 'Roxy runs the bar.', displayIndex: 0 } } },
  };
  window.worldInfoWrites = 0;
  const listeners = {};
  const old = new URLSearchParams(location.search).has('old');
  window.stctx = {
    extensionSettings: window.settings,
    saveSettingsDebounced() {},
    getRequestHeaders: () => ({ 'Content-Type': 'application/json' }),
    characters: [{ name: 'Seraphina', avatar: 'Seraphina.png' }],
    characterId: '0',
    groupId: null,
    name1: 'Dazia',
    chatMetadata: {},
    async getCharacters() {},
    async selectCharacterById(i) { stctx.characterId = String(i); },
    async openCharacterChat(file) {
      const lines = chats[file];
      if (!lines) throw new Error('no such chat');
      stctx.chatMetadata = lines[0].chat_metadata || {};
      await stctx.eventSource.emit('chat_id_changed');
    },
    setExtensionPrompt(key, text, where, depth) { prompts[key] = { text, where, depth }; },
    getWorldInfoNames: () => Object.keys(worldInfo),
    async loadWorldInfo(name) { return worldInfo[name] ? structuredClone(worldInfo[name]) : null; },
    eventTypes: Object.assign({ CHAT_CHANGED: 'chat_id_changed', GENERATION_STARTED: 'generation_started' }, old ? {} : { WORLDINFO_ENTRIES_LOADED: 'worldinfo_entries_loaded' }),
    eventSource: {
      on(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
      removeListener(t, fn) { listeners[t] = (listeners[t] || []).filter(f => f !== fn); },
      async emit(t, ...a) { for (const fn of listeners[t] || []) await fn(...a); },
    },
  };
  window.SillyTavern = { getContext: () => stctx };
  // What SillyTavern does before it scans for a reply: gathers its own entries, then lets extensions add theirs.
  window.gatherLore = async (globalLore = []) => {
    const lists = { globalLore, characterLore: [], chatLore: [], personaLore: [] };
    await stctx.eventSource.emit('worldinfo_entries_loaded', lists);
    return lists;
  };
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opt = {}) => {
    const u = String(url);
    if (u.startsWith('/user/files/')) { const name = decodeURIComponent(u.slice(12).split('?')[0]); return name in files ? new Response(files[name]) : new Response('', { status: 404 }); }
    if (u === '/api/files/upload') { const b = JSON.parse(opt.body); files[b.name] = new TextDecoder().decode(Uint8Array.from(atob(b.data), c => c.charCodeAt(0))); return new Response('{}'); }
    if (u === '/api/files/delete') { const b = JSON.parse(opt.body); delete files[b.path.replace('user/files/', '')]; return new Response('{}'); }
    if (u === '/api/characters/create') { const b = JSON.parse(opt.body); stctx.characters.push({ name: b.ch_name, avatar: b.file_name + '.png' }); return new Response(b.file_name + '.png'); }
    if (u === '/api/chats/save') { const b = JSON.parse(opt.body); chats[b.file_name] = b.chat; return new Response('{}'); }
    if (u.startsWith('/api/worldinfo/')) { worldInfoWrites++; return new Response('', { status: 500 }); }
    return realFetch(url, opt);
  };
</script>
<script type="module" src="/ext/index.js"></script>
</body></html>`;

function serve() {
    return new Promise((resolve) => {
        const server = http.createServer(async (req, res) => {
            const url = req.url.split('?')[0];
            if (url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE); return; }
            if (url === '/script.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end('export function setUserName(n) { window.stctx.name1 = n; }'); return; }
            if (url.startsWith('/ext/')) {
                const file = path.join(ROOT, url.slice(5));
                if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
                try {
                    const body = await readFile(file);
                    res.writeHead(200, { 'Content-Type': file.endsWith('.css') ? 'text/css' : 'text/javascript' });
                    res.end(body);
                } catch { res.writeHead(404); res.end(); }
                return;
            }
            res.writeHead(404); res.end();
        });
        server.listen(0, '127.0.0.1', () => resolve(server));
    });
}

const skip = !chromium && 'Playwright not installed';
const SCALE = Number(process.env.DWE_SHOT_SCALE) || 1;    // 2 for screenshots meant to be looked at
const bookFiles = (page) => page.evaluate(() => Object.keys(files).filter(f => f.startsWith('dwe-lorebook-')).map(f => JSON.parse(files[f])));
const worldFile = (page) => page.evaluate(() => JSON.parse(Object.entries(files).find(([k]) => k.startsWith('dwe-world-'))[1]));
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-${name}.png`), fullPage: false });
const TAB = '.dwe-tabs:not(.dwe-subtabs) .dwe-tab:has-text("Lorebooks")';
const book = (name) => `.dwe-lore-left .dwe-lore-row-open:has-text("${name}")`;      // a book, in the left panel
const entry = (name) => `.dwe-lore-mid .dwe-lore-row-open:has-text("${name}")`;      // an entry, in the middle panel
const SAVED = '[data-lore-part=save] .dwe-saved';
/** The one entry of the one book with this name, as its file holds it. */
const onDisk = (page, name) => page.evaluate((n) => Object.keys(files).filter(f => f.startsWith('dwe-lorebook-')).map(f => JSON.parse(files[f])).find(b => b.name === n).entries[0], name);
const focused = (page) => page.evaluate(() => { const a = document.activeElement; return a ? (a.name || a.dataset.loreInput || a.tagName) : ''; });

async function start(browser, server, { width = 1280, height = 900, query = '', before = null } = {}) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: SCALE });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${server.address().port}/${query}`);
    await page.waitForSelector('#dwe-menu-open');
    if (before) await before(page);
    await page.click('#dwe-menu-open');
    return { page, errors };
}

test('lorebooks: make a book and an entry by typing, import from SillyTavern, attach, and a chapter\'s reply gets them', { skip }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const { page, errors } = await start(browser, server);

        // The third library, beside Worlds and Characters: books on the left, nothing picked yet
        await page.click(TAB);
        await page.waitForSelector('text=No lorebooks yet');
        assert.equal(await page.isVisible('text=too old'), false);
        assert.equal(await page.isVisible('text=Pick a lorebook to see its entries.'), true);
        assert.equal(await page.isVisible('.dwe-lore-right'), false, 'the entry panel takes no room until an entry is picked');

        // A book of our own
        await page.click('[data-action=add-open]');
        await page.fill('form[data-action=book-add] input[name=name]', 'House rules');
        await page.keyboard.press('Enter');
        await page.waitForSelector('.dwe-lore-mid .dwe-lore-name:has-text("House rules")');
        assert.match(await page.textContent('.dwe-lore-mid'), /No entries yet/);
        assert.match(await page.textContent(book('House rules')), /Not attached/);

        // A new entry is there at once, and what is typed is saved without a Save button
        await page.click('[data-action=entry-add]');
        await page.waitForSelector('form[data-action=entry-save]');
        assert.equal(await focused(page), 'title', 'ready to be named');
        await page.evaluate(() => { document.querySelector('input[name=title]').dataset.sameBox = 'yes'; });
        await page.keyboard.type('No gods');
        assert.equal(await page.getAttribute('input[name=title]', 'data-same-box'), 'yes', 'typing never swaps the box being typed in');
        assert.equal(await focused(page), 'title');
        assert.equal(await page.textContent('.dwe-lore-right [data-lore-part=entry-name]'), 'No gods');
        assert.equal(await page.locator(entry('No gods')).count(), 1, 'its row keeps up');
        await page.selectOption('select[name=when]', 'always');
        await page.fill('textarea[name=content]', 'There are no gods in this setting.\nOnly debts.');
        assert.match(await page.textContent('[data-lore-part=size]'), /About 1[0-9] tokens/);
        await page.waitForSelector(SAVED);
        await shot(page, 'lore-entry');
        assert.equal(await page.locator('.dwe-lore-mid .dwe-lore-dot-always').count(), 1);
        let books = await bookFiles(page);
        assert.equal(books.length, 1);
        assert.deepEqual([books[0].name, books[0].entries[0].title, books[0].entries[0].content, books[0].entries[0].always], ['House rules', 'No gods', 'There are no gods in this setting.\nOnly debts.', true]);
        assert.deepEqual(await page.evaluate(() => JSON.parse(files['dwe-lorebooks.json']).books.map(b => [b.name, b.entries, b.always])), [['House rules', 1, 1]]);
        assert.match(await page.textContent(book('House rules')), /House rules\s*1/, 'the count on the book\'s row keeps up');

        // Keywords, then off and on again with the switch on its row
        await page.fill('textarea[name=keys]', 'god, gods, /pray(er|ing)?/i');
        await page.waitForSelector(SAVED);
        assert.deepEqual((await onDisk(page, 'House rules')).keys, ['god', 'gods', '/pray(er|ing)?/i']);
        await page.click('.dwe-lore-mid .dwe-switch');
        await page.waitForSelector('.dwe-lore-mid .dwe-switch[aria-checked=false]');
        await page.waitForSelector('text=Switched off: the AI is not told this entry');
        await page.waitForFunction(() => Object.keys(files).filter(f => f.startsWith('dwe-lorebook-')).some(f => JSON.parse(files[f]).entries[0].enabled === false));
        assert.equal(await page.inputValue('textarea[name=keys]'), 'god, gods, /pray(er|ing)?/i', 'nothing typed is lost to the switch');
        await page.click('.dwe-lore-right .dwe-switch');
        await page.waitForSelector('.dwe-lore-mid .dwe-switch[aria-checked=true]');
        await page.waitForFunction(() => Object.keys(files).filter(f => f.startsWith('dwe-lorebook-')).some(f => JSON.parse(files[f]).entries[0].enabled === true));

        // Escape in the entry form never closes the app and loses the page
        await page.focus('textarea[name=content]');
        await page.keyboard.press('Escape');
        assert.equal(await page.isVisible('form[data-action=entry-save]'), true);

        // Leaving straight after typing still saves it
        await page.fill('input[name=alsoKeys]', 'temple');
        await page.click('.dwe-lore-x');
        await page.waitForFunction(() => !document.querySelector('form[data-action=entry-save]'));
        await page.waitForFunction(() => Object.keys(files).filter(f => f.startsWith('dwe-lorebook-')).some(f => JSON.parse(files[f]).entries[0].alsoKeys.includes('temple')));
        await page.click(entry('No gods'));
        await page.fill('input[name=alsoKeys]', '');
        await page.waitForSelector(SAVED);

        // Import from SillyTavern: both of its books, nothing written back
        assert.equal(await page.isVisible('.dwe-lore-back'), false, 'with every panel in view there is nothing to go back to');
        await page.click('.dwe-lore-left .dwe-btn:has-text("Import")');
        await page.waitForSelector('text=Found 2 lorebooks in SillyTavern.');
        assert.equal(await page.locator('input[name=book]:checked').count(), 2, 'new books are ticked to start with');
        await shot(page, 'lore-import');
        await page.click('text=Copy the ticked lorebooks');
        await page.waitForSelector('text=Done. Copied 2 lorebooks with 3 entries.');
        await page.click('text=See the lorebooks');
        await page.waitForSelector(book('Roxy Book'));
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-row').count(), 3);
        assert.match(await page.textContent(book('Eld Lore')), /Eld Lore\s*2/);
        assert.equal(await page.evaluate(() => worldInfoWrites), 0, 'SillyTavern\'s lorebook files were never asked to change');
        assert.match(await page.textContent('[data-lore-part=foot]'), /3 lorebooks\s*4 entries\s*0 attached\s*3 not attached/);

        // A copied entry keeps the SillyTavern settings we have no control for
        await page.click(book('Eld Lore'));
        await page.waitForSelector('text=Copied from the SillyTavern lorebook "Eld Lore"');
        assert.equal(await page.getAttribute(book('Eld Lore'), 'aria-current'), 'true');
        await page.click(entry('The Eld'));
        await page.waitForSelector('details.dwe-more');
        assert.match(await page.textContent('details.dwe-more'), /Kept from SillyTavern \(1\).*Chance of coming up \(%\): 60/s);
        await shot(page, 'lore-list');

        // Run the import again: both are already here and left alone unless ticked
        await page.click('.dwe-lore-left .dwe-btn:has-text("Import")');
        await page.waitForSelector('text=2 are already here.');
        assert.equal(await page.locator('input[name=book]:checked').count(), 0);
        await page.click('text=Copy the ticked lorebooks');
        await page.waitForSelector('text=Tick at least one lorebook to copy.');
        await page.click('text=Tick all');
        assert.equal(await page.locator('input[name=book]:checked').count(), 2);
        await page.click('text=Copy the ticked lorebooks');
        await page.waitForSelector('text=2 were already here and are now up to date.');
        assert.equal((await bookFiles(page)).length, 3, 'copied again, not doubled');

        // A player character with a book of her own
        await page.click('.dwe-crumb:has-text("Lorebooks")');
        await page.click('.dwe-tab:has-text("Characters")');
        await page.click('text=+ New player character');
        await page.fill('.dwe-input', 'Roxy');
        await page.keyboard.press('Enter');
        await page.waitForSelector('form.dwe-sheet');
        await page.click('.dwe-subtabs .dwe-tab:has-text("Lorebooks")');
        await page.waitForSelector('form[data-action=char-books-save]');
        assert.match(await page.textContent('form[data-action=char-books-save]'), /They go with Roxy into every chapter they play in, whatever the world or campaign\./);
        await page.check('label.dwe-check:has-text("Roxy Book") input');
        await page.click('form[data-action=char-books-save] >> text=Save');
        await page.waitForSelector('.dwe-saved');
        assert.equal(await page.evaluate(() => JSON.parse(files['dwe-characters.json']).characters[0].lorebooks.length), 1);

        // A world that shares Eld Lore with everything in it; its campaign shows that layer; a story adds House rules
        await page.click('.dwe-crumb:has-text("Characters")');
        await page.click('.dwe-tab:has-text("Worlds")');
        await page.click('text=+ New world');
        await page.fill('.dwe-input', 'The Eld');
        await page.keyboard.press('Enter');
        await page.click('.dwe-item-open:has-text("The Eld")');
        await page.waitForSelector('text=Shared by every campaign in this world. None attached yet.');
        await page.click('text=Choose lorebooks');
        await page.check('label.dwe-check:has-text("Eld Lore") input');
        await page.click('form[data-action=links-save] >> text=Save');
        await page.waitForSelector('.dwe-links-rows .dwe-lore-row:has-text("Eld Lore") .dwe-lore-tag-own:has-text("This world")');
        await shot(page, 'lore-world');
        await page.click('text=+ New campaign');
        await page.fill('.dwe-input', 'Bloodwine');
        await page.keyboard.press('Enter');
        await page.click('.dwe-item-open:has-text("Bloodwine")');
        await page.waitForSelector('.dwe-links-rows .dwe-links-shared:has-text("Eld Lore") .dwe-lore-tag:has-text("From the world")');
        assert.match(await page.textContent('.dwe-links'), /On top of what the world shares: books for what only this campaign knows\. None of its own yet\./);
        await page.click('text=+ New story');
        await page.fill('.dwe-input', 'Roxy');
        await page.keyboard.press('Enter');
        await page.click('.dwe-item-open:has-text("Roxy")');
        await page.waitForSelector('text=No chapters yet');
        await page.click('text=Choose lorebooks');
        assert.match(await page.textContent('label.dwe-check:has-text("Eld Lore")'), /already shared by the world/);
        await page.check('label.dwe-check:has-text("House rules") input');
        await page.click('form[data-action=links-save] >> text=Save');
        await page.waitForSelector('.dwe-links-rows .dwe-lore-row:has-text("House rules") .dwe-lore-tag-own:has-text("This story")');
        let world = await worldFile(page);
        assert.equal(world.lorebooks.length, 1);
        assert.equal(world.campaigns[0].stories[0].lorebooks.length, 1);

        // Back in the Lorebooks tab every book says where it is attached, and the choice above the list goes by it
        await page.click('.dwe-crumb:has-text("Worlds")');
        await page.click(TAB);
        await page.waitForSelector(`${book('Eld Lore')} .dwe-lore-tag-world:has-text("The Eld")`);
        assert.match(await page.textContent(book('House rules')), /Story\s*Roxy/);
        assert.match(await page.textContent(book('Roxy Book')), /Character\s*Roxy/);
        assert.match(await page.textContent('[data-lore-part=foot]'), /3 attached\s*0 not attached/);
        await page.click('.dwe-lore-pill:has-text("Not attached")');
        await page.waitForSelector('text=No lorebook matches.');
        await page.click('.dwe-lore-pill:has-text("All")');
        await page.click('[data-lore-input=find]');
        await page.keyboard.type('rox');
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-row').count(), 1);
        assert.equal(await focused(page), 'find', 'the find box keeps the keyboard');
        await page.fill('[data-lore-input=find]', '');
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-row').count(), 3);

        // A book is attached from its own page too: Roxy's book also goes to the campaign
        await page.click(book('Roxy Book'));
        await page.waitForSelector('.dwe-lore-where .dwe-lore-tag-character:has-text("Roxy")');
        await page.click('[data-action=book-attach-open]');
        await page.waitForSelector('form[data-action=book-attach-save]');
        assert.equal(await page.locator('form[data-action=book-attach-save] input[name=place]:checked').count(), 1, 'what it is attached to is ticked already');
        assert.equal(await page.locator('form[data-action=book-attach-save] .dwe-lore-place-story').count(), 0, 'a story is only listed for a book already attached to it');
        await shot(page, 'lore-attach');
        await page.check('.dwe-lore-place-campaign:has-text("Bloodwine") input');
        await page.click('form[data-action=book-attach-save] >> text=Save');
        await page.waitForSelector('.dwe-lore-where .dwe-lore-tag-campaign:has-text("Bloodwine")');
        assert.match(await page.textContent(book('Roxy Book')), /Campaign\s*Bloodwine/);
        world = await worldFile(page);
        assert.equal(world.campaigns[0].lorebooks.length, 1);
        assert.equal(world.lorebooks.length, 1, 'the rest of the world is as it was');

        // A tag on the open book goes to what it names
        await page.click('.dwe-lore-where .dwe-lore-tag-campaign');
        await page.waitForSelector('.dwe-links-rows .dwe-lore-row:has-text("Roxy Book") .dwe-lore-tag-own:has-text("This campaign")');

        // A chat that is not a chapter gets nothing from us
        const before = await page.evaluate(() => gatherLore());
        assert.deepEqual(before.chatLore, []);

        // Start a chapter; the next reply's lore holds the world's, the campaign's, the story's and the player's books, each once
        await page.click('.dwe-item-open:has-text("Roxy")');
        await page.click('text=+ Start chapter');
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'Last orders');
        await page.click('text=Start chapter');
        await page.waitForSelector('.dwe-chapter');    // the chapter opens in the chapter view (src/chapterView.js)
        const lists = await page.evaluate(() => gatherLore());
        assert.deepEqual(lists.chatLore.map(e => [e.world, e.comment, e.constant]), [
            ['Eld Lore (Dooms World Engine)', 'The Eld', false],
            ['Eld Lore (Dooms World Engine)', 'Weather', true],
            ['Roxy Book (Dooms World Engine)', 'Roxy', false],
            ['House rules (Dooms World Engine)', 'No gods', true],
        ]);
        const [eld, weather, , gods] = lists.chatLore;
        assert.deepEqual([eld.key, eld.probability, eld.position, eld.disable], [['Eld'], 60, 0, false]);
        assert.deepEqual([weather.position, weather.depth, weather.order], [4, 2, 10]);
        assert.deepEqual(gods.key, ['god', 'gods', '/pray(er|ing)?/i']);
        assert.deepEqual([lists.globalLore, lists.characterLore, lists.personaLore], [[], [], []], 'SillyTavern\'s own lists are not touched');

        // With Eld Lore also switched on in SillyTavern itself, ours stands down so nothing is told twice
        const doubled = await page.evaluate(() => gatherLore([{ uid: 0, world: 'Eld Lore', content: 'The Eld is an old kingdom.' }]));
        assert.deepEqual(doubled.chatLore.map(e => e.comment), ['Roxy', 'No gods']);

        // Take a book off in the app and the very next reply follows
        await page.click('.dwe-ch-back');    // from the chapter back to its story
        await page.waitForSelector('.dwe-links-rows .dwe-lore-row:has-text("House rules")');
        await page.click('text=Choose lorebooks');
        await page.uncheck('label.dwe-check:has-text("House rules") input');
        await page.click('form[data-action=links-save] >> text=Save');
        await page.waitForSelector('text=None of its own yet.');
        const after = await page.evaluate(() => gatherLore());
        assert.deepEqual(after.chatLore.map(e => e.comment), ['The Eld', 'Weather', 'Roxy']);

        // Deleting a book asks first, and it is taken off whatever it was attached to
        await page.click('.dwe-crumb:has-text("Worlds")');
        await page.click(TAB);
        await page.click(book('Eld Lore'));
        await page.click('.dwe-lore-mid [data-action=delete-ask]');
        await page.waitForSelector('text=and its 2 entries?');
        await page.click('text=Keep');
        await page.click('.dwe-lore-mid [data-action=delete-ask]');
        await page.click('.dwe-btn-danger');
        await page.waitForFunction(() => document.querySelectorAll('.dwe-lore-left .dwe-lore-row').length === 2);
        assert.equal(await page.isVisible('text=Pick a lorebook to see its entries.'), true);
        assert.equal((await bookFiles(page)).length, 2, 'its file is gone');
        const gone = await page.evaluate(() => gatherLore());
        assert.deepEqual(gone.chatLore.map(e => e.comment), ['Roxy']);
        assert.deepEqual((await worldFile(page)).lorebooks, [], 'and the world no longer names it');
        await page.click('.dwe-tab:has-text("Worlds")');
        await page.click('.dwe-item-open:has-text("The Eld")');
        await page.waitForSelector('text=Shared by every campaign in this world. None attached yet.');
        assert.equal(await page.isVisible('text=no longer in the library'), false);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});

test('lorebooks: a phone shows one panel at a time and nothing is wider than it, and an old SillyTavern is told plainly', { skip }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const { page, errors } = await start(browser, server, { width: 390, height: 800, query: '?old' });
        await page.click(TAB);
        await page.waitForSelector('text=This SillyTavern is too old to take lorebooks');
        await page.click('.dwe-lore-left .dwe-btn:has-text("Import")');
        await page.click('text=Copy the ticked lorebooks');
        await page.waitForSelector('text=See the lorebooks');
        await page.click('text=See the lorebooks');
        const fits = () => page.evaluate(() => { const r = document.getElementById('dwe-root'); return r.scrollWidth <= r.clientWidth && [...r.querySelectorAll('.dwe-lore *')].every(el => !el.offsetParent || el.getBoundingClientRect().right <= r.clientWidth + 1); });
        const showing = () => page.evaluate(() => ['left', 'mid', 'right'].filter(n => { const el = document.querySelector(`.dwe-lore-${n}`); return el && el.offsetParent !== null; }));
        const wide = () => page.evaluate(() => [...document.querySelectorAll('#dwe-root *')].filter(el => el.offsetParent && el.getBoundingClientRect().right > 391).map(el => `${el.tagName}.${el.className} ${Math.round(el.getBoundingClientRect().right)}`).slice(0, 12));
        await page.waitForSelector(book('Eld Lore'));
        assert.deepEqual(await showing(), ['left'], 'the books alone');
        assert.equal(await fits(), true, `the list of books is no wider than the phone: ${await wide()}`);
        await shot(page, 'lore-list-phone');

        await page.click(book('Eld Lore'));
        await page.waitForSelector(entry('Weather'));
        assert.deepEqual(await showing(), ['mid'], 'then the picked book alone');
        assert.equal(await fits(), true, `nor is the book: ${await wide()}`);
        await shot(page, 'lore-book-phone');
        await page.click('[data-action=book-attach-open]');
        await page.waitForSelector('form[data-action=book-attach-save]');
        assert.equal(await fits(), true, `nor the places to attach it: ${await wide()}`);
        await page.click('[data-action=book-attach-cancel]');

        await page.click(entry('Weather'));
        await page.waitForSelector('form[data-action=entry-save]');
        assert.deepEqual(await showing(), ['right'], 'then the picked entry alone');
        await shot(page, 'lore-entry-phone');
        assert.equal(await fits(), true, `nor is the entry: ${await wide()}`);
        const thumb = await page.evaluate(() => { const s = document.querySelector('.dwe-lore-right .dwe-switch'); const r = s.getBoundingClientRect(); const mid = r.left + r.width / 2; return document.elementFromPoint(mid, r.top - 9) === s && document.elementFromPoint(mid, r.bottom + 9) === s; });
        assert.equal(thumb, true, 'the switch takes a tap a little above or below it: big enough for a thumb');

        // Back is one tap each way
        await page.click('.dwe-lore-right .dwe-lore-back');
        await page.waitForSelector(entry('Weather'));
        assert.deepEqual(await showing(), ['mid']);
        await page.click('.dwe-lore-mid .dwe-lore-back');
        await page.waitForSelector(book('Roxy Book'));
        assert.deepEqual(await showing(), ['left']);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});

test('lorebooks: in a long book the list stays where it was scrolled, and finding and sorting never take the keyboard away', { skip }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const { page, errors } = await start(browser, server, {
            before: (p) => p.evaluate(() => {
                const n = (i) => String(i).padStart(3, '0');
                const long = { v: 1, id: 'lb_longbook01', name: 'Long', about: '', createdAt: 1, updatedAt: 1, entries: Array.from({ length: 120 }, (_, i) => ({ id: `le_long000${n(i + 1)}`, title: `Entry ${n(i + 1)}`, keys: [`key${i + 1}`], content: 'x'.repeat(4 * (i + 1)), order: 200 - i })) };
                files['dwe-lorebook-lb_longbook01.json'] = JSON.stringify(long);
                files['dwe-lorebooks.json'] = JSON.stringify({ v: 1, books: [{ id: long.id, name: long.name, entries: 120, always: 0, off: 0, from: '', updatedAt: 1 }] });
            }),
        });
        await page.click(TAB);
        await page.click(book('Long'));
        await page.waitForSelector(entry('Entry 120'));
        assert.equal(await page.locator('.dwe-lore-mid .dwe-lore-entry').count(), 120);
        const LIST = '.dwe-lore-mid [data-lore-part=entries]';
        const top = () => page.evaluate((sel) => Math.round(document.querySelector(sel).scrollTop), LIST);
        const rootTop = () => page.evaluate(() => document.getElementById('dwe-root').scrollTop);
        assert.equal(await page.evaluate((sel) => { const el = document.querySelector(sel); return el.scrollHeight > el.clientHeight + 200; }, LIST), true, 'the list scrolls inside its own panel');
        assert.equal(await page.evaluate(() => { const r = document.getElementById('dwe-root'); return r.scrollHeight <= r.clientHeight + 1; }), true, 'and the page around it does not');

        // Opening an entry far down leaves the list where it was
        await page.locator(entry('Entry 080')).scrollIntoViewIfNeeded();
        const was = await top();
        assert.ok(was > 500, `the list was scrolled (${was})`);
        await page.click(entry('Entry 080'));
        await page.waitForSelector('form[data-action=entry-save]');
        assert.ok(Math.abs(await top() - was) <= 2, `the list is where it was: ${await top()} for ${was}`);
        assert.equal(await page.getAttribute(entry('Entry 080'), 'aria-current'), 'true');
        assert.equal(await rootTop(), 0);

        // Switching one off from the list does not move it either, and is written
        await page.click('.dwe-lore-entry:has-text("Entry 080") .dwe-switch');
        await page.waitForSelector('.dwe-lore-entry.dwe-lore-row-off:has-text("Entry 080")');
        assert.ok(Math.abs(await top() - was) <= 2, 'still where it was');
        await page.waitForFunction(() => JSON.parse(files['dwe-lorebook-lb_longbook01.json']).entries[79].enabled === false);
        assert.deepEqual(await page.evaluate(() => JSON.parse(files['dwe-lorebooks.json']).books.map(b => [b.entries, b.off])), [[120, 1]]);

        // Finding narrows the rows as each letter is typed, in the same box
        await page.click('[data-lore-input=entry-find]');
        await page.evaluate(() => { document.querySelector('[data-lore-input=entry-find]').dataset.sameBox = 'yes'; });
        await page.keyboard.type('Entry 11');
        assert.equal(await page.locator('.dwe-lore-mid .dwe-lore-entry').count(), 11);
        assert.equal(await focused(page), 'entry-find');
        assert.equal(await page.getAttribute('[data-lore-input=entry-find]', 'data-same-box'), 'yes');
        await page.selectOption('[data-lore-input=sort]', 'size');
        assert.deepEqual((await page.locator('.dwe-lore-mid .dwe-lore-entry .dwe-lore-row-name').allTextContents()).slice(0, 2), ['Entry 119', 'Entry 118'], 'biggest first');
        await page.selectOption('[data-lore-input=sort]', 'order');
        assert.equal((await page.locator('.dwe-lore-mid .dwe-lore-entry .dwe-lore-row-name').allTextContents())[0], 'Entry 119', 'lowest order number first');
        assert.equal(await page.inputValue('[data-lore-input=entry-find]'), 'Entry 11', 'what was typed to find is still there');
        await page.fill('[data-lore-input=entry-find]', 'no such thing');
        await page.waitForSelector('text=Nothing in this book matches "no such thing".');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});
