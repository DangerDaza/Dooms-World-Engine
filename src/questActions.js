/**
 * What the quest buttons do (src/questScreens.js draws them), in the two
 * places quests show: the "Quests" part of a story's screen, and the
 * chapter view's drawer. Also the cut to a quest, and offering what the
 * narrator pointed out.
 *
 * Every change is made to the story's quests as the store holds them
 * (`store.update`), never to a copy a screen happens to hold, and the
 * screens' copy of the world is brought up to date after it.
 *
 * Gets a small `host` from src/app.js, like src/workshop.js does. The
 * chapter view gets `tool` (the top of src/chapterView.js says what a tool
 * is), which is the only part of this file that touches the page: the
 * button in the chapter's header, the quests in the drawer the tools
 * share, and what the narrator pointed out above the message box.
 */

import { newId, locateChapter } from './model.js';
import {
    changeQuests, findQuest, openQuests, addQuest, editQuest, setMain, endQuest, reopenQuest, removeQuest, setNarrator,
    armCut, clearCut, cutOf, cutIsOver, suggestionsFrom, answerSuggestion,
} from './quests.js';
import { BLANK_QUEST_UI, QUEST_TOOL, questDrawer, questButton, offerBar } from './questScreens.js';

const NOT_SAVED = 'That change could not be saved. Nothing was lost; try again.';
const BUSY = 'A reply is still being written. Wait for it, or stop it, then cut to the quest.';
const NOT_CONNECTED = 'SillyTavern isn\'t connected to a model, so nobody can write the cut. Connect under its plug icon, then try again.';
/** After these, what the narrator pointed out may have changed. Not while a reply streams: its tag may be half written. */
const OFFERS_AFTER = ['CHAT_CHANGED', 'MESSAGE_RECEIVED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED', 'GENERATION_ENDED', 'GENERATION_STOPPED'];

/**
 * @param {object} host            from src/app.js
 * @param {() => object|null} host.world          the world the screens hold
 * @param {(world: object) => void} host.setWorld
 * @param {() => object} host.route               the screen that is up
 * @param {() => void} host.draw                  draws the screen again
 * @param {object} deps
 * @param {object} deps.store      worlds (src/store.js)
 * @param {object|null} [deps.play]  the chapter in play (src/play.js)
 * @param {object|null} [deps.chat]  SillyTavern's open chat (src/stChat.js): its messages, and asking for a reply
 */
export function makeQuestActions(host, { store, play = null, chat = null, now = () => Date.now(), log = console }) {
    let ui = { ...BLANK_QUEST_UI };
    let panel = null;    // while the chapter view is up: { frame, drawer, worldId, storyId, chapterId, reading, story, open }

    // ─── Where we are ───────────────────────────────────────────────────────

    /** The story whose quests are on screen: { worldId, storyId, chapterId } ('' when no chapter is being played), or null. */
    function here() {
        if (panel) return { worldId: panel.worldId, storyId: panel.storyId, chapterId: panel.reading ? '' : panel.chapterId };
        const r = host.route();
        return r && r.level === 'story' ? { worldId: r.worldId, storyId: r.storyId, chapterId: '' } : null;
    }

    const storyIn = (world, storyId) => {
        for (const c of world ? world.campaigns : []) { const s = c.stories.find(x => x.id === storyId); if (s) return s; }
        return null;
    };

    const messages = () => (chat ? chat.messages() : []);
    const offers = () => (panel && !panel.reading && panel.story ? suggestionsFrom(panel.story.quests, messages()) : []);

    // ─── Drawing ────────────────────────────────────────────────────────────

    /**
     * Brings the chapter view's quest parts up to date: the button, the
     * drawer when the quests have it, what the narrator pointed out.
     * `gently` is for a change that came from the chat and not from a
     * press: a form someone is typing in is then left as it is.
     */
    function drawChapter({ gently = false } = {}) {
        if (!panel || !panel.story) return;
        const { frame, story, drawer } = panel;
        const offered = offers();
        const held = heldIn(frame);
        const button = frame.querySelector('.dwe-quest-button');
        if (button) button.outerHTML = questButton(story.quests, { open: panel.open, offers: offered.length });
        const body = panel.open && drawer ? drawer.open(QUEST_TOOL, 'Quests') : null;
        if (body && !(gently && body.querySelector('form'))) {    // typed words are worth more than a list that is a moment behind; the next press draws it
            const scroll = body.scrollTop;
            body.innerHTML = questDrawer(story, ui, { chapterId: panel.chapterId, offers: offered, reading: panel.reading, now: now() });
            body.scrollTop = scroll;
        }
        // What the narrator pointed out also shows above the message box, so it is seen with the drawer shut.
        const bar = frame.querySelector('.dwe-quest-bar');
        const barHtml = panel.open ? '' : offerBar(offered);
        if (bar && !barHtml) bar.remove();
        else if (bar) { if (bar.dataset.keys !== keysOf(offered)) { bar.outerHTML = barHtml; stampBar(frame, offered); } } else if (barHtml) {
            const before = frame.querySelector('.dwe-ch-compose') || frame.querySelector('.dwe-ch-closed');
            if (before) before.insertAdjacentHTML('beforebegin', barHtml); else frame.insertAdjacentHTML('beforeend', barHtml);
            stampBar(frame, offered);
        }
        hold(frame, held);
    }

    const MINE = '.dwe-quest-drawer, .dwe-quest-button, .dwe-quest-bar';

    /** Which of the quests' buttons has the keyboard, before a redraw replaces it: { action, id, key }, or null. */
    function heldIn(frame) {
        const at = frame.ownerDocument.activeElement;
        if (!at || !at.dataset || !at.closest || !at.closest(MINE)) return null;
        return at.dataset.action ? { action: at.dataset.action, id: at.dataset.id || '', key: at.dataset.key || '' } : null;
    }

    /** After a redraw: a form that just opened gets the keyboard, otherwise the button that had it keeps it. */
    function hold(frame, held) {
        const doc = frame.ownerDocument;
        const at = doc.activeElement;
        const first = frame.querySelector('.dwe-quest-drawer [autofocus]');
        if (first) { if (at !== first && !(at && at.closest && at.closest('.dwe-quest-form'))) first.focus(); return; }
        if (!held || (at && at !== doc.body)) return;    // the keyboard is somewhere already (the drawer itself, when it has just opened)
        const same = [...frame.querySelectorAll('.dwe-quest-drawer [data-action], .dwe-quest-button, .dwe-quest-bar [data-action]')]
            .find(b => b.dataset.action === held.action && (b.dataset.id || '') === held.id && (b.dataset.key || '') === held.key);
        if (same) same.focus({ preventScroll: true });
    }
    const keysOf = (list) => list.map(o => o.key).join('\n');
    const stampBar = (frame, list) => { const bar = frame.querySelector('.dwe-quest-bar'); if (bar) bar.dataset.keys = keysOf(list); };

    function draw() {
        if (panel) drawChapter(); else host.draw();
    }

    const show = (patch) => { ui = { ...BLANK_QUEST_UI, ended: ui.ended, ...patch }; draw(); };

    // ─── Saving ─────────────────────────────────────────────────────────────

    /**
     * Makes a change to the quests of the story on screen and saves it:
     * `change(quests)` answers the new quests, or the same for nothing to do.
     * Answers whether it was saved.
     */
    async function save(change, { then = {} } = {}) {
        const at = here();
        if (!at) return false;
        try {
            const next = await store.update(at.worldId, world => changeQuests(world, at.storyId, change, now()));
            if (!next) throw new Error('That world could not be read');
            taken(next);
            ui = { ...BLANK_QUEST_UI, ended: ui.ended, ...then };
            if (play && typeof play.refresh === 'function') play.refresh();    // the narrator is told the quests as they are now
            draw();
            return true;
        } catch (err) {
            log.error('[Dooms World Engine] saving a quest failed', err);
            ui = { ...ui, error: NOT_SAVED };
            draw();
            return false;
        }
    }

    /** The world as it was just saved: the screens' copy and the panel's story follow it. */
    function taken(world) {
        const shown = host.world();
        if (shown && shown.id === world.id) host.setWorld(world);
        if (panel && panel.worldId === world.id) panel.story = storyIn(world, panel.storyId) || panel.story;
    }

    // ─── The buttons ────────────────────────────────────────────────────────

    function saveForm(id, form) {
        const data = new FormData(form);
        const title = String(data.get('title') ?? '').replace(/\s+/g, ' ').trim();
        const details = String(data.get('details') ?? '');
        if (!title) return;
        const at = here();
        if (!id) {
            return save(quests => addQuest(quests, { id: newId('q'), title, details, main: data.get('main') != null, from: 'player', chapterId: at ? at.chapterId : '' }, now()).log);
        }
        return save(quests => {
            const old = findQuest(quests, id);
            if (!old) return quests;
            const edited = editQuest(quests, id, old.status === 'open' ? { title, details } : { title, details, outcome: String(data.get('outcome') ?? '') });
            return old.status === 'open' ? setMain(edited, id, data.get('main') != null) : edited;
        });
    }

    /** Cuts to a quest: notes the cut with the story, then asks for the reply with no message of the player's. */
    async function cut(id, when) {
        const at = here();
        if (!panel || panel.reading || !at || !at.chapterId || !chat) return;
        if (chat.busy()) { show({ cutting: id, error: BUSY }); return; }
        if (!chat.connected()) { show({ cutting: id, error: NOT_CONNECTED }); return; }
        const saved = await save(quests => armCut(quests, id, { chapterId: at.chapterId, at: messages().length, when }, now()));
        if (!saved || !panel || !cutOf(panel.story.quests, at.chapterId)) return;
        closePanel();    // so the reply is seen as it is written
        try { await chat.send(''); } catch (err) { log.error('[Dooms World Engine] the cut\'s reply could not be asked for', err); }
    }

    /** One of the narrator's suggestions answered: taken (`yes`) or turned down. */
    function answer(key, yes) {
        const offer = offers().find(o => o.key === key);
        if (!offer) { draw(); return; }
        const at = here();
        const chapterId = at ? at.chapterId : '';
        return save(quests => {
            let next = quests;
            if (yes && offer.kind === 'new') next = addQuest(next, { id: newId('q'), title: offer.title, main: !openQuests(next).length, from: 'narrator', chapterId }, now()).log;
            if (yes && offer.kind === 'done') next = endQuest(next, offer.questId, { status: 'done', chapterId }, now());
            return answerSuggestion(next, key);
        }, { then: { more: '' } });
    }

    function openPanel() {
        if (!panel || panel.open || !panel.drawer) return;
        panel.open = true;
        ui = { ...BLANK_QUEST_UI };
        drawChapter();
    }

    /** Shuts the drawer when the quests have it. The chapter view then tells the tool (`drawerClosed`), which tidies up. */
    function closePanel() {
        if (!panel || !panel.open) return false;
        panel.drawer.close();
        return true;
    }

    /** A button was pressed. Answers whether it was one of the quests'. */
    function click(action, btn) {
        if (!action.startsWith('quest-')) return false;
        const id = btn.dataset.id || '';
        switch (action) {
            case 'quest-panel': if (panel) { if (panel.open) closePanel(); else openPanel(); } break;
            case 'quest-add-open': show({ adding: true }); break;
            case 'quest-cancel': show({}); break;
            case 'quest-edit-open': show({ editing: id }); break;
            case 'quest-more': show({ more: ui.more === id ? '' : id }); break;
            case 'quest-ended': ui = { ...BLANK_QUEST_UI, ended: !ui.ended }; draw(); break;
            case 'quest-delete-ask': show({ confirming: id }); break;
            case 'quest-delete-yes': save(quests => removeQuest(quests, id)); break;
            case 'quest-done': save(quests => endQuest(quests, id, { status: 'done', chapterId: (here() || {}).chapterId || '' }, now())); break;
            case 'quest-drop': save(quests => endQuest(quests, id, { status: 'dropped', chapterId: (here() || {}).chapterId || '' }, now())); break;
            case 'quest-reopen': save(quests => reopenQuest(quests, id)); break;
            case 'quest-main': save(quests => setMain(quests, id, btn.dataset.on !== '0')); break;
            case 'quest-cut-open': show({ cutting: id }); break;
            case 'quest-cut-cancel': save(quests => clearCut(quests)); break;
            case 'quest-offer-yes': answer(btn.dataset.key || '', true); break;
            case 'quest-offer-no': answer(btn.dataset.key || '', false); break;
            default: return false;
        }
        return true;
    }

    /** A form was sent. Answers whether it was one of the quests'. */
    function submit(action, form) {
        const id = form.dataset.id || '';
        if (action === 'quest-save') { saveForm(id, form); return true; }
        if (action === 'quest-cut') { cut(id, String(new FormData(form).get('when') ?? '')); return true; }
        return false;
    }

    /** A box was ticked or cleared. Answers whether it was one of the quests'. */
    function change(input) {
        if (!input || !input.dataset || input.dataset.action !== 'quest-narrator') return false;
        const mode = input.checked ? 'suggest' : 'off';
        save(quests => setNarrator(quests, mode));
        return true;
    }

    // ─── The chapter in play ────────────────────────────────────────────────

    /** The quests of the story that holds the chapter in play, as the store has them: { worldId, storyId, chapterId, quests }, or null. */
    async function inPlay() {
        const ref = play ? play.currentRef() : null;
        if (!ref) return null;
        const world = await store.load(ref.worldId);
        const where = world ? locateChapter(world, ref.chapterId) : null;
        return where ? { worldId: ref.worldId, storyId: where.story.id, chapterId: ref.chapterId, quests: where.story.quests } : null;
    }

    async function endCut(at) {
        const next = await store.update(at.worldId, world => changeQuests(world, at.storyId, clearCut, now()));
        if (next) { taken(next); if (panel) drawChapter({ gently: true }); }
    }

    // ─── The chapter view's tool ────────────────────────────────────────────

    /** The story as the store holds it now, for the chapter view: what it was handed may be a moment old. */
    function reread(mine) {
        store.load(mine.worldId).then((world) => {
            if (panel !== mine || !world) return;
            const story = storyIn(world, mine.storyId);
            if (story && story !== mine.story) { mine.story = story; drawChapter({ gently: true }); }
        }).catch(err => log.warn('[Dooms World Engine] the story\'s quests were not re-read', err));
    }

    const tool = {
        name: QUEST_TOOL,

        /** The Quests button for the chapter's header. */
        headHtml: (current) => questButton(current.story.quests || null),

        /** The chapter view is up. `frame` is its element, `current` the chapter shown (src/play.js), `drawer` the one its tools share. */
        mount(frame, current, { reading = false, drawer = null } = {}) {
            ui = { ...BLANK_QUEST_UI };
            panel = { frame, drawer, worldId: current.world.id, storyId: current.story.id, chapterId: current.chapter.id, reading: !!reading, story: current.story, open: false };
            drawChapter();
            reread(panel);
        },

        /** The chapter in play was read again. */
        renew() { if (panel) reread(panel); },

        unmount() {
            panel = null;
            ui = { ...BLANK_QUEST_UI };
        },

        /** The drawer was closed while the quests had it: by its ✕, by Escape, by another tool taking it, or from here. */
        drawerClosed() {
            if (!panel) return;
            panel.open = false;
            ui = { ...BLANK_QUEST_UI };
            drawChapter();
        },

        /** The chat changed (SillyTavern's event name): what the narrator pointed out may have, too. */
        heard(what) { if (panel && !panel.reading && OFFERS_AFTER.includes(what)) drawChapter({ gently: true }); },

        click,
        submit,
        change,
        /** Escape shuts a form or a question of the quests' first. False: nothing of theirs to shut, and the chapter view shuts the drawer. */
        escape() {
            if (!panel || !panel.open) return false;
            if (ui.adding || ui.editing || ui.more || ui.confirming || ui.cutting) { show({}); return true; }
            return false;
        },
    };

    return {
        tool,
        click,
        submit,
        change,

        /** What a story's screen draws its quests with. */
        view: () => ui,

        /** The screens moved to another route: what the quests were asking is forgotten. */
        left() { if (!panel) ui = { ...BLANK_QUEST_UI }; },

        /**
         * A reply is about to be asked for (SillyTavern's GENERATION_STARTED,
         * with its own arguments). Ends a cut the story has moved past, before
         * the prompts are built. Must be heard before src/play.js hears the
         * same event.
         */
        async beforeGeneration(type, _options, dryRun) {
            if (dryRun) return;
            try {
                const at = await inPlay();
                const waiting = at && at.quests.cut;
                if (!waiting) return;
                if (waiting.chapterId === at.chapterId && !cutIsOver(waiting, type, messages().length)) return;
                await endCut(at);
            } catch (err) {
                log.warn('[Dooms World Engine] the cut was not ended', err);
            }
        },

        /**
         * The player sent a message (SillyTavern's MESSAGE_SENT): that ends a
         * cut. SillyTavern waits for this before it builds the prompt, so the
         * reply to that message no longer carries the cut.
         */
        async messageSent() {
            try {
                const at = await inPlay();
                if (!at || !at.quests.cut) return;
                await endCut(at);
                if (typeof play.beforeGeneration === 'function') await play.beforeGeneration();    // the prompts, without the cut
            } catch (err) {
                log.warn('[Dooms World Engine] the cut was not ended', err);
            }
        },
    };
}
