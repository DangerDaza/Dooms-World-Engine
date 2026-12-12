/**
 * What the "Make this chat a chapter" screen does: reads which chat is
 * open, lists the stories it can go in, and makes the copy a chapter.
 * The chat SillyTavern has open is only read, never written.
 *
 * Gets a small `host` from src/app.js and an `openChat` from index.js:
 *     openChat.now()   { key, name, who, messages, group } (st.chatNow())
 *     openChat.ref()   the chapter the open chat belongs to, or null (st.currentRef())
 *     openChat.busy()  whether a reply is being written in it
 */

import { adoptable, copyMessages, placesIn, parsePlace, findPlace } from './adoptChat.js';
import { ADOPT_LEVEL } from './adoptScreens.js';
import { findCampaign, findStory } from './model.js';

/**
 * @param {object} host
 * @param {() => void} host.draw
 * @param {(route: object) => Promise<void>} host.go
 * @param {() => void} host.close   back to SillyTavern
 * @param {object} deps
 */
export function makeAdoptActions(host, { store, characters, play = null, openChat = null, log = console }) {
    let state = blank();
    let busy = false;

    function blank() {
        return { source: null, groups: null, library: null, draft: null, busy: false, error: '' };
    }

    /** The open chat, if it can be made a chapter now. */
    function sourceNow() {
        if (!openChat) return null;
        try { return adoptable(openChat.now(), openChat.ref()); } catch (err) { log.warn('[Dooms World Engine] the open chat could not be read', err); return null; }
    }

    /** Every world that can be read, for the list of stories. One that can't be read is left out, not guessed at. */
    async function loadWorlds() {
        const out = [];
        for (const entry of store.list()) {
            try { out.push(await store.load(entry.id)); } catch (err) { log.warn('[Dooms World Engine] a world could not be read', err); }
        }
        return out.filter(Boolean);
    }

    function draftOf(form) {
        const data = new FormData(form);
        return {
            place: String(data.get('place') || ''),
            title: String(data.get('title') || '').trim(),
            players: data.getAll('players').map(String),
        };
    }

    async function save(form) {
        if (busy) return;
        const draft = draftOf(form);
        const stay = (error) => { state = { ...state, draft, busy: false, error }; host.draw(); };
        if (!play || !openChat) { stay('A chat can only be made a chapter inside SillyTavern.'); return; }
        const place = parsePlace(draft.place);
        if (!findPlace(state.groups || [], place)) { stay('Pick the story to put it in.'); return; }
        if (!draft.players.length) { stay('Pick at least one player character.'); return; }
        const now = sourceNow();
        if (!now || !state.source || now.key !== state.source.key) { stay('SillyTavern has a different chat open now. Open the chat you want in SillyTavern, then pick "Make this chat a chapter" from the D button again.'); return; }
        if (openChat.busy()) { stay('A reply is being written in that chat. Wait for it to finish, then try again.'); return; }
        busy = true;
        state = { ...state, draft, busy: true, error: '' };
        host.draw();
        let made = null;
        try {
            const messages = copyMessages(openChat.now().messages);
            const world = await store.load(place.worldId);
            if (!world || !findStory(findCampaign(world, place.campaignId), place.storyId)) throw new Error('That story is no longer there');
            made = await play.adopt(world, place.campaignId, place.storyId, { title: draft.title, playerIds: draft.players, messages });
        } catch (err) {
            busy = false;
            log.error('[Dooms World Engine] making the chat a chapter failed', err);
            stay('The chat could not be made a chapter. Nothing was saved and your chat is unchanged; try again.');
            return;
        }
        busy = false;
        state = blank();
        await host.go({ level: 'chapter', worldId: made.world.id, campaignId: place.campaignId, storyId: place.storyId, chapterId: made.chapter.id });
    }

    return {
        owns: (level) => level === ADOPT_LEVEL,

        /** The screen was opened: reads which chat is open, then the worlds and the characters. */
        async entered() {
            state = { ...blank(), source: sourceNow() };
            host.draw();
            if (!state.source) return;
            try {
                const [worlds, library] = await Promise.all([loadWorlds(), characters.load()]);
                state = { ...state, groups: placesIn(worlds), library };
            } catch (err) {
                log.error('[Dooms World Engine] loading worlds or characters failed', err);
                state = { ...state, error: 'The worlds or the characters could not be loaded. Nothing was changed; try again.' };
            }
            host.draw();
        },

        view: () => state,

        click(action) {
            if (action !== 'adopt-cancel') return false;
            state = blank();
            host.close();
            return true;
        },

        /** Picking another story redraws, so the note about the campaign's open chapter matches it. */
        change(target) {
            const select = target.closest && target.closest('select[data-action="adopt-place"]');
            if (!select || !select.form) return false;
            state = { ...state, draft: draftOf(select.form), error: '' };
            host.draw();
            return true;
        },

        submit(action, form) {
            if (action !== 'adopt-save') return false;
            save(form);
            return true;
        },
    };
}
