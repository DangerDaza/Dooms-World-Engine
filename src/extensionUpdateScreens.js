/**
 * The Update block of Settings (in Your data): Update, the branch list, and Switch & Reload, as DES has them.
 * Pure: src/extensionUpdate.js `view()` in, markup out. What its buttons do is src/settings.js.
 */

import { esc } from './html.js';

/**
 * @param {{ folder: string, current: string, names: string[], picked: string, looked: boolean,
 *           busy: string, asking: boolean, status: { kind: string, text: string }|null, updated: boolean }|null} v
 */
export function updateBlock(v) {
    if (!v) return '';
    if (!v.folder) {
        return `<section class="dwe-setting dwe-update">
        <h2 class="dwe-h2">Update</h2>
        <p class="dwe-setting-status">Dooms World Engine's folder could not be told from this page, so it can't be updated from here. SillyTavern's own Manage extensions window can.</p>
    </section>`;
    }
    const busy = Boolean(v.busy);
    const options = v.looked
        ? (v.names.length ? v.names : ['main']).map(n => `<option value="${esc(n)}"${n === v.picked ? ' selected' : ''}>${esc(n)}${n === v.current ? ' (current)' : ''}</option>`).join('')
        : '<option value="">Loading branches…</option>';
    const updateBtn = `<button type="button" class="dwe-btn dwe-btn-main" data-action="update-pull"${busy ? ' disabled' : ''}>${v.busy === 'update' ? 'Updating…' : 'Update'}</button>`;
    const switchBtn = `<button type="button" class="dwe-btn" data-action="update-switch"${busy || !v.looked ? ' disabled' : ''}>${v.busy === 'switch' ? 'Switching…' : v.busy === 'reload' ? 'Reloading…' : 'Switch &amp; Reload'}</button>`;
    const now = v.current ? `On the branch <code>${esc(v.current)}</code>.` : (v.looked ? 'SillyTavern did not say which branch is in use.' : 'Asking SillyTavern which branch is in use…');
    const status = v.status
        ? `<p class="dwe-setting-status${v.status.kind === 'good' ? ' dwe-setting-good' : ''}${v.status.kind === 'bad' ? ' dwe-update-bad' : ''}" role="status" data-update-status>${esc(v.status.text)}</p>`
        : `<p class="dwe-setting-status" role="status" data-update-status>${now}</p>`;
    const ask = v.asking
        ? `<div class="dwe-actions"><span class="dwe-confirm">Switch Dooms World Engine to the branch "${esc(v.picked)}"? The page reloads after switching. Your settings, worlds, characters and chats are not touched: only Dooms World Engine's own code is replaced.</span>
            <button type="button" class="dwe-btn dwe-btn-main" data-action="update-switch-yes">Switch</button>
            <button type="button" class="dwe-btn" data-action="update-switch-no">Don't switch</button></div>`
        : '';
    const reload = v.updated && !busy ? '<button type="button" class="dwe-btn" data-action="update-reload">Reload the page</button>' : '';
    return `<section class="dwe-setting dwe-update">
        <h2 class="dwe-h2">Update</h2>
        ${status}
        <div class="dwe-actions dwe-update-row">
            ${updateBtn}
            <label class="dwe-update-branch"><span>Branch</span>
                <select class="dwe-input" data-action="update-branch" title="The branches Dooms World Engine has"${busy || !v.looked ? ' disabled' : ''}>${options}</select>
            </label>
            ${switchBtn}${reload}
        </div>
        ${ask}
        <p class="dwe-setting-about"><strong>Update</strong> gets the latest of the branch you are on. <strong>Switch &amp; Reload</strong> moves to the branch picked in the list and reloads the page by itself. Settings are kept; only Dooms World Engine's files change. If the phone-lock fix then says its server part doesn't match, run its setup again (Phone and controls).</p>
    </section>`;
}
