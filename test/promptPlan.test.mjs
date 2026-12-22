/**
 * The space limits on registry text: sections and their shares
 * (src/promptSections.js), and the plan that keeps each section within
 * its room (src/promptPlan.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, LIMITED, normalizeLimits, withShare, totalShare, roomOf, sectionId, defaultShares, estimateTokens } from '../src/promptSections.js';
import { gather, makePlan, textsOf, cutToFit, MIN_CUT } from '../src/promptPlan.js';
import { REGISTRY, buildPrompts, clearedPrompts } from '../src/prompts.js';

const quiet = { error() {}, warn() {} };
/** One token a character: sizes that are easy to read in a test. */
const byLength = (text) => text.length;
const entry = (key, build, more = {}) => ({ key, label: key, where: 'prompt', depth: 0, build, ...more });
const planOf = (registry, room, sizeOf = byLength) => makePlan(gather({}, registry, quiet), { sizeOf, room });
const textOf = (plan, key) => plan.prompts.find(p => p.key === key).text;
const states = (plan) => plan.pieces.filter(p => !p.head).map(p => `${p.label || p.text}:${p.state}`);

test('sections: every one has a name, the limited ones a starting share, and they leave nearly half the context to the chat', () => {
    assert.deepEqual(SECTIONS.map(s => s.id), ['rules', 'setting', 'personality', 'relationships', 'canon', 'lorebooks', 'trackers', 'other']);
    for (const s of SECTIONS) assert.ok(s.name && s.about, s.id);
    assert.deepEqual(LIMITED.map(s => s.id), ['setting', 'personality', 'relationships', 'canon', 'lorebooks', 'trackers', 'other'], 'the narrator\'s rules are always sent whole');
    assert.deepEqual(defaultShares(), { setting: 10, personality: 8, relationships: 7, canon: 10, lorebooks: 10, trackers: 7, other: 3 });
    assert.equal(totalShare(undefined), 55);
    assert.equal(sectionId('weather'), 'other', 'a kind nobody listed counts as everything else');
    assert.equal(sectionId('trackers'), 'trackers', 'items and quests have a share of their own');
    assert.equal(sectionId('canon'), 'canon');
});

test('limits: a saved setting is read safely, and a share stays a whole number from 0 to 90', () => {
    assert.deepEqual(normalizeLimits(null), { on: true, shares: defaultShares() });
    assert.deepEqual(normalizeLimits({ on: false, shares: { canon: 22.6, lorebooks: 'lots', setting: -4, other: 400, rules: 3 } }),
        { on: false, shares: { ...defaultShares(), canon: 23, setting: 0, other: 90 } });
    assert.equal(withShare(null, 'canon', 15).shares.canon, 15);
    assert.equal(withShare(null, 'canon', 'x').shares.canon, 10, 'something that is not a number changes nothing');
    assert.deepEqual(withShare(null, 'rules', 15), normalizeLimits(null), 'the rules have no share to set');
    assert.deepEqual(withShare(null, 'nope', 15), normalizeLimits(null));
});

test('limits: room is the share of the context, and there is none to keep to when they are off or the context is not known', () => {
    const room = roomOf(null, 60000);
    assert.equal(room.rules, Infinity);
    assert.equal(room.setting, 6000);
    assert.equal(room.personality, 4800);
    assert.equal(room.relationships, 4200);
    assert.equal(room.trackers, 4200);
    assert.equal(room.other, 1800);
    assert.equal(roomOf({ on: false }, 60000).canon, Infinity);
    assert.equal(roomOf(null, 0).canon, Infinity);
    assert.equal(roomOf(null, NaN).canon, Infinity);
    assert.equal(roomOf({ shares: { canon: 0 } }, 60000).canon, 0, 'a share of nothing sends nothing');
    assert.equal(estimateTokens('x'.repeat(335)), 100);
});

test('plan: a plain string is one piece in the entry\'s own section, and empty text is no piece', () => {
    const plan = planOf([entry('a', () => 'Hello there.', { section: 'canon' }), entry('b', () => '   '), entry('c', () => ['', { text: 'Loose.' }, null, { text: 42 }])], {});
    assert.deepEqual(plan.prompts.map(p => p.text), ['Hello there.', '', 'Loose.']);
    assert.deepEqual(plan.pieces.map(p => [p.key, p.section, p.state]), [['a', 'canon', 'sent'], ['c', 'other', 'sent']]);
    assert.deepEqual(textsOf(gather({}, [entry('a', () => ['One.', 'One.', 'Two.'])], quiet)), ['One.', 'Two.']);
});

test('plan: an entry that throws adds nothing and the others still go out', () => {
    const plan = planOf([entry('bad', () => { throw new Error('no'); }), entry('good', () => 'Still here.')], {});
    assert.deepEqual(plan.prompts.map(p => p.text), ['', 'Still here.']);
});

test('plan: pieces of one group are joined by a line break, groups by a blank line', () => {
    const plan = planOf([entry('cast', () => [
        { text: 'Characters in the scene:', head: true },
        { text: 'Mara (she/her)', head: true, group: 'mara' },
        { text: 'Dry, exact.', group: 'mara', section: 'personality' },
        { text: 'Owes Jack a favour.', group: 'mara', section: 'relationships' },
        { text: 'Rook (he/him)', head: true, group: 'rook' },
        { text: 'Counts twice.', group: 'rook', section: 'personality' },
    ])], {});
    assert.equal(textOf(plan, 'cast'), 'Characters in the scene:\n\nMara (she/her)\nDry, exact.\nOwes Jack a favour.\n\nRook (he/him)\nCounts twice.');
});

test('plan: a section keeps what fits, in order; what is over is left out from the end, and a heading goes with the last thing under it', () => {
    const cast = entry('cast', () => [
        { text: 'Mara', head: true, group: 'mara' },
        { text: 'P'.repeat(40), group: 'mara', section: 'personality', label: 'Mara personality' },
        { text: 'R'.repeat(40), group: 'mara', section: 'relationships', label: 'Mara ties' },
        { text: 'Rook', head: true, group: 'rook' },
        { text: 'Q'.repeat(40), group: 'rook', section: 'personality', label: 'Rook personality' },
        { text: 'S'.repeat(40), group: 'rook', section: 'relationships', label: 'Rook ties' },
        { text: 'Sable', head: true, group: 'sable' },
        { text: 'T'.repeat(40), group: 'sable', section: 'personality', label: 'Sable personality' },
    ], { section: 'personality' });
    // personality has room for two characters' worth (each 40, and the first of a group pays for its heading); relationships for both
    const plan = planOf([cast], { personality: 90, relationships: 200 });
    assert.deepEqual(states(plan), ['Mara personality:sent', 'Mara ties:sent', 'Rook personality:sent', 'Rook ties:sent', 'Sable personality:out']);
    assert.equal(textOf(plan, 'cast'), `Mara\n${'P'.repeat(40)}\n${'R'.repeat(40)}\n\nRook\n${'Q'.repeat(40)}\n${'S'.repeat(40)}`, 'Sable has nothing left, so her heading goes too');
    const personality = plan.sections.find(s => s.id === 'personality');
    assert.deepEqual([personality.room, personality.used, personality.sent, personality.out], [90, 88, 2, 1], 'the headings count towards the section that first needed them');
    assert.equal(plan.sections.find(s => s.id === 'relationships').used, 80);
    assert.equal(plan.sections.find(s => s.id === 'rules').room, null, 'no room given: no limit');

    // with no room for personality at all, the characters are still named for their ties
    const ties = planOf([cast], { personality: 0 });
    assert.equal(textOf(ties, 'cast'), `Mara\n${'R'.repeat(40)}\n\nRook\n${'S'.repeat(40)}`);
});

test('plan: the first piece that does not fit is cut at the end of a sentence, and everything after it in that section is left out', () => {
    const long = `${'One two three four five. '.repeat(10)}`.trim();    // 249 characters, a sentence every 25
    const plan = planOf([entry('a', () => [{ text: long, label: 'long' }, { text: 'Tiny.', label: 'tiny' }], { section: 'canon' })], { canon: 130 });
    const [cut, tiny] = plan.pieces;
    assert.equal(cut.state, 'cut');
    assert.ok(cut.text.endsWith('five.') && cut.text.length <= 130 && cut.text.length >= MIN_CUT, cut.text);
    assert.equal(cut.full, long, 'the whole text is kept for the viewer');
    assert.ok(cut.size <= 130);
    assert.equal(tiny.state, 'out', 'nothing jumps the queue once the section is full');
    assert.equal(textOf(plan, 'a'), cut.text);
    assert.equal(plan.sections.find(s => s.id === 'canon').cut, 1);
});

test('plan: a cut ends at a line when there is one, never inside a sentence, and too small a cut is not sent', () => {
    const lines = Array.from({ length: 12 }, (_, i) => `Fact ${i + 1}: the vault under the old bank is flooded`).join('\n');
    const cut = cutToFit(lines, lines.length, 300);
    assert.ok(cut && cut.text.length <= 300);
    assert.ok(lines.startsWith(cut.text) && lines[cut.text.length] === '\n', 'it stops at the end of a line');
    assert.equal(cutToFit('Short text.', 11, 5), null);
    assert.equal(cutToFit(lines, lines.length, 40), null, 'less than a line or two is not worth sending');
    assert.equal(cutToFit(lines, lines.length, lines.length + 5), null, 'what fits is not cut');
    const words = 'word '.repeat(100).trim();
    const byWord = cutToFit(words, words.length, 200);
    assert.ok(byWord.text.endsWith('word') && !byWord.text.endsWith(' '), 'with no sentence to end at, it ends at a word');

    const whole = planOf([entry('a', () => [{ text: lines, whole: true, label: 'all or nothing' }], { section: 'canon' })], { canon: 300 });
    assert.deepEqual(states(whole), ['all or nothing:out'], 'a piece marked whole is never cut');
});

test('plan: rank decides what goes first when a section is over, whatever order the text reads in', () => {
    const reg = [entry('a', () => [
        { text: 'W'.repeat(50), rank: 3, label: 'world' },
        { text: 'C'.repeat(50), rank: 2, label: 'campaign' },
        { text: 'S'.repeat(50), rank: 1, label: 'story' },
        { text: 'P'.repeat(50), label: 'player', whole: true },
    ], { section: 'setting' })];
    const plan = planOf(reg, { setting: 110 });
    assert.deepEqual(states(plan), ['world:out', 'campaign:out', 'story:sent', 'player:sent']);
    assert.equal(textOf(plan, 'a'), `${'S'.repeat(50)}\n\n${'P'.repeat(50)}`, 'what is kept still reads in the order it was listed');
});

test('the registry: the narrator\'s task and the speaking rules are always sent; the setting gives up its broadest description first', () => {
    const play = {
        world: { id: 'w_1', name: 'Night City', about: 'W'.repeat(400) },
        campaign: { id: 'c_1', name: 'Escrow', about: 'C'.repeat(400) },
        story: { id: 's_1', name: 'Jack', about: 'S'.repeat(400), chapters: [] },
        chapter: { id: 'ch_1', title: 'The deal' },
        players: [{ id: 'char_1', name: 'Jack', pronouns: 'he/him', description: 'A courier.' }],
        marking: 'names', present: [],
    };
    const whole = buildPrompts(play);
    assert.deepEqual(whole.map(p => p.key), ['dwe-narrator', 'dwe-carried', 'dwe-speech', 'dwe-speech-again', 'dwe-here', 'dwe-arrivals', 'dwe-cast', 'dwe-player-past', 'dwe-item-rules', 'dwe-items', 'dwe-quest-rules', 'dwe-quests', 'dwe-quest-cut', 'dwe-dice-rules', 'dwe-dice-verdict']);
    assert.match(whole[0].text, /^You are the narrator[^\n]+\n\nWorld: Night City\nW{400}\nCampaign: Escrow\nC{400}\nStory: Jack\nS{400}\nChapter: The deal\n\nPlayer characters, played by the user:\n- Jack \(he\/him\): A courier\.$/);
    assert.ok(clearedPrompts().length === whole.length && clearedPrompts().every(p => p.text === ''), 'every entry is cleared');

    const tight = makePlan(gather(play, REGISTRY, quiet), { sizeOf: byLength, room: { setting: 600, rules: Infinity } });
    const narrator = tight.prompts[0].text;
    assert.match(narrator, /^You are the narrator/, 'the task is a rule: always there');
    assert.match(narrator, /World: Night City\nCampaign: Escrow\nStory: Jack\nS{400}\nChapter: The deal/, 'every name stays; the story\'s description outlasts the campaign\'s and the world\'s');
    assert.ok(!narrator.includes('WWWW') && !narrator.includes('CCCC'));
    assert.match(narrator, /- Jack \(he\/him\): A courier\./);
    assert.equal(tight.prompts[1].text, whole[1].text, 'the speaking rules are never cut');
    assert.ok(tight.sections.find(s => s.id === 'setting').used <= 600);
});

test('the registry: the cast\'s notes are a piece for each part of each character; the one named longest ago goes first, and the opening lines never stand alone', () => {
    const who = (id, name, personality, quotes = []) => ({ id, name, pronouns: '', personality, quotes });
    const play = {
        world: { id: 'w_1', name: 'Night City', about: '' }, campaign: { id: 'c_1', name: 'Escrow', about: '' }, story: { id: 's_1', name: 'Jack', about: '', chapters: [] },
        chapter: { id: 'ch_1', title: 'The deal' }, players: [], marking: 'names', present: [], turn: 0,
        scene: [who('char_mara0001', 'Mara', `Dry. ${'M'.repeat(200)}`, ['You are late.']), who('char_rook0001', 'Rook', `Loud. ${'R'.repeat(200)}`)],
    };
    const gathered = gather(play, REGISTRY, quiet);
    const cast = gathered.find(e => e.key === 'dwe-cast').pieces;
    assert.deepEqual(cast.map(p => [p.head, p.section, p.group, p.label]), [
        [true, 'rules', '', 'About these notes'],
        [true, 'personality', 'char_mara0001', 'Mara'],
        [false, 'personality', 'char_mara0001', 'Mara: personality'],
        [false, 'personality', 'char_mara0001', 'Mara: quotes'],
        [true, 'personality', 'char_rook0001', 'Rook'],
        [false, 'personality', 'char_rook0001', 'Rook: personality'],
    ]);
    const textOfCast = (plan) => plan.prompts.find(p => p.key === 'dwe-cast').text;
    const whole = makePlan(gathered, { sizeOf: byLength });
    assert.match(textOfCast(whole), /^Notes on characters[^\n]+\n\nMara\nPersonality: Dry\. M{200}\nThings Mara would say:\n- "You are late\."\n\nRook\nPersonality: Loud\. R{200}$/);

    const about = cast[0].text.length;
    const mara = cast.filter(p => p.group === 'char_mara0001').reduce((n, p) => n + p.text.length, 0);
    const rulesBefore = makePlan(gathered, { sizeOf: byLength, room: { personality: 0 } }).sections.find(s => s.id === 'rules').used;
    const tight = makePlan(gathered, { sizeOf: byLength, room: { personality: mara + 40 } });
    assert.match(textOfCast(tight), /^Notes on characters[^\n]+\n\nMara\nPersonality: Dry\./);
    assert.ok(!textOfCast(tight).includes('Rook'), 'no room for Rook: neither his notes nor his name are written');
    assert.equal(tight.sections.find(s => s.id === 'personality').out, 1);
    assert.equal(tight.sections.find(s => s.id === 'personality').used, mara, 'a character\'s name is paid for from the share its notes are in');
    assert.equal(tight.sections.find(s => s.id === 'rules').used, rulesBefore + about, 'the opening lines are a rule: they take nothing from the share');

    const none = makePlan(gathered, { sizeOf: byLength, room: { personality: 0 } });
    assert.equal(textOfCast(none), '', 'nothing about anyone fits: the opening lines are not sent by themselves');
});

test('cutting: an item of a list is sent whole or not at all', () => {
    const quotes = ['Things Mara would say:', '- "You are late. Again."', '- "I do trades, not favours."', '- "Money first. Feelings never."', '- *not looking up* "Sit. Do not touch anything."', '- "Nobody is late twice."'].join('\n');
    const cut = cutToFit(quotes, quotes.length, 140);
    assert.equal(cut.text, quotes.split('\n').slice(0, 4).join('\n'), 'the cut fell inside the fourth quote, after "Sit.": that quote is left out whole');
    const prose = `${'Mara keeps her word. '.repeat(6)}\n- one last thing she said. And then another thing after it. And one more for luck.`;
    assert.ok(cutToFit(prose, prose.length, 100).text.endsWith('word.'), 'ordinary sentences are still cut at a full stop');
});

