/**
 * What the Scene Zero intros' buttons do (src/openingScreens.js draws
 * them): a campaign's list of intros (add, change, delete after asking),
 * the new story form (make the story with its copy of an intro, and start
 * it), and a story's own intro (change it, choose another, add it to the
 * campaign's list, take it off). Also "Write one for me" under every box an
 * intro is typed in (the model is asked outside the chat; src/openingWriter.js
 * says what, src/openingPage.js puts the answer in the box), and "Copy from
 * a SillyTavern character" (src/openingCards.js).
 *
 * Gets a small `host` from src/app.js, like src/chapterListActions.js.
 * Starting a chapter stays with src/app.js, which owns the chapter view:
 * `host.begin` is its door.
 *
 * Every change is made to the world as the store holds it (`store.update`),
 * which may be newer than the screen's copy.
 */

import { addStory, findCampaign, findStory } from './model.js';
import { addOpening, setOpening, removeOpening, setStoryOpening, findOpening, chosen, inPool, poolFull, PICK } from './openings.js';
import { writerRequest, readWritten } from './openingWriter.js';
import { greetingsOf } from './openingCards.js';
import { libraryIn } from './versions.js';
import { openingPage } from './openingPage.js';
import { DEFAULT_MARKING } from './speech.js';

/**
 * @param {object} host            from src/app.js
 * @param {() => object|null} host.world        the world on screen
 * @param {(world: object) => void} host.setWorld
 * @param {() => object} host.route             the screen that is up
 * @param {(patch: object) => void} host.showUi  clears what the screen was asking, sets `patch`, and draws
 * @param {(fn: () => Promise<void>, failMessage?: string) => Promise<boolean>} host.change  runs a change, saves, redraws
 * @param {() => Promise<boolean>} host.needLibrary   reads the characters when they are not read yet; whether they are there
 * @param {() => object|null} [host.library]    the characters, once read
 * @param {(campaignId: string, start: object, form: object) => Promise<void>} host.begin
 *        starts a new story's first chapter and opens it in Doom Scroll: `start` is { story: { name, opening },
 *        playerIds, opening, more, keepOpening, openingTitle }, `more` being the other intros' texts when every
 *        intro was picked (they become swipes of the first message), `form` the screen's state while it does (so the form stays as typed)
 * @param {object} deps
 * @param {object} deps.store      worlds (src/store.js)
 * @param {(form: HTMLFormElement) => { get(name: string): unknown, getAll(name: string): unknown[] }} [deps.readForm]
 * @param {(request: { system: string, prompt: string, maxTokens: number }) => Promise<string>} [deps.ask]
 *        asks the model outside the chat (src/sillytavern.js, `ask`); without it nothing can be written
 * @param {() => string} [deps.marking]   how replies mark who is speaking: 'names', 'colours' or 'both'
 * @param {{ list(): { avatar: string, name: string }[], read(avatar: string): Promise<object|null> }} [deps.cards]
 *        SillyTavern's own character cards, only read (src/sillytavern.js, `cards` and `readCard`)
 * @param {object} [deps.page]     src/openingPage.js, the one part of this that touches the page
 */
export function makeOpeningActions(host, { store, readForm = (form) => new FormData(form), now = () => Date.now(), ask = null, marking = () => DEFAULT_MARKING, cards = null, carry = null, page = openingPage, log = console }) {
    const field = (data, name) => String(data.get(name) ?? '');
    const oneLine = (v) => v.replace(/\s+/g, ' ').trim();

    /** Where the screen is: its campaign and, on a story's screen, its story. */
    function here() {
        const r = host.route();
        const campaign = findCampaign(host.world(), r.campaignId);
        return { campaignId: r.campaignId, storyId: r.storyId || '', campaign, story: findStory(campaign, r.storyId) };
    }

    /** Saves a change to the world on screen: `change(world)` answers the new world, or the same one for nothing to do. */
    async function save(change) {
        const shown = host.world();
        if (!shown) return;
        const next = await store.update(shown.id, change);
        if (next) host.setWorld(next);
    }

    // ─── A campaign's intros ───────────────────────────────────────────────

    async function saveIntro(id, form) {
        const data = readForm(form);
        const draft = { title: oneLine(field(data, 'title')), text: field(data, 'text') };
        const back = { introForm: id || 'new', draft };
        const { campaignId, campaign } = here();
        if (!draft.text.trim()) { host.showUi({ ...back, error: 'An intro needs its text: how the story begins.' }); return; }
        if (id && !findOpening(campaign, id)) { host.showUi({ error: 'That intro is no longer in this campaign.' }); return; }
        if (!id && poolFull(campaign)) { host.showUi({ ...back, error: 'This campaign has as many intros as it can keep. Delete one to add another.' }); return; }
        const ok = await host.change(() => save(world => (id ? setOpening(world, campaignId, id, draft, now()) : addOpening(world, campaignId, draft, now()).world)));
        if (!ok) host.showUi({ ...back, error: 'That intro could not be saved. Nothing was lost; try again.' });
    }

    function deleteIntro(id) {
        const { campaignId } = here();
        return host.change(() => save(world => removeOpening(world, campaignId, id, now())));
    }

    // ─── A new story ───────────────────────────────────────────────────────

    async function openStory(pick) {
        const read = await host.needLibrary();
        const { campaign } = here();
        host.showUi({ storyForm: true, draft: findOpening(campaign, pick) ? { openingId: pick } : null, error: read ? '' : 'The characters could not be read, so a story can be made here but not started. Try again in a moment.' });
    }

    /** The new story form was sent. `how` is 'start' (make it and open its first chapter) or 'only' (make it). */
    async function newStory(form, how) {
        const data = readForm(form);
        const draft = {
            name: oneLine(field(data, 'name')),
            players: data.getAll('players').map(String),
            openingId: field(data, 'openingId'),
            opening: field(data, 'opening'),
            keepOpening: data.get('keepOpening') != null,
        };
        const back = { storyForm: true, draft };
        const { campaignId, campaign } = here();
        if (!campaign) { host.showUi({ error: 'That campaign is no longer in this world.' }); return; }
        const starting = how !== 'only';
        const pick = chosen(campaign, null, draft, { must: starting, swipes: starting });
        if (pick.error) { host.showUi({ ...back, error: pick.error }); return; }
        // Every intro, made without a chapter: nothing is showing yet, so the story keeps none, and its first
        // chapter's form offers them all again. One intro picked is the story's, and its first chapter brings the
        // others after it.
        const opening = draft.openingId === PICK.all && !starting ? null : pick.opening;
        const story = { name: draft.name || (opening ? opening.title : ''), opening };
        const keep = draft.keepOpening && draft.openingId === PICK.own && !!pick.opening && !inPool(campaign, pick.opening);
        if (starting) {
            await host.begin(campaignId, { story, playerIds: draft.players, opening: pick.opening ? pick.opening.text : '', more: (pick.rest || []).map(o => o.text), keepOpening: keep, openingTitle: story.name }, back);
            return;
        }
        const ok = await host.change(() => save((world) => {
            const made = addStory(world, campaignId, story, now());
            if (!made) return world;
            return keep ? addOpening(made.world, campaignId, { title: story.name, text: pick.opening.text }, now()).world : made.world;
        }), 'The story could not be made. Nothing was saved; try again.');
        if (!ok) host.showUi({ ...back, error: 'The story could not be made. Nothing was saved; try again.' });
    }

    // ─── A story's own intro ───────────────────────────────────────────────

    async function saveStoryIntro(form) {
        const how = (form.dataset && form.dataset.how) || 'edit';
        const data = readForm(form);
        const { campaignId, storyId, campaign, story } = here();
        if (!story) { host.showUi({ error: 'That story is no longer in this campaign.' }); return; }
        let opening = null;
        let keep = false;
        let draft = null;
        if (how === 'pick') {
            draft = { openingId: field(data, 'openingId'), opening: field(data, 'opening'), keepOpening: data.get('keepOpening') != null };
            const pick = chosen(campaign, story, draft, { must: true });
            if (pick.error || !pick.opening) { host.showUi({ storyIntro: 'pick', draft, error: pick.error || 'Write the intro first, or press Cancel to leave the story without one.' }); return; }
            opening = pick.opening;
            keep = draft.keepOpening && draft.openingId === PICK.own && !inPool(campaign, opening);
        } else {
            draft = { title: oneLine(field(data, 'title')), text: field(data, 'text') };
            if (!draft.text.trim()) { host.showUi({ storyIntro: 'edit', draft, error: 'An intro needs its text. To leave the story without one, press Cancel and then "Take off".' }); return; }
            opening = { ...draft, from: story.opening ? story.opening.from : '' };
        }
        const ok = await host.change(() => save((world) => {
            const next = setStoryOpening(world, campaignId, storyId, opening, now());
            return keep ? addOpening(next, campaignId, { title: opening.title || story.name, text: opening.text }, now()).world : next;
        }));
        if (!ok) host.showUi({ storyIntro: how, draft, error: 'That intro could not be saved. Nothing was lost; try again.' });
    }

    function removeStoryIntro() {
        const { campaignId, storyId } = here();
        return host.change(() => save(world => setStoryOpening(world, campaignId, storyId, null, now())));
    }

    /** Adds a copy of the story's own intro to the campaign's list. */
    function keepStoryIntro() {
        const { campaignId, campaign, story } = here();
        if (!story || !story.opening || inPool(campaign, story.opening)) { host.showUi({}); return Promise.resolve(false); }
        if (poolFull(campaign)) { host.showUi({ error: 'This campaign has as many intros as it can keep. Delete one to add another.' }); return Promise.resolve(false); }
        return host.change(() => save(world => addOpening(world, campaignId, { title: story.opening.title || story.name, text: story.opening.text }, now()).world));
    }

    // ─── "Write one for me" ────────────────────────────────────────────────

    let writing = false;    // one request at a time: a second press while the model writes does nothing

    /**
     * Asks the model for an intro and puts it in the box of the form the button is in. What the form holds now
     * goes along: its title or name, who is ticked to play, and whatever is in the box, as notes. The screen is
     * not redrawn, so the form stays exactly as it is; an answer that comes back to a form that is gone is dropped.
     */
    async function write(btn) {
        const spot = page.spotOf(btn);
        const form = btn && btn.form;
        if (!spot || !form || writing) return;
        if (!ask) { page.say(spot, 'Writing one needs SillyTavern, connected to a model.', true); return; }
        const kind = (form.dataset && form.dataset.action) || '';
        const data = readForm(form);
        writing = true;
        page.setWriting(spot, true);
        let written = '';
        let failed = false;
        try {
            await host.needLibrary();
            const { campaignId, campaign, story } = here();
            if (!campaign) throw new Error('That campaign is no longer there');
            const name = oneLine(field(data, kind === 'story-start' ? 'name' : 'title'));
            const characters = host.library ? host.library() : null;
            const library = characters ? libraryIn(characters, campaignId) : null;
            const playerIds = data.getAll('players').map(String);
            if (kind === 'chapter-start' && carry && story && field(data, 'openingId') === PICK.carry) {
                // Carrying on from the last chapter's note: written from the note and that chapter's last messages (src/handoffRun.js).
                written = await carry({ world: host.world(), campaignId, storyId: story.id, playerIds, title: name, notes: page.textOf(spot) });
            } else {
                const answer = await ask(writerRequest({
                    world: host.world(),
                    campaign,
                    story: kind === 'story-start' ? { name, about: '', chapters: [] } : story,
                    library,
                    playerIds,
                    title: name,
                    notes: page.textOf(spot),
                    chapter: kind === 'chapter-start' && !!story && story.chapters.length > 0,
                    marking: marking(),
                }));
                const played = library ? playerIds.map(id => library.characters.find(c => c.id === id)).filter(Boolean).map(c => c.name) : [];
                written = readWritten(answer, { players: played });
            }
        } catch (err) {
            failed = true;
            log.warn('[Dooms World Engine] writing an intro failed', err);
        }
        writing = false;
        if (!page.isThere(spot)) return;
        page.setWriting(spot, false);
        if (failed) page.say(spot, 'The model could not be asked. Check that SillyTavern is connected to one, then try again. Nothing in the box was changed.', true);
        else if (!written) page.say(spot, 'The model wrote nothing. Try again. Nothing in the box was changed.', true);
        else page.put(spot, written);
    }

    function unwrite(btn) {
        const spot = page.spotOf(btn);
        if (spot) page.swap(spot);
    }

    // ─── A SillyTavern character's intros ──────────────────────────────────

    let listed = null;    // { avatar, greetings }: the card whose greetings the form is showing

    function openCards() {
        listed = null;
        if (!cards) { host.showUi({ error: 'A character\'s intros can only be copied inside SillyTavern.' }); return; }
        const list = cards.list();
        if (!list.length) { host.showUi({ error: 'SillyTavern has no characters to copy intros from.' }); return; }
        host.showUi({ cardIntros: { cards: list, avatar: '', name: '', greetings: null } });
    }

    /** The form was sent: `how` is 'show' (read the chosen character and list what it opens with) or 'copy' (add the ticked ones). */
    async function cardsForm(form, how) {
        if (!cards) return;
        const data = readForm(form);
        const list = cards.list();
        if (how === 'copy') {
            const avatar = field(data, 'shown');
            const card = list.find(c => c.avatar === avatar);
            const state = { cards: list, avatar, name: card ? card.name : '', greetings: listed && listed.avatar === avatar ? listed.greetings : null };
            if (!state.greetings) { host.showUi({ cardIntros: { ...state, greetings: null }, error: 'Show the character\'s intros first.' }); return; }
            const ticked = data.getAll('greet').map(Number);
            const picks = state.greetings.filter((g, i) => ticked.includes(i));
            if (!picks.length) { host.showUi({ cardIntros: state, error: 'Tick at least one to copy.' }); return; }
            const { campaignId } = here();
            let added = 0;
            let noRoom = 0;
            const ok = await host.change(() => save((world) => {
                let next = world;
                added = 0;
                noRoom = 0;
                for (const g of picks) {
                    const campaign = findCampaign(next, campaignId);
                    if (!campaign || inPool(campaign, g)) continue;
                    if (poolFull(campaign)) { noRoom++; continue; }
                    next = addOpening(next, campaignId, g, now()).world;
                    added++;
                }
                return next;
            }), 'The intros could not be copied. Nothing was changed; try again.');
            if (ok) listed = null;
            if (ok && noRoom) host.showUi({ error: `This campaign's list is full: ${added} of ${added + noRoom} were copied. Delete an intro to make room for the rest.` });
            return;
        }
        const avatar = field(data, 'card');
        const card = list.find(c => c.avatar === avatar);
        const state = { cards: list, avatar, name: card ? card.name : '', greetings: null };
        if (!card) { host.showUi({ cardIntros: state, error: 'Choose a character first.' }); return; }
        host.showUi({ cardIntros: state, busy: true });
        let greetings = null;
        try {
            const whole = await cards.read(avatar);
            greetings = whole ? greetingsOf(whole) : null;
        } catch (err) { log.warn('[Dooms World Engine] reading a character card failed', err); }
        if (!greetings) { host.showUi({ cardIntros: state, error: `${card.name} could not be read. Try again.` }); return; }
        if (!greetings.length) { host.showUi({ cardIntros: state, error: `${card.name} has no first message and no alternate greetings.` }); return; }
        listed = { avatar, greetings };
        host.showUi({ cardIntros: { ...state, greetings } });
    }

    return {
        /** A button was pressed. Answers whether it was one of these. */
        click(action, btn) {
            const id = (btn && btn.dataset && btn.dataset.id) || '';
            switch (action) {
                case 'intro-new': host.showUi({ introForm: 'new' }); return true;
                case 'intro-edit': host.showUi({ introForm: id }); return true;
                case 'intro-delete-ask': host.showUi({ introAsking: id }); return true;
                case 'intro-delete-yes': deleteIntro(id); return true;
                case 'intro-cancel': case 'intro-delete-no': case 'story-new-cancel': case 'story-intro-cancel': host.showUi({}); return true;
                case 'intro-write': write(btn); return true;
                case 'intro-write-undo': unwrite(btn); return true;
                case 'intro-cards-open': openCards(); return true;
                case 'story-new-open': openStory(id); return true;
                case 'story-intro-edit': host.showUi({ storyIntro: 'edit' }); return true;
                case 'story-intro-pick': host.showUi({ storyIntro: 'pick' }); return true;
                case 'story-intro-remove-ask': host.showUi({ storyIntro: 'ask' }); return true;
                case 'story-intro-remove-yes': removeStoryIntro(); return true;
                case 'story-intro-keep': keepStoryIntro(); return true;
                default: return false;
            }
        },

        /**
         * Enter was pressed in `target`. In the new story's name box it moves on to how the story begins and
         * answers true, so the key does not send the form: starting a story finishes the chapter that is open,
         * which a key pressed while naming it (a phone keyboard's "Go") must never do.
         */
        enter(target) {
            if (!target || !target.matches || !target.matches('.dwe-intro-story input[name="name"]')) return false;
            const next = target.form ? target.form.querySelector('input[type="radio"][name="openingId"], textarea[name="opening"]') : null;
            if (next) next.focus();
            return true;
        },

        /**
         * A form was sent. Answers whether it was one of these. `submitter` is the button that sent it, which on
         * the new story form says whether the story is to be started or only made.
         */
        submit(action, form, submitter = null) {
            if (action === 'intro-save') { saveIntro((form.dataset && form.dataset.id) || '', form); return true; }
            if (action === 'story-start') { newStory(form, submitter && submitter.value === 'only' ? 'only' : 'start'); return true; }
            if (action === 'story-intro-save') { saveStoryIntro(form); return true; }
            if (action === 'intro-cards') { cardsForm(form, submitter && submitter.value === 'copy' ? 'copy' : 'show'); return true; }
            return false;
        },
    };
}
