import test from 'node:test';
import assert from 'node:assert/strict';
import { renderScreen } from '../src/screens.js';
import { MAX_ROWS, bookRows, booksShown, foldersOf, entryRows, saveMark, sizeMark, footLine, leftFoot, moveNote } from '../src/loreLibraryScreens.js';
import * as B from '../src/lorebooks.js';
import { setLinked, placesOf, attachedTo } from '../src/lorebookLinks.js';
import { makeWorld, addCampaign, addStory } from '../src/model.js';
import { emptyLibrary, addCharacter, updateCharacter } from '../src/library.js';

let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function eldBook() {
    let book = B.makeBook('Eld <lore>');
    book = B.addEntry(book, { title: 'The <Eld>', keys: ['Eld', 'Eldish'], content: 'An old kingdom.' }).book;
    book = B.addEntry(book, { content: 'It always rains.', always: true, enabled: false }).book;
    book = B.addEntry(book, { title: 'Orphan', content: 'Never comes up.' }).book;
    return book;
}
const lore = (over = {}) => ({ index: [], failed: false, book: null, bookGone: false, bookNote: null, feeds: true, folded: {}, moved: null, view: { find: '', show: 'all', entryFind: '', sort: 'book' }, places: null, used: null, missed: 0, save: '', ...over });

/** A world with a campaign and a story in it, a character, and what the Lorebooks tab makes of where three books are attached. */
function attached() {
    const worldBook = B.makeBook('World book');
    const campBook = B.makeBook('Campaign <book>');
    const spare = B.makeBook('Spare');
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
    assert.match(html, /dwe-tab-here" aria-current="page">Lorebooks/);
    assert.match(html, /SillyTavern has no lorebooks yet\. Make one below\./);
    assert.match(renderScreen({ level: 'worlds' }, { worlds: [] }), /data-route="{&quot;level&quot;:&quot;lorebooks&quot;}">Lorebooks/);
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
    assert.match(list, /data-action="add-open"[^>]*>\+ Lorebook/);
    assert.doesNotMatch(list, /lore-import|>Import</, 'there is nothing to import: the books are SillyTavern\'s own');
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: state, ui: { adding: true } }), /data-action="book-add"/);

    const open = renderScreen({ level: 'lorebook', bookId: book.id }, { lore: state });
    assert.equal(depth(open), '2');
    assert.match(open, /dwe-lore-row dwe-lore-row-here" data-depth="0">\s*<button[^>]*aria-current="true">[\s\S]*Eld &lt;lore&gt;/, 'the open book is marked in the list');
    assert.match(open, /<h2 class="dwe-lore-name">Eld &lt;lore&gt;<\/h2>/);
    assert.match(open, /Pick an entry to read or change it\./);

    const entry = renderScreen({ level: 'lore-entry', bookId: book.id, entryId: book.entries[0].id }, { lore: state });
    assert.equal(depth(entry), '3');
    assert.match(entry, /data-lore-part="entry-name">The &lt;Eld&gt;<\/h2>/);
    assert.match(entry, /data-action="entry-save"/);
    assert.ok(!entry.includes('<lore>') && !entry.includes('<Eld>'), 'names are escaped');

    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore({ index: null }) }), /Loading…/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore({ index: null, failed: true }) }), /SillyTavern&#39;s lorebooks could not be listed/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore({ feeds: false }) }), /too old to be handed a chapter&#39;s lorebooks/);
    assert.ok(!renderScreen({ level: 'lorebooks' }, { lore: lore({ feeds: null }) }).includes('too old'), 'outside SillyTavern there is nothing to warn about');
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: state, ui: { error: 'This lorebook is full.' } }), /dwe-lore-notes"><p class="dwe-error" role="alert">This lorebook is full\./);
});

test('the list is folders by where a book is attached; each book wears small tags; the list narrows to a name or to attached or not', () => {
    const d = attached();
    const shape = (state) => foldersOf(state).map(f => [f.kind, f.name, f.depth, f.shut, f.total, f.rows.map(r => r.name)]);
    assert.deepEqual(shape(d.state), [
        ['world', 'The Eld', 0, false, 2, ['World book']],
        ['campaign', 'Bloodwine', 1, false, 1, ['Campaign <book>']],
        ['story', 'Vael', 2, false, 1, ['Campaign <book>']],
        ['characters', 'Characters', 0, false, 1, ['Campaign <book>']],
        ['loose', 'Not attached', 0, true, 1, ['Spare']],
    ], 'a world with its campaigns and stories inside, then Characters, then Not attached; a book attached in three places is in all three; a world counts what is under it');
    assert.equal(foldersOf(lore({ index: d.state.index })), null, 'no folders are guessed at while the worlds are still being read');
    assert.deepEqual(booksShown(d.state), ['World book', 'Campaign <book>'], 'each book once, top to bottom; a shut folder\'s books are not in a Shift-click\'s run');
    assert.deepEqual(shape(lore({ index: d.state.index, places: placesOf([], null), used: new Map() })), [['loose', 'Not attached', 0, false, 3, ['Campaign <book>', 'Spare', 'World book']]], 'with nothing attached yet, Not attached is open: it is the whole list');

    assert.deepEqual(foldersOf({ ...d.state, book: { id: 'Spare' } }).map(f => [f.name, f.shut]).pop(), ['Not attached', false], 'Not attached is open while it holds the book that is open, so a book just made is seen in the list');
    assert.deepEqual(foldersOf({ ...d.state, book: { id: 'Spare' }, folded: { loose: true } }).map(f => [f.name, f.shut]).pop(), ['Not attached', true], 'unless the person shut it');

    // Folders fold. One inside a shut folder is not listed; what is being looked for is never hidden in a shut one.
    const shut = { ...d.state, folded: { [d.world.id]: true, loose: false } };
    assert.deepEqual(foldersOf(shut).map(f => [f.name, f.shut]), [['The Eld', true], ['Characters', false], ['Not attached', false]]);
    assert.deepEqual(foldersOf({ ...shut, view: { ...shut.view, find: 'world' } }).map(f => [f.name, f.shut]), [['The Eld', false]]);

    const open = { ...d.state, folded: { loose: false } };
    const rows = bookRows(open, { level: 'lorebooks' });
    assert.match(rows, new RegExp(`<li class="dwe-lore-folder dwe-lore-folder-world" data-depth="0">\\s*<button type="button" class="dwe-lore-folder-btn" data-action="lore-fold" data-id="${d.world.id}" data-folded="0" aria-expanded="true"[^>]*>[\\s\\S]*?<span class="dwe-lore-tag-kind">World</span><span class="dwe-lore-folder-name">The Eld</span><span class="dwe-lore-row-count" title="2 lorebooks">2</span>`));
    assert.match(rows, /dwe-lore-folder-campaign" data-depth="1">[\s\S]*dwe-lore-folder-story" data-depth="2">[\s\S]*dwe-lore-folder-characters" data-depth="0">[\s\S]*dwe-lore-folder-loose" data-depth="0">/);
    assert.match(bookRows(d.state, {}), /data-id="loose" data-folded="1" aria-expanded="false" title="Open this folder"/);
    const row = (name) => rows.split('<li').find(r => r.includes(`dwe-lore-row-name">${name}<`)) || '';
    assert.match(row('World book'), /^ class="dwe-lore-row" data-depth="1">/, 'a book sits one step inside its folder');
    assert.match(row('World book'), /dwe-lore-tag-world" title="World: The Eld"><span class="dwe-lore-tag-kind">World<\/span> The Eld/);
    assert.match(row('Campaign &lt;book&gt;'), /Campaign<\/span> Bloodwine[\s\S]*title="Story: Vael, in The Eld › Bloodwine"[\s\S]*Character<\/span> Mara/);
    assert.match(row('Spare'), /dwe-lore-tag-none">Not attached/);
    assert.match(row('World book'), /dwe-lore-row-count" title="0 entries">0</, 'a book that has been read shows how many entries it has');
    const unread = { ...open, index: open.index.map(b => B.unreadLine(b.id)) };
    assert.doesNotMatch(bookRows(unread, {}).split('<li').find(r => r.includes('dwe-lore-row-name">World book<')), /dwe-lore-row-count/, 'and one that has not been read yet shows none, rather than a guess');
    assert.ok(!bookRows(lore({ index: d.state.index }), {}).includes('dwe-lore-tag'), 'no tags either while the worlds are still being read');

    const names = (state) => [...bookRows(state, {}).matchAll(/dwe-lore-row-name">([^<]*)</g)].map(m => m[1]);
    const view = (over) => ({ ...open, view: { ...open.view, ...over } });
    assert.deepEqual(names(open), ['World book', 'Campaign &lt;book&gt;', 'Campaign &lt;book&gt;', 'Campaign &lt;book&gt;', 'Spare']);
    assert.deepEqual(names(lore({ index: d.state.index })), ['Campaign &lt;book&gt;', 'Spare', 'World book'], 'before the folders are known: by name');
    assert.deepEqual(names(view({ show: 'used' })), ['World book', 'Campaign &lt;book&gt;', 'Campaign &lt;book&gt;', 'Campaign &lt;book&gt;']);
    assert.deepEqual(names({ ...d.state, view: { ...d.state.view, show: 'unused' } }), ['Spare'], 'asked for, so shown though its folder was shut');
    assert.deepEqual(names(view({ find: ' BOOK world ' })), ['World book'], 'every word typed, in any order and case');
    assert.match(bookRows(view({ find: 'dragons' }), {}), /No lorebook matches/);

    // A link to a book SillyTavern no longer has: listed where it is linked, marked, and not something to tick.
    const lostWorld = setLinked(d.world, [], ['World book', 'Renamed away'], 9);
    const lostPlaces = placesOf([lostWorld], d.lib);
    const lost = { ...open, places: lostPlaces, used: attachedTo(lostPlaces) };
    const gone = bookRows(lost, {}).split('<li').find(r => r.includes('Renamed away'));
    assert.match(gone, /^ class="dwe-lore-row dwe-lore-row-missing" data-depth="1">\s*<button type="button" class="dwe-lore-row-open dwe-lore-gone" data-action="go" data-route="{&quot;level&quot;:&quot;lorebook&quot;,&quot;bookId&quot;:&quot;Renamed away&quot;}"[\s\S]*dwe-lore-tag-gone">Not found in SillyTavern</);
    assert.doesNotMatch(gone, /data-pick=/);
    assert.deepEqual(booksShown(lost).includes('Renamed away'), false);
    assert.match(bookRows({ ...lost, picking: true, picked: [] }, {}).split('<li').find(r => r.includes('Renamed away')), /dwe-lore-gone"[^>]* disabled/);

    let big = makeWorld('Big', 1, rnd);
    for (const name of ['One', 'Two', 'Three', 'Four']) { const c = addCampaign(big, name, 2, rnd); big = setLinked(c.world, [c.campaign.id], ['Spare'], 3); }
    big = setLinked(big, [], ['Spare'], 4);
    const bigPlaces = placesOf([big], null);
    assert.match(bookRows(lore({ index: [B.unreadLine('Spare')], places: bigPlaces, used: attachedTo(bigPlaces) }), {}), /\+2 more/, 'a book attached to many places shows the first three');

    const screen = renderScreen({ level: 'lorebooks' }, { lore: view({ show: 'used' }) });
    assert.match(screen, /data-show="used" aria-pressed="true">Attached/);
    assert.match(screen, /data-show="all" aria-pressed="false">All/);
    assert.match(footLine(d.state), /^<span>3 lorebooks<\/span><span>2 attached<\/span><span>1 not attached<\/span>$/);
    assert.match(footLine(lost), /<span>1 linked book not found<\/span>/);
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
    assert.match(at({ bookEditing: true }), /The book is renamed in SillyTavern too, and everything it is attached to here follows\./);
    assert.match(at({ confirming: book.id }), /Delete "Campaign &lt;book&gt;" and its 0 entries\? This is SillyTavern's own book, so it is gone from SillyTavern too\.[\s\S]*book-delete-yes/);
    assert.match(html, /dwe-lore-says">SillyTavern&#39;s own lorebook: what you change here is changed there\.<\/p>/);
    assert.match(at({}, { bookNote: { on: true, limited: 2 } }), /dwe-lore-says">[^<]*It is also switched on in SillyTavern&#39;s own list, so SillyTavern uses it in every chat, attached here or not\. 2 entries are tied to certain SillyTavern characters\. SillyTavern applies that tie itself, so in a chapter they stay silent\./);
    assert.match(at({}, { book: { ...book, canonOf: 's_abcd123456' } }), /dwe-lore-says">A story&#39;s Canon book: memory writes it as the story is played\./);
    assert.match(at({}, { book: { ...book, about: 'My <note>' } }), /dwe-lore-about">My &lt;note&gt;</);
    assert.match(renderScreen({ level: 'lorebook', bookId: book.id }, { lore: d.state }), /Loading…/);
    assert.ok(!renderScreen({ level: 'lorebook', bookId: 'Another book' }, { lore: { ...d.state, book } }).includes('dwe-lore-name'), 'the last book is never shown under another book\'s address');

    // A name that is linked but that SillyTavern has no book for: where it is linked, and the two things to do about it.
    const goneAt = (ui) => renderScreen({ level: 'lorebook', bookId: book.id }, { lore: { ...d.state, index: d.state.index.filter(b => b.id !== book.id), bookGone: true }, ui });
    const gone = goneAt();
    assert.match(gone, /<h2 class="dwe-lore-name">Campaign &lt;book&gt;<\/h2>[\s\S]*SillyTavern has no lorebook of this name any more: it was renamed or deleted there\./);
    assert.match(gone, /Attached to<\/span>[\s\S]*dwe-lore-tag-campaign/, 'it still says what links it');
    assert.match(gone, /data-action="links-repoint" data-id="Campaign &lt;book&gt;"[\s\S]*<select class="dwe-input" name="to"><option value="">Choose a lorebook<\/option><option value="Spare">Spare<\/option><option value="World book">World book<\/option><\/select>[\s\S]*Point the links there/);
    assert.match(gone, /data-action="delete-ask" data-id="gone:Campaign &lt;book&gt;">Remove the links</);
    assert.match(goneAt({ confirming: `gone:${book.id}` }), /Take "Campaign &lt;book&gt;" off everything that names it\?[\s\S]*data-action="links-drop-yes" data-id="Campaign &lt;book&gt;">Remove the links</, 'removing asks first');
    assert.match(renderScreen({ level: 'lorebook', bookId: 'Never heard of' }, { lore: { ...d.state, bookGone: true } }), /SillyTavern has no lorebook called "Never heard of"\./);
});

test('several books are ticked in the list, and one list of places attaches or detaches them all', () => {
    const made = attached();
    const { world, campaign, story, mara, worldBook, campBook, spare } = made;
    const state = { ...made.state, folded: { loose: false } };    // every folder open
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
    assert.equal((none.match(/role="checkbox" aria-checked="false" data-action="lore-pick"/g) || []).length, 5, 'one for each place a book is listed');
    assert.doesNotMatch(none, /data-pick=|data-action="go" data-route="[^"]*lorebook&quot;/, 'a tap ticks; it does not open the book');
    assert.match(none, /Tick the lorebooks you want<\/span>/);
    assert.match(none, /data-action="bulk-open" data-mode="attach" disabled>Attach<[\s\S]*data-mode="detach" disabled>Detach</);
    assert.match(none, /Tick the lorebooks you want, then press Attach or Detach under the list\./);
    assert.doesNotMatch(none, /add-open|lore-import|lore-select/, 'the bar takes the place of the buttons that make a book');

    const picked = { ...state, picking: true, picked: [campBook.id, spare.id] };
    const rows = bookRows(picked, { level: 'lorebooks' });
    assert.match(rows, /dwe-lore-row-picked" data-depth="2">\s*<button[^>]*aria-checked="true" data-action="lore-pick" data-id="Campaign &lt;book&gt;"/);
    assert.equal((rows.match(/dwe-lore-row-picked/g) || []).length, 4, 'a ticked book is ticked in every folder it is in');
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
    assert.match(off, /Only what has at least one of them is listed\. The lorebooks themselves stay in SillyTavern\./);
    assert.match(off, /class="dwe-btn dwe-btn-main">Detach</);
    const nothing = renderScreen({ level: 'lorebooks' }, { lore: { ...picked, picked: [spare.id] }, ui: { bulk: 'detach' } });
    assert.match(nothing, /This lorebook is not attached to anything, so there is nothing to detach\./);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: { ...state, picking: true, picked: [spare.id, 'Gone book'] }, ui: { bulk: 'detach' } }), /Detach 1 lorebook</, 'a ticked book that is no longer in the library is not counted');
    assert.doesNotMatch(nothing, /data-action="bulk-save"/);

    // The list of places only shows while books are ticked, waits for the worlds to be read, and what was done is said once.
    assert.equal(depth(renderScreen({ level: 'lorebooks' }, { lore: state, ui: { bulk: 'attach' } })), '1');
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: { ...picked, places: null }, ui: { bulk: 'attach' } }), /Reading the worlds and characters/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: { ...state, said: 'Attached 2 lorebooks to 1 place.' } }), /dwe-lore-said" role="status"><span class="dwe-saved">Attached 2 lorebooks to 1 place\.</);

    // With a book open, its entries give way to the list of places and come back when it closes.
    const book = B.makeBook('World book');
    const open = renderScreen({ level: 'lorebook', bookId: worldBook.id }, { lore: { ...picked, book }, ui: { bulk: 'attach' } });
    assert.match(open, /Attach 2 lorebooks/);
    assert.doesNotMatch(open, /data-action="entry-add"/);
    assert.match(renderScreen({ level: 'lorebook', bookId: worldBook.id }, { lore: { ...picked, book } }), /data-action="entry-add"/);
});

test('a book\'s entries are rows with a switch, a mark for how each comes up, its size and its place; found and sorted', () => {
    let book = eldBook();
    book = B.updateEntry(book, book.entries[0].id, { place: 'depth', depth: 2, order: 300 });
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
    assert.match(entryRows(lore({ book: B.makeBook('Empty') }), {}), /No entries yet\./);

    const screen = renderScreen({ level: 'lorebook', bookId: book.id }, { lore: { ...state, view: { ...state.view, entryFind: 'rains', sort: 'size' } } });
    assert.match(screen, /data-lore-input="entry-find" value="rains"/);
    assert.match(screen, /<option value="size" selected>Biggest first/);
    assert.match(screen, /data-action="entry-add"[^>]*>\+ New entry/);
    assert.match(screen, /data-lore-part="entries" data-keep-scroll="lore-entries-Eld &lt;lore&gt;"/, 'the rows keep their place through a redraw, and start at the top for another book');

    let big = B.makeBook('Big');
    for (let i = 0; i < MAX_ROWS + 5; i++) big = B.addEntry(big, { title: `Entry ${i}` }).book;
    assert.match(entryRows(lore({ book: big }), {}), new RegExp(`Showing the first ${MAX_ROWS} of ${MAX_ROWS + 5}`));
});

test('an entry shows every field, says how it stands, and lists the SillyTavern settings kept with it', () => {
    let book = eldBook();
    book = B.updateEntry(book, book.entries[0].id, { alsoKeys: ['king'], alsoRule: 'all', place: 'depth', depth: 2, role: 'user', order: 7, more: { probability: 40, sticky: 3, caseSensitive: true, triggers: ['normal', 'swipe'] } });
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
    assert.match(html, /Other settings, set in SillyTavern \(4\)[\s\S]*These are changed in SillyTavern's own World Info editor, and are in force:[\s\S]*Chance of coming up \(%\): 40[\s\S]*Capital letters matter: yes[\s\S]*Stays for this many messages: 3[\s\S]*Only for these kinds of reply: normal, swipe/);
    assert.ok(!html.includes('A named outlet'), 'the outlet place is only offered to an entry that came with it');
    assert.ok(!/name="title"[^>]*autofocus/.test(html), 'an entry with something in it is not jumped into');
    assert.match(renderScreen({ level: 'lore-entry', bookId: book.id, entryId: e.id }, { lore: lore({ book: B.updateEntry(book, e.id, { place: 'outlet' }) }) }), /<option value="outlet" selected>/);
    assert.match(at(e.id, {}, { confirming: e.id }), /Delete this entry[\s\S]*entry-delete-yes/);

    const rain = at(book.entries[1].id);
    assert.match(rain, /<option value="always" selected>Always, with every reply/);
    assert.match(rain, /Switched off: the AI is not told this entry/);
    assert.ok(!rain.includes('Other settings, set in SillyTavern'), 'none set, nothing to fold away');

    assert.match(html, /data-lore-part="save"><span class="dwe-item-meta">Changes are saved as you make them\./);
    assert.match(saveMark({ save: 'saving' }), /Saving…/);
    assert.match(saveMark({ save: 'saved' }), /class="dwe-saved" role="status">Saved/);
    assert.match(saveMark({ save: 'failed' }), /Not saved yet\.[\s\S]*<button type="submit" class="dwe-btn">Try again/);
    assert.equal(sizeMark({ content: 'x' }), 'About 1 token');

    const blank = B.addEntry(book, {});
    assert.match(renderScreen({ level: 'lore-entry', bookId: book.id, entryId: blank.entry.id }, { lore: lore({ book: blank.book }) }), /name="title"[^>]*autofocus/, 'a new, empty entry starts in its title');
    assert.match(at('le_gone0000'), /That entry is no longer in this lorebook/);
});

test('there is no import screen any more, and the move of the old library is said over the panels until it is put away', () => {
    assert.doesNotMatch(renderScreen({ level: 'lore-import' }, { lore: lore() }), /Looking for SillyTavern lorebooks|lore-import-run/);
    const moved = (over) => ({ done: true, at: 5, seen: false, report: [], books: 0, links: 0, dropped: 0, unread: 0, failed: '', running: false, backup: true, ...over });
    assert.equal(moveNote(null), '');
    assert.equal(moveNote(moved({})), '', 'there never was an old library: nothing to say');
    assert.match(moveNote(moved({ running: true, done: false })), /Moving the lorebooks Dooms World Engine kept to SillyTavern…/);
    const report = [
        { old: 'Eld <Lore>', did: 'linked', name: 'Eld <Lore>', why: '', note: true },
        { old: 'Roxy Book', did: 'written', name: 'Roxy Book (from DWE)', why: 'changed', note: false },
        { old: 'House rules', did: 'written', name: 'House rules', why: 'own', note: false },
        { old: 'Lost original', did: 'written', name: 'Lost original', why: 'gone', note: false },
        { old: '', did: 'unreadable', name: '', why: '', note: false },
    ];
    const note = moveNote(moved({ report, books: 5, links: 7, dropped: 2 }));
    assert.match(note, /<strong>Your lorebooks are SillyTavern's own now\.<\/strong> Dooms World Engine no longer keeps copies: of the 5 books it kept, 1 was an unchanged copy and now links to SillyTavern's own book\. 3 were written to SillyTavern as books of their own\. 2 links to books that were already gone were taken away\. Everything that was attached is still attached\./);
    assert.match(note, /<li>&quot;Eld &lt;Lore&gt;&quot; was an unchanged copy, so everything now uses SillyTavern&#39;s own &quot;Eld &lt;Lore&gt;&quot;\. The note you kept on the copy was not carried over\.<\/li>/);
    assert.match(note, /<li>&quot;Roxy Book&quot; had been changed here, so it is in SillyTavern as &quot;Roxy Book \(from DWE\)&quot;\. SillyTavern&#39;s own book was left as it is\.<\/li>/);
    assert.match(note, /<li>&quot;House rules&quot; was made here, and is in SillyTavern as &quot;House rules&quot;\.<\/li>/);
    assert.match(note, /<li>&quot;Lost original&quot; was a copy of a book SillyTavern no longer has, so it is in SillyTavern again as &quot;Lost original&quot;\.<\/li>/);
    assert.match(note, /<li>One book&#39;s file could not be read, and was left out\./);
    assert.match(note, /The old files are kept as a backup until you remove them in Settings, under Your data\.[\s\S]*data-action="lore-move-seen">Got it</);
    assert.doesNotMatch(note, /lore-move-again/);
    assert.match(moveNote(moved({ report: report.slice(0, 1), books: 1 })), /of the 1 book it kept, It was an unchanged copy and now links to SillyTavern's own book\./);
    assert.match(moveNote(moved({ report: report.slice(0, 1), books: 1, done: false, unread: 1 })), /1 world could not be read, so its lorebook links are not moved yet\.[\s\S]*lore-move-again/);
    assert.match(moveNote(moved({ done: false, failed: 'The lorebooks kept in Dooms World Engine could not all be moved to SillyTavern.' })), /role="alert">The lorebooks kept in Dooms World Engine could not all be moved to SillyTavern\. Nothing was lost: the old files are untouched, and what was already moved is not moved twice\.[\s\S]*data-action="lore-move-again">Try again</);
    assert.equal(moveNote(moved({ report: [], books: 5, seen: true })), '', 'put away: not said again');
    const screen = renderScreen({ level: 'lorebooks' }, { lore: lore({ moved: moved({ report, books: 5 }) }) });
    assert.match(screen, /dwe-lore-notes"><div class="dwe-lore-move" role="status">/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore({ index: null, moved: moved({ running: true, done: false }) }) }), /dwe-empty">Moving the lorebooks Dooms World Engine kept to SillyTavern…/);
});

test('a world, campaign and story each show their own books and the ones shared from above, as layers', () => {
    const a = B.makeBook('World book');
    const b = B.makeBook('Story <book>');
    let world = makeWorld('The Eld', 1, rnd);
    const c = addCampaign(world, 'Bloodwine', 2, rnd);
    const s = addStory(c.world, c.campaign.id, 'Mara', 3, rnd);
    world = setLinked(s.world, [], [a.id, 'Deleted book'], 4);
    world = setLinked(world, [c.campaign.id, s.story.id], [b.id], 5);
    const state = lore({ index: [B.indexEntryOf(a), B.indexEntryOf(b)] });
    const at = (route, ui) => renderScreen(route, { world, lore: state, ui });
    const w = at({ level: 'world', worldId: world.id });
    assert.match(w, /Shared by every campaign in this world\./);
    assert.match(w, /dwe-lore-row">\s*<button[^>]*data-route="{&quot;level&quot;:&quot;lorebook&quot;[^>]*>[\s\S]*World book[\s\S]*dwe-lore-tag-own">This world</);
    assert.match(w, /dwe-lore-row dwe-lore-row-missing">[\s\S]*Deleted book[\s\S]*dwe-lore-tag-gone">Not found in SillyTavern</);
    assert.match(w, /1 attached book is not in SillyTavern any more \(renamed or deleted there\), and is not used until its link points at a book again\. Open it to do that\./);
    assert.match(at({ level: 'world', worldId: world.id }, { linking: true }), /name="books" value="Deleted book" checked> <span>Deleted book <span class="dwe-item-meta">Not found in SillyTavern\. Untick it to drop the link\./, 'saving the list never drops a link nobody chose to drop');
    assert.match(w, /data-action="links-open">Choose lorebooks/);
    const camp = at({ level: 'campaign', worldId: world.id, campaignId: c.campaign.id });
    assert.match(camp, /On top of what the world shares[^<]*None of its own yet\.[\s\S]*dwe-links-shared">[\s\S]*World book[\s\S]*dwe-lore-tag-none">From the world</);
    const story = at({ level: 'story', worldId: world.id, campaignId: c.campaign.id, storyId: s.story.id });
    assert.match(story, /From the world<[\s\S]*Story &lt;book&gt;[\s\S]*dwe-lore-tag-own">This story</, 'what comes from above is listed first, then its own');
    const pick = at({ level: 'story', worldId: world.id, campaignId: c.campaign.id, storyId: s.story.id }, { linking: true });
    assert.match(pick, /data-action="links-save"/);
    assert.match(pick, /name="books" value="Story &lt;book&gt;" checked/);
    assert.match(pick, new RegExp(`name="books" value="${a.id}"> <span>World book <span class="dwe-item-meta">0 entries · already shared by the world`));
    assert.ok(!pick.includes('pick-find'), 'a short library needs no find box');
    const many = lore({ index: Array.from({ length: 9 }, (_, i) => B.indexEntryOf(B.makeBook(`Book ${i}`))) });
    assert.match(renderScreen({ level: 'world', worldId: world.id }, { world, lore: many, ui: { linking: true } }), /data-lore-input="pick-find"[\s\S]*data-find="book 0"/);
    const bare = makeWorld('Bare', 1, rnd);
    const none = renderScreen({ level: 'world', worldId: bare.id }, { world: bare, lore: lore(), ui: { linking: true } });
    assert.match(none, /SillyTavern has no lorebooks yet\. Make one in the Lorebooks tab, or in SillyTavern's own World Info\.[\s\S]*Go to Lorebooks[\s\S]*links-cancel/);
    assert.match(renderScreen({ level: 'world', worldId: world.id }, { world, lore: lore(), ui: { linking: true } }), /data-action="links-save"[\s\S]*value="World book" checked>[\s\S]*value="Deleted book" checked>/, 'with no books left at all, the links that lead nowhere can still be unticked');
    assert.match(renderScreen({ level: 'world', worldId: world.id }, { world, lore: lore({ index: null }) }), /Loading lorebooks…/);
    assert.ok(!renderScreen({ level: 'world', worldId: world.id }, { world }).includes('Lorebooks</h2>'), 'with no lorebook library there is no block');
});

test('a character has a Lorebooks tab for books of their own', () => {
    const a = B.makeBook('Roxy Book');
    let lib = addCharacter(emptyLibrary(), { name: 'Roxy', kind: 'npc' }, 1, rnd);
    const id = lib.character.id;
    lib = updateCharacter(lib.library, id, { lorebooks: [a.id], imported: { from: 'des', key: 'npc:roxy', name: 'Roxy', lorebook: 'Roxy Book' } }, 2);
    const page = (state) => renderScreen({ level: 'character', characterId: id, tab: 'lorebooks' }, { library: lib, lore: state });
    const html = page(lore({ index: [B.indexEntryOf(a)] }));
    assert.match(html, /dwe-tab-here" aria-current="page">Lorebooks/);
    assert.match(html, /data-action="char-books-save"/);
    assert.match(html, /They go with Roxy into every chapter they are in, whatever the world or campaign, unless a campaign's version of them has books of its own\./);
    assert.match(html, new RegExp(`name="books" value="${a.id}" checked`));
    assert.match(html, /In DES their lorebook was "Roxy Book"\.<\/p>/);
    assert.ok(!html.includes('Until chapters have a cast'), 'an NPC in the scene brings their books now, so no note says otherwise');
    assert.match(page(lore()), /name="books" value="Roxy Book" checked> <span>Roxy Book <span class="dwe-item-meta">Not found in SillyTavern\. Untick it to drop the link\./, 'a link to a book SillyTavern no longer has is shown, not silently dropped');
    assert.match(page(lore({ index: null })), /Loading lorebooks…/);
    const bare = updateCharacter(lib, id, { lorebooks: [] }, 3);
    const barePage = (state) => renderScreen({ level: 'character', characterId: id, tab: 'lorebooks' }, { library: bare, lore: state });
    assert.match(barePage(lore({ index: [B.indexEntryOf(a)] })), /In DES their lorebook was "Roxy Book"\. It is in the list below; tick it to attach it\./);
    assert.match(barePage(lore({ index: [B.unreadLine('Other')] })), /In DES their lorebook was "Roxy Book"\. SillyTavern has no book of that name now\./);
    assert.match(barePage(lore()), /SillyTavern has no lorebooks yet/);
    assert.match(renderScreen({ level: 'character', characterId: id }, { library: lib }), /data-route="[^"]*lorebooks[^"]*">Lorebooks<\/button>/);
});
