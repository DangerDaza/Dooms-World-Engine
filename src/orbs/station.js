/**
 * A station: a ship or a base among the stars, shown in a ball of light
 * over a projector. Pure: colours and a seed in, SVG text out.
 */

import { f, dice, between, dots, BALL, glass, halo, floorShadow, strip, sheet } from './draw.js';

const COLOURS = [
    { id: 'deep', label: 'Deep space', swatch: ['#1b3a8a', '#4fd8ff'], space: ['#02040c', '#0c1a44'], neb: ['#2a5fd0', '#4fd8ff'], a: '#4fd8ff', hull: ['#dfe6f2', '#7f8ba0', '#3a4252'], panel: '#2a5fd0', body: ['#3f8fe0', '#0c2a66'], base: ['#3a4250', '#10141c'] },
    { id: 'nebula', label: 'Nebula', swatch: ['#b23ae0', '#ff7ad0'], space: ['#07030f', '#2a0c4a'], neb: ['#b23ae0', '#ff5aa8'], a: '#ff7ad0', hull: ['#f0e2f6', '#9a86a8', '#463a52'], panel: '#7a3ac8', body: ['#ff8ac0', '#5a1a6a'], base: ['#40384a', '#140f1a'] },
    { id: 'ember', label: 'Red dwarf', swatch: ['#ff7a2a', '#ffd08a'], space: ['#0a0403', '#3a1208'], neb: ['#c8401a', '#ff9a3a'], a: '#ffb05a', hull: ['#f2e6dc', '#a08a7c', '#4a3c34'], panel: '#a8501f', body: ['#ffb05a', '#b8300c'], base: ['#48382e', '#160f0b'], star: true },
    { id: 'ice', label: 'Ice giant', swatch: ['#7fe0e0', '#e6fbff'], space: ['#020a0e', '#0a3040'], neb: ['#1f8a9a', '#7fe0e0'], a: '#7ff0e6', hull: ['#eef8fa', '#8aa4aa', '#35484e'], panel: '#1f7f9a', body: ['#c8f4f6', '#2a7f96'], base: ['#34444a', '#0d1417'] },
    { id: 'void', label: 'Void', swatch: ['#3a3a44', '#ffd76a'], space: ['#030304', '#16161c'], neb: ['#3a3a4a', '#6a6a80'], a: '#ffd76a', hull: ['#d0d0d8', '#70707c', '#2c2c34'], panel: '#4a4a5a', body: ['#5a5a6a', '#16161c'], base: ['#3a3a42', '#0f0f12'] },
];

export const station = {
    id: 'station',
    label: 'Station',
    hint: 'A ship or a base among the stars.',
    colours: COLOURS,

    draw(pal, seed, uid) {
        const roll = dice(seed);
        const ball = BALL.stood;
        const [light, mid, dark] = pal.hull;

        // Space: two clouds of gas, and something large at the edge of the view (a world, or a star).
        const clouds = [0, 1].map(i => `<ellipse cx="${f(between(roll, 20, 80))}" cy="${f(between(roll, 20, 70))}" rx="${f(between(roll, 26, 40))}" ry="${f(between(roll, 14, 24))}" transform="rotate(${f(between(roll, -40, 40))} 50 50)" fill="url(#${uid}n${i})"/>`).join('');
        const side = roll() < 0.5 ? -1 : 1;
        const bx = 50 + side * between(roll, 30, 40);
        const by = between(roll, 84, 98);
        const body = pal.star
            ? `<circle cx="${f(bx)}" cy="${f(by)}" r="46" fill="url(#${uid}st)"/><circle cx="${f(bx)}" cy="${f(by)}" r="20" fill="${pal.body[0]}"/>`
            : `<circle cx="${f(bx)}" cy="${f(by)}" r="33" fill="url(#${uid}bd)"/><circle cx="${f(bx)}" cy="${f(by)}" r="33" fill="none" stroke="${pal.body[0]}" stroke-opacity=".5" stroke-width=".8"/>`;
        const far = [];
        for (let i = 0; i < 30; i++) far.push([between(roll, 3, 97), between(roll, 3, 97), between(roll, 0.18, 0.4)]);
        const scene = `<defs>
            <radialGradient id="${uid}sp" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="${pal.space[1]}"/><stop offset="1" stop-color="${pal.space[0]}"/></radialGradient>
            <radialGradient id="${uid}n0"><stop offset="0" stop-color="${pal.neb[0]}" stop-opacity=".5"/><stop offset="1" stop-color="${pal.neb[0]}" stop-opacity="0"/></radialGradient>
            <radialGradient id="${uid}n1"><stop offset="0" stop-color="${pal.neb[1]}" stop-opacity=".34"/><stop offset="1" stop-color="${pal.neb[1]}" stop-opacity="0"/></radialGradient>
            <radialGradient id="${uid}bd" cx="${side < 0 ? '.7' : '.3'}" cy=".2" r=".9"><stop offset="0" stop-color="${pal.body[0]}"/><stop offset="1" stop-color="${pal.body[1]}"/></radialGradient>
            <radialGradient id="${uid}st"><stop offset=".3" stop-color="${pal.body[0]}" stop-opacity=".8"/><stop offset="1" stop-color="${pal.body[1]}" stop-opacity="0"/></radialGradient>
        </defs>
        <rect width="100" height="100" fill="url(#${uid}sp)"/>${clouds}<path d="${dots(far)}" fill="#ffffff" opacity=".7"/>${body}`;

        // Stars that drift past, on a strip.
        const near = [];
        for (let i = 0; i < 22; i++) near.push([between(roll, 2, 98), between(roll, 3, 97), between(roll, 0.3, 0.7)]);

        // The station: a wheel on a hub, tipped towards us. The far half of the wheel goes behind the hub, the near half in front.
        const tip = Math.round(between(roll, -20, -6));
        const RX = 27;
        const RY = 9.5;
        const C = 47;    // the height of the wheel's middle, in the ball's own 0 to 100
        const farHalf = `M${50 - RX} ${C}A${RX} ${RY} 0 0 1 ${50 + RX} ${C}`;
        const nearHalf = `M${50 - RX} ${C}A${RX} ${RY} 0 0 0 ${50 + RX} ${C}`;
        const placed = `transform="translate(50 ${C}) scale(1.18) rotate(${tip}) translate(-50 ${-C})"`;    // a little larger than drawn, and tipped
        const wheel = `<g ${placed}>
            <path d="${farHalf}" fill="none" stroke="${dark}" stroke-width="3.6"/>
            <path d="M50 ${C}L${50 - RX * 0.72} ${f(C - RY * 0.68)}M50 ${C}L${50 + RX * 0.72} ${f(C - RY * 0.68)}" stroke="${dark}" stroke-width="1"/>
            <path d="M45.4 31.5h9.2v3h-9.2zM30 28.4h13.6v5H30zM56.4 28.4H70v5H56.4z" fill="${pal.panel}"/><path d="M34.5 28.4v5M39 28.4v5M61 28.4v5M65.5 28.4v5M30 30.9h13.6M56.4 30.9H70" stroke="${light}" stroke-opacity=".5" stroke-width=".35"/>
            <path d="M49.3 26v8" stroke="${mid}" stroke-width=".8"/>
            <rect x="46.2" y="33" width="7.6" height="29" rx="3.8" fill="url(#${uid}hl)"/><path d="M46.2 41.5h7.6M46.2 54h7.6" stroke="${dark}" stroke-width=".5"/>
            <path d="M47.4 44.2h5.2M47.4 46.6h5.2M47.4 49h5.2" stroke="${pal.a}" stroke-width=".8" stroke-linecap="round"/>
            <path d="M47.6 62l-1.2 3.4h7.2L52.4 62z" fill="${dark}"/>
            <path d="M50 ${C}L${50 - RX * 0.72} ${f(C + RY * 0.68)}M50 ${C}L${50 + RX * 0.72} ${f(C + RY * 0.68)}" stroke="${mid}" stroke-width="1.1"/>
            <path d="${nearHalf}" fill="none" stroke="${mid}" stroke-width="3.8"/><path d="${nearHalf}" fill="none" stroke="${light}" stroke-width="1.1" transform="translate(0 -1.1)"/>
            <path d="${nearHalf}" fill="none" stroke="${pal.a}" stroke-width=".9" stroke-dasharray="1.1 2.4" transform="translate(0 .5)"/>
        </g>`;
        const lamps = `<g ${placed}><circle cx="${50 - RX}" cy="${C}" r="1.1" fill="#ff5a5a"/><circle cx="${50 + RX}" cy="${C}" r="1.1" fill="#6aff9a"/><circle cx="49.3" cy="25.6" r=".9" fill="#ffffff"/></g>`;

        const projector = `<defs>
            <linearGradient id="${uid}bs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.base[0]}"/><stop offset="1" stop-color="${pal.base[1]}"/></linearGradient>
            <linearGradient id="${uid}bm" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${pal.a}" stop-opacity=".4"/><stop offset="1" stop-color="${pal.a}" stop-opacity="0"/></linearGradient>
        </defs>
        <path d="M33 81L24 62H76L67 81Z" fill="url(#${uid}bm)"/>
        <path d="M30 80.4H70Q72 80.4 72.6 82.4L75.6 92.6Q76.8 97 72.6 97H27.4Q23.2 97 24.4 92.6L27.4 82.4Q28 80.4 30 80.4Z" fill="url(#${uid}bs)"/>
        <ellipse cx="50" cy="81" rx="20.6" ry="2.5" fill="${pal.base[1]}" stroke="${pal.a}" stroke-width=".8"/><ellipse cx="50" cy="81" rx="13" ry="1.3" fill="${pal.a}" opacity=".55"/>
        <path d="M33 89.6h3.4M39.4 89.6h3.4" stroke="${pal.a}" stroke-width="1.1" stroke-linecap="round"/><circle cx="64.6" cy="89.6" r="1" fill="#ff5a5a"/><path d="M27.4 93.4H72.6" stroke="#ffffff" stroke-opacity=".12" stroke-width=".5"/>`;

        return {
            ball,
            back: floorShadow(97.4, 27) + halo(ball, uid, pal.a, 0.22),
            scene,
            layers: [
                { move: 'drift', secs: 150, svg: strip(uid, 'sr', `<path d="${dots(near)}" fill="#ffffff" opacity=".9"/>`) },
                { move: 'sway', secs: 8, svg: sheet(`<defs><linearGradient id="${uid}hl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs>${wheel}`) },
                { move: 'sway blink', secs: 8, svg: sheet(lamps) },
            ],
            front: glass(ball, uid, pal.a) + projector,
        };
    },
};
