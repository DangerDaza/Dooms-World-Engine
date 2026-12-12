/**
 * The Workshop's front screen: every character in the library as a tile,
 * their picture with their name under it, player characters first.
 * Pure: data in, markup out.
 *
 *     main.dwe-roster
 *         .dwe-roster-bar          .dwe-roster-narrow: the find box, the "where" choice (a world, one of its campaigns,
 *                                  or no campaign yet) and the "show" choice (everyone, with a picture, without)
 *                                  .dwe-roster-tools: "+ New …", Stat list, Copy from DES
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
 * made in the bar (where, and which characters are shown) does redraw: the
 * characters it leaves out get no tile at all, so the find box only ever
 * hides tiles among the ones that are there.
 *
 * Where a character belongs is theirs to say: they are in a campaign, and
 * through it a world, when they have a version for it (src/versions.js).
 * With a campaign chosen, each tile shows the character as that campaign
 * has them, and opens them on that version.
 */

import { esc } from './html.js';
import { sortedCharacters, KINDS } from './library.js';
import { fileUrl } from './characterScreens.js';
import { characterIn } from './versions.js';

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

function tile(c, words, campaign = '') {
    const name = c.name || 'Unnamed';
    const colour = c.color ? ` style="--dwe-char:${esc(c.color)}"` : '';
    const picture = c.portrait
        ? `<span class="dwe-tile-pic"><img class="dwe-tile-img" src="${esc(fileUrl(c.portrait))}" alt="" loading="lazy" decoding="async" draggable="false"></span>`
        : `<span class="dwe-tile-pic dwe-tile-blank" aria-hidden="true">${esc(name.trim().charAt(0).toUpperCase() || '?')}</span>`;
    const found = findTextOf(c);
    return `<li class="dwe-tile" data-find="${esc(found)}"${isFound(found, words) ? '' : ' hidden'}>
        <button type="button" class="dwe-item-open dwe-tile-open" data-action="go" data-route="${routeAttr({ level: 'character', characterId: c.id, ...(campaign ? { version: campaign } : {}) })}" title="${esc(name)}"${colour}>
            ${picture}<span class="dwe-tile-label"><span class="dwe-tile-name${c.name ? '' : ' dwe-tile-unnamed'}">${esc(name)}</span></span>
        </button></li>`;
}

/** Which characters the "show" choice keeps, by whether they have a picture. */
export const SHOWS = Object.freeze(['all', 'with', 'without']);
const SHOW_LABEL = { all: 'Everyone', with: 'With a picture', without: 'No picture yet' };

/** Whether a character is one of those the "show" choice keeps. */
export const isShown = (c, show) => (show === 'with' ? !!c.portrait : show === 'without' ? !c.portrait : true);

/** The "where" choice's value for characters with no version for any campaign. */
export const NOWHERE = 'none';
const PLACE = /^[wc]:[A-Za-z0-9_-]{1,60}$/;

/** Whether a value is one the "where" choice can hold: '' (everywhere), NOWHERE, `w:<world id>` or `c:<campaign id>`. */
export const isWhere = (value) => value === '' || value === NOWHERE || PLACE.test(String(value));

/** The world or the campaign a "where" value names: { world, campaign }, each '' when it is not that. */
const placeIn = (where) => ({ world: where.startsWith('w:') ? where.slice(2) : '', campaign: where.startsWith('c:') ? where.slice(2) : '' });

/**
 * Whether a character belongs where the "where" choice says. They are in a
 * campaign when they have a version for it, in a world when they have one
 * for any of its campaigns, and nowhere yet when they have none at all.
 * `places` is every campaign there is (src/versions.js placesIn).
 */
export function isPlaced(c, where, places = []) {
    const versions = c.versions || [];
    if (!where) return true;
    if (where === NOWHERE) return versions.length === 0;
    const { world, campaign } = placeIn(where);
    if (campaign) return versions.some(v => v.campaign === campaign);
    return versions.some(v => v.world === world || places.some(p => p.campaign === v.campaign && p.world === world));
}

/** What a "where" value is called: the world's or the campaign's name, or '' when it names neither. */
function placeName(where, places) {
    const { world, campaign } = placeIn(where);
    const place = places.find(p => (campaign ? p.campaign === campaign : p.world === world));
    return place ? (campaign ? place.campaignName : place.worldName) : '';
}

/**
 * The "where" choice: everywhere, each world with its campaigns under it,
 * and "no campaign yet", each with how many characters are there. Nothing
 * at all until there is a campaign to choose. It is a part of the bar that
 * can be put in by itself (src/characterListPage.js fillRosterPart), since
 * the campaigns are read from the worlds' files after the screen is up.
 *
 * @param {Array} places     every campaign there is: [{ world, worldName, campaign, campaignName }]
 * @param {object} library   the character library
 * @param {string} where     the value chosen
 */
export function whereChoice(places, library, where = '') {
    const all = places || [];
    if (!all.length) return '';
    const people = (library && library.characters) || [];
    const count = (value) => people.filter(c => isPlaced(c, value, all)).length;
    const option = (value, label) => `<option value="${esc(value)}"${where === value ? ' selected' : ''}>${esc(label)} (${count(value)})</option>`;
    const worlds = [];
    for (const p of all) {
        let w = worlds.find(x => x.id === p.world);
        if (!w) { w = { id: p.world, name: p.worldName, campaigns: [] }; worlds.push(w); }
        w.campaigns.push(p);
    }
    return `<select class="dwe-input dwe-roster-pick dwe-roster-where" data-roster-input="where" aria-label="Which world or campaign the characters are in">
        <option value=""${where ? '' : ' selected'}>Everywhere</option>
        ${worlds.map(w => `<optgroup label="${esc(w.name)}">${option(`w:${w.id}`, `All of ${w.name}`)}${w.campaigns.map(p => option(`c:${p.campaign}`, p.campaignName)).join('')}</optgroup>`).join('')}
        ${option(NOWHERE, 'No campaign yet')}
    </select>`;
}

/**
 * The bar over the tiles. First what narrows them: the find box, the
 * "where" choice and the "show" choice. Then what is done from here: a new character, the stat
 * list, the import. While a new character is being named, the form for
 * that stands in the bar's place.
 */
function bar(ui, view, places, library) {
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
            <span class="dwe-roster-part" data-roster-part="where">${whereChoice(places, library, view.where)}</span>
            <select class="dwe-input dwe-roster-pick" data-roster-input="show" aria-label="Which characters are shown">${SHOWS.map(v => `<option value="${v}"${view.show === v ? ' selected' : ''}>${SHOW_LABEL[v]}</option>`).join('')}</select>
        </div>
        <div class="dwe-roster-tools">
            ${KINDS.map(k => `<button type="button" class="dwe-btn dwe-roster-new" data-action="add-open" data-kind="${k}">+ New ${GROUPS[k].one}</button>`).join('')}
            <span class="dwe-roster-more">
                <button type="button" class="dwe-btn dwe-roster-quiet" data-action="go" data-route="${routeAttr({ level: 'stats' })}">Stat list</button>
                <button type="button" class="dwe-btn dwe-roster-quiet" data-action="go" data-route="${routeAttr({ level: 'des-copy' })}" title="Copy your characters, campaigns, chats and more from Doom's Enhancement Suite">Copy from DES</button>
            </span>
        </div>
    </div>`;
}

/**
 * What the list is narrowed to, from what src/workshop.js keeps:
 * { find, where, show }. Anything missing or odd is "everyone", and so is
 * a world or campaign that is not among `places` (it was deleted, or the
 * campaigns have not been read yet).
 */
export function rosterView(roster, places = []) {
    const r = roster || {};
    const where = typeof r.where === 'string' && isWhere(r.where) && (r.where === '' || r.where === NOWHERE || placeName(r.where, places)) ? r.where : '';
    return { find: typeof r.find === 'string' ? r.find : '', where, show: SHOWS.includes(r.show) ? r.show : 'all' };
}

/**
 * @param {object} library   the character library
 * @param {object} ui        the screen's state (`adding`: the kind being named, `error`)
 * @param {object} parts     { tabs, header, errorLine, versions } from src/screens.js; `versions.places` is every campaign there is
 * @param {{ find?: string, where?: string, show?: string }} [roster]   what the list is narrowed to (kept by src/workshop.js)
 */
export function renderCharacterList(library, ui, { tabs, header, errorLine, versions = null }, roster = null) {
    const places = (versions && versions.places) || [];
    const view = rosterView(roster, places);
    const words = findWords(view.find);
    const finding = words.length > 0;
    const choosing = view.show !== 'all' || view.where !== '';
    const { campaign } = placeIn(view.where);
    const there = sortedCharacters(library).filter(c => isPlaced(c, view.where, places));
    const everyone = campaign ? there.map(c => characterIn(c, campaign)) : there;    // with a campaign chosen, each as that campaign has them
    const nobodyThere = view.where && view.where !== NOWHERE && !there.length ? placeName(view.where, places) : '';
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
            ${people.length ? `<ul class="dwe-roster-grid">${people.map(c => tile(c, words, campaign)).join('')}</ul>` : none}
        </section>`;
    }).join('');
    return `${header('Characters', 'The Workshop: one library beside the worlds. Every world, campaign and chapter draws on it.', tabs('characters'))}
        <main class="dwe-body dwe-roster">${errorLine(ui)}${bar(ui, view, places, library)}${groups}
        <div class="dwe-roster-none" data-choosing="${choosing}"${(finding || choosing) && !shownInAll ? '' : ' hidden'}>
            <p class="dwe-empty">${nobodyThere ? `Nobody is in ${esc(nobodyThere)} yet. A character joins a campaign when they have a version for it: open them and press "Version for a campaign".` : 'No character matches what is typed and chosen above.'}</p>
            <button type="button" class="dwe-btn" data-action="roster-clear">Show everyone</button>
        </div></main>`;
}
