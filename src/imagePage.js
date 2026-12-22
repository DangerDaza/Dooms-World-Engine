/**
 * The only image generation file that touches the page.
 *
 * A picture takes a while, and the person may be typing while it is made.
 * So nothing that happens by itself (a test answered, a picture arrived,
 * a second gone by) redraws the screen: a redraw would take what is being
 * typed with it and drop a phone's keyboard. A part of the page that can
 * change that way is marked `data-image-part` (src/imageScreens.js), and
 * only that part is put in again (`swap`).
 *
 * The one time the whole of a character's page has to be drawn again is
 * when a new picture becomes theirs. What was typed in their sheet and
 * not saved yet is read first (`typed`) and put back after (`putTyped`).
 *
 * "Write it for me" works on the box as it stands, the way an intro's
 * does (src/openingPage.js): a "spot" is its row and the Appearance box.
 *
 * src/imageActions.js is handed these functions as one object, so its
 * tests can hand it stand-ins.
 */

import { LOOK_WRITE, LOOK_HINT } from './imageScreens.js';

const SHEET = 'form.dwe-sheet[data-action="char-save"]';
const sel = (name) => `[data-image-part="${name}"]`;

/** Puts one named part of the page in again. Answers whether it was there to be replaced. */
export function swap(root, name, html) {
    const el = root && root.querySelector ? root.querySelector(sel(name)) : null;
    if (!el) return false;
    el.outerHTML = html;
    return true;
}

/** Shows how many seconds a picture has been drawn for, wherever the page counts them. */
export function clock(root, seconds) {
    if (!root || !root.querySelectorAll) return;
    for (const el of root.querySelectorAll('[data-image-clock]')) el.textContent = String(seconds);
}

/** Puts a box right when what was kept is not what was typed (a number out of range, an address with a slash on its end). */
export function setBox(input, value) {
    if (input && typeof input.value === 'string' && input.value !== value) input.value = value;
}

/** What a character's sheet holds now, saved or not, as far as pictures go; null when the button is not in one. */
export function sheetOf(btn) {
    const form = btn && btn.closest ? btn.closest(SHEET) : null;
    if (!form) return null;
    const of = (name) => { const el = form.elements[name]; return el && typeof el.value === 'string' ? el.value : ''; };
    return { name: of('name'), pronouns: of('pronouns'), description: of('description'), appearance: of('appearance'), loras: of('loras') };
}

/** The form "Paste a workflow" was sent from: { name, text }. */
export function pasteOf(form) {
    const of = (name) => { const el = form && form.elements ? form.elements[name] : null; return el && typeof el.value === 'string' ? el.value : ''; };
    return { name: of('name'), text: of('workflow') };
}

const kept = (el) => !!el.name && !['file', 'submit', 'button', 'reset'].includes(el.type);

/** Everything typed, picked or ticked in the character's sheet on the page, to be put back once it is drawn again. Null when there is no sheet. */
export function typed(root) {
    const form = root && root.querySelector ? root.querySelector(SHEET) : null;
    if (!form) return null;
    return {
        id: form.dataset.id || '',
        boxes: [...form.elements].filter(kept).map(el => ({ name: el.name, value: el.value, ...(el.type === 'checkbox' || el.type === 'radio' ? { checked: el.checked } : {}) })),
    };
}

/** Puts back what `typed` read, into the sheet as it has been drawn again. A sheet of another character, or one whose boxes differ, is left as drawn. */
export function putTyped(root, was) {
    const form = was && root && root.querySelector ? root.querySelector(SHEET) : null;
    if (!form || (form.dataset.id || '') !== was.id) return;
    const boxes = [...form.elements].filter(kept);
    if (boxes.length !== was.boxes.length || boxes.some((el, i) => el.name !== was.boxes[i].name)) return;
    boxes.forEach((el, i) => {
        const b = was.boxes[i];
        if ('checked' in b) { if (el.checked !== b.checked) el.checked = b.checked; } else if (el.value !== b.value) el.value = b.value;
    });
}

// ─── "Write it for me" ─────────────────────────────────────────────────────

/** The row a button of it is in, with the Appearance box of its form: { row, box, write, undo, says }, or null. */
export function spotOf(btn) {
    const row = btn && btn.closest ? btn.closest('.dwe-look-write') : null;
    const form = row ? row.closest('form') : null;
    const box = form ? form.querySelector('textarea[name="appearance"]') : null;
    if (!row || !box) return null;
    return { row, box, write: row.querySelector('[data-action="look-write"]'), undo: row.querySelector('[data-action="look-undo"]'), says: row.querySelector('.dwe-look-says') };
}

/** What the box holds now. */
export const textOf = (spot) => spot.box.value;

/** Whether the spot is still on the page: a page left or drawn again while the model wrote takes its box with it. */
export const isThere = (spot) => !!spot.box.isConnected && !!spot.row.isConnected;

/** Says something beside the button; `bad` when it is something that went wrong. */
export function say(spot, words, bad = false) {
    if (!spot.says) return;
    spot.says.textContent = words;
    spot.says.classList.toggle('dwe-look-bad', bad);
}

/** Marks the row while the model writes, and unmarks it. */
export function setWriting(spot, yes) {
    if (spot.write) { spot.write.disabled = yes; spot.write.textContent = yes ? 'Writing…' : LOOK_WRITE; }
    if (spot.undo && yes) spot.undo.hidden = true;
    spot.row.toggleAttribute('aria-busy', yes);
    say(spot, yes ? 'Writing. This can take a minute; the rest of the page can be used meanwhile.' : LOOK_HINT);
}

/** Puts what was written into the box, and keeps what was there for "Put back what I had". */
export function put(spot, written) {
    spot.box.dataset.dweBefore = spot.box.value;
    spot.box.dataset.dweSwapped = '';
    spot.box.value = written;
    if (spot.undo) { spot.undo.hidden = false; spot.undo.textContent = 'Put back what I had'; }
    say(spot, 'Written. Saving it…');
}

/** Says whether what the box holds now was saved, once "Write it for me" (or putting back, `swapped`) has saved it. */
export function said(spot, saved, swapped = false) {
    if (!saved) { say(spot, 'It is in the box but could not be saved. Press Save to keep it.', true); return; }
    say(spot, swapped
        ? (spot.box.dataset.dweSwapped === 'yes' ? 'What you had is back, and saved.' : 'What was written is back, and saved.')
        : 'Written and saved. Change anything you like and press Save, or press "Write it for me" again for another.');
}

/** Swaps the box's words with the ones kept: back to what was there, or forward again to what was written. */
export function swapBack(spot) {
    if (spot.box.dataset.dweBefore === undefined) return false;
    const before = spot.box.dataset.dweBefore;
    const back = spot.box.dataset.dweSwapped !== 'yes';
    spot.box.dataset.dweBefore = spot.box.value;
    spot.box.dataset.dweSwapped = back ? 'yes' : '';
    spot.box.value = before;
    if (spot.undo) spot.undo.textContent = back ? 'Put back what was written' : 'Put back what I had';
    say(spot, back ? 'What you had is back.' : 'What was written is back.');
    return true;
}

/** Everything src/imageActions.js asks of the page, as one object. */
export const imagePage = Object.freeze({ swap, clock, setBox, sheetOf, pasteOf, typed, putTyped, spotOf, textOf, isThere, say, setWriting, put, said, swapBack });
