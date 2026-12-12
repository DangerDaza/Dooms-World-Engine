/**
 * The only intros file that touches the page. "Write one for me" works on
 * the form as it stands and nothing is redrawn for it: a redraw would
 * replace the form, lose whatever was typed in it since, and drop a
 * phone's keyboard. So the button is marked while the model writes, and
 * its answer is put straight into the box, with the way back to what was
 * there before (src/openingScreens.js draws the row, `WRITE_ROW`).
 *
 * A "spot" is one such row and the box it writes into. src/openingActions.js
 * is handed these functions, so its tests can hand it stand-ins.
 */

import { WRITE_HINT } from './openingScreens.js';

const WRITE = 'Write one for me';

/** The row a button of it is in, with the box of its form: { row, box, write, undo, says }, or null. */
export function spotOf(btn) {
    const row = btn && btn.closest ? btn.closest('.dwe-intro-write') : null;
    const form = row ? row.closest('form') : null;
    const box = form ? form.querySelector('textarea[name="opening"], textarea[name="text"]') : null;
    if (!row || !box) return null;
    return { row, box, write: row.querySelector('[data-action="intro-write"]'), undo: row.querySelector('[data-action="intro-write-undo"]'), says: row.querySelector('.dwe-intro-write-says') };
}

/** What the box holds now. */
export const textOf = (spot) => spot.box.value;

/** Whether the spot is still on the page: a form closed or redrawn while the model wrote takes its box with it. */
export const isThere = (spot) => !!spot.box.isConnected && !!spot.row.isConnected;

/** Says something beside the button; `bad` when it is something that went wrong. */
export function say(spot, words, bad = false) {
    if (!spot.says) return;
    spot.says.textContent = words;
    spot.says.classList.toggle('dwe-intro-write-bad', bad);
}

/** Marks the row while the model writes, and unmarks it. */
export function setWriting(spot, yes) {
    if (spot.write) { spot.write.disabled = yes; spot.write.textContent = yes ? 'Writing…' : WRITE; }
    if (spot.undo && yes) spot.undo.hidden = true;
    spot.row.toggleAttribute('aria-busy', yes);
    say(spot, yes ? 'Writing. This can take a minute; the rest of the form can be filled in meanwhile.' : WRITE_HINT);
}

/** Puts what was written into the box, and keeps what was there for "Put back what I had". */
export function put(spot, written) {
    spot.box.dataset.dweBefore = spot.box.value;
    spot.box.dataset.dweSwapped = '';
    spot.box.value = written;
    if (spot.undo) { spot.undo.hidden = false; spot.undo.textContent = 'Put back what I had'; }
    say(spot, 'Written. Change anything you like; press "Write one for me" again for another.');
}

/** Swaps the box's words with the ones kept: back to what was there, or forward again to what was written. */
export function swap(spot) {
    if (spot.box.dataset.dweBefore === undefined) return;
    const kept = spot.box.dataset.dweBefore;
    const back = spot.box.dataset.dweSwapped !== 'yes';
    spot.box.dataset.dweBefore = spot.box.value;
    spot.box.dataset.dweSwapped = back ? 'yes' : '';
    spot.box.value = kept;
    if (spot.undo) spot.undo.textContent = back ? 'Put back what was written' : 'Put back what I had';
    say(spot, back ? 'What you had is back.' : 'What was written is back.');
}

/** Everything src/openingActions.js asks of the page, as one object. */
export const openingPage = Object.freeze({ spotOf, textOf, isThere, say, setWriting, put, swap });
