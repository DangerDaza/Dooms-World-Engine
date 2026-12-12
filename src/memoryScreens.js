/**
 * Memory's screens, as HTML strings. Pure: data in, markup out.
 *
 *   memoryBlock            the "Memory" section of Settings: on or off, how often, "Update now"
 *   renderMemoryReview     what the latest passes noted in the open chapter, to fix or delete (route `memory-review`)
 *   renderCharacterMemory  a character's Memory tab in the Workshop: their past and how they stand with others, a part for each campaign
 *
 * `state` is what src/memoryActions.js keeps:
 *   { view, passes, here, ui: { fixing, asking, error }, tab: { id, memory, loading, failed, editing, asking, adding, campaigns } }
 * Buttons carry data-action `mem-…`; src/memoryActions.js handles them.
 */

import { esc } from './html.js';
import { plural, when } from './words.js';
import { displayName } from './model.js';
import { MAX_FACT, MAX_NOW, importedStanding } from './memory.js';
import { MIN_EVERY, MAX_EVERY, MAX_READ } from './memoryPass.js';
import { summaryOf } from './memoryRun.js';

/** The route of the screen that shows what memory noted in a chapter. */
export const MEMORY_REVIEW = 'memory-review';

const routeAttr = (route) => esc(JSON.stringify(route));

/** How long ago, to the minute for the first day. */
export function ago(ms, now) {
    if (!ms) return '';
    const minutes = Math.floor((now - ms) / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return plural(minutes, 'minute') + ' ago';
    if (minutes < 24 * 60) return plural(Math.floor(minutes / 60), 'hour') + ' ago';
    return when(ms, now);
}

/** How the last pass went, in a sentence; '' when there was none. */
function lastLine(last, now) {
    if (!last) return '';
    const at = ago(last.at, now);
    if (!last.ok) return `The last update (${at}) did not finish: ${last.why}.`;
    return last.counts.all ? `Last update ${at}: noted ${summaryOf(last.counts)}.` : `Last update ${at}: nothing new to note.`;
}

/** How memory stands now, in a sentence or two. */
export function statusLine(view, now = Date.now()) {
    if (view.running) return 'Reading the latest messages now…';
    const last = lastLine(view.last, now);
    if (!view.chapter) {
        return view.on
            ? 'On. It works while a chapter is open, and notes nothing in SillyTavern\'s other chats.'
            : 'Switched off. Nothing new is noted. What is already in the Canon lorebooks and with your characters stays, and is still told to the AI.';
    }
    if (!view.on) return `Switched off. Nothing new is noted by itself, but "Update now" still works.${last ? ` ${last}` : ''}`;
    const next = view.left > 0 ? `The next update comes after ${plural(view.left, 'more message')}.` : 'The next update comes when the next reply is finished.';
    return `On. ${next}${last ? ` ${last}` : ''}`;
}

/**
 * Settings' "Memory" section. Nothing when there is no memory here.
 * @param {object|null} state  src/memoryActions.js state(): its `view` is src/memoryRun.js view()
 *        ({ on, every, read, running, last, chapter, left }), and `here` the open chapter's ids, or null
 */
export function memoryBlock(state, now = Date.now()) {
    const view = state && state.view;
    if (!view) return '';
    const ui = state.ui || {};
    const here = state.here;
    const good = view.on && !(view.last && !view.last.ok);
    const review = here ? `<button type="button" class="dwe-btn" data-action="go" data-route="${routeAttr({ level: MEMORY_REVIEW, ...here })}">Look over what it noted</button>` : '';
    const run = view.chapter ? `<button type="button" class="dwe-btn" data-action="mem-run"${view.running ? ' disabled' : ''}>${view.running ? 'Updating…' : 'Update now'}</button>` : '';
    return `<section class="dwe-setting dwe-mem-setting">
        <h2 class="dwe-h2">Memory</h2>
        <p class="dwe-setting-about">While a chapter is played, the latest messages are read every so often and what they established is noted. The story's history and its facts go into the story's Canon lorebook. Lasting facts about your Workshop characters, and how they stand with each other, are kept with each character and told to the AI when they are in the scene. Each update is one extra request to your AI.</p>
        <p class="dwe-setting-status${good ? ' dwe-setting-good' : ''}" role="status">${esc(statusLine(view, now))}</p>
        ${ui.error ? `<p class="dwe-error" role="alert">${esc(ui.error)}</p>` : ''}
        <form class="dwe-mem-pace" data-action="mem-pace-save">
            <label class="dwe-field"><span>Update after every</span><span class="dwe-mem-number"><input class="dwe-input" type="number" name="every" min="${MIN_EVERY}" max="${MAX_EVERY}" step="1" value="${view.every}" inputmode="numeric" required> messages</span></label>
            <label class="dwe-field"><span>and read the last</span><span class="dwe-mem-number"><input class="dwe-input" type="number" name="read" min="${MIN_EVERY}" max="${MAX_READ}" step="1" value="${view.read}" inputmode="numeric" required> messages</span></label>
            <button type="submit" class="dwe-btn">Save</button>${ui.saved ? '<span class="dwe-saved" role="status">Saved</span>' : ''}
        </form>
        <div class="dwe-actions"><button type="button" class="dwe-btn" data-action="mem-toggle">${view.on ? 'Switch off' : 'Switch on'}</button>${run}${review}</div>
    </section>`;
}

// ─── Looking over what was noted ───────────────────────────────────────────

const GROUPS = [
    ['history', 'History', 'What happened, added to this chapter\'s history in the Canon lorebook.'],
    ['canon', 'Canon', 'Entries in the Canon lorebook, told when their names come up.'],
    ['fact', 'Character facts', 'Kept with the character, on their Memory tab in the Workshop.'],
    ['relationship', 'Relationships', 'Kept with the first character named, on their Memory tab.'],
];
const groupOf = (item) => (item.kind === 'standing' || item.kind === 'between' ? 'relationship' : item.kind);

/** What an item is about, said in front of its words. */
function aboutOf(item) {
    if (item.kind === 'canon') return item.name;
    if (item.kind === 'fact') return item.who;
    if (item.kind === 'standing') return `${item.who || 'Someone'} with ${item.whom || 'someone'}, now`;
    if (item.kind === 'between') return `${item.who || 'Someone'} and ${item.whom || 'someone'}`;
    return '';
}

/** Whether taking an item out puts something older back in its place. */
const putsBack = (item) => (item.kind === 'canon' || item.kind === 'standing') && !!item.before;
const maxOf = (item) => (item.kind === 'standing' ? MAX_NOW : item.kind === 'fact' || item.kind === 'between' ? MAX_FACT : 1200);

function reviewItem(item, ui) {
    const about = aboutOf(item);
    const head = about ? `<strong class="dwe-mem-about">${esc(about)}</strong> ` : '';
    if (item.state === 'removed') {
        return `<li class="dwe-mem-item dwe-mem-gone"><div class="dwe-mem-text">${head}<s>${esc(item.text)}</s> <span class="dwe-mem-tag">${putsBack(item) ? 'Put back as it was' : 'Deleted'}</span></div></li>`;
    }
    if (ui.fixing === item.id) {
        return `<li class="dwe-mem-item"><form class="dwe-mem-form" data-action="mem-fix-save" data-id="${esc(item.id)}">
            <label class="dwe-field"><span>${esc(about || 'What happened')}</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="text" rows="3" maxlength="${maxOf(item)}" autofocus required>${esc(item.text)}</textarea></label>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><button type="button" class="dwe-btn" data-action="mem-fix-cancel">Cancel</button></div>
        </form></li>`;
    }
    const before = putsBack(item) ? `<details class="dwe-more dwe-mem-before"><summary>What it said before</summary><p>${esc(item.before)}</p></details>` : '';
    const tools = ui.asking === item.id
        ? `<span class="dwe-confirm">${putsBack(item) ? 'Put back what it said before this update?' : 'Delete this from memory?'}</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="mem-drop-yes" data-id="${esc(item.id)}">${putsBack(item) ? 'Put it back' : 'Delete'}</button>
           <button type="button" class="dwe-btn" data-action="mem-drop-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="mem-fix-open" data-id="${esc(item.id)}">Fix</button>
           <button type="button" class="dwe-btn" data-action="mem-drop-ask" data-id="${esc(item.id)}">${putsBack(item) ? 'Undo' : 'Delete'}</button>`;
    return `<li class="dwe-mem-item"><div class="dwe-mem-text">${head}${esc(item.text)}${item.state === 'changed' ? ' <span class="dwe-mem-tag">Fixed</span>' : ''}${before}</div><span class="dwe-item-tools">${tools}</span></li>`;
}

function reviewPass(pass, ui, now) {
    const groups = GROUPS.map(([id, label, where]) => {
        const items = pass.items.filter(i => groupOf(i) === id);
        return items.length ? `<h3 class="dwe-mem-kind">${label}</h3><p class="dwe-item-meta dwe-mem-where">${where}</p><ul class="dwe-mem-items">${items.map(i => reviewItem(i, ui)).join('')}</ul>` : '';
    }).join('');
    const read = pass.from && pass.to ? (pass.from === pass.to ? `Message ${pass.to}` : `Messages ${pass.from} to ${pass.to}`) : 'An update';
    return `<section class="dwe-mem-pass">
        <h2 class="dwe-h2">${read}</h2>
        <p class="dwe-item-meta dwe-mem-when">${esc([ago(pass.at, now), pass.byHand ? 'asked for with "Update now"' : ''].filter(Boolean).join(', '))}</p>
        ${groups}
    </section>`;
}

/**
 * The screen that shows what memory noted in a chapter, newest first.
 * @param {object} where  { world, campaign, story, chapter, number } of the route's chapter (chapter null when it is gone)
 * @param {object} state  src/memoryActions.js state()
 * @param {object} parts  { header, errorLine, crumbs } from src/screens.js
 */
export function renderMemoryReview(route, where, state, { header, errorLine, crumbs }, now = Date.now()) {
    const { world, campaign, story, chapter, number } = where;
    const storyRoute = { level: 'story', worldId: world.id, campaignId: campaign.id, storyId: story.id };
    const chapterRoute = { ...storyRoute, level: 'chapter', chapterId: route.chapterId };
    const title = chapter ? (chapter.title || `Chapter ${number || 1}`) : 'Chapter';
    const trail = crumbs([
        { label: 'Worlds', to: { level: 'worlds' } },
        { label: displayName(world, 'Untitled world'), to: { level: 'world', worldId: world.id } },
        { label: displayName(campaign, 'Untitled campaign'), to: { level: 'campaign', worldId: world.id, campaignId: campaign.id } },
        { label: displayName(story, 'Untitled story'), to: storyRoute },
        { label: title, to: chapter ? chapterRoute : storyRoute },
        { label: 'Memory' },
    ]);
    const head = header('Memory', `What memory noted in "${title}", the newest first. Fix anything that is wrong, or delete it, before it is told to the AI again.`, trail);
    const ui = state.ui || {};
    const error = errorLine({ error: ui.error || '' });
    const view = state.view;
    const mine = !!state.here && state.here.chapterId === route.chapterId && state.here.worldId === route.worldId;
    const back = `<button type="button" class="dwe-btn" data-action="go" data-route="${routeAttr(chapter ? chapterRoute : storyRoute)}">${chapter ? 'Back to the chapter' : 'Back to the story'}</button>`;
    if (!chapter || !view || !mine || !state.passes) {
        const why = !chapter ? 'That chapter is no longer in this story.'
            : chapter.status !== 'open' ? 'This chapter is finished, so memory no longer reads it. What it noted while the chapter was played is in the story\'s Canon lorebook and on the characters\' Memory tabs.'
                : 'This chapter is not the chat SillyTavern has open right now. Open the chapter, then come back here from its ⋯ menu.';
        return `${head}<main class="dwe-body dwe-mem">${error}<p class="dwe-empty">${esc(why)}</p><div class="dwe-actions">${back}</div></main>`;
    }
    const book = state.passes.flatMap(p => p.items).find(i => i.book);
    const lorebook = book ? `<button type="button" class="dwe-btn" data-action="go" data-route="${routeAttr({ level: 'lorebook', bookId: book.book })}">Open the Canon lorebook</button>` : '';
    const top = `<section class="dwe-setting dwe-mem-status">
        <p class="dwe-setting-status" role="status">${esc(statusLine(view, now))}</p>
        <div class="dwe-actions"><button type="button" class="dwe-btn dwe-btn-main" data-action="mem-run"${view.running ? ' disabled' : ''}>${view.running ? 'Updating…' : 'Update now'}</button>${back}${lorebook}</div>
    </section>`;
    const passes = state.passes.length
        ? state.passes.map(p => reviewPass(p, ui, now)).join('')
        : '<p class="dwe-empty">Nothing has been noted in this chapter yet. "Update now" reads the latest messages at once.</p>';
    const kept = state.passes.length ? '<p class="dwe-item-meta dwe-mem-foot">The latest eight updates are kept here to look over. Everything memory has noted stays in the story\'s Canon lorebook and on each character\'s Memory tab, where it can be changed at any time.</p>' : '';
    return `${head}<main class="dwe-body dwe-mem">${error}${top}${passes}${kept}</main>`;
}

// ─── A character's Memory tab ──────────────────────────────────────────────

const partName = (part) => part.label || (part.scope ? 'A campaign that is no longer there' : 'Outside any campaign');
const factMeta = (f, now) => [f.label, when(f.at, now), f.by === 'you' ? 'written by you' : ''].filter(Boolean).join(' · ');

/** One line that can be changed or deleted: a fact, or something that happened between two characters. */
function factRow(f, part, tab, now) {
    const key = `fact:${part.scope}:${f.id}`;
    const data = `data-scope="${esc(part.scope)}" data-id="${esc(f.id)}"`;
    if (tab.editing === key) {
        return `<li class="dwe-mem-item"><form class="dwe-mem-form" data-action="mem-fact-save" ${data}>
            <textarea class="dwe-input dwe-textarea dwe-textarea-short" name="text" rows="3" maxlength="${MAX_FACT}" aria-label="The fact" autofocus required>${esc(f.text)}</textarea>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><button type="button" class="dwe-btn" data-action="mem-edit-cancel">Cancel</button></div>
        </form></li>`;
    }
    const tools = tab.asking === key
        ? `<span class="dwe-confirm">Delete this from memory?</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="mem-fact-delete" ${data}>Delete</button>
           <button type="button" class="dwe-btn" data-action="mem-edit-cancel">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="mem-edit" data-key="${esc(key)}">Change</button>
           <button type="button" class="dwe-btn" data-action="mem-ask" data-key="${esc(key)}">Delete</button>`;
    const meta = factMeta(f, now);
    return `<li class="dwe-mem-item"><div class="dwe-mem-text">${esc(f.text)}${meta ? `<span class="dwe-item-meta dwe-mem-from">${esc(meta)}</span>` : ''}</div><span class="dwe-item-tools">${tools}</span></li>`;
}

/** The form that adds a line: a fact about the character, or something that happened between them and another. */
function addLine(key, action, data, label, placeholder, tab) {
    if (tab.adding !== key) return `<button type="button" class="dwe-add dwe-mem-add" data-action="mem-add" data-key="${esc(key)}">+ ${esc(label)}</button>`;
    return `<form class="dwe-mem-form" data-action="${action}" ${data}>
        <textarea class="dwe-input dwe-textarea dwe-textarea-short" name="text" rows="2" maxlength="${MAX_FACT}" aria-label="${esc(label)}" placeholder="${esc(placeholder)}" autofocus required></textarea>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Add</button><button type="button" class="dwe-btn" data-action="mem-edit-cancel">Cancel</button></div>
    </form>`;
}

function relationBlock(c, rel, part, library, tab, now) {
    const other = library.characters.find(x => x.id === rel.to) || null;
    const name = other ? (other.name || 'Unnamed') : 'Someone no longer in the Workshop';
    const key = `rel:${part.scope}:${rel.to}`;
    const data = `data-scope="${esc(part.scope)}" data-to="${esc(rel.to)}"`;
    const old = !rel.now && other ? importedStanding(c, other) : '';
    let standing;
    if (tab.editing === key) {
        standing = `<form class="dwe-mem-form" data-action="mem-standing-save" ${data}>
            <label class="dwe-field"><span>How ${esc(c.name || 'they')} stands with ${esc(name)} now. Leave it empty to take it away.</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="text" rows="3" maxlength="${MAX_NOW}" autofocus>${esc(rel.now || old)}</textarea></label>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><button type="button" class="dwe-btn" data-action="mem-edit-cancel">Cancel</button></div>
        </form>`;
    } else {
        const words = rel.now
            ? `${esc(rel.now)}<span class="dwe-item-meta dwe-mem-from">${esc([when(rel.nowAt, now), rel.nowBy === 'you' ? 'written by you' : ''].filter(Boolean).join(' · '))}</span>`
            : old ? `${esc(old)}<span class="dwe-item-meta dwe-mem-from">Brought over from DES, and used until memory or you write how they stand now.</span>`
                : '<span class="dwe-item-meta">Nothing yet on how they stand now.</span>';
        standing = `<div class="dwe-mem-item dwe-mem-now"><div class="dwe-mem-text"><strong class="dwe-mem-about">Now</strong> ${words}</div><span class="dwe-item-tools"><button type="button" class="dwe-btn" data-action="mem-edit" data-key="${esc(key)}">${rel.now ? 'Change' : 'Write it'}</button></span></div>`;
    }
    const facts = rel.facts.length ? `<ul class="dwe-mem-items">${rel.facts.map(f => factRow(f, part, tab, now)).join('')}</ul>` : '';
    const forgetKey = `forget:${part.scope}:${rel.to}`;
    const forget = tab.asking === forgetKey
        ? `<span class="dwe-confirm">Delete everything ${esc(c.name || 'they')} remembers of ${esc(name)} in this campaign?</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="mem-forget" ${data}>Delete</button>
           <button type="button" class="dwe-btn" data-action="mem-edit-cancel">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="mem-ask" data-key="${esc(forgetKey)}">Delete all of this</button>`;
    return `<div class="dwe-mem-rel">
        <h4 class="dwe-mem-with">With ${esc(name)}</h4>
        ${standing}${facts}
        <div class="dwe-mem-rel-foot">${addLine(`between:${part.scope}:${rel.to}`, 'mem-between-add', data, 'Add something that happened between them', 'One sentence: what happened between the two.', tab)}<span class="dwe-item-tools">${forget}</span></div>
    </div>`;
}

/** The form that starts a relationship with someone the character has none with yet, in one part. */
function newRelation(c, part, library, tab) {
    const key = `newrel:${part.scope}`;
    if (tab.adding !== key) return `<button type="button" class="dwe-add dwe-mem-add" data-action="mem-add" data-key="${esc(key)}">+ Add a relationship</button>`;
    const others = library.characters.filter(x => x.id !== c.id && !part.relations.some(r => r.to === x.id)).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    if (!others.length) return `<p class="dwe-item-meta">There is nobody else in the Workshop to add. <button type="button" class="dwe-btn" data-action="mem-edit-cancel">Close</button></p>`;
    return `<form class="dwe-mem-form" data-action="mem-relation-add" data-scope="${esc(part.scope)}">
        <label class="dwe-field"><span>With</span><select class="dwe-input" name="to" required>${others.map(o => `<option value="${esc(o.id)}">${esc(o.name || 'Unnamed')}</option>`).join('')}</select></label>
        <label class="dwe-field"><span>How ${esc(c.name || 'they')} stands with them now</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="text" rows="3" maxlength="${MAX_NOW}" placeholder="One or two sentences, from ${esc(c.name || 'their')} side." required></textarea></label>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Add</button><button type="button" class="dwe-btn" data-action="mem-edit-cancel">Cancel</button></div>
    </form>`;
}

function partBlock(c, part, library, tab, now) {
    const facts = part.facts.length
        ? `<ul class="dwe-mem-items">${part.facts.map(f => factRow(f, part, tab, now)).join('')}</ul>`
        : '<p class="dwe-item-meta">No facts yet.</p>';
    const relations = part.relations.map(r => relationBlock(c, r, part, library, tab, now)).join('');
    return `<section class="dwe-mem-part" data-scope="${esc(part.scope)}">
        <h2 class="dwe-h2">${esc(partName(part))}</h2>
        <h3 class="dwe-mem-kind">Their past</h3>
        ${facts}
        ${addLine(`fact:${part.scope}`, 'mem-fact-add', `data-scope="${esc(part.scope)}"`, 'Add a fact', `One sentence that names ${c.name || 'them'} and will stay true.`, tab)}
        <h3 class="dwe-mem-kind">With other characters</h3>
        ${relations || '<p class="dwe-item-meta">Nobody yet. A relationship is written the first time two Workshop characters deal with each other in a chapter.</p>'}
        ${newRelation(c, part, library, tab)}
    </section>`;
}

/** The form that starts a part for a campaign the character has no history in yet. */
function newPart(c, memory, tab) {
    if (tab.adding !== 'part') return `<button type="button" class="dwe-add dwe-mem-add" data-action="mem-part-open">+ Start ${esc(c.name || 'their')}${c.name ? '\'s' : ''} history in ${memory.parts.length ? 'another' : 'a'} campaign</button>`;
    if (!tab.campaigns) return '<p class="dwe-empty">Reading your worlds…</p>';
    const open = tab.campaigns.filter(k => !memory.parts.some(p => p.scope === k.id));
    if (!open.length) return `<p class="dwe-item-meta">${tab.campaigns.length ? `${esc(c.name || 'This character')} already has a history in every campaign.` : 'There are no campaigns yet. Make one in a world first.'} <button type="button" class="dwe-btn" data-action="mem-edit-cancel">Close</button></p>`;
    return `<form class="dwe-mem-form dwe-mem-newpart" data-action="mem-part-add">
        <label class="dwe-field"><span>Campaign</span><select class="dwe-input" name="scope" required>${open.map(k => `<option value="${esc(k.id)}">${esc(k.label)}</option>`).join('')}</select></label>
        <label class="dwe-field"><span>A first fact about ${esc(c.name || 'them')} there</span><textarea class="dwe-input dwe-textarea dwe-textarea-short" name="text" rows="2" maxlength="${MAX_FACT}" placeholder="One sentence that names ${esc(c.name || 'them')} and will stay true." required></textarea></label>
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Add</button><button type="button" class="dwe-btn" data-action="mem-edit-cancel">Cancel</button></div>
    </form>`;
}

/**
 * A character's Memory tab.
 * @param {object} c        the character
 * @param {object} library  the character library, for the names of the others
 * @param {object|null} state  src/memoryActions.js state(); its `tab` is this character's memory as read
 */
export function renderCharacterMemory(c, library, state, now = Date.now()) {
    const tab = state && state.tab && state.tab.id === c.id ? state.tab : null;
    const name = c.name || 'This character';
    const about = `<p class="dwe-setting-about">What ${esc(name)} carries with them: lasting facts, and how they stand with other characters. Memory adds to it while chapters are played, and you can add, change or delete anything. Each campaign keeps its own, shared by all its stories. It is told to the AI whenever ${esc(name)} is in the scene.</p>`;
    if (!state) return `<section class="dwe-mem dwe-mem-char">${about}<p class="dwe-empty">Memory is only there inside SillyTavern.</p></section>`;
    if (!tab || tab.loading) return `<section class="dwe-mem dwe-mem-char">${about}<p class="dwe-empty">Loading…</p></section>`;
    if (tab.failed || !tab.memory) return `<section class="dwe-mem dwe-mem-char">${about}<p class="dwe-error" role="alert">${esc(name)}'s memory file could not be read. Nothing was changed. Check the connection to SillyTavern, then open this tab again.</p></section>`;
    const error = tab.error ? `<p class="dwe-error" role="alert">${esc(tab.error)}</p>` : '';
    const parts = tab.memory.parts.map(p => partBlock(c, p, library, tab, now)).join('');
    const none = tab.memory.parts.length ? '' : `<p class="dwe-empty">Nothing yet. Memory writes here once ${esc(name)} has been in a chapter for a while, or you can start it yourself.</p>`;
    return `<section class="dwe-mem dwe-mem-char">${about}${error}${none}${parts}${newPart(c, tab.memory, tab)}</section>`;
}
