import test from 'node:test';
import assert from 'node:assert/strict';
import { renderSettings } from '../src/settingsScreens.js';
import { renderScreen } from '../src/screens.js';
import { makeSettings } from '../src/settings.js';
import { normalizePrefs, makeReplies } from '../src/replies.js';

const parts = { tabs: (here) => `<nav data-here="${here}"></nav>`, header: (title, sub, crumbs) => `<header>${title}${crumbs}</header>` };
const view = (state, on = true, awake = { on: true, supported: true }) => ({ replies: { keep: { on, state }, awake }, checking: false });

test('the Settings screen says where replies stand, and what to do about it', () => {
    const ready = renderSettings(view('ready'), parts);
    assert.match(ready, /Working\. A reply now carries on/);
    assert.match(ready, /data-action="keep-toggle">Switch off/);
    assert.ok(!ready.includes('config.yaml'), 'no setup steps once it works');
    assert.ok(!ready.includes('keep-check'));

    const missing = renderSettings(view('missing'), parts);
    assert.match(missing, /Not set up yet/);
    assert.match(missing, /enableServerPlugins: true/);
    assert.match(missing, /server-plugin\/dooms-world-engine\.mjs/);
    assert.match(missing, /Restart SillyTavern, then reload this page/);
    assert.match(missing, /data-action="keep-check">Check again/);

    assert.match(renderSettings(view('old'), parts), /don&#39;t match[\s\S]*Copy the file again/);
    assert.match(renderSettings(view('broken'), parts), /could not reach SillyTavern from the inside/);
    assert.match(renderSettings(view('unknown'), parts), /could not be asked[\s\S]*Check again/);

    const off = renderSettings(view('ready', false), parts);
    assert.match(off, /Switched off\. Replies are sent the way SillyTavern always sends them/);
    assert.match(off, /data-action="keep-toggle">Switch on/);

    assert.match(renderSettings({ ...view('missing'), checking: true }, parts), /disabled>Checking…/);
});

test('the screen-awake switch is only offered where the browser allows it', () => {
    assert.match(renderSettings(view('ready'), parts), /The screen stays awake while a reply is being written[\s\S]*data-action="awake-toggle">Switch off/);
    assert.match(renderSettings(view('ready', true, { on: false, supported: true }), parts), /may lock itself[\s\S]*data-action="awake-toggle">Switch on/);
    const none = renderSettings(view('ready', true, { on: true, supported: false }), parts);
    assert.match(none, /doesn't let a page keep the screen awake here/);
    assert.ok(!none.includes('awake-toggle'));
});

test('Settings is a top-level tab, and says so plainly outside SillyTavern', () => {
    const html = renderScreen({ level: 'settings' }, { settings: view('ready') });
    assert.match(html, /dwe-tab-here[^>]*>Settings/);
    assert.match(html, /Replies when the phone locks/);
    assert.match(renderScreen({ level: 'worlds' }, {}), /data-route="[^"]*settings[^"]*">Settings/);
    assert.match(renderScreen({ level: 'settings' }, { settings: { replies: null } }), /only there inside SillyTavern/);
    assert.match(renderScreen({ level: 'settings' }, {}), /only there inside SillyTavern/);
});

test('the Settings buttons flip the switches and check again', async () => {
    const calls = [];
    let state = 'missing';
    const prefs = { keep: true, awake: true };
    const replies = {
        view: () => ({ keep: { on: prefs.keep, state }, awake: { on: prefs.awake, supported: true } }),
        setKeep(on) { prefs.keep = on; calls.push(`keep:${on}`); },
        setAwake(on) { prefs.awake = on; calls.push(`awake:${on}`); },
        async recheck() { calls.push('recheck'); state = 'ready'; },
    };
    const settings = makeSettings({ replies });
    let draws = 0;
    const draw = () => { draws += 1; };
    assert.equal(settings.click('keep-toggle', draw), true);
    assert.equal(settings.click('awake-toggle', draw), true);
    assert.equal(settings.click('awake-toggle', draw), true);
    assert.deepEqual(calls, ['keep:false', 'awake:false', 'awake:true']);
    assert.equal(draws, 3);
    assert.equal(settings.click('char-save', draw), false, 'other screens\' buttons are not its business');

    settings.click('keep-check', draw);
    assert.equal(settings.view().checking, true);
    await new Promise(r => setTimeout(r, 0));
    assert.equal(settings.view().checking, false);
    assert.equal(settings.view().replies.keep.state, 'ready');
    assert.equal(draws, 5, 'drawn when the check starts and when it ends');

    const none = makeSettings({ replies: null });
    assert.equal(none.click('keep-toggle', draw), false);
    assert.deepEqual(none.view(), { replies: null, checking: false });
});

test('both switches are on unless switched off', () => {
    assert.deepEqual(normalizePrefs(undefined), { keep: true, awake: true });
    assert.deepEqual(normalizePrefs({ keep: false }), { keep: false, awake: true });
    assert.deepEqual(normalizePrefs({ keep: 'yes', awake: false, extra: 1 }), { keep: true, awake: false });
});

test('put together: the page\'s fetch is replaced, events are wired, and the switches are kept', async () => {
    const handlers = {};
    const st = {
        headers: () => ({}),
        onGeneration(name, fn) { (handlers[name] = handlers[name] || []).push(fn); },
        onChatChanged(fn) { handlers.chat = [fn]; },
        chatNow: () => ({ key: '', messages: [], group: false }),
        api: () => 'openai', connected: () => true, async generate() {},
    };
    let saved;
    let installed = null;
    const asked = [];
    const locks = [];
    const page = {
        fetch: async (input) => { asked.push(String(input)); return new Response('{}', { status: 404 }); },
        setFetch(fn) { installed = fn; },
        origin: 'https://st.example',
        wakeLock: { async request() { const l = { released: false, addEventListener() {}, async release() { this.released = true; } }; locks.push(l); return l; } },
        visible: () => true,
        onBack(fn) { page.back = fn; },
        browserId: () => 'b1',
        tabId: () => 't1',
        typing: () => false,
    };
    const replies = makeReplies({ st, page, prefs: { get: () => saved, set(v) { saved = v; } }, log: { log() {}, warn() {}, debug() {} } });
    assert.equal(typeof installed, 'function');
    await new Promise(r => setTimeout(r, 5));
    assert.ok(asked.some(a => a.endsWith('/api/plugins/dooms-world-engine/status')), 'the plugin is looked for at startup');
    assert.deepEqual(replies.view(), { keep: { on: true, state: 'missing' }, awake: { on: true, supported: true } });

    for (const fn of handlers.started) fn('normal', {}, false);
    await new Promise(r => setTimeout(r, 0));
    assert.equal(locks.length, 0, 'not yet: a reply that is started and never sent has no end to let the screen go at');
    for (const fn of handlers.afterData) fn({}, false);
    await new Promise(r => setTimeout(r, 0));
    assert.equal(locks.length, 1, 'the screen is held from when the request leaves');
    for (const fn of handlers.ended) fn();
    assert.equal(locks[0].released, true);
    for (const fn of handlers.started) fn('normal', {}, true);
    for (const fn of handlers.afterData) fn({}, true);
    await new Promise(r => setTimeout(r, 0));
    assert.equal(locks.length, 1, 'not for a dry run');

    replies.setKeep(false);
    replies.setAwake(false);
    assert.deepEqual(saved, { keep: false, awake: false });
    assert.equal(replies.view().keep.on, false);
    page.back();    // nothing to wake; must not throw
});
