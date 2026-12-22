/**
 * A picture's request answered by something between the page and
 * SillyTavern (a tunnel or a proxy) instead of by SillyTavern itself.
 *
 * A Cloudflare tunnel gives up on a request after 100 seconds and answers
 * with a whole web page of its own (status 524), and a ComfyUI picture can
 * take longer than that. SillyTavern's Image Generation extension shows
 * whatever its request was answered with, so the person got the tunnel's
 * page, tags and all, in a pop-up (Dazia, 22 Dec 2026). Here such an answer
 * is put into words before anything reads it. SillyTavern's own answers
 * (plain words, even for a failure) are left exactly as they are, and so is
 * every answer of the server plugin's (it carries `X-Dwe`).
 *
 * Pure: handed `fetchFn`, it answers a `fetch` that does the same.
 */

/** SillyTavern's picture routes: its Image Generation extension's and ComfyUI's, under one prefix. */
const PICTURE_PATH = /^\/api\/sd\//;

/**
 * Words for an answer that came from something between the page and
 * SillyTavern rather than from SillyTavern itself; '' when it is
 * SillyTavern's own. SillyTavern answers a failed picture as plain words,
 * never as a web page, so a page, or a status only a gateway gives, is the
 * tunnel's. Its page is never shown as it is.
 */
export function notSillyTavern(status, text) {
    const page = /^\s*</.test(String(text || ''));
    const gateway = [502, 503, 504].includes(status) || (status >= 520 && status <= 530);
    if (!page && !gateway) return '';
    if (status === 524 || status === 504) return `The tunnel or proxy between this screen and SillyTavern gave up waiting before the picture was done (status ${status}; a Cloudflare tunnel gives up after 100 seconds), and SillyTavern stopped the picture with it. With Dooms World Engine's phone-lock fix set up on the SillyTavern computer (Settings, Phone and controls), a ComfyUI picture keeps going past that limit.`;
    return `Something between this screen and SillyTavern, such as a tunnel or proxy, answered in SillyTavern's place (status ${status}), so the picture was not made. Check that SillyTavern and the tunnel are running, then try again.`;
}

/** The path a request goes to, without the page's own origin or a query. */
function pathOf(input, origin) {
    let path = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : (input && typeof input.href === 'string' ? input.href : ''));
    if (origin && path.startsWith(`${origin}/`)) path = path.slice(origin.length);
    const query = path.indexOf('?');
    return query >= 0 ? path.slice(0, query) : path;
}

/** `fetch`, with a tunnel's or proxy's answer to a picture's request put into words. */
export function plainPictureErrors(fetchFn, { origin = '' } = {}) {
    return async function pictureFetch(input, init) {
        const res = await fetchFn(input, init);
        if (!res || res.ok || !PICTURE_PATH.test(pathOf(input, origin)) || res.headers.get('X-Dwe') !== null) return res;
        let text = '';
        try { text = await res.clone().text(); } catch { return res; }
        const words = notSillyTavern(res.status, text);
        if (!words) return res;
        return new Response(words, { status: res.status, statusText: res.statusText, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    };
}
