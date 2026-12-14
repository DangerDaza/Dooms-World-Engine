/**
 * The Items panel, its button, and the Items section of Settings. Pure:
 * data in, markup out.
 *
 * The panel is drawn inside the chapter view's drawer (src/itemsPanel.js
 * puts it there). It has three faces:
 *   list   every holder (each player character's pack, then the party
 *          stash) as a grid of boxes, and the recent changes
 *   item   one item: use one, add one, its form, move, remove
 *   new    the form for an item added by hand
 *
 * view: { prefs, holders: [{ key, name, stash, slots, stacks }], log, unseen } (src/itemsPlay.js)
 * ui:   { mode: 'list' | 'item' | 'new', holder, id, confirming, error, draft }
 */

import { esc } from './html.js';
import { plural } from './words.js';
import { ITEM_SYMBOLS, itemSymbolSvg, symbolOfStack, symbolFor, hasItemSymbol, PACK_SYMBOL } from './itemSymbols.js';
import { changeText, MAX_ITEM_NAME, MAX_ITEM_NOTE, MAX_COUNT } from './items.js';

export const ITEMS_TOOL = 'items';
export const ITEMS_TITLE = 'Items';
/** How many of the recent changes the panel lists. */
const LOG_SHOWN = 12;

const whose = (holder) => (holder.stash ? 'the party stash' : `${holder.name}'s pack`);

/** The Items button in the chapter's header: a pack, with the number of changes not looked at yet. */
export function itemsButtonHtml(view) {
    if (!view) return '';
    const total = view.holders.reduce((n, h) => n + h.stacks.length, 0);
    const fresh = view.unseen > 0 ? `<span class="dwe-ch-tool-count" aria-hidden="true">${view.unseen > 9 ? '9+' : view.unseen}</span>` : '';
    const label = `Items: ${plural(total, 'kind')} carried${view.unseen > 0 ? `, ${plural(view.unseen, 'new change')}` : ''}`;
    return `<button type="button" class="dwe-ch-tool dwe-items-button" data-action="items-drawer" data-drawer="${ITEMS_TOOL}" aria-expanded="false" aria-label="${esc(label)}" title="Items">${itemSymbolSvg(PACK_SYMBOL, 'dwe-icon')}${fresh}</button>`;
}

function boxHtml(holder, stack) {
    const tip = `${stack.name}${stack.count > 1 ? ` (${stack.count})` : ''}${stack.note ? `: ${stack.note}` : ''}`;
    return `<button type="button" class="dwe-items-box" data-action="items-open" data-holder="${esc(holder.key)}" data-id="${esc(stack.id)}" title="${esc(tip)}">
        ${itemSymbolSvg(symbolOfStack(stack))}
        <span class="dwe-items-box-name">${esc(stack.name)}</span>
        ${stack.count > 1 ? `<span class="dwe-items-box-count">${stack.count > 9999 ? '9999+' : stack.count}</span>` : ''}
    </button>`;
}

function holderHtml(holder) {
    const boxes = holder.stacks.map(s => boxHtml(holder, s));
    const room = Math.max(0, holder.slots - holder.stacks.length);
    if (room > 0) boxes.push(`<button type="button" class="dwe-items-box dwe-items-box-add" data-action="items-new" data-holder="${esc(holder.key)}" aria-label="Add an item to ${esc(whose(holder))}" title="Add an item"><span aria-hidden="true">+</span></button>`);
    for (let i = 1; i < room; i++) boxes.push('<span class="dwe-items-box dwe-items-box-empty" aria-hidden="true"></span>');
    const over = holder.stacks.length > holder.slots;
    const count = `${holder.stacks.length} of ${holder.slots}${room === 0 ? over ? ', over full' : ', full' : ''}`;
    return `<section class="dwe-items-holder" data-holder="${esc(holder.key)}">
        <div class="dwe-items-holder-head">
            <h3 class="dwe-items-holder-name">${itemSymbolSvg(holder.stash ? 'crate' : PACK_SYMBOL, 'dwe-items-holder-symbol')}${esc(holder.name)}</h3>
            <span class="dwe-items-holder-count">${count}</span>
        </div>
        <div class="dwe-items-grid">${boxes.join('')}</div>
    </section>`;
}

function logHtml(view, nameOf) {
    const lines = view.log.slice(-LOG_SHOWN).reverse();
    if (!lines.length) {
        const how = view.prefs.narrator
            ? 'When the story gives or takes an item, the narrator records it and it shows up here. You can also add one yourself: press + in a pack.'
            : 'The narrator is not recording changes (see Settings, Items). Add items yourself: press + in a pack.';
        return `<p class="dwe-items-hint">${how}</p>`;
    }
    return `<section class="dwe-items-log">
        <h3 class="dwe-items-h">Recent changes</h3>
        <ul class="dwe-items-log-list">${lines.map(l => `<li class="dwe-items-log-line" data-kind="${esc(l.kind)}">${esc(changeText(l, nameOf))}</li>`).join('')}</ul>
    </section>`;
}

/** The symbol choices: "picked from the name" first, then every drawing. */
function symbolPicker(chosen, name) {
    const picked = hasItemSymbol(chosen) ? chosen : '';
    const auto = `<label class="dwe-icon-pick dwe-items-auto" title="Picked from the name"><input type="radio" name="icon" value=""${picked ? '' : ' checked'}><span class="dwe-icon-face">${itemSymbolSvg(symbolFor(name), 'dwe-icon')}<span class="dwe-items-auto-mark" aria-hidden="true">auto</span></span><span class="dwe-icon-word">Picked from the name</span></label>`;
    const picks = ITEM_SYMBOLS.map(s => `<label class="dwe-icon-pick" title="${esc(s.label)}"><input type="radio" name="icon" value="${esc(s.id)}"${s.id === picked ? ' checked' : ''}><span class="dwe-icon-face">${itemSymbolSvg(s.id, 'dwe-icon')}</span><span class="dwe-icon-word">${esc(s.label)}</span></label>`).join('');
    return `<fieldset class="dwe-fieldset dwe-icon-picker dwe-items-symbols"><legend>Symbol</legend><div class="dwe-icon-grid">${auto}${picks}</div></fieldset>`;
}

function formHtml(holder, stack, ui) {
    const d = { name: stack ? stack.name : '', count: stack ? stack.count : 1, note: stack ? stack.note : '', icon: stack ? stack.icon : '', ...(ui.draft || {}) };
    return `<form class="dwe-items-form" data-action="items-save" data-holder="${esc(holder.key)}"${stack ? ` data-id="${esc(stack.id)}"` : ''} autocomplete="off">
        <label class="dwe-field"><span>Name</span><input class="dwe-input" name="name" data-action="items-name" value="${esc(d.name)}" maxlength="${MAX_ITEM_NAME}" required placeholder="Iron key"></label>
        <label class="dwe-field dwe-items-count"><span>How many</span><input class="dwe-input" name="count" type="number" min="1" max="${MAX_COUNT}" step="1" inputmode="numeric" value="${esc(d.count)}"></label>
        <label class="dwe-field"><span>Note (a few words; the narrator is told them)</span><textarea class="dwe-input" name="note" rows="2" maxlength="${MAX_ITEM_NOTE}" placeholder="Opens the cellar">${esc(d.note)}</textarea></label>
        ${symbolPicker(d.icon, d.name)}
        ${ui.error ? `<p class="dwe-confirm" role="alert">${esc(ui.error)}</p>` : ''}
        <div class="dwe-actions">
            <button type="submit" class="dwe-btn dwe-btn-main">${stack ? 'Save' : 'Add'}</button>
            <button type="button" class="dwe-btn" data-action="items-back">Cancel</button>
        </div>
    </form>`;
}

function moveHtml(view, holder, stack) {
    const others = view.holders.filter(h => h.key !== holder.key);
    if (!others.length) return '';
    return `<form class="dwe-items-move" data-action="items-move" data-holder="${esc(holder.key)}" data-id="${esc(stack.id)}">
        <h3 class="dwe-items-h">Hand it over</h3>
        <div class="dwe-items-move-row">
            <label class="dwe-field dwe-items-count"><span>How many</span><input class="dwe-input" name="count" type="number" min="1" max="${stack.count}" step="1" inputmode="numeric" value="${stack.count}"></label>
            <label class="dwe-field"><span>To</span><select class="dwe-input" name="to">${others.map(h => `<option value="${esc(h.key)}">${esc(h.name)}</option>`).join('')}</select></label>
            <button type="submit" class="dwe-btn">Move</button>
        </div>
    </form>`;
}

function itemHtml(view, holder, stack, ui) {
    const remove = ui.confirming
        ? `<div class="dwe-items-remove" role="alert">
            <p class="dwe-confirm">Remove ${esc(stack.name)} from ${esc(whose(holder))}? It can't be brought back.</p>
            <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-danger" data-action="items-remove-yes">Remove</button><button type="button" class="dwe-btn" data-action="items-remove-no">Keep</button></div>
        </div>`
        : '<div class="dwe-items-remove"><button type="button" class="dwe-btn dwe-btn-danger" data-action="items-remove">Remove</button></div>';
    return `<div class="dwe-items" data-mode="item" data-holder="${esc(holder.key)}" data-id="${esc(stack.id)}">
        <button type="button" class="dwe-items-back" data-action="items-back"><span aria-hidden="true">‹</span> All items</button>
        <div class="dwe-items-card">
            ${itemSymbolSvg(symbolOfStack(stack), 'dwe-items-card-symbol')}
            <div class="dwe-items-card-words">
                <h3 class="dwe-items-card-name">${esc(stack.name)}</h3>
                <p class="dwe-items-card-where">${stack.count > 1 ? `${stack.count} in ` : 'In '}${esc(whose(holder))}</p>
                ${stack.note ? `<p class="dwe-items-card-note">${esc(stack.note)}</p>` : ''}
            </div>
        </div>
        <div class="dwe-actions dwe-items-quick">
            <button type="button" class="dwe-btn" data-action="items-less">${stack.count > 1 ? 'Use one' : 'Use it up'}</button>
            <button type="button" class="dwe-btn" data-action="items-more">Add one</button>
        </div>
        ${formHtml(holder, stack, ui)}
        ${moveHtml(view, holder, stack)}
        ${remove}
    </div>`;
}

/**
 * The panel's contents.
 * @param {object} view  src/itemsPlay.js view()
 * @param {object} ui
 * @param {(holder: string) => string} [nameOf]  a holder's name, for the recent changes
 */
export function itemsPanelHtml(view, ui = {}, nameOf = () => '') {
    if (!view) return '<div class="dwe-items"><p class="dwe-items-hint">Items are switched off. Switch them on in Settings, under Playing a chapter.</p></div>';
    const holder = view.holders.find(h => h.key === ui.holder);
    if (ui.mode === 'item' && holder) {
        const stack = holder.stacks.find(s => s.id === ui.id);
        if (stack) return itemHtml(view, holder, stack, ui);
    }
    if (ui.mode === 'new' && holder) {
        return `<div class="dwe-items" data-mode="new" data-holder="${esc(holder.key)}">
            <button type="button" class="dwe-items-back" data-action="items-back"><span aria-hidden="true">‹</span> All items</button>
            <h3 class="dwe-items-h">Add to ${esc(whose(holder))}</h3>
            ${formHtml(holder, null, ui)}
        </div>`;
    }
    return `<div class="dwe-items" data-mode="list">${view.holders.map(holderHtml).join('')}${logHtml(view, nameOf)}</div>`;
}

/** What the form holds, as the model takes it. */
export function readItemForm(data) {
    return {
        name: String(data.get('name') || ''),
        count: Number(data.get('count')) || 1,
        note: String(data.get('note') || ''),
        icon: String(data.get('icon') || ''),
    };
}

/** Why a change by hand didn't happen, in plain words. */
export function refusalText(refused, holder) {
    switch (refused) {
        case 'name': return 'Give the item a name.';
        case 'full': return `${holder && !holder.stash ? `${holder.name}'s pack` : holder ? 'The party stash' : 'It'} is full. Remove something first, or give packs more boxes in Settings, under Playing a chapter.`;
        case 'missing': return 'That item is no longer there.';
        case 'closed': return 'This chapter is no longer open, so nothing was changed.';
        default: return 'The change could not be saved. Check the connection to SillyTavern and try again.';
    }
}

const switchBtn = (action, on, label) => `<button type="button" class="dwe-btn" data-action="${action}" aria-pressed="${on}">${label}</button>`;

/**
 * The Items section of the Settings screen.
 * view: { on, narrator, notices, packSlots, stashSlots, packSizes, stashSizes } (src/itemsPlay.js settingsView)
 */
export function itemsSetting({ on, narrator, notices, packSlots, stashSlots, packSizes, stashSizes }) {
    const status = !on
        ? 'Switched off. Nothing is tracked, the narrator is told nothing about items, and the Items button is gone from chapters. What packs hold is kept for when you switch it back on.'
        : narrator
            ? 'On. Each player character has a pack and the party shares a stash, kept for the whole campaign. The narrator is told what is carried and records what the story adds or takes away. Open it with the pack button at the top of a chapter.'
            : 'On, by hand only. Each player character has a pack and the party shares a stash, kept for the whole campaign. The narrator is told what is carried but does not change it: you do, with the pack button at the top of a chapter.';
    const sizes = (kind, chosen, list) => list.map(n => `<button type="button" class="dwe-btn dwe-items-size${n === chosen ? ' dwe-items-size-on' : ''}" data-action="items-${kind}-${n}" aria-pressed="${n === chosen}">${n}</button>`).join('');
    const more = on ? `
        <div class="dwe-items-setting-row"><span class="dwe-items-setting-label">The narrator records changes</span>${switchBtn('items-narrator', narrator, narrator ? 'On: switch off' : 'Off: switch on')}</div>
        <div class="dwe-items-setting-row"><span class="dwe-items-setting-label">A short notice when the story changes an item</span>${switchBtn('items-notices', notices, notices ? 'On: switch off' : 'Off: switch on')}</div>
        <div class="dwe-items-setting-row"><span class="dwe-items-setting-label">Boxes in a pack</span><span class="dwe-items-sizes" role="group" aria-label="Boxes in a pack">${sizes('pack', packSlots, packSizes)}</span></div>
        <div class="dwe-items-setting-row"><span class="dwe-items-setting-label">Boxes in the party stash</span><span class="dwe-items-sizes" role="group" aria-label="Boxes in the party stash">${sizes('stash', stashSlots, stashSizes)}</span></div>
        <p class="dwe-item-meta">A box holds one kind of item, however many of it. A full pack takes no new kind until something is removed; making packs smaller never throws anything away.</p>` : '';
    return `<section class="dwe-setting dwe-items-setting">
        <h2 class="dwe-h2">Items</h2>
        <p class="dwe-setting-about">What the player characters carry: found, bought, used up and lost as the story goes.</p>
        <p class="dwe-setting-status${on ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="items-toggle">${on ? 'Switch off' : 'Switch on'}</button></div>${more}
    </section>`;
}
