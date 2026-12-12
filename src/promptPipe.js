/**
 * The one way text reaches a prompt: every registry entry is built,
 * measured, kept within its section's share of the context, written to
 * SillyTavern, and remembered for the prompt viewer.
 *
 *     apply(play)     before each reply (and whenever the chapter changes): write the prompts
 *     started / sent  a reply was asked for / SillyTavern has built its request: keep the record
 *     lore(result)    what the lorebook scan sent and left out (src/loreSpace.js)
 *     last()          the record of the last prompt (src/promptRecord.js)
 *
 * Sizes are SillyTavern's own token counts, which have to be asked for.
 * So apply() writes at once from the counts it already has (and a rough
 * size for text it has never seen), then asks for the missing counts and
 * writes again if they change anything. A caller that waits for it gets
 * exact sizes; one that doesn't still has its prompts written.
 */

import { REGISTRY, clearedPrompts } from './prompts.js';
import { gather, textsOf, makePlan } from './promptPlan.js';
import { roomOf, normalizeLimits, estimateTokens } from './promptSections.js';
import { buildRecord, normalizeRecord, promptTextOf } from './promptRecord.js';

/** Counts are kept for this many texts; past it the oldest are forgotten. */
const MAX_COUNTS = 4000;
/** A record bigger than this is not kept across a reload. */
const MAX_KEPT = 600000;

/** One letter: a single token to every tokenizer, so whatever more the counter says for it is what it adds to every text. */
const PROBE = 'a';

/**
 * Token counts, remembered by text.
 *
 * SillyTavern's counter measures a text as if it were a message by
 * itself, and for a chat model that adds a few tokens of wrapping to
 * every count. Our text is counted a piece at a time but sent a few
 * messages at a time, so that wrapping would be counted once per piece
 * and make many small pieces look far bigger than they are. It is
 * measured once (the count of one letter, less the letter) and taken off
 * every count.
 *
 * @param {(text: string) => Promise<number>} ask  SillyTavern's own counter
 */
export function makeCounter(ask, log = console) {
    const counts = new Map();
    let warned = false;
    let wrapping = null;    // a promise of the tokens the counter adds to any text

    const asked = async (text) => {
        try { return Number(await ask(text)); } catch (err) {
            if (!warned) { warned = true; log.warn('[Dooms World Engine] SillyTavern\'s token counter could not be asked; sizes are rough', err); }
            return NaN;
        }
    };
    const wrappingOf = () => {
        if (!wrapping) wrapping = asked(PROBE).then(n => (Number.isFinite(n) && n > 1 ? n - 1 : 0));
        return wrapping;
    };

    return {
        /** The count if it is known, or a rough size. */
        sizeOf: (text) => (counts.has(text) ? counts.get(text) : estimateTokens(text)),
        known: (text) => counts.has(text),
        /** The count, asked for when it isn't known. Never throws: a counter that fails gives the rough size. */
        async count(text) {
            if (counts.has(text)) return counts.get(text);
            const [n, extra] = await Promise.all([asked(text), wrappingOf()]);
            if (!Number.isFinite(n) || n < 0) return estimateTokens(text);
            const size = text ? Math.max(1, n - extra) : 0;
            if (counts.size >= MAX_COUNTS) counts.delete(counts.keys().next().value);
            counts.set(text, size);
            return size;
        },
    };
}

/**
 * @param {object} deps
 * @param {object} deps.st  src/sillytavern.js: setPrompts, countTokens, promptRoom
 * @param {{ get(): object|undefined }} deps.limits  the saved space limits (src/promptSections.js)
 * @param {{ get(): object|null, set(record: object): void }} [deps.keep]  where the last record is kept across a reload
 */
export function makePromptPipe({ st, limits, registry = REGISTRY, keep = null, now = () => Date.now(), log = console }) {
    const counter = makeCounter((text) => st.countTokens(text), log);
    const listeners = [];
    let ticket = 0;
    let applied = null;      // { play, plan, room, context, limited }: what was written last
    let run = null;          // { type, dry }: the reply being asked for
    let pendingLore = null;
    let last = null;
    let restored = false;

    const roomNow = () => {
        const context = Number(st.promptRoom()) || 0;
        const clean = normalizeLimits(limits.get());
        return { context, limited: clean.on, room: roomOf(clean, context) };
    };

    function write(play, gathered, space) {
        const plan = makePlan(gathered, { sizeOf: counter.sizeOf, room: space.room });
        st.setPrompts(plan.prompts);
        applied = { play, plan, ...space };
    }

    async function apply(play) {
        const mine = ++ticket;
        if (!play) {
            applied = null;
            st.setPrompts(clearedPrompts(registry));
            return;
        }
        const gathered = gather(play, registry, log);
        const space = roomNow();
        write(play, gathered, space);
        const unknown = textsOf(gathered).filter(t => !counter.known(t));
        if (!unknown.length) return;
        await Promise.all(unknown.map(t => counter.count(t)));
        if (mine !== ticket) return;    // a later apply() has written since; its text is the newer
        write(play, gathered, space);
    }

    function remember(record) {
        last = record;
        if (keep) {
            try {
                const json = JSON.stringify(record);
                if (json.length <= MAX_KEPT) keep.set(record);
            } catch (err) { log.warn('[Dooms World Engine] the last prompt was not kept for after a reload', err); }
        }
        for (const fn of listeners) { try { fn(record); } catch (err) { log.error('[Dooms World Engine] after a prompt was recorded', err); } }
    }

    return {
        apply,
        /** A text's size in tokens, counted by SillyTavern and remembered. */
        count: (text) => counter.count(text),

        /** A reply was asked for (SillyTavern's GENERATION_STARTED). A dry run only measures; a quiet one is not a reply. */
        started(type, dryRun = false) {
            run = { type: typeof type === 'string' && type ? type : 'normal', dry: Boolean(dryRun) };
            pendingLore = null;
        },

        /** What the lorebook scan sent and left out, each time it has run. */
        lore(result) { pendingLore = result || null; },

        /** SillyTavern has built the request (GENERATE_AFTER_DATA). Keeps the record when it is a real reply in a chapter. */
        sent(data, dryRun = false) {
            const mine = run;
            run = null;
            if (!mine || mine.dry || dryRun || mine.type === 'quiet' || !applied) return null;
            try {
                remember(buildRecord({
                    at: now(), type: mine.type, play: applied.play, plan: applied.plan, lore: pendingLore,
                    room: applied.room, context: applied.context, limited: applied.limited, promptText: promptTextOf(data),
                }));
            } catch (err) {
                log.error('[Dooms World Engine] the prompt could not be recorded for the viewer', err);
            }
            return last;
        },

        /** The record of the last prompt, or null. The one kept before a reload is read back the first time it is asked for. */
        last() {
            if (!last && !restored && keep) {
                restored = true;
                try { last = normalizeRecord(keep.get()); } catch { last = null; }
            }
            return last;
        },

        /** Calls fn(record) each time a prompt has been recorded. */
        onRecord(fn) { listeners.push(fn); },

        /** The room there is now: { context, limited, room: { sectionId: tokens } }. */
        space: roomNow,

        /** Writes the prompts again for the chapter last written for: after the limits were changed. */
        again() { return applied ? apply(applied.play) : Promise.resolve(); },
    };
}
