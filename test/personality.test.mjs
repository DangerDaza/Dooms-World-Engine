/**
 * A character's personality and quotes: how they are kept, the Personality
 * tab, the Settings section, and what the narrator is told from them.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/personality.js';
import * as L from '../src/library.js';
import { renderPersonality, personalitySetting } from '../src/personalityScreens.js';
import { renderScreen } from '../src/screens.js';
import { renderSettings } from '../src/settingsScreens.js';

const IN_NARRATOR = { route: { level: 'settings', section: 'narrator' } };    // the section of Settings these are in (src/settingsSections.js)
import { makeSettings } from '../src/settings.js';
import { makeWorkshop } from '../src/workshop.js';
import { makeLibraryStore, makeMemoryDisk } from '../src/store.js';
import { readDes, importInto } from '../src/desImport.js';
import { CAST_PARTS, CAST_MAX, castPieces, castText, characterText, piecesText } from '../src/castPrompt.js';
import { buildPrompts, REGISTRY } from '../src/prompts.js';

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const count = (text, re) => (text.match(re) || []).length;

test('quotes are kept one to a line, none empty, none twice; a personality keeps its line ends', () => {
    assert.deepEqual(P.normalizeQuotes(['  "You\'re late."  ', '', 'I do\n trades,   not favours.', '"you\'re LATE."', 7, null]), ['"You\'re late."', 'I do trades, not favours.']);
    assert.equal(P.normalizeQuotes(Array.from({ length: 60 }, (_, i) => `Line ${i}`)).length, P.MAX_QUOTES);
    assert.equal(P.normalizeQuotes(['x'.repeat(900)])[0].length, P.MAX_QUOTE);
    assert.deepEqual(P.normalizeQuotes('not a list'), []);
    assert.equal(P.normalizePersonality('  Dry.\r\nGuarded.  '), 'Dry.\nGuarded.');
    assert.equal(P.normalizePersonality('x'.repeat(5000)).length, P.MAX_PERSONALITY);
    assert.equal(P.normalizePersonality(null), '');
    assert.deepEqual(P.quotesFromLines('- "Yeah."\n\n* Not my problem.\n• "Pay up."\nA-plus work, kid.'), ['"Yeah."', 'Not my problem.', '"Pay up."', 'A-plus work, kid.'], 'a bullet is dropped, a dash inside a line is not');
});

test('a character keeps a personality and quotes; an older record\'s example lines are read as its quotes', () => {
    const r = L.addCharacter(L.emptyLibrary(), { name: 'Mara', kind: 'npc' }, 1, rnd);
    assert.deepEqual([r.character.personality, r.character.quotes], ['', []]);
    const lib = L.updateCharacter(r.library, r.character.id, { personality: ' Dry and guarded. ', quotes: ['"You\'re late."', '  ', '"You\'re late."', 'Trades, not favours.'] }, 2);
    const c = lib.characters[0];
    assert.equal(c.personality, 'Dry and guarded.');
    assert.deepEqual(c.quotes, ['"You\'re late."', 'Trades, not favours.']);
    assert.ok(!('dialogue' in c), 'example lines have one home now');
    assert.deepEqual(L.normalizeLibrary(JSON.parse(JSON.stringify(lib))), lib, 'and it survives a save');

    const older = L.normalizeCharacter({ id: 'char_old0000001', name: 'Rook', dialogue: '"Traffic. You know how it is."\n"Not my circus."' });
    assert.deepEqual(older.quotes, ['"Traffic. You know how it is."', '"Not my circus."']);
    const emptied = L.normalizeCharacter({ id: 'char_old0000001', name: 'Rook', dialogue: '"Traffic."', quotes: [] });
    assert.deepEqual(emptied.quotes, [], 'once a record has quotes of its own, even none, the older lines are not read again');
    assert.deepEqual(L.updateCharacter({ v: 1, characters: [older], attributes: [] }, older.id, { name: 'Rook Vale' }, 3).characters[0].quotes, older.quotes, 'a change elsewhere on the sheet leaves them be');
});

test('the import from DES brings example lines over as quotes', () => {
    const found = readDes({
        userCharacters: {},
        characterInjection: { Mara: { description: 'A fixer.', dialogue: '"You\'re late."\n"I don\'t do favours."' } },
        npcAvatars: {},
    });
    const { added } = importInto(L.emptyLibrary(), found, 5, rnd);
    assert.deepEqual(added.map(c => [c.name, c.quotes]), [['Mara', ['"You\'re late."', '"I don\'t do favours."']]]);
});

test('quotes take turns: all of them when few, else the next handful each turn, the same turn always the same', () => {
    const nine = Array.from({ length: 9 }, (_, i) => `q${i + 1}`);
    assert.deepEqual(P.pickQuotes(['a', 'b'], 5, 3), ['a', 'b']);
    assert.deepEqual(P.pickQuotes(nine, 5, 0), ['q1', 'q2', 'q3', 'q4', 'q5']);
    assert.deepEqual(P.pickQuotes(nine, 5, 1), ['q6', 'q7', 'q8', 'q9', 'q1']);
    assert.deepEqual(P.pickQuotes(nine, 5, 1), P.pickQuotes(nine, 5, 1));
    for (const [n, k] of [[9, 5], [10, 5], [7, 1], [8, 2], [40, 12], [6, 4]]) {
        const list = Array.from({ length: n }, (_, i) => i);
        const heard = new Set();
        for (let turn = 0; turn < n; turn++) for (const q of P.pickQuotes(list, k, turn)) heard.add(q);
        assert.equal(heard.size, n, `${n} quotes, ${k} at a time: every one gets its turn`);
        assert.equal(new Set(P.pickQuotes(list, k, 3)).size, k, 'and none goes twice in one reply');
    }
    assert.deepEqual(P.pickQuotes(nine, 0, 0), []);
    assert.deepEqual(P.pickQuotes(null, 5, 0), []);
    assert.equal(P.quoted('You\'re late.'), '"You\'re late."');
    assert.equal(P.quoted('"You\'re late."'), '"You\'re late."', 'not quoted twice');
    assert.equal(P.quoted('*sighs* “Fine.”'), '*sighs* “Fine.”', 'an action around the words is left as typed');
});

test('the sending choices: on with five quotes to start, kept within their limits', () => {
    assert.deepEqual(P.normalizeSending(undefined), { on: true, quotes: 5 });
    assert.deepEqual(P.normalizeSending({ on: false, quotes: 99 }), { on: false, quotes: P.MAX_QUOTES_SENT });
    assert.deepEqual(P.normalizeSending({ quotes: 0 }), { on: true, quotes: P.MIN_QUOTES_SENT });
    assert.deepEqual(P.normalizeSending({ quotes: 'many' }), { on: true, quotes: 5 });
    let saved;
    const sending = P.makePersonalitySending({ prefs: { get: () => saved, set: (v) => { saved = v; } } });
    assert.deepEqual(sending.view(), { on: true, quotes: 5, least: 1, most: 12 });
    assert.equal(sending.nudge(1), 6);
    assert.equal(sending.nudge(-1), 5);
    for (let i = 0; i < 20; i++) sending.nudge(-1);
    assert.equal(sending.get().quotes, 1);
    for (let i = 0; i < 20; i++) sending.nudge(1);
    assert.equal(sending.get().quotes, 12);
    sending.setOn(false);
    assert.deepEqual(saved, { on: false, quotes: 12 });
});

// ─── What the narrator is told ─────────────────────────────────────────────

const mara = L.normalizeCharacter({ id: 'char_mara000001', name: 'Mara Voss', pronouns: 'she/her', personality: 'Dry and guarded.\n\nLoyal once won over.', quotes: ['You\'re late. Again.', '"I do trades."'] });
const rook = L.normalizeCharacter({ id: 'char_rook000001', name: 'Rook', quotes: Array.from({ length: 8 }, (_, i) => `Line ${i + 1}.`) });
const blank = L.normalizeCharacter({ id: 'char_blank00001', name: 'Guard' });

test('each character in the scene gets one block: name, personality, quotes; nothing written, no block', () => {
    const text = castText({ scene: [mara, blank, rook], turn: 0 });
    assert.equal(text, [
        'Notes on characters who have come up in the story just now. Being listed here does not mean a character is present. Whenever one of them speaks or acts, keep them true to their notes. The quotes are examples of a character\'s voice, not lines to reuse: write new lines that sound like them.',
        '',
        'Mara Voss (she/her)',
        'Personality: Dry and guarded.',
        'Loyal once won over.',
        'Things Mara Voss would say:',
        '- "You\'re late. Again."',
        '- "I do trades."',
        '',
        'Rook',
        'Things Rook would say:',
        '- "Line 1."', '- "Line 2."', '- "Line 3."', '- "Line 4."', '- "Line 5."',
    ].join('\n'));
    assert.ok(!text.includes('Guard'));
    assert.equal(castText({ scene: [blank] }), '', 'nobody with anything written: no text at all');
    assert.equal(castText({ scene: [] }), '');
    assert.equal(castText(null), '');
    assert.equal(castText({ world: {}, players: [] }), '', 'a chapter in play from before there was a scene');

    const personalityOnly = castText({ scene: [{ ...mara, quotes: [] }] });
    assert.ok(!personalityOnly.includes('The quotes are examples'), 'the line about quotes is only said when there are quotes');
    assert.match(personalityOnly, /Mara Voss \(she\/her\)\nPersonality: Dry and guarded\./);
});

test('the choices apply: how many quotes, whose turn, and nothing when switched off', () => {
    assert.equal(count(castText({ scene: [rook], personality: { quotes: 2 } }), /^- /gm), 2);
    assert.match(castText({ scene: [rook], personality: { quotes: 3 }, turn: 1 }), /- "Line 4\."\n- "Line 5\."\n- "Line 6\."$/);
    assert.equal(castText({ scene: [mara, rook], personality: { on: false } }), '');
    assert.equal(characterText(mara, { personality: { on: true, quotes: 1 }, turn: 0 }), 'Mara Voss (she/her)\nPersonality: Dry and guarded.\nLoyal once won over.\nThings Mara Voss would say:\n- "You\'re late. Again."');
    assert.equal(characterText(blank), '');
});

test('no more than a handful of characters, the most recently named first', () => {
    const crowd = Array.from({ length: 12 }, (_, i) => L.normalizeCharacter({ id: `char_crowd${String(i).padStart(5, '0')}`, name: `Person ${i + 1}`, personality: 'Loud.' }));
    const text = castText({ scene: [blank, ...crowd] });
    assert.equal(count(text, /^Person \d+$/gm), CAST_MAX);
    assert.match(text, /Person 1\n/);
    assert.ok(!text.includes(`Person ${CAST_MAX + 1}\n`), 'someone with nothing written does not take a place');
    assert.equal(count(castText({ scene: crowd }, { max: 2 }), /^Person \d+$/gm), 2);
});

test('the text is made of pieces that can be measured and cut from the end, and other kinds of fact join as parts', () => {
    const pieces = castPieces({ scene: [mara, rook], turn: 0 });
    assert.deepEqual(pieces.map(p => [p.head ? 'head' : p.section, p.group, p.label]), [
        ['rules', 'about', 'About these notes'],
        ['head', mara.id, 'Mara Voss'], ['personality', mara.id, 'Mara Voss'], ['personality', mara.id, 'Mara Voss'],
        ['head', rook.id, 'Rook'], ['personality', rook.id, 'Rook'],
    ]);
    assert.equal(piecesText(pieces), castText({ scene: [mara, rook], turn: 0 }));
    assert.ok(!piecesText(pieces.slice(0, 5)).includes('Rook'), 'a heading with nothing left under it is not written');
    assert.equal(piecesText([]), '');
    assert.deepEqual(castPieces({ scene: [blank] }), []);

    const memory = { key: 'recall', section: 'canon', rule: 'What a character remembers is true.', build: (c, play) => (play.recall.get(c.id) || '') };
    const withMemory = castText({ scene: [mara, blank], recall: new Map([[blank.id, 'Remembers: Jack owes him.'], [mara.id, 'Remembers: the docks job.']]) }, { parts: [...CAST_PARTS, memory] });
    assert.match(withMemory, /keep them true to their notes\. The quotes are examples[^\n]*\. What a character remembers is true\.\n/);
    assert.match(withMemory, /- "I do trades\."\nRemembers: the docks job\.\n\nGuard\nRemembers: Jack owes him\.$/, 'a new part is written under the same heading, and gives a block to someone who had none');
    assert.deepEqual(CAST_PARTS.map(p => [p.key, p.section]), [['personality', 'personality'], ['quotes', 'personality'], ['relationships', 'relationships'], ['past', 'relationships']]);
});

test('the registry sends it inside the chat, a few messages from the end, and clears it with the rest', () => {
    const entry = REGISTRY.find(e => e.key === 'dwe-cast');
    assert.deepEqual([entry.where, entry.depth, entry.label], ['chat', 4, 'The cast in the scene']);
    const play = { world: { name: 'W' }, campaign: { name: 'C' }, story: { name: 'S' }, chapter: { title: 'One' }, players: [], scene: [mara], turn: 0 };
    const built = buildPrompts(play).find(p => p.key === 'dwe-cast');
    assert.equal(built.text, castText(play));
    assert.match(built.text, /Mara Voss \(she\/her\)/);
    assert.equal(buildPrompts(null).find(p => p.key === 'dwe-cast').text, '');
    assert.equal(buildPrompts({ ...play, scene: [] }).find(p => p.key === 'dwe-cast').text, '', 'nobody in the scene: the entry is written empty, which takes it out of the prompt');
});

// ─── The Personality tab ───────────────────────────────────────────────────

const libraryOf = (...characters) => ({ v: 1, characters, attributes: [] });
const tab = (c, ui = {}, settings = null) => renderScreen({ level: 'character', characterId: c.id, tab: 'personality' }, { library: libraryOf(c), ui, settings });

test('the Personality tab: a description, a box for each quote, and what the narrator is told', () => {
    const html = tab(mara);
    assert.match(html, /dwe-tab-here[^>]*>Personality/);
    assert.match(html, /<form class="dwe-sheet" data-action="personality-save" data-id="char_mara000001">/);
    assert.match(html, /<textarea[^>]*name="personality"[^>]*>Dry and guarded\.\n\nLoyal once won over\.<\/textarea>/);
    assert.equal(count(html, /<textarea[^>]*name="quote"/g), 3, 'her two quotes and one empty box to type the next in');
    assert.match(html, /aria-label="Quote 1"[^>]*>You&#39;re late\. Again\.<\/textarea>/);
    assert.match(html, /data-action="quote-remove" data-id="char_mara000001" data-index="1"[^>]*aria-label="Remove quote 2"/);
    assert.match(html, /data-action="quote-add" data-id="char_mara000001">\+ Another quote/);
    assert.match(html, /What the narrator is told<\/h2><p class="dwe-about-text">Mara Voss \(she\/her\)\nPersonality: Dry and guarded\.\nLoyal once won over\.\nThings Mara Voss would say:\n- &quot;You&#39;re late\. Again\.&quot;\n- &quot;I do trades\.&quot;<\/p>/);
    assert.match(html, /Sent with each reply while Mara Voss is in the scene/);
    assert.ok(!html.includes('Not saved yet'));

    const empty = tab(blank);
    assert.equal(count(empty, /<textarea[^>]*name="quote"/g), 3, 'a few empty boxes to start with');
    assert.match(empty, /Nothing yet\. Write a personality or a quote/);

    const many = tab(rook, {}, { personality: { on: true, quotes: 3 } });
    assert.match(many, /Up to 3 go out with each reply/);
    assert.match(many, /Rook has 8 quotes\. 3 go out each time/);
    assert.equal(count(many.split('What the narrator is told')[1], /^- /gm), 3);
    assert.match(tab(mara, {}, { personality: { on: false, quotes: 5 } }), /Nothing: sending personalities is switched off in Settings\./);

    const hostile = tab(L.normalizeCharacter({ id: 'char_x000000001', name: '<b>Eve</b>', personality: '</textarea><script>1</script>', quotes: ['"><img src=x>'] }));
    assert.ok(!hostile.includes('<script>') && !hostile.includes('<img') && !hostile.includes('<b>Eve'), 'what was typed is only ever text');
});

test('boxes added or taken away are drawn as typed, and say they are not saved yet', () => {
    const draft = { id: mara.id, personality: 'Typed but not saved.', quotes: ['You\'re late. Again.', 'A new one', ''], focus: 2 };
    const html = tab(mara, { persona: draft });
    assert.match(html, /name="personality"[^>]*>Typed but not saved\.<\/textarea>/);
    assert.equal(count(html, /<textarea[^>]*name="quote"/g), 3);
    assert.match(html, /aria-label="Quote 3"[^>]* autofocus><\/textarea>/, 'the new box is the one to type in');
    assert.match(html, /Not saved yet/);
    assert.match(html, /What the narrator is told<\/h2><p class="dwe-about-text">Mara Voss \(she\/her\)\nPersonality: Dry and guarded\./, 'what is told is what is saved');
    assert.equal(count(tab(mara, { persona: { ...draft, quotes: [], focus: null } }), /<textarea[^>]*name="quote"/g), 1, 'the last box taken away leaves one to type in');
    assert.equal(count(tab(mara, { persona: { ...draft, id: 'char_other00001' } }), /<textarea[^>]*name="quote"/g), 3, 'another character\'s boxes are not shown here');
    const full = tab(mara, { persona: { ...draft, quotes: Array(P.MAX_QUOTES).fill('x'), focus: null } });
    assert.match(full, /data-action="quote-add"[^>]* disabled>40 quotes is the most a character keeps/);
    assert.ok(!tab(mara).includes('name="dialogue"') && !renderScreen({ level: 'character', characterId: mara.id }, { library: libraryOf(mara) }).includes('name="dialogue"'), 'the Identity tab no longer has a box for example lines');
});

/** A form as the page would hand it over: fields by name, some more than once. */
class FakeForm { constructor(fields) { this.fields = fields; } }
function withFormData(fn) {
    const real = globalThis.FormData;
    globalThis.FormData = class { constructor(form) { this.f = form.fields; } get(k) { const v = this.f[k]; return Array.isArray(v) ? (v[0] ?? null) : (v ?? null); } getAll(k) { const v = this.f[k]; return v == null ? [] : Array.isArray(v) ? v : [v]; } };
    return Promise.resolve(fn()).finally(() => { globalThis.FormData = real; });
}

async function workshopWith(character, { failSave = false } = {}) {
    const characters = makeLibraryStore(makeMemoryDisk());
    let library = await characters.save(libraryOf(character));
    if (failSave) characters.save = async () => { throw new Error('disk full'); };
    let ui = {};
    const host = {
        library: () => library,
        setLibrary(next) { library = next; },
        setUi(patch) { ui = { ...ui, ...patch }; },
        draw() {},
        async change(fn) { try { await fn(); ui = {}; return true; } catch { ui = { error: 'That change could not be saved. Nothing was lost; try again.' }; return false; } },
        go() {},
        route: () => ({ level: 'character', characterId: character.id, tab: 'personality' }),
    };
    const workshop = makeWorkshop(host, { characters, readPicture: async () => ({}), now: () => 9, log: { warn() {}, error() {} } });
    return { workshop, characters, ui: () => ui, library: () => library };
}

test('Save writes the description and the quotes typed; adding and removing a box saves nothing', () => withFormData(async () => {
    const t = await workshopWith(mara);
    const form = new FakeForm({ personality: 'Sharper now.', quote: ['You\'re late. Again.', '', '  New line.  ', 'new line.'] });
    const button = (action, index) => ({ dataset: { id: mara.id, index: String(index ?? '') }, closest: () => form, action });

    assert.equal(t.workshop.click('quote-add', button('quote-add')), true);
    assert.deepEqual(t.ui().persona, { id: mara.id, personality: 'Sharper now.', quotes: ['You\'re late. Again.', '', '  New line.  ', 'new line.', ''], focus: 4 });
    assert.equal(t.workshop.click('quote-remove', button('quote-remove', 0)), true);
    assert.deepEqual(t.ui().persona.quotes, ['', '  New line.  ', 'new line.'], 'the box asked for goes, the rest stay as typed');
    assert.equal(t.ui().persona.focus, null);
    assert.deepEqual((await t.characters.load()).characters[0].quotes, mara.quotes, 'nothing saved yet');

    assert.equal(t.workshop.submit('personality-save', Object.assign(form, { dataset: { id: mara.id } })), true);
    await new Promise(r => setTimeout(r, 0));
    const saved = (await t.characters.load()).characters[0];
    assert.equal(saved.personality, 'Sharper now.');
    assert.deepEqual(saved.quotes, ['You\'re late. Again.', 'New line.']);
    assert.equal(saved.updatedAt, 9);
    assert.equal(saved.name, 'Mara Voss', 'nothing else on the sheet is touched');
    assert.equal(t.ui().saved, true);
    assert.ok(!t.ui().persona, 'and the boxes are the saved ones again');
}));

test('a save that fails keeps what was typed in the boxes', () => withFormData(async () => {
    const t = await workshopWith(mara, { failSave: true });
    const form = Object.assign(new FakeForm({ personality: 'Typed.', quote: ['One', 'Two'] }), { dataset: { id: mara.id } });
    t.workshop.submit('personality-save', form);
    await new Promise(r => setTimeout(r, 0));
    assert.match(t.ui().error, /could not be saved/);
    assert.deepEqual(t.ui().persona, { id: mara.id, personality: 'Typed.', quotes: ['One', 'Two'], focus: null });
}));

test('at most 40 quote boxes', () => withFormData(async () => {
    const t = await workshopWith(mara);
    const form = new FakeForm({ personality: '', quote: Array(P.MAX_QUOTES).fill('x') });
    t.workshop.click('quote-add', { dataset: { id: mara.id }, closest: () => form });
    assert.equal(t.ui().persona.quotes.length, P.MAX_QUOTES);
}));

// ─── Settings ──────────────────────────────────────────────────────────────

test('Settings: a section that says how personalities stand, with its switch and the number of quotes', () => {
    const on = personalitySetting({ on: true, quotes: 5, least: 1, most: 12 });
    assert.match(on, /<h2 class="dwe-h2">Personalities<\/h2>/);
    assert.match(on, /dwe-setting-good[^>]*>On\. While a character is in the scene, the narrator is told their personality and up to 5 quotes of theirs/);
    assert.match(on, /data-action="personality-toggle">Switch off/);
    assert.match(on, /data-action="personality-fewer">Fewer quotes[\s\S]*data-action="personality-more">More quotes/);
    assert.match(personalitySetting({ on: true, quotes: 1, least: 1, most: 12 }), /up to 1 quote of theirs[\s\S]*data-action="personality-fewer" disabled/);
    assert.match(personalitySetting({ on: true, quotes: 12, least: 1, most: 12 }), /data-action="personality-more" disabled/);
    const off = personalitySetting({ on: false, quotes: 5, least: 1, most: 12 });
    assert.match(off, /Switched off\. Personalities and quotes stay on your characters/);
    assert.match(off, /data-action="personality-toggle">Switch on/);
    assert.ok(!off.includes('personality-more'));

    const parts = { tabs: () => '', header: () => '' };
    assert.match(renderSettings({ replies: null, personality: { on: true, quotes: 5, least: 1, most: 12 } }, parts, IN_NARRATOR), /Personalities/);
    assert.ok(!renderSettings({ replies: null }, parts, IN_NARRATOR).includes('Personalities'));
});

test('the Settings buttons change the choices', () => {
    let saved;
    const personality = P.makePersonalitySending({ prefs: { get: () => saved, set: (v) => { saved = v; } } });
    const settings = makeSettings({ personality });
    let draws = 0;
    const draw = () => { draws++; };
    assert.deepEqual(settings.view().personality, { on: true, quotes: 5, least: 1, most: 12 });
    assert.equal(settings.click('personality-more', draw), true);
    assert.equal(settings.click('personality-more', draw), true);
    assert.equal(settings.click('personality-fewer', draw), true);
    assert.equal(settings.click('personality-toggle', draw), true);
    assert.deepEqual(saved, { on: false, quotes: 6 });
    assert.equal(draws, 4);
    assert.equal(makeSettings({}).click('personality-toggle', draw), false, 'without it, the button is nobody\'s');
});
