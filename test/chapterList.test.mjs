/**
 * The chapter list: one open chapter in a campaign, finishing and
 * reopening, the rows on a story's screen, what their buttons do, and a
 * finished chapter being read and never played. All of it without a
 * browser; test/chapterList.browser.test.mjs has the screens in one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { renderScreen } from '../src/screens.js';
import { renderChapters, continueStrip, daysAgo } from '../src/chapterListScreens.js';
import { makeChapterListActions } from '../src/chapterListActions.js';
import { chapterFrame, footHtml, messageHtml, readProgress } from '../src/chapterScreens.js';
import { makeReadChat, READ_PAGE } from '../src/readChat.js';
import { makePlay, PLAYED_EVERY } from '../src/play.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { chapterRef } from '../src/chapters.js';
import { emptyLibrary, addCharacter } from '../src/library.js';
import { makeCast } from '../src/cast.js';

const DAY = 86400000;

/** A world with one campaign and two stories, nothing started. */
function build() {
    let w = M.makeWorld('Night City', 1);
    const c = M.addCampaign(w, 'Escrow', 2); w = c.world;
    const s1 = M.addStory(w, c.campaign.id, 'Jack', 3); w = s1.world;
    const s2 = M.addStory(w, c.campaign.id, 'Eli', 4); w = s2.world;
    return { w, cid: c.campaign.id, s1: s1.story.id, s2: s2.story.id };
}
const chaptersOf = (w) => w.campaigns.flatMap(c => c.stories.flatMap(s => s.chapters));
const states = (w) => chaptersOf(w).map(ch => `${ch.title}:${ch.status}`);
const errorLine = (ui) => (ui.error ? `<p class="dwe-error">${ui.error}</p>` : '');

// ─── The rule: one open chapter in a campaign ──────────────────────────────

test('chapter list: starting a chapter finishes the one that was open, in whichever story of the campaign', () => {
    const { w, cid, s1, s2 } = build();
    const a = M.addChapter(w, cid, s1, { title: 'A' }, 100);
    assert.deepEqual(states(a.world), ['A:open']);
    assert.equal(a.chapter.playedAt, 100, 'a new chapter was last played when it was started');
    const b = M.addChapter(a.world, cid, s2, { title: 'B' }, 200);
    assert.deepEqual(states(b.world), ['A:ended', 'B:open'], 'the open chapter was in the other story, and is finished all the same');
    assert.equal(M.locateChapter(b.world, a.chapter.id).chapter.endedAt, 200);
    const c = M.addChapter(b.world, cid, s2, { title: 'C' }, 300);
    assert.deepEqual(states(c.world), ['A:ended', 'B:ended', 'C:open']);
    assert.deepEqual(states(a.world), ['A:open'], 'the world given is not changed in place');

    const open = M.openChapterOf(M.findCampaign(c.world, cid));
    assert.deepEqual([open.chapter.title, open.story.name, open.number], ['C', 'Eli', 2]);
    assert.equal(M.openChapterOf(M.findCampaign(w, cid)), null);
    assert.equal(M.openChapterOf(null), null);
});

test('chapter list: one campaign\'s open chapter is nothing to another campaign', () => {
    const { w, cid, s1 } = build();
    const other = M.addCampaign(w, 'Paper Crown', 5);
    const s = M.addStory(other.world, other.campaign.id, 'Run', 6);
    const a = M.addChapter(s.world, cid, s1, { title: 'A' }, 100);
    const b = M.addChapter(a.world, other.campaign.id, s.story.id, { title: 'B' }, 200);
    assert.deepEqual(states(b.world), ['A:open', 'B:open'], 'each campaign keeps its own open chapter');
});

test('chapter list: a file from before the rule is read with one chapter open, the one played last', () => {
    const { w, cid, s1, s2 } = build();
    const raw = JSON.parse(JSON.stringify(w));
    const ch = (id, title, extra) => ({ id, title, status: 'open', ...extra });
    raw.campaigns[0].stories[0].chapters = [ch('ch_aaaa1111', 'Old', { startedAt: 10 }), ch('ch_bbbb2222', 'Newer', { startedAt: 20, playedAt: 90 }), { id: 'ch_cccc3333', title: 'Done', status: 'ended', startedAt: 5, endedAt: 8 }];
    raw.campaigns[0].stories[1].chapters = [ch('ch_dddd4444', 'Other story', { startedAt: 50 })];
    const read = M.normalizeWorld(raw);
    assert.deepEqual(states(read), ['Old:ended', 'Newer:open', 'Done:ended', 'Other story:ended']);
    const old = M.locateChapter(read, 'ch_aaaa1111').chapter;
    assert.deepEqual([old.playedAt, old.endedAt, old.summary], [10, 10, ''], 'an old chapter counts as last played when it was started, and has no summary yet');
    assert.equal(M.locateChapter(read, 'ch_cccc3333').chapter.endedAt, 8, 'a chapter that was finished already is left as it was');
    assert.deepEqual(M.normalizeWorld(JSON.parse(JSON.stringify(read))), read, 'reading it again changes nothing more');
    assert.ok(cid && s1 && s2);
});

test('chapter list: finishing keeps a one-line summary, and a finished chapter reopens only while none is open', () => {
    const { w, cid, s1 } = build();
    const a = M.addChapter(w, cid, s1, { title: 'A' }, 100);
    const b = M.addChapter(a.world, cid, s1, { title: '' }, 200);
    assert.equal(M.reopenChapter(b.world, a.chapter.id, 250), b.world, 'B is open: A stays finished');

    const done = M.finishChapter(b.world, b.chapter.id, { summary: '  The case \n changes hands.  ' }, 300);
    const finished = M.locateChapter(done, b.chapter.id).chapter;
    assert.deepEqual([finished.status, finished.endedAt, finished.summary], ['ended', 300, 'The case changes hands.']);
    assert.equal(M.finishChapter(done, b.chapter.id, { summary: 'again' }, 400), done, 'finishing twice does nothing');
    assert.equal(M.finishChapter(done, 'ch_gone00000', {}, 400), done);
    assert.equal(M.locateChapter(M.finishChapter(b.world, b.chapter.id, {}, 300), b.chapter.id).chapter.summary, '', 'no summary given: the one it had is kept');
    assert.equal(M.openChapterOf(M.findCampaign(done, cid)), null);

    const again = M.reopenChapter(done, a.chapter.id, 500);
    assert.deepEqual(states(again), ['A:open', ':ended']);
    assert.equal(M.locateChapter(again, a.chapter.id).chapter.endedAt, 0);
    assert.equal(M.reopenChapter(again, b.chapter.id, 600), again, 'and now A is open, so B stays finished');

    assert.equal(M.locateChapter(M.playedChapter(again, a.chapter.id, 700), a.chapter.id).chapter.playedAt, 700);
    assert.equal(M.playedChapter(again, b.chapter.id, 700), again, 'a finished chapter is not played');
    assert.equal(M.chapterName(finished, 2), 'Chapter 2');
    assert.equal(M.chapterName({ title: 'The deal' }, 2), 'The deal');
    assert.equal(M.normalizeChapter({ id: 'ch_aaaa1111', summary: 'x'.repeat(500) }).summary.length, M.MAX_SUMMARY);
});

test('chapter list: nothing ties a campaign to a character', () => {
    const { w, cid, s1 } = build();
    const a = M.addChapter(w, cid, s1, { title: 'A', players: ['char_jack0001'] }, 100);
    const b = M.addChapter(a.world, cid, s1, { title: 'B', players: ['char_eli00001', 'char_roxy0001'] }, 200);
    assert.deepEqual(chaptersOf(b.world).map(ch => ch.players), [['char_jack0001'], ['char_eli00001', 'char_roxy0001']], 'each chapter is played by whoever was picked for it');
    const campaign = M.findCampaign(b.world, cid);
    assert.ok(!JSON.stringify({ ...campaign, stories: [] }).includes('char_'), 'the campaign itself keeps no character');
    assert.ok(!JSON.stringify({ ...campaign.stories[0], chapters: [] }).includes('char_'), 'nor does the story');

    // the next chapter's form offers every player character, and picks none because of an earlier chapter
    const library = { characters: [{ id: 'char_jack0001', name: 'Jack', kind: 'player' }, { id: 'char_eli00001', name: 'Eli', kind: 'player' }, { id: 'char_roxy0001', name: 'Roxy', kind: 'player' }] };
    const html = renderScreen({ level: 'story', worldId: w.id, campaignId: cid, storyId: s1 }, { world: b.world, library, ui: { starting: true } });
    assert.equal((html.match(/name="players"/g) || []).length, 3);
    assert.ok(!/name="players"[^>]*checked/.test(html), 'nobody is ticked ahead of the person');
});

// ─── The rows ──────────────────────────────────────────────────────────────

/** A story with a finished chapter and an open one, as its screen. */
function storyScreen(ui = {}, change = (x) => x) {
    const { w, cid, s1, s2 } = build();
    const a = M.addChapter(w, cid, s1, { title: 'The drop', players: ['char_jack0001', 'char_gone0001'] }, 10 * DAY);
    let world = M.setChapter(a.world, a.chapter.id, { summary: 'Jack carries a <sealed> case.', playedAt: 11 * DAY }, 11 * DAY);
    const b = M.addChapter(world, cid, s1, { title: '', players: ['char_jack0001'] }, 20 * DAY);
    world = change(b.world, { a: a.chapter.id, b: b.chapter.id, cid, s1, s2 });
    const library = { characters: [{ id: 'char_jack0001', name: 'Jack', kind: 'player' }] };
    const route = { level: 'story', worldId: world.id, campaignId: cid, storyId: s1 };
    return { html: renderScreen(route, { world, library, ui, now: 20 * DAY + 1000 }), world, a: a.chapter.id, b: b.chapter.id, cid, s1, s2, library };
}
const rowsOf = (html) => html.split('<li class="dwe-item dwe-toc-row').slice(1).map(r => r.split('</li>')[0]);
/** What a piece of a screen says, without its pictures. A row starts inside its own `<li …>`, so that is dropped first. */
const textOf = (html) => html.replace(/^[^<>]*>/, '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('chapter list: each row has the chapter\'s number, name, summary and when it was last played, in order', () => {
    const { html, a, b } = storyScreen();
    const rows = rowsOf(html);
    assert.equal(rows.length, 2);
    assert.match(html, /<ol class="dwe-list dwe-toc">/);

    assert.match(rows[0], /^ dwe-toc-done"/);
    assert.match(rows[0], new RegExp(`class="dwe-item-open dwe-toc-main" data-action="chapter-enter" data-id="${a}"`));
    assert.match(rows[0], /<span class="dwe-toc-num">1<\/span>/);
    assert.equal(textOf(rows[0]), '1 The drop Finished Jack carries a <sealed> case. Last played 9 days ago · as Jack Read Edit'.replace('<sealed>', '&lt;sealed&gt;'));
    assert.match(rows[0], /<span class="dwe-toc-tag"><svg class="dwe-toc-lock"/, 'a finished chapter carries a lock');
    assert.ok(!rows[0].includes('Reopen'), 'another chapter is open, so this one cannot be reopened');
    assert.ok(!rows[0].includes('toc-finish-ask'));

    assert.match(rows[1], /^ dwe-toc-here"/);
    assert.match(rows[1], new RegExp(`data-action="chapter-enter" data-id="${b}"`));
    assert.equal(textOf(rows[1]), '2 Chapter 2 No summary yet Last played today · as Jack Continue Edit Finish');
    assert.match(rows[1], /<span class="dwe-toc-go">Continue<\/span>/);
    assert.ok(!rows[1].includes('dwe-toc-tag'));
    assert.match(html, /data-action="start-open">\+ Start chapter</);
    assert.ok(html.indexOf('<h2 class="dwe-h2">Chapters</h2>') < html.indexOf('Lorebooks') || !html.includes('Lorebooks'), 'the chapters come before the lorebooks');
});

test('chapter list: Edit and Finish open a form in the row, and Reopen shows once no chapter is open', () => {
    const stray = storyScreen({ chapterEditing: 'ch_nothere01' }).html;
    assert.equal(rowsOf(stray).length, 2);
    assert.ok(!stray.includes('toc-edit-save'), 'an id that is no chapter here opens nothing');

    const { w, cid, s1 } = build();
    const a = M.addChapter(w, cid, s1, { title: 'The "drop"' }, 10);
    const b = M.addChapter(M.setChapter(a.world, a.chapter.id, { summary: 'A case.' }, 11), cid, s1, { title: 'Owed' }, 20);
    const draw = (ui, world = b.world) => renderChapters(world, M.findCampaign(world, cid), M.findStory(M.findCampaign(world, cid), s1), ui, null, { errorLine, now: 30 });

    const edited = rowsOf(draw({ chapterEditing: a.chapter.id }))[0];
    assert.match(edited, new RegExp(`<form class="dwe-add-form dwe-toc-form" data-action="toc-edit-save" data-id="${a.chapter.id}">`));
    assert.match(edited, /name="title" maxlength="80" value="The &quot;drop&quot;" placeholder="Chapter 1" autofocus/);
    assert.match(edited, /name="summary" maxlength="200" value="A case\."/);
    assert.match(edited, /data-action="toc-cancel">Cancel</);

    const asked = rowsOf(draw({ chapterFinishing: b.chapter.id }))[1];
    assert.match(asked, new RegExp(`data-action="toc-finish-save" data-id="${b.chapter.id}"`));
    assert.match(asked, /Finish "Owed"\? It stays in this list to read, and can no longer be played\./);
    assert.match(asked, /data-action="toc-end-inside"[^>]*autofocus/);
    assert.match(asked, /End it with a note<\/button>.*Finish without a note<\/button>.*Keep playing</s);
    assert.ok(!rowsOf(draw({ chapterFinishing: a.chapter.id }))[0].includes('toc-finish-save'), 'a finished chapter is not asked about again');

    const none = M.finishChapter(b.world, b.chapter.id, {}, 25);
    const rows = rowsOf(draw({}, none));
    assert.ok(rows.every(r => r.includes('data-action="toc-reopen"') && r.includes('dwe-toc-done')), 'with no chapter open, either can be reopened');
    assert.ok(!draw({}, none).includes('Continue'));
});

test('chapter list: the open chapter of a campaign is one button on its screen, and on a story that doesn\'t hold it', () => {
    const { w, cid, s1, s2 } = build();
    assert.equal(continueStrip(w, M.findCampaign(w, cid)), '', 'nothing is open: no button');
    const a = M.addChapter(w, cid, s1, { title: 'The <deal>' }, 10 * DAY);
    const campaign = M.findCampaign(a.world, cid);
    const strip = continueStrip(a.world, campaign, { now: 12 * DAY });
    const route = JSON.stringify({ level: 'chapter', worldId: w.id, campaignId: cid, storyId: s1, chapterId: a.chapter.id }).replaceAll('"', '&quot;');
    assert.ok(strip.includes(`data-action="go" data-route="${route}"`), 'it opens the chapter itself');
    assert.equal(textOf(strip), 'Where you left off The &lt;deal&gt; Chapter 1 of &quot;Jack&quot; · last played 2 days ago Continue');

    const camp = renderScreen({ level: 'campaign', worldId: w.id, campaignId: cid }, { world: a.world, now: 12 * DAY });
    assert.ok(camp.includes('class="dwe-toc-continue"'), 'the campaign\'s screen has it');
    const own = renderScreen({ level: 'story', worldId: w.id, campaignId: cid, storyId: s1 }, { world: a.world });
    assert.ok(!own.includes('dwe-toc-continue"'), 'the story that holds the chapter shows its row instead');
    const other = renderScreen({ level: 'story', worldId: w.id, campaignId: cid, storyId: s2 }, { world: a.world, library: { characters: [{ id: 'char_eli00001', name: 'Eli', kind: 'player' }] }, ui: { starting: true } });
    assert.match(other, /Open in another story/);
    assert.match(other, /This finishes "The &lt;deal&gt;" in the story "Jack", the chapter open now\. It stays in its list to read\./, 'and starting one there says what it finishes');
    const same = renderScreen({ level: 'story', worldId: w.id, campaignId: cid, storyId: s1 }, { world: a.world, library: { characters: [{ id: 'char_eli00001', name: 'Eli', kind: 'player' }] }, ui: { starting: true } });
    assert.match(same, /This finishes "The &lt;deal&gt;", the chapter open now\./);
    const fresh = renderScreen({ level: 'story', worldId: w.id, campaignId: cid, storyId: s1 }, { world: w, library: { characters: [{ id: 'char_eli00001', name: 'Eli', kind: 'player' }] }, ui: { starting: true } });
    assert.ok(!fresh.includes('dwe-toc-note'), 'nothing is open: nothing to say');
});

test('chapter list: how long ago, in plain words', () => {
    const now = 100 * DAY;
    assert.equal(daysAgo(0, now), '');
    assert.equal(daysAgo(now - 1000, now), 'today');
    assert.equal(daysAgo(now + 5000, now), 'today', 'a clock a little ahead is still today');
    assert.equal(daysAgo(now - DAY, now), 'yesterday');
    assert.equal(daysAgo(now - 12 * DAY, now), '12 days ago');
    assert.equal(daysAgo(now - 40 * DAY, now), new Date(now - 40 * DAY).toLocaleDateString());
});

// ─── What the buttons do ───────────────────────────────────────────────────

async function withActions() {
    const { w, cid, s1 } = build();
    const a = M.addChapter(w, cid, s1, { title: 'A' }, 10);
    const b = M.addChapter(a.world, cid, s1, { title: 'B' }, 20);
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    let world = await store.save(b.world);
    const shown = [];
    const closed = [];
    const host = {
        world: () => world,
        setWorld(next) { world = next; },
        showUi(patch) { shown.push(patch); },
        async change(fn) { try { await fn(); return true; } catch (err) { shown.push({ failed: String(err) }); return false; } },
    };
    const replying = new Set();    // chapters SillyTavern is writing a reply in
    const actions = makeChapterListActions(host, { store, play: { replying: (id) => replying.has(id), async close(id) { closed.push(id); } }, now: () => 1000, log: { warn() {} } });
    const form = (id, fields) => ({ dataset: { id }, fields });
    return { actions, store, shown, closed, replying, world: () => world, a: a.chapter.id, b: b.chapter.id, cid, form, settle: () => new Promise(r => setTimeout(r, 5)) };
}

test('chapter list: its buttons edit, finish and reopen, and say why a chapter can\'t be reopened', async (t) => {
    // FormData is the browser's; here a form is its fields
    const RealFormData = globalThis.FormData;
    globalThis.FormData = class { constructor(form) { this.f = form.fields; } get(k) { return k in this.f ? this.f[k] : null; } };
    t.after(() => { globalThis.FormData = RealFormData; });

    const x = await withActions();
    const btn = (id) => ({ dataset: { id } });
    assert.equal(x.actions.click('chapter-enter', btn(x.a)), false, 'entering a chapter is not this list\'s to do');
    assert.equal(x.actions.submit('chapter-start', x.form('', {})), false);
    assert.equal(x.actions.click('toc-edit-open', btn(x.a)), true);
    assert.equal(x.actions.click('toc-finish-ask', btn(x.b)), true);
    assert.equal(x.actions.click('toc-cancel', btn('')), true);
    assert.deepEqual(x.shown, [{ chapterEditing: x.a }, { chapterFinishing: x.b }, {}]);

    assert.equal(x.actions.submit('toc-edit-save', x.form(x.a, { title: '  The   drop ', summary: ' A case\nchanges hands. ' })), true);
    await x.settle();
    let a = M.locateChapter(x.world(), x.a).chapter;
    assert.deepEqual([a.title, a.summary, a.status], ['The drop', 'A case changes hands.', 'ended']);
    assert.equal((await x.store.load(x.world().id)), x.world(), 'what is on screen is what was saved');

    x.shown.length = 0;
    x.actions.click('toc-reopen', btn(x.a));
    await x.settle();
    assert.deepEqual(x.shown, [{ error: 'Only one chapter can be open in a campaign, and "B" is open now. Finish it first, then reopen this one.' }]);
    assert.equal(M.locateChapter(x.world(), x.a).chapter.status, 'ended');

    // not while a reply is being written in it: the form stays up and says why
    x.shown.length = 0;
    x.replying.add(x.b);
    x.actions.submit('toc-finish-save', x.form(x.b, { summary: 'B is over.' }));
    await x.settle();
    assert.deepEqual(x.shown, [{ chapterFinishing: x.b, error: 'A reply is still being written in this chapter. Wait for it, or stop it, then finish the chapter.' }]);
    assert.equal(M.locateChapter(x.world(), x.b).chapter.status, 'open');
    assert.deepEqual(x.closed, []);
    x.replying.clear();

    x.actions.submit('toc-finish-save', x.form(x.b, { summary: 'B is over.' }));
    await x.settle();
    const b = M.locateChapter(x.world(), x.b).chapter;
    assert.deepEqual([b.status, b.endedAt, b.summary], ['ended', 1000, 'B is over.']);
    assert.deepEqual(x.closed, [x.b], 'its chat is closed in SillyTavern');

    x.actions.click('toc-reopen', btn(x.a));
    await x.settle();
    a = M.locateChapter(x.world(), x.a).chapter;
    assert.equal(a.status, 'open');
    assert.equal(M.openChapterOf(M.findCampaign(x.world(), x.cid)).chapter.id, x.a);
});

test('chapter list: a change is made to the world as the store holds it, not to an older copy on the screen', async (t) => {
    const RealFormData = globalThis.FormData;
    globalThis.FormData = class { constructor(form) { this.f = form.fields; } get(k) { return k in this.f ? this.f[k] : null; } };
    t.after(() => { globalThis.FormData = RealFormData; });
    const x = await withActions();
    await x.store.update(x.world().id, (w) => M.playedChapter(w, x.b, 5000));    // the chapter was played meanwhile; the screen's copy doesn't know
    assert.equal(M.locateChapter(x.world(), x.b).chapter.playedAt, 20);
    x.actions.submit('toc-edit-save', x.form(x.b, { title: 'B', summary: 'New.' }));
    await x.settle();
    const b = M.locateChapter(x.world(), x.b).chapter;
    assert.deepEqual([b.summary, b.playedAt], ['New.', 5000], 'when it was played is not lost');
});

test('chapter list: the store saves in the order asked, and update sees the save before it', async () => {
    const disk = makeMemoryDisk();
    const slow = disk.write.bind(disk);
    let writes = 0;
    disk.write = async (name, text) => { const n = ++writes; await new Promise(r => setTimeout(r, n === 1 ? 20 : 1)); return slow(name, text); };
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const w = M.makeWorld('W', 1);
    const first = store.save(M.rename(w, [], 'First', 2));
    const second = store.update(w.id, (now) => M.setAbout(now, [], `after ${now.name}`, 3));
    const third = store.update(w.id, (now) => now);
    await Promise.all([first, second, third]);
    assert.equal(writes, 2, 'an update that changes nothing writes nothing');
    const saved = await store.load(w.id);
    assert.deepEqual([saved.name, saved.about], ['First', 'after First']);
    assert.equal(await store.update('w_gone00000', (x) => x), null);
    disk.write = async () => { throw new Error('offline'); };
    await assert.rejects(store.save(saved));
    disk.write = slow;
    assert.equal((await store.save(M.rename(saved, [], 'Later', 4))).name, 'Later', 'a failed save does not block the next');
});

// ─── Playing and reading ───────────────────────────────────────────────────

async function withPlay() {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const characters = makeLibraryStore(disk);
    let lib = emptyLibrary();
    const jack = addCharacter(lib, { name: 'Jack', kind: 'player', color: '#7fb4ff' }, 1); lib = jack.library;
    const mara = addCharacter(lib, { name: 'Mara', kind: 'npc', color: '#e0707c' }, 1); lib = mara.library;
    await characters.save(lib);
    let w = M.makeWorld('W', 1);
    const c = M.addCampaign(w, 'C', 2); w = c.world;
    const s = M.addStory(w, c.campaign.id, 'S', 3); w = s.world;
    w = await store.save(w);
    const calls = [];
    const files = {};      // chat files by name: their messages
    let meta = {};
    let name1 = 'Dazia';
    let clock = 1000;
    const st = {
        userName: () => name1,
        async setUserName(n) { name1 = n; },
        async createChat(x) { files[x.fileName] = x.opening ? [{ name: 'Narrator', is_user: false, mes: x.opening }] : []; },
        async openChat(f) { calls.push(`open ${f}`); meta = { dwe: Object.values(refs).find(r => r.file === f).ref }; },
        async readChat(f) { calls.push(`read ${f}`); if (!files[f]) throw new Error('missing'); return files[f]; },
        async closeChat() { calls.push('close'); meta = {}; return true; },
        currentRef: () => meta.dwe || null,
        applyPrompts(p) { calls.push(`prompts ${p ? p.chapter.title : 'none'}`); },
    };
    st.chat = { messages: () => [], busy: () => st.writing === true };
    const refs = {};
    let before = '';
    const play = makePlay({ store, characters, st, nameBefore: { get: () => before, set: (n) => { before = n; } }, now: () => clock, log: { error() {}, warn() {} } });
    const start = async (title, opening = '') => {
        const r = await play.start(await store.load(w.id), c.campaign.id, s.story.id, { title, playerIds: [jack.character.id], opening });
        refs[r.chapter.id] = { file: r.chapter.chat, ref: chapterRef(w.id, c.campaign.id, s.story.id, r.chapter.id) };
        return r.chapter;
    };
    return { play, store, st, calls, files, start, wid: w.id, cid: c.campaign.id, name: () => name1, tick: (ms) => { clock += ms; }, clock: () => clock, world: () => store.load(w.id), setMeta: (m) => { meta = m; }, refs, settle: () => new Promise(r => setTimeout(r, 5)) };
}

test('chapter list: a finished chapter is read from its file and never opened in SillyTavern', async () => {
    const x = await withPlay();
    const one = await x.start('One', 'It rains. Mara waits.');
    const two = await x.start('Two', 'Later.');
    assert.deepEqual(states(await x.world()), ['One:ended', 'Two:open']);
    x.calls.length = 0;

    await assert.rejects(x.play.enter(await x.world(), one.id), /finished/, 'it cannot be entered to play');
    assert.deepEqual(x.calls, [], 'SillyTavern was not asked to open its chat');

    const read = await x.play.read(await x.world(), one.id);
    assert.deepEqual(x.calls, [`read ${one.chat}`]);
    assert.deepEqual(read.messages.map(m => m.mes), ['It rains. Mara waits.']);
    assert.deepEqual([read.current.chapter.title, read.current.story.name, read.current.players.map(p => p.name)], ['One', 'S', ['Jack']]);
    assert.deepEqual(read.current.present.map(p => p.name), ['Mara'], 'who its text names is worked out, for lines marked by colour');
    assert.equal(x.play.current(), null, 'reading it puts nothing in play');
    assert.equal(x.name(), 'Dazia', 'and the user keeps their own name');

    delete x.files[one.chat];
    await assert.rejects(x.play.read(await x.world(), one.id), /missing/);
    await assert.rejects(x.play.read(await x.world(), 'ch_gone00000'), /no chat/);
});

test('chapter list: finishing the chapter in play closes its chat, and SillyTavern opening a finished one puts nothing in play', async () => {
    const x = await withPlay();
    const one = await x.start('One', 'It rains.');
    await x.play.enter(await x.world(), one.id);
    assert.equal(x.play.current().chapter.title, 'One');
    assert.equal(x.name(), 'Jack');

    assert.equal(x.play.replying(one.id), false);
    x.st.writing = true;
    assert.equal(x.play.replying(one.id), true, 'a reply is being written in it');
    assert.equal(x.play.replying('ch_other0001'), false, 'not in a chapter whose chat isn\'t the open one');
    x.st.writing = false;

    await x.store.update(x.wid, (w) => M.finishChapter(w, one.id, {}, x.clock()));
    x.calls.length = 0;
    await x.play.close(one.id);
    assert.deepEqual(x.calls, ['close', 'prompts none']);
    assert.equal(x.play.current(), null);
    assert.equal(x.name(), 'Dazia', 'the user has their own name back');
    await x.play.close(one.id);
    assert.deepEqual(x.calls, ['close', 'prompts none'], 'a chapter whose chat isn\'t open needs nothing closed');

    // its chat opened from SillyTavern's own list all the same: no prompts, no player name
    x.setMeta({ dwe: x.refs[one.id].ref });
    x.calls.length = 0;
    await x.play.sync();
    assert.deepEqual(x.calls, ['prompts none']);
    assert.equal(x.play.current(), null);
    assert.equal(x.name(), 'Dazia');
    await x.play.beforeGeneration();
    assert.equal(x.play.current(), null);
});

test('chapter list: when a chapter was last played is kept as it is played, but not written for every message', async () => {
    const x = await withPlay();
    const one = await x.start('One', 'It rains.');
    const played = async () => M.locateChapter(await x.world(), one.id).chapter.playedAt;
    assert.equal(await played(), 1000);

    x.tick(PLAYED_EVERY - 1);
    await x.play.enter(await x.world(), one.id);
    await x.settle();
    assert.equal(await played(), 1000, 'entered again within the same few minutes: nothing is written');

    x.tick(DAY);
    await x.play.beforeGeneration();    // a reply is asked for the next day
    await x.settle();
    assert.equal(await played(), x.clock());
    const first = await played();

    x.tick(1000);
    await x.play.beforeGeneration();
    await x.settle();
    assert.equal(await played(), first, 'a second message a moment later writes nothing');

    x.tick(PLAYED_EVERY);
    await x.play.enter(await x.world(), one.id);    // its chat is the one open: entering it again still counts
    await x.settle();
    assert.equal(await played(), x.clock());

    await x.store.update(x.wid, (w) => M.finishChapter(w, one.id, {}, x.clock()));
    const before = await played();
    x.tick(DAY);
    await x.play.beforeGeneration();
    await x.settle();
    assert.equal(await played(), before, 'a finished chapter is never marked as played');
});

// ─── Reading: the messages and the frame ───────────────────────────────────

test('chapter list: a finished chapter is read from its start, a page at a time, and nothing about it can be changed', () => {
    const all = Array.from({ length: 95 }, (_, i) => ({ mes: `m${i}`, is_user: i % 2 === 1 }));
    const chat = makeReadChat(all);
    assert.equal(chat.readOnly, true);
    assert.equal(chat.messages().length, READ_PAGE);
    assert.equal(chat.messages()[0], all[0], 'the same messages, from the first');
    assert.equal(chat.messages(), chat.messages(), 'the same list until more is asked for');
    assert.deepEqual([chat.total(), chat.hasMore(), chat.busy(), chat.canSwipe(), chat.connected(), chat.sendsOnEnter()], [95, true, false, false, false, false]);
    assert.equal(chat.more(), true);
    assert.equal(chat.messages().length, 2 * READ_PAGE);
    assert.equal(chat.more(), true);
    assert.deepEqual([chat.messages().length, chat.hasMore(), chat.more()], [95, false, false]);
    assert.equal(typeof chat.watch(() => {}), 'function');
    for (const name of ['send', 'stop', 'regenerate', 'continueReply', 'swipe', 'edit', 'remove']) assert.equal(chat[name], undefined, `it has no ${name}`);
    assert.deepEqual(makeReadChat(null).messages(), []);
    assert.equal(readProgress(40, 95), 'Showing the first 40 of 95 messages.');
});

test('chapter list: the frame of a finished chapter has a lock and a note, and no message box or buttons', () => {
    const play = { world: { id: 'w_aaaa1111', name: 'W' }, campaign: { id: 'c_aaaa1111', name: 'C' }, story: { id: 's_aaaa1111', name: 'S', chapters: [{ id: 'ch_aaaa1111' }] }, chapter: { id: 'ch_aaaa1111', title: 'The <drop>' }, players: [{ name: 'Jack' }], marking: 'names' };
    const live = chapterFrame(play, { draft: 'half a line' });
    assert.match(live, /<form class="dwe-ch-compose" data-action="chapter-send">/);
    assert.ok(!live.includes('dwe-ch-reading') && !live.includes('dwe-ch-finished') && !live.includes('dwe-ch-later'));
    assert.match(live, /name="marking"/);

    const read = chapterFrame(play, { draft: 'half a line', reading: true });
    assert.match(read, /<div class="dwe-chapter dwe-look-rows dwe-ch-reading">/);
    assert.match(read, /<h1 class="dwe-ch-title">The &lt;drop&gt;<span class="dwe-ch-finished"><svg class="dwe-ch-lock"[^>]*>.*?<\/svg>Finished<\/span><\/h1>/);
    assert.ok(!read.includes('<form') && !read.includes('<textarea') && !read.includes('chapter-send') && !read.includes('half a line'), 'no message box');
    assert.match(read, /This chapter is finished\. You can read it here, but not add to it or change it\./);
    assert.match(read, /data-action="go" data-route="[^"]*story[^"]*">Back to the chapters</);
    assert.match(read, /data-action="chapter-later" hidden>Show more of this chapter</);
    assert.match(read, /Nothing was written in this chapter\./);
    assert.match(read, /name="look"/, 'how it looks can still be chosen');
    assert.ok(!read.includes('name="marking"'), 'how replies are marked is not offered: there are no replies to come');

    const cast = makeCast({ characters: [] }, [], []);
    const reply = { name: 'Narrator', is_user: false, mes: 'Rain.', swipes: ['Rain.', 'Sun.'], swipe_id: 0 };
    assert.equal(footHtml({ i: 3, kind: 'reply', last: true, canSwipe: true, locked: true }), '');
    assert.match(footHtml({ i: 3, kind: 'reply', last: true, canSwipe: true }), /chapter-regenerate/);
    const drawn = messageHtml(reply, 3, cast, { last: true, canSwipe: true, locked: true });
    assert.match(drawn, /<div class="dwe-msg-foot"><\/div>/);
    assert.ok(!drawn.includes('data-action'), 'a message being read has nothing to press');
});
