// Portraits drawn by themselves (src/autoPortraits.js, src/autoPortraitsRun.js): who is owed one, and one round
// start to finish. Everything the run is handed is a stand-in: no model is asked and no picture is drawn.
import test from 'node:test';
import assert from 'node:assert/strict';

import { owedPortraits, wornNotes, lacksPortrait } from '../src/autoPortraits.js';
import { makeAutoPortraits, START_AFTER, MAX_FAILS, NOTE_MS } from '../src/autoPortraitsRun.js';
import { portraitBar } from '../src/autoPortraitScreens.js';
import { normalizeImagePrefs } from '../src/imageGen.js';
import { normalizeLibrary, findCharacter } from '../src/library.js';
import { libraryIn, characterIn } from '../src/versions.js';
import { makeLibraryStore, makeMemoryDisk } from '../src/store.js';

const settle = async () => { for (let k = 0; k < 40; k++) await Promise.resolve(); await new Promise(r => setImmediate(r)); for (let k = 0; k < 40; k++) await Promise.resolve(); };

const CAMPAIGN = 'c_ab12cd34ef';
const OTHER = 'c_zz99yy88xx';
const JACK = 'char_jack000001';
const MARA = 'char_mara000001';
const ODO = 'char_odoo000001';
const PIM = 'char_pimm000001';

/** Jack plays; Mara has a version for this campaign with no picture (Base has one); Odo has no picture and no Appearance; Pim has a picture. */
const LIBRARY = normalizeLibrary({
    characters: [
        { id: JACK, name: 'Jack', kind: 'player', appearance: 'a lean man in a grey coat', loras: [{ name: 'jack_face', strength: 0.8 }] },
        { id: MARA, name: 'Mara', appearance: 'a tall woman with grey hair', portrait: `dwe-portrait-${MARA}-1.png`, loras: [{ name: 'mara_face', strength: 0.7 }],
            versions: [{ campaign: CAMPAIGN, world: 'w_ab12cd34ef', portrait: '', appearance: 'a tall woman with grey hair, a scar on her chin', loras: [{ name: 'mara_face', strength: 0.7 }] }] },
        { id: ODO, name: 'Odo', pronouns: 'he/him', description: 'The miller, old and kind.' },
        { id: PIM, name: 'Pim', appearance: 'a small boy', portrait: `dwe-portrait-${PIM}-1.png` },
    ],
});

/** Cast View's list as the campaign sees the library: everyone here, with what the tracker says. */
function listOf(library, { odoLast = 5 } = {}) {
    const lib = libraryIn(library, CAMPAIGN);
    const c = (id) => findCharacter(lib, id);
    return {
        here: [
            { key: JACK, id: JACK, name: 'Jack', character: c(JACK), player: true, details: {}, lastAt: -1 },
            { key: MARA, id: MARA, name: 'Mara', character: c(MARA), player: false, details: { wearing: 'a red coat' }, lastAt: 3 },
            { key: ODO, id: ODO, name: 'Odo', character: c(ODO), player: false, details: { wearing: 'a flour-white apron' }, lastAt: odoLast },
            { key: PIM, id: PIM, name: 'Pim', character: c(PIM), player: false, details: {}, lastAt: 4 },
            { key: 'name:the guard', id: '', name: 'The guard', character: null, player: false, details: {}, lastAt: 6 },
        ],
        earlier: [], hidden: [], scene: {},
    };
}

test('who is owed a portrait: Workshop characters here with none, the cast first, never someone made up', () => {
    const list = listOf(LIBRARY);
    assert.deepEqual(owedPortraits(list).map(e => e.name), ['Odo', 'Mara', 'Jack'], 'the cast, whoever was heard of last first, then the players; Pim has one, the guard is not in the Workshop');
    assert.deepEqual(owedPortraits(list, { tried: new Set([ODO]) }).map(e => e.name), ['Mara', 'Jack'], 'not tried twice in one visit');
    assert.deepEqual(owedPortraits(null), []);
    assert.deepEqual(owedPortraits({ here: [list.here[1], list.here[1]] }).map(e => e.name), ['Mara'], 'each once');
    assert.equal(lacksPortrait(characterIn(findCharacter(LIBRARY, MARA), CAMPAIGN)), true, 'the version for this campaign has none, whatever Base has');
    assert.equal(lacksPortrait(findCharacter(LIBRARY, MARA)), false);
    assert.equal(lacksPortrait({ portrait: '  ' }), true);
    assert.equal(wornNotes(list.here[1]), 'Wearing just now: a red coat');
    assert.equal(wornNotes(list.here[0]), '');
});

/** Everything the run is handed, as stand-ins, and the handles a test pulls. */
function rig({ auto = true, library = LIBRARY, ask = true } = {}) {
    const disk = makeMemoryDisk();
    disk.files.set('dwe-characters.json', JSON.stringify(library));
    const t = {
        busy: false,
        problem: '',
        elsewhere: false,
        others: false,
        stopped: false,
        campaign: CAMPAIGN,
        asked: [],
        answer: 'an old man with a white beard, broad shoulders, a flour-white apron',
        askFails: false,
        requests: [],
        drawing: null,
        timers: [],
        clock: 1765730000000,
        landed: [],
        changes: 0,
        prefs: normalizeImagePrefs({ source: 'comfy', comfy: { workflow: 'Moss.json' }, portrait: { auto, style: 'oil portrait', loras: [{ name: 'moss_style', strength: 0.6 }] } }),
        disk,
        characters: makeLibraryStore(disk),
    };
    t.list = () => listOf(t.libraryNow || library);
    t.advance = async (ms) => {
        await settle();
        const until = t.clock + ms;
        for (;;) {
            const next = t.timers.filter(x => x.at <= until).sort((a, b) => a.at - b.at)[0];
            if (!next) break;
            t.timers.splice(t.timers.indexOf(next), 1);
            t.clock = Math.max(t.clock, next.at);
            next.fn();
            await settle();
        }
        t.clock = until;
        await settle();
    };
    t.finish = async (out = { result: { picture: { fake: 'blob' }, loras: { wanted: 2, placed: 2 } } }) => { const d = t.drawing; t.drawing = null; d.finish(out); await settle(); await t.advance(10); };
    t.portraits = makeAutoPortraits({
        prefs: () => t.prefs,
        images: {
            problem: () => t.problem,
            busy: () => t.elsewhere || !!t.drawing,
            make(kind, request) {
                if (t.elsewhere || t.drawing) return null;
                t.requests.push({ kind, request });
                let finish;
                const done = new Promise((r) => { finish = r; });
                const mine = { request, finish };
                t.drawing = mine;
                return { done, stop() { if (t.drawing === mine) t.drawing = null; finish({ error: Object.assign(new Error('Stopped'), { stopped: true, said: true }) }); } };
            },
        },
        ask: ask ? async (request) => { t.asked.push(request); if (t.askFails) throw new Error('no model'); return t.answer; } : null,
        keeper: { list: () => t.list() },
        play: { current: () => (t.campaign ? { campaign: { id: t.campaign }, library: libraryIn(t.libraryNow || library, t.campaign) } : null) },
        characters: t.characters,
        toPicture: async () => ({ type: 'image/webp', base64: 'UElD', width: 1024, height: 1024 }),
        landed: async (lib) => { t.landed.push(lib); t.libraryNow = lib; },
        chat: { busy: () => t.busy },
        others: () => t.others,
        stoppedByPlayer: () => t.stopped,
        wait: (fn, ms) => { const x = { fn, at: t.clock + ms }; t.timers.push(x); return x; },
        unwait: (x) => { const i = t.timers.indexOf(x); if (i >= 0) t.timers.splice(i, 1); },
        now: () => t.clock++,
        log: { warn() {}, error() {} },
    });
    t.portraits.onChange(() => { t.changes++; });
    t.portraits.enter({ reading: false });
    /** A reply is written and left alone. */
    t.replied = async (type = 'normal') => { t.portraits.heard('GENERATION_STARTED', type, {}, false); t.portraits.heard('GENERATION_ENDED'); await t.advance(START_AFTER); };
    t.saved = async () => findCharacter(await t.characters.load(), ODO);
    return t;
}

test('after a reply, each Workshop character here with no picture gets one, one at a time, kept on the version in play', async () => {
    const t = rig();
    await t.replied();
    // Odo first: his Appearance box is empty, so the model writes it from who he is and what he has on
    assert.equal(t.asked.length, 1);
    assert.match(t.asked[0].prompt, /The character: Odo \(he\/him\)/);
    assert.match(t.asked[0].prompt, /The miller, old and kind\./);
    assert.match(t.asked[0].prompt, /Wearing just now: a flour-white apron/);
    assert.equal(t.requests.length, 1);
    assert.deepEqual(t.requests[0], { kind: 'portrait', request: t.requests[0].request });
    assert.equal(t.requests[0].request.prompt, 'oil portrait, an old man with a white beard, broad shoulders, a flour-white apron');
    assert.deepEqual(t.requests[0].request.loras, [{ name: 'moss_style', strength: 0.6 }]);
    assert.equal(t.portraits.view().job.stage, 'drawing');
    assert.equal(t.portraits.view().job.name, 'Odo');
    assert.match(portraitBar(t.portraits.view()), /Odo has no picture yet\. Drawing one: <span data-image-clock>\d+<\/span> seconds so far\..*data-action="autoportrait-stop"/s);
    assert.equal(t.portraits.busy(), true);

    await t.finish();
    const odo = await t.saved();
    assert.match(odo.portrait, new RegExp(`^dwe-portrait-${ODO}-\\d+\\.webp$`));
    assert.ok(t.disk.files.has(odo.portrait), 'the file is kept');
    assert.equal(odo.appearance, 'an old man with a white beard, broad shoulders, a flour-white apron', 'what the model wrote fills his empty box');
    assert.equal(t.landed.length, 1, 'the library as saved is handed back');

    // Then Mara: her version for this campaign has no picture, so it goes there, and Base keeps its own
    assert.equal(t.requests.length, 2);
    assert.equal(t.requests[1].request.prompt, 'oil portrait, a tall woman with grey hair, a scar on her chin');
    assert.deepEqual(t.requests[1].request.loras, [{ name: 'mara_face', strength: 0.7 }, { name: 'moss_style', strength: 0.6 }], 'her own LoRAs first');
    assert.equal(t.asked.length, 1, 'her Appearance was there: nothing is asked of the model');
    await t.finish();
    const mara = findCharacter(await t.characters.load(), MARA);
    assert.equal(mara.portrait, `dwe-portrait-${MARA}-1.png`, 'Base is untouched');
    assert.match(mara.versions[0].portrait, new RegExp(`^dwe-portrait-${MARA}-\\d+\\.webp$`));
    assert.equal(mara.versions[0].appearance, 'a tall woman with grey hair, a scar on her chin');

    // Then Jack, the player, and nobody else: Pim has a picture and the guard is not in the Workshop
    assert.equal(t.requests.length, 3);
    assert.equal(t.requests[2].request.prompt, 'oil portrait, a lean man in a grey coat');
    await t.finish();
    assert.equal(t.requests.length, 3);
    assert.equal(t.landed.length, 3);
    assert.equal(t.portraits.view().job, null);
    assert.match(t.portraits.view().note.words, /^Jack has a picture now\. 2 LoRAs went into it\.$/);
    await t.advance(NOTE_MS);
    assert.equal(t.portraits.view().note, null, 'the line goes by itself');

    // The next reply finds nobody owed one
    await t.replied();
    assert.equal(t.requests.length, 3);
});

test('nothing is drawn while it is off, for a reply the player stopped, or in a finished chapter', async () => {
    const off = rig({ auto: false });
    await off.replied();
    assert.equal(off.requests.length + off.asked.length, 0);
    assert.equal(off.portraits.view().on, false);

    const stopped = rig();
    stopped.stopped = true;
    await stopped.replied();
    assert.equal(stopped.requests.length + stopped.asked.length, 0);

    const quiet = rig();
    quiet.portraits.heard('GENERATION_STARTED', 'quiet', {}, false);
    quiet.portraits.heard('GENERATION_ENDED');
    await quiet.advance(START_AFTER);
    assert.equal(quiet.requests.length + quiet.asked.length, 0, 'a request of another part to the model is not a reply');

    const reading = rig();
    reading.portraits.enter({ reading: true });
    await reading.replied();
    assert.equal(reading.requests.length + reading.asked.length, 0);

    const left = rig();
    left.portraits.heard('GENERATION_STARTED', 'normal', {}, false);
    left.portraits.heard('GENERATION_ENDED');
    left.portraits.leave();
    await left.advance(START_AFTER);
    assert.equal(left.requests.length + left.asked.length, 0, 'the chapter view left before it began');
});

test('it waits for another picture or a memory pass, and lets a scene picture go first', async () => {
    const t = rig();
    t.others = true;
    await t.replied();
    assert.equal(t.asked.length, 0);
    assert.equal(t.portraits.view().job, null, 'nothing is said while it only waits its turn');
    assert.equal(t.portraits.busy(), true);
    t.others = false;
    t.elsewhere = true;
    await t.advance(1400);
    assert.equal(t.asked.length, 0);
    t.elsewhere = false;
    await t.advance(700);
    assert.equal(t.asked.length, 1);
    assert.equal(t.requests.length, 1);
});

test('a picture set meanwhile wins: the new file is removed and nothing on the character changes', async () => {
    const t = rig();
    await t.replied();
    // The person picks a picture for Odo in the Workshop while his is drawn
    const lib = await t.characters.load();
    await t.characters.save({ ...lib, characters: lib.characters.map(c => (c.id === ODO ? { ...c, portrait: `dwe-portrait-${ODO}-9.png`, appearance: 'typed by hand' } : c)) });
    await t.finish();
    const odo = await t.saved();
    assert.equal(odo.portrait, `dwe-portrait-${ODO}-9.png`);
    assert.equal(odo.appearance, 'typed by hand');
    assert.deepEqual([...t.disk.files.keys()].filter(f => f.startsWith(`dwe-portrait-${ODO}`) && f.endsWith('.webp')), [], 'the file drawn for nothing is gone');
    assert.equal(t.landed.length, 0);
    assert.equal(t.requests.length, 2, 'Mara is next');
});

test('two failures in a row and none is drawn by itself until the chapter is opened again', async () => {
    const t = rig();
    await t.replied();
    await t.finish({ error: Object.assign(new Error('ComfyUI answered 500: out of memory.'), { said: true }) });
    let note = t.portraits.view().note;
    assert.equal(note.kind, 'error');
    assert.equal(note.words, 'No picture of Odo was drawn. ComfyUI answered 500: out of memory. The others are tried after the next reply.');
    assert.equal(t.requests.length, 1, 'a failure ends the round');
    assert.match(portraitBar(t.portraits.view()), /role="alert".*data-action="autoportrait-dismiss"/s);

    await t.replied();
    assert.equal(t.requests.length, 2);
    assert.equal(t.requests[1].request.prompt, 'oil portrait, a tall woman with grey hair, a scar on her chin', 'Odo is not tried again this visit');
    await t.finish({ error: new Error('socket hang up') });
    note = t.portraits.view().note;
    assert.match(note.words, /^No picture of Mara was drawn\. The picture could not be made\. Check the connection to SillyTavern\. No more are drawn by themselves until the chapter is opened again\.$/);
    await t.replied();
    assert.equal(t.requests.length, 2, `paused after ${MAX_FAILS}`);
    assert.equal(t.portraits.view().paused, true);

    t.portraits.enter({ reading: false });
    await t.replied();
    assert.equal(t.requests.length, 3, 'a new visit tries everyone afresh');
});

test('a source that is not set up says so once, with the way to the settings, and stops', async () => {
    const t = rig();
    t.problem = 'ComfyUI is chosen, but no workflow is.';
    await t.replied();
    const v = t.portraits.view();
    assert.equal(v.note.words, 'No picture of Odo was drawn. ComfyUI is chosen, but no workflow is. No more are drawn by themselves until the chapter is opened again.');
    assert.equal(v.note.setup, true);
    assert.match(portraitBar(v), /data-action="go"/);
    assert.equal(t.asked.length, 0);
    t.problem = '';
    await t.replied();
    assert.equal(t.requests.length, 0);
});

test('an empty Appearance the model can\'t write is a failure, and Stop ends the round for now', async () => {
    const t = rig();
    t.askFails = true;
    await t.replied();
    assert.match(t.portraits.view().note.words, /^No picture of Odo was drawn\. Their Appearance box is empty, and the model could not be asked to write it\./);
    assert.equal(t.requests.length, 0);

    const s = rig();
    await s.replied();
    assert.equal(s.portraits.stop(), true);
    await settle();
    await s.advance(10);
    assert.equal(s.portraits.view().job, null);
    assert.equal(s.requests.length, 1, 'nobody else is started after Stop');
    assert.equal((await s.saved()).portrait, '');
    await s.replied();
    assert.equal(s.requests.length, 2);
    assert.equal(s.requests[1].request.prompt, 'oil portrait, a tall woman with grey hair, a scar on her chin', 'the one stopped is not drawn again this visit');

    const none = rig({ ask: false });
    await none.replied();
    assert.match(none.portraits.view().note.words, /Their Appearance box is empty, and writing it needs SillyTavern connected to a model\./);
});

test('the library is handed back only once no reply is being written', async () => {
    const t = rig();
    await t.replied();
    t.busy = true;
    await t.finish();
    assert.equal(t.landed.length, 0);
    assert.ok((await t.saved()).portrait, 'it is saved at once');
    t.busy = false;
    await t.advance(700);
    assert.equal(t.landed.length, 1);
});
