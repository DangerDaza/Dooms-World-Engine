/**
 * The Characters screens (the Workshop): one character's page with its
 * tabs, and the stat list. The front screen, with every character as a
 * tile, is src/characterListScreens.js; bringing characters over from
 * DES is the "Copy from DES" screen (src/desCopyScreens.js).
 * Pure: data in, markup out.
 */

import { esc } from './html.js';
import { findCharacter, expressionLabelsOf, KINDS } from './library.js';
import { voiceTab } from './voiceScreens.js';
import { scoreOf, modifier, formatModifier, MIN_SCORE, MAX_SCORE } from './stats.js';
import { renderCharacterBooks } from './lorebookScreens.js';
import { characterIn, stagedOn, ownBooks } from './versions.js';
import { renderVersionStrip, versionName } from './versionScreens.js';
import { renderPersonality } from './personalityScreens.js';
import { renderCharacterMemory } from './memoryScreens.js';
import { portraitMaker, lookRow, lorasField, moodNote } from './imageScreens.js';

export const fileUrl = (file) => (file ? `/user/files/${encodeURIComponent(file)}` : '');
export const portraitUrl = fileUrl;
const KIND_LABEL = { player: 'Player character', npc: 'NPC' };
export const CHARACTER_TABS = Object.freeze([['sheet', 'Identity'], ['personality', 'Personality'], ['expressions', 'Expressions'], ['voice', 'Voice'], ['stats', 'Stats'], ['lorebooks', 'Lorebooks'], ['memory', 'Memory']]);
const on = (yes) => (yes ? ' checked' : '');
const routeAttr = (route) => esc(JSON.stringify(route));

/** A character's picture on their own page, edged in their colour; their first letter when they have none. */
function portrait(c) {
    const style = c.color ? ` style="--dwe-char:${esc(c.color)}"` : '';
    if (c.portrait) return `<img class="dwe-portrait" src="${esc(fileUrl(c.portrait))}" alt=""${style}>`;
    const initial = (c.name || '?').trim().charAt(0).toUpperCase() || '?';
    return `<span class="dwe-portrait dwe-avatar-empty"${style} aria-hidden="true">${esc(initial)}</span>`;
}

// ─── One character ─────────────────────────────────────────────────────────

function colourField(label, name, value, fallback, autoName, autoLabel) {
    return `<div class="dwe-field-row dwe-colour-row">
        <label class="dwe-field dwe-field-color"><span>${label}</span><input class="dwe-input" type="color" name="${name}" value="${esc(value || fallback)}"></label>
        <label class="dwe-check"><input type="checkbox" name="${autoName}"${on(!value)}> ${autoLabel}</label>
    </div>`;
}

function importedBlock(c) {
    const im = c.imported;
    if (!im) return '';
    const rows = [];
    if (im.relationship) rows.push(`<li><strong>Relationship:</strong> ${esc(im.relationship)}</li>`);
    for (const w of im.with) rows.push(`<li><strong>With ${esc(w.player)}:</strong> ${esc([w.relationship, w.description].filter(Boolean).join('. '))}</li>`);
    if (im.lorebook) rows.push(`<li><strong>Lorebook:</strong> ${esc(im.lorebook)}</li>`);
    const pending = im.pending ? '<p class="dwe-item-meta">This character\'s pictures have not been copied from DES yet. Run the import again to finish.</p>' : '';
    if (!rows.length && !pending) return '';
    return `<section class="dwe-imported"><h2 class="dwe-h2">Brought over from DES</h2>${pending}
        ${rows.length ? `<ul class="dwe-plain">${rows.join('')}</ul><p class="dwe-item-meta">Kept as they were. The new relationships will pick these up; the lorebook is attached on this character's Lorebooks tab.</p>` : ''}</section>`;
}

/**
 * A character's picture and the buttons that change it: add or change it from a file, remove it, or have one made
 * ("Generate picture": src/imageScreens.js `portraitMaker`, when `images` is there). `v` is the version on the
 * screen. It is one named part of the page, so src/imageActions.js can put it in again by itself while a picture is
 * made, without the sheet around it being drawn again. `base` is Base's picture file: on a campaign's version whose
 * picture is not Base's, "Use picture from Base" gives the version that one (Dazia, 22 Dec 2026).
 */
export function portraitBlock(c, ui, images = null, v = '', base = '') {
    const maker = portraitMaker(c, v, images);
    const fromBase = v && base && base !== c.portrait
        ? `<button type="button" class="dwe-btn" data-action="char-portrait-base" data-id="${esc(c.id)}">Use picture from Base</button>` : '';
    return `<div class="dwe-portrait-block" data-image-part="portrait">
                ${portrait(c)}
                <div class="dwe-portrait-tools">
                    <label class="dwe-btn dwe-file">${c.portrait ? 'Change picture' : 'Add picture'}<input type="file" accept="image/*" data-action="char-portrait" data-id="${esc(c.id)}" hidden></label>
                    ${maker.button}
                    ${fromBase}
                    ${c.portrait ? `<button type="button" class="dwe-btn" data-action="char-portrait-remove" data-id="${esc(c.id)}">Remove picture</button>` : ''}
                    ${ui.busyPortrait ? '<span class="dwe-item-meta">Saving picture…</span>' : ''}
                </div>
                ${maker.below}
            </div>`;
}

function sheetTab(c, ui, images = null, v = '', base = '') {
    const kindOptions = KINDS.map(k => `<option value="${k}"${c.kind === k ? ' selected' : ''}>${KIND_LABEL[k]}</option>`).join('');
    const tools = ui.confirming === c.id
        ? `<span class="dwe-confirm">Delete "${esc(c.name || 'this character')}" and their pictures from the library?</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="char-delete-yes" data-id="${esc(c.id)}">Delete</button>
           <button type="button" class="dwe-btn" data-action="delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="delete-ask" data-id="${esc(c.id)}">Delete character</button>`;
    return `<form class="dwe-sheet" data-action="char-save" data-id="${esc(c.id)}">
            ${portraitBlock(c, ui, images, v, base)}
            <label class="dwe-field"><span>Name</span><input class="dwe-input" name="name" maxlength="80" value="${esc(c.name)}" required></label>
            <div class="dwe-field-row">
                <label class="dwe-field"><span>Kind</span><select class="dwe-input" name="kind">${kindOptions}</select></label>
                <label class="dwe-field"><span>Pronouns</span><input class="dwe-input" name="pronouns" maxlength="40" value="${esc(c.pronouns)}" placeholder="she/her"></label>
            </div>
            <label class="dwe-field"><span>Also known as</span><input class="dwe-input" name="aliases" maxlength="400" value="${esc(c.aliases.join(', '))}" placeholder="Other names, with commas between them"></label>
            <label class="dwe-field"><span>Description: who they are. The AI is told this.</span><textarea class="dwe-input dwe-textarea" name="description" maxlength="8000" rows="8" placeholder="Who they are, what they want, how they carry themselves.">${esc(c.description)}</textarea></label>
            <label class="dwe-field"><span>Appearance: how they look, for pictures of them</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="appearance" maxlength="2000" rows="4" placeholder="Build, face, hair, what they wear.">${esc(c.appearance)}</textarea></label>
            ${lookRow(c, images)}
            ${lorasField(c, images)}
            <fieldset class="dwe-fieldset"><legend>Colours</legend>
                ${colourField('Dialogue colour', 'color', c.color, '#c9a227', 'colorNone', 'No colour of their own')}
                <label class="dwe-check"><input type="checkbox" name="bubbleFill"${on(c.bubble.fill)}> Fill their lines in Doom Scroll with colour</label>
                ${colourField('Fill colour', 'bubbleFillColor', c.bubble.fillColor, c.color || '#c9a227', 'bubbleFillAuto', 'Use the dialogue colour')}
                ${colourField('Text colour on the fill', 'bubbleInkColor', c.bubble.inkColor, '#ffffff', 'bubbleInkAuto', 'Pick one that reads well')}
            </fieldset>
            <div class="dwe-actions">
                <button type="submit" class="dwe-btn dwe-btn-main">Save</button>
                ${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}
                <span class="dwe-spacer"></span>${tools}
            </div>
        </form>${importedBlock(c)}`;
}

function expressionsTab(c, ui, images = null) {
    const labels = expressionLabelsOf(c);
    const cells = [...labels.filter(l => c.expressions[l]), ...labels.filter(l => !c.expressions[l])].map(label => {
        const file = c.expressions[label];
        return `<li class="dwe-expr${file ? ' dwe-expr-has' : ''}">
            ${file ? `<img class="dwe-expr-pic" src="${esc(fileUrl(file))}" alt="${esc(c.name)}: ${esc(label)}" loading="lazy">` : '<span class="dwe-expr-pic dwe-expr-empty" aria-hidden="true"></span>'}
            <span class="dwe-expr-label">${esc(label.replace(/_/g, ' '))}</span>
            <span class="dwe-expr-tools">
                <label class="dwe-btn dwe-file">${file ? 'Change' : 'Add'}<input type="file" accept="image/*" data-action="expr-upload" data-id="${esc(c.id)}" data-label="${esc(label)}" hidden></label>
                ${file ? `<button type="button" class="dwe-btn" data-action="expr-remove" data-id="${esc(c.id)}" data-label="${esc(label)}">Remove</button>` : ''}
            </span></li>`;
    }).join('');
    const count = Object.keys(c.expressions).length;
    return `<section class="dwe-sheet">
        <p class="dwe-sub">A picture of ${esc(c.name || 'this character')} for each mood. ${count ? `${count} so far.` : 'None yet.'}</p>
        <div class="dwe-actions">
            <label class="dwe-btn dwe-btn-main dwe-file">Add several at once<input type="file" accept="image/*" multiple data-action="expr-bulk" data-id="${esc(c.id)}" hidden></label>
            <span class="dwe-item-meta">Name each file after its mood (joy.png, anger.webp) and each goes to its place.</span>
            ${ui.busyPortrait ? '<span class="dwe-item-meta" role="status">Saving pictures…</span>' : ''}
        </div>
        ${moodNote(images)}
        <ul class="dwe-expr-grid">${cells}</ul>
        <form class="dwe-add-form" data-action="expr-custom" data-id="${esc(c.id)}">
            <input class="dwe-input" name="label" maxlength="32" placeholder="Another mood, such as smug" required>
            <input class="dwe-input" type="file" name="picture" accept="image/*" required>
            <button type="submit" class="dwe-btn">Add mood</button>
        </form>
    </section>`;
}

function statsTab(c, library, ui) {
    const edit = `<button type="button" class="dwe-btn" data-action="go" data-route="${routeAttr({ level: 'stats', back: c.id })}">Edit the stat list</button>`;
    if (!library.attributes.length) {
        return `<section class="dwe-sheet"><p class="dwe-empty">No stats are set up yet. The stat list says which stats every character has, such as Strength or Cool.</p><div class="dwe-actions">${edit}</div></section>`;
    }
    const rows = library.attributes.map(a => {
        const score = scoreOf(c.stats, a.id);
        const skills = a.skills.map(s => `<label class="dwe-check"><input type="checkbox" name="skill" value="${esc(s.id)}"${on(c.stats.skills.includes(s.id))}> ${esc(s.name)}</label>`).join('');
        return `<li class="dwe-stat">
            <label class="dwe-stat-score"><span class="dwe-stat-name">${esc(a.name)} <span class="dwe-item-meta">${esc(a.abbr)}</span></span>
                <input class="dwe-input dwe-stat-input" type="number" inputmode="numeric" name="score:${esc(a.id)}" min="${MIN_SCORE}" max="${MAX_SCORE}" value="${score}">
                <span class="dwe-stat-mod" title="What this score adds to a roll">${formatModifier(modifier(score))}</span></label>
            <div class="dwe-checks"><label class="dwe-check"><input type="checkbox" name="save" value="${esc(a.id)}"${on(c.stats.saves.includes(a.id))}> Good at resisting with it</label>${skills}</div>
        </li>`;
    }).join('');
    return `<form class="dwe-sheet" data-action="stats-save" data-id="${esc(c.id)}">
        <p class="dwe-sub">10 is average. Tick the skills ${esc(c.name || 'they')} is practised in.</p>
        <ul class="dwe-stats">${rows}</ul>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}<span class="dwe-spacer"></span>${edit}</div>
    </form>`;
}

/**
 * One character's page. `route.version` (a campaign's id) says which of
 * their versions is being looked at; without it, or when they have no
 * version for that campaign, it is Base. Every tab is handed the
 * character as that version has them, so a tab draws from the `c` it is
 * given and needs to know nothing about versions.
 */
export function renderCharacterPage(library, route, ui, { crumbs, header, errorLine, lore = null, versions = null, sending = null, voices = null, images = null, memory = null, now = Date.now() }) {
    const whole = findCharacter(library, route.characterId);
    if (!whole) return `${header('Character', '', crumbs([{ label: 'Characters', to: { level: 'characters' } }, { label: 'Character' }]))}<main class="dwe-body"><p class="dwe-error">That character is no longer in the library.</p></main>`;
    const staged = stagedOn(route, whole);
    const c = characterIn(whole, staged);
    const tab = CHARACTER_TABS.some(([id]) => id === route.tab) ? route.tab : 'sheet';
    const nav = `<nav class="dwe-tabs dwe-subtabs" aria-label="Parts of this character">${CHARACTER_TABS.map(([id, label]) => (id === tab
        ? `<span class="dwe-tab dwe-tab-here" aria-current="page">${label}</span>`
        : `<button type="button" class="dwe-tab" data-action="go" data-route="${routeAttr({ level: 'character', characterId: c.id, tab: id, ...(staged ? { version: staged } : {}) })}">${label}</button>`)).join('')}</nav>`;
    const strip = renderVersionStrip(whole, staged, versions, ui, { fileUrl, tab: tab === 'sheet' ? '' : tab });
    const body = tab === 'expressions' ? expressionsTab(c, ui, images) : tab === 'voice' ? voiceTab(c, library, ui, voices) : tab === 'stats' ? statsTab(c, library, ui)
        : tab === 'lorebooks' ? renderCharacterBooks(c, lore, ui, staged ? { campaign: staged, name: versionName(staged, versions), own: ownBooks(whole, staged), base: whole.lorebooks || [] } : null) : tab === 'personality' ? renderPersonality(c, ui, { sending })
            : tab === 'memory' ? renderCharacterMemory(c, library, memory, now) : sheetTab(c, ui, images, staged, whole.portrait || '');
    return `${header(c.name || 'Unnamed', staged ? `${KIND_LABEL[c.kind]} · ${versionName(staged, versions)} version` : KIND_LABEL[c.kind], crumbs([{ label: 'Characters', to: { level: 'characters' } }, { label: c.name || 'Unnamed' }]))}
    <main class="dwe-body">${strip}${nav}${errorLine(ui)}${body}</main>`;
}

// ─── The stat list ─────────────────────────────────────────────────────────

export function renderStatList(library, route, ui, { crumbs, header, errorLine }) {
    const back = findCharacter(library, route.back);
    const trail = [{ label: 'Characters', to: { level: 'characters' } }];
    if (back) trail.push({ label: back.name || 'Unnamed', to: { level: 'character', characterId: back.id, tab: 'stats' } });
    trail.push({ label: 'Stat list' });
    const row = (a, i) => `<li class="dwe-statdef">
        <input type="hidden" name="id" value="${esc(a.id || '')}">
        <label class="dwe-field"><span>${a.id ? 'Stat' : `New stat ${i + 1}`}</span><input class="dwe-input" name="name" maxlength="32" value="${esc(a.name || '')}" placeholder="Such as Strength"></label>
        <label class="dwe-field dwe-field-short"><span>Short</span><input class="dwe-input" name="abbr" maxlength="5" value="${esc(a.abbr || '')}" placeholder="STR"></label>
        <label class="dwe-field dwe-field-wide"><span>Skills, with commas between them</span><input class="dwe-input" name="skills" maxlength="600" value="${esc((a.skills || []).map(s => s.name).join(', '))}" placeholder="Athletics, Climbing"></label>
        ${a.id ? `<label class="dwe-check"><input type="checkbox" name="remove" value="${esc(a.id)}"> Remove (every character loses this score)</label>` : ''}
    </li>`;
    const blanks = [{}, {}, {}].map(row).join('');
    return `${header('Stat list', 'The stats every character has, and the skills under each. Renaming one keeps everyone\'s scores.', crumbs(trail))}
        <main class="dwe-body">${errorLine(ui)}
        <form class="dwe-sheet" data-action="statdefs-save">
            <ul class="dwe-statdefs">${library.attributes.map(row).join('')}${blanks}</ul>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}
            ${library.attributes.length ? '' : '<span class="dwe-spacer"></span><button type="button" class="dwe-btn" data-action="statdefs-classic">Start with the classic six</button>'}</div>
        </form></main>`;
}
