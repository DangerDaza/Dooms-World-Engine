/**
 * Settings as a list of sections (src/settingsSections.js, and the frame
 * in src/settingsScreens.js): the eight sections, what each row says,
 * which section holds which setting, and what opening a section asks
 * after. Pure: no browser.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS_SECTIONS, FIRST_SECTION, sectionOf, sectionRoute, sectionById, statusOf, sectionList } from '../src/settingsSections.js';
import { renderSettings } from '../src/settingsScreens.js';
import { renderScreen } from '../src/screens.js';
import { makeSettings } from '../src/settings.js';
import { normalizeImagePrefs } from '../src/imageGen.js';
import { normalizeRules } from '../src/dice.js';

const IDS = ['look', 'cast-chat', 'play', 'narrator', 'images', 'voice', 'phone', 'data'];
const at = (section) => ({ route: sectionRoute(section) });
const parts = {
    tabs: (here) => `<nav class="tabs" data-here="${here}"></nav>`,
    header: (title, sub, nav) => `<header><h1>${title}</h1>${nav}</header>`,
    crumbs: (list) => `<nav class="crumbs">${list.map(c => (c.to ? `[${c.label}:${JSON.stringify(c.to)}]` : `(${c.label})`)).join('')}</nav>`,
};

const images = (prefs = {}) => ({
    prefs: normalizeImagePrefs(prefs), facts: { sdReady: true, sdService: '' }, canWrite: true, workflows: null, listing: false, listFailed: false,
    test: null, paste: { open: false, name: '', text: '', error: '', busy: false }, sample: { url: '', error: '', note: '' }, job: null, made: null, flaw: null, now: 0,
});

/** A view with every part Settings can be handed, as src/settings.js `view()` answers it. */
const full = (over = {}) => ({
    replies: { keep: { on: true, state: 'ready' }, awake: { on: true, supported: true } }, checking: false, setup: null,
    accent: { chosen: 'crimson', choices: [{ id: 'gold', name: 'Gold' }, { id: 'crimson', name: 'Crimson' }] },
    dButton: { on: true, side: 'right' },
    ownScreen: true,
    marking: { chosen: 'both' },
    look: { chosen: 'rows' },
    personality: { on: true, quotes: 5, least: 1, most: 12 },
    tracker: { on: true, fields: { scene: [], person: [] } },
    items: { on: false, narrator: true, notices: true, packSlots: 12, stashSlots: 24, packSizes: [12], stashSizes: [24] },
    dice: { rules: normalizeRules({}), stats: 3 },
    limits: { on: true, total: 55, context: 8000, rows: [] },
    voice: { on: false, ready: {}, checked: false, reachable: false },
    gestures: { knock: true, swipes: true },
    images: images({ source: 'comfy', comfy: { workflow: 'Moss.json' } }),
    oldBooks: { done: true, backup: true, books: 3, at: 0, asking: false, busy: false, removed: null, failed: false },
    ...over,
});
const memory = { view: { on: true, every: 6, read: 12, running: false, last: null, chapter: null, left: 0 }, ui: {} };

test('Settings has eight sections, and a route names one of them or the list', () => {
    assert.deepEqual(SETTINGS_SECTIONS.map(s => s.id), IDS);
    assert.deepEqual(SETTINGS_SECTIONS.map(s => s.name), ['Look', 'Doom Scroll', 'Playing a chapter', 'What the narrator is told', 'Image generation', 'Reading aloud', 'Phone and controls', 'Your data']);
    assert.ok(SETTINGS_SECTIONS.every(s => s.about && /\.$/.test(s.about)), 'each says what it is, in a sentence');
    assert.equal(FIRST_SECTION, 'look');
    assert.equal(sectionById('voice').name, 'Reading aloud');
    assert.equal(sectionById('nope'), null);

    assert.equal(sectionOf({ level: 'settings' }), '');
    assert.equal(sectionOf({ level: 'settings', section: 'images' }), 'images');
    assert.equal(sectionOf({ level: 'settings', section: 'gone' }), '', 'a section that is not one is the list');
    assert.equal(sectionOf({ level: 'characters', section: 'images' }), '');
    assert.equal(sectionOf(null), '');
    assert.deepEqual(sectionRoute('play'), { level: 'settings', section: 'play' });
    assert.deepEqual(sectionRoute(''), { level: 'settings' });
});

test('each row says how its section stands, in a few words', () => {
    const v = full();
    assert.equal(statusOf('look', v), 'Crimson accent');
    assert.equal(statusOf('cast-chat', v), 'Speakers marked by name and colour, in rows');
    assert.equal(statusOf('cast-chat', full({ marking: { chosen: 'names' }, look: { chosen: 'cards' } })), 'Speakers marked by name, in cards');
    assert.equal(statusOf('cast-chat', full({ marking: { chosen: 'colours' }, look: undefined })), 'Speakers marked by colour');
    assert.equal(statusOf('play', v), 'Scene tracker on, items off, dice on');
    assert.equal(statusOf('narrator', v, memory), 'Personalities on, memory on, space limits on');
    assert.equal(statusOf('narrator', full({ personality: { on: false } }), { view: { on: false } }), 'Personalities off, memory off, space limits on');
    assert.equal(statusOf('narrator', v), 'Personalities on, space limits on', 'memory is left out where there is none to speak of');
    assert.equal(statusOf('images', v), 'ComfyUI, workflow "Moss.json"');
    assert.equal(statusOf('images', full({ images: images({ source: 'comfy' }) })), 'ComfyUI, no workflow chosen yet');
    assert.equal(statusOf('voice', v), 'Off');
    assert.equal(statusOf('voice', full({ voice: { on: true, ready: { elevenlabs: true, google: true, openrouter: false, custom: true }, checked: true, reachable: true } })), 'On, with ElevenLabs and Google');
    assert.equal(statusOf('voice', full({ voice: { on: true, ready: {}, checked: true, reachable: true } })), 'On, but no voice service is connected');
    assert.equal(statusOf('voice', full({ voice: { on: true, ready: {}, checked: false, reachable: false } })), 'On', 'not yet asked: nothing is claimed either way');
    assert.equal(statusOf('phone', v), 'Replies carry on when the phone locks');
    const keep = (on, state) => full({ replies: { keep: { on, state }, awake: { on: true, supported: true } } });
    assert.equal(statusOf('phone', keep(true, 'missing')), 'The phone-lock fix is not set up yet');
    assert.equal(statusOf('phone', keep(true, 'old')), 'The phone-lock fix needs its setup run again');
    assert.equal(statusOf('phone', keep(true, 'broken')), 'The phone-lock fix could not be reached');
    assert.equal(statusOf('phone', keep(false, 'ready')), 'Replies stop when the phone locks');
    assert.equal(statusOf('phone', full({ replies: null })), 'The D button on');
    assert.equal(statusOf('data', v), 'Copy from DES, a world as a file, old lorebook copies');
    assert.equal(statusOf('data', full({ oldBooks: { backup: false, removed: null } })), 'Copy from DES, a world as a file');
    assert.equal(statusOf('data', full({ oldBooks: { backup: true, removed: 3 } })), 'Copy from DES, a world as a file', 'once they are removed they are no longer offered');

    // Outside SillyTavern, or handed nothing: a row says nothing rather than something untrue
    for (const id of IDS.filter(x => x !== 'data')) assert.equal(statusOf(id, null), '', id);
    for (const id of IDS.filter(x => x !== 'data')) assert.equal(statusOf(id, { replies: null }), '', id);
    assert.equal(statusOf('nope', v), '');
    assert.deepEqual(sectionList(v, memory).map(s => [s.id, s.route.section, !!s.status]), IDS.map(id => [id, id, true]));
});

test('the list alone: tabs in the top bar, every section a row that leads to its page, the first section drawn for a wide screen', () => {
    const html = renderSettings(full(), parts, { memory });
    assert.match(html, /<h1>Settings<\/h1><nav class="tabs" data-here="settings"><\/nav><\/header>/, 'the tabs, and no crumbs: the list is the top of Settings');
    assert.match(html, /<main class="dwe-body dwe-settings" data-section="look">/, 'not marked as chosen, so a narrow screen shows the list alone');
    const rows = [...html.matchAll(/<button type="button" class="dwe-set-row( dwe-set-here)?" data-action="go" data-route="([^"]+)" data-section="([\w-]+)"( aria-current="page")?><span class="dwe-set-name">([^<]+)<\/span>(?:<span class="dwe-set-status">([^<]*)<\/span>)?<\/button>/g)]
        .map(m => ({ here: !!m[1], route: JSON.parse(m[2].replace(/&quot;/g, '"')), id: m[3], current: !!m[4], name: m[5], status: m[6] || '' }));
    assert.deepEqual(rows.map(r => r.id), IDS);
    assert.deepEqual(rows.map(r => r.route), IDS.map(id => ({ level: 'settings', section: id })));
    assert.deepEqual(rows.filter(r => r.here).map(r => r.id), ['look'], 'the section beside the list is lit on a wide screen');
    assert.ok(rows.every(r => !r.current), 'but none is the page you are on');
    assert.equal(rows[2].status, 'Scene tracker on, items off, dice on');
    assert.match(html, /<div class="dwe-set-pane" data-pane="look">\s*<h2 class="dwe-set-title">Look<\/h2>\s*<p class="dwe-set-about">[^<]+<\/p>\s*<section class="dwe-setting">\s*<h2 class="dwe-h2">Accent colour<\/h2>/);

    // Whatever is typed into the row's words is shown as words
    const odd = renderSettings(full({ accent: { chosen: 'x', choices: [{ id: 'x', name: '<b>Odd</b>' }] } }), parts);
    assert.match(odd, /<span class="dwe-set-status">&lt;b&gt;Odd&lt;\/b&gt; accent<\/span>/);
    // Without the crumbs' maker (an older caller), a section's page still draws
    assert.match(renderSettings(full(), { tabs: parts.tabs, header: parts.header }, at('play')), /data-section="play" data-chosen>/);
});

test('a section\'s page: marked as chosen, its row lit, a crumb back to the list, and only its own settings', () => {
    const html = renderSettings(full(), parts, { ...at('play'), memory });
    assert.match(html, /<nav class="tabs" data-here="settings"><\/nav><nav class="crumbs">\[Settings:\{"level":"settings"\}\]\(Playing a chapter\)<\/nav>/, 'the tabs for a wide screen, and the crumbs a narrow one shows in their place');
    assert.match(html, /<main class="dwe-body dwe-settings" data-section="play" data-chosen>/);
    assert.match(html, /class="dwe-set-row dwe-set-here"[^>]*data-section="play" aria-current="page"/);
    assert.equal((html.match(/dwe-set-here/g) || []).length, 1);
    assert.match(html, /<h2 class="dwe-set-title">Playing a chapter<\/h2>/);

    // Every setting is in exactly one section
    const HOME = {
        look: ['Accent colour'],
        'cast-chat': ['Who is speaking', 'Rows or cards', 'SillyTavern\'s own chat screen'],
        play: ['Scene tracker', 'Items', 'Dice'],
        narrator: ['Personalities', 'Memory', 'Space in the prompt'],
        images: ['Where pictures come from', 'ComfyUI', 'Portraits', 'Scene pictures', 'Still to come'],
        voice: ['Reading aloud'],
        phone: ['Replies when the phone locks', 'Screen awake', 'The D button', 'Triple tap', 'Swipes in a chapter', 'Back button'],
        data: ['Notifications', 'Copy from DES', 'A world as one file', 'Old lorebook copies'],
    };
    const headings = (page) => [...page.matchAll(/<h2 class="dwe-h2">([^<]+)<\/h2>/g)].map(m => m[1].replace(/&#39;/g, '\''));
    for (const id of IDS) assert.deepEqual(headings(renderSettings(full(), parts, { ...at(id), memory })), HOME[id], id);
    const all = IDS.flatMap(id => HOME[id]);
    assert.equal(new Set(all).size, all.length, 'no setting is in two sections');

    // A route naming a section that is not one is the list
    assert.match(renderSettings(full(), parts, { route: { level: 'settings', section: 'gone' } }), /data-section="look">/);
    assert.match(renderScreen({ level: 'settings', section: 'gone' }, { settings: full() }), /data-section="look">/);
});

test('a section with nothing it can show says so; the phone section keeps what works outside SillyTavern', () => {
    for (const id of ['look', 'cast-chat', 'play', 'narrator', 'voice']) {
        const html = renderSettings({ replies: null, checking: false }, parts, at(id));
        assert.match(html, /<p class="dwe-empty">These settings are only there inside SillyTavern\.<\/p>/, id);
        assert.ok(!html.includes('class="dwe-setting'), id);
    }
    assert.match(renderSettings(null, parts, at('images')), /Pictures can only be made inside SillyTavern\./);
    const phone = renderSettings({ replies: null, checking: false, dButton: { on: true, side: 'left' }, gestures: { knock: true, swipes: false } }, parts, at('phone'));
    assert.match(phone, /only there inside SillyTavern[\s\S]*The D button[\s\S]*Triple tap/);
    // Your data is ways in and out, which are always there; the old lorebook copies only while there are any
    const data = renderSettings({ replies: null, checking: false }, parts, at('data'));
    assert.match(data, /data-action="go" data-route="\{&quot;level&quot;:&quot;des-copy&quot;\}">Open Copy from DES</);
    assert.match(data, /data-action="go" data-route="\{&quot;level&quot;:&quot;world-import&quot;\}">Import a world</);
    assert.match(data, /press Export under its sphere on the Worlds screen[\s\S]*data-route="\{&quot;level&quot;:&quot;worlds&quot;\}">Go to Worlds</);
    assert.ok(!data.includes('Old lorebook copies'));
    assert.match(renderSettings(full(), parts, at('data')), /Old lorebook copies[\s\S]*data-action="lore-old-remove"/);
});

test('rows or cards is chosen in Settings too, and taken up at once', () => {
    let chosen = 'rows';
    const settings = makeSettings({ replies: null, look: { view: () => ({ chosen }), set: (v) => { chosen = v; } } });
    assert.deepEqual(settings.view().look, { chosen: 'rows' });
    const html = renderScreen({ level: 'settings', section: 'cast-chat' }, { settings: settings.view() });
    assert.match(html, /<h2 class="dwe-h2">Rows or cards<\/h2>/);
    assert.deepEqual([...html.matchAll(/name="look" value="(\w+)" data-action="setting-look"( checked)?/g)].map(m => [m[1], !!m[2]]), [['rows', true], ['cards', false]]);

    let draws = 0;
    const draw = () => { draws += 1; };
    const box = (value, checked = true, action = 'setting-look') => ({ value, checked, dataset: { action } });
    assert.equal(settings.change(box('cards'), draw), true);
    assert.deepEqual([chosen, draws], ['cards', 1]);
    assert.match(renderScreen({ level: 'settings', section: 'cast-chat' }, { settings: settings.view() }), /value="cards" data-action="setting-look" checked/);
    assert.match(renderScreen({ level: 'settings' }, { settings: settings.view() }), /<span class="dwe-set-status">In cards<\/span>/);
    assert.equal(settings.change(box('rows', false), draw), true, 'the box that was left is this screen\'s too');
    assert.deepEqual([chosen, draws], ['cards', 1], 'but it changes nothing');
    assert.equal(settings.change(box('rows', true, 'chapter-look'), draw), false, 'the chapter\'s own options are not this screen\'s');
    assert.equal(makeSettings({ replies: null }).change(box('cards'), draw), false);
    assert.ok(!renderScreen({ level: 'settings', section: 'cast-chat' }, { settings: makeSettings({ replies: null }).view() }).includes('Rows or cards'));
});

test('opening the list asks after everything; opening a section asks only after its own', async () => {
    const asked = [];
    const deps = () => ({
        replies: { view: () => ({ keep: { on: true, state: 'ready' }, awake: { on: true, supported: true } }), async recheck() { asked.push('replies'); } },
        setup: { view: () => null, async find() { asked.push('setup'); } },
        voices: { view: () => ({ on: false }), entered() { asked.push('voices'); } },
        images: { view: () => images(), entered() { asked.push('images'); } },
        lorebookMove: { view: () => ({ done: true, backup: false }), async settled() { asked.push('old books'); } },
    });
    const run = async (section) => {
        asked.length = 0;
        let draws = 0;
        const settings = makeSettings(deps());
        if (section === undefined) settings.entered(() => { draws += 1; });
        else settings.entered(() => { draws += 1; }, section);
        await new Promise(r => setTimeout(r, 0));
        return { asked: [...asked].sort(), draws };
    };
    assert.deepEqual((await run('')).asked, ['images', 'old books', 'replies', 'setup', 'voices']);
    assert.deepEqual((await run()).asked, ['images', 'old books', 'replies', 'setup', 'voices'], 'no section named is the list');
    assert.deepEqual((await run('phone')).asked, ['replies', 'setup']);
    assert.deepEqual((await run('voice')).asked, ['voices']);
    assert.deepEqual((await run('data')).asked, ['old books']);
    // Image generation's page puts its own parts in again and must never be redrawn by something arriving for another section
    assert.deepEqual(await run('images'), { asked: ['images'], draws: 0 });
    for (const id of ['look', 'cast-chat', 'play', 'narrator']) assert.deepEqual(await run(id), { asked: [], draws: 0 }, id);
});

test('an answer that arrives late is drawn only where it shows: on the list, or on its own section\'s page', async () => {
    let release = () => {};
    const replies = { view: () => ({ keep: { on: true, state: 'ready' }, awake: { on: true, supported: true } }), recheck: () => new Promise((r) => { release = r; }) };
    const tick = () => new Promise(r => setTimeout(r, 0));
    const drawn = [];
    const on = (name) => () => { drawn.push(name); };

    // The list is opened and asks whether the server part is there; before the answer, Image generation is opened
    let settings = makeSettings({ replies });
    settings.entered(on('list'));
    assert.deepEqual(drawn, ['list'], 'the list says it is checking');
    settings.entered(on('images'), 'images');
    release();
    await tick();
    assert.deepEqual(drawn, ['list'], 'the answer draws nothing on a page it does not show on');
    assert.equal(settings.view().checking, false);

    // Opened the same way, then "Phone and controls": the one check that is running answers on that page
    drawn.length = 0;
    settings = makeSettings({ replies });
    settings.entered(on('list'));
    settings.entered(on('phone'), 'phone');
    assert.deepEqual(drawn, ['list'], 'it is not asked a second time while the first is out');
    release();
    await tick();
    assert.deepEqual(drawn, ['list', 'phone']);

    // And back on the list everything that answers is drawn
    drawn.length = 0;
    settings.entered(on('list again'));
    release();
    await tick();
    assert.deepEqual(drawn, ['list again', 'list again']);
});
