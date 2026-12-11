import test from 'node:test';
import assert from 'node:assert/strict';
import { renderScreen } from '../src/screens.js';
import { MAX_ROWS } from '../src/lorebookScreens.js';
import * as B from '../src/lorebooks.js';
import { setLinked } from '../src/lorebookLinks.js';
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
const lore = (over = {}) => ({ index: [], failed: false, book: null, bookGone: false, imp: null, feeds: true, ...over });

test('the three libraries sit side by side as tabs', () => {
    const html = renderScreen({ level: 'lorebooks' }, { lore: lore() });
    assert.match(html, /dwe-tab-here" aria-current="page">Lorebooks/);
    assert.match(html, /No lorebooks yet/);
    assert.match(renderScreen({ level: 'worlds' }, { worlds: [] }), /data-route="{&quot;level&quot;:&quot;lorebooks&quot;}">Lorebooks/);
});

test('the list shows each book with what is in it, and says when it cannot load or cannot be used', () => {
    const book = eldBook();
    const html = renderScreen({ level: 'lorebooks' }, { lore: lore({ index: [{ ...B.indexEntryOf(book), from: 'Eld Lore' }] }) });
    assert.match(html, /Eld &lt;lore&gt;/);
    assert.ok(!html.includes('<lore>'), 'names are escaped');
    assert.match(html, /3 entries · 1 switched off · copied from SillyTavern/);
    assert.match(html, /\+ New lorebook/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore(), ui: { adding: true } }), /data-action="book-add"/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore({ index: null }) }), /Loading…/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore({ index: null, failed: true }) }), /could not be loaded/);
    assert.match(renderScreen({ level: 'lorebooks' }, { lore: lore({ feeds: false }) }), /too old to take lorebooks/);
    assert.ok(!renderScreen({ level: 'lorebooks' }, { lore: lore({ feeds: null }) }).includes('too old'), 'outside SillyTavern there is nothing to warn about');
});

test('a book page lists its entries, finds among them, and asks before deleting', () => {
    const book = eldBook();
    const route = { level: 'lorebook', bookId: book.id };
    const html = renderScreen(route, { lore: lore({ book }) });
    assert.match(html, /The &lt;Eld&gt;<\/span><span class="dwe-item-meta">Keywords: Eld, Eldish/);
    assert.match(html, /dwe-item-off[\s\S]*It always rains\.<\/span><span class="dwe-item-meta">Always on · Switched off/);
    assert.match(html, /Orphan<\/span><span class="dwe-item-meta">No keywords yet, so it never comes up/);
    assert.match(html, /\+ New entry/);
    assert.ok(!html.includes('entries-find'), 'a short book needs no search');
    const found = renderScreen({ ...route, q: 'rains' }, { lore: lore({ book }) });
    assert.match(found, /value="rains"/);
    assert.ok(found.includes('It always rains.') && !found.includes('Orphan'));
    assert.match(renderScreen({ ...route, q: 'dragons' }, { lore: lore({ book }) }), /Nothing in this book matches &quot;dragons&quot;/);
    assert.match(renderScreen(route, { lore: lore({ book }), ui: { confirming: book.id } }), /Delete "Eld &lt;lore&gt;" and its 3 entries\?[\s\S]*book-delete-yes/);
    assert.match(renderScreen(route, { lore: lore({ book: { ...book, imported: { from: 'st', name: 'Eld "Lore"', at: 1 } } }) }), /Copied from the SillyTavern lorebook "Eld &quot;Lore&quot;"/);
    assert.match(renderScreen(route, { lore: lore() }), /Loading…/);
    assert.match(renderScreen(route, { lore: lore({ bookGone: true }) }), /no longer in the library/);
    assert.match(renderScreen({ level: 'lorebook', bookId: 'lb_other0000' }, { lore: lore({ book }) }), /Loading…/, 'the last book is never shown under another book\'s address');

    let big = B.makeBook('Big', 1, rnd);
    for (let i = 0; i < MAX_ROWS + 5; i++) big = B.addEntry(big, { title: `Entry ${i}` }, 2, rnd).book;
    const long = renderScreen({ level: 'lorebook', bookId: big.id }, { lore: lore({ book: big }) });
    assert.match(long, new RegExp(`Showing the first ${MAX_ROWS} of ${MAX_ROWS + 5}`));
    assert.match(long, /entries-find/);
});

test('an entry page shows every field, and the SillyTavern settings kept with it', () => {
    let book = eldBook();
    book = B.updateEntry(book, book.entries[0].id, { alsoKeys: ['king'], alsoRule: 'all', place: 'depth', depth: 2, role: 'user', order: 7, more: { probability: 40, sticky: 3, caseSensitive: true, triggers: ['normal', 'swipe'] } }, 5);
    const e = book.entries[0];
    const html = renderScreen({ level: 'lore-entry', bookId: book.id, entryId: e.id }, { lore: lore({ book }) });
    assert.match(html, /name="title"[^>]*value="The &lt;Eld&gt;"/);
    assert.match(html, /name="keys"[^>]*value="Eld, Eldish"/);
    assert.match(html, /name="content"[^>]*>An old kingdom\.<\/textarea>/);
    assert.match(html, /name="enabled" checked/);
    assert.ok(!/name="always" checked/.test(html));
    assert.match(html, /<details class="dwe-more" open>/);
    assert.match(html, /<option value="all" selected>all of these/);
    assert.match(html, /<option value="depth" selected>/);
    assert.match(html, /<option value="user" selected>You/);
    assert.match(html, /name="order"[^>]*value="7"/);
    assert.match(html, /Chance of coming up \(%\): 40[\s\S]*Capital letters matter: yes[\s\S]*Stays for this many messages: 3[\s\S]*Only for these kinds of reply: normal, swipe/);
    assert.ok(!html.includes('A named outlet'), 'the outlet place is only offered to an entry that came with it');
    assert.match(renderScreen({ level: 'lore-entry', bookId: book.id, entryId: e.id }, { lore: lore({ book: B.updateEntry(book, e.id, { place: 'outlet' }, 6) }) }), /<option value="outlet" selected>/);
    assert.match(renderScreen({ level: 'lore-entry', bookId: book.id, entryId: e.id }, { lore: lore({ book }), ui: { confirming: e.id } }), /Delete this entry[\s\S]*entry-delete-yes/);

    const fresh = renderScreen({ level: 'lore-entry', bookId: book.id, entryId: 'new' }, { lore: lore({ book }) });
    assert.match(fresh, /New entry[\s\S]*data-action="entry-save" data-id="new"[\s\S]*Add entry/);
    assert.match(fresh, /<details class="dwe-more">/, 'the extra settings stay folded until they matter');
    assert.ok(!fresh.includes('Delete entry'));
    assert.match(renderScreen({ level: 'lore-entry', bookId: book.id, entryId: 'le_gone0000' }, { lore: lore({ book }) }), /That entry is no longer in this lorebook/);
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

test('a world, campaign and story each show the books they link to and the ones they get from above', () => {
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
    assert.match(w, /class="dwe-chip"[^>]*>World book<\/button>/);
    assert.match(w, /1 linked book is no longer in the library\./);
    assert.match(w, /data-action="links-open">Choose lorebooks/);
    const camp = at({ level: 'campaign', worldId: world.id, campaignId: c.campaign.id });
    assert.match(camp, /None linked here yet\.[\s\S]*From the world: World book\./);
    const story = at({ level: 'story', worldId: world.id, campaignId: c.campaign.id, storyId: s.story.id });
    assert.match(story, /class="dwe-chip"[^>]*>Story &lt;book&gt;<\/button>[\s\S]*From the world: World book\./);
    const pick = at({ level: 'story', worldId: world.id, campaignId: c.campaign.id, storyId: s.story.id }, { linking: true });
    assert.match(pick, /data-action="links-save"/);
    assert.match(pick, new RegExp(`name="books" value="${b.id}" checked`));
    assert.match(pick, new RegExp(`name="books" value="${a.id}">`));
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
    assert.match(html, new RegExp(`name="books" value="${a.id}" checked`));
    assert.match(html, /In DES their lorebook was "Roxy Book"\.<\/p>/);
    assert.match(html, /Until chapters have a cast/, 'an NPC is told its book needs a link elsewhere for now');
    assert.match(page(lore({ index: [B.indexEntryOf(a)] })), /It is not in the library yet; Import from SillyTavern/);
    assert.match(page(lore()), /The lorebook library is empty/);
    assert.match(page(lore({ index: null })), /Loading lorebooks…/);
    assert.match(renderScreen({ level: 'character', characterId: id }, { library: lib }), /data-route="[^"]*lorebooks[^"]*">Lorebooks<\/button>/);
});
