/**
 * How chats open (src/opensIn.js): always in Doom Scroll, SillyTavern's own
 * screen only when asked for, and the last chat opened again at the
 * start. Also an ordinary chat for Doom Scroll (src/plainChat.js), and what
 * the screens say about both. What they do on a page is in
 * test/opensIn.browser.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLastChat, reopenable, comesUp, makeOpensIn } from '../src/opensIn.js';
import { CHAT_LEVEL, castable, chatRecord, tellerOf } from '../src/plainChat.js';
import { chapterFrame, partsOf, messageHtml, optionsHtml } from '../src/chapterScreens.js';
import { makeCast } from '../src/cast.js';
import { menuFor, backAfter, LEADS_TO } from '../src/dButton.js';
import { renderSettings } from '../src/settingsScreens.js';

const IN_CAST_CHAT = { route: { level: 'settings', section: 'cast-chat' } };    // the section of Settings these are in (src/settingsSections.js)
import { makeSettings } from '../src/settings.js';
import { makeSillyTavern } from '../src/sillytavern.js';

const prefsOf = (value) => { const kept = { value, writes: 0 }; return { get: () => kept.value, set: (v) => { kept.value = v; kept.writes++; }, kept }; };
const quiet = { error() {}, warn() {} };
const tick = () => new Promise(r => setTimeout(r, 0));

const REF = { worldId: 'w_1', campaignId: 'c_1', storyId: 's_1', chapterId: 'ch_1' };
const CHAPTER = { key: 'c:stage.png|The deal - ch_1', chapter: REF, card: 'stage.png' };
const ORDINARY = { key: 'c:mara.png|Tavern night', ordinary: true, card: 'mara.png' };
const GROUP = { key: 'g:17|Group night', ordinary: true, group: '17' };

test('when a chat comes up in Doom Scroll: whenever one that can be shown is open, the app is down, and SillyTavern\'s own screen was not asked for', () => {
    assert.equal(comesUp({ showable: true, appOpen: false, held: false }), true);
    assert.equal(comesUp({ showable: false, appOpen: false, held: false }), false, 'a finished chapter\'s chat, or one whose world is gone, stays on SillyTavern\'s screen');
    assert.equal(comesUp({ showable: true, appOpen: true, held: false }), false, 'with the app up, nobody is taken off the screen they are on');
    assert.equal(comesUp({ showable: true, appOpen: false, held: true }), false, 'SillyTavern\'s own screen stays while it is asked for');
});

test('the last chat used, as it is kept: a chapter by its ids, an ordinary chat by its card or its group', () => {
    assert.deepEqual(normalizeLastChat({ key: 'k', ref: REF, card: 'x.png', group: '' }), { key: 'k', ref: REF, card: 'x.png', group: '' });
    assert.deepEqual(normalizeLastChat({ key: 'k', ref: { worldId: 'w_1' } }), { key: 'k', ref: null, card: '', group: '' }, 'half a chapter is none');
    for (const odd of [undefined, null, '', 'all', 3, [], {}, { key: '' }, { key: 7 }]) assert.equal(normalizeLastChat(odd), null);

    assert.deepEqual(reopenable({ key: 'k', ref: REF, card: 'stage.png' }), { kind: 'chapter', ref: REF }, 'a chapter is opened as the chapter, not as its card\'s latest chat');
    assert.deepEqual(reopenable({ key: 'k', card: 'mara.png' }), { kind: 'card', card: 'mara.png' });
    assert.deepEqual(reopenable({ key: 'k', group: '17' }), { kind: 'group', group: '17' });
    assert.equal(reopenable({ key: 'k' }), null, 'nothing to open it by');
    assert.equal(reopenable('chapters'), null, 'what the setting this took the place of had kept is not a chat');
    assert.equal(reopenable(undefined), null);
});

function harness({ last = undefined, appOpen = false, host = {} } = {}) {
    const prefs = prefsOf(last);
    const state = { appOpen, shown: 0, reopened: [] };
    const opens = makeOpensIn({
        prefs,
        host: { isOpen: () => state.appOpen, show: () => { state.shown++; }, ...host },
        log: quiet,
    });
    return { opens, prefs, state };
}

test('every chat comes up in Doom Scroll: a chapter, an ordinary chat, and the same chat read again', () => {
    const { opens, state } = harness();
    assert.equal(opens.opened({ key: '' }), false, 'no chat open');
    assert.equal(opens.opened(ORDINARY), true);
    assert.equal(opens.opened(CHAPTER), true);
    assert.equal(opens.opened(GROUP), true);
    assert.equal(opens.opened(GROUP), true, 'read again while the app is down: SillyTavern\'s own chat screen is not left up');
    assert.equal(opens.opened({ key: 'c:stage.png|Old - ch_0' }), false, 'neither a chapter in play nor an ordinary chat');
    assert.equal(opens.opened(), false);
    assert.equal(state.shown, 4);
});

test('a chat that opens under the app takes nobody off their screen', () => {
    const { opens, state } = harness({ appOpen: true });
    assert.equal(opens.opened(ORDINARY), false);
    assert.equal(opens.opened(CHAPTER), false);
    assert.equal(state.shown, 0);
});

test('SillyTavern\'s own screen, once asked for, stays whatever chat is opened, until the app is put up again', () => {
    const { opens, state } = harness();
    assert.equal(opens.held(), false);
    opens.hold();
    assert.equal(opens.held(), true);
    assert.equal(opens.opened(CHAPTER), false, 'the same chat, read again');
    assert.equal(opens.opened(ORDINARY), false, 'another chat, picked on SillyTavern\'s own screen');
    assert.equal(opens.opened({ key: '' }), false);
    assert.equal(state.shown, 0);

    opens.release();    // Dooms World Engine was opened by hand (index.js: the shell says so)
    assert.equal(opens.held(), false);
    assert.equal(opens.opened(ORDINARY), true, 'and put away again: chats come up as before');
    assert.equal(state.shown, 1);
});

test('the last chat used is kept with the settings: written once for a chat, and kept wherever the chat was shown', () => {
    const { opens, prefs, state } = harness();
    opens.opened(CHAPTER);
    assert.deepEqual(prefs.kept.value, { key: CHAPTER.key, ref: REF, card: '', group: '' }, 'a chapter is kept by its ids alone');
    opens.opened(CHAPTER);
    opens.opened(CHAPTER);
    assert.equal(prefs.kept.writes, 1, 'not written again each time SillyTavern reads the chat');

    opens.opened(ORDINARY);
    assert.deepEqual(prefs.kept.value, { key: ORDINARY.key, ref: null, card: 'mara.png', group: '' });
    opens.opened({ key: '' });
    opens.opened({ key: 'c:stage.png|Old - ch_0' });
    assert.deepEqual(prefs.kept.value.key, ORDINARY.key, 'no chat, or one Doom Scroll can\'t show, is not the last chat used');

    state.appOpen = true;
    opens.opened(GROUP);
    assert.deepEqual(prefs.kept.value, { key: GROUP.key, ref: null, card: '', group: '17' }, 'opened under the Workshop: still the last one used');
    state.appOpen = false;
    opens.hold();
    opens.opened(CHAPTER);
    assert.equal(prefs.kept.value.key, CHAPTER.key, 'and on SillyTavern\'s own screen');
    assert.equal(prefs.kept.writes, 4);
});

test('settings that can\'t be written or read never stop a chat coming up', () => {
    const state = { shown: 0 };
    const opens = makeOpensIn({ prefs: { get() { throw new Error('no'); }, set() { throw new Error('no'); } }, host: { isOpen: () => false, show: () => { state.shown++; } }, log: quiet });
    assert.equal(opens.opened(ORDINARY), true);
    assert.equal(state.shown, 1);
});

test('a host that fails to show a chat is logged, not thrown at SillyTavern', async () => {
    const errors = [];
    let n = 0;
    const opens = makeOpensIn({ prefs: prefsOf(undefined), host: { isOpen: () => false, show: () => { if (n++ === 0) throw new Error('no'); return Promise.reject(new Error('no')); } }, log: { error: (...a) => errors.push(a), warn() {} } });
    assert.equal(opens.opened(CHAPTER), true);
    assert.equal(opens.opened(ORDINARY), true);
    await tick();
    assert.equal(errors.length, 2);
});

// ─── The last chat, at the start ────────────────────────────────────────

/** A host whose `reopen` opens the chat in steps, as SillyTavern does, telling `opened` at each. */
function starting({ last, steps = [], chatKey = '', loadsItself = false, ok = true, appOpen = false } = {}) {
    const h = harness({
        last,
        appOpen,
        host: {
            chatKey: () => chatKey,
            loadsItself: () => loadsItself,
            async reopen(what) {
                h.state.reopened.push(what);
                for (const step of steps) { await tick(); h.state.during.push(h.opens.opened(step)); }
                return ok;
            },
        },
    });
    h.state.during = [];
    return h;
}

test('at the start the last chapter is opened, and comes up in Doom Scroll once, on the chat SillyTavern ends on', async () => {
    const stageLatest = { key: 'c:stage.png|Another - ch_2', chapter: { ...REF, chapterId: 'ch_2' }, card: 'stage.png' };
    const { opens, state, prefs } = starting({ last: { key: CHAPTER.key, ref: REF }, steps: [stageLatest, CHAPTER] });
    assert.equal(await opens.start(), 'chapter');
    assert.deepEqual(state.reopened, [{ kind: 'chapter', ref: REF }]);
    assert.deepEqual(state.during, [false, false], 'the card\'s latest chat, opened on the way, is not flashed up');
    assert.equal(state.shown, 1);
    assert.equal(prefs.kept.value.key, CHAPTER.key);
});

test('at the start an ordinary chat is opened by its card, and a group\'s by its group', async () => {
    const card = starting({ last: { key: ORDINARY.key, card: 'mara.png' }, steps: [ORDINARY] });
    assert.equal(await card.opens.start(), 'card');
    assert.deepEqual(card.state.reopened, [{ kind: 'card', card: 'mara.png' }]);
    assert.equal(card.state.shown, 1);

    const group = starting({ last: { key: GROUP.key, group: '17' }, steps: [GROUP] });
    assert.equal(await group.opens.start(), 'group');
    assert.deepEqual(group.state.reopened, [{ kind: 'group', group: '17' }]);
    assert.equal(group.state.shown, 1);
});

test('at the start nothing is opened when there is no last chat, when a chat is open already, or when SillyTavern is opening its own', async () => {
    const none = starting({ last: undefined });
    assert.equal(await none.opens.start(), 'none');
    const old = starting({ last: 'chapters' });
    assert.equal(await old.opens.start(), 'none');

    const open = starting({ last: { key: ORDINARY.key, card: 'mara.png' }, chatKey: 'c:x.png|Something' });
    assert.equal(await open.opens.start(), 'open');

    const own = starting({ last: { key: ORDINARY.key, card: 'mara.png' }, loadsItself: true });
    assert.equal(await own.opens.start(), 'sillytavern');
    assert.equal(own.opens.opened(ORDINARY), true, 'the chat SillyTavern then opens by itself comes up like any other');

    for (const h of [none, old, open]) { assert.deepEqual(h.state.reopened, []); assert.equal(h.state.shown, 0); }
    assert.deepEqual(own.state.reopened, []);
});

test('a last chat that is gone opens nothing and says nothing; one that fails is logged and the page carries on', async () => {
    const gone = starting({ last: { key: CHAPTER.key, ref: REF }, ok: false });
    assert.equal(await gone.opens.start(), 'gone');
    assert.equal(gone.state.shown, 0);
    assert.equal(gone.opens.opened(ORDINARY), true, 'and chats come up as usual afterwards');

    const warned = [];
    const prefs = prefsOf({ key: CHAPTER.key, ref: REF });
    const state = { shown: 0 };
    const opens = makeOpensIn({ prefs, host: { isOpen: () => false, show: () => { state.shown++; }, chatKey: () => '', loadsItself: () => { throw new Error('unreadable'); }, reopen: async () => { throw new Error('no'); } }, log: { error() {}, warn: (...a) => warned.push(a) } });
    assert.equal(await opens.start(), 'gone');
    assert.equal(warned.length, 2, 'what SillyTavern is opening could not be asked, and the chat could not be opened');
    assert.equal(opens.opened(CHAPTER), true);
});

test('the app opened by hand while the last chat loads is left as it is', async () => {
    const h = starting({ last: { key: CHAPTER.key, ref: REF }, steps: [CHAPTER] });
    const going = h.opens.start();
    h.state.appOpen = true;    // the D button was pressed meanwhile
    assert.equal(await going, 'chapter');
    assert.equal(h.state.shown, 0);
});

// ─── What is asked of SillyTavern for it ────────────────────────────────

function fakeSt({ power = { auto_load_chat: false }, script = {}, groups = [], groupFns = null } = {}) {
    const calls = [];
    const ctx = {
        characters: [{ name: 'Seraphina', avatar: 'Seraphina.png' }, { name: 'Narrator', avatar: 'dooms-world-engine-stage.png' }, { name: 'Mara', avatar: 'mara.png' }],
        characterId: undefined,
        groupId: null,
        groups,
        chat: [],
        powerUserSettings: power,
        eventTypes: { APP_READY: 'app_ready' },
        eventSource: { on: (type, fn) => calls.push(`on ${type}`) && fn },
        getRequestHeaders: () => ({}),
        getCurrentChatId: () => ctx.chatId,
        async selectCharacterById(i) { calls.push(`select ${i}`); ctx.characterId = String(i); ctx.groupId = null; ctx.chatId = `chat of ${i}`; },
        async openCharacterChat(file) { calls.push(`open ${file}`); ctx.chatId = file; },
        saveSettingsDebounced() { calls.push('save settings'); },
    };
    const st = makeSillyTavern(() => ctx, {
        loadScript: async () => script,
        loadGroups: async () => { if (!groupFns) throw new Error('not there'); return groupFns(ctx, calls); },
        log: quiet,
    });
    return { st, ctx, calls };
}

test('a chapter\'s chat opened from the app is named to SillyTavern as its last chat, for where its own Auto-load Last Chat is on', async () => {
    const { st, calls } = fakeSt({ script: { setActiveCharacter: (key) => calls.push(`active ${key}`) } });
    await st.openChat('The deal - ch_1');
    assert.deepEqual(calls, ['select 1', 'open The deal - ch_1', 'active dooms-world-engine-stage.png', 'save settings']);

    // a SillyTavern without that function, or one where it fails, still opens the chat
    for (const script of [{}, { setActiveCharacter() { throw new Error('no'); } }]) {
        const older = fakeSt({ script });
        await older.st.openChat('The deal - ch_1');
        assert.deepEqual(older.calls.filter(c => c.startsWith('open')), ['open The deal - ch_1']);
    }
});

test('the open chat names its card or its group, by which it is opened again', async () => {
    const { st, ctx } = fakeSt({ groups: [{ id: '17', name: 'The crew' }] });
    assert.deepEqual({ key: st.chatNow().key, card: st.chatNow().card, groupId: st.chatNow().groupId }, { key: '', card: '', groupId: '' }, 'no chat open');
    await ctx.selectCharacterById(2);
    const one = st.chatNow();
    assert.deepEqual({ key: one.key, card: one.card, groupId: one.groupId, group: one.group, who: one.who }, { key: 'c:mara.png|chat of 2', card: 'mara.png', groupId: '', group: false, who: 'Mara' });
    ctx.groupId = '17';
    ctx.chatId = 'Group night';
    const crew = st.chatNow();
    assert.deepEqual({ key: crew.key, card: crew.card, groupId: crew.groupId, group: crew.group, who: crew.who }, { key: 'g:17|Group night', card: '', groupId: '17', group: true, who: 'The crew' });
});

test('opening a card\'s last chat: the card is selected, as a tap on it does; a card that is gone opens nothing', async () => {
    const { st, calls, ctx } = fakeSt();
    assert.equal(await st.openCard('mara.png'), true);
    assert.deepEqual(calls, ['select 2']);
    assert.equal(st.chatNow().key, 'c:mara.png|chat of 2');
    assert.equal(await st.openCard('gone.png'), false);
    assert.deepEqual(calls, ['select 2'], 'nothing was asked of SillyTavern for it');

    ctx.selectCharacterById = async () => {};    // SillyTavern would not switch (a chat still saving)
    assert.equal(await st.openCard('Seraphina.png'), false);
});

test('opening a group\'s last chat goes through SillyTavern\'s own group function; without it, or without the group, nothing opens', async () => {
    const groupFns = (ctx, calls) => ({ async openGroupById(id) { calls.push(`group ${id}`); ctx.groupId = id; ctx.characterId = undefined; return true; } });
    const { st, calls } = fakeSt({ groups: [{ id: '17', name: 'The crew' }], groupFns });
    assert.equal(await st.openGroup('17'), true);
    assert.deepEqual(calls, ['group 17']);
    assert.equal(await st.openGroup('99'), false, 'a group that is gone');
    assert.deepEqual(calls, ['group 17']);

    assert.equal(await fakeSt({ groups: [{ id: '17' }] }).st.openGroup('17'), false, 'SillyTavern\'s group file could not be reached');
    assert.equal(await fakeSt({ groups: [{ id: '17' }], groupFns: () => ({}) }).st.openGroup('17'), false, 'a SillyTavern without the function');
    const stays = fakeSt({ groups: [{ id: '17' }], groupFns: () => ({ async openGroupById() { return false; } }) });
    assert.equal(await stays.st.openGroup('17'), false, 'SillyTavern did not open it');
});

test('whether SillyTavern opens its own last chat: its switch is on, and the card or group it names is still there', async () => {
    assert.equal(await fakeSt({ script: { active_character: 'mara.png' } }).st.autoLoads(), false, 'switched off, as SillyTavern starts out');
    assert.equal(await fakeSt({ power: { auto_load_chat: true }, script: { active_character: 'mara.png' } }).st.autoLoads(), true);
    assert.equal(await fakeSt({ power: { auto_load_chat: true }, script: { active_character: 'gone.png' } }).st.autoLoads(), false, 'the card was deleted: SillyTavern opens nothing');
    assert.equal(await fakeSt({ power: { auto_load_chat: true }, script: { active_character: null, active_group: '17' }, groups: [{ id: '17' }] }).st.autoLoads(), true);
    assert.equal(await fakeSt({ power: { auto_load_chat: true }, script: { active_group: '17' } }).st.autoLoads(), false);
    assert.equal(await fakeSt({ power: { auto_load_chat: true }, script: {} }).st.autoLoads(), false, 'nothing was ever in use');
    assert.equal(await fakeSt({ power: undefined, script: { active_character: 'mara.png' } }).st.autoLoads(), false);
});

test('being told SillyTavern has finished starting', () => {
    const { st, calls, ctx } = fakeSt();
    st.onReady(() => {});
    assert.deepEqual(calls, ['on app_ready']);
    ctx.eventTypes = {};
    st.onReady(() => { throw new Error('never called'); });
    assert.deepEqual(calls, ['on app_ready'], 'a SillyTavern that does not say so is not listened to');
});

// ─── An ordinary chat ───────────────────────────────────────────────────

test('an ordinary chat: any open chat that isn\'t a chapter, an empty one included', () => {
    const chat = { key: 'c:mara.png|Tavern night', name: 'Tavern night', who: 'Mara', messages: [], group: false };
    assert.deepEqual(castable(chat, null), { key: 'c:mara.png|Tavern night', name: 'Tavern night', who: 'Mara', group: false });
    assert.equal(castable(chat, { worldId: 'w_1', chapterId: 'ch_1' }), null, 'a chapter\'s chat is shown as the chapter');
    assert.equal(castable({ ...chat, key: '' }, null), null, 'no chat open');
    assert.equal(castable(null, null), null);
    assert.equal(castable({ key: 'g:7|Group night', group: true }, null).group, true);
    assert.equal(CHAT_LEVEL, 'chat');
    assert.equal(LEADS_TO.cast.level, CHAT_LEVEL, 'the D button\'s line leads to it');
});

test('what the chapter view is handed for an ordinary chat: its names, the whole library, nobody playing', () => {
    const library = { characters: [{ id: 'char_1', name: 'Mara' }] };
    const open = castable({ key: 'c:mara.png|Tavern night', name: 'Tavern night', who: 'Mara' }, null);
    const record = chatRecord(open, library);
    assert.deepEqual(record.plain, { key: 'c:mara.png|Tavern night', name: 'Tavern night', who: 'Mara', group: false });
    assert.equal(record.library, library);
    assert.deepEqual(record.players, []);
    assert.equal(record.chapter.id, 'chat:c:mara.png|Tavern night');
    assert.notEqual(chatRecord({ ...open, key: 'c:mara.png|Other' }, library).chapter.id, record.chapter.id, 'each chat keeps its own unsent text');
    assert.deepEqual(chatRecord(open, null).library, { characters: [] }, 'shown even when the characters can\'t be read');

    assert.equal(tellerOf({ name: '  Seraphina \n' }), 'Seraphina');
    assert.equal(tellerOf({}), '');
    assert.equal(tellerOf(null), '');
});

test('an ordinary chat\'s frame: its own names, a way to the worlds, and no talk of chapters', () => {
    const record = chatRecord(castable({ key: 'k', name: 'Tavern <night>', who: 'Mara & Co' }, null), { characters: [] });
    const html = chapterFrame(record, { draft: 'half a line' });
    assert.match(html, /^<div class="dwe-chapter dwe-look-rows dwe-ch-ordinary">/);
    assert.match(html, /<h1 class="dwe-ch-title">Mara &amp; Co<\/h1>/);
    assert.match(html, /<span class="dwe-ch-kind">SillyTavern chat<\/span><span class="dwe-ch-file">Tavern &lt;night&gt;<\/span>/);
    assert.match(html, /class="dwe-ch-back" data-action="go" data-route="\{&quot;level&quot;:&quot;worlds&quot;\}" aria-label="To your worlds"/);
    assert.ok(!html.includes('data-action="close"'), 'Doom Scroll is where the chat is: it has no ✕');
    assert.match(html, /aria-label="Chat options"/);
    assert.match(html, /aria-label="The chat so far, as Doom Scroll"/);
    assert.match(html, /placeholder="Write your message">half a line<\/textarea>/);
    assert.match(html, /send an empty one to ask for a reply/);
    assert.ok(!html.includes('dwe-crumb'), 'no world, campaign or story to name');
    assert.ok(!html.includes('narrator'), 'nobody is called the narrator here');

    // its options: the look, what showing it here does, and the way to make it a chapter; not how replies are marked
    assert.match(html, /data-action="chapter-look"/);
    assert.ok(!html.includes('chapter-marking'), 'nothing is asked of the model in an ordinary chat');
    assert.match(html, /adds nothing to what is sent to the model/);
    assert.match(html, /data-action="go" data-route="\{&quot;level&quot;:&quot;adopt-chat&quot;\}">Make this chat a chapter</);

    assert.match(chapterFrame(chatRecord({ key: 'k', name: '', who: '', group: false }, null)), /<h1 class="dwe-ch-title">SillyTavern chat<\/h1>/);
    assert.equal(optionsHtml('names', 'rows', false, false).includes('This chat'), false, 'a chapter\'s options are as they were');
});

test('in an ordinary chat, unmarked text goes under the name on the message; marked lines are still their speakers\'', () => {
    const library = { characters: [{ id: 'char_mara', name: 'Mara', color: '#e0707c' }] };
    const cast = makeCast(library, [], library.characters);
    const m = { name: 'Seraphina', is_user: false, mes: 'She smiles.\n\n<say name="Mara">"Sit."</say>\n\n<font color=#e0707c>"Now."</font>\n\n---' };

    const [told, said, coloured, rule] = partsOf(m, cast, { teller: 'Seraphina' });
    assert.match(told.html, /<span class="dwe-row-name">Seraphina<\/span>/);
    assert.ok(!told.html.includes('Narrator'));
    assert.match(said.html, /dwe-say[\s\S]*<span class="dwe-row-name">Mara<\/span>/);
    assert.match(coloured.html, /dwe-say[\s\S]*<span class="dwe-row-name">Mara<\/span>/, 'a line coloured the DES way finds the character whose colour it is');
    assert.match(rule.html, /dwe-nar-bare/);
    assert.ok(!rule.html.includes('Seraphina'), 'a scene break needs no name');

    // the name is part of what the block is, so a change of name redraws it
    assert.notEqual(told.key, partsOf(m, cast, { teller: 'Someone else' })[0].key);
    assert.equal(rule.key, partsOf(m, cast)[3].key);

    // a chapter is unchanged: its unmarked text is the narrator's
    const [narrated] = partsOf(m, cast);
    assert.match(narrated.html, /<span class="dwe-row-name">Narrator<\/span>/);
    assert.match(messageHtml(m, 0, cast, { teller: 'Seraphina' }), /<span class="dwe-row-name">Seraphina<\/span>/);
    assert.match(messageHtml(m, 0, cast), /<span class="dwe-row-name">Narrator<\/span>/);
});

// ─── The D button and Settings ──────────────────────────────────────────

const labels = (state) => menuFor(state).map(item => `${item.do}: ${item.label}`);

test('the D button offers the open chat in Doom Scroll from SillyTavern\'s own screen, and the way back to it from a screen of ours', () => {
    assert.deepEqual(labels({ open: false, cast: true, chat: true }), ['open: Open Dooms World Engine', 'cast: Show this chat in Doom Scroll', 'adopt: Make this chat a chapter', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications']);
    assert.deepEqual(labels({ open: false, cast: true }), ['open: Open Dooms World Engine', 'cast: Show this chat in Doom Scroll', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications'], 'a chapter, or an empty chat: shown, though not made a chapter');
    assert.deepEqual(labels({ open: true, level: 'worlds', cast: true }), ['cast: Back to the chat', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen']);
    assert.deepEqual(labels({ open: true, level: 'chat', cast: true, chat: true }), ['worlds: Worlds', 'adopt: Make this chat a chapter', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen'], 'not offered where it is already up');
    assert.deepEqual(labels({ open: true, level: 'chapter', cast: true }), ['worlds: Worlds', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications', 'own: Show SillyTavern\'s own screen'], 'nor on a chapter in Doom Scroll');
    assert.deepEqual(labels({ open: false, level: 'story', cast: true, chat: true }).slice(0, 3), ['open: Open Dooms World Engine', 'worlds: Worlds', 'cast: Show this chat in Doom Scroll'], 'after the ways into the app, before what can be done with the chat');
    assert.deepEqual(labels({ open: false }), ['open: Open Dooms World Engine', 'workshop: Workshop', 'settings: Settings', 'notices: Notifications'], 'nor with no chat open');

    // from the chat to Settings and back
    for (const from of [{ level: 'chat' }, { level: 'chapter', chapterId: 'ch_1' }]) {
        assert.equal(backAfter(from, null), from);
        assert.deepEqual(labels({ open: true, level: 'settings', cameFrom: from, cast: true }), ['worlds: Worlds', `back: Back to the ${from.level}`, 'workshop: Workshop', 'notices: Notifications', 'own: Show SillyTavern\'s own screen'], 'one way back, not two lines that do the same');
    }
});

test('SillyTavern\'s own screen is the last line of the D button\'s menu on every screen of ours, and never offered from itself', () => {
    for (const level of ['worlds', 'world', 'campaign', 'story', 'chapter', 'chat', 'characters', 'character', 'lorebooks', 'settings', 'adopt-chat', 'world-export']) {
        const menu = labels({ open: true, level, cast: true, chat: true });
        assert.equal(menu[menu.length - 1], 'own: Show SillyTavern\'s own screen', level);
        assert.equal(menu.filter(line => line.startsWith('own:')).length, 1, level);
        assert.ok(!menu.some(line => line.includes('Back to SillyTavern')), level);
    }
    assert.ok(!labels({ open: false, level: 'chapter', cast: true }).some(line => line.startsWith('own:')));
});

test('Settings: no choice of how chats open any more; it says where they open, and has the way to SillyTavern\'s own screen', () => {
    const parts = { tabs: (here) => `<nav data-here="${here}"></nav>`, header: (title) => `<header>${title}</header>` };
    let asked = 0;
    const settings = makeSettings({ ownScreen: () => { asked++; } });

    const html = renderSettings(settings.view(), parts, IN_CAST_CHAT);
    assert.match(html, /<h2 class="dwe-h2">SillyTavern's own chat screen<\/h2>/);
    assert.match(html, /Every chat opens in Doom Scroll/);
    assert.match(html, /the last chat you used opens by itself/);
    assert.match(html, /data-action="own-screen">Show SillyTavern's own screen<\/button>/);
    assert.ok(!html.includes('How chats open'));
    assert.ok(!html.includes('opens-in-'));
    assert.ok(!html.includes('type="radio" name="opensIn"'));

    let drawn = 0;
    assert.equal(settings.click('own-screen', () => { drawn++; }), true);
    assert.equal(asked, 1);
    assert.equal(drawn, 0, 'the app is put away: nothing to draw');
    assert.equal(settings.click('opens-in-all', () => { drawn++; }), false, 'the old choice is no longer taken');

    const without = makeSettings({});
    assert.ok(!renderSettings(without.view(), parts, IN_CAST_CHAT).includes('own-screen'), 'not shown outside SillyTavern');
    assert.equal(without.click('own-screen', () => {}), false);
});
