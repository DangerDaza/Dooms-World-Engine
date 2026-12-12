/**
 * The pipeline every prompt goes through (src/promptPipe.js), the record
 * it keeps for the prompt viewer (src/promptRecord.js), and lorebook
 * entries kept to their share inside SillyTavern's scan (src/loreSpace.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePromptPipe, makeCounter } from '../src/promptPipe.js';
import { buildRecord, normalizeRecord, promptTextOf, tally, RECORD_VERSION } from '../src/promptRecord.js';
import { makeLoreSpace } from '../src/loreSpace.js';
import { makePlan, gather } from '../src/promptPlan.js';
import { makeSillyTavern } from '../src/sillytavern.js';
import { makePlay } from '../src/play.js';
import { sillyTavernBookLabel } from '../src/lorebookSillyTavern.js';

const quiet = { error() {}, warn() {}, log() {} };
const tick = () => new Promise(r => setTimeout(r, 0));

const PLAY = {
    world: { id: 'w_test000001', name: 'Night City', about: 'Rain, neon and debt.' },
    campaign: { id: 'c_test000001', name: 'Escrow', about: '' },
    story: { id: 's_test000001', name: 'Jack', about: '', chapters: [{ id: 'ch_test00001' }] },
    chapter: { id: 'ch_test00001', title: 'The deal' },
    players: [{ id: 'char_jack0001', name: 'Jack', description: 'A courier who owes everyone.' }],
    marking: 'names', present: [],
};

/** A SillyTavern that remembers what it was given, and counts a token a character once asked. */
function fakeSt({ room = 0, slow = false } = {}) {
    const st = {
        written: [],
        asked: [],
        waiting: [],
        setPrompts(list) { st.written.push(list.map(p => ({ key: p.key, text: p.text }))); },
        countTokens(text) {
            st.asked.push(text);
            if (!slow) return Promise.resolve(text.length);
            return new Promise(resolve => st.waiting.push(() => resolve(text.length)));
        },
        promptRoom: () => room,
        latest: (key) => st.written[st.written.length - 1].find(p => p.key === key).text,
    };
    return st;
}

const entry = (key, build, more = {}) => ({ key, label: key, where: 'prompt', depth: 0, build, ...more });

test('counter: asks once for a text, remembers the answer, and falls back to a rough size when the counter fails', async () => {
    const asked = [];
    const counter = makeCounter(async (t) => { asked.push(t); return t.length; }, quiet);
    assert.equal(counter.known('abc'), false);
    assert.equal(counter.sizeOf('x'.repeat(335)), 100, 'not counted yet: about three and a third characters to a token');
    assert.equal(await counter.count('abc'), 3);
    assert.equal(await counter.count('abc'), 3);
    assert.deepEqual(asked, ['abc', 'a'], 'the text once, and one letter once to learn what the counter adds to every text');
    assert.equal(counter.sizeOf('abc'), 3);

    // a chat model's counter wraps every text it is given in a message of its own: those tokens are not the text's
    const wrapped = makeCounter(async (t) => t.length + 7, quiet);
    assert.equal(await wrapped.count('abcdefghij'), 10, 'seven tokens of wrapping, measured once and taken off');
    assert.equal(await wrapped.count('ab'), 2);
    assert.equal(await wrapped.count('a'), 1);
    const sum = (await Promise.all(['one', 'two', 'three'].map(t => wrapped.count(t)))).reduce((a, b) => a + b, 0);
    assert.equal(sum, 11, 'so many small pieces add up to their text, not to their text and a wrapping each');

    const broken = makeCounter(async () => { throw new Error('offline'); }, quiet);
    assert.equal(await broken.count('x'.repeat(335)), 100);
    assert.equal(broken.known('x'.repeat(335)), false, 'a guess is not remembered as a count');
    const odd = makeCounter(async () => 'many', quiet);
    assert.equal(await odd.count('x'.repeat(67)), 20);
});

test('pipe: writes at once from rough sizes, then again from SillyTavern\'s own counts when they change what fits', async () => {
    const st = fakeSt({ room: 1000, slow: true });
    const text = 'Seven words fit in this little sentence. '.repeat(8).trim();    // 327 characters: about 98 tokens by the rough size, 327 by the count
    const pipe = makePromptPipe({ st, limits: { get: () => ({ shares: { canon: 20 } }) }, registry: [entry('a', () => text, { section: 'canon' })], log: quiet });
    const done = pipe.apply(PLAY);
    assert.equal(st.written.length, 1, 'written before anything was waited for');
    assert.equal(st.latest('a'), text, 'by the rough size it fits its 200');
    st.waiting.forEach(answer => answer());
    await done;
    assert.equal(st.written.length, 2);
    assert.ok(st.latest('a').length <= 200 && st.latest('a').endsWith('sentence.'), 'by the real count it had to be cut');

    await pipe.apply(PLAY);
    assert.deepEqual(st.asked, [text, 'a'], 'a text is only ever counted once (the one letter is asked once, to learn what the counter adds)');
    assert.equal(st.written.length, 3, 'and with every size known it is written once');
});

test('pipe: an older apply that finishes late does not overwrite a newer one, and no chapter clears every entry', async () => {
    const st = fakeSt({ slow: true });
    const pipe = makePromptPipe({ st, limits: { get: () => null }, registry: [entry('a', (play) => play.chapter.title)], log: quiet });
    const first = pipe.apply({ ...PLAY, chapter: { id: 'ch_1', title: 'First' } });
    const second = pipe.apply({ ...PLAY, chapter: { id: 'ch_2', title: 'Second' } });
    assert.equal(st.latest('a'), 'Second');
    st.waiting.forEach(answer => answer());
    await Promise.all([first, second]);
    assert.equal(st.latest('a'), 'Second');
    assert.equal(st.written.filter(w => w[0].text === 'First').length, 1, 'the older one wrote once, at the start, and not again');

    await pipe.apply(null);
    assert.equal(st.latest('a'), '');
    assert.equal(pipe.sent({ prompt: 'x' }, false), null, 'nothing to record when no chapter is in play');
});

test('pipe: the limits are read afresh each time, and switched off they cut nothing', async () => {
    const st = fakeSt({ room: 1000 });
    let limits = { shares: { canon: 5 } };
    const long = 'A fact about the vault. '.repeat(20).trim();
    const pipe = makePromptPipe({ st, limits: { get: () => limits }, registry: [entry('a', () => long, { section: 'canon' })], log: quiet });
    await pipe.apply(PLAY);
    assert.equal(st.latest('a'), '', 'a share of 50 tokens is too little to cut anything worth sending out of it');
    limits = { shares: { canon: 20 } };
    await pipe.again();
    assert.ok(st.latest('a').length > 100 && st.latest('a').length <= 200);
    limits = { on: false };
    await pipe.again();
    assert.equal(st.latest('a'), long);
    assert.deepEqual(pipe.space().context, 1000);
});

test('pipe: a real reply is recorded when its request is built; a dry run and a quiet request are not', async () => {
    const st = fakeSt({ room: 2000 });
    const kept = [];
    const heard = [];
    const pipe = makePromptPipe({ st, limits: { get: () => null }, keep: { get: () => null, set: (r) => kept.push(r) }, now: () => 5000, log: quiet });
    pipe.onRecord(r => heard.push(r.type));
    await pipe.apply(PLAY);
    const narrator = st.latest('dwe-narrator');
    const request = { prompt: [{ role: 'system', content: narrator }, { role: 'system', content: st.latest('dwe-speech') }, { role: 'user', content: 'I shake the rain off.' }] };

    assert.equal(pipe.last(), null);
    pipe.started('normal', true);
    pipe.sent(request, true);
    assert.equal(pipe.last(), null, 'a dry run only measures');
    pipe.started('quiet', false);
    pipe.sent(request, false);
    assert.equal(pipe.last(), null, 'a quiet request is not a reply');
    pipe.sent(request, false);
    assert.equal(pipe.last(), null, 'nor is a request nobody was seen to ask for');

    pipe.started('regenerate', false);
    pipe.lore({ sent: [{ section: 'lorebooks', book: 'Night City', title: 'The Glen', text: 'The Glen floods.', size: 6 }], out: [{ section: 'canon', book: 'Canon: Jack', title: 'Day one', text: 'Jack took the job.', size: 7 }], budgetHit: true });
    const record = pipe.sent({ prompt: [...request.prompt, { role: 'system', content: 'The Glen floods.' }] }, false);
    assert.equal(pipe.last(), record);
    assert.deepEqual([record.v, record.at, record.type, record.room, record.limited, record.loreBudgetHit], [RECORD_VERSION, 5000, 'regenerate', 2000, true, true]);
    assert.deepEqual(record.ref, { worldId: 'w_test000001', campaignId: 'c_test000001', storyId: 's_test000001', chapterId: 'ch_test00001' });
    assert.deepEqual(record.names, { world: 'Night City', campaign: 'Escrow', story: 'Jack', chapter: 'The deal' });
    const by = Object.fromEntries(record.sections.map(s => [s.id, s]));
    assert.deepEqual(by.rules.pieces.map(p => p.title), ['The narrator\'s task', 'Who is speaking']);
    assert.ok(by.setting.pieces.every(p => p.state === 'sent' && p.found === true));
    assert.deepEqual(by.setting.pieces.map(p => p.title), ['World', 'World: description', 'Campaign', 'Story', 'Chapter', 'Player characters, played by the user:', 'Jack'], 'a heading that was sent is listed too, so the rows add up to the section');
    assert.equal(by.setting.room, 200);
    assert.deepEqual(by.lorebooks.pieces, [{ title: 'The Glen', from: 'Night City', text: 'The Glen floods.', full: '', size: 6, state: 'sent', found: true }]);
    assert.equal(by.lorebooks.used, 6);
    assert.deepEqual(by.canon.pieces.map(p => [p.title, p.from, p.state, p.found]), [['Day one', 'Canon: Jack', 'out', null]]);
    assert.equal(by.canon.used, 0);
    assert.deepEqual(record.entries.map(e => [e.key, e.where, e.found]), [['dwe-narrator', 'prompt', true], ['dwe-speech', 'prompt', true]]);
    assert.ok(record.total > tally(record).added, 'the whole prompt is our text and the chat');
    assert.deepEqual(heard, ['regenerate']);
    assert.equal(kept.length, 1, 'kept for after a reload');

    // the lorebook report belongs to the reply it was made for
    pipe.started('normal', false);
    const next = pipe.sent(request, false);
    assert.equal(next.sections.find(s => s.id === 'lorebooks').pieces.length, 0);
});

test('pipe: the record kept before a reload is read back, and a spoiled one is not', () => {
    const st = fakeSt();
    const good = normalizeRecord(buildRecord({ at: 1, type: 'normal', play: PLAY, plan: makePlan(gather(PLAY, [entry('a', () => 'Text.')], quiet), { sizeOf: t => t.length }), promptText: 'Text.' }));
    assert.equal(makePromptPipe({ st, limits: { get: () => null }, keep: { get: () => good, set() {} }, log: quiet }).last().names.chapter, 'The deal');
    assert.equal(makePromptPipe({ st, limits: { get: () => null }, keep: { get: () => ({ v: 99 }), set() {} }, log: quiet }).last(), null);
    assert.equal(makePromptPipe({ st, limits: { get: () => null }, keep: { get() { throw new Error('blocked'); }, set() {} }, log: quiet }).last(), null);
    assert.equal(makePromptPipe({ st, limits: { get: () => null }, log: quiet }).last(), null);
});

test('record: the finished prompt is read whether it is chat messages or one text, and each piece is looked for in it', () => {
    assert.equal(promptTextOf({ prompt: 'One text.' }), 'One text.');
    assert.equal(promptTextOf({ prompt: [{ role: 'system', content: 'A' }, { role: 'user', content: [{ type: 'text', text: 'B' }, { type: 'image_url' }] }, null] }), 'A\nB\n\n');
    assert.equal(promptTextOf({ messages: [{ content: 'M' }] }), 'M');
    assert.equal(promptTextOf({ input: 'Novel' }), 'Novel');
    assert.equal(promptTextOf({}), null);
    assert.equal(promptTextOf(null), null);

    const registry = [entry('a', () => [{ text: 'Kept as written.', label: 'kept' }, { text: 'Lost on the way.', label: 'lost' }, { text: 'Hello {{user}}.', label: 'macro' }, { text: 'Spread\nover   lines.', label: 'spaced' }])];
    const plan = makePlan(gather(PLAY, registry, quiet), { sizeOf: t => t.length });
    const seen = buildRecord({ at: 1, type: 'normal', play: PLAY, plan, promptText: 'Intro. Kept as written. Hello Jack. Spread over lines.' });
    const found = Object.fromEntries(seen.sections.find(s => s.id === 'other').pieces.map(p => [p.title, p.found]));
    assert.deepEqual(found, { kept: true, lost: false, macro: null, spaced: true }, 'a {{macro}} SillyTavern fills in can\'t be told either way');
    assert.equal(tally(seen).missing, 1);
    const unseen = buildRecord({ at: 1, type: 'normal', play: PLAY, plan, promptText: null });
    assert.ok(unseen.sections.find(s => s.id === 'other').pieces.every(p => p.found === null));
    assert.equal(unseen.total, 0);
});

test('record: read back from storage, anything malformed is dropped and it still draws', () => {
    assert.equal(normalizeRecord(null), null);
    assert.equal(normalizeRecord({ v: RECORD_VERSION }), null);
    const r = normalizeRecord({ v: RECORD_VERSION, at: 'soon', type: 5, ref: { worldId: 'w' }, names: 'x', room: -3, total: '9', sections: [null, { id: 'canon', room: 'big', used: 12.4, pieces: [{ title: 'T', text: 'x', size: 3, state: 'odd', found: 'yes' }, 'junk'] }, { id: 'made-up', pieces: [{}] }], entries: [{ key: 'a', where: 'elsewhere', depth: -2, text: 'x' }, 7] });
    assert.deepEqual([r.at, r.type, r.ref, r.room, r.total], [0, 'normal', null, 0, 0]);
    assert.deepEqual(r.names, { world: '', campaign: '', story: '', chapter: '' });
    assert.deepEqual(r.sections.map(s => s.id), ['rules', 'setting', 'personality', 'relationships', 'canon', 'lorebooks', 'trackers', 'other']);
    assert.deepEqual(r.sections.find(s => s.id === 'canon'), { id: 'canon', name: 'Canon', room: null, used: 12, pieces: [{ title: 'T', from: '', text: 'x', full: '', size: 3, state: 'sent', found: null }] });
    assert.deepEqual(r.entries, [{ key: 'a', label: '', where: 'prompt', depth: 0, text: 'x', found: null }]);
});

// ─── Lorebook entries within their share ─────────────────────────────────

const BOOKS = {
    lb_city000001: { id: 'lb_city000001', name: 'Night City', canonOf: '' },
    lb_canon00001: { id: 'lb_canon00001', name: 'Canon: Jack', canonOf: 's_test000001' },
};
const stEntry = (book, uid, content, more = {}) => ({ world: sillyTavernBookLabel(book), uid, content, comment: `Entry ${uid}`, ...more });

function loreSetup({ room = 1000, limits = null, used = Object.keys(BOOKS) } = {}) {
    const reports = [];
    const handed = [
        stEntry(BOOKS.lb_city000001, 1, 'c'.repeat(60)),
        stEntry(BOOKS.lb_city000001, 2, 'c'.repeat(60)),
        stEntry(BOOKS.lb_city000001, 3, 'c'.repeat(30)),
        stEntry(BOOKS.lb_canon00001, 4, 'h'.repeat(80)),
        stEntry(BOOKS.lb_canon00001, 5, 'h'.repeat(80)),
    ];
    const space = makeLoreSpace({
        feed: { async fill(lists) { lists.chatLore.push(...handed); return { added: handed.length, used, skipped: [] }; } },
        lorebooks: { load: async (id) => BOOKS[id] || null },
        limits: { get: () => limits },
        context: () => room,
        count: async (text) => text.length,
        report: (r) => reports.push(r),
        log: quiet,
    });
    const theirs = { world: 'Their own book', uid: 1, content: 'x'.repeat(500), comment: 'From SillyTavern itself' };
    return { space, reports, handed, theirs };
}
const picked = (entries) => new Map(entries.map(e => [`${e.world}.${e.uid}`, e]));

test('lorebooks: entries over the share are taken back out of what SillyTavern picked, lowest in its order first, each section by itself', async () => {
    const { space, reports, handed, theirs } = loreSetup({ room: 1000, limits: { shares: { lorebooks: 10, canon: 10 } } });    // 100 tokens each
    const lists = { chatLore: [theirs], globalLore: [] };
    const result = await space.fill(lists);
    assert.equal(result.added, 5, 'the feed\'s own answer is passed on');
    assert.equal(lists.chatLore.length, 6);

    // SillyTavern's order: entry 3 first, then 1, then 2; the history entry 5 before 4
    const sortedEntries = [handed[2], theirs, handed[0], handed[4], handed[1], handed[3]];
    const map = picked([theirs, ...handed]);
    await space.scanDone({ activated: { entries: map, text: '' }, sortedEntries, budget: { current: 5000, overflowed: false }, state: { next: 0 } });
    assert.deepEqual([...map.values()].map(e => e.comment), ['From SillyTavern itself', 'Entry 1', 'Entry 3', 'Entry 5'], 'SillyTavern\'s own entry is never touched, however big');
    const last = reports[reports.length - 1];
    assert.deepEqual(last.sent.map(e => [e.section, e.book, e.title, e.size]), [['lorebooks', 'Night City', 'Entry 3', 30], ['lorebooks', 'Night City', 'Entry 1', 60], ['canon', 'Canon: Jack', 'Entry 5', 80]]);
    assert.deepEqual(last.out.map(e => [e.section, e.title]), [['lorebooks', 'Entry 2'], ['canon', 'Entry 4']]);
    assert.equal(last.budgetHit, false);
});

test('lorebooks: once one entry does not fit, nothing lower in the order is let in ahead of it', async () => {
    const { space, reports, handed } = loreSetup({ room: 1000, limits: { shares: { lorebooks: 10, canon: 50 } } });
    await space.fill({ chatLore: [] });
    const map = picked(handed);
    await space.scanDone({ activated: { entries: map }, sortedEntries: [handed[0], handed[1], handed[2], handed[3], handed[4]], budget: { overflowed: true } });
    assert.deepEqual([...map.values()].map(e => e.comment), ['Entry 1', 'Entry 4', 'Entry 5'], 'entry 3 would have fitted, but entry 2 comes before it');
    assert.equal(reports[reports.length - 1].budgetHit, true, 'SillyTavern\'s own budget running out is passed on');
});

test('lorebooks: a later pass of the same scan is held to the same share, and a new scan starts clean', async () => {
    const { space, reports, handed } = loreSetup({ room: 1000, limits: { shares: { lorebooks: 10, canon: 10 } } });
    await space.fill({ chatLore: [] });
    const order = [handed[0], handed[1], handed[2], handed[3], handed[4]];
    const first = picked([handed[1], handed[2]]);
    await space.scanDone({ activated: { entries: first }, sortedEntries: order });
    assert.equal(first.size, 2, 'the first pass fits');
    const second = picked([handed[0], handed[1], handed[2]]);    // a recursion pass brought in entry 1, which is higher in the order
    await space.scanDone({ activated: { entries: second }, sortedEntries: order });
    assert.deepEqual([...second.values()].map(e => e.comment), ['Entry 1']);
    assert.deepEqual(reports[reports.length - 1].out.map(e => e.title), ['Entry 2', 'Entry 3']);

    await space.fill({ chatLore: [] });
    const fresh = picked([handed[2]]);
    await space.scanDone({ activated: { entries: fresh }, sortedEntries: order });
    assert.deepEqual(reports[reports.length - 1], { sent: [{ section: 'lorebooks', book: 'Night City', title: 'Entry 3', text: 'c'.repeat(30), size: 30 }], out: [], budgetHit: false });
});

test('lorebooks: with the limits off, or the context not known, nothing is taken out and what was sent is still reported', async () => {
    for (const setup of [{ limits: { on: false } }, { room: 0 }]) {
        const { space, reports, handed } = loreSetup(setup);
        await space.fill({ chatLore: [] });
        const map = picked(handed);
        await space.scanDone({ activated: { entries: map }, sortedEntries: handed });
        assert.equal(map.size, 5);
        assert.equal(reports[reports.length - 1].sent.length, 5);
    }
});

test('lorebooks: nothing here can make a reply fail', async () => {
    const reports = [];
    const space = makeLoreSpace({
        feed: { async fill() { return { added: 0, used: ['lb_gone000001'], skipped: [] }; } },
        lorebooks: { async load() { throw new Error('disk'); } },
        limits: { get: () => null }, context: () => 1000, count: async () => { throw new Error('counter'); }, report: (r) => reports.push(r), log: quiet,
    });
    assert.deepEqual(await space.fill(null), { added: 0, used: ['lb_gone000001'], skipped: [] });
    await space.scanDone(null);
    await space.scanDone({ activated: { entries: 'not a map' } });
    await space.scanDone({ activated: { entries: new Map() } });
    assert.deepEqual(reports, [{ sent: [], out: [], budgetHit: false }]);
});

// ─── Through the SillyTavern wrapper and play ─────────────────────────────

test('sillytavern.js: prompts go through the planner once there is one, and it can be asked for the context and a count', async () => {
    const set = [];
    const ctx = {
        setExtensionPrompt: (...a) => set.push(a),
        getTokenCountAsync: async (t) => t.length,
        mainApi: 'openai', chatCompletionSettings: { openai_max_context: 8000, openai_max_tokens: 500 }, maxContext: 4096,
        eventTypes: { WORLDINFO_SCAN_DONE: 'scan_done' }, eventSource: { on: (t, fn) => set.push(['on', t, fn]) },
    };
    let script = {};
    const st = makeSillyTavern(() => ctx, { loadScript: async () => script, log: quiet });
    await st.applyPrompts(PLAY);
    assert.deepEqual(set.map(a => a[0]), ['dwe-narrator', 'dwe-speech', 'dwe-here', 'dwe-arrivals', 'dwe-cast', 'dwe-player-past', 'dwe-item-rules', 'dwe-items', 'dwe-quest-rules', 'dwe-quests', 'dwe-quest-cut', 'dwe-dice-rules', 'dwe-dice-verdict'], 'without a planner the whole text is written, as before');
    assert.deepEqual(set[0].slice(2), [0, 0, false, 0], 'before the chat, as a system prompt, not scanned for lorebook keywords');

    const applied = [];
    const written = set.length;    // one for each entry of the registry
    st.plannedBy({ apply: async (play) => { applied.push(play); } });
    await st.applyPrompts(PLAY);
    assert.deepEqual(applied, [PLAY]);
    assert.equal(set.length, written, 'nothing more was written: the planner writes when it is ready');
    st.setPrompts([{ key: 'k', text: 't', where: 'chat', depth: 4 }]);
    assert.deepEqual(set[written], ['k', 't', 1, 4, false, 0]);

    assert.equal(await st.countTokens('four'), 4);
    assert.equal(st.promptRoom(), 7500, 'a chat completion: its context less its reply');
    ctx.mainApi = 'textgenerationwebui';
    assert.equal(st.promptRoom(), 4096);
    await tick();
    script.getMaxContextSize = () => 3000;
    assert.equal(st.promptRoom(), 3000, 'SillyTavern\'s own sum is used once its script is there');
    script.getMaxContextSize = () => { throw new Error('no'); };
    assert.equal(st.promptRoom(), 4096);
    delete ctx.maxContext;
    assert.equal(st.promptRoom(), 0, 'not known');

    assert.equal(st.onLoreScanDone(() => {}), true);
    assert.deepEqual(set[set.length - 1].slice(0, 2), ['on', 'scan_done']);
    ctx.eventTypes = {};
    assert.equal(st.onLoreScanDone(() => {}), false, 'an older SillyTavern has no such moment');
    delete ctx.getTokenCountAsync;
    await assert.rejects(st.countTokens('x'));
});

test('play: SillyTavern is made to wait until the prompts are written before it builds a reply', async () => {
    const order = [];
    let release = null;
    const world = { id: 'w_test000001', name: 'W', about: '', campaigns: [{ id: 'c_test000001', name: 'C', about: '', stories: [{ id: 's_test000001', name: 'S', about: '', chapters: [{ id: 'ch_test00001', title: 'T', status: 'open', players: [], chat: 'f', playedAt: 0 }] }] }] };
    const st = {
        currentRef: () => ({ worldId: world.id, campaignId: 'c_test000001', storyId: 's_test000001', chapterId: 'ch_test00001' }),
        applyPrompts: () => new Promise((resolve) => { order.push('asked'); release = () => { order.push('written'); resolve(); }; }),
        userName: () => 'D', async setUserName() {},
    };
    const play = makePlay({ store: { load: async () => world, update: async () => world }, characters: { load: async () => ({ characters: [] }) }, st, nameBefore: { get: () => '', set() {} }, log: quiet });
    const before = play.beforeGeneration().then(() => order.push('reply built'));
    await tick();
    await tick();
    assert.deepEqual(order, ['asked']);
    release();
    await before;
    assert.deepEqual(order, ['asked', 'written', 'reply built']);
});
