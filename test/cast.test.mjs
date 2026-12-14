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

test('a speaker marked by name and by colour both: the name finds them, and a known character keeps their own colour', () => {
    const cast = makeCast(library, [jack], [mara]);
    const known = cast.lookOf({ name: 'Mara Voss', color: '#111111', mood: 'joy' });
    assert.deepEqual([known.id, known.name, known.color, known.picture], [mara.id, 'Mara Voss', '#e0707c', '/user/files/dwe-expr-char_mara0001-joy-2.png'], 'the Workshop is where a colour is chosen, whatever colour the line was written in');
    assert.equal(known.fill, '#e0707c', 'and a filled line is filled with it');
    assert.equal(cast.lookOf({ name: 'Eli', color: '#111111' }).color, spareColor('Eli'), 'someone with no colour saved keeps their steady spare one, which is the one the narrator is told');
    const guard = cast.lookOf({ name: 'Guard', color: '#22AA66' });
    assert.deepEqual([guard.id, guard.name, guard.color], ['', 'Guard', '#22aa66'], 'someone the Workshop doesn\'t know is drawn in the colour they were written in');
    assert.equal(cast.lookOf({ name: 'Guard', color: 'red' }).color, spareColor('Guard'), 'a colour that is not a number counts for nothing');
    assert.deepEqual([cast.lookOf({ name: 'Guard', color: '#e0707c' }).name, cast.lookOf({ name: 'Guard', color: '#e0707c' }).id], ['Guard', ''], 'a name says who is speaking, and a colour never says otherwise');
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

test('the narrator is told how to mark speakers: by name, by colour with the colours already taken, or by both', () => {
    const play = (marking, present = [], strangers = []) => ({ world: { name: 'W', about: '' }, campaign: { name: 'C', about: '' }, story: { name: 'S', about: '' }, chapter: { title: 'T' }, players: [jack], marking, present, strangers });
    const speech = (p) => buildPrompts(p).find(e => e.key === 'dwe-speech').text;
    const again = (p) => buildPrompts(p).find(e => e.key === 'dwe-speech-again').text;
    const names = speech(play('names'));
    assert.match(names, /<say name="Mara" mood="amusement">"You're late\."<\/say>/);
    assert.match(names, /mood: one word from this list: neutral, joy, /);
    assert.ok(!/font|colour/.test(names), 'by name, the narrator is told nothing of colours');
    assert.equal(speech(play('names', [mara], [{ name: 'Guard', color: '#123456' }])), names, 'and whoever is present changes nothing');
    const colours = speech(play('colours', [mara, eli, jack]));
    assert.match(colours, /<font color=#5f9ea0>"You're late\."<\/font>/);
    assert.match(colours, /These colours are taken:\n- Jack: #7fb4ff\n- Mara Voss: #e0707c\n- Eli: #[0-9a-f]{6}\nGive anyone else/);
    assert.ok(!/<say|name=|mood/.test(colours), 'by colour, no name and no mood are asked for');
    assert.ok(!/Guard/.test(speech(play('colours', [mara], [{ name: 'Guard', color: '#123456' }]))), 'a colour alone has no name to list a stranger under');

    const both = speech(play('both', [mara, eli, jack], [{ name: 'Guard', color: '#123456' }, { name: '', color: '#222222' }, { name: 'Nobody', color: '' }]));
    assert.match(both, /<font color=#5f9ea0 name="Mara" mood="amusement">"You're late\."<\/font>/, 'one tag carries the colour, the name and the mood');
    assert.match(both, /- name: the character's name/);
    assert.match(both, /- mood: one word from this list: neutral, joy, /);
    assert.match(both, /These colours are taken:\n- Jack: #7fb4ff\n- Mara Voss: #e0707c\n- Eli: #[0-9a-f]{6}\n- Guard: #123456$/, 'the Workshop\'s colours, a spare one for a character with none saved, then the colours given to strangers');
    assert.ok(!/<say/.test(both));
    const alone = speech({ ...play('both'), players: [] });
    assert.ok(!/These colours are taken|listed/.test(alone), 'nobody to list: no list is promised');
    assert.match(alone, /Give anyone new a colour of their own/);
    assert.equal(speech({ ...play('names'), marking: undefined }), speech(play('both')), 'both is the way when nothing was chosen');
    assert.equal(speech(play('nonsense')), speech(play('both')));

    // The same rule in one line near the end of the chat, in the words of the way chosen
    assert.match(again(play('names')), /^\[Every line said aloud in this reply goes inside its speaker's <say name="…" mood="…"> tag/);
    assert.match(again(play('colours')), /<font color=#…> tag/);
    assert.match(again(play('both')), /<font color=#… name="…" mood="…"> tag/);
    const entry = buildPrompts(play('both')).find(e => e.key === 'dwe-speech-again');
    assert.deepEqual([entry.where, entry.depth], ['chat', 1], 'near where the reply is written, with the player\'s message still after it');
    assert.ok(buildPrompts(null).every(e => e.text === ''), 'no chapter: every entry is cleared');
});
