/**
 * The two screens for a world's file: Export (what goes in, then the file
 * to save) and Import (pick a file, see what it holds and what bringing
 * it in would do, then do it). Pure: state in, markup out; the buttons
 * are src/worldFileActions.js's.
 *
 * route: { level: 'world-export', worldId } | { level: 'world-import' }
 * state: { exp, imp } (src/worldFileActions.js `view`)
 *   exp: { status: 'looking'|'ready'|'building'|'done'|'gone', name, progress, contents, unread, replying, file, error }
 *   imp: { status: 'pick'|'reading'|'review'|'running'|'done', fileName, progress, found, plan, mine, confirming, result, error }
 */

import { esc } from './html.js';
import { plural, when } from './words.js';
import { displayName } from './model.js';
import { COPY_MARK } from './worldFile.js';

export const EXPORT_LEVEL = 'world-export';
export const IMPORT_LEVEL = 'world-import';
export const WORLD_FILE_LEVELS = Object.freeze([EXPORT_LEVEL, IMPORT_LEVEL]);

const routeAttr = (route) => esc(JSON.stringify(route));
const WORLDS = routeAttr({ level: 'worlds' });
const backToWorlds = (label = 'Back to Worlds') => `<button type="button" class="dwe-btn" data-action="go" data-route="${WORLDS}">${label}</button>`;
const on = (yes) => (yes ? ' checked' : '');
const list = (items) => { const rows = items.filter(Boolean); return rows.length ? `<ul class="dwe-plain">${rows.map(i => `<li>${i}</li>`).join('')}</ul>` : ''; };

/** "812 KB", "3.4 MB". */
export function sizeText(bytes) {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    const mb = bytes / (1024 * 1024);
    return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** "Jack, Mara and Rook", or "Jack, Mara, Rook and 5 more". */
export function namesText(items, most = 6) {
    const names = items.map(i => i.name || 'Unnamed');
    if (names.length > most) return `${names.slice(0, most).join(', ')} and ${names.length - most} more`;
    return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function progressBlock(text, p, note) {
    const total = Math.max(1, p ? p.total : 1);
    return `<p class="dwe-import-progress" role="status">${esc(text)}</p>
        <progress class="dwe-progress" max="${total}" value="${p ? Math.min(p.done, total) : 0}"></progress>
        <p class="dwe-item-meta">${esc(note)}</p>`;
}

// ─── Export ────────────────────────────────────────────────────────────────

/** What the file holds, in lines, from its counts. */
function heldLines(c) {
    return [
        `The world, with ${esc(plural(c.campaigns, 'campaign'))}, ${esc(plural(c.stories, 'story', 'stories'))} and ${esc(plural(c.openings, 'intro'))}`,
        c.chapters ? `${esc(plural(c.chapters, 'chapter'))}, with ${esc(plural(c.chats, 'chat'))}${c.messages ? ` (${esc(plural(c.messages, 'message'))})` : ''}` : 'No chapters or chats',
        `${esc(plural(c.characters, 'character'))}${c.pictures ? ` with ${esc(plural(c.pictures, 'picture'))}` : ', without pictures'}`,
        esc(plural(c.lorebooks, 'lorebook')),
    ];
}

function exportForm(exp) {
    const { counts, who, options } = exp.contents;
    const inWorld = who.plays + who.tied + who.named;
    const tied = who.plays + who.tied;
    const why = [
        who.plays ? `${who.plays} ${who.plays === 1 ? 'plays' : 'play'} in it` : '',
        who.tied ? `${who.tied} ${who.tied === 1 ? 'belongs' : 'belong'} to one of its campaigns` : '',
        who.named ? `${who.named} ${who.named === 1 ? 'is' : 'are'} named in its chapters` : '',
    ].filter(Boolean).join(', ');
    const pick = (value, label) => `<label class="dwe-check"><input type="radio" name="who" value="${value}" data-action="world-export-option"${on(options.who === value)}> <span>${label}</span></label>`;
    const chapterCount = exp.chapters;
    return `<form class="dwe-sheet" data-action="world-export-run">
        <p>The file always holds the world itself: its ${esc(plural(counts.campaigns, 'campaign'))} and ${esc(plural(counts.stories, 'story', 'stories'))} with their descriptions,${counts.openings ? ` its campaigns' ${esc(plural(counts.openings, 'intro'))},` : ''} and a copy of every SillyTavern lorebook they or the characters below link to (${counts.lorebooks || 'none'} as things stand).</p>
        ${exp.contents.lost && exp.contents.lost.length ? `<p class="dwe-wfile-note">${esc(plural(exp.contents.lost.length, 'linked lorebook'))} ${exp.contents.lost.length === 1 ? 'is' : 'are'} not in SillyTavern any more and can't go in the file: ${esc(exp.contents.lost.join(', '))}.</p>` : ''}
        ${exp.unread.length ? `<p class="dwe-error" role="alert">The chat of ${esc(plural(exp.unread.length, 'chapter'))} could not be read and will not be in the file: ${esc(exp.unread.join(', '))}. It may have been deleted in SillyTavern.</p>` : ''}
        ${exp.replying ? '<p class="dwe-wfile-note">A reply is being written in this world right now. What it adds is not in the file. Wait for it to finish, then open Export again.</p>' : ''}
        <fieldset class="dwe-fieldset"><legend>Chapters</legend>
            <label class="dwe-check"><input type="checkbox" name="chapters" data-action="world-export-option"${on(options.chapters)}> <span>${chapterCount ? `The ${esc(plural(chapterCount, 'chapter'))} and ${chapterCount === 1 ? 'its chat' : 'their chats'} (${esc(plural(exp.messages, 'message'))})` : 'Chapters and their chats (there are none yet)'}</span></label>
            <p class="dwe-item-meta">Leave this off to hand the world to someone without what you played in it.</p>
        </fieldset>
        <fieldset class="dwe-fieldset"><legend>Characters</legend>
            <div class="dwe-wfile-choices">
                ${pick('world', inWorld ? `The ${inWorld} in this world: ${why}` : 'The ones in this world (none yet: nobody plays in it or is named in its chapters)')}
                ${pick('tied', `Only the ${tied} who ${who.tied ? 'play in it or belong to one of its campaigns' : tied === 1 ? 'plays in it' : 'play in it'}`)}
                ${pick('all', `Every character in the Workshop (${who.all})`)}
            </div>
            <label class="dwe-check"><input type="checkbox" name="pictures" data-action="world-export-option"${on(options.pictures)}> <span>Their pictures${options.pictures ? ` (${counts.pictures})` : ''}</span></label>
        </fieldset>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Make the file</button>${backToWorlds('Cancel')}</div>
    </form>`;
}

function exportDone(exp) {
    const f = exp.file;
    const missing = [
        f.missing.lorebooks.length ? `${plural(f.missing.lorebooks.length, 'lorebook')} could not be read from SillyTavern and ${f.missing.lorebooks.length === 1 ? 'is' : 'are'} not in the file: ${f.missing.lorebooks.join(', ')}.` : '',
        f.missing.pictures ? `${plural(f.missing.pictures, 'picture')} could not be read and ${f.missing.pictures === 1 ? 'is' : 'are'} not in the file.` : '',
    ].filter(Boolean);
    return `<p class="dwe-import-progress" role="status">The file is ready: <strong>${esc(f.name)}</strong>, ${esc(sizeText(f.size))}.</p>
        <div class="dwe-actions"><a class="dwe-btn dwe-btn-main dwe-wfile-save" href="${esc(f.url)}" download="${esc(f.name)}">Save the file</a><button type="button" class="dwe-btn" data-action="world-export-again">Make it again</button>${backToWorlds()}</div>
        <p class="dwe-item-meta">Your browser should have saved it already, where it keeps downloads. If it did not, press Save the file. To bring it back, here or in another SillyTavern, use "Import a world" on the Worlds screen.</p>
        ${missing.length ? `<p class="dwe-error" role="alert">${esc(missing.join(' '))}</p>` : ''}
        <h2 class="dwe-h2">What is in it</h2>${list(heldLines(f.counts))}`;
}

export function renderWorldExport(route, exp, { header, errorLine, crumbs }) {
    const e = exp || { status: 'looking', name: '' };
    const name = e.name || 'World';
    const top = header(`Export ${name}`, 'Saves this world as one file on this device: to keep it safe, or to give it to someone.', crumbs([{ label: 'Worlds', to: { level: 'worlds' } }, { label: name, to: { level: 'world', worldId: route.worldId } }, { label: 'Export' }]));
    const error = errorLine({ error: e.error || '' });
    let body = '';
    if (e.status === 'gone') body = `<div class="dwe-actions">${backToWorlds()}</div>`;
    else if (e.status === 'looking') {
        const p = e.progress;
        body = progressBlock(p && p.total ? `Reading the chapters: ${Math.min(p.done + 1, p.total)} of ${p.total}${p.name ? ` (${p.name})` : ''}…` : 'Looking through the world…', p, 'Every chapter\'s chat is read once, to put it in the file and to see who is in this world. Nothing is changed.');
    } else if (e.status === 'building') {
        const p = e.progress;
        body = progressBlock(p && p.total ? `Putting the file together: ${Math.min(p.done + 1, p.total)} of ${p.total}${p.name ? ` (${p.name})` : ''}…` : 'Putting the file together…', p, 'Keep this screen open until it finishes.');
    } else if (e.status === 'done') body = exportDone(e);
    else body = exportForm(e);
    return `${top}<main class="dwe-body dwe-wfile">${error}${body}</main>`;
}

// ─── Import ────────────────────────────────────────────────────────────────

/** What went wrong reading a file (src/worldFile.js `inspectFile`), in words. */
export const READ_ERRORS = Object.freeze({
    empty: 'That file is empty. Pick a file made with Export on the Worlds screen.',
    'not-ours': 'That is not a Dooms World Engine world file. Pick a file made with Export on the Worlds screen; its name ends in .dweworld.',
    newer: 'That file was made by a newer Dooms World Engine than this one. Update Dooms World Engine, then import it again.',
    'no-world': 'That file is damaged: the world itself is missing from it. Nothing was brought in.',
});

const filePicker = (label, main = true) => `<label class="dwe-btn${main ? ' dwe-btn-main' : ''} dwe-file">${label}<input type="file" data-action="world-file" hidden></label>`;

/** What the review says a file holds. */
function foundLines(found) {
    let stories = 0;
    let chapters = 0;
    for (const c of found.world.campaigns) { stories += c.stories.length; for (const s of c.stories) chapters += s.chapters.length; }
    return [
        `${esc(plural(found.world.campaigns.length, 'campaign'))}, ${esc(plural(stories, 'story', 'stories'))}, ${esc(plural(chapters, 'chapter'))} with ${esc(plural(found.chats.size, 'chat'))}`,
        `${esc(plural(found.characters.length, 'character'))} with ${esc(plural(found.pictures.size, 'picture'))}`,
        esc(plural(found.books.length, 'lorebook')),
    ];
}

function warnings(found, plan) {
    let chapters = 0;
    for (const c of found.world.campaigns) for (const s of c.stories) chapters += s.chapters.length;
    const noChat = chapters - plan.chats.size;
    return [
        !found.complete ? '<p class="dwe-error" role="alert">This file was cut short: its end is missing, so other parts of it may be too. What could be read is listed here. If you can, make the file again.</p>' : '',
        found.damaged ? `<p class="dwe-error" role="alert">${esc(plural(found.damaged, 'part'))} of this file could not be read and ${found.damaged === 1 ? 'is' : 'are'} left out.</p>` : '',
        found.unknown ? `<p class="dwe-wfile-note">${esc(plural(found.unknown, 'part'))} of this file ${found.unknown === 1 ? 'is' : 'are'} of a kind this version does not know, and ${found.unknown === 1 ? 'is' : 'are'} left out. Updating Dooms World Engine may bring ${found.unknown === 1 ? 'it' : 'them'} in.</p>` : '',
        !chapters && !found.head.with.chapters ? '<p class="dwe-wfile-note">This file was made without chapters. The world comes in with its campaigns and stories, ready for new chapters.</p>' : '',
        noChat > 0 ? `<p class="dwe-wfile-note">${esc(plural(noChat, 'chapter'))} ${noChat === 1 ? 'has' : 'have'} no chat in this file. ${noChat === 1 ? 'It comes' : 'They come'} in with ${noChat === 1 ? 'its' : 'their'} name and summary, but can't be opened.</p>` : '',
    ].join('');
}

const choice = (name, value, picked, label) => `<label class="dwe-check"><input type="radio" name="${name}" value="${value}" data-action="world-import-option"${on(picked === value)}> <span>${label}</span></label>`;

function worldBlock(imp) {
    const { plan, mine, found } = imp;
    const name = displayName(found.world, 'Untitled world');
    if (plan.mode === 'add') return `<fieldset class="dwe-fieldset"><legend>The world</legend><p>"${esc(name)}" is not in your worlds yet. It is added as it is.</p></fieldset>`;
    const mineName = displayName(mine, 'Untitled world');
    const copyName = `${name.slice(0, 80 - COPY_MARK.length)}${COPY_MARK}`;
    return `<fieldset class="dwe-fieldset"><legend>The world</legend>
        <p>You already have this world: "${esc(mineName)}"${mine.updatedAt ? `, changed ${esc(when(mine.updatedAt, imp.now))}` : ''}.</p>
        <div class="dwe-wfile-choices">
            ${choice('world', 'copy', plan.mode, `Add the file's beside it, as "${esc(copyName)}". Mine stays as it is.`)}
            ${choice('world', 'replace', plan.mode, 'Put the file\'s in place of mine. The campaigns, stories and chapters mine has now are replaced.')}
        </div>
    </fieldset>`;
}

/** The block for characters or lorebooks: what is new, what is here and the same, and the choice for what is here and different. */
function sameIdBlock({ legend, field, group, added, home, one, many, extra = '' }) {
    const total = added + group.same + group.differ.length;
    if (!total) return '';
    const lines = [
        added ? `${esc(plural(added, one, many))} ${added === 1 ? 'is' : 'are'} new and ${added === 1 ? 'is' : 'are'} added to ${home}.` : '',
        group.same ? `${esc(plural(group.same, one, many))} ${group.same === 1 ? 'is' : 'are'} in ${home} already, the same as in the file. Nothing to do.` : '',
        group.differ.length ? `${esc(plural(group.differ.length, one, many))} ${group.differ.length === 1 ? 'is' : 'are'} in ${home} already but different from the file's: ${esc(namesText(group.differ))}.` : '',
    ];
    const pick = group.differ.length ? `<div class="dwe-wfile-choices">
            ${choice(field, 'mine', group.take, `Keep mine${group.differ.length === 1 ? '' : ' as they are'}`)}
            ${choice(field, 'theirs', group.take, `Use the file's in place of mine`)}
        </div>` : '';
    return `<fieldset class="dwe-fieldset"><legend>${legend}</legend>${list(lines)}${pick}${extra}</fieldset>`;
}

/** What pressing Import would replace, as a sentence; '' when it replaces nothing. */
export function replacesText(imp) {
    const { plan, mine } = imp;
    const replaced = plan.characters.changed.length - plan.characters.gained;
    const books = plan.books.take === 'theirs' ? plan.books.differ.length : 0;
    const parts = [
        plan.mode === 'replace' ? `your world "${displayName(mine, 'Untitled world')}"` : '',
        replaced > 0 ? plural(replaced, 'character') : '',
        books ? `${plural(books, 'lorebook')} in SillyTavern` : '',
    ].filter(Boolean);
    if (!parts.length) return '';
    return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function review(imp) {
    const { found, plan } = imp;
    const name = displayName(found.world, 'Untitled world');
    const made = found.head.exportedAt ? `, made ${when(found.head.exportedAt, imp.now)}` : '';
    const replaces = replacesText(imp);
    const characterNotes = [
        plan.characters.gained ? `<p class="dwe-item-meta">${esc(plural(plan.characters.gained, 'character'))} of yours ${plan.characters.gained === 1 ? 'gains its version' : 'gain their versions'} for this world's campaigns. Nothing else about ${plan.characters.gained === 1 ? 'it' : 'them'} changes.</p>` : '',
        plan.pictures.missing ? `<p class="dwe-item-meta">${esc(plural(plan.pictures.missing, 'picture'))} ${plan.pictures.missing === 1 ? 'is' : 'are'} not in this file, so ${plan.pictures.missing === 1 ? 'it is' : 'they are'} left out.</p>` : '',
        plan.stats.added ? `<p class="dwe-item-meta">${esc(plural(plan.stats.added, 'stat or skill', 'stats and skills'))} these characters use ${plan.stats.added === 1 ? 'is' : 'are'} added to your stat list.</p>` : '',
    ].join('');
    const actions = imp.confirming && replaces
        ? `<span class="dwe-confirm">This replaces ${esc(replaces)} with what is in the file. That can't be undone.</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="world-import-yes">Replace and import</button>
           <button type="button" class="dwe-btn" data-action="world-import-no">Go back</button>`
        : `<button type="submit" class="dwe-btn dwe-btn-main">Import</button>${filePicker('Choose another file', false)}${backToWorlds('Cancel')}`;
    return `<form class="dwe-sheet" data-action="world-import-run">
        <p class="dwe-import-progress"><strong>${esc(name)}</strong>${esc(made)}${imp.fileName ? ` <span class="dwe-item-meta">(${esc(imp.fileName)})</span>` : ''}</p>
        ${list(foundLines(found))}
        ${warnings(found, plan)}
        ${worldBlock(imp)}
        ${sameIdBlock({ legend: 'Characters', field: 'characters', group: plan.characters, added: plan.characters.added.length, home: 'your Workshop', one: 'character', many: 'characters', extra: characterNotes })}
        ${sameIdBlock({ legend: 'Lorebooks', field: 'lorebooks', group: plan.books, added: plan.books.added, home: 'SillyTavern', one: 'lorebook', many: 'lorebooks', extra: plan.books.differ.length ? '<p class="dwe-item-meta">Lorebooks are SillyTavern\'s own. One that is replaced is replaced for SillyTavern too.</p>' : '' })}
        <p class="dwe-item-meta">Chats come in as new chat files. Nothing you have is replaced unless you choose it here.</p>
        <div class="dwe-actions">${actions}</div>
    </form>`;
}

function importDone(imp) {
    const r = imp.result;
    const name = displayName(r.world, 'Untitled world');
    const lines = [
        r.chats ? `${esc(plural(r.chats, 'chat'))} brought in${r.chats === 1 ? ' as a new chat file' : ', each as a new chat file'}` : '',
        r.added ? `${esc(plural(r.added, 'character'))} added to your Workshop` : '',
        r.replaced ? `${esc(plural(r.replaced, 'character'))} of yours replaced with the file's` : '',
        r.gained ? `${esc(plural(r.gained, 'character'))} of yours given ${r.gained === 1 ? 'its version' : 'their versions'} for this world` : '',
        r.pictures ? `${esc(plural(r.pictures, 'picture'))} copied in` : '',
        r.lorebooks ? `${esc(plural(r.lorebooks, 'lorebook'))} ${r.lorebooks === 1 ? 'was' : 'were'} written to SillyTavern` : '',
        r.noChat ? `${esc(plural(r.noChat, 'chapter'))} came in without a chat` : '',
    ];
    return `<p class="dwe-import-progress" role="status">Done. "${esc(name)}" is in your worlds${r.mode === 'replace' ? ', in place of the one you had' : r.mode === 'copy' ? ', beside the one you had' : ''}.</p>
        ${list(lines)}
        <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${routeAttr({ level: 'world', worldId: r.world.id })}">Open the world</button>${backToWorlds()}${filePicker('Import another file', false)}</div>`;
}

const WHAT = { pictures: 'pictures', chats: 'chats', lorebooks: 'lorebooks', characters: 'characters', world: 'the world' };

export function renderWorldImport(imp, { header, errorLine, crumbs }) {
    const i = imp || { status: 'pick' };
    const top = header('Import a world', 'Brings in a world from a file made with Export, with its characters and lorebooks.', crumbs([{ label: 'Worlds', to: { level: 'worlds' } }, { label: 'Import a world' }]));
    const error = errorLine({ error: i.error || '' });
    let body = '';
    if (i.status === 'reading') {
        body = progressBlock(`Reading ${i.fileName || 'the file'}…`, i.progress, 'Nothing is brought in yet. You see what the file holds first.');
    } else if (i.status === 'running') {
        const p = i.progress;
        body = progressBlock(p && p.total ? `Bringing it in: ${Math.min(p.done + 1, p.total)} of ${p.total}${p.what ? ` (${WHAT[p.what] || p.what})` : ''}…` : 'Bringing it in…', p, 'Keep this screen open until it finishes. If it is cut short, import the file again and it carries on.');
    } else if (i.status === 'review') body = review(i);
    else if (i.status === 'done') body = importDone(i);
    else {
        body = `<p>Pick a world file. Its name ends in .dweworld, and it is made with Export on the Worlds screen, here or in another SillyTavern.</p>
            <div class="dwe-actions">${filePicker('Choose a file')}${backToWorlds('Cancel')}</div>
            <h2 class="dwe-h2">What happens</h2>
            ${list([
        'You see what the file holds before anything is brought in.',
        'The world, its chapters and their chats and its characters with their pictures are added. Its lorebooks are added to SillyTavern\'s own, where SillyTavern has no book of that name.',
        'Nothing you already have is replaced unless you choose it: a character or lorebook you have stays yours, and a world you have gets the file\'s beside it.',
    ])}`;
    }
    return `${top}<main class="dwe-body dwe-wfile">${error}${body}</main>`;
}

/** The screen for either route. */
export function renderWorldFile(route, state, parts) {
    const s = state || {};
    return route.level === EXPORT_LEVEL ? renderWorldExport(route, s.exp, parts) : renderWorldImport(s.imp, parts);
}
