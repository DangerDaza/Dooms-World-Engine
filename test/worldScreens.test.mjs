import test from 'node:test';
import assert from 'node:assert/strict';
import { renderScreen } from '../src/screens.js';
import { renderWorldsRow, renderWorldsPanel, renderWorldForm, panelMode, rowSignature, coloursChoices, DRAWN } from '../src/worldScreens.js';
import { kindOf } from '../src/worldLooks.js';

const entry = (n, extra = {}) => ({ id: `w_world${String(n).padStart(4, '0')}`, name: `World ${n}`, campaigns: n, stories: 1, chapters: 0, updatedAt: 0, type: 'planet', colours: '', seed: n, ...extra });
const NOW = 1000 * 86400000;

test('the row: the empty sphere first, then a sphere, a name and a kind for every world', () => {
    const html = renderWorldsRow([entry(1, { name: 'The Eld' }), entry(2, { name: 'Night City', type: 'city', colours: 'neon' })]);
    const slides = [...html.matchAll(/<li class="dwe-slide[^"]*" data-id="([^"]*)"/g)].map(m => m[1]);
    assert.deepEqual(slides, ['', 'w_world0001', 'w_world0002']);
    assert.match(html, /data-action="add-open">.*New world/s);
    assert.match(html, /data-action="world-pick" data-id="w_world0001">\s*<span class="dwe-orb dwe-orb-planet"/);
    assert.match(html, /data-action="world-pick" data-id="w_world0002">\s*<span class="dwe-orb dwe-orb-city"/);
    assert.match(html, /dwe-slide-name">Night City<\/span><span class="dwe-slide-kind">City</);
    assert.equal((html.match(/class="dwe-item-open dwe-slide-open"/g) || []).length, 2, 'a world\'s sphere is what opens it; the empty sphere is not a world');
});

test('the row: a world saved before there were kinds is a planet', () => {
    const html = renderWorldsRow([{ id: 'w_aaaa1111', name: 'Old', campaigns: 0, stories: 0, chapters: 0, updatedAt: 0 }]);
    assert.match(html, /dwe-orb-planet/);
    assert.match(html, /dwe-slide-kind">Planet</);
});

test('the row: only the spheres near the middle are drawn in full; the rest wait as plain balls', () => {
    const worlds = Array.from({ length: 12 }, (_, i) => entry(i));
    const drawn = (html) => [...html.matchAll(/data-action="world-pick" data-id="(w_\w+)">\s*<span class="dwe-orb ([\w-]+)/g)].filter(m => m[2] !== 'dwe-orb-resting').map(m => m[1]);
    assert.deepEqual(drawn(renderWorldsRow(worlds)), worlds.slice(0, DRAWN + 1).map(w => w.id), 'from the first world when none is named');
    assert.deepEqual(drawn(renderWorldsRow(worlds, worlds[8].id)), worlds.slice(8 - DRAWN, 8 + DRAWN + 1).map(w => w.id));
    const resting = renderWorldsRow(worlds).match(/<span class="dwe-orb dwe-orb-resting"[^>]*>.*?<\/span><\/span>/s)[0];
    assert.match(resting, /data-rest="1"/);
    assert.ok(resting.length < 300, 'a waiting sphere is a few bytes');
});

test('the row is drawn again only when a name or a look changes', () => {
    const worlds = [entry(1), entry(2)];
    assert.equal(rowSignature(worlds), rowSignature(worlds.map(w => ({ ...w, campaigns: 9, updatedAt: 5 }))));
    for (const change of [{ name: 'Other' }, { type: 'realm' }, { colours: 'ice' }, { seed: 99 }]) {
        assert.notEqual(rowSignature(worlds), rowSignature([{ ...worlds[0], ...change }, worlds[1]]), JSON.stringify(change));
    }
    assert.notEqual(rowSignature(worlds), rowSignature([worlds[1], worlds[0]]), 'or the order');
});

test('the panel: the world in the middle, with its counts and what can be done with it', () => {
    const worlds = [entry(2, { name: 'The Eld', updatedAt: NOW - 86400000 }), entry(1)];
    const html = renderWorldsPanel(worlds, {}, { focus: 'w_world0002', now: NOW });
    assert.match(html, /2 campaigns · 1 story · 0 chapters · changed yesterday/);
    assert.match(html, /data-action="go" data-route="{&quot;level&quot;:&quot;world&quot;,&quot;worldId&quot;:&quot;w_world0002&quot;}">Open</);
    assert.match(html, /data-action="rename-open" data-id="w_world0002">Edit</);
    assert.match(html, /data-action="delete-ask" data-id="w_world0002">Delete</);
    assert.match(html, /data-action="add-open">\+ New world</);
    assert.match(renderWorldsPanel(worlds, {}, { focus: 'w_world0001', now: NOW }), /1 campaign · /);
    assert.match(renderWorldsPanel(worlds, {}, { now: NOW }), /2 campaigns/, 'the first world when none is named');
});

test('the panel: no worlds, the empty sphere, an error, and deleting asks first', () => {
    assert.match(renderWorldsPanel([], {}), /No worlds yet\. Make your first one\..*\+ New world/s);
    assert.match(renderWorldsPanel([entry(1)], {}, { focus: '' }), /A new world starts here/);
    assert.match(renderWorldsPanel([entry(1)], { error: 'That change could not be saved.' }), /role="alert">That change could not be saved\./);
    const ask = renderWorldsPanel([entry(1, { name: 'A "quoted" <b>' })], { confirming: 'w_world0001' });
    assert.match(ask, /Delete "A &quot;quoted&quot; &lt;b&gt;" and everything in it\?/);
    assert.match(ask, /dwe-btn-danger" data-action="delete-yes" data-id="w_world0001">Delete<.*data-action="delete-no">Keep</s);
    assert.ok(!/data-action="go"/.test(ask));
    assert.deepEqual(panelMode([entry(1)], { confirming: 'w_gone000000' }, null), { mode: 'world', id: 'w_world0001' }, 'a world that is gone is not asked about');
});

test('the form: a new world starts as a planet, and offers every kind and that kind\'s colours', () => {
    const html = renderWorldsPanel([], { adding: true });
    assert.match(html, /<form class="dwe-sheet dwe-world-form" data-action="world-save" data-id="">/);
    assert.match(html, /name="name"[^>]*autofocus required/);
    assert.deepEqual([...html.matchAll(/name="type" value="(\w+)"( checked)?/g)].map(m => [m[1], !!m[2]]), [['planet', true], ['city', false], ['realm', false], ['land', false], ['station', false]]);
    assert.deepEqual([...html.matchAll(/name="colours" value="(\w+)"/g)].map(m => m[1]), kindOf('planet').colours.map(c => c.id));
    assert.equal((html.match(/name="colours" value="\w+" checked/g) || []).length, 1);
    assert.match(html, />Create<.*data-action="world-shuffle".*data-action="add-cancel">Cancel</s);
    assert.match(html, /name="seed" value="\d+"/);
});

test('the form: editing shows the world as it is, and a draft from the view wins over it', () => {
    const worlds = [entry(1, { name: 'Night "City"', type: 'city', colours: 'amber', seed: 31 })];
    const html = renderWorldsPanel(worlds, { renaming: 'w_world0001' });
    assert.match(html, /data-action="world-save" data-id="w_world0001"/);
    assert.match(html, /name="name"[^>]*value="Night &quot;City&quot;"/);
    assert.match(html, /name="type" value="city" checked/);
    assert.match(html, /name="colours" value="amber" checked/);
    assert.match(html, /name="seed" value="31"/);
    assert.match(html, />Save</);
    const drafted = renderWorldsPanel(worlds, { renaming: 'w_world0001' }, { draft: { id: 'w_world0001', name: 'Typed', type: 'realm', colours: 'fae', seed: 5 } });
    assert.match(drafted, /value="Typed"/);
    assert.match(drafted, /name="type" value="realm" checked/);
    assert.match(drafted, /name="colours" value="fae" checked/);
    const other = renderWorldsPanel(worlds, { renaming: 'w_world0001' }, { draft: { id: '', name: 'Typed', type: 'realm', colours: 'fae', seed: 5 } });
    assert.match(other, /name="type" value="city" checked/, 'a draft for another form is not this one\'s');
    assert.match(renderWorldForm({ id: '', name: '', type: 'nowhere', colours: 'x', seed: -4 }), /name="type" value="planet" checked/, 'a broken draft is a planet');
});

test('the colours offered follow the kind, with one always chosen', () => {
    for (const type of ['planet', 'city', 'realm', 'land', 'station']) {
        const html = coloursChoices({ type, colours: '', seed: 2 });
        assert.equal((html.match(/ checked/g) || []).length, 1, type);
        assert.equal((html.match(/name="colours"/g) || []).length, kindOf(type).colours.length, type);
    }
    assert.match(coloursChoices({ type: 'land', colours: 'winter', seed: 0 }), /value="winter" checked/);
});

test('the whole screen: top bar, arrows either side of the row, and the panel under it', () => {
    const html = renderScreen({ level: 'worlds' }, { worlds: [entry(1, { name: 'The Eld' })], now: NOW });
    assert.match(html, /dwe-tab-here" aria-current="page"><svg class="dwe-tab-icon"[^]*?<\/svg><span class="dwe-tab-label">Worlds</);
    assert.match(html, /<main class="dwe-body dwe-worlds">\s*<div class="dwe-worlds-stage"><button type="button" class="dwe-worlds-arrow dwe-worlds-prev" data-action="worlds-prev"[^>]*aria-label="The world before".*<ul class="dwe-slides".*<\/ul><button type="button" class="dwe-worlds-arrow dwe-worlds-next" data-action="worlds-next"[^>]*aria-label="The next world"/s);
    assert.match(html, /<section class="dwe-worlds-panel"><p class="dwe-worlds-meta">1 campaign/);
    const focused = renderScreen({ level: 'worlds' }, { worlds: [entry(1), entry(2)], focus: 'w_world0002', now: NOW });
    assert.match(focused, /dwe-worlds-meta">2 campaigns/, 'the panel is for the world named as in the middle');
});
