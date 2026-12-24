/**
 * The chapter view's markup: the frame (header, options, message list,
 * message box) and the parts of one message, drawn as Doom Scroll. Pure:
 * data in, HTML out. src/chapterView.js puts it on the page and keeps it
 * in step with SillyTavern's chat.
 *
 * One message on the page:
 *
 *     <article class="dwe-msg dwe-msg-reply" data-i="12">
 *         <details class="dwe-thoughts">…</details>      (when the model showed its thinking)
 *         <div class="dwe-msg-body">…one row per block…</div>
 *         <div class="dwe-msg-foot">…its buttons…</div>
 *     </article>
 *
 * One row (a spoken line, a paragraph of narration, or what the player
 * wrote). How rows look is DES's chat presentation, brought over at
 * Dazia's word; chapter.css has the styles for both looks:
 *
 *     <div class="dwe-row dwe-say dwe-row-new" style="--dwe-char:#e0707c">
 *         <div class="dwe-row-main">
 *             <span class="dwe-row-pic">…</span>                       (the picture floats; long text runs under it)
 *             <div class="dwe-row-head"><span class="dwe-row-name">Mara</span>…</div>
 *             <div class="dwe-row-text dwe-txt">…</div>
 *         </div>
 *     </div>
 *
 * A block's text sits in the element marked dwe-txt, so while a reply
 * streams only that element's contents are replaced.
 *
 * The rows of a message are the children of its dwe-msg-body, one per
 * block and in the blocks' order: whatever reads a message's blocks with
 * partsOf can find a block's row by its place (reading aloud lights the
 * row being read that way).
 */

import { esc } from './html.js';
import { displayName } from './model.js';
import { blocksOf, speakerKey, withoutNotes, normalizeMarking, NOTE_TAGS } from './speech.js';
import { withoutComments } from './richHtml.js';
import { ADOPT_LEVEL } from './adoptScreens.js';
import { AGAIN_BUTTON } from './replyFailScreens.js';

/** 'own' (the player wrote it), 'note' (never sent to the AI) or 'reply'. */
export const kindOf = (m) => (m.is_user ? 'own' : m.is_system ? 'note' : 'reply');
/** Whether a message is the one SillyTavern keeps a tool's calls in (the dice tool's roll): not the story's words, but sent to the model. */
export const toolCalls = (m) => !!(m && m.is_system && m.extra && Array.isArray(m.extra.tool_invocations));

/** The text a message shows: a translation when SillyTavern has put one beside it. */
export const shownText = (m) => (m.extra && typeof m.extra.display_text === 'string' ? m.extra.display_text : String(m.mes ?? ''));

/** The model's own thinking, when it sent any. */
export const thoughtsOf = (m) => (m.extra && typeof m.extra.reasoning === 'string' ? m.extra.reasoning.trim() : '');

const TYPING = '<div class="dwe-typing" role="status" aria-label="Writing"><i></i><i></i><i></i></div>';

/** The two looks of Doom Scroll: rows with the speaker's colour down the edge, or a card for each line. */
export const LOOKS = Object.freeze(['rows', 'cards']);
export const normalizeLook = (v) => (LOOKS.includes(v) ? v : LOOKS[0]);

const NARRATOR = 'Narrator';
const UNKNOWN = 'Unknown';

/** A speaker's picture, or the first letter of their name when they have none. */
const pictureHtml = (look) => `<span class="dwe-row-pic">${look.picture
    ? `<img src="${esc(look.picture)}" alt="" decoding="async">`
    : `<span class="dwe-row-letter" aria-hidden="true">${esc(look.initial)}</span>`}</span>`;

/** The line above a row's words: who it is, and (on a card) what they are doing. */
const headHtml = (name, role = '') => `<div class="dwe-row-head"><span class="dwe-row-name">${esc(name)}</span>${role ? `<span class="dwe-row-role">${role}</span>` : ''}</div>`;

/**
 * A message's blocks, each ready for the page: { key, html, text, kind }.
 * `key` says what the block's element is (kind, speaker, look), `text` is
 * what goes in its dwe-txt element, `html` the whole element. Two blocks
 * with one key differ only in `text`. `kind` says what the block is
 * ('speech', 'narration', 'code', 'note', 'own' for the player's words,
 * 'typing' while nothing is written yet), and a spoken line also carries
 * the `name` and `color` it was marked with.
 * `teller` names whose the unmarked text of a reply is: nobody's in a
 * chapter, where it is the narrator's; in an ordinary chat, whoever
 * SillyTavern says wrote the message (src/plainChat.js).
 *
 * A note tag (src/noteTags.js) is drawn by the part of the app that owns
 * it, as a small row where the tag stood; one that draws nothing leaves no
 * row at all.
 * @param {object} [opt]
 * @param {boolean} [opt.streaming]
 * @param {string} [opt.teller]
 * @param {object} [opt.noteTags]  the note tags and what draws each (NOTE_TAGS in src/speech.js)
 */
export function partsOf(m, cast, { streaming = false, teller = '', noteTags = NOTE_TAGS } = {}) {
    const kind = kindOf(m);
    const own = kind === 'own';
    const unwritten = streaming && Array.isArray(m.swipes) && Number.isInteger(m.swipe_id) && m.swipe_id >= m.swipes.length;    // a new version was asked for and hasn't begun
    const text = shownText(m);
    const read = unwritten ? [] : blocksOf(text, { streaming, speech: kind === 'reply', own: own || toolCalls(m), noteTags });    // a tool's message is read for the rolls it keeps, as the player's own text is
    const blocks = [];
    for (const b of read) {
        if (b.kind !== 'note') { blocks.push(b); continue; }
        const draw = noteTags[b.note.tag] && noteTags[b.note.tag].draw;
        const html = typeof draw === 'function' ? String(draw(b.note, { cast, streaming, own }) || '') : '';
        if (html) blocks.push({ ...b, html });
    }
    if (!blocks.length && streaming) return [{ key: 'typing', text: '', html: TYPING, kind: 'typing' }];
    const words = kind === 'note' ? text : withoutComments(withoutNotes(text, { own, noteTags }));
    if (!blocks.length && words.trim()) blocks.push({ kind: 'narration', name: '', mood: '', color: '', html: esc(words.trim()) });    // nothing but "…" or a dash is still what was written
    let before = '';    // who spoke in the row just above, and with which picture; '' after narration
    return blocks.map(b => {
        if (b.kind === 'note') {
            before = '';
            const cls = `dwe-tagnote dwe-tagnote-${b.note.tag}`;
            if (own) return { key: `dwe-par ${cls}`, text: b.html, html: `<div class="dwe-par ${cls} dwe-txt">${b.html}</div>`, kind: 'note' };
            return { key: `dwe-row ${cls}`, text: b.html, html: `<div class="dwe-row ${cls}"><div class="dwe-row-main"><div class="dwe-row-text dwe-txt">${b.html}</div></div></div>`, kind: 'note' };
        }
        const rich = b.kind === 'html';    // a block of the model's own HTML (src/richHtml.js), already cleaned
        if (own) return { key: rich ? 'dwe-par dwe-rich' : 'dwe-par', text: b.html, html: `<div class="dwe-par${rich ? ' dwe-rich' : ''} dwe-txt">${b.html}</div>`, kind: b.kind === 'code' || rich ? b.kind : 'own' };    // the player's paragraphs share one row (messageHtml)
        if (b.kind !== 'speech' || kind !== 'reply') {
            before = '';
            const bare = kind !== 'reply' || rich || b.html.startsWith('<hr');    // a note isn't the narrator's, and a scene break or the model's own HTML needs no name over it
            const cls = `dwe-row dwe-nar${b.kind === 'code' ? ' dwe-nar-code' : ''}${rich ? ' dwe-nar-html' : ''}${bare ? ' dwe-nar-bare' : ''} dwe-row-new`;
            return { key: teller && !bare ? `${cls}|${teller}` : cls, text: b.html, html: `<div class="${cls}"><div class="dwe-row-main">${bare ? '' : headHtml(teller || NARRATOR)}<div class="dwe-row-text dwe-txt${rich ? ' dwe-rich' : ''}">${b.html}</div></div></div>`, kind: b.kind === 'code' || rich ? b.kind : 'narration' };
        }
        const look = cast.lookOf(b);
        const known = !!look.name;
        const who = `${speakerKey(b.name, b.color)}|${look.picture}`;
        const again = who === before;    // the same speaker carrying on with the same face: no second picture and name
        before = who;
        const style = known || b.color ? `--dwe-char:${look.color}${look.fill ? `;--dwe-fill:${look.fill};--dwe-ink:${look.ink}` : ''}` : '';    // nobody's colour for a speaker with neither name nor colour
        const cls = `dwe-row dwe-say${known ? '' : ' dwe-say-unknown'}${look.fill ? ' dwe-say-filled' : ''} ${again ? 'dwe-row-again' : 'dwe-row-new'}`;
        const lead = again ? '' : `${known ? pictureHtml(look) : ''}${headHtml(known ? look.name : UNKNOWN, 'Speaking')}`;
        return {
            key: `${cls}|${style}|${lead}`,
            text: b.html,
            html: `<div class="${cls}"${style ? ` style="${esc(style)}"` : ''}>${again ? '<span class="dwe-row-indent" aria-hidden="true"></span>' : ''}<div class="dwe-row-main">${lead}<div class="dwe-row-text dwe-txt">${b.html}</div></div></div>`,
            kind: 'speech',
            name: b.name,
            color: b.color,
        };
    });
}

/** How the player's own row looks: one player is drawn as themselves, several under their joined names in the first one's colours. */
export function ownLook(m, cast) {
    const players = cast.players || [];
    const who = cast.find(m.name) || (players.length === 1 ? players[0] : null);
    if (who) return cast.lookOf({ name: who.name });
    const base = cast.lookOf({ name: players.length ? players[0].name : (m.name || 'You') });
    const name = m.name || base.name;
    return { ...base, name, picture: '', initial: name.charAt(0).toUpperCase() };
}

export function thoughtsHtml(text) {
    return `<details class="dwe-thoughts"><summary>Thoughts</summary><div class="dwe-thoughts-text">${esc(text)}</div></details>`;
}

/**
 * A message's buttons.
 * @param {object} s
 * @param {number} s.i           its place in the chat
 * @param {'own'|'note'|'reply'} s.kind
 * @param {boolean} s.last       the newest message
 * @param {boolean} s.open       Edit and Delete were asked for (they stay folded away behind ⋯)
 * @param {boolean} s.confirming a delete is waiting for its answer
 * @param {boolean} s.canSwipe
 * @param {{ at: number, of: number } | null} s.versions  which version of the reply is showing
 * @param {boolean} [s.locked]   the chapter is finished and only read: a message has no buttons of the chapter's own
 * @param {string} [s.tools]     the buttons the tools of the chapter view put on this message (src/chapterView.js), already as markup
 * @param {string} [s.more]      the buttons the tools put behind this message's ⋯, after Edit and Delete, already as markup
 * @param {boolean} [s.again]    the newest message is the player's and nothing answers it: it offers "Send again" (src/replyFailScreens.js)
 */
export function footHtml({ i, kind, last = false, open = false, confirming = false, canSwipe = false, versions = null, locked = false, tools = '', more: toolMore = '', again = false }) {
    if (locked) return tools;
    const at = `data-i="${Number(i)}"`;
    if (confirming) {
        return `<span class="dwe-confirm">Delete this message?</span>
            <button type="button" class="dwe-btn dwe-btn-danger" data-action="chapter-delete-yes" ${at}>Delete</button>
            <button type="button" class="dwe-btn" data-action="chapter-delete-no">Keep</button>`;
    }
    const more = `${tools}<button type="button" class="dwe-tool dwe-tool-more" data-action="chapter-tools" ${at} aria-expanded="${open ? 'true' : 'false'}" aria-label="Edit or delete this message" title="Edit or delete this message">⋯</button>${open
        ? `<button type="button" class="dwe-tool" data-action="chapter-edit" ${at}>Edit</button><button type="button" class="dwe-tool" data-action="chapter-delete-ask" ${at}>Delete</button>${toolMore}` : ''}`;
    if (!last || kind !== 'reply') return `${last && kind === 'own' && again ? AGAIN_BUTTON : ''}${more}`;
    const count = versions && versions.of > 0 ? `<span class="dwe-versions" aria-label="Version ${versions.at} of ${versions.of}">${versions.at}/${versions.of}</span>` : '';
    // The first message, while nothing has been played on, goes round its versions (a card's greetings, a story's intros) instead of asking for a new one.
    const next = Number(i) === 0 ? 'Next version. After the last one, back to the first.' : 'Next version. After the last one, a new reply is written.';
    const swipes = canSwipe
        ? `<span class="dwe-swipes"><button type="button" class="dwe-tool" data-action="chapter-swipe" data-way="left" aria-label="Earlier version" title="Earlier version">‹</button>${count}<button type="button" class="dwe-tool" data-action="chapter-swipe" data-way="right" aria-label="Next version" title="${next}">›</button></span>`
        : '';
    return `${swipes}<button type="button" class="dwe-tool" data-action="chapter-regenerate" title="Throw this reply away and ask again">Regenerate</button><button type="button" class="dwe-tool" data-action="chapter-continue" title="Ask the narrator to carry on from here">Continue</button>${more}`;
}

/** Which version of a reply is showing, or null when it has only ever had one and can't have more. */
export function versionsOf(m) {
    if (!Array.isArray(m.swipes) || !m.swipes.length) return { at: 1, of: 1 };
    const id = Number.isInteger(m.swipe_id) ? m.swipe_id : 0;
    return { at: Math.min(id, m.swipes.length - 1) + 1, of: m.swipes.length };
}

/**
 * A whole message, as it first goes on the page.
 * @param {object} [state]  as for footHtml, plus `streaming`; `parts` when the caller has read the message already
 */
export function messageHtml(m, i, cast, { streaming = false, last = false, open = false, confirming = false, canSwipe = false, locked = false, parts = null, teller = '', tools = '', more = '', again = false } = {}) {
    const kind = kindOf(m);
    const body = (parts || partsOf(m, cast, { streaming, teller })).map(p => p.html).join('');
    const foot = `<div class="dwe-msg-foot">${footHtml({ i, kind, last, open, confirming, canSwipe, locked, versions: versionsOf(m), tools, more, again })}</div>`;
    const at = `data-i="${Number(i)}"`;
    if (kind === 'own') {
        const look = ownLook(m, cast);
        return `<article class="dwe-msg dwe-msg-own" ${at}><div class="dwe-row dwe-own dwe-row-new" style="${esc(`--dwe-char:${look.color}`)}"><div class="dwe-row-main">${pictureHtml(look)}${headHtml(look.name, 'You')}<div class="dwe-row-text dwe-msg-body">${body}</div></div></div>${foot}</article>`;
    }
    const thoughts = thoughtsOf(m);
    const note = kind === 'note' && !toolCalls(m) ? '<span class="dwe-note-tag">Not sent to the AI</span>' : '';    // a tool's calls (a dice roll) are sent, as the call and its answer
    return `<article class="dwe-msg dwe-msg-${kind}" ${at}>${thoughts ? thoughtsHtml(thoughts) : ''}${note}<div class="dwe-msg-body">${body}</div>${foot}</article>`;
}

/** A message being edited: its text as written, in a box. */
export function editHtml(m, i, { error = '' } = {}) {
    return `<article class="dwe-msg dwe-msg-editing" data-i="${Number(i)}"><form class="dwe-ch-editform" data-action="chapter-edit-save" data-i="${Number(i)}">
        ${error ? `<p class="dwe-error" role="alert">${esc(error)}</p>` : ''}
        <textarea class="dwe-input dwe-ch-editbox" name="text" rows="6" aria-label="Message text">${esc(m.mes)}</textarea>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><button type="button" class="dwe-btn" data-action="chapter-edit-cancel">Cancel</button></div>
    </form></article>`;
}

/** What the player just sent, shown at once while SillyTavern takes it in. */
export function sendingHtml(text, name, cast) {
    return messageHtml({ is_user: true, name, mes: text }, -1, cast).replace('class="dwe-msg dwe-msg-own', 'class="dwe-msg dwe-msg-own dwe-msg-sending');
}

/** The three ways the narrator can be asked to mark who is speaking (src/speech.js `MARKINGS`), in the words the options and Settings share. */
export const MARKING_CHOICES = [
    ['names', 'By name', 'The narrator names each speaker and their mood. Doom Scroll colours the line itself, from the Workshop. Speakers are exact, and mood pictures show.'],
    ['colours', 'By colour', 'The narrator colours each speaker\'s lines with their Workshop dialogue colour, as in DES. A speaker is found by that colour; someone new shows as Unknown until the Workshop knows them, and there are no mood pictures.'],
    ['both', 'Both', 'The narrator names each speaker and their mood, and colours the line with their Workshop dialogue colour. Speakers are exact, mood pictures show, and the colours are in the text itself.'],
];

/** The choices as radio buttons: [value, label, about]. */
export const markingChoicesHtml = (action, chosen) => choicesHtml('marking', action, MARKING_CHOICES, normalizeMarking(chosen));

const LOOK_CHOICES = [
    ['rows', 'Rows', 'Each line sits in a row with the speaker\'s colour down its left edge.'],
    ['cards', 'Cards', 'Each line sits in a card of its own.'],
];

const choicesHtml = (name, action, choices, chosen) => choices.map(([value, label, about]) => `<label class="dwe-check dwe-opening"><input type="radio" name="${name}" value="${value}" data-action="${action}"${chosen === value ? ' checked' : ''}>
        <span><strong>${label}</strong><span class="dwe-item-meta">${esc(about)}</span></span></label>`).join('');

/** The choice of rows or cards as radio buttons, for Settings (src/settingsScreens.js); a chapter's options draw the same list. */
export const lookChoicesHtml = (action, chosen) => choicesHtml('look', action, LOOK_CHOICES, normalizeLook(chosen));

/**
 * The chapter's options: how Doom Scroll looks, and how replies mark who is speaking.
 * @param {string} marking  'names', 'colours' or 'both' (src/speech.js)
 * @param {string} [look]   'rows' or 'cards'
 * @param {boolean} [reading]  a finished chapter, only read: no replies to come, so only the look is offered
 * @param {boolean} [plain]    an ordinary SillyTavern chat (src/plainChat.js): the look, and what showing it here does and doesn't do
 * @param {boolean} [carried]  the chapter began with a note from the one before (src/handoffNote.js): its panel is offered
 */
export function optionsHtml(marking, look = LOOKS[0], reading = false, plain = false, carried = false) {
    const looks = `<fieldset class="dwe-fieldset"><legend>How Doom Scroll looks</legend><div class="dwe-checks dwe-openings">${choicesHtml('look', 'chapter-look', LOOK_CHOICES, normalizeLook(look))}</div></fieldset>`;
    if (reading) return looks;
    if (plain) {
        return `${looks}
        <fieldset class="dwe-fieldset"><legend>This chat</legend>
        <p class="dwe-item-meta">An ordinary SillyTavern chat, shown as it is. It is not a chapter, so it belongs to no world and Dooms World Engine adds nothing to what is sent to the model.</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="go" data-route="${esc(JSON.stringify({ level: ADOPT_LEVEL }))}">Make this chat a chapter</button></div></fieldset>`;
    }
    return `${looks}
        <fieldset class="dwe-fieldset"><legend>How replies mark who is speaking</legend><div class="dwe-checks dwe-openings">${markingChoicesHtml('chapter-marking', marking)}</div>
        <p class="dwe-item-meta">Used from the next reply on. Messages already written keep their marks and still show. The same choice is in Settings.</p></fieldset>
        <div class="dwe-ch-more"><button type="button" class="dwe-btn dwe-btn-main" data-action="handoff-open">End chapter</button><span class="dwe-item-meta">Writes a note of where everything stands, for you to check, and the next chapter carries on from it in a fresh chat.</span></div>
        ${carried ? '<div class="dwe-ch-more"><button type="button" class="dwe-btn" data-action="handoff-carried">Notes from last chapter</button><span class="dwe-item-meta">What the narrator is told from the end of the last chapter. Take out a plan once it has happened.</span></div>' : ''}
        <div class="dwe-ch-more"><button type="button" class="dwe-btn" data-action="prompt-open">Prompt viewer</button><span class="dwe-item-meta">What Dooms World Engine added to the last prompt, and what it left out.</span></div>`;
}

/** A small padlock for a finished chapter, drawn here so it is the same on every device. */
const LOCK = '<svg class="dwe-ch-lock" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false"><path d="M4.75 7.25V5.1a3.25 3.25 0 0 1 6.5 0v2.15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><rect x="2.75" y="7" width="10.5" height="7.25" rx="1.7" fill="currentColor"/></svg>';

/**
 * The one drawer the tools share (src/chapterView.js opens it for a tool and
 * closes it): beside the chat on a wide screen, over it on a narrow one, the
 * whole screen on a phone. A tool draws into its body; the title and the
 * close button are the same for all of them.
 */
const DRAWER = `<aside class="dwe-ch-drawer" tabindex="-1" hidden>
                <header class="dwe-ch-drawer-head">
                    <h2 class="dwe-ch-drawer-title"></h2>
                    <button type="button" class="dwe-ch-drawer-close" data-action="chapter-drawer-close" aria-label="Close this panel" title="Close">✕</button>
                </header>
                <div class="dwe-ch-drawer-body"></div>
            </aside>`;

/** The way to the top, at the start of the chapter's "where you are" line. A narrow screen has no room for it (chapter.css); the D button's "Worlds" leads there. */
const TOP = `<button type="button" class="dwe-crumb dwe-ch-top" data-action="go" data-route="${esc(JSON.stringify({ level: 'worlds' }))}">Worlds</button><span class="dwe-crumb-sep dwe-ch-top" aria-hidden="true">›</span>`;

/** "Showing 40 of 212 messages", under a finished chapter that isn't all on the page yet. */
export const readProgress = (shown, total) => `Showing the first ${shown} of ${total} messages.`;

/**
 * The frame the messages sit in.
 * @param {object} play  the chapter in play (src/play.js): { world, campaign, story, chapter, players, marking };
 *                       or an ordinary SillyTavern chat (src/plainChat.js): { plain: { name, who }, players, marking }
 * @param {object} [opt]
 * @param {string} [opt.draft]  what was in the message box last time
 * @param {string} [opt.look]   'rows' or 'cards'
 * @param {boolean} [opt.reading]  a finished chapter, only read: a "Finished" tag by its title, and a note where the message box would be
 * @param {string} [opt.tools]  the header buttons of the tools that live in this view (src/chapterView.js), already as markup
 */
export function chapterFrame(play, { draft = '', look = LOOKS[0], reading = false, tools = '' } = {}) {
    const plain = play.plain || null;
    const to = (route) => `data-action="go" data-route="${esc(JSON.stringify(route))}"`;
    const names = play.players.map(p => p.name).filter(Boolean);
    const as = names.length ? (names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`) : '';
    let title = '';
    let back = '';
    let where = '';
    let storyRoute = null;
    if (plain) {
        // An ordinary chat has no story to go back to: ‹ leads to the worlds.
        title = esc(plain.who || 'SillyTavern chat');
        back = `<button type="button" class="dwe-ch-back" ${to({ level: 'worlds' })} aria-label="To your worlds" title="To your worlds">‹</button>`;
        where = `<p class="dwe-ch-where dwe-ch-plain"><span class="dwe-ch-kind">SillyTavern chat</span>${plain.name ? `<span class="dwe-ch-file">${esc(plain.name)}</span>` : ''}</p>`;
    } else {
        const { world, campaign, story, chapter } = play;
        const number = story.chapters.findIndex(c => c.id === chapter.id) + 1;
        storyRoute = { level: 'story', worldId: world.id, campaignId: campaign.id, storyId: story.id };
        const crumb = (label, route) => `<button type="button" class="dwe-crumb" ${to(route)}>${esc(label)}</button>`;
        const sep = '<span class="dwe-crumb-sep" aria-hidden="true">›</span>';
        title = `${esc(chapter.title || `Chapter ${number || 1}`)}${reading ? `<span class="dwe-ch-finished">${LOCK}Finished</span>` : ''}`;
        back = `<button type="button" class="dwe-ch-back" ${to(storyRoute)} aria-label="Back to the story" title="Back to the story">‹</button>`;
        where = `<nav class="dwe-ch-where" aria-label="Where you are">${TOP}${crumb(displayName(world, 'Untitled world'), { level: 'world', worldId: world.id })}${sep}${crumb(displayName(campaign, 'Untitled campaign'), { level: 'campaign', worldId: world.id, campaignId: campaign.id })}${sep}${crumb(displayName(story, 'Untitled story'), storyRoute)}</nav>`;
    }
    const what = plain ? 'chat' : 'chapter';
    const none = reading ? 'Nothing was written in this chapter.'
        : plain ? 'Nothing has been written yet. Send the first message, or send an empty one to ask for a reply.'
            : 'Nothing has been written yet. Send the first message, or send an empty one to let the narrator begin.';
    const foot = reading
        ? `<div class="dwe-ch-closed" role="note">
            <p class="dwe-ch-closed-text">${LOCK}This chapter is finished. You can read it here, but not add to it or change it.</p>
            <button type="button" class="dwe-btn" ${to(storyRoute)}>Back to the chapters</button>
        </div>`
        : `<form class="dwe-ch-compose" data-action="chapter-send">
            <textarea class="dwe-input dwe-ch-box" name="text" rows="1" maxlength="20000" autocomplete="off" aria-label="Your message" placeholder="${esc(as ? `Write as ${as}` : 'Write your message')}">${esc(draft)}</textarea>
            <button type="submit" class="dwe-btn dwe-btn-main dwe-ch-send">Send</button>
            <button type="button" class="dwe-btn dwe-btn-danger dwe-ch-stop" data-action="chapter-stop" hidden>Stop</button>
        </form>`;
    return `<div class="dwe-chapter dwe-look-${normalizeLook(look)}${reading ? ' dwe-ch-reading' : ''}${plain ? ' dwe-ch-ordinary' : ''}">
        <header class="dwe-ch-head">
            ${back}
            <div class="dwe-ch-titles">
                <h1 class="dwe-ch-title">${title}</h1>
                ${where}
            </div>
            ${tools}<button type="button" class="dwe-ch-menu" data-action="chapter-options" aria-expanded="false" aria-label="${plain ? 'Chat options' : 'Chapter options'}" title="${plain ? 'Chat options' : 'Chapter options'}">⋯</button>
        </header>
        <div class="dwe-ch-options" hidden>${optionsHtml(play.marking, look, reading, !!plain, !!(play.chapter && play.chapter.carried))}</div>
        <div class="dwe-ch-main">
            <div class="dwe-ch-scroll" tabindex="-1">
                <div class="dwe-ch-list" role="log" aria-label="${reading ? 'The finished chapter, as Doom Scroll' : `The ${what} so far, as Doom Scroll`}" aria-live="off">
                    <button type="button" class="dwe-add dwe-ch-earlier" data-action="chapter-earlier" hidden>Show earlier messages</button>
                    <p class="dwe-empty dwe-ch-none" hidden>${none}</p>
                    <div class="dwe-ch-messages"></div>
                    <div class="dwe-ch-failed"></div>
                    <div class="dwe-ch-sending"></div>
                    <div class="dwe-ch-waiting" hidden>${TYPING}</div>
                    ${reading ? '<p class="dwe-item-meta dwe-ch-shown" hidden></p><button type="button" class="dwe-add dwe-ch-later" data-action="chapter-later" hidden>Show more of this chapter</button>' : ''}
                </div>
            </div>
            <button type="button" class="dwe-btn dwe-ch-latest" data-action="chapter-latest" aria-label="Latest" title="Latest" hidden>↓</button>
            ${DRAWER}
        </div>
        <p class="dwe-error dwe-ch-error" role="alert" hidden></p>
        ${foot}
    </div>`;
}
