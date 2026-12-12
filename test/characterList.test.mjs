/**
 * The Workshop's front screen as markup: every character a tile (their
 * picture, their name under it), the find box, the choice of who is shown,
 * and what the controller keeps between screens. No browser needed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/library.js';
import { renderScreen } from '../src/screens.js';
import { findWords, findTextOf, isFound, isShown, countLabel, rosterView, SHOWS } from '../src/characterListScreens.js';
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

test('the list: an empty library says so, and the bar leads to a new character, the stat list and the import', () => {
    const html = list(L.emptyLibrary());
    assert.match(group(html, 'player'), /None yet\. Player characters are the ones you play; a chapter needs at least one\./);
    assert.match(group(html, 'npc'), /<p class="dwe-empty">None yet\.<\/p>/);
    assert.equal(tiles(html).length, 0);
    assert.match(html, /data-action="add-open" data-kind="player">\+ New player character</);
    assert.match(html, /data-action="add-open" data-kind="npc">\+ New NPC</);
    assert.match(html, /class="dwe-btn dwe-roster-quiet"[^>]*>Stat list</);
    assert.match(html, /class="dwe-btn dwe-roster-quiet"[^>]*>Import from DES</);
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
    assert.deepEqual(rosterView(null), { find: '', show: 'all' });
    assert.deepEqual(rosterView({ find: 7, show: 'sideways' }), { find: '', show: 'all' });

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
    assert.deepEqual(w.roster(), { find: '', show: 'all', scroll: 0 });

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
    assert.deepEqual(w.roster(), { find: 'mar', show: 'with', scroll: 1830 });
    el.scrollTop = 0;    // the app puts every new screen at its top
    w.leaving(MARA, { ...MARA, tab: 'stats' });
    w.leaving({ ...MARA, tab: 'stats' }, { level: 'stats', back: 'char_x' });
    w.arrived({ level: 'stats', back: 'char_x' });
    assert.equal(el.scrollTop, 0, 'only the list is put back');
    w.leaving({ level: 'stats' }, LIST);
    w.arrived(LIST);
    assert.equal(el.scrollTop, 1830, 'back on the list, it is where it was left');
    assert.deepEqual(w.roster(), { find: 'mar', show: 'with', scroll: 0 });
    el.scrollTop = 0;
    w.arrived(LIST);
    assert.equal(el.scrollTop, 0, 'and only once');

    w.leaving(LIST, { level: 'worlds' });
    assert.deepEqual(w.roster(), { find: '', show: 'all', scroll: 0 }, 'leaving the Characters screens forgets it all');
    w.input({ dataset: { rosterInput: 'find' }, value: 'jack' });
    el.scrollTop = 400;
    w.leaving(LIST, LIST);
    assert.deepEqual(w.roster(), { find: '', show: 'all', scroll: 0 }, 'so does asking for the list again from the list');
    w.input({ dataset: { rosterInput: 'find' }, value: 'jack' });
    w.leaving({ level: 'settings' }, LIST);
    assert.equal(w.roster().find, '', 'and coming in from anywhere else');

    w.input({ dataset: { rosterInput: 'find' }, value: 'zzz' });
    w.input({ dataset: { rosterInput: 'show' }, value: 'without' });
    const before = asked.draws;
    assert.equal(w.click('roster-clear', { dataset: {} }), true);
    assert.deepEqual(w.roster(), { find: '', show: 'all', scroll: 0 });
    assert.equal(asked.draws, before + 1, '"Show everyone" clears both and draws the list');
});
