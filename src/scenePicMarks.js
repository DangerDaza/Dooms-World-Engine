/**
 * A scene picture in a reply: its tag, its file's name, and the row that
 * shows it in Doom Scroll. Pure.
 *
 * A scene picture is kept the way a roll is: as a tag in the reply it was
 * drawn after, and nowhere else.
 *
 *     <pic file="dwe-scene-ch_ab12cd34ef-1765730000000.webp" w="1536" h="864"/>
 *
 * So a picture follows its reply through other versions, copies and a
 * finished chapter, and a reply that is deleted takes its picture off the
 * page with it. The file is one of ours in SillyTavern's user files; the
 * tag only names it. `w` and `h` are the picture's size, so its room on
 * the page is kept before the file has arrived and the chat never jumps.
 *
 * Nothing of a picture is ever sent to the narrator: `trimPics` takes the
 * tags out of the copies a prompt is built from (index.js `beforePrompt`).
 *
 * This file is read by src/speech.js for its list of note tags, so it
 * brings in nothing but the tag reader and the escaping.
 */

import { noteTagsIn, attrsOf } from './noteTags.js';
import { esc } from './html.js';

export const PIC_TAG = 'pic';

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const CHAPTER = /^ch_[a-z0-9]{4,32}$/;
/** A scene picture's file: ours, flat, and named after the chapter it was drawn in. Nothing else is ever shown or removed as one. */
const FILE = /^dwe-scene-(ch_[a-z0-9]{4,32})-(\d{6,16})\.(?:png|jpg|webp|gif)$/;
const MAX_SIDE = 8192;

/** Whether a name is a scene picture's file. */
export const isSceneFile = (name) => typeof name === 'string' && FILE.test(name);

/** The id of the chapter a scene picture's file was drawn in, or ''. */
export const chapterOfFile = (name) => { const m = isSceneFile(name) ? FILE.exec(name) : null; return m ? m[1] : ''; };

/** A new scene picture's file name: the chapter's id and the moment, so no two share one and a cache never shows an old picture. '' when it can't be named. */
export function sceneFileName(chapterId, type, now = Date.now()) {
    const ext = EXT[type];
    if (!ext || !CHAPTER.test(String(chapterId || ''))) return '';
    const name = `dwe-scene-${chapterId}-${Math.floor(now)}.${ext}`;
    return isSceneFile(name) ? name : '';
}

/** Where a file of ours is fetched from. */
export const fileAddress = (name) => `/user/files/${encodeURIComponent(name)}`;

const side = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 && n <= MAX_SIDE ? n : 0; };

/** What a pic tag's attributes say: { file, width, height } (a size of 0 was not given), or null when it names no scene picture. */
export function readPic(attrs) {
    const a = attrsOf(attrs);
    if (!isSceneFile(a.file)) return null;
    const width = side(a.w);
    const height = side(a.h);
    return { file: a.file, width: width && height ? width : 0, height: width && height ? height : 0 };
}

/** The tag for a picture. '' when its file is not a scene picture's. */
export function picTag({ file, width = 0, height = 0 } = {}) {
    if (!isSceneFile(file)) return '';
    const w = side(width);
    const h = side(height);
    return `<${PIC_TAG} file="${file}"${w && h ? ` w="${w}" h="${h}"` : ''}/>`;
}

/** Every scene picture a text carries, in order: [{ file, width, height, raw }]. A pic tag that names no scene picture is not one. */
export function picsIn(text) {
    const src = String(text ?? '');
    if (!/<pic\b/i.test(src)) return [];
    const out = [];
    for (const tag of noteTagsIn(src, PIC_TAG, { single: true })) {
        const pic = readPic(tag.attrs);
        if (pic) out.push({ ...pic, raw: tag.raw });
    }
    return out;
}

/** Whether a message carries a scene picture, in the version showing or in any other it has. */
export function hasPic(m) {
    if (!m || typeof m.mes !== 'string') return false;
    if (picsIn(m.mes).length) return true;
    return Array.isArray(m.swipes) && m.swipes.some(s => typeof s === 'string' && s !== m.mes && picsIn(s).length > 0);
}

/** A reply's text with a picture's tag at its end. */
export function withPic(text, tag) {
    const body = String(text ?? '').replace(/\s+$/, '');
    if (!tag) return body;
    return body ? `${body}\n\n${tag}` : tag;
}

/** Takes every tag in `raws` out of a text, and the blank lines that leaves at its end or doubled inside it. */
function cut(text, raws) {
    let out = String(text ?? '');
    for (const raw of raws) out = out.split(raw).join('');
    return out === text ? out : out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '');
}

/** A text without the tag of one picture. */
export const withoutPic = (text, file) => cut(text, picsIn(text).filter(p => p.file === file).map(p => p.raw));

/** A text with one picture's tag changed for another's, where it stands. Answers the text as it was when it carries no such picture. */
export function swapPic(text, file, tag) {
    const src = String(text ?? '');
    const old = picsIn(src).find(p => p.file === file);
    if (!old || !tag) return src;
    const at = src.indexOf(old.raw);
    return at < 0 ? src : `${src.slice(0, at)}${tag}${src.slice(at + old.raw.length)}`;
}

/** A text without any pic tag, a scene picture's or not: what the narrator is sent. */
export function withoutPics(text) {
    const src = String(text ?? '');
    if (!/<pic\b/i.test(src)) return src;
    return cut(src, noteTagsIn(src, PIC_TAG, { single: true }).map(t => t.raw));
}

/**
 * Takes the pictures' tags out of the list of messages a prompt is about
 * to be built from. A changed message is replaced by a copy, so the chat
 * itself is never touched.
 * @param {object[]} messages  changed in place: some of its places get a copy with a shorter `mes`
 * @returns {number} how many messages were changed
 */
export function trimPics(messages) {
    if (!Array.isArray(messages)) return 0;
    let n = 0;
    for (let i = 0; i < messages.length; i++) {
        const m = messages[i];
        if (!m || typeof m.mes !== 'string' || !/<pic\b/i.test(m.mes)) continue;
        const mes = withoutPics(m.mes);
        if (mes === m.mes) continue;
        messages[i] = { ...m, mes };
        n++;
    }
    return n;
}

/**
 * The row that stands where a pic tag stood, in Doom Scroll: the picture, as
 * a link that opens it by itself. '' for a tag that names no scene picture
 * (the tag is still taken out of the words).
 */
export function picNoteHtml(note) {
    const pic = readPic(note && note.attrs);
    if (!pic) return '';
    const src = esc(fileAddress(pic.file));
    const sized = pic.width > 0 && pic.height > 0;
    // The picture's room is kept from the size on its tag (image-gen.css), so nothing below it moves when the file arrives.
    const shape = sized ? ` style="--dwe-pic-w:${pic.width};--dwe-pic-h:${pic.height}"` : '';
    return `<a class="dwe-scenepic${sized ? '' : ' dwe-scenepic-free'}"${shape} href="${src}" target="_blank" rel="noopener" data-file="${esc(pic.file)}" title="Open the picture by itself"><img class="dwe-scenepic-img" src="${src}" alt="A picture of the scene"${sized ? ` width="${pic.width}" height="${pic.height}"` : ''} loading="lazy" decoding="async"><span class="dwe-scenepic-gone">This picture's file is no longer in SillyTavern's files.</span></a>`;
}
