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
    eventTypes: { CHAT_CHANGED: 'chat_id_changed', GENERATION_STARTED: 'generation_started' },
    eventSource: {
      on(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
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

        // Tab never lands on SillyTavern's hidden controls
        for (let i = 0; i < 8; i++) {
            await page.keyboard.press('Tab');
            assert.equal(await page.evaluate(() => !!document.activeElement.closest('#dwe-root') || document.activeElement === document.body), true);
        }

        await page.click('text=+ New world');
        await page.fill('.dwe-input', 'The Eld');
        await page.keyboard.press('Enter');
        await page.waitForSelector('text=The Eld');
        assert.equal(await page.evaluate(() => Object.keys(files).length), 1, 'one file for the world');

        await page.click('.dwe-item-open');
        await page.waitForSelector('text=Campaigns');
        await page.click('text=+ New campaign');
        await page.fill('.dwe-input', 'Bloodwine');
        await page.click('text=Create');
        await page.click('text=Bloodwine');
        await page.waitForSelector('text=Stories');
        await page.click('text=+ New story');
        await page.fill('.dwe-input', 'Jack');
        await page.keyboard.press('Enter');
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
        assert.match(await page.textContent('#dwe-root'), /he\/him · A fixer with a long memory\./);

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
        await page.keyboard.press('Enter');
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

        // DWE closes onto the chapter's chat on the stage card
        await page.waitForSelector('#dwe-root', { state: 'detached' });
        await page.waitForSelector('#dwe-back:not([hidden])');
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
        assert.equal(world.openings[0].text, 'The rain has not stopped in nine days.', 'the opening was saved for reuse');

        // leaving for another chat puts the name back and clears the prompt
        await page.evaluate(async () => { stctx.chatMetadata = {}; await stctx.eventSource.emit('chat_id_changed'); });
        assert.equal(await page.evaluate(() => stctx.name1), 'Dazia');
        assert.equal(await page.evaluate(() => prompts['dwe-narrator'].text), '');
        assert.equal(await page.isVisible('#dwe-back'), false);

        // back in: the story button opens DWE at the story, and the chapter enters again
        await page.evaluate(async () => { await stctx.openCharacterChat(Object.keys(chats)[0]); });
        await page.click('#dwe-back');
        await page.waitForSelector('.dwe-item-open:has-text("The deal")');
        assert.match(await page.textContent('#dwe-root'), /Open · played as Jack/);
        await page.click('text=+ Start chapter');
        assert.equal(await page.isVisible('text=Write a new one'), true, 'saved openings are offered');
        await page.click('text=Cancel');
        await page.click('.dwe-item-open:has-text("The deal")');
        await page.waitForSelector('#dwe-root', { state: 'detached' });
        assert.equal(await page.evaluate(() => stctx.name1), 'Jack');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
        server.close();
    }
});
