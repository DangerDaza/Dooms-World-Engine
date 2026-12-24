/**
 * "Copy from DES": reading DES's worlds, campaigns, stories and scenes,
 * cleaning a DES chat, the plan, and the copy itself, against a whole home
 * in memory. DES is only ever data here: a made-up settings object in the
 * shape its Long Shot build saves.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readDesWorlds, settingsFromDes, madeInDes, stateOf, stateCounts, worldCampaignId } from '../src/desWorlds.js';
import { cleanText, cleanChat } from '../src/desChat.js';
import { planCopy, MARK, markOf, choicesOf } from '../src/desCopyPlan.js';
import { runDesCopy, lookAtDes, planFor, KEPT_FILE } from '../src/desCopyRun.js';
import { makeWorld, addCampaign, addStory, addChapter, normalizeWorld, findCampaign } from '../src/model.js';
import { partOf } from '../src/memory.js';
import { STASH, PACK_SIZES, STASH_SIZES } from '../src/items.js';
import { SPEEDS, CAPS } from '../src/voicePlay.js';
import { renderDesCopy } from '../src/desCopyScreens.js';
import { counter, snapshot, changes } from './support/worldFileHome.mjs';
import { T0, desSettings, CARDS, desChats, setUp, worldsOf, ST_BOOKS } from './support/desHome.mjs';

// ─── The reader ────────────────────────────────────────────────────────────

test('DES\'s worlds, campaigns, stories and scenes are read as they are, and a story finds its campaign by its name', () => {
    const d = readDesWorlds(desSettings(), { cardName: (a) => (CARDS[a] || {}).name || '' });
    assert.deepEqual(d.worlds, [{ id: 'hask', name: 'The Eld', about: 'A cold coast of drowned kings.', campaign: 'camp_eld' }], 'the blank world is nobody\'s');
    assert.deepEqual(d.campaigns.map(c => [c.id, c.name, c.world, c.books.length]), [['camp_eld', 'The Eld', 'hask', 1], ['camp_bw', 'Bloodwine', '', 2], ['camp_nc', 'Night City', '', 0]]);
    assert.deepEqual(d.stories.map(s => [s.key, s.name, s.campaign, s.player, s.scenes.length]), [['hask', 'The Eld', 'camp_eld', 'Raeth', 2], ['hask~2', 'Bloodwine - Narrator', 'camp_bw', 'Raeth', 2]], 'a story of a world that is gone is left out');
    const bw = d.stories[1];
    assert.deepEqual(bw.scenes.map(s => [s.id, s.key, s.title, s.status, s.chat, s.card]), [
        ['s0', 'hask~2/s0', 'Before the scenes', 'ended', 'Bloodwine - Narrator - 2026-12-04', 'bw-narrator.png'],
        ['s1', 'hask~2/s1', 'The Belt Parcel', 'open', 'Belt Parcel', 'narrator9.png'],
    ]);
    assert.equal(bw.book, 'Scenes Continuity BW');
    assert.deepEqual(stateCounts(bw.state), { items: 3, quests: 3, canon: 3 });
    assert.deepEqual(bw.state.quests, { main: 'Free the hoes', side: ['Find the parcel'], done: [{ text: 'Reach Carrow', at: T0 + 250 }] });
    assert.deepEqual(d.globalBooks, ['House Rules']);
    assert.equal(d.autoLink, true);
    assert.deepEqual(Object.keys(d.kept.hub.maps), ['hask'], 'the map is handed on untouched');
});

test('a DES world in no campaign gets one made up for its stories; nothing saved reads as nothing', () => {
    const des = desSettings();
    delete des.hub.worlds.hask.campaign;
    const d = readDesWorlds(des);
    assert.deepEqual(d.campaigns.find(c => c.made), { id: worldCampaignId('hask'), name: 'The Eld', books: [], world: 'hask', made: true });
    assert.equal(d.stories[0].campaign, worldCampaignId('hask'));
    assert.deepEqual(readDesWorlds({}).stories, []);
    assert.deepEqual(readDesWorlds(null).worlds, []);
    assert.equal(stateOf({}), null);
    assert.equal(stateOf(null), null);
});

test('the settings DES has a counterpart for are read as the values they would be here', () => {
    const s = settingsFromDes(desSettings(), { packSizes: PACK_SIZES, stashSizes: STASH_SIZES });
    assert.deepEqual(s.items, { on: true, narrator: true, notices: false, packSlots: 20, stashSlots: 8 });
    assert.deepEqual(s.dice, { on: true, narrator: true, others: false, often: 'freely', crits: false, proficiency: 3, dc: { easy: 8, medium: 12, hard: 16, 'very-hard': 21, 'nearly-impossible': 26 }, usual: 'very-hard' });
    assert.equal(s.look, 'cards');
    assert.deepEqual(settingsFromDes({ chatBubbleMode: 'off' }), {}, 'Doom Scroll is always on here: "off" has no counterpart');
    assert.deepEqual(settingsFromDes({ inventory: { enabled: false, packSlots: 30 }, attributes: { criticals: false }, chatBubbleMode: 'discord' }), { look: 'rows' }, 'a part DES had switched off is left alone: a copy never switches anything off here');
});

// ─── A DES chat, cleaned ───────────────────────────────────────────────────

test('what DES had the narrator write for DES is taken out of the copy, and the story\'s own words are kept', () => {
    assert.equal(cleanText('Rain. <trackers>{"a":1}</trackers> More rain.'), 'Rain.  More rain.');
    assert.equal(cleanText('Rain.\n\n```json\n{"time":"dusk"}\n```'), 'Rain.');
    assert.equal(cleanText('Rain.\n```\n{"time":"dusk"}\n```\nMore.'), 'Rain.\n\nMore.');
    assert.equal(cleanText('He wrote:\n```\nfor (;;) {}\n```'), 'He wrote:\n```\nfor (;;) {}\n```', 'a code block that is not data is the story\'s');
    assert.equal(cleanText('Rain. {"time":"dusk","who":["Mara"]}'), 'Rain.');
    assert.equal(cleanText('She said {wait} and {"so": it went'), 'She said {wait} and {"so": it went', 'a brace in the story\'s own words stays');
    assert.equal(cleanText('The key turns. [ITEM: +1 iron key] [CHECK: Lockpicking DC 15][SAVE: Dex]'), 'The key turns.');
    assert.equal(cleanText('<font color="#aa3311">"Late,"</font> said Mara. [a note]'), '<font color="#aa3311">"Late,"</font> said Mara. [a note]');
    assert.equal(cleanText('Rain. <trackers>{"a":1'), 'Rain.', 'a block never closed');
    assert.equal(cleanText(''), '');
});

test('a cleaned chat keeps every message that says something, under the stage card\'s name, with nothing of DES\'s on it', () => {
    const lines = desChats()['bw-narrator.png|Bloodwine - Narrator - 2026-12-04'].slice(1);
    const before = JSON.stringify(lines);
    const { messages, players, dropped } = cleanChat(lines);
    assert.equal(JSON.stringify(lines), before, 'the chat it came from is not changed');
    assert.equal(messages.length, 2);
    assert.equal(dropped, 1, 'a reply that was only a tracker block');
    assert.deepEqual(players, ['Raeth']);
    const [first, second] = messages;
    assert.equal(first.name, 'Narrator');
    assert.equal(first.mes, 'The gate of Carrow stood open. <font color="#aa3311">"Late,"</font> said Mara.');
    assert.deepEqual(first.swipes, ['One.', 'Two.']);
    assert.deepEqual(first.extra, { reasoning: 'kept' });
    assert.deepEqual(first.swipe_info, [{ extra: { kept: 2 } }, {}]);
    assert.equal('force_avatar' in first || 'dooms_inventory' in first, false);
    assert.equal(second.mes, 'I nod. {not data} [ITEM: +1 coin]', 'the person\'s own words are theirs');
    assert.equal(second.name, 'Raeth');
});

// ─── The plan ──────────────────────────────────────────────────────────────

test('with nothing here yet, a DES world becomes a world and each campaign in use a campaign in it or a world of its own', async () => {
    const s = setUp();
    const seen = await lookAtDes(s.deps, s.opt);
    const plan = planFor(seen);
    assert.deepEqual(plan.campaigns.map(c => [c.name, c.target, c.to.kind, c.to.worldName, c.stories, c.versions]), [
        ['The Eld', 'new:p:hask', 'new', 'The Eld', 1, 0],
        ['Bloodwine', 'new:n', 'new', 'Bloodwine', 1, 1],
        ['Night City', '', 'none', '', 0, 0],
    ]);
    assert.deepEqual(plan.stories.map(x => [x.name, x.target, x.to.kind, x.to.where, x.chapters.map(c => `${c.title}:${c.what}${c.open ? ':open' : ''}`)]), [
        ['The Eld', 'd:camp_eld', 'new', 'The Eld › The Eld', ['Before the scenes:new', 'The Long Dark:new']],
        ['Bloodwine - Narrator', 'd:camp_bw', 'new', 'Bloodwine › Bloodwine', ['Before the scenes:new', 'The Belt Parcel:new:open']],
    ]);
    assert.deepEqual(plan.characters, { total: 3, fresh: 3, pending: 0, colours: 0, loras: 0, versions: 1, already: 0, players: 1, npcs: 2, waiting: 1 });
    assert.deepEqual(plan.lore.wanted.slice().sort(), ['BW Houses', 'BW Lore', 'Eld Lore', 'House Rules', 'Mara Book', 'Old Tam', 'Scenes Continuity BW'], 'the books DES uses for what is being copied; "Unrelated" is not one');
    assert.deepEqual([plan.lore.here, plan.lore.missing, plan.lore.attach], [7, [], 0], 'all of them are in SillyTavern, which is where they stay');
    assert.deepEqual(plan.settings.parts, ['Items', 'Dice', 'how Doom Scroll looks']);
    assert.equal(plan.settings.on, true);
    assert.deepEqual(plan.kept, { worlds: 1, maps: 1, news: 1, savedAt: 0, due: true });
    assert.deepEqual(plan.counts, { campaigns: 2, worlds: 2, stories: 2, chapters: 4, chaptersHere: 0, states: 2, attach: 0, characters: 3, versions: 1, colours: 0, loras: 0, voices: 0 });
    assert.equal(plan.anything, true);
    assert.deepEqual(choicesOf(plan), { campaigns: { camp_eld: 'new:p:hask', camp_bw: 'new:n', camp_nc: '' }, stories: { hask: 'd:camp_eld', 'hask~2': 'd:camp_bw' }, settings: true });
});

test('a campaign of the same name here is taken to be that campaign, and chapters of the same title count as already copied', async () => {
    const s = setUp();
    // As it stood after a copy by hand: the world and its campaign made here, two chapters copied in under their titles.
    const r = counter(11);
    let w = makeWorld('The Eld', T0, r);
    let a = addCampaign(w, 'Bloodwine', T0, r); w = a.world; const camp = a.campaign;
    a = addStory(w, camp.id, 'Before the scenes', T0, r); w = a.world; const first = a.story;
    a = addChapter(w, camp.id, first.id, { title: 'Before the scenes', chat: 'old-0' }, T0, r); w = a.world;
    a = addStory(w, camp.id, 'Free the Hoes', T0, r); w = a.world; const free = a.story;
    a = addChapter(w, camp.id, free.id, { title: 'the belt parcel', chat: 'old-1' }, T0 + 1, r); w = a.world;
    await s.h.store.save(w);

    const plan = planFor(await lookAtDes(s.deps, s.opt));
    assert.deepEqual(plan.campaigns.map(c => [c.name, c.target, c.to.kind]), [
        ['The Eld', `new:w:${w.id}`, 'new'],
        ['Bloodwine', `c:${w.id}:${camp.id}`, 'here'],
        ['Night City', '', 'none'],
    ], 'DES\'s Eld is a world here by its name, so its campaign is a new one inside it');
    const bw = plan.stories[1];
    assert.deepEqual([bw.to.kind, bw.to.where, bw.to.storyName, bw.to.storyId], ['here', 'The Eld › Bloodwine', 'Free the Hoes', free.id], 'it goes on in the story that holds its latest scene');
    assert.deepEqual(bw.chapters.map(c => c.what), ['named', 'named']);
    assert.equal(bw.state.due, true, 'what it carried was never copied');
    assert.deepEqual([plan.counts.chapters, plan.counts.chaptersHere, plan.counts.stories, plan.counts.campaigns, plan.counts.worlds], [2, 2, 1, 1, 0]);
    assert.equal(plan.counts.attach, 2, 'Bloodwine\'s two books are not attached to it yet');

    // The person can send a story somewhere else, or leave it.
    const moved = planFor(await lookAtDes(s.deps, s.opt), { stories: { 'hask~2': '', hask: `c:${w.id}:${camp.id}` }, campaigns: { camp_eld: '' }, settings: false });
    assert.deepEqual(moved.stories.map(x => [x.to.kind, x.chapters.map(c => c.what)]), [['here', ['named', 'new']], ['none', ['left', 'left']]], 'the other story\'s first chat has the same title: one chapter is never two scenes');
    assert.equal(moved.settings.on, false);
    assert.equal(moved.stories[0].chapters[1].open, false, 'the campaign has an open chapter already');
});

// ─── The copy ──────────────────────────────────────────────────────────────

test('a copy brings everything in, changes nothing of DES\'s, and a second run finds nothing left to do', async () => {
    const s = setUp();
    const desBefore = JSON.stringify(s.des);
    const progress = [];
    const result = await runDesCopy(s.deps, {}, { ...s.opt, onProgress: (p) => progress.push(p) });
    assert.equal(JSON.stringify(s.des), desBefore, 'DES is as it was');
    assert.deepEqual([result.worlds, result.campaigns, result.stories, result.chapters, result.noChat, result.attached, result.missedBooks], [2, 2, 2, 4, 0, 8, []]);
    assert.deepEqual([result.characters.added, result.characters.versions], [3, 1]);
    assert.deepEqual(result.settings.sort(), ['dice', 'items', 'look']);
    assert.equal(result.kept, true);
    assert.equal(progress[progress.length - 1].done, progress[progress.length - 1].total);
    assert.ok(progress.every(p => p.done <= p.total));

    const [bwWorld, eld] = await worldsOf(s.h);
    assert.deepEqual([eld.name, eld.about, markOf(eld)], ['The Eld', 'A cold coast of drowned kings.', MARK.world('hask')]);
    assert.deepEqual([bwWorld.name, markOf(bwWorld)], ['Bloodwine', '']);
    const camp = bwWorld.campaigns[0];
    assert.deepEqual([camp.name, markOf(camp), camp.lorebooks.length, bwWorld.lorebooks.length], ['Bloodwine', MARK.campaign('camp_bw'), 2, 1], 'its books are attached, and the ones DES had on everywhere go with the world');
    const story = camp.stories[0];
    assert.deepEqual([story.name, story.about, markOf(story), story.imported.state > 0], ['Bloodwine - Narrator', 'You are the narrator of Carrow, a wine town.', MARK.story('hask~2'), true]);
    assert.deepEqual(story.chapters.map(c => [c.title, c.status, markOf(c), c.summary]), [
        ['Before the scenes', 'ended', MARK.scene('hask~2/s0'), 'Raeth reached Carrow. She met Mara at the gate.'],
        ['The Belt Parcel', 'open', MARK.scene('hask~2/s1'), ''],
    ]);
    assert.deepEqual(eld.campaigns[0].stories[0].chapters.map(c => c.status), ['ended', 'ended']);

    // The chats: new files on the stage card, cleaned, with only the chapter's line in the header.
    const library = await s.h.characters.load();
    const raeth = library.characters.find(c => c.name === 'Raeth');
    const mara = library.characters.find(c => c.name === 'Mara');
    assert.deepEqual(story.chapters[0].players, [raeth.id]);
    const lines = s.h.st.chats.get(story.chapters[0].chat);
    assert.deepEqual(lines[0], { user_name: 'Raeth', character_name: 'Narrator', create_date: '2026-12-04', chat_metadata: { dwe: { worldId: bwWorld.id, campaignId: camp.id, storyId: story.id, chapterId: story.chapters[0].id } } });
    assert.deepEqual(lines.slice(1).map(m => [m.name, m.mes]), [['Narrator', 'The gate of Carrow stood open. <font color="#aa3311">"Late,"</font> said Mara.'], ['Raeth', 'I nod. {not data} [ITEM: +1 coin]']]);
    assert.equal(s.h.st.chats.size, 4);

    // Characters with their campaign's version; a character goes with the book DES had for them.
    assert.deepEqual(mara.versions.map(v => [v.campaign, v.description]), [[camp.id, 'Mara in Carrow.']]);
    // Lorebooks are SillyTavern's own: nothing is copied, each is attached by its name where DES had it.
    assert.deepEqual(mara.lorebooks, ['Mara Book']);
    assert.deepEqual(library.characters.find(c => c.name === 'Old Tam').lorebooks, ['Old Tam'], 'the book named exactly like them, as DES linked by itself');
    assert.deepEqual(camp.lorebooks.slice().sort(), ['BW Houses', 'BW Lore']);
    assert.deepEqual([bwWorld.lorebooks, eld.lorebooks, eld.campaigns[0].lorebooks], [['House Rules'], ['House Rules'], ['Eld Lore']]);
    assert.equal(JSON.stringify([bwWorld, eld, library]).includes('Unrelated'), false, 'a book DES does not use is attached nowhere');
    for (const [name, record] of Object.entries(ST_BOOKS)) assert.deepEqual(s.h.books.record(name), record, `${name} is as SillyTavern had it`);
    const books = await s.h.lorebooks.list({ fresh: true });
    assert.deepEqual([...new Set(s.h.books.writes)].sort(), ['Canon - Bloodwine - Narrator', 'Canon - The Eld'], 'the only books the copy writes are the stories\' Canon books');
    assert.equal(s.h.disk.files.has('dwe-lorebooks.json'), false, 'and no library of copies is kept');

    // What the story carried: the open scene's chat knows more than the sealed copy.
    const items = await s.deps.items.load(camp.id);
    assert.deepEqual(items.packs[raeth.id].map(i => [i.name, i.count]), [['Iron key', 1], ['Coins', 42], ['Belt parcel', 1]]);
    assert.deepEqual(items.stash.map(i => [i.name, i.count]), [['Lantern', 1]]);
    assert.deepEqual(story.quests.list.map(q => [q.title, q.status, q.main]), [['Reach Carrow', 'done', false], ['Free the hoes', 'open', true], ['Find the parcel', 'open', false]]);
    const canonLine = books.find(b => b.canonOf === story.id);
    const canon = await s.h.lorebooks.load(canonLine.id);
    assert.deepEqual(canon.entries.map(e => e.title), ['History: Before the scenes', 'Carrow', 'Lord Vey']);
    assert.match(canon.entries[0].content, /- Raeth reached Carrow\.\n- She met Mara at the gate\./);
    assert.equal(canon.id, 'Canon - Bloodwine - Narrator', 'a real book in SillyTavern, named after the story');
    assert.deepEqual(story.lorebooks.slice().sort(), ['Canon - Bloodwine - Narrator', 'Scenes Continuity BW']);
    const memory = await s.deps.memories.load(mara.id);
    assert.deepEqual(partOf(memory, camp.id).facts.map(f => f.text), ['Owes Raeth a favour.'], 'what the ledger says of a Workshop character goes with the character, for that campaign');
    assert.deepEqual([result.items, result.quests, result.canon, result.facts], [5, 3, 2, 1]);

    // Settings and what has no home yet.
    assert.equal(s.prefs().items.packSlots, 20);
    assert.equal(s.prefs().look, 'cards');
    assert.ok(s.mark().settingsAt > 0 && s.mark().keptAt > 0);
    const kept = JSON.parse(await s.h.disk.read(KEPT_FILE));
    assert.deepEqual([kept.from, Object.keys(kept.hub.maps), Object.keys(kept.worlds)], ['des', ['hask'], ['blank', 'hask']]);

    // Again: nothing is brought twice.
    const plan = planFor(await lookAtDes(s.deps, s.opt));
    assert.deepEqual(plan.counts, { campaigns: 0, worlds: 0, stories: 0, chapters: 0, chaptersHere: 4, states: 0, attach: 0, characters: 0, versions: 0, colours: 0, loras: 0, voices: 0 });
    assert.equal(plan.settings.on, false, 'settings are ticked to start with only until they have been copied once');
    assert.equal(plan.anything, false);
    assert.deepEqual(plan.stories.map(x => x.chapters.map(c => c.what)), [['here', 'here'], ['here', 'here']]);
    const before = snapshot(s.h);
    const again = await runDesCopy(s.deps, {}, s.opt);
    assert.deepEqual([again.worlds, again.campaigns, again.stories, again.chapters, again.attached, again.items, again.quests, again.canon, again.facts], [0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const diff = changes(before, snapshot(s.h));
    assert.deepEqual([diff.added, diff.gone], [[], []]);
    assert.deepEqual(diff.changed.filter(k => k.startsWith('chat:') || k.startsWith('file:dwe-world') || k.startsWith('file:dwe-items') || k.startsWith('book:') || k.startsWith('file:dwe-memory')), [], 'only the holding file is written again');
});

test('a copy on top of one made by hand adds what is missing and leaves what is here alone', async () => {
    const s = setUp();
    const r = counter(11);
    let w = makeWorld('The Eld', T0, r);
    let a = addCampaign(w, 'Bloodwine', T0, r); w = a.world; const camp = a.campaign;
    a = addStory(w, camp.id, 'Before the scenes', T0, r); w = a.world; const first = a.story;
    a = addChapter(w, camp.id, first.id, { title: 'Before the scenes', chat: 'old-0' }, T0, r); w = a.world;
    a = addStory(w, camp.id, 'Free the Hoes', T0, r); w = a.world; const free = a.story;
    a = addChapter(w, camp.id, free.id, { title: 'The Belt Parcel', chat: 'old-1' }, T0 + 1, r); w = a.world;
    await s.h.store.save(w);
    s.h.st.chats.set('old-0', [{ chat_metadata: {} }]);
    s.h.st.chats.set('old-1', [{ chat_metadata: {} }]);

    const result = await runDesCopy(s.deps, {}, s.opt);
    assert.deepEqual([result.worlds, result.campaigns, result.stories, result.chapters, result.marked], [0, 1, 1, 2, 2]);
    const [eld] = await worldsOf(s.h);
    assert.equal((await worldsOf(s.h)).length, 1);
    const bw = findCampaign(eld, camp.id);
    assert.deepEqual(bw.stories.map(x => [x.name, x.chapters.map(c => [c.title, c.chat, c.status])]), [
        ['Before the scenes', [['Before the scenes', 'old-0', 'ended']]],
        ['Free the Hoes', [['The Belt Parcel', 'old-1', 'open']]],
    ], 'the chapters made by hand keep their own chats');
    assert.equal(markOf(bw), MARK.campaign('camp_bw'));
    assert.deepEqual(bw.stories.map(x => [markOf(x), x.chapters.map(markOf)]), [['', [MARK.scene('hask~2/s0')]], [MARK.story('hask~2'), [MARK.scene('hask~2/s1')]]]);
    assert.equal(bw.lorebooks.length, 2);
    assert.deepEqual(bw.stories[1].quests.list.map(q => q.title), ['Reach Carrow', 'Free the hoes', 'Find the parcel'], 'what the story carried goes into the story that holds its latest scene');
    const added = eld.campaigns.find(c => c.id !== camp.id);
    assert.deepEqual([added.name, added.stories[0].chapters.map(c => [c.title, c.status])], ['The Eld', [['Before the scenes', 'ended'], ['The Long Dark', 'ended']]]);
    assert.ok(s.read.includes('narrator9.png|Belt Parcel'), 'the open scene\'s chat is read for what it carried, though it is not copied');
    assert.equal(s.h.st.chats.size, 4, 'two new chats, the two that were here untouched');
    assert.equal(planFor(await lookAtDes(s.deps, s.opt)).anything, false);
});

test('a scene whose chat is gone comes in as a finished chapter with its record; a story left behind is not touched', async () => {
    const chats = desChats();
    delete chats['narrator9.png|Belt Parcel'];
    const des = desSettings();
    des.hub.worlds['hask~2'].scenes[0].card = 'deleted.png';    // the card it was on has been deleted
    des.hub.worlds['hask~2'].name = 'Bloodwine, again';
    const s = setUp({ des, chats });
    const result = await runDesCopy(s.deps, { stories: { hask: '' }, campaigns: { camp_eld: '' }, settings: false }, s.opt);
    assert.deepEqual([result.worlds, result.chapters, result.noChat, result.settings], [1, 2, 2, []]);
    const [w] = await worldsOf(s.h);
    assert.deepEqual(w.campaigns[0].stories[0].chapters.map(c => [c.title, c.status, c.chat, c.recap]), [['Before the scenes', 'ended', '', 'Raeth reached Carrow. She met Mara at the gate.'], ['The Belt Parcel', 'ended', '', '']], 'a chapter with no chat can\'t be the one being played');
    assert.equal(s.h.st.chats.size, 0);
    assert.equal(s.prefs().look, undefined, 'settings were not asked for');
    const items = await s.deps.items.load(w.campaigns[0].id);
    assert.deepEqual(Object.values(items.packs)[0].map(i => [i.name, i.count]), [['Iron key', 1], ['Coins', 30]], 'with the last chat gone, what DES sealed at its last End is what it carried');
});

test('a copy that stops part way carries on when it is run again', async () => {
    const s = setUp();
    const create = s.h.st.createChat;
    let n = 0;
    s.h.st.createChat = async (args) => { if (++n === 3) throw new Error('the connection dropped'); return create(args); };
    await assert.rejects(runDesCopy(s.deps, {}, s.opt), /connection dropped/);
    const mid = planFor(await lookAtDes(s.deps, s.opt));
    assert.deepEqual([mid.counts.campaigns, mid.counts.worlds, mid.counts.chapters, mid.counts.chaptersHere, mid.counts.attach, mid.counts.characters], [0, 0, 2, 2, 0, 0], 'what was made is found again');
    s.h.st.createChat = create;
    const result = await runDesCopy(s.deps, choicesOf(mid), s.opt);
    assert.deepEqual([result.worlds, result.campaigns, result.stories, result.chapters], [0, 0, 0, 2]);
    const worlds = await worldsOf(s.h);
    assert.deepEqual(worlds.map(w => w.campaigns.map(c => c.stories.map(x => x.chapters.length))), [[[2]], [[2]]]);
    assert.equal(planFor(await lookAtDes(s.deps, s.opt)).anything, false);
});

test('no DES in this SillyTavern is said so, and the mark on a copied record survives a world\'s file', async () => {
    const s = setUp({ des: null });
    assert.equal(await lookAtDes(s.deps, s.opt), null);
    await assert.rejects(runDesCopy(s.deps, {}, s.opt), /DES was not found/);
    const w = normalizeWorld({ id: 'w_abcdefghij', name: 'X', imported: { from: 'des', key: 'world:hask', at: 5 }, campaigns: [{ id: 'c_abcdefghij', imported: { from: 'other', key: 'x' }, stories: [{ id: 's_abcdefghij', imported: { from: 'des', key: 'story:hask', at: 1, state: 9 }, chapters: [] }] }] });
    assert.deepEqual(w.imported, { from: 'des', key: 'world:hask', at: 5 });
    assert.equal('imported' in w.campaigns[0], false);
    assert.deepEqual(w.campaigns[0].stories[0].imported, { from: 'des', key: 'story:hask', at: 1, state: 9 });
    assert.equal('imported' in normalizeWorld({ id: 'w_abcdefghij', name: 'X' }), false, 'a world made here reads as it always did');
});

test('a book DES names that SillyTavern no longer has is named in the preview and left out; one that is here is attached only where it is not yet', async () => {
    const { 'BW Houses': gone, 'Mara Book': alsoGone, ...stBooks } = ST_BOOKS;
    const s = setUp({ stBooks });
    const plan = planFor(await lookAtDes(s.deps, s.opt));
    assert.deepEqual([plan.lore.missing.slice().sort(), plan.lore.here], [['BW Houses', 'Mara Book'], 5]);
    const result = await runDesCopy(s.deps, {}, s.opt);
    assert.deepEqual(result.missedBooks.slice().sort(), ['BW Houses', 'Mara Book']);
    const [bwWorld] = await worldsOf(s.h);
    assert.deepEqual(bwWorld.campaigns[0].lorebooks, ['BW Lore'], 'no link is made to a book that is not there');
    const library = await s.h.characters.load();
    assert.deepEqual(library.characters.find(c => c.name === 'Mara').lorebooks, []);
    assert.equal(s.h.books.names().includes('BW Houses'), false, 'and no book is made for it');

    // SillyTavern's list can't be had: nothing is called missing, and nothing is attached on a guess.
    const blind = setUp();
    blind.deps.books = { ...blind.deps.books, names: async () => { throw new Error('offline'); } };
    const seen = await lookAtDes(blind.deps, blind.opt);
    assert.equal(seen.stBooks, null);
    assert.deepEqual(planFor(seen).lore.missing, []);
});

// ─── Voices ────────────────────────────────────────────────────────────────

/** DES's voices as it kept them: two made with Google, one it knew to be gone, the choices about reading, and a key of its own. */
const desVoices = (over = {}) => ({
    enabled: true, autoRead: true, readUserMessages: true, playbackRate: 1.2, sessionRequestBudget: 500, geminiVia: 'openrouter', model: 'gemini-3.8-flash-tts',
    narratorVoice: { source: 'designed', id: 'voice_teller01' },
    googleApiKey: 'AIza-des-own-key-do-not-copy', openrouterKey: 'sk-or-des-own-key-do-not-copy',
    customVoices: {
        voice_teller01: { id: 'voice_teller01', source: 'designed', label: 'The old storyteller', designPrompt: 'An old man by a fire.', status: 'ok' },
        voice_mine0001: { id: 'voice_mine0001', source: 'cloned', label: 'My own voice', status: 'ok' },
        voice_gone0001: { id: 'voice_gone0001', source: 'designed', label: 'Expired', status: 'gone' },
        broken: null,
    },
    ...over,
});

test('DES\'s choices about reading aloud come across as the values they would be here, and never a key', () => {
    const sizes = { packSizes: PACK_SIZES, stashSizes: STASH_SIZES, speeds: SPEEDS, caps: CAPS };
    const s = settingsFromDes({ voices: desVoices() }, sizes);
    assert.deepEqual(s, { voice: { on: true, auto: true, own: true, speed: 1.25, cap: 600, via: 'openrouter', model: 'gemini-3.8-flash-tts', narrator: { source: 'designed', id: 'voice_teller01', label: 'The old storyteller' } } });
    assert.equal(JSON.stringify(s).includes('do-not-copy'), false, 'DES\'s keys are not settings of ours');
    assert.deepEqual(settingsFromDes({ voices: desVoices({ enabled: false }) }, sizes), {}, 'a part DES had switched off is left alone');
    const plain = settingsFromDes({ voices: { enabled: true, narratorVoice: { source: 'stock', id: 'Charon' }, model: 'not a model', sessionRequestBudget: 0 } }, sizes).voice;
    assert.deepEqual(plain, { on: true, auto: false, own: false, speed: 1, cap: 300, via: 'google', narrator: { source: 'stock', id: 'Charon', label: '' } });
    assert.deepEqual(settingsFromDes({ voices: { enabled: true } }).voice, { on: true, auto: false, own: false, speed: 1, cap: 300, via: 'google' });
});

test('the voices made with Google in DES are listed by id and name, without the ones DES knew to be gone', () => {
    assert.deepEqual(madeInDes({ voices: desVoices() }), [
        { source: 'designed', id: 'voice_teller01', label: 'The old storyteller' },
        { source: 'cloned', id: 'voice_mine0001', label: 'My own voice' },
    ]);
    assert.deepEqual(madeInDes({ voices: desVoices({ enabled: false }) }).length, 2, 'whether or not DES had its voices switched on');
    assert.deepEqual(madeInDes({}), []);
    assert.deepEqual(madeInDes(null), []);
    assert.deepEqual(madeInDes({ voices: { customVoices: 'nope' } }), []);
});

test('a copy lists the voices made in DES here once, and a second run finds them here', async () => {
    const s = setUp({ des: { ...desSettings(), voices: desVoices() } });
    const listed = [];
    s.deps.prefs.voices = () => listed.slice();
    s.deps.prefs.addVoices = (list) => { listed.push(...list); };
    const seen = await lookAtDes(s.deps, s.opt);
    const plan = planFor(seen);
    assert.deepEqual(plan.voices, { fresh: [{ source: 'designed', id: 'voice_teller01', label: 'The old storyteller' }, { source: 'cloned', id: 'voice_mine0001', label: 'My own voice' }], here: 0 });
    assert.equal(plan.counts.voices, 2);
    assert.ok(plan.settings.parts.includes('Reading aloud'));
    const html = renderDesCopy({ status: 'ready', plan }, {}, { header: () => '', errorLine: () => '', crumbs: () => '' });
    assert.match(html, /<h2 class="dwe-h2">Voices<\/h2>[\s\S]*2 voices you designed or cloned with Google in DES will be listed here, so any character can be given one on their Voice tab: The old storyteller, My own voice\./);
    assert.match(html, /Only each voice&#39;s name and its id with Google are copied\.|Only each voice's name and its id with Google are copied\./);
    assert.match(html, /Set Items, Dice, how Doom Scroll looks and Reading aloud here the way DES had them/);

    const result = await runDesCopy(s.deps, {}, s.opt);
    assert.equal(result.voices, 2);
    assert.deepEqual(listed.map(v => v.id), ['voice_teller01', 'voice_mine0001']);
    assert.ok(result.settings.includes('voice'));
    assert.equal(s.prefs().voice.narrator.id, 'voice_teller01');
    assert.equal(JSON.stringify(s.prefs()).includes('do-not-copy'), false, 'no key of DES\'s is among what was set');
    assert.equal(JSON.stringify(listed).includes('do-not-copy'), false);
    const done = renderDesCopy({ status: 'done', result }, {}, { header: () => '', errorLine: () => '', crumbs: () => '' });
    assert.match(done, /2 voices you made with Google, listed on every character&#39;s Voice tab|2 voices you made with Google, listed on every character's Voice tab/);

    const again = planFor(await lookAtDes(s.deps, s.opt));
    assert.deepEqual(again.voices, { fresh: [], here: 2 });
    assert.equal(again.counts.voices, 0);
    const second = await runDesCopy(s.deps, {}, s.opt);
    assert.equal(second.voices, 0);
    assert.equal(listed.length, 2, 'nothing is listed twice');
    assert.match(renderDesCopy({ status: 'ready', plan: again }, {}, { header: () => '', errorLine: () => '', crumbs: () => '' }), /2 are already listed here\./);

    // a DES that made no voices says nothing of them
    const bare = planFor(await lookAtDes(setUp().deps, s.opt));
    assert.deepEqual(bare.voices, { fresh: [], here: 0 });
    assert.equal(renderDesCopy({ status: 'ready', plan: bare }, {}, { header: () => '', errorLine: () => '', crumbs: () => '' }).includes('<h2 class="dwe-h2">Voices</h2>'), false);
});
