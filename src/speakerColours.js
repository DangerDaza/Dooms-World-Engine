/**
 * The colours the narrator has given to speakers the Workshop doesn't
 * know. Pure.
 *
 * With speakers marked by name and by colour both (src/speech.js), a line
 * carries its speaker's name and the colour it was written in. A Workshop
 * character's colour is the Workshop's. Anyone else (a guard, an
 * innkeeper) is given a colour by the narrator, and to keep it the
 * narrator has to be told it again with every reply: it can't be left to
 * what the narrator sees of its own earlier replies, because a Regex
 * script of the person's may take every tag out of those.
 *
 * Nothing is kept anywhere. The list is read from the chat as it stands,
 * so a reply swiped, edited or deleted leaves nothing behind. What each
 * message said is remembered per message object, so a long chat is read
 * once and afterwards only its new or changed messages are.
 */

import { segmentsOf, speakerKey } from './speech.js';

/** How many are listed for the narrator: the most recently heard. The rules of a prompt are never cut, so this keeps them short. */
export const MOST_STRANGERS = 24;

const isReply = (m) => !!m && !m.is_user && !m.is_system && typeof m.mes === 'string';

/** The speakers one reply marked with a name and a colour both, each once: [{ key, name, color }]. */
export function colouredSpeakersIn(text) {
    const said = new Map();
    for (const seg of segmentsOf(text)) {
        if (seg.kind !== 'speech' || !seg.name || !seg.color) continue;
        const key = speakerKey(seg.name);
        if (key && !said.has(key)) said.set(key, { key, name: seg.name, color: seg.color });
    }
    return [...said.values()];
}

/**
 * @returns {(messages: object[], find?: (name: string) => object|null, opt?: { most?: number }) => { name: string, color: string }[]}
 *   The speakers no Workshop character answers to (`find`, as `makeCast` in src/cast.js gives it), each with
 *   the colour their first line was written in, the most recently heard first, at most `most` of them.
 */
export function makeStrangerColours() {
    let seen = new WeakMap();    // message → { text, said }
    return (messages = [], find = () => null, { most = MOST_STRANGERS } = {}) => {
        const first = new Map();    // speaker key → { name, color } as first written
        const heard = new Map();    // speaker key → the last message they spoke in
        messages.forEach((m, i) => {
            if (!isReply(m)) return;
            let hit = seen.get(m);
            if (!hit || hit.text !== m.mes) { hit = { text: m.mes, said: colouredSpeakersIn(m.mes) }; seen.set(m, hit); }
            for (const v of hit.said) {
                if (!first.has(v.key)) first.set(v.key, { name: v.name, color: v.color });
                heard.set(v.key, i);
            }
        });
        return [...first.entries()]
            .filter(([, v]) => !find(v.name))
            .sort((a, b) => heard.get(b[0]) - heard.get(a[0]))
            .slice(0, Math.max(0, most))
            .map(([, v]) => v);
    };
}
