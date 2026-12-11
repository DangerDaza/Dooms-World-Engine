/**
 * The screens, as HTML strings: Worlds > World > Campaign > Story.
 *
 * Pure: a route and the data in, markup out, so tests can check them
 * without a browser. Buttons carry data-action (and data-id where they
 * act on one item); src/app.js handles them.
 *
 * route: { level: 'worlds' }
 *      | { level: 'world', worldId }
 *      | { level: 'campaign', worldId, campaignId }
 *      | { level: 'story', worldId, campaignId, storyId }
 * ui:    { adding: boolean, renaming: id|'', confirming: id|'', error: '' }
 */

import { displayName, findCampaign, findStory } from './model.js';
import { esc } from './html.js';
import { renderCharacterList, renderCharacterPage } from './characterScreens.js';

export { esc };

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function when(ms, now) {
    if (!ms) return '';
    const days = Math.floor((now - ms) / 86400000);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 30) return `${days} days ago`;
    return new Date(ms).toLocaleDateString();
}

/** A breadcrumb from [{ label, to }]; the last part is where you are. */
function crumbList(parts) {
    return `<nav class="dwe-crumbs" aria-label="Where you are">${parts.map((p, i) => (i === parts.length - 1
        ? `<span class="dwe-crumb dwe-crumb-here" aria-current="page">${esc(p.label)}</span>`
        : `<button type="button" class="dwe-crumb" data-action="go" data-route="${esc(JSON.stringify(p.to))}">${esc(p.label)}</button><span class="dwe-crumb-sep" aria-hidden="true">›</span>`)).join('')}</nav>`;
}

function crumbs(route, world, campaign, story) {
    const parts = [{ label: 'Worlds', to: { level: 'worlds' } }];
    if (world) parts.push({ label: displayName(world, 'Untitled world'), to: { level: 'world', worldId: world.id } });
    if (campaign) parts.push({ label: displayName(campaign, 'Untitled campaign'), to: { level: 'campaign', worldId: world.id, campaignId: campaign.id } });
    if (story) parts.push({ label: displayName(story, 'Untitled story'), to: { level: 'story', worldId: world.id, campaignId: campaign.id, storyId: story.id } });
    return crumbList(parts);
}

/** The two top-level tabs, in place of a breadcrumb on the top screens. */
function tabs(here) {
    const tab = (level, label) => (level === here
        ? `<span class="dwe-tab dwe-tab-here" aria-current="page">${label}</span>`
        : `<button type="button" class="dwe-tab" data-action="go" data-route="${esc(JSON.stringify({ level }))}">${label}</button>`);
    return `<nav class="dwe-tabs" aria-label="Sections">${tab('worlds', 'Worlds')}${tab('characters', 'Characters')}</nav>`;
}

function header(title, sub, crumbHtml) {
    return `<header class="dwe-head">
        <div class="dwe-head-row">${crumbHtml}<button type="button" class="dwe-close" data-action="close" title="Back to SillyTavern (Esc)" aria-label="Back to SillyTavern">✕</button></div>
        <h1 class="dwe-title">${esc(title)}</h1>${sub ? `<p class="dwe-sub">${esc(sub)}</p>` : ''}
    </header>`;
}

function addRow(ui, kind) {
    if (!ui.adding) return `<button type="button" class="dwe-add" data-action="add-open">+ New ${esc(kind)}</button>`;
    return `<form class="dwe-add-form" data-action="add-save">
        <input class="dwe-input" name="name" maxlength="80" placeholder="Name of the new ${esc(kind)}" autofocus required>
        <button type="submit" class="dwe-btn dwe-btn-main">Create</button>
        <button type="button" class="dwe-btn" data-action="add-cancel">Cancel</button>
    </form>`;
}

/** One row of a list: open it, rename it, delete it (asked twice). */
function itemRow(item, ui, { name, meta, open, canDelete = true }) {
    if (ui.renaming === item.id) {
        return `<li class="dwe-item"><form class="dwe-add-form" data-action="rename-save" data-id="${esc(item.id)}">
            <input class="dwe-input" name="name" maxlength="80" value="${esc(name)}" autofocus required>
            <button type="submit" class="dwe-btn dwe-btn-main">Save</button>
            <button type="button" class="dwe-btn" data-action="rename-cancel">Cancel</button>
        </form></li>`;
    }
    const tools = ui.confirming === item.id
        ? `<span class="dwe-confirm">Delete "${esc(name)}" and everything in it?</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="delete-yes" data-id="${esc(item.id)}">Delete</button>
           <button type="button" class="dwe-btn" data-action="delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="rename-open" data-id="${esc(item.id)}">Rename</button>
           ${canDelete ? `<button type="button" class="dwe-btn" data-action="delete-ask" data-id="${esc(item.id)}">Delete</button>` : ''}`;
    return `<li class="dwe-item">
        <button type="button" class="dwe-item-open" data-action="go" data-route="${esc(JSON.stringify(open))}">
            <span class="dwe-item-name">${esc(name)}</span><span class="dwe-item-meta">${esc(meta)}</span>
        </button>
        <span class="dwe-item-tools">${tools}</span>
    </li>`;
}

const list = (rows, empty) => (rows.length ? `<ul class="dwe-list">${rows.join('')}</ul>` : `<p class="dwe-empty">${esc(empty)}</p>`);
const errorLine = (ui) => (ui.error ? `<p class="dwe-error" role="alert">${esc(ui.error)}</p>` : '');

export function renderWorlds(worlds, ui, now = Date.now()) {
    const rows = worlds.map(w => itemRow(w, ui, {
        name: displayName(w, 'Untitled world'),
        meta: [plural(w.campaigns, 'campaign'), plural(w.stories, 'story', 'stories'), plural(w.chapters, 'chapter'), when(w.updatedAt, now) && `changed ${when(w.updatedAt, now)}`].filter(Boolean).join(' · '),
        open: { level: 'world', worldId: w.id },
    }));
    return `${header('Worlds', 'Each world holds its campaigns, their stories and their chapters.', tabs('worlds'))}
        <main class="dwe-body">${errorLine(ui)}${list(rows, 'No worlds yet. Make your first one.')}${addRow(ui, 'world')}</main>`;
}

export function renderWorld(world, ui) {
    const rows = world.campaigns.map(c => {
        const chapters = c.stories.reduce((n, s) => n + s.chapters.length, 0);
        return itemRow(c, ui, {
            name: displayName(c, 'Untitled campaign'),
            meta: `${plural(c.stories.length, 'story', 'stories')} · ${plural(chapters, 'chapter')}`,
            open: { level: 'campaign', worldId: world.id, campaignId: c.id },
        });
    });
    return `${header(displayName(world, 'Untitled world'), 'Campaigns in this world share its map, places and cast.', crumbs({}, world))}
        <main class="dwe-body">${errorLine(ui)}<h2 class="dwe-h2">Campaigns</h2>${list(rows, 'No campaigns in this world yet.')}${addRow(ui, 'campaign')}</main>`;
}

export function renderCampaign(world, campaign, ui) {
    const rows = campaign.stories.map(s => itemRow(s, ui, {
        name: displayName(s, 'Untitled story'),
        meta: plural(s.chapters.length, 'chapter'),
        open: { level: 'story', worldId: world.id, campaignId: campaign.id, storyId: s.id },
    }));
    return `${header(displayName(campaign, 'Untitled campaign'), 'A story keeps related chapters together, such as one character\'s run or one arc.', crumbs({}, world, campaign))}
        <main class="dwe-body">${errorLine(ui)}<h2 class="dwe-h2">Stories</h2>${list(rows, 'No stories in this campaign yet.')}${addRow(ui, 'story')}</main>`;
}

export function renderStory(world, campaign, story, ui) {
    const rows = story.chapters.map((ch, i) => `<li class="dwe-item"><span class="dwe-item-open dwe-item-static">
        <span class="dwe-item-name">${esc(ch.title || `Chapter ${i + 1}`)}</span>
        <span class="dwe-item-meta">${esc([ch.status === 'ended' ? 'Ended' : 'Open', ch.players.length ? `played as ${ch.players.join(', ')}` : ''].filter(Boolean).join(' · '))}</span>
    </span></li>`);
    return `${header(displayName(story, 'Untitled story'), '', crumbs({}, world, campaign, story))}
        <main class="dwe-body">${errorLine(ui)}<h2 class="dwe-h2">Chapters</h2>${list(rows, 'No chapters yet.')}
        <button type="button" class="dwe-add" disabled title="Coming in step 2">+ Start chapter (coming next)</button></main>`;
}

/**
 * The whole screen for a route. `world` is the loaded world for any level
 * below Worlds (null while it loads or when it can't be read).
 */
export function renderScreen(route, { worlds = [], world = null, library = null, ui = {}, now = Date.now() } = {}) {
    const u = { adding: false, renaming: '', confirming: '', error: '', ...ui };
    if (route.level === 'worlds') return renderWorlds(worlds, u, now);
    if (route.level === 'characters' || route.level === 'character') {
        if (!library) return `${header('Characters', '', tabs('characters'))}<main class="dwe-body">${u.error ? errorLine(u) : '<p class="dwe-empty">Loading…</p>'}</main>`;
        const parts = { tabs, header, addRow, errorLine, crumbs: crumbList };
        return route.level === 'characters' ? renderCharacterList(library, u, parts) : renderCharacterPage(library, route.characterId, u, parts);
    }
    if (!world) {
        return `${header('World', '', crumbs({}))}<main class="dwe-body">${u.error ? errorLine(u) : '<p class="dwe-empty">Loading…</p>'}</main>`;
    }
    if (route.level === 'world') return renderWorld(world, u);
    const campaign = findCampaign(world, route.campaignId);
    if (!campaign) return renderWorld(world, { ...u, error: 'That campaign is no longer in this world.' });
    if (route.level === 'campaign') return renderCampaign(world, campaign, u);
    const story = findStory(campaign, route.storyId);
    if (!story) return renderCampaign(world, campaign, { ...u, error: 'That story is no longer in this campaign.' });
    return renderStory(world, campaign, story, u);
}
