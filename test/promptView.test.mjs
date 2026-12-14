/**
 * The prompt viewer's screen (src/promptViewScreens.js), what its buttons
 * do (src/promptViewActions.js), and the space limits in Settings
 * (src/promptLimits.js, src/promptLimitScreens.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPromptView, recordAsText, placeWords, count, PROMPT_LEVEL } from '../src/promptViewScreens.js';
import { makePromptViewActions } from '../src/promptViewActions.js';
import { makePromptLimits } from '../src/promptLimits.js';
import { limitsBlock } from '../src/promptLimitScreens.js';
import { renderScreen } from '../src/screens.js';
import { renderSettings } from '../src/settingsScreens.js';

const IN_NARRATOR = { route: { level: 'settings', section: 'narrator' } };    // the section of Settings these are in (src/settingsSections.js)
import { makeSettings } from '../src/settings.js';
import { optionsHtml } from '../src/chapterScreens.js';
import { normalizeRecord, RECORD_VERSION } from '../src/promptRecord.js';
import { defaultShares } from '../src/promptSections.js';

const quiet = { error() {}, warn() {} };
const parts = { header: (title, sub, crumbs) => `<header>${crumbs}<h1>${title}</h1><p>${sub}</p></header>`, crumbs: (list) => `<nav>${list.map(p => p.label).join(' > ')}</nav>` };
const NOW = new Date(2026, 11, 12, 14, 32).getTime();

const RECORD = normalizeRecord({
    v: RECORD_VERSION, at: NOW, type: 'regenerate',
    ref: { worldId: 'w_test000001', campaignId: 'c_test000001', storyId: 's_test000001', chapterId: 'ch_test00001' },
    names: { world: 'Night City', campaign: 'Escrow', story: 'Jack', chapter: 'The deal' },
    room: 60000, limited: true, total: 31000, loreBudgetHit: true,
    sections: [
        { id: 'rules', room: null, used: 256, pieces: [{ title: 'Who is speaking', from: 'Who is speaking', text: 'Mark who is speaking.', size: 256, state: 'sent', found: true }] },
        { id: 'personality', room: 4800, used: 1240, pieces: [
            { title: 'Mara', from: 'Characters in the scene', text: 'Dry & exact. <b>Never</b> early.', size: 900, state: 'sent', found: true },
            { title: 'Rook', from: 'Characters in the scene', text: 'Counts everything.', full: 'Counts everything. Twice, and then again.', size: 340, state: 'cut', found: false },
            { title: 'Sable', from: 'Characters in the scene', text: 'Grey coat.', size: 300, state: 'out', found: null },
        ] },
        { id: 'lorebooks', room: 6000, used: 800, pieces: [{ title: 'The Glen', from: 'Night City', text: 'The Glen floods.', size: 800, state: 'sent', found: true }] },
    ],
    entries: [{ key: 'dwe-cast', label: 'Characters in the scene', where: 'chat', depth: 4, text: 'Mara\nDry & exact.', found: true }],
});

test('prompt viewer: nothing to show outside SillyTavern, or before a reply has been asked for', () => {
    assert.match(renderPromptView({ available: false }, parts), /only there inside SillyTavern/);
    const empty = renderPromptView({ available: true, record: null }, parts);
    assert.match(empty, /Nothing to show yet\. The viewer fills in each time a reply is asked for in a chapter\./);
    assert.match(empty, /<nav>Worlds > Prompt viewer<\/nav>/);
    assert.equal(renderScreen({ level: PROMPT_LEVEL }, { prompt: { available: true, record: null } }).includes('Nothing to show yet'), true, 'it is a route of the app');
});

test('prompt viewer: when, how much, and each section with what was sent, cut short and left out', () => {
    const html = renderPromptView({ available: true, record: RECORD, canCopy: true, now: NOW }, parts);
    assert.match(html, /<nav>Worlds > Jack > The deal > Prompt viewer<\/nav>/);
    assert.match(html, /<strong>The deal<\/strong> <span class="dwe-item-meta">Night City › Escrow › Jack<\/span>/);
    assert.match(html, /Today at 14:32, for the reply asked for again\./);
    assert.match(html, /<strong>2,296<\/strong> tokens added by Dooms World Engine · room for 60,000 · the whole prompt was about 31,000/);

    // the bar: our sections in order, then the chat, then what is free
    const segs = [...html.matchAll(/class="dwe-pv-seg ([\w-]+)" style="flex-grow:(\d+)" title="([^"]+)"/g)].map(m => [m[1], Number(m[2]), m[3]]);
    assert.deepEqual(segs, [
        ['dwe-pv-c-rules', 256, 'Narrator rules: 256 tokens'],
        ['dwe-pv-c-personality', 1240, 'Personality: 1,240 tokens'],
        ['dwe-pv-c-lorebooks', 800, 'Lorebooks: 800 tokens'],
        ['dwe-pv-c-rest', 28704, 'The chat and SillyTavern&#39;s own text: about 28,704 tokens'],
        ['dwe-pv-seg-free', 29000, 'Free: about 29,000 tokens'],
    ]);
    assert.match(html, /role="img" aria-label="Of the room a prompt has: Narrator rules 256, Personality 1,240, Lorebooks 800, The chat and SillyTavern&#39;s own text 28,704, free 29,000 tokens\."/);

    assert.match(html, /1 piece was cut short and 1 piece was left out to keep sections within their shares\. Each is marked below\. Nothing was removed from what you have saved\./);
    assert.match(html, /role="alert">SillyTavern did not carry 1 piece into the prompt it built\./);
    assert.match(html, /SillyTavern&#39;s own lorebook budget ran out|SillyTavern's own lorebook budget ran out/);

    const sections = [...html.matchAll(/<section class="dwe-pv-section" data-section="(\w+)">/g)].map(m => m[1]);
    assert.deepEqual(sections, ['rules', 'personality', 'lorebooks'], 'a section with nothing in it is not listed');
    assert.match(html, /256 tokens\. Always sent whole\./);
    assert.match(html, /1,240 tokens of the 4,800 it may take \(8% of the context\)\./);
    assert.match(html, /aria-label="26% of its share used"><span class="dwe-pv-c-personality" style="width:26%">/);
    assert.match(html, /<span class="dwe-pv-title">Rook<\/span><span class="dwe-pv-from">Characters in the scene<\/span><span class="dwe-pv-chip dwe-pv-chip-cut">Cut short<\/span><span class="dwe-pv-chip dwe-pv-chip-missing">Not in the prompt<\/span><span class="dwe-pv-size">340<\/span>/);
    assert.match(html, /This part was not sent:<\/p><pre class="dwe-pv-text dwe-pv-text-lost">Twice, and then again\.<\/pre>/);
    assert.match(html, /Left out to stay within the share \(1\)<\/h3><ul class="dwe-pv-pieces"><li class="dwe-pv-piece dwe-pv-piece-out">/);
    assert.match(html, /<pre class="dwe-pv-text">Dry &amp; exact\. &lt;b&gt;Never&lt;\/b&gt; early\.<\/pre>/, 'text is shown as text, never as markup');
    assert.match(html, /<span class="dwe-pv-title">Who is speaking<\/span><span class="dwe-pv-size">256<\/span>/, 'a piece named like its entry says so once');

    assert.match(html, /As it was handed to SillyTavern/);
    assert.match(html, /<span class="dwe-pv-title">Characters in the scene<\/span><span class="dwe-pv-from">in the chat, 4 messages from the end<\/span>/);
    assert.ok(!html.includes('<details open'), 'the text is folded away until it is asked for');
    assert.match(html, /data-action="go" data-route="{&quot;level&quot;:&quot;chapter&quot;,&quot;worldId&quot;:&quot;w_test000001&quot;[^"]+">Back to the chapter<\/button>/);
    assert.match(html, /data-action="prompt-copy">Copy all of it</);
    assert.match(html, /data-action="go" data-route="{&quot;level&quot;:&quot;settings&quot;,&quot;section&quot;:&quot;narrator&quot;}">Change the shares</);

    const open = renderPromptView({ available: true, record: RECORD, openAll: true, copied: true, canCopy: true, now: NOW }, parts);
    assert.equal((open.match(/<details open>/g) || []).length, 6, 'five pieces and the one entry as it was handed over');
    assert.match(open, /aria-pressed="true">Hide all the text</);
    assert.match(open, /data-action="prompt-copy">Copied</);
    assert.ok(!renderPromptView({ available: true, record: RECORD, now: NOW }, parts).includes('prompt-copy'), 'no copy button where the page can\'t copy');
});

test('prompt viewer: says so when the limits were off, and words for where text was put', () => {
    const off = normalizeRecord({ ...RECORD, limited: false, loreBudgetHit: false, sections: [{ id: 'canon', room: null, used: 50, pieces: [{ title: 'Day one', from: 'Canon: Jack', text: 'x', size: 50, state: 'sent', found: true }] }] });
    const html = renderPromptView({ available: true, record: off, now: NOW }, parts);
    assert.match(html, /The space limits are switched off, so nothing was cut or left out\./);
    assert.match(html, /50 tokens\. No limit: the space limits are switched off\./);
    assert.equal(placeWords('prompt', 0), 'with the narrator\'s card, before the chat');
    assert.equal(placeWords('chat', 0), 'at the very end of the chat');
    assert.equal(placeWords('chat', 1), 'in the chat, 1 message from the end');
    assert.equal(count(1234567.4), '1,234,567');
});

test('prompt viewer: as plain text for the clipboard', () => {
    const text = recordAsText(RECORD);
    assert.match(text, /^Dooms World Engine: what was added to the last prompt\nThe deal \(Night City > Escrow > Jack\), 2026-12-1\d 14:32, for the reply asked for again\n2,296 tokens added; room for 60,000; the whole prompt was about 31,000\.\n/);
    assert.match(text, /=== Personality: 1,240 tokens of 4,800 ===\n\n--- Mara \(Characters in the scene\), 900 tokens ---\nDry & exact\. <b>Never<\/b> early\.\n\n--- Rook \(Characters in the scene\), 340 tokens, cut short, not in the prompt ---\nCounts everything\.\n\n--- Sable \(Characters in the scene\), 300 tokens, LEFT OUT ---\nGrey coat\./);
    assert.ok(!text.includes('=== Canon'), 'empty sections are not listed');
});

test('prompt viewer: its buttons, and drawing again when a new prompt is recorded while it is up', async () => {
    let route = { level: 'chapter' };
    let draws = 0;
    const went = [];
    const copied = [];
    let onRecord = null;
    const pipe = { last: () => RECORD, onRecord: (fn) => { onRecord = fn; } };
    const host = { draw: () => { draws++; }, go: (r) => { went.push(r); route = r; }, route: () => route };
    const view = makePromptViewActions(host, { pipe, copy: async (t) => { copied.push(t); }, now: () => NOW, log: quiet });

    assert.equal(view.owns('prompt'), true);
    assert.equal(view.owns('settings'), false);
    assert.equal(view.click('prompt-all'), false, 'its buttons do nothing on another screen');
    assert.equal(view.click('prompt-open'), true);
    assert.deepEqual(went, [{ level: 'prompt' }]);
    assert.deepEqual({ ...view.view(), record: null }, { available: true, record: null, openAll: false, copied: false, canCopy: true, now: NOW });

    assert.equal(view.click('prompt-all'), true);
    assert.equal(view.view().openAll, true);
    assert.equal(view.click('prompt-copy'), true);
    await new Promise(r => setTimeout(r, 0));
    assert.equal(copied.length, 1);
    assert.match(copied[0], /^Dooms World Engine: what was added/);
    assert.equal(view.view().copied, true);
    const before = draws;
    onRecord(RECORD);
    assert.equal(draws, before + 1);
    assert.equal(view.view().copied, false, 'what was copied is the older prompt now');
    view.entered();
    assert.equal(view.view().openAll, false, 'it opens folded up each time');
    route = { level: 'worlds' };
    onRecord(RECORD);
    assert.equal(draws, before + 1, 'not drawn when it is not the screen that is up');
    assert.equal(view.click('something-else'), false);

    const none = makePromptViewActions(host, { pipe: null, log: quiet });
    assert.deepEqual([none.view().available, none.view().record, none.view().canCopy], [false, null, false]);
});

test('a chapter\'s options lead to the prompt viewer, but not from a finished chapter', () => {
    assert.match(optionsHtml('names', 'rows', false), /data-action="prompt-open">Prompt viewer<\/button>/);
    assert.ok(!optionsHtml('names', 'rows', true).includes('prompt-open'), 'a finished chapter is only read: nothing is sent for it');
});

test('limits: the Settings section shows each share, what it comes to here, and what the last reply used', () => {
    let saved;
    let again = 0;
    const pipe = { space: () => ({ context: 60000 }), last: () => RECORD, again: async () => { again++; } };
    const limits = makePromptLimits({ prefs: { get: () => saved, set: (v) => { saved = v; } }, pipe, log: quiet });
    const view = limits.view();
    assert.deepEqual([view.on, view.total, view.context, view.hasRecord], [true, 55, 60000, true]);
    assert.deepEqual(view.rows.map(r => [r.id, r.share, r.room, r.used]), [
        ['setting', 10, 6000, 0], ['personality', 8, 4800, 1240], ['relationships', 7, 4200, 0], ['canon', 10, 6000, 0], ['lorebooks', 10, 6000, 800], ['trackers', 7, 4200, 0], ['other', 3, 1800, 0],
    ]);
    const html = limitsBlock(view);
    assert.match(html, /<h2 class="dwe-h2">Space in the prompt<\/h2>/);
    assert.match(html, /class="dwe-setting-status dwe-setting-good" role="status">On\. Each kind of text Dooms World Engine adds to a prompt keeps to its share of the context\. Together they can take up to 55%, so at least 45% is always left for the chat itself\./);
    assert.match(html, /A prompt here has room for 60,000 tokens/);
    assert.match(html, /<strong>Personality<\/strong>.*up to 4,800 tokens here · the last reply used 1,240/s);
    assert.match(html, /type="number" inputmode="numeric" min="0" max="90" step="1" value="8" data-action="limit-share" data-id="personality" aria-label="Personality: percent of the context"/);
    assert.ok(!html.includes('limits-reset'), 'nothing to put back while every share is as it started');
    assert.match(html, /data-action="go" data-route="{&quot;level&quot;:&quot;prompt&quot;}">Open the prompt viewer</);

    // the buttons and the box
    assert.equal(limits.click('limit-more', { dataset: { id: 'canon' } }), true);
    assert.equal(saved.shares.canon, 11);
    assert.equal(limits.click('limit-less', { dataset: { id: 'other' } }), true);
    assert.equal(saved.shares.other, 2);
    assert.equal(limits.change({ dataset: { action: 'limit-share', id: 'lorebooks' }, value: '25' }), true);
    assert.equal(saved.shares.lorebooks, 25);
    assert.equal(limits.change({ dataset: { action: 'limit-share', id: 'lorebooks' }, value: '' }), true);
    assert.equal(saved.shares.lorebooks, 25, 'an emptied box changes nothing');
    limits.change({ dataset: { action: 'limit-share', id: 'lorebooks' }, value: '400' });
    assert.equal(saved.shares.lorebooks, 90);
    assert.equal(limits.change({ dataset: { action: 'something-else' }, value: '3' }), false);
    assert.equal(limits.click('accent-gold', null), false);
    assert.equal(again, 4, 'the open chapter\'s prompts are written again after every change');
    const crowded = limitsBlock(limits.view());
    assert.match(crowded, /role="alert">These shares add up to 1\d\d% of the context\. That leaves little for the chat; lower some of them\./);
    assert.match(crowded, /data-action="limits-reset">Back to the starting shares</);

    assert.equal(limits.click('limits-reset', null), true);
    assert.deepEqual(saved.shares, defaultShares());
    assert.equal(limits.click('limits-toggle', null), true);
    assert.equal(saved.on, false);
    const off = limitsBlock(limits.view());
    assert.match(off, /class="dwe-setting-status" role="status">Switched off\. Everything Dooms World Engine has to add is sent whole/);
    assert.match(off, /data-action="limits-toggle">Switch on</);

    // with no SillyTavern behind it, it still shows and saves
    const bare = makePromptLimits({ prefs: { get: () => undefined, set() {} } });
    assert.deepEqual(bare.view().rows.map(r => [r.room, r.used]), Array(7).fill([null, null]));
    assert.ok(!limitsBlock(bare.view()).includes('A prompt here has room'));
});

test('limits: they are a section of Settings, and Settings passes its clicks and boxes on', () => {
    let saved;
    const limits = makePromptLimits({ prefs: { get: () => saved, set: (v) => { saved = v; } } });
    const settings = makeSettings({ limits });
    const html = renderSettings(settings.view(), { tabs: () => '', header: () => '' }, IN_NARRATOR);
    assert.match(html, /Space in the prompt/);
    let draws = 0;
    assert.equal(settings.click('limit-more', () => { draws++; }, { dataset: { id: 'setting' } }), true);
    assert.equal(saved.shares.setting, 11);
    assert.equal(settings.change({ dataset: { action: 'limit-share', id: 'setting' }, value: '12' }, () => { draws++; }), true);
    assert.equal(saved.shares.setting, 12);
    assert.equal(draws, 2);
    assert.equal(settings.change({ dataset: {} }, () => {}), false);
    assert.ok(!renderSettings(makeSettings({}).view(), { tabs: () => '', header: () => '' }, IN_NARRATOR).includes('Space in the prompt'));
});
