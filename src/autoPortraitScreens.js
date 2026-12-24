/**
 * Portraits drawn by themselves, in the chapter view: the one line over
 * the message box while a character's picture is being made (with Stop),
 * once it is theirs, and when one went wrong. Pure: data in, markup out.
 *
 * The picture itself is not drawn here: it is the character's, so Cast
 * View's cards and Doom Scroll show it as they show any. What is chosen
 * about portraits is a part of the Image generation section of Settings
 * (src/imageScreens.js `portraitSection`).
 */

import { esc } from './html.js';
import { pageButton } from './imageScreens.js';

const seconds = (job, now) => Math.max(0, Math.round(((now || 0) - (job.since || 0)) / 1000));
const STOP = '<button type="button" class="dwe-btn dwe-autoportrait-stop" data-action="autoportrait-stop">Stop</button>';

/**
 * What the line over the message box holds, or '' for nothing.
 * @param {object} view  src/autoPortraitsRun.js `view()`: { job: { name, stage, since } | null, note: { kind, words, setup } | null, now }
 */
export function portraitBar(view) {
    if (!view) return '';
    const job = view.job;
    if (job) {
        const who = esc(job.name || 'Someone');
        if (job.stage === 'writing') return `<span class="dwe-autoportrait-says" role="status">${who} has no picture yet. The model is writing how they look…</span>${STOP}`;
        if (job.stage === 'drawing') return `<span class="dwe-autoportrait-says" role="status">${who} has no picture yet. Drawing one: <span data-image-clock>${seconds(job, view.now)}</span> seconds so far.</span>${STOP}`;
        return `<span class="dwe-autoportrait-says" role="status">Keeping ${who}'s picture…</span>`;
    }
    const note = view.note;
    if (!note || !note.words) return '';
    const bad = note.kind === 'error';
    return `<span class="dwe-autoportrait-says${bad ? ' dwe-autoportrait-bad' : ''}" role="${bad ? 'alert' : 'status'}">${esc(note.words)}</span>${note.setup ? pageButton('Image generation settings', true) : ''}<button type="button" class="dwe-tool dwe-autoportrait-dismiss" data-action="autoportrait-dismiss" aria-label="Dismiss" title="Dismiss">✕</button>`;
}
