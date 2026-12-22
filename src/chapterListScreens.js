/**
 * The chapter list on a story's screen, set out like a book's table of
 * contents: one row for each chapter, in order, with its number, its name,
 * a one-line summary and when it was last played. Pure: data in, markup
 * out; src/chapterListActions.js does what the buttons say.
 *
 * A campaign has one open chapter, all its stories counted together
 * (src/model.js keeps it so). Its row glows and says "Continue". Every
 * other chapter is finished: its row carries a lock and opens the chapter
 * to read, never to play.
 *
 * Nothing here ties a campaign to a character. A chapter shows who played
 * it because that was picked when it was started, and for no other reason.
 *
 * One row (styles in chapter-list.css):
 *
 *     <li class="dwe-item dwe-toc-row dwe-toc-here">
 *         <button class="dwe-item-open dwe-toc-main" data-action="chapter-enter" data-id="ch_…">
 *             <span class="dwe-toc-num">3</span>
 *             <span class="dwe-toc-text">name, summary, last played</span>
 *             <span class="dwe-toc-go">Continue</span>
 *         </button>
 *         <span class="dwe-item-tools">Edit, Finish</span>
 *     </li>
 *
 * ui: { chapterEditing: id|'', chapterFinishing: id|'', starting, draft, busy, error }
 */

import { esc } from './html.js';
import { chapterName, displayName, openChapterOf } from './model.js';
import { introPick } from './openingScreens.js';
import { PICK, firstPick } from './openings.js';
import { carriedFrom } from './handoffNote.js';

const DAY = 86400000;

/** "today", "yesterday", "5 days ago", or the date once it is a month back. '' for a time that was never kept. */
export function daysAgo(ms, now) {
    if (!ms) return '';
    const days = Math.floor((now - ms) / DAY);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 30) return `${days} days ago`;
    return new Date(ms).toLocaleDateString();
}

/** A small padlock, drawn here so it is the same on every device. */
const LOCK = '<svg class="dwe-toc-lock" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false"><path d="M4.75 7.25V5.1a3.25 3.25 0 0 1 6.5 0v2.15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><rect x="2.75" y="7" width="10.5" height="7.25" rx="1.7" fill="currentColor"/></svg>';

const FINISHED_TAG = `<span class="dwe-toc-tag">${LOCK}Finished</span>`;

const routeAttr = (route) => esc(JSON.stringify(route));

/** A chapter's own route, for a button that opens it from another screen. */
const chapterRoute = (world, campaign, story, chapter) => ({ level: 'chapter', worldId: world.id, campaignId: campaign.id, storyId: story.id, chapterId: chapter.id });

/** The names of a chapter's players that the library still knows. */
const playerNames = (chapter, library) => chapter.players.map(id => ((library && library.characters.find(c => c.id === id)) || {}).name).filter(Boolean);

/** The small line under a row: when it was last played, and as whom. */
function metaOf(chapter, library, now) {
    const played = daysAgo(chapter.playedAt, now);
    const names = playerNames(chapter, library);
    return [played ? `Last played ${played}` : '', names.length ? `as ${names.join(', ')}` : ''].filter(Boolean).join(' · ');
}

function editRow(chapter, number) {
    return `<li class="dwe-item dwe-toc-row dwe-toc-row-form"><form class="dwe-add-form dwe-toc-form" data-action="toc-edit-save" data-id="${esc(chapter.id)}">
        <label class="dwe-field dwe-toc-field-name"><span>Chapter name</span><input class="dwe-input" name="title" maxlength="80" value="${esc(chapter.title)}" placeholder="Chapter ${number}" autofocus></label>
        <label class="dwe-field dwe-toc-field-summary"><span>Summary, in one line</span><input class="dwe-input" name="summary" maxlength="200" value="${esc(chapter.summary)}" placeholder="What happens in this chapter"></label>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><button type="button" class="dwe-btn" data-action="toc-cancel">Cancel</button></div>
    </form></li>`;
}

function finishRow(chapter, number) {
    return `<li class="dwe-item dwe-toc-row dwe-toc-row-form"><form class="dwe-add-form dwe-toc-form" data-action="toc-finish-save" data-id="${esc(chapter.id)}">
        <p class="dwe-toc-ask">Finish "${esc(chapterName(chapter, number))}"? It stays in this list to read, and can no longer be played.</p>
        <div class="dwe-toc-end"><button type="button" class="dwe-btn dwe-btn-main" data-action="toc-end-inside" data-id="${esc(chapter.id)}" autofocus>End it with a note</button>
        <span class="dwe-item-meta">Opens the chapter and writes a note of where everything stands, for you to check, so the next chapter carries straight on.</span></div>
        <label class="dwe-field dwe-toc-field-summary"><span>Or finish it as it is, with a summary in one line (you can leave it empty)</span><input class="dwe-input" name="summary" maxlength="200" value="${esc(chapter.summary)}" placeholder="What happened in this chapter"></label>
        <div class="dwe-actions"><button type="submit" class="dwe-btn">Finish without a note</button><button type="button" class="dwe-btn" data-action="toc-cancel">Keep playing</button></div>
    </form></li>`;
}

/**
 * One chapter's row.
 * @param {object} chapter
 * @param {number} number     its place in its story, from 1
 * @param {object} s
 * @param {boolean} s.canReopen  no chapter is open in the campaign, so a finished one may be opened again
 */
function chapterRow(chapter, number, { ui, library, now, canReopen }) {
    const open = chapter.status === 'open';
    if (ui.chapterEditing === chapter.id) return editRow(chapter, number);
    if (open && ui.chapterFinishing === chapter.id) return finishRow(chapter, number);
    const id = esc(chapter.id);
    const meta = metaOf(chapter, library, now);
    const tools = `<button type="button" class="dwe-btn" data-action="toc-edit-open" data-id="${id}">Edit</button>${open
        ? `<button type="button" class="dwe-btn" data-action="toc-finish-ask" data-id="${id}">Finish</button>`
        : canReopen ? `<button type="button" class="dwe-btn" data-action="toc-reopen" data-id="${id}" title="Open this chapter again, to play on from where it ended">Reopen</button>` : ''}`;
    return `<li class="dwe-item dwe-toc-row ${open ? 'dwe-toc-here' : 'dwe-toc-done'}">
        <button type="button" class="dwe-item-open dwe-toc-main" data-action="chapter-enter" data-id="${id}" title="${open ? 'Continue this chapter' : 'Read this chapter. It is finished, so it can\'t be played.'}">
            <span class="dwe-toc-num">${number}</span>
            <span class="dwe-toc-text">
                <span class="dwe-toc-title"><span class="dwe-item-name">${esc(chapterName(chapter, number))}</span>${open ? '' : FINISHED_TAG}</span>
                ${chapter.summary ? `<span class="dwe-toc-sum">${esc(chapter.summary)}</span>` : '<span class="dwe-toc-sum dwe-toc-sum-none">No summary yet</span>'}
                ${meta ? `<span class="dwe-item-meta">${esc(meta)}</span>` : ''}
            </span>
            <span class="dwe-toc-go${open ? '' : ' dwe-toc-go-read'}">${open ? 'Continue' : 'Read'}</span>
        </button>
        <span class="dwe-item-tools">${tools}</span>
    </li>`;
}

/**
 * The form that starts a chapter. `opened` is the campaign's open chapter
 * ({ story, chapter, number } or null): starting a new one finishes it,
 * and the form says so.
 */
function startForm(campaign, story, library, ui, opened, errorLine) {
    if (!library) return '<p class="dwe-empty">Loading characters…</p>';
    const players = library.characters.filter(c => c.kind === 'player');
    if (!players.length) {
        return `<div class="dwe-start"><p class="dwe-empty">A chapter needs at least one player character. Make one in the Characters tab and set its kind to "Player character".</p>
            <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${routeAttr({ level: 'characters' })}">Go to Characters</button><button type="button" class="dwe-btn" data-action="start-cancel">Cancel</button></div></div>`;
    }
    const begins = !story.chapters.length;    // the story's first chapter: it can open with every intro as swipes, as a new story can
    const first = begins && !!story.opening;    // a story that has not begun opens with its own intro, unless another is picked
    const from = begins ? null : carriedFrom(story);    // the chapter before ended with a note: the new one can carry on from it, and does unless something else is picked
    const usual = from ? PICK.carry : first ? PICK.story : begins && firstPick(campaign) === PICK.all ? PICK.all : PICK.own;
    const d = { title: '', players: players.length === 1 ? [players[0].id] : [], openingId: usual, opening: '', keepOpening: false, ...(ui.draft || {}) };
    const on = (yes) => (yes ? ' checked' : '');
    const pick = players.map(c => `<label class="dwe-check"><input type="checkbox" name="players" value="${esc(c.id)}"${on(d.players.includes(c.id))}> ${esc(c.name || 'Unnamed')}</label>`).join('');
    const closes = opened
        ? `<p class="dwe-toc-note">This finishes "${esc(chapterName(opened.chapter, opened.number))}"${opened.story.id === story.id ? '' : ` in the story "${esc(displayName(opened.story, 'Untitled story'))}"`}, the chapter open now. It stays in its list to read.</p>`
        : '';
    return `<form class="dwe-start dwe-sheet" data-action="chapter-start">${errorLine(ui)}${closes}
        <label class="dwe-field"><span>Chapter title</span><input class="dwe-input" name="title" maxlength="80" placeholder="Chapter ${story.chapters.length + 1}" value="${esc(d.title)}" autofocus></label>
        <fieldset class="dwe-fieldset"><legend>Who is playing</legend><div class="dwe-checks">${pick}</div></fieldset>
        <fieldset class="dwe-fieldset"><legend>Opening</legend>
            ${introPick(campaign, d, { story, offerStory: first, all: begins, carry: from ? chapterName(from, story.chapters.indexOf(from) + 1) : '', placeholder: 'How the chapter begins. The narrator\'s first message.' })}
        </fieldset>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main"${ui.busy ? ' disabled' : ''}>Start chapter</button><button type="button" class="dwe-btn" data-action="start-cancel">Cancel</button>
        ${ui.busy ? '<span class="dwe-item-meta" role="status">Starting…</span>' : ''}</div>
    </form>`;
}

/**
 * The campaign's open chapter as one wide button: on the campaign's own
 * screen, and on a story's screen when the open chapter is in another
 * story. Nothing when no chapter is open.
 * @param {object} [opt]
 * @param {string} [opt.notIn]  a story's id: say nothing when the open chapter is in that story (its own row says it)
 */
export function continueStrip(world, campaign, { now = Date.now(), notIn = '' } = {}) {
    const opened = openChapterOf(campaign);
    if (!opened || opened.story.id === notIn) return '';
    const { story, chapter, number } = opened;
    const played = daysAgo(chapter.playedAt, now);
    const where = [`Chapter ${number} of "${displayName(story, 'Untitled story')}"`, played ? `last played ${played}` : ''].filter(Boolean).join(' · ');
    return `<section class="dwe-toc-continue" aria-label="The chapter open in this campaign">
        <button type="button" class="dwe-toc-continue-go" data-action="go" data-route="${routeAttr(chapterRoute(world, campaign, story, chapter))}">
            <span class="dwe-toc-text">
                <span class="dwe-toc-continue-label">${notIn ? 'Open in another story' : 'Where you left off'}</span>
                <span class="dwe-item-name">${esc(chapterName(chapter, number))}</span>
                <span class="dwe-item-meta">${esc(where)}</span>
            </span>
            <span class="dwe-toc-go">Continue</span>
        </button>
    </section>`;
}

/**
 * The "Chapters" part of a story's screen: the rows, and starting a chapter.
 * @param {object} world
 * @param {object} campaign
 * @param {object} story
 * @param {object} ui
 * @param {object|null} library   the character library, or null while it loads
 * @param {object} parts
 * @param {(ui: object) => string} parts.errorLine  from src/screens.js
 * @param {number} [parts.now]
 */
export function renderChapters(world, campaign, story, ui, library, { errorLine, now = Date.now() }) {
    const opened = openChapterOf(campaign);
    const rows = story.chapters.map((ch, i) => chapterRow(ch, i + 1, { ui, library, now, canReopen: !opened }));
    const list = rows.length ? `<ol class="dwe-list dwe-toc">${rows.join('')}</ol>` : '<p class="dwe-empty">No chapters yet.</p>';
    return `<h2 class="dwe-h2">Chapters</h2>${continueStrip(world, campaign, { now, notIn: story.id })}${list}
        ${ui.starting ? startForm(campaign, story, library, ui, opened, errorLine) : '<button type="button" class="dwe-add" data-action="start-open">+ Start chapter</button>'}`;
}
