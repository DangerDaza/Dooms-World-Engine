/**
 * A ComfyUI workflow made ready for one picture. Pure.
 *
 * The workflow is one of those SillyTavern keeps for its own Image
 * Generation extension (its ComfyUI workflow store), so one made for
 * SillyTavern works here unchanged. It is ComfyUI's "API" save: an object
 * of nodes by id, each { class_type, inputs }, where an input is a value
 * or a link [node id, output number]. A value to be filled in is written
 * as a quoted word between percent signs ("%prompt%"), and filling it puts
 * the value's JSON in place of the quotes and all, so a number stays a
 * number. That much is SillyTavern's file format; the code is ours.
 *
 * One thing more is read, because DES read it and a workflow made for DES
 * may be written so: a word between percent signs inside a longer piece
 * of text ("oil painting, %prompt%"). There the value goes in as words,
 * in place of the word alone. Only the names we fill count inside a
 * longer text: anything else between percent signs there is left as it
 * stands, since ComfyUI has such words of its own (a file name with
 * %year% in it).
 *
 *   placeholdersIn(text)     the names a workflow asks for
 *   valuesFor(request, …)    what we can fill, for one picture
 *   fillWorkflow(text, v)    the workflow with them filled in
 *   namedIn(text)            the model files a workflow names for itself
 *   withLoras(graph, loras)  a LoRA loader per LoRA, put in after the model's loader
 *   comfyBody(url, graph)    what SillyTavern's server is sent
 *   pictureOf(answer)        the picture out of its answer
 */

/** The names we fill. A workflow may ask for others (ones the person added in SillyTavern): those are named back to them. */
export const FILLED = Object.freeze(['prompt', 'negative_prompt', 'seed', 'steps', 'scale', 'sampler', 'scheduler', 'width', 'height', 'denoise', 'clip_skip', 'model', 'clip', 'vae', 'user_avatar', 'char_avatar']);

const PLACE = /"%([a-z0-9_]+)%"/gi;
/** A word to fill wherever it stands: alone between quotes (the first group), or inside a longer text (the second). */
const ANYWHERE = /"%([a-z0-9_]+)%"|%([a-z_][a-z0-9_]*)%/gi;
const has = (values, name) => Object.hasOwn(values || {}, name) && values[name] !== undefined && values[name] !== null;
const BLANK_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';    // one clear pixel, for a workflow that asks for an avatar we have none of
export const MOST_SEED = 2147483647;

/**
 * The names a workflow's text asks to have filled in, each once, in the
 * order met: every word alone between quotes and percent signs, whatever
 * it is, and inside a longer text the words we fill.
 */
export function placeholdersIn(workflow) {
    const names = [];
    for (const m of String(workflow || '').matchAll(ANYWHERE)) {
        const name = (m[1] || m[2]).toLowerCase();
        if (!m[1] && !FILLED.includes(name)) continue;
        if (!names.includes(name)) names.push(name);
    }
    return names;
}

/** Of the names a workflow asks for, the ones these values leave open. */
export const leftOpen = (workflow, values) => placeholdersIn(workflow).filter(name => !has(values, name));

/**
 * What fills a workflow for one picture. `request` is { prompt, negative,
 * width, height }, `comfy` the connection's choices; `seed` picks the
 * picture (a new one each time unless given). The model, clip and vae are
 * filled only when the connection names them, so a workflow that asks for
 * one that isn't named is told so rather than sent with a blank.
 */
export function valuesFor(request = {}, comfy = {}, { seed = null, random = Math.random } = {}) {
    const side = (n) => (Number.isInteger(n) && n >= 64 && n <= 8192 ? n : 1024);
    const values = {
        prompt: String(request.prompt || ''),
        negative_prompt: String(request.negative || ''),
        seed: Number.isInteger(seed) && seed >= 0 ? seed : Math.floor(random() * MOST_SEED),
        steps: comfy.steps,
        scale: comfy.cfg,
        sampler: comfy.sampler,
        scheduler: comfy.scheduler,
        width: side(request.width),
        height: side(request.height),
        denoise: 1,
        clip_skip: -1,
        user_avatar: BLANK_PNG,
        char_avatar: BLANK_PNG,
    };
    for (const name of ['model', 'clip', 'vae']) if (comfy[name]) values[name] = comfy[name];
    return values;
}

/**
 * The workflow's text with every name these values have filled in, each
 * once (a value is never read for names again). Alone between quotes a
 * name gives way to the value's JSON; inside a longer text it gives way
 * to the value as words, made safe for that text. A name they lack is
 * left as it stands.
 */
export function fillWorkflow(workflow, values) {
    return String(workflow || '').replace(ANYWHERE, (all, alone, inside) => {
        const name = (alone || inside).toLowerCase();
        if (!has(values, name)) return all;
        return alone ? JSON.stringify(values[name]) : JSON.stringify(String(values[name])).slice(1, -1);
    });
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isLink = (v) => Array.isArray(v) && v.length === 2 && (typeof v[0] === 'string' || typeof v[0] === 'number') && Number.isInteger(v[1]);
const isNode = (n) => isObj(n) && typeof n.class_type === 'string' && isObj(n.inputs);

/**
 * What kind of thing a workflow's text is: 'api' (what is needed),
 * 'editor' (ComfyUI's ordinary save, with `nodes` and `links`: it has to
 * be exported again as API), 'empty' or 'unreadable'.
 */
export function kindOfWorkflow(workflow) {
    const typed = String(workflow || '').trim();
    if (!typed) return 'empty';
    let parsed;
    try { parsed = JSON.parse(typed.replace(PLACE, '0')); } catch { return 'unreadable'; }
    if (!isObj(parsed)) return 'unreadable';
    if (Array.isArray(parsed.nodes) && 'links' in parsed) return 'editor';
    return Object.values(parsed).some(isNode) ? 'api' : 'unreadable';
}

const NOTHING_NAMED = () => ({ model: [], clip: [], vae: [], loras: [] });
const NAMED_BY = Object.freeze([
    ['model', /^(ckpt|unet)_name$/i],      // a whole checkpoint, or the model alone
    ['clip', /^clip_name\d*$/i],           // the text encoder, or each of several
    ['vae', /^vae_name$/i],
    ['loras', /^lora_name$/i],
]);

/**
 * The model files a workflow names for itself: { model, clip, vae, loras },
 * each a list of file names as its loaders have them, in the order met.
 * A workflow that names its own model needs no Model box filled in, and
 * this is how the page can say so. A name still to be filled (a word
 * between percent signs) is not one it names. Text that is not a workflow
 * names nothing.
 */
export function namedIn(workflow) {
    const out = NOTHING_NAMED();
    let graph;
    try { graph = JSON.parse(String(workflow || '')); } catch { return out; }
    if (!isObj(graph)) return out;
    for (const node of Object.values(graph)) {
        if (!isNode(node) || !/load/i.test(node.class_type)) continue;
        for (const [key, value] of Object.entries(node.inputs)) {
            if (typeof value !== 'string' || !value.trim() || /%[a-z0-9_]+%/i.test(value)) continue;
            const kind = NAMED_BY.find(([, shape]) => shape.test(key));
            if (kind && !out[kind[0]].includes(value.trim())) out[kind[0]].push(value.trim());
        }
    }
    return out;
}

/** Where a workflow's sampler gets its model: the loader's id and which of its outputs, or null when it can't be told. */
function modelSource(graph) {
    const withModel = Object.entries(graph).filter(([, n]) => isNode(n) && isLink(n.inputs.model));
    if (!withModel.length) return null;
    const start = withModel.find(([, n]) => /sampler/i.test(n.class_type)) || withModel[0];
    let link = start[1].inputs.model;
    for (let hops = 0; hops < 200; hops++) {    // a workflow is not a loop, but a file can say anything
        const node = graph[String(link[0])];
        if (!isNode(node)) return null;
        if (!isLink(node.inputs.model)) return { id: String(link[0]), slot: link[1] };
        link = node.inputs.model;
    }
    return null;
}

/** A LoRA's file name as ComfyUI lists it: ".safetensors" added to a name that has no ending of its own. */
export const loraFile = (name) => (/\.(safetensors|ckpt|pt|pth|bin)$/i.test(name) ? name : `${name}.safetensors`);

/**
 * A workflow with these LoRAs in it: a loader for each, one after the
 * other, straight after the node the model is loaded by, and everything
 * that took the model from that node taking it from the last of them
 * instead. A LoRA the workflow already had stays where it was, after
 * these. The workflow given is not changed. With no LoRAs, or a workflow
 * whose model can't be followed back to a loader, the workflow comes back
 * as it was and `placed` says how many went in.
 */
export function withLoras(graph, loras) {
    const list = Array.isArray(loras) ? loras.filter(l => l && l.name) : [];
    const source = isObj(graph) && list.length ? modelSource(graph) : null;
    if (!source) return { graph, placed: 0 };
    const out = {};
    for (const [id, node] of Object.entries(graph)) out[id] = isNode(node) ? { ...node, inputs: { ...node.inputs } } : node;
    let last = [source.id, source.slot];
    const added = [];
    let n = 0;
    for (const lora of list) {
        let id = `dwe_lora_${++n}`;
        while (id in out) id = `dwe_lora_${++n}`;
        out[id] = { class_type: 'LoraLoaderModelOnly', inputs: { model: last, lora_name: loraFile(lora.name), strength_model: Number(lora.strength) }, _meta: { title: `LoRA: ${lora.name}` } };
        added.push(id);
        last = [id, 0];
    }
    for (const [id, node] of Object.entries(out)) {
        if (added.includes(id) || !isNode(node)) continue;
        for (const [key, value] of Object.entries(node.inputs)) {
            if (isLink(value) && String(value[0]) === source.id && value[1] === source.slot) node.inputs[key] = last;
        }
    }
    return { graph: out, placed: added.length };
}

/** What SillyTavern's server is sent to have ComfyUI make one picture: the address, and the workflow as ComfyUI's own request. */
export const comfyBody = (url, graph) => ({ url, prompt: JSON.stringify({ prompt: graph }) });

/** The picture out of SillyTavern's answer: { format, base64 }. Throws when there is none in it. */
export function pictureOf(answer) {
    if (!isObj(answer) || typeof answer.data !== 'string' || !answer.data) throw new Error('ComfyUI answered without a picture');
    const format = typeof answer.format === 'string' && /^[a-z0-9]{2,5}$/i.test(answer.format) ? answer.format.toLowerCase() : 'png';
    return { format, base64: answer.data };
}
