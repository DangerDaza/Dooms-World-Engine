/**
 * Making an ordinary SillyTavern chat into a chapter: what can be made one,
 * the places it can go, and the copy of its messages the chapter gets.
 * Pure: no SillyTavern, no page. src/adoptActions.js does the work.
 *
 * The chat itself is never changed. The chapter gets a copy of every
 * message (swipes, pictures and times included) in a new chat file on the
 * stage card, like any other chapter, with only Dooms World Engine's own
 * line in the file's header (`chat_metadata.dwe`). What the chat's header
 * held for SillyTavern or other extensions (an author's note, variables,
 * another extension's trackers) stays with the old chat.
 */

import { displayName, openChapterOf } from './model.js';

/**
 * The open chat as the D button and the screen need it, or null when there
 * is nothing that can be made a chapter: no chat, an empty one, or a
 * chat that is a chapter already.
 * @param {{ key: string, name?: string, who?: string, messages: object[], group?: boolean }|null} chat  from st.chatNow()
 * @param {object|null} ref  the chapter the open chat belongs to (st.currentRef()), or null
 */
export function adoptable(chat, ref) {
    if (!chat || !chat.key || ref) return null;
    const count = messagesOf(chat.messages).length;
    if (!count) return null;
    return { key: chat.key, name: String(chat.name || ''), who: String(chat.who || ''), count, group: !!chat.group };
}

/** The chat's messages that are messages (SillyTavern's list can hold odd entries after an extension's mistake). */
const messagesOf = (list) => (Array.isArray(list) ? list.filter(m => m && typeof m === 'object' && typeof m.mes === 'string') : []);

/**
 * A copy of the chat's messages for the chapter's file, so nothing done to
 * the chapter can reach the old chat, and nothing done later to the old
 * chat reaches the chapter.
 */
export function copyMessages(list) {
    return JSON.parse(JSON.stringify(messagesOf(list)));
}

/** A place's value in the screen's list, and back. */
export const placeValue = (p) => `${p.worldId}|${p.campaignId}|${p.storyId}`;
export function parsePlace(value) {
    const [worldId = '', campaignId = '', storyId = ''] = String(value || '').split('|');
    return worldId && campaignId && storyId ? { worldId, campaignId, storyId } : null;
}

/**
 * Every story a chapter can be added to, in the order the worlds,
 * campaigns and stories are listed, grouped by campaign:
 * [{ worldId, campaignId, label: "World › Campaign", stories: [{ storyId, name, chapters, open }] }].
 * `open` is the campaign's open chapter ({ story, chapter, number } or
 * null): making the chat a chapter there finishes it, as starting one does.
 */
export function placesIn(worlds) {
    const groups = [];
    for (const world of worlds || []) {
        if (!world) continue;
        for (const campaign of world.campaigns) {
            if (!campaign.stories.length) continue;
            const open = openChapterOf(campaign);
            groups.push({
                worldId: world.id,
                campaignId: campaign.id,
                label: `${displayName(world, 'Untitled world')} › ${displayName(campaign, 'Untitled campaign')}`,
                stories: campaign.stories.map(s => ({ storyId: s.id, name: displayName(s, 'Untitled story'), chapters: s.chapters.length, open })),
            });
        }
    }
    return groups;
}

/** The story picked in the list, with its group: { group, story }, or null. */
export function findPlace(groups, place) {
    if (!place) return null;
    const group = groups.find(g => g.worldId === place.worldId && g.campaignId === place.campaignId);
    const story = group && group.stories.find(s => s.storyId === place.storyId);
    return story ? { group, story } : null;
}
