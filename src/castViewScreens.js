/**
 * Cast View's markup: the scene (time, weather, place) and the people in
 * it as portrait cards, the sheet that opens over them (the scene and
 * what its tracker keeps, one character's details, or bringing someone
 * in), and the button for the chapter's header. Pure: data in, HTML out.
 * src/castView.js puts it on the page and keeps it in step with the chat;
 * cast-view.css draws it as a column beside the chat on a wide screen and
 * as a row of faces above the message box on a narrow one. On a narrow
 * screen a swipe from the left brings the same panel in as a page of its
 * own, the whole screen (src/sidePages.js slides it): there each card is
 * large and says what the tracker last said of its character.
 *
 *     <aside class="dwe-cv">
 *         <div class="dwe-cv-head">…title, how many are here, the + button, and ✕ for the whole-screen page…</div>
 *         <div class="dwe-cv-scroll">
 *             <button class="dwe-cv-scene">…the scene's facts…</button>
 *             <div class="dwe-cv-cards dwe-cv-here">…a card for each one here…</div>
 *             <button class="dwe-cv-plus">+</button>                    (the row's own +, narrow screens)
 *             <button class="dwe-cv-was-toggle">Earlier in this chapter</button>
 *             <div class="dwe-cv-cards dwe-cv-was">…smaller cards…</div>
 *         </div>
 *         <div class="dwe-cv-sheet">…</div>
 *     </aside>
 *
 * A card's colour arrives as --dwe-char, as a line's does in Doom Scroll.
 */

import { esc } from './html.js';
import { plural } from './words.js';
import { expressionLabel } from './library.js';
import { fileUrl } from './characterScreens.js';
import { colorOf, spareColor } from './cast.js';
import { scoreOf, modifier, formatModifier } from './stats.js';
import { HERE_FROM, normalizeHereFrom } from './castHere.js';
import { SCENE_FIELDS, PERSON_FIELDS, MAX_SCENE_FIELDS, MAX_PERSON_FIELDS, shownOf } from './sceneTracker.js';

/** How much of a description a sheet shows before "Open in the Workshop" is the way to the rest. */
export const ABOUT_SHOWN = 700;
/** How many characters the "Bring someone in" list shows at once. */
export const FIND_SHOWN = 30;

/** Two heads, drawn for this project on a 24 by 24 grid (see src/icons.js for why none comes from a set). */
const PEOPLE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8.5" r="3.4"/><path d="M2.8 19.5c.5-3.6 3-5.6 6.2-5.6s5.7 2 6.2 5.6"/><path d="M15.6 5.4a3.3 3.3 0 0 1 0 6.3"/><path d="M17.8 14.3c2 .7 3.2 2.5 3.5 5.2"/></svg>';

/** The button in the chapter's header that shows and hides Cast View. */
export function toggleHtml(open, count = 0) {
    return `<button type="button" class="dwe-ch-tool dwe-cv-toggle" data-action="cast-toggle" aria-expanded="${open ? 'true' : 'false'}" aria-label="Cast View: who is in the scene" title="${open ? 'Hide Cast View' : 'Show Cast View'}">${PEOPLE}<span class="dwe-ch-tool-count dwe-cv-badge"${count ? '' : ' hidden'}>${Number(count)}</span></button>`;
}

/** How an entry looks: its colour, its picture for the mood it is in, the letter that stands in for a missing picture. */
export function lookOfEntry(e) {
    const c = e.character;
    const label = expressionLabel(e.mood);
    const file = c ? ((label && c.expressions && c.expressions[label]) || c.portrait || '') : '';
    const name = e.name || 'Unnamed';
    return { name, color: c ? colorOf(c) : spareColor(name), picture: fileUrl(file), initial: name.charAt(0).toUpperCase() || '?' };
}

/** The word on a card: what its character is doing in the scene just now. '' for someone who is simply there. */
export function tagOf(e) {
    if (e.player) return 'You';
    if (e.arriving) return 'Arriving';
    if (e.speaking) return 'Speaking';
    return '';
}

const picHtml = (look, cls = '') => `<span class="dwe-cv-pic${cls}">${look.picture
    ? `<img src="${esc(look.picture)}" alt="" decoding="async" draggable="false">`
    : `<span class="dwe-cv-letter" aria-hidden="true">${esc(look.initial)}</span>`}</span>`;

/**
 * What the scene tracker last said of one character, as the lines a large
 * card carries on the whole-screen page: their mood, what they are doing,
 * what they wear, what they think, and anything else that is tracked.
 * '' when it has said nothing of them.
 * @param {object} e           the entry
 * @param {object[]} person    the fields asked for about each character (src/sceneTracker.js)
 */
export function toldHtml(e, person) {
    return shownOf(e.details, person || []).map(({ field, value }) => `<span class="dwe-cv-told-row${field.id === 'thinks' ? ' dwe-cv-thinks' : ''}"><span class="dwe-cv-told-label">${esc(field.label)}</span><span class="dwe-cv-told-value">${esc(value)}</span></span>`).join('');
}

/**
 * One card, with what the page needs to keep it up to date without
 * drawing it again: `sig` is everything that makes it this card (change
 * it and the card is made anew); the picture, the word on it, its state
 * and what the tracker said (`told`) can change in place.
 * @param {object} e
 * @param {object} [o]
 * @param {object[]|null} [o.told]  the fields about each character, to have the card say what the tracker said of this one.
 *                                  Only the whole-screen page shows it, so it is left out everywhere else
 * @returns {{ key: string, sig: string, html: string, picture: string, tag: string, name: string, speaking: boolean, arriving: boolean, told: string }}
 */
export function cardOf(e, { told = null } = {}) {
    const look = lookOfEntry(e);
    const tag = tagOf(e);
    const cls = `dwe-cv-card${e.player ? ' dwe-cv-you' : ''}${e.character ? '' : ' dwe-cv-stranger'}`;
    const sig = `${cls}|${look.name}|${look.color}|${look.picture ? 'p' : look.initial}`;
    const state = `${e.speaking ? ' dwe-cv-speaking' : ''}${e.arriving ? ' dwe-cv-arriving' : ''}`;
    const says = told ? toldHtml(e, told) : '';
    const html = `<button type="button" class="${cls}${state}" role="listitem" data-action="cast-card" data-key="${esc(e.key)}" style="${esc(`--dwe-char:${look.color}`)}" aria-label="${esc(`${look.name}${tag ? `, ${tag.toLowerCase()}` : ''}`)}" title="${esc(look.name)}">${picHtml(look)}<span class="dwe-cv-tag"${tag ? '' : ' hidden'}>${esc(tag)}</span><span class="dwe-cv-name">${esc(look.name)}</span><span class="dwe-cv-told">${says}</span></button>`;
    return { key: e.key, sig, html, picture: look.picture, tag, name: look.name, speaking: !!e.speaking, arriving: !!e.arriving, told: says };
}

/** "3 here", counting everyone in the scene; a finished chapter counts everyone it had. */
export const countText = (list, reading = false) => (reading ? plural(list.here.length, 'character') : `${list.here.length} here`);

/** The words on the button that unfolds those who were here earlier. */
export const wasText = (n) => `Earlier in this chapter · ${n}`;

// ─── The scene ─────────────────────────────────────────────────────────────

/** How many of the scene's facts the panel itself shows; the sheet has them all. */
export const FACTS_SHOWN = 6;

/**
 * What stands inside the scene's button: its facts, in the order they are
 * asked for, or a word saying there are none yet.
 * @param {Record<string, string>} scene   what the scene blocks have said (src/castHere.js)
 * @param {{ scene: object[] }} fields     what is asked for (src/sceneTracker.js)
 * @param {object} [o]
 * @param {string} [o.from]  'tracker' or 'chat'
 */
export function sceneHtml(scene, fields, { from = HERE_FROM[0], reading = false } = {}) {
    const shown = shownOf(scene, fields.scene);
    if (!shown.length) {
        const why = reading ? 'Nothing was tracked' : normalizeHereFrom(from) === 'chat' ? 'Tracker off' : fields.scene.length ? 'Filled in by the next reply' : 'Nothing is tracked';
        return `<span class="dwe-cv-scene-word">Scene</span><span class="dwe-cv-scene-none">${why}</span>`;
    }
    return shown.slice(0, FACTS_SHOWN).map(({ field, value }) => `<span class="dwe-cv-fact"><span class="dwe-cv-fact-label">${esc(field.label)}</span><span class="dwe-cv-fact-value">${esc(value)}</span></span>`).join('')
        + (shown.length > FACTS_SHOWN ? `<span class="dwe-cv-scene-more">and ${shown.length - FACTS_SHOWN} more</span>` : '');
}

/** What a screen reader hears for the scene's button. */
export function sceneLabel(scene, fields) {
    const shown = shownOf(scene, fields.scene);
    return shown.length ? `The scene: ${shown.map(({ field, value }) => `${field.label} ${value}`).join(', ')}` : 'The scene and its tracker';
}

/**
 * The panel as it first goes on the page: empty, filled by src/castView.js.
 * @param {object} [o]
 * @param {boolean} [o.reading]  a finished chapter, only read: nobody can be brought in or hidden
 */
export function panelHtml({ reading = false } = {}) {
    const add = (cls, label) => (reading ? '' : `<button type="button" class="${cls}" data-action="cast-manage" aria-expanded="false" aria-label="Bring someone in" title="Bring someone in, and who was here earlier">${label}</button>`);
    return `<aside class="dwe-cv${reading ? ' dwe-cv-reading' : ''}" aria-label="Cast View">
        <div class="dwe-cv-head">
            <h2 class="dwe-cv-title">${reading ? 'In this chapter' : 'Cast View'}</h2>
            <span class="dwe-cv-count"></span>
            ${add('dwe-cv-add', '<span aria-hidden="true">+</span> Bring in')}
            <button type="button" class="dwe-cv-full-x" data-action="cast-full-close" aria-label="Close Cast View" title="Back to the chat">✕</button>
        </div>
        <div class="dwe-cv-scroll">
            <button type="button" class="dwe-cv-scene" data-action="cast-scene" aria-expanded="false" title="The scene, and what its tracker keeps"></button>
            <div class="dwe-cv-cards dwe-cv-here" role="list" aria-label="${reading ? 'Who was in this chapter' : 'In the scene now'}"></div>
            ${add('dwe-cv-plus', '<span aria-hidden="true">+</span>')}
            <button type="button" class="dwe-cv-was-toggle" data-action="cast-earlier" aria-expanded="false" hidden></button>
            <div class="dwe-cv-cards dwe-cv-was" role="list" aria-label="Here earlier in this chapter" hidden></div>
        </div>
        <div class="dwe-cv-sheet" hidden></div>
    </aside>`;
}

// ─── The sheet ─────────────────────────────────────────────────────────────

const closeBtn = '<button type="button" class="dwe-cv-x" data-action="cast-sheet-close" aria-label="Close" title="Close">✕</button>';
const errorHtml = (error) => (error ? `<p class="dwe-error" role="alert">${esc(error)}</p>` : '');

/** The start of a long text, cut at the end of a sentence or a word. */
export function startOf(text, max = ABOUT_SHOWN) {
    const t = String(text ?? '').trim();
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    const at = stop > max * 0.5 ? stop + 1 : cut.lastIndexOf(' ');
    return `${cut.slice(0, at > 0 ? at : max).trim()} …`;
}

/** A character's scores on the stat list, when they have any of their own. */
function statsHtml(library, c) {
    const attributes = (library && library.attributes) || [];
    if (!c || !c.stats || !Object.keys(c.stats.scores || {}).length || !attributes.length) return '';
    return `<dl class="dwe-cv-stats">${attributes.map(a => {
        const score = scoreOf(c.stats, a.id);
        return `<div class="dwe-cv-stat" title="${esc(a.name)}"><dt>${esc(a.abbr || a.name)}</dt><dd>${score}<span class="dwe-cv-mod">${formatModifier(modifier(score))}</span></dd></div>`;
    }).join('')}</dl>`;
}

const paragraphs = (text) => esc(text).split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');

/**
 * One character's sheet: who they are, from the Workshop, and what can be done.
 * @param {object} e  the entry
 * @param {object} o
 * @param {'here'|'was'|'hidden'} o.where  which list the entry is on
 * @param {object|null} o.library
 * @param {boolean} [o.reading]
 * @param {string} [o.error]
 * @param {boolean} [o.busy]   something asked for is still being saved
 */
export function detailHtml(e, { where = 'here', library = null, fields = null, reading = false, error = '', busy = false } = {}) {
    const look = lookOfEntry(e);
    const c = e.character;
    const mood = expressionLabel(e.mood);
    const told = fields ? shownOf(e.details, fields.person) : [];
    const meta = [
        e.player ? 'You play them' : c ? (c.kind === 'player' ? 'Player character' : 'NPC') : 'Not in the Workshop',
        c && c.pronouns ? c.pronouns : '',
        where === 'here' && e.arriving ? 'Arriving' : where === 'was' ? 'Was here earlier' : where === 'hidden' ? 'Hidden' : '',
        mood && where === 'here' && !told.some(t => t.field.id === 'mood') ? `Mood: ${mood.replace(/_/g, ' ')}` : '',
    ].filter(Boolean);
    // what the scene tracker last said of them
    const now = told.length
        ? `<dl class="dwe-cv-now" aria-label="${where === 'here' && !reading ? 'Right now' : 'When last seen'}">${told.map(({ field, value }) => `<div class="dwe-cv-now-row${field.id === 'thinks' ? ' dwe-cv-thinks' : ''}"><dt>${esc(field.label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>` : '';
    const about = c
        ? `${now}${c.description ? `<div class="dwe-cv-about">${paragraphs(startOf(c.description))}</div>` : '<p class="dwe-cv-none">Nothing is written about them yet.</p>'}
           ${c.appearance ? `<div class="dwe-cv-about dwe-cv-looks"><h4>Looks</h4>${paragraphs(startOf(c.appearance, 300))}</div>` : ''}
           ${statsHtml(library, c)}`
        : `${now}<p class="dwe-cv-none">The narrator brought ${esc(look.name)} into the story. Add them to the Workshop to give them a picture, a colour and a description of their own.</p>`;
    const off = busy ? ' disabled' : '';
    const buttons = [];
    if (c) buttons.push(`<button type="button" class="dwe-btn" data-action="go" data-route="${esc(JSON.stringify({ level: 'character', characterId: c.id }))}">Open in the Workshop</button>`);
    if (!reading) {
        if (!c) buttons.push(`<button type="button" class="dwe-btn dwe-btn-main" data-action="cast-adopt" data-key="${esc(e.key)}"${off}>Add to the Workshop</button>`);
        if (c && !e.player && where === 'was') buttons.push(`<button type="button" class="dwe-btn dwe-btn-main" data-action="cast-bring" data-id="${esc(c.id)}"${off}>Bring in</button>`);
        if (where === 'hidden') buttons.push(`<button type="button" class="dwe-btn dwe-btn-main" data-action="cast-show" data-key="${esc(e.key)}"${off}>Show again</button>`);
        else if (!e.player) buttons.push(`<button type="button" class="dwe-btn" data-action="cast-hide" data-key="${esc(e.key)}"${off} title="Takes them off Cast View in this chapter until you show them again. The story itself is not changed.">Hide</button>`);
    }
    return `<div class="dwe-cv-sheet-in dwe-cv-detail" role="dialog" aria-label="${esc(look.name)}" style="${esc(`--dwe-char:${look.color}`)}">
        <div class="dwe-cv-sheet-head">
            ${picHtml(look, ' dwe-cv-pic-big')}
            <div class="dwe-cv-who"><h3 class="dwe-cv-sheet-name">${esc(look.name)}</h3><p class="dwe-cv-meta">${meta.map(esc).join(' · ')}</p></div>
            ${closeBtn}
        </div>
        ${errorHtml(error)}
        <div class="dwe-cv-sheet-body">${about}</div>
        ${buttons.length ? `<div class="dwe-cv-sheet-foot">${buttons.join('')}</div>` : ''}
    </div>`;
}

const rowHtml = (e, action, attr, note = '') => {
    const look = lookOfEntry(e);
    return `<button type="button" class="dwe-cv-row" data-action="${action}" ${attr} style="${esc(`--dwe-char:${look.color}`)}">${picHtml(look, ' dwe-cv-pic-small')}<span class="dwe-cv-row-name">${esc(look.name)}</span>${note ? `<span class="dwe-cv-row-note">${esc(note)}</span>` : ''}</button>`;
};

/**
 * The Workshop characters that can be brought in: everyone who is not
 * here and not played in this chapter, those who were here earlier first,
 * then by name; only those matching what was typed.
 * @returns {{ shown: object[], total: number, was: Map<string, number> }}  `was`: who was here earlier, by id
 */
export function findable(library, list, query = '', max = FIND_SHOWN) {
    const here = new Set(list.here.map(e => e.key));
    const was = new Map(list.earlier.map((e, i) => [e.key, i]));
    const q = String(query ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    const all = ((library && library.characters) || [])
        .filter(c => !here.has(c.id) && c.name)
        .filter(c => !q || [c.name, ...(c.aliases || [])].some(n => n.toLowerCase().includes(q)))
        .sort((a, b) => (was.has(a.id) ? was.get(a.id) : Infinity) - (was.has(b.id) ? was.get(b.id) : Infinity) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    return { shown: all.slice(0, max), total: all.length, was };
}

/**
 * What changes in the "Bring someone in" sheet as its box is typed in:
 * the characters found, and under them who was here earlier and who is
 * hidden.
 */
export function manageBodyHtml(list, { library = null, query = '', busy = false } = {}) {
    const found = findable(library, list, query);
    const asEntry = (c) => ({ key: c.id, id: c.id, name: c.name, character: c, mood: '' });
    const results = found.shown.length
        ? found.shown.map(c => rowHtml(asEntry(c), 'cast-bring', `data-id="${esc(c.id)}"${busy ? ' disabled' : ''}`, found.was.has(c.id) ? 'Was here' : c.kind === 'player' ? 'Player character' : '')).join('')
        : `<p class="dwe-cv-none">${String(query).trim() ? 'Nobody in the Workshop has that name.' : ((library && library.characters) || []).length ? 'Everyone in the Workshop is already here.' : 'The Workshop has no characters yet. Make one under Characters.'}</p>`;
    const more = found.total > found.shown.length ? `<p class="dwe-cv-none">Showing ${found.shown.length} of ${found.total}. Type a name to find the rest.</p>` : '';
    const strangers = list.earlier.filter(e => !e.character);
    const others = strangers.length
        ? `<h4 class="dwe-cv-sub">Here earlier, not in the Workshop</h4><div class="dwe-cv-rows">${strangers.map(e => rowHtml(e, 'cast-card', `data-key="${esc(e.key)}"`)).join('')}</div>` : '';
    const gone = list.hidden.length
        ? `<h4 class="dwe-cv-sub">Hidden from Cast View</h4><div class="dwe-cv-rows">${list.hidden.map(e => rowHtml(e, 'cast-show', `data-key="${esc(e.key)}"${busy ? ' disabled' : ''}`, 'Show again')).join('')}</div>` : '';
    return `<div class="dwe-cv-rows dwe-cv-found">${results}</div>${more}${others}${gone}`;
}

/** The "Bring someone in" sheet. Its box is drawn once; what is under it is manageBodyHtml, swapped as the box is typed in. */
export function manageHtml(list, { library = null, query = '', error = '', busy = false } = {}) {
    return `<div class="dwe-cv-sheet-in dwe-cv-manage" role="dialog" aria-label="Bring someone in">
        <div class="dwe-cv-sheet-head"><div class="dwe-cv-who"><h3 class="dwe-cv-sheet-name">Bring someone in</h3><p class="dwe-cv-meta">They join the scene, and the narrator is told they have arrived.</p></div>${closeBtn}</div>
        <input type="search" class="dwe-input dwe-cv-find" name="cast-find" value="${esc(query)}" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-label="Find a character in the Workshop" placeholder="Find a character in the Workshop">
        <div class="dwe-cv-error">${errorHtml(error)}</div>
        <div class="dwe-cv-sheet-body dwe-cv-manage-body">${manageBodyHtml(list, { library, query, busy })}</div>
    </div>`;
}

// ─── The scene's sheet ─────────────────────────────────────────────────────

const FROM_CHOICES = {
    tracker: ['Scene tracker', 'Each reply ends with a short hidden block: the scene, and who is in it. Exact, and costs some words on every reply. The chat is read when a reply has no block.'],
    chat: ['Off: read the chat', 'Nothing is asked of the narrator. Whoever spoke or was named in the last few messages counts as here, and no time, weather or details are kept.'],
};

/** The scene's facts in full, for the top of its sheet. */
export function sceneFactsHtml(scene, fields, { from = HERE_FROM[0], reading = false } = {}) {
    const shown = shownOf(scene, fields.scene);
    // `dwe-cv-facts-few`: a wide screen's panel already shows them all, just above the sheet, so there they are not said twice
    if (shown.length) return `<dl class="dwe-cv-now dwe-cv-facts${shown.length <= FACTS_SHOWN ? ' dwe-cv-facts-few' : ''}">${shown.map(({ field, value }) => `<div class="dwe-cv-now-row"><dt>${esc(field.label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
    if (reading) return '<p class="dwe-cv-none">This chapter has no scene tracker blocks.</p>';
    if (normalizeHereFrom(from) === 'chat') return '<p class="dwe-cv-none">The scene tracker is off, so nothing is kept about the scene.</p>';
    return `<p class="dwe-cv-none">${fields.scene.length ? 'Nothing yet. The next reply fills this in.' : 'Nothing about the scene is tracked. Tick something below.'}</p>`;
}

/** The tick boxes for one kind of field: the usual ones, then the person's own, and a box to add one. */
function fieldsHtml(kind, chosen, { busy = false } = {}) {
    const usual = kind === 'person' ? PERSON_FIELDS : SCENE_FIELDS;
    const most = kind === 'person' ? MAX_PERSON_FIELDS : MAX_SCENE_FIELDS;
    const on = new Set(chosen.map(f => f.id));
    const own = chosen.filter(f => f.own);
    const tick = (id, label, checked, hint = '') => `<label class="dwe-check dwe-cv-field${checked ? ' dwe-cv-field-on' : ''}"${hint ? ` title="${esc(hint)}"` : ''}><input type="checkbox" data-action="cast-field" data-kind="${kind}" value="${esc(id)}"${checked ? ' checked' : ''}${busy ? ' disabled' : ''}><span>${esc(label)}</span></label>`;
    const full = chosen.length >= most;
    return `<div class="dwe-cv-fields">${usual.map(f => tick(f.id, f.label, on.has(f.id), f.ask)).join('')}${own.map(f => tick(f.id, f.label, true, f.ask || 'Your own. Untick it to stop tracking it.')).join('')}</div>
        <form class="dwe-cv-add-field" data-action="cast-field-add" data-kind="${kind}">
            <input type="text" class="dwe-input" name="field" maxlength="150" autocomplete="off" enterkeyhint="done" aria-label="${kind === 'person' ? 'Something else to track about each character' : 'Something else to track about the scene'}" placeholder="${full ? `No room for more (${most})` : kind === 'person' ? 'Add your own, such as Injuries' : 'Add your own, such as Moon phase'}"${full || busy ? ' disabled' : ''}>
            <button type="submit" class="dwe-btn"${full || busy ? ' disabled' : ''}>Add</button>
        </form>`;
}

/** What the tracker keeps: on or off, and the tick boxes. Drawn again only when a choice changes, so a box being typed in is left alone. */
export function sceneSetupHtml(fields, { from = HERE_FROM[0], busy = false } = {}) {
    const chosen = normalizeHereFrom(from);
    const how = `<fieldset class="dwe-fieldset dwe-cv-from"><legend>How Cast View knows the scene</legend><div class="dwe-checks dwe-openings">${HERE_FROM.map(v => `<label class="dwe-check dwe-opening"><input type="radio" name="cast-from" value="${v}" data-action="cast-from"${chosen === v ? ' checked' : ''}>
        <span><strong>${FROM_CHOICES[v][0]}</strong><span class="dwe-item-meta">${esc(FROM_CHOICES[v][1])}</span></span></label>`).join('')}</div></fieldset>`;
    if (chosen === 'chat') return how;
    return `${how}
        <fieldset class="dwe-fieldset dwe-cv-keeps"><legend>About the scene</legend>${fieldsHtml('scene', fields.scene, { busy })}</fieldset>
        <fieldset class="dwe-fieldset dwe-cv-keeps"><legend>About each character in it</legend>${fieldsHtml('person', fields.person, { busy })}</fieldset>
        <p class="dwe-item-meta dwe-cv-keeps-note">Used from the next reply on, in every chapter. To have the narrator told what to write, add your own as "Name: what to put there". To correct what a reply reported, edit that reply: the block is at its end.</p>`;
}

/**
 * The scene's sheet: its facts, and what the tracker keeps. The facts and
 * the choices are two parts (`dwe-cv-scene-facts`, `dwe-cv-scene-setup`),
 * each swapped on its own by src/castView.js.
 */
export function sceneSheetHtml(scene, fields, { from = HERE_FROM[0], reading = false, error = '', busy = false } = {}) {
    return `<div class="dwe-cv-sheet-in dwe-cv-scene-sheet" role="dialog" aria-label="The scene">
        <div class="dwe-cv-sheet-head"><div class="dwe-cv-who"><h3 class="dwe-cv-sheet-name">The scene</h3><p class="dwe-cv-meta">${reading ? 'As the last reply of the chapter left it.' : 'As the narrator last reported it.'}</p></div>${closeBtn}</div>
        <div class="dwe-cv-error">${errorHtml(error)}</div>
        <div class="dwe-cv-sheet-body">
            <div class="dwe-cv-scene-facts">${sceneFactsHtml(scene, fields, { from, reading })}</div>
            ${reading ? '' : `<div class="dwe-cv-scene-setup">${sceneSetupHtml(fields, { from, busy })}</div>`}
        </div>
    </div>`;
}

// ─── Settings ──────────────────────────────────────────────────────────────

/** "Time, Date and Weather". */
const listOf = (words) => (words.length <= 1 ? words[0] || '' : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

/**
 * The Scene tracker section of the Settings screen: whether the narrator
 * keeps the tracker, and what it is asked for. What is tracked is chosen
 * where it is seen, on the scene's sheet in a chapter's Cast View.
 * @param {{ on: boolean, fields: { scene: object[], person: object[] } }} view
 */
export function trackerSetting({ on, fields }) {
    const scene = fields.scene.map(f => f.label);
    const person = fields.person.map(f => f.label);
    const asked = [
        scene.length ? `the scene's ${listOf(scene)}` : '',
        person.length ? `each character's ${listOf(person)}` : 'who is in the scene',
    ].filter(Boolean).join(', and ');
    const status = on
        ? `On. The narrator ends each reply with a short hidden block: ${asked}. Only the newest block is sent back with the next reply.`
        : 'Switched off. Nothing is asked of the narrator. Cast View reads the chat for who is here, and no time, weather or details are kept.';
    return `<section class="dwe-setting">
        <h2 class="dwe-h2">Scene tracker</h2>
        <p class="dwe-setting-about">What Cast View shows beside a chapter's chat: the time, the weather, the place, and how everyone in the scene is. To choose what is tracked, or add something of your own, open a chapter and press the scene at the top of Cast View.</p>
        <p class="dwe-setting-status${on ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="tracker-toggle">${on ? 'Switch off' : 'Switch on'}</button></div>
    </section>`;
}
