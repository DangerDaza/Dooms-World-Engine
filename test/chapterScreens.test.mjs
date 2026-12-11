import test from 'node:test';
import assert from 'node:assert/strict';
import { partsOf, messageHtml, footHtml, versionsOf, kindOf, shownText, thoughtsOf, ownLook, editHtml, sendingHtml, optionsHtml, chapterFrame } from '../src/chapterScreens.js';
import { makeCast } from '../src/cast.js';
import { normalizeLibrary } from '../src/library.js';

const library = normalizeLibrary({ characters: [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', portrait: 'dwe-portrait-char_jack0001-1.png' },
    { id: 'char_mara0001', name: 'Mara', color: '#e0707c', bubble: { fill: true }, expressions: { joy: 'dwe-expr-char_mara0001-joy-2.png' } },
    { id: 'char_eli00001', name: 'Eli', kind: 'player' },
] });
const [jack, mara, eli] = library.characters;
const cast = makeCast(library, [jack], []);

test('a reply\'s blocks: narration, then each spoken line with its speaker\'s picture, name and colours', () => {
    const m = { name: 'Narrator', is_user: false, mes: 'Rain.\n\n<say name="Mara" mood="joy">"Hi."</say>\n\n<say name="Mara" mood="joy">"Again."</say> She turns. <say name="Mara" mood="joy">"Well?"</say> <say name="Mara" mood="anger">"Now."</say>' };
    const parts = partsOf(m, cast);
    assert.deepEqual(parts.map(p => p.key.split('|')[0]), ['dwe-nar', 'dwe-say dwe-say-filled', 'dwe-nar', 'dwe-say dwe-say-filled', 'dwe-say dwe-say-filled']);
    assert.equal(parts[1].text, '<span class="dwe-q">&quot;Hi.&quot;</span><br><span class="dwe-q">&quot;Again.&quot;</span>', 'back-to-back lines share one bubble');
    assert.match(parts[1].html, /^<div class="dwe-say dwe-say-filled" style="--dwe-char:#e0707c;--dwe-fill:#e0707c;--dwe-ink:#ffffff"><img class="dwe-say-pic" src="\/user\/files\/dwe-expr-char_mara0001-joy-2\.png"/);
    assert.match(parts[1].html, /<span class="dwe-say-name">Mara<\/span><div class="dwe-bubble dwe-txt">/);
    assert.match(parts[3].html, /dwe-say-name/, 'after narration the speaker is shown again');
    assert.match(parts[4].html, /dwe-say-initial/, 'a new mood with no picture of its own shows the speaker again, not a blank');
    for (const p of parts) assert.ok(p.html.includes(p.text), 'the text sits inside the element, so it alone can be replaced');
});

test('one speaker carrying on with the same face gets no second picture or name', () => {
    const m = { is_user: false, mes: '<say name="Guard" mood="anger">"Halt."</say>\n\n```\nsign\n```\n\n<say name="Guard" mood="anger">"You."</say><say name="Guard" mood="fear">"Oh."</say>' };
    const parts = partsOf(m, cast);
    assert.deepEqual(parts.map(p => p.key.split('|')[0]), ['dwe-say', 'dwe-nar dwe-nar-code', 'dwe-say', 'dwe-say dwe-say-again']);
    assert.match(parts[3].html, /dwe-say-nopic/);
    assert.ok(!/dwe-say-name/.test(parts[3].html));
});

test('a reply that hasn\'t begun shows it is being written; what the player wrote is never read for speaker tags', () => {
    assert.deepEqual(partsOf({ is_user: false, mes: '' }, cast, { streaming: true }).map(p => p.key), ['typing']);
    assert.deepEqual(partsOf({ is_user: false, mes: '...' }, cast, { streaming: true }).map(p => p.key), ['typing'], 'SillyTavern\'s own placeholder is not text');
    assert.deepEqual(partsOf({ is_user: false, mes: 'old', swipes: ['old'], swipe_id: 1 }, cast, { streaming: true }).map(p => p.key), ['typing'], 'a new version was asked for: not the old text');
    assert.deepEqual(partsOf({ is_user: false, mes: '' }, cast).length, 0);
    const own = partsOf({ is_user: true, mes: 'I nod. "Fine."\n\n<say name="Mara">"x"</say>' }, cast);
    assert.deepEqual(own.map(p => p.key), ['dwe-par', 'dwe-par']);
    assert.match(own[1].text, /&lt;say/);
});

test('a whole message: thoughts folded away, a note marked, the player\'s own on their side', () => {
    const reply = messageHtml({ is_user: false, mes: 'Rain.', swipes: ['a', 'Rain.'], swipe_id: 1, extra: { reasoning: ' <b>hm</b> ' } }, 3, cast, { last: true, canSwipe: true });
    assert.match(reply, /^<article class="dwe-msg dwe-msg-reply" data-i="3"><details class="dwe-thoughts"><summary>Thoughts<\/summary><div class="dwe-thoughts-text">&lt;b&gt;hm&lt;\/b&gt;<\/div>/);
    assert.match(reply, /aria-label="Version 2 of 2">2\/2</);
    assert.match(reply, /data-action="chapter-regenerate"/);
    const note = messageHtml({ is_user: false, is_system: true, mes: 'A note.' }, 1, cast);
    assert.match(note, /dwe-msg-note/);
    assert.match(note, /Not sent to the AI/);
    const own = messageHtml({ name: 'Jack', is_user: true, mes: 'I nod.' }, 4, cast, { last: true });
    assert.match(own, /^<article class="dwe-msg dwe-msg-own" data-i="4" style="--dwe-char:#7fb4ff">/);
    assert.match(own, /<span class="dwe-say-name">Jack<\/span><div class="dwe-bubble dwe-msg-body"><div class="dwe-par dwe-txt">I nod\.<\/div>/);
    assert.match(own, /src="\/user\/files\/dwe-portrait-char_jack0001-1\.png"/);
    assert.ok(!/chapter-regenerate/.test(own), 'only a reply can be asked for again');
    assert.deepEqual([kindOf({ is_user: true }), kindOf({ is_system: true }), kindOf({})], ['own', 'note', 'reply']);
    assert.equal(shownText({ mes: 'a', extra: { display_text: 'b' } }), 'b');
    assert.equal(thoughtsOf({ extra: {} }), '');
});

test('several players write under their joined name, in the first one\'s colours', () => {
    const both = makeCast(library, [jack, eli], []);
    const look = ownLook({ name: 'Jack and Eli', is_user: true }, both);
    assert.deepEqual([look.name, look.color, look.picture, look.initial], ['Jack and Eli', '#7fb4ff', '', 'J']);
    assert.equal(ownLook({ name: 'Eli', is_user: true }, both).name, 'Eli');
    assert.equal(ownLook({ name: 'Dazia', is_user: true }, cast).name, 'Jack', 'one player: always them, whatever name the message was sent under');
});

test('a message\'s buttons: Edit and Delete behind ⋯, the rest only on the newest reply, and deleting asks first', () => {
    const older = footHtml({ i: 2, kind: 'reply' });
    assert.match(older, /^<button type="button" class="dwe-tool dwe-tool-more" data-action="chapter-tools" data-i="2" aria-expanded="false"/);
    assert.ok(!/chapter-edit|chapter-delete|chapter-swipe|chapter-regenerate/.test(older));
    const open = footHtml({ i: 2, kind: 'own', last: true, open: true });
    assert.match(open, /aria-expanded="true".*data-action="chapter-edit" data-i="2">Edit<.*data-action="chapter-delete-ask" data-i="2">Delete</);
    const newest = footHtml({ i: 5, kind: 'reply', last: true, canSwipe: true, versions: { at: 1, of: 3 } });
    assert.match(newest, /data-way="left".*1\/3.*data-way="right".*Regenerate.*Continue.*chapter-tools/);
    assert.ok(!/chapter-swipe/.test(footHtml({ i: 5, kind: 'reply', last: true, canSwipe: false })), 'no swipe buttons where SillyTavern can\'t swipe from outside');
    const asking = footHtml({ i: 2, kind: 'reply', confirming: true });
    assert.match(asking, /Delete this message\?/);
    assert.match(asking, /data-action="chapter-delete-yes" data-i="2">Delete<.*data-action="chapter-delete-no">Keep</s);
    assert.deepEqual([versionsOf({}), versionsOf({ swipes: ['a', 'b', 'c'], swipe_id: 3 }), versionsOf({ swipes: ['a', 'b', 'c'], swipe_id: 1 })], [{ at: 1, of: 1 }, { at: 3, of: 3 }, { at: 2, of: 3 }]);
});

test('the edit box holds the text as written; the sending bubble and the options', () => {
    const edit = editHtml({ mes: '<say name="Mara">"x"</say> & more' }, 7);
    assert.match(edit, /<form class="dwe-ch-editform" data-action="chapter-edit-save" data-i="7">/);
    assert.match(edit, /name="text"[^>]*>&lt;say name=&quot;Mara&quot;&gt;&quot;x&quot;&lt;\/say&gt; &amp; more<\/textarea>/);
    assert.match(sendingHtml('On my way.', 'Jack', cast), /^<article class="dwe-msg dwe-msg-own dwe-msg-sending" data-i="-1"/);
    const options = optionsHtml('colours');
    assert.match(options, /value="names" data-action="chapter-marking">/);
    assert.match(options, /value="colours" data-action="chapter-marking" checked>/);
});

test('the frame: where you are, the options, the message list and the message box', () => {
    const world = { id: 'w_aaaa1111', name: 'Night <City>' };
    const campaign = { id: 'c_aaaa1111', name: 'Escrow' };
    const chapter = { id: 'ch_aaaa1111', title: '' };
    const story = { id: 's_aaaa1111', name: 'Jack', chapters: [{ id: 'ch_other111' }, chapter] };
    const html = chapterFrame({ world, campaign, story, chapter, players: [jack, eli], marking: 'names' }, { draft: 'half a <thought>' });
    assert.match(html, /<h1 class="dwe-ch-title">Chapter 2<\/h1>/, 'an untitled chapter goes by its number');
    assert.match(html, /Night &lt;City&gt;/);
    assert.match(html, /data-action="go" data-route="\{&quot;level&quot;:&quot;story&quot;,&quot;worldId&quot;:&quot;w_aaaa1111&quot;,&quot;campaignId&quot;:&quot;c_aaaa1111&quot;,&quot;storyId&quot;:&quot;s_aaaa1111&quot;\}" aria-label="Back to the story"/);
    assert.match(html, /placeholder="Write as Jack and Eli">half a &lt;thought&gt;<\/textarea>/);
    assert.match(html, /<form class="dwe-ch-compose" data-action="chapter-send">/);
    assert.match(html, /data-action="chapter-stop" hidden>Stop</);
    assert.match(html, /class="dwe-ch-options" hidden>/);
    assert.match(html, /data-action="close"/);
});
