/**
 * Dice: checks and saving throws. Pure.
 *
 * A roll is a d20 plus what the roller's Workshop sheet adds (src/stats.js:
 * the stat's bonus, and the proficiency bonus when they are practised in
 * the skill, or resist well with the stat) against a difficulty. All of it
 * is worked out here. The narrator may ask for a roll and is told how it
 * came out, but never rolls and never decides.
 *
 * A roll is written in the message it belongs to, as a tag:
 *
 *     <check who="Mara" stat="Dexterity" skill="Stealth" difficulty="hard" why="the lamps are lit"/>
 *     <save who="Ines" stat="Wisdom" against="Muzen" with="Charisma" why="he reaches for her mind"/>
 *
 * That much is a call. The narrator writes one (src/prompts.js tells it
 * how), or the player's own roll is added to the message they send. Once
 * rolled, the same tag also says how it came out, and carries a seal:
 *
 *     <check who="Mara" … d20="14" mod="3" prof="2" total="19" dc="20" result="failure" seal="1k3f9q0"/>
 *
 * So a roll goes wherever its message goes (another version of a reply, a
 * copy of the chat, a finished chapter's file) with nothing kept beside
 * it, and which rolls the next reply must play out is read from the chat
 * itself (`dueRolls`), never from something remembered.
 *
 * The seal is worked out from the tag's own words. A tag whose seal
 * doesn't fit them was not rolled here: a model that writes itself a
 * result has it taken off and a real roll made (`settle`).
 */

import { modifier, scoreOf, formatModifier } from './stats.js';

export const CHECK = 'check';
export const SAVE = 'save';
/** The tags a roll can be written as. src/speech.js cuts them out of a message's words by these names. */
export const ROLL_TAGS = Object.freeze([CHECK, SAVE]);

/** The words a difficulty is given in, easiest first, and the number each starts at. */
export const DIFFICULTIES = Object.freeze([
    { id: 'easy', label: 'Easy', dc: 10 },
    { id: 'medium', label: 'Medium', dc: 15 },
    { id: 'hard', label: 'Hard', dc: 20 },
    { id: 'very-hard', label: 'Very hard', dc: 25 },
    { id: 'nearly-impossible', label: 'Nearly impossible', dc: 30 },
]);

export const MIN_DC = 1;
export const MAX_DC = 40;
export const MAX_PROFICIENCY = 10;
/** What a character's own stat adds to on top of the proficiency bonus, when it sets the difficulty of resisting them. */
export const RESIST_BASE = 8;
/** How often the narrator is asked to call for rolls. */
export const OFTEN = Object.freeze(['sparingly', 'freely']);
export const EDGES = Object.freeze(['advantage', 'disadvantage']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const whole = (v, min, max, fallback) => {
    const n = typeof v === 'string' && v.trim() ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const keyOf = (v) => String(v ?? '').replace(/[\s_-]+/g, ' ').trim().toLowerCase();

// ─── The rules ──────────────────────────────────────────────────────────────

/**
 * The rules of the dice, as kept with the settings (`dice`). Anything
 * missing or malformed gets its usual value.
 *
 *   on           dice at all
 *   narrator     the narrator may call for rolls
 *   others       … for characters other than the player characters too
 *   often        'sparingly' or 'freely'
 *   carryOn      after a roll the narrator called, the reply carries on by itself
 *   crits        a natural 20 always succeeds and a natural 1 always fails
 *   proficiency  what being practised adds
 *   dc           the number behind each difficulty word
 *   usual        the difficulty used when none is given
 */
export function normalizeRules(raw) {
    const r = isObj(raw) ? raw : {};
    const given = isObj(r.dc) ? r.dc : {};
    const dc = {};
    for (const d of DIFFICULTIES) dc[d.id] = whole(given[d.id], MIN_DC, MAX_DC, d.dc);
    return {
        on: r.on !== false,
        narrator: r.narrator !== false,
        others: r.others !== false,
        often: OFTEN.includes(r.often) ? r.often : OFTEN[0],
        carryOn: r.carryOn !== false,
        crits: r.crits !== false,
        proficiency: whole(r.proficiency, 0, MAX_PROFICIENCY, 2),
        dc,
        usual: DIFFICULTIES.some(d => d.id === r.usual) ? r.usual : 'medium',
    };
}

/** The difficulty words with the rules' own numbers: [{ id, label, dc }]. */
export const difficultyTable = (rules) => DIFFICULTIES.map(d => ({ id: d.id, label: d.label, dc: rules.dc[d.id] }));

/**
 * A difficulty as written ("hard", "Very hard", "very_hard", "DC 18", "18"):
 * { id, label, dc }, with id and label '' for a bare number. Null when it
 * can't be read.
 */
export function difficultyOf(rules, text) {
    const k = keyOf(text);
    if (!k) return null;
    const word = difficultyTable(rules).find(d => keyOf(d.id) === k || keyOf(d.label) === k);
    if (word) return word;
    const number = /^(?:dc\s*)?(\d{1,3})$/.exec(k);
    return number ? { id: '', label: '', dc: whole(Number(number[1]), MIN_DC, MAX_DC, MIN_DC) } : null;
}

// ─── Stats by what was written ──────────────────────────────────────────────

/** The stat a name or abbreviation means, or null. */
export function findStat(attributes, text) {
    const k = keyOf(text);
    if (!k) return null;
    return attributes.find(a => keyOf(a.name) === k) || attributes.find(a => keyOf(a.abbr) === k) || null;
}

/** The skill a name means, with the stat it is listed under: { attribute, skill }, or null. */
export function findSkill(attributes, text) {
    const k = keyOf(text);
    if (!k) return null;
    for (const attribute of attributes) {
        const skill = attribute.skills.find(s => keyOf(s.name) === k);
        if (skill) return { attribute, skill };
    }
    return null;
}

// ─── The die ────────────────────────────────────────────────────────────────

/**
 * A whole number from 0 to max - 1, each as likely as the next. Uses the
 * browser's own source of chance, and throws away the uneven end of its
 * range so no face is favoured.
 */
export function fairInt(max, source = globalThis.crypto) {
    const range = 0x100000000;
    const even = range - (range % max);
    const cell = new Uint32Array(1);
    do { source.getRandomValues(cell); } while (cell[0] >= even);
    return cell[0] % max;
}

/** The die an edge keeps: the higher of two with advantage, the lower with disadvantage. */
const keptOf = (dice, edge) => (edge === 'advantage' ? Math.max(...dice) : edge === 'disadvantage' ? Math.min(...dice) : dice[0]);

/**
 * Throws the d20 (two with an edge) and says how it came out.
 * @param {{ mod?: number, prof?: number, dc: number, edge?: string, crits?: boolean }} test
 * @param {(max: number) => number} [int]  the source of chance, for tests
 * @returns {{ dice: number[], kept: number, total: number, passed: boolean, crit: boolean }}
 */
export function throwDice({ mod = 0, prof = 0, dc, edge = '', crits = true }, int = fairInt) {
    const dice = EDGES.includes(edge) ? [int(20) + 1, int(20) + 1] : [int(20) + 1];
    return outcome({ dice, mod, prof, dc, edge, crits });
}

/** How a throw comes out, from the dice as they lie. */
function outcome({ dice, mod, prof, dc, edge, crits }) {
    const kept = keptOf(dice, edge);
    const total = kept + mod + prof;
    const crit = crits && (kept === 20 || kept === 1);
    return { dice, kept, total, passed: crit ? kept === 20 : total >= dc, crit };
}

// ─── The tag ────────────────────────────────────────────────────────────────

/** What a call says, in the order it is written. */
const CALL_FIELDS = Object.freeze([['who', 80], ['stat', 40], ['skill', 40], ['difficulty', 24], ['against', 80], ['with', 40], ['edge', 16], ['why', 200]]);
/** What a roll adds to its call. `note` says why nothing was added ('no-sheet', 'no-stat'); `was` is the die before it was set by hand. */
const RESULT_FIELDS = Object.freeze([['d20', 8], ['mod', 4], ['prof', 4], ['total', 4], ['dc', 4], ['result', 8], ['crit', 4], ['note', 16], ['was', 4]]);
const FIELDS = Object.freeze([...CALL_FIELDS, ...RESULT_FIELDS]);
const SEAL = 'seal';

const TAG = new RegExp(`<(${ROLL_TAGS.join('|')})\\b([^<>]*?)\\/?>(?:\\s*<\\/\\1\\s*>)?`, 'gi');
const ATTR = /([a-z][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>/]+))/gi;
const HAS_WORDS = /[\p{L}\p{N}]/u;
const HALF_TAG = /<\/?(?:[a-z][^<>]*)?$/i;    // the start of a tag at the very end, whose `>` hasn't been written yet
const NO_NOTES = Object.freeze({ cut: (text) => (text ? [{ text }] : []) });
/**
 * Whether a stretch of a message says anything of the story. Its tags are
 * set aside, and so are the notes other parts of the app keep in a reply
 * (an items tag, a quests tag): `notes` is a reader for their tags, as
 * src/noteTags.js makes one. A note is not narration, so one may stand
 * after a call without the reply having run past it.
 */
function worded(text, notes = NO_NOTES) {
    const words = notes.cut(String(text ?? '')).map(piece => piece.text || '').join(' ');
    return HAS_WORDS.test(words.replace(HALF_TAG, '').replace(/<[^<>]*>/g, ''));
}

/** Whether a piece of a reply says anything of the story: words, not only tags and the other parts' notes. */
export const saysWords = (text, notes = NO_NOTES) => worded(text, notes);

/**
 * The notes of other parts that stand straight after a call, before any
 * of the story's words. They stay when what was written past the call is
 * dropped: the part a note belongs to still wants it. One that was never
 * closed is nothing yet, and goes with the rest.
 */
function notesAfter(tail, notes) {
    let kept = '';
    let upTo = 0;
    for (const piece of notes.cut(tail)) {
        if (piece.note) {
            if (!piece.note.closed) break;
            kept += piece.note.raw;
            upTo = kept.length;
        } else if (worded(piece.text)) break;
        else kept += piece.text;
    }
    return kept.slice(0, upTo);
}

/** A value as it is kept in a tag: one line, nothing that could end the tag early. */
const clean = (v, max) => String(v ?? '').replace(/["<>]/g, (ch) => (ch === '"' ? '\'' : '')).replace(/\s+/g, ' ').trim().slice(0, max);

function fieldsOf(attrText) {
    const given = {};
    for (const m of String(attrText).matchAll(ATTR)) given[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
    const out = {};
    for (const [name, max] of FIELDS) out[name] = clean(given[name], max);
    return { fields: out, seal: clean(given[SEAL], 16) };
}

/** A short stable word for a text (FNV-1a), the same way src/pickup.js tells messages apart. */
function hash(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
}

/** The seal that fits a roll's words. */
export const sealOf = (kind, fields) => hash(`dwe-dice|${kind}|${FIELDS.map(([name, max]) => clean(fields[name], max)).join('\u0001')}`);

/** A roll as its tag. With `sealed`, the seal that fits it is added. */
export function writeRoll(kind, fields, { sealed = false } = {}) {
    const words = FIELDS.map(([name, max]) => [name, clean(fields[name], max)]).filter(([, v]) => v).map(([name, v]) => `${name}="${v}"`);
    if (sealed) words.push(`${SEAL}="${sealOf(kind, fields)}"`);
    return `<${kind} ${words.join(' ')}/>`;
}

/**
 * Every roll written in a text, in order:
 * [{ kind, fields, rolled, start, end }]. `rolled` is true only for a tag
 * that says how it came out and whose seal fits; `start` and `end` are
 * where the tag sits in the text.
 */
export function readRolls(text) {
    const src = String(text ?? '');
    const out = [];
    for (const m of src.matchAll(TAG)) {
        const kind = m[1].toLowerCase();
        const { fields, seal } = fieldsOf(m[2]);
        const rolled = !!fields.result && !!fields.d20 && seal === sealOf(kind, fields);
        out.push({ kind, fields, rolled, start: m.index, end: m.index + m[0].length });
    }
    return out;
}

/** One roll from its own tag, or null when the text isn't one. */
export function readRoll(tag) {
    const all = readRolls(tag);
    return all.length === 1 ? all[0] : null;
}

/** The numbers a rolled tag holds: { dice, kept, mod, prof, total, dc, passed, crit, was }. */
export function numbersOf(fields) {
    const dice = String(fields.d20 || '').split(',').map(n => whole(n, 1, 20, 0)).filter(Boolean);
    const edge = EDGES.includes(fields.edge) ? fields.edge : '';
    return {
        dice,
        kept: dice.length ? keptOf(dice, dice.length > 1 ? edge : '') : 0,
        mod: whole(fields.mod, -20, 20, 0),
        prof: whole(fields.prof, 0, MAX_PROFICIENCY, 0),
        total: whole(fields.total, -40, 80, 0),
        dc: whole(fields.dc, MIN_DC, MAX_DC, MIN_DC),
        passed: fields.result === 'success',
        crit: fields.crit === 'yes',
        was: whole(fields.was, 1, 20, 0),
    };
}

// ─── Rolling a call ─────────────────────────────────────────────────────────

/** "Dexterity (Stealth)" written in one piece, taken apart. */
function statAndSkill(fields) {
    const both = /^([^()]+)\(([^()]+)\)\s*$/.exec(fields.stat);
    return both && !fields.skill ? { stat: both[1].trim(), skill: both[2].trim() } : { stat: fields.stat, skill: fields.skill };
}

const edgeOf = (text) => { const k = keyOf(text); return k.startsWith('adv') ? 'advantage' : k.startsWith('dis') ? 'disadvantage' : ''; };

/**
 * Rolls a call. The roller, and for a save the one resisted, are looked up
 * by name with `find`; someone the Workshop doesn't know rolls with
 * nothing added, and the roll says so (`note`), since a guessed sheet is
 * worse than none.
 *
 * @param {'check'|'save'} kind
 * @param {object} fields  the call, as read from its tag
 * @param {object} table
 * @param {(name: string) => object | null} table.find  a name to a library character
 * @param {object[]} table.attributes  the stat list (src/stats.js)
 * @param {object} table.rules  normalizeRules
 * @param {(max: number) => number} [int]
 * @returns {object}  the fields of the rolled tag (writeRoll(kind, fields, { sealed: true }))
 */
export function rollCall(kind, fields, { find, attributes, rules }, int = fairInt) {
    const written = statAndSkill(fields);
    const roller = find(fields.who);
    const bySkill = kind === CHECK ? findSkill(attributes, written.skill) : null;
    const stat = findStat(attributes, written.stat) || (bySkill ? bySkill.attribute : null);
    const sheet = roller && roller.stats;
    const practised = !!sheet && !!stat && (kind === SAVE ? sheet.saves.includes(stat.id) : !!bySkill && sheet.skills.includes(bySkill.skill.id));
    const mod = sheet && stat ? modifier(scoreOf(sheet, stat.id)) : 0;
    const prof = practised ? rules.proficiency : 0;

    // What it is rolled against: the one resisted when a save names them, else a difficulty.
    const resisted = kind === SAVE && fields.against ? find(fields.against) : null;
    const their = resisted ? (findStat(attributes, fields.with) || stat) : null;
    const word = difficultyOf(rules, fields.difficulty) || difficultyOf(rules, rules.usual);
    const dc = resisted && their
        ? Math.min(MAX_DC, Math.max(MIN_DC, RESIST_BASE + rules.proficiency + modifier(scoreOf(resisted.stats, their.id))))
        : word.dc;

    const edge = edgeOf(fields.edge);
    const thrown = throwDice({ mod, prof, dc, edge, crits: rules.crits }, int);
    return {
        who: fields.who,
        stat: stat ? stat.name : written.stat,
        skill: bySkill ? bySkill.skill.name : (kind === CHECK ? written.skill : ''),
        difficulty: resisted && their ? '' : (word.label || `DC ${word.dc}`),
        against: resisted && their ? (resisted.name || fields.against) : '',
        with: resisted && their ? their.name : '',
        edge,
        why: fields.why,
        d20: thrown.dice.join(','),
        mod: String(mod),
        prof: String(prof),
        total: String(thrown.total),
        dc: String(dc),
        result: thrown.passed ? 'success' : 'failure',
        crit: thrown.crit ? 'yes' : '',
        note: !roller ? 'no-sheet' : !stat ? 'no-stat' : '',
        was: '',
    };
}

/**
 * A rolled tag with its die set by hand to another face: the total and
 * the outcome follow, and the tag remembers what the die first showed.
 * Null when the tag isn't a roll or the face isn't one.
 */
export function setDie(roll, face, { crits = true } = {}) {
    const to = Number(face);
    if (!roll || !roll.rolled || !Number.isInteger(to) || to < 1 || to > 20) return null;
    const n = numbersOf(roll.fields);
    const first = n.was || n.kept;
    const next = outcome({ dice: [to], mod: n.mod, prof: n.prof, dc: n.dc, edge: '', crits });
    return {
        ...roll.fields,
        d20: String(to),
        total: String(next.total),
        result: next.passed ? 'success' : 'failure',
        crit: next.crit ? 'yes' : '',
        was: to === first ? '' : String(first),
    };
}

// ─── A reply's calls ────────────────────────────────────────────────────────

/**
 * The calls in a reply that still have to be rolled, and where the reply
 * must end because of them. A call is new when it sits at or after `from`
 * (how many rolls the message held before this text was written: nothing
 * the model writes after that is taken on trust), or when it isn't
 * sealed. The first new call ends what the narrator may write: only calls
 * straight after it, with no words between, are rolled with it, and
 * everything after is `tail`. Notes of other parts of the app (`notes`,
 * a reader for their tags from src/noteTags.js) are not words.
 *
 * @returns {{ calls: object[], end: number, tail: boolean } | null}  null when nothing is new
 */
export function newCalls(text, { from = Infinity, notes = NO_NOTES } = {}) {
    const src = String(text ?? '');
    const all = readRolls(src);
    const first = all.findIndex((r, n) => n >= from || !r.rolled);
    if (first < 0) return null;
    const calls = [all[first]];
    for (let n = first + 1; n < all.length; n++) {
        if (worded(src.slice(calls[calls.length - 1].end, all[n].start), notes)) break;
        calls.push(all[n]);
    }
    const end = calls[calls.length - 1].end;
    return { calls, end, tail: worded(src.slice(end), notes) };
}

/**
 * A reply with its new calls rolled: the text now ends at the last of
 * them (what the narrator wrote past its own call is dropped, since it
 * was written without knowing the result), and each call's tag says how
 * it came out. Notes of other parts of the app that stood straight after
 * the call (`notes`, as for newCalls: the scene block, an items tag) are
 * kept, but moved in front of the call, so the reply ends on the roll.
 * A reply that ends on its closing notes reads as finished, and carried
 * on from there a model writes nothing more (Dazia, 19 Dec 2026: "the
 * chat stops mid-action and rolls and then nothing happens"). The notes'
 * parts don't mind where in a reply a note stands, and when the reply is
 * carried on, a scene block at its new end counts over this one. Null
 * when there was nothing to roll.
 *
 * @param {string} text
 * @param {object} opt
 * @param {number} [opt.from]  as for newCalls
 * @param {(kind: string, fields: object) => object} opt.roll  a call to its rolled fields (rollCall)
 * @param {object} [opt.notes]  a reader for the other parts' note tags
 * @returns {{ text: string, rolled: { kind: string, fields: object }[], cut: boolean } | null}
 */
export function settle(text, { from = Infinity, roll, notes = NO_NOTES }) {
    const src = String(text ?? '');
    const found = newCalls(src, { from, notes });
    if (!found) return null;
    const rolled = found.calls.map(c => ({ kind: c.kind, fields: roll(c.kind, c.fields) }));
    const head = src.slice(0, found.calls[0].start);
    const kept = notesAfter(src.slice(found.end), notes).trim();
    const story = head.trimEnd();
    const gap = head.slice(story.length) || (kept && story ? '\n' : '');
    let out = kept ? `${story}${story ? '\n' : ''}${kept}${gap || '\n'}` : head;
    found.calls.forEach((c, n) => {
        out += writeRoll(c.kind, rolled[n].fields, { sealed: true });
        if (n < found.calls.length - 1) out += src.slice(c.end, found.calls[n + 1].start);
    });
    return { text: out, rolled, cut: found.tail };
}

// ─── What the next reply must play out ──────────────────────────────────────

/** A message's rolls after which it says nothing more of the story. */
function trailing(text, notes) {
    const src = String(text ?? '');
    const all = readRolls(src);
    let n = all.length;
    while (n > 0 && !worded(src.slice(all[n - 1].end, n < all.length ? all[n].start : src.length), notes)) n--;
    return all.slice(n).filter(r => r.rolled);
}

const isReply = (m) => !!m && !m.is_user && !m.is_system;

/**
 * The rolls a reply about to be written must play out, oldest first:
 * [{ kind, fields }]. Read from the chat as it stands:
 * - the rolls at the very end of the newest reply (the narrator called
 *   them and stopped there), and
 * - every roll in what the player has sent since.
 * A roll with narration after it has been played out already.
 *
 * @param {object[]} messages  SillyTavern's chat
 * @param {object} [opt]
 * @param {string} [opt.type]  what SillyTavern is about to do: 'continue' carries on the newest message; 'regenerate' and 'swipe' replace the newest reply, which is then left out
 * @param {object} [opt.notes]  a reader for the other parts' note tags: a note after a roll is not narration
 */
export function dueRolls(messages, { type = 'normal', notes = NO_NOTES } = {}) {
    let list = Array.isArray(messages) ? messages : [];
    if ((type === 'regenerate' || type === 'swipe') && isReply(list[list.length - 1])) list = list.slice(0, -1);
    const pick = (rolls) => rolls.map(r => ({ kind: r.kind, fields: r.fields }));
    if (type === 'continue') return list.length ? pick(trailing(list[list.length - 1].mes, notes)) : [];
    const out = [];
    for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        if (!m || m.is_system) continue;
        if (m.is_user) { out.unshift(...pick(readRolls(m.mes).filter(r => r.rolled))); continue; }
        out.unshift(...pick(trailing(m.mes, notes)));
        break;
    }
    return out;
}

// ─── Words ──────────────────────────────────────────────────────────────────

const possessive = (name) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);

/** "Dexterity (Stealth) check", "Wisdom saving throw". */
export function titleOf(kind, fields) {
    if (kind === SAVE) return fields.stat ? `${fields.stat} saving throw` : 'Saving throw';
    const what = fields.stat ? `${fields.stat}${fields.skill ? ` (${fields.skill})` : ''}` : fields.skill;
    return what ? `${what} check` : 'Check';
}

/** What it was rolled against: "DC 20 (Hard)", "DC 18 (Muzen's Charisma)". */
export function againstOf(fields) {
    const n = numbersOf(fields);
    const why = fields.against ? `${possessive(fields.against)}${fields.with ? ` ${fields.with}` : ' doing'}` : (/^dc\b/i.test(fields.difficulty) ? '' : fields.difficulty);
    return `DC ${n.dc}${why ? ` (${why})` : ''}`;
}

/** What was added to the die, as one signed number: "+5", "−1". */
export const bonusOf = (fields) => { const n = numbersOf(fields); return formatModifier(n.mod + n.prof); };

/** How far a roll made it or missed, in words. '' for a natural 20 or 1, where the numbers didn't decide. */
function marginOf(n) {
    if (n.crit) return '';
    const by = Math.abs(n.total - n.dc);
    const how = by <= 2 ? (n.passed ? 'only just' : 'a near miss') : by <= 7 ? 'clearly' : 'by a wide margin';
    return `by ${by}, ${how}`;
}

/** One roll as the narrator is told it. */
export function verdictLine(kind, fields) {
    const n = numbersOf(fields);
    const who = fields.who || 'Someone';
    const dice = n.dice.length > 1 ? `d20 ${n.kept} (the ${fields.edge === 'advantage' ? 'higher' : 'lower'} of ${n.dice.join(' and ')}, ${fields.edge})` : `d20 ${n.kept}`;
    const sum = `${dice}, ${bonusOf(fields)}, total ${n.total}`;
    const verdict = n.crit
        ? (n.passed ? 'A NATURAL 20: it succeeds whatever the total, and better than hoped' : 'A NATURAL 1: it fails whatever the total, and worse than a plain miss')
        : `${n.passed ? 'SUCCESS' : 'FAILURE'} ${marginOf(n)}`;
    const means = kind === SAVE
        ? (n.passed ? ` ${who} resists${fields.against ? `: what ${fields.against} did to them does not take hold` : ''}.` : ` ${who} does not resist${fields.against ? `: what ${fields.against} did to them takes hold` : ''}.`)
        : ` This is ${possessive(who)} own attempt, and says nothing about anyone else's.`;
    const stake = fields.why ? ` At stake: ${fields.why}.` : '';
    const set = n.was ? ' (The player set this result; play it as rolled.)' : '';
    return `${who}, ${titleOf(kind, fields)} against ${againstOf(fields)}: ${sum}. ${verdict}.${means}${stake}${set}`;
}

/**
 * What the narrator is told about the rolls it must play out. '' when
 * there are none.
 * @param {{ kind: string, fields: object }[]} rolls  dueRolls
 * @param {object} [opt]
 * @param {boolean} [opt.continuing]  the reply that called them is being carried on
 */
export function verdictText(rolls, { continuing = false } = {}) {
    if (!rolls || !rolls.length) return '';
    const one = rolls.length === 1;
    return [
        `[Dice. ${one ? 'This roll was' : 'These rolls were'} made by the game's own dice and ${one ? 'is' : 'are'} final:`,
        ...rolls.map(r => `- ${verdictLine(r.kind, r.fields)}`),
        `Narrate what ${one ? 'it says' : 'each one says'}, with ${one ? 'its' : 'the'} margin in mind. Do not roll for it again, undo it, soften it or let luck reverse it.${continuing ? ' Carry on your reply from exactly where it stopped, right after the roll: narrate what happens because of it, without repeating anything already written, and end the reply as you usually do.' : ''}]`,
    ].join('\n');
}

const joined = (list, last = 'or') => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} ${last} ${list[list.length - 1]}`);

/**
 * What the narrator is told about calling for rolls. '' when it may not,
 * or there are no stats to roll on.
 * @param {object} play
 * @param {object} play.rules       normalizeRules
 * @param {object[]} play.attributes  the stat list
 * @param {object[]} [play.players]   the chapter's player characters
 */
export function rulesText({ rules, attributes, players = [] }) {
    if (!rules || !rules.on || !rules.narrator || !attributes || !attributes.length) return '';
    const stats = attributes.map(a => a.name);
    const skills = attributes.flatMap(a => a.skills.map(s => s.name));
    const names = players.map(p => p.name).filter(Boolean);
    const example = attributes.find(a => a.skills.length) || attributes[0];
    const exampleSkill = example.skills.length ? ` skill="${example.skills[example.skills.length - 1].name}"` : '';
    const second = attributes[Math.max(0, attributes.length - 2)];    // two stats for the example of resisting: the last two on the list
    const last = attributes[attributes.length - 1];
    return [
        'Dice. Some outcomes are decided by a roll, not by you. When a character attempts something that could plausibly fail, and failing would matter to the story, call for a roll at that moment instead of deciding how it goes. Write one tag and end your reply right there:',
        `<${CHECK} who="Mara" stat="${example.name}"${exampleSkill} difficulty="hard" why="the lamps are lit"/>`,
        'The dice are rolled outside the story and the result is added to the tag; you are then asked to carry the same reply on from the roll and narrate what it says. Never write a result or a number in a tag yourself, and never narrate past a call that has not been rolled yet. If you are asked elsewhere for a note at the end of a reply, it goes after the call; the story itself stops at the call.',
        `- who: the one whose own attempt is uncertain${rules.others ? (names.length ? `: ${joined(names)}, or anyone else in the scene` : '') : (names.length ? `. Only ${joined(names)} may be called on` : '')}.`,
        `- stat: ${joined(stats)}.${skills.length ? ` skill, when one fits (leave it out otherwise): ${joined(skills)}.` : ''}`,
        `- difficulty: ${joined(DIFFICULTIES.map(d => d.label.toLowerCase()))}. Judge the task and the circumstances, never who attempts it: their ability is added by the dice. Medium is the usual call.`,
        '- edge: advantage or disadvantage, only when the circumstances plainly help or hinder. Leave it out otherwise.',
        '- why: a few words on what could go wrong.',
        `When something is done to a character who can resist it, the one resisting rolls and the one acting does not: <${SAVE} who="Ines" stat="${second.name}" against="Muzen" with="${last.name}" why="he reaches for her mind"/>. "against" and "with" name whose stat sets the difficulty. When the danger is the world's (poison, a fall, a fright), give a difficulty instead.`,
        rules.often === 'freely'
            ? 'Call for a roll whenever an attempt could plausibly fail. Routine actions simply succeed.'
            : 'Most replies need no roll. Call for one only when the stakes are real; routine actions simply succeed.',
    ].join('\n');
}

// ─── The player's own roll ──────────────────────────────────────────────────

/**
 * The player's own roll, rolled now, as the tag that rides on the message
 * they send.
 * @param {object} pick
 * @param {object} pick.who           the player character rolling
 * @param {string} pick.attributeId   the stat
 * @param {string} [pick.skillId]     a skill, from any stat's list
 * @param {boolean} [pick.save]       a saving throw, not a check
 * @param {string} [pick.difficulty]  a difficulty's id; the usual one when left out
 * @param {string} [pick.edge]        'advantage' or 'disadvantage'
 * @param {string} [pick.why]
 * @param {{ attributes: object[], rules: object }} table
 * @returns {string | null}  null when the stat isn't on the list
 */
export function ownRoll({ who, attributeId, skillId = '', save = false, difficulty = '', edge = '', why = '' }, { attributes, rules }, int = fairInt) {
    const stat = attributes.find(a => a.id === attributeId);
    if (!who || !stat) return null;
    const skill = save ? null : attributes.flatMap(a => a.skills).find(s => s.id === skillId) || null;
    const kind = save ? SAVE : CHECK;
    const word = DIFFICULTIES.find(d => d.id === difficulty) || DIFFICULTIES.find(d => d.id === rules.usual);
    const call = { who: who.name, stat: stat.name, skill: skill ? skill.name : '', difficulty: word.label, against: '', with: '', edge: EDGES.includes(edge) ? edge : '', why };
    const mine = (name) => (keyOf(name) === keyOf(who.name) ? who : null);    // the roll is this character's whatever else the library holds under the name
    return writeRoll(kind, rollCall(kind, call, { find: mine, attributes, rules }, int), { sealed: true });
}

/** A message's words with a roll's tag added at the end, on a line of its own. */
export const withRoll = (text, tag) => `${String(text ?? '').replace(/\s+$/, '')}\n\n${tag}`;

/** What a character's sheet adds to a roll on a stat (and a skill): { mod, prof }. For showing the bonus before the roll. */
export function sheetBonus(character, attribute, { skillId = '', save = false, rules }) {
    const sheet = character && character.stats;
    if (!sheet || !attribute) return { mod: 0, prof: 0 };
    const practised = save ? sheet.saves.includes(attribute.id) : !!skillId && sheet.skills.includes(skillId);
    return { mod: modifier(scoreOf(sheet, attribute.id)), prof: practised ? rules.proficiency : 0 };
}

// ─── The dice tool ──────────────────────────────────────────────────────────
//
// The way DES has the narrator ask for a roll (Dazia, 19 Dec 2026: "We need
// the rolling feature to be functionally the same as DES, tool call in the
// story when it demands it then continuing the story based on the roll"):
// a function tool, through SillyTavern's own tool calling. The model calls
// it in the middle of the story, the roll is made on the roller's sheet and
// handed back as the tool's result, and SillyTavern asks the model again by
// itself, so the story goes on in a new reply with the result in front of
// it. Used whenever the connection can call tools; the roll tag above is
// what is asked for when it can't.

/** The tool's name, as the model sees it. */
export const DICE_TOOL = 'dwe_roll';

const one = (v, max = 80) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/**
 * The tool as SillyTavern's tool calling takes it, without what it does
 * (src/dicePlay.js adds that). The stats are not a fixed list here, since
 * the tool is registered once and the chapter in play names them: the
 * rules sent with every reply list them, and a stat that is not on the
 * sheet is answered in words.
 */
export function toolDefinition() {
    const difficulties = DIFFICULTIES.map(d => d.label);
    return {
        name: DICE_TOOL,
        displayName: 'Dice roll',
        description: 'Rolls a d20 check or saving throw for a character, on their own sheet, against a difficulty you set or against another character. Call it at the moment an attempt in the story could plausibly fail and failing would matter; the result comes back to you, is final, and you then carry the story on from it. Never roll or decide such an outcome yourself.',
        parameters: {
            type: 'object',
            properties: {
                kind: { type: 'string', enum: [CHECK, SAVE], description: 'check: a character\'s own uncertain attempt (the usual). save: a character resists something done to them.' },
                who: { type: 'string', description: 'Who rolls: the character attempting it, or for a save the one resisting, by name as they appear in the scene.' },
                stat: { type: 'string', description: 'The stat the roll is made with, by name, from the list the rules give.' },
                skill: { type: 'string', description: 'For a check, the skill that fits, by name from the rules\' list; empty when none does. Never for a save.' },
                difficulty: { type: 'string', enum: difficulties, description: 'How hard the task is, judged from the task and the circumstances, never from who attempts it. For a save the world imposes (poison, a fall, a fright) too.' },
                edge: { type: 'string', enum: ['none', ...EDGES], description: 'advantage or disadvantage only when the circumstances plainly help or hinder; none otherwise.' },
                against: { type: 'string', description: 'For a save a character imposes: that character\'s name. Their stat then sets the difficulty.' },
                with: { type: 'string', description: 'For a save a character imposes: the stat of theirs that sets the difficulty.' },
                why: { type: 'string', description: 'A few words on what could go wrong.' },
            },
            required: ['who', 'stat', 'why'],
        },
    };
}

/**
 * What the model passed the tool, as a roll's kind and the fields of a
 * call (the same fields a roll tag carries). Anything else is ignored.
 */
export function callOfTool(args) {
    const a = args && typeof args === 'object' ? args : {};
    const kind = keyOf(a.kind) === SAVE ? SAVE : CHECK;
    const edge = edgeOf(a.edge);
    const fields = { who: one(a.who, 60), stat: one(a.stat, 60), why: one(a.why, 200) };
    if (kind === CHECK) Object.assign(fields, { skill: one(a.skill, 60), difficulty: one(a.difficulty, 30), edge });
    else Object.assign(fields, { against: one(a.against, 60), with: one(a.with, 60), difficulty: one(a.difficulty, 30) });
    return { kind, fields };
}

/** Whether a call names a stat (or a skill) the chapter's sheet has. */
export function knowsStat(attributes, fields) {
    const written = statAndSkill(fields);
    return !!(findStat(attributes, written.stat) || findSkill(attributes, written.skill || written.stat));
}

/** What makes two calls the same roll: who, what kind, on what, against what, with what edge. */
function sameKey(kind, f) {
    const k = (v) => keyOf(v || '');
    return [kind, k(f.who), k(f.stat), k(f.skill), k(f.against), k(f.with), k(f.against ? '' : f.difficulty), k(f.edge)].join('|');
}

/**
 * A roll already made for the same call since the player last wrote, or
 * null: the model asking the tool twice for one moment (a repeated call,
 * a new version of the reply) gets the result the dice gave, never a
 * second throw. Read from the chat, where every roll is kept.
 * @param {object[]} messages  SillyTavern's chat
 * @param {string} kind
 * @param {object} fields  the call as the dice would write it (rollCall's fields, so names are the sheet's)
 */
export function rolledSince(messages, kind, fields) {
    const list = Array.isArray(messages) ? messages : [];
    const key = sameKey(kind, fields);
    for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        if (!m) continue;
        if (m.is_user) break;
        const found = readRolls(m.mes).filter(r => r.rolled && r.kind === kind && sameKey(r.kind, r.fields) === key);
        if (found.length) return { kind, fields: found[found.length - 1].fields };
    }
    return null;
}

/** The tool's answer: the roll in words, final, and what to do with it. */
export function toolAnswer(kind, fields, { again = false } = {}) {
    return [
        `${again ? 'This roll was already made; the dice do not roll it twice. ' : ''}The game's own dice rolled it, and the result is final:`,
        verdictLine(kind, fields),
        'Now carry the story on from this moment, narrating what the result means, with its margin in mind. Do not roll for it again, undo it, soften it or let luck reverse it.',
    ].join('\n');
}

/**
 * What the narrator is told about calling for rolls when it has the tool.
 * '' when it may not, or there are no stats to roll on.
 */
export function toolRulesText({ rules, attributes, players = [] }) {
    if (!rules || !rules.on || !rules.narrator || !attributes || !attributes.length) return '';
    const stats = attributes.map(a => a.name);
    const skills = attributes.flatMap(a => a.skills.map(s => s.name));
    const names = players.map(p => p.name).filter(Boolean);
    return [
        `Dice. Some outcomes are decided by a roll, not by you. When a character attempts something that could plausibly fail, and failing would matter to the story, call the ${DICE_TOOL} tool at that moment instead of deciding how it goes. The game rolls on the character's own sheet and gives you the result, which is final; then carry the story on from it, narrating what it means. Never invent a roll or a result without the tool.`,
        `- who: the one whose own attempt is uncertain${rules.others ? (names.length ? `: ${joined(names)}, or anyone else in the scene` : '') : (names.length ? `. Only ${joined(names)} may be called on` : '')}.`,
        `- stat: ${joined(stats)}.${skills.length ? ` skill, when one fits: ${joined(skills)}.` : ''}`,
        `- difficulty: ${joined(DIFFICULTIES.map(d => d.label.toLowerCase()))}. Judge the task and the circumstances, never who attempts it: their ability is added by the dice. Medium is the usual call.`,
        '- When something is done to a character who can resist it, call it with kind "save": the one resisting rolls, with "against" and "with" naming whose stat sets the difficulty, or a difficulty when the danger is the world\'s.',
        'A tool call does not change how a reply ends: after the result, write the story on, and end the reply as you are asked to.',
        rules.often === 'freely'
            ? 'Call for a roll whenever an attempt could plausibly fail. Routine actions simply succeed.'
            : 'Most replies need no roll. Call for one only when the stakes are real; routine actions simply succeed.',
    ].join('\n');
}
