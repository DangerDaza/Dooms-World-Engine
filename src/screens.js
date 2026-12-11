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
 *      | the Characters routes (src/characterScreens.js) and the Lorebooks routes (src/lorebookScreens.js)
 *      | { level: 'settings' }
 * ui:    { adding: boolean, renaming: id|'', confirming: id|'', error: '' }
 */

import { displayName, findCampaign, findStory } from './model.js';
import { esc } from './html.js';
import { renderCharacterList, renderCharacterPage, renderStatList, renderImport } from './characterScreens.js';
import { renderLoreScreen, renderLinks, LORE_LEVELS } from './lorebookScreens.js';
import { linkedAbove } from './lorebookLinks.js';
import { renderSettings } from './settingsScreens.js';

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

/** The top-level tabs, in place of a breadcrumb on the top screens. */
function tabs(here) {
    const tab = (level, label) => (level === here
        ? `<span class="dwe-tab dwe-tab-here" aria-current="page">${label}</span>`
        : `<button type="button" class="dwe-tab" data-action="go" data-route="${esc(JSON.stringify({ level }))}">${label}</button>`);
    return `<nav class="dwe-tabs" aria-label="Sections">${tab('worlds', 'Worlds')}${tab('characters', 'Characters')}${tab('lorebooks', 'Lorebooks')}${tab('settings', 'Settings')}</nav>`;
}

/** How far along the build is, shown as a small tag beside the name. Empty for no tag. */
export const STAGE = 'Alpha';

/** The little world and the name at the start of the top bar; pressing it goes to Worlds. */
const BRAND = `<button type="button" class="dwe-brand" data-action="go" data-route="${esc(JSON.stringify({ level: 'worlds' }))}" title="All worlds"><span class="dwe-brand-mark" aria-hidden="true"></span><span class="dwe-brand-name">Dooms World Engine</span>${STAGE ? `<span class="dwe-brand-stage">${esc(STAGE)}</span>` : ''}</button>`;

function header(title, sub, crumbHtml) {
    return `<header class="dwe-head">
        <div class="dwe-head-row">${BRAND}${crumbHtml}<button type="button" class="dwe-close" data-action="close" title="Back to SillyTavern (Esc)" aria-label="Back to SillyTavern">✕</button></div>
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

/** A level's description: shown, or an edit box. It is what the narrator is told about this level. */
function aboutBlock(rec, ui, what) {
    if (ui.editingAbout) {
        return `<form class="dwe-about dwe-add-form" data-action="about-save">
            <textarea class="dwe-input dwe-textarea" name="about" maxlength="2000" rows="6" autofocus placeholder="What the narrator should know about this ${esc(what)}.">${esc(rec.about)}</textarea>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><button type="button" class="dwe-btn" data-action="about-cancel">Cancel</button></div>
        </form>`;
    }
    return `<section class="dwe-about">
        ${rec.about ? `<p class="dwe-about-text">${esc(rec.about)}</p>` : `<p class="dwe-empty">No description yet. The narrator is told this ${esc(what)}'s description in every chapter.</p>`}
        <button type="button" class="dwe-btn" data-action="about-open">${rec.about ? 'Edit description' : 'Add description'}</button>
    </section>`;
}

/** The "Lorebooks" block of a world ([]), campaign ([id]) or story ([id, id]); nothing when there is no lorebook library to show. */
const links = (world, path, rec, ui, lore) => (lore ? renderLinks({ ids: rec.lorebooks || [], above: linkedAbove(world, path), lore, ui, what: ['world', 'campaign', 'story'][path.length] }) : '');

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

export function renderWorld(world, ui, lore = null) {
    const rows = world.campaigns.map(c => {
        const chapters = c.stories.reduce((n, s) => n + s.chapters.length, 0);
        return itemRow(c, ui, {
            name: displayName(c, 'Untitled campaign'),
            meta: `${plural(c.stories.length, 'story', 'stories')} · ${plural(chapters, 'chapter')}`,
            open: { level: 'campaign', worldId: world.id, campaignId: c.id },
        });
    });
    return `${header(displayName(world, 'Untitled world'), 'Campaigns in this world share its map, places and cast.', crumbs({}, world))}
        <main class="dwe-body">${errorLine(ui)}${aboutBlock(world, ui, 'world')}${links(world, [], world, ui, lore)}<h2 class="dwe-h2">Campaigns</h2>${list(rows, 'No campaigns in this world yet.')}${addRow(ui, 'campaign')}</main>`;
}

export function renderCampaign(world, campaign, ui, lore = null) {
    const rows = campaign.stories.map(s => itemRow(s, ui, {
        name: displayName(s, 'Untitled story'),
        meta: plural(s.chapters.length, 'chapter'),
        open: { level: 'story', worldId: world.id, campaignId: campaign.id, storyId: s.id },
    }));
    return `${header(displayName(campaign, 'Untitled campaign'), 'A story keeps related chapters together, such as one character\'s run or one arc.', crumbs({}, world, campaign))}
        <main class="dwe-body">${errorLine(ui)}${aboutBlock(campaign, ui, 'campaign')}${links(world, [campaign.id], campaign, ui, lore)}<h2 class="dwe-h2">Stories</h2>${list(rows, 'No stories in this campaign yet.')}${addRow(ui, 'story')}</main>`;
}

function startForm(world, story, library, ui) {
    const players = (library ? library.characters : []).filter(c => c.kind === 'player');
    if (!library) return '<p class="dwe-empty">Loading characters…</p>';
    if (!players.length) {
        return `<div class="dwe-start"><p class="dwe-empty">A chapter needs at least one player character. Make one in the Characters tab and set its kind to "Player character".</p>
            <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${esc(JSON.stringify({ level: 'characters' }))}">Go to Characters</button><button type="button" class="dwe-btn" data-action="start-cancel">Cancel</button></div></div>`;
    }
    const d = { title: '', players: players.length === 1 ? [players[0].id] : [], openingId: 'new', opening: '', keepOpening: false, ...(ui.draft || {}) };
    const on = (yes) => (yes ? ' checked' : '');
    const pick = players.map(c => `<label class="dwe-check"><input type="checkbox" name="players" value="${esc(c.id)}"${on(d.players.includes(c.id))}> ${esc(c.name || 'Unnamed')}</label>`).join('');
    const saved = world.openings.map(o => `<label class="dwe-check dwe-opening"><input type="radio" name="openingId" value="${esc(o.id)}"${on(d.openingId === o.id)}>
        <span><strong>${esc(o.title || 'Saved opening')}</strong><span class="dwe-item-meta">${esc(o.text.slice(0, 140))}${o.text.length > 140 ? '…' : ''}</span></span></label>`).join('');
    return `<form class="dwe-start dwe-sheet" data-action="chapter-start">${errorLine(ui)}
        <label class="dwe-field"><span>Chapter title</span><input class="dwe-input" name="title" maxlength="80" placeholder="Chapter ${story.chapters.length + 1}" value="${esc(d.title)}" autofocus></label>
        <fieldset class="dwe-fieldset"><legend>Who is playing</legend><div class="dwe-checks">${pick}</div></fieldset>
        <fieldset class="dwe-fieldset"><legend>Opening</legend>
            ${saved ? `<div class="dwe-checks dwe-openings"><label class="dwe-check"><input type="radio" name="openingId" value="new"${on(d.openingId === 'new' || !world.openings.some(o => o.id === d.openingId))}> Write a new one</label>${saved}</div>` : '<input type="hidden" name="openingId" value="new">'}
            <textarea class="dwe-input dwe-textarea" name="opening" maxlength="6000" rows="6" placeholder="How the chapter begins. The narrator's first message.">${esc(d.opening)}</textarea>
            <label class="dwe-check"><input type="checkbox" name="keepOpening"${on(d.keepOpening)}> Save this opening to reuse in this world</label>
            <p class="dwe-item-meta">An opening generator comes later.</p>
        </fieldset>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main"${ui.busy ? ' disabled' : ''}>Start chapter</button><button type="button" class="dwe-btn" data-action="start-cancel">Cancel</button>
        ${ui.busy ? '<span class="dwe-item-meta" role="status">Starting…</span>' : ''}</div>
    </form>`;
}

export function renderStory(world, campaign, story, ui, library = null, lore = null) {
    const names = (ids) => ids.map(id => ((library && library.characters.find(c => c.id === id)) || {}).name).filter(Boolean);
    const rows = story.chapters.map((ch, i) => `<li class="dwe-item"><button type="button" class="dwe-item-open" data-action="chapter-enter" data-id="${esc(ch.id)}">
        <span class="dwe-item-name">${esc(ch.title || `Chapter ${i + 1}`)}</span>
        <span class="dwe-item-meta">${esc([ch.status === 'ended' ? 'Ended' : 'Open', names(ch.players).length ? `played as ${names(ch.players).join(', ')}` : ''].filter(Boolean).join(' · '))}</span>
    </button></li>`);
    return `${header(displayName(story, 'Untitled story'), '', crumbs({}, world, campaign, story))}
        <main class="dwe-body">${ui.starting ? '' : errorLine(ui)}${aboutBlock(story, ui, 'story')}${links(world, [campaign.id, story.id], story, ui, lore)}<h2 class="dwe-h2">Chapters</h2>${list(rows, 'No chapters yet.')}
        ${ui.starting ? startForm(world, story, library, ui) : '<button type="button" class="dwe-add" data-action="start-open">+ Start chapter</button>'}</main>`;
}

/**
 * The whole screen for a route. `world` is the loaded world for any level
 * below Worlds (null while it loads or when it can't be read).
 */
export function renderScreen(route, { worlds = [], world = null, library = null, ui = {}, importState = null, lore = null, settings = null, now = Date.now() } = {}) {
    const u = { adding: false, renaming: '', confirming: '', error: '', ...ui };
    if (route.level === 'worlds') return renderWorlds(worlds, u, now);
    if (LORE_LEVELS.includes(route.level)) return renderLoreScreen(route, lore, u, { tabs, header, errorLine, crumbs: crumbList });
    if (route.level === 'settings') return renderSettings(settings, { tabs, header });
    if (['characters', 'character', 'stats', 'import'].includes(route.level)) {
        if (!library) return `${header('Characters', '', tabs('characters'))}<main class="dwe-body">${u.error ? errorLine(u) : '<p class="dwe-empty">Loading…</p>'}</main>`;
        const parts = { tabs, header, errorLine, crumbs: crumbList, lore };
        if (route.level === 'characters') return renderCharacterList(library, u, parts);
        if (route.level === 'stats') return renderStatList(library, route, u, parts);
        if (route.level === 'import') return renderImport(importState, u, parts);
        return renderCharacterPage(library, route, u, parts);
    }
    if (!world) {
        return `${header('World', '', crumbs({}))}<main class="dwe-body">${u.error ? errorLine(u) : '<p class="dwe-empty">Loading…</p>'}</main>`;
    }
    if (route.level === 'world') return renderWorld(world, u, lore);
    const campaign = findCampaign(world, route.campaignId);
    if (!campaign) return renderWorld(world, { ...u, error: 'That campaign is no longer in this world.' }, lore);
    if (route.level === 'campaign') return renderCampaign(world, campaign, u, lore);
    const story = findStory(campaign, route.storyId);
    if (!story) return renderCampaign(world, campaign, { ...u, error: 'That story is no longer in this campaign.' }, lore);
    return renderStory(world, campaign, story, u, library, lore);
}
