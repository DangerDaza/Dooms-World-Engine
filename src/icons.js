/**
 * The symbols: small line drawings a campaign carries on its card.
 *
 * Every one was drawn for Dooms World Engine on a 24 by 24 grid. None is
 * taken from an icon set, so they are covered by this repository's own
 * licence and nothing else; keep it that way when adding one. A symbol is
 * drawn in the colour of the words round it (`currentColor`), so the theme
 * colours it.
 *
 * Pure: ids, names and markup. A saved record keeps only the id, so a
 * drawing can be redone here without touching anyone's files. Never reuse
 * or rename an id: a file that holds an id this list no longer has shows
 * the plain banner instead.
 */

import { esc } from './html.js';

const dot = (x, y, r = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;

const SWORD = '<path d="M20.5 3.5l-1 2.7-9.65 9.65-1.7-1.7L17.8 4.5z"/><path d="M6.7 12.7l4.6 4.6M8.6 15.4l-2.5 2.5"/><circle cx="5.1" cy="18.9" r="1.3"/>';

/** In the order the picker shows them: adventure first, then the dark, the everyday and the far future. */
export const ICONS = Object.freeze([
    { id: 'banner', label: 'Banner', body: '<path d="M6 3v18M6 4.5h12.5l-3 3.75 3 3.75H6"/>' },
    { id: 'sword', label: 'Sword', body: SWORD },
    { id: 'swords', label: 'Crossed swords', body: `${SWORD}<g transform="matrix(-1 0 0 1 24 0)">${SWORD}</g>` },
    { id: 'shield', label: 'Shield', body: '<path d="M12 3l7.5 2.5V11c0 4.6-3 8-7.5 10-4.5-2-7.5-5.4-7.5-10V5.5z"/><path d="M12 3.2v17.6M4.6 11h14.8"/>' },
    { id: 'bow', label: 'Bow', body: '<path d="M8 2.5c7.5 3.5 7.5 15.5 0 19zM4.5 12H21M18 9l3 3-3 3M2.5 9.8l2 2.2-2 2.2"/>' },
    { id: 'crown', label: 'Crown', body: '<path d="M4 8l4.2 4L12 5.5l3.8 6.5L20 8l-1.6 10.5H5.6z"/><path d="M5.9 15.5h12.2"/>' },
    { id: 'castle', label: 'Castle', body: '<path d="M3 21V7h2v2h2V7h2v4h6V7h2v2h2V7h2v14z"/><path d="M10 21v-4a2 2 0 0 1 4 0v4M6 13v2M18 13v2"/>' },
    { id: 'wand', label: 'Magic', body: '<path d="M4 20l9.5-9.5"/><path d="M16.5 3.5c.4 2.4 1.6 3.6 4 4-2.4.4-3.6 1.6-4 4-.4-2.4-1.6-3.6-4-4 2.4-.4 3.6-1.6 4-4z"/><path d="M7 4.5v3M5.5 6h3M19 15.5v3M17.5 17h3"/>' },
    { id: 'potion', label: 'Potion', body: `<path d="M9.5 3h5M10.5 3v5.2a6.5 6.5 0 1 0 3 0V3"/><path d="M5.7 13.3c2.1-1.3 4.2 1.3 6.3 0s4.2-1.3 6.3 0"/>${dot(10.4, 17, 0.8)}${dot(13.7, 16.2, 0.6)}` },
    { id: 'scroll', label: 'Scroll', body: '<rect x="3.5" y="3" width="17" height="3.6" rx="1.8"/><rect x="3.5" y="17.4" width="17" height="3.6" rx="1.8"/><path d="M6.5 6.6v10.8M17.5 6.6v10.8M9.5 10h5M9.5 13.5h5"/>' },
    { id: 'book', label: 'Book', body: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13"/>' },
    { id: 'quill', label: 'Quill', body: '<path d="M20.5 3.5C12.5 4 7.5 8.5 7 16c6.5-.5 12-4.5 13.5-12.5z"/><path d="M3.5 20.5l12-12"/>' },
    { id: 'chalice', label: 'Chalice', body: '<path d="M6.5 3.5h11V7a5.5 5.5 0 0 1-11 0z"/><path d="M12 12.5v5M7.5 20.5c0-1.7 2-3 4.5-3s4.5 1.3 4.5 3z"/>' },
    { id: 'gem', label: 'Gem', body: '<path d="M7 3.5h10l4.5 6L12 21 2.5 9.5z"/><path d="M2.5 9.5h19M9 9.5L12 21l3-11.5M7 3.5l2 6 3-6 3 6 2-6"/>' },
    { id: 'key', label: 'Key', body: '<circle cx="7.5" cy="12" r="4"/><path d="M11.5 12H21M17.5 12v3.5M20.5 12v2.5"/>' },
    { id: 'dice', label: 'Dice', body: '<path d="M12 2.4l8.31 4.8v9.6L12 21.6l-8.31-4.8V7.2z"/><path d="M12 7.8l4.4 7.4H7.6z"/><path d="M12 2.4v5.4M12 7.8l-8.31-.6M12 7.8l8.31-.6M7.6 15.2l-3.91-8M7.6 15.2l-3.91 1.6M7.6 15.2L12 21.6M16.4 15.2l3.91-8M16.4 15.2l3.91 1.6M16.4 15.2L12 21.6"/>' },
    { id: 'map', label: 'Map', body: '<path d="M3 6.5L9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>' },
    { id: 'compass', label: 'Compass', body: `<circle cx="12" cy="12" r="9"/><path d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z"/>${dot(12, 12, 0.8)}` },
    { id: 'tent', label: 'Camp', body: '<path d="M2.5 20h19M4.5 20L12 5.5 19.5 20M12 5.5v-2M12 12.5L9.2 20M12 12.5l2.8 7.5"/>' },
    { id: 'mountain', label: 'Mountain', body: '<path d="M2.5 19.5L9 6.5l3.6 7.2L15 10l6.5 9.5z"/><path d="M6.9 10.7L9 12.1l2.1-1.4"/>' },
    { id: 'tree', label: 'Forest', body: '<path d="M12 2.5l-4.5 6h2.4l-4.4 6h13l-4.4-6h2.4z"/><path d="M12 14.5V21"/>' },
    { id: 'paw', label: 'Paw', body: '<ellipse cx="6" cy="10.5" rx="1.6" ry="2.1"/><ellipse cx="9.7" cy="6.3" rx="1.6" ry="2.2"/><ellipse cx="14.3" cy="6.3" rx="1.6" ry="2.2"/><ellipse cx="18" cy="10.5" rx="1.6" ry="2.1"/><path d="M12 12.2c-3 0-5.6 2.9-5.6 5.3 0 1.6 1.2 2.7 2.7 2.7 1.2 0 1.9-.6 2.9-.6s1.7.6 2.9.6c1.5 0 2.7-1.1 2.7-2.7 0-2.4-2.6-5.3-5.6-5.3z"/>' },
    { id: 'claws', label: 'Claws', body: '<path d="M7.2 4c2.6 5.4 2.2 10-1.6 16 1.4-5.6 1.9-9.8 1.6-16zM12.4 3c2.6 5.4 2.2 12-1.6 18 1.4-5.6 1.9-11.8 1.6-18zM17.6 4c2.6 5.4 2.2 10-1.6 16 1.4-5.6 1.9-9.8 1.6-16z"/>' },
    { id: 'anchor', label: 'Anchor', body: '<circle cx="12" cy="5" r="2"/><path d="M12 7v13.5M8.5 10.5h7M5 13.5a7 7 0 0 0 14 0M3.4 15.2L5 13.5l1.7 1.6M17.3 15.1l1.7-1.6 1.6 1.7"/>' },
    { id: 'ship', label: 'Ship', body: '<path d="M3 15.5h18l-2.6 5H5.6z"/><path d="M12 3v12.5M12 4.5l6 8.5h-6M12 7.5L7 13h5"/>' },
    { id: 'flame', label: 'Fire', body: '<path d="M12 2.5c.6 3.6 5.5 6.1 5.5 11.5a5.5 5.5 0 0 1-11 0c0-2 .8-3.7 2-5 .2 1.6.9 2.6 2 3.1.2-3.6-.1-6.6 1.5-9.6z"/>' },
    { id: 'sun', label: 'Sun', body: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>' },
    { id: 'moon', label: 'Moon', body: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a8 8 0 0 0 10.5 10.5z"/><path d="M17.5 3.5v3M16 5h3"/>' },
    { id: 'star', label: 'Star', body: '<path d="M12 3l2.41 6.28 6.72.35-5.23 4.24 1.74 6.5L12 16.7l-5.64 3.67 1.74-6.5-5.23-4.24 6.72-.35z"/>' },
    { id: 'snow', label: 'Snow', body: '<path d="M12 2.5v19M9.06 3.92L12 5.8l2.94-1.88M14.94 20.08L12 18.2l-2.94 1.88M20.23 7.25L3.77 16.75M17.53 5.41l-.16 3.49 3.1 1.61M6.47 18.59l.16-3.49-3.1-1.61M20.23 16.75L3.77 7.25M20.47 13.49l-3.1 1.61.16 3.49M3.53 10.51l3.1-1.61-.16-3.49"/>' },
    { id: 'skull', label: 'Skull', body: '<path d="M12 3a7.5 7.5 0 0 0-7.5 7.5c0 2.6 1.2 4.6 3 5.8V19a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5v-2.7c1.8-1.2 3-3.2 3-5.8A7.5 7.5 0 0 0 12 3z"/><circle cx="9" cy="11.2" r="1.7"/><circle cx="15" cy="11.2" r="1.7"/><path d="M12 14.2l-.9 1.6h1.8zM10.5 18v2.5M13.5 18v2.5"/>' },
    { id: 'ghost', label: 'Ghost', body: `<path d="M5 21V11a7 7 0 0 1 14 0v10l-2.33-2-2.34 2L12 19l-2.33 2-2.34-2z"/>${dot(9.5, 11)}${dot(14.5, 11)}` },
    { id: 'grave', label: 'Grave', body: '<path d="M7 21V9a5 5 0 0 1 10 0v12M4 21h16M12 8.5v6M10 10.5h4"/>' },
    { id: 'candle', label: 'Candle', body: '<rect x="9" y="10.5" width="6" height="10.5" rx="1"/><path d="M12 10.5v-2M12 2.5c1.6 1.7 2.2 2.9 2.2 3.9a2.2 2.2 0 0 1-4.4 0c0-1 .6-2.2 2.2-3.9z"/>' },
    { id: 'drop', label: 'Drop', body: '<path d="M12 3c3.2 4.6 6 7.9 6 11.5a6 6 0 0 1-12 0C6 10.9 8.8 7.6 12 3z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>' },
    { id: 'eye', label: 'Eye', body: `<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>${dot(12, 12)}` },
    { id: 'mask', label: 'Mask', body: '<path d="M3 8c3-1.6 6-1.4 9 .6 3-2 6-2.2 9-.6 0 5-2.4 8.5-5.5 8.5-1.8 0-2.6-1.6-3.5-1.6s-1.7 1.6-3.5 1.6C5.4 16.5 3 13 3 8z"/><path d="M6.3 11.3c1.3-1 2.7-1 4 0-1.3 1-2.7 1-4 0zM13.7 11.3c1.3-1 2.7-1 4 0-1.3 1-2.7 1-4 0z"/>' },
    { id: 'magnifier', label: 'Magnifying glass', body: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3L21 21"/>' },
    { id: 'heart', label: 'Heart', body: '<path d="M12 20.5S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11.5-8.5 11.5z"/>' },
    { id: 'music', label: 'Music', body: '<path d="M9 18V5.5l10-2V16M9 9.5l10-2"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>' },
    { id: 'hourglass', label: 'Hourglass', body: '<path d="M6.5 3h11M6.5 21h11M8 3v3.2c0 2.6 4 3.6 4 5.8s-4 3.2-4 5.8V21M16 3v3.2c0 2.6-4 3.6-4 5.8s4 3.2 4 5.8V21M10.2 18.5h3.6"/>' },
    { id: 'briefcase', label: 'Briefcase', body: '<rect x="3" y="7" width="18" height="12.5" rx="2"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18M12 11.5v2"/>' },
    { id: 'city', label: 'City', body: '<path d="M2.5 21h19M4 21V11h4.5M8.5 21V4.5h7V21M15.5 21v-8.5H20V21M11 8h2M11 11.5h2M11 15h2"/>' },
    { id: 'crosshair', label: 'Crosshair', body: `<circle cx="12" cy="12" r="7.5"/><path d="M12 2v5.5M12 16.5V22M2 12h5.5M16.5 12H22"/>${dot(12, 12, 0.9)}` },
    { id: 'gear', label: 'Gear', body: '<path d="M10.32 5l.4-2.51h2.56l.4 2.51 2.08.86 2.06-1.49 1.81 1.81-1.49 2.06.86 2.08 2.51.4v2.56l-2.51.4-.86 2.08 1.49 2.06-1.81 1.81-2.06-1.49-2.08.86-.4 2.51h-2.56l-.4-2.51-2.08-.86-2.06 1.49-1.81-1.81 1.49-2.06L5 13.68l-2.51-.4v-2.56l2.51-.4.86-2.08-1.49-2.06 1.81-1.81 2.06 1.49z"/><circle cx="12" cy="12" r="3"/>' },
    { id: 'chip', label: 'Chip', body: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><rect x="10" y="10" width="4" height="4" rx=".5"/><path d="M9.5 3v3.5M14.5 3v3.5M9.5 17.5V21M14.5 17.5V21M3 9.5h3.5M3 14.5h3.5M17.5 9.5H21M17.5 14.5H21"/>' },
    { id: 'bolt', label: 'Lightning', body: '<path d="M13.5 2.5L5 13.5h6l-1 8 8.5-11h-6z"/>' },
    { id: 'atom', label: 'Atom', body: `<ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>${dot(12, 12, 1.2)}` },
    { id: 'radiation', label: 'Radiation', body: `<path d="M13.7 14.94l3.1 5.37a9.6 9.6 0 0 1-9.6 0l3.1-5.37a3.4 3.4 0 0 0 3.4 0zM8.6 12H2.4a9.6 9.6 0 0 1 4.8-8.31l3.1 5.37A3.4 3.4 0 0 0 8.6 12zM13.7 9.06l3.1-5.37A9.6 9.6 0 0 1 21.6 12h-6.2a3.4 3.4 0 0 0-1.7-2.94z"/>${dot(12, 12, 1.3)}` },
    { id: 'rocket', label: 'Rocket', body: '<path d="M12 2.5c3 2.6 4.5 6 4.5 9.5v4.5h-9V12c0-3.5 1.5-6.9 4.5-9.5z"/><circle cx="12" cy="9.5" r="1.8"/><path d="M7.5 12.5l-3 3.5v3.5l3-3M16.5 12.5l3 3.5v3.5l-3-3M10.3 19c.3 1.3.9 2.2 1.7 2.8.8-.6 1.4-1.5 1.7-2.8"/>' },
    { id: 'planet', label: 'Planet', body: '<circle cx="12" cy="12" r="5.5"/><path d="M15.09 7.45A10 3.6 -20 1 1 6.7 10.5"/>' },
    { id: 'saucer', label: 'Saucer', body: '<path d="M4 13.5c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z"/><path d="M8 10.9a4 4 0 0 1 8 0M8.5 18.5L7 21.5M12 19v2.5M15.5 18.5l1.5 3"/>' },
]);

/** What a record with no symbol picked shows. */
export const DEFAULT_ICON = 'banner';

const BY_ID = new Map(ICONS.map(i => [i.id, i]));

/** The symbol for an id; the plain banner for '' or an id this list doesn't have. */
export const iconOf = (id) => BY_ID.get(id) || BY_ID.get(DEFAULT_ICON);

/** A symbol as an inline drawing. It says nothing to a screen reader: the name beside it does. */
export function iconSvg(id, cls = 'dwe-icon') {
    return `<svg class="${esc(cls)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${iconOf(id).body}</svg>`;
}
