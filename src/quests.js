/**
 * Quests: what a story's player characters are working toward. Pure.
 *
 * A story keeps its quests, so they carry from one chapter to the next.
 * They sit with the story in the world's file (`story.quests`), made safe
 * by normalizeQuests:
 *
 *     { v, narrator, list: [quest], cut, answered: [key] }
 *     quest: { id, title, details, main, status, from, addedAt, addedIn, endedAt, endedIn, outcome }
 *
 * - Every quest has its own id (q_…). Nothing finds a quest by its words
 *   or by its place in a list.
 * - `status`: 'open', 'done' (completed) or 'dropped' (abandoned). A quest
 *   that ended is kept, with when and in which chapter, and can be opened
 *   again. Only deleting takes one away.
 * - At most one open quest is the main quest (`main`); the rest are side
 *   quests.
 * - `cut`: a "cut to this quest" asked for and not yet over (see armCut).
 * - `narrator`: whether replies may point out a quest that opened or was
 *   settled ('suggest'), or never do ('off'). The narrator never changes
 *   the list itself: what it points out is offered to the player, who
 *   takes it or doesn't (suggestionsFrom).
 * - `answered`: the suggestions the player has already answered, so one
 *   isn't made twice.
 *
 * This file brings in only src/noteTags.js (which brings in nothing), so
 * src/model.js can use it for a story and src/speech.js can list its tag.
 * A new quest's id is made by the caller (`newId('q')` in model.js).
 */

import { noteTagsIn } from './noteTags.js';

export const QUESTS_VERSION = 1;
export const QUEST_STATUS = Object.freeze(['open', 'done', 'dropped']);
/** Who brought a quest: the player wrote it, or took one the narrator pointed out, or took an idea asked for. */
export const QUEST_SOURCES = Object.freeze(['player', 'narrator', 'idea']);
export const NARRATOR_MODES = Object.freeze(['suggest', 'off']);
export const MAX_QUESTS = 200;
export const MAX_TITLE = 120;
export const MAX_DETAILS = 600;
export const MAX_OUTCOME = 300;
export const MAX_WHEN = 80;
export const MAX_ANSWERED = 150;
/** How many of the newest messages are read for what the narrator pointed out. */
export const SUGGEST_WINDOW = 20;
/** The tag a reply carries its quest notes in. */
export const QUEST_TAG = 'quests';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const line = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const time = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
const validId = (v, prefix) => typeof v === 'string' && new RegExp(`^${prefix}_[a-z0-9]{4,32}$`).test(v);

/** Two titles are the same quest when they match this: case, punctuation and spacing apart. */
export const titleKey = (s) => line(String(s ?? ''), 200).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function emptyQuests() {
    return { v: QUESTS_VERSION, narrator: NARRATOR_MODES[0], list: [], cut: null, answered: [] };
}

function normalizeQuest(raw) {
    if (!isObj(raw) || !validId(raw.id, 'q')) return null;
    const title = line(raw.title, MAX_TITLE);
    if (!title) return null;
    const status = QUEST_STATUS.includes(raw.status) ? raw.status : 'open';
    const ended = status !== 'open';
    return {
        id: raw.id,
        title,
        details: line(raw.details, MAX_DETAILS),    // what is known about it; the narrator is told this
        main: raw.main === true,
        status,
        from: QUEST_SOURCES.includes(raw.from) ? raw.from : 'player',
        addedAt: time(raw.addedAt),
        addedIn: validId(raw.addedIn, 'ch') ? raw.addedIn : '',    // the chapter being played when it was added; '' when added from the story's screen
        endedAt: ended ? time(raw.endedAt) : 0,
        endedIn: ended && validId(raw.endedIn, 'ch') ? raw.endedIn : '',
        outcome: ended ? line(raw.outcome, MAX_OUTCOME) : '',    // how it ended, in a line
    };
}

function normalizeCut(raw, list) {
    if (!isObj(raw) || !validId(raw.chapterId, 'ch') || !Number.isInteger(raw.at) || raw.at < 0) return null;
    const quest = list.find(q => q.id === raw.questId);
    if (!quest || quest.status !== 'open') return null;
    return { questId: quest.id, when: cleanWhen(raw.when), chapterId: raw.chapterId, at: raw.at, armedAt: time(raw.armedAt) };
}

/** A story's quests made safe. Anything malformed is dropped; a second open main quest becomes a side quest. */
export function normalizeQuests(raw) {
    const r = isObj(raw) ? raw : {};
    const seen = new Set();
    const list = [];
    let hasMain = false;
    for (const item of Array.isArray(r.list) ? r.list : []) {
        const q = normalizeQuest(item);
        if (!q || seen.has(q.id) || list.length >= MAX_QUESTS) continue;
        seen.add(q.id);
        if (q.main && q.status === 'open') { if (hasMain) q.main = false; else hasMain = true; }
        list.push(q);
    }
    return {
        v: QUESTS_VERSION,
        narrator: NARRATOR_MODES.includes(r.narrator) ? r.narrator : NARRATOR_MODES[0],
        list,
        cut: normalizeCut(r.cut, list),
        answered: [...new Set((Array.isArray(r.answered) ? r.answered : []).filter(k => typeof k === 'string' && k && k.length <= 260))].slice(-MAX_ANSWERED),
    };
}

// ─── Reading ───────────────────────────────────────────────────────────────

export const findQuest = (log, id) => (log ? log.list.find(q => q.id === id) || null : null);

/** The open quests: the main quest first, then the side quests in the order they were added. */
export function openQuests(log) {
    const open = (log ? log.list : []).filter(q => q.status === 'open');
    return [...open.filter(q => q.main), ...open.filter(q => !q.main)];
}

/** The quests that ended, the latest first. */
export function endedQuests(log) {
    return (log ? log.list : []).filter(q => q.status !== 'open').sort((a, b) => b.endedAt - a.endedAt);
}

export const mainQuest = (log) => openQuests(log).find(q => q.main) || null;

// ─── Changing. Each answers a new log; the one given is never changed. ─────

const withList = (log, list) => ({ ...log, list });
const onlyMain = (list, id) => list.map(q => (q.status === 'open' && q.main && q.id !== id ? { ...q, main: false } : q));
const dropCutOf = (log, id) => (log.cut && log.cut.questId === id ? { ...log, cut: null } : log);

/**
 * A new open quest at the end of the list: { log, quest, added }.
 * `quest` is null when it has no title, no usable id, or the list is
 * full. A title an open quest already has adds nothing and answers that
 * quest (`added` false), so one quest is never listed twice.
 * @param {object} fields  { id, title, details, main, from, chapterId }
 */
export function addQuest(log, { id, title, details = '', main = false, from = 'player', chapterId = '' } = {}, now = Date.now()) {
    const clean = line(title, MAX_TITLE);
    if (!clean || !validId(id, 'q')) return { log, quest: null, added: false };
    const same = log.list.find(q => q.status === 'open' && titleKey(q.title) === titleKey(clean));
    if (same) return { log, quest: same, added: false };
    if (log.list.length >= MAX_QUESTS || log.list.some(q => q.id === id)) return { log, quest: null, added: false };
    const quest = normalizeQuest({ id, title: clean, details, main: main === true, status: 'open', from, addedAt: now, addedIn: chapterId });
    const list = [...(quest.main ? onlyMain(log.list, quest.id) : log.list), quest];
    return { log: withList(log, list), quest, added: true };
}

/**
 * A quest's words changed: whichever of { title, details, outcome } `patch`
 * holds. An empty title changes nothing; an outcome is only kept on a quest
 * that ended. The same log back when there is nothing to change.
 */
export function editQuest(log, id, patch) {
    const old = findQuest(log, id);
    if (!old || !isObj(patch)) return log;
    const next = { ...old };
    if ('title' in patch && line(patch.title, MAX_TITLE)) next.title = patch.title;
    if ('details' in patch) next.details = patch.details;
    if ('outcome' in patch) next.outcome = patch.outcome;
    const clean = normalizeQuest(next);
    if (!clean || (clean.title === old.title && clean.details === old.details && clean.outcome === old.outcome)) return log;
    return withList(log, log.list.map(q => (q.id === id ? clean : q)));
}

/** Makes an open quest the main quest (the one that was becomes a side quest), or, with `on` false, a side quest. */
export function setMain(log, id, on = true) {
    const old = findQuest(log, id);
    if (!old || old.status !== 'open' || old.main === on) return log;
    return withList(log, (on ? onlyMain(log.list, id) : log.list).map(q => (q.id === id ? { ...q, main: on } : q)));
}

/**
 * An open quest ended: completed ('done') or abandoned ('dropped'). It stays
 * in the list. A cut to it that was waiting is called off.
 * @param {object} [how]  { status, outcome, chapterId }
 */
export function endQuest(log, id, { status = 'done', outcome = '', chapterId = '' } = {}, now = Date.now()) {
    const old = findQuest(log, id);
    if (!old || old.status !== 'open' || status === 'open' || !QUEST_STATUS.includes(status)) return log;
    const ended = normalizeQuest({ ...old, status, outcome, endedAt: now, endedIn: chapterId });
    return dropCutOf(withList(log, log.list.map(q => (q.id === id ? ended : q))), id);
}

/** A quest that ended is open again. It comes back as the main quest only when no other quest is. */
export function reopenQuest(log, id) {
    const old = findQuest(log, id);
    if (!old || old.status === 'open') return log;
    const main = old.main && !mainQuest(log);
    return withList(log, log.list.map(q => (q.id === id ? normalizeQuest({ ...old, status: 'open', main }) : q)));
}

/** Takes a quest out of the list for good. */
export function removeQuest(log, id) {
    if (!findQuest(log, id)) return log;
    return dropCutOf(withList(log, log.list.filter(q => q.id !== id)), id);
}

/** Whether replies may point out quests ('suggest') or never do ('off'). */
export function setNarrator(log, mode) {
    return NARRATOR_MODES.includes(mode) && mode !== log.narrator ? { ...log, narrator: mode } : log;
}

/**
 * A story's quests changed inside its world: `change(quests)` answers the
 * new quests, or the same ones for nothing to do. The same world back when
 * the story isn't there or nothing changed.
 */
export function changeQuests(world, storyId, change, now = Date.now()) {
    let hit = false;
    const campaigns = world.campaigns.map(c => (c.stories.some(s => s.id === storyId) ? {
        ...c,
        stories: c.stories.map(s => {
            if (s.id !== storyId) return s;
            const before = s.quests || emptyQuests();
            const after = change(before);
            if (!after || after === before) return s;
            hit = true;
            return { ...s, quests: normalizeQuests(after) };
        }),
    } : c));
    return hit ? { ...world, campaigns, updatedAt: now } : world;
}

/** A story's quests inside a world, or null when the story isn't there. */
export function questsOf(world, storyId) {
    for (const c of world ? world.campaigns : []) {
        const story = c.stories.find(s => s.id === storyId);
        if (story) return story.quests || emptyQuests();
    }
    return null;
}

// ─── Cut to a quest ────────────────────────────────────────────────────────
//
// The player picks a quest while playing and the next reply is the cut: a
// short passage that sums up what passes until the quest begins, then the
// quest's first scene, with the first move left to the player. Nothing of
// the player's goes into the chat; the instruction rides the reply
// (src/prompts.js). The cut holds while that reply is asked for again
// (regenerate, another version) and is over once the story moves on.

/** "When" as the player typed it, safe to put in the instruction. */
export function cleanWhen(when) {
    return line(String(when ?? '').replace(/[[\]]/g, ''), MAX_WHEN).replace(/[.\u3002]+$/, '');
}

/**
 * Asks for a cut to an open quest, which becomes the main quest.
 * @param {object} where
 * @param {string} where.chapterId  the chapter being played
 * @param {number} where.at         how many messages its chat holds now: where the cut's reply will stand
 * @param {string} [where.when]     when the quest begins, in the player's words
 */
export function armCut(log, id, { chapterId, at, when = '' } = {}, now = Date.now()) {
    const quest = findQuest(log, id);
    if (!quest || quest.status !== 'open' || !validId(chapterId, 'ch') || !Number.isInteger(at) || at < 0) return log;
    return { ...setMain(log, id, true), cut: { questId: id, when: cleanWhen(when), chapterId, at, armedAt: now } };
}

export const clearCut = (log) => (log.cut ? { ...log, cut: null } : log);

/** The cut waiting in this chapter: { cut, quest }, or null. */
export function cutOf(log, chapterId) {
    if (!log || !log.cut || log.cut.chapterId !== chapterId) return null;
    const quest = findQuest(log, log.cut.questId);
    return quest && quest.status === 'open' ? { cut: log.cut, quest } : null;
}

/**
 * Whether a cut is over, as a reply is about to be asked for. `type` is
 * SillyTavern's word for the request and `length` how many messages the
 * chat holds at that moment. The cut's own reply stands at `cut.at`: a new
 * reply after it means the story has moved on, while asking for that same
 * reply again (regenerate, another version, continue) keeps the cut.
 */
export function cutIsOver(cut, type, length) {
    if (!cut) return false;
    if (type === 'normal' || type === undefined) return length > cut.at;
    if (type === 'regenerate' || type === 'swipe' || type === 'continue') return length > cut.at + 1;
    return false;
}

// ─── What the narrator is told ─────────────────────────────────────────────

const sentence = (s) => (/[.!?\u2026]$/.test(s) ? s : `${s}.`);
/** "Jack", "Jack and Eli", "Jack, Eli and Roxy". */
const joined = (names) => { const l = names.map(v => line(v, 80)).filter(Boolean); return l.length <= 1 ? l[0] || '' : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`; };
const quoted = (s) => String(s).replace(/[[\]]/g, '').replace(/"([^"]*)"/g, '\u201c$1\u201d').replace(/"/g, '\u201d');
const told = (q) => (q.details ? `${sentence(q.title)} ${q.details}` : q.title);

/** The quests as the narrator is told them before each reply; '' when there is nothing to tell. */
export function questsPrompt(log) {
    const open = openQuests(log);
    const ended = endedQuests(log).slice(0, 6);
    if (!open.length && !ended.length) return '';
    const main = open.find(q => q.main);
    const side = open.filter(q => !q.main);
    const out = ['Quests: what the player characters are working toward in this story.'];
    if (main) out.push(`Main quest: ${told(main)}`);
    if (side.length) out.push(main ? 'Side quests:' : 'Open quests:', ...side.map(q => `- ${told(q)}`));
    if (!open.length) out.push('No quest is open right now.');
    if (ended.length) out.push('Ended earlier:', ...ended.map(q => `- ${q.title} (${q.status === 'done' ? 'completed' : 'abandoned'}${q.outcome ? `: ${q.outcome}` : ''})`));
    if (open.length) out.push('Let the open quests shape what the world offers. Never complete or advance one for the player characters: that is theirs to play.');
    return out.join('\n');
}

/** How a reply points out a quest, when the narrator may; '' when it may not. The tag is listed in src/speech.js (NOTE_TAGS), so it never shows as words. */
export function questRulesPrompt(log) {
    if (!log || log.narrator !== 'suggest') return '';
    return [
        `When a reply gives the player characters a new goal worth keeping track of, or plainly settles a quest that is open, note it after the end of that reply inside a ${QUEST_TAG} tag, one line each, with nothing else in the tag:`,
        `<${QUEST_TAG}>`,
        'new: a few words that name the goal',
        'done: the quest\'s title, as it is listed',
        `</${QUEST_TAG}>`,
        'Most replies need no tag at all. The player decides what to do with a note, so never treat a noted quest as taken or finished, and never mention the tag in the story.',
    ].join('\n');
}

/**
 * The instruction for the cut waiting in this chapter; '' when none is.
 * @param {object} log
 * @param {object} play
 * @param {string} play.chapterId
 * @param {string|string[]} [play.players]  the player characters' names: a list, or already joined ("Jack and Eli")
 */
export function cutPrompt(log, { chapterId, players = '' } = {}) {
    const found = cutOf(log, chapterId);
    if (!found) return '';
    const { cut, quest } = found;
    const who = (Array.isArray(players) ? joined(players) : line(players, 200)) || 'the player characters';
    const others = openQuests(log).filter(q => q.id !== quest.id).slice(0, 6).map(q => quoted(q.title));
    return [
        `[Skip ahead to a quest. ${who} chose to go straight to this quest: "${quoted(quest.title)}".${quest.details ? ` What is known about it: ${quoted(quest.details)}` : ''}`,
        'Write this reply as the cut. Begin with a short passage, a paragraph or two, that sums up what passes between now and the moment the quest begins: the travel, the rest, the errands, and how long they take. Tell it in summary and play none of it out.',
        cut.when ? `The quest begins ${cut.when}.` : 'Judge how much time passes from the quest itself: hours or days, whatever is plausible.',
        `Then open the quest's first scene at its threshold: where it is, who is there, and the first thing that happens. Stop there, with the first move left to ${who}. Do not play the quest or settle any part of it in this reply.`,
        others.length ? `The other open quests (${others.join('; ')}) stay as they are unless the skip plainly touches them.` : '',
        'Everything else asked of your replies still holds.]',
    ].filter(Boolean).join(' ');
}

// ─── What the narrator pointed out ─────────────────────────────────────────

const MARK_LINE = /^[\s\-*\u2022]*\b(new|done)\b\s*[:=\-\u2013]\s*(.+)$/i;
const MAX_MARKS = 6;

/** The notes inside one quests tag: [{ kind: 'new' | 'done', title }]. */
export function marksIn(inner) {
    const out = [];
    for (const raw of String(inner ?? '').split('\n')) {
        const m = MARK_LINE.exec(raw);
        if (!m) continue;
        const title = line(line(m[2], 400).replace(/[.\u3002]+$/, '').replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, ''), MAX_TITLE).replace(/[.\u3002]+$/, '');    // without the quotation marks or the full stop a model may wrap it in
        if (title) out.push({ kind: m[1].toLowerCase(), title });
        if (out.length >= MAX_MARKS) break;
    }
    return out;
}

/** Every quest note in a message's text. The tag is a note tag (src/noteTags.js), which is also what keeps it out of the words. */
export function marksOf(text) {
    const src = String(text ?? '');
    if (!src.includes(`<${QUEST_TAG}`)) return [];
    return noteTagsIn(src, QUEST_TAG).flatMap(note => marksIn(note.inner)).slice(0, MAX_MARKS);
}

/** A short number from a text, the same every time: tells one reply's note from another's. */
function stamp(text) {
    let h = 2166136261;
    for (const ch of String(text ?? '')) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
    return (h >>> 0).toString(36);
}

/** The open quest a "done" note means: the one with that title, or the only one whose title holds it or is held by it. */
function questMeant(open, title) {
    const key = titleKey(title);
    if (!key) return null;
    const exact = open.find(q => titleKey(q.title) === key);
    if (exact) return exact;
    if (key.length < 4) return null;
    const near = open.filter(q => { const k = titleKey(q.title); return k.length >= 4 && (k.includes(key) || key.includes(k)); });
    return near.length === 1 ? near[0] : null;
}

/**
 * What the narrator pointed out in the latest replies and the player has
 * not answered yet, oldest first:
 * [{ key, kind: 'new' | 'done', title, questId }].
 * Read from the messages as they stand, so a reply that was swiped away,
 * edited or deleted takes its notes with it. A "new" quest the story
 * already lists (open or ended) is left out, and so is a "done" that
 * matches no open quest.
 * @param {object[]} messages  SillyTavern's own list
 */
export function suggestionsFrom(log, messages, { window = SUGGEST_WINDOW } = {}) {
    if (!log || log.narrator !== 'suggest') return [];
    const list = Array.isArray(messages) ? messages : [];
    const open = openQuests(log);
    const known = new Set(log.list.map(q => titleKey(q.title)));
    const answered = new Set(log.answered);
    const found = new Map();
    for (let i = Math.max(0, list.length - window); i < list.length; i++) {
        const m = list[i];
        if (!m || m.is_user || m.is_system || typeof m.mes !== 'string' || !m.mes.includes(`<${QUEST_TAG}`)) continue;
        for (const mark of marksOf(m.mes)) {
            if (mark.kind === 'new') {
                const key = `new|${titleKey(mark.title)}`;
                if (key === 'new|' || known.has(titleKey(mark.title)) || answered.has(key)) continue;
                found.delete(key);
                found.set(key, { key, kind: 'new', title: mark.title, questId: '' });
            } else {
                const quest = questMeant(open, mark.title);
                if (!quest) continue;
                const key = `done|${quest.id}|${stamp(m.mes)}`;
                if (answered.has(key)) continue;
                for (const [k, s] of found) if (s.kind === 'done' && s.questId === quest.id) found.delete(k);    // only the latest word on one quest
                found.set(key, { key, kind: 'done', title: quest.title, questId: quest.id });
            }
        }
    }
    return [...found.values()];
}

/** Notes that a suggestion was answered (taken or turned down), so it isn't made again. */
export function answerSuggestion(log, key) {
    if (typeof key !== 'string' || !key || log.answered.includes(key)) return log;
    return { ...log, answered: [...log.answered, key].slice(-MAX_ANSWERED) };
}
