/**
 * The Workshop's front screen: every character in the library as a tile,
 * their picture with their name under it, player characters first.
 * Pure: data in, markup out.
 *
 *     main.dwe-roster
 *         .dwe-roster-bar          .dwe-roster-narrow: the find box and the "show" choice (everyone, with a picture, without)
 *                                  .dwe-roster-tools: "+ New …", Stat list, Import from DES
 *                                  (or, in the bar's place, the form that names a new character)
 *         section.dwe-roster-group[data-roster-group]     one for player characters, one for NPCs
 *             h2 … .dwe-roster-count                      how many, or "3 of 25" while the find box narrows them
 *             ul.dwe-roster-grid
 *                 li.dwe-tile[data-find]
 *                     button.dwe-item-open.dwe-tile-open  the whole tile opens the character
 *                         .dwe-tile-pic                   their picture, or their first letter when they have none
 *                         .dwe-tile-label > .dwe-tile-name
 *         .dwe-roster-none         shown when what is typed and chosen leaves nobody
 *
 * A library can hold hundreds of characters, so two things keep the screen
 * light. A picture is fetched only when its tile comes near the screen
 * (loading="lazy"). And typing in the find box redraws nothing:
 * src/characterListPage.js hides the tiles that don't match, with the same
 * functions this file draws them with, so the two always agree. A choice
 * made in the bar (which characters are shown) does redraw: the characters
 * it leaves out get no tile at all, so the find box only ever hides tiles
 * among the ones that are there.
 */

import { esc } from './html.js';
import { sortedCharacters, KINDS } from './library.js';
import { fileUrl } from './characterScreens.js';

const routeAttr = (route) => esc(JSON.stringify(route));

/** Text as it is compared: small letters, and no marks over them, so "zoe" finds "Zoë". */
const plain = (text) => String(text || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** What the find box holds, as the words to look for. */
export const findWords = (text) => plain(text).split(/\s+/).filter(Boolean);

/** What a character is found by: their name and the other names they go by. */
export const findTextOf = (c) => plain([c.name, ...(c.aliases || [])].join(' '));

/** Whether what a tile is found by holds every word typed. Nothing typed finds everyone. */
export const isFound = (findText, words) => words.every(w => findText.includes(w));

/** The number beside a group's heading: how many there are, or how many of them the find box leaves. */
export const countLabel = (shown, total, finding) => (finding ? `${shown} of ${total}` : String(total));

const GROUPS = Object.freeze({
    player: { title: 'Player characters', one: 'player character', empty: 'None yet. Player characters are the ones you play; a chapter needs at least one.' },
    npc: { title: 'NPCs', one: 'NPC', empty: 'None yet.' },
});

function tile(c, words) {
    const name = c.name || 'Unnamed';
    const colour = c.color ? ` style="--dwe-char:${esc(c.color)}"` : '';
    const picture = c.portrait
        ? `<span class="dwe-tile-pic"><img class="dwe-tile-img" src="${esc(fileUrl(c.portrait))}" alt="" loading="lazy" decoding="async" draggable="false"></span>`
        : `<span class="dwe-tile-pic dwe-tile-blank" aria-hidden="true">${esc(name.trim().charAt(0).toUpperCase() || '?')}</span>`;
    const found = findTextOf(c);
    return `<li class="dwe-tile" data-find="${esc(found)}"${isFound(found, words) ? '' : ' hidden'}>
        <button type="button" class="dwe-item-open dwe-tile-open" data-action="go" data-route="${routeAttr({ level: 'character', characterId: c.id })}" title="${esc(name)}"${colour}>
            ${picture}<span class="dwe-tile-label"><span class="dwe-tile-name${c.name ? '' : ' dwe-tile-unnamed'}">${esc(name)}</span></span>
        </button></li>`;
}

/** Which characters the "show" choice keeps, by whether they have a picture. */
export const SHOWS = Object.freeze(['all', 'with', 'without']);
const SHOW_LABEL = { all: 'Everyone', with: 'With a picture', without: 'No picture yet' };

/** Whether a character is one of those the "show" choice keeps. */
export const isShown = (c, show) => (show === 'with' ? !!c.portrait : show === 'without' ? !c.portrait : true);

/**
 * The bar over the tiles. First what narrows them: the find box and the
 * "show" choice. Then what is done from here: a new character, the stat
 * list, the import. While a new character is being named, the form for
 * that stands in the bar's place.
 */
function bar(ui, view) {
    const kind = KINDS.includes(ui.adding) ? ui.adding : '';
    if (kind) {
        return `<form class="dwe-add-form dwe-roster-bar" data-action="add-save"><input type="hidden" name="kind" value="${kind}">
            <input class="dwe-input" name="name" maxlength="80" placeholder="Name of the new ${GROUPS[kind].one}" aria-label="Name of the new ${GROUPS[kind].one}" autofocus required>
            <button type="submit" class="dwe-btn dwe-btn-main">Create</button>
            <button type="button" class="dwe-btn" data-action="add-cancel">Cancel</button></form>`;
    }
    return `<div class="dwe-roster-bar">
        <div class="dwe-roster-narrow">
            <input class="dwe-input dwe-roster-find" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" spellcheck="false" data-roster-input="find" maxlength="80" value="${esc(view.find)}" placeholder="Find a character" aria-label="Find a character by name">
            <select class="dwe-input dwe-roster-pick" data-roster-input="show" aria-label="Which characters are shown">${SHOWS.map(v => `<option value="${v}"${view.show === v ? ' selected' : ''}>${SHOW_LABEL[v]}</option>`).join('')}</select>
        </div>
        <div class="dwe-roster-tools">
            ${KINDS.map(k => `<button type="button" class="dwe-btn dwe-roster-new" data-action="add-open" data-kind="${k}">+ New ${GROUPS[k].one}</button>`).join('')}
            <span class="dwe-roster-more">
                <button type="button" class="dwe-btn dwe-roster-quiet" data-action="go" data-route="${routeAttr({ level: 'stats' })}">Stat list</button>
                <button type="button" class="dwe-btn dwe-roster-quiet" data-action="go" data-route="${routeAttr({ level: 'import' })}">Import from DES</button>
            </span>
        </div>
    </div>`;
}

/** What the list is narrowed to, from what src/workshop.js keeps: { find, show }. Anything missing or odd is "everyone". */
export function rosterView(roster) {
    const r = roster || {};
    return { find: typeof r.find === 'string' ? r.find : '', show: SHOWS.includes(r.show) ? r.show : 'all' };
}

/**
 * @param {object} library   the character library
 * @param {object} ui        the screen's state (`adding`: the kind being named, `error`)
 * @param {object} parts     { tabs, header, errorLine } from src/screens.js
 * @param {{ find?: string, show?: string }} [roster]   what the list is narrowed to (kept by src/workshop.js)
 */
export function renderCharacterList(library, ui, { tabs, header, errorLine }, roster = null) {
    const view = rosterView(roster);
    const words = findWords(view.find);
    const finding = words.length > 0;
    const choosing = view.show !== 'all';
    const everyone = sortedCharacters(library);
    let shownInAll = 0;
    const groups = KINDS.map(kind => {
        const g = GROUPS[kind];
        const all = everyone.filter(c => c.kind === kind);
        const people = choosing ? all.filter(c => isShown(c, view.show)) : all;    // only these get a tile; the find box then hides some of them
        const shown = finding ? people.filter(c => isFound(findTextOf(c), words)).length : people.length;
        shownInAll += shown;
        const none = all.length || choosing ? '' : `<p class="dwe-empty">${g.empty}</p>`;    // nobody of this kind in the library at all
        return `<section class="dwe-roster-group" data-roster-group="${kind}"${shown || (none && !finding) ? '' : ' hidden'}>
            <h2 class="dwe-h2">${g.title}${people.length ? ` <span class="dwe-roster-count">${countLabel(shown, people.length, finding)}</span>` : ''}</h2>
            ${people.length ? `<ul class="dwe-roster-grid">${people.map(c => tile(c, words)).join('')}</ul>` : none}
        </section>`;
    }).join('');
    return `${header('Characters', 'The Workshop: one library beside the worlds. Every world, campaign and chapter draws on it.', tabs('characters'))}
        <main class="dwe-body dwe-roster">${errorLine(ui)}${bar(ui, view)}${groups}
        <div class="dwe-roster-none" data-choosing="${choosing}"${(finding || choosing) && !shownInAll ? '' : ' hidden'}>
            <p class="dwe-empty">No character matches what is typed and chosen above.</p>
            <button type="button" class="dwe-btn" data-action="roster-clear">Show everyone</button>
        </div></main>`;
}
