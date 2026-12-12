import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCast, makeNameScanner, makePresence, spareColor, colorOf, inkOn, SPARE_COLORS } from '../src/cast.js';
import { buildPrompts } from '../src/prompts.js';
import { normalizeLibrary } from '../src/library.js';

const library = normalizeLibrary({ characters: [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', portrait: 'dwe-portrait-char_jack0001-1.png' },
    { id: 'char_mara0001', name: 'Mara Voss', aliases: ['The Fixer'], color: '#e0707c', bubble: { fill: true }, portrait: 'dwe-portrait-char_mara0001-1.png', expressions: { joy: 'dwe-expr-char_mara0001-joy-2.png' } },
    { id: 'char_eli00001', name: 'Eli' },
    { id: 'char_mara0002', name: 'Mara Lind', color: '#e0707c' },
] });
const [jack, mara, eli, lind] = library.characters;

test('a named speaker is found by name or alias, then by a first name only one character has', () => {
    const cast = makeCast(library, [jack], [mara]);
    const fixer = cast.lookOf({ name: 'the fixer', mood: 'joy' });
    assert.deepEqual([fixer.id, fixer.name, fixer.color, fixer.picture], [mara.id, 'Mara Voss', '#e0707c', '/user/files/dwe-expr-char_mara0001-joy-2.png']);
    assert.deepEqual([fixer.fill, fixer.ink], ['#e0707c', 'hsl(174 65% 88%)'], 'a filled line takes the dialogue colour, and for its words the opposite hue, light on a dark fill');
    assert.equal(cast.lookOf({ name: 'Mara Voss', mood: 'grief' }).picture, '/user/files/dwe-portrait-char_mara0001-1.png', 'no picture for the mood: the portrait');
    assert.equal(cast.lookOf({ name: 'Eli' }).id, eli.id);
    const twoMaras = cast.lookOf({ name: 'Mara' });
    assert.deepEqual([twoMaras.id, twoMaras.name], ['', 'Mara'], 'two characters share the first name: nobody is picked');
    assert.equal(makeCast({ characters: [jack, mara] }, [jack]).lookOf({ name: 'mara' }).id, mara.id);
});

test('someone the library doesn\'t know still gets a line of their own, in a colour that stays theirs', () => {
    const cast = makeCast(library, [jack]);
    const guard = cast.lookOf({ name: 'Guard' });
    assert.deepEqual([guard.id, guard.name, guard.initial, guard.picture, guard.fill], ['', 'Guard', 'G', '', '']);
    assert.ok(SPARE_COLORS.includes(guard.color));
    assert.equal(spareColor(' guard '), guard.color);
    assert.equal(colorOf(eli), spareColor('Eli'), 'a character with no colour of their own gets a steady one too');
    assert.deepEqual([inkOn('#ffffff'), inkOn('#102030'), inkOn('#4ba6d6'), inkOn('#cc2222'), inkOn('nope')], ['hsl(180 65% 16%)', 'hsl(30 65% 88%)', 'hsl(21 65% 88%)', 'hsl(180 71% 88%)', '#ffffff'], 'the opposite hue: dark on a light fill, light on a dark one; blue gives a warm colour, red gives cyan');
    assert.deepEqual([cast.lookOf({}).name, cast.lookOf({}).initial], ['', '?']);
});

test('a speaker marked by colour is the one present character with that colour, and never a guess', () => {
    const cast = makeCast(library, [jack], [mara]);
    assert.equal(cast.lookOf({ color: '#E0707C' }).name, 'Mara Voss');
    assert.equal(cast.lookOf({ color: '#7fb4ff' }).name, 'Jack', 'players are always present');
    const unknown = cast.lookOf({ color: '#123456' });
    assert.deepEqual([unknown.name, unknown.color, unknown.initial], ['', '#123456', '?']);
    assert.equal(makeCast(library, [jack], []).lookOf({ color: '#e0707c' }).name, '', 'not present, not matched');
    assert.equal(makeCast(library, [jack], [mara, lind]).lookOf({ color: '#e0707c' }).name, '', 'two present with one colour: nobody');
});

test('who is present: names and aliases as whole words, each message read once', () => {
    const scan = makeNameScanner(library);
    assert.deepEqual([...scan('JACK met the fixer; Elijah and Maravoss were not there. Mara  Voss was.')], [jack.id, mara.id]);
    assert.deepEqual([...scan('nobody')], []);
    assert.deepEqual([...makeNameScanner({ characters: [] })('Jack')], []);
    const presence = makePresence();
    const messages = [{ mes: 'Eli waves.' }, { mes: 'Nothing.' }];
    assert.deepEqual(presence(library, ['A world where Mara Lind rules.'], messages).map(c => c.name), ['Eli', 'Mara Lind']);
    messages[1].mes = 'Jack arrives.';    // a changed message is read again
    assert.deepEqual(presence(library, [], messages).map(c => c.name), ['Jack', 'Eli']);
    let reads = 0;
    const counting = { get mes() { reads++; return 'Eli again.'; } };
    presence(library, [], [counting]);
    const first = reads;
    presence(library, [], [counting]);
    assert.ok(reads - first <= 2, 'an unchanged message is compared, not scanned again');
    assert.deepEqual(presence(null, [], messages), []);
});

test('the narrator is told how to mark speakers: by name, or by colour with the colours already taken', () => {
    const play = (marking, present = []) => ({ world: { name: 'W', about: '' }, campaign: { name: 'C', about: '' }, story: { name: 'S', about: '' }, chapter: { title: 'T' }, players: [jack], marking, present });
    const speech = (p) => buildPrompts(p).find(e => e.key === 'dwe-speech').text;
    const names = speech(play('names'));
    assert.match(names, /<say name="Mara" mood="amusement">"You're late\."<\/say>/);
    assert.match(names, /mood: one word from this list: neutral, joy, /);
    assert.ok(!/font/.test(names));
    assert.equal(speech({ ...play('names'), marking: undefined }), names, 'names is the way when nothing was chosen');
    const colours = speech(play('colours', [mara, eli, jack]));
    assert.match(colours, /<font color=#5f9ea0>"You're late\."<\/font>/);
    assert.match(colours, /These colours are taken:\n- Jack: #7fb4ff\n- Mara Voss: #e0707c\n- Eli: #[0-9a-f]{6}\nGive anyone else/);
    assert.ok(!/<say/.test(colours));
    assert.deepEqual(buildPrompts(null).map(e => e.text).filter(Boolean), [], 'no chapter: every entry is cleared');
});
