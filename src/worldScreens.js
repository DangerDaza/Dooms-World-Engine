/**
 * The Worlds screen, as HTML strings: a row of spheres, one per world,
 * and under it a panel for the world in the middle (or a form).
 *
 * Pure: worlds and ui in, markup out. src/worldsView.js is the only thing
 * that touches this screen's DOM; it keeps the row as it is between draws
 * and asks here for a new panel when the sphere in the middle changes.
 *
 * worlds: the index entries (id, name, counts, updatedAt, type, colours, seed)
 * ui:     { adding, renaming: id|'', confirming: id|'', error: '' }
 * focus:  the id of the world in the middle; '' for the empty sphere a new
 *         world starts from; null for "the first world"
 * draft:  what the open form holds, when the view has one: { id, name, type, colours, seed }
 */

import { displayName, normalizeLook } from './model.js';
import { esc } from './html.js';
import { plural, when } from './words.js';
import { KINDS, kindOf, coloursOf, orbHtml, emptyOrbHtml } from './worldLooks.js';

/** How many spheres either side of the middle one are drawn in full; the rest wait as plain balls until they come near. */
export const DRAWN = 3;
/** How many either side of the middle are given their movement (worlds.css); only the middle one runs. */
export const NEAR = 2;

/** What the row was drawn from: when this changes, the row is drawn again. */
export const rowSignature = (worlds) => worlds.map(w => [w.id, w.name, w.type, w.colours, w.seed].join(':')).join('|');

const focusIndex = (worlds, focus) => Math.max(0, worlds.findIndex(w => w.id === focus));

/** A sphere not drawn yet: a plain ball in its colours. `data-rest` tells the view to draw it when it comes near. */
function restingOrb(world) {
    const [a, b] = coloursOf(normalizeLook(world, world.id)).swatch;
    return `<span class="dwe-orb dwe-orb-resting" aria-hidden="true" data-rest="1"><span class="dwe-colour-dot" style="--dwe-dot-a:${a};--dwe-dot-b:${b}"></span></span>`;
}

/** The sphere of one world, with the names its gradients need. */
export const worldOrb = (world) => orbHtml(world, { uid: world.id.slice(2) });

function slide(world, drawn) {
    return `<li class="dwe-slide" data-id="${esc(world.id)}"><button type="button" class="dwe-item-open dwe-slide-open" data-action="world-pick" data-id="${esc(world.id)}">
        ${drawn ? worldOrb(world) : restingOrb(world)}
        <span class="dwe-slide-name">${esc(displayName(world, 'Untitled world'))}</span><span class="dwe-slide-kind">${esc(kindOf(world.type).label)}</span>
    </button></li>`;
}

const arrow = (dir, label, d) => `<button type="button" class="dwe-worlds-arrow dwe-worlds-${dir}" data-action="worlds-${dir}" title="${label}" aria-label="${label}"><svg viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;

/** The row: the empty sphere first, then every world, newest change first. */
export function renderWorldsRow(worlds, focus = null) {
    const at = focusIndex(worlds, focus);
    return `<ul class="dwe-slides" aria-label="Worlds">
        <li class="dwe-slide dwe-slide-new" data-id=""><button type="button" class="dwe-slide-open" data-action="add-open">${emptyOrbHtml()}<span class="dwe-slide-name">New world</span><span class="dwe-slide-kind">Start one here</span></button></li>
        ${worlds.map((w, i) => slide(w, Math.abs(i - at) <= DRAWN)).join('')}
    </ul>`;
}

/** The colours a kind can be drawn in, as choices. */
export function coloursChoices(look) {
    const chosen = coloursOf(look).id;
    return kindOf(look.type).colours.map(c => `<label class="dwe-choice dwe-colour"><input type="radio" name="colours" value="${esc(c.id)}"${c.id === chosen ? ' checked' : ''}><span class="dwe-colour-dot" style="--dwe-dot-a:${c.swatch[0]};--dwe-dot-b:${c.swatch[1]}"></span><span>${esc(c.label)}</span></label>`).join('');
}

/** What a new world's form starts with, until the view rolls it a seed of its own. */
export const NEW_LOOK = Object.freeze({ type: KINDS[0].id, colours: KINDS[0].colours[0].id, seed: 0 });

/** The form for a new world (id '') or for changing one: its name, what kind of place it is, and its colours. */
export function renderWorldForm(draft) {
    const look = normalizeLook(draft, draft.id);
    const kinds = KINDS.map(k => `<label class="dwe-choice dwe-kind"><input type="radio" name="type" value="${k.id}"${k.id === look.type ? ' checked' : ''}>${orbHtml({ type: k.id, colours: k.id === look.type ? look.colours : '', seed: look.seed }, { uid: `k${k.id}` })}<span>${esc(k.label)}</span></label>`).join('');
    return `<form class="dwe-sheet dwe-world-form" data-action="world-save" data-id="${esc(draft.id || '')}">
        <h2 class="dwe-h2">${draft.id ? 'Edit world' : 'New world'}</h2>
        <label class="dwe-field"><span>Name</span><input class="dwe-input" name="name" maxlength="80" value="${esc(draft.name || '')}" placeholder="Name of the ${draft.id ? '' : 'new '}world" autofocus required></label>
        <fieldset class="dwe-fieldset"><legend>What kind of place it is</legend><div class="dwe-choices dwe-kinds">${kinds}</div><p class="dwe-item-meta dwe-kind-hint">${esc(kindOf(look.type).hint)}</p></fieldset>
        <fieldset class="dwe-fieldset"><legend>Colours</legend><div class="dwe-choices dwe-colours">${coloursChoices(look)}</div></fieldset>
        <input type="hidden" name="seed" value="${look.seed}">
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">${draft.id ? 'Save' : 'Create'}</button><button type="button" class="dwe-btn" data-action="world-shuffle" title="Draw it again with other shapes">Shuffle</button><span class="dwe-spacer"></span><button type="button" class="dwe-btn" data-action="add-cancel">Cancel</button></div>
    </form>`;
}

const errorLine = (ui) => (ui.error ? `<p class="dwe-error" role="alert">${esc(ui.error)}</p>` : '');
/** Under the panel: start a new world, bring one in from a file (src/worldFileScreens.js), or copy everything from DES (src/desCopyScreens.js). */
const ADD = `<button type="button" class="dwe-add" data-action="add-open">+ New world</button>
    <div class="dwe-actions dwe-worlds-tools dwe-worlds-import"><button type="button" class="dwe-btn" data-action="go" data-route="${esc(JSON.stringify({ level: 'world-import' }))}" title="Bring in a world from a file made with Export">Import a world</button><button type="button" class="dwe-btn" data-action="go" data-route="${esc(JSON.stringify({ level: 'des-copy' }))}" title="Copy your characters, campaigns, chats and more from Doom's Enhancement Suite">Copy from DES</button></div>`;

/** What the panel under the row is showing; the view draws the panel again only when this changes. */
export function panelMode(worlds, ui, focus) {
    if (ui.adding) return { mode: 'form', id: '' };
    if (ui.renaming && worlds.some(w => w.id === ui.renaming)) return { mode: 'form', id: ui.renaming };
    if (ui.confirming && worlds.some(w => w.id === ui.confirming)) return { mode: 'ask', id: ui.confirming };
    if (focus === '' || !worlds.length) return { mode: 'new', id: '' };
    return { mode: 'world', id: (worlds.find(w => w.id === focus) || worlds[0]).id };
}

/** The panel under the row: the world in the middle and what can be done with it, or a form, or a question. */
export function renderWorldsPanel(worlds, ui, { focus = null, draft = null, now = Date.now() } = {}) {
    const { mode, id } = panelMode(worlds, ui, focus);
    const world = worlds.find(w => w.id === id);
    if (mode === 'form') {
        const start = world ? { id: world.id, name: world.name, type: world.type, colours: coloursOf(normalizeLook(world, world.id)).id, seed: world.seed } : { id: '', name: '', ...NEW_LOOK };
        return errorLine(ui) + renderWorldForm(draft && (draft.id || '') === id ? draft : start);
    }
    if (mode === 'ask') {
        return `${errorLine(ui)}<p class="dwe-confirm">Delete "${esc(displayName(world, 'Untitled world'))}" and everything in it?</p>
            <div class="dwe-actions dwe-worlds-tools"><button type="button" class="dwe-btn dwe-btn-danger" data-action="delete-yes" data-id="${esc(id)}">Delete</button><button type="button" class="dwe-btn" data-action="delete-no">Keep</button></div>`;
    }
    if (mode === 'new') {
        return `${errorLine(ui)}<p class="dwe-empty">${worlds.length ? 'A new world starts here. Give it a name and say what kind of place it is.' : 'No worlds yet. Make your first one.'}</p>${ADD}`;
    }
    const meta = [plural(world.campaigns, 'campaign'), plural(world.stories, 'story', 'stories'), plural(world.chapters, 'chapter'), when(world.updatedAt, now) && `changed ${when(world.updatedAt, now)}`].filter(Boolean).join(' · ');
    return `${errorLine(ui)}<p class="dwe-worlds-meta">${esc(meta)}</p>
        <div class="dwe-actions dwe-worlds-tools">
            <button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${esc(JSON.stringify({ level: 'world', worldId: world.id }))}">Open</button>
            <button type="button" class="dwe-btn" data-action="rename-open" data-id="${esc(world.id)}">Edit</button>
            <button type="button" class="dwe-btn" data-action="go" data-route="${esc(JSON.stringify({ level: 'world-export', worldId: world.id }))}" title="Save this world as one file, with its characters and lorebooks">Export</button>
            <button type="button" class="dwe-btn" data-action="delete-ask" data-id="${esc(world.id)}">Delete</button>
        </div>${ADD}`;
}

/** The whole Worlds screen. `parts` are the top bar's pieces from src/screens.js. */
export function renderWorlds(worlds, ui, { tabs, header }, { focus = null, draft = null, now = Date.now() } = {}) {
    return `${header('Worlds', 'Each world holds its campaigns, their stories and their chapters.', tabs('worlds'))}
        <main class="dwe-body dwe-worlds">
            <div class="dwe-worlds-stage">${arrow('prev', 'The world before', 'M15 5l-7 7 7 7')}${renderWorldsRow(worlds, focus)}${arrow('next', 'The next world', 'M9 5l7 7-7 7')}</div>
            <section class="dwe-worlds-panel">${renderWorldsPanel(worlds, ui, { focus, draft, now })}</section>
        </main>`;
}
