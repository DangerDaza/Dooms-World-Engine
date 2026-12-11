import test from 'node:test';
import assert from 'node:assert/strict';
import { inlineHtml } from '../src/inline.js';
import { blocksOf, segmentsOf, plainText, speakerKey, normalizeMarking, MARKINGS } from '../src/speech.js';

test('inline marks become markup, and nothing else can', () => {
    assert.equal(inlineHtml('She *smiles* and **nods**, ~~not~~ "hello" there'),
        'She <em>smiles</em> and <strong>nods</strong>, <s>not</s> <span class="dwe-q">&quot;hello&quot;</span> there');
    assert.equal(inlineHtml('“Curly quotes” and `code *stays*`\nnext line'), '<span class="dwe-q">“Curly quotes”</span> and <code>code *stays*</code><br>next line');
    assert.equal(inlineHtml('2 * 3 * 4 and a lone " quote and snake_case_name'), '2 * 3 * 4 and a lone &quot; quote and snake_case_name', 'marks without a partner stay as typed');
    const hostile = inlineHtml('<script>alert(1)</script> <img src=x onerror=alert(1)> <b>bold</b> <font color=#ff0000>red</font> <font color="javascript:x" onclick="x()">bad</font> <a href="javascript:x">link</a>');
    assert.equal(hostile, '&lt;script&gt;alert(1)&lt;/script&gt; &lt;img src=x onerror=alert(1)&gt; <strong>bold</strong> <span style="color:#ff0000">red</span> <span>bad</span> &lt;a href=<span class="dwe-q">&quot;javascript:x&quot;</span>&gt;link&lt;/a&gt;');
    assert.ok(!/<(script|img|a)\b/i.test(hostile) && !/onclick|onerror=alert\(1\)>/.test(hostile.replace(/&lt;.*?&gt;/g, '')));
});

test('while text is still being written, a mark without its partner holds to the end', () => {
    assert.equal(inlineHtml('He said *softly, "wait', { open: true }), 'He said <em>softly, <span class="dwe-q">&quot;wait</span></em>');
    assert.equal(inlineHtml('He said *softly, "wait'), 'He said *softly, &quot;wait');
});

test('a message is cut at its speaker marks: say tags by name, font tags by colour when they colour a quote', () => {
    const segs = segmentsOf('Rain. <say name="Mara" mood="Joy">"Hi."</say> She nods. <font color=#E0707C>"Bye."</font> A <font color=#00ff00>green</font> light.');
    assert.deepEqual(segs.map(s => [s.kind, s.name, s.mood, s.color, s.text]), [
        ['narration', '', '', '', 'Rain. '],
        ['speech', 'Mara', 'joy', '', '"Hi."'],
        ['narration', '', '', '', ' She nods. '],
        ['speech', '', '', '#e0707c', '"Bye."'],
        ['narration', '', '', '', ' A <font color=#00ff00>green</font> light.'],
    ]);
    assert.equal(segmentsOf('<font color=#abc>“Short hex.”</font>')[0].color, '#aabbcc');
    assert.equal(plainText('Rain. <say name="Mara" mood="joy">"Hi."</say>'), 'Rain. "Hi."');
    assert.deepEqual([speakerKey(' Mara '), speakerKey('', '#AABBCC')], ['mara', '#aabbcc']);
    assert.deepEqual([normalizeMarking('colours'), normalizeMarking('x'), MARKINGS[0]], ['colours', 'names', 'names']);
});

test('blocks: narration paragraphs and spoken lines, one speaker\'s back-to-back lines joined', () => {
    const blocks = blocksOf('Rain falls.\n\n<say name="Mara" mood="joy">"Hi."</say> <say name="Mara" mood="joy">"Again."</say>\n\n<say name="Mara" mood="anger">"Now."</say>\n\n<say name="Eli">"Yo."</say>\n\n---\n\n# Later\n\n- one\n- two\n\n> aside');
    assert.deepEqual(blocks.map(b => [b.kind, b.name, b.mood]), [
        ['narration', '', ''], ['speech', 'Mara', 'joy'], ['speech', 'Mara', 'anger'], ['speech', 'Eli', ''],
        ['narration', '', ''], ['narration', '', ''], ['narration', '', ''], ['narration', '', ''],
    ]);
    assert.equal(blocks[1].html, '<span class="dwe-q">&quot;Hi.&quot;</span> <span class="dwe-q">&quot;Again.&quot;</span>');
    assert.deepEqual(blocks.slice(4).map(b => b.html), ['<hr class="dwe-rule">', '<strong class="dwe-heading">Later</strong>', '<ul class="dwe-listing"><li>one</li><li>two</li></ul>', '<blockquote class="dwe-aside">aside</blockquote>']);
});

test('blocks: a tag with no name is still a spoken line, a player\'s own text is never read for tags, code is kept as written', () => {
    assert.deepEqual(blocksOf('<say>"no name"</say> and <say name="">"empty"</say>').map(b => b.kind), ['speech', 'narration', 'speech']);
    const own = blocksOf('I say <say name="X">"hi"</say>', { speech: false });
    assert.equal(own.length, 1);
    assert.equal(own[0].kind, 'narration');
    assert.match(own[0].html, /&lt;say name=/);
    const code = blocksOf('Text\n```js\nlet a = "<b>";\n```\nafter');
    assert.deepEqual(code.map(b => b.kind), ['narration', 'code', 'narration']);
    assert.equal(code[1].html, '<pre class="dwe-code"><code>let a = &quot;&lt;b&gt;&quot;;</code></pre>');
    assert.deepEqual(blocksOf('').length, 0);
    assert.deepEqual(blocksOf(null).length, 0);
});

test('blocks while streaming: a half-written tag is held back, an open one runs to the end', () => {
    assert.deepEqual(blocksOf('Rain. <say name="Mara" mood="jo', { streaming: true }).map(b => b.html), ['Rain.']);
    assert.deepEqual(blocksOf('Rain. <', { streaming: true }).map(b => b.html), ['Rain.']);
    assert.deepEqual(blocksOf('A <font color=#e0707c>', { streaming: true }).map(b => b.html), ['A'], 'no empty line for a mark with nothing in it yet');
    const open = blocksOf('Rain. <say name="Mara" mood="joy">"Hi the', { streaming: true });
    assert.deepEqual(open.map(b => [b.kind, b.name, b.html]), [['narration', '', 'Rain.'], ['speech', 'Mara', '<span class="dwe-q">&quot;Hi the</span>']]);
    assert.equal(blocksOf('Rain. <say name="Mara" mood="joy">"Hi the')[1].html, '&quot;Hi the', 'once finished, an unclosed quote is only a quote mark');
    // every prefix of a reply reads without throwing and never shows a raw speaker tag
    const reply = 'Mara looks up.\n\n<say name="Mara" mood="amusement">"Nine days of *rain* and you pick tonight?"</say> She laughs.\n\n<font color=#22aa66>"Sit."</font>';
    for (let i = 0; i <= reply.length; i++) {
        const html = blocksOf(reply.slice(0, i), { streaming: true }).map(b => b.html).join('|');
        assert.ok(!/&lt;\/?(say|font)/.test(html), `at ${i}: ${html}`);
    }
});
