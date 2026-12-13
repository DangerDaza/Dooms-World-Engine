/**
 * The four sections as tabs (src/sectionTabs.js): which section a screen is
 * in, the tabs of a front screen, and the second set a deeper screen is
 * given for a phone's bottom bar.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SECTION_TABS, sectionOf, sectionTabs, footTabs } from '../src/sectionTabs.js';
import { renderScreen } from '../src/screens.js';
import { ICONS } from '../src/icons.js';

const count = (html, piece) => html.split(piece).length - 1;

test('sections: every screen under a section names it, and the visits name none', () => {
    assert.deepEqual(SECTION_TABS.map(s => s.label), ['Worlds', 'Characters', 'Lorebooks', 'Settings']);
    for (const [level, section] of [['worlds', 'worlds'], ['world', 'worlds'], ['campaign', 'worlds'], ['story', 'worlds'], ['world-export', 'worlds'], ['world-import', 'worlds'],
        ['characters', 'characters'], ['character', 'characters'], ['stats', 'characters'],
        ['lorebooks', 'lorebooks'], ['lorebook', 'lorebooks'], ['lore-entry', 'lorebooks'], ['lore-import', 'lorebooks'], ['settings', 'settings'],
        ['prompt', ''], ['adopt-chat', ''], ['des-copy', ''], ['chapter', ''], ['nowhere', '']]) {
        assert.equal(sectionOf(level), section, level);
    }
    const all = SECTION_TABS.flatMap(s => s.levels);
    assert.equal(new Set(all).size, all.length, 'no screen is in two sections');
});

test('sections: a front screen\'s tabs, with the one that is up not pressable', () => {
    const html = sectionTabs('characters');
    assert.equal(count(html, '<button type="button" class="dwe-tab" data-action="go"'), 3);
    assert.match(html, /<span class="dwe-tab dwe-tab-here" aria-current="page"><svg class="dwe-tab-icon"[^]*?<\/svg><span class="dwe-tab-label">Characters<\/span><\/span>/);
    assert.match(html, /^<nav class="dwe-tabs" aria-label="Sections">/);
    assert.equal(count(html, 'class="dwe-tab-icon"'), 4, 'each has its symbol, for the phone\'s bottom bar');
});

test('sections: a deeper screen\'s set marks the section it is in, and every one of them can be pressed', () => {
    const html = footTabs('character');
    assert.match(html, /^<nav class="dwe-tabs dwe-tabs-foot" aria-label="Sections">/);
    assert.equal(count(html, '<button type="button" class="dwe-tab'), 4);
    assert.match(html, /<button type="button" class="dwe-tab dwe-tab-in" data-action="go" data-route="{&quot;level&quot;:&quot;characters&quot;}" aria-current="true">/);
    assert.equal(count(html, 'dwe-tab-in'), 1);
    assert.equal(count(footTabs('prompt'), 'dwe-tab-in'), 0, 'a screen under no section marks none');
    assert.equal(count(html, 'dwe-tab-here'), 0, 'none of them is "here": the front screen is a press away');
});

test('sections: the symbols are this project\'s own drawings, on the 24 grid, in the colour of the words', () => {
    for (const s of SECTION_TABS) {
        assert.match(s.icon, /^<svg class="dwe-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"[^>]* aria-hidden="true" focusable="false">/, s.label);
        assert.doesNotMatch(s.icon, /#[0-9a-f]{3,8}\b|rgb|fill="(?!none)/i, `${s.label}: no colour of its own`);
    }
    assert.ok(ICONS.length > 0);    // the campaigns' symbols are a list of their own; these four are not on it, so no campaign can pick one
});

test('sections: a screen with tabs in its top bar gets no second set; one with crumbs gets the phone\'s bottom bar after it', () => {
    for (const route of [{ level: 'worlds' }, { level: 'settings' }, { level: 'characters' }, { level: 'lorebooks' }]) {
        const html = renderScreen(route, { worlds: [] });
        assert.equal(count(html, '<nav class="dwe-tabs'), 1, route.level);
        assert.equal(count(html, 'dwe-tabs-foot'), 0, route.level);
    }
    for (const route of [{ level: 'world', worldId: 'w_gone000001' }, { level: 'prompt' }, { level: 'world-import' }]) {
        const html = renderScreen(route, {});
        assert.equal(count(html, '<nav class="dwe-tabs dwe-tabs-foot"'), 1, route.level);
        assert.ok(html.trimEnd().endsWith('</nav>'), `${route.level}: it comes last, after the screen`);
    }
    assert.match(renderScreen({ level: 'world-import' }, {}), /class="dwe-tab dwe-tab-in"[^>]*>(?:(?!<\/button>)[^])*Worlds/);
});
