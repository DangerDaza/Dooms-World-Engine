import test from 'node:test';
import assert from 'node:assert/strict';
import { writeRoll } from '../src/dice.js';
import { partsOf, messageHtml, toolCalls, footHtml, versionsOf, kindOf, shownText, thoughtsOf, ownLook, editHtml, sendingHtml, optionsHtml, markingChoicesHtml, chapterFrame, LOOKS, normalizeLook } from '../src/chapterScreens.js';
import { makeCast } from '../src/cast.js';
import { normalizeLibrary } from '../src/library.js';

const library = normalizeLibrary({ characters: [
    { id: 'char_jack0001', name: 'Jack', kind: 'player', color: '#7fb4ff', portrait: 'dwe-portrait-char_jack0001-1.png' },
    { id: 'char_mara0001', name: 'Mara', color: '#e0707c', bubble: { fill: true }, expressions: { joy: 'dwe-expr-char_mara0001-joy-2.png' } },
    { id: 'char_eli00001', name: 'Eli', kind: 'player' },
] });
const [jack, mara, eli] = library.characters;
const cast = makeCast(library, [jack], []);

test('a reply\'s rows: narration under the narrator\'s name, then each spoken line with its speaker\'s picture, name and colours', () => {
    const m = { name: 'Narrator', is_user: false, mes: 'Rain.\n\n<say name="Mara" mood="joy">"Hi."</say>\n\n<say name="Mara" mood="joy">"Again."</say> She turns. <say name="Mara" mood="joy">"Well?"</say> <say name="Mara" mood="anger">"Now."</say>' };
    const parts = partsOf(m, cast);
    assert.deepEqual(parts.map(p => p.key.split('|')[0]), ['dwe-row dwe-nar dwe-row-new', 'dwe-row dwe-say dwe-say-filled dwe-row-new', 'dwe-row dwe-nar dwe-row-new', 'dwe-row dwe-say dwe-say-filled dwe-row-new', 'dwe-row dwe-say dwe-say-filled dwe-row-new']);
    assert.equal(parts[0].html, '<div class="dwe-row dwe-nar dwe-row-new"><div class="dwe-row-main"><div class="dwe-row-head"><span class="dwe-row-name">Narrator</span></div><div class="dwe-row-text dwe-txt">Rain.</div></div></div>');
    assert.equal(parts[1].text, '<span class="dwe-q">&quot;Hi.&quot;</span><br><span class="dwe-q">&quot;Again.&quot;</span>', 'back-to-back lines share one row');
    assert.match(parts[1].html, /^<div class="dwe-row dwe-say dwe-say-filled dwe-row-new" style="--dwe-char:#e0707c;--dwe-fill:#e0707c;--dwe-ink:hsl\(174 65% 88%\)"><div class="dwe-row-main"><span class="dwe-row-pic"><img src="\/user\/files\/dwe-expr-char_mara0001-joy-2\.png" alt="" decoding="async"><\/span>/);
    assert.match(parts[1].html, /<div class="dwe-row-head"><span class="dwe-row-name">Mara<\/span><span class="dwe-row-role">Speaking<\/span><\/div><div class="dwe-row-text dwe-txt">/);
    assert.match(parts[3].html, /dwe-row-name">Mara</, 'after narration the speaker is shown again');
    assert.match(parts[4].html, /<span class="dwe-row-pic"><span class="dwe-row-letter" aria-hidden="true">M<\/span><\/span>/, 'a new mood with no picture of its own shows the speaker again, by their letter');
    for (const p of parts) assert.ok(p.html.includes(p.text), 'the text sits inside the element, so it alone can be replaced');
    for (const p of parts) assert.equal(p.html.split('dwe-txt').length, 2, 'one place for the text in each row');
});

test('one speaker carrying on with the same face gets no second picture or name; a nameless speaker is Unknown', () => {
    const m = { is_user: false, mes: '<say name="Guard" mood="anger">"Halt."</say>\n\n```\nsign\n```\n\n<say name="Guard" mood="anger">"You."</say><say name="Guard" mood="fear">"Oh."</say>' };
    const parts = partsOf(m, cast);
    assert.deepEqual(parts.map(p => p.key.split('|')[0]), ['dwe-row dwe-say dwe-row-new', 'dwe-row dwe-nar dwe-nar-code dwe-row-new', 'dwe-row dwe-say dwe-row-new', 'dwe-row dwe-say dwe-row-again']);
    assert.match(parts[3].html, /^<div class="dwe-row dwe-say dwe-row-again" style="[^"]+"><span class="dwe-row-indent" aria-hidden="true"><\/span><div class="dwe-row-main"><div class="dwe-row-text dwe-txt">/);
    assert.ok(!/dwe-row-name|dwe-row-pic/.test(parts[3].html));
    const [rule] = partsOf({ is_user: false, mes: '---' }, cast);
    assert.ok(/dwe-nar-bare/.test(rule.key) && !/dwe-row-head/.test(rule.html), 'a scene break has no name over it');
    const [nameless, coloured] = partsOf({ is_user: false, mes: '<say>"Who?"</say> Then: <font color=#22aa66>"Sit."</font>' }, cast).filter(p => /dwe-say/.test(p.key));
    assert.match(nameless.html, /^<div class="dwe-row dwe-say dwe-say-unknown dwe-row-new"><div class="dwe-row-main"><div class="dwe-row-head"><span class="dwe-row-name">Unknown<\/span>/, 'no name and no colour: nobody\'s colour, and no picture');
    assert.match(coloured.html, /^<div class="dwe-row dwe-say dwe-say-unknown dwe-row-new" style="--dwe-char:#22aa66"><div class="dwe-row-main"><div class="dwe-row-head"><span class="dwe-row-name">Unknown<\/span>/, 'a colour nobody has keeps the colour');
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

test('a whole message: thoughts folded away, a note marked, the player\'s own as one row under their name', () => {
    const reply = messageHtml({ is_user: false, mes: 'Rain.', swipes: ['a', 'Rain.'], swipe_id: 1, extra: { reasoning: ' <b>hm</b> ' } }, 3, cast, { last: true, canSwipe: true });
    assert.match(reply, /^<article class="dwe-msg dwe-msg-reply" data-i="3"><details class="dwe-thoughts"><summary>Thoughts<\/summary><div class="dwe-thoughts-text">&lt;b&gt;hm&lt;\/b&gt;<\/div>/);
    assert.match(reply, /aria-label="Version 2 of 2">2\/2</);
    assert.match(reply, /data-action="chapter-regenerate"/);
    const note = messageHtml({ is_user: false, is_system: true, mes: 'A note.' }, 1, cast);
    assert.match(note, /dwe-msg-note/);
    assert.match(note, /Not sent to the AI/);
    assert.ok(/dwe-nar-bare/.test(note) && !/Narrator/.test(note), 'a note is not the narrator\'s');
    const own = messageHtml({ name: 'Jack', is_user: true, mes: 'I nod.' }, 4, cast, { last: true });
    assert.match(own, /^<article class="dwe-msg dwe-msg-own" data-i="4"><div class="dwe-row dwe-own dwe-row-new" style="--dwe-char:#7fb4ff"><div class="dwe-row-main"><span class="dwe-row-pic"><img /);
    assert.match(own, /<span class="dwe-row-name">Jack<\/span><span class="dwe-row-role">You<\/span><\/div><div class="dwe-row-text dwe-msg-body"><div class="dwe-par dwe-txt">I nod\.<\/div><\/div><\/div><\/div><div class="dwe-msg-foot">/);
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
    assert.match(newest, /title="Next version\. After the last one, a new reply is written\."/);
    assert.match(footHtml({ i: 0, kind: 'reply', last: true, canSwipe: true, versions: { at: 1, of: 2 } }), /title="Next version\. After the last one, back to the first\."/, 'the first message goes round its versions');
    const asking = footHtml({ i: 2, kind: 'reply', confirming: true });
    assert.match(asking, /Delete this message\?/);
    assert.match(asking, /data-action="chapter-delete-yes" data-i="2">Delete<.*data-action="chapter-delete-no">Keep</s);
    assert.deepEqual([versionsOf({}), versionsOf({ swipes: ['a', 'b', 'c'], swipe_id: 3 }), versionsOf({ swipes: ['a', 'b', 'c'], swipe_id: 1 })], [{ at: 1, of: 1 }, { at: 3, of: 3 }, { at: 2, of: 3 }]);
});

test('"Send again" stands on the player\'s own newest message while nothing answers it, and nowhere else', () => {
    const waiting = footHtml({ i: 3, kind: 'own', last: true, again: true });
    assert.match(waiting, /^<button type="button" class="dwe-tool dwe-tool-again" data-action="chapter-again"[^>]*>Send again<\/button><button type="button" class="dwe-tool dwe-tool-more"/, 'first of the message\'s buttons, before ⋯');
    assert.ok(!footHtml({ i: 3, kind: 'own', last: true }).includes('chapter-again'), 'not while a reply is being written or a failed reply\'s note offers it');
    assert.ok(!footHtml({ i: 2, kind: 'own', again: true }).includes('chapter-again'), 'not on an older message');
    assert.ok(!footHtml({ i: 3, kind: 'reply', last: true, again: true }).includes('chapter-again'), 'not on a reply: it has Regenerate and Continue');
    assert.ok(!footHtml({ i: 3, kind: 'note', last: true, again: true }).includes('chapter-again'));
    assert.ok(!footHtml({ i: 3, kind: 'own', last: true, again: true, locked: true }).includes('chapter-again'), 'never in a finished chapter');
    assert.ok(messageHtml({ is_user: true, name: 'Jack', mes: 'I open the door.' }, 3, cast, { last: true, again: true }).includes('data-action="chapter-again"'));
});

test('the edit box holds the text as written; the message being sent and the options', () => {
    const edit = editHtml({ mes: '<say name="Mara">"x"</say> & more' }, 7);
    assert.match(edit, /<form class="dwe-ch-editform" data-action="chapter-edit-save" data-i="7">/);
    assert.match(edit, /name="text"[^>]*>&lt;say name=&quot;Mara&quot;&gt;&quot;x&quot;&lt;\/say&gt; &amp; more<\/textarea>/);
    assert.match(sendingHtml('On my way.', 'Jack', cast), /^<article class="dwe-msg dwe-msg-own dwe-msg-sending" data-i="-1"/);
    const options = optionsHtml('colours');
    assert.match(options, /value="names" data-action="chapter-marking">/);
    assert.match(options, /value="colours" data-action="chapter-marking" checked>/);
    assert.match(options, /value="both" data-action="chapter-marking">\s*<span><strong>Both<\/strong>/, 'the third way: by name and by colour at once');
    assert.equal((options.match(/data-action="chapter-marking"/g) || []).length, 3);
    assert.match(optionsHtml('both'), /value="both" data-action="chapter-marking" checked>/);
    assert.match(optionsHtml(''), /value="both" data-action="chapter-marking" checked>/, 'nothing chosen yet: both, where it starts');
    assert.match(markingChoicesHtml('setting-marking', 'names'), /value="names" data-action="setting-marking" checked>/, 'the same three choices are handed to Settings, under its own action');
    assert.match(options, /How Doom Scroll looks/);
    assert.match(options, /value="rows" data-action="chapter-look" checked>/, 'rows unless told otherwise');
    assert.match(optionsHtml('names', 'cards'), /value="cards" data-action="chapter-look" checked>/);
    assert.ok(!/bubble/i.test(options), 'it is Doom Scroll here, not bubble chat');
    assert.deepEqual([LOOKS, normalizeLook('cards'), normalizeLook('nope'), normalizeLook()], [['rows', 'cards'], 'cards', 'rows', 'rows']);
});

test('the frame: where you are, the options, the message list and the message box', () => {
    const world = { id: 'w_aaaa1111', name: 'Night <City>' };
    const campaign = { id: 'c_aaaa1111', name: 'Escrow' };
    const chapter = { id: 'ch_aaaa1111', title: '' };
    const story = { id: 's_aaaa1111', name: 'Jack', chapters: [{ id: 'ch_other111' }, chapter] };
    const html = chapterFrame({ world, campaign, story, chapter, players: [jack, eli], marking: 'names' }, { draft: 'half a <thought>' });
    assert.match(html, /^<div class="dwe-chapter dwe-look-rows">/);
    assert.match(chapterFrame({ world, campaign, story, chapter, players: [jack], marking: 'names' }, { look: 'cards' }), /^<div class="dwe-chapter dwe-look-cards">/);
    assert.match(html, /<h1 class="dwe-ch-title">Chapter 2<\/h1>/, 'an untitled chapter goes by its number');
    assert.match(html, /Night &lt;City&gt;/);
    assert.match(html, /data-action="go" data-route="\{&quot;level&quot;:&quot;story&quot;,&quot;worldId&quot;:&quot;w_aaaa1111&quot;,&quot;campaignId&quot;:&quot;c_aaaa1111&quot;,&quot;storyId&quot;:&quot;s_aaaa1111&quot;\}" aria-label="Back to the story"/);
    assert.match(html, /placeholder="Write as Jack and Eli">half a &lt;thought&gt;<\/textarea>/);
    assert.match(html, /<form class="dwe-ch-compose" data-action="chapter-send">/);
    assert.match(html, /<div class="dwe-ch-messages"><\/div>\s*<div class="dwe-ch-failed"><\/div>/, 'a failed reply\'s note has its place right under the messages');
    assert.match(html, /data-action="chapter-stop" hidden>Stop</);
    assert.match(html, /class="dwe-ch-options" hidden>/);
    assert.ok(!html.includes('data-action="close"'), 'Doom Scroll stands where SillyTavern\'s chat was: it has no ✕ of its own');
});

test('the message SillyTavern keeps a dice tool call in shows the roll, and is not marked as kept from the AI', () => {
    const tag = writeRoll('check', { who: 'Jack', stat: 'Dexterity', difficulty: 'Medium', d20: '14', mod: '3', prof: '2', total: '19', dc: '15', result: 'success' }, { sealed: true });
    const m = { is_user: false, is_system: true, mes: tag, extra: { isSmallSys: true, tool_invocations: [{ name: 'dwe_roll' }] } };
    assert.equal(toolCalls(m), true);
    assert.equal(toolCalls({ is_system: true, mes: 'A note.' }), false);
    const html = messageHtml(m, 2, cast);
    assert.match(html, /dwe-roll/);
    assert.doesNotMatch(html, /Not sent to the AI/);
});
