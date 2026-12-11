/**
 * How a world looks on the Worlds screen: a sphere drawn from its kind
 * (planet, city, realm, land, station), its colours and its seed.
 *
 * Pure: a look in, markup out. Nothing here is a picture file; each kind
 * is drawn in code by its own module in src/orbs/. A sphere's colours are
 * the picture's own (each kind's sets, below), not the theme's; what
 * stands round it on the screen is styled by worlds.css from the theme.
 *
 * A drawing comes back in parts so that only cheap things ever move: the
 * parts that move are separate layers that slide, bob or fade as a whole
 * (worlds.css), and nothing inside a layer is redrawn while they do.
 */

import { WORLD_TYPES, DEFAULT_WORLD_TYPE, normalizeLook } from './model.js';
import { planet } from './orbs/planet.js';
import { city } from './orbs/city.js';
import { realm } from './orbs/realm.js';
import { land } from './orbs/land.js';
import { station } from './orbs/station.js';

/** The kinds, in the order they are offered. Each: { id, label, hint, colours: [{ id, label, swatch }], draw }. */
export const KINDS = Object.freeze([planet, city, realm, land, station]);

export const kindOf = (type) => KINDS.find(k => k.id === type) || KINDS.find(k => k.id === DEFAULT_WORLD_TYPE);

/** The set of colours a look is drawn in: the one it names, or one picked by its seed. */
export function coloursOf(look) {
    const kind = kindOf(look.type);
    return kind.colours.find(c => c.id === look.colours) || kind.colours[look.seed % kind.colours.length];
}

const svg = (cls, inner) => `<svg class="${cls}" viewBox="0 0 100 100" focusable="false">${inner}</svg>`;

/**
 * A world's sphere. `look` is { type, colours, seed } (a world or its index
 * entry will do). `uid` must differ between two spheres on one page, since
 * a drawing names its own gradients. Nothing in it moves unless it sits in
 * a slide of the Worlds row that worlds.css has switched on.
 */
export function orbHtml(look, { uid = 'o' } = {}) {
    const clean = normalizeLook(look, look && look.id);
    const kind = kindOf(clean.type);
    const art = kind.draw(coloursOf(clean), clean.seed, `dwe${uid}`);
    const { cx, cy, r } = art.ball;
    const classes = (move) => move.split(' ').map(m => `dwe-orb-${m}`).join(' ');
    const layers = art.layers.map(l => `<span class="dwe-orb-move ${classes(l.move)}" style="--dwe-orb-secs:${l.secs}s${l.wait ? `;--dwe-orb-wait:${l.wait}s` : ''}">${l.svg}</span>`).join('');
    return `<span class="dwe-orb dwe-orb-${kind.id}" aria-hidden="true" style="--dwe-orb-x:${cx - r}%;--dwe-orb-y:${cy - r}%;--dwe-orb-d:${r * 2}%">${
        svg('dwe-orb-back', art.back)
    }<span class="dwe-orb-ball"${art.tilt ? ` style="transform:rotate(${art.tilt}deg)"` : ''}>${svg('dwe-orb-scene', art.scene)}${layers}</span>${
        svg('dwe-orb-front', art.front)
    }</span>`;
}

/** The empty sphere a new world starts from: a glass ball with a plus in it, in the colour of the words round it. */
export function emptyOrbHtml() {
    return `<span class="dwe-orb dwe-orb-empty" aria-hidden="true"><svg class="dwe-orb-front" viewBox="0 0 100 100" focusable="false">
        <circle cx="50" cy="50" r="42" fill="currentColor" fill-opacity=".05" stroke="currentColor" stroke-opacity=".55" stroke-width="1.1" stroke-dasharray="3.2 3.2"/>
        <path d="M21 40A31 31 0 0 1 44 19" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M50 37v26M37 50h26" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
    </svg></span>`;
}

/** Every kind has a drawing, and nothing is drawn that isn't a kind (checked by the tests). */
export const kindsMatchModel = () => KINDS.length === WORLD_TYPES.length && WORLD_TYPES.every((t, i) => KINDS[i].id === t);
