/**
 * The notification log's screen (route `notices`): SillyTavern's passing
 * notices, newest at the top, with Copy all and Clear. Pure: the view in,
 * markup out.
 *
 * view: { available, list, confirming, copied, canCopy, now }
 */

import { esc } from './html.js';
import { plural } from './words.js';
import { LEVEL_WORDS, clockOf, dayOf } from './noticeLog.js';

export const NOTICES_LEVEL = 'notices';

/** When a notice came, in words: the time, and the day when it was not today. */
export function whenWords(at, now) {
    const day = dayOf(at);
    if (day === dayOf(now)) return clockOf(at);
    if (day === dayOf(now - 86400000)) return `Yesterday ${clockOf(at)}`;
    return `${day} ${clockOf(at)}`;
}

function rowHtml(n, now) {
    const both = n.title && n.text;
    const times = n.times ? `<span class="dwe-nl-times" title="${esc(`Came ${n.times} times in a row`)}">×${n.times}</span>` : '';
    return `<li class="dwe-nl-row dwe-nl-${esc(n.level)}">
        <div class="dwe-nl-head"><span class="dwe-nl-badge">${esc(LEVEL_WORDS[n.level])}</span><time class="dwe-nl-time" datetime="${esc(new Date(n.at).toISOString())}">${esc(whenWords(n.at, now))}</time>${times}</div>
        ${both ? `<p class="dwe-nl-title">${esc(n.title)}</p>` : ''}<p class="dwe-nl-text">${esc(both ? n.text : (n.title || n.text))}</p>
    </li>`;
}

/** The whole screen. */
export function renderNoticeLog(view, { header, crumbs }) {
    const v = view || {};
    const list = Array.isArray(v.list) ? v.list : [];
    const now = v.now || Date.now();
    const trail = crumbs([{ label: 'Worlds', to: { level: 'worlds' } }, { label: 'Notifications' }]);
    const head = header('Notifications', 'Every pop-up SillyTavern has shown, newest at the top.', trail);
    if (!v.available) return `${head}<main class="dwe-body dwe-nl"><p class="dwe-empty">The notification log is only there inside SillyTavern.</p></main>`;
    const errors = list.filter(n => n.level === 'error').length;
    const sum = list.length
        ? `${plural(list.length, 'notification')}${errors ? `, ${plural(errors, 'error')}` : ''}. The last 200 are kept in this browser, so a reload keeps them.`
        : '';
    const ask = v.confirming
        ? `<div class="dwe-nl-ask" role="alert"><p>Clear all ${plural(list.length, 'notification')}? They can't be brought back.</p><div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-danger" data-action="notices-clear-yes">Clear them</button><button type="button" class="dwe-btn" data-action="notices-clear-no">Keep them</button></div></div>`
        : '';
    const tools = list.length && !v.confirming ? `<div class="dwe-actions">
        ${v.canCopy ? `<button type="button" class="dwe-btn" data-action="notices-copy">${v.copied ? 'Copied' : 'Copy all'}</button>` : ''}
        <button type="button" class="dwe-btn" data-action="notices-clear">Clear</button>
    </div>` : '';
    const body = list.length
        ? `<ol class="dwe-nl-list">${list.map(n => rowHtml(n, now)).join('')}</ol>`
        : '<p class="dwe-empty">No notifications yet. Each pop-up SillyTavern shows from now on is kept here, so an error can still be read after it is gone.</p>';
    return `${head}<main class="dwe-body dwe-nl">
        ${sum ? `<p class="dwe-item-meta dwe-nl-sum">${esc(sum)}</p>` : ''}${tools}${ask}
        ${body}
    </main>`;
}
