/**
 * Scene Zero intros (src/openings.js, src/openingScreens.js,
 * src/openingActions.js): a campaign's list of the ways a story can begin,
 * a story's own copy of one, the form that makes a new story, and what the
 * buttons do. All plain: no browser, no SillyTavern.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { addOpening, setOpening, removeOpening, findOpening, copyOf, setStoryOpening, inPool, poolFull, chosen, fillNames, PICK, offersAll, firstPick, settleOpening } from '../src/openings.js';
import { renderIntros, renderNewStory, renderStoryIntro, introPick, startOf, SWIPES_NOTE } from '../src/openingScreens.js';
import { makeOpeningActions } from '../src/openingActions.js';
import { renderScreen } from '../src/screens.js';
import { makePlay } from '../src/play.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { emptyLibrary, addCharacter } from '../src/library.js';
import { worldIds, textsOf, reId } from '../src/worldFile.js';
import { chapterRef } from '../src/chapters.js';

let n = 0;
const rnd = () => { n = (n + 7) % 36; return n / 36; };    // different ids, the same every run

/** A world with one campaign that has two intros, and a story with no chapters. */
function build() {
    let w = M.makeWorld('Night City', 1, rnd);
    const c = M.addCampaign(w, 'Escrow', 2, rnd); w = c.world;
    const a = addOpening(w, c.campaign.id, { title: 'Under the overpass', text: 'Rain. {{user}} is late.' }, 3, rnd); w = a.world;
    const b = addOpening(w, c.campaign.id, { title: 'The noodle bar', text: '{{user}} wakes on a bench.' }, 4, rnd); w = b.world;
    const s = M.addStory(w, c.campaign.id, 'Jack', 5, rnd); w = s.world;
    return { w, cid: c.campaign.id, sid: s.story.id, rain: a.opening, bar: b.opening };
}
const campaignOf = (w, cid) => M.findCampaign(w, cid);
const storyOf = (w, cid, sid) => M.findStory(campaignOf(w, cid), sid);
const LIBRARY = { characters: [{ id: 'char_jack0001', name: 'Jack', kind: 'player' }, { id: 'char_eli00001', name: 'Eli', kind: 'player' }, { id: 'char_mara0001', name: 'Mara', kind: 'npc' }] };

// ─── The records ───────────────────────────────────────────────────────────

test('a campaign keeps its intros and a story its own copy, through a save', () => {
    const { w, cid, sid, rain } = build();
    const withCopy = setStoryOpening(w, cid, sid, copyOf(rain), 6);
    const back = M.normalizeWorld(JSON.parse(JSON.stringify(withCopy)));
    assert.deepEqual(campaignOf(back, cid).openings.map(o => o.title), ['Under the overpass', 'The noodle bar']);
    assert.deepEqual(storyOf(back, cid, sid).opening, { title: 'Under the overpass', text: 'Rain. {{user}} is late.', from: rain.id });
    assert.equal(back.openings.length, 0, 'the world itself keeps none');

    // what a file may hold that is not an intro is dropped
    const odd = M.normalizeCampaign({ id: 'c_odd0000001', name: 'Odd', openings: [{ id: 'op_ok00000001', title: 'Ok', text: 'Text.' }, { id: 'op_blank00001', title: 'No text', text: '   ' }, { id: 'nope', text: 'x' }, 'x', { id: 'op_ok00000001', text: 'again' }], stories: [
        { id: 's_odd0000001', opening: { title: 'T', text: '', from: 'op_ok00000001' } },
        { id: 's_odd0000002', opening: { title: '  Mine  ', text: '  It rains.  ', from: 'not-an-id' } },
        { id: 's_odd0000003' },
    ] });
    assert.deepEqual(odd.openings, [{ id: 'op_ok00000001', title: 'Ok', text: 'Text.' }]);
    assert.equal(odd.stories[0].opening, null, 'an intro without text is no intro');
    assert.deepEqual(odd.stories[1].opening, { title: 'Mine', text: 'It rains.', from: '' });
    assert.equal(odd.stories[2].opening, null);

    const many = M.normalizeCampaign({ id: 'c_many000001', openings: Array.from({ length: M.MAX_OPENINGS + 5 }, (_, i) => ({ id: `op_many${String(i).padStart(6, '0')}`, text: `Intro ${i}` })) });
    assert.equal(many.openings.length, M.MAX_OPENINGS);
});

test('a story can be made with its intro, or with only a name as before', () => {
    const { w, cid, rain } = build();
    const plain = M.addStory(w, cid, 'Eli', 9, rnd);
    assert.equal(plain.story.name, 'Eli');
    assert.equal(plain.story.opening, null);
    const made = M.addStory(w, cid, { name: 'Vega', opening: copyOf(rain) }, 9, rnd);
    assert.deepEqual(made.story.opening, { title: rain.title, text: rain.text, from: rain.id });
    assert.equal(M.addStory(w, 'c_gone000001', { name: 'x' }, 9, rnd), null);
});

test('openings saved on a world, as older files have them, are handed to each of its campaigns', () => {
    const old = { id: 'op_old0000001', title: 'Rain', text: 'It rains.' };
    const raw = {
        id: 'w_old0000001', name: 'Old', openings: [old],
        campaigns: [
            { id: 'c_old0000001', name: 'One', stories: [] },
            { id: 'c_old0000002', name: 'Two', openings: [{ id: 'op_two0000001', title: 'Its own', text: 'Snow.' }], stories: [] },
        ],
    };
    const w = M.normalizeWorld(raw);
    assert.deepEqual(w.openings, [], 'the world keeps none');
    assert.deepEqual(w.campaigns[0].openings, [old]);
    assert.deepEqual(w.campaigns[1].openings.map(o => o.id), ['op_two0000001', 'op_old0000001'], 'after its own');
    const again = M.normalizeWorld(JSON.parse(JSON.stringify(w)));
    assert.deepEqual(again, w, 'read again, nothing is handed over twice');
    assert.equal(removeOpening(again, 'c_old0000001', old.id, 9).campaigns[0].openings.length, 0, 'and one deleted from a campaign stays deleted');

    // a world with no campaign yet holds them until it has one
    const alone = M.normalizeWorld({ id: 'w_alone00001', name: 'Alone', openings: [old], campaigns: [] });
    assert.deepEqual(alone.openings, [old]);
    const later = M.normalizeWorld(JSON.parse(JSON.stringify(M.addCampaign(alone, 'First', 5, rnd).world)));
    assert.deepEqual(later.campaigns[0].openings, [old]);
    assert.deepEqual(later.openings, []);
});

// ─── A campaign's list ─────────────────────────────────────────────────────

test('intros are added, changed and removed on their campaign, by id', () => {
    const { w, cid, rain, bar } = build();
    assert.match(rain.id, /^op_[a-z0-9]{10}$/);
    assert.equal(findOpening(campaignOf(w, cid), bar.id).title, 'The noodle bar');
    assert.equal(findOpening(campaignOf(w, cid), 'op_nothere001'), null);

    const none = addOpening(w, cid, { title: 'Empty', text: '   ' }, 6, rnd);
    assert.equal(none.opening, null);
    assert.equal(none.world, w, 'an intro with no text adds nothing');
    assert.equal(addOpening(w, 'c_gone000001', { text: 'x' }, 6, rnd).opening, null);

    const changed = setOpening(w, cid, rain.id, { title: 'Kessler', text: 'Nine days of rain.' }, 7);
    assert.deepEqual(findOpening(campaignOf(changed, cid), rain.id), { id: rain.id, title: 'Kessler', text: 'Nine days of rain.' });
    assert.equal(changed.updatedAt, 7);
    assert.equal(setOpening(w, cid, rain.id, { text: '  ' }, 7), w, 'it is never left without text');
    assert.equal(setOpening(w, cid, 'op_nothere001', { text: 'x' }, 7), w);
    assert.equal(findOpening(campaignOf(setOpening(w, cid, rain.id, { title: 'Only the title' }, 7), cid), rain.id).text, rain.text);

    const fewer = removeOpening(w, cid, rain.id, 8);
    assert.deepEqual(campaignOf(fewer, cid).openings.map(o => o.id), [bar.id]);
    assert.equal(removeOpening(w, cid, 'op_nothere001', 8), w);

    let full = w;
    for (let i = 0; i < M.MAX_OPENINGS; i++) full = addOpening(full, cid, { text: `Intro ${i}` }, 9, rnd).world;
    assert.equal(campaignOf(full, cid).openings.length, M.MAX_OPENINGS);
    assert.equal(poolFull(campaignOf(full, cid)), true);
    assert.equal(poolFull(campaignOf(w, cid)), false);
});

test('a story\'s copy and the campaign\'s list never change each other', () => {
    const { w, cid, sid, rain } = build();
    let next = setStoryOpening(w, cid, sid, copyOf(rain), 6);
    assert.equal(inPool(campaignOf(next, cid), storyOf(next, cid, sid).opening), true);

    // the story's copy is changed: the campaign's is as it was
    next = setStoryOpening(next, cid, sid, { ...storyOf(next, cid, sid).opening, text: 'Rain. Jack is early, for once.' }, 7);
    assert.equal(findOpening(campaignOf(next, cid), rain.id).text, 'Rain. {{user}} is late.');
    assert.equal(storyOf(next, cid, sid).opening.from, rain.id, 'it still says where it came from');
    assert.equal(inPool(campaignOf(next, cid), storyOf(next, cid, sid).opening), false, 'its text is its own now');

    // the campaign's is changed, then deleted: the story's copy stays
    next = setOpening(next, cid, rain.id, { text: 'Another rain entirely.' }, 8);
    assert.equal(storyOf(next, cid, sid).opening.text, 'Rain. Jack is early, for once.');
    next = removeOpening(next, cid, rain.id, 9);
    assert.equal(storyOf(next, cid, sid).opening.text, 'Rain. Jack is early, for once.');

    assert.equal(storyOf(setStoryOpening(next, cid, sid, null, 10), cid, sid).opening, null, 'taken off');
    assert.equal(setStoryOpening(next, cid, 's_gone000001', copyOf(rain), 10), next);
});

test('the intro a form chose: one of the campaign\'s, one written there, the story\'s own, or none', () => {
    const { w, cid, sid, rain } = build();
    const campaign = campaignOf(w, cid);
    const story = storyOf(setStoryOpening(w, cid, sid, { title: 'Mine', text: 'My own.' }, 6), cid, sid);

    assert.deepEqual(chosen(campaign, null, { openingId: rain.id }), { opening: { title: rain.title, text: rain.text, from: rain.id } });
    assert.match(chosen(campaign, null, { openingId: 'op_nothere001' }).error, /no longer in this campaign/);
    assert.deepEqual(chosen(campaign, null, { openingId: PICK.none, opening: 'typed anyway' }), { opening: null });
    assert.deepEqual(chosen(campaign, null, { openingId: PICK.own, opening: '  A one-off.  ' }), { opening: { title: '', text: 'A one-off.', from: '' } });
    assert.deepEqual(chosen(campaign, story, { openingId: PICK.story }), { opening: { title: 'Mine', text: 'My own.', from: '' } });
    assert.match(chosen(campaign, storyOf(w, cid, sid), { openingId: PICK.story }).error, /no intro of its own/);

    // nothing typed, or nothing picked: no intro, unless a choice has to be made
    assert.deepEqual(chosen(campaign, null, { openingId: PICK.own, opening: ' ' }), { opening: null });
    assert.deepEqual(chosen(campaign, null, {}), { opening: null });
    assert.match(chosen(campaign, null, { openingId: PICK.own, opening: ' ' }, { must: true }).error, /Write the intro first/);
    assert.match(chosen(campaign, null, {}, { must: true }).error, /Pick how the story begins/);
    const bare = { openings: [] };
    assert.deepEqual(chosen(bare, null, { openingId: PICK.own, opening: '' }, { must: true }), { opening: null }, 'with nothing to choose from, an empty box is simply no intro');
});

test('every intro at once: picked to begin with when there are two or more, the first to open on and the rest as its swipes', () => {
    const { w, cid, rain, bar } = build();
    const campaign = campaignOf(w, cid);
    assert.equal(offersAll(campaign), true);
    assert.equal(firstPick(campaign), PICK.all);
    const one = { ...campaign, openings: [rain] };
    assert.equal(offersAll(one), false, 'one intro is not a choice of swipes');
    assert.equal(firstPick(one), rain.id, 'a lone intro is picked to begin with');
    assert.equal(firstPick({ ...campaign, openings: [] }), PICK.own, 'with none, the box to write one');
    assert.equal(firstPick(null), PICK.own);

    assert.deepEqual(chosen(campaign, null, { openingId: PICK.all, opening: 'typed anyway' }), {
        opening: { title: rain.title, text: rain.text, from: rain.id },
        rest: [{ title: bar.title, text: bar.text, from: bar.id }],
    }, 'copies, in the list\'s order');
    assert.match(chosen({ ...campaign, openings: [] }, null, { openingId: PICK.all }).error, /no intros any more/);
    const picked = chosen(campaign, null, { openingId: PICK.all });
    picked.opening.text = 'changed';
    assert.equal(campaignOf(w, cid).openings[0].text, rain.text, 'a copy: changing it changes nothing in the list');
});

test('one intro picked at a story\'s start opens first, with the campaign\'s others after it as swipes', () => {
    const { w, cid, sid, rain, bar } = build();
    const campaign = campaignOf(w, cid);
    const copy = (o) => ({ title: o.title, text: o.text, from: o.id });

    // Dazia, on a card, 19 Dec 2026: "Yes, picked one first"
    assert.deepEqual(chosen(campaign, null, { openingId: bar.id }, { swipes: true }), { opening: copy(bar), rest: [copy(rain)] });
    assert.deepEqual(chosen(campaign, null, { openingId: rain.id }, { swipes: true }), { opening: copy(rain), rest: [copy(bar)] });
    const third = addOpening(w, cid, { title: 'The broker', text: 'An empty office.' }, 6, rnd);
    assert.deepEqual(chosen(campaignOf(third.world, cid), null, { openingId: bar.id }, { swipes: true }).rest.map(o => o.from), [rain.id, third.opening.id], 'the others keep the list\'s order');
    const twin = addOpening(w, cid, { title: 'Rain again', text: rain.text }, 6, rnd);
    assert.deepEqual(chosen(campaignOf(twin.world, cid), null, { openingId: rain.id }, { swipes: true }).rest, [copy(bar)], 'the same words are never a swipe of themselves');
    assert.deepEqual(chosen({ ...campaign, openings: [rain] }, null, { openingId: rain.id }, { swipes: true }), { opening: copy(rain) }, 'a lone intro has no others');

    // not at a story's start (a later chapter, or the story's own intro being chosen): only the one picked
    assert.deepEqual(chosen(campaign, null, { openingId: bar.id }), { opening: copy(bar) });

    // the story's own copy, taken from the list: the others after it; written for it alone, or not a start: none
    const taken = storyOf(setStoryOpening(w, cid, sid, copyOf(bar), 6), cid, sid);
    assert.deepEqual(chosen(campaign, taken, { openingId: PICK.story }, { swipes: true }), { opening: copy(bar), rest: [copy(rain)] });
    assert.deepEqual(chosen(campaign, taken, { openingId: PICK.story }), { opening: copy(bar) });
    const edited = storyOf(setStoryOpening(w, cid, sid, { ...copyOf(bar), text: 'Jack wakes on a bench, again.' }, 6), cid, sid);
    assert.deepEqual(chosen(campaign, edited, { openingId: PICK.story }, { swipes: true }).rest, [copy(rain)], 'changed since: still the story\'s, first, with the others after it');
    const own = storyOf(setStoryOpening(w, cid, sid, { title: 'Mine', text: 'My own.' }, 6), cid, sid);
    assert.deepEqual(chosen(campaign, own, { openingId: PICK.story }, { swipes: true }), { opening: { title: 'Mine', text: 'My own.', from: '' } });
    const gone = storyOf(setStoryOpening(w, cid, sid, { ...copyOf(bar), from: 'op_nothere001' }, 6), cid, sid);
    assert.equal(chosen(campaign, gone, { openingId: PICK.story }, { swipes: true }).rest, undefined, 'taken from an intro since deleted: only the story\'s');

    // written here, or none: nothing comes after it
    assert.deepEqual(chosen(campaign, null, { openingId: PICK.own, opening: 'A one-off.' }, { swipes: true }), { opening: { title: '', text: 'A one-off.', from: '' } });
    assert.deepEqual(chosen(campaign, null, { openingId: PICK.none }, { swipes: true }), { opening: null });

    // the story is settled on whichever shows, and named after it when it was named after the one picked
    const ids = { campaignId: cid, storyId: sid };
    let begun = M.rename(setStoryOpening(w, cid, sid, copyOf(bar), 6), [cid, sid], bar.title, 6);
    begun = M.addChapter(begun, cid, sid, { title: '', players: ['char_jack0001'] }, 7, rnd).world;
    const chapterId = storyOf(begun, cid, sid).chapters[0].id;
    const shown = { is_user: false, mes: 'Rain. Jack is late.', swipe_id: 1, swipes: ['Jack wakes on a bench.', 'Rain. Jack is late.'] };
    const settled = storyOf(settleOpening(begun, { ...ids, chapterId }, shown, 'Jack', 8), cid, sid);
    assert.deepEqual(settled.opening, copy(rain));
    assert.equal(settled.name, rain.title);
});

test('{{user}} in an intro becomes whoever plays', () => {
    assert.equal(fillNames('{{user}} wakes. Nobody knows {{ User }} here, {{USER}}.', 'Jack'), 'Jack wakes. Nobody knows Jack here, Jack.');
    assert.equal(fillNames('{{user}} wake.', 'Jack and Eli'), 'Jack and Eli wake.');
    assert.equal(fillNames('{{user}} pays $1.', '$& Co'), '$& Co pays $1.', 'a name is never read as a pattern');
    assert.equal(fillNames('{{user}} wakes.', ''), '{{user}} wakes.', 'no name to give: left as written');
    assert.equal(fillNames('{{char}} waits for {user}.', 'Jack'), '{{char}} waits for {user}.');
    assert.equal(fillNames(null, 'Jack'), '');
});

// ─── A chapter started with one ────────────────────────────────────────────

async function home() {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const characters = makeLibraryStore(disk);
    let lib = emptyLibrary();
    const jack = addCharacter(lib, { name: 'Jack', kind: 'player' }, 1); lib = jack.library;
    const eli = addCharacter(lib, { name: 'Eli', kind: 'player' }, 1); lib = eli.library;
    await characters.save(lib);
    const chats = [];
    const st = { userName: () => 'Dazia', async setUserName() {}, async createChat(x) { chats.push(x); }, async openChat() {}, currentRef: () => st.ref || null, applyPrompts() {}, ref: null, messages: [] };
    st.chat = { messages: () => st.messages, busy: () => false };
    const play = makePlay({ store, characters, st, nameBefore: { get: () => '', set() {} }, log: { error() {}, warn() {} } });
    return { store, play, chats, st, jack: jack.character, eli: eli.character };
}

test('starting a chapter fills in the players\' names, and keeps the intro as written', async () => {
    const t = await home();
    const { w, cid, rain } = build();
    await t.store.save(w);

    // a story that is made for the chapter is saved with it, in one step
    const made = M.addStory(w, cid, { name: 'The long way back', opening: copyOf(rain) }, 20, rnd);
    const r = await t.play.start(made.world, cid, made.story.id, { title: '', playerIds: [t.jack.id, t.eli.id], opening: rain.text });
    assert.equal(t.chats[0].opening, 'Rain. Jack and Eli is late.');
    assert.equal(t.chats[0].userName, 'Jack and Eli');
    const saved = await t.store.load(w.id);
    const story = storyOf(saved, cid, made.story.id);
    assert.equal(story.name, 'The long way back');
    assert.equal(story.chapters.length, 1);
    assert.equal(story.chapters[0].id, r.chapter.id);
    assert.equal(story.opening.text, 'Rain. {{user}} is late.', 'the story\'s copy keeps {{user}}: only the chat has the name');
    assert.equal(campaignOf(saved, cid).openings.length, 2, 'nothing was added to the campaign\'s list');

    // an opening written for a chapter and kept goes to the campaign's list, as it was written
    await t.play.start(saved, cid, made.story.id, { title: 'Two', playerIds: [t.jack.id], opening: 'Morning. {{user}} has not slept.', keepOpening: true });
    assert.equal(t.chats[1].opening, 'Morning. Jack has not slept.');
    const kept = campaignOf(await t.store.load(w.id), cid).openings;
    assert.deepEqual(kept.map(o => [o.title, o.text]).pop(), ['Two', 'Morning. {{user}} has not slept.']);
});

test('a story begun with every intro: its chat opens on the first with the rest as swipes, and the story keeps the one showing once it is played on', async () => {
    const t = await home();
    const { w, cid, rain, bar } = build();
    await t.store.save(w);
    const pick = chosen(campaignOf(w, cid), null, { openingId: PICK.all });
    const made = M.addStory(w, cid, { name: pick.opening.title, opening: pick.opening }, 20, rnd);
    const r = await t.play.start(made.world, cid, made.story.id, { title: '', playerIds: [t.jack.id], opening: pick.opening.text, more: pick.rest.map(o => o.text) });
    assert.equal(t.chats[0].opening, 'Rain. Jack is late.');
    assert.deepEqual(t.chats[0].more, ['Jack wakes on a bench.'], 'names filled in the swipes too');
    const ids = { campaignId: cid, storyId: made.story.id, chapterId: r.chapter.id };

    // the first message as SillyTavern keeps it, swiped to the second intro
    const swiped = { is_user: false, mes: 'Jack wakes on a bench.', swipe_id: 1, swipes: ['Rain. Jack is late.', 'Jack wakes on a bench.'] };
    const settled = settleOpening(r.world, ids, swiped, 'Jack', 30);
    const story = storyOf(settled, cid, made.story.id);
    assert.deepEqual(story.opening, { title: bar.title, text: bar.text, from: bar.id }, 'the story\'s copy is the one showing, as written');
    assert.equal(story.name, bar.title, 'named after its intro, so the name follows');
    assert.equal(settleOpening(settled, ids, swiped, 'Jack', 31), settled, 'already holding it: the same world back');

    // a story given a name of its own keeps it
    const named = M.rename(r.world, [cid, made.story.id], 'The long way', 25);
    assert.equal(storyOf(settleOpening(named, ids, swiped, 'Jack', 30), cid, made.story.id).name, 'The long way');
    assert.equal(storyOf(settleOpening(named, ids, swiped, 'Jack', 30), cid, made.story.id).opening.from, bar.id);

    // nothing to settle: one version, the player's own message, an edited text, another chapter
    assert.equal(settleOpening(r.world, ids, { is_user: false, mes: 'Jack wakes on a bench.' }, 'Jack', 30), r.world);
    assert.equal(settleOpening(r.world, ids, { ...swiped, is_user: true }, 'Jack', 30), r.world);
    assert.equal(settleOpening(r.world, ids, { ...swiped, mes: 'Jack wakes on a bench. Edited.' }, 'Jack', 30), r.world);
    assert.equal(settleOpening(r.world, { ...ids, chapterId: 'ch_other00001' }, swiped, 'Jack', 30), r.world);
    assert.equal(settleOpening(r.world, ids, null, 'Jack', 30), r.world);

    // in play: when a reply starts, the one showing is saved on the story
    const playing = await home();
    await playing.store.save(w);
    const m2 = M.addStory(w, cid, { name: pick.opening.title, opening: pick.opening }, 20, rnd);
    const r2 = await playing.play.start(m2.world, cid, m2.story.id, { title: '', playerIds: [playing.jack.id], opening: pick.opening.text, more: pick.rest.map(o => o.text) });
    playing.st.ref = chapterRef(w.id, cid, m2.story.id, r2.chapter.id);
    playing.st.messages = [{ ...swiped, mes: 'Jack wakes on a bench.' }, { is_user: true, mes: 'I get up.' }];
    await playing.play.beforeGeneration();
    await new Promise(res => setTimeout(res, 5));
    const after = storyOf(await playing.store.load(w.id), cid, m2.story.id);
    assert.equal(after.opening.from, bar.id);
    assert.equal(after.name, bar.title);
});

// ─── A world's file ────────────────────────────────────────────────────────

test('a world\'s file counts the intros among the world\'s ids and texts, and new ids keep a story\'s copy tied to its intro', () => {
    const { w, cid, sid, rain, bar } = build();
    const world = setStoryOpening(w, cid, sid, copyOf(bar), 6);
    const ids = worldIds(world);
    assert.ok(ids.has(rain.id) && ids.has(bar.id));
    assert.ok(textsOf(world).includes('Rain. {{user}} is late.'));
    assert.ok(textsOf(world).includes('{{user}} wakes on a bench.'));

    const { world: copy, idMap } = reId(world, rnd);
    const c = copy.campaigns[0];
    assert.notEqual(c.openings[1].id, bar.id);
    assert.equal(c.openings[1].id, idMap.get(bar.id));
    assert.equal(c.stories[0].opening.from, c.openings[1].id, 'the copy still names the intro it came from');
    assert.deepEqual(M.normalizeWorld(JSON.parse(JSON.stringify(copy))).campaigns[0].openings.map(o => o.title), ['Under the overpass', 'The noodle bar']);
});

// ─── The screens ───────────────────────────────────────────────────────────

test('the start of a text is one line, cut at a word', () => {
    assert.equal(startOf('Short.\n\nTwo  lines.'), 'Short. Two lines.');
    const long = startOf('word '.repeat(80), 40);
    assert.ok(long.length <= 41 && long.endsWith('…') && !long.includes('  '));
});

test('a campaign\'s screen lists its intros, each with Start a story, Edit and Delete', () => {
    const { w, cid, rain, bar } = build();
    const route = { level: 'campaign', worldId: w.id, campaignId: cid };
    const html = renderScreen(route, { world: w, library: LIBRARY });
    assert.match(html, /<h2 class="dwe-h2">Scene Zero intros<\/h2>/);
    assert.ok(html.indexOf('Scene Zero intros') > html.indexOf('>Stories<'), 'after the stories');
    for (const o of [rain, bar]) {
        assert.match(html, new RegExp(`data-action="story-new-open" data-id="${o.id}"`));
        assert.match(html, new RegExp(`data-action="intro-edit" data-id="${o.id}"`));
        assert.match(html, new RegExp(`data-action="intro-delete-ask" data-id="${o.id}"`));
    }
    assert.match(html, /<span class="dwe-item-name">Under the overpass<\/span><span class="dwe-item-meta">Rain\. \{\{user\}\} is late\.<\/span>/);
    assert.match(html, /data-action="intro-new">\+ New intro</);
    assert.match(html, /class="dwe-add" data-action="story-new-open">\+ New story</, 'the button that makes a story');
    assert.ok(!html.includes('data-action="add-open"'), 'the plain name box is gone from this screen');

    const campaign = campaignOf(w, cid);
    assert.match(renderIntros({ ...campaign, openings: [] }), /No intros yet\./);
    assert.match(renderIntros({ ...campaign, openings: [{ id: 'op_untitled001', title: '', text: 'x' }] }), />Untitled intro</);

    // the form: a new one under the list, an existing one in its row's place, with what was typed kept
    const adding = renderIntros(campaign, { introForm: 'new', error: 'An intro needs its text: how the story begins.', draft: { title: 'Half <typed>', text: '' } });
    assert.match(adding, /<form class="dwe-start dwe-sheet dwe-intro-form" data-action="intro-save">/);
    assert.match(adding, /value="Half &lt;typed&gt;"/);
    assert.match(adding, /role="alert">An intro needs its text/);
    assert.ok(!adding.includes('data-action="intro-new"'));
    const editing = renderIntros(campaign, { introForm: rain.id });
    assert.match(editing, new RegExp(`data-action="intro-save" data-id="${rain.id}"`));
    assert.match(editing, />Rain\. \{\{user\}\} is late\.<\/textarea>/);
    assert.ok(!editing.includes(`data-action="intro-edit" data-id="${rain.id}"`), 'its row gives way to its form');
    assert.match(editing, new RegExp(`data-action="intro-edit" data-id="${bar.id}"`));

    // deleting asks first, and says a story's copy stays
    const asking = renderIntros(campaign, { introAsking: bar.id });
    assert.match(asking, /Delete "The noodle bar"\? Stories that began with it keep their own copy\./);
    assert.match(asking, new RegExp(`data-action="intro-delete-yes" data-id="${bar.id}"`));

    const full = { ...campaign, openings: Array.from({ length: M.MAX_OPENINGS }, (_, i) => ({ id: `op_full${String(i).padStart(6, '0')}`, title: `I${i}`, text: 'x' })) };
    assert.match(renderIntros(full), /as many intros as it can keep \(40\)/);
    assert.ok(!renderIntros(full).includes('data-action="intro-new"'));
});

test('the new story form: a name, how it begins, who plays, and Start', () => {
    const { w, cid, rain, bar } = build();
    const campaign = campaignOf(w, cid);
    const html = renderNewStory(w, campaign, LIBRARY, { storyForm: true });
    assert.match(html, /<form class="dwe-start dwe-sheet dwe-intro-form dwe-intro-story" data-action="story-start">/);
    assert.ok(html.indexOf('name="name"') < html.indexOf('name="openingId"') && html.indexOf('name="openingId"') < html.indexOf('name="players"'), 'in the order they are chosen');
    // all of them as swipes (picked to start with, as the campaign has two), every intro, one written here, and none
    assert.match(html, /type="radio" name="openingId" value="all" checked>/);
    for (const value of [rain.id, bar.id, 'new', 'none']) assert.match(html, new RegExp(`type="radio" name="openingId" value="${value}">`));
    assert.equal((html.match(/name="openingId"[^>]* checked/g) || []).length, 1, 'only one is picked');
    assert.ok(html.indexOf('value="all"') < html.indexOf(`value="${rain.id}"`), 'all of them comes first');
    assert.match(html, /<strong>All of them, as swipes<\/strong>/);
    assert.match(html, /It opens on &quot;Under the overpass&quot;; swipe to the other one\./);
    assert.ok(html.includes(`<p class="dwe-item-meta dwe-intro-swipes">${SWIPES_NOTE}</p>`), 'says one picked brings the others after it');
    assert.ok(!renderNewStory(w, { ...campaign, openings: [rain] }, LIBRARY, { storyForm: true }).includes('dwe-intro-swipes'), 'not with one intro');
    assert.match(html, /<strong>Write one just for this story<\/strong>/);
    assert.match(html, /<strong>No intro<\/strong>/);
    assert.match(html, /Write \{\{user\}\} where the player character's name goes/);
    // players only, none ticked when there is more than one
    assert.match(html, /name="players" value="char_jack0001"> Jack/);
    assert.match(html, /name="players" value="char_eli00001"> Eli/);
    assert.ok(!html.includes('char_mara0001'));
    assert.match(html, /name="how" value="start">Start the story</);
    assert.match(html, /name="how" value="only">Only make the story</);
    assert.ok(html.indexOf('value="start"') < html.indexOf('value="only"'), 'Start is the form\'s own button');

    // a lone player is ticked already
    const lone = renderNewStory(w, campaign, { characters: [LIBRARY.characters[0]] }, { storyForm: true });
    assert.match(lone, /name="players" value="char_jack0001" checked/);

    // what was typed and picked is kept, with the error in the form
    const kept = renderNewStory(w, campaign, LIBRARY, { storyForm: true, error: 'Pick at least one player character.', draft: { name: 'The <long> way', players: ['char_eli00001'], openingId: bar.id, opening: 'draft', keepOpening: true } });
    assert.match(kept, /value="The &lt;long&gt; way"/);
    assert.match(kept, new RegExp(`value="${bar.id}" checked`));
    assert.match(kept, /value="char_eli00001" checked/);
    assert.match(kept, /name="keepOpening" checked/);
    assert.match(kept, /role="alert">Pick at least one player character\./);
    const whole = renderScreen({ level: 'campaign', worldId: w.id, campaignId: cid }, { world: w, library: LIBRARY, ui: { storyForm: true, error: 'Pick at least one player character.' } });
    assert.equal((whole.match(/Pick at least one player character/g) || []).length, 1, 'the error shows once, in the form');

    // it says which chapter starting it would finish
    const playing = M.addChapter(w, cid, campaign.stories[0].id, { title: 'The drop', players: ['char_jack0001'] }, 9, rnd).world;
    assert.match(renderNewStory(playing, campaignOf(playing, cid), LIBRARY, { storyForm: true }), /Starting it finishes "The drop" in the story "Jack", the chapter open now\./);

    // with no intros there is only the box, and an empty box is no intro
    const bare = renderNewStory(w, { ...campaign, openings: [] }, LIBRARY, { storyForm: true });
    assert.match(bare, /<input type="hidden" name="openingId" value="new">/);
    assert.ok(!bare.includes('type="radio"'));
    assert.match(bare, /Leave it empty to start on an empty chat\./);

    // with nobody to play, or the characters unread, it can still be made
    const nobody = renderNewStory(w, campaign, { characters: [LIBRARY.characters[2]] }, { storyForm: true });
    assert.match(nobody, /There is no player character yet\./);
    assert.ok(!nobody.includes('value="start"'));
    assert.match(nobody, /class="dwe-btn dwe-btn-main" name="how" value="only"/);
    assert.match(renderNewStory(w, campaign, null, { storyForm: true }), /The characters could not be read/);

    assert.match(renderNewStory(w, campaign, LIBRARY, { storyForm: true, busy: true }), /value="start" disabled>[\s\S]*Starting…/);
});

test('the choice of an intro shows the box only where one is written', () => {
    const { w, cid, sid, rain } = build();
    const campaign = campaignOf(w, cid);
    const d = { openingId: 'new', opening: 'Typed <here>', keepOpening: false };
    const html = introPick(campaign, d);
    assert.match(html, /<div class="dwe-intro-pick"><div class="dwe-checks dwe-openings">/);
    assert.match(html, /value="new" checked/);
    assert.match(html, />Typed &lt;here&gt;<\/textarea>/);
    assert.ok(!html.includes('value="none"') && !html.includes('value="story"'));
    assert.match(introPick(campaign, { ...d, openingId: 'op_nothere001' }), /value="new">/, 'a choice that is gone is no choice');

    // the story's own comes first where it is offered
    const story = { ...storyOf(w, cid, sid), opening: { title: 'Mine', text: 'My own way in.', from: '' } };
    const own = introPick(campaign, { openingId: 'story', opening: '' }, { story, offerStory: true });
    assert.match(own, /value="story" checked>\s*<span><strong>This story&#39;s intro: Mine<\/strong><span class="dwe-item-meta">My own way in\.<\/span>/);
    assert.ok(own.indexOf('value="story"') < own.indexOf(`value="${rain.id}"`));
    assert.ok(!introPick(campaign, d, { story }).includes('value="story"'), 'only where it is asked for');

    // a full list can't take another
    const full = { ...campaign, openings: Array.from({ length: M.MAX_OPENINGS }, (_, i) => ({ id: `op_full${String(i).padStart(6, '0')}`, title: `I${i}`, text: 'x' })) };
    assert.ok(!introPick(full, d).includes('keepOpening'));
});

test('a story\'s screen shows its own intro, and the first chapter opens with it', () => {
    const { w, cid, sid, rain } = build();
    const route = { level: 'story', worldId: w.id, campaignId: cid, storyId: sid };
    const none = renderScreen(route, { world: w, library: LIBRARY });
    assert.match(none, /<h2 class="dwe-h2">Scene Zero<\/h2>\s*<p class="dwe-empty">No intro yet\./);
    assert.match(none, /data-action="story-intro-pick">Choose an intro</);
    assert.ok(none.indexOf('Scene Zero') < none.indexOf('>Chapters<'), 'before the chapters');

    const withIntro = setStoryOpening(w, cid, sid, copyOf(rain), 6);
    const html = renderScreen(route, { world: withIntro, library: LIBRARY });
    assert.match(html, /<p class="dwe-intro-name">Under the overpass<\/p>/);
    assert.match(html, /<p class="dwe-about-text">Rain\. \{\{user\}\} is late\.<\/p>/);
    assert.match(html, /This story's first chapter opens with it\./);
    for (const action of ['story-intro-edit', 'story-intro-pick', 'story-intro-remove-ask']) assert.match(html, new RegExp(`data-action="${action}"`));
    assert.ok(!html.includes('story-intro-keep'), 'the campaign has this very intro already');

    // one of its own can be added to the campaign's list; a long one folds
    const long = `${'A long way in. '.repeat(40)}The end.`;
    const mine = renderStoryIntro(campaignOf(w, cid), { ...storyOf(w, cid, sid), opening: { title: '', text: long, from: '' } });
    assert.match(mine, /data-action="story-intro-keep"/);
    assert.match(mine, /<details class="dwe-more"><summary>Read all of it<\/summary>/);
    assert.ok(mine.includes('The end.</p></details>'));

    // the form that starts its first chapter leads with it; the campaign's are offered under it
    const starting = renderScreen(route, { world: withIntro, library: LIBRARY, ui: { starting: true } });
    assert.match(starting, /value="story" checked>\s*<span><strong>This story&#39;s intro: Under the overpass<\/strong>/);
    assert.match(starting, new RegExp(`name="openingId" value="${rain.id}">`));
    assert.match(starting, /value="new">\s*<span><strong>Write a new one<\/strong>/);
    assert.match(starting, /name="openingId" value="all">\s*<span><strong>All of them, as swipes<\/strong>/, 'every intro as swipes is offered on a story\'s first chapter');
    assert.ok(starting.indexOf('value="story"') < starting.indexOf('value="all"'));
    // a story with no intro of its own, not begun: every intro as swipes is picked to begin with
    const fresh = renderScreen(route, { world: w, library: LIBRARY, ui: { starting: true } });
    assert.match(fresh, /name="openingId" value="all" checked>/);
    assert.ok(fresh.includes(SWIPES_NOTE) && starting.includes(SWIPES_NOTE), 'a story\'s first chapter says one picked brings the others');

    // once the story is under way it is how it began, another can't be chosen, and a new chapter starts from an empty box
    const begun = M.addChapter(withIntro, cid, sid, { title: 'One', players: ['char_jack0001'] }, 9, rnd).world;
    const later = renderScreen(route, { world: begun, library: LIBRARY });
    assert.match(later, /How this story began\./);
    assert.ok(!later.includes('story-intro-pick'));
    const next = renderScreen(route, { world: begun, library: LIBRARY, ui: { starting: true } });
    assert.ok(!next.includes('value="story"'));
    assert.ok(!next.includes('value="all"'), 'only a story\'s first chapter opens with every intro');
    assert.ok(!next.includes(SWIPES_NOTE), 'or with the others after the one picked');
    assert.match(next, /value="new" checked/);
    // a story under way with no intro says nothing about one
    const bare = M.addChapter(w, cid, sid, { title: 'One', players: ['char_jack0001'] }, 9, rnd).world;
    assert.ok(!renderScreen(route, { world: bare, library: LIBRARY }).includes('Scene Zero'));

    // changing it, choosing another, and taking it off
    const story = storyOf(withIntro, cid, sid);
    const edit = renderStoryIntro(campaignOf(withIntro, cid), story, { storyIntro: 'edit' });
    assert.match(edit, /data-action="story-intro-save" data-how="edit"/);
    assert.match(edit, /value="Under the overpass"/);
    assert.match(edit, /Changing it changes nothing in the campaign's intros\./);
    const pick = renderStoryIntro(campaignOf(withIntro, cid), story, { storyIntro: 'pick' });
    assert.match(pick, /data-action="story-intro-save" data-how="pick"/);
    assert.match(pick, new RegExp(`name="openingId" value="${rain.id}">`));
    assert.ok(!pick.includes(SWIPES_NOTE), 'choosing the story\'s own intro starts nothing, so nothing comes as swipes');
    assert.match(renderStoryIntro(campaignOf(withIntro, cid), story, { storyIntro: 'ask' }), /Take this intro off the story\? The campaign keeps its own\.[\s\S]*data-action="story-intro-remove-yes"/);
    assert.match(renderStoryIntro(campaignOf(w, cid), { ...story, opening: { title: '', text: 'Only here.', from: '' } }, { storyIntro: 'ask' }), /its text would be gone/);
});

// ─── The buttons ───────────────────────────────────────────────────────────

/** The actions over a pretend app: the screen's state, a store in memory, forms as plain objects. */
async function rig(world, { at = 'campaign', sid = '', library = true } = {}) {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const t = { world: await store.save(world), ui: {}, begun: [], fail: false, store };
    const cid = world.campaigns[0].id;
    const real = store.update.bind(store);
    store.update = async (...a) => { if (t.fail) throw new Error('offline'); return real(...a); };
    const host = {
        world: () => t.world,
        setWorld(w) { t.world = w; },
        route: () => (at === 'story' ? { level: 'story', worldId: world.id, campaignId: cid, storyId: sid } : { level: 'campaign', worldId: world.id, campaignId: cid }),
        showUi(patch) { t.ui = { ...patch }; },
        async change(fn) { try { await fn(); t.ui = {}; return true; } catch { t.ui = { error: 'failed' }; return false; } },
        needLibrary: async () => library,
        async begin(campaignId, start, form) { t.begun.push({ campaignId, start, form }); },
    };
    const read = (f) => ({ get: (k) => (k in f.fields ? f.fields[k] : null), getAll: (k) => [].concat(f.fields[k] ?? []) });
    t.actions = makeOpeningActions(host, { store, readForm: read, now: () => 99 });
    t.form = (fields, dataset = {}) => ({ dataset, fields });
    t.btn = (id = '') => ({ dataset: id ? { id } : {} });
    t.settle = () => new Promise(r => setTimeout(r, 5));
    t.campaign = () => t.world.campaigns[0];
    return t;
}

test('the buttons: add an intro, change it, and delete it after asking', async () => {
    const { w, rain, bar } = build();
    const t = await rig(w);
    assert.equal(t.actions.click('campaign-new', t.btn()), false, 'not one of these');
    assert.equal(t.actions.submit('campaign-save', t.form({})), false);

    assert.equal(t.actions.click('intro-new', t.btn()), true);
    assert.deepEqual(t.ui, { introForm: 'new' });
    t.actions.submit('intro-save', t.form({ title: '  Fortieth   floor ', text: '' }));
    await t.settle();
    assert.equal(t.ui.introForm, 'new');
    assert.match(t.ui.error, /needs its text/);
    assert.equal(t.ui.draft.title, 'Fortieth floor', 'what was typed is kept');
    t.actions.submit('intro-save', t.form({ title: 'Fortieth floor', text: 'The lift stops at forty.\n\n{{user}} is not the first to arrive.' }));
    await t.settle();
    assert.deepEqual(t.ui, {});
    assert.deepEqual(t.campaign().openings.map(o => o.title), ['Under the overpass', 'The noodle bar', 'Fortieth floor']);
    assert.equal(t.campaign().openings[2].text, 'The lift stops at forty.\n\n{{user}} is not the first to arrive.', 'its lines are kept');
    assert.deepEqual((await t.store.load(w.id)).campaigns[0].openings.map(o => o.title), ['Under the overpass', 'The noodle bar', 'Fortieth floor'], 'on file');

    t.actions.click('intro-edit', t.btn(rain.id));
    assert.deepEqual(t.ui, { introForm: rain.id });
    t.actions.submit('intro-save', t.form({ title: 'Kessler', text: 'Nine days of rain.' }, { id: rain.id }));
    await t.settle();
    assert.deepEqual(findOpening(t.campaign(), rain.id), { id: rain.id, title: 'Kessler', text: 'Nine days of rain.' });
    t.actions.submit('intro-save', t.form({ title: 'x', text: 'y' }, { id: 'op_nothere001' }));
    await t.settle();
    assert.match(t.ui.error, /no longer in this campaign/);

    t.actions.click('intro-delete-ask', t.btn(bar.id));
    assert.deepEqual(t.ui, { introAsking: bar.id });
    assert.equal(t.campaign().openings.length, 3, 'asking deletes nothing');
    t.actions.click('intro-delete-no', t.btn());
    assert.deepEqual(t.ui, {});
    t.actions.click('intro-delete-yes', t.btn(bar.id));
    await t.settle();
    assert.equal(findOpening(t.campaign(), bar.id), null);

    // a save that fails keeps the form as typed
    t.fail = true;
    t.actions.submit('intro-save', t.form({ title: 'Lost?', text: 'Not lost.' }));
    await t.settle();
    assert.equal(t.ui.introForm, 'new');
    assert.equal(t.ui.draft.text, 'Not lost.');
    assert.match(t.ui.error, /could not be saved/);
});

test('the buttons: a new story is started with a copy of the intro picked, or only made', async () => {
    const { w, rain, bar } = build();
    const t = await rig(w);
    const start = { value: 'start' };
    const only = { value: 'only' };

    t.actions.click('story-new-open', t.btn());
    await t.settle();
    assert.deepEqual(t.ui, { storyForm: true, draft: null, error: '' });
    t.actions.click('story-new-open', t.btn(bar.id));    // "Start a story" on an intro's row
    await t.settle();
    assert.deepEqual(t.ui.draft, { openingId: bar.id }, 'the form opens with that intro picked');

    // Start needs a choice while there are intros to choose from
    assert.equal(t.actions.submit('story-start', t.form({ name: 'Run', players: ['char_jack0001'], openingId: '', opening: '' }), start), true);
    await t.settle();
    assert.match(t.ui.error, /Pick how the story begins/);
    assert.equal(t.ui.storyForm, true);
    assert.equal(t.ui.draft.name, 'Run');
    assert.equal(t.begun.length, 0);
    t.actions.submit('story-start', t.form({ name: 'Run', players: ['char_jack0001'], openingId: 'new', opening: '  ' }), start);
    await t.settle();
    assert.match(t.ui.error, /Write the intro first/);

    // one of the campaign's: the story gets a copy, and the chat its text
    t.actions.submit('story-start', t.form({ name: ' The  long way back ', players: ['char_jack0001', 'char_eli00001'], openingId: bar.id, opening: 'ignored' }), start);
    await t.settle();
    assert.equal(t.begun.length, 1);
    assert.equal(t.begun[0].campaignId, w.campaigns[0].id);
    assert.deepEqual(t.begun[0].start, {
        story: { name: 'The long way back', opening: { title: 'The noodle bar', text: '{{user}} wakes on a bench.', from: bar.id } },
        playerIds: ['char_jack0001', 'char_eli00001'], opening: '{{user}} wakes on a bench.', more: ['Rain. {{user}} is late.'], keepOpening: false, openingTitle: 'The long way back',
    });
    assert.equal(t.begun[0].form.storyForm, true, 'the form stays up as typed while it starts');
    assert.equal(t.campaign().stories.length, 1, 'the story is made by the start itself, with its chapter');

    // one written here, kept for the campaign too; no name: the story is nameless until it is given one
    t.actions.submit('story-start', t.form({ name: '', players: ['char_jack0001'], openingId: 'new', opening: 'The power goes out.', keepOpening: 'on' }), start);
    await t.settle();
    assert.deepEqual(t.begun[1].start.story, { name: '', opening: { title: '', text: 'The power goes out.', from: '' } });
    assert.equal(t.begun[1].start.keepOpening, true);
    // no name, an intro with a title: the story takes it
    t.actions.submit('story-start', t.form({ name: '', players: ['char_jack0001'], openingId: rain.id }), start);
    await t.settle();
    assert.equal(t.begun[2].start.story.name, 'Under the overpass');
    // none at all
    t.actions.submit('story-start', t.form({ name: 'Blank', players: ['char_jack0001'], openingId: 'none', opening: 'typed anyway' }), start);
    await t.settle();
    assert.deepEqual(t.begun[3].start.story, { name: 'Blank', opening: null });
    assert.equal(t.begun[3].start.opening, '');

    // one of the campaign's: picked, it opens first, and the campaign's others come after it as swipes (Dazia's card, 19 Dec 2026)
    assert.deepEqual(t.begun[2].start.more, ['{{user}} wakes on a bench.'], 'the noodle bar after the overpass');
    assert.deepEqual(t.begun[1].start.more, [], 'one written here brings none');
    assert.deepEqual(t.begun[3].start.more, [], 'nor does no intro');

    // Only make the story: made at once, with its copy, nothing started; no choice is no intro
    t.actions.submit('story-start', t.form({ name: 'Side jobs', players: [], openingId: rain.id }), only);
    await t.settle();
    assert.deepEqual(t.ui, {});
    assert.equal(t.begun.length, 4);
    const made = t.campaign().stories[1];
    assert.equal(made.name, 'Side jobs');
    assert.deepEqual(made.opening, { title: rain.title, text: rain.text, from: rain.id });
    assert.equal(made.chapters.length, 0);
    t.actions.submit('story-start', t.form({ name: 'Later', players: [], openingId: '', opening: '' }), only);
    await t.settle();
    assert.equal(t.campaign().stories[2].opening, null);
    t.actions.submit('story-start', t.form({ name: 'Own', players: [], openingId: 'new', opening: 'Written here.', keepOpening: 'on' }), only);
    await t.settle();
    assert.equal(t.campaign().stories[3].opening.text, 'Written here.');
    assert.deepEqual(t.campaign().openings.map(o => [o.title, o.text]).pop(), ['Own', 'Written here.'], 'and kept among the campaign\'s');

    // an intro that was deleted meanwhile is said, not started
    t.actions.submit('story-start', t.form({ name: 'Gone', players: ['char_jack0001'], openingId: 'op_nothere001' }), start);
    await t.settle();
    assert.match(t.ui.error, /no longer in this campaign/);
    assert.equal(t.begun.length, 4);

    // all of them, as swipes: the chat begins on the first, the others go in as its swipes, and the story keeps the first for now
    const pool = t.campaign().openings;
    t.actions.submit('story-start', t.form({ name: '', players: ['char_jack0001'], openingId: 'all', opening: 'ignored' }), start);
    await t.settle();
    assert.equal(t.begun.length, 5);
    assert.deepEqual(t.begun[4].start, {
        story: { name: pool[0].title, opening: { title: pool[0].title, text: pool[0].text, from: pool[0].id } },
        playerIds: ['char_jack0001'], opening: pool[0].text, more: pool.slice(1).map(o => o.text), keepOpening: false, openingTitle: pool[0].title,
    });
    // only made: no intro is the story's yet, so its first chapter can still offer them all
    t.actions.submit('story-start', t.form({ name: 'Undecided', players: [], openingId: 'all' }), only);
    await t.settle();
    const undecided = t.campaign().stories.find(s => s.name === 'Undecided');
    assert.equal(undecided.opening, null);
    assert.equal(t.begun.length, 5);

    t.actions.click('story-new-cancel', t.btn());
    assert.deepEqual(t.ui, {});

    // the characters could not be read: the form still opens, and says so
    const blind = await rig(w, { library: false });
    blind.actions.click('story-new-open', blind.btn());
    await blind.settle();
    assert.equal(blind.ui.storyForm, true);
    assert.match(blind.ui.error, /characters could not be read/);
});

test('Enter in a new story\'s name box moves on, and never sends the form', async () => {
    const { w } = build();
    const t = await rig(w);
    let focused = 0;
    const next = { focus() { focused++; } };
    const nameBox = { matches: (sel) => sel === '.dwe-intro-story input[name="name"]', form: { querySelector: () => next } };
    assert.equal(t.actions.enter(nameBox), true);
    assert.equal(focused, 1);
    assert.equal(t.actions.enter({ matches: () => false }), false, 'any other box keeps its Enter');
    assert.equal(t.actions.enter(null), false);
});

test('the buttons: a story\'s own intro is changed, chosen again, added to the campaign\'s list, and taken off', async () => {
    const { w, cid, sid, rain, bar } = build();
    const t = await rig(setStoryOpening(w, cid, sid, copyOf(rain), 6), { at: 'story', sid });
    const story = () => t.campaign().stories[0];

    t.actions.click('story-intro-edit', t.btn());
    assert.deepEqual(t.ui, { storyIntro: 'edit' });
    t.actions.submit('story-intro-save', t.form({ title: 'Mine now', text: ' ' }, { how: 'edit' }));
    await t.settle();
    assert.match(t.ui.error, /needs its text/);
    assert.equal(t.ui.storyIntro, 'edit');
    t.actions.submit('story-intro-save', t.form({ title: 'Mine now', text: 'Rain. Jack is early.' }, { how: 'edit' }));
    await t.settle();
    assert.deepEqual(story().opening, { title: 'Mine now', text: 'Rain. Jack is early.', from: rain.id });
    assert.equal(findOpening(t.campaign(), rain.id).text, 'Rain. {{user}} is late.', 'the campaign\'s is as it was');

    // its own text can be added to the campaign's list, once
    t.actions.click('story-intro-keep', t.btn());
    await t.settle();
    assert.deepEqual(t.campaign().openings.map(o => [o.title, o.text]).pop(), ['Mine now', 'Rain. Jack is early.']);
    assert.equal(t.campaign().openings.length, 3);
    t.actions.click('story-intro-keep', t.btn());
    await t.settle();
    assert.equal(t.campaign().openings.length, 3, 'not a second time');

    // another is chosen: a copy of the campaign's, or one written here
    t.actions.click('story-intro-pick', t.btn());
    assert.deepEqual(t.ui, { storyIntro: 'pick' });
    t.actions.submit('story-intro-save', t.form({ openingId: '', opening: '' }, { how: 'pick' }));
    await t.settle();
    assert.equal(t.ui.storyIntro, 'pick');
    assert.ok(t.ui.error);
    t.actions.submit('story-intro-save', t.form({ openingId: bar.id }, { how: 'pick' }));
    await t.settle();
    assert.deepEqual(story().opening, { title: bar.title, text: bar.text, from: bar.id });
    t.actions.submit('story-intro-save', t.form({ openingId: 'new', opening: 'A one-off.', keepOpening: 'on' }, { how: 'pick' }));
    await t.settle();
    assert.deepEqual(story().opening, { title: '', text: 'A one-off.', from: '' });
    assert.deepEqual(t.campaign().openings.map(o => [o.title, o.text]).pop(), ['Jack', 'A one-off.'], 'kept for the campaign under the story\'s name');

    // taking it off asks first
    t.actions.click('story-intro-remove-ask', t.btn());
    assert.deepEqual(t.ui, { storyIntro: 'ask' });
    assert.ok(story().opening);
    t.actions.click('story-intro-cancel', t.btn());
    assert.deepEqual(t.ui, {});
    t.actions.click('story-intro-remove-yes', t.btn());
    await t.settle();
    assert.equal(story().opening, null);
    assert.equal(t.campaign().openings.length, 4, 'the campaign\'s list is not touched');
});
