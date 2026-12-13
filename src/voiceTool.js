/**
 * Reading aloud in the chapter view: the speaker in the header, the
 * speaker on each message, and the light on the line being read. One of
 * the chapter view's tools (src/chapterView.js), and the only voice file
 * that touches the chapter view's page: its own two buttons and one class
 * on a row, nothing else of the view's.
 *
 * Everything it knows it asks of src/voicePlay.js, which it tells which
 * chapter is up, what the chat did and what was pressed. It keeps no
 * listener of its own on the chat (`heard` is how a tool hears it).
 *
 * The header button lives in a slot of its own (dwe-voice-slot), so it
 * can change between "read new replies", "don't" and "stop" without the
 * header being drawn again. A message's speaker is drawn by the chapter
 * view with the message's other buttons (`footHtml`); when what it should
 * say changes, the view is asked for a look (`ctx.redraw`).
 */

import { voiceHead, voiceFoot } from './voiceScreens.js';

const NOW = 'dwe-voice-now';        // on the row being read
const VOICED = 'dwe-ch-voiced';     // on the frame while reading aloud is on: a finished chapter then keeps its speakers (voice.css)

/**
 * @param {object} deps
 * @param {object} deps.voices  src/voicePlay.js
 * @param {(text: string) => void} [deps.say]  a short passing notice
 */
export function makeVoiceTool({ voices, say = () => {} }) {
    let frame = null;       // the chapter view's frame while this is on it
    let ctx = null;
    let on = false;         // reading aloud is switched on (it is only ever changed in Settings, away from this view)
    let finished = false;   // a finished chapter is being read
    let lit = [];           // the rows marked as being read
    let drawn = null;       // the header button as it was last drawn
    let unhear = null;

    const busy = (state) => !!state.key || state.queued > 0;
    const head = (state = voices.state()) => voiceHead({ on, auto: voices.get().auto, busy: busy(state), reading: finished });

    /** Puts the header button right, when it differs from what is there. */
    function drawHead(state) {
        if (!frame) return;
        const html = head(state);
        if (html === drawn) return;
        const slot = frame.querySelector('.dwe-voice-slot');
        if (!slot) return;
        const had = slot.contains(frame.ownerDocument.activeElement);
        slot.innerHTML = html;
        drawn = html;
        if (had) { const btn = slot.querySelector('button'); if (btn) btn.focus({ preventScroll: true }); }    // the button that was pressed has just been replaced
    }

    /** Marks the rows of the line being said, and no others. */
    function light(state) {
        for (const node of lit) node.classList.remove(NOW);
        lit = [];
        if (!frame || state.fetching || !state.key.startsWith('msg:')) return;
        const body = frame.querySelector(`.dwe-msg[data-i="${Number(state.key.slice(4))}"] .dwe-msg-body`);
        if (!body) return;
        for (const row of state.rows) {
            const node = body.children[row];
            if (node) { node.classList.add(NOW); lit.push(node); }
        }
    }

    function follow(state) {
        drawHead(state);
        light(state);
        if (ctx) ctx.redraw();    // a message's speaker says Stop while that message is read
    }

    return {
        name: 'voice',

        /** Called before anything of the view is drawn, so it is also where this learns whether reading aloud is on. */
        headHtml(play, { reading = false } = {}) {
            on = voices.get().on;
            finished = !!reading;
            drawn = on ? head() : '';
            return on ? `<span class="dwe-voice-slot">${drawn}</span>` : '';
        },

        footHtml({ i, kind }) {
            return on ? voiceFoot({ i, on, kind, reads: voices.reads(i) }) : '';
        },

        mount(target, play, context) {
            frame = null;
            ctx = null;
            lit = [];
            if (unhear) { unhear(); unhear = null; }
            if (!on || !play) return;
            frame = target;
            ctx = context;
            frame.classList.add(VOICED);
            voices.enter({ chat: context.chat, record: play, reading: !!context.reading });
            unhear = voices.onChange(follow);
        },

        renew(play) {
            if (frame && play) voices.renew(play);
        },

        unmount() {
            if (unhear) { unhear(); unhear = null; }
            if (frame) voices.leave();
            frame = null;
            ctx = null;
            lit = [];
            drawn = null;
        },

        click(action, btn) {
            if (!frame || !action.startsWith('voice-')) return false;
            if (action === 'voice-read') { voices.toggle(Number(btn.dataset.i)); return true; }
            if (action === 'voice-quiet') { voices.stop(); return true; }
            if (action === 'voice-auto') {
                voices.click('voice-auto-toggle');
                say(voices.get().auto ? 'New replies are read aloud from here on.' : 'New replies are no longer read aloud. The speaker on a message still reads it.');
                drawHead(voices.state());
                return true;
            }
            return false;
        },

        /** The chat changed. A row that was lit may have been drawn again without its mark. */
        heard(what, ...details) {
            if (!frame) return;
            voices.heard(what, ...details);
            light(voices.state());
        },

        /** The player is sending a message. Nothing rides on it: the reading simply ends, since the story has moved on. */
        outgoing() {
            if (frame) voices.outgoing();
        },
    };
}
