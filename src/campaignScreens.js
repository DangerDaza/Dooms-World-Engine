/**
 * A world's campaigns as a row of tall cards: a symbol at the top, the
 * name under it, a short description, and what the campaign holds. Also
 * the form that makes or edits one, with the symbol picker.
 *
 * Pure markup, like src/screens.js: the world and the screen's state in, a
 * string out. src/campaignActions.js does what the buttons ask.
 *
 * ui.campaignForm: '' (the cards) | 'new' | a campaign's id (the form for it)
 * ui.confirming:   the id of a campaign whose deletion is being asked about
 * ui.draft:        { name, icon, about } as typed so far, when the form is drawn again
 */

import { displayName, findCampaign, MAX_NAME, MAX_ABOUT } from './model.js';
import { ICONS, iconOf, iconSvg } from './icons.js';
import { esc } from './html.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How much of a description a card is handed; the card itself shows a few lines of it. */
export const CARD_ABOUT = 280;

/** A description cut to a card's length at the end of a word, on one line. */
export function brief(about, max = CARD_ABOUT) {
    const flat = String(about || '').replace(/\s+/g, ' ').trim();
    if (flat.length <= max) return flat;
    const cut = flat.slice(0, max);
    const space = cut.lastIndexOf(' ');
    return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
}

/** What a campaign holds, as two counts. */
const holds = (campaign) => [plural(campaign.stories.length, 'story', 'stories'), plural(campaign.stories.reduce((n, s) => n + s.chapters.length, 0), 'chapter')];

/**
 * One card. The whole card opens the campaign; Edit sits over its corner as
 * a button of its own, always in sight (nothing here waits for a pointer to
 * hover). `dwe-item-open` is the class every list's "open this" button
 * carries, so one selector opens an item on any screen.
 */
function card(world, campaign) {
    const name = displayName(campaign, 'Untitled campaign');
    const to = { level: 'campaign', worldId: world.id, campaignId: campaign.id };
    return `<li class="dwe-ccard">
        <button type="button" class="dwe-ccard-open dwe-item-open" data-action="go" data-route="${esc(JSON.stringify(to))}">
            <span class="dwe-ccard-symbol">${iconSvg(campaign.icon)}</span>
            <span class="dwe-ccard-name">${esc(name)}</span>
            ${campaign.about ? `<span class="dwe-ccard-about">${esc(brief(campaign.about))}</span>` : '<span class="dwe-ccard-about dwe-ccard-about-none">No description yet.</span>'}
            <span class="dwe-ccard-meta"><span>${holds(campaign)[0]}</span><span class="dwe-ccard-dot"> · </span><span>${holds(campaign)[1]}</span></span>
        </button>
        <button type="button" class="dwe-ccard-edit" data-action="campaign-edit" data-id="${esc(campaign.id)}" aria-label="Edit ${esc(name)}">Edit</button>
    </li>`;
}

/** The last card: a new campaign. Read aloud it is "New campaign"; the plus is the picture. */
const NEW_CARD = `<li class="dwe-ccard dwe-ccard-new">
        <button type="button" class="dwe-ccard-add" data-action="campaign-new"><span class="dwe-ccard-symbol" aria-hidden="true">+</span> <span class="dwe-ccard-name">New campaign</span></button>
    </li>`;

/**
 * The symbols to choose from, as one group of choices: the arrow keys move
 * through them, and the name of the chosen one shows beside the heading.
 */
export function renderIconPicker(chosen, { name = 'icon', legend = 'Symbol' } = {}) {
    const on = iconOf(chosen).id;
    const picks = ICONS.map(i => `<label class="dwe-icon-pick" title="${esc(i.label)}"><input type="radio" name="${esc(name)}" value="${esc(i.id)}"${i.id === on ? ' checked' : ''}><span class="dwe-icon-face">${iconSvg(i.id)}</span><span class="dwe-icon-word">${esc(i.label)}</span></label>`).join('');
    return `<fieldset class="dwe-fieldset dwe-icon-picker"><legend>${esc(legend)}</legend><div class="dwe-icon-grid">${picks}</div></fieldset>`;
}

/** The form for a new campaign (`campaign` null) or an existing one. */
function form(campaign, ui) {
    const d = { name: campaign ? campaign.name : '', icon: campaign ? campaign.icon : '', about: campaign ? campaign.about : '', ...(ui.draft || {}) };
    const id = campaign ? ` data-id="${esc(campaign.id)}"` : '';
    const asking = campaign && ui.confirming === campaign.id;
    const shown = campaign ? displayName(campaign, 'Untitled campaign') : '';
    const inside = campaign && campaign.stories.length ? ` and everything in it (${holds(campaign).join(', ')})?` : '? It has no stories yet.';
    const actions = asking
        ? `<div class="dwe-actions" role="group" aria-label="Delete this campaign?">
            <span class="dwe-confirm">Delete "${esc(shown)}"${inside}</span>
            <button type="button" class="dwe-btn dwe-btn-danger" data-action="campaign-delete-yes"${id}>Delete</button>
            <button type="button" class="dwe-btn" data-action="campaign-delete-no">Keep</button>
        </div>`
        : `<div class="dwe-actions">
            <button type="submit" class="dwe-btn dwe-btn-main">${campaign ? 'Save' : 'Create'}</button>
            <button type="button" class="dwe-btn" data-action="campaign-cancel">Cancel</button>
            ${campaign ? `<span class="dwe-spacer"></span><button type="button" class="dwe-btn dwe-cform-delete" data-action="campaign-delete-ask"${id}>Delete campaign</button>` : ''}
        </div>`;
    // A new campaign starts in its name box. An existing one starts at the heading instead, so a phone doesn't put its
    // keyboard up over the symbols. The heading is inside the form, so Escape there closes the form like anywhere else in it.
    return `<form class="dwe-cform dwe-sheet" data-action="campaign-save"${id}>
        <h2 class="dwe-h2 dwe-cform-head"${campaign ? ' tabindex="-1" autofocus' : ''}>${campaign ? 'Edit campaign' : 'New campaign'}</h2>
        ${ui.error ? `<p class="dwe-error" role="alert">${esc(ui.error)}</p>` : ''}
        <label class="dwe-field"><span>Name</span><input class="dwe-input" name="name" maxlength="${MAX_NAME}" value="${esc(d.name)}" placeholder="${campaign ? 'Name' : 'Name of the new campaign'}"${campaign ? '' : ' autofocus'} required></label>
        ${renderIconPicker(d.icon)}
        <label class="dwe-field"><span>Description</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="about" maxlength="${MAX_ABOUT}" rows="4" placeholder="What this campaign is about. Its card shows the start of this, and the narrator is told all of it in every chapter.">${esc(d.about)}</textarea></label>
        ${actions}
    </form>`;
}

/** The campaign whose form is open, if one is. */
const editingOf = (world, ui) => (ui.campaignForm && ui.campaignForm !== 'new' ? findCampaign(world, ui.campaignForm) : null);

/** Whether the form is up in place of the cards. While it is, it shows the screen's error itself, beside what was typed. */
export const campaignFormOpen = (world, ui = {}) => ui.campaignForm === 'new' || !!editingOf(world, ui);

/** The "Campaigns" part of a world's screen: the cards, or the form while one is being made or edited. */
export function renderCampaignCards(world, ui = {}) {
    if (campaignFormOpen(world, ui)) return form(editingOf(world, ui), ui);
    return `<h2 class="dwe-h2">Campaigns</h2>
        ${world.campaigns.length ? '' : '<p class="dwe-empty">No campaigns in this world yet.</p>'}
        <ul class="dwe-ccards">${world.campaigns.map(c => card(world, c)).join('')}${NEW_CARD}</ul>`;
}
