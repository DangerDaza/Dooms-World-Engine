/**
 * Image generation's screens and buttons: the Image generation page of
 * Settings and its block on the Settings screen (src/imageScreens.js),
 * what its buttons and boxes do (src/imageActions.js), "Generate picture"
 * and "Write it for me" through the real Workshop (src/workshop.js), the
 * model's line for an Appearance box (src/imageWriter.js), a character's
 * LoRAs in the library and per version, and what Copy from DES brings of
 * both (src/desImport.js, src/desWorlds.js).
 *
 * The page is a stand-in here (the functions of src/imagePage.js as plain
 * ones that note what they were asked): test/imageGen.browser.test.mjs is
 * where the real page takes part.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/library.js';
import * as V from '../src/versions.js';
import * as G from '../src/imageGen.js';
import { makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makeWorkshop } from '../src/workshop.js';
import { makeSettings } from '../src/settings.js';
import { makeImages, loraNote } from '../src/imageActions.js';
import { lookRequest, readLook, LOOK_TOKENS } from '../src/imageWriter.js';
import { imagesPane, portraitMaker, lookRow, lorasField, moodNote, statusPart, testPart, testedPart, workflowPart, pastePart, samplePart, IMAGES_ROUTE, isImagesRoute } from '../src/imageScreens.js';
import { renderScreen } from '../src/screens.js';
import { renderSettings } from '../src/settingsScreens.js';
import { readDes, planImport, importInto } from '../src/desImport.js';
import { settingsFromDes } from '../src/desWorlds.js';

let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const quiet = { warn() {}, error() {} };
const settle = () => new Promise(r => setTimeout(r, 5));

const WINE = 'c_wine000001';
const ELD = 'w_eld0000001';

// ─── Stand-ins ─────────────────────────────────────────────────────────────

/** `images` in the settings, in memory. */
function prefsBox(start = {}) {
    let kept = start;
    return { get: () => kept, set(v) { kept = v; }, now: () => G.normalizeImagePrefs(kept) };
}

/** The sources as src/imageSources.js answers, with every picture finished by the test. */
function fakeSources({ ready = true, service = 'comfy' } = {}) {
    let n = 0;
    const x = {
        ready, service,
        list: ['Moss.json'],
        listFails: false,
        saveRefusal: '',
        found: { ok: true, words: 'It answered.', workflows: null },
        testFails: false,
        started: [],
        saved: [],
        facts: () => ({ sdReady: x.ready, sdService: x.service }),
        async workflows() { if (x.listFails) throw new Error('down'); return [...x.list]; },
        async saveWorkflow(name, text) {
            if (x.saveRefusal) throw Object.assign(new Error(x.saveRefusal), { said: true });
            const file = `${name}.json`;
            x.saved.push([file, text]);
            x.list.push(file);
            return file;
        },
        async test() { if (x.testFails) throw new Error('boom'); return x.found; },
        start(prefs, request) {
            let finish;
            let fail;
            const done = new Promise((res, rej) => { finish = res; fail = rej; });
            const h = {
                prefs, request, done, stopped: false,
                finish: (loras = { wanted: 0, placed: 0 }) => { const picture = { blob: ++n }; finish({ picture, loras }); return picture; },
                fail: (err) => fail(err),
                stop() { h.stopped = true; fail(Object.assign(new Error('stopped'), { stopped: true })); },
            };
            x.started.push(h);
            return h;
        },
    };
    return x;
}

/** src/imagePage.js as plain functions that note what they were asked. */
function fakePage() {
    const p = {
        swapped: [],        // [name, html]
        ticks: [],
        put_back: [],
        last: (name) => { const hit = [...p.swapped].reverse().find(([n]) => n === name); return hit ? hit[1] : null; },
        names: () => p.swapped.map(([n]) => n),
        swap(root, name, html) { p.swapped.push([name, html]); return true; },
        clock(root, s) { p.ticks.push(s); },
        setBox(input, value) { input.value = value; },
        sheetOf: (btn) => btn.sheet || null,
        pasteOf: (form) => ({ name: form.name, text: form.text }),
        typed: () => ({ was: 'typed' }),
        putTyped(root, was) { p.put_back.push(was); },
        spotOf: (btn) => btn.spot || null,
        textOf: (spot) => spot.text,
        isThere: (spot) => !spot.gone,
        say(spot, words, bad = false) { spot.said = [words, bad]; },
        setWriting(spot, yes) { spot.writing = yes; },
        put(spot, written) { spot.before = spot.text; spot.text = written; },
        swapBack(spot) { [spot.text, spot.before] = [spot.before, spot.text]; },
    };
    return p;
}

/** Addresses for pictures held in memory, and which were let go. */
function fakeUrls() {
    const u = { made: [], dropped: [], make(blob) { const url = `blob:${blob.blob}`; u.made.push(url); return url; }, drop(url) { u.dropped.push(url); } };
    return u;
}

/** A clock whose seconds are counted by the test. */
function fakeClock() {
    const c = { fns: new Map(), n: 0, every(fn) { c.fns.set(++c.n, fn); return c.n; }, stop(t) { c.fns.delete(t); }, tick() { for (const fn of c.fns.values()) fn(); } };
    return c;
}

function images({ start = {}, sources = fakeSources(), ask = null, time = { now: 1000 } } = {}) {
    const prefs = prefsBox(start);
    const page = fakePage();
    const urls = fakeUrls();
    const clock = fakeClock();
    const root = { the: 'root' };
    const im = makeImages({ prefs, sources, ask, root: () => root, page, urls, clock, now: () => time.now, log: quiet });
    return { im, prefs, sources, page, urls, clock, time, root };
}

const COMFY = { source: 'comfy', comfy: { workflow: 'Moss.json' } };

// ─── The model's line for an Appearance box ────────────────────────────────

test('"Write it for me" asks for one line of what can be seen, from the sheet as it stands, and never sends a macro', () => {
    const r = lookRequest({ name: 'Mara  Vale', pronouns: 'she/her', description: 'A fixer in the rain.\nShe owes {{user}} a favour and <USER> knows it.', notes: 'red coat, grey eyes' });
    assert.equal(r.maxTokens, LOOK_TOKENS);
    assert.match(r.system, /only what can be seen/);
    assert.match(r.system, /No name, no story/);
    assert.match(r.prompt, /The character: Mara Vale \(she\/her\)/);
    assert.match(r.prompt, /Who they are:\nA fixer in the rain\. She owes/);
    assert.match(r.prompt, /Keep everything it says, and fill in what it leaves out:\nred coat, grey eyes/);
    assert.ok(!/\{\{user\}\}|<USER>/i.test(r.system + r.prompt), 'SillyTavern would put the person\'s own name in');
    assert.match(r.prompt, /\{user\}/);

    const bare = lookRequest({});
    assert.match(bare.prompt, /Nothing has been written about who they are yet\./);
    assert.ok(!bare.prompt.includes('already written'));
    assert.ok(!bare.prompt.includes('The character'));
    assert.match(lookRequest({ pronouns: 'they/them' }).prompt, /The character's pronouns: they\/them/);

    const long = lookRequest({ description: 'word '.repeat(2000) });
    assert.ok(long.prompt.length < 2700, 'a long description is cut');
});

test('what the model wrote is kept as one plain line, however it dressed it up', () => {
    assert.equal(readLook('late twenties, lean build, red coat'), 'late twenties, lean build, red coat');
    assert.equal(readLook('```\nlate twenties, lean build\n```'), 'late twenties, lean build');
    assert.equal(readLook('Here is the description:\n\nlate twenties, lean build'), 'late twenties, lean build');
    assert.equal(readLook('**Appearance:** "late twenties, lean build."'), 'late twenties, lean build.');
    assert.equal(readLook('- late twenties\n- lean build\n- red coat'), 'late twenties, lean build, red coat');
    assert.equal(readLook('1. late twenties\n2) lean build'), 'late twenties, lean build');
    assert.equal(readLook('tall,, lean ,\n\n red coat,'), 'tall, lean, red coat');
    assert.equal(readLook('standing beside {{user}}, red coat, <USER>'), 'standing beside, red coat');
    assert.equal(readLook(''), '');
    assert.equal(readLook(null), '');
    assert.equal(readLook('   \n  '), '');

    const long = readLook(Array.from({ length: 400 }, (_, i) => `phrase number ${i}`).join(', '));
    assert.ok(long.length <= L.MAX_APPEARANCE);
    assert.match(long, /phrase number \d+$/, 'cut at a comma, never inside a phrase');
    assert.ok(readLook('x'.repeat(L.MAX_APPEARANCE + 50)).length === L.MAX_APPEARANCE, 'with no comma to cut at, cut at the box\'s length');
});

// ─── The screens ───────────────────────────────────────────────────────────

const bar = { tabs: () => '<nav>tabs</nav>', header: (title, sub, crumbs) => `<header>${title}|${sub}|${crumbs}</header>`, crumbs: (list) => list.map(c => c.label).join(' > ') };
const viewOf = (over = {}) => ({
    prefs: G.normalizeImagePrefs(over.prefs || {}), facts: { sdReady: true, sdService: 'comfy' }, canWrite: true,
    workflows: null, listing: false, listFailed: false, test: null, paste: { open: false, name: '', text: '', error: '', busy: false },
    sample: { url: '', error: '', note: '' }, job: null, made: null, flaw: null, now: 10000,
    ...over, ...(over.prefs ? { prefs: G.normalizeImagePrefs(over.prefs) } : {}),
});

test('Image generation\'s section has the parts its source needs, and says so outside SillyTavern', () => {
    assert.deepEqual(IMAGES_ROUTE, { level: 'settings', section: 'images' });
    assert.ok(isImagesRoute({ level: 'settings', section: 'images' }));
    assert.ok(!isImagesRoute({ level: 'settings' }) && !isImagesRoute(null) && !isImagesRoute({ level: 'characters', section: 'images' }));

    const none = imagesPane(null);
    assert.match(none, /Pictures can only be made inside SillyTavern\./);
    assert.ok(!none.includes('data-image-choice'));

    const st = imagesPane(viewOf());
    assert.match(st, /<h2 class="dwe-h2">Where pictures come from<\/h2>/);
    assert.match(st, /value="sillytavern" data-image-choice="source" checked/);
    assert.match(st, /value="comfy" data-image-choice="source">/);
    assert.match(st, /<h2 class="dwe-h2">SillyTavern&#39;s Image Generation<\/h2>|<h2 class="dwe-h2">SillyTavern's Image Generation<\/h2>/);
    assert.match(st, /never sees it and keeps none/);
    assert.ok(!st.includes('data-image-choice="comfy.url"'), 'no ComfyUI boxes while it is not the source');
    assert.match(st, /<h2 class="dwe-h2">Portraits<\/h2>/);
    assert.match(st, /kept, but not used/);
    assert.match(st, /<h2 class="dwe-h2">Still to come<\/h2>/);
    assert.match(st, /whole set of mood pictures/);
    for (const part of ['status', 'test', 'tested', 'sample']) assert.equal(st.split(`data-image-part="${part}"`).length, 2, `${part} is there once`);

    const comfy = imagesPane(viewOf({ prefs: { ...COMFY, comfy: { workflow: 'Moss.json', url: 'http://10.0.0.5:8188', model: 'a"b<c>.safetensors' }, portrait: { size: 'tall', style: '<b>oil</b>', negative: 'text', loras: [{ name: 'moss_style', strength: 0.6 }] } }, workflows: ['Moss.json', 'Other.json'] }));
    assert.match(comfy, /value="comfy" data-image-choice="source" checked/);
    assert.match(comfy, /data-image-choice="comfy\.url" value="http:\/\/10\.0\.0\.5:8188"/);
    assert.match(comfy, /<option value="Moss\.json" selected>Moss<\/option><option value="Other\.json">Other<\/option>/);
    assert.match(comfy, /data-image-choice="comfy\.model" value="a&quot;b&lt;c&gt;\.safetensors"/);
    assert.match(comfy, /<option value="tall" selected>/);
    assert.match(comfy, /data-image-choice="portrait\.style"[^>]*>&lt;b&gt;oil&lt;\/b&gt;<\/textarea>/);
    assert.match(comfy, /data-image-choice="portrait\.loras"[^>]*>moss_style:0\.6<\/textarea>/);
    assert.match(comfy, /go in before these/);
    assert.ok(!comfy.includes('never sees it and keeps none'));
    for (const part of ['status', 'test', 'tested', 'workflow', 'paste', 'sample']) assert.equal(comfy.split(`data-image-part="${part}"`).length, 2, `${part} is there once`);
    for (const box of ['url', 'workflow', 'steps', 'cfg', 'sampler', 'scheduler', 'model', 'clip', 'vae', 'timeout']) assert.ok(comfy.includes(`data-image-choice="comfy.${box}"`), `a box for ${box}`);
    assert.ok(!/api[_-]?key|password/i.test(comfy + st), 'no box for a key anywhere');
});

test('each part of the page that changes by itself says how things stand', () => {
    // How the source stands
    assert.match(statusPart(viewOf()), /dwe-setting-good[^>]*>Pictures come from SillyTavern&#39;s Image Generation, which is set to ComfyUI\./);
    const offLine = statusPart(viewOf({ facts: { sdReady: false, sdService: '' } }));
    assert.ok(!offLine.includes('dwe-setting-good'));
    assert.match(offLine, /switched off or not loaded/);
    assert.match(statusPart(viewOf({ prefs: { source: 'comfy' } })), /no workflow is chosen yet/);

    // Test
    assert.match(testPart(viewOf()), /data-action="images-test">Test<\/button>/);
    assert.match(testPart(viewOf({ test: { busy: true, ok: false, words: '' } })), /data-action="images-test" disabled>Testing…/);
    assert.match(testPart(viewOf({ test: { busy: false, ok: true, words: 'It <answered>.' } })), /dwe-setting-good" role="status">It &lt;answered&gt;\./);
    assert.match(testPart(viewOf({ test: { busy: false, ok: false, words: 'No.' } })), /dwe-images-bad" role="status">No\./);
    // What a test found is a part of its own, with no button in it: it is what a changed box puts in again
    assert.equal(testedPart(viewOf()), '<div class="dwe-images-tested" data-image-part="tested"></div>');
    assert.match(testedPart(viewOf({ test: { busy: false, ok: true, words: 'Yes.' } })), /^<div class="dwe-images-tested" data-image-part="tested"><p class="dwe-images-result dwe-setting-good" role="status">Yes\.<\/p><\/div>$/);
    assert.ok(!testedPart(viewOf({ test: { busy: true, ok: false, words: '' } })).includes('<p'));

    // The workflow
    assert.match(workflowPart(viewOf({ prefs: { source: 'comfy' }, listing: true })), /Asking SillyTavern for its workflows…/);
    assert.match(workflowPart(viewOf({ prefs: { source: 'comfy' }, listFailed: true })), /could not be asked for its workflows/);
    assert.match(workflowPart(viewOf({ prefs: { source: 'comfy' }, workflows: [] })), /keeps no ComfyUI workflows yet\. Paste one in below\./);
    assert.match(workflowPart(viewOf({ prefs: { source: 'comfy' }, workflows: ['A.json'] })), /<option value="">Choose a workflow…<\/option><option value="A\.json">A<\/option>/);
    const lost = workflowPart(viewOf({ prefs: COMFY, workflows: ['A.json'] }));
    assert.match(lost, /<option value="Moss\.json" selected>Moss \(not found in SillyTavern\)<\/option>/);
    assert.match(lost, /no longer has the workflow that was chosen/);
    const unknown = workflowPart(viewOf({ prefs: COMFY }));
    assert.match(unknown, /<option value="Moss\.json" selected>Moss<\/option>/, 'before the list is known, the chosen one is not called missing');
    assert.ok(!unknown.includes('role="status"'));

    // Paste a workflow
    assert.match(pastePart(viewOf()), /data-action="images-paste-open">Paste a workflow/);
    const open = pastePart(viewOf({ paste: { open: true, name: 'My <flow>', text: '{"3":{}}</textarea>', error: 'No "good".', busy: false } }));
    assert.match(open, /<form class="dwe-images-paste-form" data-action="images-paste-save">/);
    assert.match(open, /name="name" maxlength="80" value="My &lt;flow&gt;"/);
    assert.match(open, /\{&quot;3&quot;:\{\}\}&lt;\/textarea&gt;<\/textarea>/);
    assert.match(open, /<p class="dwe-error" role="alert">No &quot;good&quot;\.<\/p>/);
    assert.match(pastePart(viewOf({ paste: { open: true, name: '', text: '', error: '', busy: true } })), /disabled>Keeping it…/);

    // The test picture
    assert.match(samplePart(viewOf()), /data-action="images-sample">Draw a test picture/);
    const drawing = samplePart(viewOf({ job: { kind: 'sample', id: '', v: '', since: 4000 }, sample: { url: 'blob:old', error: 'old', note: '' } }));
    assert.match(drawing, /disabled>Drawing…<\/button><button type="button" class="dwe-btn" data-action="images-stop">Stop/);
    assert.match(drawing, /<span data-image-clock>6<\/span> seconds so far/);
    assert.ok(!drawing.includes('blob:old') && !drawing.includes('role="alert"'), 'the last picture and the last error step aside while one is drawn');
    assert.match(samplePart(viewOf({ job: { kind: 'portrait', id: 'char_a', v: '', since: 1 } })), /disabled>Draw a test picture<\/button><span class="dwe-item-meta">A picture is being made in the Workshop\. One at a time\./);
    const done = samplePart(viewOf({ sample: { url: 'blob:1', error: '', note: '2 LoRAs went into it.' } }));
    assert.match(done, /<img src="blob:1" alt="The test picture">/);
    assert.match(done, /Only a test: it is not kept anywhere\. 2 LoRAs went into it\./);
    assert.match(done, /data-action="images-sample">Draw another/);
    assert.match(samplePart(viewOf({ sample: { url: '', error: 'ComfyUI <said> no.', note: '' } })), /role="alert">ComfyUI &lt;said&gt; no\./);
});

test('Image generation is a section of Settings: its row says how pictures stand, and its page holds every choice', () => {
    const list = renderSettings({ replies: null, checking: false, images: viewOf({ prefs: COMFY }) }, bar);
    assert.match(list, /data-route="\{&quot;level&quot;:&quot;settings&quot;,&quot;section&quot;:&quot;images&quot;\}" data-section="images"><span class="dwe-set-name">Image generation<\/span><span class="dwe-set-status">ComfyUI, workflow &quot;Moss\.json&quot;<\/span>/);
    assert.ok(!list.includes('data-image-choice'), 'its choices are on its own page, not in the list');
    assert.match(renderSettings({ replies: null, checking: false }, bar), /data-section="images"><span class="dwe-set-name">Image generation<\/span><\/button>/, 'outside SillyTavern the row is there and says nothing of how pictures stand');

    // The section's page, by its route: the one the Workshop's buttons lead to
    const page = renderScreen(IMAGES_ROUTE, { settings: { images: viewOf({ prefs: COMFY }) } });
    assert.match(page, /class="dwe-body dwe-settings" data-section="images" data-chosen>/);
    assert.match(page, /class="dwe-set-pane dwe-images" data-pane="images">\s*<h2 class="dwe-set-title">Image generation<\/h2>/);
    assert.match(page, /class="dwe-crumb" data-action="go" data-route="\{&quot;level&quot;:&quot;settings&quot;\}">Settings<\/button>[\s\S]*dwe-crumb-here[^>]*>Image generation</, 'a narrow screen\'s way back to the list');
    assert.match(page, /class="dwe-set-row dwe-set-here"[^>]*data-section="images" aria-current="page"/);
    assert.match(page, /dwe-setting-good[^>]*>Pictures come from ComfyUI at http:\/\/127\.0\.0\.1:8188, with the workflow &quot;Moss\.json&quot;\./);
    assert.match(page, /data-image-choice="comfy\.url"/);
    assert.match(renderScreen(IMAGES_ROUTE, { settings: {} }), /Pictures can only be made inside SillyTavern\./);
    assert.match(renderScreen(IMAGES_ROUTE, {}), /Pictures can only be made inside SillyTavern\./);
    assert.ok(!renderScreen({ level: 'settings', section: 'voice' }, { settings: { replies: null, images: viewOf() } }).includes('data-image-choice'), 'and no other section holds them');
});

test('what the Workshop adds to a character\'s page: Generate picture, the new picture, and the way to the settings', () => {
    const c = { id: 'char_mara000001', name: 'Mara <Vale>', portrait: 'dwe-portrait-x-1.png', loras: [{ name: 'mira_face', strength: 0.8 }] };
    assert.deepEqual(portraitMaker(c, '', null), { button: '', below: '' }, 'nothing outside SillyTavern');

    const idle = portraitMaker(c, '', viewOf({ prefs: COMFY }));
    assert.match(idle.button, /data-action="portrait-make" data-id="char_mara000001">Generate picture/);
    assert.match(idle.below, /Pictures: ComfyUI, workflow &quot;Moss\.json&quot;\. <button[^>]*data-action="go"[^>]*>Image generation settings/);
    assert.ok(!idle.below.includes('dwe-btn-main'));

    // Not set up: the line says why and its button says what to do
    const unset = portraitMaker(c, '', viewOf({ prefs: { source: 'comfy' } }));
    assert.match(unset.below, /No ComfyUI workflow is chosen yet\. <button[^>]*>Set up image generation/);
    const pressed = portraitMaker(c, '', viewOf({ prefs: { source: 'comfy' }, flaw: { id: c.id, v: '', words: 'No ComfyUI workflow is chosen yet. Pictures are set up on the Image generation page in Settings.' } }));
    assert.match(pressed.below, /role="alert">No ComfyUI workflow is chosen yet\. Pictures are set up/);
    assert.match(pressed.below, /class="dwe-btn dwe-btn-main dwe-image-setup"/, 'once a picture was refused for it, the way to the page is the main button');

    // Being drawn
    const busy = portraitMaker(c, '', viewOf({ job: { kind: 'portrait', id: c.id, v: '', since: 7000 } }));
    assert.match(busy.button, /disabled>Drawing…<\/button><button type="button" class="dwe-btn" data-action="portrait-stop" data-id="char_mara000001">Stop/);
    assert.match(busy.below, /Drawing Mara &lt;Vale&gt; from the Appearance box\. <span data-image-clock>3<\/span> seconds so far/);
    // Someone else's picture, or this character's on another version
    for (const job of [{ kind: 'portrait', id: 'char_other00001', v: '', since: 1 }, { kind: 'portrait', id: c.id, v: WINE, since: 1 }, { kind: 'sample', id: '', v: '', since: 1 }]) {
        const waits = portraitMaker(c, '', viewOf({ job }));
        assert.match(waits.button, /disabled title="Another picture is being made\. One at a time\.">Generate picture/);
        assert.match(waits.below, /Another picture is being made\. One at a time\./);
    }

    // Made, and not theirs yet
    const made = portraitMaker(c, '', viewOf({ made: { id: c.id, v: '', url: 'blob:9', note: '1 LoRA went into it.', saving: false } }));
    assert.equal(made.button, '', 'the choices sit under the new picture');
    assert.match(made.below, /<img src="blob:9" alt="The new picture of Mara &lt;Vale&gt;">/);
    assert.match(made.below, /The one they have stays until this one is used\. 1 LoRA went into it\./);
    assert.match(made.below, /data-action="portrait-keep" data-id="char_mara000001">Use this picture/);
    assert.match(made.below, /data-action="portrait-make" data-id="char_mara000001">Try again/);
    assert.match(made.below, /data-action="portrait-discard" data-id="char_mara000001">Discard/);
    assert.match(portraitMaker({ ...c, portrait: '' }, '', viewOf({ made: { id: c.id, v: '', url: 'blob:9', note: '', saving: false } })).below, /It is not theirs until it is used\./);
    assert.match(portraitMaker(c, '', viewOf({ made: { id: c.id, v: '', url: 'blob:9', note: '', saving: true } })).below, /disabled>Saving picture…/);
    assert.ok(!portraitMaker(c, WINE, viewOf({ made: { id: c.id, v: '', url: 'blob:9', note: '', saving: false } })).below.includes('blob:9'), 'a picture made for Base does not show on a campaign\'s version');
    assert.match(portraitMaker(c, WINE, viewOf({ made: { id: c.id, v: WINE, url: 'blob:9', note: '', saving: false } })).below, /blob:9/);

    // The rows under the Appearance box
    assert.equal(lookRow(c, null), '');
    assert.equal(lookRow(c, viewOf({ canWrite: false })), '', 'no button where the model can\'t be asked');
    assert.match(lookRow(c, viewOf()), /data-action="look-write" data-id="char_mara000001">Write it for me<\/button><button type="button" class="dwe-btn" data-action="look-undo" hidden>/);
    assert.match(lorasField(c, viewOf({ prefs: COMFY })), /name="loras"[^>]*>mira_face:0\.8<\/textarea>/);
    assert.match(lorasField(c, viewOf()), /only used when pictures come from ComfyUI/);
    assert.match(lorasField({ ...c, loras: [] }, null), /name="loras"[^>]*><\/textarea>/, 'the box is on the sheet even outside SillyTavern, so nothing kept is hidden');
    assert.equal(moodNote(null), '');
    assert.match(moodNote(viewOf()), /Mood pictures are added by hand for now[\s\S]*data-action="go"/);
});

test('a character\'s page carries all of it, on the tab it belongs to', () => {
    let lib = L.emptyLibrary();
    const made = L.addCharacter(lib, { name: 'Mara', kind: 'npc' }, 1, rnd);
    lib = L.updateCharacter(made.library, made.character.id, { appearance: 'Red coat.', loras: [{ name: 'mira_face', strength: 0.8 }] }, 2);
    const id = made.character.id;
    const draw = (tab, im) => renderScreen({ level: 'character', characterId: id, ...(tab ? { tab } : {}) }, { library: lib, settings: im ? { images: im } : {} });
    const sheet = draw('', viewOf({ prefs: COMFY }));
    assert.match(sheet, /data-image-part="portrait"/);
    assert.match(sheet, /data-action="portrait-make"/);
    assert.match(sheet, /data-action="look-write"/);
    assert.match(sheet, /name="loras"[^>]*>mira_face:0\.8<\/textarea>/);
    assert.ok(sheet.indexOf('name="appearance"') < sheet.indexOf('data-action="look-write"') && sheet.indexOf('data-action="look-write"') < sheet.indexOf('name="loras"'), 'the Appearance box, its row, then the LoRAs');
    const plain = draw('');
    assert.ok(!plain.includes('portrait-make') && !plain.includes('look-write'), 'outside SillyTavern the sheet has no buttons that can\'t work');
    assert.match(plain, /name="loras"/);
    assert.match(draw('expressions', viewOf()), /Mood pictures are added by hand for now/);
    assert.ok(!draw('expressions').includes('Mood pictures are added by hand'));
});

// ─── The Image generation page's boxes and buttons ─────────────────────────

test('with nothing to make pictures with, there is nothing to show', () => {
    const x = images({ sources: null });
    const none = makeImages({ prefs: x.prefs, sources: null, page: x.page, log: quiet });
    assert.equal(none.view(), null);
    none.entered();
    assert.equal(none.click('images-test'), true);
    assert.equal(none.click('images-sample'), true);
    assert.equal(none.submit('images-paste-save', { name: 'a', text: '{}' }), true);
    assert.deepEqual(x.page.swapped, [], 'and nothing is drawn');
    assert.equal(makeSettings({ images: none }).view().images, undefined, 'Settings gets no block for it');
});

test('a box of the page is a choice kept as soon as it is left, with no redraw', async () => {
    const x = images({ start: COMFY });
    let draws = 0;
    const draw = () => { draws++; };

    assert.equal(x.im.change({ dataset: {}, value: 'x' }, draw), false, 'not one of its boxes');
    assert.equal(x.im.change({ dataset: { limit: 'canon' }, value: '5' }, draw), false);
    assert.equal(x.page.swapped.length, 0);

    // An address is kept without the slash on its end, and the box is put right
    const url = { dataset: { imageChoice: 'comfy.url' }, value: 'http://10.0.0.5:8188/' };
    assert.equal(x.im.change(url, draw), true);
    assert.equal(x.prefs.now().comfy.url, 'http://10.0.0.5:8188');
    assert.equal(url.value, 'http://10.0.0.5:8188');
    assert.equal(draws, 0, 'a box left by pressing a button must not take the button with it');
    assert.deepEqual(x.page.names(), ['status', 'tested']);
    assert.match(x.page.last('status'), /ComfyUI at http:\/\/10\.0\.0\.5:8188/);
    assert.ok(x.page.swapped.every(([, html]) => !html.includes('<button')), 'no button is put in again when a box is left: the press that left it would be lost');

    // A number out of range comes back as what was kept
    const steps = { dataset: { imageChoice: 'comfy.steps' }, value: '9999' };
    x.im.change(steps, draw);
    assert.equal(steps.value, String(x.prefs.now().comfy.steps));
    assert.ok(x.prefs.now().comfy.steps <= 150);

    // LoRAs as typed are kept as a list and shown tidied
    const loras = { dataset: { imageChoice: 'portrait.loras' }, value: 'moss_style:0.6, film grain' };
    x.im.change(loras, draw);
    assert.deepEqual(x.prefs.now().portrait.loras, [{ name: 'moss_style', strength: 0.6 }, { name: 'film grain', strength: 1 }]);
    assert.equal(loras.value, 'moss_style:0.6\nfilm grain:1');

    x.page.swapped.length = 0;
    x.im.change({ dataset: { imageChoice: 'comfy.workflow' }, value: 'Other.json' }, draw);
    assert.deepEqual(x.page.names(), ['status', 'tested', 'workflow'], 'the workflow\'s own part too');
    x.im.change({ dataset: { imageChoice: 'portrait.size' }, value: 'wide' }, draw);
    assert.equal(x.prefs.now().portrait.size, 'wide');
    assert.equal(draws, 0);

    // The source decides which sections the page has: that one choice draws it again, and asks for the workflows
    x.im.change({ dataset: { imageChoice: 'source' }, value: 'sillytavern' }, draw);
    assert.equal(draws, 1);
    assert.equal(x.prefs.now().source, 'sillytavern');
    assert.equal(x.im.view().workflows, null);
    x.im.change({ dataset: { imageChoice: 'source' }, value: 'comfy' }, draw);
    assert.equal(draws, 2);
    assert.equal(x.im.view().listing, true);
    await settle();
    assert.deepEqual([x.im.view().listing, x.im.view().workflows], [false, ['Moss.json']]);
    assert.equal(x.prefs.now().comfy.url, 'http://10.0.0.5:8188', 'switching the source loses none of the other choices');
});

test('opening Settings asks SillyTavern for its workflows when ComfyUI is the source, and says when it can\'t', async () => {
    const st = images();
    st.im.entered();
    await settle();
    assert.equal(st.im.view().workflows, null, 'not asked while SillyTavern\'s extension is the source');

    const x = images({ start: COMFY });
    x.sources.listFails = true;
    x.im.entered();
    assert.match(x.page.last('workflow'), /Asking SillyTavern for its workflows…/);
    await settle();
    assert.deepEqual([x.im.view().listFailed, x.im.view().workflows], [true, null]);
    assert.match(x.page.last('workflow'), /could not be asked for its workflows/);
    x.sources.listFails = false;
    x.im.entered();
    await settle();
    assert.deepEqual([x.im.view().listFailed, x.im.view().workflows], [false, ['Moss.json']]);
});

test('Test looks at the source and says what it found, without a picture', async () => {
    const x = images({ start: COMFY });
    x.sources.found = { ok: true, words: 'ComfyUI answered, and the workflow is ready.', workflows: ['Moss.json', 'New.json'] };
    assert.equal(x.im.click('images-test'), true);
    assert.match(x.page.last('test'), /disabled>Testing…/);
    x.im.click('images-test');    // pressed twice: one test
    await settle();
    assert.deepEqual(x.im.view().test, { busy: false, ok: true, words: 'ComfyUI answered, and the workflow is ready.' });
    assert.deepEqual(x.im.view().workflows, ['Moss.json', 'New.json'], 'the list it read is the list shown');
    assert.match(x.page.last('test'), /dwe-setting-good" role="status">ComfyUI answered/);
    assert.equal(x.sources.started.length, 0);

    // A choice changed afterwards: what the test found may no longer hold
    x.im.change({ dataset: { imageChoice: 'comfy.url' }, value: 'http://other:8188' }, () => {});
    assert.equal(x.im.view().test, null);

    x.sources.testFails = true;
    x.im.click('images-test');
    await settle();
    assert.deepEqual(x.im.view().test, { busy: false, ok: false, words: 'The test could not be run. Check the connection to SillyTavern and try again.' });
    assert.equal(x.im.click('images-nothing'), false);
});

test('"Draw a test picture" makes one picture at a time, shows it, and keeps it nowhere', async () => {
    const x = images({ start: { ...COMFY, portrait: { style: 'oil painting', loras: [{ name: 'moss_style', strength: 0.6 }] } } });
    x.im.click('images-sample');
    assert.equal(x.sources.started.length, 1);
    const first = x.sources.started[0];
    assert.match(first.request.prompt, /^oil painting, a weathered traveller/);
    assert.deepEqual(first.request.loras, [{ name: 'moss_style', strength: 0.6 }]);
    assert.equal(first.prefs.source, 'comfy');
    assert.deepEqual(x.im.view().job, { kind: 'sample', id: '', v: '', since: 1000 });
    assert.match(x.page.last('sample'), /Drawing a made-up traveller/);

    x.im.click('images-sample');
    assert.equal(x.sources.started.length, 1, 'one at a time');

    // The seconds are written into the page, and nothing is drawn again for them
    const drawn = x.page.swapped.length;
    x.time.now = 4400;
    x.clock.tick();
    assert.deepEqual(x.page.ticks, [3]);
    assert.equal(x.page.swapped.length, drawn);

    first.finish({ wanted: 1, placed: 1 });
    await settle();
    assert.equal(x.im.view().job, null);
    assert.deepEqual(x.im.view().sample, { url: 'blob:1', error: '', note: '1 LoRA went into it.' });
    assert.match(x.page.last('sample'), /<img src="blob:1"/);
    assert.equal(x.clock.fns.size, 0, 'the clock stops with the picture');

    // Another replaces it, and the first is let go
    x.im.click('images-sample');
    x.sources.started[1].finish();
    await settle();
    assert.equal(x.im.view().sample.url, 'blob:2');
    assert.deepEqual(x.urls.dropped, ['blob:1']);

    // Stopped: no picture, and nothing to say
    x.im.click('images-sample');
    assert.equal(x.im.click('images-stop'), true);
    await settle();
    assert.equal(x.sources.started[2].stopped, true);
    assert.deepEqual([x.im.view().job, x.im.view().sample.error, x.im.view().sample.url], [null, '', 'blob:2']);

    // A refusal worded for the person is shown as it is; anything else gets plain words
    x.im.click('images-sample');
    x.sources.started[3].fail(Object.assign(new Error('ComfyUI did not make the picture: no such model.'), { said: true }));
    await settle();
    assert.equal(x.im.view().sample.error, 'ComfyUI did not make the picture: no such model.');
    assert.match(x.page.last('sample'), /role="alert">ComfyUI did not make the picture: no such model\./);
    x.im.click('images-sample');
    assert.equal(x.im.view().sample.error, '', 'a new try clears the last error');
    x.sources.started[4].fail(new TypeError('x is not a function'));
    await settle();
    assert.equal(x.im.view().sample.error, 'The picture could not be made. Check the connection to SillyTavern and try again.');
    assert.equal(x.im.click('images-stop'), true, 'Stop with nothing being made is no error');
});

test('a pasted workflow is kept in SillyTavern\'s store and chosen, and a refusal leaves the form as typed', async () => {
    const x = images({ start: { source: 'comfy' } });
    assert.equal(x.im.click('images-paste-open'), true);
    assert.equal(x.im.view().paste.open, true);
    assert.match(x.page.last('paste'), /data-action="images-paste-save"/);
    x.im.click('images-paste-cancel');
    assert.equal(x.im.view().paste.open, false);

    // Refused: the form stays open with what was typed, and says why
    x.im.click('images-paste-open');
    x.sources.saveRefusal = 'That is ComfyUI\'s ordinary save.';
    assert.equal(x.im.submit('images-paste-save', { name: 'Portraits', text: '{"nodes":[]}' }), true);
    assert.equal(x.im.view().paste.busy, true);
    await settle();
    assert.deepEqual(x.im.view().paste, { open: true, name: 'Portraits', text: '{"nodes":[]}', error: 'That is ComfyUI\'s ordinary save.', busy: false });
    assert.equal(x.prefs.now().comfy.workflow, '');
    assert.match(x.page.last('paste'), /value="Portraits"[\s\S]*role="alert">That is ComfyUI&#39;s ordinary save\./);

    // Kept: it is the chosen workflow, the list has it, and the form is shut
    x.sources.saveRefusal = '';
    x.im.submit('images-paste-save', { name: 'Portraits', text: '{"3":{"class_type":"KSampler","inputs":{}}}' });
    await settle();
    assert.deepEqual(x.sources.saved, [['Portraits.json', '{"3":{"class_type":"KSampler","inputs":{}}}']]);
    assert.equal(x.prefs.now().comfy.workflow, 'Portraits.json');
    assert.deepEqual(x.im.view().workflows, ['Moss.json', 'Portraits.json']);
    assert.equal(x.im.view().paste.open, false);
    assert.match(x.page.last('workflow'), /<option value="Portraits\.json" selected>Portraits<\/option>/);
    assert.match(x.page.last('status'), /with the workflow &quot;Portraits\.json&quot;/);

    // The list can't be read back: the name it was kept under is still shown
    x.im.click('images-paste-open');
    x.sources.workflows = async () => { throw new Error('down'); };
    x.im.submit('images-paste-save', { name: 'Scenes', text: '{"3":{"class_type":"KSampler","inputs":{}}}' });
    await settle();
    assert.deepEqual(x.im.view().workflows, ['Moss.json', 'Portraits.json', 'Scenes.json']);
    assert.equal(x.im.submit('voice-key', {}), false, 'another form is not its own');
});

test('Settings hands the page\'s boxes, buttons and form on, and never draws for them', async () => {
    const x = images({ start: COMFY });
    const settings = makeSettings({ images: x.im });
    let draws = 0;
    const draw = () => { draws++; };
    assert.deepEqual(settings.view().images.prefs.comfy.workflow, 'Moss.json');
    settings.entered(draw);
    await settle();
    assert.deepEqual(settings.view().images.workflows, ['Moss.json']);
    assert.equal(settings.change({ dataset: { imageChoice: 'portrait.style' }, value: 'ink sketch' }, draw), true);
    assert.equal(x.prefs.now().portrait.style, 'ink sketch');
    assert.equal(settings.click('images-test', draw, {}), true);
    assert.equal(settings.click('images-paste-open', draw, {}), true);
    assert.equal(settings.submit('images-paste-save', { name: 'P', text: '{"3":{"class_type":"KSampler","inputs":{}}}' }, draw), true);
    await settle();
    assert.equal(draws, 0);
    assert.equal(settings.change({ dataset: {}, value: '' }, draw), false);
    assert.equal(settings.click('nothing-of-anyones', draw, {}), false);
});

test('what became of a picture\'s LoRAs is said in a sentence', () => {
    assert.equal(loraNote({ wanted: 0, placed: 0 }, COMFY), '');
    assert.equal(loraNote(null, COMFY), '');
    assert.equal(loraNote({ wanted: 2, placed: 2 }, COMFY), '2 LoRAs went into it.');
    assert.equal(loraNote({ wanted: 1, placed: 0 }, COMFY), 'The workflow has no model loader a LoRA can follow, so 1 LoRA was left out.');
    assert.equal(loraNote({ wanted: 3, placed: 1 }, COMFY), 'The workflow has no model loader a LoRA can follow, so 2 LoRAs were left out.');
    assert.equal(loraNote({ wanted: 2, placed: 0 }, {}), '2 LoRAs were left out: LoRAs are only used when pictures come from ComfyUI.');
    assert.equal(loraNote({ wanted: 1, placed: 0 }, { source: 'sillytavern' }), '1 LoRA was left out: LoRAs are only used when pictures come from ComfyUI.');
});

test('Copy from DES lays its image settings over the choices here', () => {
    const x = images({ start: { source: 'sillytavern', comfy: { url: 'http://mine:8188', workflow: 'Mine.json' }, portrait: { style: 'mine', negative: 'kept out here' } } });
    x.im.apply({ source: 'comfy', comfy: { workflow: 'Moss.json', steps: 30 }, portrait: { style: 'theirs' } });
    const now = x.prefs.now();
    assert.deepEqual([now.source, now.comfy.url, now.comfy.workflow, now.comfy.steps, now.portrait.style, now.portrait.negative], ['comfy', 'http://mine:8188', 'Moss.json', 30, 'theirs', 'kept out here']);
    assert.deepEqual(x.im.prefs(), now);
});

// ─── The Workshop ──────────────────────────────────────────────────────────

/** FormData that reads a plain object, for forms made without a page. */
class FakeFormData {
    constructor(form) { this.fields = (form && form.__fields) || {}; }
    get(k) { const v = this.fields[k]; return v === undefined ? null : Array.isArray(v) ? v[0] : v; }
    getAll(k) { const v = this.fields[k]; return v === undefined ? [] : Array.isArray(v) ? v : [v]; }
}
const RealFormData = globalThis.FormData;
const withForms = async (fn) => { globalThis.FormData = FakeFormData; try { await fn(); } finally { globalThis.FormData = RealFormData; } };

/** A library with Mara, who has a picture, an Appearance and a LoRA on Base and a version for Bloodwine with its own. */
function library() {
    let lib = L.emptyLibrary();
    const mara = L.addCharacter(lib, { name: 'Mara', kind: 'npc' }, 1, rnd); lib = mara.library;
    const jack = L.addCharacter(lib, { name: 'Jack', kind: 'player' }, 1, rnd); lib = jack.library;
    const id = mara.character.id;
    lib = L.updateCharacter(lib, id, { description: 'A fixer in the rain.', pronouns: 'she/her', appearance: 'Red coat, grey eyes.', loras: [{ name: 'mira_face', strength: 0.8 }], portrait: `dwe-portrait-${id}-1.png` }, 2);
    lib = V.addVersion(lib, id, { campaign: WINE, world: ELD }, 3);
    lib = V.updateIn(lib, id, WINE, { appearance: 'Black lace, pale.', loras: [{ name: 'mira_vampire', strength: 0.7 }] }, 4);
    return { lib, mara: id, jack: jack.character.id };
}

/** The real Workshop over a library in memory, with image generation's stand-ins behind it. */
async function workshop(lib, opts = {}) {
    const x = images(opts);
    const disk = makeMemoryDisk();
    const characters = makeLibraryStore(disk);
    let held = await characters.save(lib);
    let route = { level: 'characters' };
    let ui = {};
    let draws = 0;
    let clock = 100;
    const read = [];
    const host = {
        root: () => x.root,
        library: () => held,
        setLibrary(next) { held = next; },
        setUi(patch) { ui = { ...ui, ...patch }; },
        draw() { draws++; },
        async change(fn) { let ok = false; try { await fn(); ui = {}; ok = true; } catch (err) { ui = { error: String(err.message || err) }; } draws++; return ok; },
        go(next) { route = next; ui = {}; },
        route: () => route,
    };
    const readPicture = async (file) => { read.push(file); if (file.bad) throw new Error('bad'); return { type: 'image/png', base64: `pic:${file.blob}` }; };
    const shop = makeWorkshop(host, { characters, readPicture, images: x.im, now: () => ++clock, log: quiet });
    return { ...x, disk, characters, shop, read, lib: () => held, ui: () => ui, draws: () => draws, at: (r) => { route = r; } };
}

test('a character\'s LoRAs are kept on their record, each version its own, and saved from the sheet', async () => withForms(async () => {
    assert.ok(L.VERSIONED.includes('loras'));
    const { lib, mara } = library();
    const c = L.findCharacter(lib, mara);
    assert.deepEqual(c.loras, [{ name: 'mira_face', strength: 0.8 }]);
    assert.deepEqual(V.versionOf(c, WINE).loras, [{ name: 'mira_vampire', strength: 0.7 }]);
    assert.deepEqual(V.characterIn(c, WINE).loras, [{ name: 'mira_vampire', strength: 0.7 }]);
    assert.deepEqual(L.normalizeCharacter({ id: mara, name: 'Mara', loras: 'not a list' }).loras, []);
    assert.deepEqual(L.normalizeCharacter({ id: mara, name: 'Mara' }).loras, [], 'an older file has none');
    assert.deepEqual(L.normalizeCharacter({ id: mara, name: 'Mara', loras: [{ name: 'a' }, { name: 'bad"name' }, 7] }).loras, [{ name: 'a', strength: 1 }]);

    const x = await workshop(lib);
    const fields = { name: 'Mara', kind: 'npc', pronouns: 'she/her', aliases: '', description: 'A fixer in the rain.', appearance: 'Red coat, grey eyes.', bubbleFillAuto: 'on', bubbleInkAuto: 'on' };
    x.at({ level: 'character', characterId: mara });
    x.shop.submit('char-save', { dataset: { id: mara }, __fields: { ...fields, loras: 'mira_face:0.9\nmoss_style' } });
    await settle();
    assert.deepEqual(L.findCharacter(x.lib(), mara).loras, [{ name: 'mira_face', strength: 0.9 }, { name: 'moss_style', strength: 1 }]);
    assert.deepEqual(V.versionOf(L.findCharacter(x.lib(), mara), WINE).loras, [{ name: 'mira_vampire', strength: 0.7 }], 'the version keeps its own');

    x.at({ level: 'character', characterId: mara, version: WINE });
    x.shop.submit('char-save', { dataset: { id: mara }, __fields: { ...fields, appearance: 'Black lace, pale.', loras: '' } });
    await settle();
    assert.deepEqual(V.versionOf(L.findCharacter(x.lib(), mara), WINE).loras, [], 'emptied on the version');
    assert.equal(L.findCharacter(x.lib(), mara).loras.length, 2, 'and Base keeps its own');

    // A form without the box (an older page) changes none
    x.shop.submit('char-save', { dataset: { id: mara }, __fields: { ...fields, name: 'Mara Vale' } });
    await settle();
    assert.equal(L.findCharacter(x.lib(), mara).name, 'Mara Vale');
    assert.equal(L.findCharacter(x.lib(), mara).loras.length, 2);
}));

test('"Generate picture" draws from the sheet as it stands, shows the picture first, and it is theirs only once used', async () => {
    const { lib, mara } = library();
    const x = await workshop(lib, { start: COMFY });
    const old = L.findCharacter(lib, mara).portrait;
    await x.characters.savePortrait(old, 'old');
    x.at({ level: 'character', characterId: mara });
    const btn = { dataset: { id: mara }, sheet: { name: 'Mara', pronouns: 'she/her', description: 'A fixer.', appearance: 'Blue coat, typed and not saved', loras: 'typed_lora:0.5' } };

    assert.equal(x.shop.click('portrait-make', btn), true);
    assert.equal(x.sources.started.length, 1);
    const asked = x.sources.started[0].request;
    assert.equal(asked.prompt, 'Blue coat, typed and not saved', 'what is in the box, saved or not');
    assert.deepEqual(asked.loras, [{ name: 'typed_lora', strength: 0.5 }]);
    assert.deepEqual(x.im.view().job, { kind: 'portrait', id: mara, v: '', since: 1000 });
    assert.match(x.page.last('portrait'), /data-image-part="portrait"[\s\S]*disabled>Drawing…[\s\S]*data-action="portrait-stop"/);
    assert.equal(x.draws(), 0, 'nothing is drawn again while a picture is made');

    x.shop.click('portrait-make', btn);
    x.im.click('images-sample');
    assert.equal(x.sources.started.length, 1, 'one picture at a time, whoever asks');

    const blob = x.sources.started[0].finish({ wanted: 1, placed: 1 });
    await settle();
    assert.deepEqual(x.im.view().made, { id: mara, v: '', url: 'blob:1', note: '1 LoRA went into it.', saving: false });
    assert.match(x.page.last('portrait'), /<img src="blob:1"[\s\S]*data-action="portrait-keep"[\s\S]*Try again[\s\S]*data-action="portrait-discard"/);
    assert.equal(L.findCharacter(x.lib(), mara).portrait, old, 'not theirs yet');
    assert.equal(x.draws(), 0);

    // "Try again" replaces the picture that was waiting
    x.shop.click('portrait-make', btn);
    assert.match(x.page.last('portrait'), /disabled>Drawing…/);
    const second = x.sources.started[1].finish();
    await settle();
    assert.equal(x.im.view().made.url, 'blob:2');
    assert.deepEqual(x.urls.dropped, ['blob:1']);
    assert.notEqual(second, blob);

    // "Use this picture": saved as the character's own, the old file removed, and what was typed put back after the one redraw
    assert.equal(x.shop.click('portrait-keep', { dataset: { id: mara } }), true);
    assert.match(x.page.last('portrait'), /disabled>Saving picture…/);
    await settle();
    const now = L.findCharacter(x.lib(), mara).portrait;
    assert.match(now, new RegExp(`^dwe-portrait-${mara}-\\d+\\.png$`));
    assert.notEqual(now, old);
    assert.deepEqual(x.read, [second], 'the picture that was shown is the one kept');
    assert.match(String(x.disk.files.get(now)), /pic:2$/);
    assert.ok(x.disk.files.has(old), 'the picture it replaced is kept while the campaign\'s version still shows it');
    assert.equal(x.im.view().made, null);
    assert.deepEqual(x.urls.dropped, ['blob:1', 'blob:2']);
    assert.equal(x.draws(), 1, 'the one redraw');
    assert.deepEqual(x.page.put_back, [{ was: 'typed' }], 'and what was typed in the sheet is put back after it');
    assert.equal(V.versionOf(L.findCharacter(x.lib(), mara), WINE).portrait, old, 'the campaign\'s version still shows the picture it had');

    // A second one used: the first, which nothing shows any more, is removed
    x.shop.click('portrait-make', btn);
    x.sources.started[2].finish();
    await settle();
    x.shop.click('portrait-keep', { dataset: { id: mara } });
    await settle();
    const newer = L.findCharacter(x.lib(), mara).portrait;
    assert.notEqual(newer, now);
    assert.ok(x.disk.files.has(newer) && !x.disk.files.has(now), 'the picture it replaced is removed');
});

test('a picture is made for the version on the screen, and only that version can take it', async () => {
    const { lib, mara } = library();
    const x = await workshop(lib, { start: COMFY });
    const old = L.findCharacter(lib, mara).portrait;
    await x.characters.savePortrait(old, 'old');
    x.at({ level: 'character', characterId: mara, version: WINE });

    // No sheet on the page (another tab): the version's saved Appearance and LoRAs
    x.shop.click('portrait-make', { dataset: { id: mara } });
    const asked = x.sources.started[0].request;
    assert.equal(asked.prompt, 'Black lace, pale.');
    assert.deepEqual(asked.loras, [{ name: 'mira_vampire', strength: 0.7 }]);
    assert.equal(x.im.view().job.v, WINE);
    x.sources.started[0].finish();
    await settle();
    assert.equal(x.im.view().made.v, WINE);

    // Looked at from Base: it is not offered, and can't be taken
    x.at({ level: 'character', characterId: mara });
    x.shop.click('portrait-keep', { dataset: { id: mara } });
    await settle();
    assert.equal(x.read.length, 0);
    assert.equal(L.findCharacter(x.lib(), mara).portrait, old);
    assert.ok(x.im.view().made, 'it waits for its own version');

    x.at({ level: 'character', characterId: mara, version: WINE });
    x.shop.click('portrait-keep', { dataset: { id: mara } });
    await settle();
    const c = L.findCharacter(x.lib(), mara);
    assert.notEqual(V.versionOf(c, WINE).portrait, old);
    assert.equal(c.portrait, old, 'Base keeps its picture');
    assert.ok(x.disk.files.has(old), 'and its file, which Base still uses');
    assert.equal(x.im.view().made, null);
});

test('a picture that can\'t be asked for, fails, is stopped or is discarded leaves the character as they were', async () => {
    const { lib, mara, jack } = library();
    const x = await workshop(lib, { start: { source: 'comfy' } });
    x.at({ level: 'character', characterId: mara });

    // Nothing to draw from
    x.shop.click('portrait-make', { dataset: { id: jack }, sheet: { appearance: '   ', loras: '' } });
    assert.equal(x.sources.started.length, 0);
    assert.deepEqual(x.im.view().flaw, { id: jack, v: '', words: 'There is nothing to draw from yet. Write how they look in the Appearance box, or press "Write it for me" under it.' });

    // Not set up: says so and where
    x.shop.click('portrait-make', { dataset: { id: mara } });
    assert.equal(x.sources.started.length, 0);
    assert.equal(x.im.view().flaw.words, 'No ComfyUI workflow is chosen yet. Pictures are set up on the Image generation page in Settings.');
    assert.match(x.page.last('portrait'), /role="alert">No ComfyUI workflow is chosen yet\.[\s\S]*dwe-btn-main dwe-image-setup/);

    x.prefs.set(COMFY);
    x.shop.click('portrait-make', { dataset: { id: 'char_nobody0001' } });
    assert.equal(x.sources.started.length, 0, 'a character that is gone asks for nothing');

    // A failure is said under the picture, and the next try clears it
    x.shop.click('portrait-make', { dataset: { id: mara } });
    assert.equal(x.im.view().flaw, null);
    x.sources.started[0].fail(Object.assign(new Error('ComfyUI did not answer.'), { said: true }));
    await settle();
    assert.deepEqual(x.im.view().flaw, { id: mara, v: '', words: 'ComfyUI did not answer.' });
    assert.match(x.page.last('portrait'), /role="alert">ComfyUI did not answer\./);

    // Stopped: nothing to say
    x.shop.click('portrait-make', { dataset: { id: mara } });
    assert.equal(x.shop.click('portrait-stop', { dataset: { id: mara } }), true);
    await settle();
    assert.deepEqual([x.sources.started[1].stopped, x.im.view().job, x.im.view().flaw, x.im.view().made], [true, null, null, null]);

    // Discarded
    x.shop.click('portrait-make', { dataset: { id: mara } });
    x.sources.started[2].finish();
    await settle();
    assert.equal(x.im.view().made.url, 'blob:1');
    x.shop.click('portrait-discard', { dataset: { id: jack } });
    assert.ok(x.im.view().made, 'another character\'s button discards nothing');
    x.shop.click('portrait-discard', { dataset: { id: mara } });
    assert.equal(x.im.view().made, null);
    assert.deepEqual(x.urls.dropped, ['blob:1']);
    assert.ok(!x.page.last('portrait').includes('blob:1'));

    assert.equal(L.findCharacter(x.lib(), mara).portrait, L.findCharacter(lib, mara).portrait);
    assert.equal(x.read.length, 0);
    assert.equal(x.draws(), 0);

    // A picture that can't be saved stays on offer
    x.shop.click('portrait-make', { dataset: { id: mara } });
    const bad = x.sources.started[3].finish();
    bad.bad = true;
    await settle();
    x.shop.click('portrait-keep', { dataset: { id: mara } });
    await settle();
    assert.deepEqual([x.im.view().made.url, x.im.view().made.saving], ['blob:2', false]);
    assert.equal(L.findCharacter(x.lib(), mara).portrait, L.findCharacter(lib, mara).portrait);
});

test('with SillyTavern\'s extension as the source a character\'s LoRAs are left out, and the picture says so', async () => {
    const { lib, mara } = library();
    const x = await workshop(lib, { sources: fakeSources({ ready: true, service: 'novel' }) });
    x.at({ level: 'character', characterId: mara });
    x.shop.click('portrait-make', { dataset: { id: mara } });
    assert.equal(x.sources.started[0].prefs.source, 'sillytavern');
    x.sources.started[0].finish({ wanted: 1, placed: 0 });
    await settle();
    assert.equal(x.im.view().made.note, '1 LoRA was left out: LoRAs are only used when pictures come from ComfyUI.');

    // Switched off: refused before anything is asked
    const off = await workshop(lib, { sources: fakeSources({ ready: false, service: '' }) });
    off.at({ level: 'character', characterId: mara });
    off.shop.click('portrait-make', { dataset: { id: mara } });
    assert.equal(off.sources.started.length, 0);
    assert.match(off.im.view().flaw.words, /Image Generation extension is switched off or not loaded\. Pictures are set up on the Image generation page in Settings\./);
});

test('"Write it for me" has the model write the Appearance box from the sheet as it stands, and saves nothing', async () => {
    const { lib, mara } = library();
    const asked = [];
    let answer = 'Here is the description:\n\nlate twenties, lean build, red coat, grey eyes';
    let hold = null;
    const ask = async (request) => { asked.push(request); if (hold) await hold; if (answer instanceof Error) throw answer; return answer; };
    const x = await workshop(lib, { ask });
    x.at({ level: 'character', characterId: mara });
    const spot = { text: 'red coat' };
    const btn = { dataset: { id: mara }, spot, sheet: { name: 'Mara Vale', pronouns: 'she/her', description: 'Typed, not saved.', appearance: 'red coat', loras: '' } };

    let open;
    hold = new Promise(r => { open = r; });
    assert.equal(x.shop.click('look-write', btn), true);
    assert.equal(spot.writing, true);
    x.shop.click('look-write', btn);
    await settle();
    assert.equal(asked.length, 1, 'one request at a time');
    assert.match(asked[0].prompt, /The character: Mara Vale \(she\/her\)/);
    assert.match(asked[0].prompt, /Typed, not saved\./);
    assert.match(asked[0].prompt, /fill in what it leaves out:\nred coat/);
    open();
    hold = null;
    await settle();
    assert.equal(spot.writing, false);
    assert.equal(spot.text, 'late twenties, lean build, red coat, grey eyes');
    assert.equal(L.findCharacter(x.lib(), mara).appearance, 'Red coat, grey eyes.', 'nothing is saved until Save');
    assert.equal(x.draws(), 0);

    // "Put back what I had"
    assert.equal(x.shop.click('look-undo', btn), true);
    assert.equal(spot.text, 'red coat');
    x.shop.click('look-undo', btn);
    assert.equal(spot.text, 'late twenties, lean build, red coat, grey eyes');

    // The model says nothing, or can't be asked: the box is left alone and the row says so
    answer = '  ';
    x.shop.click('look-write', btn);
    await settle();
    assert.deepEqual(spot.said, ['The model wrote nothing. Try again. Nothing in the box was changed.', true]);
    assert.equal(spot.text, 'late twenties, lean build, red coat, grey eyes');
    answer = new Error('no connection');
    x.shop.click('look-write', btn);
    await settle();
    assert.match(spot.said[0], /The model could not be asked\./);
    assert.equal(spot.said[1], true);

    // A page left while the model wrote: the answer is dropped
    answer = 'something else entirely';
    const leftBehind = { text: 'mine' };
    x.shop.click('look-write', { dataset: { id: mara }, spot: leftBehind });
    leftBehind.gone = true;
    await settle();
    assert.equal(leftBehind.text, 'mine');
    assert.match(asked.at(-1).prompt, /The character: Mara Vale|The character: Mara/, 'with no sheet, the saved character');

    // A button that is not in a row does nothing; with no model to ask, the row says so
    assert.equal(x.shop.click('look-write', { dataset: { id: mara } }), true);
    const none = await workshop(lib);
    none.at({ level: 'character', characterId: mara });
    const dry = { text: '' };
    none.shop.click('look-write', { dataset: { id: mara }, spot: dry });
    assert.deepEqual(dry.said, ['Writing one needs SillyTavern, connected to a model.', true]);

    assert.equal(x.shop.click('some-other-button', { dataset: {} }), false, 'a button that is nobody\'s is still nobody\'s');
});

// ─── Copy from DES ─────────────────────────────────────────────────────────

const desWithLoras = () => ({
    userCharacters: {
        Jack: { injection: { description: 'A courier.' }, appearance: 'Leather jacket.', loras: 'jack_face:0.9\nmoss_style:0.4' },
        Eli: { injection: { description: 'A medic.' } },
    },
    characterInjection: { Roxy: { description: 'Roxy.' } },
    characterAppearance: { Roxy: 'Pink hair.' },
    characterLoras: { Roxy: 'roxy_face:0.8', Eli: 'eli_face', Loner: 'loner_style:0.3' },
    knownCharacters: { Roxy: {}, Loner: {} },
    lorebook: { campaigns: { camp_wine: { name: 'Bloodwine' } } },
    campaignProfiles: { camp_wine: { Roxy: { appearance: 'Pale, in lace.', loras: 'roxy_vampire:0.7' } } },
});

test('Copy from DES reads each character\'s LoRAs, the player\'s own card first', () => {
    const found = readDes(desWithLoras());
    const of = (key) => found.characters.find(c => c.key === key);
    assert.deepEqual(of('user:jack').loras, [{ name: 'jack_face', strength: 0.9 }, { name: 'moss_style', strength: 0.4 }]);
    assert.deepEqual(of('user:eli').loras, [{ name: 'eli_face', strength: 1 }], 'a player with none on the card gets the list kept under their name');
    assert.deepEqual(of('npc:roxy').loras, [{ name: 'roxy_face', strength: 0.8 }]);
    assert.deepEqual(of('npc:roxy').versions.map(v => [v.campaign, v.loras]), [['camp_wine', [{ name: 'roxy_vampire', strength: 0.7 }]]]);
    assert.deepEqual(of('npc:loner').loras, [{ name: 'loner_style', strength: 0.3 }], 'LoRAs alone are enough for a character to count as written');
    assert.equal(of('npc:eli'), undefined, 'a player\'s LoRAs kept under their name do not make a second character of them');
    assert.deepEqual(found.characters.map(c => c.key), ['user:jack', 'user:eli', 'npc:roxy', 'npc:loner']);
});

test('LoRAs come with a new character and its versions, and fill in on one brought before, never over ones set here', () => {
    const des = desWithLoras();
    const places = [{ world: ELD, worldName: 'The Eld', campaign: WINE, campaignName: 'Bloodwine', icon: '' }];
    const links = { camp_wine: WINE };

    // A first run: everything arrives with its LoRAs
    const first = importInto(L.emptyLibrary(), readDes(des), { now: 5, random: rnd, links, places });
    const roxy = first.library.characters.find(c => c.name === 'Roxy');
    assert.deepEqual(roxy.loras, [{ name: 'roxy_face', strength: 0.8 }]);
    assert.deepEqual(V.versionOf(roxy, WINE).loras, [{ name: 'roxy_vampire', strength: 0.7 }]);
    assert.deepEqual(planImport(first.library, readDes(des), { links, places }).loras, [], 'nothing is owed after it');

    // Brought before LoRAs came along: a later run fills them in
    const before = { ...first.library, characters: first.library.characters.map(c => ({ ...c, loras: [], versions: c.versions.map(v => ({ ...v, loras: [] })) })) };
    const plan = planImport(before, readDes(des), { links, places });
    assert.deepEqual(plan.loras.map(c => c.key).sort(), ['npc:loner', 'npc:roxy', 'user:eli', 'user:jack']);
    assert.equal(plan.fresh.length, 0);
    const filled = importInto(before, readDes(des), { now: 9, random: rnd, links, places });
    assert.equal(filled.added.length, 0, 'nobody is added twice');
    const roxy2 = filled.library.characters.find(c => c.name === 'Roxy');
    assert.deepEqual([roxy2.loras, V.versionOf(roxy2, WINE).loras], [[{ name: 'roxy_face', strength: 0.8 }], [{ name: 'roxy_vampire', strength: 0.7 }]]);
    assert.deepEqual(filled.library.characters.find(c => c.name === 'Jack').loras.map(l => l.name), ['jack_face', 'moss_style']);

    // Set here since: left exactly as they are, on the character and on the version
    const mine = { ...first.library, characters: first.library.characters.map(c => (c.name === 'Roxy' ? { ...c, loras: [{ name: 'mine', strength: 1 }], versions: c.versions.map(v => ({ ...v, loras: [{ name: 'mine_too', strength: 1 }] })) } : c)) };
    des.characterLoras.Roxy = 'changed_in_des:1';
    des.campaignProfiles.camp_wine.Roxy.loras = 'changed_too:1';
    assert.deepEqual(planImport(mine, readDes(des), { links, places }).loras, []);
    const kept = importInto(mine, readDes(des), { now: 12, random: rnd, links, places }).library.characters.find(c => c.name === 'Roxy');
    assert.deepEqual([kept.loras, V.versionOf(kept, WINE).loras], [[{ name: 'mine', strength: 1 }], [{ name: 'mine_too', strength: 1 }]]);

    // Only the version is without: only the version is filled
    const half = { ...first.library, characters: first.library.characters.map(c => (c.name === 'Roxy' ? { ...c, loras: [{ name: 'mine', strength: 1 }], versions: c.versions.map(v => ({ ...v, loras: [] })) } : c)) };
    assert.deepEqual(planImport(half, readDes(des), { links, places }).loras.map(c => c.key), ['npc:roxy']);
    const halved = importInto(half, readDes(des), { now: 13, random: rnd, links, places }).library.characters.find(c => c.name === 'Roxy');
    assert.deepEqual([halved.loras, V.versionOf(halved, WINE).loras], [[{ name: 'mine', strength: 1 }], [{ name: 'changed_too', strength: 1 }]]);
});

test('DES\'s image settings come as a part to lay over the choices here: only what DES had, and never a key', () => {
    const des = {
        imageGen: {
            v: 2, source: 'comfy', apiKey: 'sk-should-never-travel',
            comfy: { url: 'http://127.0.0.1:8189', workflow: 'Moss.json', steps: 25, cfg: 2.5, sampler: 'er_sde', scheduler: 'simple', model: '', clip: '', vae: '', timeoutSec: 240, key: 'also-not' },
            portraits: { mode: 'missing', size: 'portrait', preamble: 'moss style, portrait', negative: '', notify: true, loras: [{ name: 'moss_style', strength: 0.6 }] },
            places: { size: 'landscape' },
        },
    };
    const part = settingsFromDes(des).images;
    assert.deepEqual(part, {
        source: 'comfy',
        comfy: { url: 'http://127.0.0.1:8189', workflow: 'Moss.json', sampler: 'er_sde', scheduler: 'simple', steps: 25, cfg: 2.5, timeout: 240 },
        portrait: { size: 'tall', style: 'moss style, portrait', loras: [{ name: 'moss_style', strength: 0.6 }] },
    });
    assert.ok(!JSON.stringify(part).includes('never-travel') && !JSON.stringify(part).includes('also-not'));

    // Laid over what is here: an empty box in DES never empties one here
    const here = G.normalizeImagePrefs({ comfy: { model: 'mine.safetensors' }, portrait: { negative: 'text, watermark' } });
    const after = G.layOver(here, part);
    assert.deepEqual([after.source, after.comfy.model, after.comfy.workflow, after.comfy.timeout, after.portrait.negative, after.portrait.size], ['comfy', 'mine.safetensors', 'Moss.json', 240, 'text, watermark', 'tall']);

    // A DES from before it had an Image Generation page brings none
    assert.equal(settingsFromDes({}).images, undefined);
    assert.equal(settingsFromDes({ imageGen: { source: 'comfy' } }).images, undefined, 'no version, no page');
    assert.equal(G.prefsFromDes(null), null);
    assert.deepEqual(G.prefsFromDes({ v: 1, source: 'something-else', portraits: { size: 'huge' } }), { comfy: {}, portrait: {} }, 'a source or a size that is not one of ours is left as it is here');
    assert.deepEqual(G.prefsFromDes({ v: 1, portraits: { size: 'landscape' } }).portrait, { size: 'wide' });
});
