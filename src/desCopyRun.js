/**
 * Doing what "Copy from DES" planned (src/desCopyPlan.js). It only ever
 * reads Doom's Enhancement Suite (DES): every chat, lorebook and picture
 * is read and written anew among Dooms World Engine's own files, and
 * nothing of DES's or SillyTavern's own is changed.
 *
 * It is handed everything it touches (the stores, the disk, `st`, and a
 * small `source` that reads DES), so it runs against memory under
 * `npm test`.
 *
 * The order keeps a stopped copy harmless, and a second run carries on
 * where the first stopped, because each thing made is marked with where
 * it came from at the moment it is made:
 *   1 what has no home here yet (maps, places, clocks, news) is saved
 *     untouched in one file, for later features to fill from;
 *   2 the settings that have a counterpart, when asked for;
 *   3 the campaigns, and the worlds new ones need;
 *   4 the lorebooks DES uses, attached where DES had them;
 *   5 the characters, their pictures and their campaign versions
 *     (src/desImportRun.js, as before);
 *   6 each story's scenes as chapters, a chat at a time: the chat file
 *     first, then the chapter that points at it;
 *   7 what each story carried: items, quests, and what its canon ledger
 *     and scene records say, once.
 *
 * Worlds are changed with `store.update`, a small change at a time, so a
 * chapter being played meanwhile and this never undo each other.
 */

import { newId, makeWorld, findCampaign, findStory, displayName, MAX_ABOUT, MAX_SUMMARY } from './model.js';
import { updateCharacter } from './library.js';
import { placesIn } from './versions.js';
import { chatFileName, chapterRef } from './chapters.js';
import { joinNames } from './play.js';
import { freeName } from './worldFile.js';
import { runDesImport } from './desImportRun.js';
import { readDesWorlds, settingsFromDes, madeInDes, stateOf, STATE_STORES } from './desWorlds.js';
import { cleanChat } from './desChat.js';
import { planCopy, MARK, markOf } from './desCopyPlan.js';
import { isSillyTavernBook, bookFromSillyTavern } from './lorebookSillyTavern.js';
import { linkedAt, setLinked } from './lorebookLinks.js';
import { putItem, STASH, PACK_SIZES, STASH_SIZES } from './items.js';
import { SPEEDS, CAPS } from './voicePlay.js';
import { addQuest, endQuest, changeQuests, titleKey } from './quests.js';
import { makeCanonBook, applyCanon } from './canonBook.js';
import { withPart, addFacts, clip, MAX_FACT } from './memory.js';

/** Where what has no home here yet is kept, as DES had it. */
export const KEPT_FILE = 'dwe-des-kept.json';

const lower = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Everything a plan is made from, read fresh: DES as it is now, and what is here now. Changes nothing. */
export async function lookAtDes({ source, store, characters, books, stBooks = null, prefs = null }, { log = console } = {}) {
    const raw = source ? source.settings() : null;
    if (!raw) return null;
    const des = readDesWorlds(raw, { cardName: (avatar) => { const card = source.card ? source.card(avatar) : null; return card ? card.name : ''; } });
    let found = null;
    try { found = source.read(); } catch (err) { log.warn('[Dooms World Engine] DES\'s characters could not be read', err); }
    const worlds = [];
    for (const line of store.list()) {
        let world = null;
        try { world = await store.load(line.id); } catch (err) { log.warn('[Dooms World Engine] a world could not be read', err); }
        if (world) worlds.push(world);
    }
    const library = await characters.load();
    const bookList = books ? await books.list() : [];
    let names = null;
    try { names = stBooks ? await stBooks.names() : null; } catch (err) { log.warn('[Dooms World Engine] SillyTavern\'s lorebooks could not be listed', err); }
    const kept = prefs ? prefs.get() || {} : {};
    const sizes = { packSizes: PACK_SIZES, stashSizes: STASH_SIZES, speeds: SPEEDS, caps: CAPS };
    return {
        des, found, worlds, library, books: bookList, stBooks: Array.isArray(names) ? names.filter(n => typeof n === 'string') : null,
        settings: { values: settingsFromDes(raw, sizes), copiedAt: Number(kept.settingsAt) || 0 },
        voices: { made: madeInDes(raw), here: prefs && prefs.voices ? prefs.voices() : [] },
        keptAt: Number(kept.keptAt) || 0,
    };
}

/** The plan for what was looked at, with the person's choices. */
export const planFor = (seen, choices = {}) => planCopy({ ...seen, choices });

// ─── Small changes to a world, each made to the world as the store holds it ─

const stamp = (key, now) => ({ from: 'des', key, at: now });
const touched = (world, campaigns, now) => ({ ...world, campaigns, updatedAt: now });

function withCampaign(world, record, now) {
    if (world.campaigns.some(c => markOf(c) === markOf(record))) return world;
    return touched(world, [...world.campaigns, record], now);
}

function changeCampaign(world, campaignId, change, now) {
    let hit = false;
    const campaigns = world.campaigns.map(c => {
        if (c.id !== campaignId) return c;
        const next = change(c);
        if (next && next !== c) { hit = true; return next; }
        return c;
    });
    return hit ? touched(world, campaigns, now) : world;
}

const changeStory = (world, campaignId, storyId, change, now) => changeCampaign(world, campaignId, (c) => {
    let hit = false;
    const stories = c.stories.map(s => {
        if (s.id !== storyId) return s;
        const next = change(s);
        if (next && next !== s) { hit = true; return next; }
        return s;
    });
    return hit ? { ...c, stories } : c;
}, now);

/** The first words of a record, for a chapter's line in the list: whole sentences where they fit. */
function summaryOf(recap) {
    const text = String(recap || '').replace(/\s+/g, ' ').trim();
    if (text.length <= MAX_SUMMARY) return text;
    const cut = text.slice(0, MAX_SUMMARY);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    return end > 60 ? cut.slice(0, end + 1) : `${cut.slice(0, MAX_SUMMARY - 1).trimEnd()}…`;
}

/** A record as lines for a story's history: its sentences. */
function sentences(recap) {
    return String(recap || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?]["'”’)]?)\s+(?=[A-Z"'“‘(])/).map(s => s.trim()).filter(Boolean);
}

/** The player characters a chat was played as: the names on the person's own messages, else the story's own player. */
function playersOf(names, fallback, library) {
    const players = library.characters.filter(c => c.kind === 'player');
    const find = (name) => players.find(c => lower(c.name) === lower(name)) || players.find(c => c.aliases.some(a => lower(a) === lower(name)));
    const out = [];
    for (const name of names) { const c = find(name); if (c && !out.includes(c)) out.push(c); }
    if (!out.length && fallback) { const c = find(fallback); if (c) out.push(c); }
    return out.slice(0, 8);
}

/** A character by a name the story used for them, or null. Names that two characters share name nobody. */
function characterNamed(library, name) {
    const want = lower(name);
    if (!want) return null;
    const hits = library.characters.filter(c => lower(c.name) === want || c.aliases.some(a => lower(a) === want));
    return hits.length === 1 ? hits[0] : null;
}

/**
 * Does the copy.
 *
 * @param {object} deps
 * @param {object} deps.source      reads DES: { settings(), read(), card(avatar), readChat({ card, file }), loadPicture(address), listSprites(name) }
 * @param {object} deps.store       worlds
 * @param {object} deps.characters  the character library
 * @param {object} deps.books       the lorebooks for a writer away from their screens: { list(), load(id), add(book), alter(id, fn) }
 * @param {object} [deps.stBooks]   SillyTavern's own lorebooks, only read: { names(), read(name) }
 * @param {object} deps.items       the item store (src/itemStore.js)
 * @param {object} deps.memories    characters' memories (src/memoryStore.js)
 * @param {object} deps.disk        the files
 * @param {object} deps.st          src/sillytavern.js: chapters' chats are written through it
 * @param {object} [deps.prefs]     { get(), set(mark), apply(values) => string[], slots() => { packSlots, stashSlots } }
 * @param {object} choices          what the person chose on the screen (src/desCopyPlan.js)
 * @param {object} [opt]            { onProgress({ done, total, what, name }), now, random, log }
 */
export async function runDesCopy(deps, choices = {}, { onProgress = () => {}, now = () => Date.now(), random = Math.random, log = console } = {}) {
    const { source, store, characters, books, stBooks = null, items = null, memories = null, disk, st, prefs = null } = deps;
    const seen = await lookAtDes(deps, { log });
    if (!seen) throw new Error('DES was not found');
    const plan = planFor(seen, choices);
    const { des, found } = seen;
    const result = { worlds: 0, campaigns: 0, stories: 0, chapters: 0, noChat: 0, marked: 0, books: 0, entries: 0, missedBooks: [...plan.lore.missing], attached: 0, characters: null, items: 0, itemsLeft: [], quests: 0, canon: 0, facts: 0, history: 0, settings: [], voices: 0, kept: false, changed: [] };
    const changed = new Set();
    const update = async (worldId, change) => { const w = await store.update(worldId, change); if (w) changed.add(worldId); return w; };

    const total = (plan.kept.worlds + plan.kept.maps + plan.kept.news > 0 ? 1 : 0) + plan.counts.campaigns + plan.counts.books + plan.counts.characters + plan.counts.chapters + plan.counts.states;
    let done = 0;
    const step = (what, name = '') => onProgress({ done: Math.min(done++, total), total, what, name });

    // 1. What has no home here yet, untouched.
    if (plan.kept.worlds + plan.kept.maps + plan.kept.news > 0) {
        step('kept');
        await disk.write(KEPT_FILE, JSON.stringify({ v: 1, from: 'des', savedAt: now(), ...des.kept }));
        if (prefs) prefs.set({ ...(prefs.get() || {}), keptAt: now() });
        result.kept = true;
    }

    // 2. Settings, first, so the items below go into packs of the size DES had.
    if (plan.settings.on && prefs && prefs.apply) {
        result.settings = (await prefs.apply(plan.settings.values)) || [];
        prefs.set({ ...(prefs.get() || {}), settingsAt: now() });
    }
    // The voices made with Google in DES go on the list of voices a character can be given. Added only: none here is changed or taken off.
    if (plan.voices && plan.voices.fresh.length && prefs && prefs.addVoices) {
        await prefs.addVoices(plan.voices.fresh);
        result.voices = plan.voices.fresh.length;
    }

    // 3. Campaigns, and the worlds new ones need.
    const placed = new Map();       // DES campaign id → { worldId, campaignId, fresh }: fresh when it was made or first tied to DES's on this run
    const madeWorlds = new Map();   // a new world's key → its id
    for (const c of plan.campaigns) {
        if (c.to.kind === 'none') continue;
        const mark = stamp(MARK.campaign(c.id), now());
        if (c.to.kind === 'here') {
            let fresh = false;
            await update(c.to.worldId, (w) => changeCampaign(w, c.to.campaignId, (old) => { if (markOf(old)) return old; fresh = true; return { ...old, imported: mark }; }, now()));
            placed.set(c.id, { worldId: c.to.worldId, campaignId: c.to.campaignId, fresh: fresh || !c.to.linked });
            continue;
        }
        step('campaigns', c.name);
        const record = { id: newId('c', random), name: c.to.campaignName, icon: '', about: '', lorebooks: [], createdAt: now(), stories: [], imported: mark };
        let worldId = c.to.worldId;
        if (c.to.newWorld) {
            worldId = madeWorlds.get(c.to.newWorld.key) || '';
            if (!worldId) {
                const made = makeWorld(c.to.newWorld.name, now(), random);
                const world = { ...made, about: String(c.to.newWorld.about || '').slice(0, MAX_ABOUT), campaigns: [record], ...(c.to.newWorld.from ? { imported: stamp(MARK.world(c.to.newWorld.from), now()) } : {}) };
                const saved = await store.save(world);
                madeWorlds.set(c.to.newWorld.key, saved.id);
                changed.add(saved.id);
                placed.set(c.id, { worldId: saved.id, campaignId: record.id, fresh: true });
                result.worlds++;
                result.campaigns++;
                continue;
            }
        }
        const after = await update(worldId, (w) => withCampaign(w, record, now()));
        const at = after ? after.campaigns.find(x => markOf(x) === mark.key) : null;
        if (!at) throw new Error(`The campaign ${c.name} could not be added`);
        placed.set(c.id, { worldId, campaignId: at.id, fresh: true });
        if (at.id === record.id) result.campaigns++;
    }

    // 4. Lorebooks: each one DES uses that is not here yet, then attached where DES had them (only ever adding).
    for (const name of plan.lore.fresh) {
        step('lorebooks', name);
        let data = null;
        try { data = stBooks ? await stBooks.read(name) : null; } catch (err) { log.warn(`[Dooms World Engine] the SillyTavern lorebook ${name} was not read`, err); }
        if (!isSillyTavernBook(data)) { result.missedBooks.push(name); continue; }
        const r = bookFromSillyTavern(name, data, { now: now(), random });
        await books.add(r.book);
        result.books++;
        result.entries += r.copied;
    }
    const index = books ? await books.list() : [];
    const bookId = new Map(index.filter(b => b.from).map(b => [b.from, b.id]));
    const idsOf = (names) => [...new Set(names.map(n => bookId.get(n)).filter(Boolean))];
    /** Adds books at a place in a world; answers how many were new there. */
    async function attach(worldId, path, ids) {
        let added = 0;
        if (!ids.length) return 0;
        await update(worldId, (w) => {
            const had = linkedAt(w, path);
            const more = ids.filter(id => !had.includes(id));
            added = more.length;
            return more.length ? setLinked(w, path, [...had, ...more], now()) : w;
        });
        return added;
    }
    const worldsGiven = new Set();
    for (const c of plan.campaigns) {
        const at = placed.get(c.id);
        if (!at || !at.fresh) continue;
        result.attached += await attach(at.worldId, [at.campaignId], idsOf(c.books));
        if (!worldsGiven.has(at.worldId)) {    // the books DES had on everywhere go with the world
            worldsGiven.add(at.worldId);
            result.attached += await attach(at.worldId, [], idsOf(des.globalBooks));
        }
    }

    // 5. Characters, with each DES campaign's versions going where the campaign went.
    let library = seen.library;
    if (found && found.characters.length) {
        const worlds = [];
        for (const line of store.list()) { const w = await store.load(line.id); if (w) worlds.push(w); }
        const links = {};
        for (const c of plan.campaigns) links[c.id] = placed.has(c.id) ? placed.get(c.id).campaignId : '';
        const base = done;
        const r = await runDesImport({
            found, characters, links, places: placesIn(worlds), now, random, log,
            loadPicture: source.loadPicture, listSprites: source.listSprites,
            onProgress: (p) => onProgress({ done: Math.min(base + p.done, total), total, what: 'characters', name: p.name }),
        });
        done = base + plan.counts.characters;
        library = r.library;
        result.characters = { added: r.added, versions: r.versions, colours: r.colours, pictures: r.pictures, expressions: r.expressions, missed: r.missed };
        // A character goes with the book DES had for them: the one it linked, or (as DES did by itself) the one named exactly like them.
        const byName = new Map(index.filter(b => b.from).map(b => [lower(b.from), b.id]));
        let next = library;
        for (const c of library.characters) {
            if (!c.imported || c.imported.from !== 'des' || c.lorebooks.length) continue;
            const id = (c.imported.lorebook && bookId.get(c.imported.lorebook)) || (des.autoLink ? byName.get(lower(c.name)) : '') || '';
            if (!id) continue;
            next = updateCharacter(next, c.id, { lorebooks: [id] }, c.updatedAt);
            result.attached++;
        }
        if (next !== library) library = await characters.save(next);
    }
    result.library = library;

    // 6. Stories and chapters.
    // The chat files the stage card has, so a new one never lands on one of them. Asked for only once a chat is to be written.
    let known = null;
    let listed = false;
    const taken = new Set();
    async function nameFor(wanted) {
        if (!listed) {
            listed = true;
            try { known = await st.stageChats(); } catch (err) { log.warn('[Dooms World Engine] the stage card\'s chats could not be listed', err); }
            for (const n of known || []) taken.add(n.toLowerCase());
        }
        if (known) return freeName(wanted, taken);
        for (let n = 1; n < 200; n++) {    // SillyTavern would not list them: each name is asked about on its own
            const name = n === 1 ? wanted : `${wanted} (${n})`;
            if (!taken.has(name.toLowerCase()) && !await st.chatExists(name)) return name;
        }
        throw new Error('No free name for a chapter\'s chat');
    }
    const headers = new Map();    // a scene's key → the header of its chat, read on this run
    async function chatOf(scene) {
        if (!scene.chat || scene.gone || !scene.card || !source.readChat) return null;
        const chat = await source.readChat({ card: scene.card, file: scene.chat });
        if (chat && chat.header) headers.set(scene.key, chat.header);
        return chat && Array.isArray(chat.messages) && chat.messages.length ? chat : null;
    }

    const homes = [];    // each story that is going somewhere: { plan, story (DES's), worldId, campaignId, storyId }
    for (const sp of plan.stories) {
        if (sp.to.kind === 'none') continue;
        const story = des.stories.find(s => s.key === sp.key);
        const at = sp.to.kind === 'here' ? { worldId: sp.to.worldId, campaignId: sp.to.campaignId } : placed.get(sp.to.via);
        if (!story || !at) continue;
        const fresh = sp.chapters.filter(c => c.what === 'new');
        let storyId = sp.to.storyId;
        if (!storyId && (fresh.length || sp.state.due)) {
            const card = story.card && source.card ? source.card(story.card) : null;
            const record = { id: newId('s', random), name: story.name, about: String((card && card.description) || '').trim().slice(0, MAX_ABOUT), lorebooks: [], createdAt: now(), chapters: [], imported: stamp(MARK.story(story.key), now()) };
            const after = await update(at.worldId, (w) => changeCampaign(w, at.campaignId, (c) => (c.stories.some(s => markOf(s) === record.imported.key) ? c : { ...c, stories: [...c.stories, record] }), now()));
            const made = after ? (findCampaign(after, at.campaignId) || { stories: [] }).stories.find(s => markOf(s) === record.imported.key) : null;
            if (!made) throw new Error(`The story ${story.name} could not be added`);
            storyId = made.id;
            if (made.id === record.id) result.stories++;
        } else if (storyId) {
            // A story made here that holds this story's scenes: it is tied to DES's from now on, as are those chapters.
            const keys = new Map(sp.chapters.filter(c => c.what === 'named').map(c => [c.chapterId, MARK.scene(c.key)]));
            let marks = 0;
            await update(at.worldId, (w) => changeCampaign(w, at.campaignId, (c) => {
                marks = 0;
                const stories = c.stories.map(s => {
                    let hit = false;
                    const chapters = s.chapters.map(ch => {
                        if (!keys.has(ch.id) || markOf(ch)) return ch;
                        hit = true;
                        marks++;
                        return { ...ch, imported: stamp(keys.get(ch.id), now()) };
                    });
                    const mine = s.id === storyId && !markOf(s);
                    return hit || mine ? { ...s, chapters, ...(mine ? { imported: stamp(MARK.story(story.key), now()) } : {}) } : s;
                });
                return stories.some((s, i) => s !== c.stories[i]) ? { ...c, stories } : c;
            }, now()));
            result.marked += marks;
        }
        if (!storyId) continue;
        homes.push({ plan: sp, story, worldId: at.worldId, campaignId: at.campaignId, storyId });

        for (const row of fresh) {
            const scene = story.scenes.find(s => s.key === row.key);
            step('chapters', `${story.name}: ${scene.title}`);
            const chapterId = newId('ch', random);
            const chat = await chatOf(scene);
            let fileName = '';
            let players = playersOf([], story.player, library);
            if (chat) {
                const clean = cleanChat(chat.messages);
                players = playersOf(clean.players, story.player, library);
                const header = chat.header || {};
                fileName = await nameFor(chatFileName(scene.title, chapterId));
                taken.add(fileName.toLowerCase());
                await st.createChat({
                    fileName,
                    userName: joinNames(players.map(p => p.name)) || clean.players[0] || (typeof header.user_name === 'string' ? header.user_name : '') || 'You',
                    messages: clean.messages,
                    ref: chapterRef(at.worldId, at.campaignId, storyId, chapterId),
                    created: typeof header.create_date === 'string' ? header.create_date : '',
                });
            } else result.noChat++;
            const startedAt = scene.startedAt || now();
            const record = {
                id: chapterId, title: scene.title, players: players.map(p => p.id), chat: fileName,
                summary: summaryOf(scene.recap), recap: scene.recap,
                status: row.open && fileName ? 'open' : 'ended',
                startedAt, endedAt: scene.endedAt || startedAt, playedAt: scene.endedAt || startedAt,
                imported: stamp(MARK.scene(scene.key), now()),
            };
            await update(at.worldId, (w) => changeStory(w, at.campaignId, storyId, (s) => {
                if (s.chapters.some(ch => markOf(ch) === record.imported.key)) return s;
                const campaign = findCampaign(w, at.campaignId);
                const openHere = campaign.stories.some(x => x.chapters.some(ch => ch.status === 'open'));
                const mine = record.status === 'open' && !openHere ? { ...record, endedAt: 0, playedAt: startedAt } : { ...record, status: 'ended' };
                return { ...s, chapters: [...s.chapters, mine] };
            }, now()));
            result.chapters++;
        }
    }

    // 7. What each story carried, once: items, quests, and its canon ledger and scene records.
    for (const home of homes) {
        const { plan: sp, story, worldId, campaignId, storyId } = home;
        if (!sp.state.due) continue;
        step('carried', story.name);
        const world = await store.load(worldId);
        const campaign = findCampaign(world, campaignId);
        const record = findStory(campaign, storyId);
        if (!record) continue;
        // The story's last chat knows more than the copy DES sealed at its last End, while that chat is still being played.
        let state = story.state;
        const last = story.scenes[story.scenes.length - 1];
        if (last && (last.status !== 'ended' || !state)) {
            if (!headers.has(last.key)) { try { await chatOf(last); } catch (err) { log.warn('[Dooms World Engine] a story\'s last chat could not be read for what it carried', err); } }
            // Each store is the chat's own where the chat has it, else the sealed one.
            const header = headers.get(last.key);
            const meta = header && header.chat_metadata && typeof header.chat_metadata === 'object' ? header.chat_metadata : {};
            const stores = { ...(story.stores || {}) };
            for (const key of STATE_STORES) if (meta[key] !== undefined && meta[key] !== null) stores[key] = meta[key];
            state = stateOf(stores) || state;
        }

        if (state && items && state.pack.length + state.pouch.length) {
            const slots = prefs && prefs.slots ? prefs.slots() : { packSlots: 16, stashSlots: 8 };
            const holder = playersOf([], story.player, library)[0] || library.characters.find(c => c.kind === 'player' && record.chapters.some(ch => ch.players.includes(c.id))) || null;
            await items.update(campaignId, (was) => {
                let next = was;
                const put = (to, thing) => { const r = putItem(next, to, thing, to === STASH ? slots.stashSlots : slots.packSlots, now(), random); if (r.refused) return false; next = r.state; return true; };
                for (const thing of state.pack) { if ((holder && put(holder.id, thing)) || put(STASH, thing)) result.items++; else result.itemsLeft.push(thing.name); }
                for (const thing of state.pouch) { if (put(STASH, thing)) result.items++; else result.itemsLeft.push(thing.name); }
                return next;
            });
        }

        if (state && state.quests.main + state.quests.side.length + state.quests.done.length) {
            await update(worldId, (w) => changeQuests(w, storyId, (was) => {
                let logOf = was;
                const have = (title) => logOf.list.some(q => titleKey(q.title) === titleKey(title));
                const add = (title, main) => { if (have(title)) return null; const r = addQuest(logOf, { id: newId('q', random), title, main, from: 'player' }, now()); if (r.added) { logOf = r.log; result.quests++; return r.quest; } return null; };
                for (const d of state.quests.done) { const q = add(d.text, false); if (q) logOf = endQuest(logOf, q.id, { status: 'done' }, d.at || now()); }
                if (state.quests.main) add(state.quests.main, true);
                for (const title of state.quests.side) add(title, false);
                return logOf;
            }, now()));
        }

        // Canon: what the ledger says of a Workshop character goes with the character, the rest into the story's Canon lorebook.
        const canon = [];
        const place = { world: worldId, label: `${displayName(world, 'Untitled world')} › ${displayName(campaign, 'Untitled campaign')}` };
        const meta = { by: 'pass', src: { w: worldId, c: campaignId, s: storyId, ch: '' }, label: `${displayName(record, 'Untitled story')}, copied from DES` };
        for (const entry of state ? state.canon : []) {
            const who = entry.kind === 'person' ? characterNamed(library, entry.name) : null;
            if (!who || !memories) { canon.push({ name: entry.name, kind: entry.kind, keys: [], text: entry.text }); continue; }
            let added = 0;
            await memories.update(who.id, (m) => withPart(m, campaignId, (p) => { const r = addFacts(p, [clip(entry.text, MAX_FACT)], meta, now(), random); added = r.added.length; return r.part; }, place, now()));
            result.facts += added;
        }
        const told = story.scenes.filter(s => s.recap);
        if (books && (canon.length || told.length)) {
            const line = (await books.list()).find(b => b.canonOf === storyId);
            let book = line ? await books.load(line.id) : null;
            if (!book) book = await books.add(makeCanonBook(record, now(), random));
            await attach(worldId, [campaignId, storyId], [book.id]);
            await books.alter(book.id, (b) => {
                let next = b;
                for (const scene of told) {
                    const r = applyCanon(next, { history: sentences(scene.recap), canon: [] }, { chapterName: scene.title }, now(), random);
                    next = r.book;
                    result.history += r.items.length;
                }
                const r = applyCanon(next, { history: [], canon }, {}, now(), random);
                result.canon += r.items.length;
                return r.book;
            });
        }
        if (story.book) result.attached += await attach(worldId, [campaignId, storyId], idsOf([story.book]));

        await update(worldId, (w) => changeStory(w, campaignId, storyId, (s) => ({ ...s, imported: { ...(markOf(s) ? s.imported : stamp(MARK.story(story.key), now())), state: now() } }), now()));
    }

    result.changed = [...changed];
    onProgress({ done: total, total, what: '', name: '' });
    return result;
}
