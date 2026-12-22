/**
 * Making an ordinary SillyTavern chat into a chapter: src/adoptChat.js,
 * src/adoptScreens.js, play.adopt and the D button's line for it. What it
 * does on a page is in test/adoptChat.browser.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { adoptable, copyMessages, placesIn, placeValue, parsePlace, findPlace } from '../src/adoptChat.js';
import { renderAdopt, sourceLine } from '../src/adoptScreens.js';
import { renderScreen } from '../src/screens.js';
import { chatLines, chapterRef, refOfMetadata } from '../src/chapters.js';
import { makePlay } from '../src/play.js';
import { menuFor } from '../src/dButton.js';
import { makeStore, makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { makeWorld, addCampaign, addStory, addChapter, locateChapter } from '../src/model.js';
import { emptyLibrary, addCharacter } from '../src/library.js';

const msgs = [
    { name: 'Mara', is_user: false, mes: 'The tavern is loud.', swipes: ['The tavern is loud.', 'The tavern is quiet.'], swipe_id: 0, extra: { image: 'x.png' }, send_date: 'then' },
    { name: 'Jack', is_user: true, mes: 'I sit down.' },
];
const ref = chapterRef('w_aaaa1111', 'c_aaaa1111', 's_aaaa1111', 'ch_aaaa1111');

test('only an ordinary chat with messages can be made a chapter', () => {
    const chat = { key: 'c:mara.png|Mara - 1', name: 'Mara - 1', who: 'Mara', messages: msgs, group: false };
    assert.deepEqual(adoptable(chat, null), { key: chat.key, name: 'Mara - 1', who: 'Mara', count: 2, group: false });
    assert.equal(adoptable(chat, ref), null, 'a chapter already');
    assert.equal(adoptable({ ...chat, key: '' }, null), null, 'no chat open');
    assert.equal(adoptable({ ...chat, messages: [] }, null), null, 'nothing in it');
    assert.equal(adoptable({ ...chat, messages: [null, { foo: 1 }] }, null), null, 'nothing that is a message');
    assert.equal(adoptable(null, null), null);
});

test('the copy has every message, swipes and all, and shares nothing with the chat', () => {
    const list = [...msgs, null, { not: 'a message' }];
    const copy = copyMessages(list);
    assert.deepEqual(copy, msgs);
    copy[0].swipes.push('changed');
    copy[0].extra.image = 'other.png';
    assert.equal(msgs[0].swipes.length, 2, 'the chat is untouched');
    assert.equal(msgs[0].extra.image, 'x.png');
    assert.deepEqual(copyMessages(undefined), []);
});

test('a chapter\'s file made from a copied chat: the header names the chapter, then the messages as they were', () => {
    const lines = chatLines({ userName: 'Jack', messages: copyMessages(msgs), opening: 'ignored', ref, now: new Date(0) });
    assert.equal(lines.length, 3);
    assert.deepEqual(refOfMetadata(lines[0].chat_metadata), ref);
    assert.deepEqual(Object.keys(lines[0].chat_metadata), ['dwe'], 'nothing else from the old chat\'s header');
    assert.deepEqual(lines.slice(1), msgs);
});

function sampleWorlds() {
    let a = makeWorld('Eld', 1);
    const c1 = addCampaign(a, 'Bloodwine', 2); a = c1.world;
    const s1 = addStory(a, c1.campaign.id, 'Scene zero', 3); a = s1.world;
    const s2 = addStory(a, c1.campaign.id, 'The road', 3); a = s2.world;
    a = addChapter(a, c1.campaign.id, s1.story.id, { title: 'Prologue' }, 4).world;
    const empty = addCampaign(a, 'Empty', 5); a = empty.world;    // no stories: nowhere to put a chapter
    let b = makeWorld('', 6);
    const c2 = addCampaign(b, 'Solo', 7); b = c2.world;
    const s3 = addStory(b, c2.campaign.id, '', 8); b = s3.world;
    return { worlds: [a, null, b], a, b, c1: c1.campaign, s1: s1.story, s2: s2.story, c2: c2.campaign, s3: s3.story };
}

test('the places a chat can go: every story, grouped by world and campaign, with the campaign\'s open chapter', () => {
    const t = sampleWorlds();
    const groups = placesIn(t.worlds);
    assert.deepEqual(groups.map(g => g.label), ['Eld › Bloodwine', 'Untitled world › Solo']);
    assert.deepEqual(groups[0].stories.map(s => [s.name, s.chapters]), [['Scene zero', 1], ['The road', 0]]);
    assert.equal(groups[0].stories[1].open.chapter.title, 'Prologue', 'the open chapter is the campaign\'s, wherever it is');
    assert.equal(groups[1].stories[0].open, null);
    const place = { worldId: t.a.id, campaignId: t.c1.id, storyId: t.s2.id };
    assert.deepEqual(parsePlace(placeValue(place)), place);
    assert.equal(parsePlace('w_1|c_1'), null);
    assert.equal(findPlace(groups, place).story.name, 'The road');
    assert.equal(findPlace(groups, { ...place, storyId: 's_gone000000' }), null);
});

const parts = { header: (title, sub) => `<h1>${title}</h1><p class="sub">${sub}</p>`, errorLine: (ui) => (ui.error ? `<p class="dwe-error">${ui.error}</p>` : '') };
const source = { key: 'k', name: 'Mara - 1', who: 'Mara', count: 212, group: false };

function library() {
    let lib = emptyLibrary();
    lib = addCharacter(lib, { name: 'Jack', kind: 'player' }, 1).library;
    lib = addCharacter(lib, { name: 'Mara', kind: 'npc' }, 1).library;
    return lib;
}

test('the screen: where it goes, its name and who plays, and what it finishes', () => {
    const t = sampleWorlds();
    const groups = placesIn(t.worlds);
    const lib = library();
    const html = renderAdopt({ source, groups, library: lib }, parts);
    assert.match(html, /"Mara - 1" with Mara, 212 messages/);
    assert.match(html, /<form [^>]*data-action="adopt-save"/);
    assert.match(html, /<optgroup label="Eld › Bloodwine"><option value="[^"]+" selected>Eld › Bloodwine › Scene zero \(1 chapter\)<\/option><option value="[^"]+">Eld › Bloodwine › The road \(0 chapters\)/);
    assert.match(html, /This finishes "Prologue", the chapter open in this campaign now/);
    assert.match(html, /placeholder="Chapter 2"/);
    assert.match(html, /value="char_[a-z0-9]+" checked> Jack/, 'the only player is picked');
    assert.ok(!html.includes('> Mara</label>'), 'only player characters can play');
    assert.match(html, /left exactly as it is/);

    const there = renderAdopt({ source, groups, library: lib, draft: { place: placeValue({ worldId: t.a.id, campaignId: t.c1.id, storyId: t.s2.id }), title: 'Night <one>', players: [] } }, parts);
    assert.match(there, /This finishes "Prologue" in the story "Scene zero"/);
    assert.match(there, /placeholder="Chapter 1" value="Night &lt;one&gt;"/);
    assert.match(there, /value="char_[a-z0-9]+"> Jack/, 'a draft\'s picks are kept, none included');

    const solo = renderAdopt({ source, groups, library: lib, draft: { place: placeValue({ worldId: t.b.id, campaignId: t.c2.id, storyId: t.s3.id }) } }, parts);
    assert.ok(!solo.includes('This finishes'), 'nothing open in that campaign');
});

test('the screen when there is nothing to make, nowhere to put it, or no one to play', () => {
    assert.match(renderAdopt({ source: null }, parts), /No SillyTavern chat is open/);
    assert.match(renderAdopt(null, parts), /No SillyTavern chat is open/);
    assert.match(renderAdopt({ source, groups: null, library: null }, parts), /Loading/);
    assert.match(renderAdopt({ source, groups: [], library: library() }, parts), /no story to put it in yet/);
    assert.match(renderAdopt({ source, groups: placesIn(sampleWorlds().worlds), library: emptyLibrary() }, parts), /needs at least one player character/);
    assert.match(renderAdopt({ source, groups: null, library: null, error: 'Broke.' }, parts), /Broke\./);
    assert.equal(sourceLine({ name: '', who: '', count: 1 }), 'The open chat, 1 message');
    assert.match(renderScreen({ level: 'adopt-chat' }, { adopt: { source: null } }), /Make this chat a chapter/);
});

test('the D button offers it while an ordinary chat is open, and not on its own screen', () => {
    const labels = (s) => menuFor(s).map(i => i.do);
    assert.deepEqual(labels({ open: false, chat: true }), ['open', 'adopt', 'workshop', 'settings', 'notices']);
    assert.deepEqual(labels({ open: true, level: 'worlds', chat: true }), ['adopt', 'workshop', 'settings', 'notices', 'own']);
    assert.deepEqual(labels({ open: true, level: 'adopt-chat', chat: true }), ['worlds', 'workshop', 'settings', 'notices', 'own']);
    assert.deepEqual(labels({ open: true, level: 'story', chat: true }), ['worlds', 'adopt', 'workshop', 'settings', 'notices', 'own']);
    assert.deepEqual(labels({ open: false }), ['open', 'workshop', 'settings', 'notices']);
    assert.equal(menuFor({ open: false, chat: true })[1].label, 'Make this chat a chapter');
});

test('play.adopt records the chapter, writes the copied messages, and finishes the campaign\'s open chapter', async () => {
    const disk = makeMemoryDisk();
    let index = {};
    const store = makeStore(disk, { get: () => index, set: (i) => { index = { ...index, ...i }; } });
    const characters = makeLibraryStore(disk);
    let lib = emptyLibrary();
    const jack = addCharacter(lib, { name: 'Jack', kind: 'player' }, 1); lib = jack.library;
    await characters.save(lib);
    const t = sampleWorlds();
    const w = await store.save(t.a);
    const calls = [];
    const st = { async createChat(x) { calls.push(x); }, currentRef: () => null, applyPrompts() {}, userName: () => 'D', async setUserName() {} };
    const play = makePlay({ store, characters, st, nameBefore: { get: () => '', set() {} }, now: () => 50, log: { error() {}, warn() {} } });
    const copy = copyMessages(msgs);
    const r = await play.adopt(w, t.c1.id, t.s2.id, { title: '', playerIds: [jack.character.id], messages: copy });
    assert.equal(r.chapter.status, 'open');
    assert.deepEqual(r.chapter.players, [jack.character.id]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].fileName, r.chapter.chat);
    assert.match(calls[0].fileName, /^Chapter 1 - ch_/);
    assert.equal(calls[0].messages, copy);
    assert.equal(calls[0].userName, 'Jack');
    assert.deepEqual(calls[0].ref, chapterRef(w.id, t.c1.id, t.s2.id, r.chapter.id));
    const saved = await store.load(w.id);
    assert.equal(locateChapter(saved, r.chapter.id).story.id, t.s2.id);
    assert.equal(saved.campaigns[0].stories[0].chapters[0].status, 'ended', 'the chapter that was open is finished');

    await assert.rejects(play.adopt(saved, t.c1.id, t.s2.id, { playerIds: [], messages: copy }), /player/);
    await assert.rejects(play.adopt(saved, t.c1.id, t.s2.id, { playerIds: [jack.character.id], messages: [] }), /no messages/);
    await assert.rejects(play.adopt(saved, t.c1.id, 's_gone000000', { playerIds: [jack.character.id], messages: copy }), /no longer there/);
    assert.equal(calls.length, 1, 'nothing written when it is refused');
});
