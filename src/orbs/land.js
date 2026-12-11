/**
 * A land: a kingdom, an island or a wilderness in a glass ball on a wooden
 * stand, with hills, a river and clouds going over. Pure: colours and a
 * seed in, SVG text out.
 */

import { f, dice, between, dots, BALL, glass, halo, floorShadow, strip, sheet } from './draw.js';

const COLOURS = [
    { id: 'meadow', label: 'Meadow', swatch: ['#6fc35a', '#8fd0ff'], sky: ['#3f8fe0', '#bfe6ff'], sun: '#fff3b0', far: '#7f9fc8', hills: ['#7fcf6a', '#56b04f', '#3d8a3f'], tree: '#2f7a3a', water: '#7fd0ff', stone: '#e6e0d0', roof: '#c0563a', cloud: '#ffffff', wood: ['#a8703a', '#5a3819'] },
    { id: 'autumn', label: 'Autumn', swatch: ['#e08a2a', '#ffd9a0'], sky: ['#e0903f', '#ffe6b0'], sun: '#fff0c0', far: '#a8848a', hills: ['#e0a03a', '#c8702a', '#8f4a22'], tree: '#b03a1f', water: '#8fc0d8', stone: '#efe2c8', roof: '#6a3a2a', cloud: '#fff2dc', wood: ['#a8703a', '#5a3819'] },
    { id: 'winter', label: 'Winter', swatch: ['#f2f8ff', '#8fb8e0'], sky: ['#6f9fd0', '#e6f2ff'], sun: '#ffffff', far: '#a8c0dc', hills: ['#ffffff', '#e2eefa', '#c4d8ee'], tree: '#3f6a5a', water: '#a8d8f0', stone: '#d8dee6', roof: '#f6fbff', cloud: '#ffffff', wood: ['#8a6a4a', '#4a3524'], snow: true },
    { id: 'dusk', label: 'Dusk', swatch: ['#6a4aa8', '#ff9a6a'], sky: ['#3a2a78', '#ff9a6a'], sun: '#ffd0a0', far: '#6a4a8a', hills: ['#4f6a7a', '#34505f', '#203544'], tree: '#16283a', water: '#ffb08a', stone: '#2a2a40', roof: '#1c1c2c', cloud: '#ffc0a0', wood: ['#7a5a3a', '#3a2818'], lit: '#ffd76a' },
    { id: 'dunes', label: 'Desert', swatch: ['#e6b86a', '#7fd0e0'], sky: ['#3fa0d8', '#ffe6b0'], sun: '#fff6d0', far: '#c89a6a', hills: ['#f0cc80', '#e0aa5a', '#c88a42'], tree: '#3f8a4a', water: '#5fc8d8', stone: '#e8c890', roof: '#c88a42', cloud: '#fff6e6', wood: ['#b88a4a', '#6a4a22'], dry: true },
    { id: 'moonlit', label: 'Moonlit', swatch: ['#1f3a6a', '#dfe8ff'], sky: ['#060c20', '#24407a'], sun: '#f2f6ff', far: '#1f3058', hills: ['#284a6a', '#1c3854', '#11263c'], tree: '#0a1826', water: '#9fc0ff', stone: '#16233a', roof: '#0c1626', cloud: '#5f7fb0', wood: ['#6a5238', '#2e2216'], lit: '#ffd76a', night: true },
];

/** A smooth line of hills from x = -4 to 104 around height y: the part of a path that follows "M-4 100V". */
function ridge(roll, y, swing, steps = 5) {
    const step = 108 / steps;
    let d = `${f(y + between(roll, -swing, swing))}`;
    for (let i = 0; i < steps; i++) {
        const x = -4 + i * step;
        d += `Q${f(x + step / 2)} ${f(y + between(roll, -swing, swing) * 1.6)} ${f(x + step)} ${f(y + between(roll, -swing, swing))}`;
    }
    return d;
}

function castle(x, y, pal) {
    const lit = pal.lit || pal.roof;
    return `<path d="M${f(x - 5)} ${f(y + 2)}V${f(y - 5)}h1.4v1h1.4v-1h1.4v1h1.6v-1h1.4v1h1.4v-1H${f(x + 5)}V${f(y + 2)}Z" fill="${pal.stone}"/>
        <path d="M${f(x - 6.6)} ${f(y + 2)}V${f(y - 8)}h3.2V${f(y + 2)}ZM${f(x + 3.4)} ${f(y + 2)}V${f(y - 10)}h3.2V${f(y + 2)}Z" fill="${pal.stone}"/>
        <path d="M${f(x - 7.2)} ${f(y - 8)}L${f(x - 5)} ${f(y - 12)}L${f(x - 2.8)} ${f(y - 8)}ZM${f(x + 2.8)} ${f(y - 10)}L${f(x + 5)} ${f(y - 14.5)}L${f(x + 7.2)} ${f(y - 10)}Z" fill="${pal.roof}"/>
        <path d="M${f(x - 0.9)} ${f(y + 2)}v-3a.9 .9 0 0 1 1.8 0v3Z" fill="${lit}"/><rect x="${f(x + 4.5)}" y="${f(y - 7)}" width="1" height="1.6" fill="${lit}"/>`;
}

function pyramid(x, y, pal) {
    return `<path d="M${f(x - 9)} ${f(y + 2)}L${f(x)} ${f(y - 10)}L${f(x + 9)} ${f(y + 2)}Z" fill="${pal.stone}"/><path d="M${f(x)} ${f(y - 10)}L${f(x + 9)} ${f(y + 2)}H${f(x + 2)}Z" fill="#000000" opacity=".18"/>
        <path d="M${f(x + 8)} ${f(y + 2)}L${f(x + 13)} ${f(y - 4.5)}L${f(x + 18)} ${f(y + 2)}Z" fill="${pal.stone}"/><path d="M${f(x + 13)} ${f(y - 4.5)}L${f(x + 18)} ${f(y + 2)}H${f(x + 14)}Z" fill="#000000" opacity=".18"/>`;
}

function tree(roll, x, y, pal) {
    const h = between(roll, 4, 6.5);
    if (pal.dry) return `<path d="M${f(x)} ${f(y)}q.8 ${f(-h * 0.6)} -.2 ${f(-h)}" stroke="${pal.wood[1]}" stroke-width=".7" fill="none"/><path d="M${f(x - 0.2)} ${f(y - h)}q-3 -1.6 -4.4 .8M${f(x - 0.2)} ${f(y - h)}q3 -1.8 4.6 .4M${f(x - 0.2)} ${f(y - h)}q-.6 -2.6 -3 -3M${f(x - 0.2)} ${f(y - h)}q1.2 -2.6 3.2 -2.6" stroke="${pal.tree}" stroke-width=".9" fill="none" stroke-linecap="round"/>`;
    const cap = pal.snow ? `<path d="M${f(x - h * 0.16)} ${f(y - h * 0.72)}L${f(x)} ${f(y - h)}L${f(x + h * 0.16)} ${f(y - h * 0.72)}Z" fill="#ffffff"/>` : '';
    return `<path d="M${f(x - h * 0.36)} ${f(y)}L${f(x)} ${f(y - h)}L${f(x + h * 0.36)} ${f(y)}Z" fill="${pal.tree}"/>${cap}`;
}

function cloudsOf(roll, pal, count, y0, y1, big) {
    let tile = '';
    for (let i = 0; i < count; i++) {
        const x = (i * 100) / count + between(roll, 0, 100 / count - 10);
        const y = between(roll, y0, y1);
        const w = between(roll, 6, 10) * big;
        const puffs = [[x, y, w, w * 0.3], [x - w * 0.4, y - w * 0.16, w * 0.45, w * 0.3], [x + w * 0.25, y - w * 0.26, w * 0.5, w * 0.36]];
        const one = puffs.map(([cx, cy, rx, ry]) => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}"/>`).join('');
        tile += one + (x - w < 0 ? `<g transform="translate(100)">${one}</g>` : '') + (x + w > 100 ? `<g transform="translate(-100)">${one}</g>` : '');
    }
    return tile;
}

export const land = {
    id: 'land',
    label: 'Land',
    hint: 'A kingdom, an island or a wilderness.',
    colours: COLOURS,

    draw(pal, seed, uid) {
        const roll = dice(seed);
        const ball = BALL.stood;

        // Mountains at the back: a jagged line, with snow on what stands highest.
        let peaks = 'M-4 100V58';
        let snow = '';
        for (let x = -4; x < 104;) {
            const w = between(roll, 8, 15);
            const top = between(roll, 32, 52);
            peaks += `L${f(x + w / 2)} ${f(top)}L${f(x + w)} ${f(between(roll, 54, 60))}`;
            if (top < 42 && !pal.dry) snow += `<path d="M${f(x + w / 2)} ${f(top)}l${f(-w * 0.16)} ${f((58 - top) * 0.3)}l${f(w * 0.1)} -1.4l${f(w * 0.08)} 1.6l${f(w * 0.12)} -1.2Z" fill="#ffffff" opacity=".9"/>`;
            x += w;
        }
        peaks += 'V100Z';

        const cxAt = between(roll, 28, 44);    // the castle stands off to one side, the river runs down the other
        const rx = between(roll, 58, 70);
        const river = `<path d="M${f(rx)} 62Q${f(rx - 9)} 67 ${f(rx - 2)} 72Q${f(rx + 9)} 78 ${f(rx - 6)} 86Q${f(rx - 16)} 94 ${f(rx - 10)} 102H${f(rx + 12)}Q${f(rx + 2)} 94 ${f(rx + 8)} 86Q${f(rx + 16)} 77 ${f(rx + 3)} 71.4Q${f(rx - 5)} 67 ${f(rx + 1.6)} 62Z" fill="${pal.water}"/>`;

        let woods = '';
        for (let i = 0; i < 12; i++) {
            const x = between(roll, 6, 94);
            const y = between(roll, 71, 80);
            if (Math.abs(x - rx) > 12 || pal.dry) woods += pal.dry && i > 3 ? '' : tree(roll, pal.dry ? rx + between(roll, -15, 15) : x, pal.dry ? between(roll, 80, 86) : y, pal);
        }
        const stars = [];
        if (pal.night) for (let i = 0; i < 26; i++) stars.push([between(roll, 4, 96), between(roll, 4, 44), between(roll, 0.2, 0.5)]);

        const scene = `<defs>
            <linearGradient id="${uid}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.sky[0]}"/><stop offset=".62" stop-color="${pal.sky[1]}"/></linearGradient>
            <radialGradient id="${uid}sn"><stop offset="0" stop-color="${pal.sun}" stop-opacity=".7"/><stop offset="1" stop-color="${pal.sun}" stop-opacity="0"/></radialGradient>
        </defs>
        <rect width="100" height="100" fill="url(#${uid}sk)"/>${stars.length ? `<path d="${dots(stars)}" fill="#ffffff" opacity=".8"/>` : ''}
        <circle cx="68" cy="27" r="17" fill="url(#${uid}sn)"/><circle cx="68" cy="27" r="6" fill="${pal.sun}"/>
        <path d="${peaks}" fill="${pal.far}"/>${snow}
        <path d="M-4 100V${ridge(roll, 62, 2.4)}V100Z" fill="${pal.hills[0]}"/>
        ${pal.dry ? pyramid(cxAt, 61, pal) : castle(cxAt, 60, pal)}
        <path d="M-4 100V${ridge(roll, 71, 2.2)}V100Z" fill="${pal.hills[1]}"/>${river}${woods}
        <path d="M-4 100V${ridge(roll, 86, 1.8, 4)}V100Z" fill="${pal.hills[2]}"/>`;

        const stand = `<defs><linearGradient id="${uid}wd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.wood[0]}"/><stop offset="1" stop-color="${pal.wood[1]}"/></linearGradient></defs>
        <path d="M22 80.6V90Q22 96.4 50 96.4Q78 96.4 78 90V80.6Z" fill="url(#${uid}wd)"/>
        <ellipse cx="50" cy="80.6" rx="28" ry="3.8" fill="${pal.wood[0]}"/><ellipse cx="50" cy="80.2" rx="24.5" ry="2.5" fill="#000000" opacity=".28"/>
        <path d="M23 86.4Q50 91.4 77 86.4M24 90.6Q50 95.2 76 90.6" fill="none" stroke="#000000" stroke-opacity=".22" stroke-width=".6"/>`;

        return {
            ball,
            back: floorShadow(96.6, 31) + halo(ball, uid, pal.sky[1], 0.16),
            scene,
            layers: [
                { move: 'drift', secs: 120, svg: strip(uid, 'ca', `<g fill="${pal.cloud}" opacity=".55">${cloudsOf(roll, pal, 3, 30, 44, 0.7)}</g>`) },
                { move: 'drift', secs: 64, svg: strip(uid, 'cb', `<g fill="${pal.cloud}" opacity=".92">${cloudsOf(roll, pal, 3, 10, 26, 1)}</g>`) },
            ],
            front: glass(ball, uid, '#ffffff') + stand,
        };
    },
};
