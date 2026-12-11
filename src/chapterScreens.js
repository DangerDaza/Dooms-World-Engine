/**
 * The chapter view's markup: the frame (header, options, message list,
 * message box) and the parts of one message. Pure: data in, HTML out.
 * src/chapterView.js puts it on the page and keeps it in step with
 * SillyTavern's chat.
 *
 * One message on the page:
 *
 *     <article class="dwe-msg dwe-msg-reply" data-i="12">
 *         <details class="dwe-thoughts">…</details>      (when the model showed its thinking)
 *         <div class="dwe-msg-body">…one element per block…</div>
 *         <div class="dwe-msg-foot">…its buttons…</div>
 *     </article>
 *
 * A block's text sits in the element marked dwe-txt, so while a reply
 * streams only that element's contents are replaced.
 */

import { esc } from './html.js';
import { displayName } from './model.js';
import { blocksOf, speakerKey } from './speech.js';

/** 'own' (the player wrote it), 'note' (never sent to the AI) or 'reply'. */
export const kindOf = (m) => (m.is_user ? 'own' : m.is_system ? 'note' : 'reply');

/** The text a message shows: a translation when SillyTavern has put one beside it. */
export const shownText = (m) => (m.extra && typeof m.extra.display_text === 'string' ? m.extra.display_text : String(m.mes ?? ''));

/** The model's own thinking, when it sent any. */
export const thoughtsOf = (m) => (m.extra && typeof m.extra.reasoning === 'string' ? m.extra.reasoning.trim() : '');

const TYPING = '<div class="dwe-typing" role="status" aria-label="Writing"><i></i><i></i><i></i></div>';

/**
 * A message's blocks, each ready for the page: { key, html, text }.
 * `key` says what the block's element is (kind, speaker, look), `text` is
 * what goes in its dwe-txt element, `html` the whole element. Two blocks
 * with one key differ only in `text`.
 */
export function partsOf(m, cast, { streaming = false } = {}) {
    const kind = kindOf(m);
    const unwritten = streaming && Array.isArray(m.swipes) && Number.isInteger(m.swipe_id) && m.swipe_id >= m.swipes.length;    // a new version was asked for and hasn't begun
    const text = shownText(m);
    const blocks = unwritten ? [] : blocksOf(text, { streaming, speech: kind === 'reply' });
    if (!blocks.length && streaming) return [{ key: 'typing', text: '', html: TYPING }];
    if (!blocks.length && text.trim()) blocks.push({ kind: 'narration', name: '', mood: '', color: '', html: esc(text.trim()) });    // nothing but "…" or a dash is still what was written
    let before = '';    // who spoke in the block just above, and with which picture; '' after narration
    return blocks.map(b => {
        if (b.kind !== 'speech' || kind !== 'reply') {
            before = '';
            const cls = kind === 'own' ? 'dwe-par' : b.kind === 'code' ? 'dwe-nar dwe-nar-code' : 'dwe-nar';
            return { key: cls, text: b.html, html: `<div class="${cls} dwe-txt">${b.html}</div>` };
        }
        const look = cast.lookOf(b);
        const who = `${speakerKey(b.name, b.color)}|${look.picture}`;
        const again = who === before;    // the same speaker carrying on with the same face: no second picture and name
        before = who;
        const style = `--dwe-char:${look.color}${look.fill ? `;--dwe-fill:${look.fill};--dwe-ink:${look.ink}` : ''}`;
        const picture = again ? '<span class="dwe-say-pic dwe-say-nopic" aria-hidden="true"></span>'
            : look.picture ? `<img class="dwe-say-pic" src="${esc(look.picture)}" alt="" decoding="async">`
                : `<span class="dwe-say-pic dwe-say-initial" aria-hidden="true">${esc(look.initial)}</span>`;
        const name = again || !look.name ? '' : `<span class="dwe-say-name">${esc(look.name)}</span>`;
        const cls = `dwe-say${look.fill ? ' dwe-say-filled' : ''}${again ? ' dwe-say-again' : ''}`;
        return {
            key: `${cls}|${style}|${picture}|${name}`,
            text: b.html,
            html: `<div class="${cls}" style="${esc(style)}">${picture}<div class="dwe-say-main">${name}<div class="dwe-bubble dwe-txt">${b.html}</div></div></div>`,
        };
    });
}

/** How the player's own bubble looks: one player is drawn as themselves, several under their joined names in the first one's colours. */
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
 */
export function footHtml({ i, kind, last = false, open = false, confirming = false, canSwipe = false, versions = null }) {
    const at = `data-i="${Number(i)}"`;
    if (confirming) {
        return `<span class="dwe-confirm">Delete this message?</span>
            <button type="button" class="dwe-btn dwe-btn-danger" data-action="chapter-delete-yes" ${at}>Delete</button>
            <button type="button" class="dwe-btn" data-action="chapter-delete-no">Keep</button>`;
    }
    const more = `<button type="button" class="dwe-tool dwe-tool-more" data-action="chapter-tools" ${at} aria-expanded="${open ? 'true' : 'false'}" aria-label="Edit or delete this message" title="Edit or delete this message">⋯</button>${open
        ? `<button type="button" class="dwe-tool" data-action="chapter-edit" ${at}>Edit</button><button type="button" class="dwe-tool" data-action="chapter-delete-ask" ${at}>Delete</button>` : ''}`;
    if (!last || kind !== 'reply') return more;
    const count = versions && versions.of > 0 ? `<span class="dwe-versions" aria-label="Version ${versions.at} of ${versions.of}">${versions.at}/${versions.of}</span>` : '';
    const swipes = canSwipe
        ? `<span class="dwe-swipes"><button type="button" class="dwe-tool" data-action="chapter-swipe" data-way="left" aria-label="Earlier version" title="Earlier version">‹</button>${count}<button type="button" class="dwe-tool" data-action="chapter-swipe" data-way="right" aria-label="Next version" title="Next version. After the last one, a new reply is written.">›</button></span>`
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
export function messageHtml(m, i, cast, { streaming = false, last = false, open = false, confirming = false, canSwipe = false, parts = null } = {}) {
    const kind = kindOf(m);
    const body = (parts || partsOf(m, cast, { streaming })).map(p => p.html).join('');
    const foot = `<div class="dwe-msg-foot">${footHtml({ i, kind, last, open, confirming, canSwipe, versions: versionsOf(m) })}</div>`;
    const at = `data-i="${Number(i)}"`;
    if (kind === 'own') {
        const look = ownLook(m, cast);
        const picture = look.picture ? `<img class="dwe-say-pic" src="${esc(look.picture)}" alt="" decoding="async">` : `<span class="dwe-say-pic dwe-say-initial" aria-hidden="true">${esc(look.initial)}</span>`;
        return `<article class="dwe-msg dwe-msg-own${look.fill ? ' dwe-say-filled' : ''}" ${at} style="${esc(`--dwe-char:${look.color}${look.fill ? `;--dwe-fill:${look.fill};--dwe-ink:${look.ink}` : ''}`)}">
            <div class="dwe-own"><div class="dwe-say-main"><span class="dwe-say-name">${esc(look.name)}</span><div class="dwe-bubble dwe-msg-body">${body}</div></div>${picture}</div>${foot}</article>`;
    }
    const thoughts = thoughtsOf(m);
    const note = kind === 'note' ? '<span class="dwe-note-tag">Not sent to the AI</span>' : '';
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

const MARKING_CHOICES = [
    ['names', 'By name', 'The narrator names each speaker and their mood. Bubbles are exact, and mood pictures show.'],
    ['colours', 'By colour, as in DES', 'The narrator colours each speaker\'s lines. A speaker is matched to their Workshop dialogue colour; someone new has no name on their bubble until the Workshop knows them.'],
];

export function optionsHtml(marking) {
    const choices = MARKING_CHOICES.map(([value, label, about]) => `<label class="dwe-check dwe-opening"><input type="radio" name="marking" value="${value}" data-action="chapter-marking"${marking === value ? ' checked' : ''}>
        <span><strong>${label}</strong><span class="dwe-item-meta">${esc(about)}</span></span></label>`).join('');
    return `<fieldset class="dwe-fieldset"><legend>How replies mark who is speaking</legend><div class="dwe-checks dwe-openings">${choices}</div>
        <p class="dwe-item-meta">Used from the next reply on. Messages already written keep their marks and still show.</p></fieldset>`;
}

/**
 * The frame the messages sit in.
 * @param {object} play  the chapter in play (src/play.js): { world, campaign, story, chapter, players, marking }
 * @param {object} [opt]
 * @param {string} [opt.draft]  what was in the message box last time
 */
export function chapterFrame(play, { draft = '' } = {}) {
    const { world, campaign, story, chapter, players } = play;
    const number = story.chapters.findIndex(c => c.id === chapter.id) + 1;
    const title = chapter.title || `Chapter ${number || 1}`;
    const storyRoute = { level: 'story', worldId: world.id, campaignId: campaign.id, storyId: story.id };
    const crumb = (label, to) => `<button type="button" class="dwe-crumb" data-action="go" data-route="${esc(JSON.stringify(to))}">${esc(label)}</button>`;
    const sep = '<span class="dwe-crumb-sep" aria-hidden="true">›</span>';
    const names = players.map(p => p.name).filter(Boolean);
    const as = names.length ? (names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`) : '';
    return `<div class="dwe-chapter">
        <header class="dwe-ch-head">
            <button type="button" class="dwe-ch-back" data-action="go" data-route="${esc(JSON.stringify(storyRoute))}" aria-label="Back to the story" title="Back to the story">‹</button>
            <div class="dwe-ch-titles">
                <h1 class="dwe-ch-title">${esc(title)}</h1>
                <nav class="dwe-ch-where" aria-label="Where you are">${crumb(displayName(world, 'Untitled world'), { level: 'world', worldId: world.id })}${sep}${crumb(displayName(campaign, 'Untitled campaign'), { level: 'campaign', worldId: world.id, campaignId: campaign.id })}${sep}${crumb(displayName(story, 'Untitled story'), storyRoute)}</nav>
            </div>
            <button type="button" class="dwe-ch-menu" data-action="chapter-options" aria-expanded="false" aria-label="Chapter options" title="Chapter options">⋯</button>
            <button type="button" class="dwe-close" data-action="close" title="Back to SillyTavern" aria-label="Back to SillyTavern">✕</button>
        </header>
        <div class="dwe-ch-options" hidden>${optionsHtml(play.marking)}</div>
        <div class="dwe-ch-main">
            <div class="dwe-ch-scroll" tabindex="-1">
                <div class="dwe-ch-list" role="log" aria-label="The chapter so far" aria-live="off">
                    <button type="button" class="dwe-add dwe-ch-earlier" data-action="chapter-earlier" hidden>Show earlier messages</button>
                    <p class="dwe-empty dwe-ch-none" hidden>Nothing has been written yet. Send the first message, or send an empty one to let the narrator begin.</p>
                    <div class="dwe-ch-messages"></div>
                    <div class="dwe-ch-sending"></div>
                    <div class="dwe-ch-waiting" hidden>${TYPING}</div>
                </div>
            </div>
            <button type="button" class="dwe-btn dwe-ch-latest" data-action="chapter-latest" hidden>↓ Latest</button>
        </div>
        <p class="dwe-error dwe-ch-error" role="alert" hidden></p>
        <form class="dwe-ch-compose" data-action="chapter-send">
            <textarea class="dwe-input dwe-ch-box" name="text" rows="1" maxlength="20000" autocomplete="off" aria-label="Your message" placeholder="${esc(as ? `Write as ${as}` : 'Write your message')}">${esc(draft)}</textarea>
            <button type="submit" class="dwe-btn dwe-btn-main dwe-ch-send">Send</button>
            <button type="button" class="dwe-btn dwe-btn-danger dwe-ch-stop" data-action="chapter-stop" hidden>Stop</button>
        </form>
    </div>`;
}
