/**
 * A reply that is carried on keeps what was written. Pure.
 *
 * SillyTavern's Continue does not carry a reply on from the chat's own
 * text. For each prompt it makes a copy of every message, and Continue
 * takes the newest copy as the start of the reply: when the new words
 * arrive, that copy and the words are written back as the reply. A copy
 * is not the message. The person's own Regex scripts marked "only the
 * prompt" have been run on it, and a script that takes every tag out of
 * what the model is sent is a common one. With such a script each
 * Continue (the button, and the one the dice ask for after a roll) took
 * out of the reply, for good, who was speaking, the roll, and the hidden
 * quest and scene blocks: every line of it turned grey.
 *
 * So for a Continue the newest copy is given the reply's own text back
 * before SillyTavern uses it (index.js, last on its list of things done
 * before a prompt). The model is then sent the reply it is carrying on as
 * the chat holds it. Every other message still goes out as the person's
 * scripts leave it.
 *
 * SillyTavern puts the reply's thinking in front of that copy and later
 * cuts it off again by its length, so the same thinking stays in front
 * here, letter for letter. When it can't be told where the thinking ends
 * (a script of the person's changed it), the copy is left alone rather
 * than guessed at: a wrong guess would cut the start off the reply.
 */

/** What SillyTavern keeps in place of thinking it has no words for. */
const NO_WORDS = '​';

const text = (v) => (typeof v === 'string' ? v : '');

/** Whether a copy in SillyTavern's list for one prompt is the copy of this message. A copy shares what the message holds, so its `extra` is the very same object. */
const copyOf = (copy, message) => !!copy && !!message && copy !== message
    && copy.send_date === message.send_date && copy.name === message.name
    && !!copy.is_user === !!message.is_user && copy.extra === message.extra;

/**
 * The thinking SillyTavern put in front of the copy of a reply it is asked
 * to carry on: '' when the reply has none, the thinking as it was wrapped
 * when it has, and null when the copy doesn't begin the way that thinking
 * would (so where it ends can't be told).
 * @param {{ mes: string }} copy
 * @param {{ extra?: { reasoning?: string } }} message
 * @param {{ prefix?: string, suffix?: string, separator?: string }} wrap  how SillyTavern wraps thinking (`st.thoughtsWrap()`)
 */
export function thoughtsBefore(copy, message, wrap = {}) {
    const thoughts = text(message && message.extra && message.extra.reasoning);
    if (!thoughts || thoughts === NO_WORDS) return '';
    const lead = `${text(wrap.prefix)}${thoughts}${text(wrap.suffix)}${text(wrap.separator)}`;
    return text(copy && copy.mes).startsWith(lead) && copy.mes.length > lead.length ? lead : null;    // nothing after it: SillyTavern is carrying on the thinking itself, which is wrapped another way
}

/**
 * For a Continue, puts the reply being carried on back into SillyTavern's
 * list for this prompt as the chat holds it. Changes the list (a new copy
 * in the newest place), never a message.
 * @param {object[]} copies    SillyTavern's list for this one prompt: a copy of every message that is sent
 * @param {object[]} messages  the chat itself
 * @param {string} type        the kind of reply asked for
 * @param {object} [wrap]      how SillyTavern wraps thinking
 * @returns {boolean} whether the copy was changed
 */
export function keepWritten(copies, messages, type, wrap = {}) {
    if (type !== 'continue' || !Array.isArray(copies) || !copies.length || !Array.isArray(messages) || !messages.length) return false;
    const at = copies.length - 1;
    const copy = copies[at];
    const message = messages[messages.length - 1];
    if (!copyOf(copy, message) || typeof copy.mes !== 'string' || typeof message.mes !== 'string') return false;
    const lead = thoughtsBefore(copy, message, wrap);
    if (lead === null) return false;
    const whole = lead + message.mes;
    if (whole === copy.mes) return false;
    copies[at] = { ...copy, mes: whole };
    return true;
}
