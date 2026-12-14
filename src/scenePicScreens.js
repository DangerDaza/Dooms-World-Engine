/**
 * Scene pictures in the chapter view. Pure: data in, markup out.
 *
 *   - `sceneMore`: what a reply's ⋯ gains beside Edit and Delete: "Picture
 *     this scene", or on a reply that has a picture, "Draw picture again"
 *     and "Remove picture".
 *   - `sceneBar`: the one line over the message box while a picture is
 *     being made (with Stop), when one went wrong, and when a picture is
 *     about to be removed (it asks first).
 *
 * The picture itself is not drawn here: it is a note tag in its reply
 * (src/scenePicMarks.js `picNoteHtml`), so a finished chapter shows it too.
 * What is chosen about scene pictures is a part of the Image generation
 * section of Settings (src/imageScreens.js `sceneSection`).
 */

import { esc } from './html.js';
import { pageButton } from './imageScreens.js';

const ONE = 'A picture is being made. One at a time.';

/**
 * A reply's buttons behind its ⋯.
 * @param {object} s
 * @param {number} s.i       the reply's place in the chat
 * @param {string} s.file    the picture it shows now, or ''
 * @param {boolean} s.busy   a picture is being made, here or anywhere else in the app
 */
export function sceneMore({ i, file = '', busy = false }) {
    const at = `data-i="${Number(i)}"`;
    const off = busy ? ` disabled title="${ONE}"` : '';
    if (!file) return `<button type="button" class="dwe-tool dwe-scenepic-tool" data-action="scenepic-make" ${at}${busy ? off : ' title="Draws a picture of the story as it stands at this reply, and puts it under the reply"'}>Picture this scene</button>`;
    return `<button type="button" class="dwe-tool dwe-scenepic-tool" data-action="scenepic-make" ${at}${busy ? off : ' title="Draws this reply\'s picture afresh. The one it has is replaced once the new one is ready."'}>Draw picture again</button><button type="button" class="dwe-tool dwe-scenepic-tool" data-action="scenepic-remove-ask" ${at}${off}>Remove picture</button>`;
}

const seconds = (job, now) => Math.max(0, Math.round(((now || 0) - (job.since || 0)) / 1000));
const STOP = '<button type="button" class="dwe-btn dwe-scenepic-stop" data-action="scenepic-stop">Stop</button>';

/**
 * What the line over the message box holds, or '' for nothing.
 * @param {object} view  src/scenePicsRun.js `view()`: { job: { stage, since, mode } | null, note: { kind, words, setup } | null, asking, now }
 */
export function sceneBar(view) {
    if (!view) return '';
    if (view.asking) {
        return `<span class="dwe-confirm dwe-scenepic-says" role="alert">Remove this picture from the chapter? Its file is deleted too.</span>
            <button type="button" class="dwe-btn dwe-btn-danger" data-action="scenepic-remove-yes">Remove</button>
            <button type="button" class="dwe-btn" data-action="scenepic-remove-no">Keep</button>`;
    }
    const job = view.job;
    if (job) {
        const why = job.mode === 'auto' ? 'A picture of the scene is on its way. ' : '';
        if (job.stage === 'reading') return `<span class="dwe-scenepic-says" role="status">${why}The model is describing the scene…</span>${STOP}`;
        if (job.stage === 'drawing') return `<span class="dwe-scenepic-says" role="status">${why}Drawing the scene. <span data-image-clock>${seconds(job, view.now)}</span> seconds so far.</span>${STOP}`;
        if (job.stage === 'waiting') return '<span class="dwe-scenepic-says" role="status">The picture is ready. It goes under its reply once that reply is finished.</span>';
        return '<span class="dwe-scenepic-says" role="status">Keeping the picture…</span>';
    }
    const note = view.note;
    if (!note || !note.words) return '';
    const bad = note.kind === 'error';
    return `<span class="dwe-scenepic-says${bad ? ' dwe-scenepic-bad' : ''}" role="${bad ? 'alert' : 'status'}">${esc(note.words)}</span>${note.setup ? pageButton('Image generation settings', true) : ''}<button type="button" class="dwe-tool dwe-scenepic-dismiss" data-action="scenepic-dismiss" aria-label="Dismiss" title="Dismiss">✕</button>`;
}
