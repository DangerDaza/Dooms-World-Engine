/**
 * Where characters' memories are kept: one file for each character that
 * has any (dwe-memory-<character id>.json), in SillyTavern's user files.
 * A character with no file has no memory yet.
 *
 * Takes the same "disk" object as src/store.js, so tests run it against
 * memory. Every change is made to the memory as it stands when its turn
 * comes, one after another, so a memory pass and the Workshop never
 * write over each other.
 */

import { normalizeMemory, emptyMemory, memoryFileName, isCharacterId, isEmptyMemory } from './memory.js';

/**
 * @param {{ read(name: string): Promise<string|null>, write(name: string, text: string): Promise<void>, remove(name: string): Promise<void> }} disk
 */
export function makeMemoryStore(disk) {
    const cache = new Map();    // character id → their memory as last read or written
    const texts = new Map();    // character id → their file's text as last read or written here (null: no file)

    // One write at a time, in the order asked.
    let last = Promise.resolve();
    const inTurn = (fn) => { const run = last.then(fn, fn); last = run.catch(() => {}); return run; };

    /** A missing file is an empty memory; an unreadable one is an error, so a bad read is never saved over what is there. */
    async function load(id, fresh = false) {
        if (!isCharacterId(id)) throw new Error('Not a character');
        if (!fresh && cache.has(id)) return cache.get(id);
        const raw = await disk.read(memoryFileName(id));
        if (cache.has(id) && texts.has(id) && texts.get(id) === raw) return cache.get(id);    // unchanged since: the same record
        let memory = emptyMemory(id);
        if (raw != null) {
            let parsed;
            try { parsed = JSON.parse(raw); } catch { throw new Error(`The memory file ${memoryFileName(id)} could not be read`); }
            memory = normalizeMemory(parsed, id);
        }
        cache.set(id, memory);
        texts.set(id, raw);
        return memory;
    }

    return {
        /** A character's memory; empty when they have none yet. */
        load,

        /**
         * Changes a memory as it stands when its turn comes: `change(memory)`
         * answers the memory to save, or the same one for nothing to do.
         * Answers the memory as it stands after. A memory left with nothing
         * in it has its file removed. The file is read again first, so a
         * change another device made is not written over.
         */
        update: (id, change) => inTurn(async () => {
            const memory = await load(id, true);
            const next = change(memory);
            if (!next || next === memory) return memory;
            const clean = normalizeMemory(next, id);
            if (isEmptyMemory(clean)) {
                if (!isEmptyMemory(memory)) await disk.remove(memoryFileName(id));
                texts.set(id, null);
            } else {
                const text = JSON.stringify(clean, null, 2);
                await disk.write(memoryFileName(id), text);
                texts.set(id, text);
            }
            cache.set(id, clean);
            return clean;
        }),

        /** Removes a character's memory altogether (the character was deleted). */
        remove: (id) => inTurn(async () => {
            if (!isCharacterId(id)) return;
            const had = cache.has(id) ? !isEmptyMemory(cache.get(id)) : (await disk.read(memoryFileName(id))) != null;
            cache.set(id, emptyMemory(id));
            texts.set(id, null);
            if (had) await disk.remove(memoryFileName(id));    // SillyTavern refuses to remove a file that isn't there
        }),
    };
}
