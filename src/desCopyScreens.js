/**
 * The "Copy from DES" screen (route `des-copy`): what Doom's Enhancement
 * Suite (DES) holds, where each part of it would go, and one button that
 * copies it. Pure markup: the state src/desCopyActions.js keeps in, HTML
 * out.
 *
 * state: { status: 'looking' | 'none' | 'ready' | 'running' | 'done' | 'failed', plan, progress, result, error }
 * (`plan` is src/desCopyPlan.js's, `result` what src/desCopyRun.js answered).
 */

import { esc } from './html.js';
import { plural } from './words.js';

export const DES_COPY_LEVEL = 'des-copy';
export const DES_COPY_ROUTE = Object.freeze({ level: DES_COPY_LEVEL });

const routeAttr = (route) => esc(JSON.stringify(route));
const list = (lines) => { const kept = lines.filter(Boolean); return kept.length ? `<ul class="dwe-plain">${kept.map(l => `<li>${l}</li>`).join('')}</ul>` : ''; };
const words = (parts) => { const p = parts.filter(Boolean); return p.length <= 1 ? p.join('') : `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}`; };

/** A choice of places, the grouped ones under their group's name. */
function select(name, options, chosen) {
    const out = [];
    let group = null;
    for (const o of options) {
        if ((o.group || '') !== (group || '')) { if (group) out.push('</optgroup>'); group = o.group || null; if (group) out.push(`<optgroup label="${esc(group)}">`); }
        out.push(`<option value="${esc(o.value)}"${o.value === chosen ? ' selected' : ''}>${esc(o.label)}</option>`);
    }
    if (group) out.push('</optgroup>');
    return `<select class="dwe-input" name="${esc(name)}" data-action="des-copy-option">${out.join('')}</select>`;
}

function charactersBlock(c) {
    if (!c) return '<p class="dwe-item-meta">DES has no Workshop characters in this SillyTavern.</p>';
    const settled = c.already - c.pending;
    return `<p>Found ${esc(plural(c.total, 'character'))} in DES.</p>${list([
        c.fresh ? `${esc(plural(c.fresh, 'is', 'are'))} new: ${esc(plural(c.players, 'player character'))} and ${esc(plural(c.npcs, 'NPC'))}. They come with their portraits, mood pictures, voice and stats.` : '',
        c.pending ? `${esc(plural(c.pending, 'is', 'are'))} here but still waiting for pictures.` : '',
        settled > 0 ? `${esc(plural(settled, 'is', 'are'))} already here and will be left as ${settled === 1 ? 'it is' : 'they are'}.` : '',
        c.versions ? `${esc(plural(c.versions, 'campaign version'))} will be added, each for the campaign its DES campaign goes to below.` : '',
        c.waiting > c.versions ? `${esc(plural(c.waiting - c.versions, 'campaign version'))} will wait, because ${c.waiting - c.versions === 1 ? 'its' : 'their'} campaign is being left in DES or the character already has a version there.` : '',
        c.colours ? `${esc(plural(c.colours, 'of those here has', 'of those here have'))} no dialogue colour yet and will get the one from the chat that is open.` : '',
        c.loras ? `${esc(plural(c.loras, 'of those here has', 'of those here have'))} no LoRAs yet and will get the ones DES kept for ${c.loras === 1 ? 'them' : 'each'}.` : '',
    ])}`;
}

function campaignRow(c) {
    const holds = words([c.stories ? plural(c.stories, 'story', 'stories') : '', c.books.length ? plural(c.books.length, 'lorebook') : '', c.versions ? plural(c.versions, 'character version') : '']) || 'nothing in it';
    return `<li class="dwe-import-link"><label class="dwe-field"><span>${esc(c.name)}: ${esc(holds)}</span>${select(`campaign:${c.id}`, c.options, c.target)}</label></li>`;
}

const CHAPTER_SAYS = {
    here: 'already here',
    named: 'already here, as the chapter of the same name',
    left: 'left in DES',
};

function chapterLine(ch) {
    if (ch.what === 'empty') return '';
    let says = CHAPTER_SAYS[ch.what] || '';
    if (ch.what === 'new') says = ch.chat ? (ch.open ? 'will be copied, and stays open to play' : 'will be copied as a finished chapter') : 'will come as a finished chapter with its title and record only: DES no longer has its chat';
    return `${esc(ch.title)} <span class="dwe-item-meta">${esc(says)}</span>`;
}

function storyRow(s) {
    const scenes = s.chapters.filter(c => c.what !== 'empty').length;
    const carried = words([s.state.items ? plural(s.state.items, 'item') : '', s.state.quests ? plural(s.state.quests, 'quest') : '', s.state.canon ? plural(s.state.canon, 'canon entry', 'canon entries') : '', s.state.recaps ? plural(s.state.recaps, 'scene record') : '']);
    let carriedLine = '';
    if (carried && s.to.kind !== 'none') carriedLine = s.state.due ? `It also carries ${carried}. They are copied once, into ${s.to.storyId ? `"${s.to.storyName}"` : 'the new story'}.` : `What it carried (${carried}) was copied before and is not copied again.`;
    const into = s.to.kind === 'none' ? '' : `<p class="dwe-item-meta">${esc(s.to.storyId ? `Goes on in the story "${s.to.storyName}" in ${s.to.where}.` : `Becomes a new story in ${s.to.where}.`)}</p>`;
    return `<li class="dwe-import-link"><label class="dwe-field"><span>${esc(s.name)}: ${esc(plural(scenes, 'scene'))}</span>${select(`story:${s.key}`, s.options, s.target)}</label>
        ${into}${list(s.chapters.map(chapterLine))}${carriedLine ? `<p class="dwe-item-meta">${esc(carriedLine)}</p>` : ''}</li>`;
}

function loreBlock(lore) {
    if (!lore.wanted.length) return '<p class="dwe-item-meta">DES uses no lorebooks for anything being copied.</p>';
    return list([
        lore.here ? `The ${esc(plural(lore.here, 'lorebook'))} DES uses ${lore.here === 1 ? 'is' : 'are'} SillyTavern's own, and Dooms World Engine uses SillyTavern's books as they are, so nothing is copied. ${lore.here === 1 ? 'It is' : 'They are'} attached where DES had ${lore.here === 1 ? 'it' : 'them'}: a campaign's to the campaign, a character's to the character, and the ones DES had on everywhere to the world.` : '',
        lore.attach ? `${esc(plural(lore.attach, 'book'))} will be attached to the campaign DES had ${lore.attach === 1 ? 'it' : 'them'} on.` : '',
        lore.missing.length ? `${esc(plural(lore.missing.length, 'lorebook'))} DES names can no longer be found in SillyTavern, and ${lore.missing.length === 1 ? 'is' : 'are'} left out: ${esc(lore.missing.join(', '))}.` : '',
    ]);
}

function settingsBlock(s) {
    if (!s.parts.length) return '';
    return `<h2 class="dwe-h2">Settings</h2>
        <label class="dwe-check"><input type="checkbox" name="settings" data-action="des-copy-option"${s.on ? ' checked' : ''}><span>Set ${esc(words(s.parts))} here the way DES had them</span></label>
        <p class="dwe-item-meta">Only settings that have a match here. ${s.copiedAt ? 'They were copied before, so this is off unless you tick it.' : 'Untick it to keep your settings here as they are.'}</p>`;
}

function voicesBlock(v) {
    if (!v || !(v.fresh.length + v.here)) return '';
    const names = v.fresh.map(x => x.label).filter(Boolean);
    return `<h2 class="dwe-h2">Voices</h2>
        ${list([
        v.fresh.length ? `${esc(plural(v.fresh.length, 'voice'))} you designed or cloned with Google in DES will be listed here, so any character can be given one on their Voice tab${names.length ? `: ${esc(names.slice(0, 12).join(', '))}${names.length > 12 ? ' and more' : ''}` : ''}.` : '',
        v.here ? `${esc(plural(v.here, 'is', 'are'))} already listed here.` : '',
    ])}
        <p class="dwe-item-meta">Only each voice's name and its id with Google are copied. The voice itself stays with Google, in the project of the key DES made it with, so it plays here while SillyTavern holds that key. Settings, under Reading aloud, can hand SillyTavern that key.</p>`;
}

function keptBlock(k) {
    if (!(k.worlds + k.maps + k.news)) return '';
    return `<h2 class="dwe-h2">Kept for later</h2>
        <p class="dwe-item-meta">Maps, places, clocks, a world's cast and its news have no home in Dooms World Engine yet. They are saved untouched in one file of its own, so those features can fill from it when they are built, even if DES is gone by then.${k.savedAt ? ' It is saved again on every copy.' : ''}</p>`;
}

function review(state) {
    const plan = state.plan;
    const c = plan.counts;
    const doing = words([
        c.characters ? plural(c.characters, 'character') : '',
        c.versions ? plural(c.versions, 'campaign version') : '',
        c.worlds ? plural(c.worlds, 'new world') : '',
        c.campaigns ? plural(c.campaigns, 'new campaign') : '',
        c.chapters ? plural(c.chapters, 'chapter') : '',
        c.attach ? `${plural(c.attach, 'lorebook')} to attach` : '',
        c.voices ? plural(c.voices, 'voice') : '',
    ]);
    const button = plan.anything
        ? `<button type="submit" class="dwe-btn dwe-btn-main">${c.chaptersHere || (plan.characters && plan.characters.already) ? 'Copy what is not here yet' : 'Copy from DES'}</button>`
        : '<span class="dwe-saved">Everything from DES is already here.</span>';
    return `<form class="dwe-sheet dwe-descopy" data-action="des-copy-run">
        <p>This copies. Nothing in DES is changed or removed, and nothing you have here is written over. It can be run again whenever you like: what is already here is skipped.</p>
        <h2 class="dwe-h2">Characters</h2>${charactersBlock(plan.characters)}
        ${plan.campaigns.length ? `<section class="dwe-vimport"><h2 class="dwe-h2">Campaigns</h2>
            <p class="dwe-item-meta">In DES a campaign stands beside its world. Here a world holds its campaigns, so each DES campaign needs a place: a campaign you already have, or a new one in a world.</p>
            <ul class="dwe-import-links">${plan.campaigns.map(campaignRow).join('')}</ul></section>` : ''}
        ${plan.stories.length ? `<section class="dwe-vimport"><h2 class="dwe-h2">Stories and chapters</h2>
            <p class="dwe-item-meta">A DES story becomes a story and each of its scenes a chapter, with the chat copied in. The tracker blocks DES had the narrator write are left out of the copy; the DES chat itself is not touched.</p>
            <ul class="dwe-import-links">${plan.stories.map(storyRow).join('')}</ul></section>` : '<p class="dwe-item-meta">DES has no worlds with stories in this SillyTavern.</p>'}
        <h2 class="dwe-h2">Lorebooks</h2>${loreBlock(plan.lore)}
        ${voicesBlock(plan.voices)}
        ${settingsBlock(plan.settings)}
        ${keptBlock(plan.kept)}
        ${state.status === 'failed' ? `<p class="dwe-error" role="alert">${esc(state.error || 'The copy stopped before it finished.')} Nothing was lost, and what was copied is kept. Run it again to carry on.</p>` : ''}
        <div class="dwe-actions dwe-import-go">${button}${plan.anything && doing ? `<span class="dwe-item-meta">${esc(doing)}</span>` : ''}</div>
    </form>`;
}

const STEP = { kept: 'saving what has no home here yet', campaigns: 'campaigns', characters: 'characters and their pictures', chapters: 'chats', carried: 'items, quests and canon' };

function running(state) {
    const p = state.progress || { done: 0, total: 0, what: '', name: '' };
    const what = STEP[p.what] || '';
    return `<p class="dwe-import-progress" role="status">Copying${what ? ` ${esc(what)}` : ''}: ${Math.min(p.done + 1, Math.max(1, p.total))} of ${Math.max(1, p.total)}${p.name ? ` (${esc(p.name)})` : ''}…</p>
        <progress class="dwe-progress" max="${Math.max(1, p.total)}" value="${p.done}"></progress>
        <p class="dwe-item-meta">Keep this screen open until it finishes. If it is cut short, run it again and it carries on where it stopped.</p>`;
}

function done(state) {
    const r = state.result;
    const ch = r.characters;
    const nothing = !(r.worlds + r.campaigns + r.stories + r.chapters + r.attached + r.items + r.quests + r.canon + r.facts + r.history + r.settings.length + r.marked + (r.voices || 0)) && !(ch && (ch.added + ch.versions + ch.pictures + ch.expressions + ch.colours + (ch.loras || 0)));
    return `<p class="dwe-import-progress" role="status">${nothing ? 'Done. Everything from DES was already here.' : 'Done. DES is as it was, and this is here now:'}</p>
        ${list([
        ch && ch.added + ch.versions ? `${esc(words([ch.added ? plural(ch.added, 'character') : '', ch.versions ? plural(ch.versions, 'campaign version') : '']))}, with ${esc(plural(ch.pictures, 'portrait'))} and ${esc(plural(ch.expressions, 'mood picture'))}` : (ch && ch.pictures + ch.expressions ? `${esc(plural(ch.pictures + ch.expressions, 'picture'))} that were still owed` : ''),
        ch && ch.colours ? `${esc(plural(ch.colours, 'dialogue colour'))} filled in` : '',
        ch && ch.loras ? `LoRAs filled in for ${esc(plural(ch.loras, 'character'))}` : '',
        r.worlds + r.campaigns ? esc(words([r.worlds ? plural(r.worlds, 'new world') : '', r.campaigns ? plural(r.campaigns, 'new campaign') : ''])) : '',
        r.chapters ? `${esc(plural(r.chapters, 'chapter'))}${r.stories ? ` in ${esc(plural(r.stories, 'new story', 'new stories'))}` : ''}, each chat a new file of its own` : '',
        r.marked ? `${esc(plural(r.marked, 'chapter'))} you already had ${r.marked === 1 ? 'is' : 'are'} now known as ${r.marked === 1 ? 'its' : 'their'} DES scene, so ${r.marked === 1 ? 'it is' : 'they are'} never copied twice` : '',
        r.attached ? `SillyTavern's lorebooks attached in ${esc(plural(r.attached, 'place'))}, where DES had them` : '',
        r.items ? `${esc(plural(r.items, 'kind', 'kinds'))} of item in the packs and the stash` : '',
        r.quests ? esc(plural(r.quests, 'quest')) : '',
        r.canon + r.history ? `${esc(words([r.canon ? plural(r.canon, 'canon entry', 'canon entries') : '', r.history ? plural(r.history, 'line') + ' of history' : '']))} in the stories' Canon lorebooks` : '',
        r.facts ? `${esc(plural(r.facts, 'fact'))} filed with the characters they are about` : '',
        r.voices ? `${esc(plural(r.voices, 'voice'))} you made with Google, listed on every character's Voice tab` : '',
        r.settings.length ? 'the settings that match' : '',
        r.kept ? 'maps, places, clocks and news, saved untouched for later' : '',
    ])}
        ${r.noChat ? `<p class="dwe-item-meta">${esc(plural(r.noChat, 'chapter'))} came in without a chat, because DES no longer has ${r.noChat === 1 ? 'it' : 'them'}.</p>` : ''}
        ${r.itemsLeft.length ? `<p class="dwe-error">There was no room for: ${esc(r.itemsLeft.join(', '))}. Give the packs more boxes in Settings, then add ${r.itemsLeft.length === 1 ? 'it' : 'them'} by hand.</p>` : ''}
        ${r.missedBooks.length ? `<p class="dwe-error">SillyTavern has no lorebook of these names any more, so they were not attached: ${esc(r.missedBooks.join(', '))}.</p>` : ''}
        ${ch && ch.missed.length ? `<p class="dwe-error">Some pictures could not be copied for: ${esc(ch.missed.join(', '))}. Everything else about them came across; run the copy again to try those pictures once more.</p>` : ''}
        <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="go" data-route="${routeAttr({ level: 'worlds' })}">See your worlds</button><button type="button" class="dwe-btn" data-action="go" data-route="${routeAttr({ level: 'characters' })}">See the characters</button><button type="button" class="dwe-btn" data-action="des-copy-again">Look again</button></div>`;
}

export function renderDesCopy(state, ui, { header, errorLine, crumbs }) {
    const s = state || { status: 'looking' };
    let body = '';
    if (s.status === 'looking') body = '<p class="dwe-empty" role="status">Looking at what DES holds…</p>';
    else if (s.status === 'none') body = '<p class="dwe-empty">Doom\'s Enhancement Suite was not found in this SillyTavern. DES and Dooms World Engine have to be installed in the same SillyTavern for a copy.</p><div class="dwe-actions"><button type="button" class="dwe-btn" data-action="des-copy-again">Look again</button></div>';
    else if (s.status === 'error') body = `<p class="dwe-error" role="alert">${esc(s.error || 'DES could not be looked at.')}</p><div class="dwe-actions"><button type="button" class="dwe-btn" data-action="des-copy-again">Try again</button></div>`;
    else if (s.status === 'running') body = running(s);
    else if (s.status === 'done') body = done(s);
    else body = review(s);
    return `${header('Copy from DES', 'Copies your characters, campaigns, stories and their chats, items, quests and settings from Doom\'s Enhancement Suite, and attaches the lorebooks DES used. Nothing in DES is changed.', crumbs([{ label: 'Worlds', to: { level: 'worlds' } }, { label: 'Copy from DES' }]))}
        <main class="dwe-body">${errorLine(ui || {})}${body}
        ${s.status === 'ready' || s.status === 'failed' || s.status === 'none' ? `<h2 class="dwe-h2">What comes across</h2>
        ${list([
        'Workshop characters: name, aliases, pronouns, description, appearance, LoRAs, colours, voice and stats, the portrait and every mood picture, and each campaign\'s own version of them. Example lines become quotes on the Personality tab.',
        'Campaigns, stories and scenes, as campaigns, stories and chapters, with every chat copied into a new file.',
        'The lorebooks DES uses, attached where DES had them. They are SillyTavern\'s own books, so they are attached, not copied.',
        'What each story carried: the pack and the shared pouch as Items, its quests, and its canon ledger and scene records in the story\'s Canon lorebook.',
        'Relationships, kept as DES had them until a memory pass writes newer ones.',
    ])}
        <p class="dwe-item-meta">Left behind: knives, LoRAs, linked personas and "played on these cards".</p>
        <p class="dwe-item-meta">DES keeps dialogue colours with each chat. Open a chat that has those characters before copying; running it again from another chat fills in colours still missing and changes nothing else.</p>` : ''}</main>`;
}
