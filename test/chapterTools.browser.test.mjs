/**
 * The chapter view's tools and the drawer they share (src/chapterView.js),
 * in a real browser. The page here is this file's own: the chapter view
 * alone, over a chat kept in the page, with three made-up tools (two with a
 * drawer, one that rides on what the player sends), so it needs nothing
 * else of the app. Skipped when Playwright isn't installed.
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
<style>html { transform: translateZ(0); } body { margin: 0; height: 100dvh; overflow: hidden; }</style></head><body>
<div id="dwe-root"></div>
<script type="module">
  import { makeChapterView } from '/ext/src/chapterView.js';
  const chat = [{ name: 'Narrator', is_user: false, is_system: false, mes: 'The rain has not stopped in nine days.' }];
  window.sentToSt = [];
  window.calls = [];
  window.refuse = false;
  window.roll = false;
  window.pending = false;
  const st = {
    userName: () => 'Jack',
    chat: {
      messages: () => chat, busy: () => false, connected: () => true, sendsOnEnter: () => true, canSwipe: () => false,
      watch: () => () => {},
      async send(text) { sentToSt.push(text); if (refuse) return false; chat.push({ name: 'Jack', is_user: true, is_system: false, mes: text }); return true; },
    },
  };
  const jack = { id: 'char_jack0001', name: 'Jack', kind: 'player' };
  const chapter = { id: 'ch_test00001', title: 'The deal', status: 'open', players: [jack.id] };
  const current = {
    world: { id: 'w_test000001', name: 'Night City' }, campaign: { id: 'c_test000001', name: 'Escrow' },
    story: { id: 's_test000001', name: 'Jack', chapters: [chapter] }, chapter, players: [jack], library: { characters: [jack] }, marking: 'names', present: [],
  };
  const play = { current: () => current, present: () => [] };

  /** A tool with a header button and a drawer holding a small form. */
  const drawerTool = (name, label) => {
    let ctx = null;
    return {
      name,
      headHtml: (p, { reading }) => '<button type="button" class="dwe-ch-tool" data-action="' + name + '-open" data-drawer="' + name + '" aria-expanded="false" aria-label="' + label + '">' + label[0] + (reading ? '?' : '') + '</button>',
      mount(frame, p, c) { ctx = c; calls.push([name, 'mount', frame.classList.contains('dwe-chapter'), p.chapter.title, c.reading, c.chat.messages().length]); },
      renew(p) { calls.push([name, 'renew', p.chapter.title]); },
      unmount() { calls.push([name, 'unmount']); },
      click(action, btn) {
        if (action === name + '-open') {
          if (ctx.drawer.owner() === name) { ctx.drawer.close(); return true; }
          ctx.drawer.open(name, label).innerHTML = '<form data-action="' + name + '-save"><input class="t-box" name="x" value="1"><button type="submit" class="t-save">Save</button><button type="button" class="t-poke" data-action="' + name + '-poke">Poke</button></form>';
          return true;
        }
        if (action === name + '-poke') { calls.push([name, 'poke', btn.className]); return true; }
        return false;
      },
      submit(action, form) { if (action !== name + '-save') return false; calls.push([name, 'save', new FormData(form).get('x')]); return true; },
      escape() { if (name !== 'items' || !pending) return false; pending = false; calls.push([name, 'escape']); return true; },
      drawerClosed() { calls.push([name, 'closed']); },
    };
  };
  /** A tool with no button: it rides on what the player sends. */
  const rider = {
    name: 'dice',
    outgoing: (text) => (roll ? (text + '\\n\\n<check who="Jack"/>').trim() : text),
    sent: (taken) => { calls.push(['dice', 'sent', taken]); },
  };
  const broken = { name: 'broken', mount() { throw new Error('a tool that fails'); }, click() { return false; } };

  window.view = makeChapterView({ st, play, tools: [drawerTool('items', 'Items'), broken, drawerTool('quests', 'Quests'), rider], log: { error() {}, warn() {} } });
  const root = document.getElementById('dwe-root');
  root.addEventListener('click', (e) => { const btn = e.target.closest('[data-action]'); if (!btn || btn.tagName === 'FORM') return; window.lastClick = view.click(btn.dataset.action, btn); });
  root.addEventListener('submit', (e) => { const form = e.target.closest('form[data-action]'); if (!form) return; e.preventDefault(); view.submit(form.dataset.action, form); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.escaped = view.escape(); });
  window.mountView = () => view.mount(root, chapter.id);
  window.ready = mountView();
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

/** A browser on the page, with the view up. What the tools were told while it went up is forgotten unless `keep`. */
async function open(viewport = { width: 1300, height: 800 }, phone = false, keep = false) {
    const server = await serve();
    const browser = await chromium.launch();
    const page = await browser.newPage(phone ? { viewport, hasTouch: true, isMobile: true } : { viewport });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(server.url);
    await page.waitForFunction(() => window.ready === true);
    if (!keep) await page.evaluate(() => window.calls.splice(0));
    return { page, errors, close: async () => { await browser.close(); server.close(); } };
}

const calls = (page) => page.evaluate(() => window.calls.splice(0));
const drawerState = (page) => page.evaluate(() => {
    const d = document.querySelector('.dwe-ch-drawer');
    return {
        open: !d.hidden, tool: d.dataset.tool || '', title: d.querySelector('.dwe-ch-drawer-title').textContent, label: d.getAttribute('aria-label') || '',
        lit: [...document.querySelectorAll('.dwe-ch-head [data-drawer]')].filter(b => b.getAttribute('aria-expanded') === 'true').map(b => b.dataset.drawer),
        body: d.querySelector('.dwe-ch-drawer-body').children.length,
    };
});
const box = (page, sel) => page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; }, sel);

test('chapter tools: their buttons sit before ⋯ in the order given, and each is told the view is up', { skip }, async () => {
    const t = await open(undefined, false, true);
    const { page } = t;
    try {
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dwe-ch-head > button')].map(b => b.dataset.action)),
            ['go', 'items-open', 'quests-open', 'chapter-options', 'close']);
        assert.deepEqual(await calls(page), [['items', 'mount', true, 'The deal', false, 1], ['quests', 'mount', true, 'The deal', false, 1]], 'a tool that fails does not stop the ones after it');
        assert.equal((await drawerState(page)).open, false, 'the drawer starts shut');
        assert.equal(await page.isVisible('.dwe-ch-drawer'), false);
        await page.evaluate(() => view.renew());
        assert.deepEqual(await calls(page), [['items', 'renew', 'The deal'], ['quests', 'renew', 'The deal']]);
        await page.evaluate(() => view.unmount());
        assert.deepEqual(await calls(page), [['items', 'unmount'], ['quests', 'unmount']]);
        assert.equal(await page.locator('.dwe-chapter').count(), 0);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('chapter tools: one drawer for all of them, and what is pressed inside it goes to its tool', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.click('[data-drawer="items"]');
        assert.deepEqual(await drawerState(page), { open: true, tool: 'items', title: 'Items', label: 'Items', lit: ['items'], body: 1 });
        assert.equal(await page.evaluate(() => document.activeElement.classList.contains('dwe-ch-drawer')), true, 'the drawer is where the keyboard is now');

        // what is pressed and sent inside the drawer reaches the tool, and the chapter view's own buttons still work
        await page.click('.t-poke');
        await page.fill('.t-box', '7');
        await page.click('.t-save');
        assert.deepEqual(await calls(page), [['items', 'poke', 't-poke'], ['items', 'save', '7']]);
        await page.click('.dwe-ch-menu');
        assert.equal(await page.isVisible('.dwe-ch-options'), true);
        await page.click('.dwe-ch-menu');

        // another tool opens it: the first is told, and only the second's button is lit
        await page.click('[data-drawer="quests"]');
        assert.deepEqual(await calls(page), [['items', 'closed']]);
        assert.deepEqual(await drawerState(page), { open: true, tool: 'quests', title: 'Quests', label: 'Quests', lit: ['quests'], body: 1 });
        assert.equal(await page.locator('.dwe-ch-drawer-body form').count(), 1, 'the first tool\'s contents are gone');
        assert.equal(await page.getAttribute('.dwe-ch-drawer-body form', 'data-action'), 'quests-save');

        // ✕ closes it and hands the keyboard back to the button that opened it
        await page.click('.dwe-ch-drawer-close');
        assert.deepEqual(await calls(page), [['quests', 'closed']]);
        assert.deepEqual(await drawerState(page), { open: false, tool: '', title: 'Quests', label: 'Quests', lit: [], body: 0 });
        assert.equal(await page.evaluate(() => document.activeElement.dataset.drawer), 'quests');

        // the tool's own button closes it too
        await page.click('[data-drawer="items"]');
        await page.click('[data-drawer="items"]');
        assert.deepEqual(await calls(page), [['items', 'closed']]);
        assert.equal((await drawerState(page)).open, false);

        // an action no tool knows is not the chapter view's
        assert.equal(await page.evaluate(() => view.click('nobody-knows', document.body)), false);
        assert.equal(await page.evaluate(() => view.submit('nobody-knows', document.body)), false);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('chapter tools: Escape undoes the tool\'s own thing first, then shuts the drawer', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.click('[data-drawer="items"]');
        await page.evaluate(() => { window.pending = true; });
        await page.keyboard.press('Escape');
        assert.deepEqual(await calls(page), [['items', 'escape']]);
        assert.equal((await drawerState(page)).open, true, 'the tool had something nearer to undo');
        await page.keyboard.press('Escape');
        assert.deepEqual(await calls(page), [['items', 'closed']]);
        assert.equal((await drawerState(page)).open, false);
        assert.equal(await page.evaluate(() => window.escaped), true);
        await page.evaluate(() => document.activeElement.blur());
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => window.escaped), false, 'with nothing left to undo, Escape is the app\'s again');
    } finally { await t.close(); }
});

test('chapter tools: a tool can ride on what the player sends, and hears whether SillyTavern took it', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.fill('.dwe-ch-box', 'I walk in.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => window.sentToSt.length === 1);
        assert.deepEqual(await page.evaluate(() => window.sentToSt), ['I walk in.'], 'nothing is added when no tool has anything to add');
        assert.deepEqual(await calls(page), [['dice', 'sent', true]]);

        await page.evaluate(() => { window.roll = true; });
        await page.fill('.dwe-ch-box', 'I try the door.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => window.sentToSt.length === 2);
        assert.equal(await page.evaluate(() => window.sentToSt[1]), 'I try the door.\n\n<check who="Jack"/>');
        assert.deepEqual(await calls(page), [['dice', 'sent', true]]);

        // refused: the player's own words go back in the box, without what the tool added
        await page.evaluate(() => { window.refuse = true; });
        await page.fill('.dwe-ch-box', 'I knock.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => window.sentToSt.length === 3);
        await page.waitForFunction(() => document.querySelector('.dwe-ch-box').value === 'I knock.');
        assert.deepEqual(await calls(page), [['dice', 'sent', false]]);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});

test('chapter tools: the drawer sits beside the chat on a wide screen, over its edge on a narrow one, and fills a phone', { skip }, async () => {
    const wide = await open({ width: 1300, height: 800 });
    try {
        const before = await box(wide.page, '.dwe-ch-scroll');
        await wide.page.click('[data-drawer="items"]');
        const [scroll, drawer, head] = [await box(wide.page, '.dwe-ch-scroll'), await box(wide.page, '.dwe-ch-drawer'), await box(wide.page, '.dwe-ch-head')];
        assert.equal(drawer.right, 1300);
        assert.equal(drawer.width, 384);
        assert.equal(scroll.right, drawer.left, 'the chat makes room: nothing of it is covered');
        assert.equal(before.right, 1300);
        assert.equal(drawer.top, head.bottom, 'under the header');
        await wide.page.click('.dwe-ch-drawer-close');
        assert.equal((await box(wide.page, '.dwe-ch-scroll')).right, 1300, 'and takes the room back');
    } finally { await wide.close(); }

    const narrow = await open({ width: 860, height: 700 });
    try {
        await narrow.page.click('[data-drawer="items"]');
        const [scroll, drawer, head, compose] = [await box(narrow.page, '.dwe-ch-scroll'), await box(narrow.page, '.dwe-ch-drawer'), await box(narrow.page, '.dwe-ch-head'), await box(narrow.page, '.dwe-ch-compose')];
        assert.equal(scroll.right, 860, 'the chat keeps its width');
        assert.deepEqual([drawer.right, drawer.width], [860, 384], 'the drawer lies over its right edge');
        assert.ok(drawer.top >= head.bottom && drawer.bottom <= compose.top + 1, 'between the header and the message box');
    } finally { await narrow.close(); }

    const phone = await open({ width: 390, height: 760 }, true);
    try {
        await phone.page.click('[data-drawer="items"]');
        assert.deepEqual(await box(phone.page, '.dwe-ch-drawer'), { left: 0, right: 390, top: 0, bottom: 760, width: 390, height: 760 });
        assert.equal(await phone.page.evaluate(() => document.documentElement.scrollWidth <= 390), true, 'the page never scrolls sideways');
        // with the keyboard up, the drawer ends where the keyboard begins
        await phone.page.evaluate(() => document.getElementById('dwe-root').style.setProperty('--dwe-keyboard', '300px'));
        assert.equal((await box(phone.page, '.dwe-ch-drawer')).bottom, 460);
        await phone.page.click('.dwe-ch-drawer-close');
        assert.equal(await phone.page.isVisible('.dwe-ch-drawer'), false);
        assert.equal(await phone.page.isVisible('.dwe-ch-box'), true);
    } finally { await phone.close(); }
});

test('chapter tools take no part in an ordinary SillyTavern chat shown in Cast Chat: no buttons, and what is sent is what was typed', { skip }, async () => {
    const t = await open();
    const { page } = t;
    try {
        await page.evaluate(async () => {
            const { chatRecord } = await import('/ext/src/plainChat.js');
            window.roll = true;    // the dice would ride on the next message of a chapter
            const record = chatRecord({ key: 'c:seraphina.png|forest', name: 'forest', who: 'Seraphina', group: false }, { characters: [] });
            window.plainUp = view.mount(document.getElementById('dwe-root'), '', { current: record, live: true });
        });
        assert.equal(await page.evaluate(() => window.plainUp), true);
        assert.deepEqual(await calls(page), [['items', 'unmount'], ['quests', 'unmount']], 'the chapter\'s tools were told it left, and none was told of the chat');
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dwe-ch-head > button')].map(b => b.dataset.action)), ['go', 'chapter-options', 'close']);

        await page.fill('.dwe-ch-box', 'I look around.');
        await page.click('.dwe-ch-send');
        await page.waitForFunction(() => window.sentToSt.length === 1);
        assert.deepEqual(await page.evaluate(() => window.sentToSt), ['I look around.'], 'nothing rode on it');
        await page.keyboard.press('Escape');
        assert.deepEqual(await calls(page), [], 'and no tool heard of the message or the key');

        // the chapter again: its tools are back
        assert.equal(await page.evaluate(() => mountView()), true);
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.dwe-ch-head > button')].map(b => b.dataset.action)), ['go', 'items-open', 'quests-open', 'chapter-options', 'close']);
        assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
});
