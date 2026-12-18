/**
 * Image generation, the pure half (Dazia, 14 Dec 2026: "Start image gen";
 * DES's image generation brought over, on a page of its own in Settings,
 * and every place a picture is changed leads to that one page).
 *
 * One set of choices decides where every picture Dooms World Engine makes
 * comes from (`images` in the settings):
 *
 *   - `source`: SillyTavern's own Image Generation extension, whatever
 *     service that is set to, or ComfyUI reached directly through
 *     SillyTavern's server with a workflow from SillyTavern's own store.
 *     Dazia's answer the same day: those two and no others.
 *   - `comfy`: the ComfyUI connection (address, workflow, sampler and so on).
 *   - one shape for each kind of picture (`KINDS`): its size, the style
 *     words put in front of every prompt, the words to keep out, and the
 *     LoRAs every picture of that kind gets. Portraits and scene
 *     pictures are built; a generator for a character's whole set of mood
 *     pictures comes later and gets a kind here, not a second set of
 *     settings.
 *   - what only portraits have, in `portrait` beside its shape: whether a
 *     character in the scene with no picture gets one drawn by itself
 *     (`auto`, off until switched on; Dazia, 18 Dec 2026). The run that
 *     does it is src/autoPortraitsRun.js.
 *   - what only scene pictures have, in `scene` beside its shape: whether
 *     they are drawn by themselves (`on`, off until switched on), after
 *     how many replies (`every`), how many messages the description is
 *     written from (`read`), the person's own guidance for that
 *     description (`guide`), and whether the LoRAs of the characters in
 *     the scene go in (`cast`). src/scenePics.js is what uses them.
 *
 * A LoRA is { name, strength }: a small file on the ComfyUI computer that
 * holds a face or a style. A character keeps a list of their own (`loras`
 * on the record, a campaign's version its own copy), which is what keeps a
 * face the same from one picture to the next.
 *
 * No SillyTavern and no page in here: src/imageSources.js asks for a
 * picture, src/imageActions.js is what the buttons do.
 */

export const SOURCES = Object.freeze([
    Object.freeze({ id: 'sillytavern', name: 'SillyTavern\'s Image Generation' }),
    Object.freeze({ id: 'comfy', name: 'ComfyUI, with my own workflow' }),
]);

export const SIZES = Object.freeze([
    Object.freeze({ id: 'square', name: 'Square', width: 1024, height: 1024 }),
    Object.freeze({ id: 'tall', name: 'Tall', width: 864, height: 1536 }),
    Object.freeze({ id: 'wide', name: 'Wide', width: 1536, height: 864 }),
]);

/** The kinds of picture there are settings for. A new kind is a word here and a line in `KIND_START`. */
export const KINDS = Object.freeze(['portrait', 'scene']);

export const MAX_LORAS = 12;
export const MAX_STYLE = 600;
export const MAX_PROMPT = 4000;
export const MAX_GUIDE = 1000;
/** How often a scene picture is drawn by itself, in replies, and how many messages its description is written from. */
export const SCENE_EVERY = Object.freeze({ min: 1, max: 50, start: 5 });
export const SCENE_READ = Object.freeze({ min: 2, max: 40, start: 12 });
const LORA_NAME = 160;

export const COMFY_START = Object.freeze({
    url: 'http://127.0.0.1:8188',    // ComfyUI's own usual address, on the SillyTavern computer
    workflow: '',
    steps: 25,
    cfg: 7,
    sampler: 'euler',
    scheduler: 'normal',
    model: '',
    clip: '',
    vae: '',
    timeout: 180,                    // seconds before a picture is given up on
});

const KIND_START = Object.freeze({
    portrait: Object.freeze({ size: 'square', style: '', negative: '', loras: Object.freeze([]) }),
    scene: Object.freeze({ size: 'wide', style: '', negative: '', loras: Object.freeze([]) }),
});

/** SillyTavern's own words for the services its Image Generation extension can use, as that extension shows them. One it adds later is shown by its word. */
const SERVICES = Object.freeze({
    comfy: 'ComfyUI', auto: 'Stable Diffusion Web UI (AUTOMATIC1111)', vlad: 'SD.Next', sdcpp: 'stable-diffusion.cpp', drawthings: 'DrawThings', horde: 'Stable Horde', extras: 'Extras API',
    novel: 'NovelAI Diffusion', openai: 'OpenAI', google: 'Google AI', openrouter: 'OpenRouter', stability: 'Stability AI', togetherai: 'TogetherAI', pollinations: 'Pollinations',
    huggingface: 'HuggingFace', bfl: 'Black Forest Labs', falai: 'FAL.AI', xai: 'xAI', zai: 'Z.AI', nanogpt: 'NanoGPT', chutes: 'Chutes', electronhub: 'Electron Hub', aimlapi: 'AI/ML API', workersai: 'Cloudflare Workers AI',
});
/** A service's name as SillyTavern shows it, from SillyTavern's word for it. */
export const serviceName = (id) => (typeof id === 'string' && id ? (Object.hasOwn(SERVICES, id) ? SERVICES[id] : id.slice(0, 40)) : '');

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').slice(0, max) : '');
const word = (v, max, fallback) => { const s = text(v, max).replace(/\s+/g, ' ').trim(); return s || fallback; };
const whole = (v, lo, hi, fallback) => { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, n)) : fallback; };
const number = (v, lo, hi, fallback) => { const n = Number(v); return Number.isFinite(n) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, n)) : fallback; };

export const sizeOf = (id) => SIZES.find(s => s.id === id) || SIZES[0];

// ─── LoRAs ─────────────────────────────────────────────────────────────────

/**
 * A list of LoRAs as it is kept: [{ name, strength }], each name once
 * (capitals aside, the first one wins), a strength between -4 and 4 to two
 * places, at most `MAX_LORAS`. Anything malformed is dropped.
 */
export function normalizeLoras(raw) {
    const out = [];
    const seen = new Set();
    for (const l of Array.isArray(raw) ? raw : []) {
        if (!isObj(l)) continue;
        const name = text(l.name, LORA_NAME).replace(/\s+/g, ' ').trim();
        if (!name || /["\\\n]/.test(name) || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        out.push({ name, strength: Math.round(number(l.strength, -4, 4, 1) * 100) / 100 });
        if (out.length >= MAX_LORAS) break;
    }
    return out;
}

/**
 * LoRAs as a person types them: one to a line (or with commas between),
 * each a name and, after a colon or an @, how strongly it is applied.
 * "mira_face:0.8" is one; a name alone counts as 1. DES kept its lists as
 * text of this shape, so this reads those too.
 */
export function lorasFromText(typed) {
    const parts = String(typed || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    return normalizeLoras(parts.map((part) => {
        const cut = Math.max(part.lastIndexOf(':'), part.lastIndexOf('@'));
        const after = cut > 0 ? part.slice(cut + 1).trim() : '';
        return cut > 0 && /^-?\d+(\.\d+)?$/.test(after) ? { name: part.slice(0, cut), strength: Number(after) } : { name: part, strength: 1 };
    }));
}

/** A list of LoRAs as text to type over: one to a line, "name:strength". */
export const lorasToText = (list) => normalizeLoras(list).map(l => `${l.name}:${l.strength}`).join('\n');

/** Lists of LoRAs as one, in the order given: a name in more than one list is used once, as the first list that has it says. */
export const joinLoras = (...lists) => normalizeLoras(lists.flatMap(l => (Array.isArray(l) ? l : [])));

// ─── The choices ───────────────────────────────────────────────────────────

function normalizeComfy(raw) {
    const c = isObj(raw) ? raw : {};
    return {
        url: word(c.url, 300, COMFY_START.url).replace(/\/+$/, '') || COMFY_START.url,
        workflow: word(c.workflow, 200, ''),
        steps: whole(c.steps, 1, 150, COMFY_START.steps),
        cfg: Math.round(number(c.cfg, 0, 30, COMFY_START.cfg) * 100) / 100,
        sampler: word(c.sampler, 80, COMFY_START.sampler),
        scheduler: word(c.scheduler, 80, COMFY_START.scheduler),
        model: word(c.model, 200, ''),
        clip: word(c.clip, 200, ''),
        vae: word(c.vae, 200, ''),
        timeout: whole(c.timeout, 20, 900, COMFY_START.timeout),
    };
}

function normalizeKind(raw, start) {
    const k = isObj(raw) ? raw : {};
    return {
        size: SIZES.some(s => s.id === k.size) ? k.size : start.size,
        style: text(k.style, MAX_STYLE).trim(),
        negative: text(k.negative, MAX_STYLE).trim(),
        loras: normalizeLoras(k.loras),
    };
}

/** Portraits' choices: a kind's shape, and whether a missing one is drawn by itself. Off until switched on: nothing is drawn unasked. */
function normalizePortrait(raw) {
    const k = isObj(raw) ? raw : {};
    return { ...normalizeKind(k, KIND_START.portrait), auto: k.auto === true };
}

/** Scene pictures' choices: a kind's shape, and what only they have. Off until switched on: nothing is drawn unasked. */
function normalizeScene(raw) {
    const k = isObj(raw) ? raw : {};
    return {
        ...normalizeKind(k, KIND_START.scene),
        on: k.on === true,
        every: whole(k.every, SCENE_EVERY.min, SCENE_EVERY.max, SCENE_EVERY.start),
        read: whole(k.read, SCENE_READ.min, SCENE_READ.max, SCENE_READ.start),
        guide: text(k.guide, MAX_GUIDE).trim(),
        cast: k.cast !== false,
    };
}

/** `images` in the settings as every reader should see it: every choice there, anything malformed back to how it starts. */
export function normalizeImagePrefs(raw) {
    const r = isObj(raw) ? raw : {};
    return {
        source: SOURCES.some(s => s.id === r.source) ? r.source : 'sillytavern',
        comfy: normalizeComfy(r.comfy),
        portrait: normalizePortrait(r.portrait),
        scene: normalizeScene(r.scene),
    };
}

/**
 * The choices with one box of the Image generation page changed: `name` is
 * the box's own name ("source", "comfy.url", "portrait.size",
 * "portrait.loras" as typed text, "scene.every"), `value` what it holds
 * (for a tick box, '' when it is not ticked). A name that is not a box of
 * the page changes nothing.
 */
export function withChoice(prefs, name, value) {
    const now = normalizeImagePrefs(prefs);
    const [part, field] = String(name || '').split('.');
    if (part === 'source' && !field) return normalizeImagePrefs({ ...now, source: value });
    if (part === 'comfy' && field in COMFY_START) return normalizeImagePrefs({ ...now, comfy: { ...now.comfy, [field]: value } });
    if (KINDS.includes(part) && ['size', 'style', 'negative'].includes(field)) return normalizeImagePrefs({ ...now, [part]: { ...now[part], [field]: value } });
    if (KINDS.includes(part) && field === 'loras') return normalizeImagePrefs({ ...now, [part]: { ...now[part], loras: lorasFromText(value) } });
    if (part === 'portrait' && field === 'auto') return normalizeImagePrefs({ ...now, portrait: { ...now.portrait, auto: !!value && value !== 'false' } });
    if (part === 'scene' && ['on', 'cast'].includes(field)) return normalizeImagePrefs({ ...now, scene: { ...now.scene, [field]: !!value && value !== 'false' } });
    if (part === 'scene' && ['every', 'read', 'guide'].includes(field)) return normalizeImagePrefs({ ...now, scene: { ...now.scene, [field]: value } });
    return now;
}

/** The choices with a part laid over them: what the part has takes the place of what is here, and what it lacks stays as it is. */
export function layOver(prefs, part) {
    const now = normalizeImagePrefs(prefs);
    const p = isObj(part) ? part : {};
    return normalizeImagePrefs({
        source: SOURCES.some(s => s.id === p.source) ? p.source : now.source,
        comfy: { ...now.comfy, ...(isObj(p.comfy) ? p.comfy : {}) },
        portrait: { ...now.portrait, ...(isObj(p.portrait) ? p.portrait : {}) },
        scene: { ...now.scene, ...(isObj(p.scene) ? p.scene : {}) },
    });
}

const DES_SIZES = Object.freeze({ portrait: 'tall', square: 'square', landscape: 'wide' });
const said = (v) => typeof v === 'string' && v.trim() !== '';
const counted = (v) => v !== '' && v !== null && typeof v !== 'boolean' && Number.isFinite(Number(v));

/** DES's choices for scene pictures (its `scenePictures`) as ours, without its switch; null when it kept none worth bringing. */
function sceneFromDes(raw) {
    if (!isObj(raw)) return null;
    const scene = {};
    if (counted(raw.every)) scene.every = Number(raw.every);
    if (counted(raw.window)) scene.read = Number(raw.window);
    if (Object.hasOwn(DES_SIZES, raw.size)) scene.size = DES_SIZES[raw.size];
    if (said(raw.preamble)) scene.style = raw.preamble;
    if (said(raw.negative)) scene.negative = raw.negative;
    if (said(raw.guide)) scene.guide = raw.guide;
    return Object.keys(scene).length ? scene : null;
}

/**
 * The image settings DES kept (its `imageGen`, and its `scenePictures`
 * for the scene pictures' own choices), as a part to lay over the choices
 * here (`layOver`): only what DES has a word for, and nothing that was
 * empty there, so a copy never empties a box here. Null when DES kept
 * neither (a DES from before it made pictures). DES's settings hold no
 * key, and none is read: whatever a service needs is SillyTavern's.
 *
 * Whether DES drew scene pictures or portraits by itself is not brought:
 * here those switches are only ever turned by the person, since every
 * picture costs time on their own computer or money at a service.
 */
export function prefsFromDes(raw, scenes = null) {
    const has = isObj(raw) && Number(raw.v) >= 1;
    const scene = sceneFromDes(scenes);
    if (!has) return scene ? { comfy: {}, portrait: {}, scene } : null;
    const c = isObj(raw.comfy) ? raw.comfy : {};
    const p = isObj(raw.portraits) ? raw.portraits : {};
    const comfy = {};
    for (const k of ['url', 'workflow', 'sampler', 'scheduler', 'model', 'clip', 'vae']) if (said(c[k])) comfy[k] = c[k];
    for (const k of ['steps', 'cfg']) if (counted(c[k])) comfy[k] = Number(c[k]);
    if (counted(c.timeoutSec)) comfy.timeout = Number(c.timeoutSec);
    const portrait = {};
    if (Object.hasOwn(DES_SIZES, p.size)) portrait.size = DES_SIZES[p.size];
    if (said(p.preamble)) portrait.style = p.preamble;
    if (said(p.negative)) portrait.negative = p.negative;
    if (normalizeLoras(p.loras).length) portrait.loras = normalizeLoras(p.loras);
    return { ...(SOURCES.some(s => s.id === raw.source) ? { source: raw.source } : {}), comfy, portrait, ...(scene ? { scene } : {}) };
}

// ─── One picture ───────────────────────────────────────────────────────────

/**
 * A prompt as one line: line breaks and pipes become commas, and the
 * braces SillyTavern reads as a macro are taken out, so nothing in a
 * person's or a model's words is read as anything but words on the way.
 */
export function oneLine(words) {
    return String(words || '')
        .replace(/\{\{|\}\}/g, ' ')
        .replace(/\s*[\r\n|]+\s*/g, ', ')
        .replace(/(\s*,\s*)+/g, ', ')
        .replace(/\s+/g, ' ')
        .replace(/^[,\s]+|[,\s]+$/g, '');
}

/**
 * What is asked for one picture of a character: { kind, prompt, negative,
 * size, width, height, loras }. The prompt is the page's style words and
 * then how the character looks; the LoRAs are the character's own first,
 * then the ones every portrait gets. `problem` is set, in words for the
 * person, when there is nothing to draw from.
 */
export function portraitRequest(prefs, { appearance = '', loras = [] } = {}) {
    const p = normalizeImagePrefs(prefs).portrait;
    const look = oneLine(text(appearance, MAX_PROMPT));
    const size = sizeOf(p.size);
    const request = {
        kind: 'portrait',
        prompt: [oneLine(p.style), look].filter(Boolean).join(', '),
        negative: oneLine(p.negative),
        size: size.id,
        width: size.width,
        height: size.height,
        loras: joinLoras(loras, p.loras),
    };
    return look ? request : { ...request, problem: 'There is nothing to draw from yet. Write how they look in the Appearance box, or press "Write it for me" under it.' };
}

/**
 * What is asked for one picture of a scene: the same shape as a portrait's
 * request. The prompt is the section's style words and then the
 * description of the moment (src/scenePics.js has the model write it); the
 * LoRAs are those of the characters in the scene, when that is switched
 * on, then the ones every scene picture gets. `problem` is set when there
 * is no description to draw from.
 */
export function sceneRequest(prefs, { caption = '', loras = [] } = {}) {
    const p = normalizeImagePrefs(prefs).scene;
    const seen = oneLine(text(caption, MAX_PROMPT));
    const size = sizeOf(p.size);
    const request = {
        kind: 'scene',
        prompt: [oneLine(p.style), seen].filter(Boolean).join(', '),
        negative: oneLine(p.negative),
        size: size.id,
        width: size.width,
        height: size.height,
        loras: joinLoras(p.cast ? loras : [], p.loras),
    };
    return seen ? request : { ...request, problem: 'The model wrote no description of the scene to draw from. Try again.' };
}

/** The prompt of the page's own test picture: the portrait's shape, with a made-up face to draw. */
export function sampleRequest(prefs) {
    return portraitRequest(prefs, { appearance: 'a weathered traveller in a grey wool cloak, short dark hair, green eyes, a faint scar across one cheek, looking at the viewer' });
}

// ─── In words ──────────────────────────────────────────────────────────────

/**
 * Why no picture can be asked for right now, in words for the person, or
 * '' when one can. `facts`: { sdReady, sdService } as SillyTavern stands
 * (src/sillytavern.js `images`).
 */
export function problemOf(prefs, facts = {}) {
    const p = normalizeImagePrefs(prefs);
    if (p.source === 'comfy') return p.comfy.workflow ? '' : 'No ComfyUI workflow is chosen yet.';
    return facts.sdReady ? '' : 'SillyTavern\'s Image Generation extension is switched off or not loaded.';
}

/** The three boxes of the ComfyUI part that only some workflows need, by the word a workflow asks for each with. */
export const MODEL_BOXES = Object.freeze([
    Object.freeze({ id: 'model', box: 'Model', names: 'model' }),
    Object.freeze({ id: 'clip', box: 'CLIP', names: 'text encoder' }),
    Object.freeze({ id: 'vae', box: 'VAE', names: 'VAE' }),
]);

const listed = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts.join(''));

/**
 * How a workflow stands with its model files, in words for the person:
 * which it names for itself, which it asks for with a word between
 * percent signs, and whether the box that fills each one is filled in.
 * `seen` is what src/imageSources.js `look` found ({ kind, asks, named });
 * '' for a workflow not looked at, or one that can't be run.
 */
export function modelWords(seen, comfy = {}) {
    if (!isObj(seen) || seen.kind !== 'api') return '';
    const named = isObj(seen.named) ? seen.named : {};
    const asks = Array.isArray(seen.asks) ? seen.asks : [];
    const own = MODEL_BOXES.filter(b => (named[b.id] || []).length).map(b => `${b.names} (${named[b.id].join(', ')})`);
    const wanted = MODEL_BOXES.filter(b => asks.includes(b.id));
    const empty = wanted.filter(b => !word(comfy[b.id], 200, ''));
    const filled = wanted.filter(b => !empty.includes(b));
    const loras = (named.loras || []).length ? ` It loads ${named.loras.length === 1 ? 'a LoRA' : 'LoRAs'} of its own too (${named.loras.join(', ')}).` : '';
    // With nothing asked for, the three boxes are not read: said as "can stay empty" while they are, and as "takes nothing from" once one holds a name.
    const unread = MODEL_BOXES.some(b => word(comfy[b.id], 200, '')) ? 'so it takes nothing from the Model, CLIP and VAE boxes.' : 'so the Model, CLIP and VAE boxes can stay empty.';
    const parts = [];
    if (own.length) parts.push(`This workflow names its own ${listed(own)}${wanted.length ? '.' : `, ${unread}`}`);
    else if (!wanted.length) parts.push(`This workflow asks for no model by name, ${unread}`);
    if (filled.length) parts.push(`${listed(filled.map(b => `%${b.id}%`))} ${filled.length === 1 ? 'is' : 'are'} filled from the ${listed(filled.map(b => b.box))} ${filled.length === 1 ? 'box' : 'boxes'}.`);
    if (empty.length) parts.push(`It asks for ${listed(empty.map(b => `%${b.id}%`))}, and the ${listed(empty.map(b => b.box))} ${empty.length === 1 ? 'box is' : 'boxes are'} empty: no picture can be made until ${empty.length === 1 ? 'it holds' : 'each holds'} the file's name as ComfyUI lists it.`);
    return `${parts.join(' ')}${loras}`;
}

/** One line on where pictures come from now, for Settings and for the places a picture is changed. */
export function sourceWords(prefs, facts = {}) {
    const p = normalizeImagePrefs(prefs);
    if (p.source === 'comfy') {
        return p.comfy.workflow
            ? `Pictures come from ComfyUI at ${p.comfy.url}, with the workflow "${p.comfy.workflow}".`
            : `Pictures are set to come from ComfyUI at ${p.comfy.url}, but no workflow is chosen yet.`;
    }
    if (!facts.sdReady) return 'Pictures are set to come from SillyTavern\'s Image Generation, which is switched off or not loaded. Switch it on in SillyTavern under Extensions, then Image Generation.';
    return `Pictures come from SillyTavern's Image Generation${facts.sdService ? `, which is set to ${serviceName(facts.sdService)}` : ''}.`;
}

/** The same in a few words, for a list of settings. */
export function sourceShort(prefs, facts = {}) {
    const p = normalizeImagePrefs(prefs);
    if (p.source === 'comfy') return p.comfy.workflow ? `ComfyUI, workflow "${p.comfy.workflow}"` : 'ComfyUI, no workflow chosen yet';
    return facts.sdReady ? `SillyTavern's Image Generation${facts.sdService ? ` (${serviceName(facts.sdService)})` : ''}` : 'SillyTavern\'s Image Generation, which is switched off';
}
