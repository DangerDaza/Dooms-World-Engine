/**
 * Items in play (src/itemsPlay.js), against a stand-in for the chapter in
 * play and for SillyTavern's chat: every way a chat changes, in the order
 * SillyTavern reports it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { makeMemoryDisk } from '../src/store.js';
import { makeItemStore, itemsFileOf } from '../src/itemStore.js';
import { makeItems, STASH_NAME } from '../src/itemsPlay.js';
import { STASH, stacksOf } from '../src/items.js';
import { itemsCarriedText, itemRulesText } from '../src/itemPrompt.js';

const CAMPAIGN = 'c_campaign01';
const CHAPTER = 'ch_chapter001';
const JACK = { id: 'char_jack000001', name: 'Jack', aliases: [] };
const ELI = { id: 'char_eli0000001', name: 'Eli Vega', aliases: [] };

const reply = (mes, more = {}) => ({ name: 'Narrator', is_user: false, mes, ...more });
const mine = (mes) => ({ name: 'Jack', is_user: true, mes });
const quiet = { warn() {}, error() {} };

/** The chapter in play and the open chat, as far as items need them. */
function rig({ messages = [], prefs = undefined, players = [JACK], disk = makeMemoryDisk(), chapterId = CHAPTER } = {}) {
    const t = { chat: messages, writing: false, ref: { worldId: 'w_world00001', chapterId }, prefs, said: [], refreshes: 0, current: null, players, chapterId, disk };
    const watchers = [];
    const parts = [];
    const onChange = [];
    const st = {
        currentRef: () => t.ref,
        chat: { messages: () => t.chat, writing: () => t.writing, watch(fn, { only = null } = {}) { watchers.push({ fn, only }); return () => {}; } },
    };
    /** What src/play.js does each time it reads the chapter: every part, with the messages the reply will be written from. */
    async function read(type = '') {
        if (!t.ref) { t.current = null; return null; }
        const last = t.chat[t.chat.length - 1];
        const messagesFor = (type === 'regenerate' || type === 'swipe') && last && !last.is_user ? t.chat.slice(0, -1) : t.chat;
        const rec = { campaign: { id: CAMPAIGN }, chapter: { id: t.chapterId }, players: t.players };
        for (const part of parts) Object.assign(rec, await part(rec, t.ref, { type, messages: messagesFor }));
        t.current = rec;
        return rec;
    }
    const play = {
        addPart(fn) { parts.push(fn); },
        onChange(fn) { onChange.push(fn); },
        async refresh() { t.refreshes++; return read(''); },
    };
    const store = makeItemStore(disk);
    const items = makeItems({ store, play, st, prefs: { get: () => t.prefs, set: (v) => { t.prefs = v; } }, say: (text) => t.said.push(text), now: () => 1000, log: quiet });
    items.start();
    return Object.assign(t, {
        items, store, read,
        /** SillyTavern opened a chat (src/play.js sync). */
        async open() { await t.fire('CHAT_CHANGED'); await read(''); for (const fn of onChange) fn(t.current, t.ref); },
        async fire(what) { for (const w of watchers) if (!w.only || w.only.includes(what)) await w.fn(what); },
        watched: () => watchers.flatMap(w => w.only || ['everything']),
        pack: (who = JACK.id) => (t.items.view() ? t.items.view().holders.find(h => h.key === who).stacks.map(s => `${s.count} ${s.name}`) : null),
        carried: () => itemsCarriedText(t.current),
        onDisk: () => (disk.files.has(itemsFileOf(CAMPAIGN)) ? JSON.parse(disk.files.get(itemsFileOf(CAMPAIGN))) : null),
    });
}

/** What SillyTavern does when the player sends and the narrator answers. */
async function exchange(t, text, answer) {
    t.writing = true;
    await t.read('normal');                       // GENERATION_STARTED
    t.chat.push(mine(text));
    await t.read('');                             // MESSAGE_SENT
    const m = reply('...', { swipe_id: 0, swipes: ['...'] });
    t.chat.push(m);
    m.mes = answer.slice(0, Math.floor(answer.length / 2));
    await t.refreshMidway?.();
    m.mes = answer;
    m.swipes[0] = answer;
    await t.fire('MESSAGE_RECEIVED');
    t.writing = false;
    await t.fire('GENERATION_ENDED');
}

test('it listens for whole events only, never for the tokens of a reply', () => {
    const t = rig();
    assert.deepEqual(t.watched().sort(), ['CHAT_CHANGED', 'GENERATION_ENDED', 'GENERATION_STOPPED', 'MESSAGE_DELETED', 'MESSAGE_EDITED', 'MESSAGE_RECEIVED', 'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED', 'MESSAGE_UPDATED']);
});

test('opening a chapter: what its chat says is in the packs, and the narrator is told', async () => {
    const t = rig({ messages: [reply('The fixer slides a phone over. <items>Jack +1 burner phone (one number in it); party +300 eddies</items>')] });
    assert.equal(t.items.view(), null, 'nothing before a chapter is open');
    await t.open();
    assert.deepEqual(t.pack(), ['1 Burner phone']);
    assert.deepEqual(t.pack(STASH), ['300 Eddies']);
    assert.equal(t.carried(), '[Items carried now]\nJack: Burner phone (one number in it)\nParty stash: Eddies x300');
    assert.match(itemRulesText(t.current), /<items>Jack \+1 iron key/);
    assert.equal(t.items.view().unseen, 2);
    assert.deepEqual(t.said, ['Jack: +1 Burner phone Party stash: +300 Eddies']);
    assert.equal(t.onDisk().applied.length, 1);
    assert.deepEqual(t.items.view().holders.map(h => [h.name, h.stash, h.slots]), [['Jack', false, 16], [STASH_NAME, true, 8]]);

    // looked at again and again, nothing happens twice
    await t.read('');
    await t.fire('GENERATION_ENDED');
    await t.open();
    assert.deepEqual(t.pack(), ['1 Burner phone']);
    assert.equal(t.said.length, 1);
});

test('a reply: nothing moves while it is being written, and its changes are made when it is whole', async () => {
    const t = rig({ messages: [reply('Rain.')] });
    await t.open();
    let midway = null;
    t.refreshMidway = async () => { await t.items.add(JACK.id, { name: 'Lighter' }); midway = t.pack(); };    // something else writes the prompts again mid-reply
    await exchange(t, 'I search the desk.', 'A drawer sticks, then gives.\n\n<items>Jack +2 stims (military grade); Jack +1 keycard</items>');
    assert.deepEqual(midway, ['1 Lighter'], 'half a tag is not read');
    assert.deepEqual(t.pack(), ['1 Lighter', '2 Stims', '1 Keycard']);
    assert.equal(t.carried(), '[Items carried now]\nJack: Lighter, Stims x2 (military grade), Keycard');
    assert.deepEqual(t.said, ['Jack: +2 Stims Jack: +1 Keycard']);
    assert.ok(t.refreshes >= 1, 'the prompts were written again with the new list');
});

test('asking for a reply again gives its changes back before the new one is written', async () => {
    const t = rig({ messages: [reply('Rain.')] });
    await t.open();
    await exchange(t, 'I search the desk.', 'You find them. <items>Jack +2 stims</items>');
    assert.deepEqual(t.pack(), ['2 Stims']);

    // Regenerate: SillyTavern starts, then drops the old reply, then writes the new one.
    t.writing = true;
    await t.read('regenerate');
    assert.deepEqual(t.pack(), [], 'given back before the prompt is built');
    assert.equal(t.carried(), '[Items carried now]\nJack: nothing');
    t.chat.pop();
    await t.fire('MESSAGE_DELETED');
    const m = reply('...', { swipe_id: 0, swipes: ['...'] });
    t.chat.push(m);
    m.mes = m.swipes[0] = 'The drawer is empty but for a key. <items>Jack +1 brass key</items>';
    await t.fire('MESSAGE_RECEIVED');
    t.writing = false;
    await t.fire('GENERATION_ENDED');
    assert.deepEqual(t.pack(), ['1 Brass key']);
    assert.match(t.said.at(-2), /^Taken back from Jack: 2 Stims/);
});

test('swiping: each version of a reply carries its own changes', async () => {
    const first = 'You find them. <items>Jack +2 stims</items>';
    const t = rig({ messages: [reply('Rain.'), mine('I search.'), reply(first, { swipe_id: 0, swipes: [first] })] });
    await t.open();
    assert.deepEqual(t.pack(), ['2 Stims']);
    const m = t.chat[2];

    // Right, past the last version: a new one is asked for.
    m.swipe_id = 1;
    await t.fire('MESSAGE_SWIPED');
    assert.deepEqual(t.pack(), [], 'the version being left gives its changes back');
    t.writing = true;
    await t.read('swipe');
    m.mes = '...';
    const second = 'Only dust, and a coin. <items>Jack +1 silver coin</items>';
    m.mes = second.slice(0, 30);
    await t.read('');
    assert.deepEqual(t.pack(), [], 'not read while it is being written');
    m.mes = second;
    m.swipes[1] = second;
    await t.fire('MESSAGE_RECEIVED');
    t.writing = false;
    await t.fire('GENERATION_ENDED');
    assert.deepEqual(t.pack(), ['1 Silver coin']);

    // Left, back to the first version.
    m.swipe_id = 0;
    m.mes = m.swipes[0];
    await t.fire('MESSAGE_SWIPED');
    assert.deepEqual(t.pack(), ['2 Stims']);
    m.swipe_id = 1;
    m.mes = m.swipes[1];
    await t.fire('MESSAGE_SWIPED');
    assert.deepEqual(t.pack(), ['1 Silver coin']);
});

test('editing or deleting a message brings the packs in line with what the chat now says', async () => {
    const t = rig({ messages: [reply('Start. <items>Jack +1 knife</items>'), mine('On.'), reply('More. <items>Jack +3 rations; Jack -1 knife</items>')] });
    await t.open();
    assert.deepEqual(t.pack(), ['3 Rations']);

    t.chat[2].mes = 'More. <items>Jack +5 rations</items>';
    await t.fire('MESSAGE_EDITED');
    await t.fire('MESSAGE_UPDATED');
    assert.deepEqual(t.pack(), ['1 Knife', '5 Rations']);

    t.chat[2].mes = 'More, with the words changed but not the items. <items>Jack +5 rations</items>';
    const before = t.said.length;
    await t.fire('MESSAGE_EDITED');
    assert.equal(t.said.length, before, 'an edit that leaves the tag alone changes nothing');

    t.chat.splice(1, 2);
    await t.fire('MESSAGE_DELETED');
    assert.deepEqual(t.pack(), ['1 Knife']);

    // A message deleted before a reply only moves it.
    const u = rig({ messages: [reply('One.'), mine('Two.'), reply('Three. <items>Jack +1 rope</items>')] });
    await u.open();
    u.chat.splice(0, 1);
    const said = u.said.length;
    await u.fire('MESSAGE_DELETED');
    assert.deepEqual(u.pack(), ['1 Rope']);
    assert.equal(u.said.length, said);
    assert.equal(u.onDisk().applied[0].at, 1);
});

test('a reply that was stopped keeps what it got as far as writing', async () => {
    const t = rig({ messages: [reply('Rain.')] });
    await t.open();
    t.writing = true;
    await t.read('normal');
    t.chat.push(mine('Go.'));
    await t.read('');
    t.chat.push(reply('She tosses it over. <items>Jack +1 lighter</items> Then'));
    await t.fire('GENERATION_STOPPED');
    t.writing = false;
    assert.deepEqual(t.pack(), ['1 Lighter']);
});

test('changes that could not be made are said, once, and kept in the list of recent changes', async () => {
    const t = rig({ prefs: { packSlots: 8 }, messages: [reply(`Loot. <items>${Array.from({ length: 9 }, (_, i) => `Jack +1 thing ${i}`).join('; ')}; Jack -1 rope; Mara +1 dagger</items>`)] });
    await t.open();
    assert.equal(t.pack().length, 8);
    assert.deepEqual(t.said, ['Items: 11 changes from the story. Open Items in the chapter to see them.']);
    const log = t.items.view().log;
    assert.deepEqual(log.slice(-3).map(l => [l.kind, l.why, l.name]), [['refused', 'full', 'Thing 8'], ['refused', 'missing', 'Rope'], ['refused', 'who', 'Dagger']]);
    await t.read('');
    assert.equal(t.said.length, 1);
});

test('two players and the stash: who a change is for', async () => {
    const t = rig({ players: [JACK, ELI], messages: [reply('Split. <items>Jack +1 pistol; Eli +2 medkits; party +50 eddies; +1 mystery box; Jack and Eli +1 van key</items>')] });
    await t.open();
    assert.deepEqual(t.pack(JACK.id), ['1 Pistol']);
    assert.deepEqual(t.pack(ELI.id), ['2 Medkits']);
    assert.deepEqual(t.pack(STASH), ['50 Eddies', '1 Van key']);
    assert.deepEqual(t.items.view().log.filter(l => l.kind === 'refused').map(l => [l.why, l.name]), [['who', 'Mystery box']]);
    assert.equal(t.items.nameOf(ELI.id), 'Eli Vega');
    assert.equal(t.items.nameOf(STASH), STASH_NAME);
    assert.equal(t.items.nameOf('char_gone000001'), '');
});

test('an empty chat takes nothing back', async () => {
    const t = rig({ messages: [reply('Start. <items>Jack +1 knife</items>')] });
    await t.open();
    t.chat.length = 0;    // SillyTavern clears its list while it reads a chat again
    await t.fire('MESSAGE_DELETED');
    await t.read('');
    assert.deepEqual(t.pack(), ['1 Knife']);
});

test('by hand: add, change, move, remove; the narrator is told at once', async () => {
    const t = rig({ players: [JACK, ELI], messages: [reply('Rain.')] });
    await t.open();
    const added = await t.items.add(JACK.id, { name: 'Lockpicks', count: 3, note: 'bent', icon: 'key' });
    assert.equal(added.item.name, 'Lockpicks');
    assert.equal('state' in added, false);
    await t.items.idle();
    assert.match(t.carried(), /Jack: Lockpicks x3 \(bent\)/);
    const id = added.item.id;
    await t.items.change(JACK.id, id, { count: 2 });
    assert.deepEqual(t.pack(), ['2 Lockpicks']);
    const moved = await t.items.move(JACK.id, id, STASH, 1);
    assert.equal(moved.moved, 1);
    assert.deepEqual(t.pack(STASH), ['1 Lockpicks']);
    assert.deepEqual(await t.items.add(JACK.id, { name: ' ' }), { refused: 'name' });
    await t.items.remove(JACK.id, id);
    assert.deepEqual(t.pack(), []);
    assert.equal(t.said.length, 0, 'what the player does by hand needs no notice');
    assert.equal(t.items.view().unseen, 0);
    assert.deepEqual(stacksOf(t.onDisk(), STASH).map(s => s.name), ['Lockpicks']);
});

test('by hand and by the story together: a reply taken back gives up only its own share', async () => {
    const t = rig({ messages: [reply('Rain.'), mine('Search.'), reply('Found. <items>Jack +2 torches</items>')] });
    await t.open();
    const torch = t.items.view().holders[0].stacks[0];
    await t.items.change(JACK.id, torch.id, { count: 5 });    // the player had three more
    t.chat.pop();
    await t.fire('MESSAGE_DELETED');
    assert.deepEqual(t.pack(), ['3 Torches']);
});

test('a full pack refuses a new kind by hand, and says which holder', async () => {
    const t = rig({ prefs: { stashSlots: 4 }, messages: [reply('Rain.')] });
    await t.open();
    for (const name of ['A', 'B', 'C', 'D']) await t.items.add(STASH, { name });
    assert.deepEqual(await t.items.add(STASH, { name: 'E' }), { refused: 'full' });
    const { item } = await t.items.add(JACK.id, { name: 'F' });
    assert.deepEqual(await t.items.move(JACK.id, item.id, STASH, 1), { refused: 'full' });
    assert.equal((await t.items.add(STASH, { name: 'a', count: 2 })).item.count, 3, 'more of a kind already there still fits');
});

test('the same campaign\'s next chapter starts with what the last one left', async () => {
    const disk = makeMemoryDisk();
    const one = rig({ disk, messages: [reply('Start. <items>Jack +1 knife; Jack +2 rations</items>')] });
    await one.open();
    const two = rig({ disk, chapterId: 'ch_chapter002', messages: [reply('Days later. <items>Jack -1 ration</items>')] });
    await two.open();
    assert.deepEqual(two.pack(), ['1 Knife', '1 Rations']);
    assert.deepEqual(two.onDisk().applied.map(a => a.chapter), [CHAPTER, 'ch_chapter002']);
});

test('another device played meanwhile: opening the chat reads the file again', async () => {
    const disk = makeMemoryDisk();
    const phone = rig({ disk, messages: [reply('Rain.')] });
    await phone.open();
    const desk = rig({ disk, messages: [reply('Rain.'), mine('Search.'), reply('Found. <items>Jack +1 key</items>')] });
    await desk.open();
    assert.deepEqual(phone.pack(), [], 'the phone has not looked yet');
    phone.chat.push(mine('Search.'), reply('Found. <items>Jack +1 key</items>'));    // the phone reads the chat again
    await phone.open();
    assert.deepEqual(phone.pack(), ['1 Key'], 'one key, not two');
    assert.equal(phone.said.length, 0, 'and nothing to announce: it was already made');
});

test('when the file can\'t be written nothing is lost, and the next look makes the change', async () => {
    const disk = makeMemoryDisk();
    const t = rig({ disk, messages: [reply('Rain.')] });
    await t.open();
    const write = disk.write.bind(disk);
    disk.write = async () => { throw new Error('offline'); };
    assert.deepEqual(await t.items.add(JACK.id, { name: 'Rope' }), { refused: 'unsaved' });
    t.chat.push(mine('Go.'), reply('Here. <items>Jack +1 key</items>'));
    await t.fire('MESSAGE_RECEIVED');
    assert.deepEqual(t.pack(), []);
    assert.equal(t.said.length, 0, 'nothing is announced that was not kept');
    disk.write = write;
    await t.fire('GENERATION_ENDED');
    assert.deepEqual(t.pack(), ['1 Key']);
});

test('an unreadable file: the chapter plays on without items, and the file is left alone', async () => {
    const disk = makeMemoryDisk({ [itemsFileOf(CAMPAIGN)]: 'not json' });
    const t = rig({ disk, messages: [reply('Start. <items>Jack +1 knife</items>')] });
    await t.open();
    assert.equal(t.current.items, null);
    assert.equal(t.items.view(), null);
    assert.equal(t.carried(), '');
    assert.equal(disk.files.get(itemsFileOf(CAMPAIGN)), 'not json');
    assert.deepEqual(await t.items.add(JACK.id, { name: 'Rope' }), { refused: 'closed' });
});

test('settings: off means nothing is tracked or told; the narrator can be kept from changing things', async () => {
    const t = rig({ messages: [reply('Start. <items>Jack +1 knife</items>')] });
    await t.open();
    assert.deepEqual(t.items.settingsView(), { on: true, narrator: true, notices: true, packSlots: 16, stashSlots: 8, packSizes: [8, 12, 16, 20, 24, 32], stashSizes: [4, 8, 12, 16, 24] });

    assert.equal(t.items.setting('items-narrator'), true);
    await t.items.idle();
    assert.equal(t.prefs.narrator, false);
    assert.equal(itemRulesText(t.current), '', 'the narrator is no longer asked for tags');
    assert.match(t.carried(), /Jack: Knife/, 'but still told what is carried');
    t.chat.push(mine('Go.'), reply('Here. <items>Jack +1 key</items>'));
    await t.fire('MESSAGE_RECEIVED');
    assert.deepEqual(t.pack(), ['1 Knife'], 'a tag is not read while the narrator may not change things');
    t.items.setting('items-narrator');
    await t.items.idle();
    assert.deepEqual(t.pack(), ['1 Knife', '1 Key'], 'switched back on, the chat is caught up with');

    t.items.setting('items-notices');
    t.chat.push(mine('Go.'), reply('Here. <items>Jack +1 coin</items>'));
    const said = t.said.length;
    await t.fire('MESSAGE_RECEIVED');
    assert.equal(t.said.length, said, 'no notice');
    assert.deepEqual(t.pack(), ['1 Knife', '1 Key', '1 Coin']);
    assert.equal(t.items.view().unseen > 0, true);
    t.items.seen();
    assert.equal(t.items.view().unseen, 0);

    t.items.setting('items-pack-24');
    t.items.setting('items-stash-4');
    assert.deepEqual([t.prefs.packSlots, t.prefs.stashSlots], [24, 4]);
    t.items.setting('items-pack-17');
    assert.equal(t.items.settingsView().packSlots, 16, 'only the sizes on offer');
    assert.equal(t.items.setting('items-nonsense'), false);
    assert.equal(t.items.setting('accent-gold'), false);

    t.items.setting('items-toggle');
    await t.items.idle();
    assert.equal(t.current.items, null);
    assert.equal(t.items.view(), null);
    assert.equal(t.carried(), '');
    t.chat.push(mine('Go.'), reply('Here. <items>Jack +1 gem</items>'));
    await t.fire('MESSAGE_RECEIVED');
    t.items.setting('items-toggle');
    await t.items.idle();
    assert.deepEqual(t.pack(), ['1 Knife', '1 Key', '1 Coin', '1 Gem'], 'nothing was lost while it was off');
});

test('the panel is told when something changes, and when the chapter is left', async () => {
    const t = rig({ messages: [reply('Rain.')] });
    let told = 0;
    const stop = t.items.onChange(() => { told++; });
    await t.open();
    const opened = told;
    assert.ok(opened >= 1);
    await t.items.add(JACK.id, { name: 'Rope' });
    assert.ok(told > opened);
    t.ref = null;
    const before = told;
    await t.open();
    assert.ok(told > before);
    assert.equal(t.items.view(), null);
    stop();
    const stopped = told;
    t.ref = { worldId: 'w_world00001', chapterId: CHAPTER };
    await t.open();
    assert.equal(told, stopped);
});

test('a look that was waiting when another chat opened reads nothing of that chat as this chapter\'s', async () => {
    const t = rig({ messages: [reply('Start. <items>Jack +1 knife</items>')] });
    await t.open();
    const waiting = t.read('');                       // a look at chapter one starts, and waits for its file
    t.ref = { worldId: 'w_world00001', chapterId: 'ch_chapter002' };
    t.chapterId = 'ch_chapter002';
    t.chat.length = 0;                                // SillyTavern's one list now holds chapter two's messages
    t.chat.push(reply('Elsewhere. <items>Jack +9 gold</items>'));
    await waiting;
    assert.deepEqual(t.onDisk().applied.map(a => [a.chapter, a.sig]), [[CHAPTER, 'jack +1 knife']], 'chapter one\'s list is as it was');
    await t.open();
    assert.deepEqual(t.pack(), ['1 Knife', '9 Gold']);
    assert.deepEqual(t.onDisk().applied.map(a => [a.chapter, a.sig]), [[CHAPTER, 'jack +1 knife'], ['ch_chapter002', 'jack +9 gold']]);
});
