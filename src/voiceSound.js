/**
 * Reading aloud: the sound itself. The one voice file that makes any: a
 * single <audio> element of Dooms World Engine's own (SillyTavern's is
 * never touched), handed to the player (src/voicePlayer.js) as `sound`.
 *
 * One element is used for everything, on purpose. A phone only lets a
 * page play sound that a tap asked for, but once an element has played
 * after a tap it may go on playing by itself. So `prime` plays a moment
 * of silence on it when the person taps something of the voices' or sends
 * a message, and a reply that arrives later can then be read without
 * another tap. While something plays, the phone's lock screen shows what
 * it is and a way to stop it (the browser's media session), and the sound
 * carries on with the screen locked for as long as the browser allows.
 */

import { silence } from './voiceWav.js';

/**
 * @param {object} deps
 * @param {Window} deps.win
 * @param {() => void} [deps.onStop]  the person asked for quiet from outside the page (the lock screen, a headset button)
 */
export function makePageSound({ win, onStop = () => {} }) {
    let el = null;
    let settle = null;      // ends the play that is running: (how) => void
    let hush = '';          // the address of the moment of silence
    let primed = false;
    let wired = false;

    const audio = () => {
        if (!el) { el = new win.Audio(); el.preload = 'auto'; }
        return el;
    };
    const session = () => (win.navigator && win.navigator.mediaSession) || null;

    function wire() {
        const s = session();
        if (wired || !s) return;
        wired = true;
        for (const what of ['pause', 'stop']) {
            try { s.setActionHandler(what, () => onStop()); } catch { /* this browser has no such button */ }
        }
    }

    return {
        /** A sound as an address the element can play. */
        load: (blob) => win.URL.createObjectURL(blob),
        unload(address) { if (String(address).startsWith('blob:')) win.URL.revokeObjectURL(address); },

        /**
         * Plays one sound to its end. Resolves 'ended', or 'stopped' when
         * something else was played or `stop` was called first; rejects when
         * the browser won't play it (a NotAllowedError before any tap).
         */
        play(address, rate = 1) {
            const a = audio();
            if (settle) settle('stopped');
            wire();
            return new Promise((resolve, reject) => {
                const mine = (how) => {
                    if (settle !== mine) return;
                    settle = null;
                    a.onended = null;
                    a.onerror = null;
                    if (how instanceof Error) reject(how); else resolve(how);
                };
                settle = mine;
                a.onended = () => mine('ended');
                a.onerror = () => mine(new Error('the sound could not be played'));
                a.src = address;
                a.defaultPlaybackRate = rate;
                a.playbackRate = rate;
                const started = a.play();
                if (started && typeof started.catch === 'function') started.catch((err) => mine(err instanceof Error ? err : new Error(String(err))));
            });
        },

        stop() {
            if (settle) settle('stopped');
            if (el) { try { el.pause(); } catch { /* nothing was playing */ } }
            const s = session();
            if (s) { try { s.playbackState = 'none'; } catch { /* not kept by this browser */ } }
        },

        rate(next) { if (el) { el.defaultPlaybackRate = next; el.playbackRate = next; } },

        /** Called from a tap: lets the element play by itself later. Does nothing while something is playing, or once it has worked. */
        prime() {
            if (primed || settle) return;
            const a = audio();
            if (!hush) hush = win.URL.createObjectURL(new win.Blob([silence()], { type: 'audio/wav' }));
            try {
                a.src = hush;
                const started = a.play();
                if (started && typeof started.then === 'function') started.then(() => { primed = true; }, () => {});
                else primed = true;
            } catch { /* the next tap tries again */ }
        },

        /** What the lock screen says is playing. */
        now({ title = '', by = 'Dooms World Engine' } = {}) {
            const s = session();
            if (!s || typeof win.MediaMetadata !== 'function') return;
            try { s.metadata = new win.MediaMetadata({ title, artist: by }); s.playbackState = 'playing'; } catch { /* not kept by this browser */ }
        },
    };
}
