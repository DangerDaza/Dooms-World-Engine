/**
 * The smaller pure parts of items: the files, the symbols, what the
 * narrator is told, and the markup of the panel and the Settings section.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { makeMemoryDisk } from '../src/store.js';
import { makeItemStore, itemsFileOf } from '../src/itemStore.js';
import { emptyItems, putItem, stacksOf, STASH, normalizeItemPrefs, changeText, PACK_SIZES, STASH_SIZES } from '../src/items.js';
import { ITEM_SYMBOLS, symbolFor, symbolOfStack, itemSymbolSvg, hasItemSymbol, DEFAULT_ITEM_SYMBOL } from '../src/itemSymbols.js';
import { ICONS } from '../src/icons.js';
import { itemRulesText, itemsCarriedText } from '../src/itemPrompt.js';
import { REGISTRY, buildPrompts } from '../src/prompts.js';
import { itemsButtonHtml, itemsPanelHtml, itemsSetting, readItemForm, refusalText } from '../src/itemScreens.js';
import { renderSettings } from '../src/settingsScreens.js';

const IN_PLAY = { route: { level: 'settings', section: 'play' } };    // the section of Settings these are in (src/settingsSections.js)

const CAMPAIGN = 'c_campaign01';
const JACK = 'char_jack000001';
const ELI = 'char_eli0000001';
const jack = { id: JACK, name: 'Jack Mercer' };
const eli = { id: ELI, name: 'Eli Vega' };

function stateWith(...adds) {
    let s = emptyItems(CAMPAIGN);
    for (const [holder, fields] of adds) s = putItem(s, holder, fields, 16, 1).state;
    return s;
}

// ─── Files ─────────────────────────────────────────────────────────────────

test('store: a campaign with no file has no items, and what is saved is read back', async () => {
    const disk = makeMemoryDisk();
    const store = makeItemStore(disk);
    assert.equal(store.held(CAMPAIGN), null);
    const empty = await store.load(CAMPAIGN);
    assert.deepEqual(empty, emptyItems(CAMPAIGN));
    assert.equal(disk.files.size, 0, 'reading writes nothing');
    const after = await store.update(CAMPAIGN, (s) => putItem(s, JACK, { name: 'Rope' }, 16, 5).state);
    assert.deepEqual(stacksOf(after, JACK).map(s => s.name), ['Rope']);
    assert.equal(store.held(CAMPAIGN), after);
    assert.ok(disk.files.has(itemsFileOf(CAMPAIGN)));
    assert.equal(itemsFileOf(CAMPAIGN), 'dwe-items-c_campaign01.json');
    assert.match(itemsFileOf(CAMPAIGN), /^[A-Za-z0-9_.-]+$/, 'a name SillyTavern takes');
    const again = makeItemStore(disk);
    assert.deepEqual(await again.load(CAMPAIGN), after);
});

test('store: a change that changes nothing writes nothing', async () => {
    const disk = makeMemoryDisk();
    let writes = 0;
    const write = disk.write.bind(disk);
    disk.write = async (...a) => { writes++; return write(...a); };
    const store = makeItemStore(disk);
    await store.update(CAMPAIGN, (s) => s);
    await store.update(CAMPAIGN, () => null);
    assert.equal(writes, 0);
});

test('store: changes run one after another, each on what the one before left', async () => {
    const store = makeItemStore(makeMemoryDisk());
    await Promise.all(['Rope', 'Lantern', 'Key'].map(name => store.update(CAMPAIGN, (s) => putItem(s, JACK, { name }, 16, 1).state)));
    assert.deepEqual(stacksOf(await store.load(CAMPAIGN), JACK).map(s => s.name), ['Rope', 'Lantern', 'Key']);
});

test('store: a write that fails leaves the copy kept as it was', async () => {
    const disk = makeMemoryDisk();
    const store = makeItemStore(disk);
    await store.update(CAMPAIGN, (s) => putItem(s, JACK, { name: 'Rope' }, 16, 1).state);
    disk.write = async () => { throw new Error('offline'); };
    await assert.rejects(store.update(CAMPAIGN, (s) => putItem(s, JACK, { name: 'Lantern' }, 16, 1).state), /offline/);
    assert.deepEqual(stacksOf(store.held(CAMPAIGN), JACK).map(s => s.name), ['Rope']);
});

test('store: an unreadable file is an error, never an empty pack saved over it', async () => {
    const disk = makeMemoryDisk({ [itemsFileOf(CAMPAIGN)]: '{ not json' });
    const store = makeItemStore(disk);
    await assert.rejects(store.load(CAMPAIGN), /could not be read/);
    await assert.rejects(store.update(CAMPAIGN, (s) => putItem(s, JACK, { name: 'Rope' }, 16, 1).state), /could not be read/);
    assert.equal(disk.files.get(itemsFileOf(CAMPAIGN)), '{ not json', 'the file is as it was');
    const other = makeItemStore(makeMemoryDisk({ [itemsFileOf(CAMPAIGN)]: JSON.stringify({ id: 'c_another001' }) }));
    await assert.rejects(other.load(CAMPAIGN), /not this campaign/);
});

test('store: a fresh read takes what another device wrote', async () => {
    const disk = makeMemoryDisk();
    const here = makeItemStore(disk);
    const there = makeItemStore(disk);
    await here.load(CAMPAIGN);
    await there.update(CAMPAIGN, (s) => putItem(s, JACK, { name: 'Rope' }, 16, 1).state);
    assert.deepEqual(stacksOf(await here.load(CAMPAIGN), JACK), [], 'the copy kept is not read again by itself');
    assert.deepEqual(stacksOf(await here.load(CAMPAIGN, { fresh: true }), JACK).map(s => s.name), ['Rope']);
    await here.remove(CAMPAIGN);
    assert.equal(disk.files.size, 0);
    assert.equal(here.held(CAMPAIGN), null);
});

// ─── Symbols ───────────────────────────────────────────────────────────────

test('symbols: every id is its own, shaped like an id, and the borrowed ones are the campaign drawings', () => {
    const ids = ITEM_SYMBOLS.map(s => s.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const s of ITEM_SYMBOLS) {
        assert.match(s.id, /^[a-z0-9-]{1,40}$/);
        assert.ok(s.label && s.body.startsWith('<'), s.id);
        assert.equal(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i.test(s.body), false, `${s.id} is drawn in the colour of the words round it`);
    }
    const sword = ICONS.find(i => i.id === 'sword');
    assert.equal(ITEM_SYMBOLS.find(s => s.id === 'sword').body, sword.body);
    assert.ok(hasItemSymbol(DEFAULT_ITEM_SYMBOL));
    assert.match(itemSymbolSvg('key'), /^<svg class="dwe-items-symbol" viewBox="0 0 24 24"[^>]*stroke="currentColor"[^>]*aria-hidden="true"/);
    assert.equal(itemSymbolSvg('no-such-symbol'), itemSymbolSvg(DEFAULT_ITEM_SYMBOL));
});

test('symbols: a name picks one, and every pick is on the list', () => {
    const picks = {
        'Iron key': 'key', 'silver coins': 'coins', 'Healing potion': 'potion', 'Pack of cigarettes': 'smoke', Torch: 'torch', 'Lantern oil': 'lantern',
        'Mantis blade': 'dagger', 'ID badge': 'card', '9mm rounds': 'rounds', 'Leather jacket': 'shirt', 'Burner phone': 'phone', Stims: 'syringe',
        'Rope (50 ft)': 'rope', Rations: 'bread', 'Love letter': 'letter', Whiskey: 'bottle', Longsword: 'sword', 'Hunting bow': 'bow', Arrows: 'arrow',
        'Wolf pelt': 'bone', Medkit: 'medkit', 'Old map': 'map', 'Something odd': 'item', '': 'item',
    };
    for (const [name, id] of Object.entries(picks)) assert.equal(symbolFor(name), id, name);
    for (const word of ['coin', 'sack', 'key', 'card', 'vial', 'stim', 'pill', 'bandage', 'lamp', 'torch', 'candle', 'matches', 'cigar', 'rope', 'ammo', 'arrow', 'bow', 'rifle', 'pistol', 'bomb',
        'knife', 'axe', 'hammer', 'sword', 'shield', 'helmet', 'boots', 'goggles', 'mask', 'cloak', 'ring', 'amulet', 'tiara', 'ruby', 'wand', 'map', 'scroll', 'letter', 'book', 'quill', 'note',
        'phone', 'disk', 'chip', 'battery', 'generator', 'wrench', 'shovel', 'scrap', 'lens', 'compass', 'watch', 'lute', 'dice', 'ale', 'goblet', 'wine', 'bread', 'apple', 'jerky', 'herb', 'fang',
        'skull', 'horse', 'tent', 'crate', 'suitcase', 'backpack']) {
        assert.ok(hasItemSymbol(symbolFor(word)), word);
        assert.notEqual(symbolFor(word), DEFAULT_ITEM_SYMBOL, word);
    }
    assert.equal(symbolOfStack({ name: 'Iron key', icon: '' }), 'key');
    assert.equal(symbolOfStack({ name: 'Iron key', icon: 'skull' }), 'skull', 'the one picked by hand wins');
    assert.equal(symbolOfStack({ name: 'Iron key', icon: 'gone-from-the-list' }), 'key', 'an id the list no longer has falls back to the name');
});

// ─── What the narrator is told ─────────────────────────────────────────────

const prefs = (over = {}) => normalizeItemPrefs(over);

test('prompt: the rules name the players and show the tag; nothing when items or the narrator are off', () => {
    const one = itemRulesText({ items: { prefs: prefs(), state: emptyItems(CAMPAIGN) }, players: [jack] });
    assert.match(one, /<items>Jack \+1 iron key \(opens the cellar\); Jack -2 arrows; party \+30 silver coins<\/items>/);
    assert.match(one, /Who is Jack, or "party" for the shared stash\./);
    const two = itemRulesText({ items: { prefs: prefs(), state: emptyItems(CAMPAIGN) }, players: [jack, eli] });
    assert.match(two, /<items>Jack \+1 iron key \(opens the cellar\); Eli -2 arrows; party \+30 silver coins<\/items>/);
    assert.match(two, /a player character by name \(Jack, Eli\), or "party" for the stash they share/);
    assert.equal(itemRulesText({ items: { prefs: prefs({ narrator: false }), state: emptyItems(CAMPAIGN) }, players: [jack] }), '');
    assert.equal(itemRulesText({ items: { prefs: prefs({ on: false }), state: emptyItems(CAMPAIGN) }, players: [jack] }), '');
    assert.equal(itemRulesText({ items: null, players: [jack] }), '');
    assert.equal(itemRulesText({ players: [jack] }), '');
});

test('prompt: what is carried, a line for each player, the stash when it holds something or is shared', () => {
    const state = stateWith([JACK, { name: 'Iron key', note: 'opens the cellar' }], [JACK, { name: 'Arrows', count: 12 }], [STASH, { name: 'Silver coins', count: 30 }]);
    const text = itemsCarriedText({ items: { prefs: prefs(), state }, players: [jack, eli] });
    assert.equal(text, '[Items carried now]\nJack Mercer: Iron key (opens the cellar), Arrows x12\nEli Vega: nothing\nParty stash: Silver coins x30');
    assert.equal(itemsCarriedText({ items: { prefs: prefs(), state: emptyItems(CAMPAIGN) }, players: [jack] }), '[Items carried now]\nJack Mercer: nothing', 'one player and an empty stash: no stash line');
    assert.equal(itemsCarriedText({ items: { prefs: prefs(), state: emptyItems(CAMPAIGN) }, players: [jack, eli] }).split('\n').length, 4);
    assert.match(itemsCarriedText({ items: { prefs: prefs({ narrator: false }), state }, players: [jack] }), /Iron key/, 'still told what is carried when it may not change it');
    assert.equal(itemsCarriedText({ items: { prefs: prefs({ on: false }), state }, players: [jack] }), '');
    assert.equal(itemsCarriedText({ items: null, players: [jack] }), '');
    const long = stateWith([JACK, { name: 'Ledger', note: 'x'.repeat(150) }]);
    assert.ok(itemsCarriedText({ items: { prefs: prefs(), state: long }, players: [jack] }).length < 120, 'a long note is cut short');
});

test('prompt: both are entries in the one registry, and empty with no chapter or no items', () => {
    const rules = REGISTRY.find(e => e.key === 'dwe-item-rules');
    const carried = REGISTRY.find(e => e.key === 'dwe-items');
    assert.equal(rules.where, 'prompt');
    assert.deepEqual([carried.where, carried.depth], ['chat', 1]);
    const play = { world: { name: 'W' }, campaign: { name: 'C' }, story: { name: 'S' }, chapter: { title: 'T' }, players: [jack], marking: 'names', present: [], scene: [] };
    const without = buildPrompts(play);
    assert.equal(without.find(p => p.key === 'dwe-item-rules').text, '');
    assert.equal(without.find(p => p.key === 'dwe-items').text, '');
    const withItems = buildPrompts({ ...play, items: { prefs: prefs(), state: stateWith([JACK, { name: 'Rope' }]) } });
    assert.match(withItems.find(p => p.key === 'dwe-item-rules').text, /<items>/);
    assert.match(withItems.find(p => p.key === 'dwe-items').text, /Jack Mercer: Rope/);
    assert.deepEqual(buildPrompts(null).filter(p => p.key.startsWith('dwe-item')).map(p => p.text), ['', '']);
});

// ─── In words ──────────────────────────────────────────────────────────────

test('words: a change, a change taken back, and each reason one was refused', () => {
    const nameOf = (h) => (h === JACK ? 'Jack' : h === STASH ? 'Party stash' : '');
    const e = (over) => ({ kind: 'done', holder: JACK, name: 'Iron key', delta: 1, why: '', who: 'Jack', many: [], ...over });
    assert.equal(changeText(e({}), nameOf), 'Jack: +1 Iron key');
    assert.equal(changeText(e({ delta: -2, name: 'Arrows' }), nameOf), 'Jack: −2 Arrows');
    assert.equal(changeText(e({ holder: STASH, delta: 30, name: 'Silver coins' }), nameOf), 'Party stash: +30 Silver coins');
    assert.equal(changeText(e({ kind: 'back' }), nameOf), 'Taken back from Jack\'s pack: 1 Iron key. The reply that added it changed.'.replace('Jack\'s pack', 'Jack'));
    assert.equal(changeText(e({ kind: 'back', delta: -2, name: 'Arrows', holder: STASH }), nameOf), 'Put back in the party stash: 2 Arrows. The reply that took it changed.');
    assert.equal(changeText(e({ kind: 'refused', why: 'full', name: 'Lantern' }), nameOf), 'Jack\'s pack is full, so Lantern was not added.');
    assert.equal(changeText(e({ kind: 'refused', why: 'full', name: 'Lantern', holder: STASH }), nameOf), 'The party stash is full, so Lantern was not added.');
    assert.equal(changeText(e({ kind: 'refused', why: 'missing', name: 'rope', delta: -1 }), nameOf), 'Jack has no rope to take away.');
    assert.equal(changeText(e({ kind: 'refused', why: 'unclear', name: 'key', delta: -1, many: ['Iron key', 'Brass key'] }), nameOf), '"key" could be Iron key or Brass key, so nothing was taken from Jack.');
    assert.equal(changeText(e({ kind: 'refused', why: 'who', holder: '', who: 'Mara', name: 'Dagger' }), nameOf), 'Mara is not a player character in this chapter, so Dagger was not added.');
    assert.equal(changeText(e({ kind: 'refused', why: 'who', holder: '', who: '', name: 'Dagger' }), nameOf), 'The reply did not say whose Dagger it was, so nothing changed.');
    assert.equal(changeText(e({ holder: 'char_gone000001', who: 'Roxy' })), 'Roxy: +1 Iron key', 'someone not in this chapter is named as the reply named them');
});

// ─── Markup ────────────────────────────────────────────────────────────────

function viewOf(state, { unseen = 0, players = [jack, eli], over = {} } = {}) {
    const p = prefs(over);
    return {
        prefs: p,
        holders: [...players.map(c => ({ key: c.id, name: c.name, stash: false, slots: p.packSlots, stacks: stacksOf(state, c.id) })), { key: STASH, name: 'Party stash', stash: true, slots: p.stashSlots, stacks: stacksOf(state, STASH) }],
        log: state.log,
        unseen,
    };
}
const count = (html, needle) => html.split(needle).length - 1;

test('panel: a button that says how much is carried and how much is new', () => {
    assert.equal(itemsButtonHtml(null), '');
    const state = stateWith([JACK, { name: 'Rope' }], [STASH, { name: 'Coins', count: 5 }]);
    const quiet = itemsButtonHtml(viewOf(state));
    assert.match(quiet, /class="dwe-ch-tool dwe-items-button" data-action="items-drawer" data-drawer="items" aria-expanded="false" aria-label="Items: 2 kinds carried"/);
    assert.equal(quiet.includes('dwe-ch-tool-count'), false);
    const fresh = itemsButtonHtml(viewOf(state, { unseen: 3 }));
    assert.match(fresh, /aria-label="Items: 2 kinds carried, 3 new changes"/);
    assert.match(fresh, /<span class="dwe-ch-tool-count" aria-hidden="true">3<\/span>/);
    assert.match(itemsButtonHtml(viewOf(state, { unseen: 12 })), />9\+</);
});

test('panel: each holder is a grid of its boxes, one to add, the rest empty', () => {
    const state = stateWith([JACK, { name: 'Iron key', note: 'opens the cellar' }], [JACK, { name: 'Arrows', count: 12 }], [STASH, { name: 'Silver coins', count: 30 }]);
    const html = itemsPanelHtml(viewOf(state), {});
    assert.equal(count(html, 'class="dwe-items-holder"'), 3);
    assert.equal(count(html, 'data-action="items-open"'), 3);
    assert.equal(count(html, 'data-action="items-new"'), 3, 'one + in each holder with room');
    assert.equal(count(html, 'dwe-items-box-empty'), (16 - 3) + (16 - 1) + (8 - 2));
    assert.match(html, /title="Iron key: opens the cellar"/);
    assert.match(html, /<span class="dwe-items-box-count">12<\/span>/);
    assert.match(html, /2 of 16/);
    assert.match(html, /1 of 8/);
    assert.match(html, /aria-label="Add an item to Jack Mercer&#39;s pack"/);
    assert.match(html, /aria-label="Add an item to the party stash"/);
    assert.match(html, /the narrator records it/);

    const full = itemsPanelHtml(viewOf(state, { players: [jack], over: { packSlots: 8 } }), {});
    assert.match(full, /2 of 8/);
    const packed = stateWith(...Array.from({ length: 9 }, (_, i) => [JACK, { name: `Thing ${i}` }]));
    const over = itemsPanelHtml(viewOf(packed, { players: [jack], over: { packSlots: 8 } }), {});
    assert.match(over, /9 of 8, over full/);
    assert.equal(count(over.split('data-holder="stash"')[0], 'data-action="items-new"'), 0, 'no + in a full pack');
    assert.equal(count(over, 'data-action="items-open"'), 9, 'nothing is hidden when packs were made smaller');
    assert.match(itemsPanelHtml(viewOf(emptyItems(CAMPAIGN), { over: { narrator: false } }), {}), /not recording changes/);
    assert.match(itemsPanelHtml(null, {}), /switched off/);
});

test('panel: what a name or note holds is escaped everywhere', () => {
    const sly = '<img src=x onerror=alert(1)>"\'';
    const state = stateWith([JACK, { name: sly, note: sly }]);
    const id = stacksOf(state, JACK)[0].id;
    const logged = { ...state, log: [{ kind: 'done', holder: JACK, name: sly, delta: 1, why: '', who: sly, many: [], when: 1 }] };
    for (const html of [itemsPanelHtml(viewOf(logged), {}), itemsPanelHtml(viewOf(logged), { mode: 'item', holder: JACK, id }), itemsPanelHtml(viewOf(logged), { mode: 'new', holder: JACK, draft: { name: sly, count: 1, note: sly, icon: '' }, error: sly })]) {
        assert.equal(html.includes('<img'), false);
        assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;&quot;&#39;'));
    }
});

test('panel: one item has its form, a way to hand it over, and a removal that asks first', () => {
    const state = stateWith([JACK, { name: 'Arrows', count: 12, note: 'barbed', icon: 'arrow' }]);
    const id = stacksOf(state, JACK)[0].id;
    const html = itemsPanelHtml(viewOf(state), { mode: 'item', holder: JACK, id });
    assert.match(html, /data-mode="item"/);
    assert.match(html, /<h3 class="dwe-items-card-name">Arrows<\/h3>/);
    assert.match(html, /12 in Jack Mercer&#39;s pack/);
    assert.match(html, /data-action="items-less">Use one</);
    assert.match(html, /<form class="dwe-items-form" data-action="items-save" data-holder="char_jack000001" data-id="it_/);
    assert.match(html, /name="name" data-action="items-name" value="Arrows"/);
    assert.match(html, /name="count" type="number" min="1" max="99999" step="1" inputmode="numeric" value="12"/);
    assert.match(html, />barbed<\/textarea>/);
    assert.match(html, /name="icon" value="arrow" checked/);
    assert.equal(count(html, 'name="icon"'), ITEM_SYMBOLS.length + 1, 'every symbol, and "picked from the name"');
    assert.match(html, /<form class="dwe-items-move" data-action="items-move"/);
    assert.match(html, /<option value="char_eli0000001">Eli Vega<\/option><option value="stash">Party stash<\/option>/);
    assert.match(html, /data-action="items-remove">Remove</);
    assert.equal(html.includes('items-remove-yes'), false);
    const asking = itemsPanelHtml(viewOf(state), { mode: 'item', holder: JACK, id, confirming: true });
    assert.match(asking, /Remove Arrows from Jack Mercer&#39;s pack\? It can't be brought back\./);
    assert.match(asking, /data-action="items-remove-yes"/);
    assert.match(asking, /data-action="items-remove-no">Keep</);
    const one = stateWith([JACK, { name: 'Key' }]);
    assert.match(itemsPanelHtml(viewOf(one), { mode: 'item', holder: JACK, id: stacksOf(one, JACK)[0].id }), /Use it up/);
    assert.match(itemsPanelHtml(viewOf(state), { mode: 'item', holder: JACK, id: 'it_gone000000' }), /data-mode="list"/, 'an item that is gone shows the list');
});

test('panel: the form for a new item keeps what was typed and says what went wrong', () => {
    const html = itemsPanelHtml(viewOf(emptyItems(CAMPAIGN)), { mode: 'new', holder: STASH, draft: { name: 'Lockpicks', count: 3, note: 'bent', icon: 'key' }, error: 'The party stash is full.' });
    assert.match(html, /data-mode="new" data-holder="stash"/);
    assert.match(html, /Add to the party stash/);
    assert.match(html, /name="name" data-action="items-name" value="Lockpicks"/);
    assert.match(html, /value="3"/);
    assert.match(html, /name="icon" value="key" checked/);
    assert.match(html, /<p class="dwe-confirm" role="alert">The party stash is full\.<\/p>/);
    assert.match(html, /<button type="submit" class="dwe-btn dwe-btn-main">Add<\/button>/);
    assert.equal(html.includes('items-move'), false);
    const data = new Map([['name', 'Rope'], ['count', '4'], ['note', 'hemp'], ['icon', 'rope']]);
    assert.deepEqual(readItemForm(data), { name: 'Rope', count: 4, note: 'hemp', icon: 'rope' });
    assert.deepEqual(readItemForm(new Map()), { name: '', count: 1, note: '', icon: '' });
    assert.match(refusalText('full', { name: 'Jack', stash: false }), /^Jack's pack is full\./);
    assert.match(refusalText('full', { name: 'Party stash', stash: true }), /^The party stash is full\./);
    assert.match(refusalText('name'), /name/);
    assert.match(refusalText('unsaved'), /could not be saved/);
});

test('panel: the recent changes, newest first', () => {
    const state = { ...emptyItems(CAMPAIGN), log: [
        { kind: 'done', holder: JACK, name: 'Iron key', delta: 1, why: '', who: 'Jack', many: [], when: 1 },
        { kind: 'refused', holder: JACK, name: 'Lantern', delta: 1, why: 'full', who: 'Jack', many: [], when: 2 },
        { kind: 'back', holder: JACK, name: 'Iron key', delta: 1, why: '', who: '', many: [], when: 3 },
    ] };
    const html = itemsPanelHtml(viewOf(state), {}, (h) => (h === JACK ? 'Jack' : ''));
    const lines = [...html.matchAll(/<li class="dwe-items-log-line" data-kind="(\w+)">([^<]*)<\/li>/g)].map(m => [m[1], m[2]]);
    assert.deepEqual(lines, [
        ['back', 'Taken back from Jack: 1 Iron key. The reply that added it changed.'],
        ['refused', 'Jack&#39;s pack is full, so Lantern was not added.'],
        ['done', 'Jack: +1 Iron key'],
    ]);
});

test('settings: a section that says how items stand and offers the sizes', () => {
    const view = { ...prefs(), packSizes: PACK_SIZES, stashSizes: STASH_SIZES };
    const on = itemsSetting(view);
    assert.match(on, /<h2 class="dwe-h2">Items<\/h2>/);
    assert.match(on, /class="dwe-setting-status dwe-setting-good" role="status">On\. Each player character has a pack/);
    assert.match(on, /data-action="items-toggle">Switch off</);
    assert.match(on, /data-action="items-narrator" aria-pressed="true"/);
    assert.match(on, /data-action="items-notices" aria-pressed="true"/);
    for (const n of PACK_SIZES) assert.ok(on.includes(`data-action="items-pack-${n}"`));
    for (const n of STASH_SIZES) assert.ok(on.includes(`data-action="items-stash-${n}"`));
    assert.match(on, /dwe-items-size-on" data-action="items-pack-16" aria-pressed="true"/);
    assert.match(on, /dwe-items-size-on" data-action="items-stash-8" aria-pressed="true"/);
    assert.match(itemsSetting({ ...view, narrator: false }), /On, by hand only\./);
    const off = itemsSetting({ ...view, on: false });
    assert.match(off, /role="status">Switched off\./);
    assert.match(off, /data-action="items-toggle">Switch on</);
    assert.equal(off.includes('items-narrator'), false, 'the rest is put away while it is off');
    const page = renderSettings({ replies: null, items: view }, { tabs: () => '', header: () => '' }, IN_PLAY);
    assert.match(page, /dwe-items-setting/);
    assert.equal(renderSettings({ replies: null }, { tabs: () => '', header: () => '' }, IN_PLAY).includes('dwe-items-setting'), false);
});
