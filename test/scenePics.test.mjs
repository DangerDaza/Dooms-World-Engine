// Scene pictures, the pure half: a picture's tag and file (src/scenePicMarks.js), when one is due and what the
// model is asked (src/scenePics.js), and how Doom Scroll reads a reply that carries one.
import test from 'node:test';
import assert from 'node:assert/strict';

import * as M from '../src/scenePicMarks.js';
import * as S from '../src/scenePics.js';
import { NOTE_TAGS, withoutNotes } from '../src/speech.js';
import { partsOf } from '../src/chapterScreens.js';
import { makeCast } from '../src/cast.js';
import { linesOf as memoryLines } from '../src/memoryPass.js';
import { trimScenes } from '../src/sceneTracker.js';

const CH = 'ch_ab12cd34ef';
const FILE = `dwe-scene-${CH}-1765730000000.webp`;
const TAG = `<pic file="${FILE}" w="1536" h="864"/>`;
const reply = (mes, extra = {}) => ({ name: 'Narrator', is_user: false, mes, ...extra });
const own = (mes) => ({ name: 'Jack', is_user: true, mes });

test('a scene picture\'s file: ours, flat, and named after its chapter', () => {
    assert.equal(M.sceneFileName(CH, 'image/webp', 1765730000000.7), FILE);
    assert.equal(M.sceneFileName(CH, 'image/png', 1765730000000), `dwe-scene-${CH}-1765730000000.png`);
    assert.equal(M.sceneFileName(CH, 'image/svg+xml', 1), '', 'only the kinds of picture a browser draws safely');
    assert.equal(M.sceneFileName('../etc', 'image/png', 1765730000000), '');
    assert.equal(M.sceneFileName('', 'image/png', 1765730000000), '');
    assert.ok(M.isSceneFile(FILE));
    for (const bad of ['dwe-portrait-char_ab12cd34ef-1.png', `../${FILE}`, `x/${FILE}`, `dwe-scene-${CH}-1765730000000.svg`, `dwe-scene-${CH}-1765730000000.webp?x=1`, `dwe-scene-${CH}.webp`, '', null, 7]) assert.equal(M.isSceneFile(bad), false, String(bad));
    assert.equal(M.chapterOfFile(FILE), CH);
    assert.equal(M.chapterOfFile('dwe-world-w_1.json'), '');
    assert.equal(M.fileAddress(FILE), `/user/files/${FILE}`);
    assert.match(FILE, /^[A-Za-z0-9_.-]+$/, 'only what SillyTavern takes in a file name');
});

test('the tag: written with the picture\'s size, read back, and nothing but a scene picture is one', () => {
    assert.equal(M.picTag({ file: FILE, width: 1536, height: 864 }), TAG);
    assert.equal(M.picTag({ file: FILE }), `<pic file="${FILE}"/>`);
    assert.equal(M.picTag({ file: FILE, width: 1536, height: 0 }), `<pic file="${FILE}"/>`, 'a size is both sides or neither');
    assert.equal(M.picTag({ file: 'secrets.json', width: 1, height: 1 }), '');
    assert.deepEqual(M.readPic(`file="${FILE}" w="1536" h="864"`), { file: FILE, width: 1536, height: 864 });
    assert.deepEqual(M.readPic(`file='${FILE}' w=99999 h=5`), { file: FILE, width: 0, height: 0 }, 'a size out of all reason is no size');
    assert.equal(M.readPic('file="/etc/passwd"'), null);
    assert.equal(M.readPic('src="https://example.com/x.png"'), null);

    const text = `The rain eased.\n\n${TAG}`;
    assert.deepEqual(M.picsIn(text), [{ file: FILE, width: 1536, height: 864, raw: TAG }]);
    assert.deepEqual(M.picsIn('No picture here, only <picture>.'), []);
    assert.deepEqual(M.picsIn('<pic file="https://example.com/a.png"/>'), [], 'a pic tag that names no scene picture is not one');
    assert.deepEqual(M.picsIn(`\`\`\`\n${TAG}\n\`\`\``), [], 'a tag in a code box is shown as code');
});

test('a tag goes on the end of a reply, is swapped where it stands, and leaves without a trace', () => {
    assert.equal(M.withPic('The rain eased.  \n\n', TAG), `The rain eased.\n\n${TAG}`);
    assert.equal(M.withPic('', TAG), TAG);
    assert.equal(M.withPic('Words.', ''), 'Words.');
    const next = `dwe-scene-${CH}-1765730099999.webp`;
    const nextTag = M.picTag({ file: next, width: 864, height: 1536 });
    const mid = `One.\n\n${TAG}\n\nTwo, written after the picture.`;
    assert.equal(M.swapPic(mid, FILE, nextTag), `One.\n\n${nextTag}\n\nTwo, written after the picture.`);
    assert.equal(M.swapPic(mid, next, nextTag), mid, 'a picture the text does not carry changes nothing');
    assert.equal(M.withoutPic(mid, FILE), 'One.\n\nTwo, written after the picture.');
    assert.equal(M.withoutPic(`One.\n\n${TAG}`, FILE), 'One.');
    assert.equal(M.withoutPic(mid, next), mid);
    assert.equal(M.withoutPics(`One.\n\n${TAG}\n\n<pic file="x"/>`), 'One.', 'what the narrator is sent has no pic tag of any kind');
    assert.equal(M.withoutPics('No tags.  '), 'No tags.  ', 'a text without one is not touched at all');
});

test('a message has a picture when any version of it does', () => {
    assert.equal(M.hasPic(reply(`Words.\n\n${TAG}`)), true);
    assert.equal(M.hasPic(reply('Words.')), false);
    assert.equal(M.hasPic(reply('A new version.', { swipes: [`Words.\n\n${TAG}`, 'A new version.'], swipe_id: 1 })), true, 'so another version of a pictured reply is not drawn again by itself');
    assert.equal(M.hasPic(null), false);
    assert.equal(M.hasPic({ mes: 7 }), false);
});

test('nothing of a picture is sent to the narrator, and the chat itself is never touched', () => {
    const a = reply(`One.\n\n${TAG}`);
    const b = own('I look out.');
    const c = reply('Two.\n\n<scene>\nTime: dusk\n</scene>');
    const messages = [a, b, c];
    assert.equal(M.trimPics(messages), 1);
    assert.equal(messages[0].mes, 'One.');
    assert.notEqual(messages[0], a, 'a changed message is a copy');
    assert.equal(a.mes, `One.\n\n${TAG}`, 'the chat still holds the picture');
    assert.equal(messages[1], b);
    assert.equal(messages[2], c);
    assert.equal(M.trimPics(null), 0);

    // Beside the scene tracker's own trimming, in either order
    const both = [reply(`Old.\n\n<scene>\nTime: noon\n</scene>\n\n${TAG}`), reply('New.\n\n<scene>\nTime: dusk\n</scene>')];
    trimScenes(both);
    M.trimPics(both);
    assert.equal(both[0].mes, 'Old.');
    assert.match(both[1].mes, /Time: dusk/);
});

test('Doom Scroll draws the picture where its tag stands, and nothing else reads the tag as words', () => {
    assert.ok(NOTE_TAGS.pic && NOTE_TAGS.pic.single === true && !NOTE_TAGS.pic.own, 'a note tag of replies only');
    const cast = makeCast({ characters: [] }, [], []);
    const parts = partsOf(reply(`The rain eased.\n\n${TAG}`), cast);
    assert.equal(parts.length, 2);
    assert.match(parts[1].html, /class="dwe-row dwe-tagnote dwe-tagnote-pic"/);
    assert.match(parts[1].html, new RegExp(`<img class="dwe-scenepic-img" src="/user/files/${FILE}" alt="A picture of the scene" width="1536" height="864" loading="lazy"`));
    assert.match(parts[1].html, /style="--dwe-pic-w:1536;--dwe-pic-h:864"/, 'its room is kept before the file arrives');
    assert.match(parts[1].html, new RegExp(`<a class="dwe-scenepic"[^>]* href="/user/files/${FILE}" target="_blank" rel="noopener"`));
    assert.match(partsOf(reply(`Words.\n\n<pic file="${FILE}"/>`), cast)[1].html, /class="dwe-scenepic dwe-scenepic-free"/, 'a tag with no size takes the room the file needs');

    // A tag that names anything but a scene picture draws nothing, and is still not shown as words
    const odd = partsOf(reply('Words. <pic file="https://example.com/x.png" onerror="alert(1)"/>'), cast);
    assert.equal(odd.length, 1);
    assert.ok(!odd[0].html.includes('example.com') && !odd[0].html.includes('onerror'));
    // What the player types is theirs, and stays as typed
    assert.ok(partsOf(own(`Look: ${TAG}`), cast).every(p => !p.html.includes('<img')));

    assert.equal(withoutNotes(`The rain eased.\n\n${TAG}`).trim(), 'The rain eased.');
    assert.equal(M.picNoteHtml({ attrs: 'file="nope"' }), '');
    assert.deepEqual(memoryLines([reply(`The rain eased.\n\n${TAG}`)], 0, 1), [{ name: 'Narrator', text: 'The rain eased.' }], 'a memory pass reads the story, not the tag');
});

// ─── When ──────────────────────────────────────────────────────────────────

const chatOf = (n, picAt = -1) => {
    const out = [];
    for (let k = 0; k < n; k++) { out.push(own(`I do thing ${k}.`)); out.push(reply(k === picAt ? `Reply ${k}.\n\n${TAG}` : `Reply ${k}.`)); }
    return out;
};

test('a picture is due every so many replies, counted from the chat itself', () => {
    const scene = { on: true, every: 5 };
    assert.equal(S.repliesSince(chatOf(4)), 4);
    assert.equal(S.dueAt(chatOf(4), scene), -1);
    assert.equal(S.repliesLeft(chatOf(4), scene), 1);
    assert.equal(S.dueAt(chatOf(5), scene), 9, 'the newest reply');
    assert.equal(S.dueAt(chatOf(7), scene), 13, 'switched on late: the next reply gets one');
    assert.equal(S.dueAt(chatOf(5), { on: false, every: 5 }), -1, 'never while they are off');

    const pictured = chatOf(8, 4);    // a picture on the fifth reply
    assert.equal(S.repliesSince(pictured), 3);
    assert.equal(S.dueAt(pictured, scene), -1);
    assert.equal(S.dueAt(chatOf(10, 4), scene), 19);
    assert.equal(S.repliesSince(chatOf(5, 4)), 0);
    assert.equal(S.dueAt(chatOf(5, 4), scene), -1, 'the newest reply has one already');

    // Only a reply counts: not the player's message, not a note of SillyTavern's own, not an empty reply
    const odd = [...chatOf(4), { name: 'System', is_system: true, mes: 'A note.' }, own('And then?'), reply('   ')];
    assert.equal(S.repliesSince(odd), 4);
    assert.equal(S.dueAt(odd, scene), -1, 'the newest message is not a reply with words');
    assert.equal(S.dueAt([...chatOf(5), own('I wait.')], scene), -1, 'the player has written since: the next reply is the one');
    assert.equal(S.dueAt([], scene), -1);
    assert.equal(S.dueAt(null, scene), -1);

    // Another version of a pictured reply is not due again
    const swiped = chatOf(5);
    swiped[9] = reply('Another version.', { swipes: [`Reply 4.\n\n${TAG}`, 'Another version.'], swipe_id: 1 });
    assert.equal(S.dueAt(swiped, scene), -1);
});

// ─── What the model is asked ───────────────────────────────────────────────

const LIST = {
    here: [
        { key: 'char_jack000001', name: 'Jack', player: true, mood: '', details: {}, character: { name: 'Jack', pronouns: 'he/him', appearance: 'a lean man of thirty,\nsandy hair, a patched grey coat', loras: [{ name: 'jack_face', strength: 0.8 }] } },
        { key: 'char_mara000001', name: 'Mara', player: false, mood: 'wary', details: { mood: 'wary', doing: 'barring the door', wearing: 'a red wool coat', thinks: 'He knows.' }, character: { name: 'Mara', pronouns: 'she/her', appearance: 'a tall woman with short grey hair', loras: [{ name: 'mara_face', strength: 0.7 }, { name: 'jack_face', strength: 0.2 }] } },
        { key: 'stranger:old tom', name: 'Old Tom', player: false, mood: '', details: {}, character: null },
    ],
    earlier: [{ key: 'char_gone000001', name: 'Gone', character: { appearance: 'not here', loras: [{ name: 'gone_face', strength: 1 }] } }],
    hidden: [
        { key: 'char_hid0000001', name: 'Hid', inScene: true, details: {}, character: { appearance: 'a boy in a cap', loras: [{ name: 'hid_face', strength: 1 }] } },
        { key: 'char_out0000001', name: 'Out', inScene: false, details: {}, character: { appearance: 'elsewhere', loras: [{ name: 'out_face', strength: 1 }] } },
    ],
    scene: { time: 'dusk', weather: 'rain', place: 'the mill kitchen', 'moon phase': '' },
};

test('the people of a scene: the players first, everyone here, what can be seen of each', () => {
    const people = S.peopleOf(LIST);
    assert.deepEqual(people.map(p => p.name), ['Jack', 'Mara', 'Old Tom', 'Hid']);
    assert.deepEqual(people[0], { name: 'Jack', pronouns: 'he/him', look: 'a lean man of thirty, sandy hair, a patched grey coat', now: [], player: true });
    assert.deepEqual(people[1].now, [['mood', 'wary'], ['doing', 'barring the door'], ['wearing', 'a red wool coat']], 'a thought can\'t be seen');
    assert.equal(people[2].look, '', 'someone the Workshop does not know has no look on record');
    assert.deepEqual(S.peopleOf(null), []);
    assert.equal(S.peopleOf({ here: Array.from({ length: 20 }, (_, k) => ({ key: `k${k}`, name: `P${k}`, details: {} })) }).length, S.MAX_PEOPLE);

    assert.deepEqual(S.lorasOf(LIST), [{ name: 'jack_face', strength: 0.8 }, { name: 'mara_face', strength: 0.7 }, { name: 'hid_face', strength: 1 }], 'each name once, as the first who has it says; nobody who is not in the scene');
    assert.deepEqual(S.lorasOf(null), []);
});

test('the request: the story, the looks and the place; told to describe one moment and never to name anyone', () => {
    const messages = [own('I knock at the mill.'), reply('<say name="Mara" mood="wary">"Who is it?"</say>\n\nThe door stays shut.\n\n<scene>\nTime: dusk\n</scene>'), own('"It\'s {{user}}. Let me in."'), reply(`The bar lifts.\n\n${TAG}`)];
    const lines = S.storyLines(messages, 3, 12);
    assert.deepEqual(lines.map(l => l.name), ['Jack', 'Narrator', 'Jack', 'Narrator']);
    assert.equal(lines[1].text, 'Mara: "Who is it?"\nThe door stays shut.', 'spoken lines under their speaker, no marks, no tracker block');
    assert.equal(lines[3].text, 'The bar lifts.', 'no picture tag');
    assert.deepEqual(S.storyLines(messages, 1, 12).length, 2, 'only up to the reply the picture is of');
    assert.deepEqual(S.storyLines(messages, 3, 2).map(l => l.text), ['"It\'s {{user}}. Let me in."', 'The bar lifts.'], 'the last so many messages');
    const long = S.storyLines([reply(`${'A long walk. '.repeat(400)}And there stood the mill.`)], 0, 12)[0].text;
    assert.ok(long.length < 2600 && long.endsWith('And there stood the mill.') && long.startsWith('[…the start'), 'a long message keeps its end: a picture is of how it ends');

    const r = S.captionRequest({ lines, people: S.peopleOf(LIST), scene: LIST.scene, guide: 'Always say what the weather is.', size: 'tall' });
    assert.equal(r.maxTokens, S.CAPTION_TOKENS);
    assert.match(r.system, /single moment/);
    assert.match(r.system, /never write a name/);
    assert.match(r.system, /upright, taller than it is wide/);
    assert.match(r.system, /Only those who are in the moment itself/);
    assert.match(r.prompt, /- Jack \(he\/him\), played by the player: a lean man of thirty, sandy hair, a patched grey coat/);
    assert.match(r.prompt, /- Mara \(she\/her\): a tall woman with short grey hair\n {2}Right now: mood: wary; doing: barring the door; wearing: a red wool coat/);
    assert.match(r.prompt, /- Old Tom: no look is on record/);
    assert.match(r.prompt, /Where and when:\ntime: dusk\nweather: rain\nplace: the mill kitchen\n\n/, 'a fact with nothing in it is left out');
    assert.match(r.prompt, /asks this of every description[^\n]*\nAlways say what the weather is\./);
    assert.match(r.prompt, /Narrator: The bar lifts\.\n\nDescribe the moment the story ends on now\.$/);
    assert.ok(!/\{\{\s*user\s*\}\}|<USER>/i.test(r.system + r.prompt), 'nothing SillyTavern would put the person\'s own name into');
    assert.match(r.prompt, /"It's \{user\}\. Let me in\."/);

    const bare = S.captionRequest({ lines: [], size: 'nonsense' });
    assert.match(bare.system, /The picture is square\./, 'a shape that is not one is the first shape');
    assert.ok(!bare.prompt.includes('Who is in the scene') && !bare.prompt.includes('Where and when'));
    assert.match(bare.prompt, /nothing has been written yet/);
});

test('what is kept of the answer: the description on one line, and nothing round it', () => {
    assert.equal(S.readCaption('A tall woman in a red coat lifts the bar of a heavy door.\nRain falls in the dusk behind a lean man.'), 'A tall woman in a red coat lifts the bar of a heavy door. Rain falls in the dusk behind a lean man.');
    assert.equal(S.readCaption('Here is the description:\n\n"A mill kitchen at dusk."'), 'A mill kitchen at dusk.');
    assert.equal(S.readCaption('```\nA mill kitchen.\n```'), 'A mill kitchen.');
    assert.equal(S.readCaption('**Description:** A mill kitchen, *dim*.'), 'A mill kitchen, dim.');
    assert.equal(S.readCaption('- a mill kitchen\n- dusk, rain'), 'a mill kitchen dusk, rain');
    assert.equal(S.readCaption('A man, {{user}}, at <b>a door</b> with {user}.'), 'A man, , at a door with .', 'no macro and no tag gets through');
    assert.equal(S.readCaption('   '), '');
    assert.equal(S.readCaption(null), '');
    const long = S.readCaption(`${'A sentence of the scene. '.repeat(200)}`);
    assert.ok(long.length <= S.MAX_CAPTION && long.endsWith('.'), 'cut at the end of a sentence');
});
