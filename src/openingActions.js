/**
 * What the Scene Zero intros' buttons do (src/openingScreens.js draws
 * them): a campaign's list of intros (add, change, delete after asking),
 * the new story form (make the story with its copy of an intro, and start
 * it), and a story's own intro (change it, choose another, add it to the
 * campaign's list, take it off).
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

/**
 * @param {object} host            from src/app.js
 * @param {() => object|null} host.world        the world on screen
 * @param {(world: object) => void} host.setWorld
 * @param {() => object} host.route             the screen that is up
 * @param {(patch: object) => void} host.showUi  clears what the screen was asking, sets `patch`, and draws
 * @param {(fn: () => Promise<void>, failMessage?: string) => Promise<boolean>} host.change  runs a change, saves, redraws
 * @param {() => Promise<boolean>} host.needLibrary   reads the characters when they are not read yet; whether they are there
 * @param {(campaignId: string, start: object, form: object) => Promise<void>} host.begin
 *        starts a new story's first chapter and opens it in Cast Chat: `start` is { story: { name, opening },
 *        playerIds, opening, keepOpening, openingTitle }, `form` the screen's state while it does (so the form stays as typed)
 * @param {object} deps
 * @param {object} deps.store      worlds (src/store.js)
 * @param {(form: HTMLFormElement) => { get(name: string): unknown, getAll(name: string): unknown[] }} [deps.readForm]
 */
export function makeOpeningActions(host, { store, readForm = (form) => new FormData(form), now = () => Date.now() }) {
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
        const pick = chosen(campaign, null, draft, { must: starting });
        if (pick.error) { host.showUi({ ...back, error: pick.error }); return; }
        const story = { name: draft.name || (pick.opening ? pick.opening.title : ''), opening: pick.opening };
        const keep = draft.keepOpening && draft.openingId === PICK.own && !!pick.opening && !inPool(campaign, pick.opening);
        if (starting) {
            await host.begin(campaignId, { story, playerIds: draft.players, opening: pick.opening ? pick.opening.text : '', keepOpening: keep, openingTitle: story.name }, back);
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
            return false;
        },
    };
}
