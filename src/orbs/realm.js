/**
 * A realm: a crystal ball on a cradle, with an island adrift in it under
 * strange lights. Pure: colours and a seed in, SVG text out.
 */

import { f, dice, between, dots, rounded, BALL, glass, halo, floorShadow, strip, sheet } from './draw.js';

const COLOURS = [
    { id: 'arcane', label: 'Arcane', swatch: ['#7b4ce0', '#39e0c8'], sky: ['#0c0628', '#3a1a78'], glow: '#8f6bff', a: '#39e0c8', b: '#c77bff', grass: '#4fae7a', rock: ['#5a4a7a', '#2a2140'], tree: '#2f8f6a', stone: '#cfc6ee', light: '#ffe08a', fall: '#bfeaff', metal: ['#f0d488', '#8a6a25'] },
    { id: 'fae', label: 'Fae', swatch: ['#2fa86a', '#ffd76a'], sky: ['#04160f', '#0f4a3a'], glow: '#5fe0a0', a: '#ffd76a', b: '#7dffb8', grass: '#6fca5a', rock: ['#5a4a35', '#2a2118'], tree: '#2f8a3f', stone: '#f0e6c8', light: '#fff0a0', fall: '#c8fff0', metal: ['#f0d488', '#8a6a25'] },
    { id: 'dawn', label: 'Dawn', swatch: ['#ff9a8a', '#ffd9a0'], sky: ['#3a2a6a', '#ff9a8a'], glow: '#ffc9a0', a: '#fff0c0', b: '#ffb0c8', grass: '#8fca7a', rock: ['#8a6a6a', '#4a3540'], tree: '#4f9a6a', stone: '#fff4e6', light: '#ffe9a0', fall: '#e6f6ff', metal: ['#f6dfa0', '#a07a3a'] },
    { id: 'infernal', label: 'Infernal', swatch: ['#ff5a2a', '#3a0a0a'], sky: ['#120404', '#5a0f0a'], glow: '#ff5a2a', a: '#ff8a3a', b: '#ff3a3a', grass: '#3a2a2a', rock: ['#2a1c1c', '#0e0808'], tree: '#1a1010', stone: '#1c1414', light: '#ffb03a', fall: '#ff7a2a', metal: ['#8a8a96', '#2a2a32'], bare: true },
    { id: 'frost', label: 'Frost', swatch: ['#bfe6ff', '#6f8fe0'], sky: ['#081430', '#3a5fa8'], glow: '#a0d0ff', a: '#dff6ff', b: '#9fb8ff', grass: '#f0f8ff', rock: ['#8fa6c8', '#405a80'], tree: '#cfe6f6', stone: '#f6fbff', light: '#fff0c0', fall: '#e6f6ff', metal: ['#e6eef6', '#7a8a9a'] },
    { id: 'shadow', label: 'Shadow', swatch: ['#6a6a8a', '#d8d8e6'], sky: ['#08080e', '#2a2a40'], glow: '#9a9ac0', a: '#d8d8e6', b: '#8a8ab0', grass: '#4a4a5a', rock: ['#3a3a48', '#16161e'], tree: '#22222c', stone: '#2c2c38', light: '#e6e6ff', fall: '#c0c0d8', metal: ['#b0b0c0', '#40404c'], bare: true },
];

const TOP = 56;    // the height of the island's grass, in the ball's own 0 to 100

/** A ribbon of light across the sky: wavy along its top, fading downwards. */
function ribbon(roll, uid, n, colour, y) {
    let top = `M-4 ${f(y)}`;
    for (let x = 0; x <= 104; x += 13) top += `Q${f(x + 6.5)} ${f(y + between(roll, -7, 7))} ${f(x + 13)} ${f(y + between(roll, -3, 3))}`;
    return `<defs><linearGradient id="${uid}rb${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colour}" stop-opacity="0"/><stop offset=".22" stop-color="${colour}" stop-opacity=".55"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></linearGradient></defs><path d="${top}V${f(y + 30)}H-4Z" fill="url(#${uid}rb${n})"/>`;
}

function tree(roll, x, pal) {
    const h = between(roll, 5, 8.5);
    if (pal.bare) return `<path d="M${f(x)} ${TOP + 0.5}v${f(-h)}M${f(x)} ${f(TOP - h * 0.55)}l${f(-h * 0.3)} ${f(-h * 0.28)}M${f(x)} ${f(TOP - h * 0.7)}l${f(h * 0.3)} ${f(-h * 0.25)}" stroke="${pal.tree}" stroke-width=".7" fill="none" stroke-linecap="round"/>`;
    return `<path d="M${f(x)} ${TOP + 0.5}v${f(-h * 0.45)}" stroke="${pal.rock[1]}" stroke-width=".8"/><path d="M${f(x - h * 0.34)} ${f(TOP - h * 0.3)}L${f(x)} ${f(TOP - h)}L${f(x + h * 0.34)} ${f(TOP - h * 0.3)}Z" fill="${pal.tree}"/>`;
}

export const realm = {
    id: 'realm',
    label: 'Realm',
    hint: 'A place of magic, apart from any world.',
    colours: COLOURS,

    draw(pal, seed, uid) {
        const roll = dice(seed);
        const ball = BALL.stood;
        const { cx, cy, r } = ball;

        // The sky: far stars that stay put, a few bright ones that twinkle, and ribbons of light that sway.
        const far = [];
        for (let i = 0; i < 34; i++) far.push([between(roll, 3, 97), between(roll, 3, 70), between(roll, 0.2, 0.45)]);
        const bright = [];
        for (let i = 0; i < 9; i++) bright.push([between(roll, 8, 92), between(roll, 6, 46), between(roll, 0.5, 0.85)]);
        const scene = `<defs>
            <linearGradient id="${uid}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.sky[0]}"/><stop offset="1" stop-color="${pal.sky[1]}"/></linearGradient>
            <radialGradient id="${uid}gw"><stop offset="0" stop-color="${pal.glow}" stop-opacity=".6"/><stop offset="1" stop-color="${pal.glow}" stop-opacity="0"/></radialGradient>
        </defs>
        <rect width="100" height="100" fill="url(#${uid}sk)"/><circle cx="50" cy="50" r="36" fill="url(#${uid}gw)"/>
        <path d="${dots(far)}" fill="#ffffff" opacity=".7"/>`;

        // The island: a slab of grass on rock that tapers to a point, with a tower, trees and a fall of water off one edge.
        const left = between(roll, 20, 26);
        const right = between(roll, 74, 80);
        const tip = between(roll, 44, 56);
        const depth = between(roll, 84, 90);
        const under = [[left, TOP], [left + 5, TOP + 9], [tip - 12, TOP + 13], [tip - 5, depth - 6], [tip, depth], [tip + 6, depth - 9], [tip + 14, TOP + 15], [right - 4, TOP + 8], [right, TOP]];
        const rock = `M${under.map(p => `${f(p[0])} ${f(p[1])}`).join('L')}Z`;
        const facets = `<path d="M${f(left + 5)} ${TOP + 9}L${f(tip - 12)} ${TOP + 13}L${f(tip - 5)} ${f(depth - 6)}L${f(tip - 2)} ${TOP + 3}Z" fill="#000000" opacity=".22"/><path d="M${f(tip + 6)} ${f(depth - 9)}L${f(tip + 14)} ${TOP + 15}L${f(tip + 9)} ${TOP + 3}Z" fill="#ffffff" opacity=".08"/>`;
        const grass = rounded([[left - 1, TOP], [left + 8, TOP - 3.2], [50, TOP - 4.2], [right - 8, TOP - 3.2], [right + 1, TOP], [right - 6, TOP + 2.6], [50, TOP + 3.4], [left + 6, TOP + 2.6]]);

        const tx = between(roll, 46, 60);    // where the tower stands
        const th = between(roll, 17, 24);
        const tower = `<path d="M${f(tx - 2.6)} ${TOP - 2}V${f(TOP - th)}H${f(tx + 2.6)}V${TOP - 2}Z" fill="${pal.stone}"/>
            <path d="M${f(tx - 3.6)} ${f(TOP - th)}L${f(tx)} ${f(TOP - th - 8)}L${f(tx + 3.6)} ${f(TOP - th)}Z" fill="${pal.b}"/>
            <path d="M${f(tx + 2.6)} ${TOP - 2}V${f(TOP - th * 0.5)}H${f(tx + 7)}V${TOP - 2}Z" fill="${pal.stone}" opacity=".85"/>
            <path d="M${f(tx + 2)} ${f(TOP - th * 0.5)}L${f(tx + 4.8)} ${f(TOP - th * 0.5 - 4)}L${f(tx + 7.6)} ${f(TOP - th * 0.5)}Z" fill="${pal.b}" opacity=".85"/>
            <rect x="${f(tx - 0.8)}" y="${f(TOP - th + 3)}" width="1.6" height="2.6" rx=".8" fill="${pal.light}"/><rect x="${f(tx + 4)}" y="${f(TOP - th * 0.5 + 2.4)}" width="1.3" height="2" rx=".6" fill="${pal.light}"/>`;
        let trees = '';
        for (let i = 0; i < 6; i++) {
            const x = between(roll, left + 4, right - 4);
            if (Math.abs(x - tx - 2) > 7) trees += tree(roll, x, pal);
        }
        const fx = left + 4.5;    // the water leaves the island here
        const fall = `<defs><linearGradient id="${uid}fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.fall}" stop-opacity=".95"/><stop offset="1" stop-color="${pal.fall}" stop-opacity="0"/></linearGradient></defs><path d="M${f(fx - 1)} ${TOP}h2.2L${f(fx + 2)} ${TOP + 30}h-3.6Z" fill="url(#${uid}fl)"/>`;
        const islet = (x, y, k) => `<path d="M${f(x - 5 * k)} ${f(y)}L${f(x - 1.5 * k)} ${f(y + 6 * k)}L${f(x + 1.5 * k)} ${f(y + 4 * k)}L${f(x + 5 * k)} ${f(y)}Z" fill="${pal.rock[0]}"/><ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(5.4 * k)}" ry="${f(1.5 * k)}" fill="${pal.grass}"/>`;
        const island = `<defs><linearGradient id="${uid}rk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.rock[0]}"/><stop offset="1" stop-color="${pal.rock[1]}"/></linearGradient></defs>
            ${islet(between(roll, 12, 18), between(roll, 34, 44), 0.9)}${islet(between(roll, 82, 88), between(roll, 40, 52), 0.7)}
            ${fall}<path d="${rock}" fill="url(#${uid}rk)"/>${facets}<path d="${grass}" fill="${pal.grass}"/>${trees}${tower}`;

        // Mist along the bottom, on a strip that drifts past for ever.
        let mist = '';
        for (let i = 0; i < 6; i++) {
            const x = (i * 100) / 6 + between(roll, -4, 4);
            const w = between(roll, 12, 20);
            const y = between(roll, 84, 96);
            const one = `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w)}" ry="${f(between(roll, 3, 5.5))}"/>`;
            mist += one + (x - w < 0 ? one.replace('<ellipse', '<ellipse transform="translate(100)"') : '') + (x + w > 100 ? one.replace('<ellipse', '<ellipse transform="translate(-100)"') : '');
        }

        const cradle = `<defs><linearGradient id="${uid}mt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${pal.metal[0]}"/><stop offset="1" stop-color="${pal.metal[1]}"/></linearGradient></defs>
        <path d="M${f(cx - r * 0.72)} ${f(cy + r * 0.72)}A${f(r * 1.02)} ${f(r * 1.02)} 0 0 0 ${f(cx + r * 0.72)} ${f(cy + r * 0.72)}L${f(cx + r * 0.62)} ${f(cy + r * 0.92)}A${f(r * 1.12)} ${f(r * 1.12)} 0 0 1 ${f(cx - r * 0.62)} ${f(cy + r * 0.92)}Z" fill="url(#${uid}mt)"/>
        <path d="M46 ${f(cy + r + 1)}h8l1.4 6.6h-10.8z" fill="url(#${uid}mt)"/>
        <ellipse cx="50" cy="94.6" rx="17" ry="3.2" fill="url(#${uid}mt)"/><ellipse cx="50" cy="93.9" rx="13" ry="1.7" fill="#ffffff" opacity=".18"/>
        <circle cx="${f(cx - r * 0.72)}" cy="${f(cy + r * 0.7)}" r="1.7" fill="${pal.metal[0]}"/><circle cx="${f(cx + r * 0.72)}" cy="${f(cy + r * 0.7)}" r="1.7" fill="${pal.metal[0]}"/>`;

        return {
            ball,
            back: floorShadow(97, 22) + halo(ball, uid, pal.glow, 0.3),
            scene,
            layers: [
                { move: 'twinkle', secs: 2.6, svg: sheet(`<path d="${dots(bright)}" fill="#ffffff"/>`) },
                { move: 'sway', secs: 9, svg: sheet(ribbon(roll, uid, 1, pal.a, between(roll, 10, 20)) + ribbon(roll, uid, 2, pal.b, between(roll, 22, 34))) },
                { move: 'bob', secs: 5, svg: sheet(island) },
                { move: 'drift', secs: 46, svg: strip(uid, 'mi', `<g fill="#ffffff" opacity=".16">${mist}</g>`) },
            ],
            front: glass(ball, uid, pal.glow) + cradle,
        };
    },
};
