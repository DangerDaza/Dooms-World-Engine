/**
 * A character's versions: Base and one for a campaign (src/versions.js),
 * what a chapter is handed (src/play.js), what the Workshop's buttons do
 * on a version (src/workshop.js, src/versionActions.js), the strip
 * (src/versionScreens.js), and bringing DES's versions over
 * (src/desImport.js, src/desImportRun.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/library.js';
import * as V from '../src/versions.js';
import * as M from '../src/model.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makePlay } from '../src/play.js';
import { buildPrompts } from '../src/prompts.js';
import { castText } from '../src/castPrompt.js';
import { makeCast } from '../src/cast.js';
import { makeCastKeeper } from '../src/castKeeper.js';
import { lookOfEntry } from '../src/castViewScreens.js';
import { chapterRef } from '../src/chapters.js';
import { makeWorkshop } from '../src/workshop.js';
import { makeVersionActions } from '../src/versionActions.js';
import { renderScreen } from '../src/screens.js';
import { readDes, planImport, importInto, suggestLinks } from '../src/desImport.js';
import { runDesImport } from '../src/desImportRun.js';

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const quiet = { warn() {}, error() {} };

const WINE = 'c_wine000001';
const CITY = 'c_city000001';
const ELD = 'w_eld0000001';
const NIGHT = 'w_night00001';
const PLACES = [
    { world: ELD, worldName: 'The Eld', campaign: WINE, campaignName: 'Bloodwine', icon: 'chalice' },
    { world: NIGHT, worldName: 'Night City', campaign: CITY, campaignName: 'Escrow', icon: '' },
];

/** A library with Mara (an NPC with a picture, a mood picture and a voice) and Jack (a player). */
function library() {
    let lib = L.emptyLibrary();
    const mara = L.addCharacter(lib, { name: 'Mara', kind: 'npc' }, 1, rnd); lib = mara.library;
    const jack = L.addCharacter(lib, { name: 'Jack', kind: 'player' }, 1, rnd); lib = jack.library;
    const id = mara.character.id;
    lib = L.updateCharacter(lib, id, {
        aliases: ['The Fixer'], color: '#e0707c', description: 'A fixer in the rain.', personality: 'Dry and exact.', quotes: ['"You\'re late."'], appearance: 'Red coat.',
        portrait: `dwe-portrait-${id}-1.png`, expressions: { joy: `dwe-expr-${id}-joy-1.png` }, voice: { source: 'stock', id: 'Kore', note: 'dry' },
    }, 2);
    return { lib, mara: id, jack: jack.character.id };
}

// ─── The model ─────────────────────────────────────────────────────────────

test('a version starts as a copy of Base, is its own from then on, and shares everything else', () => {
    const { lib, mara } = library();
    let next = V.addVersion(lib, mara, { campaign: WINE, world: ELD }, 5);
    const made = V.versionOf(L.findCharacter(next, mara), WINE);
    const base = L.findCharacter(lib, mara);
    assert.deepEqual([made.campaign, made.world, made.createdAt], [WINE, ELD, 5]);
    for (const field of L.VERSIONED) assert.deepEqual(made[field], base[field], `${field} is copied`);
    assert.deepEqual(Object.keys(made).sort(), ['campaign', 'world', 'imported', 'createdAt', 'updatedAt', ...L.VERSIONED].sort(), 'a version holds the per-version fields and nothing shared');

    // A change on the version stays on the version; a shared field changed there changes the character
    next = V.updateIn(next, mara, WINE, { description: 'A court vampire.', portrait: `dwe-portrait-${mara}-9.png`, name: 'Mara Vale', color: '#112233' }, 6);
    const c = L.findCharacter(next, mara);
    assert.deepEqual([c.name, c.color, c.description, c.portrait], ['Mara Vale', '#112233', 'A fixer in the rain.', `dwe-portrait-${mara}-1.png`]);
    assert.deepEqual([V.versionOf(c, WINE).description, V.versionOf(c, WINE).portrait, V.versionOf(c, WINE).updatedAt], ['A court vampire.', `dwe-portrait-${mara}-9.png`, 6]);

    // A later change to Base does not reach the version
    next = V.updateIn(next, mara, V.BASE, { description: 'Base, rewritten.', appearance: 'Grey coat.' }, 7);
    assert.equal(V.versionOf(L.findCharacter(next, mara), WINE).appearance, 'Red coat.');
    // A campaign they have no version for writes Base
    next = V.updateIn(next, mara, CITY, { appearance: 'Black coat.' }, 8);
    assert.equal(L.findCharacter(next, mara).appearance, 'Black coat.');

    // One for a campaign, copied from another version when asked
    assert.equal(V.addVersion(next, mara, { campaign: WINE, world: ELD }, 9), next, 'never a second for one campaign');
    next = V.addVersion(next, mara, { campaign: CITY, world: NIGHT, from: WINE }, 9);
    assert.equal(V.versionOf(L.findCharacter(next, mara), CITY).description, 'A court vampire.');
    assert.deepEqual(V.campaignsOf(L.findCharacter(next, mara)), [{ world: ELD, campaign: WINE }, { world: NIGHT, campaign: CITY }]);
    assert.deepEqual(V.charactersIn(next, { campaign: CITY }).map(x => x.name), ['Mara Vale']);
    assert.deepEqual(V.charactersIn(next, { world: ELD }).map(x => x.name), ['Mara Vale']);
    assert.deepEqual(V.charactersIn(next, { world: 'w_other00000' }), []);
    assert.deepEqual(V.charactersIn(next, {}), [], 'no place asked for, nobody');

    assert.deepEqual(L.normalizeLibrary(JSON.parse(JSON.stringify(next))), next, 'and it all survives a save');

    next = V.removeVersion(next, mara, WINE, 10);
    assert.deepEqual(L.findCharacter(next, mara).versions.map(v => v.campaign), [CITY]);
    assert.equal(V.removeVersion(next, mara, WINE, 11), next);
    assert.equal(V.addVersion(next, 'char_nobody0000', { campaign: WINE }, 11), next);
});

test('a version is read the way a character is: a bad campaign, a second for one campaign or a file that is no picture of theirs is dropped', () => {
    const { lib, mara } = library();
    const raw = JSON.parse(JSON.stringify(lib));
    raw.characters[0].versions = [
        { campaign: WINE, world: ELD, description: '  Court vampire.  ', portrait: 'somewhere/else.png', expressions: { joy: `dwe-expr-${mara}-joy-4.png`, anger: 'dwe-expr-char_other00000-anger-1.png' }, voice: { id: 'puck' }, name: 'Ignored', color: '#ffffff', createdAt: 3 },
        { campaign: WINE, description: 'A second one' },
        { campaign: 'not-a-campaign', description: 'x' },
        { campaign: CITY, world: 'nowhere' },
        'junk',
    ];
    const c = L.normalizeLibrary(raw).characters[0];
    assert.deepEqual(c.versions.map(v => [v.campaign, v.world]), [[WINE, ELD], [CITY, '']]);
    const v = c.versions[0];
    assert.deepEqual([v.description, v.portrait, v.expressions, v.voice.id, v.name, v.color], ['Court vampire.', '', { joy: `dwe-expr-${mara}-joy-4.png` }, 'Puck', undefined, undefined]);
    assert.equal(L.normalizeCharacter({ id: mara, name: 'Old file' }).versions.length, 0, 'a character from before versions has none');

    const many = Array.from({ length: L.MAX_VERSIONS + 5 }, (_, i) => ({ campaign: `c_many${String(i).padStart(6, '0')}` }));
    assert.equal(L.normalizeCharacter({ id: mara, versions: many }).versions.length, L.MAX_VERSIONS);
    let full = L.updateCharacter(lib, mara, { versions: many }, 3);
    assert.equal(V.addVersion(full, mara, { campaign: WINE, world: ELD }, 4), full, 'no more than one character can have');
});

test('a campaign sees its own version, every other campaign sees Base, and nothing stored is changed by looking', () => {
    const { lib, mara, jack } = library();
    let next = V.addVersion(lib, mara, { campaign: WINE, world: ELD }, 5);
    next = V.updateIn(next, mara, WINE, { description: 'A court vampire.', voice: null }, 6);
    const stored = L.findCharacter(next, mara);

    const inWine = V.characterIn(stored, WINE);
    assert.deepEqual([inWine.id, inWine.name, inWine.aliases, inWine.color, inWine.description, inWine.voice], [mara, 'Mara', ['The Fixer'], '#e0707c', 'A court vampire.', null]);
    assert.equal(V.characterIn(stored, CITY), stored, 'a campaign with no version gets the character itself');
    assert.equal(V.characterIn(stored, ''), stored);
    assert.equal(stored.description, 'A fixer in the rain.');

    const view = V.libraryIn(next, WINE);
    assert.equal(L.findCharacter(view, mara).description, 'A court vampire.');
    assert.equal(L.findCharacter(view, jack), L.findCharacter(next, jack), 'whoever has no version there is the same object');
    assert.equal(V.libraryIn(next, WINE), view, 'asked again, the same view: what is worked out from it is worked out once');
    assert.equal(V.libraryIn(next, CITY), next, 'a campaign nobody has a version for sees the library itself');
    assert.equal(V.libraryIn(next, ''), next);
    assert.equal(V.libraryIn(null, WINE), null);
});

test('the library\'s store refuses to save a campaign\'s view of it', async () => {
    const { lib, mara } = library();
    const characters = makeLibraryStore(makeMemoryDisk());
    const saved = await characters.save(V.updateIn(V.addVersion(lib, mara, { campaign: WINE, world: ELD }, 5), mara, WINE, { description: 'A court vampire.' }, 6));
    await assert.rejects(characters.save(V.libraryIn(saved, WINE)), /for reading/);
    await assert.rejects(characters.save(L.updateCharacter(V.libraryIn(saved, WINE), mara, { pronouns: 'she/her' }, 7)), /for reading/, 'nor a change made to a view');
    assert.equal(L.findCharacter(await characters.load(), mara).description, 'A fixer in the rain.', 'Base is as it was');
    assert.deepEqual(await characters.save(V.libraryIn(saved, CITY)), saved, 'the library itself saves as ever');
});

test('versions share picture files until one changes its own, and a file goes only when the last lets go', () => {
    const { lib, mara } = library();
    const base = L.findCharacter(lib, mara);
    let next = V.addVersion(lib, mara, { campaign: WINE, world: ELD }, 5);
    assert.deepEqual(L.filesOf(L.findCharacter(next, mara)), [base.portrait, base.expressions.joy], 'a shared file is named once');
    assert.deepEqual(V.unusedFiles(next, [base.portrait, base.expressions.joy, 'dwe-portrait-gone.png', '', 'dwe-portrait-gone.png']), ['dwe-portrait-gone.png']);

    next = V.updateIn(next, mara, WINE, { portrait: `dwe-portrait-${mara}-9.png`, expressions: {} }, 6);
    assert.deepEqual(V.unusedFiles(next, [base.portrait, base.expressions.joy]), [], 'Base still uses them');
    assert.deepEqual(L.filesOf(L.findCharacter(next, mara)).sort(), [base.portrait, base.expressions.joy, `dwe-portrait-${mara}-9.png`].sort());

    next = V.updateIn(next, mara, V.BASE, { portrait: '', expressions: {} }, 7);
    assert.deepEqual(V.unusedFiles(next, [base.portrait, base.expressions.joy, `dwe-portrait-${mara}-9.png`]), [base.portrait, base.expressions.joy]);
});

test('the places a version can be for: every campaign of every world, worlds by name', () => {
    let eld = M.makeWorld('The Eld', 1, rnd);
    eld = M.addCampaign(eld, { name: 'Bloodwine', icon: 'chalice' }, 2, rnd).world;
    eld = M.addCampaign(eld, { name: '' }, 3, rnd).world;
    let city = M.makeWorld('', 1, rnd);
    city = M.addCampaign(city, { name: 'Escrow' }, 2, rnd).world;
    const places = V.placesIn([eld, null, city]);
    assert.deepEqual(places.map(p => [p.worldName, p.campaignName, p.icon]), [['Untitled world', 'Escrow', ''], ['The Eld', 'Bloodwine', 'chalice'], ['The Eld', 'Untitled campaign', '']]);
    assert.equal(V.placeOf(places, eld.campaigns[0].id).world, eld.id);
    assert.equal(V.placeOf(places, 'c_gone000000'), null);
    assert.equal(V.placeOf(null, WINE), null);
});

// ─── In play ───────────────────────────────────────────────────────────────

test('a chapter is handed everyone as its campaign has them: prompts and Cast Chat follow the version', async () => {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const characters = makeLibraryStore(disk);
    const { lib, mara, jack } = library();
    let w = M.makeWorld('The Eld', 1);
    const wine = M.addCampaign(w, 'Bloodwine', 2); w = wine.world;
    const other = M.addCampaign(w, 'First Descent', 2); w = other.world;
    const s1 = M.addStory(w, wine.campaign.id, 'Court', 3); w = s1.world;
    const s2 = M.addStory(w, other.campaign.id, 'Below', 3); w = s2.world;
    w = await store.save(w);

    let next = L.updateCharacter(lib, jack, { description: 'A courier.', portrait: `dwe-portrait-${jack}-1.png` }, 3);
    next = V.addVersion(next, mara, { campaign: wine.campaign.id, world: w.id }, 4);
    next = V.updateIn(next, mara, wine.campaign.id, { description: 'A court vampire.', personality: 'Cold, patient, amused.', quotes: ['"Kneel."'], portrait: `dwe-portrait-${mara}-9.png`, expressions: { joy: `dwe-expr-${mara}-joy-9.png` } }, 5);
    next = V.addVersion(next, jack, { campaign: wine.campaign.id, world: w.id }, 4);
    next = V.updateIn(next, jack, wine.campaign.id, { description: 'A thrall who carries letters.' }, 5);
    await characters.save(next);

    let meta = {};
    let said = [];
    const refs = {};
    const st = {
        userName: () => 'Dazia', async setUserName() {},
        async createChat() {}, async openChat(f) { meta = { dwe: refs[f] }; }, async readChat() { return []; }, async closeChat() { meta = {}; },
        currentRef: () => meta.dwe || null, applyPrompts() {}, chat: { messages: () => said, busy: () => false },
    };
    const play = makePlay({ store, characters, st, nameBefore: { get: () => '', set() {} }, now: () => 1000, log: quiet });
    const start = async (campaignId, storyId, title) => {
        const r = await play.start(await store.load(w.id), campaignId, storyId, { title, playerIds: [jack], opening: '' });
        refs[r.chapter.chat] = chapterRef(w.id, campaignId, storyId, r.chapter.id);
        await play.enter(await store.load(w.id), r.chapter.id);
        return play.current();
    };

    const court = await start(wine.campaign.id, s1.story.id, 'One');
    assert.equal(court.players[0].description, 'A thrall who carries letters.');
    assert.equal(L.findCharacter(court.library, mara).description, 'A court vampire.');
    assert.match(buildPrompts(court)[0].text, /- Jack: A thrall who carries letters\./, 'the narrator is told this campaign\'s version');
    const look = makeCast(court.library, court.players, []).lookOf({ name: 'The Fixer', mood: 'joy' });
    assert.deepEqual([look.name, look.color, look.picture], ['Mara', '#e0707c', `/user/files/dwe-expr-${mara}-joy-9.png`], 'found by a shared alias, drawn with the version\'s own mood picture');
    await play.beforeGeneration();
    assert.equal(play.current().library, court.library, 'the same view before each reply, so who is named is not worked out again');

    // Who is in the scene is told as this campaign has them: the version's personality and quotes, not Base's
    said = [{ mes: 'Mara looks up from the ledger.' }];
    await play.beforeGeneration();
    const told = castText(play.current());
    assert.match(told, /Cold, patient, amused\./);
    assert.match(told, /"Kneel\."/);
    assert.doesNotMatch(told, /Dry and exact|You're late/, 'Base\'s are not told in a campaign that has its own');
    said = [];

    const below = await start(other.campaign.id, s2.story.id, 'Two');
    assert.equal(below.players[0].description, 'A courier.', 'a campaign with no version of its own plays Base');
    assert.equal(below.library, await characters.load());
    assert.equal(makeCast(below.library, below.players, []).lookOf({ name: 'Mara', mood: 'joy' }).picture, `/user/files/dwe-expr-${mara}-joy-1.png`);
    said = [{ mes: 'Mara looks up from the ledger.' }];
    await play.beforeGeneration();
    assert.match(castText(play.current()), /Dry and exact\./, 'and is told Base\'s personality');

    const read = await play.read(await store.load(w.id), court.chapter.id);
    assert.equal(read.current.players[0].description, 'A thrall who carries letters.', 'a finished chapter is read as its campaign had them too');
    assert.equal(L.findCharacter(await characters.load(), jack).description, 'A courier.', 'and Base on disk is untouched by any of it');
});

test('Cast View shows everyone as the chapter\'s campaign has them: its cards and who is in the scene follow the version', async () => {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const characters = makeLibraryStore(disk);
    const { lib, mara, jack } = library();
    let w = M.makeWorld('The Eld', 1);
    const wine = M.addCampaign(w, 'Bloodwine', 2); w = wine.world;
    const other = M.addCampaign(w, 'First Descent', 2); w = other.world;
    const s1 = M.addStory(w, wine.campaign.id, 'Court', 3); w = s1.world;
    const s2 = M.addStory(w, other.campaign.id, 'Below', 3); w = s2.world;
    w = await store.save(w);

    let next = V.addVersion(lib, mara, { campaign: wine.campaign.id, world: w.id }, 4);
    next = V.updateIn(next, mara, wine.campaign.id, { personality: 'Cold, patient, amused.', portrait: `dwe-portrait-${mara}-9.png`, expressions: { joy: `dwe-expr-${mara}-joy-9.png` } }, 5);
    await characters.save(next);

    let meta = {};
    let said = [];
    const refs = {};
    const st = {
        userName: () => 'Dazia', async setUserName() {},
        async createChat() {}, async openChat(f) { meta = { dwe: refs[f] }; }, async readChat() { return []; }, async closeChat() { meta = {}; },
        currentRef: () => meta.dwe || null, async applyPrompts() {}, chat: { messages: () => said, busy: () => false },
    };
    const play = makePlay({ store, characters, st, nameBefore: { get: () => '', set() {} }, now: () => 1000, log: quiet });
    const keeper = makeCastKeeper({ store, characters, st, play, now: () => 5, log: quiet });    // wired as index.js wires it
    play.sceneFrom((record, messages) => keeper.scene(record, messages));
    play.addPart((record) => keeper.part(record));
    const start = async (campaignId, storyId, title) => {
        said = [];
        const r = await play.start(await store.load(w.id), campaignId, storyId, { title, playerIds: [jack], opening: '' });
        refs[r.chapter.chat] = chapterRef(w.id, campaignId, storyId, r.chapter.id);
        await play.enter(await store.load(w.id), r.chapter.id);
    };
    const maraSpeaks = { name: 'Narrator', is_user: false, is_system: false, mes: '<say name="Mara" mood="joy">"Late."</say>\n<scene>\nTime: noon\nCast: Mara\n</scene>' };
    const card = () => keeper.list().here.find(e => e.id === mara);

    await start(wine.campaign.id, s1.story.id, 'One');
    said = [maraSpeaks];
    await play.sync();
    assert.equal(card().character.portrait, `dwe-portrait-${mara}-9.png`, 'the card carries the record as Bloodwine has it');
    assert.match(lookOfEntry(card()).picture, new RegExp(`dwe-(portrait|expr)-${mara}-(joy-)?9\\.png$`), 'and is drawn with the version\'s own picture');
    assert.equal(lookOfEntry(card()).color, '#e0707c', 'in the colour every version shares');
    assert.deepEqual(play.current().scene.map(c => [c.id, c.personality]), [[mara, 'Cold, patient, amused.']], 'who is in the scene is the same version, so the notes on the cast are too');

    await start(other.campaign.id, s2.story.id, 'Two');
    said = [maraSpeaks];
    await play.sync();
    assert.equal(card().character.portrait, `dwe-portrait-${mara}-1.png`, 'a campaign with no version of its own shows Base');
    assert.match(lookOfEntry(card()).picture, new RegExp(`dwe-(portrait|expr)-${mara}-(joy-)?1\\.png$`));
    assert.deepEqual(play.current().scene.map(c => [c.id, c.personality]), [[mara, 'Dry and exact.']]);
});

// ─── The Workshop ──────────────────────────────────────────────────────────

/** The Workshop and the versions strip's actions over a library in memory, with a route that can be moved. */
async function workshop(lib, places = PLACES) {
    const disk = makeMemoryDisk();
    const characters = makeLibraryStore(disk);
    let held = await characters.save(lib);
    let route = { level: 'characters' };
    let ui = {};
    let clock = 100;
    const went = [];
    const host = {
        library: () => held,
        setLibrary(next) { held = next; },
        setUi(patch) { ui = { ...ui, ...patch }; },
        showUi(patch) { ui = { ...patch }; },
        draw() {},
        async change(fn) { try { await fn(); ui = {}; return true; } catch (err) { ui = { error: String(err.message || err) }; return false; } },
        go(next) { route = next; went.push(next); ui = {}; },
        route: () => route,
    };
    const worlds = { list: () => [{ id: ELD }, { id: NIGHT }, { id: 'w_broken0001' }], load: async (id) => ({ [ELD]: { id: ELD, name: 'The Eld', campaigns: [{ id: WINE, name: 'Bloodwine', icon: 'chalice' }] }, [NIGHT]: { id: NIGHT, name: 'Night City', campaigns: [{ id: CITY, name: 'Escrow' }] } }[id] || null) };
    const gate = { wait: null };    // set to a promise and the next picture is not read until it settles
    const readPicture = async (file) => { if (gate.wait) await gate.wait; if (file.bad) throw new Error('bad'); return { type: 'image/png', base64: `pic:${file.name}` }; };
    const versions = makeVersionActions(host, { store: worlds, characters, now: () => ++clock, log: quiet });
    const shop = makeWorkshop(host, { characters, readPicture, campaigns: { known: () => versions.view().places, read: () => versions.places() }, now: () => ++clock, log: quiet });
    const form = (fields) => ({ dataset: fields.dataset || {}, __fields: fields });
    return { disk, characters, host, shop, versions, went, gate, places, lib: () => held, ui: () => ui, at: (r) => { route = r; }, form };
}

/** FormData that reads a plain object, for forms made without a page. */
class FakeFormData {
    constructor(form) { this.fields = (form && form.__fields) || {}; }
    get(k) { const v = this.fields[k]; return v === undefined ? null : Array.isArray(v) ? v[0] : v; }
    getAll(k) { const v = this.fields[k]; return v === undefined ? [] : Array.isArray(v) ? v : [v]; }
    entries() { return Object.entries(this.fields).filter(([k]) => k !== 'dataset')[Symbol.iterator](); }
}
const RealFormData = globalThis.FormData;
const withForms = async (fn) => { globalThis.FormData = FakeFormData; try { await fn(); } finally { globalThis.FormData = RealFormData; } };
const settle = () => new Promise(r => setTimeout(r, 5));

test('the strip\'s buttons: a version is made for a campaign, opened, and removed after being asked', async () => withForms(async () => {
    const { lib, mara } = library();
    const x = await workshop(lib);
    x.at({ level: 'character', characterId: mara, tab: 'voice' });
    assert.equal(await x.versions.entered(x.host.route()), true, 'the campaigns were read: something new to draw');
    assert.equal(await x.versions.entered(x.host.route()), false, 'read again, nothing new');
    assert.deepEqual(x.versions.view(), { ready: true, places: [PLACES[1], PLACES[0]], unread: 1 }, 'worlds by name; the one that could not be read is counted');
    assert.equal(await x.versions.entered({ level: 'stats' }), false);

    assert.equal(x.versions.click('version-add-open', { dataset: {} }), true);
    assert.deepEqual(x.ui(), { versionForm: true });
    x.versions.submit('version-add', { dataset: { id: mara }, __fields: { campaign: 'c_nowhere0000', from: '' } });
    await settle();
    assert.match(x.ui().error, /Pick the campaign/);
    assert.equal(L.findCharacter(x.lib(), mara).versions.length, 0);

    assert.equal(x.versions.submit('version-add', { dataset: { id: mara }, __fields: { campaign: WINE, from: '' } }), true);
    await settle();
    const made = V.versionOf(L.findCharacter(x.lib(), mara), WINE);
    assert.deepEqual([made.world, made.description], [ELD, 'A fixer in the rain.']);
    assert.deepEqual(x.went.at(-1), { level: 'character', characterId: mara, tab: 'voice', version: WINE }, 'the new version is the one being looked at, on the same tab');
    assert.equal(V.versionOf(L.findCharacter(await x.characters.load(), mara), WINE).world, ELD, 'and it is saved');

    // Its own picture, then removed: only the file nothing else uses goes
    const base = L.findCharacter(x.lib(), mara);
    await x.characters.savePortrait(base.portrait, 'base');
    await x.characters.savePortrait(base.expressions.joy, 'joy');
    x.shop.change({ files: [{ name: 'court.png' }], dataset: { action: 'char-portrait', id: mara } });
    await settle();
    const own = V.versionOf(L.findCharacter(x.lib(), mara), WINE).portrait;
    assert.notEqual(own, base.portrait);
    assert.ok(x.disk.files.has(base.portrait), 'Base\'s picture is kept when a version gets its own');

    x.versions.click('version-remove-ask', { dataset: { version: WINE } });
    assert.deepEqual(x.ui(), { confirming: `version:${WINE}` });
    x.versions.click('version-remove-yes', { dataset: { id: mara, version: WINE } });
    await settle();
    assert.equal(L.findCharacter(x.lib(), mara).versions.length, 0);
    assert.deepEqual(x.went.at(-1), { level: 'character', characterId: mara, tab: 'voice' }, 'back on Base');
    assert.ok(!x.disk.files.has(own), 'the picture only the version used is deleted');
    assert.ok(x.disk.files.has(base.portrait) && x.disk.files.has(base.expressions.joy), 'the ones Base uses are not');
    assert.equal(x.versions.click('something-else', { dataset: {} }), false);
    assert.equal(x.versions.submit('char-save', { dataset: {} }), false);
}));

test('the Workshop\'s buttons change the version being looked at, and shared fields change for every version', async () => withForms(async () => {
    const { lib, mara } = library();
    const x = await workshop(V.addVersion(lib, mara, { campaign: WINE, world: ELD }, 5));
    const base = L.findCharacter(x.lib(), mara);
    await x.characters.savePortrait(base.portrait, 'base');
    await x.characters.savePortrait(base.expressions.joy, 'joy');
    const stored = () => L.findCharacter(x.lib(), mara);
    const wine = () => V.versionOf(stored(), WINE);
    x.at({ level: 'character', characterId: mara, version: WINE });

    // The Identity form: description and the rest go on the version, name and colours on the character
    x.shop.submit('char-save', { dataset: { id: mara }, __fields: { name: 'Mara Vale', kind: 'npc', pronouns: 'she/her', aliases: 'The Fixer, Lady Vale', description: 'A court vampire.', appearance: 'Black lace.', color: '#112233', bubbleFillAuto: 'on', bubbleInkAuto: 'on' } });
    await settle();
    assert.deepEqual([stored().name, stored().pronouns, stored().aliases, stored().color], ['Mara Vale', 'she/her', ['The Fixer', 'Lady Vale'], '#112233']);
    assert.deepEqual([stored().description, stored().appearance], ['A fixer in the rain.', 'Red coat.'], 'Base keeps its own');
    assert.deepEqual([wine().description, wine().appearance], ['A court vampire.', 'Black lace.']);

    // The Personality tab: how they are and what they say are the version's own
    assert.deepEqual([wine().personality, wine().quotes], ['Dry and exact.', ['"You\'re late."']], 'a version starts with Base\'s');
    x.shop.submit('personality-save', { dataset: { id: mara }, __fields: { personality: 'Cold, patient, amused.', quote: ['"Kneel."', '"You bore me."'] } });
    await settle();
    assert.deepEqual([wine().personality, wine().quotes], ['Cold, patient, amused.', ['"Kneel."', '"You bore me."']]);
    assert.deepEqual([stored().personality, stored().quotes], ['Dry and exact.', ['"You\'re late."']], 'Base keeps its own');

    // Voice
    x.shop.submit('voice-save', { dataset: { id: mara }, __fields: { voice: 'stock:Puck', note: 'cold' } });
    await settle();
    assert.deepEqual([wine().voice.id, wine().voice.note, stored().voice.id], ['Puck', 'cold', 'Kore']);

    // Mood pictures: the version's copy changes, and the file Base still shows is kept
    x.shop.change({ files: [{ name: 'joy.png' }], dataset: { action: 'expr-upload', id: mara, label: 'joy' } });
    await settle();
    assert.notEqual(wine().expressions.joy, base.expressions.joy);
    assert.equal(stored().expressions.joy, base.expressions.joy);
    assert.ok(x.disk.files.has(base.expressions.joy), 'replaced on the version, still Base\'s');
    const versionJoy = wine().expressions.joy;
    x.shop.click('expr-remove', { dataset: { id: mara, label: 'joy' } });
    await settle();
    assert.deepEqual([wine().expressions, stored().expressions.joy], [{}, base.expressions.joy]);
    assert.ok(!x.disk.files.has(versionJoy), 'the version\'s own file is deleted');

    // Removing the version's picture while it is still the one Base has keeps the file
    assert.equal(wine().portrait, base.portrait);
    x.shop.click('char-portrait-remove', { dataset: { id: mara } });
    await settle();
    assert.deepEqual([wine().portrait, stored().portrait], ['', base.portrait]);
    assert.ok(x.disk.files.has(base.portrait));

    // A picture still being read when the person moves to Base lands on the version it was started on
    let open;
    x.gate.wait = new Promise(r => { open = r; });
    x.shop.change({ files: [{ name: 'late.png' }], dataset: { action: 'char-portrait', id: mara } });
    x.at({ level: 'character', characterId: mara });
    open();
    x.gate.wait = null;
    await settle();
    assert.match(wine().portrait, /^dwe-portrait-/);
    assert.equal(stored().portrait, base.portrait, 'not on Base');

    // On Base the same buttons change Base; stats are one sheet for every version
    x.shop.submit('char-save', { dataset: { id: mara }, __fields: { name: 'Mara Vale', kind: 'npc', description: 'Base again.', color: '#112233', bubbleFillAuto: 'on', bubbleInkAuto: 'on' } });
    await settle();
    assert.deepEqual([stored().description, wine().description], ['Base again.', 'A court vampire.']);

    // A route naming a campaign they have no version for is Base
    x.at({ level: 'character', characterId: mara, version: CITY });
    x.shop.submit('voice-save', { dataset: { id: mara }, __fields: { voice: '', note: '' } });
    await settle();
    assert.deepEqual([stored().voice, wine().voice.id], [null, 'Puck']);

    // Deleting the character takes every version's files
    const files = L.filesOf(stored());
    assert.ok(files.length >= 3 && files.every(f => x.disk.files.has(f)));
    x.shop.click('char-delete-yes', { dataset: { id: mara } });
    await settle();
    assert.equal(L.findCharacter(x.lib(), mara), null);
    assert.deepEqual(files.filter(f => x.disk.files.has(f)), []);
}));

// ─── The strip ─────────────────────────────────────────────────────────────

test('the strip shows Base and each campaign\'s version, offers the campaigns left, and the tabs keep the version', () => {
    const { lib, mara } = library();
    const view = { ready: true, places: PLACES, unread: 0 };
    const page = (l, route, ui = {}, v = view) => renderScreen({ level: 'character', characterId: mara, ...route }, { library: l, ui, versions: v });
    const count = (html, re) => (html.match(re) || []).length;

    // Base only: one tile, and the way to make a version
    let html = page(lib, {});
    assert.equal(count(html, /class="dwe-vtile dwe-vtile-here"/g), 1);
    assert.match(html, /dwe-vtile-here" aria-current="true">[\s\S]*?<span class="dwe-vtile-name">Base<\/span><span class="dwe-vtile-where">In every campaign<\/span>/);
    assert.match(html, /data-action="version-add-open"/);
    assert.ok(!/dwe-vstrip-note/.test(html), 'nothing to explain while there is only Base');
    assert.ok(html.indexOf('class="dwe-vstrip"') < html.indexOf('dwe-subtabs'), 'the strip comes before the tabs');

    // The form: the campaigns, by world, and what to copy
    html = page(lib, {}, { versionForm: true });
    assert.match(html, /<form class="dwe-vstrip-form" data-action="version-add" data-id="char_[a-z0-9]+">/);
    assert.match(html, /<optgroup label="The Eld"><option value="c_wine000001">Bloodwine<\/option><\/optgroup><optgroup label="Night City"><option value="c_city000001">Escrow<\/option>/);
    assert.match(html, /name="from"><option value="" selected>Base<\/option><\/select>/);
    assert.ok(!/data-action="version-add-open"/.test(html), 'the tile that opens the form gives way to it');

    // With a version, looked at
    let next = V.addVersion(lib, mara, { campaign: WINE, world: ELD }, 5);
    next = V.updateIn(next, mara, WINE, { description: 'A court vampire.', portrait: `dwe-portrait-${mara}-9.png` }, 6);
    html = page(next, { version: WINE });
    assert.match(html, /<p class="dwe-sub">NPC · Bloodwine version<\/p>/);
    assert.match(html, /dwe-vtile-here" aria-current="true"><img class="dwe-vtile-pic" src="\/user\/files\/dwe-portrait-char_[a-z0-9]+-9\.png"[\s\S]*?<span class="dwe-vtile-name">Bloodwine<\/span><span class="dwe-vtile-where">The Eld<\/span>/);
    assert.match(html, /<button type="button" class="dwe-vtile" data-action="go" data-route="[^"]*characterId[^"]*"[^>]*>[\s\S]*?<span class="dwe-vtile-name">Base<\/span><span class="dwe-vtile-where">Everywhere else<\/span>/);
    assert.match(html, /Mara in Bloodwine, a campaign of The Eld\./);
    assert.match(html, /data-action="version-remove-ask" data-version="c_wine000001"/);
    assert.match(html, /<textarea[^>]*name="description"[^>]*>A court vampire\.<\/textarea>/, 'the form shows the version\'s own text');
    assert.match(html, /name="aliases"[^>]*value="The Fixer"/, 'and the shared fields as ever');
    assert.match(html, /class="dwe-portrait" src="\/user\/files\/dwe-portrait-char_[a-z0-9]+-9\.png"/);
    const toVoice = html.match(/data-route="([^"]+)">Voice</)[1].replace(/&quot;/g, '"');
    assert.deepEqual(JSON.parse(toVoice), { level: 'character', characterId: mara, tab: 'voice', version: WINE }, 'a tab keeps the version');
    const toBase = html.match(/class="dwe-vtile" data-action="go" data-route="([^"]+)"/)[1].replace(/&quot;/g, '"');
    assert.deepEqual(JSON.parse(toBase), { level: 'character', characterId: mara });
    assert.match(page(next, { version: WINE, tab: 'voice' }), /class="dwe-vtile" data-action="go" data-route="[^"]*&quot;tab&quot;:&quot;voice&quot;/, 'a tile keeps the tab');

    // Base, once there are versions
    html = page(next, {});
    assert.match(html, /<p class="dwe-sub">NPC<\/p>/);
    assert.match(html, /Base: who Mara is wherever a campaign has no version of its own\./);
    assert.match(html, /<textarea[^>]*name="description"[^>]*>A fixer in the rain\.<\/textarea>/);
    assert.equal(count(page(next, {}, { versionForm: true }), /<option value="c_wine000001"/g), 1, 'only as something to copy: a campaign with a version is not offered again');
    assert.match(page(next, { version: WINE }, { versionForm: true }), /name="from"><option value="">Base<\/option><option value="c_wine000001" selected>Bloodwine<\/option>/, 'a new version copies the one being looked at unless told otherwise');

    // Asked before removing
    html = page(next, { version: WINE }, { confirming: `version:${WINE}` });
    assert.match(html, /Remove the Bloodwine version of Mara\? Bloodwine goes back to Base, and pictures only this version uses are deleted\./);
    assert.match(html, /data-action="version-remove-yes" data-id="char_[a-z0-9]+" data-version="c_wine000001"/);

    // A route for a campaign they have no version for shows Base
    assert.match(page(next, { version: CITY }), /<p class="dwe-sub">NPC<\/p>/);

    // Every campaign has a version: nothing left to offer
    const both = V.addVersion(next, mara, { campaign: CITY, world: NIGHT }, 7);
    assert.ok(!/version-add-open/.test(page(both, {})));

    // A version whose campaign is gone, or in a world that can't be read, says so and can still be removed
    html = page(next, { version: WINE }, {}, { ready: true, places: [PLACES[1]], unread: 0 });
    assert.match(html, /<span class="dwe-vtile-name">A campaign that was deleted<\/span>/);
    assert.match(html, /Mara in a campaign that was deleted\./);
    assert.match(html, /data-action="version-remove-ask"/);
    html = page(next, { version: WINE }, {}, { ready: true, places: [PLACES[1]], unread: 2 });
    assert.match(html, /A campaign that could not be read/);
    assert.match(html, /2 worlds could not be read, so their campaigns are not offered here\./);
    assert.match(page(next, { version: WINE }, {}, { ready: false, places: [], unread: 0 }), /<span class="dwe-vtile-name">A campaign<\/span>/, 'before the worlds are read, no guess');

    // No campaigns anywhere
    html = page(lib, {}, {}, { ready: true, places: [], unread: 0 });
    assert.match(html, /Make a campaign in a world first\./);
    assert.ok(!/version-add-open/.test(html));
    // Nothing known yet (the screen drawn before the worlds were asked for)
    assert.match(renderScreen({ level: 'character', characterId: mara }, { library: lib }), /class="dwe-vstrip"/);
});

// ─── Bringing DES's versions over ──────────────────────────────────────────

const PIC = 'data:image/png;base64,AAAA';
/**
 * DES as it keeps versions: "wine" is the active campaign, so its versions
 * are in the stores and Base waits in the shadow; "city" keeps its own in
 * its bucket; "gone" is a campaign DES no longer has.
 */
const des = () => ({
    lorebook: { activeCampaignId: 'camp_wine', campaigns: { camp_wine: { name: 'Bloodwine' }, camp_city: { name: 'Night City run' }, camp_empty: { name: 'Empty' } } },
    userCharacters: {
        Jack: { color: '#ff0000', pronouns: 'he/him', appearance: 'Lean.', avatar: '/thumb/jack-wine.png', avatarFullRes: '/full/jack-wine.png', injection: { description: 'Jack the thrall.' }, voice: { source: 'stock', id: 'Puck' } },
        Eli: { injection: { description: 'Eli, the same everywhere.' } },
    },
    campaignUserProfiles: { camp_wine: { Jack: { avatar: '/old-copy.png', injection: { description: 'An older copy' } } }, camp_city: { Jack: { avatarFullRes: '/full/jack-city.png', injection: { description: 'Jack the courier.', dialogue: '"Yeah."' } } } },
    campaignUserBaseShadow: { Jack: { avatar: '/thumb/jack.png', avatarFullRes: '/full/jack.png', injection: { description: 'Jack, plain.' }, voice: null } },
    campaignUserSwappedFor: 'camp_wine',
    characterInjection: { Mara: { description: 'Mara of the court.', dialogue: '"Kneel."' }, Rook: { description: 'Rook, the same everywhere.' } },
    characterAppearance: { Mara: 'Black lace.' },
    npcAvatars: { Mara: '/full/mara.png?t=77', Rook: '/full/rook.png' },
    characterRelationships: { Mara: 'Sire' },
    characterWith: { Mara: { Jack: { relationship: 'Master', description: 'As her thrall knows her' } } },
    characterVoices: { Mara: { source: 'stock', id: 'Kore' } },
    campaignBaseShadow: { Mara: { injection: { description: 'Mara the fixer.' }, avatar: '/full/mara.png?t=12', relationship: 'Friend' } },
    campaignProfiles: {
        camp_wine: { Mara: { injection: { description: 'A copy kept a moment ago' } } },
        camp_city: { Mara: { injection: { description: 'Mara of Night City.' }, avatar: '/full/mara-city.png' }, Vex: { appearance: 'Tall, scarred.' }, Blank: {} },
        camp_gone: { Mara: { injection: { description: 'A campaign DES deleted' } } },
    },
    knownCharacters: { Mara: {} },
});

test('DES is read as Base and each campaign\'s version: the active campaign\'s from the stores, the others from where they are kept', () => {
    const found = readDes(des());
    assert.deepEqual(found.campaigns, [{ id: 'camp_wine', name: 'Bloodwine', versions: 2 }, { id: 'camp_city', name: 'Night City run', versions: 3 }], 'the DES campaigns that have versions; one it deleted is not among them');
    const by = Object.fromEntries(found.characters.map(c => [c.name, c]));
    assert.deepEqual(Object.keys(by).sort(), ['Eli', 'Jack', 'Mara', 'Rook', 'Vex']);

    assert.deepEqual([by.Mara.description, by.Mara.picture, by.Mara.relationship], ['Mara the fixer.', '/full/mara.png?t=12', 'Friend'], 'Base is what waits behind the active campaign');
    assert.deepEqual(by.Mara.versions.map(v => [v.campaign, v.description, v.dialogue, v.appearance, v.picture, v.relationship, v.voice && v.voice.id]), [
        ['camp_wine', 'Mara of the court.', '"Kneel."', 'Black lace.', '/full/mara.png?t=77', 'Sire', 'Kore'],
        ['camp_city', 'Mara of Night City.', '', '', '/full/mara-city.png', '', null],
    ]);
    assert.deepEqual(by.Mara.versions[0].with, [{ player: 'Jack', relationship: 'Master', description: 'As her thrall knows her' }]);
    assert.deepEqual(by.Rook.versions, [], 'no campaign has its own Rook');
    assert.deepEqual([by.Vex.appearance, by.Vex.versions.map(v => v.campaign)], ['Tall, scarred.', ['camp_city']], 'someone only a campaign has is that version, and Base starts as it');

    // The player's own characters, where DES keeps versions of them
    assert.deepEqual([by.Jack.description, by.Jack.picture, by.Jack.voice, by.Jack.pronouns, by.Jack.appearance], ['Jack, plain.', '/full/jack.png', null, 'he/him', 'Lean.']);
    assert.deepEqual(by.Jack.versions.map(v => [v.campaign, v.description, v.dialogue, v.picture, v.appearance, v.voice && v.voice.id]), [
        ['camp_wine', 'Jack the thrall.', '', '/full/jack-wine.png', 'Lean.', 'Puck'],
        ['camp_city', 'Jack the courier.', '"Yeah."', '/full/jack-city.png', 'Lean.', null],
    ]);
    assert.deepEqual(by.Eli.versions, []);

    // A DES from before the player's characters had versions, and one with no campaigns at all
    const older = des();
    delete older.campaignUserProfiles; delete older.campaignUserBaseShadow; delete older.campaignUserSwappedFor;
    const jack = readDes(older).characters.find(c => c.name === 'Jack');
    assert.deepEqual([jack.description, jack.versions], ['Jack the thrall.', []]);
    const plain = readDes({ userCharacters: { Jack: { injection: { description: 'x' } } }, characterInjection: { Mara: { description: 'y' } } });
    assert.deepEqual([plain.campaigns, plain.characters.map(c => c.versions.length)], [[], [0, 0]]);
    // No list of campaigns in DES: every bucket counts, named by its id
    assert.deepEqual(readDes({ characterInjection: { Mara: { description: 'y' } }, npcAvatars: {}, campaignProfiles: { camp_x: { Mara: { appearance: 'z' } } } }).campaigns, [{ id: 'camp_x', name: 'camp_x', versions: 1 }]);
});

test('each DES campaign goes to the campaign of the same name, or where the person says, and its versions come over once', () => {
    const found = readDes(des());
    const empty = L.emptyLibrary();
    assert.deepEqual(suggestLinks(empty, found, PLACES), { camp_wine: WINE, camp_city: '' }, 'a campaign here with the same name; no guess for the other');
    assert.deepEqual(suggestLinks(empty, found, [...PLACES, { ...PLACES[0], campaign: 'c_wine000002' }]), { camp_wine: '', camp_city: '' }, 'two with the name: no guess');
    assert.deepEqual(suggestLinks(empty, found, []), { camp_wine: '', camp_city: '' });

    // What a run would do, before and after the person picks
    let plan = planImport(empty, found, { links: suggestLinks(empty, found, PLACES), places: PLACES });
    assert.deepEqual(plan.campaigns, [{ id: 'camp_wine', name: 'Bloodwine', versions: 2, waiting: 2, to: WINE }, { id: 'camp_city', name: 'Night City run', versions: 3, waiting: 3, to: '' }]);
    assert.deepEqual(plan.versions.map(v => [v.key, v.from, v.campaign, v.world]), [['user:jack', 'camp_wine', WINE, ELD], ['npc:mara', 'camp_wine', WINE, ELD]]);
    assert.equal(planImport(empty, found).versions.length, 0, 'nowhere said, nothing brought');
    assert.equal(planImport(empty, found, { links: { camp_wine: 'c_gone000000' }, places: PLACES }).campaigns[0].to, '', 'a campaign that is not there is nowhere');

    // The first run: characters with the versions that have somewhere to go
    const first = importInto(empty, found, { now: 5, random: rnd, links: { camp_wine: WINE, camp_city: '' }, places: PLACES });
    assert.equal(first.added.length, 5);
    const mara = first.library.characters.find(c => c.name === 'Mara');
    assert.equal(mara.description, 'Mara the fixer.');
    assert.deepEqual(mara.versions.map(v => [v.campaign, v.world, v.description, v.quotes, v.personality, v.appearance, v.voice.id, v.portrait]), [[WINE, ELD, 'Mara of the court.', ['"Kneel."'], '', 'Black lace.', 'Kore', '']], 'DES\'s example lines are the version\'s quotes');
    assert.deepEqual(mara.versions[0].imported, { from: 'des', campaign: 'camp_wine', name: 'Bloodwine', relationship: 'Sire', with: [{ player: 'Jack', relationship: 'Master', description: 'As her thrall knows her' }], pending: true, at: 5 });
    assert.deepEqual(first.library.characters.find(c => c.name === 'Jack').versions.map(v => v.description), ['Jack the thrall.']);
    assert.deepEqual(first.library.characters.find(c => c.name === 'Vex').versions, [], 'its campaign was left behind');
    assert.deepEqual(L.normalizeLibrary(JSON.parse(JSON.stringify(first.library))), first.library);

    // Again, with the other campaign now picked, and Mara edited here meanwhile
    let lib = V.updateIn(first.library, mara.id, WINE, { description: 'Rewritten here.' }, 6);
    lib = L.updateCharacter(lib, mara.id, { description: 'Base rewritten here.' }, 6);
    assert.deepEqual(suggestLinks(lib, found, PLACES), { camp_wine: WINE, camp_city: '' });
    plan = planImport(lib, found, { links: { camp_wine: WINE, camp_city: CITY }, places: PLACES });
    assert.deepEqual([plan.fresh.length, plan.campaigns.map(c => c.waiting)], [0, [0, 3]], 'what was brought is not waiting any more');
    const second = importInto(lib, found, { now: 7, random: rnd, links: { camp_wine: WINE, camp_city: CITY }, places: PLACES });
    assert.equal(second.added.length, 0);
    const mara2 = second.library.characters.find(c => c.id === mara.id);
    assert.deepEqual([mara2.description, mara2.updatedAt], ['Base rewritten here.', 6], 'nothing edited here is overwritten');
    assert.deepEqual(mara2.versions.map(v => [v.campaign, v.description]), [[WINE, 'Rewritten here.'], [CITY, 'Mara of Night City.']]);
    assert.deepEqual(second.library.characters.find(c => c.name === 'Vex').versions.map(v => v.campaign), [CITY]);
    assert.deepEqual(suggestLinks(second.library, found, [PLACES[1]]), { camp_wine: '', camp_city: CITY }, 'where a campaign\'s versions went before is where they go');
    const third = importInto(second.library, found, { now: 8, random: rnd, links: { camp_wine: WINE, camp_city: CITY }, places: PLACES });
    assert.equal(third.library.characters.find(c => c.id === mara.id).versions.length, 2, 'a third run adds nothing');
    assert.equal(third.plan.versions.length, 0);

    // A version made by hand for that campaign is kept; DES's is not laid over it
    const plain = importInto(empty, found, { now: 5, random: rnd }).library;
    const byHand = V.addVersion(plain, plain.characters.find(c => c.name === 'Mara').id, { campaign: WINE, world: ELD }, 6);
    const hand = byHand.characters.find(c => c.name === 'Mara');
    const kept = importInto(byHand, found, { now: 7, random: rnd, links: { camp_wine: WINE }, places: PLACES }).library.characters.find(c => c.id === hand.id);
    assert.deepEqual(kept.versions.map(v => [v.campaign, v.description, v.imported]), [[WINE, 'Mara the fixer.', null]]);
    // Two DES campaigns sent to one campaign here: the first one's version is the one
    const one = importInto(empty, found, { now: 5, random: rnd, links: { camp_wine: WINE, camp_city: WINE }, places: PLACES }).library.characters.find(c => c.name === 'Mara');
    assert.deepEqual(one.versions.map(v => v.description), ['Mara of the court.']);
});

test('the import copies each version\'s picture, shares the file when it is Base\'s own, and carries on where it stopped', async () => {
    const disk = makeMemoryDisk();
    const characters = makeLibraryStore(disk);
    const found = readDes(des());
    let t = 100;
    const loaded = [];
    const deps = {
        found, characters, now: () => ++t, random: rnd, log: quiet, places: PLACES,
        loadPicture: async (address) => { loaded.push(address); if (address.includes('jack-city')) throw new Error('404'); return { type: 'image/webp', base64: `pic:${address}` }; },
        listSprites: async (name) => (name === 'Mara' ? [{ label: 'joy', address: '/s/mara/joy.png' }] : []),
    };

    // First with only Bloodwine picked
    const r = await runDesImport({ ...deps, links: { camp_wine: WINE, camp_city: '' } });
    assert.deepEqual([r.added, r.versions, r.missed], [5, 2, []]);
    const mara = r.library.characters.find(c => c.name === 'Mara');
    const wine = V.versionOf(mara, WINE);
    assert.match(mara.portrait, /^dwe-portrait-char_/);
    assert.equal(wine.portrait, mara.portrait, 'the same picture in DES is one file here');
    assert.equal(loaded.filter(a => a.startsWith('/full/mara.png')).length, 1, 'and it was fetched once');
    assert.deepEqual(wine.expressions, mara.expressions, 'a version starts with the character\'s mood pictures');
    assert.deepEqual(Object.keys(mara.expressions), ['joy']);
    assert.equal(wine.imported.pending, false);
    const jack = r.library.characters.find(c => c.name === 'Jack');
    assert.notEqual(V.versionOf(jack, WINE).portrait, jack.portrait, 'a version with a picture of its own gets its own file');
    assert.equal(disk.files.get(V.versionOf(jack, WINE).portrait), 'base64:pic:/full/jack-wine.png');
    assert.ok(r.library.characters.every(c => !c.imported.pending && c.versions.every(v => !v.imported.pending)));

    // Then the other campaign: only its versions are worked on, and a picture that can't be had is said
    loaded.length = 0;
    const progress = [];
    const again = await runDesImport({ ...deps, links: { camp_wine: WINE, camp_city: CITY }, onProgress: p => progress.push(`${p.done}/${p.total}`) });
    assert.deepEqual([again.added, again.versions, again.missed], [0, 3, ['Jack']]);
    assert.deepEqual(progress, ['0/3', '1/3', '2/3', '3/3'], 'the three characters who gained a version');
    assert.deepEqual(loaded.sort(), ['/full/jack-city.png', '/full/mara-city.png']);
    const mara2 = again.library.characters.find(c => c.id === mara.id);
    assert.equal(disk.files.get(V.versionOf(mara2, CITY).portrait), 'base64:pic:/full/mara-city.png');
    assert.deepEqual(V.versionOf(mara2, CITY).expressions, mara2.expressions);
    assert.equal(V.versionOf(mara2, WINE).portrait, wine.portrait, 'the earlier version is as it was');
    const jack2 = again.library.characters.find(c => c.id === jack.id);
    assert.deepEqual([V.versionOf(jack2, CITY).portrait, V.versionOf(jack2, CITY).imported.pending, V.versionOf(jack2, CITY).description], ['', false, 'Jack the courier.']);
    assert.equal(planImport(again.library, found, { links: { camp_wine: WINE, camp_city: CITY }, places: PLACES }).pending.length, 0);

    // Cut short before a version's picture was copied: the next run finishes it
    const lib = await characters.load();
    await characters.save({ ...lib, characters: lib.characters.map(c => (c.id === mara.id ? { ...c, versions: c.versions.map(v => (v.campaign === CITY ? { ...v, portrait: '', expressions: {}, imported: { ...v.imported, pending: true } } : v)) } : c)) });
    assert.equal(planImport(await characters.load(), found, { places: PLACES }).pending.length, 1);
    const finished = await runDesImport({ ...deps, links: {} });
    assert.deepEqual([finished.added, finished.versions, finished.pictures], [0, 0, 1]);
    assert.match(V.versionOf(finished.library.characters.find(c => c.id === mara.id), CITY).portrait, /^dwe-portrait-/);
});

test('the import screen asks which campaign each DES campaign is, and the Workshop runs it with the answers', async () => withForms(async () => {
    const found = readDes(des());
    const imp = (state, lib = L.emptyLibrary()) => renderScreen({ level: 'import' }, { library: lib, importState: state });
    const plan = (lib, links, places = PLACES) => { const p = planImport(lib, found, { links, places }); return { total: p.total, fresh: p.fresh.length, pending: p.pending.length, colours: p.colours.length, already: p.already, players: p.players, npcs: p.npcs, versions: p.versions.length, campaigns: p.campaigns }; };

    let html = imp({ status: 'ready', plan: plan(L.emptyLibrary(), { camp_wine: WINE }), places: PLACES });
    assert.match(html, /<form data-action="import-run">/);
    assert.match(html, /Bloodwine: 2 versions to bring<\/span>\s*<select class="dwe-input" name="link:camp_wine"><option value="">Leave these behind for now<\/option><optgroup label="The Eld"><option value="c_wine000001" selected>Bloodwine<\/option>/);
    assert.match(html, /Night City run: 3 versions to bring<\/span>\s*<select class="dwe-input" name="link:camp_city"><option value="">Leave these behind for now<\/option><optgroup label="The Eld"><option value="c_wine000001">Bloodwine</);
    assert.match(html, /<button type="submit" class="dwe-btn dwe-btn-main">Bring over 5 characters<\/button>/);
    assert.match(imp({ status: 'ready', plan: plan(L.emptyLibrary(), {}, []), places: [] }), /There are no campaigns in Dooms World Engine yet\./);

    // Everyone is here; only versions are left
    const lib = importInto(L.emptyLibrary(), found, { now: 5, random: rnd, links: { camp_wine: WINE }, places: PLACES }).library;
    const settled = { ...lib, characters: lib.characters.map(c => ({ ...c, imported: { ...c.imported, pending: false }, versions: c.versions.map(v => ({ ...v, imported: { ...v.imported, pending: false } })) })) };
    html = imp({ status: 'ready', plan: plan(settled, { camp_wine: WINE }), places: PLACES }, settled);
    assert.match(html, /Bloodwine: all 2 versions already here<\/span>\s*<select class="dwe-input" name="link:camp_wine" disabled>/);
    assert.match(html, />Bring over the campaign versions<\/button>/);
    assert.match(imp({ status: 'ready', plan: plan(settled, { camp_wine: WINE }, []), places: [] }, settled), /Everything from DES is already here/, 'with no campaign to send them to there is nothing to run');
    assert.match(imp({ status: 'done', plan: {}, result: { added: 5, versions: 2, colours: 0, pictures: 3, expressions: 1, missed: [] } }), /Brought over 5 characters and 2 campaign versions, with 3 portraits and 1 mood picture\./);
    assert.match(imp({ status: 'ready', plan: { total: 4, fresh: 3, pending: 1, colours: 0, already: 1, players: 1, npcs: 2 } }), /Bring over 3 characters/, 'a DES with no versions shows no campaign block');
    assert.ok(!/Campaign versions/.test(imp({ status: 'ready', plan: { total: 4, fresh: 3, pending: 1, colours: 0, already: 1, players: 1, npcs: 2 } })));

    // The Workshop: looks, then runs with what the form says
    const x = await workshop(L.emptyLibrary());
    const disk = makeMemoryDisk();
    const characters = makeLibraryStore(disk);
    let held = await characters.load();
    let route = { level: 'import' };
    const host = { library: () => held, setLibrary(n) { held = n; }, setUi() {}, draw() {}, async change(fn) { await fn(); return true; }, go(r) { route = r; }, route: () => route };
    const source = { read: () => found, loadPicture: async (a) => ({ type: 'image/png', base64: `pic:${a}` }), listSprites: async () => [] };
    const shop = makeWorkshop(host, { characters, readPicture: async () => ({}), des: source, campaigns: { known: () => x.versions.view().places, read: () => x.versions.places() }, now: () => 9, log: quiet });
    shop.entered(route);
    assert.deepEqual(shop.importState().plan.campaigns.map(c => c.to), ['', ''], 'before the worlds are read, nowhere is guessed');
    await x.versions.entered(route);
    shop.entered(route);
    assert.deepEqual([shop.importState().status, shop.importState().places, shop.importState().plan.campaigns.map(c => c.to), shop.importState().plan.versions], ['ready', [PLACES[1], PLACES[0]], [WINE, ''], 2]);
    assert.equal(shop.submit('import-run', { dataset: {}, __fields: { 'link:camp_wine': '', 'link:camp_city': CITY } }), true);
    for (let i = 0; i < 50 && shop.importState().status !== 'done'; i++) await settle();
    assert.deepEqual([shop.importState().status, shop.importState().result.added, shop.importState().result.versions], ['done', 5, 3]);
    assert.deepEqual(held.characters.find(c => c.name === 'Mara').versions.map(v => v.campaign), [CITY], 'the form\'s answer wins over the guess');
}));
