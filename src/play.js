/**
 * Playing chapters: starting one, entering one, and keeping SillyTavern
 * set up for the chapter that's open (its prompts and the player's name).
 */

import { addChapter, setChapter, saveOpening, findCampaign, findStory, locateChapter } from './model.js';
import { findCharacter } from './library.js';
import { chatFileName, chapterRef } from './chapters.js';
import { normalizeMarking } from './speech.js';
import { makePresence } from './cast.js';

/** "Jack", "Jack and Eli", "Jack, Eli and Roxy". */
export function joinNames(names) {
    const list = names.filter(Boolean);
    if (list.length <= 1) return list[0] || '';
    return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/**
 * @param {object} deps
 * @param {object} deps.store       worlds
 * @param {object} deps.characters  the character library
 * @param {object} deps.st          src/sillytavern.js
 * @param {{ get(): string, set(name: string): void }} deps.nameBefore  the user's own name, kept while a chapter has it
 * @param {{ show(ref): void, hide(): void }} [deps.backButton]
 * @param {{ get(): string, set(v: string): void }} [deps.marking]  how replies mark who is speaking: 'names' or 'colours' (src/speech.js)
 */
export function makePlay({ store, characters, st, nameBefore, backButton = { show() {}, hide() {} }, marking = { get: () => 'names', set() {} }, now = () => Date.now(), log = console }) {
    /**
     * The chapter in play, for the open chat, or null:
     * { world, campaign, story, chapter, players, library, marking, present }.
     * `present` (the library characters the chapter's text has named) is only
     * worked out when speakers are marked by colour, which is all it is for.
     */
    let current = null;
    const listeners = [];
    const presence = makePresence();
    const sameRef = (a, b) => !!a && !!b && a.worldId === b.worldId && a.chapterId === b.chapterId;

    async function playOf(ref) {
        const world = await store.load(ref.worldId);
        const where = world && locateChapter(world, ref.chapterId);
        if (!where) return null;
        const library = await characters.load();
        const players = where.chapter.players.map(id => findCharacter(library, id)).filter(Boolean);
        const how = normalizeMarking(marking.get());
        const play = { world, ...where, players, library, marking: how, present: [] };
        play.present = presentIn(play);
        return play;
    }

    /** The library characters a chapter's descriptions and chat have named. Only worked out when speakers are marked by colour. */
    function presentIn(play) {
        if (!play || play.marking !== 'colours') return [];
        return presence(play.library, [play.world.about, play.campaign.about, play.story.about], st.chat ? st.chat.messages() : []);
    }

    async function usePlayerName(players) {
        const name = joinNames(players.map(p => p.name));
        if (!name) return;
        if (!nameBefore.get()) nameBefore.set(st.userName() || '');
        await st.setUserName(name);
    }

    async function restoreName() {
        const before = nameBefore.get();
        if (!before) return;
        nameBefore.set('');
        await st.setUserName(before);
    }

    /** Called whenever SillyTavern opens a chat. */
    async function sync() {
        const ref = st.currentRef();
        try {
            current = ref ? await playOf(ref) : null;
        } catch (err) {
            log.error('[Dooms World Engine] reading the chapter failed', err);
            current = null;
        }
        st.applyPrompts(current);
        if (current) { await usePlayerName(current.players); backButton.show(ref); } else { await restoreName(); backButton.hide(); }
        for (const fn of listeners) { try { fn(current, ref); } catch (err) { log.error('[Dooms World Engine] after a chat change', err); } }
    }

    return {
        sync,
        current: () => current,
        /** Who the chapter's text has named, as of now (cheap to ask again: only new or changed messages are read). */
        present: () => presentIn(current),
        /** The chapter the open chat belongs to (ids only), or null. */
        currentRef: () => st.currentRef(),
        /** Calls fn(current, ref) each time SillyTavern has opened a chat and it has been read. */
        onChange(fn) { listeners.push(fn); },

        /** Switches how replies mark who is speaking, from the next reply on. */
        async setMarking(value) {
            marking.set(normalizeMarking(value));
            const ref = st.currentRef();
            if (!ref) return;
            try { current = await playOf(ref); } catch (err) { log.warn('[Dooms World Engine] chapter not re-read', err); }
            st.applyPrompts(current);
        },

        /** Re-reads the chapter before each reply, so edits to descriptions apply at once. */
        async beforeGeneration() {
            const ref = st.currentRef();
            if (!ref) { st.applyPrompts(null); return; }
            try { current = await playOf(ref); } catch (err) { log.warn('[Dooms World Engine] chapter not re-read', err); }
            st.applyPrompts(current);
        },

        /**
         * Starts a chapter: records it, writes its chat with the opening,
         * and saves the opening for reuse when asked. Returns the saved world
         * and the chapter.
         */
        async start(world, campaignId, storyId, { title, playerIds, opening, keepOpening = false, openingTitle = '' }) {
            const story = findStory(findCampaign(world, campaignId), storyId);
            if (!story) throw new Error('That story is no longer there');
            const library = await characters.load();
            const players = playerIds.map(id => findCharacter(library, id)).filter(Boolean);
            if (!players.length) throw new Error('Pick at least one player character');
            const made = addChapter(world, campaignId, storyId, { title, players: players.map(p => p.id) }, now());
            const fileName = chatFileName(title || `Chapter ${story.chapters.length + 1}`, made.chapter.id);
            let next = setChapter(made.world, made.chapter.id, { chat: fileName }, now());
            if (keepOpening && String(opening || '').trim()) next = saveOpening(next, { title: openingTitle || title, text: opening }, now()).world;
            await st.createChat({ fileName, userName: joinNames(players.map(p => p.name)), opening, ref: chapterRef(world.id, campaignId, storyId, made.chapter.id) });
            const saved = await store.save(next);
            return { world: saved, chapter: locateChapter(saved, made.chapter.id).chapter };
        },

        /** Opens a chapter's chat; sync() then sets the prompts and the name. A chapter whose chat is the one open is entered as it stands. */
        async enter(world, chapterId) {
            const where = locateChapter(world, chapterId);
            if (!where || !where.chapter.chat) throw new Error('That chapter has no chat');
            const here = () => !!current && current.chapter.id === chapterId && sameRef(st.currentRef(), { worldId: world.id, chapterId });
            if (here()) return;
            await st.openChat(where.chapter.chat);
            if (!here()) await sync();    // SillyTavern waits for sync() itself when it opens a chat; this is for when it didn't
            if (!here()) throw new Error('SillyTavern opened a different chat');
        },
    };
}
