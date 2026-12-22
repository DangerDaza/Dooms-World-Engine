/**
 * Asking for a picture: the two places one can come from, behind one call.
 *
 *   - SillyTavern's own Image Generation extension, asked the way its /sd
 *     command asks it, quietly (nothing is posted to a chat). Whatever
 *     service, model, sampler and prompt prefix that extension is set to
 *     apply; the prompt, the words to keep out and the size are ours.
 *   - ComfyUI, reached through SillyTavern's server (its own
 *     /api/sd/comfy routes, so no second server and no browser rule to
 *     get round), with a workflow from SillyTavern's workflow store filled
 *     in for this picture and the LoRAs put into it (src/comfyGraph.js).
 *
 * Both answer the picture as a Blob; where it is kept is the caller's
 * business (src/imageActions.js). No key is ever seen here: whatever keys
 * SillyTavern's services need are SillyTavern's, on its server.
 *
 * Handed `fetchFn`, SillyTavern's headers and a small `sd` object
 * (src/sillytavern.js `images`), so it runs under Node. An error whose
 * message is already worded for the person carries `said: true`; one that
 * came of the person pressing Stop carries `stopped: true`.
 */

import { normalizeImagePrefs, problemOf, sourceWords, modelWords } from './imageGen.js';
import { valuesFor, leftOpen, fillWorkflow, kindOfWorkflow, placeholdersIn, namedIn, withLoras, comfyBody, pictureOf } from './comfyGraph.js';

const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const NAMED_HERE = ['model', 'clip', 'vae'];    // what the Image generation page has a box for

const said = (message, extra = {}) => Object.assign(new Error(message), { said: true, ...extra });
const stoppedError = () => Object.assign(new Error('Stopped'), { stopped: true, said: true });

/** A workflow's name as SillyTavern files it: plain letters, and ".json" on the end. '' for a name it could not keep. */
export function workflowFileName(typed) {
    const base = String(typed || '').replace(/\.json$/i, '').replace(/[^A-Za-z0-9 _.-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    return base && /[A-Za-z0-9]/.test(base) ? `${base}.json` : '';
}

/** The words for a workflow that asks for things we were not told. */
function openWords(names) {
    const here = names.filter(n => NAMED_HERE.includes(n));
    const other = names.filter(n => !NAMED_HERE.includes(n));
    const parts = [];
    if (here.length) parts.push(`It asks for ${here.map(n => `%${n}%`).join(', ')}: fill in the matching box${here.length > 1 ? 'es' : ''} on the Image generation page.`);
    if (other.length) parts.push(`It asks for ${other.map(n => `%${n}%`).join(', ')}, which Dooms World Engine has no value for: put the value itself into the workflow.`);
    return parts.join(' ');
}

/** A workflow's text as the page needs to know it: what kind of thing it is, the names it asks for, and the model files it names for itself. */
export const seenAs = (name, kept) => ({ name, kind: kindOfWorkflow(kept), asks: placeholdersIn(kept), named: namedIn(kept) });

const NO_PROMPT = 'has no %prompt% in it, so what is to be drawn would reach nothing and every picture would come out the same. Put %prompt% where the workflow\'s own prompt text is, in ComfyUI or in the file';

/** The connection went while ComfyUI was drawing: SillyTavern then stops ComfyUI too. */
const CUT_OFF = 'The connection to SillyTavern was lost while the picture was being made, so SillyTavern stopped it. On a phone this happens when the screen locks or the app is left before the picture is done: keep the screen on until it arrives, then try again.';

/**
 * Words for an answer that came from something between the page and
 * SillyTavern (a tunnel or a proxy) rather than from SillyTavern itself;
 * '' when it is SillyTavern's own. SillyTavern answers a ComfyUI failure as
 * plain words, never as a web page, so a page, or a status only a gateway
 * gives, is the tunnel's. Its page is never shown as it is.
 */
export function notSillyTavern(status, text) {
    const page = /^\s*</.test(String(text || ''));
    const gateway = [502, 503, 504].includes(status) || (status >= 520 && status <= 530);
    if (!page && !gateway) return '';
    if (status === 524 || status === 504) return `The connection to SillyTavern gave up waiting before the picture was done (status ${status}, from the tunnel or proxy between this screen and SillyTavern; a Cloudflare tunnel gives up after 100 seconds), and SillyTavern stopped ComfyUI with it. A smaller picture, or fewer steps on the Image generation page, may finish in time.`;
    return `Something between this screen and SillyTavern, such as a tunnel or proxy, answered in SillyTavern's place (status ${status}), so the picture was not made. Check that SillyTavern and the tunnel are running, then try again.`;
}

function blobOf({ format, base64 }) {
    const bytes = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
    return new Blob([bytes], { type: TYPES[format] || 'image/png' });
}

/**
 * @param {object} deps
 * @param {(url: string, init?: object) => Promise<Response>} deps.fetchFn
 * @param {() => object} deps.headers            SillyTavern's own request headers
 * @param {{ ready(): boolean, service(): string, make(prompt: string, opt: { negative?: string, width?: number, height?: number, stop?: EventTarget }): Promise<string> }} deps.sd  SillyTavern's Image Generation extension
 */
export function makeImageSources({ fetchFn, headers, sd, timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t) }, random = Math.random, log = console }) {
    /** One request to SillyTavern's ComfyUI routes. Answers the Response; a refusal is thrown with the server's own words. */
    async function comfy(kind, body, { signal = null } = {}) {
        let res;
        try {
            res = await fetchFn(`/api/sd/comfy/${kind}`, { method: 'POST', headers: headers(), body: JSON.stringify(body || {}), ...(signal ? { signal } : {}) });
        } catch (err) {
            if (signal && signal.aborted) throw err;
            throw said(kind === 'generate' ? CUT_OFF : 'SillyTavern could not be reached. Check the connection and try again.');
        }
        if (!res.ok) {
            const words = (await res.text().catch(() => '')).trim();
            const between = notSillyTavern(res.status, words);
            if (between) throw said(between, { status: res.status });
            throw Object.assign(new Error(words || `SillyTavern answered ${res.status}`), { status: res.status, words });
        }
        return res;
    }

    /** The names of the ComfyUI workflows SillyTavern keeps. */
    async function workflows() {
        const list = await (await comfy('workflows', {})).json();
        return (Array.isArray(list) ? list : []).filter(n => typeof n === 'string' && n);
    }

    /** One workflow's text. SillyTavern answers its default workflow for a name it lacks, so the name is looked for first. */
    async function workflow(name) {
        if (!(await workflows()).includes(name)) throw said(`SillyTavern has no ComfyUI workflow called "${name}" any more. Choose another on the Image generation page.`);
        const kept = await (await comfy('workflow', { file_name: name })).json();
        return typeof kept === 'string' ? kept : '';
    }

    /** Keeps a pasted workflow in SillyTavern's store under a name, and answers the name it was kept under. */
    async function saveWorkflow(typedName, typedText) {
        const name = workflowFileName(typedName);
        if (!name) throw said('Give the workflow a name made of letters or numbers.');
        const kind = kindOfWorkflow(typedText);
        if (kind === 'empty') throw said('Paste the workflow\'s text into the box first.');
        if (kind === 'editor') throw said('That is ComfyUI\'s ordinary save, which can\'t be run from outside ComfyUI. In ComfyUI, export the workflow as API (Workflow, then Export (API)) and paste that file\'s text.');
        if (kind !== 'api') throw said('That text is not a ComfyUI workflow. Paste the whole of the file ComfyUI saved when the workflow was exported as API.');
        // SillyTavern writes over a workflow of the same name without a word, so one that is there is never given to it.
        if ((await workflows()).some(n => n.toLowerCase() === name.toLowerCase())) throw said(`SillyTavern already keeps a workflow called "${name.replace(/\.json$/, '')}". Give this one another name.`);
        await comfy('save-workflow', { file_name: name, workflow: String(typedText).trim() });
        return name;
    }

    /**
     * One workflow looked at, without ComfyUI being asked anything: { name, kind, asks, named } (`seenAs`).
     * Throws, in words for the person, for a name SillyTavern has no workflow of.
     */
    async function look(name) {
        return seenAs(name, await workflow(name));
    }

    /** Is ComfyUI answering at this address? */
    async function ping(url) {
        try { await comfy('ping', { url }); return true; } catch (err) { if (err && err.said) throw err; return false; }
    }

    /**
     * Looks at the source as it is set, without making a picture:
     * { ok, words, workflows, seen } (`workflows` is SillyTavern's list when ComfyUI is the source, or null;
     * `seen` is the chosen workflow as `look` answers it, when it was read).
     */
    async function test(rawPrefs) {
        const prefs = normalizeImagePrefs(rawPrefs);
        const facts = { sdReady: sd.ready(), sdService: sd.service() };
        if (prefs.source !== 'comfy') {
            const problem = problemOf(prefs, facts);
            return { ok: !problem, words: problem ? sourceWords(prefs, facts) : `${sourceWords(prefs, facts)} Its own model, sampler and prompt settings apply; the size is the one chosen here.`, workflows: null };
        }
        let list = null;
        try { list = await workflows(); } catch (err) { return { ok: false, words: err && err.said ? err.message : 'SillyTavern would not list its ComfyUI workflows. Check the connection and try again.', workflows: null }; }
        let up;
        try { up = await ping(prefs.comfy.url); } catch (err) { return { ok: false, words: err.message, workflows: list }; }
        if (!up) return { ok: false, words: `ComfyUI did not answer at ${prefs.comfy.url}. Is it running on the SillyTavern computer, and is that its address?`, workflows: list };
        if (!prefs.comfy.workflow) return { ok: false, words: `ComfyUI answered at ${prefs.comfy.url}. Now choose a workflow${list.length ? '' : ', or paste one in below'}.`, workflows: list };
        if (!list.includes(prefs.comfy.workflow)) return { ok: false, words: `ComfyUI answered, but SillyTavern has no workflow called "${prefs.comfy.workflow}" any more. Choose another.`, workflows: list };
        const kept = await workflow(prefs.comfy.workflow);
        const seen = seenAs(prefs.comfy.workflow, kept);
        if (seen.kind !== 'api') return { ok: false, words: `ComfyUI answered, but the workflow "${prefs.comfy.workflow}" is not one that can be run: it has to be exported from ComfyUI as API.`, workflows: list, seen };
        if (!seen.asks.includes('prompt')) return { ok: false, words: `ComfyUI answered, but the workflow "${prefs.comfy.workflow}" ${NO_PROMPT}.`, workflows: list, seen };
        const open = leftOpen(kept, valuesFor({}, prefs.comfy));
        if (open.length) return { ok: false, words: `ComfyUI answered, but the workflow "${prefs.comfy.workflow}" is not ready. ${openWords(open)}`, workflows: list, seen };
        return { ok: true, words: `ComfyUI answered at ${prefs.comfy.url}, and the workflow "${prefs.comfy.workflow}" is ready. ${modelWords(seen, prefs.comfy)}`.trim(), workflows: list, seen };
    }

    async function drawWithComfy(prefs, request, signal) {
        const kept = await workflow(prefs.comfy.workflow);
        if (kindOfWorkflow(kept) !== 'api') throw said(`The workflow "${prefs.comfy.workflow}" is not one that can be run: it has to be exported from ComfyUI as API. Choose or paste another on the Image generation page.`);
        if (!placeholdersIn(kept).includes('prompt')) throw said(`The workflow "${prefs.comfy.workflow}" ${NO_PROMPT}.`);
        const values = valuesFor(request, prefs.comfy, { random });
        const open = leftOpen(kept, values);
        if (open.length) throw said(`The workflow "${prefs.comfy.workflow}" is not ready. ${openWords(open)}`);
        let graph;
        try { graph = JSON.parse(fillWorkflow(kept, values)); } catch { throw said(`The workflow "${prefs.comfy.workflow}" could not be read once it was filled in. Check it in ComfyUI and save it again.`); }
        const wanted = Array.isArray(request.loras) ? request.loras : [];
        const fitted = withLoras(graph, wanted);
        let res;
        try {
            res = await comfy('generate', comfyBody(prefs.comfy.url, fitted.graph), { signal });
        } catch (err) {
            if (signal.aborted || (err && err.said)) throw err;
            const words = String((err && err.words) || '').slice(0, 600);
            throw said(`ComfyUI did not make the picture${words && words !== 'ComfyUI returned an error.' ? `: ${words}` : '. It refused the workflow or stopped partway; its own window, and SillyTavern\'s console, say why (a wrong model or LoRA name is the usual cause)'}.`);
        }
        const picture = blobOf(pictureOf(await res.json()));
        return { picture, loras: { wanted: wanted.length, placed: fitted.placed } };
    }

    async function drawWithSillyTavern(request, stop) {
        if (!sd.ready()) throw said('SillyTavern\'s Image Generation extension is switched off or not loaded. Switch it on in SillyTavern under Extensions, then Image Generation.');
        const prompt = /^[a-z_]+$/i.test(request.prompt) ? `portrait of ${request.prompt}` : request.prompt;    // a single word could be one of that extension's own commands ("me", "scene")
        let address = '';
        try { address = await sd.make(prompt, { negative: request.negative, width: request.width, height: request.height, stop }); } catch (err) { log.warn('[Dooms World Engine] SillyTavern\'s Image Generation failed', err); }
        if (stop.stopped) throw stoppedError();
        if (!address) throw said('SillyTavern\'s Image Generation made no picture. Its own message says why; its settings are under Extensions, then Image Generation, in SillyTavern.');
        const path = String(address).replace(/^\/+/, '');
        let res;
        try { res = await fetchFn(`/${path}`, { headers: headers() }); } catch { res = null; }
        if (!res || !res.ok) throw said('SillyTavern made the picture, but it could not be fetched. It is in SillyTavern\'s image gallery; try again.');
        const picture = await res.blob();
        // The picture was asked for by us and is ours to keep from here on: SillyTavern's own copy is not left lying in its images folder.
        fetchFn('/api/images/delete', { method: 'POST', headers: headers(), body: JSON.stringify({ path }) }).catch(err => log.warn('[Dooms World Engine] SillyTavern\'s copy of a picture was not removed', err));
        return { picture, loras: { wanted: Array.isArray(request.loras) ? request.loras.length : 0, placed: 0 } };
    }

    /**
     * Starts on one picture: { done, stop() }. `done` answers
     * { picture: Blob, loras: { wanted, placed } } (how many LoRAs were
     * asked for and how many went into the workflow; SillyTavern's own
     * extension takes none). `stop()` gives it up, and `done` then fails
     * with an error marked `stopped`.
     */
    function start(rawPrefs, request) {
        const prefs = normalizeImagePrefs(rawPrefs);
        const abort = new AbortController();
        const stop = new EventTarget();    // what SillyTavern's extension listens to for its own Stop
        stop.stopped = false;
        let timer = null;
        let late = false;
        const halt = () => {
            if (stop.stopped) return;
            stop.stopped = true;
            abort.abort();
            stop.dispatchEvent(new Event('abort'));
        };
        const run = async () => {
            if (request.problem) throw said(request.problem);
            const problem = problemOf(prefs, { sdReady: sd.ready(), sdService: sd.service() });
            if (problem) throw said(`${problem} Set it up on the Image generation page in Settings.`);
            if (prefs.source !== 'comfy') return drawWithSillyTavern(request, stop);
            timer = timers.set(() => { late = true; halt(); }, prefs.comfy.timeout * 1000);
            try {
                return await drawWithComfy(prefs, request, abort.signal);
            } catch (err) {
                if (late) throw said(`ComfyUI did not finish the picture within ${prefs.comfy.timeout} seconds, so it was given up. A first picture after ComfyUI starts takes longest; the wait can be made longer on the Image generation page.`);
                if (stop.stopped) throw stoppedError();
                throw err;
            } finally {
                timers.clear(timer);
            }
        };
        return { done: run(), stop: halt };
    }

    return {
        /** How SillyTavern's own extension stands: { sdReady, sdService }. */
        facts: () => ({ sdReady: sd.ready(), sdService: sd.service() }),
        workflows,
        look,
        saveWorkflow,
        test,
        start,
    };
}
