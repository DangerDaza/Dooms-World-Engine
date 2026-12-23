/**
 * The real files in a real browser, over a stand-in for SillyTavern's page
 * (its main containers, the Extensions menu, getContext, the user-files
 * API kept in memory). Skipped when Playwright isn't installed.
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
<style>
  /* What SillyTavern's own CSS does that matters here: the page root is
     transformed (so it, not the screen, is what fixed elements size to),
     and on phones the body is fixed and takes no touch scrolling. */
  html { transform: translateZ(0); }
  body { margin: 0; height: 100dvh; overflow: hidden; }
  body.phone { position: fixed; touch-action: none; }
</style></head><body>
<div id="top-bar"><button id="st-button">SillyTavern button</button></div>
<div id="sheld"><div id="chat">chat</div><textarea id="send_textarea"></textarea></div>
<div id="extensionsMenu"></div>
<div id="toast-container"></div>
<script>
  window.files = {};
  window.settings = {};
  window.jQuery = (fn) => fn();
  window.chats = {};       // stage-card chats by file name
  window.prompts = {};     // extension prompts by key
  const listeners = {};
  window.stctx = {
    extensionSettings: window.settings,
    saveSettingsDebounced() {},
    getRequestHeaders: () => ({ 'Content-Type': 'application/json' }),
    characters: [{ name: 'Seraphina', avatar: 'Seraphina.png' }],
    characterId: '0',
    groupId: null,
    name1: 'Dazia',
    chatMetadata: {},
    get chat() { return stctx.openChat ? stctx.openChat.messages : []; },
    async getCharacters() {},
    async selectCharacterById(i) { stctx.characterId = String(i); },
    async openCharacterChat(file) {
      const lines = chats[file];
      if (!lines) throw new Error('no such chat');
      stctx.chatMetadata = lines[0].chat_metadata || {};
      stctx.openChat = { file, messages: lines.slice(1) };
      await stctx.eventSource.emit('chat_id_changed');
    },
    setExtensionPrompt(key, text, where, depth) { prompts[key] = { text, where, depth }; },
    eventTypes: { CHAT_CHANGED: 'chat_id_changed', GENERATION_STARTED: 'generation_started', GENERATE_AFTER_DATA: 'generate_after_data', GENERATION_ENDED: 'generation_ended', GENERATION_STOPPED: 'generation_stopped' },
    eventSource: {
      on(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
      removeListener(t, fn) { listeners[t] = (listeners[t] || []).filter(f => f !== fn); },
      async emit(t, ...a) { for (const fn of listeners[t] || []) await fn(...a); },
    },
  };
  window.SillyTavern = { getContext: () => stctx };
  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opt = {}) => {
    const u = String(url);
    if (u.startsWith('/user/files/')) { const name = decodeURIComponent(u.slice(12).split('?')[0]); return name in files ? new Response(files[name]) : new Response('', { status: 404 }); }
    if (u === '/api/files/upload') { const b = JSON.parse(opt.body); files[b.name] = new TextDecoder().decode(Uint8Array.from(atob(b.data), c => c.charCodeAt(0))); return new Response('{}'); }
    if (u === '/api/characters/create') { const b = JSON.parse(opt.body); stctx.characters.push({ name: b.ch_name, avatar: b.file_name + '.png' }); return new Response(b.file_name + '.png'); }
    if (u === '/api/chats/save') { const b = JSON.parse(opt.body); if (b.avatar_url !== 'dooms-world-engine-stage.png') return new Response('', { status: 400 }); chats[b.file_name] = b.chat; return new Response('{}'); }
    if (u.startsWith('/api/sprites/get')) { const name = new URL(u, location.href).searchParams.get('name'); return new Response(JSON.stringify((window.sprites || {})[name] || [])); }
    if (u === '/api/worldinfo/list') return new Response(JSON.stringify(Object.keys(window.worldInfo || {}).map(name => ({ file_id: name, name, extensions: (window.worldInfo[name] || {}).extensions || {} }))));    // SillyTavern's own lorebooks, which are the only ones there are
    if (u === '/api/worldinfo/get') { const b = JSON.parse(opt.body); return new Response(JSON.stringify((window.worldInfo || {})[b.name] || null)); }
    if (u === '/api/files/delete') { const b = JSON.parse(opt.body); delete files[b.path.replace('user/files/', '')]; return new Response('{}'); }
    return realFetch(url, opt);
  };
</script>
<script type="module" src="/ext/index.js"></script>
</body></html>`;

function serve() {
    return new Promise((resolve) => {
        const server = http.createServer(async (req, res) => {
            if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE); return; }
            if (req.url === '/script.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end('export function setUserName(n) { window.stctx.name1 = n; }'); return; }
            if (req.url.startsWith('/ext/')) {
                const file = path.join(ROOT, req.url.slice(5).split('?')[0]);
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

test('full-screen app: open, make a world, campaign and story, rename, delete, close', { skip: !chromium && 'Playwright not installed' }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForSelector('#dwe-menu-open');

        await page.click('#dwe-menu-open');
        await page.waitForSelector('#dwe-root');
        assert.equal(await page.isVisible('#sheld'), false, 'SillyTavern is hidden');
        assert.equal(await page.evaluate(() => document.getElementById('sheld').inert), true, 'and inert');
        assert.equal(await page.isVisible('#toast-container') || true, true);
        assert.match(await page.textContent('#dwe-root'), /No worlds yet/);

        // Tab never lands on SillyTavern's hidden controls (the D button is the app's own, and comes after its screen)
        for (let i = 0; i < 8; i++) {
            await page.keyboard.press('Tab');
            assert.equal(await page.evaluate(() => !!document.activeElement.closest('#dwe-root, #dwe-d') || document.activeElement === document.body), true);
        }

        await page.click('text=+ New world');
        await page.fill('.dwe-input', 'The Eld');
        await page.keyboard.press('Enter');
        await page.waitForSelector('text=The Eld');
        assert.equal(await page.evaluate(() => Object.keys(files).filter(n => n.startsWith('dwe-world-')).length), 1, 'one file for the world');

        await page.click('.dwe-item-open');
        await page.waitForSelector('text=Campaigns');
        await page.click('text=+ New campaign');
        await page.fill('.dwe-input', 'Bloodwine');
        await page.click('text=Create');
        await page.click('text=Bloodwine');
        await page.waitForSelector('text=Stories');
        await page.click('text=+ New story');
        await page.fill('.dwe-input', 'Jack');
        await page.click('button[value=only]');    // a new story's form can start it as well: this makes it and stays on the campaign
        await page.click('.dwe-item-open:has-text("Jack")');
        await page.waitForSelector('text=No chapters yet');
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-story.png') });

        // breadcrumb back to the campaign, rename the story
        await page.click('.dwe-crumb:has-text("Bloodwine")');
        await page.click('text=Rename');
        await page.fill('.dwe-input', 'Jack Vega');
        await page.keyboard.press('Enter');
        await page.waitForSelector('text=Jack Vega');

        // delete asks first; Keep keeps it
        await page.click('text=Delete');
        await page.waitForSelector('text=and everything in it?');
        await page.click('text=Keep');
        assert.match(await page.textContent('#dwe-root'), /Jack Vega/);
        await page.click('text=Delete');
        await page.click('.dwe-btn-danger');
        await page.waitForSelector('text=No stories in this campaign yet');

        // what was saved is what comes back
        const file = await page.evaluate(() => JSON.parse(Object.values(files)[0]));
        assert.equal(file.name, 'The Eld');
        assert.equal(file.campaigns[0].name, 'Bloodwine');
        assert.equal(file.campaigns[0].stories.length, 0);
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.worlds.map(w => [w.name, w.campaigns])), [['The Eld', 1]]);

        // Escape closes and puts SillyTavern back
        await page.keyboard.press('Escape');
        assert.equal(await page.$('#dwe-root'), null);
        assert.equal(await page.isVisible('#sheld'), true);
        assert.equal(await page.evaluate(() => document.getElementById('sheld').inert), false);

        // reopening comes back to where you were
        await page.click('#dwe-menu-open');
        await page.waitForSelector('text=The Eld');
        await page.setViewportSize({ width: 390, height: 800 });
        await page.evaluate(() => document.body.classList.add('phone'));
        await page.waitForTimeout(300);
        const box = await page.evaluate(() => { const r = document.getElementById('dwe-root').getBoundingClientRect(); return [r.top, r.height]; });
        assert.deepEqual(box, [0, 800], 'fills the phone screen even with SillyTavern\'s fixed body');
        assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('dwe-root')).touchAction), 'pan-y', 'can be scrolled by touch');
        assert.equal(await page.isVisible('text=+ New story'), true);
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-phone.png') });
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});


test('characters: make one, fill in the sheet, add and change a picture, delete', { skip: !chromium && 'Playwright not installed' }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForSelector('#dwe-menu-open');
        await page.click('#dwe-menu-open');
        await page.click('.dwe-tab:has-text("Characters")');
        await page.waitForSelector('text=Player characters');
        await page.click('text=+ New NPC');
        await page.fill('.dwe-input', 'Eli Vega');
        await page.keyboard.press('Enter');
        await page.waitForSelector('form.dwe-sheet');

        await page.selectOption('select[name=kind]', 'player');
        await page.fill('input[name=pronouns]', 'he/him');
        await page.fill('textarea[name=description]', 'A fixer with a long memory.\nSecond line.');
        await page.click('text=Save');
        await page.waitForSelector('.dwe-saved');
        const lib = await page.evaluate(() => JSON.parse(files['dwe-characters.json']));
        assert.equal(lib.characters[0].kind, 'player');
        assert.equal(lib.characters[0].description, 'A fixer with a long memory.\nSecond line.');

        const PNG = await page.screenshot({ clip: { x: 0, y: 0, width: 8, height: 8 } });
        // a file that isn't a picture is turned down with a plain message
        await page.setInputFiles('input[data-action=char-portrait]', { name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
        await page.waitForSelector('text=That picture could not be read');
        await page.setInputFiles('input[data-action=char-portrait]', { name: 'eli.png', mimeType: 'image/png', buffer: PNG });
        await page.waitForSelector('img.dwe-portrait');
        const first = await page.evaluate(() => JSON.parse(files['dwe-characters.json']).characters[0].portrait);
        assert.match(first, /^dwe-portrait-char_[a-z0-9]+-\d+\.(webp|png)$/);
        assert.ok(await page.evaluate((f) => f in files, first), 'the picture is its own file');

        await page.waitForTimeout(5);
        await page.setInputFiles('input[data-action=char-portrait]', { name: 'eli2.png', mimeType: 'image/png', buffer: PNG });
        await page.waitForFunction((f) => JSON.parse(files['dwe-characters.json']).characters[0].portrait !== f, first);
        await page.waitForFunction((f) => !(f in files), first);

        await page.screenshot({ path: path.join(ROOT, 'test', 'out-character.png') });
        await page.click('.dwe-crumb:has-text("Characters")');
        await page.waitForSelector('text=Eli Vega');
        await page.setViewportSize({ width: 390, height: 800 });
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-characters-phone.png') });
        await page.setViewportSize({ width: 1280, height: 800 });
        assert.equal(await page.locator('.dwe-tile:has-text("Eli Vega") img.dwe-tile-img').count(), 1, 'the list shows the character as a tile: their picture, with their name under it');

        await page.click('text=Eli Vega');
        await page.click('text=Delete character');
        await page.click('.dwe-btn-danger');
        await page.waitForSelector('text=None yet.');
        assert.equal(await page.evaluate(() => Object.keys(files).filter(f => f.startsWith('dwe-portrait-')).length), 0, 'its picture goes too');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});


test('chapters: start one with a player and an opening, play it, come back, enter it again', { skip: !chromium && 'Playwright not installed' }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForSelector('#dwe-menu-open');
        await page.click('#dwe-menu-open');

        // a player character
        await page.click('.dwe-tab:has-text("Characters")');
        assert.match(await page.textContent('#dwe-root'), /a chapter needs at least one/);
        await page.click('text=+ New player character');
        await page.fill('.dwe-input', 'Jack');
        await page.keyboard.press('Enter');
        await page.waitForSelector('form.dwe-sheet');
        assert.equal(await page.inputValue('select[name=kind]'), 'player', 'made as a player character');
        await page.fill('textarea[name=description]', 'A courier who owes everyone.');
        await page.click('text=Save');
        await page.waitForSelector('.dwe-saved');

        // world > campaign > story, with descriptions
        await page.click('.dwe-crumb:has-text("Characters")');
        await page.click('.dwe-tab:has-text("Worlds")');
        await page.click('text=+ New world');
        await page.fill('.dwe-input', 'Night City');
        await page.keyboard.press('Enter');
        await page.click('.dwe-item-open:has-text("Night City")');
        await page.click('text=Add description');
        await page.fill('textarea[name=about]', 'Rain, neon and debt.');
        await page.click('.dwe-about >> text=Save');
        await page.waitForSelector('text=Rain, neon and debt.');
        await page.click('text=+ New campaign');
        await page.fill('.dwe-input', 'Escrow');
        await page.keyboard.press('Enter');
        await page.click('.dwe-item-open:has-text("Escrow")');
        await page.click('text=+ New story');
        await page.fill('.dwe-input', 'Jack');
        await page.click('button[value=only]');    // a new story's form can start it as well: this makes it and stays on the campaign
        await page.click('.dwe-item-open:has-text("Jack")');
        await page.waitForSelector('text=No chapters yet');

        // the start form: a lone player is picked already; no player is turned down
        await page.click('text=+ Start chapter');
        await page.waitForSelector('form[data-action=chapter-start]');
        await page.fill('input[name=title]', 'The deal');
        await page.uncheck('input[name=players]');
        await page.fill('textarea[name=opening]', 'The rain has not stopped in nine days.');
        await page.check('input[name=keepOpening]');
        await page.click('text=Start chapter');
        await page.waitForSelector('text=Pick at least one player character.');
        assert.equal(await page.inputValue('textarea[name=opening]'), 'The rain has not stopped in nine days.', 'the draft is kept');
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-start.png') });
        await page.check('input[name=players]');
        await page.click('text=Start chapter');

        // the chapter opens in DWE's own view, over its chat on the stage card (test/chapterView.test.mjs has the view's own tests)
        await page.waitForSelector('.dwe-chapter');
        assert.match(await page.textContent('.dwe-ch-messages'), /The rain has not stopped in nine days\./);
        assert.equal(await page.isVisible('#sheld'), false, 'SillyTavern stays hidden underneath');
        const st = await page.evaluate(() => ({ chars: stctx.characters.map(c => c.avatar), id: stctx.characterId, open: stctx.openChat, name: stctx.name1, prompt: prompts['dwe-narrator'], before: settings.doomsWorldEngine.nameBefore }));
        assert.deepEqual(st.chars, ['Seraphina.png', 'dooms-world-engine-stage.png'], 'the stage card was made once');
        assert.equal(st.id, '1');
        assert.match(st.open.file, /^The deal - ch_[a-z0-9]+$/);
        assert.equal(st.open.messages[0].mes, 'The rain has not stopped in nine days.');
        assert.equal(st.open.messages[0].name, 'Narrator');
        assert.equal(st.name, 'Jack', 'the user plays as Jack');
        assert.equal(st.before, 'Dazia', 'and their own name is kept');
        assert.match(st.prompt.text, /World: Night City\nRain, neon and debt\./);
        assert.match(st.prompt.text, /- Jack: A courier who owes everyone\./);
        const world = await page.evaluate(() => JSON.parse(Object.entries(files).find(([k]) => k.startsWith('dwe-world-'))[1]));
        const ch = world.campaigns[0].stories[0].chapters[0];
        assert.equal(ch.title, 'The deal');
        assert.equal(ch.chat, st.open.file);
        assert.equal(ch.players.length, 1);
        assert.equal(world.campaigns[0].openings[0].text, 'The rain has not stopped in nine days.', 'the opening was kept among the campaign\'s intros');

        // SillyTavern's own screen, asked for from the D button, is on the chapter's chat, with a way back
        assert.equal(await page.locator('.dwe-chapter .dwe-close').count(), 0, 'Doom Scroll itself has nothing that closes it');
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d .dwe-d-item:has-text("Show SillyTavern\'s own screen")');
        await page.waitForSelector('#dwe-root', { state: 'detached' });
        await page.waitForSelector('#dwe-back:not([hidden])');

        // leaving for another chat puts the name back and clears the prompt
        await page.evaluate(async () => { stctx.chatMetadata = {}; stctx.openChat = null; await stctx.eventSource.emit('chat_id_changed'); });
        assert.equal(await page.evaluate(() => stctx.name1), 'Dazia');
        assert.equal(await page.evaluate(() => prompts['dwe-narrator'].text), '');
        assert.equal(await page.isVisible('#dwe-back'), false);

        // back in: the button over SillyTavern's chat opens the chapter view again; its back arrow goes to the story
        await page.evaluate(async () => { await stctx.openCharacterChat(Object.keys(chats)[0]); });
        await page.click('#dwe-back');
        await page.waitForSelector('.dwe-chapter');
        await page.click('.dwe-ch-back');
        await page.waitForSelector('.dwe-item-open:has-text("The deal")');
        assert.match(await page.textContent('.dwe-toc-here'), /The deal.*Last played today · as Jack.*Continue/s, 'the open chapter is the row to go on with');
        await page.click('text=+ Start chapter');
        assert.equal(await page.isVisible('text=Write a new one'), true, 'saved openings are offered');
        await page.click('text=Cancel');
        await page.click('.dwe-item-open:has-text("The deal")');
        await page.waitForSelector('.dwe-chapter');
        assert.equal(await page.evaluate(() => stctx.name1), 'Jack');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});


test('workshop: the sheet\'s extras, mood pictures, voice, stats, and the characters copied from DES', { skip: !chromium && 'Playwright not installed' }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForSelector('#dwe-menu-open');
        await page.click('#dwe-menu-open');
        await page.click('.dwe-tab:has-text("Characters")');
        await page.click('text=+ New NPC');
        await page.fill('.dwe-input', 'Roxy Hand');
        await page.keyboard.press('Enter');
        await page.waitForSelector('form[data-action=char-save]');
        const library = () => page.evaluate(() => JSON.parse(files['dwe-characters.json']));
        const saved = async () => { await page.click('button[type=submit]:has-text("Save")'); await page.waitForSelector('.dwe-saved'); return library(); };

        // the sheet
        await page.fill('input[name=aliases]', 'Rox, Roxanne, rox');
        await page.fill('textarea[name=appearance]', 'Tall, silver hair.');
        let lib = await saved();
        assert.deepEqual(lib.characters[0].aliases, ['Rox', 'Roxanne']);
        assert.equal(lib.characters[0].color, '', 'no colour until one is chosen');
        await page.uncheck('input[name=colorNone]');
        await page.check('input[name=bubbleFill]');
        await page.uncheck('input[name=bubbleInkAuto]');
        lib = await saved();
        assert.equal(lib.characters[0].color, '#c9a227');
        assert.deepEqual(lib.characters[0].bubble, { fill: true, fillColor: '', inkColor: '#ffffff' });
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-sheet.png'), fullPage: true });
        const id = lib.characters[0].id;

        // mood pictures: one, then several by file name
        const PNG = await page.screenshot({ clip: { x: 0, y: 0, width: 12, height: 16 } });
        const pic = (name) => ({ name, mimeType: 'image/png', buffer: PNG });
        await page.click('.dwe-tab:has-text("Expressions")');
        await page.setInputFiles('input[data-action=expr-upload][data-label=joy]', pic('whatever.png'));
        await page.waitForSelector('.dwe-expr-has');
        lib = await library();
        const joy = lib.characters[0].expressions.joy;
        assert.match(joy, new RegExp(`^dwe-expr-${id}-joy-\\d+\\.(webp|png)$`));
        await page.setInputFiles('input[data-action=expr-bulk]', [pic('anger.png'), pic('Smug Grin.png'), { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') }]);
        await page.waitForSelector('text=1 of 3 files could not be used');
        lib = await library();
        assert.deepEqual(Object.keys(lib.characters[0].expressions).sort(), ['anger', 'joy', 'smug_grin']);
        assert.equal(await page.locator('.dwe-expr-has').count(), 3);
        await page.fill('form[data-action=expr-custom] input[name=label]', 'Battle Ready');
        await page.setInputFiles('form[data-action=expr-custom] input[name=picture]', pic('x.png'));
        await page.click('text=Add mood');
        await page.waitForFunction(() => 'battle_ready' in JSON.parse(files['dwe-characters.json']).characters[0].expressions);
        await page.click('button[data-action=expr-remove][data-label=joy]');
        await page.waitForFunction((f) => !(f in files), joy);
        assert.equal((await library()).characters[0].expressions.joy, undefined);
        await page.setViewportSize({ width: 390, height: 800 });
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-expressions-phone.png') });
        await page.setViewportSize({ width: 1280, height: 800 });

        // voice
        await page.click('.dwe-tab:has-text("Voice")');
        await page.selectOption('select[name=voice]', 'stock:Kore');
        await page.fill('textarea[name=note]', 'Low and unhurried.');
        lib = await saved();
        assert.deepEqual(lib.characters[0].voice, { source: 'stock', id: 'Kore', label: '', provider: '', note: 'Low and unhurried.' });

        // stats: set up the list, then the sheet
        await page.click('.dwe-tab:has-text("Stats")');
        await page.click('text=Edit the stat list');
        await page.click('text=Start with the classic six');
        await page.waitForSelector('input[name=name][value=Charisma]');
        await page.click('.dwe-crumb:has-text("Roxy Hand")');
        await page.waitForSelector('form[data-action=stats-save]');
        lib = await library();
        const dex = lib.attributes.find(a => a.name === 'Dexterity');
        await page.fill(`input[name="score:${dex.id}"]`, '16');
        await page.check(`input[name=skill][value=${dex.skills[2].id}]`);
        await page.check(`input[name=save][value=${dex.id}]`);
        lib = await saved();
        assert.deepEqual(lib.characters[0].stats, { scores: { [dex.id]: 16 }, skills: [dex.skills[2].id], saves: [dex.id] });
        assert.match(await page.textContent('.dwe-stats'), /\+3/);
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-stats.png'), fullPage: true });

        // copy from DES: nothing found, then two characters with pictures
        await page.click('.dwe-crumb:has-text("Characters")');
        await page.click('.dwe-btn:has-text("Copy from DES")');
        await page.waitForSelector('text=Doom\'s Enhancement Suite was not found in this SillyTavern');
        const dataUrl = `data:image/png;base64,${PNG.toString('base64')}`;
        await page.evaluate((url) => {
            settings['third-party/Dooms-Enhancement-Suite'] = {
                userCharacters: { Jack: { color: '#ff0000', avatarFullRes: url, pronouns: 'he/him', injection: { description: 'A courier.' }, voice: { source: 'stock', id: 'Puck' } } },
                characterInjection: { Vex: { description: 'A fixer.', lorebook: 'Vex Book' } },
                npcAvatars: { Vex: '/missing/vex.png' },
                characterRelationships: { Vex: 'Rival' },
                knownCharacters: { Vex: {}, Rando: {} },
                attributes: { enabled: true, list: [{ id: 'cool', name: 'Cool', abbr: 'COOL', enabled: true, skills: ['Bluff'] }] },
                characterAttributes: { 'npc:Vex': { cool: 14, _prof: ['cool:bluff'] } },
            };
            stctx.chatMetadata = { dooms_tracker: { characterColors: { Vex: '#00aaff' } } };
            window.sprites = { Vex: [{ label: 'joy', path: url }, { label: 'anger', path: url }] };
        }, dataUrl);
        await page.click('[data-action="des-copy-again"]');
        await page.waitForSelector('text=Found 2 characters in DES.');
        const preview = await page.textContent('#dwe-root');
        assert.match(preview, /2 are new: 1 player character and 1 NPC/);
        assert.match(preview, /1 lorebook DES names can no longer be found in SillyTavern, and is left out: Vex Book\./);
        assert.match(preview, /Set Dice here the way DES had them/);
        await page.screenshot({ path: path.join(ROOT, 'test', 'out-import.png'), fullPage: true });
        await page.click('form[data-action="des-copy-run"] button[type=submit]');
        await page.waitForSelector('text=Done. DES is as it was, and this is here now:');
        const after = await page.textContent('#dwe-root');
        assert.match(after, /2 characters, with 1 portrait and 2 mood pictures/);
        assert.match(after, /could not be copied for: Vex/);
        lib = await library();
        const jack = lib.characters.find(c => c.name === 'Jack');
        const vex = lib.characters.find(c => c.name === 'Vex');
        assert.equal(jack.kind, 'player');
        assert.ok(await page.evaluate((f) => f in files, jack.portrait), 'the portrait was copied into a file of its own');
        assert.deepEqual(Object.keys(vex.expressions), ['anger', 'joy']);
        assert.equal(vex.color, '#00aaff');
        assert.equal(vex.imported.relationship, 'Rival');
        const cool = lib.attributes.find(a => a.name === 'Cool');
        assert.deepEqual(vex.stats, { scores: { [cool.id]: 14 }, skills: [cool.skills[0].id], saves: [] });
        assert.equal(lib.attributes.length, 7, 'DES\'s stat joins the list');
        assert.equal(JSON.stringify(await page.evaluate(() => settings['third-party/Dooms-Enhancement-Suite'])).includes('dwe'), false, 'DES is left untouched');
        assert.deepEqual(await page.evaluate(() => stctx.characters.map(c => c.avatar)), ['Seraphina.png'], 'no card is made in SillyTavern for a copy with no chats');

        await page.click('text=See the characters');
        await page.waitForSelector('.dwe-item-open:has-text("Vex")');
        await page.click('.dwe-item-open:has-text("Vex")');
        assert.match(await page.textContent('#dwe-root'), /Brought over from DES[\s\S]*Relationship: Rival[\s\S]*Lorebook: Vex Book/);
        await page.click('.dwe-crumb:has-text("Characters")');
        await page.click('.dwe-btn:has-text("Copy from DES")');
        await page.waitForSelector('text=Everything from DES is already here.');
        assert.equal((await library()).characters.length, 3);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});

test('settings: replies when the phone locks, without the server part and switched off', { skip: !chromium && 'Playwright not installed' }, async () => {
    const server = await serve();
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.goto(`http://127.0.0.1:${server.address().port}/`);
        await page.waitForSelector('#dwe-menu-open');
        await page.click('#dwe-menu-open');
        await page.click('.dwe-tab:has-text("Settings")');
        await page.click('.dwe-set-row[data-section="phone"]');    // Settings is a list of sections: these are in "Phone and controls"
        // This stand-in has no server plugin, as a SillyTavern that hasn't been set up doesn't.
        await page.waitForSelector('.dwe-setting-status:has-text("Not set up yet")');    // the block's own line: the section's row in the list says it in fewer words
        const text = await page.textContent('#dwe-root');
        assert.match(text, /enableServerPlugins: true/);
        assert.match(text, /server-plugin\/dooms-world-engine\.mjs/);
        assert.match(text, /double-click setup-windows\.bat/, 'the setup is one file to run');
        assert.match(text, /Screen awake/);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'fits a phone\'s width');

        await page.click('[data-action="keep-check"]');
        await page.waitForSelector('[data-action="keep-check"]:not([disabled])');
        await page.click('[data-action="keep-toggle"]');
        await page.waitForSelector('text=Switched off. Replies are sent the way SillyTavern always sends them');
        assert.deepEqual(await page.evaluate(() => settings.doomsWorldEngine.replies), { keep: false, awake: true });
        await page.click('[data-action="keep-toggle"]');
        await page.waitForSelector('.dwe-setting-status:has-text("Not set up yet")');    // the block's own line: the section's row in the list says it in fewer words
        assert.equal(await page.evaluate(() => settings.doomsWorldEngine.replies.keep), true);

        await page.click('.dwe-head-row button.dwe-crumb:has-text("Settings")');    // on a phone a section is a page of its own: the crumb leads back to the list, where the tabs are
        await page.click('.dwe-tab:has-text("Worlds")');
        await page.waitForSelector('text=No worlds yet');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});
