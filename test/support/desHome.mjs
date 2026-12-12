/**
 * Not a test: a made-up Doom's Enhancement Suite for the "Copy from DES"
 * tests, in the shape its Long Shot build saves (settings, cards, chats,
 * SillyTavern lorebooks), and a whole home in memory to copy it into.
 * test/desCopy*.test.mjs share it.
 */
import { readDes } from '../../src/desImport.js';
import { makeItemStore } from '../../src/itemStore.js';
import { makeMemoryStore } from '../../src/memoryStore.js';
import { home, counter } from './worldFileHome.mjs';

export const T0 = 1_760_000_000_000;

/** DES's settings: one world (the Eld) with two stories, the second played as another campaign; three Lore Library campaigns. */
export function desSettings() {
    return {
        userCharacters: { Raeth: { color: '#aa3311', injection: { description: 'A sellsword from the north.' } } },
        characterInjection: { Mara: { description: 'A fixer.', lorebook: 'Mara Book' }, 'Old Tam': { description: 'Keeps the inn.' } },
        npcAvatars: {},
        characterColors: {},
        campaignProfiles: { camp_bw: { Mara: { injection: { description: 'Mara in Carrow.' } } } },
        lorebook: {
            campaigns: {
                camp_bw: { id: 'camp_bw', name: 'Bloodwine', books: ['BW Lore', 'BW Houses'] },
                camp_eld: { id: 'camp_eld', name: 'The Eld', books: ['Eld Lore'] },
                camp_nc: { id: 'camp_nc', name: 'Night City', books: [] },
            },
            campaignOrder: ['camp_eld', 'camp_bw', 'camp_nc'],
            activeCampaignId: '',
            globalBooks: ['House Rules'],
        },
        liveWorld: { customPacks: { blank: '{}', hask: JSON.stringify({ id: 'hask', name: 'The Eld', description: 'A cold coast of drowned kings.', places: [{ id: 'p1', label: 'Hask' }], clocks: [{ id: 'k1' }], cast: [{ name: 'Old Tam' }] }) } },
        hub: {
            worlds: {
                hask: {
                    card: 'eld-narrator.png', name: '', campaign: 'camp_eld',
                    memory: { takenAt: T0 + 100, player: 'Raeth', stores: { dooms_inventory: { v: 1, pack: [{ name: 'Rope', count: 1 }], pouch: [] } } },
                    scenes: [
                        { id: 's0', chat: 'Eld - 2026-11-01', card: 'eld-narrator.png', status: 'ended', recap: 'Raeth landed at Hask. The harbour was iced in.', startedAt: T0, endedAt: T0 + 50 },
                        { id: 's1', title: 'The Long Dark', chat: 'Long Dark', card: 'narrator2.png', status: 'ended', recap: 'A winter in the hall.', startedAt: T0 + 60, endedAt: T0 + 90 },
                    ],
                },
                'hask~2': {
                    card: 'bw-narrator.png', name: '',
                    memory: {
                        takenAt: T0 + 300, player: 'Raeth',
                        stores: {
                            dooms_inventory: { v: 1, pack: [{ name: 'Iron key', count: 1, note: 'from the belt' }, { name: 'Coins', count: 30 }], pouch: [{ name: 'Lantern', count: 1 }] },
                            dooms_tracker: { lastGeneratedData: { quests: JSON.stringify({ main: { value: 'Free the hoes' }, optional: ['Find the parcel', 'None'] }) } },
                            dooms_quests_done: [{ text: 'Reach Carrow', at: T0 + 250 }],
                            dooms_canon: { entries: [{ id: 'c1', kind: 'person', name: 'Mara', text: 'Owes Raeth a favour.' }, { id: 'c2', kind: 'place', name: 'Carrow', text: 'A wine town under House Vey.' }, { id: 'c3', kind: 'person', name: 'Lord Vey', text: 'Rules Carrow.' }] },
                        },
                    },
                    scenes: [
                        { id: 's0', chat: 'Bloodwine - Narrator - 2026-12-04', card: 'bw-narrator.png', status: 'ended', recap: 'Raeth reached Carrow. She met Mara at the gate.', startedAt: T0 + 200, endedAt: T0 + 260 },
                        { id: 's1', title: 'The Belt Parcel', chat: 'Belt Parcel', card: 'narrator9.png', status: 'open', startedAt: T0 + 270 },
                    ],
                    continuity: { people: [], threads: [], book: { name: 'Scenes Continuity BW' } },
                },
                'ghost~1': { scenes: [{ id: 's0', chat: 'x' }] },    // a story of a world DES no longer has
            },
            maps: { hask: { pins: [{ id: 'm1' }] } },
            news: { hask: [{ text: 'The ice broke.' }] },
        },
        inventory: { enabled: true, packSlots: 20, pouchSlots: 9, notify: false, aiChanges: { enabled: true } },
        attributes: { enabled: true, criticals: false, proficiencyBonus: 3, defaultDifficulty: 'veryHard', difficulty: { easy: 8, medium: 12, hard: 16, veryHard: 21, nearlyImpossible: 26 }, aiCalls: { enabled: true, npcs: false, frequency: 'whenUncertain' }, list: [] },
        chatBubbleMode: 'cards',
    };
}

export const CARDS = { 'eld-narrator.png': { name: 'The Eld', description: 'You are the narrator of a cold coast.' }, 'bw-narrator.png': { name: 'Bloodwine - Narrator', description: 'You are the narrator of Carrow, a wine town.' }, 'narrator9.png': { name: 'Narrator9', description: '' }, 'narrator2.png': { name: 'Narrator2', description: '' } };

const msg = (name, mes, more = {}) => ({ name, is_user: false, is_system: false, send_date: 'x', mes, extra: {}, ...more });
const mine = (mes) => ({ name: 'Raeth', is_user: true, is_system: false, send_date: 'x', mes, extra: {} });

/** DES's chats, by card and file. */
export function desChats() {
    const tracker = '```json\n{"quests":{"main":"Free the hoes"},"characters":[{"name":"Mara"}]}\n```';
    return {
        'eld-narrator.png|Eld - 2026-11-01': [{ user_name: 'Raeth', character_name: 'The Eld', create_date: '2026-11-01', chat_metadata: { dooms_hub: { world: 'hask' } } }, msg('The Eld', 'The harbour was iced in.'), mine('I step ashore.')],
        'narrator2.png|Long Dark': [{ user_name: 'Raeth', character_name: 'Narrator2', create_date: '2026-11-05', chat_metadata: {} }, msg('Narrator2', 'Winter came.')],
        'bw-narrator.png|Bloodwine - Narrator - 2026-12-04': [
            { user_name: 'Raeth', character_name: 'Bloodwine - Narrator', create_date: '2026-12-04', chat_metadata: { dooms_tracker: { x: 1 }, note_prompt: 'always write trackers' } },
            msg('Bloodwine - Narrator', `The gate of Carrow stood open. <font color="#aa3311">"Late,"</font> said Mara.\n\n${tracker}`, { force_avatar: '/thumb/bw.png', dooms_inventory: { pack: [] }, extra: { dooms_hub: { scene: 's0' }, reasoning: 'kept' }, swipes: ['One. [CHECK: Perception DC 12]', `Two.\n<trackers>{"a":1}</trackers>`], swipe_info: [{ extra: { dooms_x: 1, kept: 2 } }, {}] }),
            mine('I nod. {not data} [ITEM: +1 coin]'),
            msg('Bloodwine - Narrator', tracker),
        ],
        'narrator9.png|Belt Parcel': [
            { user_name: 'Raeth', character_name: 'Narrator9', create_date: '2026-12-08', chat_metadata: { dooms_inventory: { v: 1, pack: [{ name: 'Iron key', count: 1 }, { name: 'Coins', count: 42 }, { name: 'Belt parcel', count: 1 }], pouch: [{ name: 'Lantern', count: 1 }] } } },
            msg('Narrator9', 'The parcel was heavier than it looked. [ITEM: +1 Belt parcel]'),
            mine('I weigh it.'),
        ],
    };
}

export const ST_BOOKS = {
    'BW Lore': { entries: { 0: { uid: 0, key: ['Carrow'], content: 'Carrow is a wine town.', comment: 'Carrow' } } },
    'BW Houses': { entries: { 0: { uid: 0, key: ['Vey'], content: 'House Vey holds Carrow.', comment: 'Vey' } } },
    'Eld Lore': { entries: { 0: { uid: 0, key: ['Hask'], content: 'Hask is a harbour.', comment: 'Hask' } } },
    'House Rules': { entries: { 0: { uid: 0, key: [], constant: true, content: 'No godmodding.', comment: 'Rules' } } },
    'Scenes Continuity BW': { entries: { 0: { uid: 0, key: ['Mara'], content: 'Mara is at the gate.', comment: 'Mara' } } },
    'Mara Book': { entries: { 0: { uid: 0, key: ['Mara'], content: 'Mara fixes things.', comment: 'Mara' } } },
    'Old Tam': { entries: { 0: { uid: 0, key: ['Tam'], content: 'Tam keeps the inn.', comment: 'Tam' } } },
    Unrelated: { entries: {} },
};

/** A home with everything the copy is handed, DES included. */
export function setUp({ des = desSettings(), chats = desChats(), stBooks = ST_BOOKS, random = counter(3) } = {}) {
    const h = home();
    let clock = T0 + 10_000;
    const now = () => ++clock;
    let mark = {};
    let prefs = { items: { on: true, packSlots: 16, stashSlots: 8 } };
    const read = [];
    const deps = {
        source: {
            settings: () => des,
            read: () => (des ? readDes(des, null) : null),
            card: (avatar) => CARDS[avatar] || null,
            async readChat({ card, file }) { read.push(`${card}|${file}`); if (!CARDS[card]) return null; const lines = chats[`${card}|${file}`]; return lines ? { header: lines[0], messages: lines.slice(1) } : null; },
            loadPicture: async () => { throw new Error('no pictures here'); },
            listSprites: async () => [],
        },
        store: h.store, characters: h.characters, disk: h.disk, st: h.st,
        books: {
            list: () => h.lorebooks.list(),
            load: (id) => h.lorebooks.load(id),
            add: (book) => h.lorebooks.save(book),
            async alter(id, fn) { const b = await h.lorebooks.load(id); if (!b) return null; const next = fn(b); return next && next !== b ? h.lorebooks.save(next) : b; },
        },
        stBooks: { names: async () => Object.keys(stBooks), read: async (name) => stBooks[name] || null },
        items: makeItemStore(h.disk),
        memories: makeMemoryStore(h.disk),
        prefs: {
            get: () => mark,
            set: (v) => { mark = v; },
            apply: async (values) => { prefs = { ...prefs, ...values }; return Object.keys(values); },
            slots: () => ({ packSlots: prefs.items.packSlots, stashSlots: prefs.items.stashSlots }),
        },
    };
    const opt = { now, random, log: { warn() {}, error() {} } };
    return { h, deps, opt, read, des, prefs: () => prefs, mark: () => mark };
}

export const worldsOf = async (h) => { const out = []; for (const l of h.store.list()) out.push(await h.store.load(l.id)); return out.sort((a, b) => a.name.localeCompare(b.name)); };
