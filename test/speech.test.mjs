import test from 'node:test';
import assert from 'node:assert/strict';
import { inlineHtml } from '../src/inline.js';
import { blocksOf, segmentsOf, plainText, speakerKey, normalizeMarking, MARKINGS, DEFAULT_MARKING, marksNames, marksColours } from '../src/speech.js';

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
    assert.deepEqual(MARKINGS, ['names', 'colours', 'both']);
    assert.deepEqual([normalizeMarking('colours'), normalizeMarking('names'), normalizeMarking('x'), normalizeMarking(''), DEFAULT_MARKING], ['colours', 'names', 'both', 'both', 'both'], 'both is where it starts');
    assert.deepEqual(MARKINGS.map(m => [marksNames(m), marksColours(m)]), [[true, false], [false, true], [true, true]]);
});

test('a speaker marked both ways: one font tag carries the colour, the name and the mood', () => {
    const read = (text) => segmentsOf(text).map(s => [s.kind, s.name, s.mood, s.color, s.text]);
    assert.deepEqual(read('Rain. <font color=#E0707C name="Mara" mood="Joy">"Hi."</font> She nods.'), [
        ['narration', '', '', '', 'Rain. '],
        ['speech', 'Mara', 'joy', '#e0707c', '"Hi."'],
        ['narration', '', '', '', ' She nods.'],
    ]);
    assert.deepEqual(read('<font name="Mara" color="#abc">Not even a quotation mark.</font>'), [['speech', 'Mara', '', '#aabbcc', 'Not even a quotation mark.']], 'a font tag that names a speaker is theirs whatever it colours, with the attributes in any order');
    assert.deepEqual(read('<font name="Mara" mood="joy">"No colour."</font>'), [['speech', 'Mara', 'joy', '', '"No colour."']], 'the colour forgotten: still her line');
    assert.deepEqual(read('<font color=#e0707c>"No name."</font>'), [['speech', '', '', '#e0707c', '"No name."']], 'the name forgotten: a line in a colour, as DES writes one');
    assert.deepEqual(read('<font color=#e0707c name="">"Empty name."</font>'), [['speech', '', '', '#e0707c', '"Empty name."']]);

    // The same thing as a model may write it of its own accord
    assert.deepEqual(read('<say name="Mara" mood="joy" color="#E0707C">"Hi."</say>'), [['speech', 'Mara', 'joy', '#e0707c', '"Hi."']], 'a say tag that carries the colour');
    assert.deepEqual(read('<say name="Mara" color="red">"Hi."</say>'), [['speech', 'Mara', '', '', '"Hi."']], 'only a colour written as a number counts');
    assert.deepEqual(read('<say name="Mara" mood="joy"><font color=#e0707c>"Hi."</font></say> Rain.'), [
        ['speech', 'Mara', 'joy', '#e0707c', '"Hi."'],
        ['narration', '', '', '', ' Rain.'],
    ], 'a font tag just inside a say tag: its colour is the speaker\'s, and neither tag is left in the words');
    assert.deepEqual(read('<font color=#e0707c><say name="Mara" mood="joy">"Hi."</say></font> Rain.'), [
        ['speech', 'Mara', 'joy', '#e0707c', '"Hi."'],
        ['narration', '', '', '', ' Rain.'],
    ], 'a font tag round a say tag: the same');
    assert.deepEqual(read('<say name="Mara" color="#112233"><font color=#e0707c>"Hi."</font></say>'), [['speech', 'Mara', '', '#112233', '"Hi."']], 'the say tag\'s own colour comes first');

    // Coloured words inside a line stay coloured words
    assert.deepEqual(read('<say name="Mara">"The sign says <font color=#ff0000>DANGER</font>, see?"</say>'), [['speech', 'Mara', '', '', '"The sign says <font color=#ff0000>DANGER</font>, see?"']]);
    assert.deepEqual(read('<say name="Mara"><font color=#e0707c>"It says <font color=#ff0000>DANGER</font>, see?"</font></say> Rain.'), [
        ['speech', 'Mara', '', '#e0707c', '"It says <font color=#ff0000>DANGER</font>, see?"'],
        ['narration', '', '', '', ' Rain.'],
    ], 'and the closing tag of such words is theirs, not the line\'s');
    assert.deepEqual(read('<font color=#e0707c name="Mara">"It says <font color=#ff0000>DANGER"</font> Rain.'), [
        ['speech', 'Mara', '', '#e0707c', '"It says <font color=#ff0000>DANGER"'],
        ['narration', '', '', '', ' Rain.'],
    ], 'inside a font tag the first closing tag ends the line, as it always did');

    const blocks = blocksOf('<font color=#e0707c name="Mara" mood="joy">"Hi."</font> <font color=#e0707c name="Mara" mood="joy">"Again."</font>\n\n<font color=#123456 name="Guard">"Halt."</font>');
    assert.deepEqual(blocks.map(b => [b.kind, b.name, b.mood, b.color]), [['speech', 'Mara', 'joy', '#e0707c'], ['speech', 'Guard', '', '#123456']], 'one speaker\'s lines are joined by the name');
    assert.equal(blocks[0].html, '<span class="dwe-q">&quot;Hi.&quot;</span> <span class="dwe-q">&quot;Again.&quot;</span>', 'no tag is left in the words');
    assert.equal(plainText('Rain. <font color=#e0707c name="Mara" mood="joy">"Hi."</font>'), 'Rain. "Hi."');

    // While it is being written
    assert.deepEqual(blocksOf('Rain. <font color=#e0707c name="Mara" mo', { streaming: true }).map(b => b.html), ['Rain.'], 'a half-written tag is held back');
    const open = blocksOf('Rain. <font color=#e0707c name="Mara" mood="joy">"Hi, I', { streaming: true });
    assert.deepEqual(open.map(b => [b.kind, b.name, b.color]), [['narration', '', ''], ['speech', 'Mara', '#e0707c']], 'an open one runs to the end');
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
