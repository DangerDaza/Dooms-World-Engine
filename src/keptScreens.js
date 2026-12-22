/**
 * Kept copies on the page: the "Kept copies" block of Settings › Your data
 * (src/keptCopies.js keeps them, src/keptActions.js does what its buttons
 * do). Pure: data in, markup out.
 */

import { esc } from './html.js';
import { plural } from './words.js';
import { groupKept, KEEP } from './keptCopies.js';
import { LIBRARY_FILE } from './library.js';

const WHY_WORDS = Object.freeze({
    before: 'before a save',
    changed: 'before changes from another device were merged in',
    restore: 'before a copy was put back',
    removed: 'before the world was deleted',
});

/** When a copy was taken, in words close enough to tell copies minutes apart. */
export function ago(ms, now) {
    const mins = Math.round((now - ms) / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${plural(mins, 'minute')} ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${plural(hours, 'hour')} ago`;
    const d = new Date(ms);
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

/** What a kept file is called on screen. */
export function keptFileName(group) {
    if (group.of === LIBRARY_FILE) return 'Characters (every character in the Workshop)';
    return group.name ? `World: ${group.name}` : 'A world';
}

/**
 * @param {{ list: object|null, failed: boolean, asking: string, busy: boolean, done: string, error: string }} v  src/keptActions.js view()
 */
export function keptBlock(v, now = Date.now()) {
    if (!v) return '';
    const about = `Dooms World Engine keeps the last ${KEEP} versions of each world and of the character file, taken just before they are saved over (at most every 15 minutes, and always before changes from another device are merged in or a world is deleted). If a save went wrong, put an earlier version back. SillyTavern's own chats and settings are not kept here: back up SillyTavern's folder for those.`;
    let body;
    if (v.failed) body = '<p class="dwe-error" role="alert">The kept copies could not be read. Check the connection to SillyTavern and open this page again.</p>';
    else if (!v.list) body = '<p class="dwe-setting-status" role="status">Looking for kept copies…</p>';
    else {
        const groups = groupKept(v.list);
        body = !groups.length
            ? '<p class="dwe-setting-status" role="status">No copies yet. One is kept the next time a world or a character is saved.</p>'
            : `<p class="dwe-setting-status" role="status">${plural(v.list.copies.length, 'copy', 'copies')} kept</p>${groups.map(g => fileHtml(g, v, now)).join('')}`;
    }
    return `<section class="dwe-setting dwe-kept">
        <h2 class="dwe-h2">Kept copies</h2>
        <p class="dwe-setting-about">${esc(about)}</p>
        ${v.done ? `<p class="dwe-setting-status dwe-setting-good" role="status">${esc(v.done)}</p>` : ''}
        ${v.error ? `<p class="dwe-error" role="alert">${esc(v.error)}</p>` : ''}
        ${body}
    </section>`;
}

function fileHtml(group, v, now) {
    const rows = group.copies.map(c => {
        const asking = v.asking === c.id;
        const button = v.busy && asking ? '<button type="button" class="dwe-btn" disabled>Putting it back…</button>'
            : asking ? `<span class="dwe-confirm">Put this version back? What is there now is kept as a copy first, so this can be undone.</span>
                <button type="button" class="dwe-btn dwe-btn-danger" data-action="kept-back-yes" data-id="${esc(c.id)}">Put it back</button>
                <button type="button" class="dwe-btn" data-action="kept-back-no">Cancel</button>`
            : `<button type="button" class="dwe-btn" data-action="kept-back" data-id="${esc(c.id)}"${v.busy ? ' disabled' : ''}>Put this back</button>`;
        return `<li class="dwe-kept-copy"><span class="dwe-kept-when">${esc(ago(c.at, now))}, ${esc(WHY_WORDS[c.why] || WHY_WORDS.before)}</span><span class="dwe-actions">${button}</span></li>`;
    }).join('');
    return `<div class="dwe-kept-file"><h3 class="dwe-kept-name">${esc(keptFileName(group))}</h3><ul class="dwe-kept-list">${rows}</ul></div>`;
}
