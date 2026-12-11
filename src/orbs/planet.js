/**
 * A planet: a globe seen from space, turning slowly under its clouds.
 * Pure: colours and a seed in, SVG text out (see src/worldLooks.js).
 */

import { f, dice, between, pick, blob, wrapped, halo, strip } from './draw.js';

const COLOURS = [
    { id: 'green', label: 'Green', swatch: ['#2a78c8', '#4f9d55'], sea: ['#153e7a', '#2a78c8'], land: ['#3f8a48', '#5fa457', '#8fae5a'], rough: ['#c2b074', '#7a6a4a'], ice: '#f2f8ff', cloud: '#ffffff', air: '#7cc0ff', lands: [5, 8] },
    { id: 'desert', label: 'Desert', swatch: ['#c98a4b', '#1f7f86'], sea: ['#155a63', '#23929a'], land: ['#c98a4b', '#b8733a', '#dba865'], rough: ['#8f5229', '#e7c88c'], ice: '#f6ead2', cloud: '#fff3df', air: '#ffcf8a', lands: [7, 9], big: 1.3 },
    { id: 'ice', label: 'Ice', swatch: ['#dcecf7', '#3f78b3'], sea: ['#234f86', '#3f78b3'], land: ['#dcecf7', '#bcd6ea', '#f4fbff'], rough: ['#9dbcd6', '#ffffff'], ice: '#ffffff', cloud: '#ffffff', air: '#bfe6ff', lands: [5, 8], caps: 2.2 },
    { id: 'ocean', label: 'Ocean', swatch: ['#1c8ac9', '#7fd9c4'], sea: ['#0e4f8f', '#1c8ac9'], land: ['#5fb98a', '#8fd0a0', '#e2d7a0'], rough: ['#e2d7a0', '#3f9a78'], ice: '#f2f8ff', cloud: '#ffffff', air: '#7fd4ff', lands: [6, 9], big: 0.45 },
    { id: 'volcanic', label: 'Volcanic', swatch: ['#3a2320', '#ff6a2a'], sea: ['#7a1d0c', '#ff6a2a'], land: ['#2c1c1b', '#3d2623', '#4c302a'], rough: ['#1c1212', '#5e3a30'], ice: '#5a4038', cloud: '#8a7068', air: '#ff8a4a', lands: [7, 9], big: 1.4, caps: 0.5 },
    { id: 'alien', label: 'Alien', swatch: ['#3b2a78', '#c56fd6'], sea: ['#231a55', '#4a35a0'], land: ['#8a4fb0', '#b062c4', '#d68ad8'], rough: ['#5d2f86', '#f0b0e8'], ice: '#f1dcff', cloud: '#f3e6ff', air: '#c59bff', lands: [5, 8] },
    { id: 'giant', label: 'Gas giant', swatch: ['#d9a86c', '#8a5a3c'], sea: ['#b98452', '#d9a86c'], land: ['#e8c79a', '#c98f5c', '#a86d43', '#f0dcba', '#8a5a3c'], ice: '#f0dcba', cloud: '#fff2dc', air: '#ffd9a0', bands: true, ring: '#e6cfa6' },
];

/** A wavy edge from x = 0 to 100 around height y, the same at both ends so a strip of it has no seam. */
function wave(roll, y, swing, steps = 10) {
    const hs = Array.from({ length: steps }, () => y + between(roll, -swing, swing));
    const at = (i) => hs[((i % steps) + steps) % steps];
    const step = 100 / steps;
    let d = `${f(-step / 2)} ${f((at(-1) + at(0)) / 2)}`;
    for (let i = 0; i <= steps; i++) d += `Q${f(i * step)} ${f(at(i))} ${f(i * step + step / 2)} ${f((at(i) + at(i + 1)) / 2)}`;
    return d;
}

function continents(pal, roll) {
    let tile = '';
    const count = Math.round(between(roll, pal.lands[0], pal.lands[1]));
    const big = pal.big || 1;
    for (let i = 0; i < count; i++) {
        const cx = roll() * 100;
        const cy = between(roll, 18, 82);
        const rx = (i < 2 ? between(roll, 11, 17) : between(roll, 3, 10)) * big;    // two big ones, then smaller lands and islands
        const ry = rx * between(roll, 0.55, 0.95);
        const colour = pick(roll, pal.land);
        let d = blob(roll, cx, cy, rx, ry, 9, 0.7);
        for (let k = rx > 8 ? 2 : 0; k > 0; k--) {    // a big land is a few shapes run together, so its coast wanders
            d += blob(roll, cx + between(roll, -0.9, 0.9) * rx, cy + between(roll, -0.8, 0.8) * ry, rx * between(roll, 0.4, 0.7), ry * between(roll, 0.4, 0.7), 7, 0.7);
        }
        tile += wrapped(d, cx, rx * 2.2, `fill="${colour}"`);
        if (rx > 5) {    // something else on it: hills, sand, a darker wood
            const px = cx + between(roll, -0.3, 0.3) * rx;
            const py = cy + between(roll, -0.3, 0.3) * ry;
            tile += wrapped(blob(roll, px, py, rx * 0.5, ry * 0.42, 7, 0.6), px, rx, `fill="${pick(roll, pal.rough)}" opacity=".65"`);
        }
    }
    const caps = pal.caps == null ? 1 : pal.caps;
    tile += `<path d="M${wave(roll, 5 * caps, 2.2)}V-2H-6Z" fill="${pal.ice}"/><path d="M${wave(roll, 100 - 4.5 * caps, 2.2)}V102H-6Z" fill="${pal.ice}"/>`;
    return tile;
}

/** A gas giant's belts: bands of colour with wavy edges, and one long storm. */
function belts(pal, roll) {
    let tile = '';
    let y = between(roll, 3, 8);
    let i = Math.floor(roll() * pal.land.length);
    while (y < 100) {
        const colour = pal.land[i++ % pal.land.length];
        tile += `<path d="M${wave(roll, y, 1.4, 8)}V102H-8Z" fill="${colour}"/>`;
        y += between(roll, 5, 13);
    }
    const sx = between(roll, 15, 85);
    const sy = between(roll, 55, 70);
    tile += wrapped(`M${f(sx - 9)} ${f(sy)}a9 4 0 1 0 18 0a9 4 0 1 0 -18 0z`, sx, 10, `fill="${pal.land[3]}" stroke="${pal.land[4]}" stroke-width=".8" opacity=".9"`);
    return tile;
}

function clouds(pal, roll) {
    let tile = '';
    const count = pal.bands ? 5 : Math.round(between(roll, 6, 9));
    for (let i = 0; i < count; i++) {
        const cx = roll() * 100;
        const cy = between(roll, 12, 88);
        const rx = between(roll, 6, 13);
        let d = '';
        for (let k = 0; k < 2; k++) {    // each cloud is two long thin streaks, a little apart
            const x = cx + between(roll, -0.5, 0.5) * rx;
            const y = cy + between(roll, -1.4, 1.4);
            const w = rx * between(roll, 0.5, 1);
            const h = between(roll, 0.7, 1.5);
            d += `M${f(x - w)} ${f(y)}a${f(w)} ${f(h)} 0 1 0 ${f(w * 2)} 0a${f(w)} ${f(h)} 0 1 0 ${f(-w * 2)} 0z`;
        }
        tile += wrapped(d, cx, rx * 1.6);
    }
    return `<g fill="${pal.cloud}" opacity="${pal.bands ? '.25' : '.5'}">${tile}</g>`;
}

export const planet = {
    id: 'planet',
    label: 'Planet',
    hint: 'A whole world, seen from space.',
    colours: COLOURS,

    draw(pal, seed, uid) {
        const roll = dice(seed);
        const ringed = !!pal.ring;
        const ball = ringed ? { cx: 50, cy: 50, r: 31 } : { cx: 50, cy: 50, r: 44 };
        const { cx, cy, r } = ball;
        const tilt = -Math.round(between(roll, 8, 24));

        const surface = pal.bands ? belts(pal, roll) : continents(pal, roll);
        const scene = `<defs><linearGradient id="${uid}se" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.sea[0]}"/><stop offset=".5" stop-color="${pal.sea[1]}"/><stop offset="1" stop-color="${pal.sea[0]}"/></linearGradient></defs><rect width="100" height="100" fill="url(#${uid}se)"/>`;

        // The far half of a ring goes behind the ball and the near half in front of it.
        const ringTurn = `transform="rotate(${tilt} ${cx} ${cy})"`;
        const ringLine = (d) => `<g ${ringTurn} fill="none" stroke="${pal.ring}"><path d="${d(46, 13)}" stroke-width="4.2" opacity=".8"/><path d="${d(39.5, 10.6)}" stroke-width="1.6" opacity=".55"/></g>`;
        const far = (rx, ry) => `M${f(cx - rx)} ${cy}A${rx} ${ry} 0 0 1 ${f(cx + rx)} ${cy}`;
        const near = (rx, ry) => `M${f(cx - rx)} ${cy}A${rx} ${ry} 0 0 0 ${f(cx + rx)} ${cy}`;

        const back = halo(ball, uid, pal.air, 0.42) + (ringed ? ringLine(far) : '');
        const front = `<defs>
            <radialGradient id="${uid}li" cx=".33" cy=".29" r=".86"><stop offset="0" stop-color="#ffffff" stop-opacity=".3"/><stop offset=".34" stop-color="#ffffff" stop-opacity="0"/><stop offset=".58" stop-color="#000000" stop-opacity=".14"/><stop offset="1" stop-color="#000000" stop-opacity=".78"/></radialGradient>
            <radialGradient id="${uid}ai"><stop offset=".8" stop-color="${pal.air}" stop-opacity="0"/><stop offset=".96" stop-color="${pal.air}" stop-opacity=".42"/><stop offset="1" stop-color="${pal.air}" stop-opacity=".7"/></radialGradient>
        </defs>
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${uid}ai)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${uid}li)"/>${ringed ? ringLine(near) : ''}`;

        return {
            ball,
            tilt,
            back,
            scene,
            layers: [
                { move: 'turn', secs: pal.bands ? 70 : 110, svg: strip(uid, 'la', surface) },
                { move: 'turn', secs: pal.bands ? 46 : 74, svg: strip(uid, 'cl', clouds(pal, roll)) },
            ],
            front,
        };
    },
};
