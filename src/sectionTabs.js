/**
 * The four sections (Worlds, Characters, Lorebooks, Settings) as tabs.
 *
 * On a wide screen they are the tabs in the top bar of each section's front
 * screen. On a phone the same tabs are a bar along the bottom, each with its
 * symbol, and they stay there on the deeper screens too, so a section is
 * always one press away (style.css places them; this file only draws them).
 *
 * Pure: a level in, markup out. The symbols were drawn for this project on a
 * 24 by 24 grid, in the colour of the words round them, like every other
 * symbol here (src/icons.js says why none may come from an icon set).
 */

import { esc } from './html.js';

const symbol = (body) => `<svg class="dwe-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

/** The sections, in the order the tabs show them. `levels` are the screens that belong to each. */
export const SECTION_TABS = Object.freeze([
    {
        level: 'worlds',
        label: 'Worlds',
        levels: ['worlds', 'world', 'campaign', 'story', 'world-export', 'world-import'],
        icon: symbol('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.5 2.3 3.75 5.1 3.75 8.5S14.5 18.2 12 20.5c-2.5-2.3-3.75-5.1-3.75-8.5S9.5 5.8 12 3.5z"/>'),
    },
    {
        level: 'characters',
        label: 'Characters',
        levels: ['characters', 'character', 'stats'],
        icon: symbol('<circle cx="12" cy="8.25" r="3.75"/><path d="M4.5 20c.6-3.9 3.5-6 7.5-6s6.9 2.1 7.5 6"/>'),
    },
    {
        level: 'lorebooks',
        label: 'Lorebooks',
        levels: ['lorebooks', 'lorebook', 'lore-entry', 'lore-import'],
        icon: symbol('<path d="M12 6.75v12.75"/><path d="M12 6.75c-1.7-1.4-4.2-2-7.5-1.85v12.75c3.3-.15 5.8.45 7.5 1.85 1.7-1.4 4.2-2 7.5-1.85V4.9c-3.3-.15-5.8.45-7.5 1.85z"/>'),
    },
    {
        level: 'settings',
        label: 'Settings',
        levels: ['settings'],
        icon: symbol('<path d="M4.5 7h8.75M17.75 7h1.75M4.5 12h2.75M11.75 12h7.75M4.5 17h9.75M18.75 17h.75"/><circle cx="15.5" cy="7" r="2.25"/><circle cx="9.5" cy="12" r="2.25"/><circle cx="16.5" cy="17" r="2.25"/>'),
    },
]);

/** The section a screen belongs to (its tab's level), or '' for a screen that is under none, such as the prompt viewer. */
export function sectionOf(level) {
    const found = SECTION_TABS.find(s => s.levels.includes(level));
    return found ? found.level : '';
}

const route = (level) => esc(JSON.stringify({ level }));
const face = (s) => `${s.icon}<span class="dwe-tab-label">${s.label}</span>`;

/** The tabs for a section's front screen: the one that is up can't be pressed. */
export function sectionTabs(here) {
    const tab = (s) => (s.level === here
        ? `<span class="dwe-tab dwe-tab-here" aria-current="page">${face(s)}</span>`
        : `<button type="button" class="dwe-tab" data-action="go" data-route="${route(s.level)}">${face(s)}</button>`);
    return `<nav class="dwe-tabs" aria-label="Sections">${SECTION_TABS.map(tab).join('')}</nav>`;
}

/**
 * The same tabs for a deeper screen, which shows crumbs in its top bar: only a phone shows these, as its bottom bar.
 * The section the screen is in is marked, and can still be pressed: it leads to that section's front screen.
 */
export function footTabs(level) {
    const inside = sectionOf(level);
    const tab = (s) => `<button type="button" class="dwe-tab${s.level === inside ? ' dwe-tab-in' : ''}" data-action="go" data-route="${route(s.level)}"${s.level === inside ? ' aria-current="true"' : ''}>${face(s)}</button>`;
    return `<nav class="dwe-tabs dwe-tabs-foot" aria-label="Sections">${SECTION_TABS.map(tab).join('')}</nav>`;
}
