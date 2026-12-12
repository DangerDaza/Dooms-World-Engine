/**
 * A finished chapter's messages, for the chapter view to read. It answers
 * what the view asks of SillyTavern's open chat (src/stChat.js: messages,
 * busy, watch and so on) and has nothing that changes anything: a finished
 * chapter is read from its file and is never SillyTavern's open chat.
 *
 * A chapter is read from its start, a page at a time: `messages()` is the
 * part shown so far and `more()` adds the next page. Pure.
 */

export const READ_PAGE = 40;

/**
 * @param {object[]} all   the chapter's messages, in order, as its file holds them
 * @param {number} [page]  how many are shown at first, and added by each `more()`
 */
export function makeReadChat(all, page = READ_PAGE) {
    const list = Array.isArray(all) ? all : [];
    let shown = list.slice(0, page);    // kept until `more()`: the view asks for it every frame it draws
    return {
        /** Never changes anything, and says so: the view draws no message box and no buttons on a message. */
        readOnly: true,
        messages: () => shown,
        total: () => list.length,
        /** Every message of the chapter, shown yet or not: for what is about the whole chapter (Cast View's "In this chapter"). */
        all: () => list,
        hasMore: () => shown.length < list.length,
        /** Shows the next page. Answers whether there was one. */
        more() {
            if (shown.length >= list.length) return false;
            shown = list.slice(0, shown.length + page);
            return true;
        },
        busy: () => false,
        connected: () => false,
        sendsOnEnter: () => false,
        canSwipe: () => false,
        watch: () => () => {},
    };
}
