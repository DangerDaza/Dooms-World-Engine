/**
 * The player's own roll, by the message box of the chapter view: the die
 * button, the picker it opens, and the roll that waits for the next
 * message. One of the chapter view's tools (src/chapterView.js), and the
 * only dice file that touches the page: its button and its tray, nothing
 * else of the view's.
 *
 * A roll is picked first and rolled when the message is sent: the tag it
 * becomes rides at the end of that message (src/dice.js), so the roll is
 * in the chat, not kept here. All that is kept here is what waits to be
 * rolled, per chapter, and it is lost with the page.
 */

import { dieButton, pickerHtml, waitingHtml } from './diceScreens.js';
import { withRoll } from './dice.js';

const FIELDS = ['who', 'attributeId', 'how', 'difficulty', 'edge', 'why'];

/**
 * @param {object} deps
 * @param {object} deps.dice  src/dicePlay.js
 */
export function makeDiceTray({ dice }) {
    const waiting = new Map();    // chapter id → the pick that rides on the next message
    let last = null;              // the pick made last, so the next one starts from it
    let frame = null;             // the chapter view's frame while this is on it
    let tray = null;
    let chapterId = '';
    let open = false;
    let draft = null;             // what the picker shows while it is open
    let flown = null;             // { chapterId, pick } between a roll going out and SillyTavern taking the message

    function blank(table) {
        const from = last || {};
        return {
            who: table.players.some(p => p.id === from.who) ? from.who : (table.players[0] || {}).id || '',
            attributeId: table.attributes.some(a => a.id === from.attributeId) ? from.attributeId : (table.attributes[0] || {}).id || '',
            how: from.how || '',
            difficulty: table.rules.usual,
            edge: '',
            why: '',
        };
    }

    function readForm(form) {
        const data = new FormData(form);
        const pick = {};
        for (const name of FIELDS) pick[name] = String(data.get(name) ?? '');
        const more = form.querySelector('.dwe-dice-more');
        pick.more = !!more && more.open;
        return pick;
    }

    function render() {
        if (!tray) return;
        const table = dice.table();
        const pick = waiting.get(chapterId) || null;
        tray.innerHTML = !table ? '' : open ? pickerHtml(draft || blank(table), table) : pick ? waitingHtml(pick, table) : '';
        const button = frame.querySelector('.dwe-dice-open');
        if (button) {
            const label = pick ? 'Change the roll that is waiting' : 'Roll a check';
            button.classList.toggle('dwe-dice-set', !!pick);
            button.setAttribute('aria-label', label);
            button.title = label;
            button.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
    }

    return {
        /** Nothing of the dice sits in the chapter's header. */
        headHtml: () => '',

        /** Puts the die button by the message box and the tray above it. A chapter that is only read, or with dice off, gets neither. */
        mount(target, play, { reading = false } = {}) {
            frame = null;
            tray = null;
            open = false;
            if (reading || !play || !dice.rules().on) return;
            const compose = target.querySelector('.dwe-ch-compose');
            const send = compose && compose.querySelector('.dwe-ch-send');
            if (!send) return;
            frame = target;
            chapterId = play.chapter.id;
            target.querySelector('.dwe-dice-tray')?.remove();
            target.querySelector('.dwe-dice-open')?.remove();
            compose.insertAdjacentHTML('beforebegin', '<div class="dwe-dice-tray"></div>');
            send.insertAdjacentHTML('beforebegin', dieButton(false));
            tray = target.querySelector('.dwe-dice-tray');
            render();
        },

        unmount() {
            frame = null;
            tray = null;
            open = false;
            draft = null;
        },

        click(action) {
            if (!tray || !action.startsWith('dice-')) return false;
            if (action === 'dice-open') {
                const table = dice.table();
                if (!table) return true;
                open = true;
                draft = waiting.get(chapterId) || blank(table);
            } else if (action === 'dice-cancel') {
                open = false;
            } else if (action === 'dice-drop') {
                waiting.delete(chapterId);
                open = false;
            } else return false;
            render();
            return true;
        },

        /** Something in the picker was chosen: it is drawn again, so the skills and the sum follow. */
        change(input) {
            if (!tray || input.dataset.action !== 'dice-pick' || !input.form) return false;
            const { name, value } = input;
            draft = readForm(input.form);
            render();
            const again = [...tray.querySelectorAll(`input[name="${name}"]`)].find(el => el.value === value);
            if (again) again.focus({ preventScroll: true });
            return true;
        },

        submit(action, form) {
            if (!tray || action !== 'dice-ready') return false;
            const pick = readForm(form);
            delete pick.more;
            waiting.set(chapterId, pick);
            last = pick;
            open = false;
            render();
            const box = frame.querySelector('.dwe-ch-box');
            if (box) box.focus();
            return true;
        },

        /** Escape closes the picker. False: there was nothing of the dice's to close. */
        escape() {
            if (!tray || !open) return false;
            open = false;
            render();
            return true;
        },

        /**
         * What the player is sending, on its way to SillyTavern: when a roll
         * waits, it is rolled now and its tag added. A roll needs words to
         * ride on, so an empty message leaves it waiting.
         */
        outgoing(text) {
            const pick = waiting.get(chapterId);
            const words = String(text ?? '').trim();
            if (!tray || !pick || !words || words.startsWith('/')) return text;    // a slash command is SillyTavern's, not a message
            const tag = dice.rollOwn(pick);
            if (!tag) return text;
            flown = { chapterId, pick };
            waiting.delete(chapterId);
            open = false;
            render();
            return withRoll(text, tag);
        },

        /** SillyTavern took the message, or didn't: a roll on a message it refused waits again. */
        sent(taken) {
            if (!taken && flown) {
                waiting.set(flown.chapterId, flown.pick);
                render();
            }
            flown = null;
        },
    };
}
