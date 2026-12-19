/**
 * The versions strip on a character's page: Base and a tile for each
 * campaign's version, the form that makes one, and the note that says
 * which is being looked at. Pure: data in, markup out.
 *
 * versions (from src/versionActions.js `view()`):
 *   { ready, places: [{ world, worldName, campaign, campaignName, icon }], unread }
 *   `places` is every campaign a version can be for; `unread` counts the
 *   worlds whose file could not be read, whose campaigns are not listed.
 */

import { esc } from './html.js';
import { versionOf, placeOf, BASE } from './versions.js';
import { MAX_VERSIONS } from './library.js';

const routeAttr = (route) => esc(JSON.stringify(route));

/** What asking to remove a campaign's version puts in `ui.confirming`. */
export const removalOf = (campaignId) => `version:${campaignId}`;

/** A version's name for the person: the campaign's, or what to say when the campaign can't be found. */
export function versionName(campaignId, view) {
    if (!campaignId) return 'Base';
    const place = placeOf(view && view.places, campaignId);
    if (place) return place.campaignName;
    if (!view || !view.ready) return 'A campaign';
    return view.unread ? 'A campaign that could not be read' : 'A campaign that was deleted';
}

function tile({ character, campaignId, here, view, fileUrl, tab }) {
    const v = campaignId ? versionOf(character, campaignId) : character;
    const place = placeOf(view && view.places, campaignId);
    const name = versionName(campaignId, view);
    const where = campaignId ? (place ? place.worldName : '') : (character.versions.length ? 'Everywhere else' : 'In every campaign');
    const style = character.color ? ` style="--dwe-char:${esc(character.color)}"` : '';
    const pic = v.portrait
        ? `<img class="dwe-vtile-pic" src="${esc(fileUrl(v.portrait))}" alt=""${style}>`
        : `<span class="dwe-vtile-pic dwe-vtile-empty"${style} aria-hidden="true">${esc((character.name || '?').trim().charAt(0).toUpperCase() || '?')}</span>`;
    const inside = `${pic}<span class="dwe-vtile-text"><span class="dwe-vtile-name">${esc(name)}</span>${where ? `<span class="dwe-vtile-where">${esc(where)}</span>` : ''}</span>`;
    if (here) return `<span class="dwe-vtile dwe-vtile-here" aria-current="true">${inside}</span>`;
    const route = { level: 'character', characterId: character.id, ...(tab ? { tab } : {}), ...(campaignId ? { version: campaignId } : {}) };
    return `<button type="button" class="dwe-vtile" data-action="go" data-route="${routeAttr(route)}" title="${esc(campaignId ? `${character.name || 'This character'} in ${name}` : `${character.name || 'This character'} wherever a campaign has no version of its own`)}">${inside}</button>`;
}

/** The campaigns a new version can be for, as a choice grouped by world. */
function campaignChoice(free) {
    const worlds = [];
    for (const p of free) {
        let group = worlds.find(g => g.world === p.world);
        if (!group) { group = { world: p.world, name: p.worldName, items: [] }; worlds.push(group); }
        group.items.push(p);
    }
    return worlds.map(g => `<optgroup label="${esc(g.name)}">${g.items.map(p => `<option value="${esc(p.campaign)}">${esc(p.campaignName)}</option>`).join('')}</optgroup>`).join('');
}

function addForm(character, staged, free, view) {
    const from = [BASE, ...character.versions.map(v => v.campaign)]
        .map(id => `<option value="${esc(id)}"${id === staged ? ' selected' : ''}>${esc(versionName(id, view))}</option>`).join('');
    return `<form class="dwe-vstrip-form" data-action="version-add" data-id="${esc(character.id)}">
        <div class="dwe-field-row">
            <label class="dwe-field"><span>Campaign</span><select class="dwe-input" name="campaign" required autofocus>${campaignChoice(free)}</select></label>
            <label class="dwe-field"><span>Start as a copy of</span><select class="dwe-input" name="from">${from}</select></label>
        </div>
        <p class="dwe-item-meta">The new version starts with the same picture, mood pictures, description, personality, quotes, appearance and voice, and is its own from then on. Name, other names, pronouns, colours and stats stay the same in every version. It uses the same lorebooks as Base until it is given its own on its Lorebooks tab.</p>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Make the version</button><button type="button" class="dwe-btn" data-action="version-add-cancel">Cancel</button></div>
    </form>`;
}

/** The line under the tiles: what is being looked at, and the way to remove a campaign's version. */
function note(character, staged, view, ui) {
    const who = character.name || 'this character';
    if (!staged) {
        return character.versions.length
            ? `<p class="dwe-vstrip-note">Base: who ${esc(who)} is wherever a campaign has no version of its own.</p>`
            : '';
    }
    const name = versionName(staged, view);
    const place = placeOf(view && view.places, staged);
    const tools = ui.confirming === removalOf(staged)
        ? `<span class="dwe-confirm">Remove the ${esc(name)} version of ${esc(who)}? ${place ? `${esc(name)} goes back to Base` : 'Base is kept'}, and pictures only this version uses are deleted.</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="version-remove-yes" data-id="${esc(character.id)}" data-version="${esc(staged)}">Remove</button>
           <button type="button" class="dwe-btn" data-action="delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="version-remove-ask" data-version="${esc(staged)}">Remove this version</button>`;
    return `<p class="dwe-vstrip-note">${place ? `${esc(who)} in ${esc(name)}, a campaign of ${esc(place.worldName)}.` : `${esc(who)} in ${esc(name.charAt(0).toLowerCase() + name.slice(1))}.`} The picture, mood pictures, description, personality, quotes, appearance and voice are this version's own. Everything else is the same in every version.</p>
        <div class="dwe-actions dwe-vstrip-tools">${tools}</div>`;
}

/**
 * @param {object} character  the character as stored, with every version
 * @param {string} staged     the version being looked at: a campaign id, or '' for Base
 * @param {object|null} view  see the top of this file; null before the worlds were asked for
 * @param {object} ui         `versionForm` (the form that makes a version is open), `confirming`
 * @param {{ fileUrl(file: string): string, tab?: string }} parts
 */
export function renderVersionStrip(character, staged, view, ui, { fileUrl, tab = '' }) {
    const places = (view && view.places) || [];
    const free = places.filter(p => !versionOf(character, p.campaign));
    const tiles = [BASE, ...character.versions.map(v => v.campaign)]
        .map(id => tile({ character, campaignId: id, here: id === staged, view, fileUrl, tab })).join('');
    const full = character.versions.length >= MAX_VERSIONS;
    let add = '';
    if (!ui.versionForm && free.length && !full) add = '<button type="button" class="dwe-vtile dwe-vtile-add" data-action="version-add-open"><span class="dwe-vtile-plus" aria-hidden="true">+</span><span class="dwe-vtile-text"><span class="dwe-vtile-name">Version for a campaign</span></span></button>';
    let hint = '';
    if (view && view.ready && !character.versions.length && !places.length) hint = '<p class="dwe-vstrip-note">A campaign can have its own version of a character, with its own picture, description and voice. Make a campaign in a world first.</p>';
    const unread = view && view.unread ? `<p class="dwe-vstrip-note">${view.unread === 1 ? 'One world' : `${view.unread} worlds`} could not be read, so ${view.unread === 1 ? 'its' : 'their'} campaigns are not offered here.</p>` : '';
    return `<section class="dwe-vstrip" aria-label="Versions of ${esc(character.name || 'this character')}">
        <div class="dwe-vstrip-row">${tiles}${add}</div>
        ${ui.versionForm && free.length && !full ? addForm(character, staged, free, view) : ''}${hint}${note(character, staged, view, ui)}${unread}
    </section>`;
}
