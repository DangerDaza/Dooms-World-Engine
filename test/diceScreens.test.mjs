import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../src/dice.js';
import { rollHtml, outcomeWord, dieButton, readPick, pickLine, pickerHtml, waitingHtml, diceBlock, DIE } from '../src/diceScreens.js';
import { renderSettings } from '../src/settingsScreens.js';

const IN_PLAY = { route: { level: 'settings', section: 'play' } };    // the section of Settings these are in (src/settingsSections.js)
import { makeSettings } from '../src/settings.js';
import { makeDicePlay } from '../src/dicePlay.js';
import { normalizeLibrary } from '../src/library.js';
import { makeCast } from '../src/cast.js';

const library = normalizeLibrary({
    attributes: [
        { id: 'attr_str00001', name: 'Strength', abbr: 'STR', skills: [{ id: 'sk_athletic1', name: 'Athletics' }] },
        { id: 'attr_dex00001', name: 'Dexterity', abbr: 'DEX', skills: [{ id: 'sk_stealth01', name: 'Stealth' }, { id: 'sk_sleight01', name: 'Sleight of hand' }] },
    ],
    characters: [
        { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', stats: { scores: { attr_dex00001: 16, attr_str00001: 8 }, skills: ['sk_stealth01'], saves: ['attr_dex00001'] } },
        { id: 'char_eli00001', name: 'Eli <Vega>', kind: 'player', stats: { scores: { attr_str00001: 14 }, skills: [], saves: [] } },
        { id: 'char_mara0001', name: 'Mara Voss', stats: { scores: { attr_dex00001: 14 }, skills: [], saves: [] } },
    ],
});
const [jack, eli] = library.characters;
const rules = D.normalizeRules({});
const cast = makeCast(library, [jack, eli]);
const rollTable = { find: cast.find, attributes: library.attributes, rules };
const pickTable = { players: [jack, eli], attributes: library.attributes, rules };
const faces = (...list) => { let i = 0; return () => list[i++ % list.length] - 1; };
const rolled = (kind, fields, ...dice) => D.writeRoll(kind, D.rollCall(kind, fields, rollTable, faces(...dice)), { sealed: true });
const count = (html, piece) => html.split(piece).length - 1;

test('a roll\'s box says who rolled what, the sum, and how it came out', () => {
    const html = rollHtml(rolled(D.CHECK, { who: 'Jack', stat: 'Dexterity', skill: 'Stealth', difficulty: 'hard', why: 'The guard turns round' }, 14), { cast });
    assert.match(html, /class="dwe-roll dwe-roll-fail"/);
    assert.match(html, /--dwe-char:#7fb4ff/, 'the roller\'s own colour');
    assert.match(html, /<span class="dwe-roll-who">Jack<\/span><span class="dwe-roll-what">Dexterity \(Stealth\) check<\/span>/);
    assert.match(html, /d20 <b>14<\/b> \+5 = <b>19<\/b> <span class="dwe-roll-vs">vs DC 20 \(Hard\)<\/span>/);
    assert.match(html, /\+3 Dexterity, \+2 practised/);
    assert.match(html, /The guard turns round/);
    assert.match(html, /<span class="dwe-roll-out">Failed<\/span>/);
    assert.match(html, /aria-label="Jack: Dexterity \(Stealth\) check\. Failed"/);

    const passed = rollHtml(rolled(D.CHECK, { who: 'Jack', stat: 'Dexterity', skill: 'Stealth', difficulty: 'hard' }, 15), { cast });
    assert.match(passed, /class="dwe-roll dwe-roll-pass"/);
    assert.match(passed, /<span class="dwe-roll-out">Passed<\/span>/);
    assert.doesNotMatch(passed, /dwe-roll-why/, 'nothing at stake was named, so no line for it');
});

test('a natural 20 or 1, an edge and a missing sheet are each said on the box', () => {
    const twenty = rollHtml(rolled(D.CHECK, { who: 'Jack', stat: 'Strength', difficulty: 'nearly impossible' }, 20), { cast });
    assert.match(twenty, /dwe-roll-pass dwe-roll-crit/);
    assert.match(twenty, />Natural 20</);
    const one = rollHtml(rolled(D.CHECK, { who: 'Jack', stat: 'Dexterity', difficulty: 'easy' }, 1), { cast });
    assert.match(one, /dwe-roll-fail dwe-roll-crit/);
    assert.match(one, />Natural 1</);
    assert.equal(outcomeWord(D.readRoll(rolled(D.CHECK, { who: 'Jack', stat: 'Dexterity', difficulty: 'easy' }, 1)).fields), 'Natural 1');

    const edge = rollHtml(rolled(D.CHECK, { who: 'Jack', stat: 'Dexterity', difficulty: 'medium', edge: 'advantage' }, 4, 17), { cast });
    assert.match(edge, /Advantage: the higher of 4 and 17/);
    assert.match(edge, /d20 <b>17<\/b>/);

    const stranger = rollHtml(rolled(D.CHECK, { who: 'A passing sailor', stat: 'Strength', difficulty: 'medium' }, 12), { cast });
    assert.match(stranger, /A passing sailor has no sheet in the Workshop, so nothing was added\./);
    assert.match(stranger, /d20 <b>12<\/b> \+0 = <b>12<\/b>/);

    const unknown = rollHtml(rolled(D.CHECK, { who: 'Jack', stat: 'Luck', difficulty: 'medium' }, 12), { cast });
    assert.match(unknown, /&quot;Luck&quot; is not on the stat list, so nothing was added\./);
});

test('a saving throw names what it resists', () => {
    const html = rollHtml(rolled(D.SAVE, { who: 'Jack', stat: 'Dexterity', against: 'Mara Voss', with: 'Dexterity', why: 'The knife finds him' }, 9), { cast });
    assert.match(html, /Dexterity saving throw/);
    assert.match(html, /d20 <b>9<\/b> \+5 = <b>14<\/b> <span class="dwe-roll-vs">vs DC 12 \(Mara Voss&#39; Dexterity\)<\/span>/, '8, her +2 Dexterity and the +2 everyone practised adds');
    assert.match(html, /class="dwe-roll dwe-roll-pass"/);
});

test('a call that has not been rolled says so, and one in a reply still being written says it is rolling', () => {
    const call = '<check who="Jack" stat="Dexterity" difficulty="hard"/>';
    const waiting = rollHtml(call, { cast });
    assert.match(waiting, /class="dwe-roll dwe-roll-wait"/);
    assert.match(waiting, /Not rolled/);
    const live = rollHtml(call, { cast, streaming: true });
    assert.match(live, /dwe-roll-wait dwe-roll-rolling/);
    assert.match(live, /Rolling…/);
    assert.equal(rollHtml('<b>not a roll</b>', { cast }), '');
    assert.equal(rollHtml('', { cast }), '');
});

test('nothing a tag says reaches the page as markup', () => {
    const html = rollHtml(rolled(D.CHECK, { who: '<img src=x onerror=alert(1)>', stat: 'Dexterity', difficulty: 'hard', why: '"><script>alert(2)</script>' }, 10), { cast });
    assert.equal(count(html, '<img'), 0);
    assert.equal(count(html, '<script'), 0);
    const unsealed = rollHtml('<check who="x&quot; onmouseover=&quot;y" stat="Dexterity"/>', { cast });
    assert.equal(count(unsealed, 'onmouseover="'), 0);
});

test('the die button says whether a roll is waiting', () => {
    assert.match(dieButton(false), /data-action="dice-open"/);
    assert.match(dieButton(false), /aria-label="Roll a check"/);
    assert.match(dieButton(true), /dwe-dice-set/);
    assert.match(dieButton(true), /aria-label="Change the roll that is waiting"/);
    assert.ok(dieButton(false).includes(DIE));
});

test('a pick is read against the sheet: the bonus, the skill, the difficulty', () => {
    const read = readPick({ who: jack.id, attributeId: 'attr_dex00001', how: 'sk_stealth01', difficulty: 'hard', edge: 'advantage', why: '' }, pickTable);
    assert.deepEqual([read.who.name, read.attribute.name, read.skill.name, read.kind, read.word.dc, read.mod, read.prof, read.edge], ['Jack', 'Dexterity', 'Stealth', D.CHECK, 20, 3, 2, 'advantage']);
    assert.equal(pickLine(read), 'Jack: Dexterity (Stealth) check, Hard, with advantage');
    assert.equal(pickLine(read, { named: false }), 'Dexterity (Stealth) check, Hard, with advantage');

    const save = readPick({ who: jack.id, attributeId: 'attr_dex00001', how: D.SAVE, difficulty: 'easy' }, pickTable);
    assert.deepEqual([save.kind, save.skill, save.prof, save.word.dc], [D.SAVE, null, 2, 10]);

    // What isn't there falls back: the first player, the first stat, a plain roll, the usual difficulty.
    const loose = readPick({ who: 'char_gone0001', attributeId: 'attr_gone0001', how: 'sk_gone00001', difficulty: 'trivial', edge: 'luck' }, pickTable);
    assert.deepEqual([loose.who.name, loose.attribute.name, loose.skill, loose.word.id, loose.edge], ['Jack', 'Strength', null, 'medium', '']);
    assert.equal(readPick({}, { players: [], attributes: library.attributes, rules }), null);
});

test('the picker offers each player, stat, way and difficulty, with the sum it comes to', () => {
    const html = pickerHtml({ who: jack.id, attributeId: 'attr_dex00001', how: 'sk_stealth01', difficulty: 'hard', edge: '', why: '' }, pickTable);
    assert.match(html, /<form class="dwe-dice-pick" data-action="dice-ready"/);
    assert.equal(count(html, 'name="who"'), 2);
    assert.match(html, /Eli &lt;Vega&gt;/, 'a name is escaped');
    assert.equal(count(html, 'name="attributeId"'), 2);
    assert.match(html, /name="attributeId" value="attr_dex00001" data-action="dice-pick" checked><span>DEX <b>\+3<\/b>/);
    assert.match(html, /name="attributeId" value="attr_str00001" data-action="dice-pick"><span>STR <b>−1<\/b>/);
    // How: a plain roll, the stat's own skills, a saving throw.
    assert.equal(count(html, 'name="how"'), 4);
    assert.match(html, /value="sk_stealth01" data-action="dice-pick" checked><span>Stealth <i class="dwe-dice-dot" title="Practised">/);
    assert.match(html, /Sleight of hand<\/span>/);
    assert.match(html, /Saving throw <i class="dwe-dice-dot" title="Resists well">/);
    assert.equal(count(html, 'name="difficulty"'), 5);
    assert.match(html, /value="hard" data-action="dice-pick" checked><span>Hard <b>20<\/b>/);
    assert.match(html, /Jack rolls a d20 \+5 against 20\. \+3 Dexterity, \+2 practised\./);
    assert.match(html, /<details class="dwe-dice-more"><summary>/, 'the fold is shut until something in it is set');
    assert.match(html, /Roll when I send/);

    const one = pickerHtml({ who: jack.id, attributeId: 'attr_str00001', how: '', difficulty: 'medium', edge: 'disadvantage', why: 'He drops it' }, { ...pickTable, players: [jack] });
    assert.equal(count(one, 'name="who"'), 0, 'one player: nobody to choose between');
    assert.match(one, /<details class="dwe-dice-more" open>/);
    assert.match(one, /value="He drops it"/);
    assert.match(one, /Jack rolls a d20 −1 with disadvantage against 15\./);
    assert.match(one, /value="" data-action="dice-pick" checked><span>Plain roll/);
});

test('with no stats the picker says where to add them', () => {
    const html = pickerHtml({}, { players: [jack], attributes: [], rules });
    assert.match(html, /There are no stats to roll on yet/);
    assert.equal(count(html, '<form'), 0);
    assert.match(html, /data-action="dice-cancel"/);
});

test('a waiting roll is shown in a line, with its ways out', () => {
    const pick = { who: eli.id, attributeId: 'attr_str00001', how: '', difficulty: 'very-hard', edge: '', why: '' };
    const html = waitingHtml(pick, pickTable);
    assert.match(html, /Eli &lt;Vega&gt;: Strength check, Very hard/);
    assert.match(html, /Rolls when you send your message\./);
    assert.match(html, /data-action="dice-open">Change</);
    assert.match(html, /data-action="dice-drop"/);
    assert.doesNotMatch(waitingHtml(pick, { ...pickTable, players: [eli] }), /Eli &lt;Vega&gt;:/, 'one player needs no name');
    assert.equal(waitingHtml(pick, { ...pickTable, players: [] }), '');
});

test('the Dice section of Settings shows every rule, and only the main switch when dice are off', () => {
    const on = diceBlock({ rules, stats: 4 });
    assert.match(on, /<section class="dwe-setting dwe-dice-setting">/);
    assert.match(on, /dwe-setting-good/);
    for (const action of ['dice-on', 'dice-narrator', 'dice-others', 'dice-often-sparingly', 'dice-often-freely', 'dice-carry-on', 'dice-carry-wait', 'dice-crits',
        'dice-less-proficiency', 'dice-more-proficiency', 'dice-less-easy', 'dice-more-nearly-impossible', 'dice-usual-medium', 'dice-usual-very-hard']) {
        assert.equal(count(on, `data-action="${action}"`), 1, action);
    }
    assert.match(on, /data-action="dice-often-sparingly" aria-pressed="true"/);
    assert.match(on, /data-action="dice-carry-on" aria-pressed="true"/);
    assert.match(on, /data-action="dice-usual-medium" aria-pressed="true"/);
    assert.match(on, /<output class="dwe-dice-step-value" aria-label="Hard">20<\/output>/);
    assert.doesNotMatch(on, /no stats to roll on/);
    assert.match(diceBlock({ rules, stats: 0 }), /There are no stats to roll on yet\. Add some under Characters, then Stats\./);
    assert.doesNotMatch(diceBlock({ rules, stats: null }), /no stats to roll on/, 'not known, so not said');

    // The narrator's own rules go when the narrator may not call.
    const own = diceBlock({ rules: D.normalizeRules({ narrator: false }), stats: 4 });
    for (const action of ['dice-others', 'dice-often-freely', 'dice-carry-wait']) assert.equal(count(own, `data-action="${action}"`), 0, action);
    assert.equal(count(own, 'data-action="dice-narrator"'), 1);
    assert.equal(count(own, 'data-action="dice-crits"'), 1);

    const off = diceBlock({ rules: D.normalizeRules({ on: false }), stats: 4 });
    assert.match(off, /Switched off\. Nothing is rolled/);
    assert.equal(count(off, 'data-action="'), 1, 'only the switch');
    assert.match(off, /data-action="dice-on">Switch on</);

    // A number at its end can go no further.
    const ends = diceBlock({ rules: D.normalizeRules({ proficiency: 0, dc: { easy: D.MIN_DC, hard: D.MAX_DC } }), stats: 4 });
    assert.match(ends, /data-action="dice-less-proficiency" aria-label="Practised adds: one less" disabled/);
    assert.match(ends, /data-action="dice-less-easy" aria-label="Easy: one less" disabled/);
    assert.match(ends, /data-action="dice-more-hard" aria-label="Hard: one more" disabled/);
});

test('Settings draws the Dice section, and its buttons change the rules', () => {
    let kept = {};
    const refreshed = [];
    const st = { chat: { messages: () => [], watch: () => () => {}, busy: () => false } };
    const play = { current: () => null, addPart() {}, refresh: () => refreshed.push(1) };
    const dice = makeDicePlay({ st, play, prefs: { get: () => kept, set: (v) => { kept = v; } } });
    const settings = makeSettings({ dice });
    const shell = { tabs: () => '', header: (title, crumbs, tabs) => `<h1>${title}</h1>${tabs}` };
    let drawn = 0;
    const draw = () => { drawn += 1; };

    assert.match(renderSettings(settings.view(), shell, IN_PLAY), /<h2 class="dwe-h2">Dice<\/h2>/);
    assert.equal(count(renderSettings(makeSettings({}).view(), shell, IN_PLAY), 'dwe-dice-setting'), 0, 'no dice, no section');

    assert.equal(settings.click('dice-more-hard', draw), true);
    assert.equal(settings.click('dice-more-hard', draw), true);
    assert.equal(settings.click('dice-less-proficiency', draw), true);
    assert.equal(settings.click('dice-usual-very-hard', draw), true);
    assert.equal(settings.click('dice-often-freely', draw), true);
    assert.equal(settings.click('dice-carry-wait', draw), true);
    assert.equal(settings.click('dice-others', draw), true);
    assert.equal(settings.click('dice-crits', draw), true);
    assert.equal(drawn, 8);
    assert.deepEqual([kept.dc.hard, kept.proficiency, kept.usual, kept.often, kept.carryOn, kept.others, kept.crits, kept.on, kept.narrator], [22, 1, 'very-hard', 'freely', false, false, false, true, true]);
    assert.match(renderSettings(settings.view(), shell, IN_PLAY), /aria-label="Hard">22</);

    // Not the dice's, or not a button of theirs: left for whoever else it belongs to, and nothing is drawn.
    for (const action of ['dice-open', 'dice-usual-trivial', 'dice-more-luck', 'dice-on-and-on', 'dice-', 'accent-gold', 'dice-often-always']) {
        assert.equal(settings.click(action, draw), false, action);
    }
    assert.equal(drawn, 8);

    assert.equal(settings.click('dice-on', draw), true);
    assert.equal(kept.on, false);
    assert.equal(count(renderSettings(settings.view(), shell, IN_PLAY), 'data-action="dice-'), 1);
});
