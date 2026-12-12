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

/**
 * @param {{ read(name: string): Promise<string|null>, write(name: string, text: string): Promise<void>, remove(name: string): Promise<void> }} disk
 * @param {{ get(): object, set(index: object): void }} settings  the index's home
 */
export function makeStore(disk, settings) {
    const index = () => normalizeIndex(settings.get());
    const putIndex = (worlds) => settings.set({ v: 1, worlds });
    const cache = new Map();

    // One write at a time, in the order asked: two parts of the app can save a world (the screens, and a chapter being played).
    let last = Promise.resolve();
    const inTurn = (fn) => { const run = last.then(fn, fn); last = run.catch(() => {}); return run; };

    async function load(id) {
        if (cache.has(id)) return cache.get(id);
        const raw = await disk.read(fileNameOf(id));
        if (raw == null) return null;
        let parsed;
        try { parsed = JSON.parse(raw); } catch { return null; }
        const world = normalizeWorld(parsed);
        if (!world || world.id !== id) return null;
        cache.set(id, world);
        return world;
    }

    async function write(world) {
        const clean = normalizeWorld(world);
        if (!clean) throw new Error('Not a world');
        await disk.write(fileNameOf(clean.id), JSON.stringify(clean, null, 2));
        cache.set(clean.id, clean);
        const others = index().worlds.filter(w => w.id !== clean.id);
        putIndex([...others, indexEntryOf(clean)]);
        return clean;
    }

    return {
        /** The worlds, newest change first. */
        list() {
            return index().worlds.slice().sort((a, b) => (b.updatedAt - a.updatedAt) || a.name.localeCompare(b.name));
        },

        /** A world, or null when its file is missing or unreadable. */
        load,

        /** Writes the world's file first, then its index entry, so the index never names a world with no file. */
        save: (world) => inTurn(() => write(world)),

        /**
         * Changes a world as it stands when its turn comes: `change(world)`
         * answers the world to save, or the same one for nothing to do.
         * For a change made away from the screens, which may hold an older
         * copy. Answers the world as it stands after, or null when it
         * can't be read.
         */
        update: (id, change) => inTurn(async () => {
            const world = await load(id);
            if (!world) return null;
            const next = change(world);
            return next && next !== world ? write(next) : world;
        }),

        /** Takes the world out of the index first, then removes its file. */
        async remove(id) {
            putIndex(index().worlds.filter(w => w.id !== id));
            cache.delete(id);
            await disk.remove(fileNameOf(id));
        },
    };
}

/**
 * The character library: one file. A missing file is an empty library; an
 * unreadable one is an error, so a bad read never gets saved over the
 * real library.
 */
export function makeLibraryStore(disk) {
    let cached = null;
    return {
        async load() {
            if (cached) return cached;
            const raw = await disk.read(LIBRARY_FILE);
            if (raw == null) { cached = emptyLibrary(); return cached; }
            let parsed;
            try { parsed = JSON.parse(raw); } catch { throw new Error('The character library file could not be read'); }
            cached = normalizeLibrary(parsed);
            return cached;
        },
        async save(library) {
            if (library && library.view) throw new Error('A campaign\'s view of the library is for reading; save the library itself');    // src/versions.js libraryIn
            const clean = normalizeLibrary(library);
            await disk.write(LIBRARY_FILE, JSON.stringify(clean, null, 2));
            cached = clean;
            return clean;
        },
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
