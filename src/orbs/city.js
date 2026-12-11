/**
 * A city: a snow globe with a skyline in it, lights that flicker and snow
 * that never settles. Pure: colours and a seed in, SVG text out.
 */

import { f, dice, between, rects, dots, BALL, glass, halo, floorShadow, column, sheet } from './draw.js';

const COLOURS = [
    { id: 'neon', label: 'Neon', swatch: ['#ff3df2', '#26e6ff'], sky: ['#06061a', '#2a1158'], glow: '#ff3df2', a: '#ff3df2', b: '#26e6ff', win: '#ffd76a', far: '#2a1d63', near: '#0b0a1c', ground: '#100e24', base: ['#30303f', '#0e0e15'] },
    { id: 'amber', label: 'Amber', swatch: ['#ffb347', '#2de2c0'], sky: ['#080a12', '#33200f'], glow: '#ff9a3d', a: '#ffb347', b: '#2de2c0', win: '#ffe1a0', far: '#3d2a1c', near: '#0e0b09', ground: '#14100c', base: ['#3a3128', '#12100d'] },
    { id: 'acid', label: 'Acid', swatch: ['#9dff3d', '#b26bff'], sky: ['#040c0a', '#12303a'], glow: '#3dffa0', a: '#9dff3d', b: '#b26bff', win: '#eaffb0', far: '#17404a', near: '#06100f', ground: '#0a1a18', base: ['#27343a', '#0b1113'] },
    { id: 'crimson', label: 'Crimson', swatch: ['#ff4055', '#7fd0ff'], sky: ['#0c0508', '#42101f'], glow: '#ff4055', a: '#ff4055', b: '#7fd0ff', win: '#ffd9c0', far: '#4a1626', near: '#12060a', ground: '#1a0a10', base: ['#3a2a30', '#130c0f'] },
    { id: 'gaslight', label: 'Gaslight', swatch: ['#ffd27a', '#35508a'], sky: ['#070c1d', '#1f3162'], glow: '#7f93d6', a: '#ffd27a', b: '#ffb86a', win: '#ffd27a', far: '#24356a', near: '#0b1020', ground: '#111830', base: ['#5a4630', '#1f170e'], old: true },
    { id: 'frost', label: 'Frost', swatch: ['#dff1ff', '#6fa8dc'], sky: ['#0a1630', '#3a64a0'], glow: '#a8d0f8', a: '#dff1ff', b: '#9fd6ff', win: '#ffe9b0', far: '#34588f', near: '#16263f', ground: '#e9f4ff', base: ['#8fa6c0', '#33445c'], old: true, snowy: true },
];

const GROUND = 80;    // where the streets are, in the ball's own 0 to 100
const bell = (x) => Math.exp(-(((x - 50) / 26) ** 2));    // tall in the middle of town, low at its edges

/** A row of buildings: [{ x, w, h, roof }]. */
function row(roll, { from, to, wide, tall, old }) {
    const out = [];
    let x = from;
    while (x < to) {
        const w = between(roll, wide[0], wide[1]);
        const h = between(roll, tall[0], tall[1]) * (0.5 + 0.8 * bell(x + w / 2));
        out.push({ x, w, h, roof: old ? (roll() < 0.7 ? 'pitch' : 'flat') : (roll() < 0.22 ? 'step' : 'flat') });
        x += w + (old ? between(roll, 0, 0.6) : between(roll, 0.2, 1.2));
    }
    return out;
}

function shapes(buildings) {
    let d = '';
    for (const b of buildings) {
        const top = GROUND - b.h;
        d += `M${f(b.x)} ${GROUND + 1}V${f(top)}`;
        if (b.roof === 'pitch') d += `L${f(b.x + b.w / 2)} ${f(top - b.w * 0.55)}L${f(b.x + b.w)} ${f(top)}`;
        else if (b.roof === 'step') d += `H${f(b.x + b.w * 0.3)}V${f(top - 3)}H${f(b.x + b.w * 0.7)}V${f(top)}H${f(b.x + b.w)}`;
        else d += `H${f(b.x + b.w)}`;
        d += `V${GROUND + 1}Z`;
    }
    return d;
}

export const city = {
    id: 'city',
    label: 'City',
    hint: 'One city you never leave, under glass.',
    colours: COLOURS,

    draw(pal, seed, uid) {
        const roll = dice(seed);
        const ball = BALL.stood;
        const old = !!pal.old;

        const far = row(roll, { from: 2, to: 98, wide: [4, 8], tall: old ? [9, 17] : [16, 34], old });
        const near = row(roll, { from: 5, to: 95, wide: old ? [5, 8] : [5, 9], tall: old ? [8, 16] : [14, 42], old });

        // Windows, sorted by colour so each colour is one shape.
        const lit = { [pal.win]: [], [pal.a]: [], [pal.b]: [] };
        for (const b of near) {
            const cols = Math.floor((b.w - 1.2) / 1.5);
            const rows = Math.floor((b.h - 1.5) / 2.1);
            for (let c = 0; c < cols; c++) {
                for (let r = 0; r < rows; r++) {
                    if (roll() > (old ? 0.5 : 0.4)) continue;
                    const colour = old ? pal.win : (roll() < 0.5 ? pal.win : roll() < 0.6 ? pal.a : pal.b);
                    lit[colour].push([b.x + 0.9 + c * 1.5, GROUND - b.h + 1.3 + r * 2.1, 0.8, 1.05]);
                }
            }
        }
        const windows = Object.entries(lit).filter(([, list]) => list.length).map(([colour, list]) => `<path d="${rects(list)}" fill="${colour}"/>`).join('');

        // What stands above the roofs, and the lights that flicker.
        const towers = near.slice().sort((p, q) => q.h - p.h).slice(0, old ? 1 : 3);
        let masts = '';
        let signs = '';
        towers.forEach((b, i) => {
            const top = GROUND - b.h - (b.roof === 'pitch' ? b.w * 0.55 : b.roof === 'step' ? 3 : 0);
            const x = b.x + b.w / 2;
            if (old) {    // a spire with a lit clock
                masts += `<path d="M${f(x - 1.6)} ${f(top + 1)}L${f(x)} ${f(top - 11)}L${f(x + 1.6)} ${f(top + 1)}Z" fill="${pal.near}"/>`;
                signs += `<circle cx="${f(x)}" cy="${f(top + 3.5)}" r="1.3" fill="${pal.win}"/>`;
                return;
            }
            const up = between(roll, 5, 10);
            masts += `<path d="M${f(x)} ${f(top)}v${f(-up)}" stroke="${pal.near}" stroke-width=".7"/>`;
            signs += `<circle cx="${f(x)}" cy="${f(top - up)}" r=".9" fill="#ff5a5a"/>`;
            const colour = i % 2 ? pal.b : pal.a;
            signs += `<path d="M${f(b.x + 0.5)} ${f(GROUND - b.h + 2)}v${f(b.h * 0.6)}" stroke="${colour}" stroke-width=".9" stroke-linecap="round"/>`;
        });
        if (!old) {
            const b = near[Math.floor(near.length * between(roll, 0.25, 0.75))];
            const y = GROUND - b.h - 4.2;
            signs += `<rect x="${f(b.x + 0.6)}" y="${f(y)}" width="${f(Math.max(3.4, b.w - 1.2))}" height="3.2" rx=".5" fill="${pal.b}" fill-opacity=".35" stroke="${pal.b}" stroke-width=".6"/><path d="M${f(b.x + 1.4)} ${f(y + 3.2)}v1" stroke="${pal.near}" stroke-width=".6"/>`;
        }

        // The street: wet and catching the lights, or under snow.
        let street = `<path d="M-2 ${GROUND}Q50 ${GROUND - 2.5} 102 ${GROUND}V102H-2Z" fill="${pal.ground}"/>`;
        if (!pal.snowy) {
            for (let i = 0; i < 9; i++) {
                const x = between(roll, 8, 84);
                street += `<path d="M${f(x)} ${f(between(roll, GROUND + 2, GROUND + 12))}h${f(between(roll, 3, 9))}" stroke="${roll() < 0.5 ? pal.a : pal.b}" stroke-width=".5" opacity=".5" stroke-linecap="round"/>`;
            }
        }
        const moon = old ? `<circle cx="71" cy="23" r="9" fill="#fff6d8" opacity=".14"/><circle cx="71" cy="23" r="5.5" fill="#fff6d8"/>` : '';

        const scene = `<defs>
            <linearGradient id="${uid}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.sky[0]}"/><stop offset=".8" stop-color="${pal.sky[1]}"/></linearGradient>
            <radialGradient id="${uid}gw" cx=".5" cy="1" r="1"><stop offset="0" stop-color="${pal.glow}" stop-opacity=".7"/><stop offset="1" stop-color="${pal.glow}" stop-opacity="0"/></radialGradient>
        </defs>
        <rect width="100" height="100" fill="url(#${uid}sk)"/>${moon}
        <rect x="0" y="${GROUND - 42}" width="100" height="42" fill="url(#${uid}gw)"/>
        <path d="${shapes(far)}" fill="${pal.far}"/>
        <rect x="0" y="${GROUND - 16}" width="100" height="16" fill="url(#${uid}gw)" opacity=".5"/>
        ${masts}<path d="${shapes(near)}" fill="${pal.near}"/>${windows}${street}`;

        const flakes = (count, lo, hi) => {
            const list = [];
            for (let i = 0; i < count; i++) list.push([between(roll, 2, 98), between(roll, 2, 98), between(roll, lo, hi)]);
            return `<path d="${dots(list)}" fill="#ffffff" opacity=".85"/>`;
        };

        const base = `<defs><linearGradient id="${uid}bs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.base[0]}"/><stop offset="1" stop-color="${pal.base[1]}"/></linearGradient></defs>
        <path d="M23 77.5H77Q79.4 77.5 80 80L84 92.6Q85 97 81 97H19Q15 97 16 92.6L20 80Q20.6 77.5 23 77.5Z" fill="url(#${uid}bs)"/>
        <ellipse cx="50" cy="78.2" rx="27.6" ry="2.6" fill="${pal.base[0]}"/><ellipse cx="50" cy="77.8" rx="25" ry="1.6" fill="#ffffff" opacity=".1"/>
        <path d="M19 88.4H81" stroke="${pal.a}" stroke-width="3" opacity=".22" stroke-linecap="round"/><path d="M19.4 88.4H80.6" stroke="${pal.a}" stroke-width="1" stroke-linecap="round"/>`;

        return {
            ball,
            back: floorShadow(97.6, 34) + halo(ball, uid, pal.glow, 0.2),
            scene,
            layers: [
                { move: 'blink', secs: 6, svg: sheet(signs) },
                { move: 'fall', secs: pal.snowy ? 15 : 19, svg: column(uid, 'sa', flakes(pal.snowy ? 34 : 22, 0.3, 0.6)) },
                { move: 'fall', secs: pal.snowy ? 9 : 12, wait: -4, svg: column(uid, 'sb', flakes(pal.snowy ? 16 : 10, 0.6, 1)) },
            ],
            front: glass(ball, uid, pal.b) + base,
        };
    },
};
