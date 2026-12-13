import test from 'node:test';
import assert from 'node:assert/strict';
import { renderScreen } from '../src/screens.js';
import { MAX_ROWS, bookRows, entryRows, saveMark, sizeMark, footLine, leftFoot } from '../src/loreLibraryScreens.js';
import * as B from '../src/lorebooks.js';
import { setLinked, placesOf, attachedTo } from '../src/lorebookLinks.js';
import { makeWorld, addCampaign, addStory } from '../src/model.js';
import { emptyLibrary, addCharacter, updateCharacter } from '../src/library.js';

let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function eldBook() {
    let book = B.makeBook('Eld <lore>', 1, rnd);
    book = B.addEntry(book, { title: 'The <Eld>', keys: ['Eld', 'Eldish'], content: 'An old kingdom.' }, 2, rnd).book;
    book = B.addEntry(book, { content: 'It always rains.', always: true, enabled: false }, 3, rnd).book;
    book = B.addEntry(book, { title: 'Orphan', content: 'Never comes up.' }, 4, rnd).book;
    return book;
}
const lore = (over = {}) => ({ index: [], failed: false, book: null, bookGone: false, imp: null, feeds: true, view: { find: '', show: 'all', entryFind: '', sort: 'book' }, places: null, used: null, missed: 0, save: '', ...over });

/** A world with a campaign and a story in it, a character, and what the Lorebooks tab makes of where three books are attached. */
function attached() {
    const worldBook = B.makeBook('World book', 1, rnd);
    const campBook = B.makeBook('Campaign <book>', 1, rnd);
    const spare = B.makeBook('Spare', 1, rnd);
    let world = makeWorld('The Eld', 1, rnd);
    const c = addCampaign(world, 'Bloodwine', 2, rnd);
    const s = addStory(c.world, c.campaign.id, 'Vael', 3, rnd);
    world = setLinked(s.world, [], [worldBook.id], 4);
    world = setLinked(world, [c.campaign.id], [campBook.id], 5);
    world = setLinked(world, [c.campaign.id, s.story.id], [campBook.id], 6);
    let lib = addCharacter(emptyLibrary(), { name: 'Mara', kind: 'player' }, 1, rnd);
    const mara = lib.character.id;
    lib = updateCharacter(lib.library, mara, { lorebooks: [campBook.id] }, 2);
    const places = placesOf([world], lib);
    const state = lore({ index: [worldBook, campBook, spare].map(B.indexEntryOf), places, used: attachedTo(places) });
    return { world, campaign: c.campaign, story: s.story, lib, mara, worldBook, campBook, spare, places, state };
}

test('the three libraries sit side by side as tabs', () => {
    const html = renderScreen({ level: 'lorebooks' }, { lore: lore() });
    assert.match(html, /dwe-tab-here" aria-current="page"><svg class="dwe-tab-icon"[^]*?<\/svg><span class="dwe-tab-label">Lorebooks</);
    assert.match(html, /No lorebooks yet/);
    assert.match(renderScreen({ level: 'worlds' }, { worlds: [] }), /data-route="{&quot;level&quot;:&quot;lorebooks&quot;}"><svg class="dwe-tab-icon"[^]*?<\/svg><span class="dwe-tab-label">Lorebooks</);
});

test('the Lorebooks tab is three panels: the books, the chosen book\'s entries, the chosen entry', () => {
    const book = eldBook();
    const state = lore({ index: [B.indexEntryOf(book)], book });
    const panels = (html) => ['dwe-lore-left', 'dwe-lore-mid', 'dwe-lore-right'].map(c => html.includes(`dwe-lore-panel ${c}`));
    const depth = (html) => (html.match(/class="dwe-lore" data-depth="(\d)"/) || [])[1];

    const list = renderScreen({ level: 'lorebooks' }, { lore: state });
    assert.deepEqual([depth(list), panels(list)], ['1', [true, true, true]], 'every panel is always there; the sheet shows as many as fit');
    assert.match(list, /class="dwe-head dwe-head-slim"/, 'the title gives its room to the panels');
    assert.match(list, /Pick a lorebook to see its entries\./);
    assert.match(list, /data-action="add-open">\+ Lorebook[\s\S]*lore-import[^>]*>Import/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: state, ui: { adding: true } }), /data-action="book-add"/);

    const open = renderScreen({ level: 'lorebook', bookId: book.id }, { lore: state });
    assert.equal(depth(open), '2');
    assert.match(open, /dwe-lore-row dwe-lore-row-here">\s*<button[^>]*aria-current="true">[\s\S]*Eld &lt;lore&gt;/, 'the open book is marked in the list');
    assert.match(open, /<h2 class="dwe-lore-name">Eld &lt;lore&gt;<\/h2>/);
    assert.match(open, /Pick an entry to read or change it\./);

    const entry = renderScreen({ level: 'lore-entry', bookId: book.id, entryId: book.entries[0].id }, { lore: state });
    assert.equal(depth(entry), '3');
    assert.match(entry, /data-lore-part="entry-name">The &lt;Eld&gt;<\/h2>/);
    assert.match(entry, /data-action="entry-save"/);
    assert.ok(!entry.includes('<lore>') && !entry.includes('<Eld>'), 'names are escaped');

    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore({ index: null }) }), /Loading…/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore({ index: null, failed: true }) }), /could not be loaded/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore({ feeds: false }) }), /too old to take lorebooks/);
    assert.ok(!renderScreen({ level: 'lorebooks' }, { lore: lore({ feeds: null }) }).includes('too old'), 'outside SillyTavern there is nothing to warn about');
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: state, ui: { error: 'This lorebook is full.' } }), /dwe-lore-notes"><p class="dwe-error" role="alert">This lorebook is full\./);
});

test('each book wears small tags for where it is attached, and the list narrows to a name or to attached or not', () => {
    const d = attached();
    const rows = bookRows(d.state, { level: 'lorebooks' });
    const row = (name) => rows.split('<li').find(r => r.includes(`>${name}<`)) || '';
    assert.match(row('World book'), /dwe-lore-tag-world" title="World: The Eld"><span class="dwe-lore-tag-kind">World<\/span> The Eld/);
    assert.match(row('Campaign &lt;book&gt;'), /Campaign<\/span> Bloodwine[\s\S]*title="Story: Vael, in The Eld › Bloodwine"[\s\S]*Character<\/span> Mara/);
    assert.match(row('Spare'), /dwe-lore-tag-none">Not attached/);
    assert.ok(!bookRows(lore({ index: d.state.index }), {}).includes('dwe-lore-tag'), 'no tags are guessed at while the worlds are still being read');

    const names = (state) => [...bookRows(state, {}).matchAll(/dwe-lore-row-name">([^<]*)</g)].map(m => m[1]);
    const view = (over) => ({ ...d.state, view: { ...d.state.view, ...over } });
    assert.deepEqual(names(d.state), ['Campaign &lt;book&gt;', 'Spare', 'World book'], 'by name');
    assert.deepEqual(names(view({ show: 'used' })), ['Campaign &lt;book&gt;', 'World book']);
    assert.deepEqual(names(view({ show: 'unused' })), ['Spare']);
    assert.deepEqual(names(view({ find: ' BOOK world ' })), ['World book'], 'every word typed, in any order and case');
    assert.match(bookRows(view({ find: 'dragons' }), {}), /No lorebook matches/);

    const many = { ...d.state, used: new Map([[d.spare.id, d.places.concat(d.places).slice(0, 5)]]) };
    assert.match(bookRows(many, {}), /\+2 more/, 'a book attached to many places shows the first three');

    const screen = renderScreen({ level: 'lorebooks' }, { lore: view({ show: 'used' }) });
    assert.match(screen, /data-show="used" aria-pressed="true">Attached/);
    assert.match(screen, /data-show="all" aria-pressed="false">All/);
    assert.match(footLine(d.state), /<span>3 lorebooks<\/span><span>0 entries<\/span><span>2 attached<\/span><span>1 not attached<\/span>/);
    assert.match(footLine({ ...d.state, save: 'failed' }), /A change is not saved yet/);
});

test('the open book says where it is attached, each place a way there, and can be attached from here', () => {
    const d = attached();
    const book = d.campBook;
    const at = (ui, over = {}) => renderScreen({ level: 'lorebook', bookId: book.id }, { lore: { ...d.state, book, ...over }, ui });
    const html = at();
    assert.match(html, /Attached to<\/span>[\s\S]*<button type="button" class="dwe-lore-tag dwe-lore-tag-campaign" data-action="go" data-route="{&quot;level&quot;:&quot;campaign&quot;[^"]*"[^>]*>/);
    assert.match(html, new RegExp(`data-route="{&quot;level&quot;:&quot;character&quot;,&quot;characterId&quot;:&quot;${d.mara}&quot;,&quot;tab&quot;:&quot;lorebooks&quot;}"`), 'a character\'s tag opens their Lorebooks tab');
    assert.match(renderScreen({ level: 'lorebook', bookId: d.spare.id }, { lore: { ...d.state, book: d.spare } }), /Not attached to anything yet, so no chapter uses it\./);
    assert.match(at({}, { used: null, places: null }), /Checking where this book is attached/);
    assert.match(at({}, { missed: 2 }), /2 worlds could not be read, so they are not counted\./);

    const pick = at({ attaching: true });
    assert.match(pick, /data-action="book-attach-save"/);
    assert.match(pick, new RegExp(`dwe-lore-place-world"><input type="checkbox" name="place" value="${d.world.id}"> <span>The Eld <span class="dwe-item-meta">World: shared by every campaign in it`));
    assert.match(pick, new RegExp(`dwe-lore-place-campaign"><input type="checkbox" name="place" value="${d.world.id}/${d.campaign.id}" checked>`));
    assert.match(pick, new RegExp(`dwe-lore-place-story"><input type="checkbox" name="place" value="${d.world.id}/${d.campaign.id}/${d.story.id}" checked>`), 'a story it is already on can be unticked here');
    assert.match(pick, new RegExp(`name="place" value="${d.mara}" checked> <span>Mara`));
    assert.ok(!pick.includes('data-lore-part="entries"'), 'the places take the entries\' room while they are chosen');
    const other = renderScreen({ level: 'lorebook', bookId: d.spare.id }, { lore: { ...d.state, book: d.spare }, ui: { attaching: true } });
    assert.ok(!other.includes('dwe-lore-place-story'), 'a story the book is not on is not offered: that is done on the story\'s own screen');
    assert.match(at({ attaching: true }, { places: [], used: new Map() }), /There are no worlds or characters yet/);

    assert.match(at({ bookEditing: true }), /data-action="book-save"[\s\S]*name="name"[^>]*value="Campaign &lt;book&gt;"/);
    assert.match(at({ confirming: book.id }), /Delete "Campaign &lt;book&gt;" and its 0 entries\?[\s\S]*book-delete-yes/);
    assert.match(renderScreen({ level: 'lorebook', bookId: book.id }, { lore: { ...d.state, book: { ...book, imported: { from: 'st', name: 'Eld "Lore"', at: 1 } } } }), /Copied from the SillyTavern lorebook "Eld &quot;Lore&quot;"/);
    assert.match(renderScreen({ level: 'lorebook', bookId: book.id }, { lore: d.state }), /Loading…/);
    assert.match(renderScreen({ level: 'lorebook', bookId: book.id }, { lore: { ...d.state, bookGone: true } }), /no longer in the library/);
    assert.ok(!renderScreen({ level: 'lorebook', bookId: 'lb_other0000' }, { lore: { ...d.state, book } }).includes('dwe-lore-name'), 'the last book is never shown under another book\'s address');
});

test('several books are ticked in the list, and one list of places attaches or detaches them all', () => {
    const { world, campaign, story, mara, worldBook, campBook, spare, state } = attached();
    const camp = `${world.id}/${campaign.id}`;
    const depth = (html) => (html.match(/class="dwe-lore" data-depth="(\d)"/) || [])[1];

    // Not ticking: a row opens its book and says which book a Shift-click would tick; Select starts ticking.
    const plain = renderScreen({ level: 'lorebooks' }, { lore: state });
    assert.match(plain, new RegExp(`data-action="go" data-route="[^"]*${spare.id}[^"]*" data-pick="${spare.id}"`));
    assert.match(plain, /data-action="lore-select"[^>]*>Select</);
    assert.doesNotMatch(plain, /data-action="lore-pick"/);
    assert.doesNotMatch(leftFoot({ index: [] }), /lore-select/, 'nothing to select in an empty library');
    assert.doesNotMatch(renderScreen({ level: 'world', worldId: world.id }, { world, lore: state }), /data-pick=/, 'rows outside the Lorebooks tab are never ticked');

    // Ticking: every row is a tick box, the bar says how many, and nothing can be attached until one is ticked.
    const none = renderScreen({ level: 'lorebooks' }, { lore: { ...state, picking: true, picked: [] } });
    assert.equal((none.match(/role="checkbox" aria-checked="false" data-action="lore-pick"/g) || []).length, 3);
    assert.doesNotMatch(none, /data-pick=|data-action="go" data-route="[^"]*lorebook&quot;/, 'a tap ticks; it does not open the book');
    assert.match(none, /Tick the lorebooks you want<\/span>/);
    assert.match(none, /data-action="bulk-open" data-mode="attach" disabled>Attach<[\s\S]*data-mode="detach" disabled>Detach</);
    assert.match(none, /Tick the lorebooks you want, then press Attach or Detach under the list\./);
    assert.doesNotMatch(none, /add-open|lore-import|lore-select/, 'the bar takes the place of the buttons that make a book');

    const picked = { ...state, picking: true, picked: [campBook.id, spare.id] };
    const rows = bookRows(picked, { level: 'lorebooks' });
    assert.match(rows, new RegExp(`dwe-lore-row-picked">\\s*<button[^>]*aria-checked="true" data-action="lore-pick" data-id="${campBook.id}"`));
    assert.match(rows, new RegExp(`aria-checked="false" data-action="lore-pick" data-id="${worldBook.id}"`));
    assert.match(rows, /Campaign &lt;book&gt;[\s\S]*dwe-lore-tag-campaign/, 'the tags stay on a row that is a tick box');
    const bar = leftFoot(picked);
    assert.match(bar, /role="status">2 lorebooks selected</);
    assert.match(bar, /data-action="lore-pick-all"[\s\S]*data-action="lore-pick-cancel"[\s\S]*data-mode="attach">Attach<[\s\S]*data-mode="detach">Detach</);
    assert.match(leftFoot({ ...picked, picked: [spare.id] }), /1 lorebook selected/);
    assert.equal(depth(renderScreen({ level: 'lorebooks' }, { lore: picked })), '1');

    // Attach: worlds, campaigns and characters to tick; what already has them all is ticked and cannot be changed here.
    const on = renderScreen({ level: 'lorebooks' }, { lore: picked, ui: { bulk: 'attach' } });
    assert.equal(depth(on), '2', 'the list of places takes the middle panel, which is all a phone shows');
    assert.match(on, /<h2 class="dwe-lore-name">Attach 2 lorebooks<\/h2>/);
    assert.match(on, /dwe-lore-bulknames">.*Campaign &lt;book&gt;.*Spare/);
    assert.match(on, /data-action="bulk-save" data-mode="attach"/);
    assert.match(on, /They are added there; nothing that is already attached anywhere is taken off\./);
    assert.match(on, new RegExp(`name="place" value="${world.id}"> <span>The Eld <span class="dwe-item-meta">World: shared by every campaign in it</span>`));
    assert.match(on, new RegExp(`name="place" value="${camp}"> <span>Bloodwine <span class="dwe-item-meta">Campaign: on top of its world&#39;s, for what only it knows · has 1 of the 2 already</span>`));
    assert.match(on, new RegExp(`name="place" value="${mara}"> <span>Mara <span class="dwe-item-meta">has 1 of the 2 already</span>`));
    assert.doesNotMatch(on, new RegExp(`value="${camp}/${story.id}"`), 'stories are attached on their own screen');
    assert.match(on, /<button type="submit" class="dwe-btn dwe-btn-main">Attach<\/button><button type="button" class="dwe-btn" data-action="bulk-cancel">Cancel/);
    const all = renderScreen({ level: 'lorebooks' }, { lore: { ...picked, picked: [campBook.id] }, ui: { bulk: 'attach' } });
    assert.match(all, /Attach 1 lorebook</);
    assert.match(all, new RegExp(`value="${camp}" checked disabled> <span>Bloodwine <span class="dwe-item-meta">[^<]* · has it already`));
    assert.match(all, /Tick where this lorebook should go\. It is added there/);

    // Detach: only what has one of them, stories too, each saying how many it has.
    const off = renderScreen({ level: 'lorebooks' }, { lore: { ...picked, picked: [campBook.id, worldBook.id, spare.id] }, ui: { bulk: 'detach' } });
    assert.match(off, /Detach 3 lorebooks</);
    assert.match(off, /data-action="bulk-save" data-mode="detach"/);
    assert.match(off, new RegExp(`value="${world.id}"> <span>The Eld <span class="dwe-item-meta">World: has 1 of the 3</span>`));
    assert.match(off, new RegExp(`value="${camp}/${story.id}"> <span>Vael <span class="dwe-item-meta">Story, in The Eld › Bloodwine: has 1 of the 3</span>`));
    assert.match(off, new RegExp(`value="${mara}"> <span>Mara <span class="dwe-item-meta">Character: has 1 of the 3</span>`));
    assert.match(off, /Only what has at least one of them is listed\. The lorebooks themselves stay in the library\./);
    assert.match(off, /class="dwe-btn dwe-btn-main">Detach</);
    const nothing = renderScreen({ level: 'lorebooks' }, { lore: { ...picked, picked: [spare.id] }, ui: { bulk: 'detach' } });
    assert.match(nothing, /This lorebook is not attached to anything, so there is nothing to detach\./);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: { ...state, picking: true, picked: [spare.id, 'lb_gone000000'] }, ui: { bulk: 'detach' } }), /Detach 1 lorebook</, 'a ticked book that is no longer in the library is not counted');
    assert.doesNotMatch(nothing, /data-action="bulk-save"/);

    // The list of places only shows while books are ticked, waits for the worlds to be read, and what was done is said once.
    assert.equal(depth(renderScreen({ level: 'lorebooks' }, { lore: state, ui: { bulk: 'attach' } })), '1');
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: { ...picked, places: null }, ui: { bulk: 'attach' } }), /Reading the worlds and characters/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: { ...state, said: 'Attached 2 lorebooks to 1 place.' } }), /dwe-lore-said" role="status"><span class="dwe-saved">Attached 2 lorebooks to 1 place\.</);

    // With a book open, its entries give way to the list of places and come back when it closes.
    const book = { ...B.makeBook('World book', 1, rnd), id: worldBook.id };
    const open = renderScreen({ level: 'lorebook', bookId: worldBook.id }, { lore: { ...picked, book }, ui: { bulk: 'attach' } });
    assert.match(open, /Attach 2 lorebooks/);
    assert.doesNotMatch(open, /data-action="entry-add"/);
    assert.match(renderScreen({ level: 'lorebook', bookId: worldBook.id }, { lore: { ...picked, book } }), /data-action="entry-add"/);
});

test('a book\'s entries are rows with a switch, a mark for how each comes up, its size and its place; found and sorted', () => {
    let book = eldBook();
    book = B.updateEntry(book, book.entries[0].id, { place: 'depth', depth: 2, order: 300 }, 5);
    const [eld, rain, orphan] = book.entries;
    const state = lore({ index: [B.indexEntryOf(book)], book });
    const rows = entryRows(state, { level: 'lore-entry', bookId: book.id, entryId: rain.id });
    const row = (e) => rows.split('<li').find(r => r.includes(`data-id="${e.id}"`)) || '';
    assert.match(row(eld), /role="switch" aria-checked="true" data-action="entry-toggle"[\s\S]*dwe-lore-dot-keys" title="Comes up on its keywords: Eld, Eldish"[\s\S]*The &lt;Eld&gt;[\s\S]*About 4 tokens[\s\S]*>In chat 2</);
    assert.match(row(rain), /dwe-lore-row-here dwe-lore-row-off">[\s\S]*aria-checked="false"[\s\S]*dwe-lore-dot-always[\s\S]*It always rains\./, 'switched off, and the one that is open');
    assert.match(row(orphan), /dwe-lore-dot-never" title="No keywords yet, so it never comes up"[\s\S]*>Before</);

    const titles = (view) => [...entryRows({ ...state, view: { ...state.view, ...view } }, {}).matchAll(/dwe-lore-row-name">([^<]*)</g)].map(m => m[1]);
    assert.deepEqual(titles({}), ['The &lt;Eld&gt;', 'It always rains.', 'Orphan'], 'as the book keeps them');
    assert.deepEqual(titles({ sort: 'title' }), ['It always rains.', 'Orphan', 'The &lt;Eld&gt;']);
    assert.deepEqual(titles({ sort: 'order' }), ['It always rains.', 'Orphan', 'The &lt;Eld&gt;']);
    assert.deepEqual(titles({ sort: 'size' }), ['It always rains.', 'The &lt;Eld&gt;', 'Orphan'], 'the biggest first; equals stay in the book\'s order');
    assert.deepEqual(titles({ entryFind: 'rains' }), ['It always rains.']);
    assert.match(entryRows({ ...state, view: { ...state.view, entryFind: ' <dragons> ' } }, {}), /Nothing in this book matches "&lt;dragons&gt;"\./);
    assert.match(entryRows(lore({ book: B.makeBook('Empty', 1, rnd) }), {}), /No entries yet\./);

    const screen = renderScreen({ level: 'lorebook', bookId: book.id }, { lore: { ...state, view: { ...state.view, entryFind: 'rains', sort: 'size' } } });
    assert.match(screen, /data-lore-input="entry-find" value="rains"/);
    assert.match(screen, /<option value="size" selected>Biggest first/);
    assert.match(screen, /data-action="entry-add"[^>]*>\+ New entry/);
    assert.match(screen, new RegExp(`data-lore-part="entries" data-keep-scroll="lore-entries-${book.id}"`), 'the rows keep their place through a redraw, and start at the top for another book');

    let big = B.makeBook('Big', 1, rnd);
    for (let i = 0; i < MAX_ROWS + 5; i++) big = B.addEntry(big, { title: `Entry ${i}` }, 2, rnd).book;
    assert.match(entryRows(lore({ book: big }), {}), new RegExp(`Showing the first ${MAX_ROWS} of ${MAX_ROWS + 5}`));
});

test('an entry shows every field, says how it stands, and lists the SillyTavern settings kept with it', () => {
    let book = eldBook();
    book = B.updateEntry(book, book.entries[0].id, { alsoKeys: ['king'], alsoRule: 'all', place: 'depth', depth: 2, role: 'user', order: 7, more: { probability: 40, sticky: 3, caseSensitive: true, triggers: ['normal', 'swipe'] } }, 5);
    const e = book.entries[0];
    const at = (id, over = {}, ui) => renderScreen({ level: 'lore-entry', bookId: book.id, entryId: id }, { lore: lore({ index: [B.indexEntryOf(book)], book, ...over }), ui });
    const html = at(e.id);
    assert.match(html, /name="title"[^>]*value="The &lt;Eld&gt;"/);
    assert.match(html, /name="keys"[^>]*>Eld, Eldish<\/textarea>/);
    assert.match(html, /name="content"[^>]*>An old kingdom\.<\/textarea>/);
    assert.match(html, /<option value="keys" selected>When a keyword comes up/);
    assert.match(html, /<option value="all" selected>all of these/);
    assert.match(html, /name="alsoKeys"[^>]*value="king"/);
    assert.match(html, /<option value="depth" selected>/);
    assert.match(html, /<option value="user" selected>You/);
    assert.match(html, /name="order"[^>]*value="7"/);
    assert.match(html, /data-lore-part="size">About 4 tokens</);
    assert.match(html, /Kept from SillyTavern \(4\)[\s\S]*Chance of coming up \(%\): 40[\s\S]*Capital letters matter: yes[\s\S]*Stays for this many messages: 3[\s\S]*Only for these kinds of reply: normal, swipe/);
    assert.ok(!html.includes('A named outlet'), 'the outlet place is only offered to an entry that came with it');
    assert.ok(!/name="title"[^>]*autofocus/.test(html), 'an entry with something in it is not jumped into');
    assert.match(renderScreen({ level: 'lore-entry', bookId: book.id, entryId: e.id }, { lore: lore({ book: B.updateEntry(book, e.id, { place: 'outlet' }, 6) }) }), /<option value="outlet" selected>/);
    assert.match(at(e.id, {}, { confirming: e.id }), /Delete this entry[\s\S]*entry-delete-yes/);

    const rain = at(book.entries[1].id);
    assert.match(rain, /<option value="always" selected>Always, with every reply/);
    assert.match(rain, /Switched off: the AI is not told this entry/);
    assert.ok(!rain.includes('Kept from SillyTavern'), 'nothing kept, nothing to fold away');

    assert.match(html, /data-lore-part="save"><span class="dwe-item-meta">Changes are saved as you make them\./);
    assert.match(saveMark({ save: 'saving' }), /Saving…/);
    assert.match(saveMark({ save: 'saved' }), /class="dwe-saved" role="status">Saved/);
    assert.match(saveMark({ save: 'failed' }), /Not saved yet\.[\s\S]*<button type="submit" class="dwe-btn">Try again/);
    assert.equal(sizeMark({ content: 'x' }), 'About 1 token');

    const blank = B.addEntry(book, {}, 9, rnd);
    assert.match(renderScreen({ level: 'lore-entry', bookId: book.id, entryId: blank.entry.id }, { lore: lore({ book: blank.book }) }), /name="title"[^>]*autofocus/, 'a new, empty entry starts in its title');
    assert.match(at('le_gone0000'), /That entry is no longer in this lorebook/);
});

test('the import screen: looking, nothing there, the list to tick, progress, done', () => {
    const imp = (state, ui) => renderScreen({ level: 'lore-import' }, { lore: lore({ imp: state }), ui });
    assert.match(imp(null), /Looking for SillyTavern lorebooks/);
    assert.match(imp({ status: 'none' }), /No lorebooks were found/);
    assert.match(imp({ status: 'unreachable' }), /could not be listed/);
    const books = [{ name: 'Eld <Lore>', here: false }, { name: 'Roxy Book', here: true }];
    const ready = imp({ status: 'ready', books, pick: 'new' });
    assert.match(ready, /Found 2 lorebooks in SillyTavern\. 1 is already here\./);
    assert.match(ready, /value="Eld &lt;Lore&gt;" checked> <span>Eld &lt;Lore&gt; <span class="dwe-item-meta">New/);
    assert.match(ready, /value="Roxy Book"> <span>Roxy Book <span class="dwe-item-meta">Already here/);
    assert.equal((imp({ status: 'ready', books, pick: 'all' }).match(/name="book"[^>]* checked/g) || []).length, 2);
    assert.equal((imp({ status: 'ready', books, pick: 'none' }).match(/name="book"[^>]* checked/g) || []).length, 0);
    assert.match(imp({ status: 'failed', books, pick: 'new' }), /stopped before it finished[\s\S]*Copy the ticked lorebooks/);
    assert.match(imp({ status: 'ready', books, pick: 'new' }, { error: 'Tick at least one lorebook to copy.' }), /role="alert">Tick at least one/);
    assert.match(imp({ status: 'running', progress: { done: 1, total: 4, name: 'Roxy Book' } }), /Copying lorebooks: 1 of 4 \(Roxy Book\)/);
    assert.match(imp({ status: 'done', result: { added: 2, updated: 1, entries: 40, limited: 3, linked: 1, missed: ['Broken'] } }),
        /Copied 3 lorebooks with 40 entries\. 1 was already here and is now up to date\.[\s\S]*Linked 1 character from DES to its lorebook\.[\s\S]*3 entries were tied[\s\S]*left out: Broken/);
    assert.match(imp({ status: 'done', result: { added: 0, updated: 0, entries: 0, limited: 0, linked: 0, missed: [] } }), /No lorebooks were copied\./);
    assert.match(ready, /Nothing in SillyTavern or DES is changed/);
});

test('a world, campaign and story each show their own books and the ones shared from above, as layers', () => {
    const a = B.makeBook('World book', 1, rnd);
    const b = B.makeBook('Story <book>', 1, rnd);
    let world = makeWorld('The Eld', 1, rnd);
    const c = addCampaign(world, 'Bloodwine', 2, rnd);
    const s = addStory(c.world, c.campaign.id, 'Mara', 3, rnd);
    world = setLinked(s.world, [], [a.id, 'lb_deleted00'], 4);
    world = setLinked(world, [c.campaign.id, s.story.id], [b.id], 5);
    const state = lore({ index: [B.indexEntryOf(a), B.indexEntryOf(b)] });
    const at = (route, ui) => renderScreen(route, { world, lore: state, ui });
    const w = at({ level: 'world', worldId: world.id });
    assert.match(w, /Shared by every campaign in this world\./);
    assert.match(w, /dwe-lore-row">\s*<button[^>]*data-route="{&quot;level&quot;:&quot;lorebook&quot;[^>]*>[\s\S]*World book[\s\S]*dwe-lore-tag-own">This world</);
    assert.match(w, /1 attached book is no longer in the library\./);
    assert.match(w, /data-action="links-open">Choose lorebooks/);
    const camp = at({ level: 'campaign', worldId: world.id, campaignId: c.campaign.id });
    assert.match(camp, /On top of what the world shares[^<]*None of its own yet\.[\s\S]*dwe-links-shared">[\s\S]*World book[\s\S]*dwe-lore-tag-none">From the world</);
    const story = at({ level: 'story', worldId: world.id, campaignId: c.campaign.id, storyId: s.story.id });
    assert.match(story, /From the world<[\s\S]*Story &lt;book&gt;[\s\S]*dwe-lore-tag-own">This story</, 'what comes from above is listed first, then its own');
    const pick = at({ level: 'story', worldId: world.id, campaignId: c.campaign.id, storyId: s.story.id }, { linking: true });
    assert.match(pick, /data-action="links-save"/);
    assert.match(pick, new RegExp(`name="books" value="${b.id}" checked`));
    assert.match(pick, new RegExp(`name="books" value="${a.id}"> <span>World book <span class="dwe-item-meta">0 entries · already shared by the world`));
    assert.ok(!pick.includes('pick-find'), 'a short library needs no find box');
    const many = lore({ index: Array.from({ length: 9 }, (_, i) => B.indexEntryOf(B.makeBook(`Book ${i}`, 1, rnd))) });
    assert.match(renderScreen({ level: 'world', worldId: world.id }, { world, lore: many, ui: { linking: true } }), /data-lore-input="pick-find"[\s\S]*data-find="book 0"/);
    const none = renderScreen({ level: 'world', worldId: world.id }, { world, lore: lore(), ui: { linking: true } });
    assert.match(none, /The lorebook library is empty[\s\S]*Go to Lorebooks[\s\S]*links-cancel/);
    assert.match(renderScreen({ level: 'world', worldId: world.id }, { world, lore: lore({ index: null }) }), /Loading lorebooks…/);
    assert.ok(!renderScreen({ level: 'world', worldId: world.id }, { world }).includes('Lorebooks</h2>'), 'with no lorebook library there is no block');
});

test('a character has a Lorebooks tab for books of their own', () => {
    const a = B.makeBook('Roxy Book', 1, rnd);
    let lib = addCharacter(emptyLibrary(), { name: 'Roxy', kind: 'npc' }, 1, rnd);
    const id = lib.character.id;
    lib = updateCharacter(lib.library, id, { lorebooks: [a.id], imported: { from: 'des', key: 'npc:roxy', name: 'Roxy', lorebook: 'Roxy Book' } }, 2);
    const page = (state) => renderScreen({ level: 'character', characterId: id, tab: 'lorebooks' }, { library: lib, lore: state });
    const html = page(lore({ index: [{ ...B.indexEntryOf(a), from: 'Roxy Book' }] }));
    assert.match(html, /dwe-tab-here" aria-current="page">Lorebooks/);
    assert.match(html, /data-action="char-books-save"/);
    assert.match(html, /They go with Roxy into every chapter they play in, whatever the world or campaign\./);
    assert.match(html, new RegExp(`name="books" value="${a.id}" checked`));
    assert.match(html, /In DES their lorebook was "Roxy Book"\.<\/p>/);
    assert.match(html, /Until chapters have a cast/, 'an NPC is told its book needs attaching elsewhere for now');
    assert.match(page(lore({ index: [B.indexEntryOf(a)] })), /It is not in the library yet; Import in the Lorebooks tab/);
    assert.match(page(lore()), /The lorebook library is empty/);
    assert.match(page(lore({ index: null })), /Loading lorebooks…/);
    assert.match(renderScreen({ level: 'character', characterId: id }, { library: lib }), /data-route="[^"]*lorebooks[^"]*">Lorebooks<\/button>/);
});
