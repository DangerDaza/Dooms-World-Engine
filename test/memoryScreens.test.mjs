/**
 * Memory's screens (src/memoryScreens.js), what their buttons do on the
 * app's own screens (src/memoryActions.js) and the chapter view's Memory
 * panel (src/memoryTool.js), with stand-ins for the page.
 * test/memory.browser.test.mjs presses the same buttons in a browser.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ago, statusLine, memoryBlock, reviewHtml, renderCharacterMemory } from '../src/memoryScreens.js';
import { makeMemoryActions } from '../src/memoryActions.js';
import { makeMemoryTool, NAME } from '../src/memoryTool.js';
import { makeMemoryStore } from '../src/memoryStore.js';
import { makeStore, makeMemoryDisk } from '../src/store.js';
import { emptyMemory, withPart, addFacts, setStanding, addBetween, memoryFileName, partOf, relationWith } from '../src/memory.js';
import { countsOf } from '../src/memoryReview.js';
import * as M from '../src/model.js';

const quiet = { error() {}, warn() {}, log() {} };
const MIN = 60000;
const NOW = 100 * 24 * 60 * MIN;
const SCOPE = 'c_camp000001';
const JACK = { id: 'char_jack0001', name: 'Jack', kind: 'player' };
const MARA = { id: 'char_mara0001', name: 'Mara', kind: 'npc', aliases: ['The Fixer'] };
const RENN = { id: 'char_renn0001', name: 'Renn', kind: 'npc' };
const LIBRARY = { characters: [JACK, MARA, RENN] };

const view = (over = {}) => ({ on: true, every: 10, read: 20, running: false, last: null, chapter: true, left: 3, ...over });
const counts = (kinds) => countsOf(kinds.map(kind => ({ kind })));
const count = (html, piece) => html.split(piece).length - 1;

let n = 0;
const rnd = () => { n = (n + 7) % 97; return n / 97; };

/** Mara's memory: a fact of her own, how she stands with Jack and something between them, in one campaign. */
function marasMemory() {
    return withPart(emptyMemory(MARA.id), SCOPE, (p) => {
        const a = addFacts(p, ['Mara lost her left eye in the cellar fight.'], { by: 'pass', src: {}, label: 'Free them, Chapter 1' }, NOW - 5 * MIN, rnd).part;
        const b = setStanding(a, JACK.id, 'Trusts him with her life.', 'pass', NOW - 5 * MIN);
        return addBetween(b, JACK.id, ['Jack took a blade meant for Mara.'], { by: 'you', src: {}, label: '' }, NOW - 5 * MIN, rnd).part;
    }, { world: 'w_world00001', label: 'The Eld › Bloodwine' }, NOW - 5 * MIN);
}

// ─── The screens ───────────────────────────────────────────────────────────

test('how long ago, to the minute for the first day', () => {
    assert.equal(ago(0, NOW), '');
    assert.equal(ago(NOW - 20000, NOW), 'just now');
    assert.equal(ago(NOW - 5 * MIN, NOW), '5 minutes ago');
    assert.equal(ago(NOW - 60 * MIN, NOW), '1 hour ago');
    assert.equal(ago(NOW - 3 * 24 * 60 * MIN, NOW), '3 days ago');
});

test('the status says what memory is doing and when it comes next', () => {
    assert.equal(statusLine(view({ running: true }), NOW), 'Reading the latest messages now…');
    assert.match(statusLine(view({ chapter: false, left: null }), NOW), /^On\. It works while a chapter is open/);
    assert.match(statusLine(view({ on: false, chapter: false, left: null }), NOW), /^Switched off\. Nothing new is noted\. What is already in the Canon lorebooks/);
    assert.equal(statusLine(view(), NOW), 'On. The next update comes after 3 more messages.');
    assert.equal(statusLine(view({ left: 1 }), NOW), 'On. The next update comes after 1 more message.');
    assert.equal(statusLine(view({ left: 0 }), NOW), 'On. The next update comes when the next reply is finished.');
    const done = { at: NOW - 2 * MIN, ok: true, counts: counts(['history', 'history', 'canon', 'fact', 'standing']) };
    assert.equal(statusLine(view({ last: done }), NOW), 'On. The next update comes after 3 more messages. Last update 2 minutes ago: noted 2 history lines, 1 canon entry, 1 character fact and 1 relationship change.');
    assert.match(statusLine(view({ last: { at: NOW, ok: true, counts: counts([]) } }), NOW), /Last update just now: nothing new to note\.$/);
    assert.match(statusLine(view({ last: { at: NOW - MIN, ok: false, counts: counts([]), why: 'the model gave no answer' } }), NOW), /The last update \(1 minute ago\) did not finish: the model gave no answer\.$/);
    assert.match(statusLine(view({ on: false }), NOW), /^Switched off\. Nothing new is noted by itself, but "Update now" still works\.$/);
});

test('Settings: the Memory section shows the pace, the switch and "Update now" while a chapter is open', () => {
    assert.equal(memoryBlock(null, NOW), '', 'outside SillyTavern there is no memory to set');
    const html = memoryBlock({ view: view({ every: 6, read: 14 }), ui: {} }, NOW);
    assert.match(html, /<h2 class="dwe-h2">Memory<\/h2>/);
    assert.match(html, /name="every" min="2" max="200" step="1" value="6"/);
    assert.match(html, /name="read" min="2" max="200" step="1" value="14"/);
    assert.match(html, /data-action="mem-toggle">Switch off</);
    assert.match(html, /data-action="mem-run">Update now</);
    assert.match(html, /dwe-setting-good/);
    assert.ok(!html.includes('dwe-saved'));

    const off = memoryBlock({ view: view({ on: false, chapter: false, left: null }), ui: { saved: true, error: 'No <b>luck</b>.' } }, NOW);
    assert.match(off, /data-action="mem-toggle">Switch on</);
    assert.ok(!off.includes('mem-run'), 'nothing to update with no chapter open');
    assert.ok(!off.includes('dwe-setting-good'));
    assert.match(off, /class="dwe-saved" role="status">Saved</);
    assert.match(off, /No &lt;b&gt;luck&lt;\/b&gt;\./);

    assert.match(memoryBlock({ view: view({ running: true }), ui: {} }, NOW), /data-action="mem-run" disabled>Updating…</);
    assert.ok(!memoryBlock({ view: view({ last: { at: NOW, ok: false, counts: counts([]), why: 'x' } }), ui: {} }, NOW).includes('dwe-setting-good'), 'a failed update is not shown as fine');
});

const ITEMS = [
    { id: 'mi_hist000001', kind: 'history', text: 'Jack and Mara struck a deal.', state: '', book: 'lb_canon00001', entry: 'le_hist000001' },
    { id: 'mi_canon00001', kind: 'canon', text: 'A gambling den on the east docks.', state: '', book: 'lb_canon00001', entry: 'le_eel0000001', name: 'The Gilded Eel', before: '' },
    { id: 'mi_canon00002', kind: 'canon', text: 'Burned down last night.', state: '', book: 'lb_canon00001', entry: 'le_mill000001', name: 'The Mill', before: 'A flour mill by the river.' },
    { id: 'mi_fact000001', kind: 'fact', text: 'Mara lost her left eye.', state: '', char: MARA.id, scope: SCOPE, who: 'Mara', fact: 'mf_fact000001' },
    { id: 'mi_stand00001', kind: 'standing', text: 'Trusts him with her life.', state: '', char: MARA.id, scope: SCOPE, who: 'Mara', to: JACK.id, whom: 'Jack', before: 'Wary of him.', beforeBy: 'pass' },
    { id: 'mi_betw000001', kind: 'between', text: 'Jack took a blade meant for Mara.', state: '', char: MARA.id, scope: SCOPE, who: 'Mara', to: JACK.id, whom: 'Jack', fact: 'mf_betw000001' },
];
const pass = (items = ITEMS, over = {}) => ({ id: 'mp_pass000001', at: NOW - 4 * MIN, from: 1, to: 10, byHand: false, items, ...over });

test('the panel: what a pass noted, in groups, each with Fix and Delete', () => {
    const html = reviewHtml({ view: view(), passes: [pass()], ui: {} }, NOW);
    assert.match(html, /<h3 class="dwe-h2">Messages 1 to 10<\/h3>/);
    assert.match(html, /4 minutes ago/);
    const order = ['>History<', '>Canon<', '>Character facts<', '>Relationships<'].map(h => html.indexOf(h));
    assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), 'history, canon, facts, relationships, in that order');
    assert.match(html, /<strong class="dwe-mem-about">The Gilded Eel<\/strong> A gambling den on the east docks\./);
    assert.match(html, /<strong class="dwe-mem-about">Mara with Jack, now<\/strong> Trusts him with her life\./);
    assert.match(html, /<strong class="dwe-mem-about">Mara and Jack<\/strong> Jack took a blade meant for Mara\./);
    assert.equal(count(html, 'data-action="mem-fix-open"'), 6);
    assert.equal(count(html, 'data-action="mem-drop-ask"'), 6);
    // something that replaced older words is undone, not deleted, and shows what it said before
    assert.equal(count(html, '>Undo</button>'), 2, 'the canon entry that was rewritten and the standing that was changed');
    assert.match(html, /What it said before<\/summary><p>A flour mill by the river\.<\/p>/);
    assert.match(html, /What it said before<\/summary><p>Wary of him\.<\/p>/);
    // the Canon lorebook is one press away
    assert.ok(html.includes(`data-action="go" data-route="${JSON.stringify({ level: 'lorebook', bookId: 'lb_canon00001' }).replaceAll('"', '&quot;')}"`));
    assert.match(html, /The latest eight updates are kept here/);

    assert.match(reviewHtml({ view: view(), passes: [pass([ITEMS[0]], { from: 11, to: 11, byHand: true })], ui: {} }, NOW), /<h3 class="dwe-h2">Message 11<\/h3>\s*<p class="dwe-item-meta dwe-mem-when">4 minutes ago, asked for with &quot;Update now&quot;<\/p>/);
});

test('the panel: fixing, asking before deleting, and what was fixed or deleted', () => {
    const fixing = reviewHtml({ view: view(), passes: [pass()], ui: { fixing: 'mi_fact000001' } }, NOW);
    assert.match(fixing, /<form class="dwe-mem-form" data-action="mem-fix-save" data-id="mi_fact000001">/);
    assert.match(fixing, /<span>Mara<\/span><textarea[^>]*maxlength="240"[^>]*autofocus required>Mara lost her left eye\.<\/textarea>/);
    assert.equal(count(fixing, 'data-action="mem-fix-open"'), 5, 'the one being fixed has its form in place of its buttons');

    const asking = reviewHtml({ view: view(), passes: [pass()], ui: { asking: 'mi_fact000001' } }, NOW);
    assert.match(asking, /Delete this from memory\?<\/span>\s*<button type="button" class="dwe-btn dwe-btn-danger" data-action="mem-drop-yes" data-id="mi_fact000001">Delete<\/button>\s*<button type="button" class="dwe-btn" data-action="mem-drop-no">Keep</);
    const undoing = reviewHtml({ view: view(), passes: [pass()], ui: { asking: 'mi_stand00001' } }, NOW);
    assert.match(undoing, /Put back what it said before this update\?<\/span>\s*<button[^>]*data-action="mem-drop-yes" data-id="mi_stand00001">Put it back</);

    const after = reviewHtml({ view: view(), passes: [pass([{ ...ITEMS[3], state: 'changed' }, { ...ITEMS[0], state: 'removed' }, { ...ITEMS[2], state: 'removed' }])], ui: {} }, NOW);
    assert.match(after, /Mara lost her left eye\. <span class="dwe-mem-tag">Fixed<\/span>/);
    assert.match(after, /<s>Jack and Mara struck a deal\.<\/s> <span class="dwe-mem-tag">Deleted<\/span>/);
    assert.match(after, /<s>Burned down last night\.<\/s> <span class="dwe-mem-tag">Put back as it was<\/span>/);
    assert.equal(count(after, 'data-action="mem-fix-open"'), 1, 'what was taken out has no buttons left');
});

test('the panel: nothing yet, no chapter, an error, and words that are never read as markup', () => {
    const none = reviewHtml({ view: view(), passes: [], ui: {} }, NOW);
    assert.match(none, /Nothing has been noted in this chapter yet\. "Update now" reads the latest messages at once\./);
    assert.match(none, /data-action="mem-run">Update now</);
    assert.ok(!none.includes('Open the Canon lorebook'));
    assert.match(reviewHtml({ view: view(), passes: null, ui: { error: 'It broke.' } }, NOW), /role="alert">It broke\.<\/p><p class="dwe-empty">Memory reads the chapter that SillyTavern has open/);
    assert.match(reviewHtml({ view: view({ running: true }), passes: [], ui: {} }, NOW), /data-action="mem-run" disabled>Updating…</);

    const sharp = reviewHtml({ view: view(), passes: [pass([{ ...ITEMS[1], name: '<img src=x>', text: 'He said "<script>alert(1)</script>".', before: '</p><b>old' }])], ui: {} }, NOW);
    assert.ok(!sharp.includes('<script>') && !sharp.includes('<img') && !sharp.includes('<b>old'));
    assert.match(sharp, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    const sharpForm = reviewHtml({ view: view(), passes: [pass([{ ...ITEMS[1], text: '</textarea><script>x</script>' }])], ui: { fixing: ITEMS[1].id } }, NOW);
    assert.ok(!sharpForm.includes('</textarea><script>'));
});

test('a character\'s Memory tab: their past and how they stand with others, a part for each campaign', () => {
    const tab = { id: MARA.id, memory: marasMemory(), loading: false, failed: false, editing: '', asking: '', adding: '', campaigns: null, error: '' };
    const html = renderCharacterMemory(MARA, LIBRARY, { view: view(), ui: {}, tab }, NOW);
    assert.match(html, /What Mara carries with them/);
    assert.match(html, /<section class="dwe-mem-part" data-scope="c_camp000001">\s*<h2 class="dwe-h2">The Eld › Bloodwine<\/h2>/);
    assert.match(html, /Mara lost her left eye in the cellar fight\.<span class="dwe-item-meta dwe-mem-from">Free them, Chapter 1 · today<\/span>/);
    assert.match(html, /<h4 class="dwe-mem-with">With Jack<\/h4>/);
    assert.match(html, /<strong class="dwe-mem-about">Now<\/strong> Trusts him with her life\./);
    assert.match(html, /Jack took a blade meant for Mara\.<span class="dwe-item-meta dwe-mem-from">today · written by you<\/span>/);
    assert.match(html, /data-action="mem-edit" data-key="rel:c_camp000001:char_jack0001">Change</);
    assert.match(html, /\+ Add a fact</);
    assert.match(html, /\+ Add something that happened between them</);
    assert.match(html, /\+ Add a relationship</);
    assert.match(html, /data-action="mem-part-open">\+ Start Mara's history in another campaign</);

    // every state the tab can be in says what is going on
    assert.match(renderCharacterMemory(MARA, LIBRARY, null, NOW), /Memory is only there inside SillyTavern\./);
    assert.match(renderCharacterMemory(MARA, LIBRARY, { view: view(), ui: {}, tab: null }, NOW), /Loading…/);
    assert.match(renderCharacterMemory(MARA, LIBRARY, { view: view(), ui: {}, tab: { ...tab, id: JACK.id } }, NOW), /Loading…/, 'another character\'s memory is never shown as this one\'s');
    assert.match(renderCharacterMemory(MARA, LIBRARY, { view: view(), ui: {}, tab: { ...tab, memory: null, failed: true } }, NOW), /Mara's memory file could not be read\. Nothing was changed\./);
    const empty = renderCharacterMemory(RENN, LIBRARY, { view: view(), ui: {}, tab: { ...tab, id: RENN.id, memory: emptyMemory(RENN.id) } }, NOW);
    assert.match(empty, /Nothing yet\. Memory writes here once Renn has been in a chapter for a while/);
    assert.match(empty, /\+ Start Renn's history in a campaign</);
    assert.match(renderCharacterMemory(MARA, LIBRARY, { view: view(), ui: {}, tab: { ...tab, error: 'Not saved.' } }, NOW), /role="alert">Not saved\.</);
});

test('the Memory tab: the forms that change, delete and add', () => {
    const memory = marasMemory();
    const part = partOf(memory, SCOPE);
    const fact = part.facts[0];
    const base = { id: MARA.id, memory, loading: false, failed: false, editing: '', asking: '', adding: '', campaigns: null, error: '' };
    const draw = (over) => renderCharacterMemory(MARA, LIBRARY, { view: view(), ui: {}, tab: { ...base, ...over } }, NOW);

    const editing = draw({ editing: `fact:${SCOPE}:${fact.id}` });
    assert.ok(editing.includes(`<form class="dwe-mem-form" data-action="mem-fact-save" data-scope="${SCOPE}" data-id="${fact.id}">`));
    assert.match(editing, /aria-label="The fact" autofocus required>Mara lost her left eye in the cellar fight\.<\/textarea>/);

    const asking = draw({ asking: `fact:${SCOPE}:${fact.id}` });
    assert.ok(asking.includes(`Delete this from memory?</span>\n           <button type="button" class="dwe-btn dwe-btn-danger" data-action="mem-fact-delete" data-scope="${SCOPE}" data-id="${fact.id}">Delete</button>`));

    const standing = draw({ editing: `rel:${SCOPE}:${JACK.id}` });
    assert.ok(standing.includes(`<form class="dwe-mem-form" data-action="mem-standing-save" data-scope="${SCOPE}" data-to="${JACK.id}">`));
    assert.match(standing, /How Mara stands with Jack now\. Leave it empty to take it away\.<\/span><textarea[^>]*maxlength="320" autofocus>Trusts him with her life\.<\/textarea>/);

    const forgetting = draw({ asking: `forget:${SCOPE}:${JACK.id}` });
    assert.match(forgetting, /Delete everything Mara remembers of Jack in this campaign\?<\/span>\s*<button[^>]*data-action="mem-forget" data-scope="c_camp000001" data-to="char_jack0001">Delete</);

    assert.ok(draw({ adding: `fact:${SCOPE}` }).includes(`<form class="dwe-mem-form" data-action="mem-fact-add" data-scope="${SCOPE}">`));
    assert.ok(draw({ adding: `between:${SCOPE}:${JACK.id}` }).includes(`<form class="dwe-mem-form" data-action="mem-between-add" data-scope="${SCOPE}" data-to="${JACK.id}">`));

    // a new relationship: only with those she has none with yet, never with herself
    const adding = draw({ adding: `newrel:${SCOPE}` });
    assert.match(adding, /<select class="dwe-input" name="to" required><option value="char_renn0001">Renn<\/option><\/select>/);
    const alone = renderCharacterMemory(MARA, { characters: [JACK, MARA] }, { view: view(), ui: {}, tab: { ...base, adding: `newrel:${SCOPE}` } }, NOW);
    assert.match(alone, /There is nobody else in the Workshop to add\./);

    // a history in another campaign: the campaigns are read first, and one she has a history in is not offered
    assert.match(draw({ adding: 'part' }), /Reading your worlds…/);
    const campaigns = [{ id: SCOPE, world: 'w_world00001', label: 'The Eld › Bloodwine' }, { id: 'c_camp000002', world: 'w_world00001', label: 'The Eld › Ashfall' }];
    const starting = draw({ adding: 'part', campaigns });
    assert.match(starting, /<form class="dwe-mem-form dwe-mem-newpart" data-action="mem-part-add">/);
    assert.match(starting, /<select class="dwe-input" name="scope" required><option value="c_camp000002">The Eld › Ashfall<\/option><\/select>/);
    assert.match(draw({ adding: 'part', campaigns: campaigns.slice(0, 1) }), /Mara already has a history in every campaign\./);
    assert.match(draw({ adding: 'part', campaigns: [] }), /There are no campaigns yet\. Make one in a world first\./);
});

test('the Memory tab: DES\'s relationship text stands in, and someone who left the Workshop is still listed', () => {
    const lena = { id: 'char_lena0001', name: 'Lena', kind: 'npc', imported: { with: [{ player: 'Jack', relationship: 'Rival', description: 'Never forgave the docks job' }] } };
    let memory = withPart(emptyMemory(lena.id), SCOPE, (p) => addBetween(p, JACK.id, ['Lena outbid Jack at the auction.'], { by: 'pass', src: {}, label: '' }, NOW, rnd).part, null, NOW);
    memory = withPart(memory, SCOPE, (p) => setStanding(p, 'char_gone0001', 'Misses her.', 'pass', NOW), null, NOW);
    memory = withPart(memory, '', (p) => addFacts(p, ['<b>Lena</b> was born at sea.'], { by: 'you', src: {}, label: '' }, NOW, rnd).part, null, NOW);
    const tab = { id: lena.id, memory, loading: false, failed: false, editing: '', asking: '', adding: '', campaigns: null, error: '' };
    const html = renderCharacterMemory(lena, { characters: [JACK, lena] }, { view: view(), ui: {}, tab }, NOW);
    assert.match(html, /Rival\. Never forgave the docks job\.<span class="dwe-item-meta dwe-mem-from">Brought over from DES, and used until memory or you write how they stand now\.<\/span>/);
    assert.match(html, /data-key="rel:c_camp000001:char_jack0001">Write it</);
    assert.match(html, /With Someone no longer in the Workshop/);
    assert.match(html, /<h2 class="dwe-h2">A campaign that is no longer there<\/h2>/, 'a part with no name kept says so');
    assert.match(html, /<h2 class="dwe-h2">Outside any campaign<\/h2>/);
    assert.ok(!html.includes('<b>Lena</b>'), 'a fact is words, never markup');
    assert.match(html, /&lt;b&gt;Lena&lt;\/b&gt; was born at sea\./);
});

// ─── What the buttons do on the app's own screens ──────────────────────────

/** A form as the handlers read it. */
const form = (dataset, fields = {}) => ({ dataset, fields });
const readForm = (f) => ({ get: (name) => f.fields[name] });
const btn = (dataset = {}) => ({ dataset });
const settle = () => new Promise(r => setTimeout(r, 5));

async function actions({ route = { level: 'character', characterId: MARA.id, tab: 'memory' }, memory = marasMemory(), typing = false } = {}) {
    const disk = makeMemoryDisk();
    if (memory) await disk.write(memoryFileName(MARA.id), JSON.stringify(memory));
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (v) => { index = { ...index, ...v }; } });
    let world = M.makeWorld('The Eld');
    const a = M.addCampaign(world, 'Bloodwine'); world = a.world;
    const b = M.addCampaign(world, 'Ashfall'); world = b.world;
    await store.save(world);
    const memories = makeMemoryStore(disk);
    const state = { route, typing, open: true, draws: 0, prefs: { on: true, every: 10, read: 20 }, watchers: [], ran: 0, run: { ran: true, why: '' } };
    const runner = {
        settings: () => state.prefs,
        set(patch) { state.prefs = { ...state.prefs, ...patch }; for (const fn of state.watchers) fn(); },
        watch(fn) { state.watchers.push(fn); },
        view: () => view(state.prefs),
        runNow: async () => { state.ran += 1; return state.run; },
    };
    const host = { draw: () => { state.draws += 1; }, route: () => state.route, isOpen: () => state.open, typing: () => state.typing };
    let clock = NOW;
    const acts = makeMemoryActions(host, { memory: runner, memories, store, readForm, now: () => clock++, random: rnd, log: quiet });
    const file = async () => { const raw = await disk.read(memoryFileName(MARA.id)); return raw ? JSON.parse(raw) : null; };
    return { acts, state, disk, memories, world, campaigns: [a.campaign, b.campaign], file };
}

test('actions: opening a character\'s Memory tab reads their memory, and leaving lets go of it', async () => {
    const t = await actions();
    assert.equal(t.acts.state().tab, null);
    const reading = t.acts.entered(t.state.route);
    assert.equal(t.acts.state().tab.loading, true, 'the tab says it is loading until the file is read');
    await reading;
    assert.equal(t.acts.state().tab.loading, false);
    assert.equal(partOf(t.acts.state().tab.memory, SCOPE).facts.length, 1);
    assert.equal(t.state.draws, 1);
    await t.acts.entered({ level: 'settings' });
    assert.equal(t.acts.state().tab, null);

    assert.equal(makeMemoryActions({ draw() {}, route: () => ({}), isOpen: () => true, typing: () => false }, { log: quiet }).state(), null, 'outside SillyTavern there is no memory');
});

test('actions: a memory file that can\'t be read says so and nothing is written', async () => {
    const t = await actions();
    await t.disk.write(memoryFileName(MARA.id), '{ not json');
    await t.acts.entered(t.state.route);
    assert.equal(t.acts.state().tab.failed, true);
    assert.match(renderCharacterMemory(MARA, LIBRARY, t.acts.state(), NOW), /memory file could not be read/);
    assert.equal(await t.disk.read(memoryFileName(MARA.id)), '{ not json');
});

test('actions: facts are added, changed and deleted in the character\'s file', async () => {
    const t = await actions();
    await t.acts.entered(t.state.route);
    const fact = partOf(t.acts.state().tab.memory, SCOPE).facts[0];

    assert.equal(t.acts.click('mem-add', btn({ key: `fact:${SCOPE}` })), true);
    assert.equal(t.acts.state().tab.adding, `fact:${SCOPE}`);
    assert.equal(t.acts.submit('mem-fact-add', form({ scope: SCOPE }, { text: '  Mara owns the Gilded Eel.  ' })), true);
    await settle();
    let part = partOf(await t.file(), SCOPE);
    assert.deepEqual(part.facts.map(f => [f.text, f.by]), [['Mara lost her left eye in the cellar fight.', 'pass'], ['Mara owns the Gilded Eel.', 'you']]);
    assert.equal(t.acts.state().tab.adding, '', 'the form closes once it is saved');

    t.acts.click('mem-edit', btn({ key: `fact:${SCOPE}:${fact.id}` }));
    assert.equal(t.acts.state().tab.editing, `fact:${SCOPE}:${fact.id}`);
    t.acts.submit('mem-fact-save', form({ scope: SCOPE, id: fact.id }, { text: 'Mara lost her right eye in the cellar fight.' }));
    await settle();
    part = partOf(await t.file(), SCOPE);
    assert.equal(part.facts[0].text, 'Mara lost her right eye in the cellar fight.');
    assert.equal(part.label, 'The Eld › Bloodwine', 'the part keeps its name');

    t.acts.click('mem-ask', btn({ key: `fact:${SCOPE}:${fact.id}` }));
    assert.equal(t.acts.state().tab.asking, `fact:${SCOPE}:${fact.id}`, 'deleting asks first');
    t.acts.click('mem-edit-cancel', btn());
    assert.equal(t.acts.state().tab.asking, '');
    assert.equal(partOf(await t.file(), SCOPE).facts.length, 2, '"Keep" keeps it');
    t.acts.click('mem-fact-delete', btn({ scope: SCOPE, id: fact.id }));
    await settle();
    assert.deepEqual(partOf(await t.file(), SCOPE).facts.map(f => f.text), ['Mara owns the Gilded Eel.']);

    // nothing typed: nothing is written
    const before = JSON.stringify(await t.file());
    t.acts.submit('mem-fact-add', form({ scope: SCOPE }, { text: '   ' }));
    t.acts.submit('mem-fact-save', form({ scope: SCOPE, id: 'mf_nothere001' }, { text: '' }));
    await settle();
    assert.equal(JSON.stringify(await t.file()), before);
});

test('actions: relationships are written, added to and deleted', async () => {
    const t = await actions();
    await t.acts.entered(t.state.route);

    t.acts.submit('mem-standing-save', form({ scope: SCOPE, to: JACK.id }, { text: 'Owes him, and hates it.' }));
    await settle();
    let rel = relationWith(partOf(await t.file(), SCOPE), JACK.id);
    assert.deepEqual([rel.now, rel.nowBy], ['Owes him, and hates it.', 'you']);

    t.acts.submit('mem-between-add', form({ scope: SCOPE, to: JACK.id }, { text: 'Mara paid Jack\'s debt to the Eel.' }));
    await settle();
    rel = relationWith(partOf(await t.file(), SCOPE), JACK.id);
    assert.deepEqual(rel.facts.map(f => f.text), ['Jack took a blade meant for Mara.', 'Mara paid Jack\'s debt to the Eel.']);

    t.acts.submit('mem-relation-add', form({ scope: SCOPE }, { to: RENN.id, text: 'Does not trust him.' }));
    t.acts.submit('mem-relation-add', form({ scope: SCOPE }, { to: 'not-a-character', text: 'Nobody.' }));
    await settle();
    assert.deepEqual(partOf(await t.file(), SCOPE).relations.map(r => r.to), [JACK.id, RENN.id]);

    t.acts.click('mem-ask', btn({ key: `forget:${SCOPE}:${JACK.id}` }));
    t.acts.click('mem-forget', btn({ scope: SCOPE, to: JACK.id }));
    await settle();
    assert.deepEqual(partOf(await t.file(), SCOPE).relations.map(r => r.to), [RENN.id]);
    assert.equal(partOf(await t.file(), SCOPE).facts.length, 1, 'her own past stays');
});

test('actions: a history can be started in another campaign, named after its world and campaign', async () => {
    const t = await actions({ memory: null });
    await t.acts.entered(t.state.route);
    assert.equal(await t.file(), null);
    t.acts.click('mem-part-open', btn());
    assert.equal(t.acts.state().tab.adding, 'part');
    assert.equal(t.acts.state().tab.campaigns, null, 'the worlds are still being read');
    await settle();
    assert.deepEqual(t.acts.state().tab.campaigns.map(c => c.label), ['The Eld › Ashfall', 'The Eld › Bloodwine']);

    const ashfall = t.campaigns[1];
    t.acts.submit('mem-part-add', form({}, { scope: 'c_nothere001', text: 'Nowhere.' }));
    t.acts.submit('mem-part-add', form({}, { scope: ashfall.id, text: 'Mara was exiled from Ashfall.' }));
    await settle();
    const saved = await t.file();
    assert.equal(saved.parts.length, 1, 'only a campaign that is there can be picked');
    assert.deepEqual([saved.parts[0].scope, saved.parts[0].world, saved.parts[0].label], [ashfall.id, t.world.id, 'The Eld › Ashfall']);
    assert.equal(saved.parts[0].facts[0].text, 'Mara was exiled from Ashfall.');
});

test('actions: a change that can\'t be saved says so and keeps the form', async () => {
    const t = await actions();
    await t.acts.entered(t.state.route);
    t.acts.click('mem-add', btn({ key: `fact:${SCOPE}` }));
    t.disk.write = async () => { throw new Error('offline'); };
    t.acts.submit('mem-fact-add', form({ scope: SCOPE }, { text: 'Mara owns the Gilded Eel.' }));
    await settle();
    assert.match(t.acts.state().tab.error, /could not be saved\. Nothing was lost/);
    assert.equal(t.acts.state().tab.adding, `fact:${SCOPE}`, 'what was typed is still in its form');
});

test('actions: Settings switches memory on and off, saves the pace and updates now', async () => {
    const t = await actions({ route: { level: 'settings' } });
    assert.equal(t.acts.click('mem-toggle', btn()), true);
    assert.equal(t.state.prefs.on, false);
    t.acts.click('mem-toggle', btn());
    assert.equal(t.state.prefs.on, true);

    assert.equal(t.acts.submit('mem-pace-save', form({}, { every: '6', read: '14' })), true);
    assert.deepEqual([t.state.prefs.every, t.state.prefs.read], [6, 14]);
    assert.equal(t.acts.state().ui.saved, true);

    t.acts.click('mem-run', btn());
    await settle();
    assert.equal(t.state.ran, 1);
    assert.equal(t.acts.state().ui.error, '');
    t.state.run = { ran: false, why: 'not-due' };
    t.acts.click('mem-run', btn());
    await settle();
    assert.equal(t.acts.state().ui.error, 'There are no messages to read yet.');
    t.state.run = { ran: false, why: 'no-chapter' };
    t.acts.click('mem-run', btn());
    await settle();
    assert.match(t.acts.state().ui.error, /^Open a chapter first\./);

    assert.equal(t.acts.click('lore-open', btn()), false, 'another part\'s button is not memory\'s');
    assert.equal(t.acts.submit('personality-save', form({})), false);
    assert.equal(t.acts.click('mem-something-new', btn()), true);
});

test('actions: a pass redraws Settings and re-reads the Memory tab, but never under someone typing', async () => {
    const t = await actions({ route: { level: 'settings' } });
    const fire = () => { for (const fn of t.state.watchers) fn(); };
    fire();
    assert.equal(t.state.draws, 1);
    t.state.typing = true;
    fire();
    assert.equal(t.state.draws, 1, 'someone is typing: the screen is left alone');
    t.state.typing = false;
    t.state.route = { level: 'worlds' };
    fire();
    assert.equal(t.state.draws, 1, 'a screen that shows nothing of memory is not redrawn');
    t.state.route = { level: 'settings' };
    t.state.open = false;
    fire();
    assert.equal(t.state.draws, 1, 'nor is anything while the app is put away');

    // the Memory tab picks up what a pass wrote meanwhile
    t.state.open = true;
    t.state.route = { level: 'character', characterId: MARA.id, tab: 'memory' };
    await t.acts.entered(t.state.route);
    await t.memories.update(MARA.id, (m) => withPart(m, SCOPE, (p) => addFacts(p, ['Mara now runs the docks.'], { by: 'pass', src: {}, label: '' }, NOW, rnd).part, null, NOW));
    fire();
    await settle();
    assert.equal(partOf(t.acts.state().tab.memory, SCOPE).facts.length, 2);
    // but not while one of its forms is open
    t.acts.click('mem-add', btn({ key: `fact:${SCOPE}` }));
    const draws = t.state.draws;
    fire();
    await settle();
    assert.equal(t.state.draws, draws);
    assert.equal(t.acts.state().tab.adding, `fact:${SCOPE}`);
});

// ─── The panel in the chapter view ─────────────────────────────────────────

/** A stand-in for the chapter view: its frame with the tool's button, and the one drawer. */
function panel({ passes = [], reading = false } = {}) {
    const state = { passes, clock: NOW, watchers: [], fixed: [], dropped: [], ran: 0, run: { ran: true, why: '' }, ok: true, owner: '', closed: 0 };
    const memory = {
        view: () => view(),
        passes: () => state.passes,
        watch(fn) { state.watchers.push(fn); },
        runNow: async () => { state.ran += 1; return state.run; },
        fix: async (id, text) => { state.fixed.push([id, text]); return state.ok; },
        drop: async (id) => { state.dropped.push(id); return state.ok; },
    };
    const mark = { textContent: '', hidden: true };
    const doc = { activeElement: null };
    const body = {
        innerHTML: '', scrollTop: 0, ownerDocument: doc, focused: 0,
        querySelector(sel) { return sel === '[autofocus]' && this.innerHTML.includes('autofocus') ? { value: 'abc', focus: () => { this.focused += 1; }, setSelectionRange() {} } : null; },
        contains: (el) => !!el && el.inBody === true,
    };
    const frame = { querySelector: (sel) => (sel.includes(`[data-drawer="${NAME}"]`) ? mark : null) };
    let tool = null;
    const drawer = {
        open(name) { if (state.owner && state.owner !== name) state.closed += 1; state.owner = name; return body; },
        close() { if (state.owner === NAME) { state.owner = ''; tool.drawerClosed(); } },
        owner: () => state.owner,
        body: () => (state.owner ? body : null),
    };
    tool = makeMemoryTool({ memory, readForm, now: () => state.clock, log: quiet });
    const ctx = { reading, chat: {}, drawer };
    const fire = () => { for (const fn of state.watchers) fn(); };
    return { tool, state, mark, body, doc, frame, ctx, fire };
}

test('tool: a quill at the top of a chapter that is played, none on one that is only read', () => {
    const t = panel();
    const head = t.tool.headHtml({}, { reading: false });
    assert.match(head, /^<button type="button" class="dwe-ch-tool" data-action="mem-panel" data-drawer="memory" aria-expanded="false" aria-label="Memory: look over what was noted in this chapter"/);
    assert.match(head, /<svg[\s\S]*<span class="dwe-ch-tool-count" hidden><\/span><\/button>$/);
    assert.equal(t.tool.headHtml({}, { reading: true }), '');
    assert.equal(t.tool.name, 'memory');
});

test('tool: the button counts what was noted since the panel was last looked at', () => {
    const t = panel({ passes: [pass(ITEMS, { at: NOW - 4 * MIN })] });
    t.tool.mount(t.frame, {}, t.ctx);
    assert.equal(t.mark.hidden, true, 'what was noted before the chapter was opened is not news');

    t.state.clock = NOW + MIN;
    t.state.passes = [pass(ITEMS.slice(0, 2), { id: 'mp_pass000002', at: NOW + MIN }), ...t.state.passes];
    t.fire();
    assert.deepEqual([t.mark.hidden, t.mark.textContent], [false, '2']);

    assert.equal(t.tool.click('mem-panel', btn()), true);
    assert.equal(t.state.owner, 'memory');
    assert.equal(t.mark.hidden, true, 'looked at: the number goes');
    assert.match(t.body.innerHTML, /^<div class="dwe-mem dwe-mem-review">/);
    assert.equal(count(t.body.innerHTML, 'class="dwe-mem-pass"'), 2);

    // a pass that ends while the panel is open is drawn at once and is not counted as unseen
    t.state.clock = NOW + 2 * MIN;
    t.state.passes = [pass([ITEMS[3]], { id: 'mp_pass000003', at: NOW + 2 * MIN }), ...t.state.passes];
    t.fire();
    assert.equal(count(t.body.innerHTML, 'class="dwe-mem-pass"'), 3);
    t.tool.click('mem-panel', btn());
    assert.equal(t.state.owner, '', 'the button closes the panel it opened');
    assert.equal(t.mark.hidden, true);

    t.tool.unmount();
    t.fire();    // off the page: nothing to draw, and nothing breaks
});

test('tool: fixing and deleting go to memory, and a change that failed says so', async () => {
    const t = panel({ passes: [pass()] });
    t.tool.mount(t.frame, {}, t.ctx);
    t.tool.click('mem-panel', btn());

    t.tool.click('mem-fix-open', btn({ id: 'mi_fact000001' }));
    assert.match(t.body.innerHTML, /data-action="mem-fix-save" data-id="mi_fact000001"/);
    assert.equal(t.body.focused, 1, 'the box is ready to type in');
    assert.equal(t.tool.submit('mem-fix-save', form({ id: 'mi_fact000001' }, { text: 'Mara lost her left eye.' })), true);
    await settle();
    assert.deepEqual(t.state.fixed, [], 'the same words: nothing is changed');
    assert.ok(!t.body.innerHTML.includes('mem-fix-save'), 'and the form closes');

    t.tool.click('mem-fix-open', btn({ id: 'mi_fact000001' }));
    t.tool.submit('mem-fix-save', form({ id: 'mi_fact000001' }, { text: '  Mara lost her right eye. ' }));
    await settle();
    assert.deepEqual(t.state.fixed, [['mi_fact000001', 'Mara lost her right eye.']]);
    t.tool.submit('mem-fix-save', form({ id: 'mi_fact000001' }, { text: '   ' }));
    await settle();
    assert.equal(t.state.fixed.length, 1, 'nothing typed is not a fix');

    t.tool.click('mem-drop-ask', btn({ id: 'mi_hist000001' }));
    assert.match(t.body.innerHTML, /Delete this from memory\?/);
    assert.deepEqual(t.state.dropped, [], 'deleting asks first');
    t.tool.click('mem-drop-no', btn());
    assert.ok(!t.body.innerHTML.includes('Delete this from memory?'));
    t.tool.click('mem-drop-ask', btn({ id: 'mi_hist000001' }));
    t.tool.click('mem-drop-yes', btn({ id: 'mi_hist000001' }));
    await settle();
    assert.deepEqual(t.state.dropped, ['mi_hist000001']);
    assert.ok(!t.body.innerHTML.includes('role="alert"'));

    t.state.ok = false;
    t.tool.click('mem-drop-yes', btn({ id: 'mi_canon00001' }));
    await settle();
    assert.match(t.body.innerHTML, /role="alert">That change could not be saved\. Nothing was lost/);
});

test('tool: "Update now", Escape, and leaving other parts\' buttons alone', async () => {
    const t = panel({ passes: [pass()] });
    t.tool.mount(t.frame, {}, t.ctx);
    assert.equal(t.tool.escape(), false, 'nothing of memory\'s is open');
    t.tool.click('mem-panel', btn());
    assert.equal(t.tool.escape(), false, 'the panel itself is closed by the chapter view');

    t.tool.click('mem-fix-open', btn({ id: 'mi_fact000001' }));
    assert.equal(t.tool.escape(), true, 'Escape first lets go of the form');
    assert.ok(!t.body.innerHTML.includes('mem-fix-save'));
    t.tool.click('mem-drop-ask', btn({ id: 'mi_fact000001' }));
    assert.equal(t.tool.escape(), true);
    assert.ok(!t.body.innerHTML.includes('mem-drop-yes'));

    assert.equal(t.tool.click('mem-run', btn()), true);
    await settle();
    assert.equal(t.state.ran, 1);
    t.state.run = { ran: false, why: 'not-due' };
    t.tool.click('mem-run', btn());
    await settle();
    assert.match(t.body.innerHTML, /role="alert">There are no messages to read yet\./);

    for (const action of ['go', 'chapter-send', 'mem-toggle', 'mem-edit', 'mem-fact-delete', 'items-panel']) assert.equal(t.tool.click(action, btn()), false, `${action} is not the panel's`);
    for (const action of ['mem-pace-save', 'mem-fact-save', 'chapter-send']) assert.equal(t.tool.submit(action, form({})), false, `${action} is not the panel's`);
});

test('tool: the panel is not redrawn under someone typing in it', () => {
    const t = panel({ passes: [pass()] });
    t.tool.mount(t.frame, {}, t.ctx);
    t.tool.click('mem-panel', btn());
    t.tool.click('mem-fix-open', btn({ id: 'mi_fact000001' }));
    t.doc.activeElement = { tagName: 'TEXTAREA', inBody: true };
    t.body.innerHTML = 'being typed in';
    t.fire();
    t.tool.renew({});
    assert.equal(t.body.innerHTML, 'being typed in');
    t.doc.activeElement = null;
    t.fire();
    assert.match(t.body.innerHTML, /dwe-mem-review/);
});

test('tool: the notice\'s "look it over" opens the panel now, or as soon as the chapter comes up', () => {
    const up = panel({ passes: [pass()] });
    up.tool.mount(up.frame, {}, up.ctx);
    up.tool.openSoon();
    assert.equal(up.state.owner, 'memory');

    const later = panel({ passes: [pass()] });
    later.tool.openSoon();
    later.state.clock = NOW + 3000;
    later.tool.mount(later.frame, {}, later.ctx);
    assert.equal(later.state.owner, 'memory', 'the chapter came up a moment later: the panel opens with it');

    const late = panel({ passes: [pass()] });
    late.tool.openSoon();
    late.state.clock = NOW + 60000;
    late.tool.mount(late.frame, {}, late.ctx);
    assert.equal(late.state.owner, '', 'a chapter opened a minute later does not spring the panel');

    const read = panel({ passes: [pass()], reading: true });
    read.tool.mount(read.frame, {}, read.ctx);
    read.tool.openSoon();
    read.tool.click('mem-panel', btn());
    assert.equal(read.state.owner, '', 'a finished chapter has no memory panel');
});
