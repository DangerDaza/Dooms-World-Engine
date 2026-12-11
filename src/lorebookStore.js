/**
 * Where lorebooks are kept: one file per book in SillyTavern's user files
 * (dwe-lorebook-<id>.json), and one short list of them (dwe-lorebooks.json)
 * so the Lorebooks screen never opens every book.
 *
 * Takes the same "disk" object as src/store.js, so tests run it against
 * memory.
 */

import { normalizeBook, normalizeBookIndex, indexEntryOf, sortedBooks, bookFileName, BOOKS_FILE } from './lorebooks.js';

/**
 * @param {{ read(name: string): Promise<string|null>, write(name: string, text: string): Promise<void>, remove(name: string): Promise<void> }} disk
 */
export function makeLorebookStore(disk) {
    let index = null;    // the short list, once read
    const cache = new Map();

    /** A missing list is an empty library; an unreadable one is an error, so a bad read is never saved over the real list. */
    async function readIndex() {
        if (index) return index;
        const raw = await disk.read(BOOKS_FILE);
        if (raw == null) { index = []; return index; }
        let parsed;
        try { parsed = JSON.parse(raw); } catch { throw new Error('The lorebook list file could not be read'); }
        index = normalizeBookIndex(parsed).books;
        return index;
    }

    async function writeIndex(books) {
        await disk.write(BOOKS_FILE, JSON.stringify({ v: 1, books }, null, 2));
        index = books;
    }

    return {
        /** The short list, by name. */
        async list() { return sortedBooks(await readIndex()); },

        /** A book, or null when its file is missing or unreadable. */
        async load(id) {
            if (cache.has(id)) return cache.get(id);
            const raw = await disk.read(bookFileName(id));
            if (raw == null) return null;
            let parsed;
            try { parsed = JSON.parse(raw); } catch { return null; }
            const book = normalizeBook(parsed);
            if (!book || book.id !== id) return null;
            cache.set(id, book);
            return book;
        },

        /** Writes the book's file first, then its line in the list, so the list never names a book with no file. */
        async save(book) {
            const clean = normalizeBook(book);
            if (!clean) throw new Error('Not a lorebook');
            const books = await readIndex();
            await disk.write(bookFileName(clean.id), JSON.stringify(clean, null, 2));
            cache.set(clean.id, clean);
            await writeIndex([...books.filter(b => b.id !== clean.id), indexEntryOf(clean)]);
            return clean;
        },

        /** Takes the book off the list first, then removes its file. */
        async remove(id) {
            const books = await readIndex();
            await writeIndex(books.filter(b => b.id !== id));
            cache.delete(id);
            await disk.remove(bookFileName(id));
        },
    };
}
