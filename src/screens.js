/**
 * The screens, as HTML strings: Worlds > World > Campaign > Story.
 *
 * Pure: a route and the data in, markup out, so tests can check them
 * without a browser. Buttons carry data-action (and data-id where they
 * act on one item); src/app.js handles them.
 *
 * route: { level: 'worlds' }                      (drawn by src/worldScreens.js)
 *      | { level: 'world', worldId }
 *      | { level: 'campaign', worldId, campaignId }
 *      | { level: 'story', worldId, campaignId, storyId }                (its chapter list: src/chapterListScreens.js)
 *      | the Characters routes (src/characterListScreens.js, src/characterScreens.js) and the Lorebooks routes (src/lorebookScreens.js)
 *      | { level: 'settings' } for the list of Settings' sections, and { level: 'settings', section } for one section's page (src/settingsSections.js)
 *      | { level: 'prompt' }                      (the prompt viewer: src/promptViewScreens.js)
 *      | { level: 'notices' }                     (the notification log: src/noticeLogScreens.js)
 *      | { level: 'world-export', worldId } and { level: 'world-import' }   (src/worldFileScreens.js)
 * ui:    { adding: boolean, renaming: id|'', confirming: id|'', error: '' }
 */

import { displayName, findCampaign, findStory } from './model.js';
import { esc } from './html.js';
import { plural } from './words.js';
import { renderWorlds } from './worldScreens.js';
import { renderCharacterPage, renderStatList } from './characterScreens.js';
import { renderDesCopy, DES_COPY_LEVEL } from './desCopyScreens.js';
import { renderCharacterList } from './characterListScreens.js';
import { renderLoreScreen, renderLinks, LORE_LEVELS } from './lorebookScreens.js';
import { linkedAbove } from './lorebookLinks.js';
import { renderSettings } from './settingsScreens.js';
import { renderCampaignCards, campaignFormOpen } from './campaignScreens.js';
import { renderChapters, continueStrip } from './chapterListScreens.js';
import { renderAdopt, ADOPT_LEVEL } from './adoptScreens.js';
import { renderPromptView, PROMPT_LEVEL } from './promptViewScreens.js';
import { renderNoticeLog, NOTICES_LEVEL } from './noticeLogScreens.js';
import { renderQuests } from './questScreens.js';
import { renderIntros, renderNewStory, renderStoryIntro, introFormOpen } from './openingScreens.js';
import { renderWorldFile, WORLD_FILE_LEVELS } from './worldFileScreens.js';

export { esc };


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
        <div class="dwe-head-row">${BRAND}${crumbHtml}<button type="button" class="dwe-close" data-action="close" title="Back to the chat (Esc)" aria-label="Back to the chat">✕</button></div>
        <h1 class="dwe-title">${esc(title)}</h1>${sub ? `<p class="dwe-sub">${esc(sub)}</p>` : ''}
    </header>`;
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

export function renderWorld(world, ui, lore = null) {
    return `${header(displayName(world, 'Untitled world'), 'Campaigns in this world share its map, places and cast.', crumbs({}, world))}
        <main class="dwe-body">${campaignFormOpen(world, ui) ? '' : errorLine(ui)}${renderCampaignCards(world, ui)}<h2 class="dwe-h2">About this world</h2>${aboutBlock(world, ui, 'world')}${links(world, [], world, ui, lore)}</main>`;
}

/**
 * A campaign's screen: its stories, the form that makes and starts a new one, and its Scene Zero intros, the ways
 * a story in it can begin (src/openingScreens.js). `library` is the characters, for who can play a new story.
 */
export function renderCampaign(world, campaign, ui, lore = null, now = Date.now(), library = null) {
    const rows = campaign.stories.map(s => itemRow(s, ui, {
        name: displayName(s, 'Untitled story'),
        meta: plural(s.chapters.length, 'chapter'),
        open: { level: 'story', worldId: world.id, campaignId: campaign.id, storyId: s.id },
    }));
    return `${header(displayName(campaign, 'Untitled campaign'), 'A story keeps related chapters together, such as one character\'s run or one arc.', crumbs({}, world, campaign))}
        <main class="dwe-body">${introFormOpen(ui) ? '' : errorLine(ui)}${continueStrip(world, campaign, { now })}${aboutBlock(campaign, ui, 'campaign')}${links(world, [campaign.id], campaign, ui, lore)}<h2 class="dwe-h2">Stories</h2>${list(rows, 'No stories in this campaign yet.')}${renderNewStory(world, campaign, library, ui)}${renderIntros(campaign, ui)}</main>`;
}

/**
 * A story's screen. Its chapter list and the form that starts a chapter are
 * src/chapterListScreens.js; the chapters come before the lorebooks, since
 * they are what the screen is opened for.
 */
export function renderStory(world, campaign, story, ui, library = null, lore = null, now = Date.now(), quests = null) {
    return `${header(displayName(story, 'Untitled story'), '', crumbs({}, world, campaign, story))}
        <main class="dwe-body">${ui.starting || introFormOpen(ui) ? '' : errorLine(ui)}${aboutBlock(story, ui, 'story')}${renderStoryIntro(campaign, story, ui)}${renderChapters(world, campaign, story, ui, library, { errorLine, now })}${quests ? renderQuests(story, quests, { now }) : ''}${links(world, [campaign.id, story.id], story, ui, lore)}</main>`;
}

/**
 * The whole screen for a route. `world` is the loaded world for any level
 * below Worlds (null while it loads or when it can't be read).
 */
export function renderScreen(route, { worlds = [], world = null, library = null, ui = {}, desCopy = null, lore = null, settings = null, adopt = null, memory = null, quests = null, prompt = null, notices = null, worldFile = null, versions = null, roster = null, focus = null, now = Date.now() } = {}) {
    const u = { adding: false, renaming: '', confirming: '', error: '', ...ui };
    if (route.level === 'worlds') return renderWorlds(worlds, u, { tabs, header }, { focus, now });
    if (LORE_LEVELS.includes(route.level)) return renderLoreScreen(route, lore, u, { tabs, header, errorLine, crumbs: crumbList });
    if (route.level === 'settings') return renderSettings(settings, { tabs, header, crumbs: crumbList }, { route, memory, now });    // the list of sections, and the page of the one the route names
    if (route.level === ADOPT_LEVEL) return renderAdopt(adopt, { header, errorLine });
    if (route.level === PROMPT_LEVEL) return renderPromptView(prompt, { header, crumbs: crumbList });
    if (route.level === NOTICES_LEVEL) return renderNoticeLog(notices, { header, crumbs: crumbList });
    if (WORLD_FILE_LEVELS.includes(route.level)) return renderWorldFile(route, worldFile, { header, errorLine, crumbs: crumbList });
    if (route.level === DES_COPY_LEVEL) return renderDesCopy(desCopy, u, { header, errorLine, crumbs: crumbList });
    if (['characters', 'character', 'stats'].includes(route.level)) {
        if (!library) return `${header('Characters', '', tabs('characters'))}<main class="dwe-body">${u.error ? errorLine(u) : '<p class="dwe-empty">Loading…</p>'}</main>`;
        const parts = { tabs, header, errorLine, crumbs: crumbList, lore, versions, sending: settings ? settings.personality : null, voices: settings ? settings.voice || null : null, images: settings ? settings.images || null : null, memory, now };    // versions: the campaigns a character's version can be for (src/versionActions.js)
        if (route.level === 'characters') return renderCharacterList(library, u, parts, roster);
        if (route.level === 'stats') return renderStatList(library, route, u, parts);
        return renderCharacterPage(library, route, u, parts);
    }
    if (!world) {    // still loading, or its file can't be read: the way back to Worlds stays, so the screen is never a dead end
        return `${header('World', '', crumbList([{ label: 'Worlds', to: { level: 'worlds' } }, { label: 'World' }]))}<main class="dwe-body">${u.error ? errorLine(u) : '<p class="dwe-empty">Loading…</p>'}</main>`;
    }
    if (route.level === 'world') return renderWorld(world, u, lore);
    const campaign = findCampaign(world, route.campaignId);
    if (!campaign) return renderWorld(world, { ...u, error: 'That campaign is no longer in this world.' }, lore);
    if (route.level === 'campaign') return renderCampaign(world, campaign, u, lore, now, library);
    const story = findStory(campaign, route.storyId);
    if (!story) return renderCampaign(world, campaign, { ...u, error: 'That story is no longer in this campaign.' }, lore, now, library);
    return renderStory(world, campaign, story, u, library, lore, now, quests);
}
