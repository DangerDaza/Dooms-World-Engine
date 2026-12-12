/**
 * The Workshop's front screen as markup: every character a tile (their
 * picture, their name under it), the find box, the choice of who is shown,
 * and what the controller keeps between screens. No browser needed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/library.js';
import { renderScreen } from '../src/screens.js';
import { findWords, findTextOf, isFound, isShown, countLabel, rosterView, SHOWS, NOWHERE, isWhere, isPlaced, whereChoice } from '../src/characterListScreens.js';
import { addVersion, updateIn, placesIn } from '../src/versions.js';
import { makeWorkshop } from '../src/workshop.js';

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** A library from [name, kind, extra fields]. */
function libraryOf(people) {
    let lib = L.emptyLibrary();
    for (const [name, kind = 'npc', extra = {}] of people) {
        const r = L.addCharacter(lib, { name, kind }, 1, rnd);
        const fields = typeof extra === 'function' ? extra(r.character.id) : extra;
        lib = Object.keys(fields).length ? L.updateCharacter(r.library, r.character.id, fields, 2) : r.library;
    }
    return lib;
}
const list = (library, roster = null, ui = {}) => renderScreen({ level: 'characters' }, { library, ui, roster });
const tiles = (html) => [...html.matchAll(/<li class="dwe-tile"[^>]*>[\s\S]*?<\/li>/g)].map(m => m[0]);
const group = (html, kind) => (html.match(new RegExp(`<section class="dwe-roster-group" data-roster-group="${kind}"[\\s\\S]*?</section>`)) || [''])[0];
const names = (html) => tiles(html).filter(t => !/^<li class="dwe-tile"[^>]* hidden>/.test(t)).map(t => t.match(/class="dwe-tile-name[^"]*">([^<]*)</)[1]);

test('the list: a tile for each character, their picture with their name under it', () => {
    const lib = libraryOf([
        ['Mara', 'npc', (id) => ({ portrait: `dwe-portrait-${id}-5.webp`, color: '#e0707c', aliases: ['The Fixer'] })],
        ['Jack', 'player', { color: '#7fb4ff' }],
        ['', 'npc'],
        ['<b>Tag</b> & "Co"', 'npc'],
    ]);
    const html = list(lib);
    assert.equal(tiles(html).length, 4);
    assert.deepEqual(names(group(html, 'player')), ['Jack'], 'player characters come first, in a group of their own');
    assert.deepEqual(names(group(html, 'npc')), ['Unnamed', '&lt;b&gt;Tag&lt;/b&gt; &amp; &quot;Co&quot;', 'Mara'], 'then NPCs by name; a name is escaped');

    const mara = tiles(html).find(t => t.includes('>Mara<'));
    const id = lib.characters.find(c => c.name === 'Mara').id;
    assert.match(mara, new RegExp(`<img class="dwe-tile-img" src="/user/files/dwe-portrait-${id}-5\\.webp" alt="" loading="lazy" decoding="async"`), 'the picture is fetched only when the tile comes near the screen');
    assert.match(mara, /class="dwe-item-open dwe-tile-open" data-action="go"/, 'the whole tile opens the character, by the class every list\'s "open" button has');
    assert.ok(mara.includes(L.findCharacter(lib, id) && `&quot;characterId&quot;:&quot;${id}&quot;`));
    assert.match(mara, /style="--dwe-char:#e0707c"/, 'edged in their own colour');
    assert.ok(mara.indexOf('dwe-tile-pic') < mara.indexOf('dwe-tile-name'), 'the name is under the picture');
    assert.match(mara, /data-find="mara the fixer"/, 'found by their name and the other names they go by');

    const jack = tiles(html).find(t => t.includes('>Jack<'));
    assert.match(jack, /<span class="dwe-tile-pic dwe-tile-blank" aria-hidden="true">J<\/span>/, 'no picture: their first letter');
    assert.equal(jack.includes('<img'), false);
    assert.match(tiles(html).find(t => t.includes('>Unnamed<')), /dwe-tile-blank" aria-hidden="true">U<\/span>[\s\S]*dwe-tile-unnamed/);
    assert.equal(html.includes('<b>Tag'), false);

    assert.match(group(html, 'player'), /Player characters <span class="dwe-roster-count">1<\/span>/);
    assert.match(group(html, 'npc'), /NPCs <span class="dwe-roster-count">3<\/span>/);
    assert.match(html, /<div class="dwe-roster-none" data-choosing="false" hidden>/);
});

test('the list: an empty library says so, and the bar leads to a new character, the stat list and the copy from DES', () => {
    const html = list(L.emptyLibrary());
    assert.match(group(html, 'player'), /None yet\. Player characters are the ones you play; a chapter needs at least one\./);
    assert.match(group(html, 'npc'), /<p class="dwe-empty">None yet\.<\/p>/);
    assert.equal(tiles(html).length, 0);
    assert.match(html, /data-action="add-open" data-kind="player">\+ New player character</);
    assert.match(html, /data-action="add-open" data-kind="npc">\+ New NPC</);
    assert.match(html, /class="dwe-btn dwe-roster-quiet"[^>]*>Stat list</);
    assert.match(html, /class="dwe-btn dwe-roster-quiet" data-action="go" data-route="\{&quot;level&quot;:&quot;des-copy&quot;\}"[^>]*>Copy from DES</);
    assert.match(html, /data-roster-input="find" maxlength="80" value="" placeholder="Find a character"/);
    assert.equal(/data-roster-input="find"[^>]*autofocus/.test(html), false, 'opening the list never calls up a phone\'s keyboard');

    // naming a new character: the form stands in the bar's place, so its box is the first on the screen
    const adding = list(libraryOf([['Mara']]), null, { adding: 'npc' });
    assert.match(adding, /<form class="dwe-add-form dwe-roster-bar" data-action="add-save"><input type="hidden" name="kind" value="npc">/);
    assert.match(adding, /placeholder="Name of the new NPC"[^>]*autofocus required>/);
    assert.equal(adding.includes('data-roster-input'), false);
    assert.equal(tiles(adding).length, 1, 'the tiles stay under it');
    assert.match(list(L.emptyLibrary(), null, { adding: 'player' }), /name="kind" value="player">[\s\S]*Name of the new player character/);
});

test('the find box: every word typed must be in the name or an alias, whatever the case or accents', () => {
    assert.deepEqual(findWords('  Zoë   ASH '), ['zoe', 'ash']);
    assert.deepEqual(findWords(''), []);
    const zoe = { name: 'Zoë Ashdown', aliases: ['The Wren'] };
    assert.equal(findTextOf(zoe), 'zoe ashdown the wren');
    assert.equal(isFound(findTextOf(zoe), findWords('zoe')), true);
    assert.equal(isFound(findTextOf(zoe), findWords('wren zo')), true, 'the words in any order, and part of a word will do');
    assert.equal(isFound(findTextOf(zoe), findWords('zoe mara')), false);
    assert.equal(isFound(findTextOf(zoe), []), true, 'nothing typed finds everyone');
    assert.equal(countLabel(3, 25, true), '3 of 25');
    assert.equal(countLabel(25, 25, false), '25');

    const lib = libraryOf([['Zoë Ashdown', 'npc', { aliases: ['The Wren'] }], ['Mara'], ['Rook'], ['Jack', 'player']]);
    const html = list(lib, { find: 'wren' });
    assert.equal(tiles(html).length, 4, 'every tile stays on the page, so clearing the box needs no redraw');
    assert.deepEqual(names(html), ['Zoë Ashdown']);
    assert.match(html, /data-roster-input="find" maxlength="80" value="wren"/, 'the box keeps what was typed');
    assert.match(group(html, 'npc'), /<span class="dwe-roster-count">1 of 3<\/span>/);
    assert.match(group(html, 'player'), /^<section class="dwe-roster-group" data-roster-group="player" hidden>/, 'a group the words leave empty is put away');
    assert.match(html, /<div class="dwe-roster-none" data-choosing="false" hidden>/);

    const none = list(lib, { find: 'nobody at all' });
    assert.deepEqual(names(none), []);
    assert.match(none, /<div class="dwe-roster-none" data-choosing="false">\s*<p class="dwe-empty">No character matches what is typed and chosen above\.<\/p>\s*<button type="button" class="dwe-btn" data-action="roster-clear">Show everyone<\/button>/);
    assert.equal(list(L.emptyLibrary(), { find: 'x' }).includes('data-roster-group="npc" hidden'), true, '"None yet." is not said while something is looked for');
    assert.match(list(lib, { find: '<script>"' }), /value="&lt;script&gt;&quot;"/);
});

test('the "show" choice: everyone, those with a picture, those without', () => {
    assert.deepEqual(SHOWS, ['all', 'with', 'without']);
    assert.equal(isShown({ portrait: 'x.png' }, 'with'), true);
    assert.equal(isShown({ portrait: '' }, 'with'), false);
    assert.equal(isShown({ portrait: '' }, 'without'), true);
    assert.equal(isShown({ portrait: '' }, 'all'), true);
    assert.deepEqual(rosterView(null), { find: '', where: '', show: 'all' });
    assert.deepEqual(rosterView({ find: 7, where: 9, show: 'sideways' }), { find: '', where: '', show: 'all' });

    const pic = (id) => ({ portrait: `dwe-portrait-${id}-1.png` });
    const lib = libraryOf([['Mara', 'npc', pic], ['Rook'], ['Sable', 'npc', pic], ['Jack', 'player']]);
    const withPic = list(lib, { show: 'with' });
    assert.deepEqual(names(withPic), ['Mara', 'Sable']);
    assert.equal(tiles(withPic).length, 2, 'the ones left out get no tile at all');
    assert.match(withPic, /<option value="with" selected>With a picture<\/option>/);
    assert.match(group(withPic, 'npc'), /<span class="dwe-roster-count">2<\/span>/);
    assert.match(group(withPic, 'player'), /^<section class="dwe-roster-group" data-roster-group="player" hidden>/);
    assert.equal(withPic.includes('None yet.'), false);

    const without = list(lib, { show: 'without', find: 'ro' });
    assert.deepEqual(names(without), ['Rook'], 'the find box narrows what the choice leaves');
    assert.match(group(without, 'npc'), /<span class="dwe-roster-count">1 of 1<\/span>/);

    const nobody = list(libraryOf([['Mara', 'npc', pic]]), { show: 'without' });
    assert.match(nobody, /<div class="dwe-roster-none" data-choosing="true">/, 'a choice that leaves nobody says so, and offers everyone back');
});

test('the list stays light with as many characters as a real library holds', () => {
    let lib = L.emptyLibrary();
    const characters = Array.from({ length: 428 }, (_, i) => L.normalizeCharacter({ id: `char_crowd${String(i).padStart(5, '0')}`, kind: i % 17 === 3 ? 'player' : 'npc', name: `Person ${i}`, portrait: i % 9 === 4 ? '' : `dwe-portrait-char_crowd${String(i).padStart(5, '0')}-1.webp` }));
    lib = { ...lib, characters };
    const html = list(lib);
    assert.equal(tiles(html).length, 428);
    assert.equal((html.match(/<img /g) || []).length, 380);
    assert.equal((html.match(/<img class="dwe-tile-img"[^>]* loading="lazy"/g) || []).length, 380, 'no picture is fetched before its tile is near the screen');
    assert.ok(html.length < 428 * 700, `about ${Math.round(html.length / 428)} characters of markup a tile`);
});

/** A workshop with a stand-in host: a scrolling element, a route, and counts of what was asked of it. */
function workshopOver(library) {
    const el = { scrollTop: 0, narrowed: [], querySelectorAll: () => [], querySelector: () => null };
    const asked = { draws: 0 };
    const w = makeWorkshop({
        root: () => el, library: () => library, setLibrary() {}, setUi() {}, draw() { asked.draws++; }, change: async (fn) => { await fn(); return true; }, go() {}, route: () => ({ level: 'characters' }),
    }, { characters: { save: async (l) => l, load: async () => library, removeFile: async () => {} }, readPicture: async () => ({}) });
    return { w, el, asked };
}

test('the list keeps what was typed, what was chosen and its place while a character is looked at; anywhere else starts it afresh', () => {
    const { w, el, asked } = workshopOver(libraryOf([['Mara'], ['Jack', 'player']]));
    const LIST = { level: 'characters' };
    const MARA = { level: 'character', characterId: 'char_x' };
    assert.deepEqual(w.roster(), { find: '', where: '', show: 'all', scroll: 0 });

    assert.equal(w.input({ dataset: { rosterInput: 'find' }, value: 'mar' }), true);
    assert.equal(asked.draws, 0, 'typing in the find box redraws nothing');
    assert.equal(w.input({ dataset: { rosterInput: 'show' }, value: 'with' }), true);
    assert.equal(asked.draws, 1, 'a choice draws the list again');
    assert.equal(w.input({ dataset: { rosterInput: 'show' }, value: 'bogus' }), true);
    assert.equal(w.roster().show, 'all');
    w.input({ dataset: { rosterInput: 'show' }, value: 'with' });
    assert.equal(w.input({ dataset: { loreInput: 'find' }, value: 'x' }), false, 'another screen\'s box is not its business');
    assert.equal(w.input(null), false);

    el.scrollTop = 1830;
    w.leaving(LIST, MARA);
    assert.deepEqual(w.roster(), { find: 'mar', where: '', show: 'with', scroll: 1830 });
    el.scrollTop = 0;    // the app puts every new screen at its top
    w.leaving(MARA, { ...MARA, tab: 'stats' });
    w.leaving({ ...MARA, tab: 'stats' }, { level: 'stats', back: 'char_x' });
    w.arrived({ level: 'stats', back: 'char_x' });
    assert.equal(el.scrollTop, 0, 'only the list is put back');
    w.leaving({ level: 'stats' }, LIST);
    w.arrived(LIST);
    assert.equal(el.scrollTop, 1830, 'back on the list, it is where it was left');
    assert.deepEqual(w.roster(), { find: 'mar', where: '', show: 'with', scroll: 0 });
    el.scrollTop = 0;
    w.arrived(LIST);
    assert.equal(el.scrollTop, 0, 'and only once');

    w.leaving(LIST, { level: 'worlds' });
    assert.deepEqual(w.roster(), { find: '', where: '', show: 'all', scroll: 0 }, 'leaving the Characters screens forgets it all');
    w.input({ dataset: { rosterInput: 'find' }, value: 'jack' });
    el.scrollTop = 400;
    w.leaving(LIST, LIST);
    assert.deepEqual(w.roster(), { find: '', where: '', show: 'all', scroll: 0 }, 'so does asking for the list again from the list');
    w.input({ dataset: { rosterInput: 'find' }, value: 'jack' });
    w.leaving({ level: 'settings' }, LIST);
    assert.equal(w.roster().find, '', 'and coming in from anywhere else');

    w.input({ dataset: { rosterInput: 'find' }, value: 'zzz' });
    w.input({ dataset: { rosterInput: 'show' }, value: 'without' });
    const before = asked.draws;
    assert.equal(w.click('roster-clear', { dataset: {} }), true);
    assert.deepEqual(w.roster(), { find: '', where: '', show: 'all', scroll: 0 });
    assert.equal(asked.draws, before + 1, '"Show everyone" clears both and draws the list');
});

// ─── Where: a world, one of its campaigns, or no campaign yet ───────────────

const WORLDS = [
    { id: 'w_eld0000001', name: 'The Eld', campaigns: [{ id: 'c_wine000001', name: 'Bloodwine' }, { id: 'c_descent001', name: 'First Descent' }] },
    { id: 'w_city000001', name: 'Night City', campaigns: [{ id: 'c_escrow0001', name: 'Escrow' }] },
];
const PLACES = placesIn(WORLDS);
const [ELD, CITY] = WORLDS.map(w => w.id);
const [WINE, DESCENT, ESCROW] = ['c_wine000001', 'c_descent001', 'c_escrow0001'];
const idOf = (library, name) => library.characters.find(c => c.name === name).id;

/** Mara in Bloodwine (with her own picture there) and Escrow, Rook in Bloodwine, Jack (played) in Escrow, Tess and Ulric nowhere. */
function placedLibrary() {
    let lib = libraryOf([
        ['Mara', 'npc', (id) => ({ portrait: `dwe-portrait-${id}-1.webp` })],
        ['Rook', 'npc'],
        ['Tess', 'npc', (id) => ({ portrait: `dwe-portrait-${id}-1.webp` })],
        ['Jack', 'player'],
        ['Ulric', 'player'],
    ]);
    const mara = idOf(lib, 'Mara');
    lib = addVersion(lib, mara, { campaign: WINE, world: ELD }, 3);
    lib = updateIn(lib, mara, WINE, { portrait: `dwe-portrait-${mara}-2.webp` }, 4);
    lib = addVersion(lib, mara, { campaign: ESCROW, world: CITY }, 5);
    lib = addVersion(lib, idOf(lib, 'Rook'), { campaign: WINE, world: ELD }, 6);
    lib = addVersion(lib, idOf(lib, 'Jack'), { campaign: ESCROW, world: CITY }, 7);
    return lib;
}
const listIn = (library, roster = null, places = PLACES) => renderScreen({ level: 'characters' }, { library, ui: {}, roster, versions: { ready: true, places, unread: 0 } });
const options = (html) => [...html.matchAll(/<option value="([^"]*)"( selected)?>([^<]*)<\/option>/g)].filter(m => !SHOWS.includes(m[1])).map(m => [m[1], m[3], !!m[2]]);

test('where: a character is in a campaign when they have a version for it, in a world through any of its campaigns, and nowhere with none', () => {
    const lib = placedLibrary();
    const who = (where) => lib.characters.filter(c => isPlaced(c, where, PLACES)).map(c => c.name).sort();
    assert.deepEqual(who(''), ['Jack', 'Mara', 'Rook', 'Tess', 'Ulric']);
    assert.deepEqual(who(`c:${WINE}`), ['Mara', 'Rook']);
    assert.deepEqual(who(`c:${ESCROW}`), ['Jack', 'Mara']);
    assert.deepEqual(who(`c:${DESCENT}`), []);
    assert.deepEqual(who(`w:${ELD}`), ['Mara', 'Rook']);
    assert.deepEqual(who(`w:${CITY}`), ['Jack', 'Mara']);
    assert.deepEqual(who(NOWHERE), ['Tess', 'Ulric']);
    // A version that names no world still counts for its campaign's world, through the list of places
    const loose = { versions: [{ campaign: DESCENT, world: '' }] };
    assert.equal(isPlaced(loose, `w:${ELD}`, PLACES), true);
    assert.equal(isPlaced(loose, `w:${ELD}`, []), false);
    assert.equal(isPlaced({}, NOWHERE), true, 'a record from before versions is nowhere yet');

    for (const good of ['', NOWHERE, `w:${ELD}`, `c:${WINE}`]) assert.equal(isWhere(good), true, good);
    for (const bad of ['all', 'w:', 'x:abc', 'c:a b', 'c:<b>', 7, null]) assert.equal(isWhere(bad), false, String(bad));
});

test('where: the choice lists every world with its campaigns and how many are there; nothing until there is a campaign', () => {
    const lib = placedLibrary();
    assert.equal(whereChoice([], lib, ''), '', 'no campaign anywhere: nothing to choose');
    assert.equal(whereChoice(null, lib, ''), '');
    const html = listIn(lib);
    assert.match(html, /<span class="dwe-roster-part" data-roster-part="where"><select class="dwe-input dwe-roster-pick dwe-roster-where" data-roster-input="where"/);
    assert.deepEqual(options(html), [
        ['', 'Everywhere', true],
        [`w:${CITY}`, 'All of Night City (2)', false], [`c:${ESCROW}`, 'Escrow (2)', false],
        [`w:${ELD}`, 'All of The Eld (2)', false], [`c:${WINE}`, 'Bloodwine (2)', false], [`c:${DESCENT}`, 'First Descent (0)', false],
        [NOWHERE, 'No campaign yet (2)', false],
    ], 'worlds by name, each world\'s campaigns under it');
    assert.deepEqual([...html.matchAll(/<optgroup label="([^"]*)">/g)].map(m => m[1]), ['Night City', 'The Eld']);
    assert.equal(tiles(html).length, 5, 'everywhere: everyone');

    // Before the campaigns are read the part is there, empty, to be filled by itself
    const early = renderScreen({ level: 'characters' }, { library: lib, ui: {}, versions: { ready: false, places: [], unread: 0 } });
    assert.match(early, /<span class="dwe-roster-part" data-roster-part="where"><\/span>/);
    assert.equal(tiles(early).length, 5);
    assert.match(list(lib), /data-roster-part="where"><\/span>/, 'and with nothing known about campaigns at all');

    // A world's name is text, never markup
    const odd = placesIn([{ id: 'w_odd0000001', name: '<i>Odd</i> & "Co"', campaigns: [{ id: 'c_odd0000001', name: '<b>x</b>' }] }]);
    const oddHtml = whereChoice(odd, lib, '');
    assert.ok(!oddHtml.includes('<i>') && !oddHtml.includes('<b>'));
    assert.match(oddHtml, /label="&lt;i&gt;Odd&lt;\/i&gt; &amp; &quot;Co&quot;"/);
});

test('where: a campaign shows who is in it as that campaign has them, and opens them on that version', () => {
    const lib = placedLibrary();
    const mara = idOf(lib, 'Mara');

    const wine = listIn(lib, { where: `c:${WINE}` });
    assert.deepEqual(names(wine), ['Mara', 'Rook']);
    assert.ok(options(wine).some(o => o[0] === `c:${WINE}` && o[2]), 'the choice shows what was chosen');
    const tile = tiles(wine)[0];
    assert.match(tile, new RegExp(`src="/user/files/dwe-portrait-${mara}-2\\.webp"`), 'the picture Bloodwine has of her');
    assert.match(tile, new RegExp(`&quot;characterId&quot;:&quot;${mara}&quot;,&quot;version&quot;:&quot;${WINE}&quot;`), 'opened from here, she opens on that version');
    assert.equal(group(wine, 'player').includes(' hidden>'), true, 'no player character is in Bloodwine: that group is put away');
    assert.equal(/class="dwe-roster-none" data-choosing="true" hidden/.test(wine), true);

    const escrow = listIn(lib, { where: `c:${ESCROW}` });
    assert.deepEqual(names(group(escrow, 'player')), ['Jack']);
    assert.deepEqual(names(group(escrow, 'npc')), ['Mara']);
    assert.match(tiles(group(escrow, 'npc'))[0], new RegExp(`dwe-portrait-${mara}-1\\.webp`), 'Escrow\'s version began as a copy of Base, so it shows that picture');

    const eld = listIn(lib, { where: `w:${ELD}` });
    assert.deepEqual(names(eld), ['Mara', 'Rook']);
    assert.match(tiles(eld)[0], new RegExp(`dwe-portrait-${mara}-1\\.webp`), 'a world is not one version: Base is shown');
    assert.ok(!tiles(eld)[0].includes('version'), 'and Base is opened');

    assert.deepEqual(names(listIn(lib, { where: NOWHERE })), ['Ulric', 'Tess']);

    // With the other ways of narrowing
    assert.deepEqual(names(listIn(lib, { where: `c:${WINE}`, show: 'with' })), ['Mara']);
    assert.deepEqual(names(listIn(lib, { where: `c:${WINE}`, show: 'without' })), ['Rook']);
    assert.deepEqual(names(listIn(lib, { where: `c:${WINE}`, find: 'ro' })), ['Rook']);
    const count = (html, kind) => (group(html, kind).match(/class="dwe-roster-count">([^<]*)</) || [])[1];
    assert.equal(count(listIn(lib, { where: `c:${WINE}`, find: 'ro' }), 'npc'), '1 of 2');

    // Nobody there yet: it says how someone gets there
    const empty = listIn(lib, { where: `c:${DESCENT}` });
    assert.equal(tiles(empty).length, 0);
    assert.match(empty, /class="dwe-roster-none" data-choosing="true">\s*<p class="dwe-empty">Nobody is in First Descent yet\. A character joins a campaign when they have a version for it: open them and press "Version for a campaign"\.<\/p>/);
    assert.match(listIn(lib, { where: `c:${WINE}`, find: 'zzz' }), /No character matches what is typed and chosen above\./, 'somebody is there, only not by that name');

    // A place that is gone, or not read yet, is everywhere
    assert.deepEqual(rosterView({ where: 'c:c_gone000001' }, PLACES).where, '');
    assert.deepEqual(rosterView({ where: `c:${WINE}` }, []).where, '');
    assert.deepEqual(rosterView({ where: `w:${ELD}` }, PLACES).where, `w:${ELD}`);
    assert.deepEqual(rosterView({ where: NOWHERE }, []).where, NOWHERE);
    assert.equal(tiles(listIn(lib, { where: 'c:c_gone000001' })).length, 5);
});

test('where: choosing draws the list again; when the campaigns arrive only the choice is put in', () => {
    const lib = placedLibrary();
    const part = { innerHTML: '', ownerDocument: { activeElement: null }, contains: (x) => x === 'inside' };
    const el = { scrollTop: 0, querySelectorAll: () => [], querySelector: (q) => (q === '.dwe-roster [data-roster-part="where"]' ? part : null) };
    const asked = { draws: 0 };
    let route = { level: 'characters' };
    let known = [];
    const w = makeWorkshop({
        root: () => el, library: () => lib, setLibrary() {}, setUi() {}, draw() { asked.draws++; }, change: async (fn) => { await fn(); return true; }, go() {}, route: () => route,
    }, { characters: { save: async (l) => l, load: async () => lib, removeFile: async () => {} }, readPicture: async () => ({}), campaigns: { known: () => known, read: async () => known } });

    w.placed();
    assert.equal(part.innerHTML, '', 'no campaign yet: nothing to choose');
    known = PLACES;
    w.placed();
    assert.equal(asked.draws, 0, 'the tiles are not drawn a second time');
    assert.equal(part.innerHTML, whereChoice(PLACES, lib, ''));
    assert.match(part.innerHTML, /Bloodwine \(2\)/);

    part.innerHTML = 'being used';
    part.ownerDocument.activeElement = 'inside';
    w.placed();
    assert.equal(part.innerHTML, 'being used', 'left alone while the person has it open');
    part.ownerDocument.activeElement = null;

    assert.equal(w.input({ dataset: { rosterInput: 'where' }, value: `c:${WINE}` }), true);
    assert.equal(w.roster().where, `c:${WINE}`);
    assert.equal(asked.draws, 1, 'a choice draws the list again');
    w.placed();
    assert.equal(asked.draws, 2, 'with a campaign chosen the tiles depend on what was read, so they are drawn again');
    w.input({ dataset: { rosterInput: 'where' }, value: '<script>' });
    assert.equal(w.roster().where, '', 'anything odd is everywhere');

    w.input({ dataset: { rosterInput: 'where' }, value: NOWHERE });
    el.scrollTop = 90;
    w.leaving({ level: 'characters' }, { level: 'character', characterId: 'char_x', version: WINE });
    assert.deepEqual(w.roster(), { find: '', where: NOWHERE, show: 'all', scroll: 90 }, 'kept while a character is looked at');
    w.click('roster-clear', { dataset: {} });
    assert.equal(w.roster().where, '', '"Show everyone" clears it too');

    route = { level: 'character', characterId: 'char_x' };
    const before = asked.draws;
    part.innerHTML = 'another screen';
    w.placed();
    assert.equal(asked.draws, before);
    assert.equal(part.innerHTML, 'another screen', 'not the list: nothing of its is touched');
});
