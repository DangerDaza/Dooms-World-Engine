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
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-${name}.png`), fullPage: false });

test('lorebooks: make a book and an entry, import from SillyTavern, link, and a chapter\'s reply gets them', { skip }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: SCALE });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForSelector('#dwe-menu-open');
        await page.click('#dwe-menu-open');

        // The third library, beside Worlds and Characters
        await page.click('.dwe-tab:has-text("Lorebooks")');
        await page.waitForSelector('text=No lorebooks yet');
        assert.equal(await page.isVisible('text=too old'), false);

        // A book of our own, with one always-on entry
        await page.click('text=+ New lorebook');
        await page.fill('.dwe-input', 'House rules');
        await page.keyboard.press('Enter');
        await page.waitForSelector('form[data-action=book-save]');
        assert.match(await page.textContent('#dwe-root'), /No entries yet/);
        await page.click('text=+ New entry');
        await page.waitForSelector('form[data-action=entry-save]');
        await page.fill('input[name=title]', 'No gods');
        await page.check('input[name=always]');
        await page.fill('textarea[name=content]', 'There are no gods in this setting.\nOnly debts.');
        await shot(page, 'lore-entry');
        await page.click('text=Add entry');
        await page.waitForSelector('.dwe-item-name:has-text("No gods")');
        assert.match(await page.textContent('.dwe-list'), /Always on/);
        let books = await bookFiles(page);
        assert.equal(books.length, 1);
        assert.deepEqual([books[0].name, books[0].entries[0].content, books[0].entries[0].always], ['House rules', 'There are no gods in this setting.\nOnly debts.', true]);
        assert.deepEqual(await page.evaluate(() => JSON.parse(files['dwe-lorebooks.json']).books.map(b => [b.name, b.entries, b.always])), [['House rules', 1, 1]]);

        // Change the entry: keywords, switched off, then on again
        await page.click('.dwe-item-open:has-text("No gods")');
        await page.fill('input[name=keys]', 'god, gods, /pray(er|ing)?/i');
        await page.uncheck('input[name=enabled]');
        await page.click('form[data-action=entry-save] >> text=Save');
        await page.waitForSelector('.dwe-saved');
        books = await bookFiles(page);
        assert.deepEqual([books[0].entries[0].keys, books[0].entries[0].enabled], [['god', 'gods', '/pray(er|ing)?/i'], false]);
        await page.check('input[name=enabled]');
        await page.click('form[data-action=entry-save] >> text=Save');
        await page.waitForSelector('.dwe-saved');
        // Escape in the entry form never closes the app and loses the page
        await page.focus('textarea[name=content]');
        await page.keyboard.press('Escape');
        assert.equal(await page.isVisible('form[data-action=entry-save]'), true);

        // Import from SillyTavern: both of its books, nothing written back
        await page.click('.dwe-crumb:has-text("Lorebooks")');
        await page.click('text=Import from SillyTavern');
        await page.waitForSelector('text=Found 2 lorebooks in SillyTavern.');
        assert.equal(await page.locator('input[name=book]:checked').count(), 2, 'new books are ticked to start with');
        await shot(page, 'lore-import');
        await page.click('text=Copy the ticked lorebooks');
        await page.waitForSelector('text=Done. Copied 2 lorebooks with 3 entries.');
        await page.click('text=See the lorebooks');
        await page.waitForSelector('.dwe-item-name:has-text("Roxy Book")');
        assert.equal(await page.locator('.dwe-list .dwe-item').count(), 3);
        assert.match(await page.textContent('.dwe-list'), /Eld Lore2 entries · 1 always on · copied from SillyTavern/);
        assert.equal(await page.evaluate(() => worldInfoWrites), 0, 'SillyTavern\'s lorebook files were never asked to change');
        await shot(page, 'lore-list');

        // A copied entry keeps the SillyTavern settings we have no control for
        await page.click('.dwe-item-open:has-text("Eld Lore")');
        await page.waitForSelector('text=Copied from the SillyTavern lorebook "Eld Lore"');
        await page.click('.dwe-item-open:has-text("The Eld")');
        await page.waitForSelector('text=Chance of coming up (%): 60');
        assert.equal(await page.evaluate(() => document.querySelector('details.dwe-more').open), true);

        // Run the import again: both are already here and left alone unless ticked
        await page.click('.dwe-crumb:has-text("Lorebooks")');
        await page.click('text=Import from SillyTavern');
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
        await page.check('label.dwe-check:has-text("Roxy Book") input');
        await page.click('form[data-action=char-books-save] >> text=Save');
        await page.waitForSelector('.dwe-saved');
        assert.equal(await page.evaluate(() => JSON.parse(files['dwe-characters.json']).characters[0].lorebooks.length), 1);

        // A world that uses Eld Lore, and a story that also uses House rules
        await page.click('.dwe-crumb:has-text("Characters")');
        await page.click('.dwe-tab:has-text("Worlds")');
        await page.click('text=+ New world');
        await page.fill('.dwe-input', 'The Eld');
        await page.keyboard.press('Enter');
        await page.click('.dwe-item-open:has-text("The Eld")');
        await page.waitForSelector('text=None linked yet.');
        await page.click('text=Choose lorebooks');
        await page.check('label.dwe-check:has-text("Eld Lore") input');
        await page.click('form[data-action=links-save] >> text=Save');
        await page.waitForSelector('.dwe-chip:has-text("Eld Lore")');
        await shot(page, 'lore-world');
        await page.click('text=+ New campaign');
        await page.fill('.dwe-input', 'Bloodwine');
        await page.keyboard.press('Enter');
        await page.click('.dwe-item-open:has-text("Bloodwine")');
        await page.waitForSelector('text=From the world: Eld Lore.');
        await page.click('text=+ New story');
        await page.fill('.dwe-input', 'Roxy');
        await page.keyboard.press('Enter');
        await page.click('.dwe-item-open:has-text("Roxy")');
        await page.waitForSelector('text=No chapters yet');
        await page.click('text=Choose lorebooks');
        await page.check('label.dwe-check:has-text("House rules") input');
        await page.click('form[data-action=links-save] >> text=Save');
        await page.waitForSelector('.dwe-chip:has-text("House rules")');
        const world = await page.evaluate(() => JSON.parse(Object.entries(files).find(([k]) => k.startsWith('dwe-world-'))[1]));
        assert.equal(world.lorebooks.length, 1);
        assert.equal(world.campaigns[0].stories[0].lorebooks.length, 1);

        // A chat that is not a chapter gets nothing from us
        const before = await page.evaluate(() => gatherLore());
        assert.deepEqual(before.chatLore, []);

        // Start a chapter; the next reply's lore holds the world's, the story's and the player's books
        await page.click('text=+ Start chapter');
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'Last orders');
        await page.click('text=Start chapter');
        await page.waitForSelector('.dwe-chapter');    // the chapter opens in the chapter view (src/chapterView.js)
        const lists = await page.evaluate(() => gatherLore());
        assert.deepEqual(lists.chatLore.map(e => [e.world, e.comment, e.constant]), [
            ['Eld Lore (Dooms World Engine)', 'The Eld', false],
            ['Eld Lore (Dooms World Engine)', 'Weather', true],
            ['House rules (Dooms World Engine)', 'No gods', true],
            ['Roxy Book (Dooms World Engine)', 'Roxy', false],
        ]);
        const [eld, weather, gods] = lists.chatLore;
        assert.deepEqual([eld.key, eld.probability, eld.position, eld.disable], [['Eld'], 60, 0, false]);
        assert.deepEqual([weather.position, weather.depth, weather.order], [4, 2, 10]);
        assert.deepEqual(gods.key, ['god', 'gods', '/pray(er|ing)?/i']);
        assert.deepEqual([lists.globalLore, lists.characterLore, lists.personaLore], [[], [], []], 'SillyTavern\'s own lists are not touched');

        // With Eld Lore also switched on in SillyTavern itself, ours stands down so nothing is told twice
        const doubled = await page.evaluate(() => gatherLore([{ uid: 0, world: 'Eld Lore', content: 'The Eld is an old kingdom.' }]));
        assert.deepEqual(doubled.chatLore.map(e => e.comment), ['No gods', 'Roxy']);

        // Unlink in the app and the very next reply follows
        await page.click('.dwe-ch-back');    // from the chapter back to its story
        await page.waitForSelector('.dwe-chip:has-text("House rules")');
        await page.click('text=Choose lorebooks');
        await page.uncheck('label.dwe-check:has-text("House rules") input');
        await page.click('form[data-action=links-save] >> text=Save');
        await page.waitForSelector('text=None linked here yet.');
        const after = await page.evaluate(() => gatherLore());
        assert.deepEqual(after.chatLore.map(e => e.comment), ['The Eld', 'Weather', 'Roxy']);

        // Deleting a book asks first, and whatever linked to it just stops using it
        await page.click('.dwe-crumb:has-text("Worlds")');
        await page.click('.dwe-tab:has-text("Lorebooks")');
        await page.click('.dwe-item-open:has-text("Eld Lore")');
        await page.click('text=Delete lorebook');
        await page.waitForSelector('text=and its 2 entries?');
        await page.click('text=Keep');
        await page.click('text=Delete lorebook');
        await page.click('.dwe-btn-danger');
        await page.waitForSelector('.dwe-item-name:has-text("House rules")');
        assert.equal(await page.locator('.dwe-list .dwe-item').count(), 2);
        assert.equal((await bookFiles(page)).length, 2, 'its file is gone');
        const gone = await page.evaluate(() => gatherLore());
        assert.deepEqual(gone.chatLore.map(e => e.comment), ['Roxy']);
        await page.click('.dwe-tab:has-text("Worlds")');
        await page.click('.dwe-item-open:has-text("The Eld")');
        await page.waitForSelector('text=1 linked book is no longer in the library.');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});

test('lorebooks: fit a phone, and an old SillyTavern is told plainly', { skip }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: SCALE });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(`http://127.0.0.1:${server.address().port}/?old`);
        await page.waitForSelector('#dwe-menu-open');
        await page.click('#dwe-menu-open');
        await page.click('.dwe-tab:has-text("Lorebooks")');
        await page.waitForSelector('text=This SillyTavern is too old to take lorebooks');
        await page.click('text=Import from SillyTavern');
        await page.click('text=Copy the ticked lorebooks');
        await page.waitForSelector('text=See the lorebooks');
        await page.click('text=See the lorebooks');
        await page.click('.dwe-item-open:has-text("Eld Lore")');
        await page.click('.dwe-item-open:has-text("Weather")');
        await page.waitForSelector('form[data-action=entry-save]');
        const fits = () => page.evaluate(() => { const r = document.getElementById('dwe-root'); return r.scrollWidth <= r.clientWidth; });
        await shot(page, 'lore-entry-phone');
        if (process.env.DWE_DEBUG) console.log(await page.evaluate(() => [...document.querySelectorAll('#dwe-root *')].filter(el => el.getBoundingClientRect().right > 391).map(el => el.tagName + '.' + el.className + ' ' + Math.round(el.getBoundingClientRect().right)).slice(0, 12)));
        assert.equal(await fits(), true, 'the entry page is no wider than the phone');
        await page.click('.dwe-crumb:has-text("Eld Lore")');
        await page.waitForSelector('form[data-action=book-save]');
        assert.equal(await fits(), true, 'nor is the book page');
        await shot(page, 'lore-book-phone');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});
