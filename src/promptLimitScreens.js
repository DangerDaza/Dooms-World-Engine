/**
 * The "Space in the prompt" section of Settings. Pure: data in, markup out.
 *
 * view: { on, total, context, hasRecord, rows: [{ id, name, about, share, starts, room, used }] }
 * (src/promptLimits.js)
 */

import { esc } from './html.js';
import { count, PROMPT_LEVEL } from './promptViewScreens.js';

function row(r, on) {
    const now = [
        r.room !== null ? `up to ${count(r.room)} tokens here` : '',
        r.used !== null ? `the last reply used ${count(r.used)}` : '',
    ].filter(Boolean).join(' · ');
    return `<div class="dwe-limit-row${on ? '' : ' dwe-limit-off'}">
        <div class="dwe-limit-what"><strong>${esc(r.name)}</strong><span class="dwe-item-meta">${esc(r.about)}</span>${now ? `<span class="dwe-item-meta dwe-limit-now">${esc(now)}</span>` : ''}</div>
        <div class="dwe-limit-set">
            <button type="button" class="dwe-btn dwe-limit-step" data-action="limit-less" data-id="${esc(r.id)}" aria-label="${esc(`Less room for ${r.name}`)}" title="1% less"${r.share <= 0 ? ' disabled' : ''}>&minus;</button>
            <label class="dwe-limit-share"><input class="dwe-input dwe-limit-box" type="number" inputmode="numeric" min="0" max="90" step="1" value="${Number(r.share)}" data-action="limit-share" data-id="${esc(r.id)}" aria-label="${esc(`${r.name}: percent of the context`)}"><span aria-hidden="true">%</span></label>
            <button type="button" class="dwe-btn dwe-limit-step" data-action="limit-more" data-id="${esc(r.id)}" aria-label="${esc(`More room for ${r.name}`)}" title="1% more"${r.share >= 90 ? ' disabled' : ''}>+</button>
        </div>
    </div>`;
}

export function limitsBlock(view) {
    const v = view || { on: true, total: 0, context: 0, rows: [] };
    const left = Math.max(0, 100 - v.total);
    const status = v.on
        ? `On. Each kind of text Dooms World Engine adds to a prompt keeps to its share of the context. Together they can take up to ${v.total}%, so at least ${left}% is always left for the chat itself.`
        : 'Switched off. Everything Dooms World Engine has to add is sent whole, however much room it takes from the chat.';
    const crowded = v.on && v.total > 75
        ? `<p class="dwe-error" role="alert">These shares add up to ${v.total}% of the context. That leaves little for the chat; lower some of them.</p>` : '';
    const changed = v.rows.some(r => r.share !== r.starts);
    return `<section class="dwe-setting dwe-limits">
        <h2 class="dwe-h2">Space in the prompt</h2>
        <p class="dwe-setting-status${v.on ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>${crowded}
        <p class="dwe-setting-about">${v.context ? `A prompt here has room for ${esc(count(v.context))} tokens (the context, less the reply). ` : ''}When a section is over its share, what matters least is left out of that prompt first: characters named longest ago, lorebook entries lowest in their order, and for the setting the broadest description. Nothing is removed from what you have saved. The narrator's rules are always sent whole. Lorebooks and Canon are also held to SillyTavern's own lorebook budget, whichever is smaller.</p>
        <div class="dwe-limit-rows">${v.rows.map(r => row(r, v.on)).join('')}</div>
        <div class="dwe-actions">
            <button type="button" class="dwe-btn" data-action="limits-toggle">${v.on ? 'Switch off' : 'Switch on'}</button>
            ${changed ? '<button type="button" class="dwe-btn" data-action="limits-reset">Back to the starting shares</button>' : ''}
            <button type="button" class="dwe-btn" data-action="go" data-route="${esc(JSON.stringify({ level: PROMPT_LEVEL }))}">Open the prompt viewer</button>
        </div>
    </section>`;
}
