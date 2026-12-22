/**
 * Saves that don't undo each other (Dazia, 22 Dec 2026: "Sure do it", to
 * stopping a phone and a PC from saving over each other's changes).
 *
 * A file of ours is read into the page and saved back whole. When the file
 * changed meanwhile (another device saved it, or another part of this page
 * saved a newer copy), the copy being saved is merged with the file as it is
 * now, against the version it was made from:
 *
 *   mergeThree(base, mine, theirs)
 *
 * What only one side changed is taken from that side; where both changed the
 * same thing, this page's change wins. Lists of records (anything with an
 * `id`, and a character's versions, keyed by `campaign`) are merged record by
 * record, so a character added on the phone and another changed on the PC
 * both stay. A record one side removed and the other changed is kept: a
 * change is never lost to a removal. Lists of plain values (lorebook names,
 * aliases) take what each side added and removed.
 *
 * `makeLineage()` says which version a copy was made from: every object of a
 * version the store hands out is remembered, and a copy being saved still
 * holds most of them (the model's functions copy only what they change).
 *
 * Pure: no SillyTavern, no page.
 */

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Whether two values hold the same data. */
export function same(a, b) {
    if (a === b) return true;
    if (Array.isArray(a)) {
        if (!Array.isArray(b) || a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
        return true;
    }
    if (isObj(a)) {
        if (!isObj(b)) return false;
        const ka = Object.keys(a).filter(k => a[k] !== undefined);
        const kb = Object.keys(b).filter(k => b[k] !== undefined);
        if (ka.length !== kb.length) return false;
        for (const k of ka) if (!same(a[k], b[k])) return false;
        return true;
    }
    return false;
}

/** The key a list's records are known by: 'id', 'campaign' (a character's versions), or '' for a list of anything else. */
function keyOf(...lists) {
    const all = lists.flatMap(l => (Array.isArray(l) ? l : []));
    if (!all.length) return '';
    for (const key of ['id', 'campaign']) {
        if (all.every(r => isObj(r) && typeof r[key] === 'string' && r[key])) {
            const unique = lists.every(l => !Array.isArray(l) || new Set(l.map(r => r[key])).size === l.length);
            if (unique) return key;
        }
    }
    return '';
}

const isPlain = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v);

function mergeLists(base, mine, theirs) {
    const b = Array.isArray(base) ? base : [];
    const key = keyOf(b, mine, theirs);
    if (key) {
        const byKey = (list) => new Map(list.map(r => [r[key], r]));
        const B = byKey(b), M = byKey(mine), T = byKey(theirs);
        const out = [];
        for (const m of mine) {
            const k = m[key];
            if (T.has(k)) out.push(mergeThree(B.get(k), m, T.get(k)));
            else if (!B.has(k)) out.push(m);    // new here
            else if (!same(B.get(k), m)) out.push(m);    // removed there, changed here: kept
            // removed there and untouched here: gone
        }
        for (const t of theirs) {
            const k = t[key];
            if (M.has(k)) continue;
            if (!B.has(k)) out.push(t);    // new there
            else if (!same(B.get(k), t)) out.push(t);    // removed here, changed there: kept
        }
        return out;
    }
    if ([b, mine, theirs].every(l => l.every(isPlain))) {
        const has = (list, v) => list.some(x => x === v);
        const removed = b.filter(v => !has(mine, v));
        const added = mine.filter(v => !has(b, v));
        const out = theirs.filter(v => !has(removed, v));
        for (const v of added) if (!has(out, v)) out.push(v);
        return out;
    }
    return mine;
}

/**
 * `mine` and `theirs` merged against `base`, the version `mine` was made
 * from. `undefined` stands for "not there". Where both changed the same
 * value, `mine` wins.
 */
export function mergeThree(base, mine, theirs) {
    if (same(mine, theirs)) return mine;
    if (same(base, mine)) return theirs;
    if (same(base, theirs)) return mine;
    if (isObj(mine) && isObj(theirs)) {
        const b = isObj(base) ? base : {};
        const out = {};
        const keys = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])];
        for (const k of keys) {
            const v = mergeThree(b[k], mine[k], theirs[k]);
            if (v !== undefined) out[k] = v;
        }
        return out;
    }
    if (Array.isArray(mine) && Array.isArray(theirs)) return mergeLists(base, mine, theirs);
    return mine;
}

/** Every object and list inside a value, the value itself included. */
function eachObject(value, fn, depth = 0) {
    if (value === null || typeof value !== 'object' || depth > 12) return;
    fn(value);
    for (const v of Array.isArray(value) ? value : Object.values(value)) eachObject(v, fn, depth + 1);
}

/**
 * Which version a copy was made from. `mark(version)` remembers a version the
 * store hands out; `originOf(copy)` answers the remembered version most of
 * the copy's objects came from, or null when none did (a copy built afresh).
 * Only the last `keep` versions are remembered.
 */
export function makeLineage(keep = 8) {
    const of = new WeakMap();    // object → the version it belongs to
    const kept = [];
    return {
        mark(version) {
            if (!version || typeof version !== 'object') return;
            eachObject(version, (o) => { if (!of.has(o)) of.set(o, version); });
            kept.push(version);
            while (kept.length > keep) kept.shift();
        },
        originOf(copy) {
            if (!copy || typeof copy !== 'object') return null;
            if (of.has(copy) && kept.includes(of.get(copy))) return of.get(copy);
            const votes = new Map();
            eachObject(copy, (o) => {
                const v = of.get(o);
                if (v && kept.includes(v)) votes.set(v, (votes.get(v) || 0) + 1);
            });
            let best = null, most = 0;
            for (const [v, n] of votes) if (n > most || (n === most && kept.indexOf(v) > kept.indexOf(best))) { best = v; most = n; }
            return best;
        },
    };
}
