// Scene pictures in play (src/scenePicsRun.js): one picture start to finish, when one is drawn by itself, and
// everything that can happen to the chat while a picture is on its way. Everything it is handed is a stand-in:
// no model is asked and no picture is drawn.
import test from 'node:test';
import assert from 'node:assert/strict';

import { makeScenePics, START_AFTER, MAX_FAILS, NOTE_MS } from '../src/scenePicsRun.js';
import { normalizeImagePrefs } from '../src/imageGen.js';
import { picsIn } from '../src/scenePicMarks.js';
import { makeMemoryDisk } from '../src/store.js';

const CH = 'ch_ab12cd34ef';
const reply = (mes, extra = {}) => ({ name: 'Narrator', is_user: false, mes, ...extra });
const own = (mes) => ({ name: 'Jack', is_user: true, mes });
const settle = async () => { for (let k = 0; k < 40; k++) await Promise.resolve(); await new Promise(r => setImmediate(r)); for (let k = 0; k < 40; k++) await Promise.resolve(); };

/** A chat of `n` turns: the player's message and a reply, each. */
function turns(n) {
    const out = [];
    for (let k = 0; k < n; k++) { out.push(own(`I do thing ${k}.`)); out.push(reply(`Reply ${k}.`)); }
    return out;
}

const LIST = {
    here: [
        { key: 'char_jack000001', name: 'Jack', player: true, mood: '', details: {}, character: { name: 'Jack', appearance: 'a lean man in a grey coat', loras: [{ name: 'jack_face', strength: 0.8 }] } },
        { key: 'char_mara000001', name: 'Mara', player: false, mood: 'wary', details: { wearing: 'a red coat' }, character: { name: 'Mara', appearance: 'a tall woman with grey hair', loras: [{ name: 'mara_face', strength: 0.7 }] } },
    ],
    earlier: [], hidden: [], scene: { place: 'the mill kitchen' },
};

/** Everything the run is handed, as stand-ins, and the handles a test pulls. */
function rig({ prefs = {}, messages = turns(5) } = {}) {
    const t = {
        messages,
        busy: false,
        chapter: CH,
        problem: '',
        elsewhere: false,
        memory: false,
        stopped: false,
        asked: [],
        answer: 'A tall woman in a red coat lifts the bar of a heavy door while a lean man waits in the rain.',
        askFails: false,
        hold: null,           // set to a function to keep the model's answer back until it is called
        requests: [],
        drawing: null,        // the picture being drawn: { request, finish(out), stopped }
        rewrites: [],
        listedAt: [],
        timers: [],
        clock: 1765730000000,
        changes: 0,
        prefs: normalizeImagePrefs({ source: 'comfy', comfy: { workflow: 'Moss.json' }, ...prefs, scene: { on: true, style: 'digital illustration', loras: [{ name: 'moss_style', strength: 0.6 }], ...(prefs.scene || {}) } }),
        disk: makeMemoryDisk(),
    };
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
    t.finish = async (out = { result: { picture: { fake: 'blob' }, loras: { wanted: 3, placed: 3 } } }) => { const d = t.drawing; t.drawing = null; d.finish(out); await settle(); };
    t.pics = makeScenePics({
        prefs: () => t.prefs,
        images: {
            problem: () => t.problem,
            busy: () => t.elsewhere || !!t.drawing,
            make(kind, request) {
                if (t.elsewhere || t.drawing) return null;
                t.requests.push({ kind, request });
                let finish;
                const done = new Promise((r) => { finish = r; });
                const mine = { request, finish, stopped: false };
                t.drawing = mine;
                return { done, stop() { mine.stopped = true; if (t.drawing === mine) t.drawing = null; finish({ error: Object.assign(new Error('Stopped'), { stopped: true, said: true }) }); } };
            },
        },
        ask: async (request) => {
            t.asked.push(request);
            if (t.hold) await new Promise((r) => { t.hold = r; });
            if (t.askFails) throw new Error('no model');
            return t.answer;
        },
        chat: {
            messages: () => t.messages,
            busy: () => t.busy,
            async rewrite(i, text, { save = true } = {}) { t.messages[i].mes = text; if (Array.isArray(t.messages[i].swipes)) t.messages[i].swipes[t.messages[i].swipe_id] = text; t.rewrites.push({ i, save }); return true; },
        },
        play: { current: () => (t.chapter ? { chapter: { id: t.chapter } } : null) },
        keeper: { listAt(list) { t.listedAt.push(list.length); return LIST; } },
        disk: t.disk,
        toPicture: async () => ({ type: 'image/webp', base64: 'UElD', width: 1536, height: 864 }),
        others: () => t.memory,
        stoppedByPlayer: () => t.stopped,
        wait: (fn, ms) => { const x = { fn, at: t.clock + ms }; t.timers.push(x); return x; },
        unwait: (x) => { const i = t.timers.indexOf(x); if (i >= 0) t.timers.splice(i, 1); },
        now: () => t.clock++,
        log: { warn() {}, error() {} },
    });
    t.pics.onChange(() => { t.changes++; });
    t.pics.enter({ reading: false });
    t.files = () => [...t.disk.files.keys()];
    /** A reply is written and left alone. */
    t.replied = async (type = 'normal') => { t.pics.heard('GENERATION_STARTED', type, {}, false); t.pics.heard('GENERATION_ENDED'); await t.advance(START_AFTER); };
    return t;
}

test('by hand: the model describes the moment, it is drawn, kept as a file, and its tag goes on the reply', async () => {
    const t = rig({ prefs: { scene: { on: false, read: 4, guide: 'Say what the weather is.' } } });
    assert.equal(t.pics.make(9), true);
    assert.deepEqual(t.pics.view().job && t.pics.view().job.stage, 'reading');
    await settle();

    // What the model was asked: the last four messages up to that reply, the looks, the place, the person's guidance
    assert.equal(t.asked.length, 1);
    assert.deepEqual(t.listedAt, [10], 'who is here is asked as of that reply');
    assert.match(t.asked[0].prompt, /Jack: I do thing 3\.\n\nNarrator: Reply 3\.\n\nJack: I do thing 4\.\n\nNarrator: Reply 4\.\n\nDescribe the moment/);
    assert.ok(!t.asked[0].prompt.includes('Reply 2.'));
    assert.match(t.asked[0].prompt, /- Mara: a tall woman with grey hair\n {2}Right now: mood: wary; wearing: a red coat/);
    assert.match(t.asked[0].prompt, /place: the mill kitchen/);
    assert.match(t.asked[0].prompt, /Say what the weather is\./);

    // What was drawn: the style words, the description, the characters' LoRAs and then the ones every scene picture gets
    assert.equal(t.pics.view().job.stage, 'drawing');
    assert.equal(t.requests.length, 1);
    const { kind, request } = t.requests[0];
    assert.equal(kind, 'scene');
    assert.equal(request.prompt, `digital illustration, ${t.answer}`);
    assert.deepEqual([request.width, request.height], [1536, 864]);
    assert.deepEqual(request.loras.map(l => l.name), ['jack_face', 'mara_face', 'moss_style']);

    await t.finish();
    assert.equal(t.pics.view().job, null);
    const files = t.files();
    assert.equal(files.length, 1);
    assert.match(files[0], new RegExp(`^dwe-scene-${CH}-\\d+\\.webp$`));
    assert.equal(t.messages[9].mes, `Reply 4.\n\n<pic file="${files[0]}" w="1536" h="864"/>`);
    assert.deepEqual(t.rewrites, [{ i: 9, save: true }]);
    assert.equal(t.pics.fileAt(9), files[0]);
    assert.equal(t.pics.fileAt(7), '');
    assert.deepEqual(t.pics.view().note, { kind: 'done', words: 'A picture of the scene was added. 3 LoRAs went into it.', setup: false });
    assert.ok(t.changes >= 3, 'the chapter view was told each time something changed');
    await t.advance(NOTE_MS);
    assert.equal(t.pics.view().note, null, 'the line goes by itself');
});

test('by itself: after a reply, once enough replies have been written since the last picture', async () => {
    const t = rig({ messages: turns(4) });
    await t.replied();
    assert.equal(t.asked.length, 0, 'four replies: not yet');

    t.messages.push(own('I open the door.'), reply('Reply 4.'));
    t.pics.heard('GENERATION_STARTED', 'normal', {}, false);
    t.pics.heard('GENERATION_ENDED');
    await t.advance(START_AFTER - 100);
    assert.equal(t.asked.length, 0, 'the reply is left alone for a moment first: the dice may carry it on');
    await t.advance(100);
    assert.equal(t.asked.length, 1);
    assert.equal(t.pics.view().job.mode, 'auto');
    await t.finish();
    assert.equal(picsIn(t.messages[9].mes).length, 1);

    // The count starts again from the picture
    for (let k = 5; k < 9; k++) { t.messages.push(own(`I do thing ${k}.`), reply(`Reply ${k}.`)); await t.replied(); }
    assert.equal(t.asked.length, 1, 'four replies since the picture');
    t.messages.push(own('And one more.'), reply('Reply 9.'));
    await t.replied();
    assert.equal(t.asked.length, 2);
});

test('by itself: never while off, for a reply the player stopped, a dry run, or a reply that is carried on', async () => {
    const off = rig({ prefs: { scene: { on: false } } });
    await off.replied();
    assert.equal(off.asked.length, 0, 'nothing is drawn unasked');

    const stopped = rig();
    stopped.stopped = true;
    await stopped.replied();
    assert.equal(stopped.asked.length, 0, 'stopped by hand');

    const quiet = rig();
    quiet.pics.heard('GENERATION_STARTED', 'normal', {}, true);
    quiet.pics.heard('GENERATION_ENDED');
    quiet.pics.heard('GENERATION_STARTED', 'quiet', {}, false);
    quiet.pics.heard('GENERATION_ENDED');
    await quiet.advance(START_AFTER);
    assert.equal(quiet.asked.length, 0, 'a dry run and a background request are no reply');

    const carried = rig();
    carried.pics.heard('GENERATION_STARTED', 'normal', {}, false);
    carried.pics.heard('GENERATION_ENDED');
    await carried.advance(300);
    carried.pics.heard('GENERATION_STARTED', 'continue', {}, false);    // the dice carry the reply on after a roll
    await carried.advance(START_AFTER);
    assert.equal(carried.asked.length, 0, 'not while it is being written on');
    carried.pics.heard('GENERATION_ENDED');
    await carried.advance(START_AFTER);
    assert.equal(carried.asked.length, 1, 'once, when it has ended');

    const edited = rig();
    edited.pics.heard('GENERATION_STARTED', 'normal', {}, false);
    edited.pics.heard('GENERATION_ENDED');
    edited.pics.heard('MESSAGE_DELETED');
    await edited.advance(START_AFTER);
    assert.equal(edited.asked.length, 0, 'the chat was changed by hand meanwhile: the next reply decides');

    const busy = rig();
    busy.pics.heard('GENERATION_STARTED', 'normal', {}, false);
    busy.pics.heard('GENERATION_ENDED');
    busy.busy = true;
    await busy.advance(START_AFTER);
    assert.equal(busy.asked.length, 0, 'another reply is already being written');

    const reading = rig();
    reading.pics.enter({ reading: true });
    await reading.replied();
    assert.equal(reading.pics.make(9), false, 'a finished chapter is only read');
    assert.equal(reading.asked.length, 0);

    const away = rig();
    away.pics.leave();
    await away.replied();
    assert.equal(away.asked.length, 0, 'only while the chapter is on the screen');
});

test('the reply is gone, swiped or in another chapter by the time the picture is ready: nothing is written, and the file is removed', async () => {
    const deleted = rig();
    deleted.pics.make(9);
    await settle();
    deleted.messages.splice(8, 2);
    await deleted.finish();
    assert.deepEqual(deleted.rewrites, []);
    assert.deepEqual(deleted.files(), [], 'the file is not left lying');
    assert.match(deleted.pics.view().note.words, /no longer there/);

    const swiped = rig();
    swiped.messages[9].swipes = ['Reply 4.'];
    swiped.messages[9].swipe_id = 0;
    swiped.pics.make(9);
    await settle();
    swiped.messages[9].swipes.push('Another version.');
    swiped.messages[9].swipe_id = 1;
    swiped.messages[9].mes = 'Another version.';
    await swiped.finish();
    assert.equal(swiped.messages[9].mes, 'Another version.');
    assert.deepEqual(swiped.files(), []);

    const left = rig();
    left.pics.make(9);
    await settle();
    left.chapter = 'ch_zz99zz99zz';
    await left.finish();
    assert.deepEqual(left.rewrites, []);
    assert.deepEqual(left.files(), []);

    // By itself it says nothing about it
    const quiet = rig();
    await quiet.replied();
    quiet.messages.splice(8, 2);
    await quiet.finish();
    assert.equal(quiet.pics.view().note, null);
});

test('the story goes on while a picture is drawn: it still lands under its own reply, and a reply being written on is not written to', async () => {
    // The next reply is being written when the picture is ready: the older reply takes it at once, and the chat is saved once the new one is done
    const t = rig();
    t.pics.make(9);
    await settle();
    const m = t.messages[9];
    t.messages.push(own('I go in.'), reply('The kitch'));
    t.busy = true;
    await t.finish();
    assert.equal(picsIn(m.mes).length, 1, 'under the reply it was drawn for');
    assert.deepEqual(t.rewrites, [{ i: 9, save: false }], 'not saved in the middle of a reply');
    assert.equal(picsIn(t.messages[11].mes).length, 0);
    t.busy = false;
    await t.advance(1500);
    assert.deepEqual(t.rewrites, [{ i: 9, save: false }, { i: 9, save: true }], 'saved once SillyTavern is done');

    // Its own reply is being carried on: it waits, and goes on the end of what the reply became
    const c = rig();
    c.pics.make(9);
    await settle();
    c.busy = true;
    c.messages[9].mes = 'Reply 4. And then';
    await c.finish();
    assert.deepEqual(c.rewrites, []);
    assert.equal(c.pics.view().job.stage, 'waiting');
    await c.advance(2000);
    assert.deepEqual(c.rewrites, [], 'for as long as it is written on');
    c.messages[9].mes = 'Reply 4. And then the door opened.';
    c.busy = false;
    await c.advance(1000);
    assert.match(c.messages[9].mes, /^Reply 4\. And then the door opened\.\n\n<pic file="dwe-scene-/);
    assert.deepEqual(c.rewrites, [{ i: 9, save: true }]);
    assert.equal(c.pics.view().job, null);

    // A message deleted before it: found by the message, not by its place
    const d = rig();
    d.pics.make(9);
    await settle();
    d.messages.splice(0, 2);
    await d.finish();
    assert.equal(picsIn(d.messages[7].mes).length, 1);
    assert.deepEqual(d.rewrites, [{ i: 7, save: true }]);

    // The chapter view left the screen meanwhile: the picture is still kept
    const gone = rig();
    gone.pics.make(9);
    await settle();
    gone.pics.leave();
    await gone.finish();
    assert.equal(picsIn(gone.messages[9].mes).length, 1);
});

test('a picture that fails by itself is tried again after the next reply, and after two in a row they wait to be asked for', async () => {
    const t = rig();
    await t.replied();
    await t.finish({ error: Object.assign(new Error('ComfyUI did not make the picture: no such LoRA.'), { said: true }) });
    assert.deepEqual(t.files(), []);
    assert.equal(t.pics.view().note.kind, 'error');
    assert.match(t.pics.view().note.words, /^No picture of the scene was drawn\. ComfyUI did not make the picture: no such LoRA\. Another is tried after the next reply\.$/);
    assert.equal(t.pics.view().paused, false);

    t.pics.heard('MESSAGE_SENT');
    assert.equal(t.pics.view().note, null, 'the story moved on: the line goes');
    t.messages.push(own('Again.'), reply('Reply 5.'));
    await t.replied();
    assert.equal(t.requests.length, 2, 'tried again');
    await t.finish({ error: new Error('something odd') });
    assert.equal(MAX_FAILS, 2);
    assert.equal(t.pics.view().paused, true);
    assert.match(t.pics.view().note.words, /The picture could not be made\. Check the connection to SillyTavern and try again\. Scene pictures now wait until you ask for one by hand/);

    t.messages.push(own('Again.'), reply('Reply 6.'));
    await t.replied();
    assert.equal(t.requests.length, 2, 'no more by themselves');

    // One asked for by hand that works sets them going again
    assert.equal(t.pics.make(13), true);
    await settle();
    await t.finish();
    assert.equal(t.pics.view().paused, false);
    for (let k = 7; k < 12; k++) { t.messages.push(own('On.'), reply(`Reply ${k}.`)); await t.replied(); }
    assert.equal(t.requests.length, 4);

    // Coming back to the chapter starts afresh too
    const again = rig();
    for (let k = 0; k < 2; k++) { await again.replied(); await again.finish({ error: new Error('x') }); }
    assert.equal(again.pics.view().paused, true);
    again.pics.leave();
    again.pics.enter({ reading: false });
    assert.equal(again.pics.view().paused, false);
});

test('what can go wrong before a picture is drawn, in words', async () => {
    // Image generation is not set up: the line leads to its settings
    const unset = rig();
    unset.problem = 'No ComfyUI workflow is chosen yet.';
    unset.pics.make(9);
    await settle();
    assert.deepEqual(unset.pics.view().note, { kind: 'error', words: 'No ComfyUI workflow is chosen yet.', setup: true });
    assert.equal(unset.asked.length, 0, 'the model is not asked for a description nothing can draw');

    // The model can't be asked, or says nothing
    const mute = rig();
    mute.askFails = true;
    mute.pics.make(9);
    await settle();
    assert.match(mute.pics.view().note.words, /could not be asked to describe the scene/);
    const empty = rig();
    empty.answer = '  ';
    empty.pics.make(9);
    await settle();
    assert.match(empty.pics.view().note.words, /wrote no description/);
    assert.equal(empty.requests.length, 0);

    // The file can't be kept
    const full = rig();
    full.disk.writeBase64 = async () => { throw new Error('disk full'); };
    full.pics.make(9);
    await settle();
    await full.finish();
    assert.match(full.pics.view().note.words, /could not be kept in SillyTavern's files/);
    assert.equal(picsIn(full.messages[9].mes).length, 0);

    // Not a reply, or no chapter
    const t = rig();
    assert.equal(t.pics.make(8), false, 'the player\'s own message');
    assert.equal(t.pics.make(99), false);
    t.chapter = '';
    assert.equal(t.pics.make(9), false);
});

test('one picture at a time, whoever asked, and one request of ours to the model at a time', async () => {
    const t = rig();
    t.elsewhere = true;    // the Workshop is drawing a portrait
    assert.equal(t.pics.make(9), false);
    assert.match(t.pics.view().note.words, /One at a time/);
    assert.equal(t.pics.view().elsewhere, true);
    await t.replied();
    assert.equal(t.asked.length, 0);
    assert.equal(t.pics.view().paused, false, 'by itself that is no failure: the next reply tries again');

    // The Workshop started one while the scene was being described
    const late = rig();
    late.hold = true;
    await late.replied();
    late.elsewhere = true;
    late.hold();
    await settle();
    assert.equal(late.pics.view().job, null);
    assert.equal(late.pics.view().note, null, 'said nothing, counted nothing');

    // A second scene picture while one is on its way
    const two = rig();
    two.pics.make(9);
    await settle();
    assert.equal(two.pics.make(7), false);
    assert.equal(two.asked.length, 1);
    await two.finish();

    // A memory pass is asking the model: the description waits for it
    const m = rig();
    m.memory = true;
    m.pics.make(9);
    await m.advance(3000);
    assert.equal(m.asked.length, 0);
    m.memory = false;
    await m.advance(1000);
    assert.equal(m.asked.length, 1);
});

test('Stop: while the scene is described, and while it is drawn', async () => {
    const t = rig();
    t.hold = true;
    t.pics.make(9);
    await settle();
    assert.equal(t.pics.stop(), true);
    assert.equal(t.pics.view().job, null);
    t.hold();
    await settle();
    assert.equal(t.requests.length, 0, 'the description, when it came, was dropped');
    assert.equal(t.pics.view().note, null);

    const d = rig();
    d.pics.make(9);
    await settle();
    const drawing = d.drawing;
    assert.equal(d.pics.stop(), true);
    await settle();
    assert.equal(drawing.stopped, true);
    assert.equal(d.pics.view().job, null);
    assert.equal(d.pics.view().note, null, 'stopping is not something that went wrong');
    assert.deepEqual(d.files(), []);
    assert.equal(d.pics.stop(), false);

    // Stopped by itself does not count as a failure either
    const a = rig();
    for (let k = 0; k < 3; k++) { await a.replied(); a.pics.stop(); await settle(); }
    assert.equal(a.pics.view().paused, false);
});

test('Draw again swaps the picture where it stands; Remove asks first, and only removes a file drawn in this chapter', async () => {
    const t = rig();
    t.pics.make(9);
    await settle();
    await t.finish();
    const first = t.pics.fileAt(9);
    t.messages[9].mes += '\n\nWritten after the picture.';

    // Again: a new file in the same place, and the old one removed
    t.pics.make(9);
    await settle();
    await t.finish();
    const second = t.pics.fileAt(9);
    assert.notEqual(second, first);
    assert.equal(t.messages[9].mes, `Reply 4.\n\n<pic file="${second}" w="1536" h="864"/>\n\nWritten after the picture.`);
    assert.deepEqual(t.files(), [second]);

    // Remove asks first
    assert.equal(t.pics.askRemove(7), false, 'that reply has none');
    assert.equal(t.pics.askRemove(9), true);
    assert.equal(t.pics.view().asking, true);
    assert.equal(t.pics.keep(), true);
    assert.equal(t.pics.view().asking, false);
    assert.equal(t.pics.fileAt(9), second, 'kept');
    assert.equal(await t.pics.remove(), false, 'nothing was asked');

    t.pics.askRemove(9);
    t.busy = true;
    assert.equal(await t.pics.remove(), false);
    assert.match(t.pics.view().note.words, /Wait for the reply to finish/);
    t.busy = false;
    t.pics.askRemove(9);
    assert.equal(await t.pics.remove(), true);
    await settle();
    assert.equal(t.messages[9].mes, 'Reply 4.\n\nWritten after the picture.');
    assert.deepEqual(t.files(), []);

    // A picture that came with a copied chat: its tag leaves, the file is another chapter's and stays
    const other = 'dwe-scene-ch_zz99zz99zz-1765730000000.webp';
    await t.disk.writeBase64(other, 'UElD');
    t.messages[7].mes = `Reply 3.\n\n<pic file="${other}"/>`;
    t.pics.askRemove(7);
    assert.equal(await t.pics.remove(), true);
    await settle();
    assert.equal(t.messages[7].mes, 'Reply 3.');
    assert.deepEqual(t.files(), [other]);

    // The reply went while the question stood
    t.messages[5].mes = `Reply 2.\n\n<pic file="${other}"/>`;
    t.pics.askRemove(5);
    t.messages.splice(5, 1);
    t.pics.heard('MESSAGE_DELETED');
    assert.equal(t.pics.view().asking, false);
});
