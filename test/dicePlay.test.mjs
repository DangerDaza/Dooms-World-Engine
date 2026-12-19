import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDicePlay, MOST_IN_A_ROW } from '../src/dicePlay.js';
import { readRolls, readRoll, verdictText, rulesText } from '../src/dice.js';
import { buildPrompts } from '../src/prompts.js';
import { normalizeLibrary } from '../src/library.js';

const library = normalizeLibrary({
    attributes: [
        { id: 'attr_str00001', name: 'Strength', abbr: 'STR', skills: [{ id: 'sk_athletic1', name: 'Athletics' }] },
        { id: 'attr_dex00001', name: 'Dexterity', abbr: 'DEX', skills: [{ id: 'sk_stealth01', name: 'Stealth' }] },
    ],
    characters: [
        { id: 'char_jack0001', name: 'Jack', kind: 'player', stats: { scores: { attr_dex00001: 16 }, skills: ['sk_stealth01'], saves: [] } },
        { id: 'char_mara0001', name: 'Mara Voss', stats: { scores: { attr_dex00001: 14 }, skills: [], saves: [] } },
    ],
});
const [jack] = library.characters;

/** A stand-in for SillyTavern's chat and the chapter in play, with the dice wired to them. */
function setUp({ rules = {}, faces = [10], inPlay = true, tools = null } = {}) {
    const chat = [];
    // `verdict` is what src/play.js would write if it wrote the prompts this moment: the dice never write one themselves.
    const calls = { stop: 0, carriedOn: 0, told: 0, rewrites: [], get verdict() { const p = play.current(); return p ? buildPrompts({ world: {}, campaign: {}, story: {}, chapter: {}, ...p }).find(e => e.key === 'dwe-dice-verdict').text : ''; } };
    let busy = false;
    let hook = null;
    let parts = [];
    let saved = rules;
    let face = 0;
    const current = inPlay ? { world: {}, campaign: {}, story: {}, chapter: { id: 'ch_one000001' }, players: [jack], library, marking: 'names', present: [] } : null;
    const st = {
        chat: {
            messages: () => chat,
            busy: () => busy,
            watch(fn) { hook = fn; return () => { hook = null; }; },
            stop() { calls.stop += 1; },
            continueReply() { calls.carriedOn += 1; return Promise.resolve(); },
            rewrite(i, text, opt) { chat[i].mes = text; calls.rewrites.push({ i, opt }); return Promise.resolve(true); },
        },
        ...(tools ? { tools } : {}),
    };
    const play = {
        current: () => (current ? { ...current, ...Object.assign({}, ...parts.map(fn => fn(current))) } : null),
        addPart(fn) { parts.push(fn); },
        refresh() { calls.told += 1; return Promise.resolve(play.current()); },    // reads the chapter again and writes the prompts
    };
    const dice = makeDicePlay({
        st, play,
        prefs: { get: () => saved, set: (v) => { saved = v; } },
        int: () => faces[face++ % faces.length] - 1,
        later: (fn) => setTimeout(fn, 1),
        log: { warn() {}, error() {} },
    });
    dice.start();
    const settled = () => new Promise(resolve => setTimeout(resolve, 25));
    return { chat, calls, dice, play, fire: (...a) => hook(...a), setBusy: (v) => { busy = v; }, settled, saved: () => saved };
}

const says = (mes) => ({ is_user: false, mes });
const sends = (mes) => ({ is_user: true, mes });

test('a reply that makes a call is stopped as soon as it writes past it', () => {
    const t = setUp();
    t.fire('GENERATION_STARTED', 'normal', {}, false);
    t.chat.push(says('Jack edges forward. <check who="Jack" stat="Dex'));
    t.fire('STREAM_TOKEN_RECEIVED');
    assert.equal(t.calls.stop, 0, 'a half-written call is not one yet');
    t.chat[0].mes = 'Jack edges forward. <check who="Jack" stat="Dexterity"/>\n';
    t.fire('STREAM_TOKEN_RECEIVED');
    assert.equal(t.calls.stop, 0, 'a reply that ends on its call is left to end by itself');
    t.chat[0].mes += '\nHe makes';
    t.fire('STREAM_TOKEN_RECEIVED');
    t.chat[0].mes += ' it';
    t.fire('STREAM_TOKEN_RECEIVED');
    assert.equal(t.calls.stop, 1, 'stopped once, at the first word after the call');
});

test('a reply written a few letters at a time is stopped at its call, however long it is and whatever rolls it began with', async () => {
    // A reply that is carried on already holds a roll; that one is done with, and the call written after it is the one that ends the reply.
    const t = setUp({ faces: [12] });
    t.chat.push(says('One. <check who="Jack" stat="Dexterity"/>'));
    t.fire('GENERATION_STARTED', 'normal', {}, false);
    t.fire('MESSAGE_RECEIVED', 0, 'normal');
    await t.settled();
    t.fire('GENERATION_STARTED', 'continue', {}, false);
    const more = ` ${'He waits by the gate, counting the guards. '.repeat(40)}Then he moves. <save who="Jack" stat="Dexterity" against="15"/> The`;
    const stoppedAt = [];
    for (let n = 0; n < more.length; n += 3) {
        t.chat[0].mes += more.slice(n, n + 3);
        t.fire('STREAM_TOKEN_RECEIVED');
        if (t.calls.stop && !stoppedAt.length) stoppedAt.push(t.chat[0].mes);
    }
    assert.equal(t.calls.stop, 1, 'stopped once');
    assert.match(stoppedAt[0], /against="15"\/> T?h?e?$/, 'at the first letters after the call, not before and not later');

    // The same when the text it is given is not the text it looked through (SillyTavern may hand a reply over rewritten).
    const u = setUp();
    u.fire('GENERATION_STARTED', 'normal', {}, false);
    u.chat.push(says('A long way round, past the pumps and the old sign.'));
    u.fire('STREAM_TOKEN_RECEIVED');
    u.chat[0].mes = 'Short. <check who="Jack" stat="Dexterity"/> And';
    u.fire('STREAM_TOKEN_RECEIVED');
    assert.equal(u.calls.stop, 1);
});

test('a reply that ends on its call and an items note is left to end, keeps the note in front of the call, and is carried on', async () => {
    const t = setUp({ faces: [16] });
    t.fire('GENERATION_STARTED', 'normal', {}, false);
    const whole = 'Jack pockets the key and goes for the gate. <check who="Jack" stat="Dexterity"/>\n<items>Jack +1 iron key (opens the cellar)</items>';
    t.chat.push(says(''));
    for (let n = 0; n < whole.length; n += 4) {
        t.chat[0].mes = whole.slice(0, n + 4);
        t.fire('STREAM_TOKEN_RECEIVED');
    }
    assert.equal(t.calls.stop, 0, 'an items note after the call is not the story going on');
    t.fire('MESSAGE_RECEIVED', 0, 'normal');
    assert.match(t.chat[0].mes, /gate\.\n<items>Jack \+1 iron key \(opens the cellar\)<\/items> <check [^>]*seal="[^"]+"\/>$/, 'rolled, the note still there for the items to read, and the reply ending on the roll');
    await t.settled();
    assert.equal(t.calls.carriedOn, 1);
    t.fire('GENERATION_STARTED', 'continue', {}, false);
    assert.match(t.calls.verdict, /Jack, Dexterity check/, 'the roll is still to be played out, note or no note');
});

test('the call is rolled when the reply is handed over, what ran past it is dropped, and the reply is carried on', async () => {
    const t = setUp({ faces: [4] });
    t.fire('GENERATION_STARTED', 'normal', {}, false);
    t.chat.push(sends('I sneak past.'), says('Jack edges forward.\n\n<check who="Jack" stat="Dexterity" skill="Stealth" difficulty="hard" why="the lamps are lit"/>\n\nHe makes it.'));
    t.setBusy(true);
    t.fire('MESSAGE_RECEIVED', 1, 'normal');
    const rolls = readRolls(t.chat[1].mes);
    assert.deepEqual([rolls.length, rolls[0].rolled, rolls[0].fields.d20, rolls[0].fields.total, rolls[0].fields.result], [1, true, '4', '9', 'failure'], 'rolled before SillyTavern saves or shows the reply');
    assert.ok(t.chat[1].mes.endsWith('/>') && !t.chat[1].mes.includes('He makes it'));
    assert.deepEqual(t.calls.rewrites, [{ i: 1, opt: { save: false } }], 'SillyTavern saves the reply itself, right after');
    await t.settled();
    assert.equal(t.calls.carriedOn, 0, 'not while SillyTavern is still at the reply');
    t.setBusy(false);
    t.fire('GENERATION_ENDED');
    await t.settled();
    assert.equal(t.calls.carriedOn, 1);

    // The reply carried on is told the roll it stopped on, and to go on from there.
    t.fire('GENERATION_STARTED', 'continue', {}, false);
    const due = t.play.current().dice;
    assert.deepEqual([due.continuing, due.due.length, due.due[0].fields.who], [true, 1, 'Jack']);
    assert.match(verdictText(due.due, { continuing: due.continuing }), /Jack, Dexterity \(Stealth\) check against DC 20 \(Hard\): d20 4, \+5, total 9\. FAILURE by 11, by a wide margin\.[\s\S]*Carry on your reply/);
});

test('carrying on keeps the roll already made, and stops asking after a few in a row', async () => {
    const t = setUp({ faces: [15] });
    t.chat.push(says('One. <check who="Jack" stat="Dexterity"/>'));
    t.fire('GENERATION_STARTED', 'normal', {}, false);
    t.fire('MESSAGE_RECEIVED', 0, 'normal');
    const first = t.chat[0].mes;
    await t.settled();
    for (let n = 1; n <= MOST_IN_A_ROW; n++) {
        assert.equal(t.calls.carriedOn, n);
        t.fire('GENERATION_STARTED', 'continue', {}, false);
        t.chat[0].mes += ` More. <check who="Jack" stat="Strength" why="round ${n}"/>`;
        t.fire('MESSAGE_RECEIVED', 0, 'continue');
        await t.settled();
    }
    assert.equal(t.calls.carriedOn, MOST_IN_A_ROW, 'after that many it waits for the player');
    assert.ok(t.chat[0].mes.startsWith(first), 'the first roll stands as it was rolled');
    assert.equal(readRolls(t.chat[0].mes).filter(r => r.rolled).length, MOST_IN_A_ROW + 1);
    // A reply the player asks for starts the count again.
    t.chat.push(sends('And then?'), says('Two. <check who="Jack" stat="Dexterity"/>'));
    t.fire('GENERATION_STARTED', 'normal', {}, false);
    t.fire('MESSAGE_RECEIVED', 2, 'normal');
    await t.settled();
    assert.equal(t.calls.carriedOn, MOST_IN_A_ROW + 1);
});

test('a reply carried on after its roll that comes back without a word is asked once more, and only once', async () => {
    const t = setUp({ faces: [15] });
    t.chat.push(says('Jack goes for the gate. <check who="Jack" stat="Dexterity"/>\n<scene>\nTime: night\n</scene>'));
    t.fire('GENERATION_STARTED', 'normal', {}, false);
    t.fire('MESSAGE_RECEIVED', 0, 'normal');
    await t.settled();
    assert.equal(t.calls.carriedOn, 1);
    assert.ok(t.chat[0].mes.endsWith('/>'), 'the reply ends on the roll, its scene block in front of it');

    // The model writes nothing, or only a closing note: asked once more.
    t.fire('GENERATION_STARTED', 'continue', {}, false);
    t.chat[0].mes += '\n<scene>\nTime: night\n</scene>';
    t.fire('MESSAGE_RECEIVED', 0, 'continue');
    t.fire('GENERATION_ENDED');
    await t.settled();
    assert.equal(t.calls.carriedOn, 2);
    // … and nothing again: left for the player.
    t.fire('GENERATION_STARTED', 'continue', {}, false);
    t.fire('MESSAGE_RECEIVED', 0, 'continue');
    t.fire('GENERATION_ENDED');
    await t.settled();
    assert.equal(t.calls.carriedOn, 2, 'never asked a third time for an empty answer');

    // One that tells the story is not asked again.
    const told = setUp({ faces: [15] });
    told.chat.push(says('Go. <check who="Jack" stat="Dexterity"/>'));
    told.fire('GENERATION_STARTED', 'normal', {}, false);
    told.fire('MESSAGE_RECEIVED', 0, 'normal');
    await told.settled();
    told.fire('GENERATION_STARTED', 'continue', {}, false);
    told.chat[0].mes += ' He slips through the gate.';
    told.fire('MESSAGE_RECEIVED', 0, 'continue');
    await told.settled();
    assert.equal(told.calls.carriedOn, 1);

    // Nor one the player stopped, nor a Continue the player asked for.
    const halted = setUp({ faces: [15] });
    halted.chat.push(says('Go. <check who="Jack" stat="Dexterity"/>'));
    halted.fire('GENERATION_STARTED', 'normal', {}, false);
    halted.fire('MESSAGE_RECEIVED', 0, 'normal');
    await halted.settled();
    halted.fire('GENERATION_STARTED', 'continue', {}, false);
    halted.fire('GENERATION_STOPPED');
    halted.fire('MESSAGE_RECEIVED', 0, 'continue');
    await halted.settled();
    halted.fire('GENERATION_STARTED', 'continue', {}, false);    // the player's own Continue
    halted.fire('MESSAGE_RECEIVED', 0, 'continue');
    await halted.settled();
    assert.equal(halted.calls.carriedOn, 1);
});

test('when the player stops the reply, or the rules say wait, the roll is made but nothing is carried on', async () => {
    const stoppedByPlayer = setUp();
    stoppedByPlayer.fire('GENERATION_STARTED', 'normal', {}, false);
    stoppedByPlayer.chat.push(says('Go. <check who="Jack" stat="Dexterity"/>'));
    stoppedByPlayer.fire('GENERATION_STOPPED');
    stoppedByPlayer.fire('MESSAGE_RECEIVED', 0, 'normal');
    await stoppedByPlayer.settled();
    assert.deepEqual([readRolls(stoppedByPlayer.chat[0].mes)[0].rolled, stoppedByPlayer.calls.carriedOn], [true, 0]);

    const waits = setUp({ rules: { carryOn: false } });
    waits.fire('GENERATION_STARTED', 'normal', {}, false);
    waits.chat.push(says('Go. <check who="Jack" stat="Dexterity"/>'));
    waits.fire('MESSAGE_RECEIVED', 0, 'normal');
    await waits.settled();
    assert.deepEqual([readRolls(waits.chat[0].mes)[0].rolled, waits.calls.carriedOn], [true, 0]);

    // Stopped here, at the reply's own call, is not the player stopping it.
    const cut = setUp();
    cut.fire('GENERATION_STARTED', 'normal', {}, false);
    cut.chat.push(says('Go. <check who="Jack" stat="Dexterity"/> And then'));
    cut.fire('STREAM_TOKEN_RECEIVED');
    cut.fire('GENERATION_STOPPED');
    cut.fire('MESSAGE_RECEIVED', 0, 'normal');
    await cut.settled();
    assert.deepEqual([cut.calls.stop, cut.calls.carriedOn], [1, 1]);
});

test('nothing is rolled with dice off, with the narrator\'s calls off, outside a chapter, or in what the player wrote', async () => {
    for (const opt of [{ rules: { on: false } }, { rules: { narrator: false } }, { inPlay: false }]) {
        const t = setUp(opt);
        t.fire('GENERATION_STARTED', 'normal', {}, false);
        t.chat.push(says('Go. <check who="Jack" stat="Dexterity"/> And then'));
        t.fire('STREAM_TOKEN_RECEIVED');
        t.fire('MESSAGE_RECEIVED', 0, 'normal');
        await t.settled();
        assert.deepEqual([t.calls.stop, t.calls.carriedOn, readRolls(t.chat[0].mes)[0].rolled], [0, 0, false], JSON.stringify(opt));
    }
    const own = setUp();
    own.chat.push(sends('I type <check who="Jack" stat="Dexterity"/> myself'));
    own.fire('MESSAGE_RECEIVED', 0, 'normal');
    assert.equal(readRolls(own.chat[0].mes)[0].rolled, false);
});

test('a result the model writes itself in a new reply is never taken on trust', () => {
    const t = setUp({ faces: [2, 17] });
    const old = t.dice.rollOwn({ who: jack.id, attributeId: 'attr_dex00001', how: '', difficulty: 'easy' });
    assert.equal(readRoll(old).fields.d20, '2');
    t.fire('GENERATION_STARTED', 'normal', {}, false);
    t.chat.push(says(`He tries again. ${old}`));    // a sealed tag from earlier in the chat, copied word for word into a new reply
    t.fire('MESSAGE_RECEIVED', 0, 'normal');
    const now = readRolls(t.chat[0].mes);
    assert.deepEqual([now.length, now[0].rolled, now[0].fields.d20], [1, true, '17'], 'the copied tag was rolled for real');
});

test('which rolls a reply must play out follows what SillyTavern is about to do', () => {
    const t = setUp({ faces: [18] });
    const tag = t.dice.rollOwn({ who: jack.id, attributeId: 'attr_dex00001', how: 'sk_stealth01', difficulty: 'hard', why: 'past the guards' });
    const mine = readRoll(tag);
    assert.deepEqual([mine.rolled, mine.fields.who, mine.fields.skill, mine.fields.total, mine.fields.result], [true, 'Jack', 'Stealth', '23', 'success']);
    t.chat.push(says('The gate is watched.'));
    t.fire('GENERATION_STARTED', 'normal', {}, false);
    assert.deepEqual(t.play.current().dice.due, [], 'the message with the roll is not in the chat yet');
    assert.equal(t.calls.verdict, '');
    t.chat.push(sends(`I slip through.\n\n${tag}`));    // play writes the prompts again once the message is in the chat, and reads the dice then
    assert.match(t.calls.verdict, /Jack, Dexterity \(Stealth\) check against DC 20 \(Hard\): d20 18, \+5, total 23\. SUCCESS/);
    assert.equal(t.play.current().dice.due.length, 1);
    t.chat.push(says('You are through.'));
    t.fire('GENERATION_ENDED');
    assert.deepEqual(t.play.current().dice.due, [], 'answered');
    t.fire('GENERATION_STARTED', 'regenerate', {}, false);
    assert.equal(t.play.current().dice.due.length, 1, 'asked for again: the reply being replaced is left out, and the roll is due once more');
    assert.match(t.calls.verdict, /total 23\. SUCCESS/);
    const replacedReply = t.chat.pop();    // SillyTavern takes the old reply out before it builds its prompt
    assert.equal(t.play.current().dice.due.length, 1, 'and it is still due once the old reply is gone');
    t.chat.push(replacedReply);
    t.fire('GENERATION_ENDED');
    t.fire('GENERATION_STARTED', 'swipe', {}, false);
    assert.equal(t.play.current().dice.due.length, 1);
    t.fire('GENERATION_ENDED');
    t.fire('GENERATION_STARTED', 'normal', {}, true);
    assert.deepEqual(t.play.current().dice.due, [], 'SillyTavern only counting a prompt changes nothing');
    const off = setUp({ rules: { on: false } });
    off.chat.push(sends(`I slip through.\n\n${tag}`));
    assert.deepEqual(off.play.current().dice.due, [], 'with dice off the narrator is told nothing');
});

test('a chapter read a moment ago still writes the rolls as they stand now', () => {
    const t = setUp({ faces: [18] });
    const tag = t.dice.rollOwn({ who: jack.id, attributeId: 'attr_dex00001', how: '', difficulty: 'medium' });
    t.chat.push(says('The gate is watched.'));
    t.fire('GENERATION_STARTED', 'normal', {}, false);
    const readEarlier = t.play.current();    // read before the message was sent, as another part's refresh may have
    assert.deepEqual(readEarlier.dice.due, []);
    t.chat.push(sends(`I slip through.\n\n${tag}`));
    assert.equal(readEarlier.dice.due.length, 1, 'what is due is read when it is asked for');
    assert.match(buildPrompts({ ...readEarlier, world: {}, campaign: {}, story: {}, chapter: {} }).find(e => e.key === 'dwe-dice-verdict').text, /Jack, Dexterity check/);

    // Two replies in a row, and the second is asked for again: the first one's roll is due, before and after the second is taken out.
    const two = setUp({ faces: [9] });
    two.chat.push(says('One. <check who="Jack" stat="Dexterity"/>'));
    two.fire('GENERATION_STARTED', 'normal', {}, false);
    two.fire('MESSAGE_RECEIVED', 0, 'normal');
    two.fire('GENERATION_ENDED');
    two.chat.push(says('Two, by a stopped reply.'));
    two.fire('GENERATION_STARTED', 'regenerate', {}, false);
    assert.equal(two.play.current().dice.due.length, 1);
    two.chat.pop();
    assert.equal(two.play.current().dice.due.length, 1);
});

test('the prompt registry carries the dice: how to call for a roll, and the rolls to play out', () => {
    const t = setUp({ faces: [18] });
    const tag = t.dice.rollOwn({ who: jack.id, attributeId: 'attr_dex00001', how: '', difficulty: 'medium' });
    t.chat.push(sends(`I jump.\n\n${tag}`));
    const current = t.play.current();
    const built = buildPrompts({ ...current, world: { name: 'W', about: '' }, campaign: { name: 'C', about: '' }, story: { name: 'S', about: '' }, chapter: { title: 'One' } });
    const rules = built.find(p => p.key === 'dwe-dice-rules');
    const verdict = built.find(p => p.key === 'dwe-dice-verdict');
    assert.deepEqual([rules.where, verdict.where, verdict.depth], ['prompt', 'chat', 0]);
    assert.equal(rules.text, rulesText({ rules: current.dice.rules, attributes: library.attributes, players: [jack] }));
    assert.match(rules.text, /<check who="Mara" stat="Strength" skill="Athletics"/);
    assert.match(verdict.text, /^\[Dice\. This roll was made by the game's own dice and is final:\n- Jack, Dexterity check against DC 15 \(Medium\): d20 18, \+3, total 21\. SUCCESS by 6, clearly\./);
    for (const p of buildPrompts(null)) assert.equal(p.text, '', `${p.key} is cleared when no chapter is in play`);
    const bare = buildPrompts({ world: {}, campaign: {}, story: {}, chapter: {}, players: [], marking: 'names', present: [] });
    assert.deepEqual(bare.filter(p => p.key.startsWith('dwe-dice')).map(p => p.text), ['', ''], 'a chapter in play the dice were never added to');
});

test('the Settings buttons change the rules, and only theirs', () => {
    const t = setUp();
    assert.equal(t.dice.act('dice-open'), false, 'the picker\'s button is not a setting');
    assert.equal(t.dice.act('keep-toggle'), false);
    assert.equal(t.dice.act('dice-more-very-hard'), true);
    assert.equal(t.dice.act('dice-less-easy'), true);
    assert.equal(t.dice.act('dice-more-proficiency'), true);
    assert.equal(t.dice.act('dice-usual-hard'), true);
    assert.equal(t.dice.act('dice-often-freely'), true);
    assert.equal(t.dice.act('dice-carry-wait'), true);
    assert.equal(t.dice.act('dice-crits'), true);
    assert.equal(t.dice.act('dice-others'), true);
    const r = t.dice.rules();
    assert.deepEqual([r.dc['very-hard'], r.dc.easy, r.proficiency, r.usual, r.often, r.carryOn, r.crits, r.others, r.on, r.narrator], [26, 9, 3, 'hard', 'freely', false, false, false, true, true]);
    assert.equal(t.dice.act('dice-on'), true);
    assert.equal(t.dice.rules().on, false);
    assert.equal(t.dice.act('dice-usual-trivial'), false);
    assert.equal(t.dice.act('dice-more-luck'), false);
    assert.deepEqual(t.dice.view().stats, 2);
    assert.equal(t.calls.told, 9, 'the chapter is read again and the prompts written after each change, and not for a button that is not the dice\'s');
    assert.equal(setUp({ inPlay: false }).dice.view().stats, null);
    assert.equal(setUp({ inPlay: false }).dice.table(), null);
    assert.equal(setUp({ inPlay: false }).dice.rollOwn({}), null);
});

// ─── The dice tool (the way DES asks for a roll) ───────────────────────────

/** SillyTavern's tool calling as far as the dice use it: whether it is live, and the tool handed to it. */
const toolCalling = (live = true) => {
    const t = { live: () => live, given: null, register(def) { t.given = def; return true; } };
    return t;
};
/** What SillyTavern does with a tool call: asks the tool, then pushes the message that keeps the call and says so before showing it. */
async function callTool(t, tools, args) {
    const parameters = JSON.stringify(args);
    const result = await tools.given.action(JSON.parse(parameters));
    const invocations = [{ id: 'call_1', displayName: 'Dice roll', name: 'dwe_roll', parameters, result }];
    t.chat.push({ is_user: false, is_system: true, mes: 'Tool calls: Dice roll', extra: { isSmallSys: true, tool_invocations: invocations } });
    t.fire('TOOL_CALLS_PERFORMED', invocations);
    return result;
}

test('the dice tool is handed to SillyTavern once, and is sent only while a chapter is in play and the connection can call tools', () => {
    const tools = toolCalling(true);
    const t = setUp({ tools });
    assert.equal(tools.given.name, 'dwe_roll');
    assert.deepEqual(tools.given.parameters.required, ['who', 'stat', 'why']);
    assert.equal(tools.given.formatMessage(), '', 'SillyTavern\'s own words for the call are not shown');
    assert.equal(tools.given.shouldRegister(), true);
    assert.equal(t.play.current().dice.tool, true);
    tools.live = () => false;
    assert.equal(tools.given.shouldRegister(), false, 'no tool for a connection that cannot call one');
    assert.equal(t.play.current().dice.tool, false);

    const off = toolCalling(true);
    setUp({ tools: off, rules: { on: false } });
    assert.equal(off.given.shouldRegister(), false, 'dice off, no tool');
    const notInPlay = toolCalling(true);
    setUp({ tools: notInPlay, inPlay: false });
    assert.equal(notInPlay.given.shouldRegister(), false, 'an ordinary chat gets no tool');
    assert.doesNotThrow(() => setUp(), 'a SillyTavern with no tool calling still has its dice');
});

test('a tool call rolls on the sheet, answers the result to the model, and keeps the roll in the message that holds the call', async () => {
    const tools = toolCalling(true);
    const t = setUp({ tools, faces: [14] });
    t.chat.push(sends('I slip past the guard.'));
    t.chat.push(says('Jack keeps to the shadows by the wall.'));
    const answer = await callTool(t, tools, { kind: 'check', who: 'Jack', stat: 'dexterity', skill: 'Stealth', difficulty: 'Medium', edge: 'none', why: 'the guard could turn' });
    assert.match(answer, /final/);
    assert.match(answer, /Jack, Dexterity \(Stealth\) check against DC 15/, 'the sheet\'s own names');
    assert.match(answer, /carry the story on/);
    const roll = readRoll(t.chat[2].mes);
    assert.ok(roll && roll.rolled, 'the tool message holds a sealed roll');
    assert.equal(roll.fields.d20, '14');
    assert.equal(roll.fields.total, String(14 + 3 + 2), 'd20 + Dexterity 16 (+3) + practised in Stealth (+2)');
    assert.equal(t.chat[1].mes, 'Jack keeps to the shadows by the wall.', 'the story\'s words are left alone');
    assert.equal(t.calls.carriedOn, 0, 'SillyTavern asks for the rest of the story itself: the dice carry nothing on');
    assert.equal(t.calls.verdict, '', 'the result went back as the tool\'s answer, so no verdict is written as well');
});

test('the same call twice before the player writes again gets the roll already made, never a second throw', async () => {
    const tools = toolCalling(true);
    const t = setUp({ tools, faces: [3, 19] });
    t.chat.push(sends('I climb.'));
    const args = { kind: 'check', who: 'Jack', stat: 'Dexterity', difficulty: 'Hard', why: 'wet stone' };
    await callTool(t, tools, args);
    const again = await callTool(t, tools, { ...args, stat: 'DEX', why: 'still wet' });
    assert.match(again, /already made/);
    assert.equal(readRoll(t.chat[1].mes).fields.d20, '3', 'the 3 stands');
    assert.equal(readRoll(t.chat[2].mes).fields.d20, '3', 'and is written again for the second call');
    t.chat.push(sends('I try once more.'));
    await callTool(t, tools, args);
    assert.equal(readRoll(t.chat[4].mes).fields.d20, '19', 'after the player writes, a new attempt is a new roll');
});

test('a stat not on the sheet is answered in words and nothing is rolled', async () => {
    const tools = toolCalling(true);
    const t = setUp({ tools });
    const answer = await tools.given.action({ who: 'Jack', stat: 'Charisma', why: 'a lie' });
    assert.match(answer, /Nothing was rolled/);
    assert.match(answer, /Strength, Dexterity/);
});

test('the narrator is told to call the tool while it can, and to write the tag when it cannot', () => {
    const tools = toolCalling(true);
    const t = setUp({ tools });
    const rulesNow = () => buildPrompts({ world: {}, campaign: {}, story: {}, chapter: {}, ...t.play.current() }).find(e => e.key === 'dwe-dice-rules').text;
    assert.match(rulesNow(), /call the dwe_roll tool/);
    assert.doesNotMatch(rulesNow(), /<check/);
    tools.live = () => false;
    assert.match(rulesNow(), /<check/);
    assert.doesNotMatch(rulesNow(), /dwe_roll/);
});
