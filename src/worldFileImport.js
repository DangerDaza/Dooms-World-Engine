/**
 * Bringing a world's file in (src/worldFile.js says what the file is and
 * plans the import): reading what is here to compare it with, and doing
 * what the plan says.
 *
 * Nothing that is here is written over unless the plan says so, and the
 * plan only says so for a choice made on the screen. The order of the
 * writing keeps a stopped import harmless: pictures and chats first (new
 * files nothing points at yet), then lorebooks, then the characters, and
 * the world last, so a world only ever appears with everything it points
 * at already there. Run again after a stop, it carries on.
 *
 * No SillyTavern and no page: it is handed the stores, the disk and `st`
 * (src/sillytavern.js), so it runs against memory under `npm test`.
 */

import { locateChapter, chapterName, setChapter } from './model.js';
import { findCharacter } from './library.js';
import { chatFileName, chapterRef } from './chapters.js';
import { joinNames } from './play.js';
import { sameBookName } from './lorebooks.js';
import { textLines, pictureOf, chatOf, picturesOf, freeName, keptMetadata } from './worldFile.js';

/**
 * What is here now, for `planImport` to compare a file with.
 * @param {object} found  what `inspectFile` read
 * @param {{ store: object, characters: object, lorebooks: object, disk: object }} deps
 */
export async function lookHere(found, { store, characters, lorebooks, disk }) {
    const id = found.world.id;
    let worldHere = store.list().find(w => w.id === id) || null;
    if (!worldHere) {
        const loaded = await store.load(id);    // a file the list has lost track of is still a world that is here
        if (loaded) worldHere = { id: loaded.id, name: loaded.name, updatedAt: loaded.updatedAt, campaigns: loaded.campaigns.length, stories: 0, chapters: 0 };
    }
    const library = await characters.load();
    const bookNames = await lorebooks.names({ fresh: true });    // SillyTavern's lorebooks, as it has them now
    const sameBooks = new Map();
    for (const book of found.books) {
        const there = bookNames.find(n => sameBookName(n, book.name));    // capitals aside: SillyTavern keeps a book as a file
        if (!there) continue;
        let mine = null;
        try { mine = await lorebooks.raw(there); } catch { mine = null; }
        sameBooks.set(there, mine);
    }
    const names = [...new Set(found.characters.flatMap(c => picturesOf(c)))];
    const onDisk = names.length ? await disk.existing(names) : new Set();
    return { worldHere, library, bookNames, sameBooks, onDisk };
}

/**
 * Does what a plan says.
 *
 * @param {Blob|string} source   the file, read through once more for its chats and pictures
 * @param {object} plan          from `planImport`
 * @param {{ store: object, characters: object, lorebooks: object, disk: object, st: object }} deps
 * @param {{ onProgress?: (p: { done: number, total: number, what: string }) => void }} [opt]
 * @returns {Promise<{ world: object, chats: number, pictures: number, lorebooks: number, added: number, changed: number, noChat: number }>}
 */
export async function runImport(source, plan, { store, characters, lorebooks, disk, st }, { onProgress = null, log = console, now = () => Date.now() } = {}) {
    const total = plan.pictures.write.size + plan.chats.size + plan.books.write.length + (plan.library ? 1 : 0) + 1;
    let done = 0;
    const step = (what) => { if (onProgress) onProgress({ done, total, what }); done++; };

    let world = plan.world;
    const people = plan.library || await characters.load();
    const refOf = (chapterId) => {
        const where = locateChapter(world, chapterId);
        return where ? { ...where, ref: chapterRef(world.id, where.campaign.id, where.story.id, chapterId) } : null;
    };

    // The chat files the stage card has, so a new one never lands on one of them.
    let known = null;
    try { known = await st.stageChats(); } catch (err) { log.warn('[Dooms World Engine] the stage card\'s chats could not be listed', err); }
    const taken = new Set((known || []).map(n => n.toLowerCase()));
    async function nameFor(wanted) {
        if (known) return freeName(wanted, taken);
        for (let n = 1; n < 200; n++) {    // SillyTavern would not list them: each name is asked about on its own
            const name = n === 1 ? wanted : `${wanted} (${n})`;
            if (!taken.has(name.toLowerCase()) && !await st.chatExists(name)) return name;
        }
        throw new Error('No free name for a chapter\'s chat');
    }

    // Once through the file: each picture the plan wants is written, and each chat becomes a new chat file.
    const wrote = { pictures: 0, chats: 0 };
    const seen = new Set();
    for await (const text of textLines(source)) {
        let record = null;
        try { record = JSON.parse(text); } catch { continue; }
        if (record && record.kind === 'picture') {
            const picture = pictureOf(record);
            if (!picture || !plan.pictures.write.has(picture.name) || seen.has(picture.name)) continue;
            seen.add(picture.name);
            step('pictures');
            await disk.writeBase64(picture.name, picture.data);
            wrote.pictures++;
        } else if (record && record.kind === 'chat') {
            const chat = chatOf(record);
            const chapterId = chat && plan.chats.get(chat.chapter);
            const at = chapterId && !seen.has(chapterId) ? refOf(chapterId) : null;
            if (!at) continue;
            seen.add(chapterId);
            step('chats');
            const fileName = await nameFor(chatFileName(chapterName(at.chapter, at.number), chapterId));
            taken.add(fileName.toLowerCase());
            const players = at.chapter.players.map(id => findCharacter(people, id)).filter(Boolean);
            const header = chat.header || {};
            await st.createChat({
                fileName,
                userName: joinNames(players.map(p => p.name)) || (typeof header.user_name === 'string' ? header.user_name : '') || 'You',
                messages: chat.messages,
                ref: at.ref,
                metadata: keptMetadata(chat.header),
                created: typeof header.create_date === 'string' ? header.create_date : '',
            });
            world = setChapter(world, chapterId, { chat: fileName }, world.updatedAt);
            wrote.chats++;
        }
    }

    for (const book of plan.books.write) {    // into SillyTavern: a new book, or, only where the screen was told so, in place of the one of that name
        step('lorebooks');
        await lorebooks.put(book.name, book.data, { replace: book.replace === true });
    }

    if (plan.library) {
        step('characters');
        await characters.save(plan.library);
        for (const name of plan.pictures.remove) {    // pictures only the replaced characters used; the library no longer names them
            try { await characters.removeFile(name); } catch (err) { log.warn('[Dooms World Engine] an old picture was not removed', err); }
        }
    }

    step('world');
    const saved = await store.save({ ...world, updatedAt: now() });
    if (onProgress) onProgress({ done: total, total, what: '' });
    let noChat = 0;
    for (const c of saved.campaigns) for (const s of c.stories) for (const ch of s.chapters) if (!ch.chat) noChat++;
    return { world: saved, chats: wrote.chats, pictures: wrote.pictures, lorebooks: plan.books.write.length, added: plan.characters.added.length, changed: plan.characters.changed.length, noChat };
}
