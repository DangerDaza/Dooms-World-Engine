/**
 * An ordinary SillyTavern chat in Doom Scroll: a chat that is not a chapter,
 * shown as it is (route `chat`). Pure.
 *
 * The chapter view draws SillyTavern's open chat whatever it is. What it
 * needs beside the messages is what to call the chat and who may speak in
 * it. A chapter brings those from its world; an ordinary chat has none,
 * so this makes the little that stands in: the chat's own names for the
 * header, the whole character library to find marked speakers in, and
 * nobody playing.
 *
 * Such a chat stays what it was. Nothing is added to what is sent to the
 * model (src/prompts.js writes for chapters only), the user's name is left
 * as SillyTavern has it, no world's file is touched and the chat's file
 * gets no line of ours. A line the text marks with a speaker (a say tag,
 * or a colour as Doom's Enhancement Suite writes them) is drawn as that
 * speaker's; everything else is drawn under the name SillyTavern keeps on
 * the message.
 */

export const CHAT_LEVEL = 'chat';

/**
 * The open chat, when Doom Scroll can show it this way: any chat that isn't
 * a chapter. One with no messages yet counts; it can be written in.
 * @param {{ key: string, name?: string, who?: string, group?: boolean }|null} chat  from st.chatNow()
 * @param {object|null} ref  the chapter the open chat belongs to (st.currentRef()), or null
 */
export function castable(chat, ref) {
    if (!chat || !chat.key || ref) return null;
    return { key: chat.key, name: String(chat.name || ''), who: String(chat.who || ''), group: !!chat.group };
}

/**
 * What the chapter view is handed in place of a chapter in play. `plain`
 * is what marks it, and holds what the header says.
 * @param {{ key: string, name: string, who: string, group: boolean }} open  from `castable`
 * @param {{ characters: object[] }|null} library
 */
export function chatRecord(open, library) {
    return {
        plain: { key: open.key, name: open.name, who: open.who, group: open.group },
        chapter: { id: `chat:${open.key}` },    // only so what is left in the message box is kept for this chat, as a chapter's is
        players: [],
        library: library || { characters: [] },
        marking: '',
        present: [],
    };
}

/** The name over a message's unmarked text in an ordinary chat: whoever SillyTavern says wrote it. */
export const tellerOf = (m) => String((m && m.name) || '').replace(/\s+/g, ' ').trim().slice(0, 80);
