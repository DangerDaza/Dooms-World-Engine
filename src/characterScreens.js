/**
 * The Characters screens (the Workshop): the library list and one
 * character's page. Pure: data in, markup out.
 */

import { esc } from './html.js';
import { sortedCharacters, findCharacter, KINDS } from './library.js';

export const portraitUrl = (file) => (file ? `/user/files/${encodeURIComponent(file)}` : '');
const KIND_LABEL = { player: 'Player character', npc: 'NPC' };

function avatar(c, size = 'dwe-avatar') {
    const style = c.color ? ` style="--dwe-char:${esc(c.color)}"` : '';
    if (c.portrait) return `<img class="${size}" src="${esc(portraitUrl(c.portrait))}" alt=""${style}>`;
    const initial = (c.name || '?').trim().charAt(0).toUpperCase() || '?';
    return `<span class="${size} dwe-avatar-empty"${style} aria-hidden="true">${esc(initial)}</span>`;
}

export function renderCharacterList(library, ui, { tabs, header, errorLine }) {
    const groups = KINDS.map(kind => {
        const rows = sortedCharacters(library).filter(c => c.kind === kind).map(c => `<li class="dwe-item">
            <button type="button" class="dwe-item-open dwe-item-row" data-action="go" data-route="${esc(JSON.stringify({ level: 'character', characterId: c.id }))}">
                ${avatar(c)}<span class="dwe-item-text"><span class="dwe-item-name">${esc(c.name || 'Unnamed')}</span>
                <span class="dwe-item-meta">${esc([c.pronouns, c.description.split('\n')[0].slice(0, 90)].filter(Boolean).join(' · '))}</span></span>
            </button></li>`);
        const title = kind === 'player' ? 'Player characters' : 'NPCs';
        const one = kind === 'player' ? 'player character' : 'NPC';
        const empty = kind === 'player' ? 'None yet. Player characters are the ones you play; a chapter needs at least one.' : 'None yet.';
        const add = ui.adding === kind
            ? `<form class="dwe-add-form" data-action="add-save"><input type="hidden" name="kind" value="${kind}">
                <input class="dwe-input" name="name" maxlength="80" placeholder="Name of the new ${one}" autofocus required>
                <button type="submit" class="dwe-btn dwe-btn-main">Create</button>
                <button type="button" class="dwe-btn" data-action="add-cancel">Cancel</button></form>`
            : `<button type="button" class="dwe-add" data-action="add-open" data-kind="${kind}">+ New ${one}</button>`;
        return `<h2 class="dwe-h2">${title}</h2>${rows.length ? `<ul class="dwe-list">${rows.join('')}</ul>` : `<p class="dwe-empty">${empty}</p>`}${add}`;
    }).join('');
    return `${header('Characters', 'One library for every world. Add a character to a world\'s cast from here later.', tabs('characters'))}
        <main class="dwe-body">${errorLine(ui)}${groups}</main>`;
}

export function renderCharacterPage(library, characterId, ui, { crumbs, header, errorLine }) {
    const c = findCharacter(library, characterId);
    if (!c) return `${header('Character', '', crumbs([{ label: 'Characters', to: { level: 'characters' } }]))}<main class="dwe-body"><p class="dwe-error">That character is no longer in the library.</p></main>`;
    const kindOptions = KINDS.map(k => `<option value="${k}"${c.kind === k ? ' selected' : ''}>${KIND_LABEL[k]}</option>`).join('');
    const tools = ui.confirming === c.id
        ? `<span class="dwe-confirm">Delete "${esc(c.name || 'this character')}" from the library?</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="char-delete-yes" data-id="${esc(c.id)}">Delete</button>
           <button type="button" class="dwe-btn" data-action="delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="delete-ask" data-id="${esc(c.id)}">Delete character</button>`;
    return `${header(c.name || 'Unnamed', KIND_LABEL[c.kind], crumbs([{ label: 'Characters', to: { level: 'characters' } }, { label: c.name || 'Unnamed' }]))}
    <main class="dwe-body">${errorLine(ui)}
        <form class="dwe-sheet" data-action="char-save" data-id="${esc(c.id)}">
            <div class="dwe-portrait-block">
                ${avatar(c, 'dwe-portrait')}
                <div class="dwe-portrait-tools">
                    <label class="dwe-btn dwe-file">${c.portrait ? 'Change picture' : 'Add picture'}<input type="file" accept="image/*" data-action="char-portrait" data-id="${esc(c.id)}" hidden></label>
                    ${c.portrait ? `<button type="button" class="dwe-btn" data-action="char-portrait-remove" data-id="${esc(c.id)}">Remove picture</button>` : ''}
                    ${ui.busyPortrait ? '<span class="dwe-item-meta">Saving picture…</span>' : ''}
                </div>
            </div>
            <label class="dwe-field"><span>Name</span><input class="dwe-input" name="name" maxlength="80" value="${esc(c.name)}" required></label>
            <div class="dwe-field-row">
                <label class="dwe-field"><span>Kind</span><select class="dwe-input" name="kind">${kindOptions}</select></label>
                <label class="dwe-field"><span>Pronouns</span><input class="dwe-input" name="pronouns" maxlength="40" value="${esc(c.pronouns)}" placeholder="she/her"></label>
                <label class="dwe-field dwe-field-color"><span>Dialogue colour</span><input class="dwe-input" type="color" name="color" value="${esc(c.color || '#c9a227')}"></label>
            </div>
            <label class="dwe-field"><span>Description</span><textarea class="dwe-input dwe-textarea" name="description" maxlength="4000" rows="8" placeholder="Who they are, how they look and talk.">${esc(c.description)}</textarea></label>
            <div class="dwe-actions">
                <button type="submit" class="dwe-btn dwe-btn-main">Save</button>
                ${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}
                <span class="dwe-spacer"></span>${tools}
            </div>
        </form>
    </main>`;
}
