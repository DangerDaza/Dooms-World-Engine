import test from 'node:test';
import assert from 'node:assert/strict';
import { renderSettings } from '../src/settingsScreens.js';
import { renderScreen } from '../src/screens.js';
import { makeSettings } from '../src/settings.js';
import { normalizePrefs, makeReplies } from '../src/replies.js';

const parts = { tabs: (here) => `<nav data-here="${here}"></nav>`, header: (title, sub, crumbs) => `<header>${title}${crumbs}</header>` };
const view = (state, on = true, awake = { on: true, supported: true }) => ({ replies: { keep: { on, state }, awake }, checking: false });
const PHONE = { route: { level: 'settings', section: 'phone' } };    // the section these settings are in (src/settingsSections.js)

test('the Settings screen says where replies stand, and what to do about it', () => {
    const ready = renderSettings(view('ready'), parts, PHONE);
    assert.match(ready, /Working\. A reply, and a picture from ComfyUI, now carries on/);
    assert.match(ready, /data-action="keep-toggle">Switch off/);
    assert.ok(!ready.includes('config.yaml'), 'no setup steps once it works');
    assert.ok(!ready.includes('keep-check'));

    const before = renderSettings({ replies: { keep: { on: true, state: 'ready', pictures: false }, awake: { on: true, supported: true } }, checking: false }, parts, PHONE);
    assert.match(before, /Working for replies\. Pictures from ComfyUI are not kept going yet[\s\S]*run the setup again/);
    assert.match(before, /setup-windows\.bat/, 'with the steps to do it');

    const missing = renderSettings(view('missing'), parts, PHONE);
    assert.match(missing, /Not set up yet/);
    assert.match(missing, /enableServerPlugins: true/);
    assert.match(missing, /server-plugin\/dooms-world-engine\.mjs/);
    assert.match(missing, /Close SillyTavern and start it again, then reload this page/);
    assert.match(missing, /data-action="keep-check">Check again/);

    assert.match(renderSettings(view('old'), parts, PHONE), /don&#39;t match[\s\S]*Run the setup again[\s\S]*setup-windows\.bat/);
    assert.match(renderSettings(view('broken'), parts, PHONE), /could not reach SillyTavern from the inside/);
    assert.match(renderSettings(view('unknown'), parts, PHONE), /could not be asked[\s\S]*Check again/);

    const off = renderSettings(view('ready', false), parts, PHONE);
    assert.match(off, /Switched off\. Replies are sent the way SillyTavern always sends them/);
    assert.match(off, /data-action="keep-toggle">Switch on/);

    assert.match(renderSettings({ ...view('missing'), checking: true }, parts, PHONE), /disabled>Checking…/);
});

test('the setup steps name one file to run, exactly where it is once that is known', () => {
    // Before SillyTavern has said where the extension is: both places it can be.
    const unsure = renderSettings(view('missing'), parts, PHONE);
    assert.match(unsure, /This page can&#39;t do it for you|This page can't do it for you/);
    assert.match(unsure, /data\/default-user\/extensions\/Dooms-World-Engine\/server-plugin<\/code> \(or <code>public\/scripts\/extensions\/third-party\/Dooms-World-Engine\/server-plugin/);
    assert.match(unsure, /double-click <code>setup-windows\.bat<\/code>/);
    assert.match(unsure, /node data\/default-user\/extensions\/Dooms-World-Engine\/server-plugin\/setup\.mjs/);
    assert.ok(!unsure.includes('setup-copy'), 'a guessed command is not offered for copying');
    assert.match(unsure, /<details[\s\S]*Do it by hand instead[\s\S]*enableServerPlugins: true[\s\S]*<\/details>/);

    const setup = { place: 'data/dazia/extensions/Dooms-World-Engine', command: 'node data/dazia/extensions/Dooms-World-Engine/server-plugin/setup.mjs', canCopy: true, copied: false };
    const sure = renderSettings({ ...view('missing'), setup }, parts, PHONE);
    assert.match(sure, /go to <code>data\/dazia\/extensions\/Dooms-World-Engine\/server-plugin<\/code>\./);
    assert.ok(!sure.includes('default-user'));
    assert.match(sure, /<code class="dwe-command">node data\/dazia\/extensions\/Dooms-World-Engine\/server-plugin\/setup\.mjs<\/code> <button type="button" class="dwe-btn" data-action="setup-copy">Copy<\/button>/);
    assert.match(renderSettings({ ...view('missing'), setup: { ...setup, copied: true } }, parts, PHONE), /data-action="setup-copy">Copied</);
    assert.ok(!renderSettings({ ...view('missing'), setup: { ...setup, canCopy: false } }, parts, PHONE).includes('setup-copy'), 'no Copy button where the browser can\'t copy');
    assert.match(renderSettings({ ...view('old'), setup }, parts, PHONE), /data\/dazia\/extensions/);
    assert.ok(!renderSettings({ ...view('ready'), setup }, parts, PHONE).includes('setup.mjs'), 'nothing to set up once it works');
    assert.match(renderSettings({ ...view('missing'), setup: { place: '<b>', command: 'node <b>', canCopy: true, copied: false } }, parts, PHONE), /&lt;b&gt;/);
});

test('the screen-awake switch is only offered where the browser allows it', () => {
    assert.match(renderSettings(view('ready'), parts, PHONE), /The screen stays awake while a reply is being written[\s\S]*data-action="awake-toggle">Switch off/);
    assert.match(renderSettings(view('ready', true, { on: false, supported: true }), parts, PHONE), /may lock itself[\s\S]*data-action="awake-toggle">Switch on/);
    const none = renderSettings(view('ready', true, { on: true, supported: false }), parts, PHONE);
    assert.match(none, /doesn't let a page keep the screen awake here/);
    assert.ok(!none.includes('awake-toggle'));
});

test('Settings is a top-level tab, and says so plainly outside SillyTavern', () => {
    const html = renderScreen({ level: 'settings', section: 'phone' }, { settings: view('ready') });
    assert.match(html, /dwe-tab-here[^>]*>Settings/);
    assert.match(html, /Replies when the phone locks/);
    assert.match(renderScreen({ level: 'settings' }, { settings: view('ready') }), /dwe-tab-here[^>]*>Settings/);
    assert.match(renderScreen({ level: 'worlds' }, {}), /data-route="[^"]*settings[^"]*">Settings/);
    assert.match(renderScreen({ level: 'settings', section: 'phone' }, { settings: { replies: null } }), /only there inside SillyTavern/);
    assert.match(renderScreen({ level: 'settings', section: 'phone' }, {}), /only there inside SillyTavern/);
    assert.match(renderScreen({ level: 'settings' }, {}), /only there inside SillyTavern/, 'and so does the section a wide screen shows beside the list');
});

test('who is speaking: Settings offers the three ways, and picking one is taken up at once', () => {
    let chosen = 'both';
    const picked = [];
    const settings = makeSettings({ replies: null, marking: { view: () => ({ chosen }), set: (way) => { chosen = way; picked.push(way); } } });
    assert.deepEqual(settings.view().marking, { chosen: 'both' });
    const html = renderScreen({ level: 'settings', section: 'cast-chat' }, { settings: settings.view() });
    assert.match(html, /<h2 class="dwe-h2">Who is speaking<\/h2>/);
    assert.deepEqual([...html.matchAll(/name="marking" value="(\w+)" data-action="setting-marking"( checked)?/g)].map(m => [m[1], !!m[2]]), [['names', false], ['colours', false], ['both', true]]);
    assert.match(html, /<strong>By name<\/strong>[\s\S]*<strong>By colour<\/strong>[\s\S]*<strong>Both<\/strong>/);
    assert.match(html, /A chapter's options have the same choice\./);

    let draws = 0;
    const draw = () => { draws += 1; };
    const box = (value, checked = true, action = 'setting-marking') => ({ value, checked, dataset: { action } });
    assert.equal(settings.change(box('colours'), draw), true);
    assert.deepEqual([picked, chosen, draws], [['colours'], 'colours', 1]);
    assert.match(renderScreen({ level: 'settings', section: 'cast-chat' }, { settings: settings.view() }), /value="colours" data-action="setting-marking" checked/);
    assert.equal(settings.change(box('both', false), draw), true, 'the box that was left is this screen\'s too');
    assert.deepEqual([picked.length, draws], [1, 1], 'but it changes nothing');
    assert.equal(settings.change(box('names', true, 'chapter-marking'), draw), false, 'the chapter\'s own options are not this screen\'s');
    assert.equal(makeSettings({ replies: null }).change(box('names'), draw), false, 'no such section where there is nothing to choose');
    assert.ok(!renderScreen({ level: 'settings', section: 'cast-chat' }, { settings: makeSettings({ replies: null }).view() }).includes('Who is speaking'));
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
    assert.deepEqual(none.view(), { replies: null, checking: false, setup: null });
});

test('opening Settings finds where the setup file is, and Copy copies its command', async () => {
    const replies = { view: () => ({ keep: { on: true, state: 'missing' }, awake: { on: true, supported: true } }), async recheck() {} };
    const did = [];
    let found = false;
    const setup = {
        view: () => ({ place: found ? 'data/dazia/extensions/Dooms-World-Engine' : '', command: found ? 'node x' : '', canCopy: true, copied: did.includes('copy') }),
        async find() { did.push('find'); found = true; },
        async copy() { did.push('copy'); return true; },
    };
    const settings = makeSettings({ replies, setup });
    let draws = 0;
    const draw = () => { draws += 1; };
    assert.equal(settings.view().setup.place, '');
    settings.entered(draw);
    await new Promise(r => setTimeout(r, 0));
    assert.deepEqual(did, ['find']);
    assert.equal(settings.view().setup.place, 'data/dazia/extensions/Dooms-World-Engine');
    const before = draws;
    assert.equal(settings.click('setup-copy', draw), true);
    await new Promise(r => setTimeout(r, 0));
    assert.deepEqual(did, ['find', 'copy']);
    assert.equal(draws, before + 1, 'drawn again, to say Copied');
    assert.equal(settings.view().setup.copied, true);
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
    assert.deepEqual(replies.view(), { keep: { on: true, state: 'missing', pictures: false }, awake: { on: true, supported: true } });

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
