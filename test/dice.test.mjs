import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../src/dice.js';
import { normalizeLibrary } from '../src/library.js';
import { makeCast } from '../src/cast.js';
import { makeNoteReader } from '../src/noteTags.js';

const library = normalizeLibrary({
    attributes: [
        { id: 'attr_str00001', name: 'Strength', abbr: 'STR', skills: [{ id: 'sk_athletic1', name: 'Athletics' }] },
        { id: 'attr_dex00001', name: 'Dexterity', abbr: 'DEX', skills: [{ id: 'sk_stealth01', name: 'Stealth' }, { id: 'sk_sleight01', name: 'Sleight of hand' }] },
        { id: 'attr_wis00001', name: 'Wisdom', abbr: 'WIS', skills: [{ id: 'sk_insight01', name: 'Insight' }] },
        { id: 'attr_cha00001', name: 'Charisma', abbr: 'CHA', skills: [{ id: 'sk_persuade1', name: 'Persuasion' }] },
    ],
    characters: [
        { id: 'char_jack0001', name: 'Jack', kind: 'player', stats: { scores: { attr_dex00001: 16, attr_str00001: 8 }, skills: ['sk_stealth01'], saves: ['attr_dex00001'] } },
        { id: 'char_mara0001', name: 'Mara Voss', aliases: ['The Fixer'], stats: { scores: { attr_dex00001: 14 }, skills: [], saves: [] } },
        { id: 'char_muzen001', name: 'Muzen', stats: { scores: { attr_cha00001: 30 }, skills: [], saves: [] } },
        { id: 'char_ines0001', name: 'Ines Arden', stats: { scores: {}, skills: [], saves: ['attr_wis00001'] } },
    ],
});
const [jack] = library.characters;
const rules = D.normalizeRules({});
const cast = makeCast(library, [jack]);
const table = { find: cast.find, attributes: library.attributes, rules };

/** A source of chance that gives these d20 faces in turn. */
const faces = (...list) => { let i = 0; return (max) => { assert.equal(max, 20); return list[i++ % list.length] - 1; }; };

test('the rules fill in what is missing and refuse what makes no sense', () => {
    const r = D.normalizeRules({ often: 'always', proficiency: 99, dc: { easy: 0, hard: '18', medium: 'x' }, usual: 'trivial', carryOn: false });
    assert.deepEqual([r.on, r.narrator, r.others, r.often, r.carryOn, r.crits, r.proficiency, r.usual], [true, true, true, 'sparingly', false, true, 10, 'medium']);
    assert.deepEqual(r.dc, { easy: 1, medium: 15, hard: 18, 'very-hard': 25, 'nearly-impossible': 30 });
    assert.deepEqual(D.normalizeRules(null).dc, { easy: 10, medium: 15, hard: 20, 'very-hard': 25, 'nearly-impossible': 30 });
});

test('a difficulty is read as a word, however it is spaced, or as a number', () => {
    assert.equal(D.difficultyOf(rules, 'Hard').dc, 20);
    assert.equal(D.difficultyOf(rules, 'very hard').id, 'very-hard');
    assert.equal(D.difficultyOf(rules, 'NEARLY_IMPOSSIBLE').dc, 30);
    assert.deepEqual(D.difficultyOf(rules, 'DC 18'), { id: '', label: '', dc: 18 });
    assert.equal(D.difficultyOf(rules, '999').dc, 40);
    assert.equal(D.difficultyOf(rules, 'tricky'), null);
    assert.equal(D.difficultyOf(rules, ''), null);
});

test('the die is fair: every face comes up about as often as the next', () => {
    const counts = new Array(20).fill(0);
    for (let i = 0; i < 40000; i++) counts[D.fairInt(20)]++;
    for (const c of counts) assert.ok(c > 1700 && c < 2300, `a face came up ${c} times in 40,000`);
    // The uneven end of the source's range is thrown away, not folded onto the low faces.
    const fed = [0xffffffff, 0xfffffff0, 7];
    const source = { getRandomValues(cell) { cell[0] = fed.shift(); return cell; } };
    assert.equal(D.fairInt(20, source), 7);
});

test('a throw adds the bonus, keeps the right die with an edge, and a natural 20 or 1 decides', () => {
    assert.deepEqual(D.throwDice({ mod: 3, prof: 2, dc: 20 }, faces(15)), { dice: [15], kept: 15, total: 20, passed: true, crit: false });
    assert.equal(D.throwDice({ mod: 3, prof: 2, dc: 20 }, faces(14)).passed, false);
    assert.deepEqual(D.throwDice({ dc: 10, edge: 'advantage' }, faces(4, 17)).kept, 17);
    assert.deepEqual(D.throwDice({ dc: 10, edge: 'disadvantage' }, faces(4, 17)).kept, 4);
    const lucky = D.throwDice({ mod: -5, dc: 30 }, faces(20));
    assert.deepEqual([lucky.passed, lucky.crit, lucky.total], [true, true, 15]);
    const unlucky = D.throwDice({ mod: 12, dc: 5 }, faces(1));
    assert.deepEqual([unlucky.passed, unlucky.crit], [false, true]);
    assert.equal(D.throwDice({ mod: 12, dc: 5, crits: false }, faces(1)).passed, true, 'with naturals off the numbers decide');
});

test('a call is rolled on the roller\'s own sheet, found by name, alias or abbreviation', () => {
    const call = D.readRoll('<check who="jack" stat="DEX" skill="stealth" difficulty="hard" why="the lamps are lit"/>');
    assert.equal(call.rolled, false);
    const f = D.rollCall(call.kind, call.fields, table, faces(14));
    assert.deepEqual([f.stat, f.skill, f.difficulty, f.d20, f.mod, f.prof, f.total, f.dc, f.result, f.note], ['Dexterity', 'Stealth', 'Hard', '14', '3', '2', '19', '20', 'failure', '']);
    const fixer = D.rollCall('check', D.readRoll('<check who="The Fixer" stat="Dexterity (Stealth)" difficulty="easy"/>').fields, table, faces(8));
    assert.deepEqual([fixer.stat, fixer.skill, fixer.mod, fixer.prof, fixer.total, fixer.result], ['Dexterity', 'Stealth', '2', '0', '10', 'success'], 'not practised: no proficiency');
    const borrowed = D.rollCall('check', D.readRoll('<check who="Jack" stat="Strength" skill="Stealth"/>').fields, table, faces(10));
    assert.deepEqual([borrowed.stat, borrowed.skill, borrowed.mod, borrowed.prof, borrowed.difficulty, borrowed.dc], ['Strength', 'Stealth', '-1', '2', 'Medium', '15'], 'a skill can be rolled on another stat, and no difficulty means the usual one');
    const bySkill = D.rollCall('check', D.readRoll('<check who="Jack" skill="Athletics" difficulty="16"/>').fields, table, faces(10));
    assert.deepEqual([bySkill.stat, bySkill.dc, bySkill.difficulty], ['Strength', '16', 'DC 16'], 'a skill alone brings its own stat');
});

test('someone the Workshop doesn\'t know rolls with nothing added, and the roll says so', () => {
    const guard = D.rollCall('check', D.readRoll('<check who="Guard" stat="Wisdom" skill="Insight"/>').fields, table, faces(12));
    assert.deepEqual([guard.mod, guard.prof, guard.total, guard.note], ['0', '0', '12', 'no-sheet']);
    const odd = D.rollCall('check', D.readRoll('<check who="Jack" stat="Agility"/>').fields, table, faces(12));
    assert.deepEqual([odd.stat, odd.mod, odd.note], ['Agility', '0', 'no-stat']);
});

test('a saving throw is rolled by the one resisting, against what the other\'s stat sets', () => {
    const call = D.readRoll('<save who="Ines Arden" stat="Wisdom" against="Muzen" with="Charisma" why="he reaches for her mind"/>');
    const f = D.rollCall(call.kind, call.fields, table, faces(15));
    assert.deepEqual([f.stat, f.against, f.with, f.difficulty, f.mod, f.prof, f.total, f.dc, f.result], ['Wisdom', 'Muzen', 'Charisma', '', '0', '2', '17', '20', 'failure'], 'DC 8 + 2 + Muzen\'s +10; Ines resists well with Wisdom');
    const world = D.rollCall('save', D.readRoll('<save who="Jack" stat="Dexterity" difficulty="hard"/>').fields, table, faces(15));
    assert.deepEqual([world.against, world.difficulty, world.dc, world.total, world.result], ['', 'Hard', '20', '20', 'success']);
    const stranger = D.rollCall('save', D.readRoll('<save who="Jack" stat="Dexterity" against="The Thing" with="Charisma"/>').fields, table, faces(15));
    assert.deepEqual([stranger.against, stranger.difficulty, stranger.dc], ['', 'Medium', '15'], 'resisting someone with no sheet falls back on a difficulty');
});

test('a rolled tag reads back as rolled only while its seal fits its words', () => {
    const f = D.rollCall('check', D.readRoll('<check who="Jack" stat="Dexterity" why=\'say "now"\'/>').fields, table, faces(11));
    const tag = D.writeRoll('check', f, { sealed: true });
    assert.match(tag, /^<check who="Jack" stat="Dexterity" difficulty="Medium" why="say 'now'" d20="11" mod="3" prof="0" total="14" dc="15" result="failure" seal="[a-z0-9]+"\/>$/);
    assert.equal(D.readRoll(tag).rolled, true);
    assert.equal(D.readRoll(tag.replace('result="failure"', 'result="success"')).rolled, false, 'a changed result no longer fits the seal');
    assert.equal(D.readRoll(tag.replace(/ seal="[^"]*"/, '')).rolled, false);
    assert.equal(D.readRoll('<check who="Jack" stat="Dexterity" d20="20" total="23" dc="15" result="success" seal="abc123"/>').rolled, false, 'a result the model wrote itself');
    assert.deepEqual(D.numbersOf(D.readRoll(tag).fields), { dice: [11], kept: 11, mod: 3, prof: 0, total: 14, dc: 15, passed: false, crit: false, was: 0 });
});

test('rolls are found wherever they sit, with or without a closing tag', () => {
    const text = 'She waits. <check who="Mara" stat="Dexterity"></check> Then <save who=Jack stat=Wisdom difficulty=hard /> and a <checkmark> is not one.';
    const all = D.readRolls(text);
    assert.deepEqual(all.map(r => [r.kind, r.fields.who, r.fields.stat]), [['check', 'Mara', 'Dexterity'], ['save', 'Jack', 'Wisdom']]);
    assert.equal(text.slice(all[0].start, all[0].end), '<check who="Mara" stat="Dexterity"></check>');
    assert.equal(D.readRoll('no tag here'), null);
});

const roll = (int) => (kind, fields) => D.rollCall(kind, fields, table, int);

test('settling a reply rolls its call and drops what the narrator wrote past it', () => {
    const reply = 'Jack eases along the wall.\n\n<check who="Jack" stat="Dexterity" skill="Stealth" difficulty="hard" why="the lamps are lit"/>\n\nHe slips past unseen, grinning.';
    const done = D.settle(reply, { from: 0, roll: roll(faces(9)) });
    assert.equal(done.cut, true);
    assert.equal(done.rolled.length, 1);
    assert.ok(done.text.startsWith('Jack eases along the wall.\n\n<check who="Jack"'));
    assert.ok(done.text.endsWith('/>'), 'the reply now ends at the roll');
    assert.ok(!done.text.includes('grinning'));
    const back = D.readRolls(done.text);
    assert.deepEqual([back.length, back[0].rolled, back[0].fields.result], [1, true, 'failure']);
    assert.equal(D.settle(done.text, { roll: roll(faces(9)) }), null, 'a settled reply has nothing left to roll');
    assert.equal(D.settle('No dice here.', { from: 0, roll: roll(faces(9)) }), null);
});

test('a note another part keeps in a reply may follow a call: it is not narration, and it stays', () => {
    const notes = makeNoteReader({ items: {}, quests: {} });
    const call = '<check who="Jack" stat="Dexterity"/>';
    const note = '<items>Jack +1 iron key (opens the cellar)</items>';

    // While the reply is written: neither a note, nor one still open, nor the start of a tag is the story going on.
    const tail = (text) => D.newCalls(text, { from: 0, notes }).tail;
    assert.equal(tail(`He takes the key and runs. ${call}\n${note}`), false);
    assert.equal(tail(`He takes the key and runs. ${call}\n<items>Jack +1 iron k`), false, 'a note still being written');
    assert.equal(tail(`He takes the key and runs. ${call}\n<ite`), false, 'the start of a tag');
    assert.equal(tail(`He takes the key and runs. ${call}\n${note}\n<quests>\nnew: Find the cellar\n</quests>`), false);
    assert.equal(tail(`He takes the key and runs. ${call}\n${note}\n\nHe makes it.`), true, 'words after the note are');
    assert.equal(tail(`He takes the key and runs. ${call}\n<items>Jack +1 iron key\n\nHe makes it.`), true, 'a note never closed ends with its paragraph');
    assert.equal(D.newCalls(`He runs. ${call}\n${note}`, { from: 0 }).tail, true, 'to a reader that knows no notes, a note is words');

    // When it is rolled: the notes straight after the call are kept, moved in front of it so the reply ends on the roll, and whatever comes after them goes.
    const kept = D.settle(`He takes the key and runs. ${call}\n${note}`, { from: 0, notes, roll: roll(faces(9)) });
    assert.equal(kept.cut, false);
    assert.ok(kept.text.startsWith(`He takes the key and runs.\n${note} <check `) && kept.text.endsWith('/>'), kept.text);
    const cut = D.settle(`He takes the key and runs. ${call}\n${note}\n\nHe makes it. <items>Jack +1 purse</items>`, { from: 0, notes, roll: roll(faces(9)) });
    assert.equal(cut.cut, true);
    assert.ok(cut.text.includes(note) && cut.text.endsWith('/>') && !cut.text.includes('purse'), 'the note that stood at the call stays; the one that came with the dropped words goes with them');
    const scene = '<scene>\nTime: 9:40 PM\nPlace: the loading dock\n</scene>';
    const block = D.settle(`Jack edges forward.\n\n${call}\n\n${scene}`, { from: 0, notes: makeNoteReader({ items: {}, scene: {} }), roll: roll(faces(9)) });
    assert.ok(block.text.startsWith(`Jack edges forward.\n${scene}\n\n<check `) && block.text.endsWith('/>'), 'a scene block at the end moves in front of the call too: a reply carried on from a closing block reads as finished');
    const after = D.settle(`He runs. ${call} He makes it. ${note}`, { from: 0, notes, roll: roll(faces(9)) });
    assert.ok(after.text.endsWith('/>') && !after.text.includes('<items>'), 'a note that came after dropped words went with them');
    const open = D.settle(`He runs. ${call}\n<items>Jack +1 iron k`, { from: 0, notes, roll: roll(faces(9)) });
    assert.ok(open.text.endsWith('/>') && !open.text.includes('<items>'), 'a note that was never closed is nothing yet');
    const two = D.settle(`Both run. ${call} <check who="Mara Voss" stat="Dexterity"/>\n${note}\nThen`, { from: 0, notes, roll: roll(faces(9, 12)) });
    assert.deepEqual([two.rolled.length, two.text.startsWith(`Both run.\n${note} <check `), two.text.endsWith('/>')], [2, true, true]);

    // And afterwards: a roll with only notes after it is still waiting to be played out.
    const says = (mes) => ({ is_user: false, mes });
    assert.equal(D.dueRolls([says(kept.text)], { notes }).length, 1);
    assert.equal(D.dueRolls([says(kept.text)], { type: 'continue', notes }).length, 1);
    assert.equal(D.dueRolls([says(`${kept.text}\n\nHe makes it.\n<items>Jack -1 iron key</items>`)], { notes }).length, 0, 'narrated since');
});

test('calls back to back are rolled together; a later one, after more words, is not', () => {
    const reply = 'Both move at once. <check who="Jack" stat="Dexterity"/> <check who="Mara Voss" stat="Dexterity"/> The dust settles. <check who="Jack" stat="Strength"/>';
    const done = D.settle(reply, { from: 0, roll: roll(faces(12, 3)) });
    assert.deepEqual(done.rolled.map(r => [r.fields.who, r.fields.d20]), [['Jack', '12'], ['Mara Voss', '3']]);
    assert.ok(!done.text.includes('dust'));
    assert.equal(D.readRolls(done.text).length, 2);
    assert.equal(done.cut, true);
});

test('a result the model wrote for itself is taken off and rolled for real', () => {
    const sealed = D.writeRoll('check', D.rollCall('check', D.readRoll('<check who="Jack" stat="Dexterity"/>').fields, table, faces(2)), { sealed: true });
    // A fresh reply that copies an old sealed tag word for word: nothing in new text is taken on trust.
    const copied = D.settle(`He tries again. ${sealed}`, { from: 0, roll: roll(faces(17)) });
    assert.equal(copied.rolled[0].fields.d20, '17');
    // A made-up result with a made-up seal, found later without knowing where the new text began.
    const faked = D.settle('He leaps. <check who="Jack" stat="Dexterity" d20="20" total="23" dc="15" result="success" seal="zzzz"/>', { roll: roll(faces(4)) });
    assert.deepEqual([faked.rolled[0].fields.d20, faked.rolled[0].fields.result], ['4', 'failure']);
    // Carrying a reply on: the roll already there stays, only what came after it is new.
    const more = D.settle(`${sealed} He stumbles on. <check who="Jack" stat="Strength"/>`, { from: 1, roll: roll(faces(10)) });
    assert.deepEqual([more.rolled.length, more.rolled[0].fields.stat, more.cut], [1, 'Strength', false]);
    assert.ok(more.text.startsWith(sealed));
});

test('newCalls says when a reply being written has run past its own call', () => {
    assert.equal(D.newCalls('Nothing yet <check who="Jack" stat="Dex', { from: 0 }), null, 'a half-written tag is not a call yet');
    assert.deepEqual(D.newCalls('Go. <check who="Jack" stat="Dexterity"/>  \n', { from: 0 }).tail, false);
    assert.deepEqual(D.newCalls('Go. <check who="Jack" stat="Dexterity"/> And', { from: 0 }).tail, true);
});

const sealedRoll = (tag, ...dice) => { const c = D.readRoll(tag); return D.writeRoll(c.kind, D.rollCall(c.kind, c.fields, table, faces(...dice)), { sealed: true }); };
const says = (mes) => ({ is_user: false, mes });
const sends = (mes) => ({ is_user: true, mes });

test('the rolls the next reply must play out are read from the chat itself', () => {
    const mine = sealedRoll('<check who="Jack" stat="Dexterity" skill="Stealth"/>', 5);
    const hers = sealedRoll('<check who="Mara Voss" stat="Dexterity"/>', 18);
    const old = sealedRoll('<check who="Jack" stat="Strength"/>', 9);
    const who = (rolls) => rolls.map(r => `${r.fields.who}:${r.fields.stat}`);

    assert.deepEqual(who(D.dueRolls([says('Hello.'), sends(`I sneak in.\n\n${mine}`)])), ['Jack:Dexterity'], 'the player\'s own roll, on the message being answered');
    assert.deepEqual(who(D.dueRolls([says(`She lunges. ${hers}`), sends(`I duck.\n\n${mine}`)])), ['Mara Voss:Dexterity', 'Jack:Dexterity'], 'and the narrator\'s roll the last reply ended on, oldest first');
    assert.deepEqual(who(D.dueRolls([says(`She lunges. ${hers} The blade bites.`), sends('I duck.')])), [], 'a roll with narration after it has been played out');
    assert.deepEqual(who(D.dueRolls([sends(`I climb.\n\n${old}`), says('You fall.'), sends('Ow.')])), [], 'an answered message\'s roll is not due again');
    assert.deepEqual(who(D.dueRolls([says(`She lunges. ${hers}`), { is_system: true, mes: 'a note' }, sends('I duck.')])), ['Mara Voss:Dexterity'], 'notes are stepped over');
    assert.deepEqual(who(D.dueRolls([says('A <check who="Jack" stat="Dexterity"/>'), sends('ok')])), [], 'a call that was never rolled is not a result');
});

test('what is being replaced is left out, and carrying on plays out the reply\'s own last roll', () => {
    const mine = sealedRoll('<check who="Jack" stat="Dexterity"/>', 5);
    const hers = sealedRoll('<check who="Mara Voss" stat="Dexterity"/>', 18);
    const chat = [says('Hello.'), sends(`I sneak in.\n\n${mine}`), says(`You are seen. ${hers}`)];
    const who = (rolls) => rolls.map(r => r.fields.who);
    assert.deepEqual(who(D.dueRolls(chat, { type: 'regenerate' })), ['Jack'], 'the reply being asked for again is not there to read');
    assert.deepEqual(who(D.dueRolls(chat, { type: 'swipe' })), ['Jack']);
    assert.deepEqual(who(D.dueRolls(chat, { type: 'continue' })), ['Mara Voss']);
    assert.deepEqual(who(D.dueRolls(chat)), ['Mara Voss'], 'asking for a reply with nothing sent: the roll the last reply ended on');
    assert.deepEqual(D.dueRolls([]), []);
    assert.deepEqual(D.dueRolls(null, { type: 'continue' }), []);
});

test('the narrator is told each result in full, and that it is final', () => {
    const fail = D.readRoll(sealedRoll('<check who="Jack" stat="Dexterity" skill="Stealth" difficulty="hard" why="the lamps are lit"/>', 14));
    assert.equal(D.verdictLine(fail.kind, fail.fields), 'Jack, Dexterity (Stealth) check against DC 20 (Hard): d20 14, +5, total 19. FAILURE by 1, a near miss. This is Jack\'s own attempt, and says nothing about anyone else\'s. At stake: the lamps are lit.');
    const save = D.readRoll(sealedRoll('<save who="Ines Arden" stat="Wisdom" against="Muzen" with="Charisma"/>', 19));
    assert.equal(D.verdictLine(save.kind, save.fields), 'Ines Arden, Wisdom saving throw against DC 20 (Muzen\'s Charisma): d20 19, +2, total 21. SUCCESS by 1, only just. Ines Arden resists: what Muzen did to them does not take hold.');
    const nat = D.readRoll(sealedRoll('<check who="Jack" stat="Strength" difficulty="nearly impossible" edge="advantage"/>', 3, 20));
    assert.match(D.verdictLine(nat.kind, nat.fields), /d20 20 \(the higher of 3 and 20, advantage\), −1, total 19\. A NATURAL 20: it succeeds whatever the total, and better than hoped\./);
    const text = D.verdictText([fail, save], { continuing: true });
    assert.match(text, /^\[Dice\. These rolls were made by the game's own dice and are final:\n- Jack, .*\n- Ines Arden, .*\nNarrate what each one says/);
    assert.match(text, /Carry on your reply from exactly where it stopped, right after the roll: narrate what happens because of it, without repeating anything already written, and end the reply as you usually do\.\]$/);
    assert.match(D.verdictText([fail]), /^\[Dice\. This roll was made by the game's own dice and is final:/);
    assert.equal(D.verdictText([]), '');
});

test('the narrator is told how to call for a roll only when it may, with this list\'s own stats', () => {
    const text = D.rulesText({ rules, attributes: library.attributes, players: [jack] });
    assert.match(text, /<check who="Mara" stat="Strength" skill="Athletics" difficulty="hard" why="the lamps are lit"\/>/);
    assert.match(text, /- stat: Strength, Dexterity, Wisdom or Charisma\. skill, when one fits \(leave it out otherwise\): Athletics, Stealth, Sleight of hand, Insight or Persuasion\./);
    assert.match(text, /- who: the one whose own attempt is uncertain: Jack, or anyone else in the scene\./);
    assert.match(text, /<save who="Ines" stat="Wisdom" against="Muzen" with="Charisma"/, 'the example of resisting names two different stats when the list has two');
    assert.match(D.rulesText({ rules, attributes: library.attributes.slice(0, 1) }), /<save who="Ines" stat="Strength" against="Muzen" with="Strength"/);
    assert.match(text, /Most replies need no roll\./);
    assert.match(D.rulesText({ rules: D.normalizeRules({ others: false, often: 'freely' }), attributes: library.attributes, players: [jack] }), /Only Jack may be called on\.[\s\S]*Call for a roll whenever an attempt could plausibly fail\./);
    assert.equal(D.rulesText({ rules: D.normalizeRules({ narrator: false }), attributes: library.attributes }), '');
    assert.equal(D.rulesText({ rules: D.normalizeRules({ on: false }), attributes: library.attributes }), '');
    assert.equal(D.rulesText({ rules, attributes: [] }), '', 'no stats, nothing to roll on');
});

test('the player\'s own roll is rolled on their own sheet and rides on what they send', () => {
    const tag = D.ownRoll({ who: jack, attributeId: 'attr_dex00001', skillId: 'sk_stealth01', difficulty: 'hard', why: 'past the guards' }, { attributes: library.attributes, rules }, faces(16));
    const back = D.readRoll(tag);
    assert.deepEqual([back.kind, back.rolled, back.fields.who, back.fields.total, back.fields.result, back.fields.why], ['check', true, 'Jack', '21', 'success', 'past the guards']);
    const save = D.readRoll(D.ownRoll({ who: jack, attributeId: 'attr_dex00001', save: true, edge: 'disadvantage' }, { attributes: library.attributes, rules }, faces(16, 4)));
    assert.deepEqual([save.kind, save.fields.d20, save.fields.prof, save.fields.total, save.fields.difficulty], ['save', '16,4', '2', '9', 'Medium']);
    assert.equal(D.ownRoll({ who: jack, attributeId: 'attr_gone0001' }, { attributes: library.attributes, rules }), null);
    assert.equal(D.withRoll('I sneak in.  \n', tag), `I sneak in.\n\n${tag}`);
    assert.deepEqual(D.sheetBonus(jack, library.attributes[1], { skillId: 'sk_stealth01', rules }), { mod: 3, prof: 2 });
    assert.deepEqual(D.sheetBonus(jack, library.attributes[1], { skillId: 'sk_sleight01', rules }), { mod: 3, prof: 0 });
});

test('a die set by hand moves the total and the outcome, and the tag remembers the first face', () => {
    const first = D.readRoll(sealedRoll('<check who="Jack" stat="Dexterity" difficulty="hard"/>', 3));
    assert.equal(first.fields.result, 'failure');
    const set = D.setDie(first, 17);
    assert.deepEqual([set.d20, set.total, set.result, set.was], ['17', '20', 'success', '3']);
    const again = D.readRoll(D.writeRoll('check', set, { sealed: true }));
    assert.equal(again.rolled, true);
    assert.equal(D.setDie(again, 3).was, '', 'back on the face it first showed, nothing was set');
    assert.equal(D.setDie(again, 20).crit, 'yes');
    assert.equal(D.setDie(again, 0), null);
    assert.equal(D.setDie(D.readRoll('<check who="Jack" stat="Dexterity"/>'), 5), null, 'only a rolled tag has a die to set');
    assert.match(D.verdictLine('check', set), /\(The player set this result; play it as rolled\.\)$/);
});

test('titles and what a roll was against read plainly', () => {
    assert.equal(D.titleOf('check', { stat: 'Dexterity', skill: 'Stealth' }), 'Dexterity (Stealth) check');
    assert.equal(D.titleOf('check', { stat: '', skill: '' }), 'Check');
    assert.equal(D.titleOf('save', { stat: 'Wisdom' }), 'Wisdom saving throw');
    assert.equal(D.againstOf({ dc: '20', difficulty: 'Hard' }), 'DC 20 (Hard)');
    assert.equal(D.againstOf({ dc: '16', difficulty: 'DC 16' }), 'DC 16');
    assert.equal(D.againstOf({ dc: '18', against: 'Iris', with: 'Wisdom' }), 'DC 18 (Iris\' Wisdom)');
    assert.equal(D.bonusOf({ mod: '-2', prof: '0' }), '−2');
});

test('the dice tool: its shape, what a call means, a roll found again, and the words the narrator is told', () => {
    const def = D.toolDefinition();
    assert.equal(def.name, D.DICE_TOOL);
    assert.deepEqual(def.parameters.properties.difficulty.enum, D.DIFFICULTIES.map(d => d.label));
    const check = D.callOfTool({ who: ' Jack ', stat: 'Dex', skill: 'Stealth', difficulty: 'Hard', edge: 'advantage', why: 'dogs', extra: 'x' });
    assert.equal(check.kind, 'check');
    assert.deepEqual([check.fields.who, check.fields.edge, check.fields.extra], ['Jack', 'advantage', undefined]);
    const save = D.callOfTool({ kind: 'save', who: 'Jack', stat: 'Wisdom', against: 'Mara', with: 'Charisma', skill: 'ignored' });
    assert.equal(save.kind, 'save');
    assert.equal(save.fields.skill, undefined, 'a save has no skill');
    assert.equal(D.callOfTool(null).kind, 'check');

    const attributes = [{ id: 'a', name: 'Dexterity', abbr: 'DEX', skills: [{ id: 's', name: 'Stealth' }] }];
    assert.equal(D.knowsStat(attributes, { stat: 'dex' }), true);
    assert.equal(D.knowsStat(attributes, { stat: 'Stealth' }), true, 'a skill named as the stat is found');
    assert.equal(D.knowsStat(attributes, { stat: 'Charisma' }), false);

    const fields = { who: 'Jack', stat: 'Dexterity', difficulty: 'Medium', d20: '4', mod: '1', prof: '', total: '5', dc: '15', result: 'failure' };
    const tag = D.writeRoll('check', fields, { sealed: true });
    const chat = [{ is_user: true, mes: 'Go.' }, { is_system: true, mes: tag }];
    assert.equal(D.rolledSince(chat, 'check', { who: 'jack', stat: 'Dexterity', difficulty: 'medium' }).fields.d20, '4');
    assert.equal(D.rolledSince(chat, 'check', { who: 'Jack', stat: 'Dexterity', difficulty: 'Hard' }), null, 'another difficulty is another roll');
    assert.equal(D.rolledSince([...chat, { is_user: true, mes: 'Again.' }], 'check', fields), null, 'the player wrote since');
    assert.equal(D.rolledSince([{ is_system: true, mes: D.writeRoll('check', fields) }], 'check', fields), null, 'an unsealed tag was never rolled');

    assert.match(D.toolAnswer('check', fields), /FAIL/);
    assert.match(D.toolAnswer('check', fields, { again: true }), /already made/);
    const rules = D.normalizeRules({});
    assert.match(D.toolRulesText({ rules, attributes, players: [{ name: 'Jack' }] }), /dwe_roll/);
    assert.equal(D.toolRulesText({ rules: { ...rules, narrator: false }, attributes }), '');
    assert.equal(D.toolRulesText({ rules, attributes: [] }), '');
});
