/**
 * Quests on the page and what their buttons do, without a browser: the
 * markup of the list (src/questScreens.js), the controller on a story's
 * screen and the end of a cut (src/questActions.js), and the narrator's
 * quest notes staying out of the words of a reply (src/speech.js).
 * test/quests.test.mjs has the list itself; test/quests.browser.test.mjs
 * has the screens and the chapter view's panel in a browser.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import * as Q from '../src/quests.js';
import { renderScreen } from '../src/screens.js';
import { questsHtml, questDrawer, questButton, offerBar, questNoteHtml, renderQuests, BLANK_QUEST_UI } from '../src/questScreens.js';
import { makeQuestActions } from '../src/questActions.js';
import { blocksOf, plainText, NOTE_TAGS } from '../src/speech.js';
import { chapterFrame, partsOf } from '../src/chapterScreens.js';
import { makeCast } from '../src/cast.js';
import { makeStore, makeMemoryDisk } from '../src/store.js';

const DAY = 86400000;
const count = (html, piece) => html.split(piece).length - 1;

/** A world with one campaign, one story and one open chapter. */
function build() {
    let w = M.makeWorld('Night City', 1);
    const c = M.addCampaign(w, 'Escrow', 2); w = c.world;
    const s = M.addStory(w, c.campaign.id, 'Jack', 3); w = s.world;
    const ch = M.addChapter(w, c.campaign.id, s.story.id, { title: 'The deal' }, 4); w = ch.world;
    return { w, cid: c.campaign.id, sid: s.story.id, chid: ch.chapter.id };
}

/** Three open quests (the first is the main one), one completed and one abandoned. */
function someQuests(chapterId = '') {
    let log = Q.emptyQuests();
    log = Q.addQuest(log, { id: 'q_debt000001', title: 'Pay off the <Claws>', details: 'Forty thousand by the end of the month.', main: true, chapterId }, 10).log;
    log = Q.addQuest(log, { id: 'q_mara000001', title: 'Meet Mara', chapterId }, 20).log;
    log = Q.addQuest(log, { id: 'q_tip0000001', title: 'Find who tipped off the NCPD', from: 'narrator' }, 30).log;
    log = Q.addQuest(log, { id: 'q_case000001', title: 'Deliver the case' }, 40).log;
    log = Q.addQuest(log, { id: 'q_bike000001', title: 'Sell the bike' }, 50).log;
    log = Q.endQuest(log, 'q_case000001', { status: 'done', outcome: 'Delivered, but the buyer was short.', chapterId }, 100 * DAY);
    log = Q.endQuest(log, 'q_bike000001', { status: 'dropped' }, 98 * DAY);
    return log;
}

// ─── The list, as markup ───────────────────────────────────────────────────

test('quest screens: the open quests, each with its buttons in plain sight', () => {
    const chapters = [{ id: 'ch_one000001', title: 'The deal' }];
    const html = questsHtml(someQuests('ch_one000001'), BLANK_QUEST_UI, { chapters, now: 101 * DAY });
    assert.equal(count(html, 'class="dwe-quest '), 1, 'one main quest, marked');
    assert.match(html, /class="dwe-quest dwe-quest-main" data-quest="q_debt000001">.*?Main quest<\/span><span class="dwe-quest-title">Pay off the &lt;Claws&gt;<\/span>/s, 'a title is text, never markup');
    assert.match(html, /<p class="dwe-quest-details">Forty thousand by the end of the month\.<\/p>/);
    assert.match(html, /Added in The deal</);
    assert.match(html, /pointed out by the narrator/);
    assert.equal(count(html, 'data-action="quest-done"'), 3, 'Complete on every open quest');
    assert.equal(count(html, 'data-action="quest-edit-open"'), 3);
    assert.equal(count(html, 'data-action="quest-more"'), 3);
    assert.equal(count(html, 'data-action="quest-cut-open"'), 0, 'nothing to cut to away from a chapter in play');
    assert.match(html, /data-action="quest-add-open">\+ New quest</);
    assert.match(html, /data-action="quest-ended" aria-expanded="false">.*Ended quests \(2\)/s);
    assert.ok(!html.includes('dwe-quest-over'), 'the ended ones are folded away until asked for');
    assert.match(html, /data-action="quest-narrator" checked>/);

    const inPlay = questsHtml(someQuests(), BLANK_QUEST_UI, { chapterId: 'ch_one000001' });
    assert.equal(count(inPlay, 'data-action="quest-cut-open"'), 3, 'in a chapter being played every open quest can be cut to, with a button anyone can see');
});

test('quest screens: More, the question before a delete, the forms, and the ended quests', () => {
    const log = someQuests('ch_one000001');
    const chapters = [{ id: 'ch_one000001', title: '' }];
    const more = questsHtml(log, { ...BLANK_QUEST_UI, more: 'q_mara000001' }, { chapters });
    assert.match(more, /data-action="quest-main" data-id="q_mara000001" data-on="1">Make it the main quest</);
    assert.match(more, /data-action="quest-drop" data-id="q_mara000001"[^>]*>Abandon</);
    assert.match(more, /data-action="quest-delete-ask" data-id="q_mara000001">Delete</);
    assert.equal(count(more, 'dwe-quest-extra'), 1, 'only the quest that was asked about');
    assert.match(questsHtml(log, { ...BLANK_QUEST_UI, more: 'q_debt000001' }), /data-on="0">Make it a side quest</);

    const asking = questsHtml(log, { ...BLANK_QUEST_UI, confirming: 'q_mara000001' });
    assert.match(asking, /Delete "Meet Mara" for good\? Abandon keeps it in the story's record instead\./);
    assert.match(asking, /dwe-btn-danger" data-action="quest-delete-yes" data-id="q_mara000001">Delete</);
    assert.match(asking, /data-action="quest-cancel">Keep</);

    const adding = questsHtml(Q.emptyQuests(), { ...BLANK_QUEST_UI, adding: true });
    assert.match(adding, /<form class="dwe-add-form dwe-quest-form" data-action="quest-save" data-id="">/, 'the form is one of the app\'s forms, so Escape in it is the form\'s');
    assert.match(adding, /name="main" checked>/, 'the first quest of a story is offered as its main quest');
    assert.match(adding, /No open quests yet\./);
    assert.match(questsHtml(log, { ...BLANK_QUEST_UI, adding: true }), /name="main"> <span>This is the main quest/, 'a later one is not');

    const editing = questsHtml(log, { ...BLANK_QUEST_UI, editing: 'q_debt000001' });
    assert.match(editing, /data-action="quest-save" data-id="q_debt000001">.*value="Pay off the &lt;Claws&gt;".*>Forty thousand by the end of the month\.<\/textarea>.*name="main" checked>/s);

    const ended = questsHtml(log, { ...BLANK_QUEST_UI, ended: true }, { chapters, now: 101 * DAY });
    assert.match(ended, /dwe-quest-tag-done">Completed<\/span><span class="dwe-quest-title">Deliver the case<\/span><p class="dwe-quest-details">Delivered, but the buyer was short\.<\/p><span class="dwe-item-meta">in Chapter 1 · yesterday</);
    assert.match(ended, /dwe-quest-tag-dropped">Abandoned<\/span><span class="dwe-quest-title">Sell the bike</);
    assert.equal(count(ended, 'data-action="quest-reopen"'), 2);
    const editingEnded = questsHtml(log, { ...BLANK_QUEST_UI, ended: true, editing: 'q_case000001' });
    assert.match(editingEnded, /name="outcome"[^>]*value="Delivered, but the buyer was short\."/, 'an ended quest says how it ended');
    assert.ok(!/data-id="q_case000001">.*name="main"/s.test(editingEnded.split('dwe-quest-list-over')[1]), 'and can\'t be the main quest');

    const cutting = questsHtml(log, { ...BLANK_QUEST_UI, cutting: 'q_mara000001' }, { chapterId: 'ch_one000001' });
    assert.match(cutting, /<form class="dwe-add-form dwe-quest-form dwe-quest-cutform" data-action="quest-cut" data-id="q_mara000001">/);
    assert.match(cutting, /name="when"/);
    assert.ok(!questsHtml(log, { ...BLANK_QUEST_UI, cutting: 'q_mara000001' }).includes('quest-cutform'), 'no cut away from a chapter in play');

    const off = questsHtml(Q.setNarrator(Q.emptyQuests(), 'off'), BLANK_QUEST_UI);
    assert.match(off, /data-action="quest-narrator">/);
    assert.match(off, /No open quests yet\. Add one below\./);
    assert.match(questsHtml(log, { ...BLANK_QUEST_UI, error: 'It <broke>' }), /<p class="dwe-error" role="alert">It &lt;broke&gt;<\/p>/);
});

test('quest screens: a story\'s screen has its quests, between the chapters and the lorebooks', () => {
    const { w, cid, sid, chid } = build();
    const world = Q.changeQuests(w, sid, () => someQuests(chid), 5);
    const route = { level: 'story', worldId: world.id, campaignId: cid, storyId: sid };
    const html = renderScreen(route, { world, library: { characters: [] }, quests: BLANK_QUEST_UI, now: 101 * DAY });
    assert.match(html, /<h2 class="dwe-h2">Quests<\/h2><section class="dwe-quests"/);
    assert.ok(html.indexOf('dwe-toc') < html.indexOf('dwe-quests'), 'after the chapters');
    assert.match(html, /Added in The deal/);
    assert.ok(!renderScreen(route, { world, library: { characters: [] } }).includes('dwe-quests'), 'a screen drawn without the quests\' controller simply has none');
    const story = M.findStory(M.findCampaign(world, cid), sid);
    assert.match(renderQuests(story, BLANK_QUEST_UI), /^<h2 class="dwe-h2">Quests<\/h2>/);
});

test('quest screens: the chapter view\'s button, the drawer\'s contents and what the narrator pointed out', () => {
    const log = someQuests();
    assert.match(questButton(log), /class="dwe-ch-tool dwe-quest-button" data-action="quest-panel" data-drawer="quests" aria-expanded="false" aria-label="Quests: 3 open"/, 'a tool\'s button, naming its drawer');
    assert.match(questButton(log), /<span class="dwe-ch-tool-count">3<\/span>/);
    assert.match(questButton(log, { open: true, offers: 2 }), /dwe-quest-button-new" data-action="quest-panel" data-drawer="quests" aria-expanded="true" aria-label="Quests: 3 open, 2 pointed out by the narrator"/);
    assert.ok(!questButton(null).includes('dwe-ch-tool-count'), 'no open quests (or a story from before there were quests): no number');

    const offers = [
        { key: 'new|get the ledger', kind: 'new', title: 'Get the <ledger>', questId: '' },
        { key: 'done|q_mara000001|abc', kind: 'done', title: 'Meet Mara', questId: 'q_mara000001' },
    ];
    const bar = offerBar(offers);
    assert.match(bar, /<strong>New quest\?<\/strong> Get the &lt;ledger&gt;<\/span>.*data-action="quest-offer-yes" data-key="new\|get the ledger">Add<\/button>.*data-action="quest-offer-no" data-key="new\|get the ledger">No</s);
    assert.match(bar, /<strong>Completed\?<\/strong> Meet Mara<\/span>.*>Mark done<\/button>.*>Not yet</s);
    assert.equal(offerBar([]), '', 'nothing pointed out: nothing above the message box');
    const many = offerBar([1, 2, 3, 4, 5].map(n => ({ key: `new|q${n}`, kind: 'new', title: `Quest ${n}`, questId: '' })));
    assert.equal(count(many, 'class="dwe-quest-offer"'), 3);
    assert.match(many, /data-action="quest-panel">and 2 more in Quests</);

    const story = { quests: log, chapters: [{ id: 'ch_one000001', title: 'The deal' }] };
    const drawer = questDrawer(story, BLANK_QUEST_UI, { chapterId: 'ch_one000001', offers });
    assert.match(drawer, /^<div class="dwe-quest-drawer">/);
    assert.equal(count(drawer, 'class="dwe-quest-offer"'), 2);
    assert.equal(count(drawer, 'data-action="quest-cut-open"'), 3);
    const reading = questDrawer(story, BLANK_QUEST_UI, { chapterId: 'ch_one000001', offers, reading: true });
    assert.equal(count(reading, 'data-action="quest-cut-open"'), 0, 'a finished chapter is only read: nothing is cut to from it');
    assert.equal(count(reading, 'class="dwe-quest-offer"'), 0);

    const armed = Q.armCut(log, 'q_mara000001', { chapterId: 'ch_one000001', at: 4, when: 'by nightfall' }, 60);
    const waiting = questDrawer({ ...story, quests: armed }, BLANK_QUEST_UI, { chapterId: 'ch_one000001' });
    assert.match(waiting, /Cutting to "Meet Mara"\..*Your next message ends the cut\..*data-action="quest-cut-cancel">Call it off</s);
    assert.ok(!questDrawer({ ...story, quests: armed }, BLANK_QUEST_UI, { chapterId: 'ch_other00001' }).includes('dwe-quest-cutting'), 'a cut belongs to the chapter it was made in');

    // the button sits in the chapter's header with the other tools', before its options
    const { w, cid, sid, chid } = build();
    const campaign = M.findCampaign(w, cid);
    const st = M.findStory(campaign, sid);
    const frame = chapterFrame({ world: w, campaign, story: st, chapter: st.chapters.find(c => c.id === chid), players: [], marking: 'names' }, { tools: questButton(st.quests) });
    assert.ok(frame.indexOf('dwe-quest-button') > 0 && frame.indexOf('dwe-quest-button') < frame.indexOf('dwe-ch-menu'));
});

// ─── The narrator's notes stay out of the words ────────────────────────────

test('quest notes: a reply\'s quests tag is a note tag: never shown as words, and one quiet line where it stood', () => {
    assert.equal(typeof NOTE_TAGS[Q.QUEST_TAG].draw, 'function', 'the tag is on the list of note tags');
    const words = (blocks) => blocks.filter(b => b.kind !== 'note').map(b => b.html.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"')).join('|');    // the words as they are read
    const reply = 'Mara nods at the door.\n\n<say name="Mara">"The buyer wants his ledger."</say>\n\n<quests>\nnew: Get the <ledger> back\ndone: Meet Mara\n</quests>';
    assert.equal(words(blocksOf(reply)), 'Mara nods at the door.|"The buyer wants his ledger."');
    assert.equal(plainText(reply), 'Mara nods at the door. "The buyer wants his ledger."', 'nor read aloud or shown in a preview');
    assert.deepEqual(Q.marksOf(reply).map(m => `${m.kind}:${m.title}`), ['new:Get the <ledger> back', 'done:Meet Mara'], 'the app still reads it');

    // where the tag stood: what was pointed out, as text
    const parts = partsOf({ name: 'Narrator', is_user: false, is_system: false, mes: reply }, makeCast({ characters: [] }, []));
    const row = parts.at(-1);
    assert.match(row.html, /^<div class="dwe-row dwe-tagnote dwe-tagnote-quests">/);
    assert.match(row.html, /Quest pointed out: <b>Get the &lt;ledger&gt; back<\/b>/, 'a title is text, never markup');
    assert.match(row.html, /Pointed out as completed: <b>Meet Mara<\/b>/);
    assert.equal(questNoteHtml({ inner: 'nothing a quest note says' }), '', 'a tag with nothing readable in it leaves no row');
    assert.equal(partsOf({ name: 'Narrator', is_user: false, is_system: false, mes: 'She waits.\n\n<quests>\n</quests>' }, makeCast({ characters: [] }, [])).length, 1);

    // while the reply is being written: nothing of the tag shows at any point, and no row until it has closed
    const tail = '\n\n<quests>\nnew: Get the ledger back\n</quests>';
    for (let n = 1; n <= tail.length; n++) {
        const blocks = blocksOf(`She waits.${tail.slice(0, n)}`, { streaming: true });
        assert.equal(words(blocks), 'She waits.', `after ${JSON.stringify(tail.slice(0, n))}`);
        assert.equal(blocks.some(b => b.kind === 'note'), n === tail.length, 'the note comes with its closing tag');
    }

    // a tag the narrator forgot to close runs to the end of its paragraph: the story after it is still read
    const open = 'She waits.\n\n<quests>\nnew: Get the ledger back\n\nThen the lights go out.';
    assert.equal(words(blocksOf(open)), 'She waits.|Then the lights go out.');
    assert.deepEqual(Q.marksOf(open).map(m => m.title), ['Get the ledger back']);
    assert.equal(words(blocksOf('One.\n\n<quests>new: A</quests>\n\nTwo.\n\n<quests>done: B</quests>')), 'One.|Two.', 'more than one tag');
    assert.deepEqual(Q.marksOf('One.\n\n<quests>new: A</quests>\n\nTwo.\n\n<quests>done: B</quests>').map(m => `${m.kind}:${m.title}`), ['new:A', 'done:B']);
    assert.equal(words(blocksOf('Plain <b>words</b> and a quest for glory.')), 'Plain words and a quest for glory.', 'the word alone is only a word');
    assert.equal(words(blocksOf('I typed <quests>new: X</quests> myself.', { speech: false, own: true })), 'I typed &lt;quests&gt;new: X&lt;/quests&gt; myself.', 'what the player typed stays as typed: only the narrator points quests out');
    assert.deepEqual(Q.suggestionsFrom(Q.emptyQuests(), [{ is_user: true, mes: '<quests>new: X</quests>' }]), []);
});

// ─── What the buttons do, on a story's screen ──────────────────────────────

async function withActions({ failing = false } = {}) {
    const { w, cid, sid, chid } = build();
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    let world = await store.save(w);
    let draws = 0;
    const host = {
        world: () => world,
        setWorld(next) { world = next; },
        route: () => ({ level: 'story', worldId: world.id, campaignId: cid, storyId: sid }),
        draw() { draws++; },
    };
    const played = { ref: { worldId: world.id, campaignId: cid, storyId: sid, chapterId: chid }, prompts: 0 };
    const play = { currentRef: () => played.ref, async beforeGeneration() { played.prompts++; } };
    const messages = [];
    const chat = { messages: () => messages, busy: () => false, connected: () => true, async send() {} };
    const errors = [];
    const broken = { ...store, update: async () => { throw new Error('disk full'); } };
    const actions = makeQuestActions(host, { store: failing ? broken : store, play, chat, now: () => 1000, log: { error: (...a) => errors.push(a), warn: (...a) => errors.push(a) } });
    const quests = () => Q.questsOf(world, sid);
    const stored = async () => Q.questsOf(await store.load(world.id), sid);
    const settle = async () => { for (let i = 0; i < 4; i++) await new Promise(r => setTimeout(r, 2)); };
    const form = (id, fields) => ({ dataset: { id }, fields });
    const btn = (id, extra = {}) => ({ dataset: { id, ...extra } });
    return { actions, store, host, quests, stored, settle, form, btn, played, messages, errors, draws: () => draws, sid, chid, worldId: world.id };
}

/** FormData is the browser's; here a form is its fields. */
function fakeForms(t) {
    const Real = globalThis.FormData;
    globalThis.FormData = class { constructor(form) { this.f = form.fields; } get(k) { return k in this.f ? this.f[k] : null; } };
    t.after(() => { globalThis.FormData = Real; });
}

test('quest actions: adding, changing, completing, reopening and deleting, each saved with the story', async (t) => {
    fakeForms(t);
    const x = await withActions();
    const { actions } = x;
    assert.equal(actions.click('chapter-enter', x.btn('')), false, 'not a quest button: not ours');
    assert.equal(actions.submit('chapter-start', x.form('', {})), false);
    assert.equal(actions.change({ dataset: { action: 'chapter-look' }, checked: true }), false);

    assert.equal(actions.click('quest-add-open', x.btn('')), true);
    assert.equal(actions.view().adding, true);
    assert.equal(actions.submit('quest-save', x.form('', { title: '  Pay   off the debt ', details: 'Forty thousand.', main: 'on' })), true);
    await x.settle();
    let [debt] = x.quests().list;
    assert.deepEqual([debt.title, debt.details, debt.main, debt.status, debt.from, debt.addedAt], ['Pay off the debt', 'Forty thousand.', true, 'open', 'player', 1000]);
    assert.match(debt.id, /^q_[A-Za-z0-9]{10}$/, 'a quest has its own id');
    assert.equal(actions.view().adding, false, 'the form shuts once saved');
    assert.deepEqual((await x.stored()).list.map(q => q.title), ['Pay off the debt'], 'and it is in the world\'s file');

    actions.submit('quest-save', x.form('', { title: 'Meet Mara', details: '' }));
    actions.submit('quest-save', x.form('', { title: '   ', details: 'no title' }));
    await x.settle();
    assert.deepEqual(x.quests().list.map(q => `${q.title}:${q.main}`), ['Pay off the debt:true', 'Meet Mara:false'], 'a quest with no title is not added');
    const mara = x.quests().list[1].id;

    // two quests with one title are still two quests: each button acts on the id it carries
    actions.submit('quest-save', x.form('', { title: 'Meet Mara', details: 'Again?' }));
    await x.settle();
    assert.equal(x.quests().list.length, 2, 'the same quest twice is refused');

    actions.click('quest-edit-open', x.btn(mara));
    assert.equal(actions.view().editing, mara);
    actions.submit('quest-save', x.form(mara, { title: 'Meet Mara at the Afterglow', details: 'Before midnight.', main: 'on' }));
    await x.settle();
    assert.deepEqual(x.quests().list.map(q => `${q.title}:${q.main}`), ['Pay off the debt:false', 'Meet Mara at the Afterglow:true'], 'one main quest: making another the main one unmakes the first');

    actions.click('quest-main', x.btn(mara, { on: '0' }));
    await x.settle();
    assert.equal(Q.mainQuest(x.quests()), null);
    actions.click('quest-main', x.btn(debt.id, { on: '1' }));
    actions.click('quest-done', x.btn(mara));
    await x.settle();
    assert.deepEqual(x.quests().list.map(q => `${q.title}:${q.status}`), ['Pay off the debt:open', 'Meet Mara at the Afterglow:done']);
    assert.equal(x.quests().list[1].endedAt, 1000);

    actions.click('quest-ended', x.btn(''));
    assert.equal(actions.view().ended, true);
    actions.click('quest-edit-open', x.btn(mara));
    assert.equal(actions.view().ended, true, 'the ended quests stay unfolded while one is changed');
    actions.submit('quest-save', x.form(mara, { title: 'Meet Mara at the Afterglow', details: 'Before midnight.', outcome: ' She was late. ' }));
    await x.settle();
    assert.equal(x.quests().list[1].outcome, 'She was late.');
    actions.click('quest-reopen', x.btn(mara));
    actions.click('quest-drop', x.btn(debt.id));
    await x.settle();
    assert.deepEqual(x.quests().list.map(q => `${q.title}:${q.status}`), ['Pay off the debt:dropped', 'Meet Mara at the Afterglow:open']);

    // deleting asks first
    actions.click('quest-delete-ask', x.btn(mara));
    assert.equal(actions.view().confirming, mara);
    assert.equal(x.quests().list.length, 2, 'asking deletes nothing');
    actions.click('quest-cancel', x.btn(''));
    assert.equal(actions.view().confirming, '');
    actions.click('quest-delete-ask', x.btn(mara));
    actions.click('quest-delete-yes', x.btn(mara));
    await x.settle();
    assert.deepEqual((await x.stored()).list.map(q => q.title), ['Pay off the debt']);

    actions.click('quest-more', x.btn(debt.id));
    assert.equal(actions.view().more, debt.id);
    actions.click('quest-more', x.btn(debt.id));
    assert.equal(actions.view().more, '', 'More again folds it away');

    assert.equal(actions.change({ dataset: { action: 'quest-narrator' }, checked: false }), true);
    await x.settle();
    assert.equal((await x.stored()).narrator, 'off');
    assert.ok(x.draws() > 10, 'the screen is drawn again after each press');
    assert.deepEqual(x.errors, []);

    actions.click('quest-add-open', x.btn(''));
    actions.left();
    assert.deepEqual(actions.view(), { ...BLANK_QUEST_UI }, 'leaving the screen forgets what was being asked');
});

test('quest actions: a change is made to the story as the store holds it, and a failed save says so', async (t) => {
    fakeForms(t);
    const x = await withActions();
    // something else changes the world while the screen holds an older copy
    await x.store.update(x.worldId, world => ({ ...world, name: 'Night City 2' }));
    assert.equal(x.host.world().name, 'Night City', 'the screen\'s copy is a moment old');
    x.actions.submit('quest-save', x.form('', { title: 'Pay off the debt', details: '' }));
    await x.settle();
    const saved = await x.store.load(x.worldId);
    assert.equal(saved.name, 'Night City 2', 'the other change is not undone');
    assert.equal(Q.questsOf(saved, x.sid).list.length, 1);
    assert.equal(x.host.world().name, 'Night City 2', 'and the screen takes the world as it was saved');

    const y = await withActions({ failing: true });
    y.actions.click('quest-add-open', y.btn(''));
    y.actions.submit('quest-save', y.form('', { title: 'Pay off the debt', details: '' }));
    await y.settle();
    assert.equal(y.quests().list.length, 0);
    assert.equal(y.actions.view().error, 'That change could not be saved. Nothing was lost; try again.');
    assert.equal(y.actions.view().adding, true, 'the form stays, with what was typed');
    assert.equal(y.errors.length, 1);
});

test('quest actions: a cut lasts through new versions of its reply and ends with the player\'s next message', async () => {
    const x = await withActions();
    const { actions } = x;
    const arm = async (at) => {
        await x.store.update(x.worldId, world => Q.changeQuests(world, x.sid, (log) => {
            const added = Q.findQuest(log, 'q_mara000001') ? log : Q.addQuest(log, { id: 'q_mara000001', title: 'Meet Mara' }, 5).log;
            return Q.armCut(added, 'q_mara000001', { chapterId: x.chid, at }, 6);
        }, 6));
    };
    const cut = async () => (await x.stored()).cut;
    const say = (n) => { x.messages.length = 0; for (let i = 0; i < n; i++) x.messages.push({ mes: 'x' }); };

    await arm(3);
    assert.equal(Q.mainQuest(await x.stored()).id, 'q_mara000001', 'the quest cut to becomes the main quest');
    say(3);
    await actions.beforeGeneration('normal', {}, false);
    assert.ok(await cut(), 'the reply that is the cut: still on');
    say(4);
    await actions.beforeGeneration('regenerate', {}, false);
    await actions.beforeGeneration('swipe', {}, false);
    await actions.beforeGeneration('continue', {}, false);
    assert.ok(await cut(), 'asking for that reply again, or for more of it, keeps the cut');
    await actions.beforeGeneration('normal', {}, true);
    assert.ok(await cut(), 'a dry run changes nothing');
    await actions.beforeGeneration('normal', {}, false);
    assert.equal(await cut(), null, 'asking for a further reply: the story has moved past the cut');
    assert.equal(x.host.world().campaigns[0].stories[0].quests.cut, null, 'and the screens know');

    await arm(3);
    say(6);
    await actions.beforeGeneration('swipe', {}, false);
    assert.equal(await cut(), null, 'a new version of a later reply is not the cut');

    await arm(3);
    say(4);
    x.played.prompts = 0;
    await actions.messageSent();
    assert.equal(await cut(), null, 'the player\'s next message ends the cut');
    assert.equal(x.played.prompts, 1, 'and the prompts are set again without it, before the reply is asked for');
    await actions.messageSent();
    assert.equal(x.played.prompts, 1, 'no cut: nothing to do');

    // a cut made in another chapter of the story does not reach this one
    await x.store.update(x.worldId, world => Q.changeQuests(world, x.sid, log => Q.armCut(log, 'q_mara000001', { chapterId: 'ch_other00001', at: 0 }, 7), 7));
    say(0);
    await actions.beforeGeneration('normal', {}, false);
    assert.equal(await cut(), null);

    // no chapter in play: nothing is read or changed
    await arm(3);
    x.played.ref = null;
    await actions.beforeGeneration('normal', {}, false);
    await actions.messageSent();
    assert.ok(await cut());
    assert.deepEqual(x.errors, []);
});
