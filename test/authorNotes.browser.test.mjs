/**
 * The Author's Note panel (src/authorNoteTool.js) in a real browser: the
 * chapter view alone, with the real tool and presets kept in the page, over
 * a stand-in for SillyTavern's chat metadata. Skipped when Playwright isn't
 * installed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT, findChromium } from './support/realSt.mjs';

const chromium = findChromium();
const skip = !chromium && 'Playwright not installed';

const PAGE = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/ext/style.css">
<style>body { margin: 0; height: 100dvh; overflow: hidden; }</style></head><body>
<div id="dwe-root"></div>
<script type="module">
  import { makeChapterView } from '/ext/src/chapterView.js';
  import { makeAuthorNotes } from '/ext/src/authorNotes.js';
  import { makeAuthorNoteTool, TYPE_WAIT } from '/ext/src/authorNoteTool.js';
  window.TYPE_WAIT = TYPE_WAIT;
  const chat = [{ name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped in nine days.' }];
  window.meta = { note_prompt: 'Keep it grim.', note_position: 1, note_depth: 4, note_interval: 1 };
  window.writes = 0;
  window.kept = undefined;
  const st = {
    userName: () => 'Jack',
    chat: { messages: () => chat, busy: () => false, connected: () => true, sendsOnEnter: () => true, canSwipe: () => false, watch: () => () => {}, async send() { return true; } },
  };
  const note = { get: () => meta.note_prompt || '', set: (t) => { meta.note_prompt = t; writes++; }, where: () => 'sent 4 messages from the end of the chat' };
  const notes = makeAuthorNotes({ home: { get: () => window.kept, set: (v) => { window.kept = v; } } });
  const jack = { id: 'char_jack0001', name: 'Jack', kind: 'player' };
  const chapter = { id: 'ch_test00001', title: 'The deal', status: 'open', players: [jack.id] };
  const current = { world: { id: 'w_test000001', name: 'Night City' }, campaign: { id: 'c_test000001', name: 'Escrow' }, story: { id: 's_test000001', name: 'Jack', chapters: [chapter] }, chapter, players: [jack], library: { characters: [jack] }, marking: 'names', present: [] };
  const play = { current: () => current, present: () => [] };
  window.view = makeChapterView({ st, play, tools: [makeAuthorNoteTool({ notes, note })], log: { error() {}, warn() {} } });
  const root = document.getElementById('dwe-root');
  root.addEventListener('click', (e) => { const btn = e.target.closest('[data-action]'); if (!btn || btn.tagName === 'FORM') return; view.click(btn.dataset.action, btn); });
  root.addEventListener('submit', (e) => { const form = e.target.closest('form[data-action]'); if (!form) return; e.preventDefault(); view.submit(form.dataset.action, form); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') view.escape(); });
  window.ready = view.mount(root, chapter.id);
</script></body></html>`;

function serve() {
    return new Promise((resolve) => {
        const server = http.createServer(async (req, res) => {
            if (req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(PAGE); return; }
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
            res.writeHead(404);
            res.end();
        });
        server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() }));
    });
}


async function open(viewport = { width: 1300, height: 800 }) {
    const server = await serve();
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForFunction(() => window.ready === true);
    return { page, errors, close: async () => { await browser.close(); server.close(); } };
}

const noteNow = (page) => page.evaluate(() => window.meta.note_prompt);

test('author note panel: the note is edited and saved as you type, and presets go in and out with a tap', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.click('[data-action="an-panel"]');
        assert.equal(await page.inputValue('[data-an-note]'), 'Keep it grim.');
        assert.match(await page.textContent('.dwe-an-meta'), /4 messages from the end/);
        await page.click('[data-preset="an_startparrot"] [data-action="an-use"]');
        assert.equal(await noteNow(page), 'Keep it grim.\nDo not parrot the user.');
        assert.equal(await page.inputValue('[data-an-note]'), 'Keep it grim.\nDo not parrot the user.', 'the box shows it');
        assert.equal(await page.textContent('[data-drawer="note"] .dwe-ch-tool-count'), '1');
        assert.equal(await page.getAttribute('[data-preset="an_startparrot"] [data-action="an-use"]', 'aria-pressed'), 'true');
        await page.click('[data-preset="an_startparrot"] [data-action="an-use"]');
        assert.equal(await noteNow(page), 'Keep it grim.');
        assert.equal(await page.isVisible('[data-drawer="note"] .dwe-ch-tool-count'), false);

        // Typing: saved a moment after the last key, and the box is never taken away meanwhile.
        await page.click('[data-an-note]');
        await page.keyboard.press('End');
        await page.keyboard.type(' Very grim.');
        const writes = await page.evaluate(() => window.writes);
        await page.waitForFunction((w) => window.writes > w, writes);
        assert.equal(await noteNow(page), 'Keep it grim. Very grim.');
        assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.matches('[data-an-note]')), true, 'still typing in the same box');

        // Typed and closed at once: what was typed is still written.
        await page.keyboard.type(' End.');
        await page.click('[data-action="an-panel"]');
        assert.equal(await noteNow(page), 'Keep it grim. Very grim. End.');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('author note panel: the note is saved as a preset, which then works in another chat', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.click('[data-action="an-panel"]');
        await page.click('[data-action="an-keep"]');
        assert.equal(await page.inputValue('.dwe-an-form [name="text"]'), 'Keep it grim.');
        await page.fill('.dwe-an-form [name="name"]', 'Grim');
        await page.check('.dwe-an-form [name="always"]');
        await page.click('.dwe-an-form [type="submit"]');
        const kept = await page.evaluate(() => window.kept.presets.map(p => [p.name, p.text, p.always]));
        assert.deepEqual(kept, [['Do not parrot', 'Do not parrot the user.', false], ['Grim', 'Keep it grim.', true]]);
        assert.match(await page.textContent('.dwe-an-presets'), /Grim\s*Always/);
        // Another chat: an empty note, and the saved preset goes in with a tap.
        await page.evaluate(() => { window.meta = { note_prompt: '' }; });
        await page.click('[data-action="an-panel"]');
        await page.click('[data-action="an-panel"]');
        assert.equal(await page.inputValue('[data-an-note]'), '');
        await page.click('.dwe-an-preset:has-text("Grim") [data-action="an-use"]');
        assert.equal(await noteNow(page), 'Keep it grim.');
        // Deleting asks first.
        await page.click('.dwe-an-preset:has-text("Grim") [data-action="an-remove-ask"]');
        assert.match(await page.textContent('.dwe-an-ask'), /Delete “Grim”\?/);
        await page.click('[data-action="an-remove-yes"]');
        assert.equal(await page.evaluate(() => window.kept.presets.length), 1);
        assert.equal(await noteNow(page), 'Keep it grim.', 'a note keeps its copy');
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('author note panel: fits a phone', { skip }, async () => {
    const t = await open({ width: 390, height: 844 });
    const { page } = t;
    try {
        await page.click('[data-action="an-panel"]');
        const wide = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(wide <= 390, `the page must not scroll sideways (${wide})`);
        if (process.env.DWE_SHOTS) await page.screenshot({ path: path.join(process.env.DWE_SHOTS, 'note-panel-phone.png') });
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
