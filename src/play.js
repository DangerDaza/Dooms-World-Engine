/**
 * Playing chapters: starting one, entering one, and keeping SillyTavern
 * set up for the chapter that's open (its prompts and the player's name).
 */

import { addChapter, setChapter, saveOpening, findCampaign, findStory, locateChapter } from './model.js';
import { findCharacter } from './library.js';
import { chatFileName, chapterRef } from './chapters.js';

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
 */
export function makePlay({ store, characters, st, nameBefore, backButton = { show() {}, hide() {} }, now = () => Date.now(), log = console }) {
    let current = null;    // { world, campaign, story, chapter, players } for the open chat, or null

    async function playOf(ref) {
        const world = await store.load(ref.worldId);
        const where = world && locateChapter(world, ref.chapterId);
        if (!where) return null;
        const library = await characters.load();
        const players = where.chapter.players.map(id => findCharacter(library, id)).filter(Boolean);
        return { world, ...where, players };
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
    }

    return {
        sync,
        current: () => current,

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

        /** Opens a chapter's chat; sync() then sets the prompts and the name. */
        async enter(world, chapterId) {
            const where = locateChapter(world, chapterId);
            if (!where || !where.chapter.chat) throw new Error('That chapter has no chat');
            await st.openChat(where.chapter.chat);
        },
    };
}
