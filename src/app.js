/**
 * The app: which screen is up, and what each button does.
 * Talks to the store for worlds and to the shell for the full-screen view.
 */

import { makeWorld, addCampaign, addStory, rename, remove, setAbout, findCampaign, findStory, locateChapter } from './model.js';
import { makeWorkshop } from './workshop.js';
import { makeLorebookActions } from './lorebookActions.js';
import { makeWorldsView } from './worldsView.js';
import { makeCampaignActions } from './campaignActions.js';
import { makeChapterListActions } from './chapterListActions.js';
import { makeOpeningActions } from './openingActions.js';
import { chosen, PICK } from './openings.js';
import { carriedFrom } from './handoffNote.js';
import { makeAdoptActions } from './adoptActions.js';
import { makeMemoryActions } from './memoryActions.js';
import { makeVersionActions } from './versionActions.js';
import { makePromptViewActions } from './promptViewActions.js';
import { makeNoticeLogActions } from './noticeLogActions.js';
import { makeWorldFileActions } from './worldFileActions.js';
import { makeDesCopyActions } from './desCopyActions.js';
import { renderScreen } from './screens.js';
import { keepScroll } from './lorePage.js';
import { CHAT_LEVEL, castable, chatRecord } from './plainChat.js';
import { sectionOf } from './settingsSections.js';
import { upOf } from './phoneBack.js';

const NO_LIBRARY = Object.freeze({ characters: Object.freeze([]) });    // an ordinary chat is still shown when the characters can't be read
const OPENING_CHAT = '<main class="dwe-body"><p class="dwe-empty" role="status">Opening the chat…</p></main>';

const BLANK_UI = { adding: false, renaming: '', confirming: '', error: '', saved: false, busyPortrait: false, editingAbout: false, starting: false, draft: null, busy: false, campaignForm: '' };

/**
 * @param {object} deps
 * @param {object} deps.store         worlds (src/store.js makeStore)
 * @param {object} deps.characters    the character library (makeLibraryStore)
 * @param {object} deps.shell         the full-screen view (src/shell.js)
 * @param {(file: Blob) => Promise<{type: string, base64: string}>} [deps.readPortrait]  picture file to portrait
 * @param {object} [deps.play]        starting and entering chapters (src/play.js)
 * @param {object} [deps.des]         reading what Doom's Enhancement Suite keeps, for "Copy from DES" (src/desCopyActions.js)
 * @param {object} [deps.chapter]     the chapter view (src/chapterView.js); it draws the 'chapter' route itself
 * @param {object} [deps.lorebooks]   SillyTavern's lorebooks (src/lorebookStore.js)
 * @param {object} [deps.loreMove]    the one-time move of the lorebooks Dooms World Engine used to keep (src/lorebookMove.js)
 * @param {() => boolean} [deps.loreFeeds]  whether this SillyTavern can take lorebook entries
 * @param {object} [deps.settings]    the Settings screen's controller (src/settings.js)
 * @param {object} [deps.openChat]    SillyTavern's open chat, for making it a chapter (src/adoptActions.js) and for showing it as it is (src/plainChat.js)
 * @param {object} [deps.memory]      memory passes and their settings (src/memoryRun.js)
 * @param {object} [deps.memories]    characters' memories (src/memoryStore.js)
 * @param {object} [deps.quests]      the quests' controller (src/questActions.js)
 * @param {object} [deps.prompts]     what was added to the last prompt (src/promptPipe.js), for the prompt viewer
 * @param {(text: string) => Promise<void>} [deps.copy]  puts text on the clipboard, where the page can
 * @param {object} [deps.worldFiles]  what a world's export and import need: { disk, st, page } (src/worldFileActions.js)
 * @param {object} [deps.desCopy]     what "Copy from DES" needs besides: { items, disk, st, prefs } (src/desCopyRun.js)
 * @param {() => void} [deps.ownScreen]  puts the app away for SillyTavern's own screen, and keeps that screen up (src/opensIn.js `hold`)
 * @param {object} [deps.intros]      what the Scene Zero intros need of SillyTavern: { ask, marking, cards } (src/openingActions.js)
 * @param {object} [deps.voices]      reading aloud (src/voicePlay.js): the voices a character's Voice tab offers
 * @param {object} [deps.images]      image generation (src/imageActions.js): "Generate picture" and "Write it for me" on a character's sheet
 * @param {object} [deps.handoff]     ending a chapter so the next carries on: { openSoon(chapterId), opening(text, note), bridge(args) } (src/handoffTool.js, src/handoffRun.js)
 */
export function makeApp({ store, characters, shell, readPortrait, play = null, des = null, chapter = null, lorebooks = null, loreMove = null, loreFeeds = null, settings = null, openChat = null, memory = null, memories = null, quests = null, prompts = null, copy = null, worldFiles = null, desCopy = null, ownScreen = null, intros = null, voices = null, images = null, handoff = null, notices = null, now = () => Date.now(), log = console }) {
    let route = { level: 'worlds' };
    let ui = { ...BLANK_UI };
    let world = null;
    let library = null;
    let busy = false;
    let reading = null;    // { chapterId, source } while a finished chapter is up to be read (src/play.js `read`)
    let plain = null;      // { key, library, source } once an ordinary SillyTavern chat has been up in Doom Scroll (src/plainChat.js)
    let fetchingChat = false;    // the characters are being read for one
    let trip = 0;          // counts the journeys between screens, so one that a later press overtook never lands on top of it
    let aside = null;      // where "Make this chat a chapter" was opened from: { route, open }, open being whether the app was up
    let stale = false;     // the route was put back while the app was away and its screen not loaded: open() goes there properly

    const root = () => shell.root();

    const storyOf = (r) => ({ level: 'story', worldId: r.worldId, campaignId: r.campaignId, storyId: r.storyId });

    /** Doom Scroll stands where SillyTavern's chat was, under its top bar; every other screen of ours covers SillyTavern whole (src/shell.js). */
    const inCastChat = () => route.level === 'chapter' || route.level === CHAT_LEVEL;

    function draw() {
        if (shell.cover) shell.cover(inCastChat() ? 'chat' : 'all');
        const el = root();
        if (!el) return;
        if (route.level === 'chapter') {
            const source = reading && reading.chapterId === route.chapterId ? reading.source : null;
            if (chapter && chapter.mount(el, route.chapterId, source)) return;
            go(storyOf(route));    // SillyTavern has another chat open now: back to the story, where the chapter is one tap away
            return;
        }
        if (route.level === CHAT_LEVEL) {
            const open = chapter ? chatOpen() : null;
            if (open && fetchingChat) { chapter.unmount(); el.innerHTML = OPENING_CHAT; return; }
            if (open) {
                const characters = library || NO_LIBRARY;
                if (!plain || plain.key !== open.key || plain.library !== characters) plain = { key: open.key, library: characters, source: { live: true, current: chatRecord(open, characters) } };
                if (chapter.mount(el, '', plain.source)) return;
            }
            go({ level: 'worlds' });    // SillyTavern no longer has an ordinary chat open
            return;
        }
        if (chapter) chapter.unmount();
        const html = (focus = null) => renderScreen(route, { worlds: store.list(), world, library, ui, versions: versions.view(), desCopy: fromDes.view(), lore: lore.state(), settings: settings ? settings.view() : null, adopt: adopt.view(), memory: memo.state(), quests: quests ? quests.view() : null, prompt: promptView.view(), notices: noticeLog.view(), worldFile: files.view(), roster: workshop.roster(), focus, now: now() });
        if (worlds.draw(el, route.level === 'worlds' ? { list: store.list(), ui, now: now(), html } : null)) return;    // the Worlds screen keeps its row of spheres between draws
        const scroll = el.scrollTop;
        const panels = keepScroll(el);    // panels that scroll on their own (the Lorebooks tab) stay where they were
        el.innerHTML = html();
        el.scrollTop = scroll;
        panels();
        const focus = el.querySelector('[autofocus]');
        if (focus) focus.focus();
    }

    const LIBRARY_LEVELS = ['characters', 'character', 'stats'];

    /** Whether a form on the screen is still as it was drawn: nothing was picked or typed in it since. */
    function untouched(selector) {
        const top = root();
        const form = top && top.querySelector(selector);
        if (!form) return false;
        return [...form.elements].every(el => (el.tagName === 'SELECT' ? [...el.options].every(o => o.selected === o.defaultSelected) : typeof el.defaultValue !== 'string' || el.value === el.defaultValue));
    }

    async function go(next) {
        if (next.level === 'chapter') { await showChapter(next); return; }
        if (next.level === CHAT_LEVEL) { if (inPlay()) await showCurrent(); else await showChat(); return; }    // the chat SillyTavern has open, whichever kind it is
        const mine = ++trip;
        if (adopt.owns(next.level) && !adopt.owns(route.level)) aside = { route, open: shell.isOpen() };
        workshop.leaving(route, next);    // the Characters list keeps its place while a character is looked at
        route = next;
        stale = false;
        reading = null;
        ui = { ...BLANK_UI };
        if (!lore.owns(route.level)) lore.left();    // leaving the Lorebooks tab
        memo.entered(route);    // a character's Memory tab reads their memory; any other screen lets go of what was half done there
        if (quests) quests.left();
        if (!files.owns(route.level)) files.left();    // leaving a world's export or import
        const top = root();
        if (top) { top.scrollTop = 0; top.classList.remove('dwe-opening'); }    // a chapter still being opened no longer holds the screen: this press overtook it
        if (route.level === 'worlds') { world = null; draw(); if (store.refresh) store.refresh().then((changed) => { if (changed && mine === trip) draw(); }, () => {}); return; }    // a world made or deleted on another device shows
        if (route.level === 'settings') { draw(); if (settings) settings.entered(() => { if (route.level === 'settings') draw(); }, sectionOf(route)); return; }    // a section's page asks only after its own, and an answer that comes once Settings was left draws nothing (src/settings.js)
        if (lore.owns(route.level)) {
            const ready = lore.entered(route);
            draw();
            await ready;
            draw();
            return;
        }
        if (adopt.owns(route.level)) { await adopt.entered(); return; }
        if (promptView.owns(route.level)) { promptView.entered(); draw(); return; }
        if (noticeLog.owns(route.level)) { noticeLog.entered(); draw(); return; }
        if (files.owns(route.level)) { await files.entered(route); return; }
        if (fromDes.owns(route.level)) { draw(); await fromDes.entered(); return; }
        lore.ensureIndex();    // the other screens name the books they link to
        if (LIBRARY_LEVELS.includes(route.level)) {
            if (!library) { draw(); await loadLibrary(); if (mine !== trip) return; }
            workshop.entered(route);
            draw();
            workshop.arrived(route);
            // A character's Voice tab lists the voices of the person's ElevenLabs account, which may only now be asked for. They are put in when they
            // arrive, unless something was already picked or typed there: a redraw would lose it, and Save draws the tab again anyway.
            if (voices && route.level === 'character' && route.tab === 'voice') voices.entered(() => { if (mine === trip && untouched('.dwe-voice-tab')) draw(); });
            const fresh = await versions.entered(next);    // the campaigns a version can be for, once the worlds are read
            if (mine !== trip) return;
            if (fresh && route.level !== 'characters') { workshop.entered(route); draw(); }
            else if (fresh) workshop.placed();    // the list of tiles is not drawn a second time: only its "where" choice is put in
            return;
        }
        if (!world || world.id !== route.worldId) {
            world = null;
            draw();
            try {
                const loaded = await store.load(next.worldId);
                if (mine !== trip) return;    // another button was pressed meanwhile: this world must not be drawn under that screen
                world = loaded;
                if (!world) ui.error = 'This world\'s file could not be read. It may have been moved or deleted.';
            } catch (err) {
                log.error('[Dooms World Engine] loading a world failed', err);
                if (mine !== trip) return;
                ui.error = 'This world could not be loaded. Check the connection to SillyTavern and try again.';
            }
        } else {
            const fresh = await latest(world);    // a chapter being played saves when it was last played, away from these screens
            if (mine !== trip) return;
            world = fresh;
        }
        if (route.level === 'story' && !library) { draw(); await loadLibrary(); if (mine !== trip) return; }
        draw();
    }

    /** The world as the store holds it now, or the copy given when it can't be had. */
    async function latest(copy) {
        try { return (await store.load(copy.id)) || copy; } catch { return copy; }
    }

    async function loadLibrary() {
        try { library = await characters.load(); return true; } catch (err) {
            log.error('[Dooms World Engine] loading the character library failed', err);
            ui.error = 'The character library could not be loaded. Nothing was changed; try again.';
            return false;
        }
    }

    /** Runs a change to the world, the list or the library, saves it, and redraws. Answers whether it worked. */
    async function change(fn, failMessage = 'That change could not be saved. Nothing was lost; try again.') {
        if (busy) return false;
        busy = true;
        let ok = true;
        try {
            await fn();
            ui = { ...BLANK_UI };
        } catch (err) {
            ok = false;
            log.error('[Dooms World Engine] saving failed', err);
            ui = { ...BLANK_UI, error: err && err.pictureError ? 'That picture could not be read. Try a PNG, JPEG or WebP file.' : err && err.said ? err.message : failMessage };    // `said`: a refusal already worded for the person (src/lorebookStore.js)
        } finally {
            busy = false;
            draw();
        }
        return ok;
    }

    const workshop = makeWorkshop({
        root,
        library: () => library,
        setLibrary(next) { library = next; },
        setUi(patch) { ui = { ...ui, ...patch }; draw(); },
        draw,
        change,
        go: (next) => go(next),
        route: () => route,
    }, { characters, readPicture: readPortrait, campaigns: { known: () => versions.view().places }, accountVoices: () => (voices ? voices.refs() : []), images, gone: (id) => { if (memories) memories.remove(id).catch(err => log.warn('[Dooms World Engine] a deleted character\'s memory was not removed', err)); }, now, log });

    const versions = makeVersionActions({
        library: () => library,
        setLibrary(next) { library = next; },
        setUi(patch) { ui = { ...ui, ...patch }; draw(); },
        showUi(patch) { ui = { ...BLANK_UI, ...patch }; draw(); },
        change,
        go: (next) => go(next),
        route: () => route,
    }, { store, characters, now, log });

    // The old lorebooks were moved to SillyTavern, which turned links from ids into names in every world and
    // character: the copies held here follow, so a later save from a screen can't put an id back.
    if (loreMove) loreMove.onChange(() => { if (world) worldChanged(world.id); if (library) characters.load().then((fresh) => { library = fresh; }, () => {}); });

    const lore = makeLorebookActions({
        root,
        setUi(patch) { ui = { ...ui, ...patch }; draw(); },
        draw,
        change,
        go: (next) => go(next),
        route: () => route,
        world: () => world,
        setWorld(next) { world = next; },
        herePath: () => herePath(),
        library: () => library,
        setLibrary(next) { library = next; },
    }, { books: lorebooks, worlds: store, characters, move: loreMove, feeds: loreFeeds, now, log });

    const worlds = makeWorldsView({ change, go: (next) => go(next) }, { store, now });
    const campaigns = makeCampaignActions({
        world: () => world,
        setWorld(next) { world = next; },
        setUi(patch) { ui = { ...ui, ...patch }; draw(); },
        openUi(patch) { ui = { ...BLANK_UI, ...patch }; draw(); },
        change,
    }, { worlds: store, now });
    const chapterList = makeChapterListActions({
        world: () => world,
        setWorld(next) { world = next; },
        showUi(patch) { ui = { ...BLANK_UI, ...patch }; draw(); },
        change,
        endInside(id) { if (handoff) handoff.openSoon(id); enterChapter(id); },    // Finish on the list, with a note: End chapter in the chapter itself
    }, { store, play, now, log });
    // Scene Zero intros: a campaign's list of them, the new story form, a story's own (src/openingScreens.js).
    const openings = makeOpeningActions({
        world: () => world,
        setWorld(next) { world = next; },
        route: () => route,
        showUi(patch) { ui = { ...BLANK_UI, ...patch }; draw(); },
        change,
        needLibrary: async () => !!library || loadLibrary(),
        library: () => library,
        begin: (campaignId, start, form) => launch({ level: 'story', worldId: route.worldId, campaignId, storyId: '' }, start, form),
    }, { store, now, log, ...(intros || {}), carry: handoff ? (args) => handoff.bridge(args) : null });
    const adopt = makeAdoptActions({ draw, go: (next) => go(next), close: () => leaveAdopt() }, { store, characters, play, openChat, log });
    const promptView = makePromptViewActions({ draw, go: (next) => go(next), route: () => route }, { pipe: prompts, copy, now, log });
    const noticeLog = makeNoticeLogActions({ draw, go: (next) => go(next), route: () => route }, { notices, copy, now, log });    // the notification log (src/noticeLog.js)
    const memo = makeMemoryActions({ draw, route: () => route, isOpen: () => shell.isOpen(), typing: () => typing() }, { memory, memories, store, now, log });

    /** Whether something is being typed on the screen right now: a redraw would take the box away. */
    function typing() {
        const el = root();
        const at = el && el.ownerDocument ? el.ownerDocument.activeElement : null;
        if (!at || !el.contains(at)) return false;
        return at.tagName === 'TEXTAREA' || at.tagName === 'SELECT' || (at.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'file'].includes(at.type));
    }

    /**
     * A world was changed away from these screens (memory attached a story's
     * Canon lorebook): the copy held here follows, so a later save from a
     * screen can't undo it. The screen is drawn again unless a form is open on it.
     */
    async function worldChanged(id) {
        if (!world || world.id !== id) return;
        const fresh = await latest(world);
        if (!world || world.id !== id) return;
        world = fresh;
        if (shell.isOpen() && ['world', 'campaign', 'story'].includes(route.level) && JSON.stringify(ui) === JSON.stringify(BLANK_UI) && !typing()) draw();
    }

    /**
     * Another device may have saved meanwhile (the page was hidden, or the
     * app is opened again): the list of worlds, the library and the world
     * held here are read again, and the screen is drawn again where it shows
     * them and nothing is half done on it. A save merges anyway
     * (src/saveMerge.js); this is so the screens show what is there.
     */
    async function outsideChanged() {
        let again = false;
        const at = route;
        if (store.refresh) { try { again = (await store.refresh()) && at.level === 'worlds'; } catch { /* the list stays as it was */ } }
        if (library) {
            try {
                const fresh = await characters.load();
                if (fresh && fresh !== library) { library = fresh; again = again || at.level === 'characters' || at.level === 'story'; }
            } catch { /* the copy held here stays */ }
        }
        if (world) {
            const held = world;
            const fresh = await latest(held);
            if (world === held && fresh && fresh !== held && fresh.id === held.id) { world = fresh; again = again || ['world', 'campaign', 'story'].includes(at.level); }
        }
        if (again && route === at && shell.isOpen() && !busy && JSON.stringify(ui) === JSON.stringify(BLANK_UI) && !typing()) draw();
    }

    /**
     * "Cancel" on the chat-to-chapter screen: back to the screen it was opened from. When that was SillyTavern's
     * own screen, which had been asked for, it is put back and kept, as it was before the visit.
     */
    function leaveAdopt() {
        if (aside && aside.open) go(aside.route);
        else if (ownScreen) ownScreen();
        else shell.hide();
    }

    /**
     * ✕ and Escape on a screen of ours: back to the chat SillyTavern has open, in Doom Scroll. With none open (or
     * one Doom Scroll can't show), the app is put away: SillyTavern's own screen is where the next chat is picked.
     */
    function leave() {
        if (inPlay() || chatOpen()) showCurrent();
        else shell.hide();
    }

    /**
     * The app was put away. The chat-to-chapter screen is a visit, not a
     * place to come back to: the app opens next where it was before that
     * screen (a chapter's story, since opening the app never opens a chat by itself).
     */
    function onClosed() {
        if (chapter) chapter.unmount();
        if (!adopt.owns(route.level)) return;
        const back = aside ? aside.route : { level: 'worlds' };
        route = back.level === 'chapter' ? storyOf(back) : back;
        aside = null;
        reading = null;
        ui = { ...BLANK_UI };
        stale = true;
    }

    const files = makeWorldFileActions({
        draw,
        route: () => route,
        setLibrary(next) { library = next; },
        booksChanged: () => lore.forget(),
        settle: () => lore.settled(),
    }, { store, characters, lorebooks, ...(worldFiles || {}), openChat, now, log });

    // "Copy from DES": one screen that brings over everything DES holds (src/desCopyScreens.js). Lorebooks are attached by name, and a story's Canon book is written through the same door memory uses.
    const fromDes = makeDesCopyActions({
        draw,
        route: () => route,
        setLibrary(next) { library = next; },
        worldsChanged(ids) { for (const id of ids || []) worldChanged(id); },
    }, { source: des, store, characters, books: lorebooks ? lore.outside : null, memories, ...(desCopy || {}), now, log });

    /** The path model.js uses for an item on the current screen: [] world, [campaignId], [campaignId, storyId]. */
    const pathOf = (id) => (route.level === 'world' ? [id] : route.level === 'campaign' ? [route.campaignId, id] : []);

    async function add(name, kind = 'npc') {
        if (route.level === 'characters') { await workshop.add(name, kind); return; }
        await change(async () => {
            if (route.level === 'worlds') {
                const made = makeWorld(name, now());
                await store.save(made);
            } else if (route.level === 'world') {
                world = await store.save(addCampaign(world, name, now()).world);
            }
        });
    }

    async function renameItem(id, name) {
        await change(async () => {
            if (route.level === 'worlds') {
                const w = await store.load(id);
                if (w) await store.save(rename(w, [], name, now()));
            } else {
                world = await store.save(rename(world, pathOf(id), name, now()));
            }
        });
    }

    async function deleteItem(id) {
        await change(async () => {
            if (route.level === 'worlds') await store.remove(id);
            else world = await store.save(remove(world, pathOf(id), now()));
        });
    }

    /** The path setAbout uses for the level on screen. */
    const herePath = () => (route.level === 'campaign' ? [route.campaignId] : route.level === 'story' ? [route.campaignId, route.storyId] : []);

    async function saveAbout(about) {
        await change(async () => { world = await store.save(setAbout(world, herePath(), about, now())); });
    }

    async function openStart() {
        ui = { ...BLANK_UI, starting: true };
        if (!library) { draw(); await loadLibrary(); }
        draw();
    }

    /** Reads the start form, starts the chapter, and opens its chat. */
    async function startChapter(form) {
        if (busy) return;
        const data = new FormData(form);
        const draft = {
            title: String(data.get('title') || '').trim(),
            players: data.getAll('players').map(String),
            openingId: String(data.get('openingId') || PICK.own),
            opening: String(data.get('opening') || ''),
            keepOpening: data.get('keepOpening') != null,
        };
        const back = { starting: true, draft };
        const campaign = findCampaign(world, route.campaignId);
        const story = findStory(campaign, route.storyId);
        const pick = chosen(campaign, story, draft, { swipes: !!story && !story.chapters.length });    // one of the campaign's intros, all of them, the story's own, or what was typed (src/openings.js); on a story's first chapter the other intros come as swipes
        if (pick.error) { ui = { ...BLANK_UI, ...back, error: pick.error }; draw(); return; }
        const from = pick.carry ? carriedFrom(story) : null;    // carrying on from the last chapter's note: the new chapter keeps a copy to tell the narrator (src/handoffNote.js)
        if (pick.carry && !from) { ui = { ...BLANK_UI, ...back, error: 'The last chapter has no note to carry on from any more. Pick another way to begin.' }; draw(); return; }
        const text = pick.opening ? pick.opening.text : '';
        await launch(storyOf(route), {
            title: draft.title,
            playerIds: draft.players,
            opening: from && handoff ? handoff.opening(text, from.handoff) : text,
            carried: from ? { ...from.handoff, scene: '' } : null,
            more: (pick.rest || []).map(o => o.text),
            keepOpening: draft.openingId === PICK.own && draft.keepOpening,
        }, back);
    }

    /**
     * Starts a chapter and opens it in Doom Scroll. `from` is the story's
     * route. With `story` given ({ name, opening }), the story is made too,
     * in the campaign `from` names, and is saved in the same step as its
     * first chapter: a start that fails leaves no story behind. `form` is
     * the screen's state while it starts, so the form stays up as typed.
     */
    async function launch(from, { title = '', playerIds, opening, more = [], keepOpening = false, openingTitle = '', story = null, carried = null }, form) {
        if (busy) return;
        const stay = (error) => { ui = { ...BLANK_UI, ...form, error }; draw(); };
        if (!play) { stay(story ? 'A story can only be started inside SillyTavern.' : 'Chapters can only be started inside SillyTavern.'); return; }
        if (!playerIds.length) { stay('Pick at least one player character.'); return; }
        const mine = ++trip;
        busy = true;
        ui = { ...BLANK_UI, ...form, busy: true };
        draw();
        let made = null;
        let its = null;    // the world with the new chapter in it
        let at = from;     // the story it is started in, whatever is pressed while it starts
        try {
            let base = await latest(world);
            if (story) {
                const added = addStory(base, from.campaignId, story, now());
                if (!added) throw new Error('That campaign is no longer there');
                base = added.world;
                at = { ...from, storyId: added.story.id };
            }
            const r = await play.start(base, at.campaignId, at.storyId, { title, playerIds, opening, more, keepOpening, openingTitle, carried });
            its = r.world;
            made = r.chapter;
            await play.enter(its, made.id);
            busy = false;
            if (mine !== trip) return;    // they went elsewhere while it started: the chapter is in its story's list, open
            world = its;
            ui = { ...BLANK_UI };
            if (chapter) { route = { ...at, level: 'chapter', chapterId: made.id }; stale = false; reading = null; draw(); } else shell.hide();
        } catch (err) {
            busy = false;
            log.error('[Dooms World Engine] starting a chapter failed', err);
            if (mine !== trip) return;
            if (its) world = its;
            if (!made) { stay(story ? 'The story could not be started. Nothing was saved; try again.' : 'The chapter could not be started. Nothing was saved; try again.'); return; }
            if (story) { route = at; stale = false; reading = null; }    // the story was made with its chapter: its own screen is where the chapter is one tap away
            ui = { ...BLANK_UI, error: 'The chapter was made, but its chat could not be opened. Tap it below to try again.' };
            draw();
        }
    }

    /**
     * Shows a chapter in the chapter view. `next` is the chapter's route.
     * The open chapter's chat is opened in SillyTavern, to be played. A
     * finished one is read from its file and never opened there.
     */
    async function showChapter(next) {
        if (busy) return;
        if (!play) { ui = { ...BLANK_UI, error: 'Chapters can only be opened inside SillyTavern.' }; draw(); return; }
        const mine = ++trip;
        busy = true;
        let opened = false;
        let source = null;
        let its = null;    // the chapter's world, once read
        const el = root();
        if (el) el.classList.add('dwe-opening');    // a long chat takes SillyTavern a moment to read: show that the tap was taken
        try {
            its = !world || world.id !== next.worldId ? await store.load(next.worldId) : await latest(world);
            if (!its) throw new Error('That world could not be read');
            const where = locateChapter(its, next.chapterId);
            if (where && where.chapter.status !== 'open' && chapter) source = await play.read(its, next.chapterId);
            else await play.enter(its, next.chapterId);
            opened = true;
        } catch (err) {
            log.error('[Dooms World Engine] opening a chapter failed', err);
        } finally {
            busy = false;
            if (el) el.classList.remove('dwe-opening');
        }
        if (mine !== trip) return;    // another button was pressed while the chat was read: that screen stays up
        if (its) world = its;
        if (opened && chapter) {
            route = { ...storyOf(next), level: 'chapter', chapterId: next.chapterId };
            stale = false;
            reading = source ? { chapterId: next.chapterId, source } : null;
            ui = { ...BLANK_UI };
            draw();
            return;
        }
        if (opened) { ui = { ...BLANK_UI }; shell.hide(); return; }
        if (route.level !== 'story' || route.storyId !== next.storyId) await go(its ? storyOf(next) : { level: 'worlds' });
        ui = { ...BLANK_UI, error: 'That chapter\'s chat could not be opened. It may have been deleted in SillyTavern.' };
        draw();
    }

    const enterChapter = (id) => showChapter({ ...storyOf(route), level: 'chapter', chapterId: id });

    /** The chapter in play, when there is a chapter view to show it in. */
    const inPlay = () => (play && chapter ? play.current() : null);

    /** The ordinary chat SillyTavern has open, as src/plainChat.js `castable` gives it, or null: no chat, or a chapter's. */
    function chatOpen() {
        if (!openChat) return null;
        try { return castable(openChat.now(), openChat.ref()); } catch (err) { log.warn('[Dooms World Engine] the open chat could not be read', err); return null; }
    }

    /**
     * Shows the ordinary chat SillyTavern has open in Doom Scroll, as it is:
     * not made a chapter, and nothing of ours written to it. With no such
     * chat open, the Worlds screen.
     */
    async function showChat() {
        if (!chapter || !chatOpen()) { await go({ level: 'worlds' }); return; }
        const mine = ++trip;    // a journey like any other: a slower one this overtook must not land on top of it
        route = { level: CHAT_LEVEL };
        stale = false;
        reading = null;
        ui = { ...BLANK_UI };
        lore.left();
        const top = root();
        if (top) top.classList.remove('dwe-opening');
        if (!library) {    // marked speakers are found among the characters
            fetchingChat = true;
            draw();
            try { await loadLibrary(); } finally { fetchingChat = false; }
        }
        if (mine === trip) draw();    // another button was pressed while the characters were read: that screen stays up
    }

    /**
     * Shows the chat SillyTavern has open now in Doom Scroll: the chapter in
     * play, or (unless `ordinary` is false) an ordinary chat as it is.
     * Unlike `showChapter` it never opens a chat: SillyTavern may be in the
     * middle of opening the next one (a pick in its recent chats opens the
     * card's latest chat first and the picked one after), and whichever it
     * has open is the one wanted. Answers whether one is up.
     */
    async function showCurrent({ ordinary = true } = {}) {
        const current = inPlay();
        if (current) {
            trip += 1;    // whatever was on its way to the screen gives way to the chat SillyTavern has just opened
            if (!world || world.id !== current.world.id) world = current.world;
            route = { level: 'chapter', worldId: current.world.id, campaignId: current.campaign.id, storyId: current.story.id, chapterId: current.chapter.id };
            stale = false;
            reading = null;
            ui = { ...BLANK_UI };
            lore.left();
            draw();
            return route.level === 'chapter';
        }
        if (!ordinary || !chatOpen()) return false;
        await showChat();
        return route.level === CHAT_LEVEL;
    }

    /** SillyTavern opened a chat while an ordinary one was up in Doom Scroll: the same one read again, another, a chapter, or none. */
    function chatChanged(current) {
        if (current) { showCurrent(); return; }
        if (chatOpen()) { draw(); chapter.renew(); return; }    // the same chat stays up as it is; another ordinary one takes its place
        shell.hide();    // none is open now, and SillyTavern's own screen is where the next one is picked
    }

    // SillyTavern opened a chat while the chapter view was up: the same chapter read again, another chapter, or none in play any more.
    if (play && chapter) {
        play.onChange((current) => {
            if (!shell.isOpen()) return;
            if (route.level === CHAT_LEVEL) { chatChanged(current); return; }
            if (route.level !== 'chapter' || reading) return;    // a chapter being read is not SillyTavern's chat: what it opens changes nothing here
            if (current && current.chapter.id === route.chapterId) chapter.renew();
            else if (current || chatOpen()) showCurrent();    // another chat is the one SillyTavern has open now, a chapter's or an ordinary one (picked in its own list, over Doom Scroll): that is the one to show
            else go(storyOf(route));
        });
    }
    shell.onClose(onClosed);
    if (shell.onEscape) {
        shell.onEscape(() => {
            if (inCastChat()) { if (chapter) chapter.escape(); return true; }    // Doom Scroll is where the chat is: Escape undoes the nearest thing in it and never puts it away
            leave();
            return true;
        });
    }

    function nameOf(id) {
        if (route.level === 'worlds') return (store.list().find(w => w.id === id) || {}).name || '';
        if (route.level === 'world') return (findCampaign(world, id) || {}).name || '';
        const c = findCampaign(world, route.campaignId);
        return ((c && c.stories.find(s => s.id === id)) || {}).name || '';
    }

    function onClick(e) {
        const btn = e.target.closest('[data-action]');
        if (!btn || btn.tagName === 'FORM') return;
        const id = btn.dataset.id || '';
        if (chapter && chapter.click(btn.dataset.action, btn)) return;
        if (worlds.click(btn.dataset.action, btn, e)) return;
        if (lore.held(btn, e)) { e.preventDefault(); return; }    // Shift or Ctrl on a lorebook's row ticks it in place of opening it
        switch (btn.dataset.action) {
            case 'close': leave(); break;
            case 'go': go(JSON.parse(btn.dataset.route)); break;
            case 'add-open': ui = { ...BLANK_UI, adding: btn.dataset.kind || true }; draw(); break;
            case 'add-cancel': case 'rename-cancel': case 'delete-no': ui = { ...BLANK_UI }; draw(); break;
            case 'rename-open': ui = { ...BLANK_UI, renaming: id }; draw(); break;
            case 'delete-ask': ui = { ...BLANK_UI, confirming: id }; draw(); break;
            case 'delete-yes': deleteItem(id); break;
            case 'about-open': ui = { ...BLANK_UI, editingAbout: true }; draw(); break;
            case 'about-cancel': case 'start-cancel': ui = { ...BLANK_UI }; draw(); break;
            case 'start-open': openStart(); break;
            case 'chapter-enter': enterChapter(id); break;
            default: if (!promptView.click(btn.dataset.action) && !noticeLog.click(btn.dataset.action) && !(quests && quests.click(btn.dataset.action, btn)) && !adopt.click(btn.dataset.action) && !files.click(btn.dataset.action, btn) && !fromDes.click(btn.dataset.action) && !campaigns.click(btn.dataset.action, btn) && !openings.click(btn.dataset.action, btn) && !chapterList.click(btn.dataset.action, btn) && !(settings && settings.click(btn.dataset.action, draw, btn)) && !versions.click(btn.dataset.action, btn) && !workshop.click(btn.dataset.action, btn) && !memo.click(btn.dataset.action, btn)) lore.click(btn.dataset.action, btn, e); break;
        }
    }

    function onSubmit(e) {
        const form = e.target.closest('form[data-action]');
        if (!form) return;
        e.preventDefault();
        if (chapter && chapter.submit(form.dataset.action, form)) return;
        if (form.dataset.action === 'about-save') { saveAbout(String(new FormData(form).get('about') || '')); return; }
        if (form.dataset.action === 'chapter-start') { startChapter(form); return; }
        if (quests && quests.submit(form.dataset.action, form)) return;
        if (settings && settings.submit && settings.submit(form.dataset.action, form, () => { if (route.level === 'settings') draw(); })) return;    // a key takes a moment to save: the answer is only drawn while Settings is still up
        if (adopt.submit(form.dataset.action, form)) return;
        if (files.submit(form.dataset.action, form)) return;
        if (fromDes.submit(form.dataset.action, form)) return;
        if (campaigns.submit(form.dataset.action, form)) return;
        if (openings.submit(form.dataset.action, form, e.submitter)) return;
        if (chapterList.submit(form.dataset.action, form)) return;
        if (versions.submit(form.dataset.action, form)) return;
        if (workshop.submit(form.dataset.action, form)) return;
        if (memo.submit(form.dataset.action, form)) return;
        if (lore.submit(form.dataset.action, form)) return;
        if (worlds.submit(form.dataset.action, form)) return;
        const name = String(new FormData(form).get('name') || '').trim();
        if (!name) return;
        if (form.dataset.action === 'add-save') add(name, String(new FormData(form).get('kind') || 'npc'));
        else if (form.dataset.action === 'rename-save') renameItem(form.dataset.id, name);
    }

    function onChange(e) {
        if (settings && settings.change && route.level === 'settings' && settings.change(e.target, draw)) return;
        if (worlds.change(e.target)) return;
        if (quests && quests.change(e.target)) return;
        if (adopt.change(e.target)) return;
        if (files.change(e.target)) return;
        if (fromDes.change(e.target)) return;
        const input = e.target.closest('input[type=file][data-action]');
        if (input) workshop.change(input);
        else if (lore.change(e.target)) return;
        else if (chapter && e.target.closest('input[data-action]')) chapter.change(e.target.closest('input[data-action]'));
    }

    /** Something was typed. Only the Lorebooks screens and the Characters list's find box act on that as it happens. */
    function onInput(e) {
        lore.input(e.target);
        workshop.input(e.target);
    }

    function onKey(e) {
        if (e.key === 'Enter' && openings.enter(e.target)) { e.preventDefault(); return; }    // Enter in a new story's name box moves on; it never starts the story
        if (e.key === 'Escape' && quests && e.target.closest && e.target.closest('.dwe-quest-form')) { e.preventDefault(); quests.click('quest-cancel', e.target); return; }
        if (e.key === 'Escape' && e.target.closest && e.target.closest('.dwe-add-form, .dwe-cform, .dwe-world-form, .dwe-intro-form')) {
            e.preventDefault();
            ui = { ...BLANK_UI };
            draw();
        }
    }

    /** A form or a question that Escape would put away is up on the screen. */
    const formOpen = () => !!(ui.adding || ui.renaming || ui.confirming || ui.editingAbout || ui.starting || ui.campaignForm);

    /**
     * The phone's Back (src/phoneBack.js), with the app up: closes what is open, else goes up one level, as the
     * screen's crumbs do. False at the top (Worlds), where there is nowhere further up.
     */
    function back() {
        if (!shell.isOpen()) return false;
        if (inCastChat()) {
            if (chapter && chapter.back()) return true;
        } else if (formOpen()) {
            ui = { ...BLANK_UI };
            draw();
            return true;
        }
        // The chat is where Back leads (Dazia, 22 Dec 2026: "we actually need that to go back to the main chat", "Like our chat not st chat"):
        // from Doom Scroll itself there is nowhere further in the app, and from any other screen it is the one step back while a chat is open.
        const live = inPlay() || chatOpen();
        if (inCastChat() && !reading) return false;
        const up = upOf(route);
        if (up === 'aside') { leaveAdopt(); return true; }
        if (live) { showCurrent(); return true; }
        if (!up) return false;
        if (up === 'chat') { go({ level: 'worlds' }); return true; }
        go(up);
        return true;
    }

    function open() {
        const el = shell.show();
        if (!el.dataset.wired) {
            el.addEventListener('click', onClick);
            el.addEventListener('submit', onSubmit);
            el.addEventListener('keydown', onKey);
            el.addEventListener('change', onChange);
            el.addEventListener('input', onInput);
            el.dataset.wired = '1';
        }
        if (stale) go(route); else draw();
        outsideChanged();    // another device may have saved since the app was last up
    }

    return {
        open,
        go,
        /**
         * Brings the app up on the chat SillyTavern has open (a chat opening
         * straight in Doom Scroll: src/opensIn.js): the chapter in play, or,
         * where `ordinary` allows, an ordinary chat as it is. The view is
         * got ready first, so the screen the app was left on doesn't flash
         * by. The app stays down when there is no such chat, and which chat
         * SillyTavern has open is never changed from here.
         */
        async showOpenChat({ ordinary = true } = {}) {
            if (await showCurrent({ ordinary }) && !shell.isOpen()) open();
        },
        state: () => ({ route, ui, world, nameOf }),
        back,
        /** The lorebooks, for a writer outside the screens (src/lorebookActions.js `outside`). */
        books: lore.outside,
        worldChanged,
        /** The page was hidden and is shown again: what another device saved meanwhile is read (index.js, on `visibilitychange`). */
        outsideChanged,
        /** Draws the screen that is up again, after something away from it changed what it shows. */
        redraw: draw,
        /** The world the screens hold, saved anew by another part of the app (src/questActions.js): the screens take the new copy. */
        setWorld(next) { if (world && next && world.id === next.id) world = next; },
        /** The character library, saved anew by another part of the app (src/imageActions.js, the LoRAs DES keeps): the screens take the new copy, where they hold one. */
        setLibrary(next) { if (library && next) library = next; },
    };
}
