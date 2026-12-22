/**
 * Where worlds are kept: one file per world, in SillyTavern's user files
 * (data/<user>/user/files/dwe-world-<id>.json). The settings keep only a
 * short index (id, name, counts, last change) so the Worlds screen never
 * has to open every file.
 *
 * The file side is behind a small "disk" object (read, write, remove), so
 * tests run the same store against memory. makeSillyTavernDisk() is the
 * real one.
 */

import { normalizeWorld, normalizeLook, indexEntryOf } from './model.js';
import { normalizeLibrary, emptyLibrary, LIBRARY_FILE } from './library.js';
import { mergeThree, makeLineage } from './saveMerge.js';

export const SETTINGS_KEY = 'doomsWorldEngine';
export const fileNameOf = (worldId) => `dwe-world-${worldId}.json`;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The index as kept in the settings, made safe. */
export function normalizeIndex(raw) {
    const list = isObj(raw) && Array.isArray(raw.worlds) ? raw.worlds : [];
    const seen = new Set();
    const worlds = [];
    for (const w of list) {
        if (!isObj(w) || typeof w.id !== 'string' || !/^w_[a-z0-9]{4,32}$/.test(w.id) || seen.has(w.id)) continue;
        seen.add(w.id);
        worlds.push({
            id: w.id,
            name: typeof w.name === 'string' ? w.name.slice(0, 80) : '',
            updatedAt: Number.isFinite(w.updatedAt) ? w.updatedAt : 0,
            campaigns: Number.isInteger(w.campaigns) ? w.campaigns : 0,
            stories: Number.isInteger(w.stories) ? w.stories : 0,
            chapters: Number.isInteger(w.chapters) ? w.chapters : 0,
            ...normalizeLook(w, w.id),    // how its sphere is drawn; an entry from before there were kinds reads as a planet, as its file does
        });
    }
    return { v: 1, worlds };
}

/** Where the short list of worlds is shared between devices (the settings are saved whole by SillyTavern, so a device's old copy of them can drop a world another device made). */
export const WORLDS_FILE = 'dwe-worlds.json';

/** How long a file read from disk is taken as it is before it is read again. Saves always read it again first. */
export const FRESH_MS = 3000;

/**
 * What this page last saw of each file and which version a copy came from,
 * so a save can tell when the file changed since and merge rather than write
 * over it (src/saveMerge.js).
 */
function makeSeen(now) {
    const seen = new Map();    // file → { text, value, at }
    const lineage = makeLineage();
    return {
        get: (file) => seen.get(file),
        set(file, text, value) {
            const entry = { text, value, at: now() };
            seen.set(file, entry);
            if (value) lineage.mark(value);
            return entry;
        },
        drop: (file) => seen.delete(file),
        originOf: (copy) => lineage.originOf(copy),
    };
}

/** `mine` merged with the file as it is on disk (`now`), against what `mine` was made from. */
function mergedWith(mine, base, now, normalize) {
    if (!now || !base || base === now) return normalize(mine);
    return normalize(mergeThree(base, normalize(mine), now));
}

/**
 * @param {{ read(name: string): Promise<string|null>, write(name: string, text: string): Promise<void>, remove(name: string): Promise<void>, existing?(names: string[]): Promise<Set<string>> }} disk
 * @param {{ get(): object, set(index: object): void }} settings  the index's home
 * @param {object} [opts]
 * @param {object|null} [opts.kept]  src/keptCopies.js: a copy of a world's file is kept before it is written over
 * @param {boolean} [opts.shared]  the list of worlds is also kept in `WORLDS_FILE`, where every device finds it
 * @param {() => number} [opts.now]
 * @param {object} [opts.log]
 */
export function makeStore(disk, settings, { kept = null, shared = false, now = () => Date.now(), log = console } = {}) {
    const index = () => normalizeIndex(settings.get());
    const putIndex = (worlds) => settings.set({ v: 1, worlds });
    const seen = makeSeen(now);
    let indexSeen = null;    // WORLDS_FILE's text as last read or written here

    // One write at a time, in the order asked: two parts of the app can save a world (the screens, and a chapter being played).
    let last = Promise.resolve();
    const inTurn = (fn) => { const run = last.then(fn, fn); last = run.catch(() => {}); return run; };

    function parse(id, raw) {
        let parsed;
        try { parsed = JSON.parse(raw); } catch { return null; }
        const world = normalizeWorld(parsed);
        return world && world.id === id ? world : null;
    }

    /** The world's file as it is on disk now: { text, value } (value null when it is missing or unreadable). */
    async function fresh(id) {
        const file = fileNameOf(id);
        const had = seen.get(file);
        const raw = await disk.read(file);
        const now2 = seen.get(file);
        if (now2 !== had && now2 && now2.text === raw) return now2;    // a save here landed while this was read
        if (raw == null) return { text: null, value: null };
        if (had && had.text === raw) { had.at = now(); return had; }
        const world = parse(id, raw);
        return world ? seen.set(file, raw, world) : { text: raw, value: null };
    }

    async function load(id) {
        const had = seen.get(fileNameOf(id));
        if (had && had.value && now() - had.at < FRESH_MS) return had.value;
        try { return (await fresh(id)).value; } catch (err) {
            if (had && had.value) return had.value;    // SillyTavern can't be reached: the copy held here is the best there is
            throw err;
        }
    }

    /** The shared list changed as `change(list)` says, as it stands on disk now. Answers the new list, or null when the file could not be had. */
    async function changeShared(change) {
        if (!shared) return null;
        try {
            const raw = await disk.read(WORLDS_FILE);
            let list = [];
            if (raw != null) { try { list = normalizeIndex(JSON.parse(raw)).worlds; } catch { list = index().worlds; } }
            else list = index().worlds;
            const next = change(list);
            const text = JSON.stringify({ v: 1, worlds: next });
            await disk.write(WORLDS_FILE, text);
            indexSeen = text;
            return next;
        } catch (err) {
            log.warn('[Dooms World Engine] the shared list of worlds could not be written', err);
            return null;
        }
    }

    /**
     * Writes a world. When its file changed since this page saw the version
     * `mine` was made from, the two are merged first; `restore` writes `mine`
     * as it is. Answers the world as written.
     */
    async function write(mine, { got = null, restore = false } = {}) {
        if (!mine || typeof mine.id !== 'string') throw new Error('Not a world');
        const file = fileNameOf(mine.id);
        const before = seen.get(file);
        const base = seen.originOf(mine) || (before && before.value) || null;    // what `mine` was made from
        const disk2 = got || await fresh(mine.id);
        const changed = disk2.text != null && !!before && before.text !== disk2.text;
        const clean = restore ? normalizeWorld(mine) : mergedWith(mine, base, disk2.value, normalizeWorld);
        if (!clean) throw new Error('Not a world');
        if (kept && disk2.text != null) await kept.keep(file, disk2.text, restore ? 'restore' : changed ? 'changed' : 'before', clean.name);
        const text = JSON.stringify(clean, null, 2);
        await disk.write(file, text);
        seen.set(file, text, clean);
        const entry = indexEntryOf(clean);
        const list = await changeShared((worlds) => [...worlds.filter(w => w.id !== clean.id), entry]);
        putIndex(list || [...index().worlds.filter(w => w.id !== clean.id), entry]);
        return clean;
    }

    return {
        /** The worlds, newest change first. */
        list() {
            return index().worlds.slice().sort((a, b) => (b.updatedAt - a.updatedAt) || a.name.localeCompare(b.name));
        },

        /**
         * A world, or null when its file is missing or unreadable. Read from
         * disk again once the copy held here is `FRESH_MS` old, so a change
         * made on another device is seen when a screen opens.
         */
        load,

        /** Writes the world's file first, then its index entry, so the index never names a world with no file. Merged first with any change made to the file meanwhile. */
        save: (world) => inTurn(() => write(world)),

        /**
         * Changes a world as it stands when its turn comes: `change(world)`
         * answers the world to save, or the same one for nothing to do.
         * For a change made away from the screens, which may hold an older
         * copy. Answers the world as it stands after, or null when it
         * can't be read. The file is read again first, so the change is
         * made to the world as another device may have left it.
         */
        update: (id, change) => inTurn(async () => {
            const got = await fresh(id);
            const world = got.value;
            if (!world) return null;
            const next = change(world);
            return next && next !== world ? write(next, { got }) : world;
        }),

        /** Puts a kept copy back (src/keptCopies.js): the world is written as the copy has it, and what was there is kept as a copy first. */
        restore: (id, text) => inTurn(async () => {
            const world = parse(id, text);
            if (!world) throw new Error('That copy could not be read');
            return write(world, { restore: true });
        }),

        /** Takes the world out of the index first, then removes its file. A copy is kept first, so a deleted world can be put back. */
        remove: (id) => inTurn(async () => {
            const file = fileNameOf(id);
            if (kept) {
                try {
                    const text = await disk.read(file);
                    const had = seen.get(file);
                    if (text != null) await kept.keep(file, text, 'removed', (had && had.value && had.value.name) || (index().worlds.find(w => w.id === id) || {}).name || '');
                } catch (err) { log.warn('[Dooms World Engine] a copy could not be kept before deleting a world', err); }
            }
            putIndex(index().worlds.filter(w => w.id !== id));
            const list = await changeShared((worlds) => worlds.filter(w => w.id !== id));
            if (list) putIndex(list);
            seen.drop(file);
            await disk.remove(file);
        }),

        /**
         * Reads the shared list of worlds, so a world made or deleted on
         * another device shows here. A world only this page's list names is
         * kept while its file is there. Answers whether the list changed.
         */
        refresh: () => inTurn(async () => {
            if (!shared) return false;
            const mine = index().worlds;
            let raw;
            try { raw = await disk.read(WORLDS_FILE); } catch { return false; }
            if (raw != null && raw === indexSeen) return false;
            if (raw == null) {    // no shared list yet (the first look after the update): it starts as this page's list
                if (mine.length) {
                    const text = JSON.stringify({ v: 1, worlds: mine });
                    try { await disk.write(WORLDS_FILE, text); indexSeen = text; } catch (err) { log.warn('[Dooms World Engine] the shared list of worlds could not be written', err); }
                }
                return false;
            }
            let theirs = [];
            if (raw != null) { try { theirs = normalizeIndex(JSON.parse(raw)).worlds; } catch { theirs = []; } }
            const byId = new Map(theirs.map(w => [w.id, w]));
            const onlyMine = mine.filter(w => !byId.has(w.id));
            let there = new Set(onlyMine.map(w => fileNameOf(w.id)));
            if (onlyMine.length && disk.existing) { try { there = await disk.existing(onlyMine.map(w => fileNameOf(w.id))); } catch { /* keep them all */ } }
            const list = theirs.map(w => { const m = mine.find(x => x.id === w.id); return m && m.updatedAt > w.updatedAt ? m : w; });
            for (const w of onlyMine) if (there.has(fileNameOf(w.id))) list.push(w);
            const text = JSON.stringify({ v: 1, worlds: list });
            if (text !== raw) { try { await disk.write(WORLDS_FILE, text); } catch (err) { log.warn('[Dooms World Engine] the shared list of worlds could not be written', err); } }
            indexSeen = text;
            const changed = JSON.stringify(list) !== JSON.stringify(mine);
            if (changed) putIndex(list);
            return changed;
        }),
    };
}

/**
 * The character library: one file. A missing file is an empty library; an
 * unreadable one is an error, so a bad read never gets saved over the
 * real library. A save reads the file again first and merges in what
 * another device changed meanwhile (src/saveMerge.js).
 */
export function makeLibraryStore(disk, { kept = null, now = () => Date.now() } = {}) {
    const seen = makeSeen(now);
    let last = Promise.resolve();
    const inTurn = (fn) => { const run = last.then(fn, fn); last = run.catch(() => {}); return run; };

    function parse(raw) {
        let parsed;
        try { parsed = JSON.parse(raw); } catch { throw new Error('The character library file could not be read'); }
        return normalizeLibrary(parsed);
    }

    /** The file as it is on disk now: { text, value }. */
    async function fresh() {
        const had = seen.get(LIBRARY_FILE);
        const raw = await disk.read(LIBRARY_FILE);
        const now2 = seen.get(LIBRARY_FILE);
        if (now2 !== had && now2 && now2.text === raw) return now2;
        if (raw == null) return had && had.text == null ? had : seen.set(LIBRARY_FILE, null, emptyLibrary());
        if (had && had.text === raw) { had.at = now(); return had; }
        return seen.set(LIBRARY_FILE, raw, parse(raw));
    }

    async function write(mine, { restore = false } = {}) {
        if (mine && mine.view) throw new Error('A campaign\'s view of the library is for reading; save the library itself');    // src/versions.js libraryIn
        const before = seen.get(LIBRARY_FILE);
        const base = seen.originOf(mine) || (before && before.value) || null;
        let got;
        try { got = await fresh(); } catch { got = { text: null, value: null, unreadable: true }; }    // an unreadable file is written over, after it is kept below
        const changed = got.text != null && !!before && before.text !== got.text;
        const clean = restore ? normalizeLibrary(mine) : mergedWith(mine, base, got.text == null ? null : got.value, normalizeLibrary);    // a file that is gone or unreadable has nothing to merge with
        if (kept) {
            const text = got.unreadable ? await disk.read(LIBRARY_FILE).catch(() => null) : got.text;
            if (text != null) await kept.keep(LIBRARY_FILE, text, restore ? 'restore' : changed || got.unreadable ? 'changed' : 'before', 'Characters');
        }
        const text = JSON.stringify(clean, null, 2);
        await disk.write(LIBRARY_FILE, text);
        seen.set(LIBRARY_FILE, text, clean);
        return clean;
    }

    return {
        /** The library. Read from disk again once the copy held here is `FRESH_MS` old. */
        async load() {
            const had = seen.get(LIBRARY_FILE);
            if (had && had.value && now() - had.at < FRESH_MS) return had.value;
            try { return (await fresh()).value; } catch (err) {
                if (had && had.value && !/could not be read/.test(err.message)) return had.value;    // SillyTavern can't be reached
                throw err;
            }
        },
        /** Saves the library, merged first with any change made to the file meanwhile. Answers the library as written: take it up in place of the copy saved. */
        save: (library) => inTurn(() => write(library)),
        /** Puts a kept copy back: written as the copy has it, and what was there kept as a copy first. */
        restore: (text) => inTurn(() => write(parse(text), { restore: true })),
        async savePortrait(name, base64) { await disk.writeBase64(name, base64); },
        async removeFile(name) { if (name) await disk.remove(name); },
    };
}

/** A disk in memory, for tests. */
export function makeMemoryDisk(files = {}) {
    const data = new Map(Object.entries(files));
    return {
        files: data,
        async read(name) { return data.has(name) ? data.get(name) : null; },
        async write(name, text) { data.set(name, text); },
        async writeBase64(name, base64) { data.set(name, `base64:${base64}`); },
        async readBase64(name) { const v = data.get(name); return v == null ? null : v.startsWith('base64:') ? v.slice(7) : toBase64(v); },
        async existing(names) { return new Set(names.filter(n => data.has(n))); },
        async remove(name) { data.delete(name); },
    };
}

/** Bytes to base64, which SillyTavern's file upload takes. */
export function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
}

/** UTF-8 text to base64. */
export const toBase64 = (textValue) => bytesToBase64(new TextEncoder().encode(textValue));

/**
 * The real disk: SillyTavern's user files.
 * @param {() => object} headers  SillyTavern's request headers (getRequestHeaders)
 */
export function makeSillyTavernDisk(headers, fetchFn = (...a) => fetch(...a)) {
    const post = async (url, body) => {
        const res = await fetchFn(url, { method: 'POST', headers: headers(), body: JSON.stringify(body) });
        if (!res.ok) throw new Error(`${url} answered ${res.status}`);
        return res;
    };
    return {
        async read(name) {
            const res = await fetchFn(`/user/files/${encodeURIComponent(name)}?t=${Date.now()}`, { cache: 'no-store' });
            if (res.status === 404) return null;
            if (!res.ok) throw new Error(`Reading ${name} answered ${res.status}`);
            return res.text();
        },
        async write(name, textValue) {
            await post('/api/files/upload', { name, data: toBase64(textValue) });
        },
        async writeBase64(name, base64) {
            await post('/api/files/upload', { name, data: base64 });
        },
        /** A file's bytes as base64 (a picture, for a world's export), or null when it isn't there. */
        async readBase64(name) {
            const res = await fetchFn(`/user/files/${encodeURIComponent(name)}?t=${Date.now()}`, { cache: 'no-store' });
            if (res.status === 404) return null;
            if (!res.ok) throw new Error(`Reading ${name} answered ${res.status}`);
            return bytesToBase64(new Uint8Array(await res.arrayBuffer()));
        },
        /** Which of these files are there: a Set of their names. One question for many names, so nothing is fetched to find out. */
        async existing(names) {
            const out = new Set();
            for (let i = 0; i < names.length; i += 400) {
                const batch = names.slice(i, i + 400);
                const found = await (await post('/api/files/verify', { urls: batch.map(n => `user/files/${n}`) })).json();
                for (const n of batch) if (found && found[`user/files/${n}`] === true) out.add(n);
            }
            return out;
        },
        async remove(name) {
            await post('/api/files/delete', { path: `user/files/${name}` });
        },
    };
}
