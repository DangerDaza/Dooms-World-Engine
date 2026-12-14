/**
 * The prompt viewer: what Dooms World Engine added to the last prompt,
 * section by section, with what was cut short or left out to keep each
 * section within its share. Pure: a record in (src/promptRecord.js),
 * markup out.
 *
 * view: { available, record, openAll, copied, canCopy, now }
 */

import { esc } from './html.js';
import { plural, when } from './words.js';
import { TYPE_WORDS, tally } from './promptRecord.js';
import { sectionOf } from './promptSections.js';

export const PROMPT_LEVEL = 'prompt';

/** 4210 -> "4,210". */
export const count = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const tokens = (n) => `${count(n)} ${Math.round(n) === 1 ? 'token' : 'tokens'}`;

const clock = (ms) => {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Where an entry's text was put, in words. */
export function placeWords(where, depth) {
    if (where !== 'chat') return 'with the narrator\'s card, before the chat';
    return depth > 0 ? `in the chat, ${plural(depth, 'message')} from the end` : 'at the very end of the chat';
}

const chapterRoute = (ref) => ({ level: 'chapter', ...ref });
const go = (route, label, cls = 'dwe-btn') => `<button type="button" class="${cls}" data-action="go" data-route="${esc(JSON.stringify(route))}">${esc(label)}</button>`;

/** What a piece that isn't simply sent says beside its name. */
function chips(piece) {
    const out = [];
    if (piece.state === 'cut') out.push('<span class="dwe-pv-chip dwe-pv-chip-cut">Cut short</span>');
    if (piece.state !== 'out' && piece.found === false) out.push('<span class="dwe-pv-chip dwe-pv-chip-missing">Not in the prompt</span>');
    return out.join('');
}

function pieceHtml(piece, openAll) {
    const from = piece.from && piece.from !== piece.title ? `<span class="dwe-pv-from">${esc(piece.from)}</span>` : '';
    const lost = piece.state === 'cut' && piece.full ? piece.full.slice(piece.text.length).trim() : '';
    return `<li class="dwe-pv-piece${piece.state === 'out' ? ' dwe-pv-piece-out' : ''}"><details${openAll ? ' open' : ''}>
        <summary class="dwe-pv-sum"><span class="dwe-pv-title">${esc(piece.title || 'Untitled')}</span>${from}${chips(piece)}<span class="dwe-pv-size">${count(piece.size)}</span></summary>
        <pre class="dwe-pv-text">${esc(piece.text)}</pre>${lost ? `<p class="dwe-item-meta dwe-pv-note">It was cut there to stay within the share. This part was not sent:</p><pre class="dwe-pv-text dwe-pv-text-lost">${esc(lost)}</pre>` : ''}
    </details></li>`;
}

/** How much of its share a section used, in words. */
function useWords(section, record) {
    const def = sectionOf(section.id);
    if (def.always) return `${tokens(section.used)}. Always sent whole.`;
    if (section.room === null) return `${tokens(section.used)}. ${record.limited ? 'No limit: the size of the context could not be told.' : 'No limit: the space limits are switched off.'}`;
    const share = record.room > 0 ? ` (${Math.round(section.room / record.room * 100)}% of the context)` : '';
    return `${tokens(section.used)} of the ${count(section.room)} it may take${share}.`;
}

function sectionHtml(section, record, openAll) {
    const sent = section.pieces.filter(p => p.state !== 'out');
    const out = section.pieces.filter(p => p.state === 'out');
    if (!sent.length && !out.length) return '';
    const def = sectionOf(section.id);
    const part = section.room ? Math.min(100, Math.round(section.used / section.room * 100)) : 0;
    const meter = section.room !== null && !def.always
        ? `<div class="dwe-pv-meter" role="img" aria-label="${part}% of its share used"><span class="dwe-pv-c-${esc(section.id)}" style="width:${part}%"></span></div>` : '';
    return `<section class="dwe-pv-section" data-section="${esc(section.id)}">
        <h2 class="dwe-pv-name"><span class="dwe-pv-dot dwe-pv-c-${esc(section.id)}" aria-hidden="true"></span>${esc(section.name)}</h2>
        <p class="dwe-pv-use">${esc(useWords(section, record))}</p>${meter}
        ${sent.length ? `<ul class="dwe-pv-pieces">${sent.map(p => pieceHtml(p, openAll)).join('')}</ul>` : '<p class="dwe-item-meta dwe-pv-note">Nothing of this kind was sent.</p>'}
        ${out.length ? `<h3 class="dwe-pv-outhead">Left out to stay within the share (${out.length})</h3><ul class="dwe-pv-pieces">${out.map(p => pieceHtml(p, openAll)).join('')}</ul>` : ''}
    </section>`;
}

/** The bar across the top: each section's part of the room a prompt has, then the chat and the rest, then what is free. */
function barHtml(record, added) {
    const rest = Math.max(0, record.total - added);
    const free = record.room > 0 ? Math.max(0, record.room - Math.max(record.total, added)) : 0;
    const parts = record.sections.filter(s => s.used > 0).map(s => ({ cls: `dwe-pv-c-${s.id}`, name: s.name, size: s.used }));
    if (rest > 0) parts.push({ cls: 'dwe-pv-c-rest', name: 'The chat and SillyTavern\'s own text', size: rest, about: true });
    const segs = parts.map(p => `<span class="dwe-pv-seg ${esc(p.cls)}" style="flex-grow:${Math.max(1, Math.round(p.size))}" title="${esc(`${p.name}: ${p.about ? 'about ' : ''}${tokens(p.size)}`)}"></span>`).join('');
    const empty = free > 0 ? `<span class="dwe-pv-seg dwe-pv-seg-free" style="flex-grow:${Math.round(free)}" title="${esc(`Free: about ${tokens(free)}`)}"></span>` : '';
    const key = [...parts.map(p => `<li><span class="dwe-pv-dot ${esc(p.cls)}" aria-hidden="true"></span>${esc(p.name)} <span class="dwe-pv-keysize">${p.about ? 'about ' : ''}${count(p.size)}</span></li>`),
        free > 0 ? `<li><span class="dwe-pv-dot dwe-pv-dot-free" aria-hidden="true"></span>Free <span class="dwe-pv-keysize">about ${count(free)}</span></li>` : ''].join('');
    const label = `Of the room a prompt has: ${parts.map(p => `${p.name} ${count(p.size)}`).join(', ')}${free > 0 ? `, free ${count(free)}` : ''} tokens.`;
    return `<div class="dwe-pv-bar" role="img" aria-label="${esc(label)}">${segs}${empty}</div><ul class="dwe-pv-key">${key}</ul>`;
}

function notes(record, sums) {
    const out = [];
    if (sums.cut || sums.out) {
        const said = [sums.cut ? `${plural(sums.cut, 'piece')} ${sums.cut === 1 ? 'was' : 'were'} cut short` : '', sums.out ? `${plural(sums.out, 'piece')} ${sums.out === 1 ? 'was' : 'were'} left out` : ''].filter(Boolean).join(' and ');
        out.push(`<p class="dwe-pv-flag">${esc(said)} to keep ${sums.cut + sums.out === 1 ? 'its section' : 'sections'} within ${sums.cut + sums.out === 1 ? 'its share' : 'their shares'}. Each is marked below. Nothing was removed from what you have saved.</p>`);
    }
    if (sums.missing) out.push(`<p class="dwe-pv-flag dwe-pv-flag-bad" role="alert">SillyTavern did not carry ${sums.missing === 1 ? '1 piece' : `${sums.missing} pieces`} into the prompt it built. ${sums.missing === 1 ? 'It is' : 'They are'} marked "Not in the prompt" below. This happens when SillyTavern's own prompt settings leave no place or no room for added text.</p>`);
    if (record.loreBudgetHit) out.push('<p class="dwe-pv-flag">SillyTavern\'s own lorebook budget ran out while it picked entries, so it may have left some out before Dooms World Engine\'s share was reached. That budget is in SillyTavern\'s World Info settings.</p>');
    if (!record.limited) out.push('<p class="dwe-pv-flag">The space limits are switched off, so nothing was cut or left out.</p>');
    return out.join('');
}

function writtenHtml(record, openAll) {
    if (!record.entries.length) return '';
    const rows = record.entries.map(e => `<li class="dwe-pv-piece"><details${openAll ? ' open' : ''}>
        <summary class="dwe-pv-sum"><span class="dwe-pv-title">${esc(e.label || e.key)}</span><span class="dwe-pv-from">${esc(placeWords(e.where, e.depth))}</span>${e.found === false ? '<span class="dwe-pv-chip dwe-pv-chip-missing">Not in the prompt</span>' : ''}</summary>
        <pre class="dwe-pv-text">${esc(e.text)}</pre>
    </details></li>`).join('');
    return `<section class="dwe-pv-section dwe-pv-written">
        <h2 class="dwe-pv-name">As it was handed to SillyTavern</h2>
        <p class="dwe-pv-use">The same text, joined up the way it went out, and where each part was put. Lorebook entries are placed by SillyTavern, each where its own entry says.</p>
        <ul class="dwe-pv-pieces">${rows}</ul>
    </section>`;
}

/** The whole screen. */
export function renderPromptView(view, { header, crumbs }) {
    const v = view || {};
    const record = v.record || null;
    const ref = record && record.ref;
    const trail = crumbs([
        { label: 'Worlds', to: { level: 'worlds' } },
        ...(ref ? [{ label: record.names.story || 'Story', to: { level: 'story', worldId: ref.worldId, campaignId: ref.campaignId, storyId: ref.storyId } }, { label: record.names.chapter || 'Chapter', to: chapterRoute(ref) }] : []),
        { label: 'Prompt viewer' },
    ]);
    const head = header('Prompt viewer', 'What Dooms World Engine added to the last prompt, and what it left out.', trail);
    if (!v.available) return `${head}<main class="dwe-body dwe-pv"><p class="dwe-empty">The prompt viewer is only there inside SillyTavern.</p></main>`;
    if (!record) {
        return `${head}<main class="dwe-body dwe-pv"><p class="dwe-empty">Nothing to show yet. The viewer fills in each time a reply is asked for in a chapter. Open a chapter, send a message, then come back.</p><div class="dwe-actions">${go({ level: 'worlds' }, 'To the worlds')}</div></main>`;
    }
    const sums = tally(record);
    const place = [record.names.world, record.names.campaign, record.names.story].filter(Boolean).join(' › ');
    const day = when(record.at, v.now || Date.now());
    const asked = TYPE_WORDS[record.type] || 'a reply';
    const sizes = [
        `<strong>${count(sums.added)}</strong> ${sums.added === 1 ? 'token' : 'tokens'} added by Dooms World Engine`,
        record.room ? `room for ${count(record.room)}` : '',
        record.total ? `the whole prompt was about ${count(record.total)}` : '',
    ].filter(Boolean).join(' · ');
    const tools = [
        ref ? go(chapterRoute(ref), 'Back to the chapter', 'dwe-btn dwe-btn-main') : '',
        `<button type="button" class="dwe-btn" data-action="prompt-all" aria-pressed="${v.openAll ? 'true' : 'false'}">${v.openAll ? 'Hide all the text' : 'Show all the text'}</button>`,
        v.canCopy ? `<button type="button" class="dwe-btn" data-action="prompt-copy">${v.copied ? 'Copied' : 'Copy all of it'}</button>` : '',
        go({ level: 'settings', section: 'narrator' }, 'Change the shares'),    // "Space in the prompt" is in that section of Settings (src/settingsSections.js)
    ].join('');
    return `${head}<main class="dwe-body dwe-pv">
        <section class="dwe-pv-top">
            <p class="dwe-pv-when"><strong>${esc(record.names.chapter || 'A chapter')}</strong>${place ? ` <span class="dwe-item-meta">${esc(place)}</span>` : ''}<br><span class="dwe-item-meta">${esc(`${day ? `${day[0].toUpperCase()}${day.slice(1)}` : ''} at ${clock(record.at)}, for ${asked}.`.trim())}</span></p>
            <p class="dwe-pv-sizes">${sizes}</p>
            ${barHtml(record, sums.added)}
            ${notes(record, sums)}
            <div class="dwe-actions">${tools}</div>
        </section>
        ${record.sections.map(s => sectionHtml(s, record, Boolean(v.openAll))).join('')}
        ${writtenHtml(record, Boolean(v.openAll))}
    </main>`;
}

/** The record as plain text, for the clipboard. */
export function recordAsText(record) {
    const sums = tally(record);
    const d = new Date(record.at);
    const lines = [
        'Dooms World Engine: what was added to the last prompt',
        `${record.names.chapter} (${[record.names.world, record.names.campaign, record.names.story].filter(Boolean).join(' > ')}), ${d.toISOString().slice(0, 10)} ${clock(record.at)}, for ${TYPE_WORDS[record.type] || 'a reply'}`,
        `${tokens(sums.added)} added${record.room ? `; room for ${count(record.room)}` : ''}${record.total ? `; the whole prompt was about ${count(record.total)}` : ''}.`,
    ];
    for (const s of record.sections) {
        if (!s.pieces.length) continue;
        lines.push('', `=== ${s.name}: ${tokens(s.used)}${s.room !== null ? ` of ${count(s.room)}` : ''} ===`);
        for (const p of s.pieces) {
            const marks = [p.state === 'cut' ? 'cut short' : '', p.state === 'out' ? 'LEFT OUT' : '', p.state !== 'out' && p.found === false ? 'not in the prompt' : ''].filter(Boolean).join(', ');
            lines.push('', `--- ${p.title}${p.from && p.from !== p.title ? ` (${p.from})` : ''}, ${tokens(p.size)}${marks ? `, ${marks}` : ''} ---`, p.text);
        }
    }
    return lines.join('\n');
}
