/**
 * Pictures of every screen, for looking at a theme: a made-up library
 * (worlds, characters with stand-in portraits, a lorebook, a chapter with
 * a chat) is put into the stand-in SillyTavern, and each screen is saved
 * as a PNG, once at desktop size and once at phone size.
 *
 *     node test/support/shots.mjs [--out folder] [--root checkout] [--only desktop|phone] [--accent crimson] [--set "--dwe-bg=#101418"] [--crowd 420]
 *     DWE_ST_DIR=/path/to/sillytavern node test/support/shots.mjs --st [--out folder] …
 *
 * --out   where the pictures go (test/shots by default, which git ignores)
 * --root  another checkout of this repo whose files are shown instead,
 *         for a "before" set to put beside this one (not with --st)
 * --accent  the accent colour to wear, as if chosen in Settings (gold,
 *         crimson or violet; src/accent.js)
 * --set   a theme variable to change for this run (may be given more than
 *         once), for trying a colour without editing theme.css
 * --crowd  how many more made-up characters to add to the library, for
 *         seeing the Workshop with as many as a real one holds (some have
 *         no picture, some no colour, some a long name)
 * --st    inside a real SillyTavern (see realSt.mjs) instead of the
 *         stand-in, so its own styles are on the page too: the way to see
 *         whether any of them leak into these screens
 *
 * Not a test: it makes pictures for a person to look at.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { serveStandIn, ROOT } from './standIn.mjs';
import { findChromium, startSillyTavern, openSillyTavern } from './realSt.mjs';
import { makeMockModel } from './mockModel.mjs';
import { makeFinger } from './touch.mjs';
import { desSettings, CARDS as DES_CARDS, ST_BOOKS as DES_BOOKS } from './desHome.mjs';
import { CHECK, SAVE, normalizeRules, rollCall, writeRoll } from '../../src/dice.js';
import { normalizeLibrary } from '../../src/library.js';
import { makeBook, addEntry } from '../../src/lorebooks.js';
import { sillyTavernFromBook } from '../../src/lorebookSillyTavern.js';
import { makeCast } from '../../src/cast.js';

const arg = (name, fallback = '') => { const i = process.argv.indexOf(`--${name}`); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const args = (name) => process.argv.flatMap((a, i) => (a === `--${name}` && process.argv[i + 1] ? [process.argv[i + 1]] : []));
const OUT = path.resolve(arg('out', path.join(ROOT, 'test', 'shots')));
const FROM = path.resolve(arg('root', ROOT));
const ONLY = arg('only');
const REAL = process.argv.includes('--st');
const ACCENT = arg('accent');
const CROWD = Math.max(0, Math.min(5000, Number(arg('crowd', '0')) || 0));
const DES_KEY = 'third-party/Dooms-Enhancement-Suite';    // where a made-up DES's settings go, as the real one's would
const SET = args('set').map(s => s.split('=')).filter(p => p.length === 2 && p[0].startsWith('--dwe-'));

const ids = {
    eld: 'w_shot00eld1', city: 'w_shot0city1', ash: 'w_shot00ash1',
    bloodwine: 'c_shot0wine1', crown: 'c_shot0crwn1', escrow: 'c_shot0escr1', dark: 'c_shot0dark1',
    jackStory: 's_shot0jack1', eliStory: 's_shot00eli1', vael: 's_shot0vael1',
    drop: 'ch_shot0drop1', debt: 'ch_shot0debt1',
    qCase: 'q_shot0case1', qDebt: 'q_shot0debt1', qPaid: 'q_shot0paid1', qGlen: 'q_shot0glen1', qSell: 'q_shot0sell1',
    jack: 'char_shotjack1', eli: 'char_shoteli01', mara: 'char_shotmara1', rook: 'char_shotrook1', sable: 'char_shotsabl1', doc: 'char_shotdoc01',
    cityBook: 'Night City', gangs: 'Crews and fixers', eldBook: 'The Eld', maraBook: 'Mara', notes: 'Old notes',    // lorebooks are SillyTavern's own, known by their names
    body: 'attr_shotbody1', cool: 'attr_shotcool1', tech: 'attr_shottech1',
};

const PEOPLE = [
    { id: ids.jack, kind: 'player', name: 'Jack', pronouns: 'he/him', color: '#7fb4ff', hair: '#2b2f3a', skin: '#d9a98a', description: 'A courier who owes everyone in the Glen a favour, and half of them money.\nQuick hands, quicker mouth, and a habit of taking the job nobody else will.', dialogue: '"Traffic. You know how it is."', appearance: 'Lean, rain-dark jacket, a chrome port behind the left ear.' },
    { id: ids.eli, kind: 'player', name: 'Eli Vega', pronouns: 'they/them', color: '#86bd5c', hair: '#5a3a22', skin: '#b98566', description: 'A netrunner between crews, sleeping in the back of a noodle bar.' },
    { id: ids.mara, kind: 'npc', name: 'Mara', aliases: ['The Fixer'], pronouns: 'she/her', color: '#e0707c', hair: '#3a1420', skin: '#e2b49a', description: 'A fixer who has never once been early and never once been wrong.', moods: ['amusement', 'annoyance', 'neutral', 'joy'],
        personality: 'Dry, guarded and exact. Loyal once won over, and she never forgets a slight. Hates being rushed; goes quiet when she is angry, not loud.',
        quotes: ['You\'re late. Again.', 'I don\'t do favours. I do trades.', 'Money first. Feelings never.', 'Nobody is late twice.', '*not looking up* "Sit. Don\'t touch anything."', 'If I wanted your opinion, I would have billed you for it.', 'Careful is free. Sorry costs extra.'] },
    { id: ids.rook, kind: 'npc', name: 'Rook', pronouns: 'he/him', color: '#cfae3c', hair: '#c9c9cf', skin: '#8f6a55', description: 'Muscle for hire. Counts everything twice.', bubble: { fill: true } },
    { id: ids.sable, kind: 'npc', name: 'Sable', pronouns: 'she/her', color: '#a583ee', hair: '#101018', skin: '#caa58f', description: 'The buyer. Grey coat, no name on the contract.' },
    { id: ids.doc, kind: 'npc', name: 'Doc Hollis', pronouns: 'he/him', color: '', hair: '#6a6f7a', skin: '#c79a7e', description: 'A ripperdoc with steady hands and an unsteady licence.', portrait: false },
    ...crowd(CROWD),
];

/** More people, for --crowd: made up from a few lists, the same every run. Mostly NPCs, as a real library is. */
function crowd(n) {
    const first = ['Ada', 'Bram', 'Cass', 'Dov', 'Esme', 'Finn', 'Greta', 'Hale', 'Iris', 'Joss', 'Kira', 'Lorne', 'Mina', 'Nico', 'Oona', 'Pax', 'Quill', 'Rhea', 'Soren', 'Tamsin', 'Ulric', 'Vesper', 'Wren', 'Xan', 'Yara', 'Zoë'];
    const last = ['Ashdown', 'Blackwood', 'Calloway', 'Dray', 'Evermoor', 'Flameveil', 'Graves', 'Holloway', 'Ironwood', 'Jessamine', 'Kessler', 'Lark', 'Marrow', 'Nightingale', 'Oakhart', 'Pike', 'Quince', 'Ravensworth-Montgomery', 'Stone', 'Thorne', 'Underhill', 'Vance', 'Whitlock'];
    const hair = ['#2b2f3a', '#5a3a22', '#3a1420', '#c9c9cf', '#101018', '#6a6f7a', '#8a5a2c', '#b8894a', '#7a2f2f'];
    const skin = ['#d9a98a', '#b98566', '#e2b49a', '#8f6a55', '#caa58f', '#c79a7e', '#6f4e3c', '#f0c9b0'];
    const hex = (v) => Math.round(v).toString(16).padStart(2, '0');
    const colour = (i) => {    // a hue for each, bright enough to read on the dark page
        const h = (i * 47) % 360;
        const f = (k) => { const a = (k + h / 30) % 12; return 255 * (0.62 - 0.28 * Math.max(-1, Math.min(a - 3, 9 - a, 1))); };
        return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
    };
    return Array.from({ length: n }, (_, i) => ({
        id: `char_crowd${String(i).padStart(5, '0')}`,
        kind: i % 17 === 3 ? 'player' : 'npc',
        name: `${first[i % first.length]} ${last[(i * 7 + Math.floor(i / first.length)) % last.length]}`,
        aliases: i % 5 === 0 ? [`The ${last[(i * 3) % last.length]}`] : [],
        pronouns: ['she/her', 'he/him', 'they/them'][i % 3],
        color: i % 13 === 6 ? '' : colour(i),
        hair: hair[i % hair.length], skin: skin[(i * 5) % skin.length],
        description: 'One of the crowd.',
        portrait: i % 9 !== 4,
        in: [...(i % 4 === 0 ? [[ids.bloodwine, ids.eld]] : []), ...(i % 6 === 1 ? [[ids.escrow, ids.city]] : [])],    // the campaigns they have a version for, so the Workshop's "where" choice has someone to show
    }));
}

/** A stand-in portrait: a plain bust in the character's colours. Drawn here so the pictures need no files. */
function bust({ color, hair, skin }, mood = '') {
    const tint = color || '#8a8f9c';
    const mouth = { joy: 'M40 64 Q50 73 60 64', amusement: 'M41 65 Q51 70 60 63', annoyance: 'M41 67 Q50 62 59 67' }[mood] || 'M42 66 L58 66';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 128">
        <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tint}" stop-opacity="0.55"/><stop offset="1" stop-color="#12141a"/></linearGradient></defs>
        <rect width="100" height="128" fill="#1b1e26"/><rect width="100" height="128" fill="url(#g)"/>
        <path d="M8 128 Q10 92 38 86 L62 86 Q90 92 92 128 Z" fill="${tint}" opacity="0.85"/>
        <rect x="42" y="70" width="16" height="20" rx="6" fill="${skin}"/>
        <ellipse cx="50" cy="50" rx="21" ry="25" fill="${skin}"/>
        <path d="M27 50 Q24 18 50 18 Q76 18 73 50 Q70 32 50 30 Q32 32 27 50 Z" fill="${hair}"/>
        <circle cx="42" cy="52" r="2.2" fill="#1b1e26"/><circle cx="58" cy="52" r="2.2" fill="#1b1e26"/>
        <path d="${mouth}" stroke="#1b1e26" stroke-width="2" fill="none" stroke-linecap="round"/>
    </svg>`;
}

/** The Escrow campaign's Scene Zero intros (src/openings.js): the ways a story in it can begin. */
const INTROS = [
    { id: 'op_shot0open1', title: 'Under the overpass', text: 'The rain has not stopped in nine days. Under the overpass on Kessler the puddles hold the neon like spilled paint, and the only dry spot belongs to a woman who is checking the time for the third time.\n\nShe looks up as {{user}} comes in out of the wet.' },
    { id: 'op_shot0open2', title: 'The noodle bar', text: '{{user}} wakes on a bench in the back of Lucky Tan\'s, with a stranger\'s case under one arm and no memory of taking it.\n\nOut front, somebody is asking the cook a question for the second time, slowly.' },
    { id: 'op_shot0open3', title: 'Fortieth floor', text: 'The lift stops at forty and will not go on. Below this floor the watch no longer answers calls; above it, nobody has to care.\n\nThe doors open on a corridor with every light broken but one, and {{user}} is not the first to arrive.' },
];

/** What the stand-in model writes when asked for an intro ("Write one for me", src/openingWriter.js). */
const WRITTEN_INTRO = 'The night market sets up where the monorail used to stop, under a roof that has not kept the rain out in years. Steam from forty kitchens hangs at head height, and every third stall sells something that fell off a truck.\n\n{{user}} is two steps past the dumpling cart when a hand closes on their sleeve.\n\n<say name="Mara" mood="amusement">"Don\'t turn round. You\'re my next courier, {{user}}. Congratulations."</say>';

/** A character of SillyTavern's own with a first message and two alternate greetings, for the picture of copying a card's intros. */
const CARD_WITH_INTROS = {
    name: 'Vex', avatar: 'Vex.png',
    data: {
        name: 'Vex',
        first_mes: '*{{char}} does not look up from the terminal.* "You\'re the new runner. {{user}}, right? Sit. Don\'t touch anything."',
        alternate_greetings: [
            'The safehouse door is already open when {{user}} arrives. {{char}} is on the fire escape, counting cars.',
            '"Three rules," {{char}} says, before {{user}} has even closed the door. "You only need to remember the first."',
        ],
    },
};

const portraitOf = (p) => (p.portrait === false ? '' : `dwe-portrait-${p.id}-1.png`);
const moodFile = (p, mood) => `dwe-expr-${p.id}-${mood}-1.png`;

const say = (name, mood, line) => `<say name="${name}" mood="${mood}">"${line}"</say>`;
const CHAT = [
    { name: 'Narrator', is_user: false, mes: `The rain has not stopped in nine days. Under the overpass on Kessler the puddles hold the neon like spilled paint, and the only dry spot belongs to a woman who is checking the time for the third time.\n\n${say('Mara', 'annoyance', 'You\'re late, Jack.')}` },
    { name: 'Jack', is_user: true, mes: 'I shake the rain off my jacket and hold up both hands. "Traffic. You know how it is."\n\nI nod at the door behind her. "Is the buyer here?"' },
    { name: 'Narrator', is_user: false, mes: `Mara pushes off the wall and looks you over, *slowly*, the way she looks at anything she might have to pay for.\n\n${say('Mara', 'amusement', 'Nine days of rain and *you* pick tonight to be late?')} She flicks a credit chip between her fingers.\n\n${say('Mara', 'neutral', 'The buyer is inside. Grey coat. Don\'t stare at her hands.')}\n\nThe door opens before either of you reaches it. A broad man fills the frame and counts the two of you, twice.\n\n${say('Rook', 'neutral', 'That him? He\'s smaller than you said.')}\n\n${say('Guard', 'annoyance', 'Arms out. Both of you.')}\n\n<scene>\nTime: 9:40 PM\nDate: Tuesday, the ninth day of rain\nWeather: Heavy rain, cold\nPlace: Under the Kessler overpass\nCast:\n- Mara | Mood: impatient | Doing: waiting by the door | Wearing: long grey raincoat, hood down | Thinks: Late again. It had better be worth it.\n- Rook | Mood: unimpressed | Doing: filling the doorway | Wearing: armoured vest | Thinks: This is the courier?\n- Guard | Mood: bored | Doing: scanning for weapons\n</scene>` },
    { name: 'Jack', is_user: true, mes: '"Smaller, sure. Faster, though." I hold my arms out and let the guard do his job.' },
    { name: 'Narrator', is_user: false, swipe_id: 1, swipes: ['…', '…'], mes: `The guard's scanner hums over your ribs and stops at the knife in your boot. He takes it, presses a brass tag into your palm, and waves you through.\n\nInside, the air is warm and smells of solder. A woman in a grey coat sits with her back to the wall, a case on the table in front of her.\n\n${say('Sable', 'neutral', 'You have something of mine, courier. And I have something of yours.')}\n\n<items>Jack -1 flick knife; Jack +1 brass tag (for the knife, from the guard at the door)</items>\n\n<scene>\nTime: 9:55 PM\nDate: Tuesday, the ninth day of rain\nWeather: Heavy rain, cold\nPlace: The back room, Kessler Street\nCast:\n- Sable | Mood: composed | Doing: sitting with her back to the wall | Wearing: grey coat, gloves | Thinks: He is shorter than his reputation.\n- Mara | Mood: watchful | Doing: standing by the door | Thinks: Don't say anything stupid, Jack.\n- Rook | Mood: alert | Doing: watching Jack's hands\n</scene>` },    // the hidden scene block Cast View reads: the guard stayed at the door
];

/** What the "model" answers when it is asked to describe the scene for a picture (src/scenePics.js). */
const SCENE_CAPTION = 'A woman in a long red coat stands under a concrete overpass at night in heavy rain, beside a lean man in a grey jacket. A lit doorway glows amber behind them, neon reflected in the puddles at their feet.';

/** What the "model" answers the memory pass asked for in the pictures (src/memoryPass.js says what an answer holds). */
const MEMORY_ANSWER = {
    history: ['Jack arrived late to the meet under the Kessler overpass.', 'The guard scanned Jack and found the port behind his ear.', 'Sable, the buyer, told Jack she has something of his.'],
    canon: [
        { name: 'The case', kind: 'thing', keys: ['case', 'package'], text: 'A sealed case Sable keeps on the table in front of her. Three people say it is theirs.' },
        { name: 'The guard', kind: 'person', keys: ['guard'], text: 'Works the door for Sable. Scans everyone who comes in.' },
    ],
    characters: [
        { name: 'Mara', facts: ['Mara set up the meeting between Jack and the buyer.'] },
        { name: 'Sable', facts: ['Sable is the buyer, and holds something that belongs to Jack.'] },
        { name: 'Jack', facts: ['Jack has a chrome port behind his left ear that scanners pick up.'] },
    ],
    relationships: [
        { from: 'Mara', to: 'Jack', now: 'Exasperated by his lateness, but she still vouched for him.', facts: ['Jack kept Mara waiting in the rain on the night of the meet.'] },
        { from: 'Rook', to: 'Jack', now: 'Unimpressed. Thinks he is smaller than Mara made him sound.', facts: [] },
        { from: 'Sable', to: 'Jack', now: 'Treats him as a courier who owes her, and watches his hands.', facts: [] },
    ],
};
/** The room a prompt has while the prompt viewer's pictures are taken: small, so the limits bite. */
const TIGHT_ROOM = 1000;

const LOOKS_LONG = 'Rain, neon and debt. Night City never forgets what it is owed.\nThe Glen is run by whoever paid the watch last; the corporations own everything above the fortieth floor.';

/** Everything the made-up library is kept in: the files by name, and the short list of worlds for the settings. */
function library() {
    const day = 86400000;
    const now = Date.now();
    const chapter = (id, title, extra = {}) => ({ id, title, players: [ids.jack], chat: `${title} - ${id}`, startedAt: now - 3 * day, playedAt: now - day, ...extra });
    const quest = (id, title, extra = {}) => ({ id, title, details: '', main: false, status: 'open', from: 'player', addedAt: now - day, addedIn: '', endedAt: 0, endedIn: '', outcome: '', ...extra });
    const city = {
        v: 1, id: ids.city, name: 'Night City', type: 'city', colours: 'neon', seed: 2077, about: LOOKS_LONG, lorebooks: [ids.cityBook], createdAt: now - 40 * day, updatedAt: now,
        openings: [],
        campaigns: [
            { id: ids.escrow, name: 'Escrow', icon: 'briefcase', about: 'A deal gone sideways, and the long way back to even.', lorebooks: [ids.gangs], createdAt: now - 30 * day, openings: INTROS, stories: [
                { id: ids.jackStory, name: 'Jack', about: 'Jack\'s run: one package, three people who say it is theirs.', lorebooks: [], createdAt: now - 30 * day, chapters: [
                    chapter(ids.drop, 'The drop', { status: 'ended', startedAt: now - 14 * day, playedAt: now - 9 * day, endedAt: now - 9 * day, summary: 'Jack carries a sealed case across the Glen and learns three people think it is theirs.' }),
                    chapter(ids.debt, 'What is owed', { summary: 'Mara calls in the favour. The buyer wants a meeting under the overpass.' }),
                ], quests: { v: 1, narrator: 'suggest', list: [    // the story's quests (src/quests.js): one main, two side, two that ended
                    quest(ids.qCase, 'Get the case to whoever really owns it', { main: true, details: 'Three people say the sealed case is theirs: Mara, the buyer in the grey coat, and whoever paid for the run.', addedAt: now - 14 * day, addedIn: ids.drop }),
                    quest(ids.qDebt, 'Pay Mara back before she calls it in', { details: 'She covered the bribe at the Kessler checkpoint. Mara does not do favours.', from: 'narrator', addedAt: now - 9 * day, addedIn: ids.drop }),
                    quest(ids.qPaid, 'Find out who paid for the run', { addedAt: now - 3 * day, addedIn: ids.debt }),
                    quest(ids.qGlen, 'Cross the Glen without the watch stopping you', { status: 'done', addedAt: now - 14 * day, addedIn: ids.drop, endedAt: now - 9 * day, endedIn: ids.drop, outcome: 'Made it across, one bribe poorer.' }),
                    quest(ids.qSell, 'Sell the case and leave the city', { status: 'dropped', addedAt: now - 12 * day, addedIn: ids.drop, endedAt: now - 10 * day, endedIn: ids.drop, outcome: 'Nobody would touch it.' }),
                ] } },
                { id: ids.eliStory, name: 'Eli Vega', about: '', lorebooks: [], createdAt: now - 12 * day, opening: { title: INTROS[1].title, text: INTROS[1].text, from: INTROS[1].id }, chapters: [] },    // not begun: its own copy of an intro waits for its first chapter
            ] },
            { id: ids.crown, name: 'Paper Crown', about: '', lorebooks: [], createdAt: now - 8 * day, stories: [] },    // no symbol picked and no description: what a campaign from before symbols looks like
            { id: ids.dark, name: 'The Long Dark of Kessler Street', icon: 'moon', about: 'Nine days of rain. The watch has stopped answering calls from below the fortieth floor, the Glen is running out of dry ground, and somebody is buying up every debt in the district. Whoever holds the paper holds the people.', lorebooks: [], createdAt: now - 4 * day, stories: [] },
        ],
    };
    const eld = { v: 1, id: ids.eld, name: 'The Eld', type: 'land', colours: 'dusk', seed: 31, about: 'An old kingdom under a red moon.', lorebooks: [ids.eldBook], createdAt: now - 90 * day, updatedAt: now - 2 * day, openings: [],
        campaigns: [{ id: ids.bloodwine, name: 'Bloodwine', icon: 'chalice', about: '', lorebooks: [], createdAt: now - 60 * day, stories: [{ id: ids.vael, name: 'Vael', about: '', lorebooks: [], createdAt: now - 60 * day, chapters: [] }] }] };
    const ash = { v: 1, id: ids.ash, name: 'Ashfall', type: 'planet', colours: 'volcanic', seed: 7, about: '', lorebooks: [], createdAt: now - 200 * day, updatedAt: now - 45 * day, openings: [], campaigns: [] };
    const files = {};
    for (const w of [city, eld, ash]) files[`dwe-world-${w.id}.json`] = JSON.stringify(w);
    const count = (w) => ({ campaigns: w.campaigns.length, stories: w.campaigns.reduce((n, c) => n + c.stories.length, 0), chapters: w.campaigns.reduce((n, c) => n + c.stories.reduce((m, st) => m + st.chapters.length, 0), 0) });

    files['dwe-characters.json'] = JSON.stringify({
        v: 1,
        attributes: [
            { id: ids.body, name: 'Body', abbr: 'BODY', skills: [{ id: 'sk_shotathl01', name: 'Athletics' }, { id: 'sk_shotbraw01', name: 'Brawling' }] },
            { id: ids.cool, name: 'Cool', abbr: 'COOL', skills: [{ id: 'sk_shotblff01', name: 'Bluff' }, { id: 'sk_shotstre01', name: 'Streetwise' }] },
            { id: ids.tech, name: 'Tech', abbr: 'TECH', skills: [{ id: 'sk_shotlock01', name: 'Locks' }] },
        ],
        characters: PEOPLE.map(p => ({
            id: p.id, kind: p.kind, name: p.name, aliases: p.aliases || [], pronouns: p.pronouns, color: p.color, description: p.description, personality: p.personality || '', ...(p.quotes ? { quotes: p.quotes } : { dialogue: p.dialogue || '' }), appearance: p.appearance || '',
            bubble: p.bubble || {}, portrait: portraitOf(p), expressions: Object.fromEntries((p.moods || []).map(m => [m, moodFile(p, m)])),
            voice: p.id === ids.jack ? { source: 'stock', id: 'onyx', note: 'Dry, a little too fast.' } : null,
            stats: p.id === ids.jack ? { scores: { [ids.body]: 9, [ids.cool]: 15, [ids.tech]: 12 }, skills: ['sk_shotblff01', 'sk_shotlock01'], saves: [ids.cool] } : {},
            lorebooks: p.id === ids.mara ? [ids.maraBook] : [], createdAt: now - 20 * day, updatedAt: now - day,
            // Mara has a version of her own for Bloodwine: the strip on her page shows Base and that one
            versions: p.in ? p.in.map(([campaign, world]) => ({ campaign, world, description: p.description, portrait: portraitOf(p), createdAt: now - 6 * day, updatedAt: now - day })) : p.id === ids.mara ? [{ campaign: ids.bloodwine, world: ids.eld, description: 'A court vampire who collects her debts in blood, and has never once forgiven one.', personality: 'Cold, patient and amused. Never raises her voice.', quotes: ['"Kneel."', '"A debt is a debt, darling."'], appearance: 'Black lace, a ruby at the throat.', portrait: portraitOf(p), expressions: Object.fromEntries((p.moods || []).map(m => [m, moodFile(p, m)])), voice: null, createdAt: now - 6 * day, updatedAt: now - day }] : [],
        })),
    });

    // SillyTavern's own lorebooks, as its files keep them: the only lorebooks there are.
    const entry = (title, keys, content, extra = {}) => ({ title, keys, content, ...extra });
    const shelf = (name, about, entries) => sillyTavernFromBook(entries.reduce((book, fields) => addEntry(book, fields).book, makeBook(name, { about })));
    const books = {
        [ids.cityBook]: shelf(ids.cityBook, 'The districts, the watch and who owns what.', [
            entry('The Glen', ['the Glen', 'Glen'], 'The Glen is the oldest district still standing: six blocks of market under the Kessler overpass, run by whoever paid the watch last.', { always: true }),
            entry('Kessler overpass', ['Kessler', 'overpass'], 'A dead highway. Its underside is the only dry ground in the Glen when it rains, so every deal worth making is made there.'),
            entry('The watch', ['watch', 'badge'], 'Private security with a public contract. They can be bought, but never by the hour.', { place: 'depth', depth: 2 }),
            entry('', [], 'It rains nine days in ten, and the tenth is worse.'),
            entry('Above the fortieth', ['fortieth floor', 'corporate'], 'Everything above the fortieth floor belongs to somebody with a logo.', { enabled: false }),
        ]),
        [ids.gangs]: shelf(ids.gangs, '', [entry('Fixers', ['fixer'], 'A fixer never touches the goods and never forgets a face.')]),
        [ids.eldBook]: shelf(ids.eldBook, '', []),
        [ids.maraBook]: shelf(ids.maraBook, '', [entry('What Mara wants', ['Mara', 'the Fixer'], 'Mara is saving for a way out of the Glen, and will not say so.')]),
        [ids.notes]: shelf(ids.notes, '', []),
    };

    // What the party carries in Escrow (src/items.js): Jack's pack and the stash, with the symbols picked from the names.
    const stack = (id, name, count = 1, note = '') => ({ id: `it_shot${id}`, name, count, note, icon: '' });
    files[`dwe-items-${ids.escrow}.json`] = JSON.stringify({
        v: 1, id: ids.escrow, updatedAt: now - day,
        packs: { [ids.jack]: [
            stack('phone1', 'Burner phone', 1, 'One number in it. Mara\'s.'), stack('stims1', 'Stims', 2, 'Military grade. They hit hard and wear off harder.'), stack('pistl1', 'Unity pistol'), stack('round1', '9mm rounds', 14),
            stack('knife1', 'Flick knife'), stack('jackt1', 'Leather jacket'), stack('cigar1', 'Cigarettes', 3), stack('keycd1', 'Keycard', 1, 'Room nine.'),
        ] },
        stash: [stack('eddie1', 'Eddies', 250), stack('crowb1', 'Crowbar'), stack('medkt1', 'Medkits', 2)],
    });

    // The finished chapter's chat, as its file holds it: what is read when that chapter is opened.
    const ref = { worldId: ids.city, campaignId: ids.escrow, storyId: ids.jackStory, chapterId: ids.drop };
    const chats = {
        [`The drop - ${ids.drop}`]: [{ user_name: 'Jack', character_name: 'Narrator', chat_metadata: { dwe: ref } }, ...CHAT.slice(0, 4).map(m => ({ is_system: false, extra: {}, ...m }))],
        // the chapter that was open before the pictures start a third: never opened here, but it goes into a world's file with the rest
        [`What is owed - ${ids.debt}`]: [{ user_name: 'Jack', character_name: 'Narrator', chat_metadata: { dwe: { ...ref, chapterId: ids.debt } } }, ...CHAT.slice(0, 2).map(m => ({ is_system: false, extra: {}, ...m }))],
    };

    return { files, chats, books, index: { v: 1, worlds: [city, eld, ash].map(w => ({ id: w.id, name: w.name, type: w.type, colours: w.colours, seed: w.seed, updatedAt: w.updatedAt, ...count(w) })), ...(ACCENT ? { accent: ACCENT } : {}) } };
}

/** The stand-in portraits are served to the page as if they were the saved picture files. */
async function servePictures(page) {
    const byFile = new Map();
    for (const p of PEOPLE) {
        if (portraitOf(p)) byFile.set(portraitOf(p), bust(p));
        for (const m of p.moods || []) byFile.set(moodFile(p, m), bust(p, m));
    }
    await page.route('**/user/files/dwe-*', (route) => {
        const file = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
        if (byFile.has(file)) return route.fulfill({ contentType: 'image/svg+xml', body: byFile.get(file) });
        return route.fallback();
    });
}

/** The made-up ElevenLabs account the voice pictures show. */
const ELEVEN_VOICES = [
    { voice_id: 'Qm7vexampleVoice0001', name: 'Marlowe', category: 'premade', labels: { gender: 'male', age: 'middle aged', accent: 'American' } },
    { voice_id: 'Qm7vexampleVoice0002', name: 'Odalys', category: 'premade', labels: { gender: 'female', age: 'young', accent: 'British' } },
    { voice_id: 'Qm7vexampleVoice0003', name: 'Old Tam', category: 'generated', labels: { gender: 'male', age: 'old' } },
    { voice_id: 'Qm7vexampleVoice0004', name: 'Vesper', category: 'cloned', labels: { gender: 'female' } },
];

/**
 * SillyTavern's side of reading aloud, answered for the voice pictures the
 * way SillyTavern 1.19.1 answers it: a key held for each service (only
 * that there is one), a made-up ElevenLabs account, and the server part
 * with its voice route. Put in place just before those pictures, which
 * are the last ones, so no other picture meets it.
 */
async function serveVoices(page) {
    const json = (route, body, headers = {}) => route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(body) });
    const held = [{ id: '1', value: '***', active: true }];
    await page.route('**/api/secrets/read', (route) => json(route, { api_key_elevenlabs: held, api_key_makersuite: held, api_key_openrouter: held }));
    await page.route('**/api/speech/elevenlabs/voices', (route) => json(route, { voices: ELEVEN_VOICES }));
    await page.route('**/api/plugins/dooms-world-engine/status', (route) => json(route, { ok: true, voices: 1 }, { 'X-Dwe': '1' }));
}

/** A ComfyUI workflow as it is exported for the API, for the made-up store of workflows the image pictures show. */
const SHOT_WORKFLOW = JSON.stringify({
    3: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: 1, model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
    4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'example.safetensors' } },
    5: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: '%prompt%', clip: ['4', 1] } },
    7: { class_type: 'CLIPTextEncode', inputs: { text: '%negative_prompt%', clip: ['4', 1] } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
    9: { class_type: 'SaveImage', inputs: { filename_prefix: 'SillyTavern', images: ['8', 0] } },
});

/**
 * SillyTavern's side of image generation, answered for its pictures
 * (src/imageSources.js): ComfyUI behind SillyTavern's own routes, two
 * workflows kept, and every picture asked for answered with one of the
 * stand-in portraits, drawn by the page as a real PNG so the browser can
 * read it. No picture is asked of anything real. Put in place just
 * before those pictures, like the voices'.
 */
async function serveImages(page) {
    const png = await page.evaluate(async (svg) => {
        const img = new Image();
        img.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 432; canvas.height = 768;
        const g = canvas.getContext('2d');
        g.drawImage(img, -84, 0, 600, 768);    // the bust fills a tall picture
        return canvas.toDataURL('image/png').split(',')[1];
    }, bust({ color: '#b04a8c', hair: '#d8d2c4', skin: '#e2b49a' }, 'amusement'));
    const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/sd/comfy/workflows', (route) => json(route, ['Portraits.json', 'Scenes.json']));
    await page.route('**/api/sd/comfy/workflow', (route) => json(route, SHOT_WORKFLOW));
    await page.route('**/api/sd/comfy/ping', (route) => route.fulfill({ status: 200, body: '' }));
    await page.route('**/api/sd/comfy/generate', (route) => json(route, { format: 'png', data: png }));
}

/** A workflow as DES's owner makes them: it loads a model, a text encoder and a VAE of its own, and writes its style words round the prompt. Every file's name is made up. */
const DES_SHOT_WORKFLOW = JSON.stringify({
    1: { class_type: 'UNETLoader', inputs: { unet_name: 'moss_image.safetensors', weight_dtype: 'default' } },
    2: { class_type: 'CLIPLoader', inputs: { clip_name: 'big_text_encoder.safetensors', type: 'flux2' } },
    3: { class_type: 'VAELoader', inputs: { vae_name: 'small-vae.safetensors' } },
    5: { class_type: 'CLIPTextEncode', inputs: { text: 'Anime illustration, %prompt%, clean line art', clip: ['2', 0] } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: '%negative_prompt%', clip: ['2', 0] } },
    7: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    8: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: 1, model: ['1', 0], positive: ['5', 0], negative: ['6', 0], latent_image: ['7', 0] } },
    9: { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
    10: { class_type: 'SaveImage', inputs: { filename_prefix: 'DES/scene', images: ['9', 0] } },
});

/** What a made-up DES keeps for pictures, as its Long Shot build writes it: one workflow for everything, and the model left to the workflow. */
const DES_SHOT_IMAGES = {
    imageGen: {
        v: 1, source: 'comfy',
        comfy: { url: 'http://127.0.0.1:8189', workflow: 'DES Scene Moss.json', steps: 8, cfg: 1, sampler: 'er_sde', scheduler: 'simple', model: '', clip: '', vae: '', timeoutSec: 300 },
        portraits: { mode: 'off', size: 'portrait', preamble: 'moss style, portrait, head and shoulders', negative: 'text, watermark', notify: true, loras: [{ name: 'moss_style', strength: 0.6 }] },
        places: { size: 'square', preamble: '', negative: '', auto: false },
    },
    scenePictures: { enabled: true, every: 4, window: 14, size: 'landscape', preamble: 'moss style, cinematic light, wide shot', negative: 'text, watermark', guide: '' },
};

/**
 * The made-up DES given its image settings, and its workflow put among the
 * ones SillyTavern keeps, for the pictures of "Copy DES's image settings"
 * (src/imagesFromDes.js). On top of serveImages' answers, which still
 * answer every other workflow and every picture.
 */
async function serveDesImages(page) {
    const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/api/sd/comfy/workflows', (route) => json(route, ['DES Scene Moss.json', 'Portraits.json', 'Scenes.json']));
    await page.route('**/api/sd/comfy/workflow', (route) => (/DES Scene Moss/.test(route.request().postData() || '') ? json(route, DES_SHOT_WORKFLOW) : route.fallback()));
    await page.evaluate(({ key, images }) => { const all = SillyTavern.getContext().extensionSettings; all[key] = { ...all[key], ...images }; }, { key: DES_KEY, images: DES_SHOT_IMAGES });
}

/** A stand-in scene picture: the meeting under the overpass, drawn plainly and wide. Drawn here so the pictures need no files. */
function sceneArt() {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const towers = Array.from({ length: 14 }, (_, i) => { const w = 70 + rnd() * 90; const h = 180 + rnd() * 330; return `<rect x="${i * 112 - 20 + rnd() * 30}" y="${610 - h}" width="${w}" height="${h}" fill="#161b2b"/>`; }).join('');
    const lights = Array.from({ length: 170 }, () => `<rect x="${rnd() * 1536}" y="${130 + rnd() * 440}" width="5" height="8" fill="${rnd() > 0.7 ? '#e8b85a' : '#6f89c9'}" opacity="${0.25 + rnd() * 0.5}"/>`).join('');
    const rain = Array.from({ length: 260 }, () => { const x = rnd() * 1600; const y = rnd() * 864; const l = 26 + rnd() * 40; return `<path d="M${x} ${y} l-${l * 0.22} ${l}" stroke="#aebde0" stroke-width="1.4" opacity="${0.12 + rnd() * 0.25}"/>`; }).join('');
    const person = (x, coat, hair, tall) => `<g transform="translate(${x} ${708 - tall})"><path d="M-46 ${tall} Q-52 ${tall * 0.34} -22 ${tall * 0.26} L22 ${tall * 0.26} Q52 ${tall * 0.34} 46 ${tall} Z" fill="${coat}"/><ellipse cx="0" cy="${tall * 0.15}" rx="24" ry="29" fill="#d9ad92"/><path d="M-26 ${tall * 0.15} Q-30 ${tall * 0.15 - 40} 0 ${tall * 0.15 - 38} Q30 ${tall * 0.15 - 40} 26 ${tall * 0.15} Q20 ${tall * 0.15 - 22} 0 ${tall * 0.15 - 24} Q-20 ${tall * 0.15 - 22} -26 ${tall * 0.15} Z" fill="${hair}"/></g>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1536 864">
        <defs>
            <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2138"/><stop offset="0.62" stop-color="#3a2a4c"/><stop offset="1" stop-color="#0c0e15"/></linearGradient>
            <radialGradient id="door" cx="0.5" cy="0.6" r="0.6"><stop offset="0" stop-color="#f3c36a" stop-opacity="0.95"/><stop offset="1" stop-color="#f3c36a" stop-opacity="0"/></radialGradient>
            <linearGradient id="wet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1f2c"/><stop offset="1" stop-color="#090a10"/></linearGradient>
        </defs>
        <rect width="1536" height="864" fill="url(#sky)"/>${towers}${lights}
        <path d="M0 120 L1536 40 L1536 190 L0 300 Z" fill="#0a0c12"/><rect x="250" y="250" width="74" height="470" fill="#0d1018"/><rect x="1190" y="170" width="86" height="550" fill="#0d1018"/>
        <rect x="0" y="700" width="1536" height="164" fill="url(#wet)"/>
        <rect x="640" y="380" width="150" height="330" fill="#191410"/><rect x="655" y="395" width="120" height="315" fill="#e9b659" opacity="0.85"/><ellipse cx="715" cy="590" rx="420" ry="300" fill="url(#door)"/>
        <rect x="930" y="330" width="190" height="46" rx="6" fill="none" stroke="#e0508c" stroke-width="6"/><rect x="950" y="345" width="150" height="16" fill="#e0508c" opacity="0.7"/>
        ${person(560, '#b0303c', '#8c2a2a', 330)}${person(880, '#5d6470', '#b9a27a', 300)}
        <ellipse cx="700" cy="790" rx="260" ry="26" fill="#e9b659" opacity="0.28"/><ellipse cx="1030" cy="800" rx="150" ry="14" fill="#e0508c" opacity="0.3"/><ellipse cx="330" cy="820" rx="210" ry="16" fill="#6f89c9" opacity="0.18"/>
        ${rain}
    </svg>`;
}

/**
 * Scene pictures' side of the page, for their pictures (src/scenePicsRun.js): a picture asked for in the wide
 * shape is answered with the stand-in scene (a tall one still gets serveImages' portrait), held back while
 * `sceneGate.hold` is set so the line that says one is being drawn can be taken; and a picture's file is
 * served back to the chat from what the stand-in page kept (a real SillyTavern serves its own).
 */
const sceneGate = { hold: null, release() { const go = this.go; this.hold = null; this.go = null; if (go) go(); }, shut() { this.hold = new Promise((r) => { this.go = r; }); } };
async function serveScenes(page) {
    const png = await page.evaluate(async (svg) => {
        const img = new Image();
        img.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 1536; canvas.height = 864;
        canvas.getContext('2d').drawImage(img, 0, 0, 1536, 864);
        return canvas.toDataURL('image/png').split(',')[1];
    }, sceneArt());
    await page.route('**/api/sd/comfy/generate', async (route) => {
        let wide = false;
        try { const graph = JSON.parse(JSON.parse(route.request().postData()).prompt).prompt; wide = Object.values(graph).some(n => n.class_type === 'EmptyLatentImage' && Number(n.inputs.width) > Number(n.inputs.height)); } catch { /* not a workflow of ours */ }
        if (!wide) return route.fallback();
        if (sceneGate.hold) await sceneGate.hold;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ format: 'png', data: png }) });
    });
    await page.route('**/user/files/dwe-scene-*', async (route) => {
        const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
        const data = await page.evaluate((n) => (window.pictures && window.pictures[n]) || null, name);
        return data ? route.fulfill({ status: 200, contentType: 'image/webp', body: Buffer.from(data, 'base64') }) : route.fallback();
    });
}

const R = '#dwe-root ';
const item = (text) => `${R}.dwe-item-open:has-text("${text}")`;
const tab = (text) => `${R}.dwe-tab:has-text("${text}")`;
const sectionRow = (id) => `${R}.dwe-set-row[data-section="${id}"]`;    // a section's row in Settings' list (src/settingsSections.js)

/** Out of a section of Settings, to where the tabs are: on a narrow screen the crumb leads back to the list; on a wide one the tabs never left. */
async function outOfSection(p) {
    const crumb = p.locator(`${R}.dwe-head-row button.dwe-crumb:has-text("Settings")`);
    if (await crumb.count() && await crumb.isVisible()) await crumb.click();
}

/** Opens a section of Settings, from another section or from any screen that shows the tabs. */
async function toSection(p, id) {
    await outOfSection(p);
    if (!await p.locator(sectionRow(id)).isVisible()) await p.click(tab('Settings'));
    await p.click(sectionRow(id));
    await p.waitForSelector(`${R}.dwe-settings[data-chosen] .dwe-set-pane[data-pane="${id}"]`);
}
/** Where the newest reply is in SillyTavern's chat: the message a scene picture is asked for on. */
const newestReply = (p) => p.evaluate(() => { const chat = SillyTavern.getContext().chat; for (let i = chat.length - 1; i >= 0; i--) if (!chat[i].is_user && !chat[i].is_system) return i; return -1; });
const row = (text) => `${R}.dwe-lore-row-open:has-text("${text}")`;    // a book or an entry in the Lorebooks tab

/**
 * Each screen: its file name, and how to get there from the screen before
 * it. `w` is the world the pictures are taken in: the stand-in page or a
 * real SillyTavern, each with its own way to forget a file, to put it back, to say what
 * the model answers next (a reply, or a memory pass), and to say how much room a prompt has.
 */
const SCREENS = [
    ['worlds', async (p) => { await p.waitForSelector(`${R}.dwe-slide-here:has-text("Night City")`); }],
    ['worlds-edit', async (p) => { await p.click(`${R}.dwe-worlds-tools [data-action="rename-open"]`); await p.waitForSelector(`${R}.dwe-world-form`); }, { full: true }],
    ['world', async (p) => { await p.click(`${R}.dwe-world-form [data-action="add-cancel"]`); await p.click(item('Night City')); await p.waitForSelector(`${R}.dwe-links-rows`); }, { full: true }],    // the sphere in the middle opens its world
    ['world-campaign-edit', async (p) => { await p.click(`${R}.dwe-ccard:has-text("Escrow") [data-action="campaign-edit"]`); await p.waitForSelector(`${R}form.dwe-cform`); }, { full: true }],
    ['world-campaign-delete', async (p) => { await p.click(`${R}[data-action="campaign-delete-ask"]`); await p.waitForSelector(`${R}[data-action="campaign-delete-yes"]`); }, { full: true }],
    ['world-campaign-new', async (p) => { await p.click(`${R}[data-action="campaign-delete-no"]`); await p.click(`${R}[data-action="campaign-cancel"]`); await p.click(`${R}[data-action="campaign-new"]`); await p.waitForSelector(`${R}form.dwe-cform`); }, { full: true }],
    ['campaign', async (p) => { await p.click(`${R}[data-action="campaign-cancel"]`); await p.click(item('Escrow')); await p.waitForSelector(`${R}.dwe-intros .dwe-intro-row`); }, { full: true }],    // its stories, and its Scene Zero intros
    ['campaign-story-new', async (p) => {    // a new story: its name, how it begins (every intro as swipes, as it opens), who plays, and Start
        await p.click(`${R}.dwe-add[data-action="story-new-open"]`);
        await p.waitForSelector(`${R}form[data-action="story-start"]`);
        await p.fill(`${R}form[data-action="story-start"] input[name="name"]`, 'The long way back');
        await p.check(`${R}input[name="players"][value="${ids.jack}"]`);
    }, { full: true }],
    ['campaign-story-own', async (p) => {    // the same form with an intro written for this story alone
        await p.check(`${R}input[name="openingId"][value="new"]`);
        await p.fill(`${R}textarea[name="opening"]`, 'Nine days of rain, and tonight the power goes out below the fortieth floor.\n\n{{user}} is halfway up a stairwell with a parcel that has started to tick.');
    }, { full: true }],
    ['campaign-intro-edit', async (p) => { await p.click(`${R}[data-action="story-new-cancel"]`); await p.click(`${R}.dwe-intro-row:has-text("Under the overpass") [data-action="intro-edit"]`); await p.waitForSelector(`${R}form[data-action="intro-save"]`); }, { full: true }],
    ['campaign-intro-written', async (p, world) => {    // a new intro, written by the model from a line of notes: "Write one for me"
        await p.click(`${R}[data-action="intro-cancel"]`);
        await p.click(`${R}[data-action="intro-new"]`);
        const form = `${R}form[data-action="intro-save"]`;
        await p.fill(`${form} input[name="title"]`, 'The night market');
        await p.fill(`${form} textarea[name="text"]`, 'Mara has a job for whoever walks in next, and she is not asking.');
        await world.answerAside(p, WRITTEN_INTRO);
        await p.click(`${form} [data-action="intro-write"]`);
        await p.waitForSelector(`${form} [data-action="intro-write-undo"]:not([hidden])`);
    }, { full: true }],
    ['campaign-intro-cards', async (p, world) => {    // a SillyTavern character's first message and alternate greetings, read and ready to copy in
        await p.click(`${R}[data-action="intro-cancel"]`);
        const avatar = await world.cardWithIntros(p);
        await p.click(`${R}[data-action="intro-cards-open"]`);
        const form = `${R}form[data-action="intro-cards"]`;
        await p.selectOption(`${form} select[name="card"]`, avatar);
        await p.click(`${form} button[value="show"]`);
        await p.waitForSelector(`${form} input[name="greet"]`);
    }, { full: true }],
    ['story-intro', async (p) => { await p.click(item('Eli Vega')); await p.waitForSelector(`${R}.dwe-intro-own-story`); }, { full: true }],    // a story that has not begun, with its own copy of an intro
    ['story', async (p) => { await p.click(`${R}.dwe-crumb:has-text("Escrow")`); await p.click(item('Jack')); await p.waitForSelector(item('The drop')); }],
    ['story-start', async (p) => {
        await p.click(`${R}[data-action="start-open"]`);
        await p.waitForSelector(`${R}form[data-action="chapter-start"]`);
        await p.fill(`${R}input[name="title"]`, 'The deal');
        await p.check(`${R}input[name="players"][value="${ids.jack}"]`);
        await p.fill(`${R}textarea[name="opening"]`, CHAT[0].mes);
    }, { full: true }],
    ['chapter-rows', async (p) => {
        await p.click(`${R}form[data-action="chapter-start"] button[type="submit"]`);
        await p.waitForSelector(`${R}.dwe-chapter .dwe-msg`, { timeout: 30000 });
        // the rest of the chat goes straight into SillyTavern's own list, is saved, and is read again from its file
        await p.evaluate(async (rest) => {
            const c = SillyTavern.getContext();
            for (const m of rest) c.chat.push({ is_system: false, extra: {}, send_date: new Date().toISOString(), ...m, name: m.is_user ? c.name1 : m.name });
            await c.saveChat();
            await c.reloadCurrentChat();
        }, CHAT.slice(1));
        await p.waitForFunction((n) => SillyTavern.getContext().chat.length === n && document.querySelectorAll('#dwe-root .dwe-ch-messages > .dwe-msg').length === n, CHAT.length);
        // the last reply's items tag is taken in (the Items button counts it); its passing notice is not part of these pictures
        await p.waitForSelector(`${R}.dwe-items-button .dwe-ch-tool-count`, { timeout: 5000 }).catch(() => {});
        await p.evaluate(() => { if (globalThis.toastr && globalThis.toastr.remove) globalThis.toastr.remove(); });
        await p.evaluate(() => { document.querySelector('.dwe-ch-scroll').scrollTop = 0; });
    }],
    ['chapter-rows-end', async (p) => { await p.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); s.scrollTop = s.scrollHeight; }); await p.fill(`${R}.dwe-ch-box`, 'I set the package on the table, but keep one hand on it.'); }],
    ['cast-view-character', async (p) => {    // Cast View: a tap on Mara's card opens what the Workshop knows of her
        await p.evaluate(() => document.activeElement && document.activeElement.blur());    // a phone folds the row of faces away while the message box is typed in
        await p.click(`${R}.dwe-cv-here .dwe-cv-card[title="Mara"]`); await p.waitForSelector(`${R}.dwe-cv-detail`);
    }],
    ['cast-view-scene', async (p) => {    // the scene's sheet: what the tracker last said, and the tick boxes for what it keeps
        await p.click(`${R}.dwe-cv-x`); await p.click(`${R}.dwe-cv-scene`); await p.waitForSelector(`${R}.dwe-cv-scene-sheet .dwe-cv-field`);
    }],
    ['cast-view-stranger', async (p, w, { phone }) => {    // someone the narrator made up: on a wide screen under "Earlier in this chapter", on a narrow one in the sheet
        if (phone) { await p.click(`${R}.dwe-cv-plus`); await p.click(`${R}.dwe-cv-row:has-text("Guard")`); } else { await p.click(`${R}.dwe-cv-was-toggle`); await p.click(`${R}.dwe-cv-was .dwe-cv-card[title="Guard"]`); }
        await p.waitForSelector(`${R}.dwe-cv-detail [data-action="cast-adopt"]`);
    }],
    ['cast-view-bring-in', async (p, w, { phone }) => {
        await p.click(`${R}.dwe-cv-x`); await p.click(`${R}${phone ? '.dwe-cv-plus' : '.dwe-cv-add'}`); await p.waitForSelector(`${R}.dwe-cv-manage`);
        await p.fill(`${R}.dwe-cv-find`, 'do'); await p.waitForSelector(`${R}.dwe-cv-row:has-text("Doc Hollis")`);
    }],
    ['cast-view-arriving', async (p) => { await p.click(`${R}.dwe-cv-row:has-text("Doc Hollis")`); await p.waitForSelector(`${R}.dwe-cv-arriving`); }],
    // A phone's gestures (src/gestures.js), with a finger sent through the browser itself: Cast View as the whole screen, the Atlas's page, and the D button's menu from three taps
    ['cast-view-full', async (p) => {
        const finger = await makeFinger(p);
        await finger.drag(60, 380, 320, 384);
        await p.waitForSelector(`${R}.dwe-cv[data-slide="open"]`);
        await p.evaluate(() => { document.querySelector('.dwe-cv-scroll').scrollTop = 0; });
        await p.waitForTimeout(300);    // the page slides the rest of the way
    }, { phone: true }],
    ['atlas', async (p) => {
        const finger = await makeFinger(p);
        await finger.drag(330, 380, 70, 384);    // Cast View goes back to the left
        await p.waitForFunction(() => !document.querySelector('#dwe-root .dwe-side[data-slide]'));
        await finger.drag(330, 380, 70, 384);
        await p.waitForSelector(`${R}.dwe-atlas[data-slide="open"]`);
        await p.waitForTimeout(300);
    }, { phone: true }],
    ['cleared', async (p) => {
        const finger = await makeFinger(p);
        await finger.drag(70, 380, 330, 384);    // the Atlas goes back to the right
        await p.waitForFunction(() => !document.querySelector('#dwe-root .dwe-side[data-slide]'));
        await finger.knock(140, 430);    // three taps: everything but the chat slides away (src/clearView.js)
        await p.waitForFunction(() => document.body.classList.contains('dwe-clear'));
        await p.waitForTimeout(450);
    }, { phone: true }],
    ['chapter-items', async (p) => {
        if (await p.evaluate(() => document.body.classList.contains('dwe-clear'))) { await p.keyboard.press('Escape'); await p.waitForTimeout(450); }    // the cleared view, up for the picture before this one
        await p.evaluate(() => { for (const el of document.querySelectorAll('.dwe-cv, .dwe-cv *')) if (el.scrollTop) el.scrollTop = 0; });    // Cast View back at its top: the pictures before this one scrolled it
        await p.click(`${R}.dwe-items-button`); await p.waitForSelector(`${R}.dwe-items[data-mode="list"]`);
    }],    // the Items panel, in the chapter's drawer
    ['chapter-item', async (p) => { await p.click(`${R}.dwe-items-box:has-text("Stims")`); await p.waitForSelector(`${R}.dwe-items[data-mode="item"]`); }],
    ['chapter-item-new', async (p) => { await p.click(`${R}[data-action="items-back"]`); await p.click(`${R}.dwe-items-box-add >> nth=0`); await p.waitForSelector(`${R}.dwe-items[data-mode="new"]`); await p.fill(`${R}.dwe-items-form [name="name"]`, 'Lockpicks'); }],
    ['chapter-note', async (p) => {    // the Author's Note panel, with the starting preset put in
        const shut = p.locator(`${R}.dwe-ch-drawer:not([hidden]) [data-action="chapter-drawer-close"]`);    // the Items drawer covers a phone's whole screen
        if (await shut.count()) await shut.click();
        await p.click(`${R}[data-action="an-panel"]`); await p.waitForSelector(`${R}.dwe-an [data-an-note]`);
        await p.fill(`${R}[data-an-note]`, 'Keep the tone noir and the replies to three paragraphs.');
        await p.click(`${R}[data-preset="an_startparrot"] [data-action="an-use"]`);
    }],
    ['chapter-options', async (p) => {
        const shut = p.locator(`${R}.dwe-ch-drawer:not([hidden]) [data-action="chapter-drawer-close"]`);    // the drawer covers a phone's whole screen
        if (await shut.count()) await shut.click();
        await p.click(`${R}.dwe-ch-menu`);
    }],
    ['chapter-cards', async (p) => { await p.click(`${R}input[name="look"][value="cards"]`); await p.click(`${R}.dwe-ch-menu`); await p.evaluate(() => { document.querySelector('.dwe-ch-scroll').scrollTop = 0; }); }],
    ['chapter-cards-end', async (p) => { await p.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); s.scrollTop = s.scrollHeight; }); }],
    ['chapter-writing', async (p, w) => {
        await p.click(`${R}.dwe-ch-menu`); await p.click(`${R}input[name="look"][value="rows"]`); await p.click(`${R}.dwe-ch-menu`);
        await w.room(p, TIGHT_ROOM);    // a small context for this reply, so the prompt viewer has something cut short and something left out to show
        await w.answerSlowly(p, `Sable does not look at the package. She looks at your hand on it.\n\n${say('Sable', 'neutral', 'Careful, courier. It bites.')}\n\nSomewhere behind you, Rook shifts his weight, and the guard at the door stops pretending not to listen. Nobody in the room is in a hurry except you.\n\n<quests>\nnew: Find out what is in the case\n</quests>`);    // the reply ends by pointing out a quest (src/quests.js)
        await p.click(`${R}.dwe-ch-send`);
        await p.waitForFunction(() => document.querySelectorAll('#dwe-root .dwe-ch-messages > .dwe-msg:last-child .dwe-say').length >= 1 && !document.querySelector('#dwe-root .dwe-ch-stop').hidden, null, { timeout: 30000 });
    }],
    ['chapter-quest-offer', async (p) => {    // the reply is written: the quest it pointed out is offered over the message box, and nothing is taken unasked
        await p.waitForFunction(() => document.querySelector('#dwe-root .dwe-ch-stop').hidden, null, { timeout: 60000 });
        await p.waitForSelector(`${R}.dwe-quest-bar`);
        await p.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); s.scrollTop = s.scrollHeight; });
    }],
    ['chapter-quests', async (p) => { await p.click(`${R}.dwe-quest-button`); await p.waitForSelector(`${R}.dwe-quest-drawer .dwe-quest`); }],    // the story's quests, in the chapter view's drawer
    ['chapter-dice', async (p) => {    // rolls in Doom Scroll (src/dice.js): the player's own, and one the narrator called on someone else
        await p.click(`${R}[data-action="chapter-drawer-close"]`);    // the quests' drawer, open for the picture before this one
        await p.evaluate(async (more) => {
            const c = SillyTavern.getContext();
            for (const m of more) c.chat.push({ is_system: false, extra: {}, send_date: new Date().toISOString(), ...m, name: m.is_user ? c.name1 : m.name });
            await c.saveChat();
            await c.reloadCurrentChat();
        }, diceChat());
        await p.waitForFunction(() => document.querySelectorAll('#dwe-root .dwe-ch-messages .dwe-roll').length >= 2);
        await p.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); s.scrollTop = s.scrollHeight; });
    }],
    ['chapter-dice-picker', async (p) => {    // the die button by the message box, and what it opens
        await p.click(`${R}.dwe-dice-open`); await p.waitForSelector(`${R}.dwe-dice-pick`);
        await p.click(`${R}.dwe-dice-pick input[name="attributeId"][value="${ids.tech}"]`);
        await p.click(`${R}.dwe-dice-pick input[name="how"][value="sk_shotlock01"]`);
        await p.click(`${R}.dwe-dice-pick input[name="difficulty"][value="hard"]`);
    }],
    ['chapter-dice-waiting', async (p) => {    // picked, and waiting for the next message to be sent
        await p.click(`${R}.dwe-dice-pick button[type="submit"]`); await p.waitForSelector(`${R}.dwe-dice-wait`);
        await p.fill(`${R}.dwe-ch-box`, 'I ease the case open an inch, under the table.');
    }],
    ['story-chapters', async (p) => {    // the chapter list once a third chapter is started: two finished, one open
        await p.click(`${R}.dwe-ch-back`); await p.waitForSelector(item('The deal'));
    }],
    ['story-quests', async (p) => { await p.click(`${R}[data-action="quest-ended"]`); await p.waitForSelector(`${R}.dwe-quests .dwe-quest-over`); }, { full: true }],    // the whole of a story's screen: its chapters, then its quests with the ended ones unfolded
    ['prompt-viewer', async (p) => { await p.click('#dwe-d .dwe-d-button'); await p.click('#dwe-d [data-do="prompt"]'); await p.waitForSelector(`${R}.dwe-pv-section`); }, { full: true }],    // what was added to the reply just written
    ['prompt-viewer-text', async (p) => { await p.click(`${R}[data-action="prompt-all"]`); await p.waitForSelector(`${R}.dwe-pv details[open]`); }, { full: true }],
    ['story-finish', async (p) => { await p.click(`${R}.dwe-crumb:has-text("Jack")`); await p.waitForSelector(item('The deal')); await p.click(`${R}[data-action="toc-finish-ask"]`); await p.waitForSelector(`${R}form[data-action="toc-finish-save"]`); }],
    ['story-edit', async (p) => { await p.click(`${R}[data-action="toc-cancel"]`); await p.click(`${R}.dwe-toc-row:has-text("The drop") [data-action="toc-edit-open"]`); await p.waitForSelector(`${R}form[data-action="toc-edit-save"]`); }],
    ['chapter-finished', async (p) => { await p.click(`${R}[data-action="toc-cancel"]`); await p.click(item('The drop')); await p.waitForSelector(`${R}.dwe-ch-reading .dwe-msg`, { timeout: 30000 }); }],
    ['campaign-continue', async (p) => { await p.click(`${R}.dwe-ch-where .dwe-crumb:has-text("Escrow")`); await p.waitForSelector(`${R}.dwe-toc-continue`); }],
    ['error', async (p, w) => {    // before the Characters screens and the Lorebooks tab, which read every world (for the campaigns a version can be for, and to say where each book is attached)
        await p.click(`${R}.dwe-crumb:has-text("Worlds")`);
        await w.forget(p, `dwe-world-${ids.ash}.json`);
        await p.click(item('Ashfall')); await p.waitForSelector(`${R}.dwe-slide-here:has-text("Ashfall")`);    // a sphere at the side comes to the middle first
        await p.click(`${R}.dwe-worlds-tools [data-action="go"]`); await p.waitForSelector(`${R}.dwe-error`);
    }],
    ['characters', async (p, w) => {
        await w.putBack(p, `dwe-world-${ids.ash}.json`);    // or every picture after this would say a world could not be read
        await p.evaluate(() => document.querySelector('#dwe-root .dwe-brand').click());    // that screen's only crumb is where it already is, and a phone hides the name beside it: pressed from here
        await p.click(tab('Characters')); await p.waitForSelector(item('Mara')); }],
    ['characters-find', async (p) => { await p.fill(`${R}.dwe-roster-find`, 'ro'); await p.waitForSelector(`${R}.dwe-tile[hidden]`, { state: 'attached' }); }],    // the find box leaves the names that hold what was typed
    ['characters-where', async (p) => {    // one campaign chosen: the characters with a version for it
        await p.fill(`${R}.dwe-roster-find`, '');
        await p.waitForSelector(`${R}select.dwe-roster-where`);
        await p.selectOption(`${R}select.dwe-roster-where`, `c:${ids.bloodwine}`);
        await p.waitForSelector(item('Mara'));
    }],
    ['characters-new', async (p) => { await p.selectOption(`${R}select.dwe-roster-where`, ''); await p.click(`${R}[data-action="add-open"][data-kind="npc"]`); await p.waitForSelector(`${R}form[data-action="add-save"]`); }],
    ['character', async (p) => { await p.click(`${R}[data-action="add-cancel"]`); await p.click(item('Jack')); await p.waitForSelector(`${R}form[data-action="char-save"]`); }, { full: true }],
    ['character-moods', async (p) => { await p.click(`${R}.dwe-crumb:has-text("Characters")`); await p.click(item('Mara')); await p.click(tab('Expressions')); await p.waitForSelector(`${R}.dwe-expr-grid`); }],
    ['character-personality', async (p) => { await p.click(tab('Personality')); await p.waitForSelector(`${R}form[data-action="personality-save"]`); }, { full: true }],
    ['character-version', async (p) => { await p.click(tab('Identity')); await p.click(`${R}.dwe-vstrip-row button.dwe-vtile:has-text("Bloodwine")`); await p.waitForSelector(`${R}.dwe-vtile-here:has-text("Bloodwine")`); }, { full: true }],
    ['character-version-new', async (p) => { await p.click(`${R}[data-action="version-add-open"]`); await p.waitForSelector(`${R}form.dwe-vstrip-form`); }],
    ['character-stats', async (p) => { await p.click(`${R}.dwe-crumb:has-text("Characters")`); await p.click(item('Jack')); await p.click(tab('Stats')); await p.waitForSelector(`${R}.dwe-stats`); }],
    ['character-voice', async (p) => { await p.click(tab('Voice')); await p.waitForSelector(`${R}form[data-action="voice-save"]`); await p.click(`${R}form[data-action="voice-save"] button[type="submit"]`); await p.waitForSelector(`${R}.dwe-saved`); }],
    ['des-copy', async (p) => {    // what a copy from DES would bring, before anything is written (the made-up DES is desHome.mjs's)
        await p.click(`${R}.dwe-crumb:has-text("Characters")`); await p.click(`${R}.dwe-btn:has-text("Copy from DES")`);
        await p.waitForSelector(`${R}form[data-action="des-copy-run"], ${R}[data-action="des-copy-again"]`);
    }, { full: true }],
    ['lorebooks', async (p) => { await p.click(`${R}.dwe-crumb:has-text("Worlds")`); await p.click(tab('Lorebooks')); await p.waitForSelector(row('Crews and fixers')); await p.waitForSelector(`${R}.dwe-lore-tag-world`); }],
    ['lore-select', async (p) => {    // three books ticked: one tapped, then Shift held for the run down the folders to another
        await p.click(`${R}[data-action="lore-select"]`); await p.click(row('Night City')); await p.click(row('The Eld'), { modifiers: ['Shift'] });
        await p.waitForSelector(`${R}.dwe-lore-pickcount:has-text("3 lorebooks selected")`);
    }],
    ['lore-select-attach', async (p) => { await p.click(`${R}[data-action="bulk-open"][data-mode="attach"]`); await p.waitForSelector(`${R}form[data-action="bulk-save"][data-mode="attach"]`); }, { full: true }],
    ['lore-select-detach', async (p) => { await p.click(`${R}.dwe-btn[data-action="bulk-cancel"]`); await p.click(`${R}[data-action="bulk-open"][data-mode="detach"]`); await p.waitForSelector(`${R}form[data-action="bulk-save"][data-mode="detach"]`); }, { full: true }],
    ['lorebook', async (p) => { await p.click(`${R}.dwe-btn[data-action="bulk-cancel"]`); await p.click(`${R}[data-action="lore-pick-cancel"]`); await p.click(row('Night City')); await p.waitForSelector(row('The Glen')); }],
    ['lore-attach', async (p) => { await p.click(`${R}[data-action="book-attach-open"]`); await p.waitForSelector(`${R}form[data-action="book-attach-save"]`); }, { full: true }],
    ['lore-entry', async (p) => { await p.click(`${R}[data-action="book-attach-cancel"]`); await p.click(row('Kessler overpass')); await p.waitForSelector(`${R}form[data-action="entry-save"]`); }, { full: true }],
    // Settings: its list of sections (with the first section beside it on a wide screen), then a page for each section. Image generation's and Reading aloud's come further down, once each is set up.
    ['settings', async (p) => { await p.click(tab('Settings')); await p.waitForSelector(`${R}.dwe-set-rail`); await p.waitForFunction(() => /phone-lock fix is not set up yet/.test(document.querySelector('#dwe-root .dwe-set-rail').textContent)); }, { full: true }],
    ['settings-cast-chat', async (p) => { await toSection(p, 'cast-chat'); }, { full: true }],
    ['settings-play', async (p) => { await toSection(p, 'play'); }, { full: true }],
    ['settings-narrator', async (p) => { await toSection(p, 'narrator'); }, { full: true }],
    ['settings-controls', async (p) => { await toSection(p, 'phone'); await p.waitForFunction(() => !/Checking/.test(document.querySelector('#dwe-root').textContent)); }, { full: true }],
    ['settings-data', async (p) => { await toSection(p, 'data'); }, { full: true }],
    ['world-export', async (p) => {    // a world's file: what goes in
        await outOfSection(p);
        await p.click(tab('Worlds'));
        const middle = `${R}.dwe-slide-here:has-text("Night City")`;
        if (!await p.locator(middle).count()) await p.click(item('Night City'));    // a sphere at the side comes to the middle first
        await p.waitForSelector(middle);
        await p.click(`${R}.dwe-worlds-tools .dwe-btn:has-text("Export")`);
        await p.waitForSelector(`${R}form[data-action="world-export-run"]`, { timeout: 30000 });
    }, { full: true }],
    ['world-export-done', async (p) => { await p.click(`${R}form[data-action="world-export-run"] button[type="submit"]`); await p.waitForSelector(`${R}.dwe-wfile-save`, { timeout: 30000 }); }, { full: true }],
    ['world-import', async (p) => {
        // the file that was just made, with one character and one lorebook changed, as if it came from an older day
        const made = await p.evaluate(async () => { const a = document.querySelector('#dwe-root .dwe-wfile-save'); return { name: a.download, text: await (await fetch(a.href)).text() }; });
        p.madeFile = { name: made.name, mimeType: 'application/octet-stream', buffer: Buffer.from(made.text.replace('A fixer who has never once been early', 'A fixer who was early exactly once').replace('A fixer never touches the goods', 'A fixer rarely touches the goods')) };
        await p.click(`${R}.dwe-wfile .dwe-btn:has-text("Back to Worlds")`);
        await p.click(`${R}.dwe-worlds-import .dwe-btn`);
        await p.waitForSelector(`${R}.dwe-wfile input[type="file"]`, { state: 'attached' });
    }],
    ['world-import-review', async (p) => { await p.setInputFiles(`${R}.dwe-wfile input[type="file"]`, p.madeFile); await p.waitForSelector(`${R}form[data-action="world-import-run"]`, { timeout: 30000 }); }, { full: true }],
    ['world-import-replace', async (p) => {
        await p.check(`${R}input[name="world"][value="replace"]`); await p.check(`${R}input[name="characters"][value="theirs"]`);
        await p.click(`${R}form[data-action="world-import-run"] button[type="submit"]`); await p.waitForSelector(`${R}[data-action="world-import-yes"]`);
    }, { full: true }],
    ['world-import-done', async (p) => {
        await p.click(`${R}[data-action="world-import-no"]`); await p.check(`${R}input[name="world"][value="copy"]`); await p.check(`${R}input[name="characters"][value="mine"]`);
        await p.click(`${R}form[data-action="world-import-run"] button[type="submit"]`); await p.waitForSelector(`${R}.dwe-wfile [data-action="go"]:has-text("Open the world")`, { timeout: 30000 });
    }, { full: true }],
    ['chat-ordinary', async (p, w) => {    // an ordinary SillyTavern chat in Doom Scroll: it comes up by itself when the app is away, and from the D button's menu when a screen of ours is up
        await w.openOrdinary(p, ORDINARY);
        await p.waitForTimeout(300);
        if (!await p.locator('#dwe-root .dwe-ch-ordinary').count()) { await p.click('#dwe-d .dwe-d-button'); await p.click('#dwe-d [data-do="cast"]'); }
        await p.waitForFunction((n) => document.querySelectorAll('#dwe-root .dwe-ch-ordinary .dwe-ch-messages > .dwe-msg').length === n, ORDINARY.length);
    }],
    ['chat-ordinary-options', async (p) => { await p.click(`${R}.dwe-ch-menu`); }],
    ['chat-ordinary-d-menu', async (p) => {    // the D button's menu over Doom Scroll: its last line is the way to SillyTavern's own screen
        await p.click(`${R}.dwe-ch-menu`);
        await p.click('#dwe-d .dwe-d-button'); await p.waitForSelector('#dwe-d [data-do="own"]');
    }],
    ['chat-own-screen', async (p) => {    // SillyTavern's own screen, asked for from that line, where the D button offers the way back into Doom Scroll
        await p.click('#dwe-d [data-do="own"]');
        await p.click('#dwe-d .dwe-d-button'); await p.waitForSelector('#dwe-d [data-do="cast"]');
    }],
    // Memory, last, so its notice is in no other picture: "Update now" in the open chapter's panel, then what it noted with a character.
    ['chapter-memory', async (p, w) => {
        await p.click('#dwe-d [data-do="worlds"]');    // the D button's menu is still up over SillyTavern's own screen
        await p.waitForSelector(`${R}.dwe-slide-here`);
        if (!await p.locator(`${R}.dwe-slide-here:has-text("Night City")`).count()) { await p.click(item('Night City')); await p.waitForSelector(`${R}.dwe-slide-here:has-text("Night City")`); }
        await p.click(`${R}.dwe-worlds-tools [data-action="go"]`); await p.click(item('Escrow')); await p.click(item('Jack')); await p.click(item('The deal'));
        await p.waitForSelector(`${R}.dwe-chapter .dwe-msg`, { timeout: 30000 });
        await w.answerMemory(p, JSON.stringify(MEMORY_ANSWER));
        await p.click(`${R}.dwe-ch-tool[data-drawer="memory"]`); await p.click(`${R}.dwe-mem-review [data-action="mem-run"]`);
        await p.waitForSelector(`${R}.dwe-mem-pass`, { timeout: 30000 });
    }],
    ['chapter-memory-fix', async (p) => { await p.click(`${R}.dwe-mem-item:has-text("Mara set up the meeting") [data-action="mem-fix-open"]`); await p.waitForSelector(`${R}form[data-action="mem-fix-save"]`); }],
    ['character-memory', async (p) => {
        await p.click(`${R}[data-action="chapter-drawer-close"]`); await p.click(`${R}.dwe-ch-back`);
        await p.evaluate(() => document.querySelector('#dwe-root .dwe-brand').click());
        await p.click(tab('Characters')); await p.click(item('Mara')); await p.click(tab('Memory')); await p.waitForSelector(`${R}.dwe-mem-part`);
    }, { full: true }],
    ['character-memory-edit', async (p) => { await p.click(`${R}.dwe-mem-now [data-action="mem-edit"]`); await p.waitForSelector(`${R}form[data-action="mem-standing-save"]`); }, { full: true }],
    // Image generation (src/imageActions.js), after the rest of the Workshop's and Settings' pictures, which are taken with nothing set up for it.
    ['settings-images', async (p) => {    // Settings' list once ComfyUI and a workflow are chosen: the row says how pictures stand
        await serveImages(p);
        await p.evaluate(() => { const all = SillyTavern.getContext().extensionSettings; all.doomsWorldEngine = { ...all.doomsWorldEngine, images: { source: 'comfy', comfy: { workflow: 'Portraits.json' }, portrait: { size: 'tall', style: 'portrait, head and shoulders, painterly, soft light', negative: 'text, watermark, extra fingers', loras: [{ name: 'painterly_style', strength: 0.6 }] } } }; });
        await p.evaluate(() => document.querySelector('#dwe-root .dwe-brand').click());
        await p.click(tab('Settings')); await p.waitForSelector(`${sectionRow('images')} .dwe-set-status:has-text("Portraits.json")`);
    }, { only: `${R}.dwe-set-rail` }],
    ['images-page', async (p) => {    // Image generation's section, ComfyUI the source, after Test
        await toSection(p, 'images');
        await p.waitForSelector(`${R}[data-image-choice="comfy.workflow"] option[value="Scenes.json"]`, { state: 'attached' });
        await p.click(`${R}[data-action="images-test"]`); await p.waitForSelector(`${R}.dwe-images-result`);
    }, { full: true }],
    ['images-page-paste', async (p) => { await p.click(`${R}[data-action="images-paste-open"]`); await p.waitForSelector(`${R}.dwe-images-paste-form`); }, { only: `${R}.dwe-images-comfy` }],
    ['images-page-sample', async (p) => {    // a test picture, drawn and shown
        await p.click(`${R}[data-action="images-paste-cancel"]`);
        await p.click(`${R}[data-action="images-sample"]`); await p.waitForSelector(`${R}.dwe-images-preview img`);
    }, { only: `${R}.dwe-images-kind` }],
    ['images-page-scenes', async (p) => {    // the Scene pictures part, switched on: how often, what is read, and how every scene picture looks
        await p.check(`${R}[data-image-choice="scene.on"]`);
        await p.fill(`${R}[data-image-choice="scene.style"]`, 'digital illustration, cinematic light, wide shot, rain');
        await p.fill(`${R}[data-image-choice="scene.negative"]`, 'text, watermark, extra fingers');
        await p.fill(`${R}[data-image-choice="scene.loras"]`, 'moss_style:0.6');
        await p.locator(`${R}[data-image-choice="scene.loras"]`).blur();
        await p.waitForFunction(() => { const s = (SillyTavern.getContext().extensionSettings.doomsWorldEngine.images || {}).scene || {}; return s.on === true && (s.loras || []).length === 1; });
    }, { only: `${R}.dwe-images-scene` }],
    ['images-page-sillytavern', async (p) => { await p.check(`${R}[data-image-choice="source"][value="sillytavern"]`); await p.waitForSelector(`${R}.dwe-images-st`); }, { full: true }],    // the other source: SillyTavern's own Image Generation extension
    ['character-picture', async (p) => {    // a character's page: Generate picture beside the picture's own buttons, "Write it for me" and the LoRAs box
        await p.check(`${R}[data-image-choice="source"][value="comfy"]`); await p.waitForSelector(`${R}.dwe-images-comfy`);
        await outOfSection(p); await p.click(tab('Characters')); await p.click(item('Mara')); await p.waitForSelector(`${R}form[data-action="char-save"] [data-action="portrait-make"]`);
        await p.fill(`${R}form[data-action="char-save"] textarea[name="appearance"]`, 'Late thirties, lean, sharp cheekbones, dark red hair cut to the jaw, a long charcoal coat with the collar up, one silver ring.');
        await p.fill(`${R}form[data-action="char-save"] textarea[name="loras"]`, 'mara_face:0.8');
    }, { full: true }],
    ['character-picture-new', async (p) => {    // the new picture, shown first: use it, try again, or discard it
        await p.click(`${R}[data-action="portrait-make"]`); await p.waitForSelector(`${R}.dwe-image-made img`);
    }, { full: true }],
    ['character-picture-used', async (p) => {    // used: it is theirs, and what was typed in the sheet is still there
        await p.click(`${R}[data-action="portrait-keep"]`); await p.waitForFunction(() => !document.querySelector('#dwe-root .dwe-image-made') && /^blob:|dwe-portrait/.test((document.querySelector('#dwe-root form.dwe-sheet img.dwe-portrait') || {}).src || ''));
    }, { full: true }],
    // Scene pictures (src/scenePicsRun.js), in the chapter that is open, once image generation is set up.
    ['chapter-scenepic-ask', async (p) => {    // a reply's ⋯: "Picture this scene" after Edit and Delete
        await serveScenes(p);
        await p.evaluate(() => document.querySelector('#dwe-root .dwe-brand').click());
        await p.waitForSelector(`${R}.dwe-slide-here`);
        if (!await p.locator(`${R}.dwe-slide-here:has-text("Night City")`).count()) { await p.click(item('Night City')); await p.waitForSelector(`${R}.dwe-slide-here:has-text("Night City")`); }
        await p.click(`${R}.dwe-worlds-tools [data-action="go"]`); await p.click(item('Escrow')); await p.click(item('Jack')); await p.click(item('The deal'));
        await p.waitForSelector(`${R}.dwe-chapter .dwe-msg`, { timeout: 30000 });
        await p.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); s.scrollTop = s.scrollHeight; });
        await p.click(`${R}.dwe-msg[data-i="${await newestReply(p)}"] [data-action="chapter-tools"]`); await p.waitForSelector(`${R}[data-action="scenepic-make"]`);
    }],
    ['chapter-scenepic-making', async (p, w) => {    // asked for: the line over the message box says what is happening, with Stop
        sceneGate.shut();
        await w.answerAside(p, SCENE_CAPTION);
        await p.click(`${R}[data-action="scenepic-make"]`);
        await p.waitForSelector(`${R}.dwe-scenepic-bar:has-text("Drawing the scene")`, { timeout: 30000 });
    }],
    ['chapter-scenepic', async (p) => {    // drawn: the picture stands under the reply it was drawn after
        sceneGate.release();
        await p.waitForFunction(() => [...document.querySelectorAll('#dwe-root .dwe-scenepic-img')].some(img => img.complete && img.naturalWidth > 0), null, { timeout: 30000 });
        await p.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); s.scrollTop = s.scrollHeight; });
    }],
    ['chapter-scenepic-remove', async (p) => {    // the same ⋯ now offers "Draw picture again" and "Remove picture", which asks first
        if (await p.locator(`${R}.dwe-scenepic-bar [data-action="scenepic-dismiss"]`).count()) await p.click(`${R}.dwe-scenepic-bar [data-action="scenepic-dismiss"]`);
        if (!await p.locator(`${R}[data-action="scenepic-remove-ask"]`).count()) await p.click(`${R}.dwe-msg[data-i="${await newestReply(p)}"] [data-action="chapter-tools"]`);    // the reply's ⋯ stays open across the picture arriving
        await p.waitForSelector(`${R}[data-action="scenepic-remove-ask"]`);
        await p.click(`${R}[data-action="scenepic-remove-ask"]`); await p.waitForSelector(`${R}[data-action="scenepic-remove-yes"]`);
        await p.evaluate(() => { const s = document.querySelector('.dwe-ch-scroll'); s.scrollTop = s.scrollHeight; });
    }],
    // Reading aloud, after everything else, because it is switched on for these and SillyTavern's voice routes are answered (src/voicePlay.js).
    ['settings-voice', async (p) => {    // the Reading aloud section of Settings: every service connected, a Narrator picked
        await serveVoices(p);
        if (await p.locator(`${R}[data-action="scenepic-remove-no"]`).count()) await p.click(`${R}[data-action="scenepic-remove-no"]`);    // the scene pictures' question, from the picture before
        if (await p.locator(`${R}.dwe-ch-back`).count()) await p.click(`${R}.dwe-ch-back`);    // and out of that chapter
        await p.evaluate(() => { const all = SillyTavern.getContext().extensionSettings; all.doomsWorldEngine = { ...all.doomsWorldEngine, voice: { made: [{ source: 'designed', id: 'voice_example_mara', label: 'Mara, low and dry' }, { source: 'cloned', id: 'voice_example_fixer', label: 'The fixer' }] } }; });    // two voices as Copy from DES lists them
        await p.evaluate(() => document.querySelector('#dwe-root .dwe-brand').click());    // a character's page has no tabs of the app's own: the name in the top bar leads up
        await toSection(p, 'voice'); await p.waitForSelector(`${R}.dwe-voice-setting`);
        await p.click(`${R}[data-action="voice-toggle"]`);
        await p.waitForSelector(`${R}.dwe-voice-status:has-text("Your account has 4 voices")`);
        await p.selectOption(`${R}select[data-action="voice-narrator"]`, 'stock:Charon');
        await p.waitForSelector(`${R}.dwe-voice-setting .dwe-setting-status:has-text("Doom Scroll reads the story aloud")`);
    }, { only: `${R}.dwe-voice-setting` }],
    ['character-voice-on', async (p) => {    // a character's Voice tab with reading aloud on: the account's voices, the ones made in DES, Google's
        await outOfSection(p);
        await p.click(tab('Characters')); await p.click(item('Mara')); await p.click(tab('Voice')); await p.waitForSelector(`${R}form[data-action="voice-save"]`);
        await p.waitForSelector(`${R}select[name="voice"] optgroup[label="ElevenLabs"]`, { state: 'attached' });
        await p.selectOption(`${R}select[name="voice"]`, 'elevenlabs:Qm7vexampleVoice0002');
        await p.click(`${R}form[data-action="voice-save"] button[type="submit"]`); await p.waitForSelector(`${R}.dwe-saved`);
    }],
    ['chapter-voice', async (p) => {    // Doom Scroll with reading aloud on: the speaker in the header, and one on each message
        await p.evaluate(() => document.querySelector('#dwe-root .dwe-brand').click());
        await p.waitForSelector(`${R}.dwe-slide-here`);
        if (!await p.locator(`${R}.dwe-slide-here:has-text("Night City")`).count()) { await p.click(item('Night City')); await p.waitForSelector(`${R}.dwe-slide-here:has-text("Night City")`); }
        await p.click(`${R}.dwe-worlds-tools [data-action="go"]`); await p.click(item('Escrow')); await p.click(item('Jack')); await p.click(item('The deal'));
        await p.waitForSelector(`${R}.dwe-chapter .dwe-voice-read`, { timeout: 30000 });
        await p.waitForSelector(`${R}.dwe-chapter .dwe-voice-button`);
    }],
    // "Copy DES's image settings" (src/imagesFromDes.js), last of all, because it changes what image generation is set to.
    ['images-des', async (p) => {    // what DES keeps for pictures, line by line against what is here, before anything is brought
        await serveDesImages(p);
        if (await p.locator(`${R}.dwe-ch-back`).count()) await p.click(`${R}.dwe-ch-back`);
        await p.evaluate(() => document.querySelector('#dwe-root .dwe-brand').click());
        await toSection(p, 'images');
        await p.uncheck(`${R}[data-image-choice="scene.on"]`);    // switched on for an earlier picture: off again, so the next picture shows that a copy leaves it as it was
        await p.waitForFunction(() => ((SillyTavern.getContext().extensionSettings.doomsWorldEngine.images || {}).scene || {}).on === false);
        await p.click(`${R}[data-action="images-des-look"]`); await p.waitForSelector(`${R}.dwe-images-des-panel [data-action="images-des-use"]`);
    }, { only: `${R}.dwe-images-source` }],
    ['images-des-brought', async (p) => {    // "Use these here": DES's choices in the boxes, the source tested, and the line that says the workflow names its own model
        await p.click(`${R}[data-action="images-des-use"]`);
        await p.waitForSelector(`${R}[data-image-part="des"] .dwe-images-result.dwe-setting-good`);
        await p.waitForSelector(`${R}[data-image-part="tested"] .dwe-images-result`);
        await p.waitForFunction(() => /names its own model/.test((document.querySelector('#dwe-root [data-image-part="needs"]') || {}).textContent || ''));
    }, { full: true }],
    ['notices', async (p) => {    // the notification log: SillyTavern's pop-ups, newest at the top (the stand-in's toastr has only error and info)
        await p.evaluate(() => {
            toastr.info('Chat saved.', 'Dooms World Engine');
            toastr.error('Request failed: 401 Unauthorized. Check your API key.', 'Chat Completion API');
            toastr.info('Branch switched to main. Reloading…', 'Update');
        });
        await p.click('#dwe-d .dwe-d-button'); await p.click('#dwe-d [data-do="notices"]'); await p.waitForSelector(`${R}.dwe-nl-row`);
    }],
];

/**
 * An ordinary SillyTavern chat, not a chapter, written the way Doom's
 * Enhancement Suite has the model write: each speaker's lines in their
 * colour. For the pictures of such a chat in Doom Scroll (src/plainChat.js).
 */
const ORDINARY = [
    { name: 'Seraphina', is_user: false, mes: 'The glade is quiet tonight. Seraphina kneels by the fire and turns a strip of bark over in her fingers, listening to something you can\'t hear.\n\n"You are safe here," she says. "Rest."' },
    { name: 'Dazia', is_user: true, mes: 'I sit up slowly. "Who else is out there?"' },
    { name: 'Seraphina', is_user: false, mes: 'Two shapes step out of the trees, shaking rain from their coats. Mara looks the camp over as if pricing it; Rook counts the bedrolls, twice.\n\n<font color=#e0707c>"So this is where you hide when a job goes bad."</font>\n\n<font color=#cfae3c>"Three bedrolls. You said two."</font>\n\nSeraphina only smiles and puts another branch on the fire.' },
];

/**
 * Two more messages for the pictures of dice, with their rolls already
 * made on the made-up library's sheets (the faces are fixed, so the
 * pictures come out the same each time): the player's own roll riding on
 * a message, and a saving throw the narrator called on someone else,
 * with the reply carried on after it.
 */
function diceChat() {
    const lib = normalizeLibrary(JSON.parse(library().files['dwe-characters.json']));
    const table = { find: makeCast(lib, [lib.characters.find(c => c.id === ids.jack)]).find, attributes: lib.attributes, rules: normalizeRules({}) };
    const rolled = (kind, call, face) => writeRoll(kind, rollCall(kind, call, table, () => face - 1), { sealed: true });
    return [
        { name: 'Jack', is_user: true, mes: `I keep her eyes on mine and let my other hand find the lock of the case, under the table.\n\n${rolled(CHECK, { who: 'Jack', stat: 'Tech', skill: 'Locks', difficulty: 'hard', why: 'Sable hears the lock' }, 17)}` },
        { name: 'Narrator', is_user: false, mes: `The lock gives with a click no louder than a held breath. Sable's eyes stay on yours.\n\n${say('Sable', 'neutral', 'Tell me again who sent you.')}\n\nYou tell her. It is a good story, and most of it is even true.\n\n${rolled(SAVE, { who: 'Sable', stat: 'Cool', against: 'Jack', with: 'Cool', why: 'She believes every word' }, 9)}\n\nShe weighs it for a long moment, then nods, slowly, and slides the case an inch towards you.\n\n${say('Sable', 'neutral', 'Then we have a deal, courier.')}` },
    ];
}

/** The whole of a long screen: the app scrolls inside itself, so it is made as tall as what it holds for the picture. */
async function shoot(page, file, full, only = '') {
    if (!full && !only) { await page.screenshot({ path: file }); return; }
    const size = page.viewportSize();
    const tall = await page.evaluate(() => document.getElementById('dwe-root').scrollHeight);
    // `only`: one part of a long screen. The screen is made as tall as it is first, so the part is all there to be taken.
    await page.setViewportSize({ width: size.width, height: Math.max(size.height, Math.min(tall, only ? 9000 : 4000)) });
    if (only) await page.locator(only).first().screenshot({ path: file });
    else await page.screenshot({ path: file });
    await page.setViewportSize(size);
}

/** The stand-in page: the library goes into its files kept in memory, and its "model" is told what to answer. */
async function standIn() {
    const server = await serveStandIn(FROM);
    return {
        async open(page, phone) {
            await page.goto(server.url);
            await page.waitForSelector('#dwe-menu-open');
            if (phone) await page.evaluate(() => document.body.classList.add('phone'));
            const { files, chats, books, index } = library();
            await page.evaluate(({ files, chats, books, index, accent, des }) => {
                Object.assign(window.files, files);
                Object.assign(window.chats, chats);
                settings.doomsWorldEngine = index;
                settings[des.key] = des.settings;    // a made-up DES beside it all, for the "Copy from DES" screen: its settings, the cards its stories are on, the lorebooks it names
                for (const [avatar, card] of Object.entries(des.cards)) stctx.characters.push({ avatar, name: card.name, description: card.description });
                window.worldInfo = { ...des.books, ...books };    // SillyTavern's lorebooks: the library's own, and the ones the made-up DES names
                window.filesFromOutside = true;    // the stand-in portraits are served by servePictures, for a world's export as well as for the screens
                if (accent) document.documentElement.dataset.dweAccent = accent;    // a real start reads the saved choice; here the settings arrive after it
            }, { files, chats, books, index, accent: ACCENT, des: { key: DES_KEY, settings: desSettings(), cards: DES_CARDS, books: DES_BOOKS } });
            await page.click('#dwe-menu-open');
        },
        answerSlowly: (page, text) => page.evaluate((reply) => { replies.push(reply); pace.ms = 60; pace.chars = 3; }, text),
        answerMemory: (page, text) => page.evaluate((answer) => { answers.push(answer); }, text),
        room: (page, tokens) => page.evaluate((n) => { window.context = n; }, tokens),
        openOrdinary: (page, messages) => page.evaluate(async (messages) => {
            const name = 'Seraphina - 2026-12-12@19h04m';
            chats[name] = [{ user_name: stctx.name1, character_name: 'Seraphina', chat_metadata: {} }, ...messages.map(m => ({ is_system: false, extra: {}, ...m }))];
            stctx.characterId = '0';
            await stctx.openCharacterChat(name);
        }, messages),
        answerAside: (page, text) => page.evaluate((t) => { window.answers.push(t); }, text),    // what the model says to a question outside the chat (an intro written for you)
        /** A character of SillyTavern's with a first message and alternate greetings; answers its picture's file name. */
        cardWithIntros: (page) => page.evaluate((card) => { if (!stctx.characters.some(c => c.avatar === card.avatar)) stctx.characters.push(card); return card.avatar; }, CARD_WITH_INTROS),
        forget: (page, name) => page.evaluate((file) => { (window.forgotten ||= {})[file] = files[file]; delete files[file]; }, name),
        putBack: (page, name) => page.evaluate((file) => { if (window.forgotten?.[file] !== undefined) files[file] = window.forgotten[file]; }, name),
        close: async () => server.close(),
    };
}

/** A real SillyTavern, started for this: the library goes into its user files on disk, and the stand-in model answers. */
async function realSillyTavern() {
    const model = await makeMockModel({ delayMs: 10, chunk: 6 });
    const { files, chats, books, index } = library();
    const st = await startSillyTavern({ modelUrl: model.url, settings: (s) => { s.extension_settings = { ...s.extension_settings, doomsWorldEngine: index, [DES_KEY]: desSettings() }; } });
    const folder = path.join(st.dataRoot, 'default-user', 'user', 'files');
    await mkdir(folder, { recursive: true });
    for (const [name, text] of Object.entries(files)) await writeFile(path.join(folder, name), text);
    const worlds = path.join(st.dataRoot, 'default-user', 'worlds');    // where SillyTavern keeps its lorebooks, one file a book
    await mkdir(worlds, { recursive: true });
    for (const [name, record] of Object.entries({ ...DES_BOOKS, ...books })) await writeFile(path.join(worlds, `${name}.json`), JSON.stringify(record));
    const forgotten = new Map();
    const stage = path.join(st.dataRoot, 'default-user', 'chats', 'dooms-world-engine-stage');    // where SillyTavern keeps the stage card's chats
    await mkdir(stage, { recursive: true });
    for (const [name, lines] of Object.entries(chats)) await writeFile(path.join(stage, `${name}.jsonl`), lines.map(l => JSON.stringify(l)).join('\n'));
    return {
        async open(page) {
            await openSillyTavern(page, st.url);
            await page.evaluate(() => document.getElementById('dwe-menu-open').click());
        },
        async answerSlowly(page, text) { model.state.delayMs = 60; model.state.chunk = 3; model.state.replies.push(text); },
        async answerMemory(page, text) { model.state.memoryReplies.push(text); },
        async answerAside(page, text) { model.state.replies.push(text); },
        cardWithIntros: (page) => page.evaluate(() => (SillyTavern.getContext().characters.find(c => c.name === 'Seraphina') || {}).avatar || ''),    // SillyTavern's own Seraphina
        room: (page, tokens) => page.evaluate((n) => { const s = SillyTavern.getContext().chatCompletionSettings; s.openai_max_context = n + s.openai_max_tokens; }, tokens),
        /** SillyTavern's own Seraphina and her chat, with these messages in place of her greeting. */
        openOrdinary: (page, messages) => page.evaluate(async (messages) => {
            const c = SillyTavern.getContext();
            await c.selectCharacterById(c.characters.findIndex(x => x.name === 'Seraphina'));
            for (let i = 0; i < 100 && (!c.getCurrentChatId() || SillyTavern.getContext().chatMetadata.dwe); i++) await new Promise(r => setTimeout(r, 100));
            c.chat.length = 0;
            for (const m of messages) c.chat.push({ is_system: false, extra: {}, send_date: new Date().toISOString(), ...m });
            await c.saveChat();
            await c.reloadCurrentChat();
        }, messages),
        forget: async (page, name) => { forgotten.set(name, await readFile(path.join(folder, name))); await rm(path.join(folder, name), { force: true }); },
        putBack: async (page, name) => { if (forgotten.has(name)) await writeFile(path.join(folder, name), forgotten.get(name)); },
        close: async () => { await st.stop(); await model.close(); },
    };
}

async function run(browser, world, kind) {
    const phone = kind === 'phone';
    const context = await browser.newContext(phone
        ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
        : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await servePictures(page);
    await world.open(page, phone);
    await page.waitForSelector(item('Night City'));
    if (SET.length) await page.addStyleTag({ content: `#dwe-root, #dwe-back, #dwe-d { ${SET.map(([k, v]) => `${k}: ${v} !important;`).join(' ')} }` });
    for (const [name, reach, opt = {}] of SCREENS) {
        if (opt.phone && !phone) continue;    // a picture only a phone has
        try {
            await reach(page, world, { phone });
            await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
            await page.waitForTimeout(200);    // the screen's own short fade, and pictures arriving
            await shoot(page, path.join(OUT, `${name}-${kind}.png`), opt.full, opt.only);
        } catch (err) {
            console.error(`${kind}: ${name} could not be reached: ${String(err).split('\n')[0]}`);
        }
    }
    if (errors.length) console.error(`${kind}: the page reported errors:\n${errors.join('\n')}`);
    await context.close();
}

const chromium = findChromium();
if (!chromium) { console.error('Playwright is not installed, so no pictures can be taken.'); process.exit(1); }
if (REAL && !process.env.DWE_ST_DIR && !(process.env.DWE_ST_URL && process.env.DWE_ST_DATA)) { console.error('--st needs DWE_ST_DIR (see test/support/realSt.mjs).'); process.exit(1); }
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
try {
    for (const kind of ['desktop', 'phone']) {
        if (ONLY && ONLY !== kind) continue;
        const world = await (REAL ? realSillyTavern() : standIn());    // a fresh one each time: both sizes start from the same library
        try { await run(browser, world, kind); } finally { await world.close(); }
    }
} finally {
    await browser.close();
}
console.log(`Pictures are in ${OUT}`);
