/**
 * Image generation, without a browser: the choices, a list of LoRAs as it
 * is typed, one picture's request, a ComfyUI workflow made ready for it,
 * and the two places a picture is asked of (SillyTavern's own routes and
 * its Image Generation extension, both answered by the test: nothing here
 * ever reaches a real service).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/imageGen.js';
import * as C from '../src/comfyGraph.js';
import { makeImageSources, workflowFileName, seenAs } from '../src/imageSources.js';
import * as S from '../src/imageSources.js';
import * as D from '../src/imagesFromDes.js';

// ─── The choices ────────────────────────────────────────────────────────────

test('the choices start whole, and anything malformed goes back to how it starts', () => {
    const start = G.normalizeImagePrefs(undefined);
    assert.equal(start.source, 'sillytavern');
    assert.deepEqual(start.comfy, { ...G.COMFY_START });
    assert.deepEqual(start.portrait, { size: 'square', style: '', negative: '', loras: [], auto: false });
    const odd = G.normalizeImagePrefs({ source: 'dall-e', comfy: { url: 'http://10.0.0.5:8188///', steps: 'lots', cfg: '4.555', timeout: 5, workflow: 7 }, portrait: { size: 'huge', style: 5, loras: 'x' } });
    assert.equal(odd.source, 'sillytavern', 'only the two sources Dazia named');
    assert.equal(odd.comfy.url, 'http://10.0.0.5:8188');
    assert.equal(odd.comfy.steps, 25);
    assert.equal(odd.comfy.cfg, 4.56);
    assert.equal(odd.comfy.timeout, 20);
    assert.equal(odd.comfy.workflow, '');
    assert.deepEqual(odd.portrait, { size: 'square', style: '', negative: '', loras: [], auto: false });
    assert.deepEqual(G.normalizeImagePrefs(G.normalizeImagePrefs(odd)), odd, 'reading it twice changes nothing');
    assert.deepEqual(G.SOURCES.map(s => s.id), ['sillytavern', 'comfy']);
    assert.deepEqual(G.KINDS, ['portrait', 'scene'], 'a set of mood pictures gets a kind here when it is built');
});

test('scene pictures: off until switched on, with a shape and choices of their own', () => {
    const start = G.normalizeImagePrefs(undefined).scene;
    assert.deepEqual(start, { size: 'wide', style: '', negative: '', loras: [], on: false, every: 5, read: 12, guide: '', cast: true });
    const odd = G.normalizeImagePrefs({ scene: { on: 'yes', every: 0, read: 900, size: 'huge', guide: 7, cast: 0, loras: [{ name: 'moss', strength: 0.6 }] } }).scene;
    assert.equal(odd.on, false, 'only ever switched on by a true');
    assert.equal(odd.every, 1);
    assert.equal(odd.read, 40);
    assert.equal(odd.size, 'wide');
    assert.equal(odd.guide, '');
    assert.equal(odd.cast, true, 'the characters\' LoRAs go in unless that was switched off');
    assert.deepEqual(odd.loras, [{ name: 'moss', strength: 0.6 }]);
    assert.equal(G.normalizeImagePrefs({ scene: { cast: false } }).scene.cast, false);

    // The boxes of the Scene pictures part
    let p = G.normalizeImagePrefs(undefined);
    p = G.withChoice(p, 'scene.on', 'yes');
    assert.equal(p.scene.on, true);
    assert.equal(G.withChoice(p, 'scene.on', '').scene.on, false, 'a tick box that is not ticked');
    p = G.withChoice(p, 'scene.every', '3');
    p = G.withChoice(p, 'scene.read', '15');
    p = G.withChoice(p, 'scene.size', 'tall');
    p = G.withChoice(p, 'scene.style', 'oil painting');
    p = G.withChoice(p, 'scene.guide', 'Write it as short tags.');
    p = G.withChoice(p, 'scene.cast', '');
    p = G.withChoice(p, 'scene.loras', 'moss_style:0.6');
    assert.deepEqual(p.scene, { size: 'tall', style: 'oil painting', negative: '', loras: [{ name: 'moss_style', strength: 0.6 }], on: true, every: 3, read: 15, guide: 'Write it as short tags.', cast: false });
    assert.deepEqual(p.portrait, G.normalizeImagePrefs(undefined).portrait, 'a portrait\'s choices are untouched');
    assert.deepEqual(G.withChoice(p, 'portrait.every', '9'), p, 'only a scene has those boxes');
});

test('portraits drawn by themselves: off until switched on, and never by a copy from DES', () => {
    assert.equal(G.normalizeImagePrefs(undefined).portrait.auto, false);
    assert.equal(G.normalizeImagePrefs({ portrait: { auto: 'yes' } }).portrait.auto, false, 'only ever switched on by a true');
    let p = G.withChoice(G.normalizeImagePrefs(undefined), 'portrait.auto', 'yes');
    assert.equal(p.portrait.auto, true);
    assert.deepEqual(p.scene, G.normalizeImagePrefs(undefined).scene, 'scene pictures\' choices are untouched');
    assert.equal(G.withChoice(p, 'portrait.auto', '').portrait.auto, false, 'a tick box that is not ticked');
    p = G.withChoice(p, 'portrait.style', 'oil painting');
    assert.equal(p.portrait.auto, true, 'another box of the part leaves the switch as it was');
    // DES's own "Only missing" switch is not brought: here it is only ever turned by the person
    const des = G.prefsFromDes({ v: 1, portraits: { mode: 'only_missing', preamble: 'Anime portrait, ' } });
    assert.equal(des.portrait.auto, undefined);
    assert.equal(G.layOver(G.normalizeImagePrefs(undefined), des).portrait.auto, false);
    assert.equal(G.layOver(p, des).portrait.auto, true, 'nor switched off by one');
});

test('what is asked for one scene picture: the style words, the description, and the scene\'s LoRAs', () => {
    const prefs = G.normalizeImagePrefs({ scene: { style: 'digital illustration,\ncinematic light', negative: 'text | watermark', loras: [{ name: 'moss_style', strength: 0.6 }, { name: 'mara_face', strength: 0.3 }] } });
    const r = G.sceneRequest(prefs, { caption: 'A tall woman in a red coat stands at a rain-streaked window.\nBehind her a fire burns low.', loras: [{ name: 'mara_face', strength: 0.8 }] });
    assert.equal(r.kind, 'scene');
    assert.equal(r.prompt, 'digital illustration, cinematic light, A tall woman in a red coat stands at a rain-streaked window., Behind her a fire burns low.');
    assert.equal(r.negative, 'text, watermark');
    assert.deepEqual([r.size, r.width, r.height], ['wide', 1536, 864]);
    assert.deepEqual(r.loras, [{ name: 'mara_face', strength: 0.8 }, { name: 'moss_style', strength: 0.6 }], 'the characters\' own first, and each name once');
    assert.equal(r.problem, undefined);

    const alone = G.sceneRequest({ ...prefs, scene: { ...prefs.scene, cast: false } }, { caption: 'A road.', loras: [{ name: 'mara_face', strength: 0.8 }] });
    assert.deepEqual(alone.loras, [{ name: 'moss_style', strength: 0.6 }, { name: 'mara_face', strength: 0.3 }], 'with that switched off, only the ones every scene picture gets');
    assert.match(G.sceneRequest(prefs, { caption: '  ' }).problem, /no description/);
    assert.ok(!G.sceneRequest(prefs, { caption: 'She says {{user}} is late' }).prompt.includes('{{'), 'nothing SillyTavern would read as a macro');
});

test('DES\'s scene picture choices come over, but never its switch', () => {
    const des = { enabled: true, every: 3, window: 10, size: 'landscape', preamble: 'Anime-style digital illustration. ', negative: 'worst quality', guide: '', notify: true };
    assert.deepEqual(G.prefsFromDes(null, des), { comfy: {}, portrait: {}, scene: { every: 3, read: 10, size: 'wide', style: 'Anime-style digital illustration. ', negative: 'worst quality' } });
    const both = G.prefsFromDes({ v: 1, source: 'comfy', comfy: { workflow: 'Moss.json' } }, des);
    assert.equal(both.scene.every, 3);
    assert.equal(both.comfy.workflow, 'Moss.json');
    assert.equal(G.prefsFromDes(null, {}), null, 'nothing worth bringing');
    assert.equal(G.prefsFromDes(null, null), null);
    const laid = G.layOver({ scene: { on: false, guide: 'mine', every: 9 } }, both);
    assert.equal(laid.scene.on, false, 'drawing by itself is only ever switched on by the person');
    assert.equal(laid.scene.guide, 'mine', 'an empty box there never empties one here');
    assert.equal(laid.scene.every, 3);
});

test('one box of the page changed changes that choice and nothing else', () => {
    const start = G.normalizeImagePrefs({});
    assert.equal(G.withChoice(start, 'source', 'comfy').source, 'comfy');
    assert.equal(G.withChoice(start, 'source', 'elsewhere').source, 'sillytavern');
    assert.equal(G.withChoice(start, 'comfy.url', ' http://192.168.1.20:8188/ ').comfy.url, 'http://192.168.1.20:8188');
    assert.equal(G.withChoice(start, 'comfy.steps', '40').comfy.steps, 40);
    assert.equal(G.withChoice(start, 'comfy.steps', '').comfy.steps, 25, 'an emptied number box goes back to how it starts');
    assert.equal(G.withChoice(start, 'portrait.size', 'tall').portrait.size, 'tall');
    assert.equal(G.withChoice(start, 'portrait.style', 'oil painting').portrait.style, 'oil painting');
    assert.deepEqual(G.withChoice(start, 'portrait.loras', 'moss_style:0.6\nfilm grain').portrait.loras, [{ name: 'moss_style', strength: 0.6 }, { name: 'film grain', strength: 1 }]);
    assert.deepEqual(G.withChoice(start, 'comfy.password', 'x'), start, 'a name that is not a box changes nothing');
    assert.deepEqual(G.withChoice(start, 'scene.size', 'wide'), start, 'a kind that is not built has no boxes');
    assert.deepEqual(G.withChoice(start, '__proto__.x', 'x'), start);
});

// ─── LoRAs ──────────────────────────────────────────────────────────────────

test('LoRAs as they are typed: a name and how strongly, one to a line or with commas', () => {
    assert.deepEqual(G.lorasFromText('mira_face:0.8\nmoss_style@0.55, plain\n\n  spaced name : 1.2 '), [
        { name: 'mira_face', strength: 0.8 },
        { name: 'moss_style', strength: 0.55 },
        { name: 'plain', strength: 1 },
        { name: 'spaced name', strength: 1.2 },
    ]);
    assert.deepEqual(G.lorasFromText('folder/sub:name:0.5'), [{ name: 'folder/sub:name', strength: 0.5 }], 'only the last colon is the strength');
    assert.deepEqual(G.lorasFromText('v1.5:final'), [{ name: 'v1.5:final', strength: 1 }], 'a colon with no number after it is part of the name');
    assert.deepEqual(G.lorasFromText('neg:-0.5, big:99'), [{ name: 'neg', strength: -0.5 }, { name: 'big', strength: 4 }]);
    assert.deepEqual(G.lorasFromText('Mira:1\nmira:0.2'), [{ name: 'Mira', strength: 1 }], 'a name is used once, capitals aside');
    assert.deepEqual(G.lorasFromText(''), []);
    assert.deepEqual(G.lorasFromText(null), []);
    assert.equal(G.lorasFromText(Array.from({ length: 40 }, (_, i) => `l${i}`).join('\n')).length, G.MAX_LORAS);
    assert.deepEqual(G.normalizeLoras([{ name: 'ok' }, { name: 'bad"quote' }, { name: 'back\\slash' }, null, 'text', { name: '' }]), [{ name: 'ok', strength: 1 }]);
    const list = [{ name: 'a', strength: 0.5 }, { name: 'b c', strength: 1 }];
    assert.equal(G.lorasToText(list), 'a:0.5\nb c:1');
    assert.deepEqual(G.lorasFromText(G.lorasToText(list)), list, 'what is shown reads back the same');
    assert.deepEqual(G.joinLoras([{ name: 'face', strength: 0.9 }], [{ name: 'style', strength: 0.5 }, { name: 'FACE', strength: 0.1 }]), [{ name: 'face', strength: 0.9 }, { name: 'style', strength: 0.5 }], 'the first list that has a name decides');
});

// ─── One picture ────────────────────────────────────────────────────────────

test('a portrait is asked for from the style words and how the character looks', () => {
    const prefs = G.normalizeImagePrefs({ portrait: { size: 'tall', style: 'oil painting, soft light', negative: 'text, watermark', loras: [{ name: 'moss_style', strength: 0.6 }] } });
    const r = G.portraitRequest(prefs, { appearance: 'A tall woman\nwith red hair | green eyes', loras: [{ name: 'mira_face', strength: 0.8 }] });
    assert.equal(r.prompt, 'oil painting, soft light, A tall woman, with red hair, green eyes');
    assert.equal(r.negative, 'text, watermark');
    assert.deepEqual([r.size, r.width, r.height], ['tall', 864, 1536]);
    assert.deepEqual(r.loras.map(l => l.name), ['mira_face', 'moss_style'], 'the character\'s own first, then every portrait\'s');
    assert.equal(r.problem, undefined);
    const none = G.portraitRequest(prefs, { appearance: '  \n ' });
    assert.match(none.problem, /nothing to draw from/);
    assert.match(none.problem, /Appearance/);
    assert.equal(G.sampleRequest(prefs).problem, undefined);
    assert.match(G.sampleRequest(prefs).prompt, /^oil painting, soft light, a weathered traveller/);
});

test('nothing in a prompt can be read as a macro or a second command', () => {
    assert.equal(G.oneLine('{{user}} stands | here\n\nand {{char}}'), 'user stands, here, and char');
    assert.equal(G.oneLine(' , a, , b ,, '), 'a, b');
    assert.equal(G.oneLine(null), '');
});

test('where pictures come from, in words', () => {
    const st = G.normalizeImagePrefs({});
    assert.equal(G.problemOf(st, { sdReady: true }), '');
    assert.match(G.problemOf(st, { sdReady: false }), /switched off or not loaded/);
    assert.match(G.sourceWords(st, { sdReady: true, sdService: 'novel' }), /set to NovelAI Diffusion/);
    assert.match(G.sourceWords(st, { sdReady: true, sdService: 'brandnew' }), /set to brandnew/);
    assert.match(G.sourceWords(st, { sdReady: false }), /Switch it on in SillyTavern under Extensions/);
    assert.equal(G.sourceShort(st, { sdReady: true, sdService: 'comfy' }), 'SillyTavern\'s Image Generation (ComfyUI)');
    const comfy = G.normalizeImagePrefs({ source: 'comfy' });
    assert.equal(G.problemOf(comfy, {}), 'No ComfyUI workflow is chosen yet.');
    assert.match(G.sourceWords(comfy), /no workflow is chosen yet/);
    const ready = G.withChoice(comfy, 'comfy.workflow', 'Moss.json');
    assert.equal(G.problemOf(ready, {}), '');
    assert.match(G.sourceWords(ready), /ComfyUI at http:\/\/127\.0\.0\.1:8188, with the workflow "Moss\.json"/);
    assert.equal(G.sourceShort(ready), 'ComfyUI, workflow "Moss.json"');
    assert.equal(G.serviceName(''), '');
    assert.equal(G.serviceName('constructor'), 'constructor', 'a word that is not a service is only ever shown as a word');
});

// ─── A ComfyUI workflow ─────────────────────────────────────────────────────

/** A small workflow as ComfyUI exports it for its API, with SillyTavern's placeholders. */
const WORKFLOW = JSON.stringify({
    3: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: '%denoise%', model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
    4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: '%model%' } },
    5: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: '%prompt%', clip: ['4', 1] } },
    7: { class_type: 'CLIPTextEncode', inputs: { text: '%negative_prompt%', clip: ['4', 1] } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
    9: { class_type: 'SaveImage', inputs: { filename_prefix: 'SillyTavern', images: ['8', 0] } },
}, null, 2);

test('a workflow says what it asks for, and what is left open', () => {
    assert.deepEqual(C.placeholdersIn(WORKFLOW), ['seed', 'steps', 'scale', 'sampler', 'scheduler', 'denoise', 'model', 'width', 'height', 'prompt', 'negative_prompt']);
    const comfy = G.normalizeImagePrefs({}).comfy;
    assert.deepEqual(C.leftOpen(WORKFLOW, C.valuesFor({}, comfy)), ['model'], 'a model the page was not told is asked for by name, never sent blank');
    assert.deepEqual(C.leftOpen(WORKFLOW, C.valuesFor({}, { ...comfy, model: 'dream.safetensors' })), []);
    assert.deepEqual(C.leftOpen('{"1":{"class_type":"X","inputs":{"a":"%my_own%","b":"%PROMPT%"}}}', C.valuesFor({}, comfy)), ['my_own']);
    for (const name of C.placeholdersIn(WORKFLOW)) assert.ok(C.FILLED.includes(name), name);
});

test('filling a workflow keeps numbers as numbers and words as safe text', () => {
    const comfy = { ...G.normalizeImagePrefs({}).comfy, model: 'dream.safetensors', steps: 30, cfg: 5.5 };
    const request = { prompt: 'a "quoted" look, with a \\ and a %seed% in it', negative: 'text', width: 864, height: 1536 };
    const values = C.valuesFor(request, comfy, { seed: 42 });
    const graph = JSON.parse(C.fillWorkflow(WORKFLOW, values));
    assert.equal(graph[3].inputs.seed, 42);
    assert.equal(graph[3].inputs.steps, 30);
    assert.equal(graph[3].inputs.cfg, 5.5);
    assert.equal(graph[3].inputs.denoise, 1);
    assert.equal(graph[3].inputs.sampler_name, 'euler');
    assert.equal(graph[4].inputs.ckpt_name, 'dream.safetensors');
    assert.deepEqual([graph[5].inputs.width, graph[5].inputs.height], [864, 1536]);
    assert.equal(graph[6].inputs.text, request.prompt, 'the prompt arrives to the letter, and is filled once');
    assert.equal(graph[7].inputs.text, 'text');
    assert.deepEqual(graph[3].inputs.model, ['4', 0], 'links are left alone');
    const seeds = new Set([0, 0.25, 0.5, 0.999999].map(r => C.valuesFor({}, comfy, { random: () => r }).seed));
    assert.equal(seeds.size, 4);
    for (const s of seeds) assert.ok(Number.isInteger(s) && s >= 0 && s <= C.MOST_SEED);
    assert.equal(C.fillWorkflow('{"a":"%unknown%"}', values), '{"a":"%unknown%"}', 'a name with no value is left as it stands');
});

test('what kind of thing a workflow\'s text is', () => {
    assert.equal(C.kindOfWorkflow(WORKFLOW), 'api');
    assert.equal(C.kindOfWorkflow(''), 'empty');
    assert.equal(C.kindOfWorkflow('   '), 'empty');
    assert.equal(C.kindOfWorkflow('not json at all'), 'unreadable');
    assert.equal(C.kindOfWorkflow('[1,2]'), 'unreadable');
    assert.equal(C.kindOfWorkflow('{"hello":"there"}'), 'unreadable');
    assert.equal(C.kindOfWorkflow(JSON.stringify({ last_node_id: 9, nodes: [{ id: 3, type: 'KSampler' }], links: [] })), 'editor', 'ComfyUI\'s ordinary save is told apart, so the person can be told to export it as API');
});

test('LoRAs go in after the model\'s loader, in order, and everything follows the last', () => {
    const graph = JSON.parse(C.fillWorkflow(WORKFLOW, C.valuesFor({ prompt: 'x' }, { ...G.COMFY_START, model: 'm' }, { seed: 1 })));
    const before = JSON.stringify(graph);
    const { graph: out, placed } = C.withLoras(graph, [{ name: 'mira_face', strength: 0.8 }, { name: 'styles/moss.safetensors', strength: 0.5 }]);
    assert.equal(placed, 2);
    assert.equal(JSON.stringify(graph), before, 'the workflow given is not changed');
    assert.deepEqual(out.dwe_lora_1, { class_type: 'LoraLoaderModelOnly', inputs: { model: ['4', 0], lora_name: 'mira_face.safetensors', strength_model: 0.8 }, _meta: { title: 'LoRA: mira_face' } });
    assert.deepEqual(out.dwe_lora_2.inputs, { model: ['dwe_lora_1', 0], lora_name: 'styles/moss.safetensors', strength_model: 0.5 });
    assert.deepEqual(out[3].inputs.model, ['dwe_lora_2', 0], 'the sampler takes the model from the last LoRA');
    assert.deepEqual(out[6].inputs.clip, ['4', 1], 'the text reader still takes its clip from the loader');
    assert.deepEqual(out[8].inputs.vae, ['4', 2]);
    assert.deepEqual(C.withLoras(graph, []), { graph, placed: 0 });
    assert.deepEqual(C.withLoras({ 1: { class_type: 'SaveImage', inputs: {} } }, [{ name: 'a', strength: 1 }]).placed, 0, 'a workflow with no model to follow is left as it was');
});

test('a LoRA the workflow already had stays, after ours', () => {
    const graph = {
        1: { class_type: 'UNETLoader', inputs: { unet_name: 'flux.safetensors' } },
        2: { class_type: 'LoraLoaderModelOnly', inputs: { model: ['1', 0], lora_name: 'kept.safetensors', strength_model: 1 } },
        3: { class_type: 'ModelSamplingFlux', inputs: { model: ['2', 0] } },
        4: { class_type: 'SamplerCustomAdvanced', inputs: { guider: ['5', 0] } },
        5: { class_type: 'BasicGuider', inputs: { model: ['3', 0], conditioning: ['6', 0] } },
        dwe_lora_1: { class_type: 'Note', inputs: {} },
    };
    const { graph: out, placed } = C.withLoras(graph, [{ name: 'face', strength: 1 }]);
    assert.equal(placed, 1);
    assert.equal(out.dwe_lora_1.class_type, 'Note', 'an id that is taken is not written over');
    assert.deepEqual(out.dwe_lora_2.inputs.model, [ '1', 0 ]);
    assert.deepEqual(out[2].inputs.model, ['dwe_lora_2', 0], 'the workflow\'s own LoRA now follows ours');
    assert.deepEqual(out[3].inputs.model, ['2', 0]);
    const loop = { 1: { class_type: 'A', inputs: { model: ['2', 0] } }, 2: { class_type: 'B', inputs: { model: ['1', 0] } } };
    assert.equal(C.withLoras(loop, [{ name: 'x', strength: 1 }]).placed, 0, 'a file that goes round in a circle ends');
});

test('what SillyTavern\'s server is sent, and the picture out of its answer', () => {
    const body = C.comfyBody('http://127.0.0.1:8188', { 1: { class_type: 'X', inputs: {} } });
    assert.equal(body.url, 'http://127.0.0.1:8188');
    assert.deepEqual(JSON.parse(body.prompt), { prompt: { 1: { class_type: 'X', inputs: {} } } });
    assert.deepEqual(C.pictureOf({ format: 'PNG', data: 'QUJD' }), { format: 'png', base64: 'QUJD' });
    assert.deepEqual(C.pictureOf({ format: '../x', data: 'QUJD' }), { format: 'png', base64: 'QUJD' });
    assert.throws(() => C.pictureOf({ format: 'png', data: '' }), /without a picture/);
    assert.throws(() => C.pictureOf(null), /without a picture/);
});

// ─── Asking for a picture ───────────────────────────────────────────────────

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** SillyTavern's server and its Image Generation extension, as far as pictures go, answered here. */
function home({ workflows = { 'Moss.json': WORKFLOW }, comfyUp = true, generate = null, sdReady = true, sdAnswer = 'user/images/made.png', pictures = { 'user/images/made.png': 'sd-picture' } } = {}) {
    const asked = [];
    const made = [];
    const fetchFn = async (url, init = {}) => {
        const body = init.body ? JSON.parse(init.body) : null;
        asked.push({ url, body, headers: init.headers });
        if (init.signal && init.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
        if (url === '/api/sd/comfy/workflows') return json(Object.keys(workflows));
        if (url === '/api/sd/comfy/workflow') return json(workflows[body.file_name] ?? '{"default":"workflow"}');    // SillyTavern answers its default for a name it lacks
        if (url === '/api/sd/comfy/save-workflow') { workflows[body.file_name] = body.workflow; return json(Object.keys(workflows)); }
        if (url === '/api/sd/comfy/ping') return comfyUp ? new Response('OK') : new Response('', { status: 500 });
        if (url === '/api/sd/comfy/generate') {
            if (generate) return generate(body, init);
            return json({ format: 'png', data: PNG });
        }
        if (url === '/api/images/delete') return json({ ok: true });
        const path = url.replace(/^\//, '');
        if (path in pictures) return new Response(pictures[path], { headers: { 'Content-Type': 'image/png' } });
        return new Response('', { status: 404 });
    };
    const sd = {
        ready: () => sdReady,
        service: () => 'novel',
        make: async (prompt, opt) => { made.push({ prompt, ...opt }); return typeof sdAnswer === 'function' ? sdAnswer(prompt, opt) : sdAnswer; },
    };
    const timers = { fns: [], set(fn, ms) { this.fns.push({ fn, ms }); return this.fns.length; }, clear() {} };
    const warned = [];
    const sources = makeImageSources({ fetchFn, headers: () => ({ 'X-CSRF-Token': 't' }), sd, timers, random: () => 0.5, log: { warn: (...a) => warned.push(a) } });
    return { sources, asked, made, timers, warned, workflows };
}

const COMFY = G.normalizeImagePrefs({ source: 'comfy', comfy: { workflow: 'Moss.json', model: 'dream.safetensors' }, portrait: { size: 'tall', style: 'oil painting' } });
const failure = async (promise) => { try { await promise; } catch (err) { return err; } throw new Error('it did not fail'); };

test('a picture from ComfyUI: the workflow is filled, the LoRAs put in, and SillyTavern\'s server asked', async () => {
    const h = home();
    const request = G.portraitRequest(COMFY, { appearance: 'red hair, green eyes', loras: [{ name: 'mira_face', strength: 0.8 }] });
    const { picture, loras } = await h.sources.start(COMFY, request).done;
    assert.equal(picture.type, 'image/png');
    assert.ok(picture.size > 0);
    assert.deepEqual(loras, { wanted: 1, placed: 1 });
    const sent = h.asked.find(a => a.url === '/api/sd/comfy/generate');
    assert.equal(sent.body.url, 'http://127.0.0.1:8188');
    assert.deepEqual(sent.headers, { 'X-CSRF-Token': 't' });
    const graph = JSON.parse(sent.body.prompt).prompt;
    assert.equal(graph[6].inputs.text, 'oil painting, red hair, green eyes');
    assert.deepEqual([graph[5].inputs.width, graph[5].inputs.height], [864, 1536]);
    assert.equal(graph[3].inputs.seed, Math.floor(0.5 * C.MOST_SEED));
    assert.equal(graph.dwe_lora_1.inputs.lora_name, 'mira_face.safetensors');
    assert.deepEqual(graph[3].inputs.model, ['dwe_lora_1', 0]);
    assert.equal(h.made.length, 0, 'SillyTavern\'s own extension is not asked');
    assert.deepEqual(h.timers.fns.map(t => t.ms), [180000]);
});

test('ComfyUI is never sent a workflow that is not ready', async () => {
    const noModel = G.withChoice(COMFY, 'comfy.model', '');
    let h = home();
    let err = await failure(h.sources.start(noModel, G.sampleRequest(noModel)).done);
    assert.equal(err.said, true);
    assert.match(err.message, /"Moss\.json" is not ready\. It asks for %model%: fill in the matching box on the Image generation page\./);
    assert.equal(h.asked.filter(a => a.url === '/api/sd/comfy/generate').length, 0);

    h = home({ workflows: { 'Moss.json': WORKFLOW.replace('"%width%"', '"%my_width%"') } });
    err = await failure(h.sources.start(COMFY, G.sampleRequest(COMFY)).done);
    assert.match(err.message, /%my_width%, which Dooms World Engine has no value for/);

    h = home({ workflows: { 'Other.json': WORKFLOW } });
    err = await failure(h.sources.start(COMFY, G.sampleRequest(COMFY)).done);
    assert.match(err.message, /has no ComfyUI workflow called "Moss\.json" any more/, 'SillyTavern\'s default workflow is never run in place of a missing one');
    assert.equal(h.asked.filter(a => a.url === '/api/sd/comfy/workflow').length, 0);

    h = home({ workflows: { 'Moss.json': JSON.stringify({ nodes: [], links: [] }) } });
    err = await failure(h.sources.start(COMFY, G.sampleRequest(COMFY)).done);
    assert.match(err.message, /exported from ComfyUI as API/);

    h = home();
    const none = G.withChoice(COMFY, 'comfy.workflow', '');
    err = await failure(h.sources.start(none, G.sampleRequest(none)).done);
    assert.match(err.message, /No ComfyUI workflow is chosen yet\. Set it up on the Image generation page in Settings\./);
    assert.equal(h.asked.length, 0);

    err = await failure(h.sources.start(COMFY, G.portraitRequest(COMFY, { appearance: '' })).done);
    assert.match(err.message, /nothing to draw from/);
});

test('a tunnel answering in SillyTavern\'s place is said in words, never shown as its page', async () => {
    const page = '<!DOCTYPE html><html><head><title>example.com | 524: A timeout occurred</title></head><body>…</body></html>';
    let h = home({ generate: () => new Response(page, { status: 524, headers: { 'Content-Type': 'text/html' } }) });
    let err = await failure(h.sources.start(COMFY, G.sampleRequest(COMFY)).done);
    assert.equal(err.said, true);
    assert.match(err.message, /gave up waiting before the picture was done \(status 524/);
    assert.doesNotMatch(err.message, /<|DOCTYPE/);
    h = home({ generate: () => new Response(page, { status: 502 }) });
    err = await failure(h.sources.start(COMFY, G.sampleRequest(COMFY)).done);
    assert.match(err.message, /answered in SillyTavern's place \(status 502\)/);
    assert.doesNotMatch(err.message, /</);
    assert.equal(S.notSillyTavern(500, 'ComfyUI returned an error.'), '', 'SillyTavern\'s own words are its own');
});

test('a connection lost while ComfyUI draws says what cut it off', async () => {
    const h = home({ generate: () => { throw new TypeError('Failed to fetch'); } });
    const err = await failure(h.sources.start(COMFY, G.sampleRequest(COMFY)).done);
    assert.equal(err.said, true);
    assert.match(err.message, /connection to SillyTavern was lost while the picture was being made/);
    assert.match(err.message, /screen locks/);
});

test('a refusal from ComfyUI is said in words, with its reason when SillyTavern gave one', async () => {
    let h = home({ generate: () => new Response('ComfyUI returned an error.', { status: 500 }) });
    let err = await failure(h.sources.start(COMFY, G.sampleRequest(COMFY)).done);
    assert.equal(err.said, true);
    assert.match(err.message, /ComfyUI did not make the picture\. It refused the workflow or stopped partway/);
    assert.match(err.message, /wrong model or LoRA name/);
    h = home({ generate: () => new Response('ECONNREFUSED 127.0.0.1:8188', { status: 500 }) });
    err = await failure(h.sources.start(COMFY, G.sampleRequest(COMFY)).done);
    assert.match(err.message, /ComfyUI did not make the picture: ECONNREFUSED 127\.0\.0\.1:8188\./);
    h = home({ generate: () => json({ format: 'png', data: '' }) });
    err = await failure(h.sources.start(COMFY, G.sampleRequest(COMFY)).done);
    assert.match(err.message, /without a picture/);
});

test('Stop gives a picture up, and so does the wait running out', async () => {
    const waiting = (body, init) => new Promise((resolve, reject) => { init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))); });
    let h = home({ generate: waiting });
    let job = h.sources.start(COMFY, G.sampleRequest(COMFY));
    await new Promise(r => setTimeout(r, 5));
    job.stop();
    job.stop();
    let err = await failure(job.done);
    assert.equal(err.stopped, true);

    h = home({ generate: waiting });
    job = h.sources.start(G.withChoice(COMFY, 'comfy.timeout', '60'), G.sampleRequest(COMFY));
    await new Promise(r => setTimeout(r, 5));
    assert.equal(h.timers.fns[0].ms, 60000);
    h.timers.fns[0].fn();
    err = await failure(job.done);
    assert.equal(err.stopped, undefined);
    assert.match(err.message, /did not finish the picture within 60 seconds/);
});

test('a picture from SillyTavern\'s Image Generation: asked quietly, fetched, and its own copy removed', async () => {
    const st = G.normalizeImagePrefs({ portrait: { size: 'wide', style: 'ink sketch', negative: 'blurry', loras: [{ name: 'moss', strength: 1 }] } });
    const h = home();
    const { picture, loras } = await h.sources.start(st, G.portraitRequest(st, { appearance: 'a grey cat' })).done;
    assert.equal(await picture.text(), 'sd-picture');
    assert.deepEqual(loras, { wanted: 1, placed: 0 }, 'SillyTavern\'s own extension takes no LoRAs from us, and the count says so');
    assert.equal(h.made.length, 1);
    assert.equal(h.made[0].prompt, 'ink sketch, a grey cat');
    assert.equal(h.made[0].negative, 'blurry');
    assert.deepEqual([h.made[0].width, h.made[0].height], [1536, 864]);
    assert.ok(h.made[0].stop instanceof EventTarget);
    await new Promise(r => setTimeout(r, 0));
    assert.deepEqual(h.asked.map(a => a.url), ['/user/images/made.png', '/api/images/delete']);
    assert.deepEqual(h.asked[1].body, { path: 'user/images/made.png' });
    assert.equal(h.asked.filter(a => a.url.startsWith('/api/sd/')).length, 0);
});

test('SillyTavern\'s Image Generation: a prompt that is one of its own command words, no picture, and Stop', async () => {
    const st = G.normalizeImagePrefs({});
    let h = home();
    await h.sources.start(st, G.portraitRequest(st, { appearance: 'me' })).done;
    assert.equal(h.made[0].prompt, 'portrait of me', 'a single word could be one of that extension\'s own commands');

    h = home({ sdAnswer: '' });
    let err = await failure(h.sources.start(st, G.sampleRequest(st)).done);
    assert.equal(err.said, true);
    assert.match(err.message, /made no picture\. Its own message says why/);

    h = home({ sdAnswer: () => { throw new Error('boom'); } });
    err = await failure(h.sources.start(st, G.sampleRequest(st)).done);
    assert.match(err.message, /made no picture/);
    assert.equal(h.warned.length, 1);

    h = home({ sdReady: false });
    err = await failure(h.sources.start(st, G.sampleRequest(st)).done);
    assert.match(err.message, /switched off or not loaded\. Set it up on the Image generation page in Settings\./);
    assert.equal(h.made.length, 0);

    h = home({ sdAnswer: 'user/images/gone.png' });
    err = await failure(h.sources.start(st, G.sampleRequest(st)).done);
    assert.match(err.message, /could not be fetched/);

    let heardStop = 0;
    h = home({ sdAnswer: (prompt, opt) => new Promise((resolve) => opt.stop.addEventListener('abort', () => { heardStop++; resolve(''); })) });
    const job = h.sources.start(st, G.sampleRequest(st));
    await new Promise(r => setTimeout(r, 5));
    job.stop();
    err = await failure(job.done);
    assert.equal(err.stopped, true);
    assert.equal(heardStop, 1, 'SillyTavern\'s extension is told to stop its own way');
});

test('Test looks at the source without making a picture', async () => {
    const st = G.normalizeImagePrefs({});
    let r = await home().sources.test(st);
    assert.equal(r.ok, true);
    assert.match(r.words, /set to NovelAI Diffusion\. Its own model, sampler and prompt settings apply; the size is the one chosen here\./);
    assert.equal(r.workflows, null);
    r = await home({ sdReady: false }).sources.test(st);
    assert.equal(r.ok, false);

    let h = home();
    r = await h.sources.test(COMFY);
    assert.equal(r.ok, true);
    assert.equal(r.words, 'ComfyUI answered at http://127.0.0.1:8188, and the workflow "Moss.json" is ready. %model% is filled from the Model box.');
    assert.deepEqual(r.workflows, ['Moss.json']);
    assert.deepEqual([r.seen.name, r.seen.kind, r.seen.asks.includes('model')], ['Moss.json', 'api', true], 'what it read of the workflow is handed back, so the page can say what it needs');
    assert.equal(h.asked.filter(a => a.url === '/api/sd/comfy/generate').length, 0);
    assert.deepEqual(h.asked.find(a => a.url === '/api/sd/comfy/ping').body, { url: 'http://127.0.0.1:8188' });

    r = await home({ comfyUp: false }).sources.test(COMFY);
    assert.equal(r.ok, false);
    assert.match(r.words, /ComfyUI did not answer at http:\/\/127\.0\.0\.1:8188\. Is it running on the SillyTavern computer/);
    assert.deepEqual(r.workflows, ['Moss.json'], 'the list is still handed back, so a workflow can be chosen');

    r = await home().sources.test(G.withChoice(COMFY, 'comfy.workflow', ''));
    assert.match(r.words, /Now choose a workflow\./);
    r = await home({ workflows: {} }).sources.test(G.withChoice(COMFY, 'comfy.workflow', ''));
    assert.match(r.words, /Now choose a workflow, or paste one in below\./);
    r = await home({ workflows: { 'Other.json': WORKFLOW } }).sources.test(COMFY);
    assert.match(r.words, /has no workflow called "Moss\.json" any more/);
    r = await home().sources.test(G.withChoice(COMFY, 'comfy.model', ''));
    assert.match(r.words, /is not ready\. It asks for %model%/);
});

test('a pasted workflow is kept in SillyTavern\'s store, and only one that can be run', async () => {
    const h = home({ workflows: {} });
    assert.equal(await h.sources.saveWorkflow('  Moss portraits ', WORKFLOW), 'Moss portraits.json');
    assert.equal(h.workflows['Moss portraits.json'], WORKFLOW);
    assert.deepEqual(await h.sources.workflows(), ['Moss portraits.json']);
    assert.match((await failure(h.sources.saveWorkflow('', WORKFLOW))).message, /Give the workflow a name/);
    assert.match((await failure(h.sources.saveWorkflow('x', ''))).message, /Paste the workflow's text/);
    assert.match((await failure(h.sources.saveWorkflow('x', JSON.stringify({ nodes: [], links: [] })))).message, /export the workflow as API/);
    assert.match((await failure(h.sources.saveWorkflow('x', 'hello'))).message, /not a ComfyUI workflow/);
    assert.equal(Object.keys(h.workflows).length, 1);

    // SillyTavern writes over a workflow of the same name without a word, so a name it has is refused, capitals aside
    const other = WORKFLOW.replace('KSampler', 'KSamplerAdvanced');
    const taken = await failure(h.sources.saveWorkflow('moss PORTRAITS', other));
    assert.equal(taken.said, true);
    assert.match(taken.message, /SillyTavern already keeps a workflow called "moss PORTRAITS"\. Give this one another name\./);
    assert.equal(h.workflows['Moss portraits.json'], WORKFLOW, 'the one that was there is as it was');
    assert.equal(Object.keys(h.workflows).length, 1);

    assert.equal(workflowFileName('../../etc/passwd'), '.. .. etc passwd.json');
    assert.equal(workflowFileName('Moss.JSON'), 'Moss.json');
    assert.equal(workflowFileName('  ///  '), '');
    assert.equal(workflowFileName('...'), '');
});

// ─── A workflow made for DES ────────────────────────────────────────────────

/**
 * A workflow as one made for DES is written: it names its own model, text encoder and VAE, carries a LoRA of its own,
 * has the prompt inside a longer piece of text, and a file name with words of ComfyUI's own between percent signs.
 */
const DES_WORKFLOW = JSON.stringify({
    1: { class_type: 'UNETLoader', inputs: { unet_name: 'moss_image.safetensors', weight_dtype: 'default' } },
    2: { class_type: 'CLIPLoader', inputs: { clip_name: 'big_text_encoder.safetensors', type: 'flux2' } },
    3: { class_type: 'VAELoader', inputs: { vae_name: 'small-vae.safetensors' } },
    4: { class_type: 'LoraLoaderModelOnly', inputs: { lora_name: 'moss_style.safetensors', strength_model: 0.6, model: ['1', 0] } },
    5: { class_type: 'CLIPTextEncode', inputs: { text: 'Anime illustration, %prompt%, clean "line" art', clip: ['2', 0] } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: 'blurry, %negative_prompt%', clip: ['2', 0] } },
    7: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    8: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: 1, model: ['4', 0], positive: ['5', 0], negative: ['6', 0], latent_image: ['7', 0] } },
    9: { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
    10: { class_type: 'SaveImage', inputs: { filename_prefix: 'DES/%year%-%month%/scene_%seed%', images: ['9', 0] } },
});

test('a word to fill inside a longer piece of text is filled too, as DES fills it, and ComfyUI\'s own words are left alone', () => {
    assert.deepEqual(C.placeholdersIn(DES_WORKFLOW), ['prompt', 'negative_prompt', 'width', 'height', 'seed', 'steps', 'scale', 'sampler', 'scheduler'], '%year% and %month% are ComfyUI\'s, not ours to fill');
    const comfy = G.normalizeImagePrefs({}).comfy;
    assert.deepEqual(C.leftOpen(DES_WORKFLOW, C.valuesFor({}, comfy)), [], 'nothing is asked for that the page has no value for: it names its own model');

    const request = { prompt: 'a "quoted" look\\ with a %seed% and a\nline break', negative: 'text', width: 1536, height: 864 };
    const graph = JSON.parse(C.fillWorkflow(DES_WORKFLOW, C.valuesFor(request, comfy, { seed: 7 })));
    assert.equal(graph[5].inputs.text, `Anime illustration, ${request.prompt}, clean "line" art`, 'the prompt goes in as words, to the letter, and is filled once');
    assert.equal(graph[6].inputs.text, 'blurry, text');
    assert.equal(graph[8].inputs.seed, 7, 'a word alone between quotes still gives a number');
    assert.deepEqual([graph[7].inputs.width, graph[7].inputs.height], [1536, 864]);
    assert.equal(graph[10].inputs.filename_prefix, 'DES/%year%-%month%/scene_7', 'ComfyUI\'s own words stay for ComfyUI; ours inside the same text is filled');
    assert.equal(graph[1].inputs.unet_name, 'moss_image.safetensors');

    // One of ours inside a longer text with no value for it is still asked for by name, never sent as it stands
    const folder = DES_WORKFLOW.replace('"moss_image.safetensors"', '"flux/%model%"');
    assert.deepEqual(C.leftOpen(folder, C.valuesFor({}, comfy)), ['model']);
    assert.equal(JSON.parse(C.fillWorkflow(folder, C.valuesFor({}, { ...comfy, model: 'moss.safetensors' })))[1].inputs.unet_name, 'flux/moss.safetensors');
    // A percent sign that is only a percent sign
    assert.deepEqual(C.placeholdersIn('{"1":{"class_type":"X","inputs":{"text":"50% grey, 20% blue, 100%"}}}'), []);
});

test('the model files a workflow names for itself are read from its loaders', () => {
    assert.deepEqual(C.namedIn(DES_WORKFLOW), { model: ['moss_image.safetensors'], clip: ['big_text_encoder.safetensors'], vae: ['small-vae.safetensors'], loras: ['moss_style.safetensors'] });
    assert.deepEqual(C.namedIn(WORKFLOW), { model: [], clip: [], vae: [], loras: [] }, 'a name still to be filled in is not one it names');
    const two = JSON.stringify({
        1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'dream.safetensors' } },
        2: { class_type: 'DualCLIPLoader', inputs: { clip_name1: 'clip_l.safetensors', clip_name2: 't5.safetensors' } },
        3: { class_type: 'UpscaleModelLoader', inputs: { model_name: '4x.pth' } },
        4: { class_type: 'SomethingElse', inputs: { ckpt_name: 'not a loader' } },
        5: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'dream.safetensors' } },
    });
    assert.deepEqual(C.namedIn(two), { model: ['dream.safetensors'], clip: ['clip_l.safetensors', 't5.safetensors'], vae: [], loras: [] }, 'each once, and only what a loader loads as the model, the text encoder or the VAE');
    for (const bad of ['', 'not json', '[1]', 'null', JSON.stringify({ nodes: [], links: [] })]) assert.deepEqual(C.namedIn(bad), { model: [], clip: [], vae: [], loras: [] });
});

test('how a workflow stands with its model files is said in words', () => {
    const comfy = G.normalizeImagePrefs({}).comfy;
    const own = seenAs('DES Scene Moss.json', DES_WORKFLOW);
    assert.deepEqual([own.name, own.kind], ['DES Scene Moss.json', 'api']);
    assert.equal(G.modelWords(own, comfy), 'This workflow names its own model (moss_image.safetensors), text encoder (big_text_encoder.safetensors) and VAE (small-vae.safetensors), so the Model, CLIP and VAE boxes can stay empty. It loads a LoRA of its own too (moss_style.safetensors).');

    const asks = seenAs('Moss.json', WORKFLOW);
    assert.equal(G.modelWords(asks, comfy), 'It asks for %model%, and the Model box is empty: no picture can be made until it holds the file\'s name as ComfyUI lists it.');
    assert.equal(G.modelWords(asks, { ...comfy, model: 'dream.safetensors' }), '%model% is filled from the Model box.');

    const mixed = seenAs('Mixed.json', DES_WORKFLOW.replace('"small-vae.safetensors"', '"%vae%"').replace('"big_text_encoder.safetensors"', '"%clip%"'));
    assert.equal(G.modelWords(mixed, { ...comfy, vae: 'v.safetensors' }), 'This workflow names its own model (moss_image.safetensors). %vae% is filled from the VAE box. It asks for %clip%, and the CLIP box is empty: no picture can be made until it holds the file\'s name as ComfyUI lists it. It loads a LoRA of its own too (moss_style.safetensors).');

    const bare = seenAs('Bare.json', JSON.stringify({ 1: { class_type: 'MyOwnLoader', inputs: { path: 'x' } }, 2: { class_type: 'CLIPTextEncode', inputs: { text: '%prompt%' } } }));
    assert.equal(G.modelWords(bare, comfy), 'This workflow asks for no model by name, so the Model, CLIP and VAE boxes can stay empty.');
    // Once a box holds a name, "can stay empty" would read oddly: the workflow is said to take nothing from the boxes
    assert.equal(G.modelWords(own, { ...comfy, clip: 'big_text_encoder.safetensors' }), 'This workflow names its own model (moss_image.safetensors), text encoder (big_text_encoder.safetensors) and VAE (small-vae.safetensors), so it takes nothing from the Model, CLIP and VAE boxes. It loads a LoRA of its own too (moss_style.safetensors).');
    assert.equal(G.modelWords(bare, { ...comfy, model: 'dream.safetensors' }), 'This workflow asks for no model by name, so it takes nothing from the Model, CLIP and VAE boxes.');
    assert.equal(G.modelWords(null, comfy), '');
    assert.equal(G.modelWords(seenAs('Editor.json', JSON.stringify({ nodes: [], links: [] })), comfy), '', 'one that can\'t be run says nothing here: the Test says why');
});

test('a workflow made for DES draws here as it did there, and one with nowhere for the prompt is never run', async () => {
    const prefs = G.normalizeImagePrefs({ source: 'comfy', comfy: { url: 'http://127.0.0.1:8189', workflow: 'DES Scene Moss.json', steps: 8, cfg: 1, sampler: 'er_sde', scheduler: 'simple' }, scene: { style: 'moss style' } });
    let h = home({ workflows: { 'DES Scene Moss.json': DES_WORKFLOW } });

    const t = await h.sources.test(prefs);
    assert.equal(t.ok, true, 'no "%model%: fill in the matching box" for a workflow that names its own');
    assert.match(t.words, /^ComfyUI answered at http:\/\/127\.0\.0\.1:8189, and the workflow "DES Scene Moss\.json" is ready\. This workflow names its own model \(moss_image\.safetensors\), text encoder \(big_text_encoder\.safetensors\) and VAE \(small-vae\.safetensors\), so the Model, CLIP and VAE boxes can stay empty\./);
    assert.deepEqual(t.seen.named.model, ['moss_image.safetensors']);

    const look = await h.sources.look('DES Scene Moss.json');
    assert.deepEqual([look.kind, look.named.vae, look.asks.includes('prompt')], ['api', ['small-vae.safetensors'], true]);
    assert.equal(h.asked.filter(a => a.url === '/api/sd/comfy/ping').length, 1, 'a look asks nothing of ComfyUI');
    assert.match((await failure(h.sources.look('Gone.json'))).message, /has no ComfyUI workflow called "Gone\.json"/);

    const request = G.sceneRequest(prefs, { caption: 'two people at a harbour in the rain', loras: [{ name: 'mara_face', strength: 0.8 }] });
    const { loras } = await h.sources.start(prefs, request).done;
    const graph = JSON.parse(h.asked.find(a => a.url === '/api/sd/comfy/generate').body.prompt).prompt;
    assert.equal(graph[5].inputs.text, 'Anime illustration, moss style, two people at a harbour in the rain, clean "line" art');
    assert.ok(!JSON.stringify(graph).includes('%prompt%') && !JSON.stringify(graph).includes('%negative_prompt%'));
    assert.deepEqual([graph[8].inputs.steps, graph[8].inputs.cfg, graph[8].inputs.sampler_name, graph[8].inputs.scheduler], [8, 1, 'er_sde', 'simple']);
    assert.deepEqual(loras, { wanted: 1, placed: 1 });
    assert.deepEqual(graph.dwe_lora_1.inputs.model, ['1', 0], 'the character\'s LoRA goes in after the model\'s loader');
    assert.deepEqual(graph[4].inputs.model, ['dwe_lora_1', 0], 'and the workflow\'s own LoRA stays, after it');

    // Nowhere for the prompt: the Test says so, and no picture is asked for
    const blind = DES_WORKFLOW.replace('Anime illustration, %prompt%, clean \\"line\\" art', 'always the same picture');
    assert.ok(!C.placeholdersIn(blind).includes('prompt'));
    h = home({ workflows: { 'DES Scene Moss.json': blind } });
    const bad = await h.sources.test(prefs);
    assert.equal(bad.ok, false);
    assert.match(bad.words, /"DES Scene Moss\.json" has no %prompt% in it, so what is to be drawn would reach nothing/);
    const err = await failure(h.sources.start(prefs, request).done);
    assert.equal(err.said, true);
    assert.match(err.message, /has no %prompt% in it/);
    assert.equal(h.asked.filter(a => a.url === '/api/sd/comfy/generate').length, 0);
});

// ─── "Copy DES's image settings": what the button shows ─────────────────────

/** DES's settings as its Long Shot build keeps them, with a ComfyUI setup whose workflow names its own model. */
const desKept = () => ({
    userCharacters: {}, characterInjection: {},
    imageGen: {
        v: 1, source: 'comfy',
        comfy: { url: 'http://127.0.0.1:8189', workflow: 'DES Scene Moss.json', steps: 8, cfg: 1, sampler: 'er_sde', scheduler: 'simple', model: '', clip: '', vae: '', timeoutSec: 300 },
        portraits: { mode: 'only_missing', size: 'portrait', preamble: 'moss style, portrait', negative: 'text, watermark', notify: true, loras: [{ name: 'moss_style', strength: 0.6 }] },
        places: { size: 'landscape', preamble: 'wide establishing shot', negative: '', auto: true },
    },
    scenePictures: { enabled: true, every: 4, window: 14, size: 'landscape', preamble: 'cinematic, moss style', negative: 'text', guide: 'Short tags.' },
});

test('what DES keeps for pictures is listed line by line against what is here', () => {
    const des = desKept();
    const part = D.desImages(des);
    assert.equal(part.comfy.workflow, 'DES Scene Moss.json');
    assert.equal(D.desImages(null), null);
    assert.equal(D.desImages({ userCharacters: {} }), null, 'a DES that keeps no image settings has nothing to bring');

    const fresh = G.normalizeImagePrefs({});
    const lines = D.linesOf(part, fresh);
    const of = (id) => lines.find(l => l.id === id);
    assert.deepEqual(lines.map(l => l.id), ['source', 'comfy.url', 'comfy.workflow', 'comfy.steps', 'comfy.cfg', 'comfy.sampler', 'comfy.scheduler', 'comfy.timeout', 'portrait.size', 'portrait.style', 'portrait.negative', 'portrait.loras', 'scene.every', 'scene.read', 'scene.size', 'scene.style', 'scene.negative', 'scene.guide'],
        'a line for each thing DES has a word for, and none for the model, CLIP and VAE boxes it leaves empty');
    assert.deepEqual(of('source'), { id: 'source', group: 'Where pictures come from', label: 'Pictures come from', theirs: 'ComfyUI, with my own workflow', mine: 'SillyTavern\'s Image Generation', same: false });
    assert.deepEqual([of('comfy.url').theirs, of('comfy.url').mine], ['http://127.0.0.1:8189', 'http://127.0.0.1:8188']);
    assert.deepEqual([of('comfy.workflow').theirs, of('comfy.workflow').mine], ['DES Scene Moss', ''], 'a workflow is named without its ending, and an empty box is an empty word');
    assert.deepEqual([of('comfy.steps').theirs, of('comfy.cfg').theirs, of('comfy.timeout').theirs], ['8', '1', '300']);
    assert.deepEqual([of('portrait.size').theirs, of('portrait.size').mine], ['Tall (864 × 1536)', 'Square (1024 × 1024)']);
    assert.equal(of('portrait.loras').theirs, 'moss_style:0.6');
    assert.deepEqual([of('scene.size').theirs, of('scene.size').same], ['Wide (1536 × 864)', true], 'what is already the same here says so');
    assert.deepEqual([of('scene.every').theirs, of('scene.read').theirs, of('scene.guide').theirs], ['4', '14', 'Short tags.']);
    assert.ok(lines.every(l => ['Where pictures come from', 'How ComfyUI draws', 'Portraits', 'Scene pictures'].includes(l.group)));

    // Once brought, every line is the same, and bringing again would change nothing
    const after = G.layOver(fresh, part);
    assert.ok(D.linesOf(part, after).every(l => l.same));
    assert.equal(after.scene.on, false, 'DES\'s switch is never brought');
    // A number out of our range is shown as it would stand here
    des.imageGen.comfy.steps = 999;
    assert.equal(D.linesOf(D.desImages(des), fresh).find(l => l.id === 'comfy.steps').theirs, '150');
    // A model DES does name is a line like any other
    des.imageGen.comfy.model = 'dream.safetensors';
    assert.deepEqual(D.linesOf(D.desImages(des), fresh).find(l => l.id === 'comfy.model'), { id: 'comfy.model', group: 'How ComfyUI draws', label: 'Model', theirs: 'dream.safetensors', mine: '', same: false });
    assert.deepEqual(D.linesOf(null, fresh), []);
});

test('the model files DES\'s workflow names go in the boxes that are empty here, and never over a name typed here', () => {
    const des = desKept();
    const part = D.desImages(des);
    const seen = seenAs('DES Scene Moss.json', DES_WORKFLOW);
    const fresh = G.normalizeImagePrefs({});
    assert.deepEqual([part.comfy.model, part.comfy.clip, part.comfy.vae], [undefined, undefined, undefined], 'DES keeps no name for them: its workflow loads the files itself');

    // Listed where the Model, CLIP and VAE boxes are, and marked as read out of the workflow
    const lines = D.linesOf(part, fresh, seen);
    assert.deepEqual(lines.map(l => l.id).slice(3, 11), ['comfy.steps', 'comfy.cfg', 'comfy.sampler', 'comfy.scheduler', 'comfy.model', 'comfy.clip', 'comfy.vae', 'comfy.timeout']);
    assert.deepEqual(lines.filter(l => l.from === 'workflow'), [
        { id: 'comfy.model', group: 'How ComfyUI draws', label: 'Model', theirs: 'moss_image.safetensors', mine: '', same: false, from: 'workflow' },
        { id: 'comfy.clip', group: 'How ComfyUI draws', label: 'CLIP', theirs: 'big_text_encoder.safetensors', mine: '', same: false, from: 'workflow' },
        { id: 'comfy.vae', group: 'How ComfyUI draws', label: 'VAE', theirs: 'small-vae.safetensors', mine: '', same: false, from: 'workflow' },
    ]);
    assert.equal(D.linesOf(part, fresh).length, lines.length - 3, 'not looked at, the workflow gives no lines');

    // Brought with the rest, and the part itself is not changed
    const whole = D.withModels(part, fresh, seen);
    assert.deepEqual([whole.comfy.model, whole.comfy.clip, whole.comfy.vae, whole.comfy.workflow], ['moss_image.safetensors', 'big_text_encoder.safetensors', 'small-vae.safetensors', 'DES Scene Moss.json']);
    assert.equal(part.comfy.model, undefined);
    const after = G.layOver(fresh, whole);
    assert.deepEqual([after.comfy.model, after.comfy.clip, after.comfy.vae], ['moss_image.safetensors', 'big_text_encoder.safetensors', 'small-vae.safetensors']);
    assert.ok(D.linesOf(part, after, seen).every(l => l.same), 'once brought, every line is the same');
    assert.equal(D.withModels(part, after, seen), part, 'and there is nothing more to add');

    // A box that holds a name here is never changed by a workflow's, and has no line: it stays as it is
    const typed = G.normalizeImagePrefs({ comfy: { model: 'mine.safetensors' } });
    assert.deepEqual(D.linesOf(part, typed, seen).filter(l => l.from === 'workflow').map(l => l.id), ['comfy.clip', 'comfy.vae']);
    assert.deepEqual(G.layOver(typed, D.withModels(part, typed, seen)).comfy.model, 'mine.safetensors');

    // A name DES does keep wins over the workflow's, as any word of DES's does
    des.imageGen.comfy.model = 'dream.safetensors';
    const named = D.desImages(des);
    assert.deepEqual(D.linesOf(named, typed, seen).find(l => l.id === 'comfy.model'), { id: 'comfy.model', group: 'How ComfyUI draws', label: 'Model', theirs: 'dream.safetensors', mine: 'mine.safetensors', same: false });
    assert.equal(G.layOver(typed, D.withModels(named, typed, seen)).comfy.model, 'dream.safetensors');

    // A workflow that asks for its model names none, and one that can't be run or was not looked at gives nothing
    assert.equal(D.withModels(part, fresh, seenAs('Portraits.json', WORKFLOW)), part);
    assert.equal(D.withModels(part, fresh, seenAs('Editor.json', JSON.stringify({ nodes: [], links: [] }))), part);
    assert.equal(D.withModels(part, fresh, null), part);
    assert.equal(D.withModels(null, fresh, seen), null);
});

test('what the button leaves in DES is said, and how DES\'s workflow stands with its models', () => {
    const des = desKept();
    assert.deepEqual(D.notBrought(des), [
        'DES draws scene pictures by itself. Here that switch stays as you set it: nothing starts drawing by itself because of a copy.',
        'DES draws a portrait by itself for a character with none. Here that switch (Portraits, "Draw missing portraits by themselves") stays as you set it: nothing starts drawing by itself because of a copy.',
        'DES\'s choices for pictures of places stay in DES: places are not built here yet.',
    ]);
    assert.deepEqual(D.notBrought({ imageGen: { v: 1, portraits: { mode: 'state_changed' } } }), ['DES redraws portraits by itself (when how they look changes). Here only a missing portrait is drawn by itself, and that switch (Portraits, "Draw missing portraits by themselves") stays as you set it: nothing starts drawing by itself because of a copy.']);
    assert.deepEqual(D.notBrought({ imageGen: { v: 1, portraits: { mode: 'off' }, places: { size: 'square', preamble: '', negative: '', auto: false } }, scenePictures: { enabled: false } }), []);
    assert.deepEqual(D.notBrought(null), []);
    assert.deepEqual(D.notBrought(null, { models: true }), ['DES leaves its Model, CLIP and VAE boxes empty, because its workflow loads those files itself. Their names are read from that workflow and put in the boxes here, so a workflow that asks for one finds it.']);

    const part = D.desImages(des);
    const comfy = G.layOver({}, part).comfy;
    assert.match(D.workflowLine(part, { seen: seenAs('DES Scene Moss.json', DES_WORKFLOW), comfy }), /^This workflow names its own model \(moss_image\.safetensors\), text encoder .* so the Model, CLIP and VAE boxes can stay empty\./);
    assert.match(D.workflowLine(part, { seen: seenAs('DES Scene Moss.json', WORKFLOW), comfy }), /It asks for %model%, and the Model box is empty/);
    assert.equal(D.workflowLine(part, { problem: 'SillyTavern keeps no workflow called that.', comfy }), 'SillyTavern keeps no workflow called that.');
    assert.match(D.workflowLine(part, { seen: seenAs('DES Scene Moss.json', JSON.stringify({ nodes: [], links: [] })), comfy }), /"DES Scene Moss" is not one that can be run/);
    assert.match(D.workflowLine(part, { seen: seenAs('DES Scene Moss.json', DES_WORKFLOW.replace('%prompt%', 'nothing')), comfy }), /has no %prompt% in it/);
    assert.equal(D.workflowLine(part, { comfy }), '', 'not looked at, nothing is said of it');
    assert.equal(D.workflowLine({ comfy: {} }, { seen: seenAs('x', DES_WORKFLOW), comfy }), '', 'DES names no workflow: nothing to say');

    assert.equal(D.broughtWords({ changed: 12, loras: 3 }), '12 choices here were changed to what DES keeps. 3 characters who had no LoRAs here got the ones DES keeps for each.');
    assert.equal(D.broughtWords({ changed: 1, loras: 1 }), '1 choice here was changed to what DES keeps. 1 character who had no LoRAs here got the ones DES keeps for them.');
    assert.equal(D.broughtWords({ changed: 0, loras: 0 }), 'Every choice here already was what DES keeps.');
});
