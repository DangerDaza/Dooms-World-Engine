/**
 * The accent colour: the list, the choice, and its section on the Settings screen.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCENTS, DEFAULT_ACCENT, accentOf, makeAccent } from '../src/accent.js';
import { makeSettings } from '../src/settings.js';
import { renderSettings } from '../src/settingsScreens.js';

/** Somewhere to keep the choice, and a page that notes what it was told to wear. */
function fixture(saved) {
    const kept = { value: saved, writes: 0 };
    const worn = [];
    const accent = makeAccent({ prefs: { get: () => kept.value, set(v) { kept.value = v; kept.writes++; } }, wear: (id) => worn.push(id) });
    return { accent, kept, worn };
}

const parts = { tabs: () => '<nav></nav>', header: (title) => `<h1>${title}</h1>` };

test('accent: gold unless a known one was chosen', () => {
    assert.equal(DEFAULT_ACCENT, 'gold');
    assert.deepEqual(ACCENTS.map(a => a.id), ['gold', 'crimson', 'violet']);
    assert.equal(accentOf('crimson'), 'crimson');
    for (const odd of [undefined, null, '', 'teal', 7, {}, 'Gold']) assert.equal(accentOf(odd), 'gold', String(odd));
});

test('accent: the saved choice is worn from the start, and choosing saves and wears', () => {
    const fresh = fixture(undefined);
    assert.deepEqual(fresh.worn, ['gold'], 'nothing saved: gold is worn');
    assert.equal(fresh.kept.writes, 0, 'and nothing is written just for starting');
    assert.equal(fresh.accent.view().chosen, 'gold');
    assert.deepEqual(fresh.accent.view().choices.map(c => c.name), ['Gold', 'Crimson', 'Violet-blue']);

    const { accent, kept, worn } = fixture('violet');
    assert.deepEqual(worn, ['violet']);
    assert.equal(accent.choose('crimson'), true);
    assert.equal(kept.value, 'crimson');
    assert.deepEqual(worn, ['violet', 'crimson']);
    assert.equal(accent.view().chosen, 'crimson');

    assert.equal(accent.choose('crimson'), true, 'choosing the one already worn is fine');
    assert.equal(kept.writes, 1, 'and saves nothing again');

    assert.equal(accent.choose('teal'), false, 'something that isn\'t an accent is refused');
    assert.equal(accent.choose(''), false);
    assert.equal(kept.value, 'crimson');
    assert.deepEqual(worn, ['violet', 'crimson', 'crimson']);

    assert.deepEqual(fixture('not a colour').worn, ['gold'], 'a saved value that is no accent is read as gold');
});

test('accent: its buttons on the Settings screen work with or without the rest of the settings', () => {
    const { accent, kept } = fixture('gold');
    let drawn = 0;
    const draw = () => { drawn++; };

    const alone = makeSettings({ accent });    // outside SillyTavern there are no reply settings
    assert.deepEqual(alone.view().accent, { chosen: 'gold', choices: ACCENTS });
    assert.equal(alone.click('accent-violet', draw), true);
    assert.equal(kept.value, 'violet');
    assert.equal(drawn, 1, 'the screen is drawn again, so the chosen one is marked');
    assert.equal(alone.click('accent-teal', draw), false, 'an accent that doesn\'t exist is nobody\'s press');
    assert.equal(alone.click('keep-toggle', draw), false);
    assert.equal(drawn, 1);

    assert.equal('accent' in makeSettings({}).view(), false);
    assert.equal(makeSettings({}).click('accent-gold', draw), false, 'no accent given: nothing to press');
});

test('accent: the Settings screen shows the choices, each wearing its own colour, the chosen one marked', () => {
    const { accent } = fixture('crimson');
    const html = renderSettings(makeSettings({ accent }).view(), parts);
    assert.match(html, /<h2 class="dwe-h2">Accent colour<\/h2>/);
    const buttons = [...html.matchAll(/<button type="button" class="dwe-accent-choice( dwe-accent-here)?" data-action="accent-(\w+)" data-dwe-accent="(\w+)" aria-pressed="(true|false)">.*?<span class="dwe-accent-name">([^<]+)<\/span><\/button>/g)]
        .map(m => ({ here: Boolean(m[1]), action: m[2], wears: m[3], pressed: m[4], name: m[5] }));
    assert.deepEqual(buttons, [
        { here: false, action: 'gold', wears: 'gold', pressed: 'false', name: 'Gold' },
        { here: true, action: 'crimson', wears: 'crimson', pressed: 'true', name: 'Crimson' },
        { here: false, action: 'violet', wears: 'violet', pressed: 'false', name: 'Violet-blue' },
    ]);
    assert.match(html, /class="dwe-body dwe-settings" data-section="look">/, 'Look is the first section, the one shown beside the list when none was asked for');
    assert.ok(!html.includes('only there inside SillyTavern'), 'it is there even without the other settings');
    assert.match(renderSettings(makeSettings({ accent }).view(), parts, { route: { level: 'settings', section: 'look' } }), /data-section="look" data-chosen>[\s\S]*<h2 class="dwe-h2">Accent colour<\/h2>/);
    assert.doesNotMatch(renderSettings(makeSettings({ accent }).view(), parts, { route: { level: 'settings', section: 'play' } }), /Accent colour/, 'and in no other section');

    assert.doesNotMatch(renderSettings({ replies: null, checking: false }, parts), /Accent colour/, 'no accent given: no section');
    assert.doesNotMatch(renderSettings(null, parts), /Accent colour/);
});
