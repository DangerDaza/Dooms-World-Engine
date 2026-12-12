/**
 * The Characters screens (the Workshop): the library list, one
 * character's page with its tabs, the stat list, and the import from DES.
 * Pure: data in, markup out.
 */

import { esc } from './html.js';
import { sortedCharacters, findCharacter, expressionLabelsOf, KINDS } from './library.js';
import { STOCK_VOICES, customVoicesOf, voiceKey, voiceName } from './voices.js';
import { scoreOf, modifier, formatModifier, MIN_SCORE, MAX_SCORE } from './stats.js';
import { renderCharacterBooks } from './lorebookScreens.js';
import { characterIn, stagedOn } from './versions.js';
import { renderVersionStrip, versionName } from './versionScreens.js';

export const fileUrl = (file) => (file ? `/user/files/${encodeURIComponent(file)}` : '');
export const portraitUrl = fileUrl;
const KIND_LABEL = { player: 'Player character', npc: 'NPC' };
export const CHARACTER_TABS = Object.freeze([['sheet', 'Identity'], ['expressions', 'Expressions'], ['voice', 'Voice'], ['stats', 'Stats'], ['lorebooks', 'Lorebooks']]);
const on = (yes) => (yes ? ' checked' : '');
const routeAttr = (route) => esc(JSON.stringify(route));

function avatar(c, size = 'dwe-avatar') {
    const style = c.color ? ` style="--dwe-char:${esc(c.color)}"` : '';
    if (c.portrait) return `<img class="${size}" src="${esc(fileUrl(c.portrait))}" alt=""${style}>`;
    const initial = (c.name || '?').trim().charAt(0).toUpperCase() || '?';
    return `<span class="${size} dwe-avatar-empty"${style} aria-hidden="true">${esc(initial)}</span>`;
}

// ─── The list ──────────────────────────────────────────────────────────────

export function renderCharacterList(library, ui, { tabs, header, errorLine }) {
    const groups = KINDS.map(kind => {
        const rows = sortedCharacters(library).filter(c => c.kind === kind).map(c => `<li class="dwe-item">
            <button type="button" class="dwe-item-open dwe-item-row" data-action="go" data-route="${routeAttr({ level: 'character', characterId: c.id })}">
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
    return `${header('Characters', 'The Workshop: one library beside the worlds. Every world, campaign and chapter draws on it.', tabs('characters'))}
        <main class="dwe-body">${errorLine(ui)}${groups}
        <h2 class="dwe-h2">More</h2>
        <div class="dwe-actions">
            <button type="button" class="dwe-btn" data-action="go" data-route="${routeAttr({ level: 'stats' })}">Stat list</button>
            <button type="button" class="dwe-btn" data-action="go" data-route="${routeAttr({ level: 'import' })}">Import from DES</button>
        </div></main>`;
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
        ${rows.length ? `<ul class="dwe-plain">${rows.join('')}</ul><p class="dwe-item-meta">Kept as they were. The new relationships will pick these up; the lorebook is linked on the Lorebooks tab once it has been brought over from SillyTavern.</p>` : ''}</section>`;
}

function sheetTab(c, ui) {
    const kindOptions = KINDS.map(k => `<option value="${k}"${c.kind === k ? ' selected' : ''}>${KIND_LABEL[k]}</option>`).join('');
    const tools = ui.confirming === c.id
        ? `<span class="dwe-confirm">Delete "${esc(c.name || 'this character')}" and their pictures from the library?</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="char-delete-yes" data-id="${esc(c.id)}">Delete</button>
           <button type="button" class="dwe-btn" data-action="delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="delete-ask" data-id="${esc(c.id)}">Delete character</button>`;
    return `<form class="dwe-sheet" data-action="char-save" data-id="${esc(c.id)}">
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
            </div>
            <label class="dwe-field"><span>Also known as</span><input class="dwe-input" name="aliases" maxlength="400" value="${esc(c.aliases.join(', '))}" placeholder="Other names, with commas between them"></label>
            <label class="dwe-field"><span>Description: who they are. The AI is told this.</span><textarea class="dwe-input dwe-textarea" name="description" maxlength="8000" rows="8" placeholder="Who they are, what they want, how they carry themselves.">${esc(c.description)}</textarea></label>
            <label class="dwe-field"><span>How they speak: a few example lines</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="dialogue" maxlength="3000" rows="4" placeholder="&quot;You're late. Again.&quot;">${esc(c.dialogue)}</textarea></label>
            <label class="dwe-field"><span>Appearance: how they look, for pictures of them</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="appearance" maxlength="2000" rows="4" placeholder="Build, face, hair, what they wear.">${esc(c.appearance)}</textarea></label>
            <fieldset class="dwe-fieldset"><legend>Colours</legend>
                ${colourField('Dialogue colour', 'color', c.color, '#c9a227', 'colorNone', 'No colour of their own')}
                <label class="dwe-check"><input type="checkbox" name="bubbleFill"${on(c.bubble.fill)}> Fill their lines in Cast Chat with colour</label>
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

function expressionsTab(c, ui) {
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
        <ul class="dwe-expr-grid">${cells}</ul>
        <form class="dwe-add-form" data-action="expr-custom" data-id="${esc(c.id)}">
            <input class="dwe-input" name="label" maxlength="32" placeholder="Another mood, such as smug" required>
            <input class="dwe-input" type="file" name="picture" accept="image/*" required>
            <button type="submit" class="dwe-btn">Add mood</button>
        </form>
    </section>`;
}

function voiceTab(c, library, ui) {
    const current = voiceKey(c.voice);
    const option = (key, label) => `<option value="${esc(key)}"${key === current ? ' selected' : ''}>${esc(label)}</option>`;
    const customs = customVoicesOf(library);
    return `<form class="dwe-sheet" data-action="voice-save" data-id="${esc(c.id)}">
        <label class="dwe-field"><span>Voice</span><select class="dwe-input" name="voice">
            ${option('', 'No voice')}
            ${customs.length ? `<optgroup label="Your own voices">${customs.map(v => option(voiceKey(v), voiceName(v))).join('')}</optgroup>` : ''}
            <optgroup label="Standard voices">${STOCK_VOICES.map(v => option(`stock:${v.id}`, `${v.id} (${v.trait})`)).join('')}</optgroup>
        </select></label>
        <label class="dwe-field"><span>How they speak</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="note" maxlength="300" rows="3" placeholder="Pace, accent, mood. Such as: low and unhurried, with a slight rasp.">${esc(c.voice ? c.voice.note : '')}</textarea></label>
        <p class="dwe-item-meta">Reading lines aloud arrives with the chapter view. The voice chosen here is the one it will use.</p>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button>${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}</div>
    </form>`;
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
export function renderCharacterPage(library, route, ui, { crumbs, header, errorLine, lore = null, versions = null }) {
    const whole = findCharacter(library, route.characterId);
    if (!whole) return `${header('Character', '', crumbs([{ label: 'Characters', to: { level: 'characters' } }, { label: 'Character' }]))}<main class="dwe-body"><p class="dwe-error">That character is no longer in the library.</p></main>`;
    const staged = stagedOn(route, whole);
    const c = characterIn(whole, staged);
    const tab = CHARACTER_TABS.some(([id]) => id === route.tab) ? route.tab : 'sheet';
    const nav = `<nav class="dwe-tabs dwe-subtabs" aria-label="Parts of this character">${CHARACTER_TABS.map(([id, label]) => (id === tab
        ? `<span class="dwe-tab dwe-tab-here" aria-current="page">${label}</span>`
        : `<button type="button" class="dwe-tab" data-action="go" data-route="${routeAttr({ level: 'character', characterId: c.id, tab: id, ...(staged ? { version: staged } : {}) })}">${label}</button>`)).join('')}</nav>`;
    const strip = renderVersionStrip(whole, staged, versions, ui, { fileUrl, tab: tab === 'sheet' ? '' : tab });
    const body = tab === 'expressions' ? expressionsTab(c, ui) : tab === 'voice' ? voiceTab(c, library, ui) : tab === 'stats' ? statsTab(c, library, ui)
        : tab === 'lorebooks' ? renderCharacterBooks(c, lore, ui) : sheetTab(c, ui);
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

// ─── Import from DES ───────────────────────────────────────────────────────

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Where one DES campaign's versions go: a choice of every campaign there is, grouped by world, or leaving them behind. */
function linkRow(dc, places) {
    const worlds = [];
    for (const pl of places) {
        let group = worlds.find(g => g.world === pl.world);
        if (!group) { group = { world: pl.world, name: pl.worldName, items: [] }; worlds.push(group); }
        group.items.push(pl);
    }
    const options = worlds.map(g => `<optgroup label="${esc(g.name)}">${g.items.map(pl => `<option value="${esc(pl.campaign)}"${pl.campaign === dc.to ? ' selected' : ''}>${esc(pl.campaignName)}</option>`).join('')}</optgroup>`).join('');
    const waiting = dc.waiting ? `${count(dc.waiting, 'version')} to bring` : `all ${count(dc.versions, 'version')} already here`;
    return `<li class="dwe-import-link"><label class="dwe-field"><span>${esc(dc.name)}: ${waiting}</span>
        <select class="dwe-input" name="link:${esc(dc.id)}"${dc.waiting ? '' : ' disabled'}><option value="">Leave these behind for now</option>${options}</select></label></li>`;
}

/** The campaign versions DES has, and which campaign here each DES campaign's go to. */
function linksBlock(plan, places) {
    const campaigns = plan.campaigns || [];
    if (!campaigns.length) return '';
    const none = places.length ? '' : '<p class="dwe-item-meta">There are no campaigns in Dooms World Engine yet. Make the campaign in a world first, then run the import again to bring its versions.</p>';
    return `<section class="dwe-vimport"><h2 class="dwe-h2">Campaign versions</h2>
        <p class="dwe-item-meta">DES has its own version of some characters for these campaigns. Pick the campaign here that each one is, and its versions come over as those characters' versions for it.</p>${none}
        <ul class="dwe-import-links">${campaigns.map(dc => linkRow(dc, places)).join('')}</ul></section>`;
}

/**
 * imp: { status: 'looking'|'none'|'ready'|'running'|'done'|'failed', plan, places, progress, result }
 */
export function renderImport(imp, ui, { crumbs, header, errorLine }) {
    const state = imp || { status: 'looking' };
    let body = '';
    if (state.status === 'looking') body = '<p class="dwe-empty">Looking for DES characters…</p>';
    else if (state.status === 'none') body = '<p class="dwe-empty">No Doom\'s Enhancement Suite characters were found in this SillyTavern.</p>';
    else if (state.status === 'running') {
        const p = state.progress || { done: 0, total: 0, name: '' };
        body = `<p class="dwe-import-progress" role="status">Copying pictures: ${p.done} of ${p.total}${p.name ? ` (${esc(p.name)})` : ''}…</p>
            <progress class="dwe-progress" max="${Math.max(1, p.total)}" value="${p.done}"></progress>
            <p class="dwe-item-meta">Keep this screen open until it finishes. If it is cut short, run the import again and it carries on where it stopped.</p>`;
    } else if (state.status === 'done') {
        const r = state.result;
        body = `<p class="dwe-import-progress" role="status">Done. ${r.added ? `Brought over ${count(r.added, 'character')}` : 'No new characters'}${r.versions ? ` and ${count(r.versions, 'campaign version')}` : ''}, with ${count(r.pictures, 'portrait')} and ${count(r.expressions, 'mood picture')}.${r.colours ? ` Filled in ${count(r.colours, 'colour')}.` : ''}</p>
            ${r.missed.length ? `<p class="dwe-error">Some pictures could not be copied for: ${esc(r.missed.join(', '))}. Everything else about them came across.</p>` : ''}
            <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${routeAttr({ level: 'characters' })}">See the characters</button></div>`;
    } else {
        const plan = state.plan;
        const places = state.places || [];
        const settled = plan.already - plan.pending;
        const waiting = (plan.campaigns || []).reduce((n, dc) => n + dc.waiting, 0);    // versions not here yet, whether or not they have somewhere to go
        const label = plan.fresh ? `Bring over ${count(plan.fresh, 'character')}` : plan.pending ? 'Finish copying pictures' : plan.colours ? `Fill in ${count(plan.colours, 'colour')}` : 'Bring over the campaign versions';
        const anything = plan.fresh + plan.pending + plan.colours + (places.length ? waiting : 0);
        body = `<form data-action="import-run"><p>Found ${count(plan.total, 'character')} in DES.</p><ul class="dwe-plain">
            ${plan.fresh ? `<li>${count(plan.fresh, 'is', 'are')} new: ${count(plan.players, 'player character')} and ${count(plan.npcs, 'NPC')}.</li>` : ''}
            ${plan.pending ? `<li>${count(plan.pending, 'is', 'are')} here but still waiting for pictures.</li>` : ''}
            ${settled > 0 ? `<li>${count(settled, 'is', 'are')} already here and will be left as ${settled === 1 ? 'it is' : 'they are'}.</li>` : ''}
            ${plan.colours ? `<li>${count(plan.colours, 'of those has', 'of those have')} no dialogue colour yet and will get the one from the chat that is open.</li>` : ''}
            </ul>
            ${linksBlock(plan, places)}
            ${state.status === 'failed' ? '<p class="dwe-error" role="alert">The import stopped before it finished. Nothing was lost; run it again to carry on.</p>' : ''}
            <div class="dwe-actions dwe-import-go">${anything ? `<button type="submit" class="dwe-btn dwe-btn-main">${label}</button>` : '<span class="dwe-saved">Everything from DES is already here.</span>'}</div></form>`;
    }
    return `${header('Import from DES', 'Copies your Workshop characters from Doom\'s Enhancement Suite. Nothing in DES is changed.', crumbs([{ label: 'Characters', to: { level: 'characters' } }, { label: 'Import from DES' }]))}
        <main class="dwe-body">${errorLine(ui)}${body}
        <h2 class="dwe-h2">What comes across</h2>
        <ul class="dwe-plain">
            <li>Name, aliases, pronouns, description, example lines, appearance, dialogue and fill colours.</li>
            <li>The portrait and every mood picture, copied into Dooms World Engine's own files.</li>
            <li>The voice and its delivery note, and stats with their skills.</li>
            <li>Relationships and the lorebook link, kept as they were until their new homes are built.</li>
            <li>Base as the character, and each campaign's own version as their version for the campaign you pick for it above.</li>
        </ul>
        <p class="dwe-item-meta">Left behind: knives, LoRAs, linked personas and "played on these cards".</p>
        <p class="dwe-item-meta">DES keeps dialogue colours with each chat. Open a chat that has those characters before importing; running the import again from another chat fills in colours still missing and changes nothing else.</p></main>`;
}
