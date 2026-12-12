/**
 * A character's personality: a short description of how they are, and
 * quotes, things they would say. Both are kept on the character
 * (`personality`, `quotes`; src/library.js), typed on the Personality tab
 * (src/personalityScreens.js) and told to the narrator while the character
 * is in the scene (src/castPrompt.js).
 *
 * Also here: the two choices about sending them (whether to, and how many
 * quotes each time), kept with the settings. Pure.
 */

export const MAX_PERSONALITY = 1500;
export const MAX_QUOTE = 600;
export const MAX_QUOTES = 40;

/** How many of a character's quotes go out with a reply, to start with, and the least and most it can be set to. */
export const DEFAULT_QUOTES_SENT = 5;
export const MIN_QUOTES_SENT = 1;
export const MAX_QUOTES_SENT = 12;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A personality as kept: line ends made plain, no space at either end, no longer than the box allows. */
export const normalizePersonality = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, MAX_PERSONALITY) : '');

/** Quotes as kept: each on one line, none empty, none twice, in the order given. */
export function normalizeQuotes(list) {
    const out = [];
    const seen = new Set();
    for (const q of Array.isArray(list) ? list : []) {
        const quote = typeof q === 'string' ? q.replace(/\s+/g, ' ').trim().slice(0, MAX_QUOTE).trim() : '';
        if (!quote || seen.has(quote.toLowerCase())) continue;
        seen.add(quote.toLowerCase());
        out.push(quote);
        if (out.length >= MAX_QUOTES) break;
    }
    return out;
}

/** Quotes out of lines of text, one to a line; a dash or dot at the start of a line is only its bullet. */
export const quotesFromLines = (text) => normalizeQuotes(String(text ?? '').split(/\r?\n/).map(line => line.replace(/^\s*(?:[-*•]\s+)/, '')));

/**
 * A character record's quotes. A record from before there were quotes kept
 * example lines as one text (`dialogue`, which is also what the import
 * from DES hands over): its lines are the quotes, until the record has
 * quotes of its own.
 */
export const quotesOfRecord = (raw) => (isObj(raw) && Array.isArray(raw.quotes) ? normalizeQuotes(raw.quotes) : quotesFromLines(isObj(raw) ? raw.dialogue : ''));

/**
 * The quotes to send this time: all of them when there are no more than
 * `count`, else `count` of them, the next ones along each `turn`, so over
 * a few replies the narrator hears the whole range and no quote is leaned
 * on. The same turn always gives the same quotes.
 */
export function pickQuotes(quotes, count = DEFAULT_QUOTES_SENT, turn = 0) {
    const list = Array.isArray(quotes) ? quotes : [];
    const n = list.length;
    const k = Math.max(0, Math.floor(Number(count) || 0));
    if (n <= k) return list.slice();
    const start = ((Math.max(0, Math.floor(Number(turn) || 0)) % n) * k) % n;
    return Array.from({ length: k }, (_, i) => list[(start + i) % n]);
}

/** A quote as the narrator is shown it: in quotation marks, unless it was typed with some (or with an action around the words). */
export const quoted = (quote) => (/["“”«»「」]/.test(quote) ? quote : `"${quote}"`);

/** The saved choices about sending personalities, whatever was saved: { on, quotes }. */
export function normalizeSending(raw) {
    const r = isObj(raw) ? raw : {};
    const n = Math.floor(Number(r.quotes));
    return {
        on: r.on !== false,
        quotes: Number.isFinite(n) && r.quotes !== null && r.quotes !== '' ? Math.min(MAX_QUOTES_SENT, Math.max(MIN_QUOTES_SENT, n)) : DEFAULT_QUOTES_SENT,
    };
}

/**
 * The choices about sending personalities, for Settings and for play.
 * @param {object} deps
 * @param {{ get(): any, set(value: object): void }} deps.prefs  where they are kept
 */
export function makePersonalitySending({ prefs }) {
    const get = () => normalizeSending(prefs.get());
    const set = (patch) => prefs.set({ ...get(), ...patch });
    return {
        get,
        view: () => ({ ...get(), least: MIN_QUOTES_SENT, most: MAX_QUOTES_SENT }),
        setOn(on) { set({ on: !!on }); },
        /** One more or one fewer quote each time, within what is allowed. Answers the number now. */
        nudge(by) {
            const next = normalizeSending({ ...get(), quotes: get().quotes + by }).quotes;
            if (next !== get().quotes) set({ quotes: next });
            return next;
        },
    };
}
