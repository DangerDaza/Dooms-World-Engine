/**
 * Author's Note presets on the page, as markup: the Note panel a chapter's
 * header button opens (the chat's own Author's Note, then the presets to
 * put in or take out), and the block in Settings › What the narrator is
 * told where the presets are kept. Pure: data in, markup out.
 *
 * Both draw the same list (`presetsHtml`); only the panel has a note to put
 * presets into, so only the panel has the Use button.
 */

import { esc } from './html.js';
import { hasPreset, MAX_NAME, MAX_TEXT, MAX_PRESETS } from './authorNotes.js';
import { plural } from './words.js';

/** The form that makes or changes one preset. `id` is the preset's, or 'new'. */
function formHtml(id, values, error) {
    return `<form class="dwe-an-form" data-action="an-save" data-id="${esc(id)}">
        <label class="dwe-field"><span>Name</span><input class="dwe-input" name="name" maxlength="${MAX_NAME}" value="${esc(values.name)}" placeholder="Do not parrot"></label>
        <label class="dwe-field"><span>What it says</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="text" rows="3" maxlength="${MAX_TEXT}" placeholder="Do not parrot the user."${id === 'new' ? ' autofocus' : ''}>${esc(values.text)}</textarea></label>
        <label class="dwe-check"><input type="checkbox" name="always"${values.always ? ' checked' : ''}> Put it in every new chapter</label>
        ${error ? `<p class="dwe-error" role="alert">${esc(error)}</p>` : ''}
        <div class="dwe-actions">
            <button type="submit" class="dwe-btn dwe-btn-main">${id === 'new' ? 'Save preset' : 'Save'}</button>
            <button type="button" class="dwe-btn" data-action="an-cancel">Cancel</button>
        </div>
    </form>`;
}

/** One preset's row: its name and words, whether it is in this chat's note, and its buttons. */
function rowHtml(p, { note, ui, first, last }) {
    if (ui.editing === p.id) return `<li class="dwe-an-preset dwe-an-editing">${formHtml(p.id, ui.draft || p, ui.error)}</li>`;
    const using = note !== null && hasPreset(note, p.text);
    const use = note === null ? ''
        : `<button type="button" class="dwe-btn${using ? ' dwe-btn-main' : ''} dwe-an-use" data-action="an-use" data-id="${esc(p.id)}" aria-pressed="${using}" title="${using ? 'Take it out of this chat’s note' : 'Put it in this chat’s note'}">${using ? '✓ In the note' : 'Use'}</button>`;
    const asking = ui.asking === p.id
        ? `<div class="dwe-an-ask" role="alert"><span>Delete “${esc(p.name)}”? Notes it is already in keep their copy.</span>
               <button type="button" class="dwe-btn dwe-btn-danger" data-action="an-remove-yes" data-id="${esc(p.id)}">Delete</button>
               <button type="button" class="dwe-btn" data-action="an-remove-no">Keep it</button></div>`
        : '';
    return `<li class="dwe-an-preset${using ? ' dwe-an-on' : ''}" data-preset="${esc(p.id)}">
        <div class="dwe-an-words">
            <span class="dwe-an-name">${esc(p.name)}${p.always ? ' <span class="dwe-an-tag" title="Put in every new chapter">Always</span>' : ''}</span>
            <span class="dwe-an-text">${esc(p.text)}</span>
        </div>
        <div class="dwe-an-tools">
            ${use}
            <button type="button" class="dwe-btn" data-action="an-edit" data-id="${esc(p.id)}">Edit</button>
            ${note === null ? `<button type="button" class="dwe-btn" data-action="an-up" data-id="${esc(p.id)}"${first ? ' disabled' : ''} aria-label="Move up" title="Move up">↑</button>
            <button type="button" class="dwe-btn" data-action="an-down" data-id="${esc(p.id)}"${last ? ' disabled' : ''} aria-label="Move down" title="Move down">↓</button>` : ''}
            <button type="button" class="dwe-btn" data-action="an-remove-ask" data-id="${esc(p.id)}" aria-label="Delete ${esc(p.name)}" title="Delete">✕</button>
        </div>
        ${asking}
    </li>`;
}

/**
 * The list of presets with "+ New preset" under it. `note` is the open
 * chat's note in the chapter's panel, or null in Settings.
 */
export function presetsHtml(presets, ui, note = null) {
    const rows = presets.map((p, i) => rowHtml(p, { note, ui, first: i === 0, last: i === presets.length - 1 })).join('');
    const adding = ui.editing === 'new'
        ? `<div class="dwe-an-preset dwe-an-editing">${formHtml('new', ui.draft || { name: '', text: '', always: false }, ui.error)}</div>`
        : `<button type="button" class="dwe-add" data-action="an-new"${presets.length >= MAX_PRESETS ? ' disabled' : ''}>${presets.length >= MAX_PRESETS ? `${MAX_PRESETS} presets is the most there can be` : '+ New preset'}</button>`;
    return `${rows ? `<ul class="dwe-an-presets">${rows}</ul>` : '<p class="dwe-empty">No presets yet. A preset is a line you put in Author’s Notes often, saved so it is one tap away in any chapter.</p>'}${adding}`;
}

/**
 * The Note panel in a chapter: the chat's own Author's Note, then the
 * presets. `note` is the note's text; `where` is SillyTavern's own words
 * for where it goes (or '' when it can't be told).
 */
export function notePanelHtml({ note, presets, ui, where = '' }) {
    return `<div class="dwe-an">
        <section class="dwe-an-part">
            <label class="dwe-field dwe-an-note"><span>This chat’s Author’s Note</span>
                <textarea class="dwe-input dwe-textarea" name="note" data-an-note rows="5" maxlength="${MAX_TEXT * 4}" placeholder="Nothing yet. Type here, or tap a preset below.">${esc(note)}</textarea></label>
            <p class="dwe-item-meta dwe-an-meta"><span data-an-saved role="status">Saved as you type.</span> It is SillyTavern’s own Author’s Note for this chat${where ? `, ${esc(where)}` : ''}; where it goes and how often are set in SillyTavern’s Author’s Note panel.</p>
            <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="an-keep"${String(note || '').trim() ? '' : ' disabled'}>Save this note as a preset</button></div>
        </section>
        <section class="dwe-an-part">
            <h3 class="dwe-an-head">Presets</h3>
            <p class="dwe-item-meta">Tap Use to put one in this chat’s note, and again to take it out. They are kept for every chapter.</p>
            ${presetsHtml(presets, ui, note)}
        </section>
    </div>`;
}

/** The block in Settings › What the narrator is told. view: { presets, ui } */
export function authorNotesSetting({ presets, ui }) {
    const always = presets.filter(p => p.always).length;
    const status = presets.length
        ? `${plural(presets.length, 'preset')} kept${always ? `; ${always === 1 ? 'one goes' : `${always} go`} into every new chapter by itself` : ''}.`
        : 'No presets yet.';
    return `<section class="dwe-setting dwe-an dwe-an-settings">
        <h2 class="dwe-h2">Author’s Note presets</h2>
        <p class="dwe-setting-about">Lines you put in SillyTavern’s Author’s Note often, such as “Do not parrot the user.”, saved once and used in any chapter from the Note button at the top of Doom Scroll. One marked Always is put in every new chapter’s note.</p>
        <p class="dwe-setting-status" role="status">${esc(status)}</p>
        ${presetsHtml(presets, ui, null)}
    </section>`;
}
