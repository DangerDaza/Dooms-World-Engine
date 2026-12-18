/**
 * "Copy DES's image settings", the pure half (Dazia, 15 Dec 2026: "make a
 * button for the image gen in settings to pull over DES's image gen
 * settings", "including all the model info and set ups").
 *
 * The button is in Image generation's section of Settings. It shows what
 * Doom's Enhancement Suite keeps for pictures in this SillyTavern, line
 * by line against what is set here, and only then brings it. What it
 * brings is what "Copy from DES" brings with its settings box, read by
 * the same function (`prefsFromDes` in src/imageGen.js) and laid over the
 * choices here the same way (`layOver`): only what DES has a word for,
 * so an empty box there never empties one here. DES is only read, and no
 * key is: DES keeps none for pictures.
 *
 * "All the model info" needs one thing more. DES's Model, CLIP and VAE
 * boxes are empty when its workflow loads those files itself, as the
 * owner's does, so the names are inside the workflow and nowhere in
 * DES's settings. They are read out of the workflow (`named`, from
 * src/comfyGraph.js `namedIn`) and put in the boxes of the same kind
 * here, so a workflow that asks for %model%, %clip% or %vae% finds them:
 * but only in a box that is empty here and that DES has no word of its
 * own for. A name typed here is never replaced by one read out of a
 * workflow.
 *
 *   desImages(des)        DES's image settings as a part to lay over ours, or null
 *   linesOf(part, prefs, seen)   each thing DES keeps, against what is here
 *   withModels(part, prefs, seen)  the part with the names its workflow gives the empty boxes
 *   notBrought(des)       what DES keeps for pictures that is left where it is, in words
 *   workflowLine(…)       how DES's workflow stands with its model files, in words
 *
 * No SillyTavern and no page in here: src/imageActions.js is what the
 * button does, src/imageScreens.js what it shows.
 */

import { SOURCES, MODEL_BOXES, sizeOf, normalizeImagePrefs, layOver, prefsFromDes, lorasToText, modelWords } from './imageGen.js';
import { plural } from './words.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const said = (v) => typeof v === 'string' && v.trim() !== '';

/** DES's image settings (its `imageGen` and `scenePictures`) as a part to lay over the choices here; null when it keeps none. */
export function desImages(des) {
    return isObj(des) ? prefsFromDes(des.imageGen, des.scenePictures) : null;
}

const sourceName = (id) => (SOURCES.find(s => s.id === id) || SOURCES[0]).name;
const shape = (id) => { const s = sizeOf(id); return `${s.name} (${s.width} × ${s.height})`; };
const plain = (v) => String(v ?? '');
const file = (v) => plain(v).replace(/\.json$/i, '');

/** Every choice the button can bring: where it is kept, the group it is listed under, its name on this page, and how its value is shown. */
const CHOICES = Object.freeze([
    ['source', '', 'Where pictures come from', 'Pictures come from', sourceName],
    ['comfy', 'url', 'Where pictures come from', 'ComfyUI\'s address', plain],
    ['comfy', 'workflow', 'Where pictures come from', 'Workflow', file],
    ['comfy', 'steps', 'How ComfyUI draws', 'Steps', plain],
    ['comfy', 'cfg', 'How ComfyUI draws', 'CFG', plain],
    ['comfy', 'sampler', 'How ComfyUI draws', 'Sampler', plain],
    ['comfy', 'scheduler', 'How ComfyUI draws', 'Scheduler', plain],
    ['comfy', 'model', 'How ComfyUI draws', 'Model', plain],
    ['comfy', 'clip', 'How ComfyUI draws', 'CLIP', plain],
    ['comfy', 'vae', 'How ComfyUI draws', 'VAE', plain],
    ['comfy', 'timeout', 'How ComfyUI draws', 'Seconds before a picture is given up', plain],
    ['portrait', 'size', 'Portraits', 'Shape', shape],
    ['portrait', 'style', 'Portraits', 'Style words', plain],
    ['portrait', 'negative', 'Portraits', 'Kept out', plain],
    ['portrait', 'loras', 'Portraits', 'LoRAs for every portrait', (v) => lorasToText(v).replace(/\n/g, ', ')],
    ['scene', 'every', 'Scene pictures', 'A picture every this many replies', plain],
    ['scene', 'read', 'Scene pictures', 'Messages the description is written from', plain],
    ['scene', 'size', 'Scene pictures', 'Shape', shape],
    ['scene', 'style', 'Scene pictures', 'Style words', plain],
    ['scene', 'negative', 'Scene pictures', 'Kept out', plain],
    ['scene', 'guide', 'Scene pictures', 'Asked of every description', plain],
]);

const hasWord = (part, where, field) => (field ? isObj(part[where]) && Object.hasOwn(part[where], field) : Object.hasOwn(part, where));

/**
 * The file DES's workflow names for one of the Model, CLIP and VAE boxes
 * (`seen` is what src/imageSources.js `look` found of that workflow),
 * where DES has no word of its own for the box; '' otherwise. A workflow
 * that names two of a kind gives the first.
 */
function namedFor(part, seen, id) {
    if (!isObj(seen) || seen.kind !== 'api' || !MODEL_BOXES.some(b => b.id === id) || hasWord(part, 'comfy', id)) return '';
    const names = isObj(seen.named) && Array.isArray(seen.named[id]) ? seen.named[id] : [];
    return said(names[0]) ? names[0].trim() : '';
}

/**
 * The part with the model files its workflow names put in for the boxes
 * that are empty here (see the top of this file). The part itself when
 * there is nothing to add.
 */
export function withModels(part, prefs, seen) {
    if (!isObj(part)) return part;
    const now = normalizeImagePrefs(prefs);
    const comfy = {};
    for (const b of MODEL_BOXES) {
        const name = namedFor(part, seen, b.id);
        if (name && !now.comfy[b.id]) comfy[b.id] = name;
    }
    return Object.keys(comfy).length ? { ...part, comfy: { ...(isObj(part.comfy) ? part.comfy : {}), ...comfy } } : part;
}

/**
 * What DES keeps, a line for each choice it has a word for:
 * [{ id, group, label, theirs, mine, same, from? }]. `theirs` is the
 * value as it would stand here once brought (a number out of our range
 * is held to it), `mine` what is here now ('' for an empty box), and
 * `same` whether bringing it would change nothing. With `seen` (DES's
 * workflow as looked at), the model files that workflow names are lines
 * too, marked `from: 'workflow'`: one for each box that is empty here
 * or holds that name already. A box that holds another name here is
 * left out, because it is not changed.
 */
export function linesOf(part, prefs, seen = null) {
    if (!isObj(part)) return [];
    const now = normalizeImagePrefs(prefs);
    const after = layOver(now, part);
    const lines = [];
    for (const [where, field, group, label, show] of CHOICES) {
        const has = hasWord(part, where, field);
        if (!has) {
            const name = where === 'comfy' ? namedFor(part, seen, field) : '';
            const mine = name ? plain(now.comfy[field]) : '';
            if (name && (!mine || mine === name)) lines.push({ id: `${where}.${field}`, group, label, theirs: name, mine, same: mine === name, from: 'workflow' });
            continue;
        }
        const theirs = show(field ? after[where][field] : after[where]);
        const mine = show(field ? now[where][field] : now[where]);
        lines.push({ id: field ? `${where}.${field}` : where, group, label, theirs, mine, same: theirs === mine });
    }
    return lines;
}

const MODES = Object.freeze({ only_missing: 'only where one is missing', state_changed: 'when how they look changes', every_reply: 'after every reply' });

/**
 * What needs saying under the list, a sentence each: where the model
 * names came from when they were read out of DES's workflow (`models`),
 * and what DES keeps for pictures that the button leaves where it is:
 * its switches (nothing starts drawing by itself because of a copy), and
 * choices for kinds of picture that are not built here.
 */
export function notBrought(des, { models = false } = {}) {
    const d = isObj(des) ? des : {};
    const out = [];
    if (models) out.push('DES leaves its Model, CLIP and VAE boxes empty, because its workflow loads those files itself. Their names are read from that workflow and put in the boxes here, so a workflow that asks for one finds it.');
    if (isObj(d.scenePictures) && d.scenePictures.enabled === true) out.push('DES draws scene pictures by itself. Here that switch stays as you set it: nothing starts drawing by itself because of a copy.');
    const g = isObj(d.imageGen) ? d.imageGen : {};
    const mode = isObj(g.portraits) ? g.portraits.mode : '';
    if (mode === 'only_missing') out.push('DES draws a portrait by itself for a character with none. Here that switch (Portraits, "Draw missing portraits by themselves") stays as you set it: nothing starts drawing by itself because of a copy.');
    else if (Object.hasOwn(MODES, mode)) out.push(`DES redraws portraits by itself (${MODES[mode]}). Here only a missing portrait is drawn by itself, and that switch (Portraits, "Draw missing portraits by themselves") stays as you set it: nothing starts drawing by itself because of a copy.`);
    const places = isObj(g.places) ? g.places : {};
    if (said(places.preamble) || said(places.negative) || places.auto === true) out.push('DES\'s choices for pictures of places stay in DES: places are not built here yet.');
    return out;
}

/**
 * How the workflow DES uses stands with its model files, in words:
 * `seen` is what src/imageSources.js `look` found of it, `problem` the
 * words of a look that failed (SillyTavern has no workflow of that name).
 * `comfy` is the ComfyUI part as it would stand here once brought. ''
 * when DES names no workflow.
 */
export function workflowLine(part, { seen = null, problem = '', comfy = {} } = {}) {
    const name = isObj(part) && isObj(part.comfy) && said(part.comfy.workflow) ? part.comfy.workflow.trim() : '';
    if (!name) return '';
    if (problem) return problem;
    if (!seen) return '';
    if (seen.kind !== 'api') return `The workflow "${file(name)}" is not one that can be run: it has to be exported from ComfyUI as API.`;
    if (!(seen.asks || []).includes('prompt')) return `The workflow "${file(name)}" has no %prompt% in it, so what is to be drawn would reach nothing.`;
    return modelWords(seen, comfy);
}

/** The button's last line once it has brought everything: what changed, in a sentence. */
export function broughtWords({ changed = 0, loras = 0 } = {}) {
    const parts = [];
    parts.push(changed ? `${plural(changed, 'choice')} here ${changed === 1 ? 'was' : 'were'} changed to what DES keeps.` : 'Every choice here already was what DES keeps.');
    if (loras) parts.push(`${plural(loras, 'character')} who had no LoRAs here got the ones DES keeps for ${loras === 1 ? 'them' : 'each'}.`);
    return parts.join(' ');
}
