/**
 * How chats open (src/opensIn.js), an ordinary chat for Cast Chat
 * (src/plainChat.js), and what the screens say about both. What they do
 * on a page is in test/opensIn.browser.test.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { OPENS_IN, DEFAULT_OPENS_IN, normalizeOpensIn, showIn, makeOpensIn } from '../src/opensIn.js';
import { CHAT_LEVEL, castable, chatRecord, tellerOf } from '../src/plainChat.js';
import { chapterFrame, partsOf, messageHtml, optionsHtml } from '../src/chapterScreens.js';
import { makeCast } from '../src/cast.js';
import { menuFor, backAfter, LEADS_TO } from '../src/dButton.js';
import { renderSettings } from '../src/settingsScreens.js';
import { makeSettings } from '../src/settings.js';
import { makeSillyTavern } from '../src/sillytavern.js';

const prefsOf = (value) => { const kept = { value }; return { get: () => kept.value, set: (v) => { kept.value = v; }, kept }; };

test('how chats open: three choices, and a chapter in Cast Chat when nothing was chosen', () => {
    assert.deepEqual(OPENS_IN.map(c => c.id), ['off', 'chapters', 'all']);
    assert.equal(DEFAULT_OPENS_IN, 'chapters');
    for (const odd of [undefined, null, '', 'ALL', 'everything', 3, {}]) assert.equal(normalizeOpensIn(odd), 'chapters');
    for (const id of ['off', 'chapters', 'all']) assert.equal(normalizeOpensIn(id), id);
    for (const c of OPENS_IN) assert.ok(c.name && c.about, `${c.id} says what it does`);
});

test('where a chat is shown: only a chat just opened, only while the app is down, and only what the choice covers', () => {
    const chapter = { fresh: true, appOpen: false, chapter: true, ordinary: false };
    const ordinary = { fresh: true, appOpen: false, chapter: false, ordinary: true };
    assert.equal(showIn({ ...chapter, choice: 'off' }), '');
    assert.equal(showIn({ ...chapter, choice: 'chapters' }), 'chapter');
    assert.equal(showIn({ ...chapter, choice: 'all' }), 'chapter');
    assert.equal(showIn({ ...chapter, choice: undefined }), 'chapter', 'nothing chosen yet');
    assert.equal(showIn({ ...ordinary, choice: 'off' }), '');
    assert.equal(showIn({ ...ordinary, choice: 'chapters' }), '');
    assert.equal(showIn({ ...ordinary, choice: 'all' }), 'chat');

    // a finished chapter's chat, or one whose world is gone, is neither: it stays on SillyTavern's screen
    assert.equal(showIn({ choice: 'all', fresh: true, appOpen: false, chapter: false, ordinary: false }), '');

    // the same chat read again is left where the person put it
    assert.equal(showIn({ ...chapter, choice: 'all', fresh: false }), '');
    assert.equal(showIn({ ...ordinary, choice: 'all', fresh: false }), '');

    // with the app up, nobody is taken off the screen they are on
    assert.equal(showIn({ ...chapter, choice: 'all', appOpen: true }), '');
    assert.equal(showIn({ ...ordinary, choice: 'all', appOpen: true }), '');
});

function harness(choice, { appOpen = false } = {}) {
    const prefs = prefsOf(choice);
    const shown = [];
    const state = { appOpen };
    const opens = makeOpensIn({
        prefs,
        host: { isOpen: () => state.appOpen, show: (what) => { shown.push(what); } },
        log: { error() {} },
    });
    return { opens, prefs, shown, state };
}

test('a chat opens in Cast Chat once: closing the view leaves SillyTavern\'s screen up until another chat is opened', () => {
    const { opens, shown } = harness('all');
    const ref = { worldId: 'w_1', chapterId: 'ch_1' };

    assert.equal(opens.opened({ key: '' }), '', 'no chat open at the start');
    assert.equal(opens.opened({ key: 'c:mara.png|Tavern night', ordinary: true }), 'chat');
    assert.equal(opens.opened({ key: 'c:mara.png|Tavern night', ordinary: true }), '', 'SillyTavern read the same chat again: nothing comes up over it');
    assert.equal(opens.opened({ key: 'c:stage.png|The deal - ch_1', chapter: ref }), 'chapter');
    assert.equal(opens.opened({ key: 'c:stage.png|The deal - ch_1', chapter: ref }), '');
    assert.equal(opens.opened({ key: '' }), '', 'the chat was closed');
    assert.equal(opens.opened({ key: 'c:stage.png|The deal - ch_1', chapter: ref }), 'chapter', 'opened again after being closed');
    assert.deepEqual(shown, ['chat', 'chapter', 'chapter']);
});

test('a chat that opens under the app is remembered, so leaving the app doesn\'t bring it up again', () => {
    const { opens, shown, state } = harness('all', { appOpen: true });
    assert.equal(opens.opened({ key: 'c:mara.png|Tavern night', ordinary: true }), '', 'the app is up: they stay where they are');
    state.appOpen = false;
    assert.equal(opens.opened({ key: 'c:mara.png|Tavern night', ordinary: true }), '', 'the same chat, read again after they went back to SillyTavern');
    assert.equal(opens.opened({ key: 'c:mara.png|Another night', ordinary: true }), 'chat');
    assert.deepEqual(shown, ['chat']);
});

test('the choice is kept with the settings and used from the next chat opened', () => {
    const { opens, prefs, shown } = harness(undefined);
    assert.equal(opens.view().chosen, 'chapters');
    assert.deepEqual(opens.view().choices.map(c => c.id), ['off', 'chapters', 'all']);
    assert.equal(opens.opened({ key: 'a', ordinary: true }), '', 'chapters only: an ordinary chat stays on SillyTavern\'s screen');

    assert.equal(opens.choose('everything'), false);
    assert.equal(prefs.kept.value, undefined, 'a choice that isn\'t on the list changes nothing');
    assert.equal(opens.choose('all'), true);
    assert.equal(prefs.kept.value, 'all');
    assert.equal(opens.opened({ key: 'a', ordinary: true }), '', 'choosing doesn\'t act on the chat already open');
    assert.equal(opens.opened({ key: 'b', ordinary: true }), 'chat');

    assert.equal(opens.choose('off'), true);
    assert.equal(opens.opened({ key: 'c', chapter: { chapterId: 'ch_1' } }), '');
    assert.deepEqual(shown, ['chat']);
});

test('a host that fails to show a chat is logged, not thrown at SillyTavern', async () => {
    const errors = [];
    const opens = makeOpensIn({ prefs: prefsOf('all'), host: { isOpen: () => false, show: (what) => { if (what === 'chat') throw new Error('no'); return Promise.reject(new Error('no')); } }, log: { error: (...a) => errors.push(a) } });
    assert.equal(opens.opened({ key: 'a', chapter: { chapterId: 'ch_1' } }), 'chapter');
    assert.equal(opens.opened({ key: 'b', ordinary: true }), 'chat');
    await new Promise(r => setTimeout(r, 0));
    assert.equal(errors.length, 2);
});

test('a chapter\'s chat opened from the app is named to SillyTavern as its last chat, so loading the page again brings it back', async () => {
    const calls = [];
    const ctx = {
        characters: [{ name: 'Seraphina', avatar: 'Seraphina.png' }, { name: 'Narrator', avatar: 'dooms-world-engine-stage.png' }],
        characterId: '0',
        groupId: null,
        getRequestHeaders: () => ({}),
        async selectCharacterById(i) { calls.push(`select ${i}`); ctx.characterId = String(i); },
        async openCharacterChat(file) { calls.push(`open ${file}`); },
        saveSettingsDebounced() { calls.push('save settings'); },
    };
    const st = makeSillyTavern(() => ctx, { loadScript: async () => ({ setActiveCharacter: (key) => calls.push(`active ${key}`) }), log: { warn() {} } });
    await st.openChat('The deal - ch_1');
    assert.deepEqual(calls, ['select 1', 'open The deal - ch_1', 'active dooms-world-engine-stage.png', 'save settings']);

    // a SillyTavern without that function, or one where it fails, still opens the chat
    for (const script of [{}, { setActiveCharacter() { throw new Error('no'); } }]) {
        const opened = [];
        const older = makeSillyTavern(() => ({ ...ctx, async openCharacterChat(file) { opened.push(file); } }), { loadScript: async () => script, log: { warn() {} } });
        await older.openChat('The deal - ch_1');
        assert.deepEqual(opened, ['The deal - ch_1']);
    }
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

test('an ordinary chat\'s frame: its own names, a way to the worlds and to SillyTavern, and no talk of chapters', () => {
    const record = chatRecord(castable({ key: 'k', name: 'Tavern <night>', who: 'Mara & Co' }, null), { characters: [] });
    const html = chapterFrame(record, { draft: 'half a line' });
    assert.match(html, /^<div class="dwe-chapter dwe-look-rows dwe-ch-ordinary">/);
    assert.match(html, /<h1 class="dwe-ch-title">Mara &amp; Co<\/h1>/);
    assert.match(html, /<span class="dwe-ch-kind">SillyTavern chat<\/span><span class="dwe-ch-file">Tavern &lt;night&gt;<\/span>/);
    assert.match(html, /class="dwe-ch-back" data-action="go" data-route="\{&quot;level&quot;:&quot;worlds&quot;\}" aria-label="To your worlds"/);
    assert.match(html, /data-action="close" title="Show this chat on SillyTavern's own screen"/);
    assert.match(html, /aria-label="Chat options"/);
    assert.match(html, /aria-label="The chat so far, as Cast Chat"/);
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

test('the D button offers an ordinary open chat in Cast Chat, and the way back to it', () => {
    assert.deepEqual(labels({ open: false, cast: true, chat: true }), ['open: Open Dooms World Engine', 'cast: Show this chat in Cast Chat', 'adopt: Make this chat a chapter', 'workshop: Workshop', 'settings: Settings']);
    assert.deepEqual(labels({ open: false, cast: true }), ['open: Open Dooms World Engine', 'cast: Show this chat in Cast Chat', 'workshop: Workshop', 'settings: Settings'], 'an empty chat can be shown, though not made a chapter');
    assert.deepEqual(labels({ open: true, level: 'worlds', cast: true }), ['cast: Show this chat in Cast Chat', 'workshop: Workshop', 'settings: Settings', 'close: Back to SillyTavern']);
    assert.deepEqual(labels({ open: true, level: 'chat', cast: true, chat: true }), ['worlds: Worlds', 'adopt: Make this chat a chapter', 'workshop: Workshop', 'settings: Settings', 'close: Back to SillyTavern'], 'not offered where it is already up');
    assert.deepEqual(labels({ open: false, level: 'story', cast: true, chat: true }).slice(0, 3), ['open: Open Dooms World Engine', 'worlds: Worlds', 'cast: Show this chat in Cast Chat'], 'after the ways into the app, before what can be done with the chat');
    assert.deepEqual(labels({ open: false }), ['open: Open Dooms World Engine', 'workshop: Workshop', 'settings: Settings'], 'nor with no ordinary chat open');

    // from the chat to Settings and back
    const chat = { level: 'chat' };
    assert.equal(backAfter(chat, null), chat);
    assert.deepEqual(labels({ open: true, level: 'settings', cameFrom: chat, cast: true }), ['worlds: Worlds', 'back: Back to the chat', 'workshop: Workshop', 'close: Back to SillyTavern'], 'one way back, not two lines that do the same');
});

test('Settings: how chats open, with the choice in use marked, and a click taking another', () => {
    const parts = { tabs: (here) => `<nav data-here="${here}"></nav>`, header: (title) => `<header>${title}</header>` };
    const prefs = prefsOf(undefined);
    const opens = makeOpensIn({ prefs, host: { isOpen: () => true, show() {} } });
    const settings = makeSettings({ opensIn: opens });

    const html = renderSettings(settings.view(), parts);
    assert.match(html, /<h2 class="dwe-h2">How chats open<\/h2>/);
    assert.match(html, /value="off" data-action="opens-in-off">/);
    assert.match(html, /value="chapters" data-action="opens-in-chapters" checked>/);
    assert.match(html, /value="all" data-action="opens-in-all">/);
    assert.match(html, /<strong>Every chat in Cast Chat<\/strong>/);
    assert.match(html, /stays there until another chat is opened/);
    assert.equal(html.match(/ checked>/g).length, 1);

    let drawn = 0;
    assert.equal(settings.click('opens-in-all', () => { drawn++; }), true);
    assert.equal(prefs.kept.value, 'all');
    assert.equal(drawn, 1);
    assert.match(renderSettings(settings.view(), parts), /value="all" data-action="opens-in-all" checked>/);
    assert.equal(settings.click('opens-in-nonsense', () => { drawn++; }), false);
    assert.equal(drawn, 1);

    assert.ok(!renderSettings(makeSettings({}).view(), parts).includes('How chats open'), 'not shown where there is nothing to choose');
});
