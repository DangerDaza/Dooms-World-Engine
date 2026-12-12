/**
 * Chapters as SillyTavern chats: the chat file's name and first lines.
 * Pure. Every chapter's chat lives on the one hidden stage card.
 */

export const STAGE_FILE = 'dooms-world-engine-stage';
export const STAGE_AVATAR = `${STAGE_FILE}.png`;
export const STAGE_NAME = 'Narrator';
export const META_KEY = 'dwe';

/** A chat file name SillyTavern accepts, readable in its chat list, unique by the chapter's id. */
export function chatFileName(title, chapterId) {
    const clean = String(title || 'Chapter').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Chapter';
    return `${clean} - ${chapterId}`;
}

/** Where a chat belongs, kept in the chat's own metadata so the chat always knows its chapter. */
export const chapterRef = (worldId, campaignId, storyId, chapterId) => ({ worldId, campaignId, storyId, chapterId });

/** The ref from a chat's metadata, or null when the chat isn't a chapter. */
export function refOfMetadata(metadata) {
    const r = metadata && metadata[META_KEY];
    if (!r || typeof r !== 'object') return null;
    const ok = (v, p) => typeof v === 'string' && new RegExp(`^${p}_[a-z0-9]{4,32}$`).test(v);
    return ok(r.worldId, 'w') && ok(r.campaignId, 'c') && ok(r.storyId, 's') && ok(r.chapterId, 'ch')
        ? chapterRef(r.worldId, r.campaignId, r.storyId, r.chapterId) : null;
}

/**
 * The chat file's lines: SillyTavern's header, then the opening as the
 * narrator's first message when there is one. `messages`, when given, are
 * put in place of the opening (a chat being made into a chapter: see
 * src/adoptChat.js, which hands them over already copied). `metadata` is
 * anything else the header's chat_metadata should hold (a chat brought in
 * from a world's file keeps its author's note: src/worldFileImport.js);
 * the chapter's own line always wins. `created` is when the chat was made,
 * when that is not now.
 */
export function chatLines({ userName, opening, ref, messages = null, metadata = null, created = '', now = new Date() }) {
    const stamp = now.toISOString();
    const lines = [{
        user_name: userName,
        character_name: STAGE_NAME,
        create_date: created || stamp,
        chat_metadata: { ...(metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {}), [META_KEY]: ref },
    }];
    if (Array.isArray(messages)) return lines.concat(messages);
    const text = String(opening || '').trim();
    if (text) lines.push({ name: STAGE_NAME, is_user: false, is_system: false, send_date: stamp, mes: text, extra: {} });
    return lines;
}
