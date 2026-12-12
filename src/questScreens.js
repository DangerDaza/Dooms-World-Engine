/**
 * Quests on the page, as HTML strings. Pure: a story's quests and what the
 * screen is asking in, markup out; src/questActions.js does what the
 * buttons say.
 *
 * The same list is drawn in two places: the "Quests" part of a story's
 * screen, and the chapter view's drawer (the one its tools share), where a
 * quest can also be cut to. Every button is in plain sight (a quest's less
 * used ones sit behind its "More" button, which is itself one).
 *
 * One open quest (styles in quests.css):
 *
 *     <li class="dwe-quest dwe-quest-main" data-quest="q_…">
 *         <div class="dwe-quest-text">tag, title, what is known, where it came from</div>
 *         <div class="dwe-quest-tools">Complete, Cut to it, Edit, More</div>
 *         <div class="dwe-quest-extra">Make it the main quest, Abandon, Delete</div>     (after More)
 *     </li>
 *
 * ui: { adding, editing: id|'', more: id|'', confirming: id|'', cutting: id|'', ended: boolean, error: '' }
 */

import { esc } from './html.js';
import { chapterName } from './model.js';
import { when as ago } from './words.js';
import { openQuests, endedQuests, cutOf, marksIn, MAX_TITLE, MAX_DETAILS, MAX_OUTCOME, MAX_WHEN } from './quests.js';

export const BLANK_QUEST_UI = Object.freeze({ adding: false, editing: '', more: '', confirming: '', cutting: '', ended: false, error: '' });

/** A pennant on its pole: the mark of the Quests button. Drawn for this project, like the symbols in src/icons.js. */
export const QUEST_ICON = '<svg class="dwe-icon dwe-quest-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 21V3.5"/><path d="M6 4.5h12l-3 4 3 4H6"/></svg>';

const TICK = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>';

/** "Chapter 3" or the chapter's own title, for a chapter of this story; '' for one that isn't in it. */
function chapterLabel(chapters, id) {
    const i = id ? (chapters || []).findIndex(c => c.id === id) : -1;
    return i < 0 ? '' : chapterName(chapters[i], i + 1);
}

const FROM = { narrator: 'pointed out by the narrator', idea: 'from a quest idea' };

function openMeta(q, chapters) {
    const where = chapterLabel(chapters, q.addedIn);
    return [where ? `Added in ${where}` : '', FROM[q.from] || ''].filter(Boolean).join(' · ');
}

function endedMeta(q, chapters, now) {
    const where = chapterLabel(chapters, q.endedIn);
    const days = ago(q.endedAt, now);
    return [where ? `in ${where}` : '', days].filter(Boolean).join(' · ');
}

/** The form that adds a quest, or changes one's words. */
function questForm(q, { main = false } = {}) {
    const ended = !!q && q.status !== 'open';
    return `<form class="dwe-add-form dwe-quest-form" data-action="quest-save" data-id="${esc(q ? q.id : '')}">
        <label class="dwe-field"><span>Quest</span><input class="dwe-input" name="title" maxlength="${MAX_TITLE}" value="${esc(q ? q.title : '')}" placeholder="What is to be done, in a few words" autocomplete="off" required autofocus></label>
        <label class="dwe-field"><span>What is known about it (the narrator is told this)</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="details" maxlength="${MAX_DETAILS}" rows="3" placeholder="Who asked, where it leads, what stands in the way. You can leave it empty.">${esc(q ? q.details : '')}</textarea></label>
        ${ended
        ? `<label class="dwe-field"><span>How it ended</span><input class="dwe-input" name="outcome" maxlength="${MAX_OUTCOME}" value="${esc(q.outcome)}" placeholder="In one line. You can leave it empty." autocomplete="off"></label>`
        : `<label class="dwe-check"><input type="checkbox" name="main"${(q ? q.main : main) ? ' checked' : ''}> <span>This is the main quest</span></label>`}
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">${q ? 'Save' : 'Add quest'}</button><button type="button" class="dwe-btn" data-action="quest-cancel">Cancel</button></div>
    </form>`;
}

/** Asking when a quest begins, before cutting to it. */
function cutForm(q) {
    return `<form class="dwe-add-form dwe-quest-form dwe-quest-cutform" data-action="quest-cut" data-id="${esc(q.id)}">
        <p class="dwe-quest-ask">The next reply skips ahead to this quest: a short passage for the time between, then its first scene, with the first move left to you. It becomes the main quest.</p>
        <label class="dwe-field"><span>When does it begin? You can leave it empty.</span><input class="dwe-input" name="when" maxlength="${MAX_WHEN}" placeholder="by nightfall, after the thaw, next market day" autocomplete="off" autofocus></label>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Cut to it</button><button type="button" class="dwe-btn" data-action="quest-cancel">Cancel</button></div>
    </form>`;
}

function openRow(q, ui, { chapters, canCut }) {
    const id = esc(q.id);
    if (ui.editing === q.id) return `<li class="dwe-quest dwe-quest-editing" data-quest="${id}">${questForm(q)}</li>`;
    const meta = openMeta(q, chapters);
    const text = `<div class="dwe-quest-text">${q.main ? '<span class="dwe-quest-tag dwe-quest-tag-main">Main quest</span>' : ''}<span class="dwe-quest-title">${esc(q.title)}</span>${q.details ? `<p class="dwe-quest-details">${esc(q.details)}</p>` : ''}${meta ? `<span class="dwe-item-meta">${esc(meta)}</span>` : ''}</div>`;
    if (ui.cutting === q.id && canCut) return `<li class="dwe-quest${q.main ? ' dwe-quest-main' : ''}" data-quest="${id}">${text}${cutForm(q)}</li>`;
    const more = ui.more === q.id;
    const extra = ui.confirming === q.id
        ? `<div class="dwe-quest-extra"><span class="dwe-confirm">Delete "${esc(q.title)}" for good? Abandon keeps it in the story's record instead.</span>
            <button type="button" class="dwe-btn dwe-btn-danger" data-action="quest-delete-yes" data-id="${id}">Delete</button><button type="button" class="dwe-btn" data-action="quest-cancel">Keep</button></div>`
        : more ? `<div class="dwe-quest-extra">
            <button type="button" class="dwe-btn" data-action="quest-main" data-id="${id}" data-on="${q.main ? '0' : '1'}">${q.main ? 'Make it a side quest' : 'Make it the main quest'}</button>
            <button type="button" class="dwe-btn" data-action="quest-drop" data-id="${id}" title="Give this quest up. It stays in the ended quests and can be opened again.">Abandon</button>
            <button type="button" class="dwe-btn" data-action="quest-delete-ask" data-id="${id}">Delete</button></div>` : '';
    return `<li class="dwe-quest${q.main ? ' dwe-quest-main' : ''}" data-quest="${id}">${text}
        <div class="dwe-quest-tools">
            <button type="button" class="dwe-btn dwe-quest-done" data-action="quest-done" data-id="${id}" title="This quest is completed. It moves to the ended quests.">${TICK}Complete</button>
            ${canCut ? `<button type="button" class="dwe-btn" data-action="quest-cut-open" data-id="${id}" title="Skip ahead: the next reply sums up the time between, then opens this quest">Cut to it</button>` : ''}
            <button type="button" class="dwe-btn" data-action="quest-edit-open" data-id="${id}">Edit</button>
            <button type="button" class="dwe-btn dwe-quest-more" data-action="quest-more" data-id="${id}" aria-expanded="${more || ui.confirming === q.id ? 'true' : 'false'}">More</button>
        </div>${extra}</li>`;
}

function endedRow(q, ui, { chapters, now }) {
    const id = esc(q.id);
    if (ui.editing === q.id) return `<li class="dwe-quest dwe-quest-editing" data-quest="${id}">${questForm(q)}</li>`;
    const meta = endedMeta(q, chapters, now);
    const tools = ui.confirming === q.id
        ? `<span class="dwe-confirm">Delete "${esc(q.title)}" for good?</span><button type="button" class="dwe-btn dwe-btn-danger" data-action="quest-delete-yes" data-id="${id}">Delete</button><button type="button" class="dwe-btn" data-action="quest-cancel">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="quest-reopen" data-id="${id}" title="Open this quest again">Reopen</button><button type="button" class="dwe-btn" data-action="quest-edit-open" data-id="${id}">Edit</button><button type="button" class="dwe-btn" data-action="quest-delete-ask" data-id="${id}">Delete</button>`;
    return `<li class="dwe-quest dwe-quest-over" data-quest="${id}">
        <div class="dwe-quest-text"><span class="dwe-quest-tag ${q.status === 'done' ? 'dwe-quest-tag-done' : 'dwe-quest-tag-dropped'}">${q.status === 'done' ? 'Completed' : 'Abandoned'}</span><span class="dwe-quest-title">${esc(q.title)}</span>${q.outcome ? `<p class="dwe-quest-details">${esc(q.outcome)}</p>` : ''}${meta ? `<span class="dwe-item-meta">${esc(meta)}</span>` : ''}</div>
        <div class="dwe-quest-tools">${tools}</div></li>`;
}

/** The notice while a cut is on in this chapter. */
function cutNotice(found) {
    if (!found) return '';
    return `<div class="dwe-quest-cutting" role="status"><span>Cutting to "${esc(found.quest.title)}". The reply that comes next, and any new version of it, skips ahead to this quest. Your next message ends the cut.</span>
        <button type="button" class="dwe-btn" data-action="quest-cut-cancel">Call it off</button></div>`;
}

/**
 * What the narrator pointed out, each with its two answers.
 * @param {{ key: string, kind: 'new' | 'done', title: string }[]} offers  from suggestionsFrom (src/quests.js)
 */
export function offersHtml(offers) {
    return (offers || []).map(o => `<div class="dwe-quest-offer">
        <span class="dwe-quest-offer-text"><strong>${o.kind === 'new' ? 'New quest?' : 'Completed?'}</strong> ${esc(o.title)}</span>
        <span class="dwe-quest-offer-tools"><button type="button" class="dwe-btn dwe-btn-main" data-action="quest-offer-yes" data-key="${esc(o.key)}">${o.kind === 'new' ? 'Add' : 'Mark done'}</button><button type="button" class="dwe-btn" data-action="quest-offer-no" data-key="${esc(o.key)}">${o.kind === 'new' ? 'No' : 'Not yet'}</button></span>
    </div>`).join('');
}

/**
 * A story's quests: the open ones, adding one, the ended ones, and whether
 * the narrator may point quests out.
 * @param {object} log   the story's quests (src/quests.js)
 * @param {object} ui    what the screen is asking (BLANK_QUEST_UI)
 * @param {object} [opt]
 * @param {object[]} [opt.chapters]   the story's chapters, to name where a quest was added or ended
 * @param {string} [opt.chapterId]    the chapter being played, when this is its panel: its quests can be cut to
 * @param {object[]} [opt.offers]     what the narrator pointed out and the player hasn't answered
 * @param {number} [opt.now]
 */
export function questsHtml(log, ui, { chapters = [], chapterId = '', offers = [], now = Date.now() } = {}) {
    const u = { ...BLANK_QUEST_UI, ...ui };
    const open = openQuests(log);
    const ended = endedQuests(log);
    const canCut = !!chapterId;
    const offered = offersHtml(offers);
    const rows = open.map(q => openRow(q, u, { chapters, canCut })).join('');
    const none = `<p class="dwe-empty dwe-quest-none">No open quests${ended.length ? '' : ' yet'}. ${log.narrator === 'suggest' ? 'Add one, or let the narrator point one out as you play.' : 'Add one below.'}</p>`;
    const add = u.adding
        ? `<div class="dwe-quest dwe-quest-editing dwe-quest-new">${questForm(null, { main: !open.length })}</div>`
        : '<button type="button" class="dwe-add dwe-quest-add" data-action="quest-add-open">+ New quest</button>';
    const over = !ended.length ? '' : `<button type="button" class="dwe-quest-fold" data-action="quest-ended" aria-expanded="${u.ended ? 'true' : 'false'}"><span class="dwe-quest-fold-mark" aria-hidden="true"></span>Ended quests (${ended.length})</button>
        ${u.ended ? `<ul class="dwe-quest-list dwe-quest-list-over">${ended.map(q => endedRow(q, u, { chapters, now })).join('')}</ul>` : ''}`;
    return `${u.error ? `<p class="dwe-error" role="alert">${esc(u.error)}</p>` : ''}
        ${offered ? `<div class="dwe-quest-offers" aria-label="What the narrator pointed out">${offered}</div>` : ''}
        ${canCut ? cutNotice(cutOf(log, chapterId)) : ''}
        ${rows ? `<ul class="dwe-quest-list">${rows}</ul>` : none}
        ${add}
        ${over}
        <label class="dwe-check dwe-quest-narrator"><input type="checkbox" data-action="quest-narrator"${log.narrator === 'suggest' ? ' checked' : ''}>
            <span>Let the narrator point out quests<span class="dwe-item-meta">When a reply opens a quest or settles one, it is offered to you while you play. Nothing changes until you take it.</span></span></label>`;
}

/** The "Quests" part of a story's screen. */
export function renderQuests(story, ui, { now = Date.now() } = {}) {
    return `<h2 class="dwe-h2">Quests</h2><section class="dwe-quests" aria-label="Quests of this story">${questsHtml(story.quests, ui, { chapters: story.chapters, now })}</section>`;
}

/** The name of the quests' tool in the chapter view, and of its drawer. */
export const QUEST_TOOL = 'quests';

/**
 * The Quests button in a chapter's header, with how many are open on its
 * corner. It opens the chapter view's drawer for the quests.
 * @param {object} log
 * @param {object} [opt]
 * @param {boolean} [opt.open]   the drawer is open for the quests
 * @param {number} [opt.offers]  how many things the narrator pointed out and the player hasn't answered
 */
export function questButton(log, { open = false, offers = 0 } = {}) {
    const n = openQuests(log).length;
    const label = `Quests: ${n} open${offers ? `, ${offers} pointed out by the narrator` : ''}`;
    return `<button type="button" class="dwe-ch-tool dwe-quest-button${offers ? ' dwe-quest-button-new' : ''}" data-action="quest-panel" data-drawer="${QUEST_TOOL}" aria-expanded="${open ? 'true' : 'false'}" aria-label="${esc(label)}" title="Quests">${QUEST_ICON}${n ? `<span class="dwe-ch-tool-count">${n}</span>` : ''}</button>`;
}

/**
 * What the chapter view's drawer holds for the quests.
 * @param {object} story
 * @param {object} ui
 * @param {object} [opt]  as for questsHtml; `reading` for a finished chapter, where nothing can be cut to
 */
export function questDrawer(story, ui, { chapterId = '', offers = [], reading = false, now = Date.now() } = {}) {
    return `<div class="dwe-quest-drawer">${questsHtml(story.quests, ui, { chapters: story.chapters, chapterId: reading ? '' : chapterId, offers: reading ? [] : offers, now })}</div>`;
}

/** What the narrator pointed out, above the message box, so it is seen without opening the drawer. */
export function offerBar(offers) {
    const html = offersHtml((offers || []).slice(0, 3));
    const more = (offers || []).length - 3;
    return html ? `<div class="dwe-quest-bar" role="status" aria-label="Quests the narrator pointed out">${html}${more > 0 ? `<button type="button" class="dwe-quest-bar-more" data-action="quest-panel">and ${more} more in Quests</button>` : ''}</div>` : '';
}

/**
 * A reply's quests tag, where it stood in the message: one quiet line that
 * says what was pointed out, so the story's record shows it after the
 * offer has been answered. '' (no row) for a tag with nothing readable in
 * it. This is the tag's `draw` in NOTE_TAGS (src/speech.js).
 * @param {{ inner: string }} note
 */
export function questNoteHtml(note) {
    const marks = marksIn(note && note.inner);
    if (!marks.length) return '';
    return `<span class="dwe-quest-note">${marks.map(m => `<span class="dwe-quest-note-one">${m.kind === 'new' ? 'Quest pointed out' : 'Pointed out as completed'}: <b>${esc(m.title)}</b></span>`).join('')}</span>`;
}
