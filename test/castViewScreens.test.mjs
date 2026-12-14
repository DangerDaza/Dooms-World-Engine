/**
 * Cast View's markup (src/castViewScreens.js): cards, sheets, the scene,
 * and its section of the Settings screen. Pure: data in, markup out.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { toggleHtml, cardOf, tagOf, lookOfEntry, sceneHtml, sceneLabel, panelHtml, detailHtml, findable, manageHtml, sceneFactsHtml, sceneSetupHtml, trackerSetting, countText, wasText, FIND_SHOWN } from '../src/castViewScreens.js';
import { normalizeFields } from '../src/sceneTracker.js';
import { normalizeLibrary } from '../src/library.js';
import { strangerKey } from '../src/castHere.js';
import { renderSettings } from '../src/settingsScreens.js';

const IN_PLAY = { route: { level: 'settings', section: 'play' } };    // the section of Settings these are in (src/settingsSections.js)
import { makeSettings } from '../src/settings.js';

const library = normalizeLibrary({ characters: [
    { id: 'char_jack000001', kind: 'player', name: 'Jack', color: '#7fb4ff' },
    { id: 'char_mara000001', kind: 'npc', name: 'Mara', pronouns: 'she/her', description: 'A fixer who has never once been early.', appearance: 'Tall, grey coat.', color: '#e0707c', portrait: 'dwe-portrait-char_mara000001-1.png', expressions: { joy: 'dwe-expr-char_mara000001-joy-1.png' } },
    { id: 'char_rook000001', kind: 'npc', name: 'Rook' },
    { id: 'char_sable00001', kind: 'npc', name: 'Sable' },
] });
const of = (name) => library.characters.find(c => c.name === name);
const entry = (name, more = {}) => {
    const c = of(name);
    return { key: c ? c.id : strangerKey(name), id: c ? c.id : '', name, character: c || null, player: false, mood: '', details: {}, speaking: false, arriving: false, firstAt: 0, lastAt: 0, ...more };
};
const fields = normalizeFields({});
const list = (here, earlier = [], hidden = []) => ({ here, earlier, hidden, scene: {} });

test('the header button says whether Cast View is open and how many are here', () => {
    const open = toggleHtml(true, 3);
    assert.match(open, /data-action="cast-toggle"/);
    assert.match(open, /aria-expanded="true"/);
    assert.match(open, /class="dwe-ch-tool dwe-cv-toggle"/, 'it wears the chapter view\'s look for a tool\'s button');
    assert.match(open, /<span class="dwe-ch-tool-count dwe-cv-badge">3<\/span>/);
    assert.match(toggleHtml(false), /aria-expanded="false"[\s\S]*dwe-cv-badge" hidden/, 'no count while nobody is here');
});

test('a card: the picture for the mood they are in, their colour, and one word for what they are doing', () => {
    const calm = cardOf(entry('Mara'));
    assert.ok(calm.html.includes('dwe-portrait-char_mara000001-1.png'), 'the portrait when no mood has a picture');
    assert.ok(cardOf(entry('Mara', { mood: 'joy' })).picture.includes('dwe-expr-char_mara000001-joy-1.png'), 'the mood\'s picture when the Workshop has one');
    assert.equal(lookOfEntry(entry('Mara')).color, '#e0707c');
    assert.equal(tagOf(entry('Jack', { player: true })), 'You');
    assert.equal(tagOf(entry('Mara', { arriving: true, speaking: true })), 'Arriving', 'arriving comes before speaking');
    assert.equal(tagOf(entry('Mara', { speaking: true })), 'Speaking');
    assert.equal(tagOf(entry('Mara')), '');
    const guard = cardOf(entry('Guard'));
    assert.match(guard.html, /dwe-cv-letter[^>]*>G</, 'someone with no picture gets their letter');
    assert.match(guard.html, /dwe-cv-stranger/);
    assert.equal(cardOf(entry('Mara')).sig, calm.sig, 'the same card is the same card');
    assert.notEqual(cardOf(entry('Rook')).sig, calm.sig);
    assert.equal(cardOf(entry('Mara', { speaking: true })).sig, calm.sig, 'speaking changes a card in place, it does not make a new one');
});

test('nothing a model or a person wrote is taken as markup', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const e = { ...entry('Guard'), name: evil, key: strangerKey(evil), details: { mood: evil, doing: evil } };
    for (const html of [cardOf(e).html, detailHtml(e, { fields }), manageHtml(list([], [e], [e]), { library }), sceneHtml({ time: evil, place: evil }, fields), sceneFactsHtml({ time: evil }, fields)]) {
        assert.ok(!html.includes('<img src=x'), html.slice(0, 200));
    }
    const own = normalizeFields({ scene: ['time', '<b>Moon</b>: "full" or <i>new</i>'], person: [] });
    assert.ok(!sceneSetupHtml(own).includes('<b>Moon'), 'a field of the person\'s own is text too');
});

test('the scene on the panel: the first few facts asked for, or why there are none', () => {
    const html = sceneHtml({ time: '9:40 PM', weather: 'Heavy rain', place: 'Under the overpass', moon: 'Full' }, fields);
    assert.match(html, /Time[\s\S]*9:40 PM[\s\S]*Weather[\s\S]*Heavy rain[\s\S]*Place[\s\S]*Under the overpass/);
    assert.ok(!html.includes('Full'), 'a fact nobody asked for is not shown');
    assert.equal(sceneLabel({ time: '9:40 PM' }, fields), 'The scene: Time 9:40 PM');
    assert.match(sceneHtml({}, fields), /Filled in by the next reply/);
    assert.match(sceneHtml({}, fields, { from: 'chat' }), /Tracker off/);
    assert.match(sceneHtml({}, normalizeFields({ scene: [], person: [] })), /Nothing is tracked/);
    assert.match(sceneHtml({}, fields, { reading: true }), /Nothing was tracked/);
});

test('a character\'s sheet: what the tracker said, what the Workshop knows, and only the buttons that fit', () => {
    const mara = entry('Mara', { details: { mood: 'wary', doing: 'checking the time', wearing: 'grey raincoat', thinks: 'He had better have it.', moon: 'ignored' } });
    const here = detailHtml(mara, { where: 'here', library, fields });
    for (const word of ['Mara', 'NPC', 'she/her', 'Mood', 'wary', 'Doing', 'checking the time', 'Wearing', 'grey raincoat', 'Thinks', 'He had better have it.', 'A fixer who has never once been early.', 'Looks', 'Tall, grey coat.', 'Open in the Workshop', 'data-action="cast-hide"']) assert.ok(here.includes(word), `the sheet lacks ${word}`);
    assert.ok(!here.includes('ignored'), 'a detail that is not asked for is not shown');
    assert.ok(!here.includes('cast-bring') && !here.includes('cast-adopt') && !here.includes('cast-show'));

    assert.match(detailHtml(mara, { where: 'was', library, fields }), /data-action="cast-bring"[\s\S]*Bring in/, 'someone who left can be brought back');
    assert.match(detailHtml(mara, { where: 'hidden', library, fields }), /data-action="cast-show"[\s\S]*Show again/);
    const me = detailHtml(entry('Jack', { player: true }), { library, fields });
    assert.match(me, /You play them/);
    assert.ok(!me.includes('cast-hide') && !me.includes('cast-bring'), 'a player can\'t be hidden or brought in');
    const guard = detailHtml(entry('Guard'), { library, fields });
    assert.match(guard, /Not in the Workshop/);
    assert.match(guard, /data-action="cast-adopt"[\s\S]*Add to the Workshop/);
    assert.ok(!guard.includes('Open in the Workshop'));

    const read = detailHtml(mara, { where: 'here', library, fields, reading: true });
    for (const action of ['cast-hide', 'cast-bring', 'cast-adopt', 'cast-show']) assert.ok(!read.includes(action), `a finished chapter offers ${action}`);
    assert.match(read, /Open in the Workshop/);
    assert.match(detailHtml(mara, { library, fields, busy: true }), /data-action="cast-hide"[^>]* disabled/, 'no second press while the first is being saved');
    assert.match(detailHtml(mara, { library, fields, error: 'Not saved.' }), /role="alert"[\s\S]*Not saved\./);
});

test('who can be brought in: everyone in the Workshop who is not here or played, those who were here first, by what is typed', () => {
    const now = list([entry('Jack', { player: true }), entry('Mara')], [entry('Sable')]);
    const all = findable(library, now);
    assert.deepEqual(all.shown.map(c => c.name), ['Sable', 'Rook'], 'whoever was here earlier comes first');
    assert.deepEqual(findable(library, now, ' ro ').shown.map(c => c.name), ['Rook']);
    assert.deepEqual(findable(library, now, 'zzz').shown, []);
    const many = normalizeLibrary({ characters: Array.from({ length: FIND_SHOWN + 5 }, (_, i) => ({ id: `char_many${String(i).padStart(6, '0')}`, kind: 'npc', name: `N${i}` })) });
    const some = findable(many, list([]));
    assert.equal(some.shown.length, FIND_SHOWN);
    assert.equal(some.total, FIND_SHOWN + 5);

    const sheet = manageHtml(list([entry('Mara')], [], [entry('Rook')]), { library });
    assert.match(sheet, /Bring someone in/);
    assert.match(sheet, /Hidden from Cast View[\s\S]*data-action="cast-show"[\s\S]*Rook/);
    assert.match(manageHtml(list([]), { library, query: 'zzz' }), /Nobody in the Workshop has that name\./);
    assert.match(manageHtml(list([]), { library: normalizeLibrary({ characters: [] }) }), /The Workshop has no character/);
});

test('the scene\'s sheet: tick boxes for what is tracked, a box for one\'s own, and none of it while the tracker is off', () => {
    const on = sceneSetupHtml(normalizeFields({ scene: ['time', 'Moon phase: new or full'], person: ['mood'] }));
    assert.match(on, /name="cast-from" value="tracker"[^>]* checked/);
    assert.match(on, /dwe-cv-field-on[^>]*>\s*<input type="checkbox" data-action="cast-field" data-kind="scene" value="time" checked/);
    assert.match(on, /data-kind="scene" value="weather"(?! checked)/, 'a usual field that is not asked for can be ticked');
    assert.match(on, /Moon phase/);
    assert.match(on, /data-kind="person" value="mood" checked/);
    assert.match(on, /data-action="cast-field-add" data-kind="scene"/);
    assert.match(on, /data-action="cast-field-add" data-kind="person"/);
    const off = sceneSetupHtml(fields, { from: 'chat' });
    assert.match(off, /name="cast-from" value="chat"[^>]* checked/);
    assert.ok(!off.includes('cast-field'), 'nothing to tick while nothing is asked');
    assert.match(sceneFactsHtml({}, fields, { from: 'chat' }), /The scene tracker is off/);
    assert.match(sceneFactsHtml({}, fields), /The next reply fills this in/);
    assert.match(sceneFactsHtml({}, fields, { reading: true }), /no scene tracker blocks/);
});

test('the panel: a live one has a way to bring someone in, a finished chapter\'s has not', () => {
    const live = panelHtml();
    assert.match(live, /Cast View/);
    assert.match(live, /data-action="cast-manage"/);
    assert.match(live, /data-action="cast-scene"/);
    const read = panelHtml({ reading: true });
    assert.match(read, /In this chapter/);
    assert.ok(!read.includes('cast-manage'));
    assert.equal(countText(list([entry('Jack'), entry('Mara')])), '2 here');
    assert.equal(countText(list([entry('Jack')]), true), '1 character');
    assert.equal(wasText(2), 'Earlier in this chapter · 2');
});

test('Settings has a Scene tracker section: what is asked, and a switch', () => {
    const on = trackerSetting({ on: true, fields });
    assert.match(on, /Scene tracker/);
    assert.match(on, /the scene&#39;s Time, Date, Weather and Place, and each character&#39;s Mood, Doing, Wearing and Thinks/);
    assert.match(on, /data-action="tracker-toggle">Switch off/);
    assert.match(trackerSetting({ on: true, fields: normalizeFields({ scene: [], person: [] }) }), /a short hidden block: who is in the scene\./, 'with nothing ticked, the names alone');
    const off = trackerSetting({ on: false, fields });
    assert.match(off, /Switched off\. Nothing is asked of the narrator\./);
    assert.match(off, /data-action="tracker-toggle">Switch on/);

    let kept = true;
    let drawn = 0;
    const settings = makeSettings({ tracker: { view: () => ({ on: kept, fields }), setOn: (v) => { kept = v; } } });
    const parts = { tabs: () => '', header: (title) => `<header>${title}</header>` };
    assert.match(renderSettings(settings.view(), parts, IN_PLAY), /Scene tracker[\s\S]*Switch off/);
    assert.equal(settings.click('tracker-toggle', () => { drawn++; }), true);
    assert.equal(kept, false);
    assert.equal(drawn, 1);
    assert.match(renderSettings(settings.view(), parts, IN_PLAY), /Scene tracker[\s\S]*Switch on/);
    assert.ok(!renderSettings(makeSettings({}).view(), parts, IN_PLAY).includes('Scene tracker'), 'no section where there is no tracker to switch');
});
