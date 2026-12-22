/**
 * Kept copies: the last few versions of each world's file and of the
 * character file, so a save that went wrong can be undone (Dazia, 22 Dec
 * 2026: "Sure do it", to keeping "the last few copies of each world and the
 * character file automatically"). Not a backup of SillyTavern: its chats and
 * settings are its own.
 *
 * A copy is taken of the file as it is on disk, just before it is written
 * over:
 *   - at most every `KEEP_EVERY` for ordinary saves (`before`), so typing in
 *     the Workshop doesn't make a copy a keystroke;
 *   - always when the file was changed elsewhere since this page last saw it
 *     (`changed`: another device saved it, and the two are being merged);
 *   - always before a copy is put back (`restore`) and before a world is
 *     deleted (`removed`), so both can be undone too.
 *
 * Each copy is a file of its own (`dwe-kept-<file>-<ms>.json`), and the list
 * of them is `dwe-kept.json`. At most `KEEP` copies are kept of each file;
 * the oldest go first.
 *
 * Takes the same "disk" object as src/store.js, so it runs against memory.
 */

export const KEPT_LIST = 'dwe-kept.json';
export const KEEP = 5;
export const KEEP_EVERY = 15 * 60 * 1000;
export const WHY = Object.freeze(['before', 'changed', 'restore', 'removed']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const FILE = /^dwe-[A-Za-z0-9_.-]+\.json$/;

/** The name of a copy of `file` taken at `at`. */
export function copyNameOf(file, at) {
    const stem = file.replace(/^dwe-/, '').replace(/\.json$/, '');
    return `dwe-kept-${stem}-${Math.round(at)}.json`;
}

/** The list as kept in its file, made safe. */
export function normalizeKept(raw) {
    const out = [];
    const seen = new Set();
    for (const c of isObj(raw) && Array.isArray(raw.copies) ? raw.copies : []) {
        if (!isObj(c) || typeof c.of !== 'string' || !FILE.test(c.of) || typeof c.id !== 'string' || !/^dwe-kept-[A-Za-z0-9_.-]+\.json$/.test(c.id) || seen.has(c.id)) continue;
        if (!Number.isFinite(c.at)) continue;
        seen.add(c.id);
        out.push({ id: c.id, of: c.of, at: c.at, why: WHY.includes(c.why) ? c.why : 'before', name: typeof c.name === 'string' ? c.name.slice(0, 80) : '' });
    }
    return { v: 1, copies: out };
}

/** Whether a copy of `file` is due before an ordinary save. */
export function copyDue(list, file, now, why = 'before') {
    if (why !== 'before') return true;
    const newest = list.copies.filter(c => c.of === file).reduce((m, c) => Math.max(m, c.at), -Infinity);
    return !(now - newest < KEEP_EVERY);
}

/** The list with a copy added, and the copies of that file past `KEEP` taken off: { list, gone }. */
export function withCopy(list, copy) {
    const copies = [...list.copies.filter(c => c.id !== copy.id), copy];
    const mine = copies.filter(c => c.of === copy.of).sort((a, b) => b.at - a.at);
    const gone = mine.slice(KEEP).map(c => c.id);
    return { list: { v: 1, copies: copies.filter(c => !gone.includes(c.id)) }, gone };
}

/** The copies grouped by file, newest file and newest copy first: [{ of, name, copies }]. */
export function groupKept(list) {
    const groups = new Map();
    for (const c of list.copies) {
        if (!groups.has(c.of)) groups.set(c.of, []);
        groups.get(c.of).push(c);
    }
    return [...groups.entries()]
        .map(([of, copies]) => {
            const sorted = copies.slice().sort((a, b) => b.at - a.at);
            return { of, name: sorted.find(c => c.name)?.name || '', copies: sorted };
        })
        .sort((a, b) => b.copies[0].at - a.copies[0].at);
}

/**
 * @param {{ read(name: string): Promise<string|null>, write(name: string, text: string): Promise<void>, remove(name: string): Promise<void> }} disk
 * @param {{ now?: () => number, log?: object }} [opts]
 */
export function makeKeptCopies(disk, { now = () => Date.now(), log = console } = {}) {
    let held = null;    // the list as last read or written here
    let last = Promise.resolve();
    const inTurn = (fn) => { const run = last.then(fn, fn); last = run.catch(() => {}); return run; };

    async function readList() {
        const raw = await disk.read(KEPT_LIST);
        let parsed = null;
        if (raw != null) { try { parsed = JSON.parse(raw); } catch { parsed = null; } }
        held = normalizeKept(parsed);
        return held;
    }

    return {
        /**
         * Keeps `text` (the file as it is on disk now) as a copy of `file`,
         * when one is due. `name` is what the file is called on screen (a
         * world's name). Never throws: a copy that could not be made must
         * not stop the save it comes before.
         */
        keep: (file, text, why = 'before', name = '') => inTurn(async () => {
            if (typeof text !== 'string' || !text || !FILE.test(file)) return null;
            try {
                const t = now();
                if (!copyDue(held || await readList(), file, t, why)) return null;
                const list = await readList();    // as it is now: another device may have kept copies too
                const copy = { id: copyNameOf(file, t), of: file, at: t, why: WHY.includes(why) ? why : 'before', name: String(name || '').slice(0, 80) };
                await disk.write(copy.id, text);
                const next = withCopy(list, copy);
                await disk.write(KEPT_LIST, JSON.stringify(next.list));
                held = next.list;
                for (const id of next.gone) { try { await disk.remove(id); } catch { /* already gone */ } }
                return copy;
            } catch (err) {
                log.warn('[Dooms World Engine] a copy could not be kept before saving', file, err);
                return null;
            }
        }),

        /** Every copy, as the list's file has it now. */
        list: () => inTurn(readList),

        /** A copy's text, or null when its file is gone. */
        read: (id) => disk.read(id),
    };
}
