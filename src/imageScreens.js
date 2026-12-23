/**
 * Image generation on the page. Pure: data in, markup out.
 *
 *   - Image generation's section of Settings (`imagesPane`, route
 *     `IMAGES_ROUTE`): where pictures come from, ComfyUI's connection, and
 *     how each kind of picture is made (portraits, and scene pictures in
 *     Doom Scroll: `sceneSection`). The one place any of it is set.
 *     The frame round it (the list of sections, the section's name) is
 *     src/settingsScreens.js, which marks the section's page `dwe-images`.
 *   - what the Workshop adds to a character's page: "Generate picture"
 *     and the new picture to keep or not (`portraitMaker`), "Write it for
 *     me" under the Appearance box (`lookRow`), the LoRAs box
 *     (`lorasField`), and the note on the Expressions tab (`moodNote`).
 *     Each of them leads to the section.
 *
 * A part that changes while something is being waited for (a test, a
 * picture) carries `data-image-part` and is drawn by a function of its
 * own, so src/imagePage.js can put that part in again without the screen
 * being redrawn: a redraw would take whatever is being typed with it.
 *
 * view: what src/imageActions.js `view()` answers:
 *   { prefs, facts: { sdReady, sdService }, canWrite,
 *     workflows: string[]|null, listing, listFailed,
 *     seen: { name, kind, asks, named }|null   the chosen workflow, once looked at,
 *     des: null (DES was never used in this SillyTavern), or how the button that brings its image settings stands:
 *       { state: 'idle'|'looking'|'none'|'shown'|'bringing'|'done'|'failed', words,
 *         lines: [{ id, group, label, theirs, mine, same }], workflow, loras, notes: string[] },
 *     test: { busy, ok, words }|null,
 *     paste: { open, name, text, error, busy },
 *     sample: { url, error, note },
 *     job: { kind: 'sample'|'portrait'|'scene', id, v, since }|null,
 *     made: { id, v, url, note, saving }|null,
 *     flaw: { id, v, words, setup }|null,
 *     now }
 */

import { esc } from './html.js';
import { SOURCES, SIZES, MAX_STYLE, MAX_GUIDE, SCENE_EVERY, SCENE_READ, lorasToText, sourceWords, sourceShort, problemOf, modelWords } from './imageGen.js';
import { plural } from './words.js';

/** Image generation's section of Settings (src/settingsSections.js lists the sections; this one's id is `images`). */
export const IMAGES_ROUTE = Object.freeze({ level: 'settings', section: 'images' });
export const isImagesRoute = (route) => !!route && route.level === 'settings' && route.section === 'images';

const TO_PAGE = esc(JSON.stringify(IMAGES_ROUTE));
/** A button that leads to the section, worded by whoever places it. */
export const pageButton = (words, main = false) => `<button type="button" class="dwe-btn${main ? ' dwe-btn-main' : ''} dwe-image-setup" data-action="go" data-route="${TO_PAGE}">${esc(words)}</button>`;

const SOURCE_ABOUT = {
    sillytavern: 'Whatever service SillyTavern\'s own Image Generation extension is set to. The simplest to set up, and nothing more is needed here. It takes no LoRAs from Dooms World Engine.',
    comfy: 'Your own ComfyUI, asked through SillyTavern with a workflow you choose. This is the one that puts a character\'s LoRAs into every picture of them.',
};

export const LOOK_WRITE = 'Write it for me';
export const LOOK_HINT = 'Has the model write how they look from the description above, as a line a picture can be drawn from. What is in the box already is kept to.';

const secondsSince = (since, now) => Math.max(0, Math.round(((now || 0) - (since || 0)) / 1000));
const clock = (job, now) => `<span data-image-clock>${job ? secondsSince(job.since, now) : 0}</span>`;

// ─── The parts of the page that change by themselves ───────────────────────

/** How the source stands, in a line. */
export function statusPart(view) {
    const good = !problemOf(view.prefs, view.facts);
    return `<p class="dwe-setting-status${good ? ' dwe-setting-good' : ''}" role="status" data-image-part="status">${esc(sourceWords(view.prefs, view.facts))}</p>`;
}

/**
 * What the last test found. A part of its own, without the button: a box of the page is kept when it is left, and
 * leaving it by pressing Test must not put a new button under the press (the press would then be lost).
 */
export function testedPart(view) {
    const t = view.test;
    const result = t && !t.busy && t.words ? `<p class="dwe-images-result${t.ok ? ' dwe-setting-good' : ' dwe-images-bad'}" role="status">${esc(t.words)}</p>` : '';
    return `<div class="dwe-images-tested" data-image-part="tested">${result}</div>`;
}

/** The Test button, and what the last test found under it. */
export function testPart(view) {
    const busy = !!(view.test && view.test.busy);
    return `<div class="dwe-images-test" data-image-part="test">
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="images-test"${busy ? ' disabled' : ''}>${busy ? 'Testing…' : 'Test'}</button><span class="dwe-item-meta">Checks that it answers, without making a picture.</span></div>
        ${testedPart(view)}
    </div>`;
}

/**
 * What the chosen workflow needs of the Model, CLIP and VAE boxes: which model files it names for itself, which it asks
 * for, and whether the box for each is filled in. Empty until the workflow has been looked at.
 */
export function needsPart(view) {
    const seen = view.seen && view.seen.name === view.prefs.comfy.workflow ? view.seen : null;
    const words = modelWords(seen, view.prefs.comfy);
    const open = !!seen && seen.kind === 'api' && ['model', 'clip', 'vae'].some(n => (seen.asks || []).includes(n) && !view.prefs.comfy[n]);
    return `<p class="dwe-images-needs${words && !open ? ' dwe-setting-good' : ''}${open ? ' dwe-images-bad' : ''}" role="status" data-image-part="needs">${esc(words)}</p>`;
}

const DES_ABOUT = 'Shows what Doom\'s Enhancement Suite keeps for pictures in this SillyTavern, then brings it here: the ComfyUI address, the workflow, how it draws, the model names, the style words and the LoRAs. DES is only read, and it keeps no key for pictures.';

/** One line of what DES keeps: its name, DES's value, and what is here now when that differs. */
function desLine(l) {
    const theirs = l.theirs === '' ? '<span class="dwe-item-meta">empty</span>' : `<strong>${esc(l.theirs)}</strong>`;
    const from = l.from === 'workflow' ? '<span class="dwe-item-meta">named in DES\'s workflow,</span> ' : '';
    const mine = `${from}${l.same ? '<span class="dwe-item-meta">the same here</span>' : `<span class="dwe-item-meta">here now: ${l.mine === '' ? 'empty' : esc(l.mine)}</span>`}`;
    return `<div class="dwe-images-des-line${l.same ? '' : ' dwe-images-des-new'}" data-des-line="${esc(l.id)}"><dt>${esc(l.label)}</dt><dd>${theirs} ${mine}</dd></div>`;
}

/**
 * "Copy DES's image settings": the button, then what DES keeps line by line against what is here, with "Use these here"
 * and "Leave mine as they are", then what was brought. Nothing where DES was never used in this SillyTavern. The part
 * is only ever put in again by one of its own buttons, or when what one of them asked for arrives.
 */
export function desPart(view) {
    const d = view.des;
    if (!d) return '<div class="dwe-images-des" data-image-part="des"></div>';
    const busy = d.state === 'looking' || d.state === 'bringing';
    const button = `<div class="dwe-actions"><button type="button" class="dwe-btn" data-action="images-des-look"${busy || d.state === 'shown' ? ' disabled' : ''}>${d.state === 'looking' ? 'Looking at DES…' : 'Copy DES\'s image settings'}</button><span class="dwe-item-meta">${esc(DES_ABOUT)}</span></div>`;
    const said = d.words && ['none', 'done', 'failed'].includes(d.state)
        ? `<p class="dwe-images-result${d.state === 'done' ? ' dwe-setting-good' : d.state === 'failed' ? ' dwe-images-bad' : ''}" role="status">${esc(d.words)}</p>` : '';
    let panel = '';
    if (d.state === 'shown' || d.state === 'bringing') {
        const lines = d.lines || [];
        const differ = lines.filter(l => !l.same).length;
        const groups = [];
        for (const l of lines) {
            let g = groups.find(x => x.name === l.group);
            if (!g) { g = { name: l.group, lines: [] }; groups.push(g); }
            g.lines.push(l);
        }
        const list = groups.map(g => `<h4 class="dwe-images-des-group">${esc(g.name)}</h4><dl class="dwe-images-des-list">${g.lines.map(desLine).join('')}</dl>`).join('');
        const loras = d.loras > 0 ? `<p class="dwe-images-des-loras">${esc(plural(d.loras, 'character here has', 'characters here have'))} no LoRAs where DES keeps some for ${d.loras === 1 ? 'them' : 'each'}: ${d.loras === 1 ? 'they get' : 'each gets'} DES's. LoRAs set here are never changed.</p>` : '';
        const notes = (d.notes || []).map(n => `<li>${esc(n)}</li>`).join('');
        const nothing = !differ && !(d.loras > 0);
        const tools = d.state === 'bringing'
            ? '<button type="button" class="dwe-btn dwe-btn-main" disabled>Bringing them…</button>'
            : nothing
                ? '<button type="button" class="dwe-btn" data-action="images-des-leave">Close</button>'
                : '<button type="button" class="dwe-btn dwe-btn-main" data-action="images-des-use">Use these here</button><button type="button" class="dwe-btn" data-action="images-des-leave">Leave mine as they are</button>';
        panel = `<div class="dwe-images-des-panel">
            <h3 class="dwe-images-des-head">What DES keeps for pictures</h3>
            <p class="dwe-item-meta" role="status">${nothing ? 'Everything DES keeps for pictures is already set here.' : differ ? `${esc(plural(differ, 'choice differs', 'choices differ'))} from what is set here, and ${differ === 1 ? 'is' : 'are'} marked. A box DES leaves empty is not listed, and stays as it is here.` : 'Every choice below is already set here.'}</p>
            ${list}
            ${d.workflow ? `<p class="dwe-images-des-workflow">${esc(d.workflow)}</p>` : ''}
            ${loras}
            ${notes ? `<ul class="dwe-images-des-notes dwe-item-meta">${notes}</ul>` : ''}
            <div class="dwe-actions">${tools}</div>
        </div>`;
    }
    return `<div class="dwe-images-des" data-image-part="des">
        ${button}
        ${said}
        ${panel}
    </div>`;
}

/** The choice of a workflow, from the ones SillyTavern keeps. */
export function workflowPart(view) {
    const chosen = view.prefs.comfy.workflow;
    const list = view.workflows || [];
    const names = chosen && !list.includes(chosen) ? [chosen, ...list] : list;
    const options = names.map(n => `<option value="${esc(n)}"${n === chosen ? ' selected' : ''}>${esc(n.replace(/\.json$/i, ''))}${view.workflows && !list.includes(n) ? ' (not found in SillyTavern)' : ''}</option>`).join('');
    const says = view.listing ? 'Asking SillyTavern for its workflows…'
        : view.listFailed ? 'SillyTavern could not be asked for its workflows. Check the connection, then press Test.'
            : view.workflows && !list.length ? 'SillyTavern keeps no ComfyUI workflows yet. Paste one in below.'
                : view.workflows && chosen && !list.includes(chosen) ? 'SillyTavern no longer has the workflow that was chosen. Choose another, or paste it in again below.'
                    : '';
    return `<div class="dwe-images-workflow" data-image-part="workflow">
        <label class="dwe-field"><span>Workflow</span><select class="dwe-input" data-image-choice="comfy.workflow">
            <option value="">${chosen ? 'No workflow' : 'Choose a workflow…'}</option>${options}
        </select></label>
        ${says ? `<p class="dwe-item-meta" role="status">${esc(says)}</p>` : ''}
    </div>`;
}

/** "Paste a workflow": shut, or the form that keeps one in SillyTavern's store. */
export function pastePart(view) {
    const p = view.paste || {};
    if (!p.open) {
        return `<div class="dwe-images-paste" data-image-part="paste">
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="images-paste-open">Paste a workflow</button><span class="dwe-item-meta">In ComfyUI: Workflow, then Export (API). The file's text is pasted here and kept with SillyTavern's own workflows.</span></div>
    </div>`;
    }
    return `<div class="dwe-images-paste" data-image-part="paste">
        <form class="dwe-images-paste-form" data-action="images-paste-save">
            <label class="dwe-field"><span>A name for it</span><input class="dwe-input" name="name" maxlength="80" value="${esc(p.name || '')}" placeholder="Such as Portraits" required></label>
            <label class="dwe-field"><span>The workflow, as ComfyUI exported it for its API</span><textarea class="dwe-input dwe-textarea" name="workflow" rows="8" spellcheck="false" placeholder='{ "3": { "class_type": "KSampler", "inputs": { "seed": "%seed%", … } }, … }' required>${esc(p.text || '')}</textarea></label>
            ${p.error ? `<p class="dwe-error" role="alert">${esc(p.error)}</p>` : ''}
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main"${p.busy ? ' disabled' : ''}>${p.busy ? 'Keeping it…' : 'Keep it'}</button><button type="button" class="dwe-btn" data-action="images-paste-cancel">Cancel</button></div>
        </form>
    </div>`;
}

/** "Draw a test picture", and the picture. It is shown and nothing more: a test is never kept. */
export function samplePart(view) {
    const job = view.job;
    const mine = !!job && job.kind === 'sample';
    const s = view.sample || {};
    const tools = mine
        ? `<button type="button" class="dwe-btn" disabled>Drawing…</button><button type="button" class="dwe-btn" data-action="images-stop">Stop</button><span class="dwe-item-meta" role="status">Drawing a made-up traveller. ${clock(job, view.now)} seconds so far.</span>`
        : job
            ? `<button type="button" class="dwe-btn" disabled>Draw a test picture</button><span class="dwe-item-meta">${job.kind === 'scene' ? 'A picture of a scene is being made' : 'A picture is being made in the Workshop'}. One at a time.</span>`
            : `<button type="button" class="dwe-btn" data-action="images-sample">${s.url ? 'Draw another' : 'Draw a test picture'}</button><span class="dwe-item-meta">Draws a made-up traveller with these choices, to see how portraits come out.</span>`;
    const picture = s.url && !mine
        ? `<figure class="dwe-images-preview"><img src="${esc(s.url)}" alt="The test picture"><figcaption class="dwe-item-meta">Only a test: it is not kept anywhere.${s.note ? ` ${esc(s.note)}` : ''}</figcaption></figure>`
        : '';
    return `<div class="dwe-images-sample" data-image-part="sample">
        <div class="dwe-actions">${tools}</div>
        ${s.error && !mine ? `<p class="dwe-error" role="alert">${esc(s.error)}</p>` : ''}
        ${picture}
    </div>`;
}

// ─── The page ──────────────────────────────────────────────────────────────

const choice = (name) => `data-image-choice="${name}"`;

function sourceSection(view) {
    const picks = SOURCES.map(s => `<label class="dwe-check dwe-opening"><input type="radio" name="image-source" value="${s.id}" ${choice('source')}${view.prefs.source === s.id ? ' checked' : ''}>
        <span><strong>${esc(s.name)}</strong><span class="dwe-item-meta">${esc(SOURCE_ABOUT[s.id])}</span></span></label>`).join('');
    return `<section class="dwe-setting dwe-images-source">
        <h2 class="dwe-h2">Where pictures come from</h2>
        ${statusPart(view)}
        <div class="dwe-checks dwe-openings" role="radiogroup" aria-label="Where pictures come from">${picks}</div>
        ${testPart(view)}
        ${desPart(view)}
    </section>`;
}

function comfySection(view) {
    const c = view.prefs.comfy;
    const box = (label, name, value, extra = '') => `<label class="dwe-field"><span>${label}</span><input class="dwe-input" ${choice(name)} value="${esc(value)}"${extra}></label>`;
    return `<section class="dwe-setting dwe-images-comfy">
        <h2 class="dwe-h2">ComfyUI</h2>
        <p class="dwe-setting-about">SillyTavern's server asks ComfyUI for each picture, so the address is ComfyUI's as the SillyTavern computer sees it. The workflow is one of those SillyTavern keeps for its own Image Generation extension, so one made for SillyTavern works here unchanged.</p>
        ${box('ComfyUI\'s address', 'comfy.url', c.url, ' maxlength="300" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="http://127.0.0.1:8188"')}
        ${workflowPart(view)}
        ${pastePart(view)}
        <div class="dwe-field-row">
            ${box('Steps', 'comfy.steps', c.steps, ' type="number" inputmode="numeric" min="1" max="150"')}
            ${box('CFG', 'comfy.cfg', c.cfg, ' type="number" inputmode="decimal" min="0" max="30" step="0.1"')}
            ${box('Sampler', 'comfy.sampler', c.sampler, ' maxlength="80" autocapitalize="off" spellcheck="false"')}
            ${box('Scheduler', 'comfy.scheduler', c.scheduler, ' maxlength="80" autocapitalize="off" spellcheck="false"')}
        </div>
        <div class="dwe-field-row">
            ${box('Model', 'comfy.model', c.model, ' maxlength="200" autocapitalize="off" spellcheck="false" placeholder="Optional"')}
            ${box('CLIP', 'comfy.clip', c.clip, ' maxlength="200" autocapitalize="off" spellcheck="false" placeholder="Optional"')}
            ${box('VAE', 'comfy.vae', c.vae, ' maxlength="200" autocapitalize="off" spellcheck="false" placeholder="Optional"')}
        </div>
        ${needsPart(view)}
        <p class="dwe-item-meta">A workflow marks what is filled in for each picture with a word between percent signs: <code>%prompt%</code>, <code>%negative_prompt%</code>, <code>%seed%</code>, <code>%width%</code>, <code>%height%</code>, <code>%steps%</code>, <code>%scale%</code>, <code>%sampler%</code> and <code>%scheduler%</code>. The Model, CLIP and VAE boxes are only for a workflow that asks for <code>%model%</code>, <code>%clip%</code> or <code>%vae%</code>: each takes the file's name as ComfyUI lists it. A workflow that names its own model needs none of the three.</p>
        <div class="dwe-field-row"><label class="dwe-field dwe-images-wait"><span>Give a picture up after this many seconds</span><input class="dwe-input" type="number" inputmode="numeric" min="20" max="900" ${choice('comfy.timeout')} value="${esc(c.timeout)}"></label></div>
    </section>`;
}

function sillyTavernSection() {
    return `<section class="dwe-setting dwe-images-st">
        <h2 class="dwe-h2">SillyTavern's Image Generation</h2>
        <p class="dwe-setting-about">Each picture is asked of SillyTavern's own Image Generation extension, the way its <code>/sd</code> command asks, and nothing is posted to a chat. Which service draws it, its model, sampler and steps, and its own prompt prefix are that extension's settings: in SillyTavern, open Extensions, then Image Generation.</p>
        <p class="dwe-item-meta">A key a service needs is typed there and kept by SillyTavern. Dooms World Engine never sees it and keeps none.</p>
    </section>`;
}

function portraitSection(view) {
    const p = view.prefs.portrait;
    const sizes = SIZES.map(s => `<option value="${s.id}"${p.size === s.id ? ' selected' : ''}>${esc(s.name)} (${s.width} × ${s.height})</option>`).join('');
    const loraNote = view.prefs.source === 'comfy'
        ? 'Each is a file in ComfyUI\'s loras folder, named without its ending. A character\'s own LoRAs are set on their page in the Workshop, and go in before these.'
        : 'LoRAs are only put into a picture when pictures come from ComfyUI. With SillyTavern\'s Image Generation these are kept, but not used.';
    return `<section class="dwe-setting dwe-images-kind">
        <h2 class="dwe-h2">Portraits</h2>
        <p class="dwe-setting-about">A character's picture, made on their page in the Workshop with "Generate picture", from what their Appearance box says.</p>
        <label class="dwe-check"><input type="checkbox" ${choice('portrait.auto')}${p.auto ? ' checked' : ''}><span><strong>Draw missing portraits by themselves</strong><span class="dwe-item-meta">Off, a portrait is only drawn when you ask, in the Workshop. On, after each reply in a chapter, a Workshop character in the scene with no picture gets one, players too: drawn from their Appearance and LoRAs, one at a time, and kept as their picture (on their version for that campaign, when they have one). When their Appearance box is empty, the model writes it first. A picture you set is never replaced.</span></span></label>
        <div class="dwe-field-row"><label class="dwe-field dwe-images-size"><span>Shape</span><select class="dwe-input" ${choice('portrait.size')}>${sizes}</select></label></div>
        <label class="dwe-field"><span>Style words, put in front of every portrait</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" rows="3" maxlength="${MAX_STYLE}" ${choice('portrait.style')} placeholder="Such as: portrait, head and shoulders, oil painting, soft light">${esc(p.style)}</textarea></label>
        <label class="dwe-field"><span>Kept out of every portrait</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" rows="3" maxlength="${MAX_STYLE}" ${choice('portrait.negative')} placeholder="Such as: text, watermark, extra fingers">${esc(p.negative)}</textarea></label>
        <label class="dwe-field"><span>LoRAs for every portrait</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" rows="3" maxlength="2000" spellcheck="false" autocapitalize="off" ${choice('portrait.loras')} placeholder="One to a line: the LoRA's name, a colon, and how strongly. Such as moss_style:0.6">${esc(lorasToText(p.loras))}</textarea></label>
        <p class="dwe-item-meta">${esc(loraNote)}</p>
        ${samplePart(view)}
    </section>`;
}

/**
 * Scene pictures: a picture of the story as it stands, kept under the reply it was drawn after (src/scenePicsRun.js).
 * Its switch is a tick box and its numbers are boxes like the rest of the section's, each kept when it is left.
 */
function sceneSection(view) {
    const p = view.prefs.scene;
    const sizes = SIZES.map(s => `<option value="${s.id}"${p.size === s.id ? ' selected' : ''}>${esc(s.name)} (${s.width} × ${s.height})</option>`).join('');
    const comfy = view.prefs.source === 'comfy';
    const loraNote = comfy
        ? 'A character\'s own LoRAs are set on their page in the Workshop. Several faces in one picture can blend into each other: untick the box above if they do.'
        : 'LoRAs are only put into a picture when pictures come from ComfyUI. With SillyTavern\'s Image Generation these are kept, but not used.';
    return `<section class="dwe-setting dwe-images-kind dwe-images-scene">
        <h2 class="dwe-h2">Scene pictures</h2>
        <p class="dwe-setting-about">A picture of the story as it stands, in Doom Scroll under the reply it was drawn after. The model first describes the moment from the latest messages and how the characters in the scene look, and that description is drawn. Nothing of a picture is sent to the narrator.</p>
        <label class="dwe-check"><input type="checkbox" ${choice('scene.on')}${p.on ? ' checked' : ''}><span><strong>Draw scene pictures by themselves</strong><span class="dwe-item-meta">Off, a picture is only drawn when you ask: a reply's ⋯ in a chapter, then "Picture this scene". On, one is also drawn after every so many replies, while the chapter is on the screen.</span></span></label>
        <div class="dwe-field-row">
            <label class="dwe-field dwe-images-count"><span>A picture every this many replies</span><input class="dwe-input" type="number" inputmode="numeric" min="${SCENE_EVERY.min}" max="${SCENE_EVERY.max}" ${choice('scene.every')} value="${esc(p.every)}"></label>
            <label class="dwe-field dwe-images-count"><span>Messages the description is written from</span><input class="dwe-input" type="number" inputmode="numeric" min="${SCENE_READ.min}" max="${SCENE_READ.max}" ${choice('scene.read')} value="${esc(p.read)}"></label>
            <label class="dwe-field dwe-images-size"><span>Shape</span><select class="dwe-input" ${choice('scene.size')}>${sizes}</select></label>
        </div>
        <label class="dwe-field"><span>Style words, put in front of every scene picture</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" rows="3" maxlength="${MAX_STYLE}" ${choice('scene.style')} placeholder="Such as: digital illustration, cinematic light, wide shot">${esc(p.style)}</textarea></label>
        <label class="dwe-field"><span>Kept out of every scene picture</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" rows="3" maxlength="${MAX_STYLE}" ${choice('scene.negative')} placeholder="Such as: text, watermark, extra fingers">${esc(p.negative)}</textarea></label>
        <label class="dwe-field"><span>Asked of every description</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" rows="3" maxlength="${MAX_GUIDE}" ${choice('scene.guide')} placeholder="Optional. Such as: write it as short tags with commas between, or: always say what the weather is">${esc(p.guide)}</textarea></label>
        <p class="dwe-item-meta">The model is told to describe one moment in 60 to 140 plain words and never to use a name, since an image generator knows nobody by name. What is written here is added to that and wins where the two differ.</p>
        <label class="dwe-check"><input type="checkbox" ${choice('scene.cast')}${p.cast ? ' checked' : ''}><span><strong>Use the LoRAs of the characters in the scene</strong><span class="dwe-item-meta">Each character's own LoRAs go into a picture they are in, the players' first.</span></span></label>
        <label class="dwe-field"><span>LoRAs for every scene picture</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" rows="3" maxlength="2000" spellcheck="false" autocapitalize="off" ${choice('scene.loras')} placeholder="One to a line: the LoRA's name, a colon, and how strongly. Such as moss_style:0.6">${esc(lorasToText(p.loras))}</textarea></label>
        <p class="dwe-item-meta">${esc(loraNote)}</p>
    </section>`;
}

const LATER = `<section class="dwe-setting dwe-images-later">
        <h2 class="dwe-h2">Still to come</h2>
        <p class="dwe-setting-about">Portraits drawn again when a character's look changes, and a generator for a character's whole set of mood pictures, are not built yet. Each gets its choices here when it is.</p>
    </section>`;

/**
 * Image generation's section of Settings: what src/settingsScreens.js puts in the section's page, under its name.
 * `view` null (outside SillyTavern) says so and nothing more.
 */
export function imagesPane(view) {
    if (!view) return '<p class="dwe-empty">Pictures can only be made inside SillyTavern.</p>';
    return `${sourceSection(view)}
        ${view.prefs.source === 'comfy' ? comfySection(view) : sillyTavernSection()}
        ${portraitSection(view)}
        ${sceneSection(view)}
        ${LATER}`;
}

// ─── The Workshop ──────────────────────────────────────────────────────────

const mine = (thing, c, v) => !!thing && thing.id === c.id && (thing.v || '') === (v || '');

/**
 * What "Generate picture" adds to a character's picture block: `button`
 * goes with the block's own buttons, `below` under them. `v` is the
 * version on the screen (a campaign's id, or '' for Base): a picture is
 * made for one version, and shows on that version's page only.
 */
export function portraitMaker(c, v, view) {
    if (!view) return { button: '', below: '' };
    const id = esc(c.id);
    const job = view.job;
    const busy = mine(job, c, v) && job.kind === 'portrait';
    const made = mine(view.made, c, v) ? view.made : null;
    const flaw = mine(view.flaw, c, v) ? view.flaw : null;
    const button = busy
        ? `<button type="button" class="dwe-btn" disabled>Drawing…</button><button type="button" class="dwe-btn" data-action="portrait-stop" data-id="${id}">Stop</button>`
        : job
            ? '<button type="button" class="dwe-btn" disabled title="Another picture is being made. One at a time.">Generate picture</button>'
            : made
                ? ''
                : `<button type="button" class="dwe-btn" data-action="portrait-make" data-id="${id}">Generate picture</button>`;
    const parts = [];
    if (busy) parts.push(`<p class="dwe-item-meta" role="status">Drawing ${esc(c.name || 'them')} from the Appearance box. ${clock(job, view.now)} seconds so far. The rest of the page can be used meanwhile.</p>`);
    else if (job && !made) parts.push('<p class="dwe-item-meta">Another picture is being made. One at a time.</p>');
    if (flaw && !busy) parts.push(`<p class="dwe-error" role="alert">${esc(flaw.words)}</p>`);
    if (made && !busy) {
        const tools = made.saving
            ? '<button type="button" class="dwe-btn dwe-btn-main" disabled>Saving picture…</button>'
            : `<button type="button" class="dwe-btn dwe-btn-main" data-action="portrait-keep" data-id="${id}">Use this picture</button>
               <button type="button" class="dwe-btn" data-action="portrait-make" data-id="${id}"${job ? ' disabled' : ''}>Try again</button>
               <button type="button" class="dwe-btn" data-action="portrait-discard" data-id="${id}">Discard</button>`;
        parts.push(`<figure class="dwe-image-made">
            <img src="${esc(made.url)}" alt="The new picture of ${esc(c.name || 'this character')}">
            <figcaption class="dwe-item-meta">A new picture. ${c.portrait ? 'The one they have stays until this one is used.' : 'It is not theirs until it is used.'}${made.note ? ` ${esc(made.note)}` : ''}</figcaption>
            <div class="dwe-actions">${tools}</div>
        </figure>`);
    }
    const problem = problemOf(view.prefs, view.facts);
    parts.push(`<p class="dwe-item-meta dwe-image-from">${problem ? `${esc(problem)} ` : `Pictures: ${esc(sourceShort(view.prefs, view.facts))}. `}${pageButton(problem ? 'Set up image generation' : 'Image generation settings', !!problem && !!flaw)}</p>`);
    return { button, below: `<div class="dwe-image-below">${parts.join('')}</div>` };
}

/** The row under the Appearance box: "Write it for me", the way back to what was there, and a line of words. Nothing where the model can't be asked. */
export function lookRow(c, view) {
    if (!view || !view.canWrite) return '';
    return `<div class="dwe-look-write"><button type="button" class="dwe-btn" data-action="look-write" data-id="${esc(c.id)}">${LOOK_WRITE}</button><button type="button" class="dwe-btn" data-action="look-undo" hidden>Put back what I had</button><span class="dwe-look-says dwe-item-meta" role="status">${esc(LOOK_HINT)}</span></div>`;
}

/** The LoRAs a picture of this character is made with: a box on their sheet, saved with it. */
export function lorasField(c, view) {
    const comfy = !!view && view.prefs.source === 'comfy';
    const note = comfy
        ? 'A LoRA holds a face or a style, and keeps this character looking the same from one picture to the next. Each is a file in ComfyUI\'s loras folder, named without its ending.'
        : 'A LoRA holds a face or a style, and keeps this character looking the same from one picture to the next. They are only used when pictures come from ComfyUI, which is chosen on the Image generation page in Settings.';
    return `<label class="dwe-field"><span>LoRAs for pictures of them</span><textarea class="dwe-input dwe-textarea dwe-image-loras" name="loras" rows="2" maxlength="2000" spellcheck="false" autocapitalize="off" placeholder="One to a line: the LoRA's name, a colon, and how strongly. Such as mira_face:0.8">${esc(lorasToText(c.loras))}</textarea></label>
            <p class="dwe-item-meta">${esc(note)}</p>`;
}

/** The Expressions tab's line: mood pictures are not made here yet, and where pictures are set up. */
export function moodNote(view) {
    if (!view) return '';
    return `<p class="dwe-item-meta dwe-image-from">Mood pictures are added by hand for now: a generator for a character's whole set is planned. Where pictures come from is set once, for every kind. ${pageButton('Image generation settings')}</p>`;
}
