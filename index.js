/**
 * Dooms World Engine: entry point.
 * Adds "Dooms World Engine" to SillyTavern's Extensions menu and the D
 * button to the edge of the screen, and opens the full-screen app from them.
 */

import { makeStore, makeLibraryStore, makeSillyTavernDisk, SETTINGS_KEY } from './src/store.js';
import { makeKeptCopies } from './src/keptCopies.js';
import { makeKeptActions } from './src/keptActions.js';
import { makeLorebookStore } from './src/lorebookStore.js';
import { makeOldLorebooks } from './src/lorebookOld.js';
import { makeLorebookMove } from './src/lorebookMove.js';
import { makeLoreFeed } from './src/lorePlay.js';
import { fileToPortrait } from './src/images.js';
import { makeShell } from './src/shell.js';
import { makeApp } from './src/app.js';
import { makeSillyTavern } from './src/sillytavern.js';
import { makePlay } from './src/play.js';
import { normalizeMarking } from './src/speech.js';
import { makeChapterView } from './src/chapterView.js';
import { makeCastKeeper } from './src/castKeeper.js';
import { makeHandoff } from './src/handoffRun.js';
import { makeHandoffTool } from './src/handoffTool.js';
import { trimScenes } from './src/sceneTracker.js';
import { trimOldTrackers } from './src/oldTrackers.js';
import { keepWritten } from './src/carriedOn.js';
import { makeCastView } from './src/castView.js';
import { findDes, readDes } from './src/desImport.js';
import { makeReplies, pageOf } from './src/replies.js';
import { makeFailWatch } from './src/replyFails.js';
import { makeNoticeReader } from './src/stNotices.js';
import { makeSettings } from './src/settings.js';
import { makeDicePlay } from './src/dicePlay.js';
import { makeDiceTray } from './src/diceTray.js';
import { makeSetupHelp } from './src/setupHelp.js';
import { makeExtensionUpdate } from './src/extensionUpdate.js';
import { makeAccent } from './src/accent.js';
import { makeDButton } from './src/dButton.js';
import { adoptable } from './src/adoptChat.js';
import { makeOpensIn } from './src/opensIn.js';
import { locateChapter } from './src/model.js';
import { castable } from './src/plainChat.js';
import { makePersonalitySending } from './src/personality.js';
import { makeMemoryStore } from './src/memoryStore.js';
import { makeMemory } from './src/memoryRun.js';
import { makeMemoryTool } from './src/memoryTool.js';
import { makeAuthorNotes } from './src/authorNotes.js';
import { makeAuthorNoteTool } from './src/authorNoteTool.js';
import { makePromptPipe } from './src/promptPipe.js';
import { makeLoreSpace } from './src/loreSpace.js';
import { makePromptLimits } from './src/promptLimits.js';
import { makeItemStore } from './src/itemStore.js';
import { normalizeItemPrefs } from './src/items.js';
import { normalizeRules } from './src/dice.js';
import { makeItems } from './src/itemsPlay.js';
import { makeItemsPanel } from './src/itemsPanel.js';
import { makeQuestActions } from './src/questActions.js';
import { makeVoiceServices } from './src/voiceServices.js';
import { makePageSound } from './src/voiceSound.js';
import { makeVoices, normalizeVoicePrefs } from './src/voicePlay.js';
import { makeImageSources } from './src/imageSources.js';
import { makeImages } from './src/imageActions.js';
import { makeVoiceTool } from './src/voiceTool.js';
import { makeScenePics, SCENE_SIDE } from './src/scenePicsRun.js';
import { makeScenePicsTool } from './src/scenePicsTool.js';
import { makeAutoPortraits } from './src/autoPortraitsRun.js';
import { makeAutoPortraitsTool } from './src/autoPortraitsTool.js';
import { trimPics } from './src/scenePicMarks.js';
import { makeGestures } from './src/gestures.js';
import { makeClearView } from './src/clearView.js';
import { makeSidePages } from './src/sidePages.js';
import { makePhoneBack, sillyTavernBack } from './src/phoneBack.js';
import { makeAtlasPage } from './src/atlasPage.js';
import { useCleaner, sillyTavernCleaner } from './src/richHtml.js';
import { makeNoticeLog } from './src/noticeLog.js';

const ctx = () => SillyTavern.getContext();

// The model's own HTML in Doom Scroll goes through SillyTavern's own DOMPurify, as SillyTavern's chat does (src/richHtml.js).
{
    const purify = SillyTavern.libs?.DOMPurify || globalThis.DOMPurify;
    if (purify && typeof purify.sanitize === 'function') useCleaner(sillyTavernCleaner(purify));
}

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

/** How replies mark who is speaking ('names', 'colours' or 'both'; src/speech.js), one choice for the whole app. Nothing saved yet is the start: both. */
function markingHome() {
    return {
        get() { return normalizeMarking((ctx().extensionSettings[SETTINGS_KEY] || {}).marking); },
        set(marking) {
            const c = ctx();
            c.extensionSettings[SETTINGS_KEY] = { ...(c.extensionSettings[SETTINGS_KEY] || {}), marking };
            c.saveSettingsDebounced();
        },
    };
}

/** How Doom Scroll looks ('rows' or 'cards'; src/chapterScreens.js), one choice for the whole app. */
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

/**
 * What is done to the messages a prompt is about to be built from, in
 * order. SillyTavern calls `dweBeforePrompt` (manifest.json,
 * `generate_interceptor`) with its own list for this one prompt, which
 * holds copies: a function here may put a changed copy of a message in a
 * place of that list (`chat[i] = { ...chat[i], mes }`), and must never
 * change a message itself. An extension gets one such function, so every
 * part of the app that needs this adds to the list.
 *
 * `lastBeforePrompt` is run after all of those. It is for the one thing
 * that must see the list as SillyTavern is about to use it: a reply being
 * carried on goes out as the chat holds it (src/carriedOn.js), because
 * SillyTavern's Continue writes that copy back as the reply. Whatever the
 * first list took out of that copy would otherwise be gone from the chat.
 */
const beforePrompt = [];
const lastBeforePrompt = [];
globalThis.dweBeforePrompt = (chat, contextSize, abort, type) => {
    for (const fn of [...beforePrompt, ...lastBeforePrompt]) {
        try { fn(chat, type); } catch (err) { console.error('[Dooms World Engine] before a prompt', err); }
    }
};

/** Whether Cast View is unfolded, kept in this browser only: a phone and a desk want different answers. */
function castPlaceHome() {
    const KEY = 'dwe-cast-open';
    return {
        get() { try { const v = localStorage.getItem(KEY); return v == null ? null : v === '1'; } catch { return null; } },
        set(open) { try { localStorage.setItem(KEY, open ? '1' : '0'); } catch { /* it stays as it is until the page is left */ } },
    };
}

/** The notification log's list, kept in this browser so a page that went away and came back (a phone does that) still has it. */
function noticesHome() {
    const KEY = 'dwe-notices';
    return {
        get() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } },
        set(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* no room for it: it is there for this visit only */ } },
    };
}

// The notification log (src/noticeLog.js) listens from the moment this file is read, so a pop-up SillyTavern shows while the rest starts is kept too.
const notices = makeNoticeLog({ home: noticesHome() });
try { notices.listenTo(globalThis.toastr); } catch (err) { console.warn('[Dooms World Engine] the notification log could not listen to SillyTavern\'s pop-ups', err); }

/** What was added to the last prompt, kept in this browser so a page that went away and came back (a phone does that) still has it to show. */
function lastPromptHome() {
    const KEY = 'dwe-last-prompt';
    return {
        get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } },
        set(record) { try { localStorage.setItem(KEY, JSON.stringify(record)); } catch { /* no room for it: it is there for this visit only */ } },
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

/** A short passing notice, through SillyTavern's own toasts. With `onTap`, tapping the notice does that. */
function say(text, onTap = null) {
    if (globalThis.toastr) globalThis.toastr.info(text, 'Dooms World Engine', { preventDuplicates: true, ...(onTap ? { onclick: onTap } : {}) });
}

/**
 * A voice service's key was just handed to SillyTavern's server: its own screens (the TTS panel, the key manager)
 * are told to look again. Only a courtesy: when SillyTavern's page has no such part, they see it after a reload.
 */
async function tellSillyTavernOfKey() {
    const secrets = await import('/scripts/secrets.js');
    if (secrets && typeof secrets.readSecretState === 'function') await secrets.readSecretState();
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

/** Reading what Doom's Enhancement Suite keeps in this SillyTavern, for "Copy from DES" (src/desCopyRun.js). Never writes to it. */
function makeDesSource(st) {
    const settings = () => { const des = findDes(ctx().extensionSettings, SETTINGS_KEY); return des ? des.settings : null; };
    return {
        /** DES's saved settings as they are, or null when DES was never used here. */
        settings,
        /** DES's Workshop characters (src/desImport.js). */
        read() {
            const des = settings();
            return des ? readDes(des, ctx().chatMetadata) : null;
        },
        /** The card a DES story or scene is on, and a chat on it. Only read. */
        card: (avatar) => st.cardOf(avatar),
        readChat: (which) => st.readCardChat(which),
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

/**
 * What "Copy from DES" keeps and sets among the settings: when it last
 * saved what has no home yet and when it copied settings (`desCopy`), and
 * setting the parts DES has a counterpart for. A part is laid over what
 * is here, so a choice DES has no word for stays as it is.
 */
function desCopyPrefs({ play, look, voices, images }) {
    const mark = settingsPart('desCopy');
    const itemPrefs = settingsPart('items');
    const dicePrefs = settingsPart('dice');
    const voicePrefs = settingsPart('voice');
    return {
        get: () => mark.get() || {},
        set: (value) => mark.set(value),
        slots: () => { const p = normalizeItemPrefs(itemPrefs.get()); return { packSlots: p.packSlots, stashSlots: p.stashSlots }; },
        /** The voices made with Google in DES that are listed here, and adding to that list. */
        voices: () => normalizeVoicePrefs(voicePrefs.get()).made,
        addVoices(list) { const was = normalizeVoicePrefs(voicePrefs.get()); voicePrefs.set({ ...was, made: [...was.made, ...list] }); },
        async apply(values) {
            const done = [];
            if (values.items) { itemPrefs.set(normalizeItemPrefs({ ...normalizeItemPrefs(itemPrefs.get()), ...values.items })); done.push('items'); }
            if (values.dice) {
                const was = normalizeRules(dicePrefs.get());
                dicePrefs.set(normalizeRules({ ...was, ...values.dice, dc: { ...was.dc, ...(values.dice.dc || {}) } }));
                done.push('dice');
            }
            if (values.look) { look.set(values.look); done.push('look'); }
            if (values.voice) {
                // Laid over what is here; a Narrator already picked here stays.
                const was = normalizeVoicePrefs(voicePrefs.get());
                const { narrator = null, model = '', ...rest } = values.voice;
                voicePrefs.set(normalizeVoicePrefs({
                    ...was, ...rest,
                    narrator: was.narrator || narrator,
                    models: { ...was.models, ...(model ? { google: model } : {}) },
                }));
                if (voices) voices.check().catch(() => {});
                done.push('voice');
            }
            if (values.images && images) { images.apply(values.images); done.push('images'); }    // where pictures come from and how portraits are made; never a key (DES kept none for pictures)
            if (done.length && play.current()) { try { await play.refresh(); } catch (err) { console.warn('[Dooms World Engine] the open chapter was not told of the copied settings', err); } }
            return done;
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
    // A save merges in what another device saved meanwhile, and the last few versions of each world and the character file are kept (src/saveMerge.js, src/keptCopies.js).
    const kept = makeKeptCopies(disk);
    const store = makeStore(disk, settingsHome(), { kept, shared: true });
    const characters = makeLibraryStore(disk, { kept });
    const shell = makeShell(document);
    const fails = makeFailWatch({ notices: makeNoticeReader({ doc: document, win: window }) });    // why a reply failed, for the note in Doom Scroll (src/replyFails.js)
    const st = makeSillyTavern(ctx, { fails });
    const lorebooks = makeLorebookStore(st.books);    // the lorebooks are SillyTavern's own; nothing of them is kept here
    // The lorebooks Dooms World Engine kept for itself before that are moved to SillyTavern once (src/lorebookMove.js).
    const lorebookMove = makeLorebookMove({ old: makeOldLorebooks(disk), lorebooks, store, characters, prefs: settingsPart('lorebookMove') });
    const limits = settingsPart('limits');
    const prompts = makePromptPipe({ st, limits, keep: lastPromptHome() });    // everything added to a prompt goes through here: measured, kept to its share, remembered for the viewer
    st.plannedBy(prompts);
    let app = null;
    const backButton = makeBackButton((ref) => {
        app.open();
        if (ref) app.go({ level: 'chapter', ...ref });
    });
    const personality = makePersonalitySending({ prefs: settingsPart('personality') });
    const authorNotes = makeAuthorNotes({ home: settingsPart('authorNotes') });    // Author's Note presets, kept for every chapter
    const play = makePlay({ store, characters, st, nameBefore: nameBeforeHome(), backButton, marking: markingHome(), personality, authorNote: { forNew: () => (authorNotes.list().some(p => p.always) ? authorNotes.forNew(st.authorNote.defaultText()) : '') } });
    const dice = makeDicePlay({ st, play, prefs: settingsPart('dice') });
    dice.start();    // before the first chapter is read, so the dice are part of it; and before the items, which then read a reply with its roll made and what ran past it gone
    const castKeeper = makeCastKeeper({ store, characters, st, play, prefs: settingsPart('castView') });
    play.sceneFrom((record, messages) => castKeeper.scene(record, messages));    // Cast View keeps the one list of who is in the scene
    play.addPart((record) => castKeeper.part(record));    // that list and what the scene tracker asks for, for the prompts
    beforePrompt.push((chat) => { if (play.current()) trimScenes(chat, { keepNewest: castKeeper.from() === 'tracker' }); });    // only the newest scene block is sent, and none while the tracker is off
    beforePrompt.push((chat) => { if (play.current()) trimPics(chat); });    // nothing of a scene picture is sent to the narrator: its tag is only for Doom Scroll (src/scenePicMarks.js)
    beforePrompt.push((chat) => { if (play.current()) trimOldTrackers(chat); });    // tracker data (note tags, DES's leftovers) goes out only on the last 10 messages (src/oldTrackers.js)
    lastBeforePrompt.push((chat, type) => { if (play.current()) keepWritten(chat, st.chat.messages(), type, st.thoughtsWrap()); });    // Continue writes its copy back as the reply: it gets the reply as written, marks and all
    // The two pages a sideways swipe brings in over a chapter's chat on a narrow screen (src/sidePages.js): Cast View from the left, the Atlas from the right.
    const sidePages = makeSidePages({ win: window });
    const castView = makeCastView({ keeper: castKeeper, play, place: castPlaceHome(), pages: sidePages });

    // Memory: every so many messages one request notes what the chapter established (src/memoryRun.js). The story's
    // Canon lorebook is written through the app's own door to the lorebooks, so the Lorebooks tab and it never cross.
    const memories = makeMemoryStore(disk);
    const memory = makeMemory({
        store, characters, memories, st,
        books: { list: (opt) => app.books.list(opt), names: (opt) => app.books.names(opt), load: (name) => app.books.load(name), add: (book) => app.books.add(book), alter: (name, change) => app.books.alter(name, change) },
        prefs: settingsPart('memory'),
        say: (text, review) => say(review ? `${text} Tap here to look it over.` : text, review ? () => lookOverMemory() : null),
        worldChanged: (id) => app.worldChanged(id),
    });
    const memoryTool = makeMemoryTool({ memory });
    /** Opens the open chapter with its Memory panel up. */
    function lookOverMemory() {
        const ref = st.currentRef();
        if (!ref) return;
        memoryTool.openSoon();
        app.open();
        app.go({ level: 'chapter', ...ref });
    }
    play.addPart(async (current) => ({ memory: await memory.inScene(current) }));    // what the people in the scene remember, for the prompts (src/memoryPrompt.js)

    const itemStore = makeItemStore(disk);    // one store, shared with "Copy from DES", so what a copy adds is what play sees
    const items = makeItems({ store: itemStore, play, st, prefs: settingsPart('items'), say });    // what the player characters carry (src/itemsPlay.js)
    items.start();
    // Quests show on a story's screen and in a panel of the chapter view; the app's screens are reached through `app` once it is made.
    const quests = makeQuestActions({ world: () => app.state().world, setWorld: (next) => app.setWorld(next), route: () => app.state().route, draw: () => app.redraw() }, { store, play, chat: st.chat });
    // Reading aloud (src/voicePlay.js). A service's key stays in SillyTavern's secrets on its server; the page only asks SillyTavern's own routes,
    // and the server part for the voices those can't play, for sound.
    const voices = makeVoices({
        prefs: settingsPart('voice'),
        services: makeVoiceServices({ fetchFn: (url, init) => fetch(url, init), headers: () => st.headers() }),
        sound: makePageSound({ win: window, onStop: () => voices.stop() }),
        present: () => play.present(),
        stoppedByPlayer: () => dice.stoppedByPlayer(),
        say,
        keySaved: tellSillyTavernOfKey,
        stReads: () => { const tts = ctx().extensionSettings.tts; return !!(tts && tts.enabled && tts.auto_generation); },
        // The Google key DES kept in its own settings (DES's choice of place): read only when the person asks for it to be handed to SillyTavern.
        desKey: () => { const des = findDes(ctx().extensionSettings, SETTINGS_KEY); const v = des && des.settings.voices; return v && typeof v.googleApiKey === 'string' ? v.googleApiKey.trim() : ''; },
    });
    voices.start();
    // Image generation (src/imageActions.js): pictures come from SillyTavern's own Image Generation extension or from ComfyUI through SillyTavern's
    // server. Whatever key a service needs is SillyTavern's; none is seen or kept here.
    const desSource = makeDesSource(st);
    const images = makeImages({
        prefs: settingsPart('images'),
        sources: makeImageSources({ fetchFn: (url, init) => fetch(url, init), headers: () => st.headers(), sd: st.images }),
        ask: (request) => st.ask(request),
        // "Copy DES's image settings": DES's settings and characters are only read; the LoRAs it keeps go to characters who are here with none.
        des: desSource,
        characters,
        libraryChanged: (library) => {
            if (app) app.setLibrary(library);
            if (play.current()) play.refresh().catch(err => console.warn('[Dooms World Engine] the open chapter was not told of the characters\' LoRAs', err));
        },
        root: () => shell.root(),
    });
    // Scene pictures (src/scenePicsRun.js): a picture of the story as it stands, kept as a tag on the reply it was drawn after. It goes through
    // image generation's one gate, and waits for a memory pass, so the model is asked one thing of ours at a time.
    const scenePics = makeScenePics({
        prefs: () => images.prefs(),
        images,
        ask: (request) => st.ask(request),
        chat: st.chat,
        play,
        keeper: castKeeper,
        disk,
        toPicture: (picture) => fileToPortrait(picture, SCENE_SIDE),
        others: () => memory.view().running,
        stoppedByPlayer: () => dice.stoppedByPlayer(),
    });
    // Portraits drawn by themselves (src/autoPortraitsRun.js): once switched on, a Workshop character in the scene with no picture gets one
    // after a reply, through the same gate, after a scene picture or a memory pass. The library it saves is handed back like the DES button's.
    const autoPortraits = makeAutoPortraits({
        prefs: () => images.prefs(),
        images,
        ask: (request) => st.ask(request),
        keeper: castKeeper,
        play,
        characters,
        toPicture: (picture) => fileToPortrait(picture),
        chat: st.chat,
        others: () => memory.view().running || !!scenePics.view().job,
        stoppedByPlayer: () => dice.stoppedByPlayer(),
        landed: async (library) => {
            if (app) app.setLibrary(library);
            if (play.current()) await play.refresh();
            chapter.renew();    // Cast View and Doom Scroll take up the library with the new picture
        },
    });
    // End chapter (src/handoffRun.js): memory reads the end, the model writes the note the next chapter carries on from, and the person checks it.
    const handoff = makeHandoff({ store, characters, st, play, memory, keeper: castKeeper, ask: (request) => st.ask(request), marking: () => markingHome().get() });
    const handoffTool = makeHandoffTool({ handoff, play, host: { go: (to) => app.go(to), setWorld: (world) => app.setWorld(world), say: (text) => say(text) } });
    const chapter = makeChapterView({ st, play, look: lookHome(), tools: [makeAtlasPage({ pages: sidePages }), castView, quests.tool, makeItemsPanel({ items }), makeDiceTray({ dice }), memoryTool, handoffTool, makeAuthorNoteTool({ notes: authorNotes, note: st.authorNote }), makeVoiceTool({ voices, say }), makeScenePicsTool({ pics: scenePics }), makeAutoPortraitsTool({ portraits: autoPortraits })] });    // the Atlas first, so Escape puts its page away before anything under it
    let replies = null;
    let setup = null;
    let copy = null;
    let update = null;
    try {
        const page = pageOf(window);
        copy = page.copy || null;
        replies = makeReplies({ st, page, prefs: settingsPart('replies'), say, fails });
        setup = makeSetupHelp({ fetchFn: page.fetch, headers: () => st.headers(), moduleUrl: import.meta.url, copy: page.copy });
        update = makeExtensionUpdate({ fetchFn: page.fetch, headers: () => st.headers(), moduleUrl: import.meta.url, reload: () => window.location.reload() });    // Settings > Your data > Update, as DES has it
    } catch (err) {
        // Without it replies are sent the way SillyTavern always sends them; the rest must still start.
        console.error('[Dooms World Engine] replies that keep going could not be set up', err);
    }
    const openChat = { now: () => st.chatNow(), ref: () => st.currentRef(), busy: () => st.chat.busy() };
    const accent = makeAccent({ prefs: settingsPart('accent'), wear: (id) => { document.documentElement.dataset.dweAccent = id; } });
    // Chats open in Doom Scroll (src/opensIn.js): the one SillyTavern has open comes up by itself, the last one used is opened at the start.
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
    const showable = () => !!play.current() || !!castable(openChat.now(), openChat.ref());    // a chat is open that Doom Scroll can show
    const dButton = makeDButton({
        doc: document, win: window, prefs: settingsPart('dButton'), place: dPlaceHome(),
        host: { isOpen: () => shell.isOpen(), route: () => app.state().route, open: () => app.open(), go: (to) => app.go(to), own: ownScreen, chat: () => !!adoptable(openChat.now(), openChat.ref()), cast: showable, chapter: () => !!play.current() },
    });
    // The cleared view (src/clearView.js): in Doom Scroll three quick taps slide everything but the chat away, and three more bring it back; elsewhere they open the D button's menu.
    const clearView = makeClearView({ doc: document, win: window, castChat: () => shell.isOpen() && shell.covers() === 'chat', menu: dButton });
    // Touch gestures (src/gestures.js): three quick taps clear Doom Scroll or open the D button's menu, a sideways swipe in a chapter brings a side page in.
    const gestures = makeGestures({ doc: document, win: window, prefs: settingsPart('gestures'), on: { knock: (point) => clearView.knock(point), swipe: (dir, target) => sidePages.swipe(dir, target) } });
    // The phone's Back (src/phoneBack.js): closes what is open (the D menu, SillyTavern's popup or drawer, then the app's own), else goes up a screen; at the top it asks once.
    const touchScreen = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);    // a phone or tablet: a laptop with a touch screen still has a mouse first, and keeps the browser's own Back
    // Back with nothing left to close: on SillyTavern's own screen it brings Doom Scroll up again, and in Doom Scroll it stays unless set to leave (`gestures.inChat`).
    const backToChat = () => {
        if (!shell.isOpen()) {
            if (!showable()) return false;
            app.showOpenChat().catch(err => console.warn('[Dooms World Engine] Back could not bring the chat up', err));
            return true;
        }
        return shell.covers() === 'chat' && gestures.view().inChat !== 'leave';
    };
    const phoneBack = makePhoneBack({
        win: window,
        enabled: () => gestures.view().back && touchScreen(),
        on: {
            back: () => clearView.back() || dButton.back() || sillyTavernBack(document, { drawers: !shell.isOpen() || shell.covers() === 'chat' }) || app.back() || backToChat(),
            top: () => say('Press Back again to leave SillyTavern.'),
        },
    });
    const gestureSwitches = { view: () => gestures.view(), setInChat: (way) => gestures.setInChat(way), set(which, on) { gestures.set(which, on); if (which === 'back' && !on) phoneBack.off(); } };
    // Settings › Your data › Kept copies: a copy put back is taken up by the screens and the chapter in play, as a library saved elsewhere is.
    const keptActions = makeKeptActions({
        kept, store, characters,
        worldBack: (world) => { app.setWorld(world); if (play.current()) play.refresh().catch(() => {}); },
        libraryBack: (library) => { app.setLibrary(library); if (play.current()) play.refresh().catch(() => {}); },
    });
    app = makeApp({
        store, characters, shell, readPortrait: fileToPortrait, play, chapter, des: desSource,
        lorebooks, loreMove: lorebookMove, loreFeeds: () => st.takesLoreEntries(),
        settings: makeSettings({ notes: authorNotes, kept: keptActions, replies, setup, update, accent, dButton, ownScreen, look: { view: () => ({ chosen: lookHome().get() }), set: (look) => lookHome().set(look === 'cards' ? 'cards' : 'rows') }, marking: { view: () => ({ chosen: markingHome().get() }), set: (way) => { play.setMarking(way).catch(err => console.warn('[Dooms World Engine] the new way of marking who is speaking was not taken up', err)); } }, personality, items, dice, voices, lorebookMove, gestures: gestureSwitches, images, tracker: { view: () => ({ on: castKeeper.from() === 'tracker', fields: castKeeper.fields() }), setOn: (on) => { castKeeper.setFrom(on ? 'tracker' : 'chat'); } }, limits: makePromptLimits({ prefs: limits, pipe: prompts }) }), openChat, quests, prompts, copy, memory, memories, voices, images,
        worldFiles: { disk, st, page: fileSaver() }, ownScreen, notices,
        // Scene Zero intros: "Write one for me" asks the model outside the chat, and a SillyTavern card's greetings can be copied in (only read).
        intros: { ask: (request) => st.ask(request), marking: () => markingHome().get(), cards: { list: () => st.cards(), read: (avatar) => st.readCard(avatar) } },
        desCopy: { items: itemStore, disk, st, prefs: desCopyPrefs({ play, look: lookHome(), voices, images }) },
        handoff: { openSoon: (id) => handoffTool.openSoon(id), opening: (text, note) => handoff.withScene(text, note), bridge: (args) => handoff.bridgeFromStory(args) },
    });
    // After the app's own listener: the chat SillyTavern has just opened comes up in Doom Scroll, and is remembered as the last one used.
    play.onChange((current, ref) => {
        const chat = openChat.now();
        opensIn.opened({ key: chat.key, chapter: current ? ref : null, ordinary: !!castable(chat, ref), card: chat.card, group: chat.groupId });
    });
    const inScene = () => { const now = play.current(); return now ? { chapterId: now.chapter.id, ids: (now.scene || []).map(c => c.id) } : null; };    // the scene's characters bring their own books too
    const loreFeed = makeLoreFeed({ store, characters, lorebooks, st, ready: () => lorebookMove.settled(), inScene });
    const loreSpace = makeLoreSpace({ feed: loreFeed, limits, context: () => st.promptRoom(), count: (text) => prompts.count(text), report: (result) => prompts.lore(result) });
    st.onLoreEntriesLoaded((lists) => loreSpace.fill(lists));
    st.onLoreScanDone((args) => loreSpace.scanDone(args));    // lorebook entries over their share are taken back out of what SillyTavern picked
    st.onGeneration('started', (type, _options, dryRun) => prompts.started(type, dryRun));
    st.onGeneration('afterData', (request, dryRun) => { prompts.sent(request, dryRun); });
    addMenuEntry(() => app.open());
    // Back on this page after using another device: what was saved there is read, so the screens show it (a save would merge it in anyway).
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') app.outsideChanged().catch(() => {}); });
    dButton.mount();
    clearView.start();
    gestures.start();
    phoneBack.start();
    st.onChatChanged(() => play.sync());
    st.onGenerationStarted((type) => castKeeper.starting(type));    // before the prompts are built just below: Cast View must know when the newest reply is being written again
    st.onGenerationStarted((type, options, dryRun) => quests.beforeGeneration(type, options, dryRun));    // before play hears it: a cut the story moved past is ended before the prompts are built
    st.onMessageSent(() => quests.messageSent());    // before play hears it: the player's message ends a cut
    st.onGenerationStarted((type) => play.beforeGeneration(type));
    st.onMessageSent(() => play.beforeGeneration());    // the player's new message is in the chat now: who it names is in the scene
    st.onGeneration('ended', () => castKeeper.ended());
    st.onGeneration('stopped', () => castKeeper.ended());
    st.onGeneration('ended', () => { memory.afterReply(); });    // not waited for: a memory pass must never hold a reply up
    play.sync();
    st.onReady(() => { lorebookMove.settled(); });    // SillyTavern has its lorebook list: books kept here before are moved to it, once
    st.onReady(() => opensIn.start());    // SillyTavern has read its characters: the last chat used is opened, and comes up in Doom Scroll
    console.log('[Dooms World Engine] ready');
});
