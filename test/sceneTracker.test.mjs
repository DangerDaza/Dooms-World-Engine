/**
 * The scene tracker (src/sceneTracker.js): reading the hidden block however
 * a model wrote it, what is asked for, the words that ask, and taking old
 * blocks out of what is sent.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readScene, withoutScene, hasScene, trimScenes, sceneRule, normalizeFields, savedFields, withField, valueOf, shownOf, fieldKey, SCENE_FIELDS, PERSON_FIELDS, MAX_PEOPLE, MAX_FACTS, MAX_SCENE_FIELDS, MAX_PERSON_FIELDS } from '../src/sceneTracker.js';
import { blocksOf, plainText } from '../src/speech.js';

const block = (...lines) => `<scene>\n${lines.join('\n')}\n</scene>`;

test('a block as it is asked for: the scene\'s facts, and a line for each character', () => {
    const scene = readScene(`Rain.\n${block('Time: 9:40 PM', 'Weather: Heavy rain', 'Place: Under the Kessler overpass', 'Cast:', '- Mara | Mood: wary | Doing: checking the time | Thinks: He had better have it.', '- Rook | Mood: bored')}`);
    assert.deepEqual(scene.facts, { time: '9:40 PM', weather: 'Heavy rain', place: 'Under the Kessler overpass' });
    assert.deepEqual(scene.people, [
        { name: 'Mara', details: { mood: 'wary', doing: 'checking the time', thinks: 'He had better have it.' } },
        { name: 'Rook', details: { mood: 'bored' } },
    ]);
    assert.equal(scene.closed, true);
});

test('no block, or something that only looks like one, is nothing', () => {
    assert.equal(readScene('It rains.'), null);
    assert.equal(readScene(''), null);
    assert.equal(readScene(null), null);
    assert.equal(readScene('A <scenery> of rain.'), null);
    assert.equal(readScene('```\n<scene>\nTime: noon\n</scene>\n```'), null, 'a block shown as code is not read');
    assert.equal(hasScene('x <SCENE>'), true);
    assert.equal(hasScene('x'), false);
});

test('names alone on one line; "none" for nobody; no "Cast" line at all says nothing about who is here', () => {
    assert.deepEqual(readScene('<scene>Cast: Mara; Rook, "Guard"</scene>').people.map(p => p.name), ['Mara', 'Rook', 'Guard']);
    assert.deepEqual(readScene(block('Time: noon', 'Cast: none')).people, []);
    assert.deepEqual(readScene(block('Cast: Nobody.')).people, []);
    assert.deepEqual(readScene(block('Cast:')).people, []);
    assert.equal(readScene(block('Time: noon')).people, null);
});

test('however a model dresses it up, each line that can be read is read', () => {
    const scene = readScene(block(
        '**Time:** 9:40 PM',
        '* Weather: "Heavy rain"',
        '1. Location — nothing useful here',
        'Location: The docks',
        'some stray sentence the model added',
        '### Present:',
        '• **Mara** | *Mood*: wary | Doing = waiting | no colon here | Thinks: "Late."',
        '- Name: Rook | mood: bored',
        '- Guard (at the door): scanning; mood: tired',
        '- none',
        'Sable',
    ));
    assert.deepEqual(scene.facts, { time: '9:40 PM', weather: 'Heavy rain', location: 'The docks' });
    assert.deepEqual(scene.people, [
        { name: 'Mara', details: { mood: 'wary', doing: 'waiting', thinks: 'Late.' } },
        { name: 'Rook', details: { mood: 'bored' } },
        { name: 'Guard', details: { mood: 'tired' } },
        { name: 'Sable', details: {} },
    ]);
});

test('a sign other than the colon between a name and its value: "=", a dash, or for the usual fields nothing at all', () => {
    const scene = readScene(block('Time 10 PM', '**Weather** = Drizzle', 'Place — Dock 9: the pier', 'Moon = Full', 'whatever this is', 'Cast', '- Mara - wary', '- Rook'));
    assert.deepEqual(scene.facts, { time: '10 PM', weather: 'Drizzle', place: 'Dock 9: the pier', moon: 'Full' }, 'a line with no name is passed over');
    assert.deepEqual(scene.people, [{ name: 'Mara', details: {} }, { name: 'Rook', details: {} }], '"Cast" on a line by itself opens the list, and the name is what comes before a dash');
    assert.deepEqual(readScene(block('Time: 9 - 10 PM', 'Weather: Rain - heavy')).facts, { time: '9 - 10 PM', weather: 'Rain - heavy' }, 'a dash inside a value stays in it');
    assert.deepEqual(readScene(block('Timeless rain falls', 'Cast = Mara; Rook')).facts, {}, 'a word that only starts like a field is not one');
    assert.deepEqual(readScene(block('Cast = Mara; Rook')).people.map(p => p.name), ['Mara', 'Rook']);
});

test('a character\'s line with bars is theirs wherever it stands, and a scene line after "Cast:" is still the scene\'s', () => {
    const scene = readScene(block('Mara | Mood: wary', 'Time: noon', 'Cast:', '- Rook', 'Weather: Dry', 'Place: The yard'));
    assert.deepEqual(scene.people.map(p => p.name), ['Mara', 'Rook']);
    assert.deepEqual(scene.facts, { time: 'noon', weather: 'Dry', place: 'The yard' });
});

test('a value that says nothing is left out, so what was known before stands', () => {
    const scene = readScene(block('Time: same', 'Weather: N/A', 'Place: -', 'Date: unchanged', 'Moon: full', 'Cast:', '- Mara | Mood: unknown | Doing: waiting | Wearing: —'));
    assert.deepEqual(scene.facts, { moon: 'full' });
    assert.deepEqual(scene.people, [{ name: 'Mara', details: { doing: 'waiting' } }]);
});

test('a block cut short is read as far as it goes, and says it was not closed', () => {
    const scene = readScene('Rain.\n<scene>\nTime: 9:40 PM\nCast:\n- Mara | Mood: wa');
    assert.equal(scene.closed, false);
    assert.deepEqual(scene.facts, { time: '9:40 PM' });
    assert.deepEqual(scene.people, [{ name: 'Mara', details: { mood: 'wa' } }]);
    assert.equal(readScene('Rain.\n<scene'), null, 'a tag that has not opened yet is no block');
});

test('the last block counts when a reply that was continued carries two', () => {
    const scene = readScene(`One. ${block('Time: noon', 'Cast: Mara')} Two. ${block('Time: one', 'Cast: Rook')}`);
    assert.equal(scene.facts.time, 'one');
    assert.deepEqual(scene.people.map(p => p.name), ['Rook']);
});

test('nothing a model writes is taken as markup, and nothing is read without end', () => {
    const scene = readScene(block('Time: <b>noon</b><script>x</script>', 'Cast:', '- <i>Mara</i> | Mood: <img src=x onerror=1> wary', ...Array.from({ length: 60 }, (_, i) => `- N${i} | Mood: m`)));
    assert.equal(scene.facts.time, 'noon x');
    assert.equal(scene.people[0].name, 'Mara');
    assert.equal(scene.people[0].details.mood, 'wary');
    assert.equal(scene.people.length, MAX_PEOPLE);
    const many = readScene(block(...Array.from({ length: 60 }, (_, i) => `Fact ${i}: v`)));
    assert.equal(Object.keys(many.facts).length, MAX_FACTS);
    const long = readScene(block(`Time: ${'x'.repeat(5000)}`, `${'N'.repeat(500)} | Mood: ${'y'.repeat(5000)}`));
    assert.ok(long.facts.time.length <= 200);
    assert.ok(long.people[0].name.length <= 80);
    assert.ok(long.people[0].details.mood.length <= 300);
});

test('the block is never among the words of a reply: not on the page, not in its plain text, not while it is written', () => {
    const text = `She waits.\n\n${block('Time: noon', 'Cast:', '- Mara | Mood: wary')}`;
    assert.equal(withoutScene(text).trim(), 'She waits.');
    assert.equal(plainText(text), 'She waits.');
    const drawn = (t, streaming) => blocksOf(t, { streaming }).map(b => b.html).join(' ');
    assert.ok(!drawn(text, false).includes('noon'));
    for (const cut of [12, 16, 19, 25, 40, text.length - 3]) {
        const html = drawn(text.slice(0, cut), true);
        assert.ok(!html.includes('scene') && !html.includes('Time') && !html.includes('Mara |'), `cut at ${cut}: ${html}`);
    }
    assert.equal(withoutScene('A <scenery> stands.'), 'A <scenery> stands.');
});

// ─── What is asked for ─────────────────────────────────────────────────────

test('what is asked for: all the usual fields until something is chosen; an empty list asks for none', () => {
    const all = normalizeFields(undefined);
    assert.deepEqual(all.scene.map(f => f.id), SCENE_FIELDS.map(f => f.id));
    assert.deepEqual(all.person.map(f => f.id), PERSON_FIELDS.map(f => f.id));
    assert.deepEqual(normalizeFields({ scene: [], person: [] }), { scene: [], person: [] });
    assert.deepEqual(normalizeFields({ scene: 'time' }).scene.map(f => f.id), SCENE_FIELDS.map(f => f.id), 'a list that is not a list was never chosen');
});

test('a field of the person\'s own, with or without what to put there; the saved list comes back the same', () => {
    const fields = normalizeFields({ scene: ['weather', 'Moon phase: new, waxing, full or waning', 'Tension', 'WEATHER', 7, '', '  moon   PHASE '], person: ['Thinks', 'Injuries'] });
    assert.deepEqual(fields.scene.map(f => [f.id, f.label, f.ask, f.own]), [
        ['weather', 'Weather', 'the weather right now', false],
        ['moon phase', 'Moon phase', 'new, waxing, full or waning', true],
        ['tension', 'Tension', '', true],
    ]);
    assert.deepEqual(fields.person.map(f => f.id), ['thinks', 'injuries']);
    assert.deepEqual(savedFields(fields.scene), ['weather', 'Moon phase: new, waxing, full or waning', 'Tension']);
    assert.deepEqual(normalizeFields({ scene: savedFields(fields.scene), person: savedFields(fields.person) }), fields);
});

test('a field\'s name can\'t break the block, and "Cast" is not a field', () => {
    const fields = normalizeFields({ scene: ['<b>Moon</b> | phase', 'Cast', 'Present', 'A'.repeat(200), '[x] {y}\nz'] });
    assert.deepEqual(fields.scene.map(f => f.label), ['b Moon /b phase', 'A'.repeat(32), 'x y z']);
    for (const f of fields.scene) assert.ok(!/[|<>:\n]/.test(f.label));
});

test('adding a field: the usual ones keep their usual order, the person\'s own follow; twice or too many is refused', () => {
    let scene = normalizeFields({ scene: ['place', 'Moon'] }).scene;
    scene = withField(scene, 'time', 'scene');
    assert.deepEqual(scene.map(f => f.id), ['time', 'place', 'moon']);
    scene = withField(scene, 'Tide: high or low', 'scene');
    assert.deepEqual(scene.map(f => f.id), ['time', 'place', 'moon', 'tide']);
    assert.equal(withField(scene, 'MOON', 'scene'), null);
    assert.equal(withField(scene, '  ', 'scene'), null);
    assert.equal(withField(scene, 'Location', 'scene') === null, false, 'another word for a usual field is a field of its own until that one is ticked');
    let many = [];
    for (let i = 0; i < MAX_SCENE_FIELDS; i++) many = withField(many, `Field ${i}`, 'scene');
    assert.equal(many.length, MAX_SCENE_FIELDS);
    assert.equal(withField(many, 'One more', 'scene'), null);
    let people = [];
    for (let i = 0; i < MAX_PERSON_FIELDS; i++) people = withField(people, `Detail ${i}`, 'person');
    assert.equal(withField(people, 'One more', 'person'), null);
});

test('a field finds its value under its own name or another word a model used for it', () => {
    const fields = normalizeFields({ scene: ['place', 'Moon phase'], person: ['doing', 'wearing'] });
    const facts = readScene(block('Location: The docks', 'MOON  PHASE: full', 'Cast:', '- Mara | Action: waiting | Outfit: grey coat')).facts;
    assert.equal(valueOf(facts, fields.scene[0]), 'The docks');
    assert.equal(valueOf(facts, fields.scene[1]), 'full');
    assert.equal(fieldKey(' Moon  PHASE: '), 'moon phase');
    const mara = readScene(block('Cast:', '- Mara | Action: waiting | Outfit: grey coat')).people[0];
    assert.deepEqual(shownOf(mara.details, fields.person).map(x => [x.field.label, x.value]), [['Doing', 'waiting'], ['Wearing', 'grey coat']]);
    assert.deepEqual(shownOf(null, fields.person), []);
});

// ─── What the narrator is told ─────────────────────────────────────────────

test('the words that ask: every chosen field on its own line, a line per character, none for the players', () => {
    const rule = sceneRule({ fields: normalizeFields({ scene: ['time', 'Moon phase: new or full'], person: ['mood', 'Injuries'] }), players: ['Jack', 'Eli'] });
    assert.match(rule, /<scene>\nTime: the time of day right now\nMoon phase: new or full\nCast:\n- Name \| Mood: one or two words \| Injuries: a few words\n<\/scene>/);
    assert.match(rule, /none to Jack or Eli/);
    assert.match(rule, /"Cast: none"/);
    assert.ok(!rule.includes('Weather'));
});

test('the words that ask, with nothing chosen about the characters: their names alone', () => {
    const rule = sceneRule({ fields: normalizeFields({ scene: [], person: [] }), players: ['Jack'] });
    assert.match(rule, /<scene>\nCast: Name; Name\n<\/scene>/);
    assert.match(rule, /Leave out Jack, and whoever has left/);
    const nobody = sceneRule({ fields: normalizeFields({ scene: [], person: [] }) });
    assert.match(nobody, /Leave out whoever has left/);
});

test('what the rule asks for is what the reader reads', () => {
    const fields = normalizeFields({ scene: ['time', 'place', 'Moon phase'], person: ['mood', 'thinks', 'Injuries'] });
    const shape = sceneRule({ fields, players: ['Jack'] }).match(/<scene>[\s\S]*<\/scene>/)[0];
    const scene = readScene(shape);
    assert.deepEqual(shownOf(scene.facts, fields.scene).map(x => x.field.id), ['time', 'place', 'moon phase']);
    assert.deepEqual(shownOf(scene.people[0].details, fields.person).map(x => x.field.id), ['mood', 'thinks', 'injuries']);
});

// ─── What is sent ──────────────────────────────────────────────────────────

test('only the newest block is sent: older replies go out without theirs, and the chat itself is not touched', () => {
    const first = { is_user: false, mes: `One.\n\n${block('Time: noon', 'Cast: Mara')}` };
    const mine = { is_user: true, mes: 'I wait.' };
    const second = { is_user: false, mes: `Two.\n\n${block('Time: one', 'Cast: Mara')}` };
    const third = { is_user: false, mes: 'Three, with no block.' };
    const chat = [first, mine, second, third];
    const sent = [...chat];
    assert.equal(trimScenes(sent), 1);
    assert.equal(sent[0].mes, 'One.');
    assert.notEqual(sent[0], first, 'a copy went out');
    assert.ok(first.mes.includes('<scene>'), 'the message itself still has its block');
    assert.equal(sent[1], mine);
    assert.equal(sent[2], second, 'the newest block stays where it is');
    assert.equal(sent[3], third);
});

test('with the tracker switched off, every block is taken out of what is sent', () => {
    const chat = [
        { is_user: false, mes: `One.\n${block('Time: noon', 'Cast: Mara')}` },
        { is_user: true, mes: 'I wait.' },
        { is_user: false, mes: `Two.\n\n${block('Time: one', 'Cast: Mara')}` },
    ];
    const sent = chat.map(m => m);
    assert.equal(trimScenes(sent, { keepNewest: false }), 2);
    assert.deepEqual(sent.map(m => m.mes), ['One.', 'I wait.', 'Two.']);
    assert.ok(chat[2].mes.includes('<scene>'), 'the chat itself keeps them');
});

test('nothing to take out: no blocks, one block, or something that is not a list', () => {
    const plain = [{ is_user: false, mes: 'One.' }, { is_user: true, mes: 'Two.' }];
    assert.equal(trimScenes(plain), 0);
    const one = [{ is_user: false, mes: `One. ${block('Cast: Mara')}` }];
    assert.equal(trimScenes(one), 0);
    assert.ok(one[0].mes.includes('<scene>'));
    assert.equal(trimScenes(null), 0);
    assert.equal(trimScenes([null, { mes: 5 }, {}]), 0);
});

test('a block the player typed never counts as the newest, and goes out of what is sent', () => {
    const sent = [{ is_user: false, mes: `One. ${block('Cast: Mara')}` }, { is_user: true, mes: `Mine. ${block('Cast: Everyone')}` }];
    assert.equal(trimScenes(sent), 1);
    assert.ok(sent[0].mes.includes('<scene>'));
    assert.equal(sent[1].mes, 'Mine.');
});
