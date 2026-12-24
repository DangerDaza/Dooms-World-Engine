/**
 * Replies that keep going, in a real SillyTavern.
 *
 * Skipped unless DWE_SILLYTAVERN names a SillyTavern folder with its
 * dependencies installed (and Playwright is there):
 *
 *     DWE_SILLYTAVERN=/path/to/SillyTavern npm test
 *
 * It starts that SillyTavern on a spare port with its own throwaway data
 * folder and settings, with the server plugin and this extension
 * installed, a stand-in model API, and Chromium reaching it over a line
 * that can be cut. Each case sends a message and does to the page what a
 * locking phone does, then looks at what SillyTavern ended up with and at
 * what the model API saw. The one thing it leaves behind in the
 * SillyTavern folder, plugins/dooms-world-engine.mjs, is removed after.
 *
 * The server part is put in place by the setup file itself
 * (server-plugin/setup.mjs), run the way a person runs it, and a second
 * test follows the whole one-time setup: Settings saying "Not set up
 * yet", the setup file, SillyTavern started again, Settings saying
 * "Working".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startModel } from './helpers/modelStandIn.mjs';
import { startLine } from './helpers/cuttableLine.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ST_DIR = process.env.DWE_SILLYTAVERN || '';
let chromium = null;
try {
    const require = createRequire(import.meta.url);
    for (const p of [process.env.NODE_PATH, '/opt/node22/lib/node_modules', '/opt/node-tools/node_modules'].filter(Boolean).flatMap(x => x.split(':'))) {
        try { ({ chromium } = require(path.join(p, 'playwright'))); break; } catch { /* next */ }
    }
    if (!chromium) ({ chromium } = require('playwright'));
} catch { chromium = null; }

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const freePort = () => new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });

const PLUGIN_AT = path.join(ST_DIR, 'plugins', 'dooms-world-engine.mjs');
const hadPlugin = Boolean(ST_DIR) && existsSync(PLUGIN_AT);
const INSTALLED = ['index.js', 'manifest.json', 'style.css', 'theme.css', 'chapter.css', 'chapter-list.css', 'campaigns.css', 'worlds.css', 'lore.css', 'cast-view.css', 'dice.css', 'quests.css', 'character-list.css', 'world-file.css', 'items.css', 'prompt-view.css', 'versions.css', 'memory.css', 'author-notes.css', 'openings.css', 'voice.css', 'side-pages.css', 'image-gen.css', 'settings.css', 'clear-view.css', 'handoff.css', 'notices.css', 'src', 'server-plugin'];

/** A throwaway home for SillyTavern: its config as SillyTavern makes it, server plugins switched off. */
async function newHome() {
    const home = await mkdtemp(path.join(os.tmpdir(), 'dwe-st-'));
    const config = (await readFile(path.join(ST_DIR, 'default', 'config.yaml'), 'utf8')).replace('enableServerPluginsAutoUpdate: true', 'enableServerPluginsAutoUpdate: false');
    assert.match(config, /^enableServerPlugins: false$/m, 'this SillyTavern comes with server plugins switched off');
    await writeFile(path.join(home, 'config.yaml'), config);
    return home;
}

/** Runs the setup file the way a person does, on the SillyTavern in ST_DIR whose config is in `home`. Returns what it said. */
function runSetup(home, from = path.join(ROOT, 'server-plugin')) {
    return execFileSync(process.execPath, [path.join(from, 'setup.mjs'), ST_DIR, '--config', path.join(home, 'config.yaml')], { cwd: home, encoding: 'utf8' });
}

/**
 * Starts the SillyTavern in ST_DIR on its own data folder, with this
 * extension installed. `setUp` runs the setup file first, so the server
 * part is there; without it SillyTavern is as it comes. `home` and `port`
 * carry on from an earlier start. `env` and `nodeArgs` are given to the
 * SillyTavern that is started, for a test that stands in for a service
 * its server would ask.
 */
async function startSillyTavern({ home = '', port = 0, setUp = true, env = null, nodeArgs = [] } = {}) {
    if (!home) home = await newHome();
    if (setUp) assert.match(runSetup(home), /Done\. Close SillyTavern and start it again/);
    const plugins = /^enableServerPlugins: true$/m.test(await readFile(path.join(home, 'config.yaml'), 'utf8'));

    if (!port) port = await freePort();
    const child = spawn(process.execPath, [...nodeArgs, 'server.js', '--configPath', path.join(home, 'config.yaml'), '--dataRoot', path.join(home, 'data'), '--port', String(port), '--browserLaunchEnabled', 'false'], { cwd: ST_DIR, stdio: ['ignore', 'pipe', 'pipe'], ...(env ? { env: { ...process.env, ...env } } : {}) });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    /** Stops it. `keep` leaves its home and the server part where they are, for a later start. */
    const stop = async ({ keep = false } = {}) => {
        child.kill();
        await new Promise(resolve => { child.once('exit', resolve); setTimeout(resolve, 5000); });
        if (keep) return;
        if (!hadPlugin) await rm(PLUGIN_AT, { force: true });
        await rm(home, { recursive: true, force: true });
    };
    try {
        for (let i = 0; !/is listening on/.test(out); i += 1) {
            if (child.exitCode !== null || i > 600) throw new Error(`SillyTavern did not start:\n${out.slice(-2000)}`);
            await sleep(250);
        }
        if (plugins) assert.match(out, /\[Dooms World Engine\] server plugin ready/, 'SillyTavern loaded the plugin');
        else assert.doesNotMatch(out, /\[Dooms World Engine\]/, 'SillyTavern as it comes loads no plugin');
        const ext = path.join(home, 'data', 'default-user', 'extensions', 'Dooms-World-Engine');
        await mkdir(ext, { recursive: true });
        for (const name of INSTALLED) await cp(path.join(ROOT, name), path.join(ext, name), { recursive: true });
    } catch (err) { await stop(); throw err; }
    return { home, port, stop, output: () => out };
}

test('in a real SillyTavern: replies keep going when the page goes away', { skip: !ST_DIR ? 'DWE_SILLYTAVERN is not set' : !chromium && 'Playwright not installed', timeout: 600000 }, async (t) => {
    const model = await startModel({ words: 60, gap: 150 });
    const st = await startSillyTavern();
    const line = await startLine(st.port);
    const browser = await chromium.launch();
    const address = `http://127.0.0.1:${line.port}`;
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    let before = 0;     // how many messages the chat had when the last message was sent

    async function open() {
        const page = await context.newPage();
        const errors = [];
        // Only this extension's own errors: a fresh SillyTavern with no internet has a few of its own.
        page.on('pageerror', (e) => { if (/Dooms-World-Engine/.test(`${e.stack || e}`)) errors.push(String(e.stack || e)); });
        page.errors = errors;
        await page.goto(address);
        await loaded(page);
        return page;
    }
    /** SillyTavern and this extension have started in the page. */
    async function loaded(page) {
        await page.waitForFunction(() => window.SillyTavern && document.getElementById('dwe-menu-open') && document.getElementById('send_textarea'), null, { timeout: 120000 });
        for (let i = 0; i < 5; i += 1) {      // the first-run welcome and the like
            const ok = await page.$('dialog[open] .popup-button-ok');
            if (!ok) break;
            await ok.click().catch(() => {});
            await sleep(400);
        }
    }
    /** Back in the chat after the page was loaded anew, connected to the model again. */
    async function backInChat(page) {
        await page.evaluate(() => { const $ = window.jQuery; if (SillyTavern.getContext().onlineStatus === 'no_connection') $('#api_button_openai').trigger('click'); });
        await openChat(page);
    }
    const keptNow = (page) => page.evaluate(async () => (await (await fetch('/api/plugins/dooms-world-engine/replies', { headers: SillyTavern.getContext().getRequestHeaders() })).json()).replies.map(r => r.state));
    /** Connected to the stand-in model, streaming, in a chat with the stock character. */
    async function ready(page) {
        await page.evaluate((url) => {
            const $ = window.jQuery;
            if (SillyTavern.getContext().onlineStatus !== 'no_connection') return;
            $('#main_api').val('openai').trigger('change');
            $('#chat_completion_source').val('custom').trigger('change');
            $('#custom_api_url_text').val(url).trigger('input');
            $('#custom_model_id').val('trial-model').trigger('input');
            $('#stream_toggle').prop('checked', true).trigger('input').trigger('change');
            $('#api_button_openai').trigger('click');
        }, `http://127.0.0.1:${model.port}/v1`);
        await page.waitForFunction(() => SillyTavern.getContext().onlineStatus === 'Valid', null, { timeout: 30000 });
        await openChat(page);
        await sleep(1500);
    }
    /**
     * The chat with the stock character, on SillyTavern's own screen. A chat that opens comes up in Doom Scroll (and
     * after the page is loaded anew the last chat is opened by itself), and these tests are of SillyTavern's own
     * way of sending, so its screen is asked for from the D button's menu, where it then stays.
     */
    async function openChat(page) {
        await page.evaluate(async () => { const c = SillyTavern.getContext(); if (!c.getCurrentChatId()) await c.selectCharacterById(0); });
        await page.waitForFunction(() => SillyTavern.getContext().getCurrentChatId() && SillyTavern.getContext().chat.length > 0, null, { timeout: 30000 });
        await page.waitForSelector('#dwe-root .dwe-chapter .dwe-ch-box', { timeout: 30000 });
        await page.click('#dwe-d .dwe-d-button');
        await page.click('#dwe-d [data-do="own"]');
        await page.waitForFunction(() => !document.body.classList.contains('dwe-open'));
    }
    const setKeep = (page, keep) => page.evaluate((keep) => { const c = SillyTavern.getContext(); c.extensionSettings.doomsWorldEngine = { ...(c.extensionSettings.doomsWorldEngine || {}), replies: { keep, awake: true } }; }, keep);
    const setStream = (page, on) => page.evaluate((on) => window.jQuery('#stream_toggle').prop('checked', on).trigger('input').trigger('change'), on);
    /** Sends a message as the Send button does. SillyTavern ignores Send for a moment after a reply ends, so it is pressed until it takes. */
    async function send(page, text) {
        model.reset();
        before = await page.evaluate(() => SillyTavern.getContext().chat.length);
        await page.fill('#send_textarea', text);
        for (let i = 0; i < 10; i += 1) {
            await page.evaluate(() => window.jQuery('#send_but').trigger('click'));
            const taken = await page.waitForFunction((before) => SillyTavern.getContext().chat.length > before, before, { timeout: 1500 }).then(() => true, () => false);
            if (taken) return;
        }
        throw new Error('SillyTavern never took the message');
    }
    /** Waits until the reply to the message just sent has streamed past `word`. */
    const streamedPast = async (page, word) => {
        try {
            await page.waitForFunction(([word, before]) => { const c = SillyTavern.getContext(); const m = c.chat[before + 1]; return m && !m.is_user && m.mes.includes(word); }, [word, before], { timeout: 30000 });
        } catch (err) {
            // Say what SillyTavern was doing instead, so a failure here can be understood from the report.
            const seen = await page.evaluate((before) => { const c = SillyTavern.getContext(); return { tail: c.chat.slice(before).map(m => `${m.is_user ? 'user' : 'char'}:${m.mes.slice(0, 30)}`), generating: document.body.dataset.generating || '', box: document.getElementById('send_textarea').value, toasts: document.getElementById('toast-container')?.textContent || '' }; }, before).catch(e => String(e));
            throw new Error(`the reply never streamed past ${word}: ${JSON.stringify(seen)}; the model saw ${JSON.stringify(model.saw())}; page errors ${JSON.stringify(page.errors)}`, { cause: err });
        }
    };
    const idle = (page) => page.waitForFunction(() => !document.body.dataset.generating, null, { timeout: 60000 });
    const reply = (page) => page.evaluate((before) => { const m = SillyTavern.getContext().chat[before + 1]; return m && !m.is_user ? m.mes : ''; }, before);
    const wordsOf = (text) => (text ? text.split(' ').length : 0);
    /** The phone's network going away and coming back. */
    async function network(page, up) { line.cut(!up); await context.setOffline(!up); }
    async function frozen(page, yes) { const cdp = await context.newCDPSession(page); await cdp.send('Page.setWebLifecycleState', { state: yes ? 'frozen' : 'active' }); await cdp.detach(); }

    try {
        let page = await open();
        await ready(page);

        await t.test('SillyTavern by itself: the connection is lost mid-reply and the reply dies', async () => {
            await setKeep(page, false);
            await send(page, 'One.');
            await streamedPast(page, 'w8');
            await network(page, false);
            await sleep(3000);
            await network(page, true);
            await idle(page);
            await sleep(1000);
            assert.match(model.saw().join(), /^stream:aborted after \d+$/, 'the model was cut off');
            assert.ok(wordsOf(await reply(page)) < 30, 'and the reply stays cut short');
        });

        await t.test('with the plugin: the same loss, and the whole reply arrives, asked for once', async () => {
            await setKeep(page, true);
            await send(page, 'Two.');
            await streamedPast(page, 'w8');
            await network(page, false);
            await sleep(3000);
            const during = wordsOf(await reply(page));
            await network(page, true);
            await idle(page);
            assert.ok(during < 30, 'nothing reached the page while the line was down');
            assert.equal(await reply(page), model.full);
            assert.deepEqual(model.saw(), ['stream:finished']);
        });

        await t.test('the page frozen and the connection lost, twice in one reply', async () => {
            await send(page, 'Three.');
            await streamedPast(page, 'w6');
            for (let i = 0; i < 2; i += 1) {
                await frozen(page, true);
                await network(page, false);
                await sleep(2000);
                await network(page, true);
                await frozen(page, false);
                await sleep(1000);
            }
            await idle(page);
            assert.equal(await reply(page), model.full);
            assert.deepEqual(model.saw(), ['stream:finished']);
        });

        await t.test('a reply that is not streamed, lost while waiting for it', async () => {
            await setStream(page, false);
            try {
                await send(page, 'Four.');
                await sleep(2500);
                await network(page, false);
                await sleep(2500);
                await network(page, true);
                await idle(page);
                assert.equal(await reply(page), model.full);
                assert.deepEqual(model.saw(), ['whole:finished']);
            } finally { await setStream(page, true); }
        });

        await t.test('the Stop button still stops the model', async () => {
            await send(page, 'Five.');
            await streamedPast(page, 'w8');
            await page.evaluate(() => window.jQuery('#mes_stop').trigger('click'));
            await idle(page);
            await sleep(1000);
            assert.match(model.saw().join(), /^stream:aborted after \d+$/);
            assert.ok(wordsOf(await reply(page)) < 30);
        });

        await t.test('the tab gone without warning mid-reply: the reply finishes alone and is picked up on return', async () => {
            await page.evaluate(() => SillyTavern.getContext().saveSettingsDebounced());
            await sleep(2000);
            await send(page, 'Six.');
            await streamedPast(page, 'w8');
            await page.close();     // no unload handlers run: what a phone does when it throws a tab away
            await sleep(60 * 150 + 2000);
            assert.deepEqual(model.saw(), ['stream:finished'], 'the reply finished with no page anywhere');

            // The last chat used is opened again by itself, so nobody has to find the chat: the reply is picked up
            // there as soon as the model is connected again.
            page = await open();
            const told = page.waitForFunction(() => /A reply was still being written while you were away\. Picking it up\./.test(document.getElementById('toast-container')?.textContent || ''), null, { timeout: 60000 });
            await backInChat(page);
            await told;
            await page.waitForFunction(([full, before]) => { const c = SillyTavern.getContext(); const m = c.chat[before + 1]; return c.chat.length === before + 2 && m && !m.is_user && m.mes === full && !document.body.dataset.generating; }, [model.full, before], { timeout: 60000 });
            assert.deepEqual(model.saw(), ['stream:finished'], 'and the model was not asked again');
            await sleep(2500);
            const saved = await page.evaluate(async () => {
                const c = SillyTavern.getContext();
                const card = c.characters[c.characterId];
                const res = await fetch('/api/chats/get', { method: 'POST', headers: c.getRequestHeaders(), body: JSON.stringify({ ch_name: card.name, file_name: c.getCurrentChatId(), avatar_url: card.avatar }) });
                const lines = await res.json();
                return lines[lines.length - 1].mes;
            });
            assert.equal(saved, model.full, 'the reply is in the saved chat');
            assert.deepEqual(await keptNow(page), [], 'and the plugin has let go of it');
        });

        await t.test('the page reloaded by hand while a reply streams: SillyTavern stops the reply itself, and nothing stray comes back', async () => {
            await send(page, 'Seven.');
            await streamedPast(page, 'w8');
            await page.reload();
            await loaded(page);
            await sleep(1500);
            assert.match(model.saw().join(), /^stream:aborted after \d+$/, 'the model was stopped, as SillyTavern has always done on a reload');
            await backInChat(page);
            await sleep(5000);
            assert.equal(await page.evaluate(() => document.body.dataset.generating || ''), '', 'nothing is asked for again');
            assert.match(model.saw().join(), /^stream:aborted after \d+$/);
            assert.deepEqual((await keptNow(page)).filter(state => state === 'running' || state === 'done'), [], 'and no reply is left waiting');
        });

        await t.test('a reply that is not streamed, the page reloaded by hand while waiting: it carries on and is picked up', async () => {
            await setStream(page, false);
            try {
                await page.evaluate(() => SillyTavern.getContext().saveSettingsDebounced());
                await sleep(2000);
                await send(page, 'Eight.');
                await sleep(2500);
                await page.reload();
                await loaded(page);
                await backInChat(page);
                await page.waitForFunction(([full, before]) => { const c = SillyTavern.getContext(); const m = c.chat[before + 1]; return c.chat.length === before + 2 && m && !m.is_user && m.mes === full && !document.body.dataset.generating; }, [model.full, before], { timeout: 60000 });
                assert.deepEqual(model.saw(), ['whole:finished'], 'the model was asked once, and never stopped');
                await sleep(2500);
                assert.deepEqual(await keptNow(page), [], 'and the plugin has let go of it');
            } finally {
                await setStream(page, true);
                await page.evaluate(() => SillyTavern.getContext().saveSettingsDebounced());
                await sleep(1500);
            }
        });

        await t.test('the Settings screen shows it working, and the switch is kept', async () => {
            await page.click('#dwe-d .dwe-d-button');    // the app was left on the chat: Settings is a line of the D button's menu
            await page.click('#dwe-d [data-do="settings"]');
            await page.waitForSelector('#dwe-root .dwe-tab-here:has-text("Settings")');
            await page.click('#dwe-root .dwe-set-row[data-section="phone"]');    // Settings is a list of sections: this is in "Phone and controls", whose first status line it is
            await page.waitForFunction(() => /Working\. A reply, and a picture from ComfyUI, now carries on/.test(document.querySelector('.dwe-setting-status')?.textContent || ''), null, { timeout: 15000 });
            await page.click('[data-action="keep-toggle"]');
            assert.match(await page.textContent('.dwe-setting-status'), /Switched off/);
            assert.deepEqual(await page.evaluate(() => SillyTavern.getContext().extensionSettings.doomsWorldEngine.replies), { keep: false, awake: true });
            await page.click('[data-action="keep-toggle"]');
            assert.deepEqual(page.errors, [], 'no page errors');
        });

        await t.test('inside a chapter, in Doom Scroll: the page frozen and the connection lost mid-reply, and the chapter view shows the whole reply', async () => {
            // Through the app's own screens: a player character, a world, a campaign, a story, and a started chapter.
            const R = '#dwe-root ';
            await page.click(`${R}.dwe-tab:has-text("Characters")`);
            await page.click(`${R}>> text=+ New player character`);
            await page.fill(`${R}.dwe-input`, 'Jack');
            await page.keyboard.press('Enter');
            await page.waitForSelector(`${R}form.dwe-sheet`);
            await page.click(`${R}.dwe-crumb:has-text("Characters")`);
            await page.click(`${R}.dwe-tab:has-text("Worlds")`);
            for (const [button, name] of [['+ New world', 'Night City'], ['+ New campaign', 'Escrow'], ['+ New story', 'Jack']]) {
                await page.click(`${R}>> text=${button}`);
                await page.fill(`${R}.dwe-input`, name);
                if (button === '+ New story') await page.click(`${R}button[value=only]`); else await page.keyboard.press('Enter');    // a new story's form can start it as well: this makes it and stays on the campaign
                await page.click(`${R}.dwe-item-open:has-text("${name}")`);
            }
            await page.click(`${R}>> text=+ Start chapter`);
            await page.waitForSelector('form[data-action=chapter-start]');
            await page.fill('input[name=title]', 'The deal');
            await page.fill('textarea[name=opening]', 'The rain has not stopped in nine days.');
            await page.click(`${R}>> text=Start chapter`);
            await page.waitForSelector('.dwe-chapter', { timeout: 30000 });

            model.reset();
            const start = await page.evaluate(() => SillyTavern.getContext().chat.length);
            await page.fill('.dwe-ch-box', 'I knock.');
            await page.click('.dwe-ch-send');
            await page.waitForFunction((start) => { const m = SillyTavern.getContext().chat[start + 1]; return m && !m.is_user && m.mes.includes('w8'); }, start, { timeout: 30000 });
            await frozen(page, true);
            await network(page, false);
            await sleep(3000);
            await network(page, true);
            await frozen(page, false);
            await page.waitForFunction(() => document.body.dataset.generating !== 'true' && !document.querySelector('.dwe-ch-busy') && !document.querySelector('.dwe-ch-send').hidden, null, { timeout: 60000 });
            assert.equal(await page.evaluate((start) => SillyTavern.getContext().chat[start + 1].mes, start), model.full, 'SillyTavern has the whole reply');
            assert.deepEqual(model.saw(), ['stream:finished'], 'asked for once, never stopped');
            const shown = await page.evaluate(() => document.querySelector('.dwe-ch-messages > .dwe-msg:last-child').textContent.replace(/\s+/g, ' '));
            assert.ok(shown.includes(model.full), `the chapter view drew it to its end: ${shown.slice(-80)}`);
            assert.deepEqual(page.errors, [], 'no page errors');
        });
    } finally {
        await browser.close();
        await line.close();
        await st.stop();
        await model.close();
    }
});

test('in a real SillyTavern: the setup file takes Settings from "Not set up yet" to "Working"', { skip: !ST_DIR ? 'DWE_SILLYTAVERN is not set' : !chromium && 'Playwright not installed', timeout: 300000 }, async () => {
    const SETUP = 'node data/default-user/extensions/Dooms-World-Engine/server-plugin/setup.mjs';
    // SillyTavern as it comes: server plugins switched off, nothing in its plugins folder from us.
    let st = await startSillyTavern({ setUp: false });
    const { home, port } = st;
    const browser = await chromium.launch();
    try {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (e) => { if (/Dooms-World-Engine/.test(`${e.stack || e}`)) errors.push(String(e.stack || e)); });
        const settings = async () => {
            await page.waitForFunction(() => window.SillyTavern && document.getElementById('dwe-menu-open') && document.getElementById('send_textarea'), null, { timeout: 120000 });
            for (let i = 0; i < 5; i += 1) {      // the first-run welcome and the like
                const ok = page.locator('dialog[open] .popup-button-ok');
                if (!(await ok.count())) break;
                await ok.first().click().catch(() => {});
                await sleep(400);
            }
            await page.evaluate(() => document.getElementById('dwe-menu-open').click());
            await page.waitForSelector('#dwe-root');
            await page.click('#dwe-root .dwe-tab:has-text("Settings")');
            await page.click('#dwe-root .dwe-set-row[data-section="phone"]');    // the section the phone-lock fix is in; its status line is the first on that page
        };
        const status = () => page.textContent('.dwe-setting-status');

        await page.goto(`http://127.0.0.1:${port}`);
        await settings();
        await page.waitForFunction(() => /Not set up yet/.test(document.querySelector('.dwe-setting-status')?.textContent || ''), null, { timeout: 15000 });
        // Settings has asked SillyTavern where the extension is, and names the one file to run.
        await page.waitForFunction(() => /go to data\/default-user\/extensions\/Dooms-World-Engine\/server-plugin\./.test(document.querySelector('.dwe-steps')?.textContent || ''), null, { timeout: 15000 });
        assert.equal(await page.textContent('.dwe-command'), SETUP);
        assert.match(await page.textContent('.dwe-steps'), /double-click setup-windows\.bat/);
        await page.click('[data-action="setup-copy"]');
        await page.waitForFunction(() => document.querySelector('[data-action="setup-copy"]')?.textContent === 'Copied', null, { timeout: 5000 });
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), SETUP, 'Copy put the command on the clipboard');
        // Asking again changes nothing: only the setup on the computer does.
        await page.click('[data-action="keep-check"]');
        await page.waitForFunction(() => !document.querySelector('[data-action="keep-check"]')?.disabled, null, { timeout: 15000 });
        assert.match(await status(), /Not set up yet/);

        assert.deepEqual(errors, [], 'no page errors before the setup');

        // The person closes SillyTavern and runs the file from where the install put it.
        await st.stop({ keep: true });
        const from = path.join(home, 'data', 'default-user', 'extensions', 'Dooms-World-Engine', 'server-plugin');
        const said = runSetup(home, from);
        assert.match(said, /Copied the server part into the plugins folder|Brought the server part in the plugins folder up to date/);
        assert.match(said, /Switched server plugins on in config\.yaml/);
        assert.match(said, /Done\. Close SillyTavern and start it again, then reload its page\./);
        assert.equal(existsSync(path.join(home, 'config.yaml.before-dooms-world-engine')), true, 'the config as it was is kept');

        // Started again, and the page reloaded: SillyTavern read the changed config and loaded the server part.
        st = await startSillyTavern({ home, port, setUp: false });
        assert.match(st.output(), /\[Dooms World Engine\] server plugin ready/);
        errors.length = 0;      // while SillyTavern was closed, its own page's requests failed, as they do without this extension
        await page.reload();
        await settings();
        await page.waitForFunction(() => /Working\. A reply, and a picture from ComfyUI, now carries on/.test(document.querySelector('.dwe-setting-status')?.textContent || ''), null, { timeout: 15000 });
        assert.equal(await page.locator('.dwe-steps').count(), 0, 'the steps are gone once it works');
        assert.deepEqual(errors, [], 'no page errors');

        // Run once more, as after an update: nothing left to do.
        const again = runSetup(home, from);
        assert.match(again, /already in the plugins folder, and up to date\./);
        assert.match(again, /Server plugins were already switched on/);
    } finally {
        await browser.close();
        await st.stop();
    }
});

test('in a real SillyTavern: the server part reads a line with the key SillyTavern keeps, and the page never sees the key', { skip: !ST_DIR ? 'DWE_SILLYTAVERN is not set' : !chromium && 'Playwright not installed', timeout: 300000 }, async () => {
    const http = (await import('node:http')).default;
    // Google and OpenRouter, stood in for on this machine: no real service is asked, and no key leaves it.
    const asked = [];
    const pcm = Buffer.from(new Int16Array(2400).map((_, i) => Math.round(Math.sin(i / 12) * 6000)).buffer);
    const outside = http.createServer((req, res) => {
        const chunks = [];
        req.on('data', c => chunks.push(c));
        req.on('end', () => {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            asked.push({ host: req.headers['x-test-host'], url: req.url, key: req.headers['x-goog-api-key'] || req.headers.authorization || '', body });
            if (req.headers['x-test-host'] === 'openrouter.ai') { res.writeHead(200, { 'Content-Type': 'audio/pcm;rate=24000' }); res.end(pcm); return; }
            if (body.generationConfig.speechConfig.voiceConfig.voice === 'voice_unknown') { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: { code: 400, message: 'Voice voice_unknown does not exist in this project.' } })); return; }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm.toString('base64') } }] } }] }));
        });
    });
    await new Promise(resolve => outside.listen(0, '127.0.0.1', resolve));
    const st = await startSillyTavern({ nodeArgs: ['--require', path.join(ROOT, 'test', 'helpers', 'voiceHosts.cjs')], env: { DWE_TEST_VOICE_STANDIN: `http://127.0.0.1:${outside.address().port}` } });
    const browser = await chromium.launch();
    const GOOGLE_KEY = 'google-test-key-000111';
    const ROUTER_KEY = 'openrouter-test-key-000222';
    try {
        const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
        const errors = [];
        page.on('pageerror', (e) => { if (/Dooms-World-Engine/.test(`${e.stack || e}`)) errors.push(String(e.stack || e)); });
        await page.goto(`http://127.0.0.1:${st.port}`);
        await page.waitForFunction(() => window.SillyTavern && document.getElementById('dwe-menu-open') && document.getElementById('send_textarea'), null, { timeout: 120000 });
        for (let i = 0; i < 5; i += 1) {      // the first-run welcome and the like
            const ok = page.locator('dialog[open] .popup-button-ok');
            if (!(await ok.count())) break;
            await ok.first().click().catch(() => {});
            await sleep(400);
        }
        /** Asks a route of SillyTavern's from its own page, as the extension does. */
        const ask = (where, body) => page.evaluate(async ({ where, body }) => {
            const res = await fetch(where, { method: body ? 'POST' : 'GET', headers: SillyTavern.getContext().getRequestHeaders(), ...(body ? { body: JSON.stringify(body) } : {}) });
            const type = res.headers.get('content-type') || '';
            const bytes = new Uint8Array(await res.arrayBuffer());
            return { status: res.status, type, mark: res.headers.get('x-dwe'), size: bytes.length, head: String.fromCharCode(...bytes.slice(0, 4)), text: /json/.test(type) ? new TextDecoder().decode(bytes) : '' };
        }, { where, body });
        const PART = '/api/plugins/dooms-world-engine';
        const line = { service: 'custom', voice: 'voice_abc123', model: 'gemini-3.8-flash-lite-tts', text: 'Stay close, and keep your voice down.', note: 'low and unhurried' };

        const status = await ask(`${PART}/status`);
        assert.equal(JSON.parse(status.text).voices, 1, 'the server part says it has the voice route');

        // No key in SillyTavern yet: nothing is asked of anyone.
        const noKey = await ask(`${PART}/voice/speak`, line);
        assert.deepEqual([noKey.status, noKey.mark, JSON.parse(noKey.text)], [400, '1', { error: 'no-key' }]);
        assert.equal(asked.length, 0);

        // SillyTavern is handed a Google key, the way Settings hands it one, and keeps it in its own secrets.
        assert.equal((await ask('/api/secrets/write', { key: 'api_key_makersuite', value: GOOGLE_KEY, label: 'Dooms World Engine' })).status, 200);
        const sound = await ask(`${PART}/voice/speak`, line);
        assert.deepEqual([sound.status, sound.type, sound.mark, sound.head], [200, 'audio/wav', '1', 'RIFF']);
        assert.equal(sound.size, 44 + pcm.length);
        assert.deepEqual(asked[0], {
            host: 'generativelanguage.googleapis.com', url: '/v1beta/models/gemini-3.8-flash-lite-tts:generateContent', key: GOOGLE_KEY,
            body: { contents: [{ role: 'user', parts: [{ text: line.text, speech_metadata: { style: 'low and unhurried' } }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { voice: 'voice_abc123' } } } },
        }, 'Google is asked for the voice by its own id, with the key SillyTavern keeps');

        // A voice Google doesn't know with this key is said to be that.
        const unknown = await ask(`${PART}/voice/speak`, { ...line, voice: 'voice_unknown' });
        assert.deepEqual([unknown.status, JSON.parse(unknown.text).error], [424, 'no-voice']);

        // OpenRouter, with its own key from SillyTavern's secrets.
        assert.equal(JSON.parse((await ask(`${PART}/voice/speak`, { ...line, service: 'openrouter', voice: 'Kore' })).text).error, 'no-key');
        await ask('/api/secrets/write', { key: 'api_key_openrouter', value: ROUTER_KEY, label: 'Dooms World Engine' });
        const routed = await ask(`${PART}/voice/speak`, { ...line, service: 'openrouter', voice: 'Kore' });
        assert.deepEqual([routed.status, routed.type, routed.head, routed.size], [200, 'audio/wav', 'RIFF', 44 + pcm.length], 'raw sound comes back wrapped as a WAV');
        const last = asked[asked.length - 1];
        assert.deepEqual(last, { host: 'openrouter.ai', url: '/api/v1/audio/speech', key: `Bearer ${ROUTER_KEY}`, body: { model: 'google/gemini-3.8-flash-lite-tts', input: line.text, voice: 'Kore', response_format: 'wav', instructions: 'low and unhurried' } });

        // The keys are in SillyTavern's secrets and nowhere the page or the extension can see.
        const secrets = await readFile(path.join(st.home, 'data', 'default-user', 'secrets.json'), 'utf8');
        assert.ok(secrets.includes(GOOGLE_KEY) && secrets.includes(ROUTER_KEY));
        const settingsFile = await readFile(path.join(st.home, 'data', 'default-user', 'settings.json'), 'utf8');
        assert.ok(!settingsFile.includes(GOOGLE_KEY) && !settingsFile.includes(ROUTER_KEY), 'not in the settings');
        assert.ok(!st.output().includes(GOOGLE_KEY) && !st.output().includes(ROUTER_KEY), 'not in what SillyTavern printed');

        // Settings says how things stand: reading aloud switched on, both services connected, the voices made in DES playable.
        await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        await page.waitForSelector('#dwe-root');
        await page.click('#dwe-root .dwe-tab:has-text("Settings")');
        await page.click('#dwe-root .dwe-set-row[data-section="voice"]');
        await page.click('[data-action="voice-toggle"]');
        await page.waitForFunction(() => /can be played/.test(document.querySelector('[data-voice-made]')?.textContent || ''), null, { timeout: 15000 });
        const shown = await page.textContent('.dwe-voice-setting');
        assert.match(shown, /Connected\. SillyTavern has a Google AI Studio key/);
        assert.match(shown, /Connected\. OpenRouter can read Google's standard voices/);
        assert.ok(!shown.includes(GOOGLE_KEY) && !shown.includes(ROUTER_KEY));
        assert.equal(await page.evaluate((keys) => keys.some(k => document.documentElement.innerHTML.includes(k) || JSON.stringify(SillyTavern.getContext().extensionSettings).includes(k)), [GOOGLE_KEY, ROUTER_KEY]), false, 'the page holds neither key');
        await page.locator('.dwe-voice-setting').screenshot({ path: path.join(ROOT, 'test', 'out-voice-st-server-part.png') });
        assert.deepEqual(errors, [], 'no page errors');
    } finally {
        await browser.close();
        await st.stop();
        await new Promise(resolve => { outside.closeAllConnections(); outside.close(resolve); });
    }
});

/** A ComfyUI that takes `ms` to draw: /prompt, /history, /view, /interrupt, as SillyTavern's route asks them. */
async function startSlowComfy(ms) {
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
    const jobs = new Map();
    const seen = { prompts: 0, interrupts: 0 };
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://comfy');
        if (req.method === 'POST' && url.pathname === '/prompt') {
            req.resume();
            seen.prompts += 1;
            const id = `job-${seen.prompts}`;
            jobs.set(id, Date.now());
            res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ prompt_id: id }));
            return;
        }
        if (req.method === 'POST' && url.pathname === '/interrupt') { req.resume(); seen.interrupts += 1; res.end('{}'); return; }
        const job = url.pathname.match(/^\/history\/(.+)$/);
        if (job) {
            const id = job[1];
            const done = jobs.has(id) && Date.now() - jobs.get(id) >= ms;
            res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(done ? { [id]: { status: { status_str: 'success' }, outputs: { 9: { images: [{ filename: 'made.png', subfolder: '', type: 'output' }] } } } } : {}));
            return;
        }
        if (url.pathname === '/view') { res.writeHead(200, { 'Content-Type': 'image/png' }).end(PNG); return; }
        res.writeHead(404).end();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return { url: `http://127.0.0.1:${server.address().port}`, seen, png: PNG.toString('base64'), close: () => new Promise(resolve => server.close(resolve)) };
}

/**
 * A tunnel as Cloudflare's behaves: a request SillyTavern has not begun to
 * answer within `patience` ms is answered with the tunnel's own 524 page,
 * and its connection to SillyTavern is closed.
 */
async function startTunnel(toPort, patience) {
    const PAGE = '<!DOCTYPE html><html><head><title>trycloudflare.com | 524: A timeout occurred</title></head><body>A timeout occurred</body></html>';
    const server = http.createServer((req, res) => {
        const up = http.request({ host: '127.0.0.1', port: toPort, path: req.url, method: req.method, headers: req.headers, agent: false }, (answer) => {
            clearTimeout(timer);
            res.writeHead(answer.statusCode, answer.headers);
            answer.pipe(res);
        });
        const timer = setTimeout(() => { up.destroy(); if (!res.headersSent) res.writeHead(524, { 'Content-Type': 'text/html' }).end(PAGE); }, patience);
        up.on('error', () => { clearTimeout(timer); if (!res.headersSent) res.writeHead(502).end(); });
        res.on('close', () => { clearTimeout(timer); up.destroy(); });
        req.pipe(up);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return { port: server.address().port, close: () => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }) };
}

test('in a real SillyTavern: a ComfyUI picture that outlasts the tunnel\'s patience still arrives, and without the server part the tunnel\'s page is put into words', { skip: !ST_DIR ? 'DWE_SILLYTAVERN is not set' : !chromium && 'Playwright not installed', timeout: 300000 }, async () => {
    const comfy = await startSlowComfy(4000);
    const st = await startSillyTavern();
    const tunnel = await startTunnel(st.port, 1500);
    const browser = await chromium.launch();
    try {
        const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
        await page.goto(`http://127.0.0.1:${tunnel.port}`);
        await page.waitForFunction(() => window.SillyTavern && document.getElementById('dwe-menu-open'), null, { timeout: 120000 });
        // SillyTavern's own ComfyUI route, asked as its Image Generation extension asks it: through the page's fetch, which is ours.
        const draw = (url) => page.evaluate(async (url) => {
            const res = await fetch('/api/sd/comfy/generate', { method: 'POST', headers: SillyTavern.getContext().getRequestHeaders(), body: JSON.stringify({ url, prompt: JSON.stringify({ 1: { class_type: 'KSampler', inputs: {} } }) }) });
            return { status: res.status, text: await res.text() };
        }, url);
        await page.waitForFunction(async () => (await (await fetch('/api/plugins/dooms-world-engine/status', { headers: SillyTavern.getContext().getRequestHeaders() })).json()).pictures >= 1, null, { timeout: 30000 });

        const kept = await draw(comfy.url);
        assert.equal(kept.status, 200, kept.text.slice(0, 300));
        assert.deepEqual(JSON.parse(kept.text), { format: 'png', data: comfy.png }, 'the picture, whole, though it took longer than the tunnel waits');
        assert.equal(comfy.seen.prompts, 1, 'ComfyUI was asked once');
        assert.equal(comfy.seen.interrupts, 0, 'and never told to stop');

        // The person switches the phone-lock fix off: the picture goes the usual way, and the tunnel gives up on it.
        await page.evaluate(() => { const all = SillyTavern.getContext().extensionSettings; const s = (all.doomsWorldEngine ||= {}); s.replies = { ...(s.replies || {}), keep: false }; });
        const cut = await draw(comfy.url);
        assert.equal(cut.status, 524);
        assert.match(cut.text, /gave up waiting before the picture was done \(status 524; a Cloudflare tunnel gives up after 100 seconds\)/);
        assert.doesNotMatch(cut.text, /<|DOCTYPE/, 'never the tunnel\'s page');
        await sleep(500);
        assert.equal(comfy.seen.interrupts, 1, 'SillyTavern stopped ComfyUI when the tunnel let go, which is why the server part is needed');
    } finally {
        await browser.close();
        await tunnel.close();
        await st.stop();
        await comfy.close();
    }
});
