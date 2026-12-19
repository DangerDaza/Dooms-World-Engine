/**
 * Lorebooks in a real browser, over a small stand-in for SillyTavern's
 * page: the user-files API kept in memory, getContext with SillyTavern's
 * own lorebook functions, two lorebooks of SillyTavern's own (the only
 * lorebooks there are: the tab lists, changes, renames and removes them
 * where they are), and the moment SillyTavern gathers lorebook entries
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
  // SillyTavern's own lorebooks, as its files hold them. They are the only lorebooks there are.
  window.worldInfo = {
    'Eld Lore': { entries: {
      0: { uid: 0, key: ['Eld'], keysecondary: [], comment: 'The Eld', content: 'The Eld is an old kingdom.', constant: false, order: 100, position: 0, probability: 60, useProbability: true, displayIndex: 0, characterFilter: { isExclude: false, names: [], tags: [] }, extensions: { someone: 'else' } },
      1: { uid: 1, key: [], comment: 'Weather', content: 'It always rains in the Eld.', constant: true, order: 10, position: 4, depth: 2, displayIndex: 1 },
    }, originalData: { kept: 'by SillyTavern' } },
    'Roxy Book': { entries: { 0: { uid: 0, key: ['Roxy'], comment: 'Roxy', content: 'Roxy runs the bar.', displayIndex: 0 } } },
  };
  window.worldInfoOn = [];     // the books switched on in SillyTavern's own list
  window.stLog = [];           // what was asked of SillyTavern about its lorebooks, in order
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
    // What SillyTavern's context offers for lorebooks: list, read, save. Not remove (that is in its world-info.js).
    getWorldInfoNames: () => Object.keys(worldInfo),
    async loadWorldInfo(name) { return worldInfo[name] ? structuredClone(worldInfo[name]) : { entries: {} }; },    // a name it has no book for reads as an empty book
    async saveWorldInfo(name, data) { worldInfo[name] = structuredClone(data); stLog.push('save ' + name); await stctx.eventSource.emit('worldinfo_updated', name, data); },
    async updateWorldInfoList() { stLog.push('list'); },
    reloadWorldInfoEditor(name) { stLog.push('editor ' + name); },
    eventTypes: Object.assign({ CHAT_CHANGED: 'chat_id_changed', GENERATION_STARTED: 'generation_started', WORLDINFO_UPDATED: 'worldinfo_updated' }, old ? {} : { WORLDINFO_ENTRIES_LOADED: 'worldinfo_entries_loaded' }),
    eventSource: {
      on(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
      removeListener(t, fn) { listeners[t] = (listeners[t] || []).filter(f => f !== fn); },
      async emit(t, ...a) { for (const fn of listeners[t] || []) await fn(...a); },
    },
  };
  window.SillyTavern = { getContext: () => stctx };
  // What SillyTavern does before it scans for a reply: gathers its own entries (the books switched on in its list), then lets extensions add theirs.
  window.gatherLore = async () => {
    const globalLore = [];
    for (const name of worldInfoOn) for (const e of Object.values((worldInfo[name] || {}).entries || {})) globalLore.push({ ...structuredClone(e), world: name });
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
    if (u === '/api/worldinfo/list') return new Response(JSON.stringify(Object.keys(worldInfo).map(name => ({ file_id: name, name, extensions: worldInfo[name].extensions || {} }))));
    if (u.startsWith('/api/worldinfo/')) { stLog.push('route ' + u); return new Response('', { status: 500 }); }    // everything else goes through SillyTavern's own functions, never round them
    return realFetch(url, opt);
  };
  if (window.seedBefore) window.seedBefore();    // what a test wants in place before the extension starts (a library from before the update)
</script>
<script type="module" src="/ext/index.js"></script>
</body></html>`;

/** SillyTavern's scripts/world-info.js, as far as it is used: its own way of removing a book, and its list of the books switched on. */
const WORLD_INFO_JS = `export const selected_world_info = window.worldInfoOn;
export const world_info = { charLore: [] };
export async function deleteWorldInfo(name) { if (!(name in window.worldInfo)) return false; delete window.worldInfo[name]; const i = window.worldInfoOn.indexOf(name); if (i >= 0) window.worldInfoOn.splice(i, 1); window.stLog.push('delete ' + name); return true; }`;

function serve() {
    return new Promise((resolve) => {
        const server = http.createServer(async (req, res) => {
            const url = req.url.split('?')[0];
            if (url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE); return; }
            if (url === '/script.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end('export function setUserName(n) { window.stctx.name1 = n; }'); return; }
            if (url === '/scripts/world-info.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(WORLD_INFO_JS); return; }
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
/** SillyTavern's own record of a book, or null. */
const stBook = (page, name) => page.evaluate((n) => (worldInfo[n] ? structuredClone(worldInfo[n]) : null), name);
const stNames = (page) => page.evaluate(() => Object.keys(worldInfo).sort());
const worldFile = (page) => page.evaluate(() => JSON.parse(Object.entries(files).find(([k]) => k.startsWith('dwe-world-'))[1]));
const shot = (page, name) => page.screenshot({ path: path.join(ROOT, 'test', `out-${name}.png`), fullPage: false });
const TAB = '.dwe-tabs:not(.dwe-subtabs) .dwe-tab:has-text("Lorebooks")';
const ROWS = '.dwe-lore-left .dwe-lore-row';                                           // the books' rows, without the folders over them
const book = (name) => `.dwe-lore-left .dwe-lore-row-open:has-text("${name}") >> nth=0`;    // a book in the left panel: its first row, since a book attached in two places is in two folders
const folder = (name) => `.dwe-lore-left .dwe-lore-folder-btn:has-text("${name}")`;
const entry = (name) => `.dwe-lore-mid .dwe-lore-row-open:has-text("${name}")`;      // an entry, in the middle panel
const SAVED = '[data-lore-part=save] .dwe-saved';
const focused = (page) => page.evaluate(() => { const a = document.activeElement; return a ? (a.name || a.dataset.loreInput || a.tagName) : ''; });
/** The folders the list shows, top to bottom, each with how many books it counts. */
const folders = (page) => page.evaluate(() => [...document.querySelectorAll('.dwe-lore-left .dwe-lore-folder-btn')].map(b => `${b.querySelector('.dwe-lore-folder-name').textContent} ${b.querySelector('.dwe-lore-row-count').textContent}`));

/** Waits for something on the page, and when it never comes says what the tab's notes and middle panel did say. */
async function seen(page, selector) {
    try { await page.waitForSelector(selector, { timeout: 8000 }); } catch {
        const said = await page.evaluate(() => [...document.querySelectorAll('.dwe-lore-notes, .dwe-error, .dwe-lore-mid .dwe-lore-top')].map(el => el.textContent.replace(/\s+/g, ' ').trim()).join(' | ').slice(0, 900));
        throw new Error(`never saw ${selector}. The page said: ${said}`);
    }
}

async function start(browser, server, { width = 1280, height = 900, query = '', before = null, first = null } = {}) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: SCALE });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    if (first) await page.addInitScript(({ fn, arg }) => { window.seedBefore = () => new Function('arg', `return (${fn})(arg)`)(arg); }, { fn: String(first.fn), arg: first.arg });    // run by the page before the extension is loaded
    await page.goto(`http://127.0.0.1:${server.address().port}/${query}`);
    await page.waitForSelector('#dwe-menu-open');
    if (before) await before(page);
    await page.click('#dwe-menu-open');
    return { page, errors };
}

test('lorebooks: SillyTavern\'s own books are listed with no import, what is typed changes SillyTavern\'s book, and a chapter\'s reply gets the books attached to it', { skip }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const { page, errors } = await start(browser, server);
        const eldBefore = await stBook(page, 'Eld Lore');

        // The third library, beside Worlds and Characters: SillyTavern's books are simply there, nothing to import
        await page.click(TAB);
        await page.waitForSelector(book('Roxy Book'));
        assert.equal(await page.isVisible('text=too old'), false);
        assert.equal(await page.locator('.dwe-lore-left .dwe-btn:has-text("Import")').count(), 0, 'there is no import: these are the books');
        assert.equal(await page.isVisible('text=Pick a lorebook to see its entries.'), true);
        assert.equal(await page.isVisible('.dwe-lore-right'), false, 'the entry panel takes no room until an entry is picked');
        assert.deepEqual(await folders(page), ['Not attached 2'], 'nothing is attached yet, so that folder is all there is, and it is open');
        assert.match(await page.textContent('[data-lore-part=foot]'), /2 lorebooks\s*0 attached\s*2 not attached/);
        assert.deepEqual(await page.evaluate(() => Object.keys(files).filter(f => f.startsWith('dwe-lorebook'))), [], 'no copy of a book is kept');

        // A new book is made in SillyTavern itself; a name a file can't have, or one that is taken, is refused in words
        await page.click('[data-action=add-open]');
        await page.fill('form[data-action=book-add] input[name=name]', 'House: rules');
        await page.keyboard.press('Enter');
        await seen(page, '.dwe-error:has-text("because SillyTavern keeps each book as a file of that name")');
        await page.fill('form[data-action=book-add] input[name=name]', 'eld lore');
        await page.keyboard.press('Enter');
        await page.waitForSelector('.dwe-error:has-text("SillyTavern already has a lorebook called \\"Eld Lore\\"")');
        await page.fill('form[data-action=book-add] input[name=name]', 'House rules');
        await page.keyboard.press('Enter');
        await page.waitForSelector('.dwe-lore-mid .dwe-lore-name:has-text("House rules")');
        assert.deepEqual(await stNames(page), ['Eld Lore', 'House rules', 'Roxy Book']);
        assert.match(await page.textContent('.dwe-lore-mid'), /No entries yet/);
        assert.match(await page.textContent('.dwe-lore-says'), /SillyTavern's own lorebook: what you change here is changed there\./);
        assert.match(await page.textContent(book('House rules')), /Not attached/);

        // A new entry is there at once, and what is typed is saved to SillyTavern's book without a Save button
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
        let rules = await stBook(page, 'House rules');
        assert.deepEqual(Object.keys(rules.entries), ['0']);
        assert.deepEqual([rules.entries[0].uid, rules.entries[0].comment, rules.entries[0].content, rules.entries[0].constant], [0, 'No gods', 'There are no gods in this setting.\nOnly debts.', true]);
        assert.match(await page.textContent(book('House rules')), /House rules\s*1/, 'the count on the book\'s row keeps up');
        assert.ok((await page.evaluate(() => stLog)).includes('editor House rules'), 'SillyTavern\'s own editor is drawn again from what was saved, so it never writes an older copy back');

        // Keywords, then off and on again with the switch on its row
        await page.fill('textarea[name=keys]', 'god, gods, /pray(er|ing)?/i');
        await page.waitForSelector(SAVED);
        assert.deepEqual((await stBook(page, 'House rules')).entries[0].key, ['god', 'gods', '/pray(er|ing)?/i']);
        await page.click('.dwe-lore-mid .dwe-switch');
        await page.waitForSelector('.dwe-lore-mid .dwe-switch[aria-checked=false]');
        await page.waitForSelector('text=Switched off: the AI is not told this entry');
        await page.waitForFunction(() => worldInfo['House rules'].entries[0].disable === true);
        assert.equal(await page.inputValue('textarea[name=keys]'), 'god, gods, /pray(er|ing)?/i', 'nothing typed is lost to the switch');
        await page.click('.dwe-lore-right .dwe-switch');
        await page.waitForSelector('.dwe-lore-mid .dwe-switch[aria-checked=true]');
        await page.waitForFunction(() => worldInfo['House rules'].entries[0].disable === false);

        // Escape in the entry form never closes the app and loses the page
        await page.focus('textarea[name=content]');
        await page.keyboard.press('Escape');
        assert.equal(await page.isVisible('form[data-action=entry-save]'), true);

        // Leaving straight after typing still saves it
        await page.fill('input[name=alsoKeys]', 'temple');
        await page.click('.dwe-lore-x');
        await page.waitForFunction(() => !document.querySelector('form[data-action=entry-save]'));
        await page.waitForFunction(() => worldInfo['House rules'].entries[0].keysecondary.includes('temple'));
        await page.click(entry('No gods'));
        await page.fill('input[name=alsoKeys]', '');
        await page.waitForSelector(SAVED);

        // A book SillyTavern already had: its entries are read when it is opened, and a change touches only what was changed
        assert.equal(await page.isVisible('.dwe-lore-back'), false, 'with every panel in view there is nothing to go back to');
        assert.doesNotMatch(await page.textContent(book('Eld Lore')), /Eld Lore\s*2/, 'a book that has not been opened is not counted yet');
        await page.click(book('Eld Lore'));
        await page.waitForSelector(entry('Weather'));
        assert.match(await page.textContent(book('Eld Lore')), /Eld Lore\s*2/);
        assert.equal(await page.getAttribute(book('Eld Lore'), 'aria-current'), 'true');
        await page.click(entry('The Eld'));
        await page.waitForSelector('details.dwe-more');
        assert.match(await page.textContent('details.dwe-more'), /Other settings, set in SillyTavern \(1\).*Chance of coming up \(%\): 60/s);
        await page.fill('textarea[name=content]', 'The Eld is an old kingdom, and a wet one.');
        await page.waitForSelector(SAVED);
        const eldAfter = await stBook(page, 'Eld Lore');
        assert.deepEqual(eldAfter.entries[0], { ...eldBefore.entries[0], content: 'The Eld is an old kingdom, and a wet one.' }, 'everything else SillyTavern keeps on the entry is as it was');
        assert.deepEqual([eldAfter.entries[1], eldAfter.originalData], [eldBefore.entries[1], eldBefore.originalData], 'and so is the rest of the book');
        await shot(page, 'lore-list');

        // A player character with a book of her own
        await page.click('.dwe-tab:has-text("Characters")');
        await page.click('text=+ New player character');
        await page.fill('.dwe-input', 'Roxy');
        await page.keyboard.press('Enter');
        await page.waitForSelector('form.dwe-sheet');
        await page.click('.dwe-subtabs .dwe-tab:has-text("Lorebooks")');
        await page.waitForSelector('form[data-action=char-books-save]');
        assert.match(await page.textContent('form[data-action=char-books-save]'), /They go with Roxy into every chapter they are in, whatever the world or campaign, unless a campaign's version of them has books of its own\./);
        await page.check('label.dwe-check:has-text("Roxy Book") input');
        await page.click('form[data-action=char-books-save] >> text=Save');
        await page.waitForSelector('.dwe-saved');
        assert.deepEqual(await page.evaluate(() => JSON.parse(files['dwe-characters.json']).characters[0].lorebooks), ['Roxy Book'], 'a link is the book\'s name in SillyTavern');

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
        await page.click('button[value=only]');    // a new story's form can start it as well: this makes it and stays on the campaign
        await page.click('.dwe-item-open:has-text("Roxy")');
        await page.waitForSelector('text=No chapters yet');
        await page.click('text=Choose lorebooks');
        assert.match(await page.textContent('label.dwe-check:has-text("Eld Lore")'), /already shared by the world/);
        await page.check('label.dwe-check:has-text("House rules") input');
        await page.click('form[data-action=links-save] >> text=Save');
        await page.waitForSelector('.dwe-links-rows .dwe-lore-row:has-text("House rules") .dwe-lore-tag-own:has-text("This story")');
        let world = await worldFile(page);
        assert.deepEqual(world.lorebooks, ['Eld Lore']);
        assert.deepEqual(world.campaigns[0].stories[0].lorebooks, ['House rules']);

        // Back in the Lorebooks tab the books are sorted into folders by where they are attached, and the choice above the list goes by it
        await page.click('.dwe-crumb:has-text("Worlds")');
        await page.click(TAB);
        await page.waitForSelector(`${book('Eld Lore')} >> .dwe-lore-tag-world:has-text("The Eld")`);
        assert.deepEqual(await folders(page), ['The Eld 2', 'Bloodwine 1', 'Roxy 1', 'Characters 1'], 'a world, its campaign and that campaign\'s story, then the characters; a folder counts what is in it and under it, and "Not attached" is gone with nothing in it');
        assert.equal(await page.locator(ROWS).count(), 3);
        assert.match(await page.textContent(book('House rules')), /Story\s*Roxy/);
        assert.match(await page.textContent(book('Roxy Book')), /Character\s*Roxy/);
        assert.match(await page.textContent('[data-lore-part=foot]'), /3 lorebooks\s*3 attached\s*0 not attached/);
        await page.click('.dwe-lore-pill:has-text("Not attached")');
        await page.waitForSelector('text=No lorebook matches.');
        await page.click('.dwe-lore-pill:has-text("All")');
        await page.click('[data-lore-input=find]');
        await page.keyboard.type('rox');
        assert.equal(await page.locator(ROWS).count(), 1);
        assert.deepEqual(await folders(page), ['Characters 1'], 'the story called Roxy holds no book of that name');
        assert.equal(await focused(page), 'find', 'the find box keeps the keyboard');
        await page.fill('[data-lore-input=find]', '');
        assert.equal(await page.locator(ROWS).count(), 3);

        // A folder folds, with everything inside it
        await page.click(folder('The Eld'));
        assert.deepEqual(await folders(page), ['The Eld 2', 'Characters 1']);
        assert.equal(await page.locator(ROWS).count(), 1);
        assert.equal(await page.getAttribute(folder('The Eld'), 'aria-expanded'), 'false');
        await page.click(folder('The Eld'));
        assert.equal(await page.locator(ROWS).count(), 3);
        await shot(page, 'lore-folders');

        // A book is attached from its own page too: Roxy's book also goes to the campaign, and is then in both folders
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
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-row-open:has-text("Roxy Book")').count(), 2, 'under the campaign and under Characters');
        assert.deepEqual(await folders(page), ['The Eld 3', 'Bloodwine 2', 'Roxy 1', 'Characters 1']);
        assert.match(await page.textContent('[data-lore-part=foot]'), /3 lorebooks/, 'it is still one book');
        world = await worldFile(page);
        assert.deepEqual(world.campaigns[0].lorebooks, ['Roxy Book']);
        assert.deepEqual(world.lorebooks, ['Eld Lore'], 'the rest of the world is as it was');

        // A tag on the open book goes to what it names
        await page.click('.dwe-lore-where .dwe-lore-tag-campaign');
        await page.waitForSelector('.dwe-links-rows .dwe-lore-row:has-text("Roxy Book") .dwe-lore-tag-own:has-text("This campaign")');

        // A chat that is not a chapter gets nothing from us
        const before = await page.evaluate(() => gatherLore());
        assert.deepEqual(before.chatLore, []);

        // Start a chapter; the next reply's lore holds the world's, the campaign's, the story's and the player's books, each once,
        // under the book's own name and exactly as SillyTavern's file has each entry
        await page.click('.dwe-item-open:has-text("Roxy")');
        await page.click('text=+ Start chapter');
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'Last orders');
        await page.click('text=Start chapter');
        await page.waitForSelector('.dwe-chapter');    // the chapter opens in the chapter view (src/chapterView.js)
        const lists = await page.evaluate(() => gatherLore());
        assert.deepEqual(lists.chatLore.map(e => [e.world, e.comment, e.constant]), [
            ['Eld Lore', 'The Eld', false],
            ['Eld Lore', 'Weather', true],
            ['Roxy Book', 'Roxy', undefined],
            ['House rules', 'No gods', true],
        ]);
        const [eld, weather, , gods] = lists.chatLore;
        assert.deepEqual(eld, { ...eldAfter.entries[0], world: 'Eld Lore' }, 'an entry goes as its file holds it, with everything SillyTavern keeps on it');
        assert.deepEqual([weather.position, weather.depth, weather.order], [4, 2, 10]);
        assert.deepEqual(gods.key, ['god', 'gods', '/pray(er|ing)?/i']);
        assert.deepEqual([lists.globalLore, lists.characterLore, lists.personaLore], [[], [], []], 'SillyTavern\'s own lists are not touched');
        assert.deepEqual(await page.evaluate(() => worldInfoOn), [], 'and nothing was switched on in SillyTavern\'s own list');

        // With Eld Lore also switched on in SillyTavern itself, it is left to SillyTavern so nothing is told twice
        await page.evaluate(() => { worldInfoOn.push('Eld Lore'); });
        const doubled = await page.evaluate(() => gatherLore());
        assert.deepEqual(doubled.globalLore.map(e => e.comment), ['The Eld', 'Weather']);
        assert.deepEqual(doubled.chatLore.map(e => e.comment), ['Roxy', 'No gods']);
        await page.evaluate(() => { worldInfoOn.length = 0; });

        // A change made in SillyTavern's own editor is what the very next reply gets: there is no copy to fall behind
        await page.evaluate(() => { worldInfo['Roxy Book'].entries[0].content = 'Roxy sold the bar.'; });
        assert.equal((await page.evaluate(() => gatherLore())).chatLore.find(e => e.comment === 'Roxy').content, 'Roxy sold the bar.');

        // Take a book off in the app and the very next reply follows
        await page.click('.dwe-ch-back');    // from the chapter back to its story
        await page.waitForSelector('.dwe-links-rows .dwe-lore-row:has-text("House rules")');
        await page.click('text=Choose lorebooks');
        await page.uncheck('label.dwe-check:has-text("House rules") input');
        await page.click('form[data-action=links-save] >> text=Save');
        await page.waitForSelector('text=None of its own yet.');
        const after = await page.evaluate(() => gatherLore());
        assert.deepEqual(after.chatLore.map(e => e.comment), ['The Eld', 'Weather', 'Roxy']);

        // Renaming a book here renames SillyTavern's book, and everything that links it follows
        await page.click('.dwe-crumb:has-text("Worlds")');
        await page.click(TAB);
        await page.click(book('Eld Lore'));
        await page.waitForSelector(entry('Weather'));
        await page.click('[data-action=book-edit-open]');
        await page.fill('form[data-action=book-save] input[name=name]', 'eld lore');
        await page.click('form[data-action=book-save] >> text=Save');
        await page.waitForSelector('.dwe-error:has-text("differ only in their capitals")');
        assert.deepEqual(await stNames(page), ['Eld Lore', 'House rules', 'Roxy Book'], 'refused: nothing was renamed');
        await page.fill('form[data-action=book-save] input[name=name]', 'The Eld, in full');
        await page.fill('form[data-action=book-save] textarea[name=about]', 'What everyone in the Eld knows.');
        await page.click('form[data-action=book-save] >> text=Save');
        await page.waitForSelector('.dwe-lore-mid .dwe-lore-name:has-text("The Eld, in full")');
        assert.deepEqual(await stNames(page), ['House rules', 'Roxy Book', 'The Eld, in full']);
        const renamed = await stBook(page, 'The Eld, in full');
        assert.deepEqual(renamed.entries, eldAfter.entries, 'the same book under its new name');
        assert.equal(renamed.extensions.dwe.about, 'What everyone in the Eld knows.', 'a note about a book is kept inside the book');
        assert.equal(await page.textContent('.dwe-lore-about'), 'What everyone in the Eld knows.');
        assert.deepEqual((await worldFile(page)).lorebooks, ['The Eld, in full'], 'the world links it by its new name');
        assert.ok((await page.evaluate(() => stLog)).includes('delete Eld Lore'), 'the old file was removed SillyTavern\'s own way');
        assert.deepEqual((await page.evaluate(() => gatherLore())).chatLore.map(e => e.world), ['The Eld, in full', 'The Eld, in full', 'Roxy Book']);

        // Renamed in SillyTavern's own editor instead, a book's links lead nowhere until they are pointed at its new name
        await page.evaluate(() => { worldInfo['Roxy Tales'] = worldInfo['Roxy Book']; delete worldInfo['Roxy Book']; });
        await page.click('.dwe-tab:has-text("Worlds")');
        await page.click(TAB);
        await page.waitForSelector('.dwe-lore-left .dwe-lore-row-missing:has-text("Roxy Book")');
        assert.match(await page.textContent('.dwe-lore-left .dwe-lore-row-missing >> nth=0'), /Roxy Book\s*Not found/);
        assert.match(await page.textContent('[data-lore-part=foot]'), /3 lorebooks\s*1 attached\s*2 not attached\s*1 linked book not found/);
        assert.deepEqual((await page.evaluate(() => gatherLore())).chatLore.map(e => e.world), ['The Eld, in full', 'The Eld, in full'], 'meanwhile the chapter plays without it');
        await page.click('.dwe-lore-left .dwe-lore-row-missing .dwe-lore-row-open >> nth=0');
        await page.waitForSelector('text=SillyTavern has no lorebook of this name any more');
        assert.equal(await page.locator('.dwe-lore-where .dwe-lore-tag').count(), 2, 'it says what still names it: the campaign and the character');
        await shot(page, 'lore-not-found');
        await page.click('form[data-action=links-repoint] button[type=submit]');
        await page.waitForSelector('.dwe-error:has-text("Choose the lorebook these links should point at.")');
        await page.selectOption('form[data-action=links-repoint] select[name=to]', 'Roxy Tales');
        await page.click('form[data-action=links-repoint] button[type=submit]');
        await page.waitForSelector('.dwe-lore-said:has-text("Pointed 2 links at \\"Roxy Tales\\".")');
        await page.waitForSelector('.dwe-lore-mid .dwe-lore-name:has-text("Roxy Tales")');
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-row-missing').count(), 0);
        assert.deepEqual((await worldFile(page)).campaigns[0].lorebooks, ['Roxy Tales']);
        assert.deepEqual(await page.evaluate(() => JSON.parse(files['dwe-characters.json']).characters[0].lorebooks), ['Roxy Tales']);
        assert.deepEqual((await page.evaluate(() => gatherLore())).chatLore.map(e => e.world), ['The Eld, in full', 'The Eld, in full', 'Roxy Tales']);

        // Deleting a book asks first and says it is gone from SillyTavern too; it is taken off whatever it was attached to
        await page.click(book('The Eld, in full'));
        await page.waitForSelector(entry('Weather'));
        await page.click('.dwe-lore-mid [data-action=delete-ask]');
        await page.waitForSelector('text=and its 2 entries? This is SillyTavern\'s own book, so it is gone from SillyTavern too.');
        await page.click('text=Keep');
        assert.equal((await stNames(page)).includes('The Eld, in full'), true, 'asking deletes nothing');
        await page.click('.dwe-lore-mid [data-action=delete-ask]');
        await page.click('.dwe-btn-danger');
        await page.waitForFunction(() => !('The Eld, in full' in worldInfo));
        await page.waitForSelector('text=Pick a lorebook to see its entries.');
        assert.deepEqual(await stNames(page), ['House rules', 'Roxy Tales']);
        const gone = await page.evaluate(() => gatherLore());
        assert.deepEqual(gone.chatLore.map(e => e.comment), ['Roxy']);
        assert.deepEqual((await worldFile(page)).lorebooks, [], 'and the world no longer names it');
        await page.click('.dwe-tab:has-text("Worlds")');
        await page.click('.dwe-item-open:has-text("The Eld")');
        await page.waitForSelector('text=Shared by every campaign in this world. None attached yet.');
        assert.deepEqual((await page.evaluate(() => stLog)).filter(l => l.startsWith('route ')), [], 'everything went through SillyTavern\'s own functions, never round them');
        assert.deepEqual(await page.evaluate(() => Object.keys(files).filter(f => f.startsWith('dwe-lorebook'))), [], 'and no copy of a book was ever kept');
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
        await page.waitForSelector('text=This SillyTavern is too old to be handed a chapter\'s lorebooks');
        assert.equal(await page.locator('.dwe-lore :text("Import")').count(), 0, 'there is nothing to import: the books are SillyTavern\'s own');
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
                worldInfo.Long = { entries: Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i, { uid: i, comment: `Entry ${n(i + 1)}`, key: [`key${i + 1}`], keysecondary: [], content: 'x'.repeat(4 * (i + 1)), order: 200 - i, position: 0, displayIndex: i }])) };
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
        await page.waitForFunction(() => worldInfo.Long.entries[79].disable === true);
        assert.deepEqual(await page.evaluate(() => [Object.keys(worldInfo.Long.entries).length, Object.values(worldInfo.Long.entries).filter(e => e.disable).length]), [120, 1], 'SillyTavern\'s book has the one entry off and every other as it was');
        assert.match(await page.textContent(book('Long')), /Long\s*120/);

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

/** A small library put straight into the stand-in: five empty books in SillyTavern, a world with a campaign, and a character. */
const PICK = { world: 'w_pickworld1', campaign: 'c_pickcamp01', mara: 'char_pickmara01' };
const pickLibrary = (page) => page.evaluate((ids) => {
    for (const name of Object.keys(worldInfo)) delete worldInfo[name];
    for (const name of ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm']) worldInfo[name] = { entries: {} };
    files[`dwe-world-${ids.world}.json`] = JSON.stringify({ v: 1, id: ids.world, name: 'The Eld', about: '', lorebooks: [], createdAt: 1, updatedAt: 1, openings: [], campaigns: [{ id: ids.campaign, name: 'Bloodwine', about: '', lorebooks: [], createdAt: 1, stories: [] }] });
    files['dwe-characters.json'] = JSON.stringify({ v: 1, attributes: [], characters: [{ id: ids.mara, kind: 'player', name: 'Mara', lorebooks: [], createdAt: 1, updatedAt: 1 }] });
    settings.doomsWorldEngine = { v: 1, worlds: [{ id: ids.world, name: 'The Eld', updatedAt: 1, campaigns: 1, stories: 0, chapters: 0 }] };
}, PICK);
/** The ticked books, top to bottom, each once (a book attached in two places has a row in both folders). */
const ticked = async (page) => [...new Set(await page.locator('.dwe-lore-left .dwe-lore-pickrow[aria-checked=true] .dwe-lore-row-name').allTextContents())];
/** What the saved files link to: the books' names, as they are in SillyTavern. */
const attachedIn = (page) => page.evaluate((ids) => {
    const world = JSON.parse(files[`dwe-world-${ids.world}.json`]);
    return { world: world.lorebooks, campaign: world.campaigns[0].lorebooks, mara: JSON.parse(files['dwe-characters.json']).characters[0].lorebooks };
}, PICK);

test('lorebooks: Shift-click ticks a run of books, and Attach and Detach change them together', { skip }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const { page, errors } = await start(browser, server, { before: pickLibrary });
        await page.click(TAB);
        await page.waitForSelector(book('Elm'));
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-pickrow').count(), 0);
        assert.deepEqual(await folders(page), ['Not attached 5'], 'nothing is attached yet, so that folder is open');

        // Shift on a book ticks it in place of opening it, and every row becomes a tick box
        await page.click(book('Birch'), { modifiers: ['Shift'] });
        await page.waitForSelector('.dwe-lore-pickcount:has-text("1 lorebook selected")');
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-pickrow').count(), 5);
        assert.deepEqual(await ticked(page), ['Birch']);
        assert.equal(await page.locator('.dwe-lore-mid .dwe-lore-name').count(), 0, 'the book was not opened');
        assert.match(await page.textContent('.dwe-lore-mid'), /Tick the lorebooks you want/);

        // Shift again takes the run down to that book; the row clicked keeps the keyboard, and no words get marked
        await page.click(book('Dogwood'), { modifiers: ['Shift'] });
        await page.waitForSelector('.dwe-lore-pickcount:has-text("3 lorebooks selected")');
        assert.deepEqual(await ticked(page), ['Birch', 'Cedar', 'Dogwood']);
        assert.equal(await page.evaluate(() => document.activeElement.textContent.includes('Dogwood')), true, 'the row that was clicked still has the keyboard');
        assert.equal(await page.evaluate(() => String(window.getSelection())), '');
        await page.keyboard.press('Space');
        assert.deepEqual(await ticked(page), ['Birch', 'Cedar'], 'and Space unticks it from there');
        await page.click(book('Dogwood'));
        await page.click(book('Cedar'));
        assert.deepEqual(await ticked(page), ['Birch', 'Dogwood'], 'a plain click ticks or unticks one');
        await page.click(book('Cedar'));
        await shot(page, 'lore-select');

        // Attach: one list of places for all three
        await page.click('.dwe-lore-left [data-action=bulk-open][data-mode=attach]');
        await page.waitForSelector('form[data-action=bulk-save][data-mode=attach]');
        assert.match(await page.textContent('.dwe-lore-mid .dwe-lore-name'), /Attach 3 lorebooks/);
        assert.equal(await page.locator('form[data-action=bulk-save] input[name=place]:checked').count(), 0);
        await page.click('form[data-action=bulk-save] button[type=submit]');
        await page.waitForSelector('text=Tick at least one place to attach the lorebooks to.');
        await page.click('.dwe-lore-left [data-action=bulk-open][data-mode=attach]');
        await page.check('.dwe-lore-place-world:has-text("The Eld") input');
        await page.check('.dwe-lore-place-character:has-text("Mara") input');
        await shot(page, 'lore-select-attach');
        await page.click('form[data-action=bulk-save] button[type=submit]');
        await page.waitForSelector('.dwe-lore-said:has-text("Attached 3 lorebooks to 2 places.")');
        assert.deepEqual(await attachedIn(page), { world: ['Birch', 'Cedar', 'Dogwood'], campaign: [], mara: ['Birch', 'Cedar', 'Dogwood'] });
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-pickrow').count(), 0, 'done: the list is a list of books again');
        assert.match(await page.textContent(book('Cedar')), /World\s*The Eld.*Character\s*Mara/s);
        assert.match(await page.textContent('[data-lore-part=foot]'), /3 attached\s*2 not attached/);
        // The three are in the world's folder and in Characters; the other two wait in "Not attached", which is shut now that something is attached
        assert.deepEqual(await folders(page), ['The Eld 3', 'Characters 3', 'Not attached 2']);
        assert.equal(await page.locator(`${ROWS}:has-text("Cedar")`).count(), 2, 'a book attached in two places is in both folders');
        assert.equal(await page.locator(`${ROWS}:has-text("Alder")`).count(), 0);
        await page.click(folder('Not attached'));
        assert.match(await page.textContent(book('Alder')), /Not attached/);

        // With a book open, Shift runs from that book, down the list as it is shown. Detach lists only what has one of them.
        await page.click(book('Alder'));
        await page.waitForSelector('.dwe-lore-mid .dwe-lore-name:has-text("Alder")');
        assert.equal(await page.isVisible('.dwe-lore-said'), false, 'what was done is said once');
        await page.click(book('Cedar'), { modifiers: ['Shift'] });
        await page.waitForSelector('.dwe-lore-pickcount:has-text("3 lorebooks selected")');
        assert.deepEqual(await ticked(page), ['Cedar', 'Dogwood', 'Alder'], 'from Cedar in the world\'s folder down to Alder, each book once');
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-pickrow[aria-checked=true]').count(), 5, 'both rows of a book attached twice are ticked');
        await page.click('.dwe-lore-left [data-action=bulk-open][data-mode=detach]');
        await page.waitForSelector('form[data-action=bulk-save][data-mode=detach]');
        assert.equal(await page.locator('form[data-action=bulk-save] input[name=place]').count(), 2);
        assert.match(await page.textContent('.dwe-lore-place-world'), /The Eld\s*World: has 2 of the 3/);
        assert.equal(await page.locator('.dwe-lore-mid [data-action=entry-add]').count(), 0, 'the open book\'s entries give way to the list');
        await page.check('.dwe-lore-place-world input');
        await page.click('form[data-action=bulk-save] button[type=submit]');
        await page.waitForSelector('.dwe-lore-said:has-text("Detached 3 lorebooks from 1 place.")');
        assert.deepEqual(await attachedIn(page), { world: ['Birch'], campaign: [], mara: ['Birch', 'Cedar', 'Dogwood'] });
        assert.equal(await page.locator('.dwe-lore-mid [data-action=entry-add]').count(), 1, 'and are back afterwards');
        assert.deepEqual(await folders(page), ['The Eld 1', 'Characters 3', 'Not attached 2'], 'the folder that was opened by hand stays open');
        assert.match(await page.textContent(book('Cedar')), /Character\s*Mara/);
        assert.doesNotMatch(await page.textContent(book('Cedar')), /World/);

        // Ctrl ticks one; All ticks the lot; Cancel changes nothing; leaving the tab lets go of them
        await page.click(book('Elm'), { modifiers: ['Control'] });
        assert.deepEqual(await ticked(page), ['Elm']);
        await page.click('[data-action=lore-pick-all]');
        assert.equal((await ticked(page)).length, 5);
        await page.click('[data-action=lore-pick-cancel]');
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-pickrow').count(), 0);
        await page.click(book('Elm'), { modifiers: ['Shift'] });
        await page.click('.dwe-tab:has-text("Characters")');
        await page.click(TAB);
        await page.waitForSelector(book('Elm'));
        assert.equal(await page.locator('.dwe-lore-left .dwe-lore-pickrow').count(), 0);
        assert.deepEqual(await attachedIn(page), { world: ['Birch'], campaign: [], mara: ['Birch', 'Cedar', 'Dogwood'] });
        assert.deepEqual(await page.evaluate(() => [Object.keys(worldInfo).sort(), stLog.filter(x => !x.startsWith('list'))]), [['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm'], []], 'attaching and detaching wrote nothing to SillyTavern: only the links here changed');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});

test('lorebooks: on a phone Select ticks books with a tap, and the list of places is a screen of its own', { skip }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const { page, errors } = await start(browser, server, { width: 390, height: 800, before: pickLibrary });
        await page.click(TAB);
        await page.waitForSelector(book('Elm'));
        const fits = () => page.evaluate(() => { const r = document.getElementById('dwe-root'); return r.scrollWidth <= r.clientWidth && [...r.querySelectorAll('.dwe-lore *')].every(el => !el.offsetParent || el.getBoundingClientRect().right <= r.clientWidth + 1); });
        const showing = () => page.evaluate(() => ['left', 'mid', 'right'].filter(n => { const el = document.querySelector(`.dwe-lore-${n}`); return el && el.offsetParent !== null; }));

        await page.click('[data-action=lore-select]');
        await page.waitForSelector('text=Tick the lorebooks you want');
        assert.equal(await page.isDisabled('[data-action=bulk-open][data-mode=attach]'), true, 'nothing to attach until a book is ticked');
        await page.click(book('Birch'));
        await page.click(book('Elm'));
        await page.waitForSelector('.dwe-lore-pickcount:has-text("2 lorebooks selected")');
        assert.deepEqual(await ticked(page), ['Birch', 'Elm']);
        assert.deepEqual(await showing(), ['left']);
        assert.equal(await fits(), true, 'the list with its tick boxes and the bar under it are no wider than the phone');
        const bar = await page.locator('.dwe-lore-left [data-action=bulk-open][data-mode=attach]').boundingBox();
        assert.ok(bar.y + bar.height <= 800, 'Attach is on screen without scrolling');
        await shot(page, 'lore-select-phone');

        // The list of places is all the phone shows, with a way back that keeps what is ticked
        await page.click('[data-action=bulk-open][data-mode=attach]');
        await page.waitForSelector('form[data-action=bulk-save][data-mode=attach]');
        assert.deepEqual(await showing(), ['mid']);
        assert.equal(await fits(), true, 'nor is the list of places');
        await shot(page, 'lore-select-attach-phone');
        await page.click('.dwe-lore-mid .dwe-lore-back');
        await page.waitForSelector('.dwe-lore-pickcount:has-text("2 lorebooks selected")');
        assert.deepEqual([await showing(), await ticked(page)], [['left'], ['Birch', 'Elm']]);

        await page.click('[data-action=bulk-open][data-mode=attach]');
        await page.check('.dwe-lore-place-campaign:has-text("Bloodwine") input');
        await page.click('form[data-action=bulk-save] button[type=submit]');
        await page.waitForSelector('.dwe-lore-said:has-text("Attached 2 lorebooks to 1 place.")');
        assert.deepEqual(await showing(), ['left']);
        assert.deepEqual(await attachedIn(page), { world: [], campaign: ['Birch', 'Elm'], mara: [] });
        assert.match(await page.textContent(book('Elm')), /Campaign\s*Bloodwine/);
        assert.deepEqual(await folders(page), ['The Eld 2', 'Bloodwine 2', 'Not attached 3'], 'a campaign\'s folder is inside its world\'s');
        assert.equal(await fits(), true, 'the folders are no wider than the phone either');

        // Detach one of them again
        await page.click('[data-action=lore-select]');
        await page.click(book('Birch'));
        await page.click('[data-action=bulk-open][data-mode=detach]');
        await page.waitForSelector('form[data-action=bulk-save][data-mode=detach]');
        assert.match(await page.textContent('.dwe-lore-place-campaign'), /Bloodwine\s*Campaign, in The Eld: has it/);
        assert.equal(await fits(), true);
        await page.check('.dwe-lore-place-campaign input');
        await page.click('form[data-action=bulk-save] button[type=submit]');
        await page.waitForSelector('.dwe-lore-said:has-text("Detached 1 lorebook from 1 place.")');
        assert.deepEqual(await attachedIn(page), { world: [], campaign: ['Elm'], mara: [] });
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});

/** The library Dooms World Engine kept for itself before this: four books in files of their own, linked by id from a world, its campaign, its story and a character. */
const OLD = { world: 'w_oldworld01', campaign: 'c_oldcamp001', story: 's_oldstory01', roxy: 'char_oldroxy01', eld: 'lb_oldeld0001', bar: 'lb_oldbar0001', house: 'lb_oldhouse01', canon: 'lb_oldcanon01', gone: 'lb_oldgone001' };
const oldLibrary = (ids) => {
    const entry = (id, uid, fields) => ({ id, uid, title: '', keys: [], alsoKeys: [], alsoRule: 'any', content: '', always: false, enabled: true, order: 100, place: 'before', depth: 4, role: 'system', more: {}, ...fields });
    const book = (id, name, entries, extra = {}) => ({ v: 1, id, name, about: '', entries, imported: null, canonOf: '', createdAt: 1, updatedAt: 2, ...extra });
    const books = [
        // an unchanged copy of SillyTavern's "Eld Lore", as the old import made it
        book(ids.eld, 'Eld Lore', [entry('le_oldeld0001', 0, { title: 'The Eld', keys: ['Eld'], content: 'The Eld is an old kingdom.', more: { probability: 60 } }), entry('le_oldeld0002', 1, { title: 'Weather', content: 'It always rains in the Eld.', always: true, order: 10, place: 'depth', depth: 2 })], { imported: { from: 'st', name: 'Eld Lore', at: 1 } }),
        // a copy of "Roxy Book" that was changed here afterwards
        book(ids.bar, 'Roxy Book', [entry('le_oldbar0001', 0, { title: 'Roxy', keys: ['Roxy'], content: 'Roxy sold the bar last winter.' })], { imported: { from: 'st', name: 'Roxy Book', at: 1 } }),
        // a book made here, and a story's Canon book
        book(ids.house, 'House rules', [entry('le_oldhouse01', null, { title: 'No gods', content: 'There are no gods here.', always: true })], { about: 'Things true at this table.' }),
        book(ids.canon, 'Canon: The debt', [entry('le_oldcanon01', null, { title: 'History: One', content: 'What has happened so far in "One":\n- Roxy lost the bar.', always: true, order: 200 })], { canonOf: ids.story }),
    ];
    for (const b of books) files[`dwe-lorebook-${b.id}.json`] = JSON.stringify(b);
    files['dwe-lorebooks.json'] = JSON.stringify({ v: 1, books: books.map(b => ({ id: b.id, name: b.name, entries: b.entries.length, always: 0, off: 0, from: b.imported ? b.imported.name : '', canonOf: b.canonOf, updatedAt: 2 })) });
    files[`dwe-world-${ids.world}.json`] = JSON.stringify({ v: 1, id: ids.world, name: 'The Eld', about: '', lorebooks: [ids.eld], createdAt: 1, updatedAt: 1, campaigns: [{ id: ids.campaign, name: 'Bloodwine', about: '', lorebooks: [ids.bar, ids.gone], createdAt: 1, stories: [{ id: ids.story, name: 'The debt', about: '', lorebooks: [ids.canon], createdAt: 1, chapters: [] }] }] });
    files['dwe-characters.json'] = JSON.stringify({ v: 1, attributes: [], characters: [{ id: ids.roxy, kind: 'player', name: 'Roxy', lorebooks: [ids.house, ids.eld], createdAt: 1, updatedAt: 1 }] });
    settings.doomsWorldEngine = { v: 1, worlds: [{ id: ids.world, name: 'The Eld', updatedAt: 1, campaigns: 1, stories: 1, chapters: 0 }] };
};

test('lorebooks: books Dooms World Engine kept before are moved to SillyTavern once, by themselves, and the tab says what happened to each', { skip }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const { page, errors } = await start(browser, server, { first: { fn: oldLibrary, arg: OLD } });
        const before = await page.evaluate(() => ({ eld: structuredClone(worldInfo['Eld Lore']), roxy: structuredClone(worldInfo['Roxy Book']), old: Object.fromEntries(Object.entries(files).filter(([k]) => k.startsWith('dwe-lorebook'))) }));
        await page.click(TAB);
        await seen(page, '.dwe-lore-move:has-text("Your lorebooks are SillyTavern\'s own now.")');
        const report = (await page.innerText('.dwe-lore-move')).replace(/\s+/g, ' ');
        assert.match(report, /of the 4 books it kept/);
        assert.match(report, /1 link to books that were already gone was taken away\./);
        assert.match(report, /Everything that was attached is still attached\./);
        await page.click('.dwe-lore-move summary');
        const lines = (await page.locator('.dwe-lore-move .dwe-plain li').allTextContents()).map(t => t.replace(/\s+/g, ' ').trim());
        assert.equal(lines.length, 4, 'a line for each book');
        assert.match(lines.join(' | '), /Roxy Book \(from DWE\)/, 'the copy that was changed here is a new book beside SillyTavern\'s');
        assert.match(lines.join(' | '), /Canon - The debt/, 'the Canon book has a name SillyTavern can keep');
        await shot(page, 'lore-moved');

        // SillyTavern: its own two books are as they were; the three that were only here are real books now
        assert.deepEqual(await stNames(page), ['Canon - The debt', 'Eld Lore', 'House rules', 'Roxy Book', 'Roxy Book (from DWE)']);
        assert.deepEqual([await stBook(page, 'Eld Lore'), await stBook(page, 'Roxy Book')], [before.eld, before.roxy], 'no book SillyTavern had was written over');
        const changed = await stBook(page, 'Roxy Book (from DWE)');
        assert.deepEqual(Object.values(changed.entries).map(e => [e.uid, e.comment, e.content]), [[0, 'Roxy', 'Roxy sold the bar last winter.']]);
        const house = await stBook(page, 'House rules');
        assert.deepEqual([Object.values(house.entries).map(e => [e.comment, e.content, e.constant]), house.extensions.dwe.about], [[['No gods', 'There are no gods here.', true]], 'Things true at this table.']);
        assert.equal((await stBook(page, 'Canon - The debt')).extensions.dwe.canonOf, OLD.story, 'the Canon book is still its story\'s, by the mark inside it');

        // Every link is a name now, and the one to a book that was already gone went
        const world = await worldFile(page);
        assert.deepEqual([world.lorebooks, world.campaigns[0].lorebooks, world.campaigns[0].stories[0].lorebooks], [['Eld Lore'], ['Roxy Book (from DWE)'], ['Canon - The debt']]);
        assert.deepEqual(await page.evaluate(() => JSON.parse(files['dwe-characters.json']).characters[0].lorebooks), ['House rules', 'Eld Lore']);
        assert.deepEqual(await folders(page), ['The Eld 3', 'Bloodwine 2', 'The debt 1', 'Characters 2', 'Not attached 1']);

        // The old files are kept as they were, as a backup, until Settings is asked to remove them
        assert.deepEqual(await page.evaluate(() => Object.fromEntries(Object.entries(files).filter(([k]) => k.startsWith('dwe-lorebook')))), before.old);
        await page.click('[data-action=lore-move-seen]');
        await page.waitForFunction(() => !document.querySelector('.dwe-lore-move'));

        // Leaving the tab and coming back moves nothing a second time, and the report was read
        await page.click('.dwe-tab:has-text("Characters")');
        await page.click(TAB);
        await page.waitForSelector(book('House rules'));
        assert.equal(await page.locator('.dwe-lore-move').count(), 0);
        assert.deepEqual(await stNames(page), ['Canon - The debt', 'Eld Lore', 'House rules', 'Roxy Book', 'Roxy Book (from DWE)']);

        // Settings removes the old copies once asked twice, and nothing of SillyTavern's goes with them
        await page.click('.dwe-tab:has-text("Settings")');
        await page.click('.dwe-set-row[data-section="data"]');    // Settings is a list of sections: the old copies are in "Your data"
        await page.waitForSelector('[data-action=lore-old-remove]');
        assert.match(await page.textContent('.dwe-setting:has-text("Old lorebook copies")'), /The old copies \(4 books\) are still kept as a backup\. Nothing reads them any more\./);
        await page.click('[data-action=lore-old-remove]');
        assert.match(await page.textContent('.dwe-setting:has-text("Old lorebook copies") .dwe-confirm'), /Remove the old copies for good\? SillyTavern's lorebooks are not touched\./);
        await page.click('[data-action=lore-old-keep]');
        assert.equal(await page.evaluate(() => Object.keys(files).filter(k => k.startsWith('dwe-lorebook')).length), 5, '"Keep them" keeps them');
        await page.click('[data-action=lore-old-remove]');
        await page.click('[data-action=lore-old-remove-yes]');
        await page.waitForSelector('.dwe-setting-good:has-text("Removed. The old copies are gone.")');
        assert.deepEqual(await page.evaluate(() => Object.keys(files).filter(k => k.startsWith('dwe-lorebook'))), []);
        assert.deepEqual(await stNames(page), ['Canon - The debt', 'Eld Lore', 'House rules', 'Roxy Book', 'Roxy Book (from DWE)']);
        assert.deepEqual(await page.evaluate(() => stLog.filter(x => x.startsWith('delete') || x.startsWith('route'))), [], 'nothing was removed from SillyTavern');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});
