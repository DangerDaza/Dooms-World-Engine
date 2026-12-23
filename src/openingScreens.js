/**
 * Scene Zero intros on the page. Pure markup: data in, a string out;
 * src/openingActions.js does what the buttons ask.
 *
 *   renderIntros     a campaign's list of intros, on its screen: each with Start a story, Edit and Delete, and the
 *                    form that makes or changes one
 *   renderNewStory   "+ New story" on a campaign's screen, and its form: a name, how it begins, who plays, Start
 *   renderStoryIntro a story's own intro, on its screen
 *   introPick        the choice of an intro, shared by the new story form and the form that starts a chapter
 *                    (src/chapterListScreens.js)
 *
 * Under every box an intro is typed in is "Write one for me" (`WRITE_ROW`; src/openingWriter.js is what the model
 * is asked, src/openingPage.js puts its answer in the box). The campaign's list also has "Copy from a SillyTavern
 * character", a form that lists a card's greetings to copy in (src/openingCards.js).
 *
 * ui: { storyForm: boolean,                  the new story form is up
 *       introForm: '' | 'new' | <intro id>,  the form for one of the campaign's intros
 *       introAsking: <intro id>,             whether to delete it is being asked
 *       storyIntro: '' | 'edit' | 'pick' | 'ask',   what the story's own intro is showing
 *       cardIntros: { cards: [{ avatar, name }], avatar, name, greetings: [{ title, text }] | null },   the form that copies a card's
 *       draft, busy, error }
 *
 * The sheet is openings.css; most of it is the forms and lists every screen shares.
 */

import { esc } from './html.js';
import { chapterName, displayName, openChapterOf, MAX_NAME, MAX_OPENING } from './model.js';
import { PICK, inPool, openingTitle, poolFull, offersAll, firstPick } from './openings.js';

/** How much of an intro a row or a choice shows. */
export const INTRO_START = 180;
/** How much of a story's own intro its screen shows before "Read all of it". */
export const INTRO_SHOWN = 420;

/** The start of a text, on one line, cut at the end of a word. */
export function startOf(text, max = INTRO_START) {
    const flat = String(text || '').replace(/\s+/g, ' ').trim();
    if (flat.length <= max) return flat;
    const cut = flat.slice(0, max);
    const space = cut.lastIndexOf(' ');
    return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
}

const on = (yes) => (yes ? ' checked' : '');
const errorLine = (ui) => (ui.error ? `<p class="dwe-error" role="alert">${esc(ui.error)}</p>` : '');

/** Said under every box an intro is typed in. */
const NAME_HINT = '<p class="dwe-item-meta">Write {{user}} where the player character\'s name goes. It is filled in when the story starts.</p>';

/** What "Write one for me" says of itself until it is pressed. src/openingPage.js changes the words while the model writes and afterwards. */
export const WRITE_HINT = 'The model you are connected to writes it. Anything already in the box is taken as notes on what should happen.';

/**
 * "Write one for me", under a box an intro is typed in, with the way back to what was there. Nothing is redrawn
 * for it: src/openingPage.js works on the form as it stands, so nothing typed elsewhere in the form is lost.
 */
export const WRITE_ROW = `<div class="dwe-intro-write">
            <button type="button" class="dwe-btn" data-action="intro-write">Write one for me</button>
            <button type="button" class="dwe-btn" data-action="intro-write-undo" hidden>Put back what I had</button>
            <span class="dwe-item-meta dwe-intro-write-says" role="status">${WRITE_HINT}</span>
        </div>`;

/**
 * The choice of an intro: the story's own (when `story` has one and `offerStory`), all of the campaign's as swipes
 * (with `all`, when it has two or more), each of the campaign's, one written here, and (with `none`) no intro.
 * With nothing to choose from, only the box to write in.
 * The field names are the chapter start form's: `openingId`, `opening`, `keepOpening`.
 * @param {object} campaign
 * @param {object} d              the form so far: { openingId, opening, keepOpening }
 * @param {object} [opt]
 * @param {object|null} [opt.story]       the story a chapter is started in
 * @param {boolean} [opt.offerStory]      offer that story's own intro
 * @param {boolean} [opt.all]             a story's start: offer every intro at once, as swipes of the first message, and say that one picked brings the others after it
 * @param {boolean} [opt.none]            offer "No intro" as a choice of its own
 * @param {string} [opt.carry]            the name of the chapter before, when it ended with a note: offer carrying on from it (src/handoffNote.js)
 * @param {string} [opt.own]              what writing one here is called
 * @param {string} [opt.placeholder]      what the box says while empty
 */
export function introPick(campaign, d, { story = null, offerStory = false, all = false, none = false, carry = '', own = 'Write a new one', placeholder = 'How it begins. The narrator\'s first message.' } = {}) {
    const choices = [];
    if (carry) choices.push([PICK.carry, `Carry on from where "${carry}" stopped`, CARRY_NOTE]);
    if (offerStory && story && story.opening) choices.push([PICK.story, `This story's intro${story.opening.title ? `: ${story.opening.title}` : ''}`, startOf(story.opening.text)]);
    if (all && offersAll(campaign)) {
        const others = campaign.openings.length - 1;
        choices.push([PICK.all, 'All of them, as swipes', `It opens on "${openingTitle(campaign.openings[0])}"; swipe to the other ${others === 1 ? 'one' : others}. The one showing when you play on is the one the story begins with.`]);
    }
    for (const o of campaign ? campaign.openings : []) choices.push([o.id, openingTitle(o), startOf(o.text)]);
    const listed = choices.length > 0;
    const full = poolFull(campaign);
    const box = `<div class="dwe-intro-own">
            <textarea class="dwe-input dwe-textarea" name="opening" maxlength="${MAX_OPENING}" rows="6" placeholder="${esc(placeholder)}">${esc(d.opening)}</textarea>
            ${WRITE_ROW}
            ${NAME_HINT}
            ${full ? '' : `<label class="dwe-check"><input type="checkbox" name="keepOpening"${on(d.keepOpening)}> Also keep it in this campaign's intros</label>`}
        </div>`;
    if (!listed) return `<div class="dwe-intro-pick"><input type="hidden" name="openingId" value="${PICK.own}">${box}</div>`;
    choices.push([PICK.own, own, '']);
    if (none) choices.push([PICK.none, 'No intro', 'The chat starts empty.']);
    const picked = choices.some(([value]) => value === d.openingId) ? d.openingId : '';
    const rows = choices.map(([value, label, about]) => `<label class="dwe-check dwe-opening"><input type="radio" name="openingId" value="${esc(value)}"${on(value === picked)}>
            <span><strong>${esc(label)}</strong>${about ? `<span class="dwe-item-meta">${esc(about)}</span>` : ''}</span></label>`).join('');
    const swipes = all && offersAll(campaign) ? `<p class="dwe-item-meta dwe-intro-swipes">${SWIPES_NOTE}</p>` : '';
    return `<div class="dwe-intro-pick"><div class="dwe-checks dwe-openings">${rows}</div>${swipes}${box}</div>`;
}

/** Said beside carrying on from the last chapter. */
export const CARRY_NOTE = 'Press "Write one for me" below: the first message is written from that chapter\'s note and its last messages, so the story picks up where it stopped. Anything in the box is taken as what should happen next.';

/** Said under the intros where a story begins and there are several: one picked opens first, the rest follow it. */
export const SWIPES_NOTE = 'Pick one and the story opens on it, with the other intros after it as swipes.';

// ─── A campaign's intros ───────────────────────────────────────────────────

function introForm(opening, ui) {
    const d = { title: opening ? opening.title : '', text: opening ? opening.text : '', ...(ui.draft || {}) };
    return `<form class="dwe-start dwe-sheet dwe-intro-form" data-action="intro-save"${opening ? ` data-id="${esc(opening.id)}"` : ''}>
        <h3 class="dwe-intro-head">${opening ? 'Edit intro' : 'New intro'}</h3>
        ${errorLine(ui)}
        <label class="dwe-field"><span>Title</span><input class="dwe-input" name="title" maxlength="${MAX_NAME}" value="${esc(d.title)}" placeholder="A few words to pick it by" autofocus></label>
        <label class="dwe-field"><span>How the story begins</span><textarea class="dwe-input dwe-textarea" name="text" maxlength="${MAX_OPENING}" rows="9" placeholder="The narrator's first message: where it is, what is happening, and what the player character walks into.">${esc(d.text)}</textarea></label>
        ${WRITE_ROW}
        ${NAME_HINT}
        <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">${opening ? 'Save' : 'Add intro'}</button><button type="button" class="dwe-btn" data-action="intro-cancel">Cancel</button></div>
    </form>`;
}

function introRow(opening, ui) {
    const id = esc(opening.id);
    const name = openingTitle(opening);
    if (ui.introForm === opening.id) return `<li class="dwe-intro-row-form">${introForm(opening, ui)}</li>`;
    const tools = ui.introAsking === opening.id
        ? `<span class="dwe-confirm">Delete "${esc(name)}"? Stories that began with it keep their own copy.</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="intro-delete-yes" data-id="${id}">Delete</button>
           <button type="button" class="dwe-btn" data-action="intro-delete-no">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="story-new-open" data-id="${id}" title="Start a new story that begins with this intro">Start a story</button>
           <button type="button" class="dwe-btn" data-action="intro-edit" data-id="${id}">Edit</button>
           <button type="button" class="dwe-btn" data-action="intro-delete-ask" data-id="${id}">Delete</button>`;
    return `<li class="dwe-item dwe-intro-row">
        <div class="dwe-intro-text"><span class="dwe-item-name">${esc(name)}</span><span class="dwe-item-meta">${esc(startOf(opening.text))}</span></div>
        <span class="dwe-item-tools">${tools}</span>
    </li>`;
}

/**
 * The form that copies a SillyTavern character's intros into the campaign's list: the character to read, then
 * (once read) its first message and alternate greetings to tick. One the list already holds can't be ticked.
 */
function cardsForm(campaign, ui) {
    const c = ui.cardIntros;
    const options = c.cards.map(k => `<option value="${esc(k.avatar)}"${k.avatar === c.avatar ? ' selected' : ''}>${esc(k.name)}</option>`).join('');
    const rows = (c.greetings || []).map((g, i) => {
        const have = inPool(campaign, g);
        return `<label class="dwe-check dwe-opening"><input type="checkbox" name="greet" value="${i}"${have ? ' disabled' : ' checked'}>
            <span><strong>${esc(g.title)}</strong><span class="dwe-item-meta">${have ? 'Already in this campaign\'s intros. ' : ''}${esc(startOf(g.text))}</span></span></label>`;
    }).join('');
    return `<form class="dwe-start dwe-sheet dwe-intro-form dwe-intro-cards" data-action="intro-cards">
        <h3 class="dwe-intro-head">Copy a character's intros</h3>
        ${errorLine(ui)}
        <p class="dwe-item-meta">Copies the first message and the alternate greetings of one of SillyTavern's characters into this campaign's intros. The character is only read, and nothing ties the campaign to it afterwards.</p>
        <label class="dwe-field"><span>Character</span><select class="dwe-input" name="card" autofocus>${options}</select></label>
        ${c.greetings ? `<input type="hidden" name="shown" value="${esc(c.avatar)}">
        <fieldset class="dwe-fieldset"><legend>What ${esc(c.name || 'this character')} opens with</legend><div class="dwe-checks dwe-openings">${rows}</div></fieldset>` : ''}
        <div class="dwe-actions">
            ${c.greetings ? `<button type="submit" class="dwe-btn dwe-btn-main" name="how" value="copy"${ui.busy ? ' disabled' : ''}>Copy to this campaign's intros</button>` : ''}
            <button type="submit" class="dwe-btn${c.greetings ? '' : ' dwe-btn-main'}" name="how" value="show"${ui.busy ? ' disabled' : ''}>${c.greetings ? 'Show the chosen character\'s intros' : 'Show its intros'}</button>
            <button type="button" class="dwe-btn" data-action="intro-cancel">Cancel</button>
            ${ui.busy ? '<span class="dwe-item-meta" role="status">Reading…</span>' : ''}
        </div>
    </form>`;
}

/**
 * Whether one of the intros' forms is up. While one is, it shows the screen's error itself, beside what was
 * typed, so the screen must not show it a second time at its top.
 */
export const introFormOpen = (ui = {}) => !!(ui.storyForm || ui.introForm || ui.cardIntros || ui.storyIntro === 'edit' || ui.storyIntro === 'pick');

/** The "Scene Zero intros" part of a campaign's screen. */
export function renderIntros(campaign, ui = {}) {
    const rows = campaign.openings.map(o => introRow(o, ui)).join('');
    const full = poolFull(campaign);
    const add = ui.introForm === 'new' ? introForm(null, ui)
        : ui.cardIntros ? cardsForm(campaign, ui)
            : full ? `<p class="dwe-item-meta">This campaign has as many intros as it can keep (${campaign.openings.length}). Delete one to add another.</p>`
                : `<button type="button" class="dwe-add" data-action="intro-new">+ New intro</button>
        <button type="button" class="dwe-btn dwe-intro-from-card" data-action="intro-cards-open">Copy from a SillyTavern character</button>`;
    return `<section class="dwe-intros" aria-label="Scene Zero intros">
        <h2 class="dwe-h2">Scene Zero intros</h2>
        <p class="dwe-intro-about">Ways a story in this campaign can begin, in place of a character card's intros. A new story takes its own copy of the one you pick.</p>
        ${rows ? `<ul class="dwe-list">${rows}</ul>` : '<p class="dwe-empty">No intros yet. Add one, and it is offered whenever a story is started here.</p>'}
        ${add}
    </section>`;
}

// ─── A new story ───────────────────────────────────────────────────────────

/** Whether the new story form is up. While it is, it shows the screen's error itself, beside what was typed. */
export const storyFormOpen = (ui = {}) => !!ui.storyForm;

/**
 * "+ New story" on a campaign's screen, or its form: the story's name, how it begins, who plays, and Start, which
 * makes the story and opens its first chapter in Doom Scroll. "Only make the story" makes it and stays here.
 * @param {object} world
 * @param {object} campaign
 * @param {object|null} library   the characters, or null when they could not be read
 * @param {object} ui
 */
export function renderNewStory(world, campaign, library, ui = {}) {
    if (!storyFormOpen(ui)) return '<button type="button" class="dwe-add" data-action="story-new-open">+ New story</button>';
    const players = library ? library.characters.filter(c => c.kind === 'player') : [];
    const d = { name: '', players: players.length === 1 ? [players[0].id] : [], openingId: firstPick(campaign), opening: '', keepOpening: false, ...(ui.draft || {}) };
    const opened = openChapterOf(campaign);
    const closes = opened && players.length
        ? `<p class="dwe-toc-note">Starting it finishes "${esc(chapterName(opened.chapter, opened.number))}" in the story "${esc(displayName(opened.story, 'Untitled story'))}", the chapter open now. It stays in its list to read.</p>`
        : '';
    const who = players.length
        ? `<div class="dwe-checks">${players.map(c => `<label class="dwe-check"><input type="checkbox" name="players" value="${esc(c.id)}"${on(d.players.includes(c.id))}> ${esc(c.name || 'Unnamed')}</label>`).join('')}</div>`
        : `<p class="dwe-item-meta">${library ? 'There is no player character yet. Make one in the Characters tab and set its kind to "Player character", then start this story from its own screen.' : 'The characters could not be read, so the story can be made but not started yet.'}</p>`;
    const offered = campaign.openings.length > 0;
    return `<form class="dwe-start dwe-sheet dwe-intro-form dwe-intro-story" data-action="story-start">
        <h3 class="dwe-intro-head">New story</h3>
        ${errorLine(ui)}${closes}
        <label class="dwe-field"><span>Name</span><input class="dwe-input" name="name" maxlength="${MAX_NAME}" value="${esc(d.name)}" placeholder="Name of the new story" autofocus></label>
        <fieldset class="dwe-fieldset"><legend>How it begins</legend>
            ${introPick(campaign, d, { all: true, none: true, own: 'Write one just for this story', placeholder: offered ? 'How this story begins. The narrator\'s first message.' : 'How this story begins: the narrator\'s first message. Leave it empty to start on an empty chat.' })}
        </fieldset>
        <fieldset class="dwe-fieldset"><legend>Who is playing</legend>${who}</fieldset>
        <div class="dwe-actions">
            ${players.length ? `<button type="submit" class="dwe-btn dwe-btn-main" name="how" value="start"${ui.busy ? ' disabled' : ''}>Start the story</button>` : ''}
            <button type="submit" class="dwe-btn${players.length ? '' : ' dwe-btn-main'}" name="how" value="only"${ui.busy ? ' disabled' : ''}>Only make the story</button>
            <button type="button" class="dwe-btn" data-action="story-new-cancel">Cancel</button>
            ${ui.busy ? '<span class="dwe-item-meta" role="status">Starting…</span>' : ''}
        </div>
    </form>`;
}

// ─── A story's own intro ───────────────────────────────────────────────────

/**
 * The "Scene Zero" part of a story's screen: its own intro, which can be changed, added to the campaign's list or
 * taken off the story; or, for a story with none that has not begun, the way to choose one. Nothing for a story
 * that is under way without one.
 */
export function renderStoryIntro(campaign, story, ui = {}) {
    const has = story.opening;
    const begun = story.chapters.length > 0;
    if (!has && begun && !ui.storyIntro) return '';
    const head = '<h2 class="dwe-h2">Scene Zero</h2>';
    if (ui.storyIntro === 'edit' && has) {
        const d = { title: has.title, text: has.text, ...(ui.draft || {}) };
        return `<section class="dwe-intros" aria-label="This story's intro">${head}<form class="dwe-start dwe-sheet dwe-intro-form" data-action="story-intro-save" data-how="edit">
            ${errorLine(ui)}
            <label class="dwe-field"><span>Title</span><input class="dwe-input" name="title" maxlength="${MAX_NAME}" value="${esc(d.title)}" placeholder="A few words to know it by"></label>
            <label class="dwe-field"><span>How this story begins</span><textarea class="dwe-input dwe-textarea" name="text" maxlength="${MAX_OPENING}" rows="9" autofocus>${esc(d.text)}</textarea></label>
            ${WRITE_ROW}
            ${NAME_HINT}
            <p class="dwe-item-meta">This is the story's own copy. Changing it changes nothing in the campaign's intros${begun ? ', and nothing in a chapter already played' : ''}.</p>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Save</button><button type="button" class="dwe-btn" data-action="story-intro-cancel">Cancel</button></div>
        </form></section>`;
    }
    if (ui.storyIntro === 'pick') {
        const d = { openingId: '', opening: '', keepOpening: false, ...(ui.draft || {}) };
        return `<section class="dwe-intros" aria-label="This story's intro">${head}<form class="dwe-start dwe-sheet dwe-intro-form" data-action="story-intro-save" data-how="pick">
            ${errorLine(ui)}
            <fieldset class="dwe-fieldset"><legend>How this story begins</legend>${introPick(campaign, d, { own: 'Write one just for this story', placeholder: 'How this story begins. The narrator\'s first message.' })}</fieldset>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Use this intro</button><button type="button" class="dwe-btn" data-action="story-intro-cancel">Cancel</button></div>
        </form></section>`;
    }
    if (!has) {
        return `<section class="dwe-intros" aria-label="This story's intro">${head}
            <p class="dwe-empty">No intro yet. Its first chapter can open with one of the campaign's intros, or one you write.</p>
            <button type="button" class="dwe-btn" data-action="story-intro-pick">Choose an intro</button>
        </section>`;
    }
    const whole = has.text.length > INTRO_SHOWN;
    const tools = ui.storyIntro === 'ask'
        ? `<span class="dwe-confirm">Take this intro off the story? ${inPool(campaign, has) ? 'The campaign keeps its own.' : 'It is not in the campaign\'s intros, so its text would be gone.'}</span>
           <button type="button" class="dwe-btn dwe-btn-danger" data-action="story-intro-remove-yes">Take it off</button>
           <button type="button" class="dwe-btn" data-action="story-intro-cancel">Keep</button>`
        : `<button type="button" class="dwe-btn" data-action="story-intro-edit">Edit</button>
           ${begun ? '' : '<button type="button" class="dwe-btn" data-action="story-intro-pick">Choose another</button>'}
           ${inPool(campaign, has) || poolFull(campaign) ? '' : '<button type="button" class="dwe-btn" data-action="story-intro-keep" title="Add a copy of this intro to the campaign\'s list, so other stories can begin with it">Add to the campaign\'s intros</button>'}
           <button type="button" class="dwe-btn" data-action="story-intro-remove-ask">Take off</button>`;
    return `<section class="dwe-intros dwe-intro-own-story" aria-label="This story's intro">${head}
        ${has.title ? `<p class="dwe-intro-name">${esc(has.title)}</p>` : ''}
        ${whole
        ? `<p class="dwe-about-text">${esc(startOf(has.text, INTRO_SHOWN))}</p><details class="dwe-more"><summary>Read all of it</summary><p class="dwe-intro-whole">${esc(has.text)}</p></details>`
        : `<p class="dwe-about-text">${esc(has.text)}</p>`}
        <p class="dwe-item-meta">${begun ? 'How this story began. It is the story\'s own copy.' : 'This story\'s first chapter opens with it. It is the story\'s own copy.'}</p>
        <div class="dwe-actions dwe-intro-tools">${tools}</div>
    </section>`;
}
