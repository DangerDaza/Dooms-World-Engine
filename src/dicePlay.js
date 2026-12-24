/**
 * Dice in play: rolls the calls a reply makes, the moment it makes them,
 * and tells the narrator which rolls its next words must play out.
 *
 * How a call the narrator makes is settled:
 * - While the reply is being written, the first call in it ends it. As soon
 *   as words follow a call, the reply is stopped: nothing may be narrated
 *   past a roll that hasn't been made.
 * - When SillyTavern hands the reply over, the call is rolled on the
 *   roller's Workshop sheet and its tag is rewritten with the result
 *   (src/dice.js `settle`). Anything written past the call is dropped.
 * - Then, when the rules say so, the reply is carried on by itself, with the
 *   result in front of the narrator.
 *
 * Nothing about a roll is kept here. Which rolls are still to be played
 * out is read from the chat at the moment the prompts are written
 * (`dueRolls`), so asking for a reply again, another version of it, or a
 * reload all get the same answer, and whoever writes the prompts, and
 * whenever, writes the rolls as they stand then.
 *
 * The dice never write a prompt themselves. src/play.js writes them all
 * when SillyTavern starts on a reply and again once the player's message
 * is in the chat, and reads the dice through their part at that moment.
 * All the dice need is to have heard that a reply was started (which
 * kind, and which reply it replaces) before play writes: index.js starts
 * the dice before it has play listen, and SillyTavern tells its
 * listeners in that order, waiting for each.
 */

import { normalizeRules, settle, newCalls, readRolls, writeRoll, dueRolls, saysWords, DICE_TOOL, toolDefinition, callOfTool, knowsStat, rolledSince, toolAnswer, rollCall, ownRoll, fairInt, difficultyTable, DIFFICULTIES, MIN_DC, MAX_DC, MAX_PROFICIENCY, OFTEN, SAVE, ROLL_TAGS } from './dice.js';
import { makeCast } from './cast.js';
import { makeNoteReader } from './noteTags.js';
import { NOTE_TAGS } from './speech.js';

/** How many times one reply may be carried on after a roll, one after another, before it waits for the player. */
export const MOST_IN_A_ROW = 3;
const IDLE_EVERY = 60;        // how often, in ms, to look whether SillyTavern has finished with a reply
const IDLE_TRIES = 250;       // … and how many looks before giving up (15 s)
const ANY_ROLL = new RegExp(`<(?:${ROLL_TAGS.join('|')})\\b`, 'i');
/**
 * What of SillyTavern's chat the dice hear. A reply's tokens are among
 * them, which no other part but the chapter view hears: a reply has to be
 * stopped at its call, and nothing else says a call was just written. All
 * that is done per token is one look through the reply for a roll's tag
 * (a few millionths of a second on a long reply), and the reply is read
 * again each time rather than remembered, since SillyTavern may hand the
 * same reply over rewritten.
 */
/**
 * The notes other parts of the app keep in a reply (an items tag, a quests
 * tag). They are not the story's words: a reply that ends on a call and
 * its closing notes has not run past the call, and the notes stay.
 */
const OTHER_NOTES = makeNoteReader(Object.fromEntries(Object.entries(NOTE_TAGS).filter(([name]) => !ROLL_TAGS.includes(name))));
const HEARD = ['GENERATION_STARTED', 'STREAM_TOKEN_RECEIVED', 'GENERATION_STOPPED', 'MESSAGE_RECEIVED', 'GENERATION_ENDED', 'CHAT_CHANGED', 'TOOL_CALLS_PERFORMED'];
/** How many rolls the tool may hand over before SillyTavern writes them into the chat: a call never answered is let go. */
const MOST_WAITING = 8;

/**
 * @param {object} deps
 * @param {object} deps.st     src/sillytavern.js (its `chat` is the open chat)
 * @param {object} deps.play   src/play.js: the chapter in play
 * @param {{ get(): object, set(rules: object): void }} deps.prefs  where the rules are kept (`dice` in the settings)
 * @param {(max: number) => number} [deps.int]  the source of chance, for tests
 * @param {(fn: () => void, ms: number) => void} [deps.later]
 */
export function makeDicePlay({ st, play, prefs, int = fairInt, later = (fn, ms) => setTimeout(fn, ms), log = console }) {
    let about = '';        // what SillyTavern is about to write ('normal', 'continue', …), while it is at it
    let replaced = -1;     // where in the chat the reply being asked for again stands (it is left out of what is due), or -1
    let from = Infinity;   // how many rolls the message held before the reply being written was begun: later ones are new
    let cutting = false;   // the reply being written was stopped here, at its own call
    let stopped = false;   // … or by the player, who then decides what happens next
    let row = 0;           // times in a row a reply was carried on from here
    let mine = false;      // the 'continue' about to start was asked for here
    let carried = null;    // the reply being carried on from here after its roll, and how long it was then: { m, len }
    let again = false;     // … it came back with no words once already, and was asked a second time
    let stopWatching = null;

    let rulesFrom;         // what the settings held when the rules were last read, and the rules read from it:
    let rulesRead = null;  // … they are asked for with every piece of a reply, and seldom change
    const rules = () => {
        const kept = prefs.get();
        if (!rulesRead || kept !== rulesFrom) { rulesFrom = kept; rulesRead = normalizeRules(kept); }
        return rulesRead;
    };
    const isReply = (m) => !!m && !m.is_user && !m.is_system;

    // ─── The dice tool (the way DES asks for a roll) ────────────────────
    // The tool's answer goes back to the model; the roll itself is written
    // into the message SillyTavern keeps the tool's call in, as a sealed
    // roll tag, so it is in the chat like every other roll and Doom Scroll
    // draws its box there. Between the two (a moment, while SillyTavern
    // asks the tool and then saves the call) the tag waits here, under the
    // arguments the model passed.
    const waiting = new Map();
    const argsKey = (args) => {
        try { return JSON.stringify(typeof args === 'string' ? JSON.parse(args) : (args ?? {})); } catch { return String(args); }
    };
    /** Whether the narrator may roll through the tool now: a chapter in play, its calls allowed, and a connection that can call tools. */
    const toolOn = () => {
        const r = rules();
        return !!(r.on && r.narrator && play.current() && st.tools && st.tools.live());
    };

    /** The tool was called: the roll is made (or the one already made is found) and answered in words. */
    function toolAction(args) {
        const current = play.current();
        const r = rules();
        if (!current || !r.on || !r.narrator) return 'Nothing was rolled: the dice are off. Decide nothing yourself; carry the story on without this outcome.';
        const { kind, fields } = callOfTool(args);
        const attributes = (current.library && current.library.attributes) || [];
        if (!knowsStat(attributes, fields)) {
            return `Nothing was rolled: "${fields.stat || fields.skill}" is not a stat on the sheet. Call the tool again with one of: ${attributes.map(a => a.name).join(', ')}.`;
        }
        const table = tableOf(current, r);
        const asWritten = rollCall(kind, fields, table, () => 0);    // the call with the sheet's own names, to find one already made
        const kept = rolledSince(st.chat.messages(), kind, asWritten);
        const rolled = kept ? kept.fields : rollCall(kind, fields, table, int);
        if (waiting.size >= MOST_WAITING) waiting.delete(waiting.keys().next().value);
        waiting.set(argsKey(args), writeRoll(kind, rolled, { sealed: true }));
        return toolAnswer(kind, rolled, { again: !!kept });
    }

    /**
     * SillyTavern has the tool's calls and is about to show and save the
     * message that keeps them: our rolls are written into its text. When
     * every call in it is ours, the text is the rolls alone; another
     * extension's calls keep SillyTavern's own words beside them.
     */
    function toolCallsMade(invocations) {
        if (!Array.isArray(invocations)) return;
        const tags = [];
        for (const inv of invocations) {
            if (!inv || inv.name !== DICE_TOOL) continue;
            const key = argsKey(inv.parameters);
            if (waiting.has(key)) { tags.push(waiting.get(key)); waiting.delete(key); }
        }
        if (!tags.length) return;
        const list = st.chat.messages();
        const m = list[list.length - 1];
        if (!m || !m.is_system || !m.extra || m.extra.tool_invocations !== invocations) return;
        const all = invocations.every(inv => inv && inv.name === DICE_TOOL);
        m.mes = all ? tags.join('\n') : `${m.mes}\n${tags.join('\n')}`;
    }

    /** The stats and sheets a roll in this chapter is made on. */
    function tableOf(current, r) {
        const cast = makeCast(current.library, current.players);
        return { find: cast.find, attributes: current.library.attributes, rules: r };
    }

    /** The rolls the reply about to be written must play out, read from the chat as it stands this moment. */
    function dueNow() {
        if (!rules().on) return [];
        const list = st.chat.messages();
        if (about === 'continue') return dueRolls(list, { type: 'continue', notes: OTHER_NOTES });
        return dueRolls(replaced >= 0 ? list.slice(0, replaced) : list, { notes: OTHER_NOTES });
    }

    /**
     * What the prompt entries are built from (src/prompts.js), added to
     * the chapter in play (play.addPart). The rules and the rolls that are
     * due are read when they are asked for, not when this is: prompts are
     * written from more than one place, and a chapter read a moment ago
     * must not write rolls as they stood a moment ago.
     */
    function part(current) {
        return {
            dice: {
                attributes: (current.library && current.library.attributes) || [],
                get rules() { return rules(); },
                get due() { return dueNow(); },
                get continuing() { return about === 'continue'; },
                get tool() { return toolOn(); },
            },
        };
    }

    /** Resolves true once SillyTavern has finished with the reply, false when it never seemed to. */
    function idle() {
        return new Promise((resolve) => {
            let tries = 0;
            const look = () => {
                if (!st.chat.busy()) resolve(true);
                else if (++tries >= IDLE_TRIES) resolve(false);
                else later(look, IDLE_EVERY);
            };
            later(look, IDLE_EVERY);
        });
    }

    function started(type, dryRun) {
        if (dryRun) return;
        const kind = type || 'normal';
        if (kind === 'quiet' || kind === 'impersonate') return;    // not a reply in the chat
        const list = st.chat.messages();
        const last = list[list.length - 1];
        about = kind;
        replaced = (kind === 'regenerate' || kind === 'swipe') && isReply(last) ? list.length - 1 : -1;
        from = kind === 'continue' && last ? readRolls(last.mes).length : 0;
        const ours = kind === 'continue' && mine;
        if (!ours) { row = 0; again = false; }
        carried = ours && last ? { m: last, len: String(last.mes ?? '').length } : null;
        mine = false;
        cutting = false;
        stopped = false;
    }

    /** A reply is being written: once it has made a call, it may not go on. */
    function token() {
        if (!about || cutting || stopped) return;
        const r = rules();
        if (!r.on || !r.narrator || !play.current()) return;
        const list = st.chat.messages();
        const last = list[list.length - 1];
        if (!isReply(last) || !ANY_ROLL.test(last.mes)) return;
        const found = newCalls(last.mes, { from, notes: OTHER_NOTES });
        if (found && found.tail) {
            cutting = true;
            st.chat.stop();
        }
    }

    /** SillyTavern hands a reply over: its calls are rolled now, before it is saved or shown. */
    function received(index, type) {
        const i = Number(index);
        const m = st.chat.messages()[i];
        const current = play.current();
        const r = rules();
        if (!isReply(m) || !current || !r.on || !r.narrator) return;
        const table = tableOf(current, r);
        const done = settle(m.mes, { from: type === 'first_message' ? Infinity : from, notes: OTHER_NOTES, roll: (kind, fields) => rollCall(kind, fields, table, int) });
        if (!done) {
            if (type === 'continue') cameBackEmpty(m, current, r);
            return;
        }
        st.chat.rewrite(i, done.text, { save: false }).catch(err => log.warn('[Dooms World Engine] a roll was made but SillyTavern\'s own screen was not updated', err));    // SillyTavern saves the reply itself, right after this
        from = readRolls(done.text).length;
        again = false;
        carryOn(m, current, r, () => { row += 1; });
    }

    /**
     * Carries the reply on once SillyTavern has finished with it, when
     * the rules say so and the player didn't stop it. `count` is called
     * just before it is asked.
     */
    function carryOn(m, current, r, count) {
        const byPlayer = stopped;
        idle().then((quiet) => {
            if (!quiet || byPlayer || !r.carryOn || row >= MOST_IN_A_ROW) return null;
            const list = st.chat.messages();
            if (list[list.length - 1] !== m || !play.current() || play.current().chapter.id !== current.chapter.id) return null;    // the chat moved on meanwhile
            count();
            mine = true;
            return st.chat.continueReply();
        }).catch(err => log.warn('[Dooms World Engine] the reply was not carried on after its roll', err));
    }

    /**
     * A reply carried on from here after its roll came back without a
     * word of the story: a model that read it as finished. It is asked
     * once more, and only once, so the story never sits on a roll with
     * nothing after it; a second empty answer is left for the player.
     */
    function cameBackEmpty(m, current, r) {
        if (!carried || carried.m !== m || again || stopped) return;
        const added = String(m.mes ?? '').slice(carried.len);
        if (saysWords(added, OTHER_NOTES)) return;
        again = true;
        carryOn(m, current, r, () => {});
    }

    function on(what, ...details) {
        switch (what) {
            case 'GENERATION_STARTED': started(details[0], details[2]); break;
            case 'STREAM_TOKEN_RECEIVED': token(); break;
            case 'GENERATION_STOPPED': if (!cutting) stopped = true; break;
            case 'MESSAGE_RECEIVED': received(details[0], details[1]); break;
            case 'GENERATION_ENDED': about = ''; replaced = -1; break;
            case 'TOOL_CALLS_PERFORMED': toolCallsMade(details[0]); break;
            case 'CHAT_CHANGED': about = ''; replaced = -1; from = Infinity; row = 0; mine = false; carried = null; again = false; cutting = false; stopped = false; break;
            default: break;
        }
    }

    /** One of the Settings buttons, by its action. Answers the rules as they should be now, or null when the action isn't one. */
    function changed(r, action) {
        const [, verb, ...rest] = action.split('-');
        const key = rest.join('-');
        const step = verb === 'more' ? 1 : verb === 'less' ? -1 : 0;
        if (step && key === 'proficiency') return { ...r, proficiency: Math.min(MAX_PROFICIENCY, Math.max(0, r.proficiency + step)) };
        if (step && DIFFICULTIES.some(d => d.id === key)) return { ...r, dc: { ...r.dc, [key]: Math.min(MAX_DC, Math.max(MIN_DC, r.dc[key] + step)) } };
        if (verb === 'usual' && DIFFICULTIES.some(d => d.id === key)) return { ...r, usual: key };
        if (verb === 'often' && OFTEN.includes(key)) return { ...r, often: key };
        if (verb === 'carry' && (key === 'on' || key === 'wait')) return { ...r, carryOn: key === 'on' };
        if (rest.length) return null;
        if (verb === 'on') return { ...r, on: !r.on };
        if (verb === 'narrator') return { ...r, narrator: !r.narrator };
        if (verb === 'others') return { ...r, others: !r.others };
        if (verb === 'crits') return { ...r, crits: !r.crits };
        return null;
    }

    return {
        /** Begins: adds the dice to the chapter in play, and listens to SillyTavern's chat. */
        start() {
            if (stopWatching) return;
            play.addPart(part);
            stopWatching = st.chat.watch(on, { only: HEARD });
            if (st.tools) {
                try {
                    st.tools.register({ ...toolDefinition(), action: toolAction, formatMessage: () => '', shouldRegister: toolOn, stealth: false });
                } catch (err) { log.warn('[Dooms World Engine] the dice tool could not be given to SillyTavern; rolls are asked for with a tag', err); }
            }
        },

        rules,

        /** Whether the reply that was last being written was stopped by the player, not by the dice at a call of its own. Reading aloud asks, so a reply stopped by hand is not read. */
        stoppedByPlayer: () => stopped,

        /** For the picker by the message box: who can roll, on what, and by which rules. Null when no chapter is in play. */
        table() {
            const current = play.current();
            if (!current) return null;
            return { players: current.players, attributes: (current.library && current.library.attributes) || [], rules: rules() };
        },

        /**
         * The player's own roll, made now: the tag to add to the message
         * being sent, or null when it can't be rolled.
         * @param {object} pick  as the picker holds it: { who, attributeId, how, difficulty, edge, why }
         */
        rollOwn(pick) {
            const current = play.current();
            if (!current) return null;
            const r = rules();
            const who = current.players.find(p => p.id === pick.who) || current.players[0];
            const save = pick.how === SAVE;
            return ownRoll({ who, attributeId: pick.attributeId, skillId: save ? '' : pick.how, save, difficulty: pick.difficulty, edge: pick.edge, why: pick.why }, { attributes: current.library.attributes, rules: r }, int);
        },

        // ─── Settings ───────────────────────────────────────────────────────

        /** What the Dice section of Settings shows (src/diceScreens.js). */
        view() {
            const current = play.current();
            return { rules: rules(), stats: current && current.library ? current.library.attributes.length : null };
        },

        /** A Settings button was pressed. Answers whether it was one of these. */
        act(action) {
            if (!action.startsWith('dice-')) return false;
            const next = changed(rules(), action);
            if (!next) return false;
            prefs.set(normalizeRules(next));
            Promise.resolve(play.refresh()).catch(err => log.warn('[Dooms World Engine] the narrator was not told the dice\'s new rules; it will be with the next reply', err));    // not waited for: the Settings screen draws at once
            return true;
        },

        /** The difficulty words with the rules' numbers. */
        difficulties: () => difficultyTable(rules()),
    };
}
