import { test } from 'node:test';
import assert from 'node:assert/strict';

import { normalizeHandoff, carriedFrom, carriedPieces, textNamed, textLines, namedText, linesText, cut, NOTE_LIMITS } from '../src/handoffNote.js';
import { readNote, noteRequest, bridgeRequest, readBridge, leftOffOf, sceneBlockOf, tailOf, plainForm, pagesOf, chapterLines } from '../src/handoff.js';
import { makeHandoff, WHY } from '../src/handoffRun.js';
import { rangeToEnd, pageRanges } from '../src/memoryPass.js';
import { chosen, PICK } from '../src/openings.js';
import { makeWorld, addCampaign, addStory, addChapter, locateChapter, normalizeWorld } from '../src/model.js';
import { normalizeLibrary, addCharacter } from '../src/library.js';
import { normalizeFields } from '../src/sceneTracker.js';
import { REGISTRY } from '../src/prompts.js';

// ─── The note ──────────────────────────────────────────────────────────────

test('handoff note: an empty note is null, and a note keeps its parts in order and within limits', () => {
    assert.equal(normalizeHandoff(null), null);
    assert.equal(normalizeHandoff({}), null);
    assert.equal(normalizeHandoff({ next: 'only a wish', scene: '<scene>\nPlace: x\n</scene>' }), null, 'a wish or a block alone carries nothing');
    const many = Array.from({ length: 20 }, (_, i) => `Plan ${i}`);
    const n = normalizeHandoff({
        plans: [...many, 'Plan 1'],
        threads: ['Who stole the key?', 'who stole the key?'],
        people: [{ name: 'Mira', id: 'char_abcd1234', now: 'At the bar,  tired' }, { name: 'mira', now: 'twice' }, { name: '', now: 'no name' }, { name: 'Jack', id: 'nope', now: 'Outside' }],
        leftOff: 'Line one\n\n  Line two  ',
        lines: [{ name: 'Mira', text: 'Not tonight.' }, { name: 'Mira', text: 'Not tonight.' }],
        scene: 'not a block',
        at: 12.4,
    });
    assert.equal(n.plans.length, NOTE_LIMITS.plans);
    assert.deepEqual(n.threads, ['Who stole the key?']);
    assert.deepEqual(n.people, [{ name: 'Mira', id: 'char_abcd1234', now: 'At the bar, tired' }, { name: 'Jack', id: '', now: 'Outside' }]);
    assert.equal(n.leftOff, 'Line one\nLine two');
    assert.equal(n.lines.length, 1);
    assert.equal(n.scene, '');
    assert.equal(n.at, 12);
    assert.ok(cut('word '.repeat(100), 30).endsWith('…'));
    assert.ok(cut('word '.repeat(100), 30).length <= 31);
});

test('handoff note: a chapter keeps its note and the one it carries through a save', () => {
    let world = makeWorld('W', 1);
    const c = addCampaign(world, 'C', 1); world = c.world;
    const s = addStory(world, c.campaign.id, 'S', 1); world = s.world;
    const ch = addChapter(world, c.campaign.id, s.story.id, { title: 'One' }, 1); world = ch.world;
    const raw = JSON.parse(JSON.stringify(world));
    raw.campaigns[0].stories[0].chapters[0].handoff = { plans: ['Go to the club'] };
    raw.campaigns[0].stories[0].chapters[0].carried = { junk: true };
    const back = normalizeWorld(raw);
    const kept = back.campaigns[0].stories[0].chapters[0];
    assert.deepEqual(kept.handoff.plans, ['Go to the club']);
    assert.equal(kept.carried, null);
});

test('handoff note: only the last finished chapter is carried on from, and only with a note', () => {
    assert.equal(carriedFrom(null), null);
    const story = { chapters: [{ id: 'a', status: 'ended', handoff: { plans: ['x'] } }, { id: 'b', status: 'ended', handoff: null }, { id: 'c', status: 'open' }] };
    assert.equal(carriedFrom(story), null, 'a note older than the last finished chapter would skip what happened since');
    story.chapters[1].handoff = { plans: ['y'] };
    assert.equal(carriedFrom(story).id, 'b');
});

test('handoff note: the sheet\'s boxes turn into lists and back', () => {
    assert.deepEqual(textLines('- one\n\n2) two\n• three'), ['one', 'two', 'three']);
    assert.equal(linesText(['a', 'b']), 'a\nb');
    const people = [{ name: 'Mira', id: 'char_abcd1234', now: 'tired' }];
    const text = namedText(people, 'now');
    assert.equal(text, 'Mira: tired');
    const find = (n) => (n.toLowerCase() === 'mira' ? { id: 'char_abcd1234' } : null);
    assert.deepEqual(textNamed(`${text}\nno colon here\n**Jack**: outside`, 'now', find), [
        { name: 'Mira', id: 'char_abcd1234', now: 'tired' },
        { name: 'Jack', id: '', now: 'outside' },
    ]);
});

test('handoff note: told to the narrator plans first, people and lines in their own sections, never the wish or the block', () => {
    assert.deepEqual(carriedPieces(null), []);
    const pieces = carriedPieces({ plans: ['Mira and Jack go to the club tonight'], threads: ['Jack owes Mira money'], people: [{ name: 'Mira', now: 'tired' }], leftOff: 'Mira\'s flat, night', lines: [{ name: 'Mira', text: '"Not tonight."' }], next: 'A fight breaks out', scene: '<scene>\nPlace: flat\n</scene>' });
    const all = pieces.map(p => p.text).join('\n');
    assert.ok(!all.includes('A fight breaks out'));
    assert.ok(!all.includes('<scene>'));
    const trackers = pieces.filter(p => p.section === 'trackers').map(p => p.label);
    assert.deepEqual(trackers, ['From the last chapter', 'Where we left off', 'Plans in motion', 'Open threads']);
    assert.ok(pieces.some(p => p.section === 'relationships' && p.text === '- Mira: tired'));
    assert.ok(pieces.some(p => p.section === 'personality' && p.text === '- Mira: "Not tonight."'), 'quotes are not doubled');
    const entry = REGISTRY.find(e => e.key === 'dwe-carried');
    assert.ok(entry, 'the registry has the entry');
    assert.equal(entry.where, 'prompt', 'it rides with the card, the same on every reply');
    assert.deepEqual(entry.build({ chapter: { carried: null } }), []);
});

// ─── Asking for the note, and reading it ───────────────────────────────────

test('handoff: the note\'s request puts plans first, names the players, and never sends {{user}}', () => {
    const r = noteRequest({ story: 'S', chapter: 'Chapter 2', players: ['Jack'], people: ['Mira'], leftOff: 'Flat', carried: { plans: ['Old plan'] }, lines: [{ name: 'Mira', text: 'Hi {{user}}' }] });
    assert.ok(r.system.indexOf('PLANS') < r.system.indexOf('THREADS'));
    assert.ok(r.prompt.includes('PLAYER CHARACTERS (played by the user): Jack'));
    assert.ok(r.prompt.includes('Old plan'));
    assert.ok(!/\{\{user\}\}|<USER>/i.test(r.system + r.prompt));
    assert.ok(r.maxTokens > 0);
});

test('handoff: the answer is read under many headings, and a line nobody said is dropped', () => {
    const source = 'Mira: "Not tonight, Jack." She sighs.\nJack: I will be there.';
    const answer = [
        '```',
        '**Summary:** Mira and Jack fall out.',
        '## Plans in motion:',
        '- Mira and Jack are getting ready to go to the club tonight',
        '1. Jack will pay back the money',
        'Open threads:',
        'None',
        'NOW:',
        '- Mira: at her flat, angry with Jack',
        '- Jack: outside',
        'Where we left off: Mira\'s flat, late night.',
        'LINES:',
        '- Mira: "Not tonight, Jack."',
        '- Mira: "I never said this."',
        '- Jack: "I will be there."',
        '```',
    ].join('\n');
    const find = (n) => (n === 'Mira' ? { id: 'char_mira0001', name: 'Mira' } : null);
    const { note, summary } = readNote(answer, { source, find, players: ['Jack'] });
    assert.equal(summary, 'Mira and Jack fall out.');
    assert.deepEqual(note.plans, ['Mira and Jack are getting ready to go to the club tonight', 'Jack will pay back the money']);
    assert.deepEqual(note.threads, []);
    assert.deepEqual(note.people.map(p => [p.name, p.id]), [['Mira', 'char_mira0001'], ['Jack', '']]);
    assert.equal(note.leftOff, 'Mira\'s flat, late night.');
    assert.deepEqual(note.lines.map(l => l.text), ['Not tonight, Jack.'], 'made-up lines and the player\'s lines are left out');
    assert.equal(readNote('nothing labelled here').note, null);
    assert.equal(plainForm('“Hi”  <b>there</b>…'), '"hi" there ...');
});

test('handoff: where it stopped and the scene block come from Cast View\'s list, with no line for a player', () => {
    const fields = normalizeFields({ scene: ['time', 'place'], person: ['mood'] });
    const list = {
        scene: { time: 'Night', place: 'Mira\'s flat' },
        here: [{ name: 'Mira', details: { mood: 'Angry' } }, { name: 'Jack', player: true, details: { mood: 'Calm' } }],
    };
    const left = leftOffOf(list, fields);
    assert.match(left, /Night/);
    assert.match(left, /Present: Mira \(mood Angry\), Jack \(player/);
    const block = sceneBlockOf(list, fields);
    assert.match(block, /^<scene>\n[\s\S]*\n<\/scene>$/);
    assert.match(block, /- Mira \| Mood: Angry/);
    assert.ok(!block.includes('Jack'));
    assert.equal(leftOffOf(null, fields), '');
    assert.equal(sceneBlockOf({ scene: {}, here: [] }, fields), '');
});

test('handoff: the next opening is written from the last messages, with the player as {user}', () => {
    const messages = Array.from({ length: 30 }, (_, i) => ({ name: i % 2 ? 'Mira' : 'Jack', is_user: !(i % 2), mes: `Message ${i}` }));
    const tail = tailOf(messages, 10);
    assert.equal(tail.length, 10);
    assert.equal(tail[9].text, 'Message 29');
    assert.equal(tailOf(messages, 10, 20).length < 10, true, 'the oldest go first past the size');
    const r = bridgeRequest({ world: { name: 'W' }, campaign: { name: 'C' }, story: { name: 'S' }, players: [{ name: 'Jack' }], people: [{ name: 'Mira' }], note: { plans: ['Jack meets Mira at the club'] }, tail, next: '', title: 'Two' });
    assert.ok(!/\bJack\b/.test(r.prompt), 'the player\'s name never reaches the model');
    assert.ok(r.prompt.includes('{user} meets Mira'));
    assert.ok(r.prompt.includes('Message 29'));
    assert.ok(!r.prompt.includes('{{user}}'));
    assert.equal(readBridge('{user} walks in.', [{ name: 'Jack' }]), '{{user}} walks in.');
});

// ─── The last memory pass, and the chapter form ────────────────────────────

test('memory: the last pass reads to the end, from where the passes stopped', () => {
    const msgs = new Array(50).fill({});
    assert.deepEqual(rangeToEnd({ upTo: 40 }, msgs, { read: 20 }), { from: 30, to: 50 });
    assert.deepEqual(rangeToEnd({ upTo: 5 }, msgs, { read: 20 }), { from: 5, to: 50 });
    assert.equal(rangeToEnd({ upTo: 50 }, msgs, { read: 20 }), null);
    assert.equal(rangeToEnd({ upTo: 0 }, [], { read: 20 }), null);
});

test('openings: carrying on needs a first message, written or typed', () => {
    const campaign = { openings: [] };
    assert.ok(chosen(campaign, null, { openingId: PICK.carry, opening: '' }).error);
    const ok = chosen(campaign, null, { openingId: PICK.carry, opening: 'They meet at the club.' });
    assert.equal(ok.carry, true);
    assert.equal(ok.opening.text, 'They meet at the club.');
});

// ─── Ending and starting, with stand-ins ───────────────────────────────────

function home({ answer = 'PLANS:\n- Mira and Jack go to the club\nLINES:\n- Mira: "Not tonight."', busy = false } = {}) {
    let lib = normalizeLibrary({ characters: [] });
    const mira = addCharacter(lib, { name: 'Mira' }, 1); lib = mira.library;
    const jack = addCharacter(lib, { name: 'Jack', kind: 'player' }, 1); lib = jack.library;
    let world = makeWorld('W', 1);
    const c = addCampaign(world, 'C', 1); world = c.world;
    const s = addStory(world, c.campaign.id, 'S', 1); world = s.world;
    const ch = addChapter(world, c.campaign.id, s.story.id, { title: 'One', players: [jack.character.id], chat: 'one.jsonl' }, 1); world = ch.world;
    const ref = { worldId: world.id, campaignId: c.campaign.id, storyId: s.story.id, chapterId: ch.chapter.id };
    const messages = [
        { name: 'Jack', is_user: true, mes: 'Shall we go to the club tonight?' },
        { name: 'Mira', is_user: false, mes: '"Not tonight." Mira sighs. "Tomorrow, then."' },
    ];
    const asked = [];
    const started = [];
    let open = ref;
    const store = {
        world: () => world,
        async update(id, fn) { world = fn(world); return world; },
    };
    const current = () => {
        const where = locateChapter(world, open ? open.chapterId : '');
        return where ? { chapter: where.chapter, story: where.story, players: [jack.character], library: lib } : null;
    };
    const play = {
        current,
        refreshed: 0,
        async refresh() { this.refreshed++; },
        async start(w, campaignId, storyId, opts) {
            started.push(opts);
            const made = addChapter(w, campaignId, storyId, { title: opts.title, players: opts.playerIds, chat: 'two.jsonl' }, 2);
            const done = { world: { ...made.world }, chapter: made.chapter };
            world = done.world;
            return done;
        },
        async enter(w, id) { open = { ...ref, chapterId: id }; },
    };
    const st = {
        currentRef: () => open,
        chat: { messages: () => messages, busy: () => busy },
        readChat: async () => messages,
    };
    const memory = { calls: 0, async catchUp() { this.calls++; return { ran: true }; } };
    const ask = async (req) => { asked.push(req); if (answer instanceof Error) throw answer; return answer; };
    const handoff = makeHandoff({ store, characters: { load: async () => lib }, st, play, memory, ask, now: () => 99, log: { warn() {} } });
    return { handoff, ref, store, asked, started, memory, play, mira: mira.character, jack: jack.character, setOpen: (r) => { open = r; } };
}

test('handoff run: prepare runs the last memory pass, then asks for the note and keeps only real lines', async () => {
    const h = home();
    const steps = [];
    const got = await h.handoff.prepare((s) => steps.push(s));
    assert.deepEqual(steps[0], { canon: ['run'], note: ['wait'] }, 'Canon reads first');
    assert.deepEqual(steps.at(-1), { canon: [], note: ['done'] }, 'memory read nothing in pages here, so it has no bars');
    assert.equal(h.memory.calls, 1);
    assert.equal(h.asked.length, 1);
    assert.deepEqual(got.note.plans, ['Mira and Jack go to the club']);
    assert.deepEqual(got.note.lines.map(l => [l.name, l.id, l.text]), [['Mira', h.mira.id, 'Not tonight.']]);
    assert.equal(got.why, '');
});

test('handoff run: a model that fails still gives a sheet, and a busy or moved chapter is refused', async () => {
    const failed = home({ answer: new Error('no connection') });
    const got = await failed.handoff.prepare();
    assert.equal(got.why, WHY.failed);
    const silent = home({ answer: '   ' });
    assert.equal((await silent.handoff.prepare()).why, WHY.silent);
    const busy = home({ busy: true });
    await assert.rejects(busy.handoff.prepare(), (err) => err.reason === 'busy');
    const gone = home();
    gone.setOpen(null);
    await assert.rejects(gone.handoff.prepare(), (err) => err.reason === 'gone');
});

test('handoff run: end saves the note and summary and finishes the chapter in one change', async () => {
    const h = home();
    const saved = await h.handoff.end(h.ref, { note: { plans: ['Go to the club'] }, summary: '  They argue.  ' });
    const ch = locateChapter(saved, h.ref.chapterId).chapter;
    assert.equal(ch.status, 'ended');
    assert.equal(ch.summary, 'They argue.');
    assert.deepEqual(ch.handoff.plans, ['Go to the club']);
    await assert.rejects(h.handoff.end(h.ref, {}), /not finished/, 'ending a chapter twice says so');
});

test('handoff run: start next ends the chapter, carries the note without its block, and puts the block under the opening only while tracking', async () => {
    const h = home();
    const note = { plans: ['Go to the club'], scene: '<scene>\nPlace: flat\n</scene>' };
    const out = await h.handoff.startNext(h.ref, { note, summary: 'S', title: 'Two', playerIds: [h.jack.id], opening: 'They arrive.' });
    assert.equal(locateChapter(out.ended, h.ref.chapterId).chapter.status, 'ended');
    assert.equal(h.started.length, 1);
    assert.equal(h.started[0].carried.scene, '');
    assert.deepEqual(h.started[0].carried.plans, ['Go to the club']);
    assert.equal(h.started[0].opening, 'They arrive.', 'with no tracker the block is not added');
    const tracked = makeHandoff({ store: {}, characters: {}, st: {}, play: {}, ask: async () => '', keeper: { from: () => 'tracker' } });
    assert.equal(tracked.withScene('They arrive.', note), 'They arrive.\n\n<scene>\nPlace: flat\n</scene>');
});

test('handoff run: a start that fails leaves the old chapter finished with its note', async () => {
    const h = home();
    h.play.start = async () => { throw new Error('chat not written'); };
    await assert.rejects(h.handoff.startNext(h.ref, { note: { plans: ['x'] }, title: 'Two', playerIds: [] }), (err) => {
        const ch = locateChapter(err.ended, h.ref.chapterId).chapter;
        return ch.status === 'ended' && ch.handoff.plans[0] === 'x' && err.made === null;
    });
});

test('handoff run: the opening for a story is written from its last note and old chat, and the carried note can be changed', async () => {
    const h = home();
    await h.handoff.end(h.ref, { note: { plans: ['Mira and Jack go to the club'] } });
    const world = h.store.world();
    h.asked.length = 0;
    await h.handoff.bridgeFromStory({ world, campaignId: h.ref.campaignId, storyId: h.ref.storyId, playerIds: [h.jack.id], title: 'Two', notes: 'Skip to the club' });
    assert.equal(h.asked.length, 1);
    assert.ok(h.asked[0].prompt.includes('Skip to the club'));
    assert.ok(h.asked[0].prompt.includes('Tomorrow, then.'), 'the last messages go word for word');
    assert.ok(!/\bJack\b/.test(h.asked[0].prompt));

    const saved = await h.handoff.setCarried(h.ref, { plans: ['Changed'] });
    assert.deepEqual(locateChapter(saved, h.ref.chapterId).chapter.carried.plans, ['Changed']);
});

// ─── Read in pages, as DES's End scene does (Dazia, 22 Dec 2026) ────────────

test('handoff: headings written without a colon are read, so the sheet comes up filled in', () => {
    const forms = [
        '## PLANS\n- Go to the club\n## WHAT HAPPENED\n- They met\n## SUMMARY\nThey met.',
        '**Plans in motion**\n- Go to the club\n**What happened**\n- They met',
        '<think>hmm</think>\nPLANS\n- Go to the club\nHAPPENED\n- They met',
    ];
    for (const text of forms) {
        const got = readNote(text, { source: '', players: [] });
        assert.deepEqual(got.note.plans, ['Go to the club'], text);
        assert.match(got.note.happened, /They met/, text);
    }
});

test('handoff: a long chapter is cut into pages, a line never split, and each request carries the note so far', () => {
    const lines = Array.from({ length: 50 }, (_, i) => ({ name: 'M', text: `${i}`.padEnd(1000, 'x') }));
    const pages = pagesOf(lines, 24000, 20);
    assert.deepEqual(pages.map(p => p.length), [23, 23, 4]);
    assert.equal(pagesOf(lines, 24000, 2).length, 2, 'only the last pages are kept past the most');
    const soFar = normalizeHandoff({ plans: ['Go to the club'], happened: '- They met' });
    const first = noteRequest({ story: 'S', chapter: 'C', players: ['Jack'], people: [], leftOff: 'At the bar', lines: pages[0], page: 1, pages: 3 });
    const last = noteRequest({ story: 'S', chapter: 'C', players: ['Jack'], people: [], leftOff: 'At the bar', lines: pages[2], soFar, page: 3, pages: 3 });
    assert.doesNotMatch(first.prompt, /THE NOTE SO FAR/);
    assert.doesNotMatch(first.prompt, /At the bar/, 'where it stopped is only for the last page');
    assert.match(last.prompt, /THE NOTE SO FAR/);
    assert.match(last.prompt, /Go to the club/);
    assert.match(last.prompt, /page 3 of 3/);
    assert.match(last.prompt, /At the bar/);
});

test('handoff: the whole chapter is read, not only its end', () => {
    const messages = Array.from({ length: 40 }, (_, i) => ({ name: i % 2 ? 'Jack' : 'Mira', is_user: !!(i % 2), mes: `line ${i}` }));
    const text = chapterLines(messages).map(l => l.text).join('\n');
    assert.match(text, /line 0\b/);
    assert.match(text, /line 39\b/);
});

test('memory: the end of a chapter is cut into page ranges with nothing skipped', () => {
    const messages = Array.from({ length: 30 }, () => ({ mes: 'x'.repeat(1000) }));
    const r = pageRanges(messages, 2, 30, 10000, 8);
    assert.deepEqual(r, [{ from: 2, to: 12 }, { from: 12, to: 22 }, { from: 22, to: 30 }]);
    assert.deepEqual(pageRanges(messages, 0, 30, 1000, 2), [{ from: 28, to: 29 }, { from: 29, to: 30 }]);
    assert.deepEqual(pageRanges(messages, 5, 5), []);
});

test('handoff run: a long chapter is read a page at a time, and a page that fails keeps what the earlier pages gave', async () => {
    const h = home({ answer: 'PLANS:\n- Go to the club\nHAPPENED:\n- They met' });
    const long = Array.from({ length: 60 }, (_, i) => ({ name: i % 2 ? 'Jack' : 'Mira', is_user: !!(i % 2), mes: `line ${i} `.padEnd(1500, 'y') }));
    const st = { currentRef: () => h.ref, chat: { messages: () => long, busy: () => false } };
    let n = 0;
    const asked = [];
    const handoff = makeHandoff({
        store: h.store, characters: { load: async () => ({}) }, st, play: h.play, memory: null, log: { warn() {} }, now: () => 1,
        ask: async (req) => { asked.push(req); n++; if (n === 3) throw new Error('lost'); return 'PLANS:\n- Go to the club\nHAPPENED:\n- They met'; },
    });
    const steps = [];
    const got = await handoff.prepare((s) => steps.push(s));
    assert.ok(asked.length === 3 && got.pages > 3, `asked ${asked.length} of ${got.pages}`);
    assert.match(asked[1].prompt, /THE NOTE SO FAR/);
    assert.equal(got.why, WHY.failed);
    assert.equal(got.failedAt, 3);
    assert.deepEqual(got.note.plans, ['Go to the club'], 'the earlier pages are kept');
    const bars = steps.at(-1).note;
    assert.deepEqual(bars.slice(0, 4), ['done', 'done', 'failed', 'skipped']);
});
