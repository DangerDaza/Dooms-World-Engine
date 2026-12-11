/**
 * What the sphere drawings share: a seeded dice, shapes, and the glass.
 *
 * Pure. Everything here returns SVG as text. A drawing is never the same
 * twice for two seeds and always the same for one, so a world keeps its
 * face from one visit to the next.
 */

/** A number with one decimal at most, as text: keeps the markup short. */
export const f = (n) => String(Math.round(n * 10) / 10);

/** A dice that gives the same throws for the same seed (0 to 1, never 1). */
export function dice(seed) {
    let a = (Math.floor(seed) >>> 0) + 0x9e3779b9;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const between = (roll, lo, hi) => lo + roll() * (hi - lo);
export const pick = (roll, list) => list[Math.floor(roll() * list.length)];

/**
 * A closed, rounded shape around (cx, cy), as a path's `d`: `n` points at
 * uneven distances, joined by curves through the middles between them.
 */
export function blob(roll, cx, cy, rx, ry, n = 9, rough = 0.4) {
    const pts = [];
    for (let i = 0; i < n; i++) {
        const a = ((i + between(roll, -0.25, 0.25)) / n) * Math.PI * 2;
        const k = 1 - rough / 2 + roll() * rough;
        pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
    }
    return rounded(pts);
}

/** A closed path that passes smoothly round the given corner points. */
export function rounded(pts) {
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const last = pts[pts.length - 1];
    const start = mid(last, pts[0]);
    let d = `M${f(start[0])} ${f(start[1])}`;
    for (let i = 0; i < pts.length; i++) {
        const m = mid(pts[i], pts[(i + 1) % pts.length]);
        d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f(m[0])} ${f(m[1])}`;
    }
    return `${d}Z`;
}

/**
 * Something in a tile that slides past for ever, drawn again at the tile's
 * other edge where it hangs over one, so no seam shows. `reach` is how far
 * it spreads either side of cx.
 */
export function wrapped(d, cx, reach, attrs = '') {
    const at = attrs ? ` ${attrs}` : '';
    let out = `<path d="${d}"${at}/>`;
    if (cx - reach < 0) out += `<path d="${d}"${at} transform="translate(100)"/>`;
    if (cx + reach > 100) out += `<path d="${d}"${at} transform="translate(-100)"/>`;
    return out;
}

/** Many small rectangles as one path (windows, stars as squares): [[x, y, w, h], …]. */
export const rects = (list) => list.map(([x, y, w, h]) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`).join('');

/** Many small dots as one path: [[x, y, r], …]. */
export const dots = (list) => list.map(([x, y, r]) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0z`).join('');

/**
 * Where a kind's ball sits in its square (0 to 100 each way), and how big.
 * A kind with a stand leaves room for it under the ball.
 */
export const BALL = Object.freeze({
    alone: { cx: 50, cy: 50, r: 44 },      // nothing under it
    stood: { cx: 50, cy: 45, r: 40 },      // on a base or a cradle
});

/**
 * The glass over a ball: a brighter rim, a long shine at the upper left
 * and a thin one along the rim opposite. `tint` colours the rim.
 */
export function glass({ cx, cy, r }, uid, tint = '#ffffff') {
    return `<defs>
        <radialGradient id="${uid}gl"><stop offset=".78" stop-color="${tint}" stop-opacity="0"/><stop offset=".95" stop-color="${tint}" stop-opacity=".14"/><stop offset="1" stop-color="#ffffff" stop-opacity=".4"/></radialGradient>
        <linearGradient id="${uid}sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".5"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
    </defs>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${uid}gl)"/>
    <path d="M${f(cx - r * 0.78)} ${f(cy - r * 0.2)}A${f(r * 0.82)} ${f(r * 0.82)} 0 0 1 ${f(cx - r * 0.12)} ${f(cy - r * 0.8)}A${f(r * 1.05)} ${f(r * 1.05)} 0 0 0 ${f(cx - r * 0.78)} ${f(cy - r * 0.2)}Z" fill="url(#${uid}sh)"/>
    <path d="M${f(cx + r * 0.5)} ${f(cy + r * 0.78)}A${f(r * 0.93)} ${f(r * 0.93)} 0 0 0 ${f(cx + r * 0.85)} ${f(cy + r * 0.37)}" fill="none" stroke="#ffffff" stroke-opacity=".22" stroke-width="${f(r * 0.03)}" stroke-linecap="round"/>`;
}

/** The soft shadow a stand throws on the floor. */
export const floorShadow = (cy = 96, rx = 30) => `<ellipse cx="50" cy="${cy}" rx="${rx}" ry="3" fill="#000000" opacity=".4"/>`;

/** A glow behind a ball, fading outwards. */
export function halo({ cx, cy, r }, uid, colour, strength = 0.4) {
    return `<defs><radialGradient id="${uid}ha"><stop offset=".72" stop-color="${colour}" stop-opacity="${strength}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient></defs>
    <circle cx="${cx}" cy="${cy}" r="${f(r * 1.2)}" fill="url(#${uid}ha)"/>`;
}

/**
 * A strip twice as wide as the ball that can slide past it for ever: `tile`
 * is drawn 0 to 100 and repeated at 100. Whatever hangs over one edge of
 * the tile must be drawn again at the other, or a seam shows.
 */
export const strip = (uid, name, tile) => `<svg viewBox="0 0 200 100" preserveAspectRatio="none" focusable="false"><defs><g id="${uid}${name}">${tile}</g></defs><use href="#${uid}${name}"/><use href="#${uid}${name}" x="100"/></svg>`;

/** The same, twice as tall, for things that fall. */
export const column = (uid, name, tile) => `<svg viewBox="0 0 100 200" preserveAspectRatio="none" focusable="false"><defs><g id="${uid}${name}">${tile}</g></defs><use href="#${uid}${name}"/><use href="#${uid}${name}" y="100"/></svg>`;

/** A layer the size of the ball, for things that bob, blink or sway where they are. */
export const sheet = (inner) => `<svg viewBox="0 0 100 100" focusable="false">${inner}</svg>`;
