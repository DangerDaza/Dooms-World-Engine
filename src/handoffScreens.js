/**
 * Ending a chapter, on the page: what the End chapter panel shows at each
 * step, and the panel with the note a chapter began with. Pure markup; the
 * chapter tool (src/handoffTool.js) puts it in the chapter view's drawer
 * and does what its buttons say. Its sheet is handoff.css.
 *
 *   workingHtml   memory reading the end of the chapter, then the note being written
 *   blockedHtml   the chapter can't be ended just now (a reply is being written), and why
 *   sheetHtml     the note to look over: every line can be changed, taken out or added to; End chapter,
 *                 End and start the next, Write it again, Keep playing
 *   nextHtml      the next chapter: its title, who plays, what should happen, and its first message
 *   carriedHtml   the note this chapter began with, to change as the story goes on
 */

import { esc } from './html.js';
import { linesText, namedText, noteWords } from './handoffNote.js';
import { plural } from './words.js';

const errorLine = (error) => (error ? `<p class="dwe-error" role="alert">${esc(error)}</p>` : '');
const box = (name, label, value, { rows = 4, hint = '', placeholder = '' } = {}) => `<label class="dwe-field dwe-ho-field"><span>${esc(label)}</span>
            <textarea class="dwe-input dwe-textarea" name="${name}" rows="${rows}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>
            ${hint ? `<span class="dwe-item-meta">${esc(hint)}</span>` : ''}</label>`;

/** The steps while the note is got ready, the one under way marked. */
export function workingHtml(step) {
    const steps = [['memory', 'Memory reads the end of the chapter'], ['note', 'The model writes the handoff note']];
    const at = steps.findIndex(([id]) => id === step);
    const rows = steps.map(([id, words], i) => `<li class="dwe-ho-step${i < at ? ' dwe-ho-done' : i === at ? ' dwe-ho-now' : ''}"><span class="dwe-ho-mark" aria-hidden="true">${i < at ? '✓' : i === at ? '…' : '○'}</span>${esc(words)}</li>`).join('');
    return `<div class="dwe-ho" role="status" aria-live="polite">
        <p class="dwe-ho-lead">Getting the chapter ready to end. This takes a moment; nothing is changed until you say so.</p>
        <ol class="dwe-ho-steps">${rows}</ol>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="handoff-cancel">Keep playing</button></div>
    </div>`;
}

/** The chapter can't be ended just now. */
export function blockedHtml(why) {
    return `<div class="dwe-ho">
        <p class="dwe-ho-lead">The chapter can't be ended yet: ${esc(why)}.</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="handoff-open">Try again</button><button type="button" class="dwe-btn" data-action="handoff-cancel">Keep playing</button></div>
    </div>`;
}

/** How the last memory pass went, in a line. */
function memoryLine(mem) {
    if (!mem) return '';
    if (mem.why === 'off') return 'Memory is switched off, so nothing more was noted for later chapters.';
    if (mem.why === 'nothing') return 'Memory had already read every message.';
    if (mem.ran) return 'Memory read the last messages, so nothing at the end of the chapter is missed.';
    return 'Memory could not read the last messages this time. The note below still covers them.';
}

/**
 * The note to look over.
 * @param {object} s
 * @param {object|null} s.note     the note as it stands (src/handoffNote.js)
 * @param {string} s.summary       the line for the chapter list
 * @param {object} [s.memory]      how the last memory pass went
 * @param {string} [s.why]         why the model's note could not be had, when it couldn't
 * @param {string} [s.error]
 * @param {boolean} [s.busy]       the chapter is being ended
 * @param {string} [s.wish]        what happens next, as typed
 */
export function sheetHtml({ note = null, summary = '', memory = null, why = '', error = '', busy = false, wish = '' }) {
    const n = note || { plans: [], threads: [], people: [], leftOff: '', lines: [] };
    const words = noteWords(n);
    const lead = why
        ? `The model's note could not be written: ${why}. Fill in what matters below, write it again, or end the chapter without a note.`
        : 'Check the note the next chapter starts from. Change anything that is wrong, take out what doesn\'t matter and add what is missing. The narrator is told this instead of the old chat.';
    const off = busy ? ' disabled' : '';
    return `<form class="dwe-ho dwe-ho-sheet" data-action="handoff-sheet">
        <p class="dwe-ho-lead">${esc(lead)}</p>
        ${memory ? `<p class="dwe-item-meta dwe-ho-memory">${esc(memoryLine(memory))}</p>` : ''}
        ${errorLine(error)}
        ${box('plans', 'Plans in motion', linesText(n.plans), { rows: 4, hint: 'One a line: what anyone, your character too, is about to do or has set up. These matter most.', placeholder: 'Mira and Jack are getting ready to go to the club tonight' })}
        ${box('threads', 'Open threads and promises', linesText(n.threads), { rows: 3, hint: 'One a line: what is owed, unanswered or still dangerous.' })}
        ${box('people', 'Each person right now', namedText(n.people, 'now'), { rows: 5, hint: 'One a line, "Name: …": where they are, their state, what they want, how they stand.' })}
        ${box('leftOff', 'Where it stopped', n.leftOff, { rows: 3, hint: 'Time, place and who was there, from the scene tracker.' })}
        ${box('lines', 'How they sound', namedText(n.lines, 'text'), { rows: 3, hint: 'One a line, "Name: their words": real lines from this chapter, so their voice carries on.' })}
        <label class="dwe-field"><span>Summary, in one line</span><input class="dwe-input" name="summary" maxlength="200" value="${esc(summary)}" placeholder="What happened in this chapter"><span class="dwe-item-meta">For the chapter list.</span></label>
        ${box('next', 'What happens next (you can leave it empty)', wish, { rows: 2, hint: 'Only for the next chapter\'s opening, such as "That night, at the club". The narrator isn\'t told it during play.' })}
        <p class="dwe-item-meta dwe-ho-size">${words ? `The next chapter carries about ${plural(words, 'word')} from this note, not the whole chat.` : 'With nothing here, the next chapter starts with only what memory and the Canon lorebook keep.'}</p>
        <div class="dwe-actions dwe-ho-actions">
            <button type="button" class="dwe-btn dwe-btn-main" data-action="handoff-next"${off}>End and start the next chapter</button>
            <button type="button" class="dwe-btn" data-action="handoff-end"${off}>End chapter</button>
            <button type="button" class="dwe-btn" data-action="handoff-again"${off}>Write the note again</button>
            <button type="button" class="dwe-btn" data-action="handoff-cancel"${off}>Keep playing</button>
            ${busy ? '<span class="dwe-item-meta" role="status">Ending the chapter…</span>' : ''}
        </div>
    </form>`;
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
            <button type="button" class="dwe-btn" data-action="handoff-back"${busy ? ' disabled' : ''}>Back to the note</button>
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
        ${box('people', 'Each person, as the last chapter left them', namedText(note.people, 'now'), { rows: 5 })}
        ${box('leftOff', 'Where it stopped', note.leftOff, { rows: 3 })}
        ${box('lines', 'How they sound', namedText(note.lines, 'text'), { rows: 3 })}
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><span class="dwe-item-meta" role="status">${esc(said)}</span></div>
    </form>`;
}
