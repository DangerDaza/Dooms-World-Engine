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
import { makeImageSources, workflowFileName } from '../src/imageSources.js';

// ─── The choices ────────────────────────────────────────────────────────────

test('the choices start whole, and anything malformed goes back to how it starts', () => {
    const start = G.normalizeImagePrefs(undefined);
    assert.equal(start.source, 'sillytavern');
    assert.deepEqual(start.comfy, { ...G.COMFY_START });
    assert.deepEqual(start.portrait, { size: 'square', style: '', negative: '', loras: [] });
    const odd = G.normalizeImagePrefs({ source: 'dall-e', comfy: { url: 'http://10.0.0.5:8188///', steps: 'lots', cfg: '4.555', timeout: 5, workflow: 7 }, portrait: { size: 'huge', style: 5, loras: 'x' } });
    assert.equal(odd.source, 'sillytavern', 'only the two sources Dazia named');
    assert.equal(odd.comfy.url, 'http://10.0.0.5:8188');
    assert.equal(odd.comfy.steps, 25);
    assert.equal(odd.comfy.cfg, 4.56);
    assert.equal(odd.comfy.timeout, 20);
    assert.equal(odd.comfy.workflow, '');
    assert.deepEqual(odd.portrait, { size: 'square', style: '', negative: '', loras: [] });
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
    assert.deepEqual(r, { ok: true, words: 'ComfyUI answered at http://127.0.0.1:8188, and the workflow "Moss.json" is ready.', workflows: ['Moss.json'] });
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
