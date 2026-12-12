/**
 * Dooms World Engine: entry point.
 * Adds "Dooms World Engine" to SillyTavern's Extensions menu and the D
 * button to the edge of the screen, and opens the full-screen app from them.
 */

import { makeStore, makeLibraryStore, makeSillyTavernDisk, SETTINGS_KEY } from './src/store.js';
import { makeLorebookStore } from './src/lorebookStore.js';
import { makeLoreFeed } from './src/lorePlay.js';
import { fileToPortrait } from './src/images.js';
import { makeShell } from './src/shell.js';
import { makeApp } from './src/app.js';
import { makeSillyTavern } from './src/sillytavern.js';
import { makePlay } from './src/play.js';
import { makeChapterView } from './src/chapterView.js';
import { findDes, readDes } from './src/desImport.js';
import { makeReplies, pageOf } from './src/replies.js';
import { makeSettings } from './src/settings.js';
import { makeSetupHelp } from './src/setupHelp.js';
import { makeAccent } from './src/accent.js';
import { makeDButton } from './src/dButton.js';
import { adoptable } from './src/adoptChat.js';
import { makeOpensIn } from './src/opensIn.js';
import { locateChapter } from './src/model.js';
import { castable } from './src/plainChat.js';
import { makePersonalitySending } from './src/personality.js';
import { makeItemStore } from './src/itemStore.js';
import { makeItems } from './src/itemsPlay.js';
import { makeItemsPanel } from './src/itemsPanel.js';
import { makeQuestActions } from './src/questActions.js';

const ctx = () => SillyTavern.getContext();

function settingsHome() {
    return {
        get() { return ctx().extensionSettings[SETTINGS_KEY] || {}; },
        set(index) {
            const c = ctx();
            c.extensionSettings[SETTINGS_KEY] = { ...(c.extensionSettings[SETTINGS_KEY] || {}), ...index };
            c.saveSettingsDebounced();
        },
    };
}

/** The user's own name, kept in the settings while a chapter has replaced it, so a reload can't lose it. */
function nameBeforeHome() {
    return {
        get() { return (ctx().extensionSettings[SETTINGS_KEY] || {}).nameBefore || ''; },
        set(name) {
            const c = ctx();
            c.extensionSettings[SETTINGS_KEY] = { ...(c.extensionSettings[SETTINGS_KEY] || {}), nameBefore: name };
            c.saveSettingsDebounced();
        },
    };
}

/** How replies mark who is speaking ('names' or 'colours'; src/speech.js), one choice for the whole app. */
function markingHome() {
    return {
        get() { return (ctx().extensionSettings[SETTINGS_KEY] || {}).marking || 'names'; },
        set(marking) {
            const c = ctx();
            c.extensionSettings[SETTINGS_KEY] = { ...(c.extensionSettings[SETTINGS_KEY] || {}), marking };
            c.saveSettingsDebounced();
        },
    };
}

/** How Cast Chat looks ('rows' or 'cards'; src/chapterScreens.js), one choice for the whole app. */
function lookHome() {
    return {
        get() { return (ctx().extensionSettings[SETTINGS_KEY] || {}).look || 'rows'; },
        set(look) {
            const c = ctx();
            c.extensionSettings[SETTINGS_KEY] = { ...(c.extensionSettings[SETTINGS_KEY] || {}), look };
            c.saveSettingsDebounced();
        },
    };
}

/** One named part of Dooms World Engine's settings, kept whole under its key. */
function settingsPart(key) {
    return {
        get() { return (ctx().extensionSettings[SETTINGS_KEY] || {})[key]; },
        set(value) {
            const c = ctx();
            c.extensionSettings[SETTINGS_KEY] = { ...(c.extensionSettings[SETTINGS_KEY] || {}), [key]: value };
            c.saveSettingsDebounced();
        },
    };
}

/** Where the D button sits, kept in this browser only: a phone and a desk want different spots. */
function dPlaceHome() {
    const KEY = 'dwe-d-place';
    return {
        get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } },
        set(place) { localStorage.setItem(KEY, JSON.stringify(place)); },
    };
}

/** Hands a made file (a world's export) to the browser to save, and answers the address it is kept under until let go. */
function fileSaver() {
    return {
        save(blob, name) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = name;
            link.hidden = true;
            document.body.appendChild(link);
            link.click();
            link.remove();
            return url;
        },
        release(url) { URL.revokeObjectURL(url); },
    };
}

/** A short passing notice, through SillyTavern's own toasts. */
function say(text) {
    if (globalThis.toastr) globalThis.toastr.info(text, 'Dooms World Engine', { preventDuplicates: true });
}

/** A small "Chapter" button over SillyTavern's chat while a chapter is open there: back to the chapter view. */
function makeBackButton(onClick) {
    let btn = null;
    let ref = null;
    return {
        show(next) {
            ref = next;
            if (!btn) {
                btn = document.createElement('button');
                btn.type = 'button';
                btn.id = 'dwe-back';
                btn.innerHTML = '<span class="fa-solid fa-earth-americas" aria-hidden="true"></span> Chapter';
                btn.title = 'Back to this chapter in Dooms World Engine';
                btn.addEventListener('click', () => onClick(ref));
                document.body.appendChild(btn);
            }
            btn.hidden = false;
        },
        hide() { ref = null; if (btn) btn.hidden = true; },
    };
}

/** Reading Doom's Enhancement Suite's characters out of this SillyTavern, for the one-time import. Never writes to it. */
function makeDesSource(st) {
    return {
        read() {
            const c = ctx();
            const des = findDes(c.extensionSettings, SETTINGS_KEY);
            return des ? readDes(des.settings, c.chatMetadata) : null;
        },
        async loadPicture(address) {
            const res = await fetch(address);
            if (!res.ok) throw new Error(`${address.slice(0, 80)} answered ${res.status}`);
            return fileToPortrait(await res.blob());
        },
        listSprites: (name) => st.sprites(name),
        /** Keeps the screen on while pictures copy, where the browser can. */
        async keepAwake() {
            if (!navigator.wakeLock) return null;
            const lock = await navigator.wakeLock.request('screen');
            return () => lock.release();
        },
    };
}

function addMenuEntry(open) {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById('dwe-menu-open')) return;
    const item = document.createElement('div');
    item.id = 'dwe-menu-open';
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;
    item.innerHTML = '<div class="fa-solid fa-earth-americas extensionsMenuExtensionButton"></div><span>Dooms World Engine</span>';
    item.addEventListener('click', open);
    item.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    menu.appendChild(item);
}

jQuery(() => {
    const disk = makeSillyTavernDisk(() => ctx().getRequestHeaders());
    const store = makeStore(disk, settingsHome());
    const characters = makeLibraryStore(disk);
    const lorebooks = makeLorebookStore(disk);
    const shell = makeShell(document);
    const st = makeSillyTavern(ctx);
    let app = null;
    const backButton = makeBackButton((ref) => {
        app.open();
        if (ref) app.go({ level: 'chapter', ...ref });
    });
    const personality = makePersonalitySending({ prefs: settingsPart('personality') });
    const play = makePlay({ store, characters, st, nameBefore: nameBeforeHome(), backButton, marking: markingHome(), personality });
    const items = makeItems({ store: makeItemStore(disk), play, st, prefs: settingsPart('items'), say });    // what the player characters carry (src/itemsPlay.js)
    items.start();
    // Quests show on a story's screen and in a panel of the chapter view; the app's screens are reached through `app` once it is made.
    const quests = makeQuestActions({ world: () => app.state().world, setWorld: (next) => app.setWorld(next), route: () => app.state().route, draw: () => app.redraw() }, { store, play, chat: st.chat });
    const chapter = makeChapterView({ st, play, look: lookHome(), tools: [quests.tool, makeItemsPanel({ items })] });
    let replies = null;
    let setup = null;
    try {
        const page = pageOf(window);
        replies = makeReplies({ st, page, prefs: settingsPart('replies'), say });
        setup = makeSetupHelp({ fetchFn: page.fetch, headers: () => st.headers(), moduleUrl: import.meta.url, copy: page.copy });
    } catch (err) {
        // Without it replies are sent the way SillyTavern always sends them; the rest must still start.
        console.error('[Dooms World Engine] replies that keep going could not be set up', err);
    }
    const openChat = { now: () => st.chatNow(), ref: () => st.currentRef(), busy: () => st.chat.busy() };
    const accent = makeAccent({ prefs: settingsPart('accent'), wear: (id) => { document.documentElement.dataset.dweAccent = id; } });
    // Chats open in Cast Chat (src/opensIn.js): the one SillyTavern has open comes up by itself, the last one used is opened at the start.
    const opensIn = makeOpensIn({
        prefs: settingsPart('lastChat'),
        host: {
            isOpen: () => shell.isOpen(),
            show: () => app.showOpenChat(),
            chatKey: () => openChat.now().key,
            loadsItself: () => st.autoLoads(),
            async reopen(last) {
                if (last.kind === 'card') return st.openCard(last.card);
                if (last.kind === 'group') return st.openGroup(last.group);
                const world = await store.load(last.ref.worldId);
                const where = world ? locateChapter(world, last.ref.chapterId) : null;
                if (!where || where.chapter.status !== 'open' || !where.chapter.chat) return false;    // finished since, or gone: it is not opened to be written in
                await play.enter(world, last.ref.chapterId);
                return true;
            },
        },
    });
    shell.onShow(() => opensIn.release());    // Dooms World Engine was put up again: SillyTavern's own screen is no longer asked for
    /** Puts the app away for SillyTavern's own screen, and keeps that screen up until the app is opened again. */
    const ownScreen = () => { opensIn.hold(); shell.hide(); };
    const showable = () => !!play.current() || !!castable(openChat.now(), openChat.ref());    // a chat is open that Cast Chat can show
    const dButton = makeDButton({
        doc: document, win: window, prefs: settingsPart('dButton'), place: dPlaceHome(),
        host: { isOpen: () => shell.isOpen(), route: () => app.state().route, open: () => app.open(), go: (to) => app.go(to), own: ownScreen, chat: () => !!adoptable(openChat.now(), openChat.ref()), cast: showable },
    });
    app = makeApp({
        store, characters, shell, readPortrait: fileToPortrait, play, chapter, des: makeDesSource(st),
        lorebooks, loreSource: { names: () => st.lorebookNames(), read: (name) => st.readLorebook(name) }, loreFeeds: () => st.takesLoreEntries(),
        settings: makeSettings({ replies, setup, accent, dButton, ownScreen, personality, items }), openChat, quests,
        worldFiles: { disk, st, page: fileSaver() }, ownScreen,
    });
    // After the app's own listener: the chat SillyTavern has just opened comes up in Cast Chat, and is remembered as the last one used.
    play.onChange((current, ref) => {
        const chat = openChat.now();
        opensIn.opened({ key: chat.key, chapter: current ? ref : null, ordinary: !!castable(chat, ref), card: chat.card, group: chat.groupId });
    });
    const loreFeed = makeLoreFeed({ store, characters, lorebooks, st });
    st.onLoreEntriesLoaded((lists) => loreFeed.fill(lists));
    addMenuEntry(() => app.open());
    dButton.mount();
    st.onChatChanged(() => play.sync());
    st.onGenerationStarted((type, options, dryRun) => quests.beforeGeneration(type, options, dryRun));    // before play hears it: a cut the story moved past is ended before the prompts are built
    st.onMessageSent(() => quests.messageSent());    // before play hears it: the player's message ends a cut
    st.onGenerationStarted((type) => play.beforeGeneration(type));
    st.onMessageSent(() => play.beforeGeneration());    // the player's new message is in the chat now: who it names is in the scene
    play.sync();
    st.onReady(() => opensIn.start());    // SillyTavern has read its characters: the last chat used is opened, and comes up in Cast Chat
    console.log('[Dooms World Engine] ready');
});
