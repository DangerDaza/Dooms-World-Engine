/**
 * Ending a chapter, on the page: what End chapter's own page shows at each
 * step, laid out after DES's End scene (Dazia, 22 Dec 2026: "copy over the
 * one from Des and give a screen where the user can look through the
 * summary to correct anything and another screen where the user can look
 * through cannon and correct it as well. I want the loading bars and
 * everything"), written fresh. Pure markup; the chapter tool
 * (src/handoffTool.js) puts it on its page and does what its buttons say.
 * Its sheet is handoff.css.
 *
 *   barsHtml      a bar for every request of a read that takes several: done full, the one asked for moving
 *   readingHtml   Canon reading the end of the chapter, then the summary written, each with its bars
 *   blockedHtml   the chapter can't be ended just now, and why
 *   summaryHtml   screen 1: the summary, filled in, every part can be changed
 *   canonHtml     screen 2: what Canon took from the chapter, each to fix or delete; then how to end it
 *   endingHtml    each part of ending, with its bar
 *   nextHtml      the next chapter: its title, who plays, and its first message
 *   carriedHtml   the note this chapter began with, to change as the story goes on
 */

import { esc } from './html.js';
import { linesText, namedText } from './handoffNote.js';
import { plural } from './words.js';

const errorLine = (error) => (error ? `<p class="dwe-error" role="alert">${esc(error)}</p>` : '');
const box = (name, label, value, { rows = 4, hint = '', placeholder = '' } = {}) => `<label class="dwe-field dwe-ho-field"><span>${esc(label)}</span>
            <textarea class="dwe-input dwe-textarea" name="${name}" rows="${rows}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>
            ${hint ? `<span class="dwe-item-meta">${esc(hint)}</span>` : ''}</label>`;

const WORD = { wait: 'waiting', run: 'reading…', done: 'done', failed: 'failed', skipped: 'skipped' };

/**
 * A bar for every request: the ones done full, the one being asked for moving (a request does not say how far
 * along it is, so it moves without claiming a share), the ones to come empty, one that failed or was skipped so marked.
 * @param {string[]} states  wait | run | done | failed | skipped, in order
 */
export function barsHtml(states, noun = 'Page') {
    const list = (Array.isArray(states) ? states : []).map(st => (WORD[st] ? st : 'wait'));
    if (!list.length) return '';
    return `<ol class="dwe-ho-bars" data-count="${list.length}">${list.map((st, i) => `<li class="dwe-ho-bar-row dwe-ho-is-${st}">
            <span class="dwe-ho-bar-n">${list.length > 1 ? `${esc(noun)} ${i + 1}` : esc(noun)}</span>
            <span class="dwe-ho-bar" role="progressbar" aria-label="${esc(noun)} ${i + 1} of ${list.length}: ${WORD[st]}" aria-valuemin="0" aria-valuemax="100"${st === 'run' ? '' : ` aria-valuenow="${st === 'done' ? 100 : 0}"`}><span></span></span>
            <span class="dwe-ho-bar-word">${WORD[st]}</span>
        </li>`).join('')}</ol>`;
}

const title = (step) => `<h3 class="dwe-ho-title">${esc(step)}</h3>`;

/** While the chapter is read: Canon's bars, then the summary's. */
export function readingHtml({ canon = [], note = [] } = {}) {
    const canonPart = canon.length ? `<section class="dwe-ho-group"><h4 class="dwe-ho-group-head">Canon reads the end of the chapter</h4>${barsHtml(canon, canon.length > 1 ? 'Page' : 'Reading')}</section>` : '';
    return `<div class="dwe-ho" role="status" aria-live="polite">
        ${title('End chapter')}
        <p class="dwe-ho-lead">Reading the chapter. Nothing is changed until you end it.</p>
        ${canonPart}
        <section class="dwe-ho-group"><h4 class="dwe-ho-group-head">The summary is written</h4>${barsHtml(note.length ? note : ['wait'], note.length > 1 ? 'Page' : 'Writing')}</section>
        <div class="dwe-actions dwe-ho-actions"><button type="button" class="dwe-btn" data-action="handoff-cancel">Keep playing</button></div>
    </div>`;
}

/** The chapter can't be ended just now. */
export function blockedHtml(why) {
    return `<div class="dwe-ho">
        ${title('End chapter')}
        <p class="dwe-ho-lead">The chapter can't be ended yet: ${esc(why)}.</p>
        <div class="dwe-actions dwe-ho-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="handoff-open">Try again</button><button type="button" class="dwe-btn" data-action="handoff-cancel">Keep playing</button></div>
    </div>`;
}

/**
 * Screen 1: the summary, as the model wrote it. Plans in motion and what happened are open; the rest is under
 * More, so a summary with nothing to fix is one press. A read that failed says so and offers Try again first.
 * @param {object} s
 * @param {object|null} s.note
 * @param {string} s.summary   the line for the chapter list
 * @param {string} [s.why]     why the summary could not be read
 * @param {number} [s.failedAt]  the page it failed on, of `pages`
 * @param {number} [s.pages]
 */
export function summaryHtml({ note = null, summary = '', why = '', failedAt = 0, pages = 1, error = '' }) {
    const n = note || { plans: [], threads: [], people: [], happened: '', leftOff: '', lines: [] };
    const empty = !n.plans.length && !n.threads.length && !n.people.length && !n.happened && !n.lines.length;
    const failed = why
        ? `<div class="dwe-ho-failed" role="alert"><p>${empty ? 'The summary could not be written' : `The summary stopped on page ${failedAt} of ${pages}`}: ${esc(why)}.${empty ? '' : ' What the earlier pages gave is below.'}</p>
            <button type="button" class="dwe-btn dwe-btn-main" data-action="handoff-again">Try again</button></div>`
        : '';
    return `<form class="dwe-ho dwe-ho-sheet" data-action="handoff-sheet">
        ${title('End chapter · 1 of 2: The summary')}
        ${failed}
        ${why ? '' : '<p class="dwe-ho-lead">This is what the next chapter starts from instead of the whole chat. Fix anything that is wrong, or go straight on.</p>'}
        ${errorLine(error)}
        ${box('plans', 'Plans in motion', linesText(n.plans), { rows: 4, hint: 'One a line: what anyone, your character too, is about to do or has set up.', placeholder: 'Mira and Jack are getting ready to go to the club tonight' })}
        ${box('happened', 'What happened', n.happened, { rows: 5, hint: 'One a line, oldest first.' })}
        <details class="dwe-ho-more">
            <summary>More: open threads, where people stand, where it stopped, how they sound</summary>
            ${box('threads', 'Open threads and promises', linesText(n.threads), { rows: 3, hint: 'One a line: what is owed, unanswered or still dangerous.' })}
            ${box('people', 'Each person right now', namedText(n.people, 'now'), { rows: 5, hint: 'One a line, "Name: …": where they are, how they are, how they stand.' })}
            ${box('leftOff', 'Where it stopped', n.leftOff, { rows: 3 })}
            ${box('lines', 'How they sound', namedText(n.lines, 'text'), { rows: 3, hint: 'One a line, "Name: their words": real lines from this chapter.' })}
            <label class="dwe-field"><span>Summary, in one line</span><input class="dwe-input" name="summary" maxlength="200" value="${esc(summary)}" placeholder="What happened in this chapter"><span class="dwe-item-meta">For the chapter list.</span></label>
        </details>
        <div class="dwe-actions dwe-ho-actions">
            <button type="button" class="dwe-btn dwe-btn-main" data-action="handoff-to-canon">Next: Canon \u203A</button>
            ${why ? '' : '<button type="button" class="dwe-btn" data-action="handoff-again">Write it again</button>'}
            <button type="button" class="dwe-btn" data-action="handoff-cancel">Keep playing</button>
        </div>
    </form>`;
}

const KIND_HEAD = { history: 'History', canon: 'Canon entries', fact: 'About people', standing: 'How people stand', between: 'Between people' };
const KIND_ORDER = ['history', 'canon', 'fact', 'standing', 'between'];

function itemLabel(i) {
    if (i.kind === 'canon') return i.name || 'Entry';
    if (i.kind === 'fact') return i.who || '';
    if (i.kind === 'standing' || i.kind === 'between') return `${i.who || '?'} \u2192 ${i.whom || '?'}`;
    return '';
}

/** How memory's reading went, in a line, when there is something to say. */
function memoryLine(mem, why) {
    if (!mem) return '';
    if (mem.why === 'off') return 'Memory is switched off in Settings, so Canon took nothing from this chapter.';
    if (mem.why && mem.why !== 'nothing') return `Canon could not read the end of the chapter: ${why || 'it gave no reason'}. What it took earlier is below.`;
    return '';
}

/**
 * Screen 2: what Canon took from this chapter, each line to fix (Save) or take out (Delete), which changes the
 * real entry at once, and then how to end the chapter.
 * @param {object} s
 * @param {object[]} s.items     what the passes filed (src/memoryReview.js items)
 * @param {object} [s.memory]    how memory's reading went
 * @param {string} [s.memoryWhy]
 * @param {string} [s.wish]      what happens next, as typed
 * @param {string} [s.said]      a line after a change
 * @param {string} [s.busyId]    the item being saved
 */
export function canonHtml({ items = [], memory = null, memoryWhy = '', wish = '', said = '', error = '', busyId = '' }) {
    const groups = KIND_ORDER.map((kind) => {
        const mine = items.filter(i => i.kind === kind);
        if (!mine.length) return '';
        return `<section class="dwe-ho-group"><h4 class="dwe-ho-group-head">${esc(KIND_HEAD[kind])} <span class="dwe-item-meta">${mine.length}</span></h4>
            ${mine.map(i => `<div class="dwe-ho-item" data-item="${esc(i.id)}">
                ${itemLabel(i) ? `<span class="dwe-ho-item-who">${esc(itemLabel(i))}</span>` : ''}
                <textarea class="dwe-input dwe-textarea" name="item-${esc(i.id)}" rows="2">${esc(i.text)}</textarea>
                <span class="dwe-ho-item-acts"><button type="button" class="dwe-btn" data-action="handoff-canon-save" data-id="${esc(i.id)}"${busyId ? ' disabled' : ''}>Save</button><button type="button" class="dwe-btn" data-action="handoff-canon-drop" data-id="${esc(i.id)}"${busyId ? ' disabled' : ''}>Delete</button></span>
            </div>`).join('')}</section>`;
    }).join('');
    const line = memoryLine(memory, memoryWhy);
    return `<form class="dwe-ho dwe-ho-canon" data-action="handoff-canon">
        ${title('End chapter · 2 of 2: Canon')}
        <p class="dwe-ho-lead">${items.length ? `What Canon took from this chapter (${plural(items.length, 'thing')}). Fix or delete anything wrong: it changes at once, in the story's Canon lorebook or the character's memory.` : 'Canon took nothing from this chapter.'}</p>
        ${line ? `<p class="dwe-item-meta dwe-ho-memory">${esc(line)}</p>` : ''}
        ${errorLine(error)}
        ${said ? `<p class="dwe-item-meta" role="status">${esc(said)}</p>` : ''}
        ${groups}
        <section class="dwe-ho-group dwe-ho-ending">
            <h4 class="dwe-ho-group-head">End it</h4>
            ${box('next', 'What happens next (optional)', wish, { rows: 2, hint: 'For the next chapter\'s first message, such as "That night, at the club". Leave it empty to carry straight on.' })}
            <div class="dwe-actions dwe-ho-actions">
                <button type="button" class="dwe-btn dwe-btn-main" data-action="handoff-next">End and start the next chapter</button>
                <button type="button" class="dwe-btn" data-action="handoff-continue" title="End it and go straight on in a fresh chat: the same place, the same people">End and continue here</button>
                <button type="button" class="dwe-btn" data-action="handoff-end">End chapter</button>
            </div>
            <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="handoff-back-summary">\u2039 Back to the summary</button><button type="button" class="dwe-btn" data-action="handoff-cancel">Keep playing</button></div>
        </section>
    </form>`;
}

const PART_WORD = { wait: 'waiting', run: 'working…', done: 'done', failed: 'failed', skipped: 'left out' };

/**
 * Each part of ending, with its bar.
 * @param {{ label: string, hint?: string, state: string }[]} parts
 */
export function endingHtml(parts = [], { error = '' } = {}) {
    return `<div class="dwe-ho" role="status" aria-live="polite">
        ${title('Ending the chapter')}
        <ol class="dwe-ho-bars dwe-ho-parts">${parts.map(p => `<li class="dwe-ho-bar-row dwe-ho-is-${esc(p.state)}">
            <span class="dwe-ho-bar-n"><strong>${esc(p.label)}</strong>${p.hint ? ` <span class="dwe-item-meta">${esc(p.hint)}</span>` : ''}</span>
            <span class="dwe-ho-bar" aria-hidden="true"><span></span></span>
            <span class="dwe-ho-bar-word">${esc(PART_WORD[p.state] || p.state)}</span>
        </li>`).join('')}</ol>
        ${errorLine(error)}
        ${error ? '<div class="dwe-actions dwe-ho-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="handoff-back-canon">Back</button></div>' : ''}
    </div>`;
}

/**
 * The next chapter, before it starts.
 * @param {object} s
 * @param {string} s.title
 * @param {string[]} s.playerIds         who plays, ticked
 * @param {{ id: string, name: string }[]} s.players  the player characters to choose from
 * @param {string} s.opening             its first message as it stands
 * @param {boolean} [s.writing]          the model is writing it
 * @param {number} [s.number]            the new chapter's place in its story
 * @param {string} [s.error]
 * @param {boolean} [s.busy]             it is being started
 */
export function nextHtml({ title = '', playerIds = [], players = [], opening = '', writing = false, number = 0, error = '', busy = false, said = '' }) {
    const ticks = players.map(c => `<label class="dwe-check"><input type="checkbox" name="players" value="${esc(c.id)}"${playerIds.includes(c.id) ? ' checked' : ''}> ${esc(c.name || 'Unnamed')}</label>`).join('');
    const off = busy || writing ? ' disabled' : '';
    return `<form class="dwe-ho dwe-ho-next" data-action="handoff-next-form">
        <p class="dwe-ho-lead">The next chapter carries straight on. Its first message is written from the note and the last messages, word for word. Change it as you like, then start.</p>
        ${errorLine(error)}
        <label class="dwe-field"><span>Chapter title</span><input class="dwe-input" name="title" maxlength="80" value="${esc(title)}" placeholder="Chapter ${number || ''}"></label>
        ${players.length ? `<fieldset class="dwe-fieldset"><legend>Who is playing</legend><div class="dwe-checks">${ticks}</div></fieldset>` : ''}
        <label class="dwe-field dwe-ho-field"><span>First message</span>
            <textarea class="dwe-input dwe-textarea dwe-ho-opening" name="opening" rows="10" placeholder="${writing ? 'The model is writing it…' : 'How the next chapter begins.'}"${writing ? ' readonly' : ''}>${esc(opening)}</textarea></label>
        <div class="dwe-intro-write">
            <button type="button" class="dwe-btn" data-action="handoff-write"${off}>${opening ? 'Write it again' : 'Write it'}</button>
            <span class="dwe-item-meta" role="status">${esc(writing ? 'The model is writing the first message…' : said)}</span>
        </div>
        <div class="dwe-actions dwe-ho-actions">
            <button type="button" class="dwe-btn dwe-btn-main" data-action="handoff-start"${off}>Start the next chapter</button>
            <button type="button" class="dwe-btn" data-action="handoff-back"${busy ? ' disabled' : ''}>Back</button>
            ${busy ? '<span class="dwe-item-meta" role="status">Ending this chapter and starting the next…</span>' : ''}
        </div>
        <p class="dwe-item-meta">Starting it ends this chapter: it stays in the story's list to read.</p>
    </form>`;
}

/**
 * The note the chapter began with, to change as the story goes on.
 * @param {object|null} note
 * @param {object} [s]
 * @param {string} [s.error]
 * @param {string} [s.said]   a line after saving
 */
export function carriedHtml(note, { error = '', said = '' } = {}) {
    if (!note) {
        return `<div class="dwe-ho"><p class="dwe-ho-lead">This chapter began without a note from the one before. When it ends with End chapter, the next one will have one.</p></div>`;
    }
    return `<form class="dwe-ho dwe-ho-carried" data-action="handoff-carried-save">
        <p class="dwe-ho-lead">What the narrator is told from the end of the last chapter, all through this one. Once a plan has happened, take its line out, so the story doesn't wait for it.</p>
        ${errorLine(error)}
        ${box('plans', 'Plans in motion', linesText(note.plans), { rows: 4 })}
        ${box('threads', 'Open threads and promises', linesText(note.threads), { rows: 3 })}
        ${box('happened', 'What happened in the last chapter', note.happened || '', { rows: 4 })}
        ${box('people', 'Each person, as the last chapter left them', namedText(note.people, 'now'), { rows: 5 })}
        ${box('leftOff', 'Where it stopped', note.leftOff, { rows: 3 })}
        ${box('lines', 'How they sound', namedText(note.lines, 'text'), { rows: 3 })}
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><span class="dwe-item-meta" role="status">${esc(said)}</span></div>
    </form>`;
}
