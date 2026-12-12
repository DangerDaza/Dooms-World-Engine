/**
 * The "Make this chat a chapter" screen: which story the chapter goes in,
 * its name, and who plays it. Pure: data in, markup out; the buttons are
 * src/adoptActions.js's.
 *
 * route: { level: 'adopt-chat' }
 * state: { source, groups, library, draft, busy, error } (src/adoptActions.js `view`)
 */

import { esc } from './html.js';
import { chapterName, displayName } from './model.js';
import { plural } from './words.js';
import { placeValue, findPlace, parsePlace } from './adoptChat.js';

export const ADOPT_LEVEL = 'adopt-chat';

/** What the chat is, in a line: "Tavern night" with Mara, 212 messages. */
export function sourceLine(source) {
    const name = source.name ? `"${source.name}"` : 'The open chat';
    const who = source.who ? ` with ${source.who}` : '';
    return `${name}${who}, ${plural(source.count, 'message')}`;
}

function placePicker(groups, picked) {
    const options = groups.map(g => `<optgroup label="${esc(g.label)}">${g.stories.map((s) => {
        const value = placeValue({ ...g, storyId: s.storyId });
        return `<option value="${esc(value)}"${value === picked ? ' selected' : ''}>${esc(`${g.label} \u203A ${s.name}`)} (${esc(plural(s.chapters, 'chapter'))})</option>`;
    }).join('')}</optgroup>`).join('');
    return `<label class="dwe-field"><span>Put it in this story</span><select class="dwe-input" name="place" data-action="adopt-place">${options}</select></label>`;
}

/** What making it a chapter there does to the campaign's open chapter, said before it happens. */
function closesLine(found) {
    const open = found && found.story.open;
    if (!open) return '';
    const where = open.story.id === found.story.storyId ? '' : ` in the story "${esc(displayName(open.story, 'Untitled story'))}"`;
    return `<p class="dwe-toc-note">This finishes "${esc(chapterName(open.chapter, open.number))}"${where}, the chapter open in this campaign now. It stays in its list to read.</p>`;
}

/**
 * @param {object} state
 * @param {object} parts  { header, errorLine } from src/screens.js
 */
export function renderAdopt(state, { header, errorLine }) {
    const s = state || {};
    const top = (sub) => header('Make this chat a chapter', sub, '');
    const back = '<div class="dwe-actions"><button type="button" class="dwe-btn" data-action="adopt-cancel">Back to SillyTavern</button></div>';
    const ui = { error: s.error || '' };
    if (!s.source) {
        return `${top('')}<main class="dwe-body">${errorLine(ui)}<p class="dwe-empty">No SillyTavern chat is open to make into a chapter. Open the chat in SillyTavern, then pick "Make this chat a chapter" from the D button. A chat that is a chapter already can't be made one again.</p>${back}</main>`;
    }
    const sub = sourceLine(s.source);
    if (!s.groups || !s.library) return `${top(sub)}<main class="dwe-body">${errorLine(ui) || '<p class="dwe-empty">Loading worlds and characters…</p>'}</main>`;
    if (!s.groups.length) {
        return `${top(sub)}<main class="dwe-body">${errorLine(ui)}<p class="dwe-empty">There is no story to put it in yet. Make a world, a campaign in it and a story in that campaign, then come back here from the D button.</p>
            <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${esc(JSON.stringify({ level: 'worlds' }))}">Go to Worlds</button><button type="button" class="dwe-btn" data-action="adopt-cancel">Back to SillyTavern</button></div></main>`;
    }
    const players = s.library.characters.filter(c => c.kind === 'player');
    if (!players.length) {
        return `${top(sub)}<main class="dwe-body">${errorLine(ui)}<p class="dwe-empty">A chapter needs at least one player character. Make one in the Characters tab and set its kind to "Player character", then come back here from the D button.</p>
            <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${esc(JSON.stringify({ level: 'characters' }))}">Go to Characters</button><button type="button" class="dwe-btn" data-action="adopt-cancel">Back to SillyTavern</button></div></main>`;
    }
    const first = s.groups[0];
    const d = { place: placeValue({ ...first, storyId: first.stories[0].storyId }), title: '', players: players.length === 1 ? [players[0].id] : [], ...(s.draft || {}) };
    const found = findPlace(s.groups, parsePlace(d.place)) || findPlace(s.groups, parsePlace(placeValue({ ...first, storyId: first.stories[0].storyId })));
    const picked = placeValue({ ...found.group, storyId: found.story.storyId });
    const on = (yes) => (yes ? ' checked' : '');
    const pick = players.map(c => `<label class="dwe-check"><input type="checkbox" name="players" value="${esc(c.id)}"${on(d.players.includes(c.id))}> ${esc(c.name || 'Unnamed')}</label>`).join('');
    return `${top(sub)}<main class="dwe-body">
        <form class="dwe-start dwe-sheet dwe-adopt" data-action="adopt-save">${errorLine(ui)}
            <p class="dwe-item-meta">The chapter gets a copy of all ${esc(plural(s.source.count, 'message'))}, swipes included, and opens in Cast Chat. Your chat in SillyTavern is left exactly as it is.</p>
            ${placePicker(s.groups, picked)}
            ${closesLine(found)}
            <label class="dwe-field"><span>Chapter title</span><input class="dwe-input" name="title" maxlength="80" placeholder="Chapter ${found.story.chapters + 1}" value="${esc(d.title)}"></label>
            <fieldset class="dwe-fieldset"><legend>Who is playing</legend><div class="dwe-checks">${pick}</div></fieldset>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main"${s.busy ? ' disabled' : ''}>Make it a chapter</button><button type="button" class="dwe-btn" data-action="adopt-cancel">Cancel</button>
            ${s.busy ? '<span class="dwe-item-meta" role="status">Copying the chat…</span>' : ''}</div>
        </form></main>`;
}
