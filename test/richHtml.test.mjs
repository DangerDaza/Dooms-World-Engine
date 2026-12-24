import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlPieces, withoutComments, withBreaks, cleanHtml, useCleaner, sillyTavernCleaner, BLOCK_TAGS } from '../src/richHtml.js';
import { blocksOf } from '../src/speech.js';
import { partsOf } from '../src/chapterScreens.js';
import { makeCast } from '../src/cast.js';

const PLATE = '<div style="background: #2b2b2b; color: #d8d8d8; padding: 12px;">\nMOURNE\nPROPERTY OF BAM\n</div>';
const REPLY = `Rannveig turns the plate over and holds it up to the lamp.\n<!-- GFX_START -->\n${PLATE}\n<!-- GFX_END -->\n\n<say name="Rannveig" mood="amusement">"There you are."</say>`;

/** A stand-in for DOMPurify: marks what it was handed, so a test can see the block went through it. */
const marking = (raw) => `[clean]${raw.replace(/<script[\s\S]*?<\/script>/gi, '')}`;

test('comments go, wherever they stand, and one never closed runs to the end', () => {
    assert.equal(withoutComments('a <!-- GFX_START -->b<!--\nx\n-->c'), 'a bc');
    assert.equal(withoutComments('a <!-- never closed'), 'a ');
});

test('a block of HTML is cut from the words, from its opening tag to the one that closes it', () => {
    assert.deepEqual(htmlPieces('Before.\n<div a="1"><div>in</div> still</div>\nAfter.'), [
        { text: 'Before.\n' }, { html: '<div a="1"><div>in</div> still</div>' }, { text: '\nAfter.' },
    ]);
    assert.deepEqual(htmlPieces('A <img src="x.png"> B <hr/> C'), [{ text: 'A ' }, { html: '<img src="x.png">' }, { text: ' B ' }, { html: '<hr/>' }, { text: ' C' }]);
    assert.deepEqual(htmlPieces('Open <table><tr><td>1'), [{ text: 'Open ' }, { html: '<table><tr><td>1' }], 'one not closed yet runs to the end');
    assert.deepEqual(htmlPieces('<b>bold</b> <divider> <font color=#fff>"Hi"</font> <p>para</p>'), [{ text: '<b>bold</b> <divider> <font color=#fff>"Hi"</font> <p>para</p>' }], 'only the block elements, never a speaker\'s mark or a word in bold');
    assert.ok(!BLOCK_TAGS.includes('p') && !BLOCK_TAGS.includes('font') && !BLOCK_TAGS.includes('span'));
});

test('line breaks inside a block are drawn as SillyTavern draws them', () => {
    assert.equal(withBreaks('<table>\n  <tr>\n    <td>a\nb</td>\n  </tr>\n</table>'), '<table><tr><td>a<br>b</td></tr></table>');
    assert.equal(withBreaks('<pre>a\n b</pre>'), '<pre>a\n b</pre>');
});

test('without a cleaner (as under Node) a block is shown as text, escaped, as before', () => {
    useCleaner(null);
    assert.equal(cleanHtml('<div onclick="x()">Hi</div>'), '&lt;div onclick=&quot;x()&quot;&gt;Hi&lt;/div&gt;');
});

test('a reply\'s HTML is its own block, cleaned; comments are gone and the speakers are read as before', (t) => {
    useCleaner(marking);
    t.after(() => useCleaner(null));
    const blocks = blocksOf(REPLY);
    assert.deepEqual(blocks.map(b => b.kind), ['narration', 'html', 'speech']);
    assert.equal(blocks[1].html, '[clean]<div style="background: #2b2b2b; color: #d8d8d8; padding: 12px;">MOURNE<br>PROPERTY OF BAM</div>', 'a break between words is a line, one beside a tag is layout');
    assert.ok(!blocks.some(b => b.html.includes('GFX')), 'no comment shows');
    assert.equal(blocks[2].name, 'Rannveig');
    assert.equal(blocksOf('A <div>x<script>alert(1)</script></div>')[1].html, '[clean]<div>x</div>', 'what is drawn is what the cleaner gave back');
    useCleaner((raw) => raw.replace(/<style>[\s\S]*?<\/style>/, ''));
    assert.deepEqual(blocksOf('A\n<style>x{}</style>\nB').map(b => b.kind), ['narration', 'narration'], 'a block the cleaner left nothing of leaves no row');
    useCleaner(marking);
    assert.equal(blocksOf('```\n<div>code</div> <!-- kept -->\n```')[0].kind, 'code', 'inside a code fence it is code, comment and all');
    assert.ok(blocksOf('```\n<!-- kept -->\n```')[0].html.includes('&lt;!-- kept --&gt;'));
});

test('while it streams: a half-written tag or comment is held back, and an open block is drawn as far as it goes', (t) => {
    useCleaner(marking);
    t.after(() => useCleaner(null));
    const at = (text) => blocksOf(text, { streaming: true }).map(b => [b.kind, b.html]);
    assert.deepEqual(at('She holds it up.\n<!-- GFX_ST'), [['narration', 'She holds it up.']]);
    assert.deepEqual(at('She holds it up.\n<!'), [['narration', 'She holds it up.']]);
    assert.deepEqual(at('She holds it up.\n<div style="font-family: Georgia, serif; backgro'), [['narration', 'She holds it up.']]);
    assert.deepEqual(at('She holds it up.\n<div style="color: #ddd">\nMOURNE\nPROP'), [['narration', 'She holds it up.'], ['html', '[clean]<div style="color: #ddd">MOURNE<br>PROP']]);
});

test('a note tag inside the words still comes out as its note, and the player\'s own HTML is drawn too', (t) => {
    useCleaner(marking);
    t.after(() => useCleaner(null));
    assert.deepEqual(blocksOf('Rain.\n<div>plate</div>\n<items>\nadd: rope\n</items>').map(b => b.kind), ['narration', 'html', 'note']);
    assert.deepEqual(blocksOf('I write <div>a sign</div>', { speech: false, own: true }).map(b => b.kind), ['narration', 'html']);
});

test('Doom Scroll draws the block in a row of its own with no name over it; a message of comments alone shows nothing', (t) => {
    useCleaner(marking);
    t.after(() => useCleaner(null));
    const cast = makeCast({ characters: [] });
    const parts = partsOf({ mes: REPLY, is_user: false, name: 'Narrator' }, cast);
    const rich = parts.find(p => p.kind === 'html');
    assert.ok(rich, JSON.stringify(parts.map(p => p.kind)));
    assert.match(rich.html, /class="dwe-row dwe-nar dwe-nar-html dwe-nar-bare dwe-row-new"/);
    assert.match(rich.html, /class="dwe-row-text dwe-txt dwe-rich">\[clean\]<div/);
    assert.ok(!rich.html.includes('dwe-row-name'));
    assert.deepEqual(partsOf({ mes: '<!-- GFX_START --><!-- GFX_END -->', is_user: false, name: 'Narrator' }, cast), []);
});

test('SillyTavern\'s DOMPurify is asked the way SillyTavern asks it, with style blocks kept out', () => {
    let seen;
    const clean = sillyTavernCleaner({ sanitize: (raw, config) => { seen = config; return `ok:${raw}`; } });
    assert.equal(clean('<div>x</div>'), 'ok:<div>x</div>');
    assert.equal(seen.MESSAGE_SANITIZE, true);
    assert.deepEqual(seen.FORBID_TAGS, ['style']);
    assert.equal(seen.RETURN_DOM, false);
});
