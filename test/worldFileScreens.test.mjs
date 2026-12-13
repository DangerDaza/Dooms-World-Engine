/**
 * The Export and Import screens and what their buttons do
 * (src/worldFileScreens.js, src/worldFileActions.js), against a home in
 * memory. The same on a page is in test/worldFile.browser.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderScreen } from '../src/screens.js';
import { renderWorldsPanel } from '../src/worldScreens.js';
import { renderWorldFile, sizeText, namesText, replacesText, READ_ERRORS, WORLD_FILE_LEVELS, EXPORT_LEVEL, IMPORT_LEVEL } from '../src/worldFileScreens.js';
import { makeWorldFileActions } from '../src/worldFileActions.js';
import { inspectFile, COPY_MARK, chaptersOf } from '../src/worldFile.js';
import { fileNameOf } from '../src/store.js';
import { LIBRARY_FILE, findCharacter, updateCharacter } from '../src/library.js';
import { rename } from '../src/model.js';
import { home, nightCity, snapshot, changes } from './support/worldFileHome.mjs';

const quiet = { warn() {}, error() {}, log() {} };
const NOW = 1000 * 86400000;

/** The screens' buttons over a home, with a page that keeps what it is handed. */
function controls(h, { openChat = null, outside = false, saves = true } = {}) {
    const t = { draws: 0, library: null, booksChanged: 0, settled: 0, saved: [], released: [], route: { level: 'worlds' } };
    const host = {
        draw() { t.draws++; },
        route: () => t.route,
        setLibrary(lib) { t.library = lib; },
        booksChanged() { t.booksChanged++; },
        async settle() { t.settled++; },
    };
    const page = {
        save(blob, name) { if (!saves) return ''; t.saved.push({ blob, name }); return `blob:test/${t.saved.length}`; },
        release(url) { t.released.push(url); },
    };
    const deps = outside ? { store: h.store, characters: h.characters, lorebooks: h.lorebooks } : { store: h.store, characters: h.characters, lorebooks: h.lorebooks, disk: h.disk, st: h.st, page };
    t.actions = makeWorldFileActions(host, { ...deps, openChat, readForm: (form) => form, now: () => NOW, log: quiet });
    t.view = () => t.actions.view();
    t.html = (route) => renderScreen(route, { worlds: h.store.list(), worldFile: t.view(), now: NOW });
    return t;
}

/** A form as the screens read one: the boxes that are ticked and the choices made. */
const form = (fields = {}) => new Map(Object.entries(fields));
const EXPORT_FORM = { chapters: 'on', pictures: 'on', who: 'world' };
const input = (action, fields, extra = {}) => ({ closest: () => ({ dataset: { action }, form: form(fields), ...extra }) });
const button = (fields) => ({ closest: () => form(fields) });

async function until(check, what) {
    for (let i = 0; i < 2000; i++) {
        if (check()) return;
        await new Promise(r => setImmediate(r));
    }
    assert.fail(`never happened: ${what}`);
}

/** Night City's file, made through the Export screen's own buttons. */
async function madeFile() {
    const a = home();
    const t = await nightCity(a);
    const c = controls(a);
    await c.actions.entered({ level: EXPORT_LEVEL, worldId: t.world.id });
    c.actions.submit('world-export-run', form(EXPORT_FORM));
    await until(() => c.view().exp.status === 'done', 'the file is made');
    const { blob, name } = c.saved[0];
    return { a, t, c, blob, file: Object.assign(blob, { name }) };
}

// ─── Where the screens are reached from ────────────────────────────────────

test('the Worlds screen offers Export for the world in the middle, and Import a world under it', () => {
    const worlds = [{ id: 'w_world00001', name: 'Night City', campaigns: 1, stories: 2, chapters: 2, updatedAt: 0, type: 'city', colours: '', seed: 1 }];
    const panel = renderWorldsPanel(worlds, {}, { focus: 'w_world00001', now: NOW });
    assert.match(panel, /data-action="go" data-route="\{&quot;level&quot;:&quot;world-export&quot;,&quot;worldId&quot;:&quot;w_world00001&quot;\}"[^>]*>Export</);
    assert.match(panel, /data-action="go" data-route="\{&quot;level&quot;:&quot;world-import&quot;\}"[^>]*>Import a world</);
    assert.match(renderWorldsPanel([], {}), /Import a world/, 'also before there is any world');
    assert.deepEqual(WORLD_FILE_LEVELS, [EXPORT_LEVEL, IMPORT_LEVEL]);
});

test('both screens are routes of the app, and each names the way back up', () => {
    const exp = renderScreen({ level: 'world-export', worldId: 'w_world00001' }, { worldFile: { exp: { status: 'looking', name: 'Night City' }, imp: null } });
    assert.match(exp, /<h1 class="dwe-title">Export Night City<\/h1>/);
    assert.match(exp, /class="dwe-crumb" data-action="go" data-route="\{&quot;level&quot;:&quot;worlds&quot;\}">Worlds</);
    assert.match(exp, /class="dwe-crumb" data-action="go" data-route="\{&quot;level&quot;:&quot;world&quot;,&quot;worldId&quot;:&quot;w_world00001&quot;\}">Night City</);
    assert.match(exp, /Looking through the world/);
    const imp = renderScreen({ level: 'world-import' }, { worldFile: { exp: null, imp: { status: 'pick' } } });
    assert.match(imp, /<h1 class="dwe-title">Import a world<\/h1>/);
    assert.match(imp, /<input type="file" data-action="world-file" hidden>/);
    assert.match(imp, /Nothing you already have is replaced unless you choose it/);
    assert.match(renderScreen({ level: 'world-import' }, {}), /Choose a file/, 'before anything is known');
    assert.match(renderScreen({ level: 'world-export', worldId: 'w_world00001' }, {}), /Export World/);
});

test('small wordings: a size, and a list of names', () => {
    assert.equal(sizeText(10), '1 KB');
    assert.equal(sizeText(812 * 1024), '812 KB');
    assert.equal(sizeText(3.44 * 1024 * 1024), '3.4 MB');
    assert.equal(sizeText(48 * 1024 * 1024), '48 MB');
    assert.equal(namesText([]), '');
    assert.equal(namesText([{ name: 'Jack' }]), 'Jack');
    assert.equal(namesText([{ name: 'Jack' }, { name: '' }, { name: 'Rook' }]), 'Jack, Unnamed and Rook');
    assert.equal(namesText(Array.from({ length: 9 }, (_, i) => ({ name: `N${i}` }))), 'N0, N1, N2, N3, N4, N5 and 3 more');
});

// ─── Export ────────────────────────────────────────────────────────────────

test('export: the screen says what goes in, follows the choices, makes the file and hands it to the browser', async () => {
    const a = home();
    const t = await nightCity(a);
    const c = controls(a);
    const route = { level: EXPORT_LEVEL, worldId: t.world.id };
    const before = snapshot(a);
    await c.actions.entered(route);
    assert.equal(c.view().exp.status, 'ready');
    let html = c.html(route);
    assert.match(html, /<form class="dwe-sheet" data-action="world-export-run">/);
    assert.match(html, /The 2 chapters and their chats \(3 messages\)/);
    assert.match(html, /The 2 in this world: 1 plays in it, 1 is named in its chapters/);
    assert.match(html, /Only the 1 who plays in it/);
    assert.match(html, /Every character in the Workshop \(3\)/);
    assert.match(html, /name="who" value="world" data-action="world-export-option" checked/);
    assert.match(html, /name="chapters" data-action="world-export-option" checked/);
    assert.match(html, /Their pictures \(2\)/);
    assert.match(html, /and a copy of every SillyTavern lorebook they or the characters below link to \(2 as things stand\)/);

    // a choice is changed: what the screen says follows it
    assert.equal(c.actions.change(input('world-export-option', { pictures: 'on', who: 'all' })), true);
    assert.deepEqual(c.view().exp.contents.options, { chapters: false, pictures: true, who: 'all' });
    html = c.html(route);
    assert.match(html, /name="who" value="all" data-action="world-export-option" checked/);
    assert.doesNotMatch(html, /name="chapters" data-action="world-export-option" checked/);
    assert.equal(c.view().exp.contents.counts.characters, 3);

    // the file is made
    assert.equal(c.actions.submit('world-export-run', form(EXPORT_FORM)), true);
    assert.equal(c.view().exp.status, 'building');
    assert.match(c.html(route), /Putting the file together/);
    await until(() => c.view().exp.status === 'done', 'the file is made');
    assert.equal(c.saved.length, 1);
    assert.match(c.saved[0].name, /^Night City \d{4}-\d\d-\d\d\.dweworld$/);
    const found = await inspectFile(c.saved[0].blob);
    assert.equal(found.ok && found.complete, true);
    assert.deepEqual([found.characters.length, found.chats.size, found.pictures.size, found.books.length], [2, 2, 2, 2]);
    html = c.html(route);
    assert.match(html, new RegExp(`<a class="dwe-btn dwe-btn-main dwe-wfile-save" href="blob:test/1" download="${c.saved[0].name}">Save the file</a>`));
    assert.match(html, /The file is ready: <strong>Night City [\d-]+\.dweworld<\/strong>, \d+ KB\./);
    assert.match(html, /2 chapters, with 2 chats \(3 messages\)/);
    assert.match(html, /2 characters with 2 pictures/);
    assert.deepEqual(changes(before, snapshot(a)), { added: [], changed: [], gone: [] }, 'nothing was written');

    // again, with other choices: the first file is let go
    assert.equal(c.actions.click('world-export-again'), true);
    assert.equal(c.view().exp.status, 'ready');
    assert.deepEqual(c.released, ['blob:test/1']);
    c.actions.submit('world-export-run', form({ who: 'tied' }));
    await until(() => c.view().exp.status === 'done', 'the second file is made');
    const bare = await inspectFile(c.saved[1].blob);
    assert.deepEqual([bare.characters.length, bare.chats.size, bare.pictures.size, bare.head.with.chapters], [1, 0, 0, false]);
    assert.match(c.html(route), /No chapters or chats/);

    // leaving lets the file go and forgets the chats that were read
    c.actions.left();
    assert.deepEqual(c.released, ['blob:test/1', 'blob:test/2']);
    assert.deepEqual(c.view(), { exp: null, imp: null });
    assert.equal(c.actions.click('some-other-button'), false);
    assert.equal(c.actions.submit('some-other-form', form()), false);
    assert.equal(c.actions.change(input('some-other-input', {})), false);
});

test('export: what could not be read is said on the screen, before and after', async () => {
    const a = home();
    const t = await nightCity(a);
    a.st.chats.delete(t.chat2);
    await a.disk.remove(t.smile);
    const c = controls(a, { openChat: { ref: () => ({ worldId: t.world.id }), busy: () => true } });
    const route = { level: EXPORT_LEVEL, worldId: t.world.id };
    await c.actions.entered(route);
    let html = c.html(route);
    assert.match(html, /role="alert">The chat of 1 chapter could not be read and will not be in the file: What is owed\./);
    assert.match(html, /A reply is being written in this world right now/);
    c.actions.submit('world-export-run', form(EXPORT_FORM));
    await until(() => c.view().exp.status === 'done', 'the file is made');
    html = c.html(route);
    assert.match(html, /role="alert">1 picture could not be read and is not in the file\./);
    assert.match(html, /2 chapters, with 1 chat/);
});

test('export: a world that can\'t be read, a browser that won\'t save, and a page outside SillyTavern each say so and write nothing', async () => {
    const a = home();
    const t = await nightCity(a);

    const gone = controls(a);
    await gone.actions.entered({ level: EXPORT_LEVEL, worldId: 'w_nothere0001' });
    assert.equal(gone.view().exp.status, 'gone');
    assert.match(gone.html({ level: EXPORT_LEVEL, worldId: 'w_nothere0001' }), /role="alert">This world could not be read, so no file was made\./);
    assert.match(gone.html({ level: EXPORT_LEVEL, worldId: 'w_nothere0001' }), /Back to Worlds/);

    const wont = controls(a, { saves: false });
    const route = { level: EXPORT_LEVEL, worldId: t.world.id };
    await wont.actions.entered(route);
    wont.actions.submit('world-export-run', form(EXPORT_FORM));
    await until(() => wont.view().exp.error, 'it says the browser would not save it');
    assert.equal(wont.view().exp.status, 'ready');
    assert.match(wont.html(route), /role="alert">The file was made, but this browser would not save it\./);

    const outside = controls(a, { outside: true });
    await outside.actions.entered(route);
    assert.equal(outside.view().exp.status, 'gone');
    assert.match(outside.html(route), /Worlds can only be exported and imported inside SillyTavern\./);
    await outside.actions.entered({ level: IMPORT_LEVEL });
    assert.match(outside.html({ level: IMPORT_LEVEL }), /Worlds can only be exported and imported inside SillyTavern\./);
    await outside.actions.pick(new Blob(['{}']));
    assert.equal(outside.view().imp.status, 'pick');
});

// ─── Import ────────────────────────────────────────────────────────────────

test('import: a file is read and shown before anything is brought in; with nothing to replace, Import just does it', async () => {
    const { t, file } = await madeFile();
    const b = home();
    const c = controls(b);
    const route = { level: IMPORT_LEVEL };
    await c.actions.entered(route);
    assert.equal(c.view().imp.status, 'pick');

    assert.equal(c.actions.change(input('world-file', {}, { files: [file] })), true);
    assert.equal(c.view().imp.status, 'reading');
    assert.match(c.html(route), /Reading Night City [\d-]+\.dweworld/);
    await until(() => c.view().imp.status === 'review', 'the file is read');
    assert.deepEqual(snapshot(b), {}, 'reading a file writes nothing');
    let html = c.html(route);
    assert.match(html, /<strong>Night City<\/strong>, made today/);
    assert.match(html, /1 campaign, 2 stories, 2 chapters with 2 chats/);
    assert.match(html, /2 characters with 2 pictures/);
    assert.match(html, /"Night City" is not in your worlds yet\. It is added as it is\./);
    assert.match(html, /2 characters are new and are added to your Workshop\./);
    assert.match(html, /2 lorebooks are new and are added to SillyTavern\./);
    assert.match(html, /2 stats and skills these characters use are added to your stat list\./);
    assert.doesNotMatch(html, /type="radio"/, 'nothing to choose');
    assert.match(html, /<button type="submit" class="dwe-btn dwe-btn-main">Import<\/button>/);
    assert.equal(replacesText(c.view().imp), '');

    assert.equal(c.actions.submit('world-import-run', form()), true);
    await until(() => c.view().imp.status === 'done', 'the import finishes');
    assert.equal(c.settled, 1, 'anything typed in the Lorebooks tab was written first');
    assert.equal(c.booksChanged, 1);
    assert.deepEqual(c.library.characters.map(x => x.name), ['Jack', 'Mara'], 'the app is handed the library as it is now');
    html = c.html(route);
    assert.match(html, /Done\. "Night City" is in your worlds\./);
    assert.match(html, /2 chats brought in, each as a new chat file/);
    assert.match(html, /2 characters added to your Workshop/);
    assert.match(html, /2 pictures copied in/);
    assert.match(html, /2 lorebooks were written to SillyTavern/);
    assert.deepEqual(b.books.names().sort(), ['Mara\'s past', 'The city']);
    assert.match(html, new RegExp(`data-route="\\{&quot;level&quot;:&quot;world&quot;,&quot;worldId&quot;:&quot;${t.world.id}&quot;\\}">Open the world<`));
    assert.deepEqual(b.store.list().map(w => w.name), ['Night City']);

    // pressing Import again does nothing: the file was let go
    c.actions.submit('world-import-run', form());
    assert.equal(c.view().imp.status, 'done');
});

test('import: a file that is not a world file is refused in plain words, and nothing is read from it', async () => {
    const b = home();
    const c = controls(b);
    await c.actions.entered({ level: IMPORT_LEVEL });
    for (const [text, error] of [['', 'empty'], ['{"user_name":"Jack"}\n{"mes":"a chat"}\n', 'not-ours'], ['{"dwe":"dooms-world-engine/world","v":99}\n', 'newer'], ['{"dwe":"dooms-world-engine/world","v":1}\n', 'no-world']]) {
        await c.actions.pick(Object.assign(new Blob([text]), { name: 'holiday.png' }));
        assert.equal(c.view().imp.status, 'pick');
        assert.equal(c.view().imp.error, READ_ERRORS[error]);
        assert.match(c.html({ level: IMPORT_LEVEL }), /role="alert">/);
    }
    c.actions.submit('world-import-run', form());
    assert.equal(c.view().imp.status, 'pick', 'there is nothing to import');
    assert.deepEqual(snapshot(b), {});
    await c.actions.pick(null);
    assert.equal(c.view().imp.status, 'pick');
});

test('import: a world I already have comes in beside mine unless I choose to replace it, and replacing asks first', async () => {
    const { t, file } = await madeFile();
    const b = home();
    const c = controls(b);
    const route = { level: IMPORT_LEVEL };
    await c.actions.entered(route);
    await c.actions.pick(file);
    c.actions.submit('world-import-run', form());
    await until(() => c.view().imp.status === 'done', 'the first import');
    await b.store.save(rename(await b.store.load(t.world.id), [], 'My Night City', NOW - 3 * 86400000));

    // the same file again
    await c.actions.pick(file);
    let html = c.html(route);
    assert.match(html, /You already have this world: "My Night City", changed 3 days ago\./);
    assert.match(html, /name="world" value="copy" data-action="world-import-option" checked> <span>Add the file's beside it, as "Night City \(imported\)"\. Mine stays as it is\./);
    assert.match(html, /name="world" value="replace" data-action="world-import-option"> <span>Put the file's in place of mine/);
    assert.match(html, /2 characters are in your Workshop already, the same as in the file\. Nothing to do\./);
    assert.match(html, /2 lorebooks are in SillyTavern already, the same as in the file\. Nothing to do\./);
    assert.equal(c.view().imp.plan.mode, 'copy');

    // "replace" is picked: the screen says so, and Import asks before doing it
    c.actions.change(input('world-import-option', { world: 'replace' }));
    assert.equal(c.view().imp.plan.mode, 'replace');
    assert.equal(replacesText(c.view().imp), 'your world "My Night City"');
    const before = snapshot(b);
    c.actions.submit('world-import-run', form({ world: 'replace' }));
    assert.equal(c.view().imp.status, 'review');
    assert.equal(c.view().imp.confirming, true);
    html = c.html(route);
    assert.match(html, /This replaces your world &quot;My Night City&quot; with what is in the file\. That can't be undone\./);
    assert.match(html, /data-action="world-import-yes">Replace and import</);
    assert.doesNotMatch(html, /<button type="submit"/, 'the question stands in place of the Import button');
    assert.deepEqual(changes(before, snapshot(b)), { added: [], changed: [], gone: [] }, 'asking writes nothing');

    // "Go back": the question goes away and nothing happened
    assert.equal(c.actions.click('world-import-no'), true);
    assert.equal(c.view().imp.confirming, false);
    assert.deepEqual(changes(before, snapshot(b)), { added: [], changed: [], gone: [] });

    // changing a choice also takes the question away
    c.actions.submit('world-import-run', form({ world: 'replace' }));
    assert.equal(c.view().imp.confirming, true);
    c.actions.change(input('world-import-option', { world: 'copy' }));
    assert.equal(c.view().imp.confirming, false);
    assert.equal(c.view().imp.plan.mode, 'copy');

    // yes
    c.actions.submit('world-import-run', form({ world: 'replace' }));
    assert.equal(c.actions.click('world-import-yes', button({ world: 'replace' })), true);
    await until(() => c.view().imp.status === 'done', 'the replacing import');
    assert.match(c.html(route), /Done\. "Night City" is in your worlds, in place of the one you had\./);
    assert.deepEqual(b.store.list().map(w => w.name), ['Night City']);
    const diff = changes(before, snapshot(b));
    assert.deepEqual(diff.changed, [`file:${fileNameOf(t.world.id)}`]);
    assert.deepEqual(diff.gone, []);

    // and beside mine, which needs no question
    await c.actions.pick(file);
    c.actions.submit('world-import-run', form({ world: 'copy' }));
    await until(() => c.view().imp.status === 'done', 'the copying import');
    assert.match(c.html(route), /Done\. "Night City \(imported\)" is in your worlds, beside the one you had\./);
    assert.deepEqual(b.store.list().map(w => w.name).sort(), ['Night City', `Night City${COPY_MARK}`]);
});

test('import: my world is not replaced while one of its chapters is the chat open in SillyTavern', async () => {
    const { t, file } = await madeFile();
    const b = home();
    let open = { worldId: t.world.id };
    const c = controls(b, { openChat: { ref: () => open, busy: () => false } });
    await c.actions.entered({ level: IMPORT_LEVEL });
    await c.actions.pick(file);
    c.actions.submit('world-import-run', form());
    await until(() => c.view().imp.status === 'done', 'the first import');
    await c.actions.pick(file);
    const before = snapshot(b);
    c.actions.click('world-import-yes', button({ world: 'replace' }));
    assert.equal(c.view().imp.status, 'review');
    assert.match(c.view().imp.error, /A chapter of this world is open in SillyTavern/);
    assert.deepEqual(changes(before, snapshot(b)), { added: [], changed: [], gone: [] });

    // a copy beside it is fine while it is open
    c.actions.submit('world-import-run', form({ world: 'copy' }));
    await until(() => c.view().imp.status === 'done', 'the copy');

    // and once another chat is open, so is replacing
    open = { worldId: 'w_another0001' };
    await c.actions.pick(file);
    c.actions.click('world-import-yes', button({ world: 'replace' }));
    await until(() => c.view().imp.status === 'done', 'the replacing import');
});

test('import: characters and lorebooks of mine that differ are named, kept by default, and replaced only after the question', async () => {
    const { t, file } = await madeFile();
    const b = home();
    const c = controls(b);
    const route = { level: IMPORT_LEVEL };
    await c.actions.entered(route);
    await c.actions.pick(file);
    c.actions.submit('world-import-run', form());
    await until(() => c.view().imp.status === 'done', 'the first import');
    await b.characters.save(updateCharacter(await b.characters.load(), t.mara, { description: 'My Mara.' }, 5));

    await c.actions.pick(file);
    let html = c.html(route);
    assert.match(html, /1 character is in your Workshop already but different from the file's: Mara\./);
    assert.match(html, /name="characters" value="mine" data-action="world-import-option" checked> <span>Keep mine</);
    assert.match(html, /name="characters" value="theirs" data-action="world-import-option"> <span>Use the file's in place of mine/);
    assert.equal(replacesText(c.view().imp), '', 'keeping mine replaces nothing');

    c.actions.change(input('world-import-option', { characters: 'theirs', world: 'replace' }));
    assert.equal(replacesText(c.view().imp), 'your world "Night City" and 1 character');
    c.actions.change(input('world-import-option', { characters: 'theirs' }));
    assert.equal(replacesText(c.view().imp), '1 character');
    const before = snapshot(b);
    c.actions.submit('world-import-run', form({ characters: 'theirs' }));
    assert.equal(c.view().imp.confirming, true);
    assert.match(c.html(route), /This replaces 1 character with what is in the file/);
    assert.equal(snapshot(b)[`file:${LIBRARY_FILE}`], before[`file:${LIBRARY_FILE}`]);
    c.actions.click('world-import-yes', button({ characters: 'theirs' }));
    await until(() => c.view().imp.status === 'done', 'the import');
    assert.equal(findCharacter(await b.characters.load(), t.mara).description, 'A fixer.');
    assert.match(c.html(route), /1 character of yours replaced with the file's/);

    // A lorebook is SillyTavern's own book: one that differs is named, stays as it is by default, and the screen says whose it is.
    const mine = { entries: { 0: { uid: 0, key: ['rain'], comment: 'Rain', content: 'It never rains here.' } } };
    b.books.data.set(t.cityBook, JSON.stringify(mine));
    b.lorebooks.refresh();
    await c.actions.pick(file);
    html = c.html(route);
    assert.match(html, /<legend>Lorebooks<\/legend>[\s\S]*1 lorebook is in SillyTavern already, the same as in the file\. Nothing to do\.[\s\S]*1 lorebook is in SillyTavern already but different from the file's: The city\./);
    assert.match(html, /name="lorebooks" value="mine" data-action="world-import-option" checked> <span>Keep mine</);
    assert.match(html, /Lorebooks are SillyTavern's own\. One that is replaced is replaced for SillyTavern too\./);
    c.actions.change(input('world-import-option', { lorebooks: 'theirs' }));
    assert.equal(replacesText(c.view().imp), '1 lorebook in SillyTavern');
    c.actions.submit('world-import-run', form({ lorebooks: 'theirs' }));
    assert.equal(c.view().imp.confirming, true, 'it asks first');
    assert.match(c.html(route), /This replaces 1 lorebook in SillyTavern with what is in the file/);
    assert.deepEqual(b.books.record(t.cityBook), mine, 'and until the answer nothing is written');
    c.actions.click('world-import-yes', button({ lorebooks: 'theirs' }));
    await until(() => c.view().imp.status === 'done', 'the import');
    assert.equal(b.books.record(t.cityBook).entries[0].content, 'It always rains.');
});

test('import: one that stops says nothing was lost, and Import pressed again carries on', async () => {
    const { t, file } = await madeFile();
    const b = home();
    const c = controls(b);
    const route = { level: IMPORT_LEVEL };
    await c.actions.entered(route);
    await c.actions.pick(file);
    const create = b.st.createChat;
    b.st.createChat = async () => { throw new Error('the connection dropped'); };
    c.actions.submit('world-import-run', form());
    await until(() => c.view().imp.error, 'it says it stopped');
    assert.equal(c.view().imp.status, 'review');
    assert.match(c.html(route), /role="alert">The import stopped before it finished, and the world was not brought in\. Nothing of yours was lost\. Press Import to try again; it carries on\./);
    assert.deepEqual(b.store.list(), []);

    b.st.createChat = create;
    c.actions.submit('world-import-run', form());
    await until(() => c.view().imp.status === 'done', 'the second try');
    assert.deepEqual(chaptersOf(await b.store.load(t.world.id)).map(x => !!x.chapter.chat), [true, true]);
});

test('import: a file left behind never lands on a later screen', async () => {
    const { file } = await madeFile();
    const b = home();
    const c = controls(b);
    await c.actions.entered({ level: IMPORT_LEVEL });
    const slow = c.actions.pick(file);
    c.actions.left();                                // another screen was opened while it was read
    await slow;
    assert.deepEqual(c.view(), { exp: null, imp: null });

    await c.actions.entered({ level: IMPORT_LEVEL });
    const first = c.actions.pick(file);
    const second = c.actions.pick(Object.assign(new Blob(['not a world']), { name: 'other.txt' }));
    await Promise.all([first, second]);
    assert.equal(c.view().imp.status, 'pick', 'the file picked last is the one the screen speaks of');
    assert.equal(c.view().imp.error, READ_ERRORS['not-ours']);
});

// ─── Nothing from a file is ever markup ────────────────────────────────────

test('names from a world, a file and a character are shown as text, never as markup', async () => {
    const evil = '<img src=x onerror=alert(1)>';
    const a = home();
    const t = await nightCity(a);
    await a.store.save(rename(await a.store.load(t.world.id), [], `${evil}"'`, 1));
    await a.characters.save(updateCharacter(await a.characters.load(), t.mara, { name: `Mara ${evil}` }, 2));
    a.st.chats.delete(t.chat2);
    let w = await a.store.load(t.world.id);
    w = await a.store.save({ ...w, campaigns: w.campaigns.map(c => ({ ...c, stories: c.stories.map(s => ({ ...s, chapters: s.chapters.map(ch => (ch.id === t.owed ? { ...ch, title: `Owed ${evil}` } : ch)) })) })) });
    const c = controls(a);
    const route = { level: EXPORT_LEVEL, worldId: t.world.id };
    const shown = [];
    await c.actions.entered(route);
    shown.push(c.html(route));
    c.actions.submit('world-export-run', form({ ...EXPORT_FORM, who: 'all' }));
    await until(() => c.view().exp.status === 'done', 'the file is made');
    shown.push(c.html(route));

    const file = Object.assign(c.saved[0].blob, { name: `${evil}.dweworld` });
    const b = home();
    const d = controls(b);
    await d.actions.entered({ level: IMPORT_LEVEL });
    await d.actions.pick(file);
    shown.push(d.html({ level: IMPORT_LEVEL }));
    d.actions.submit('world-import-run', form());
    await until(() => d.view().imp.status === 'done', 'the import');
    shown.push(d.html({ level: IMPORT_LEVEL }));
    await b.characters.save(updateCharacter(await b.characters.load(), t.mara, { description: 'changed' }, 9));
    await d.actions.pick(file);
    d.actions.submit('world-import-run', form({ world: 'replace', characters: 'theirs' }));
    shown.push(d.html({ level: IMPORT_LEVEL }));
    assert.match(shown[4], /This replaces your world/);
    assert.match(shown[4], /different from the file's: Mara &lt;img/);

    for (const [i, html] of shown.entries()) {
        assert.equal(html.includes('<img'), false, `screen ${i} holds no tag from a name`);
        assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), `screen ${i} shows the name as text`);
    }
    const parts = { header: (title) => `<h1>${title}</h1>`, errorLine: () => '', crumbs: () => '' };
    assert.equal(renderWorldFile({ level: IMPORT_LEVEL }, { imp: { status: 'reading', fileName: evil, progress: { done: 1, total: 2 } } }, parts).includes('<img'), false);
});

test('the review warns about a file that was cut short, has parts it can\'t read, or parts of a kind it doesn\'t know', async () => {
    const { blob } = await madeFile();
    const text = await blob.text();
    const rows = text.split('\n').filter(Boolean);
    const odd = [...rows.slice(0, 5), '{"kind":"canon-memory","of":"char_x"}', 'not json', ...rows.slice(5, 8)].join('\n');    // stops before the second chat
    const b = home();
    const c = controls(b);
    await c.actions.entered({ level: IMPORT_LEVEL });
    await c.actions.pick(Object.assign(new Blob([odd]), { name: 'cut.dweworld' }));
    const html = c.html({ level: IMPORT_LEVEL });
    assert.match(html, /role="alert">This file was cut short: its end is missing/);
    assert.match(html, /role="alert">1 part of this file could not be read and is left out\./);
    assert.match(html, /1 part of this file is of a kind this version does not know, and is left out\. Updating Dooms World Engine may bring it in\./);
    assert.match(html, /1 chapter has no chat in this file\. It comes in with its name and summary, but can't be opened\./);
    assert.match(html, /2 pictures are not in this file, so they are left out\./);

    const bare = await madeFile();
    const d = controls(bare.a);
    await d.actions.entered({ level: EXPORT_LEVEL, worldId: bare.t.world.id });
    d.actions.submit('world-export-run', form({ who: 'world' }));
    await until(() => d.view().exp.status === 'done', 'a file without chapters');
    const e = controls(home());
    await e.actions.entered({ level: IMPORT_LEVEL });
    await e.actions.pick(d.saved[0].blob);
    assert.match(e.html({ level: IMPORT_LEVEL }), /This file was made without chapters\. The world comes in with its campaigns and stories, ready for new chapters\./);
});
