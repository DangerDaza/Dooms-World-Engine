/**
 * The touch gestures on the Settings screen: a section for the triple tap,
 * one for the sideways swipes (src/gestures.js) and one for the phone's
 * Back (src/phoneBack.js), each with its own
 * switch. Pure: data in, markup out.
 */

import { esc } from './html.js';

const toggle = (action, on) => `<button type="button" class="dwe-btn" data-action="${action}">${on ? 'Switch off' : 'Switch on'}</button>`;

/** What Back does in Doom Scroll once nothing is left to close: the two ways, the chosen one pressed. */
function inChatPart(inChat) {
    const way = (value, words) => `<button type="button" class="dwe-btn${inChat === value ? ' dwe-btn-main' : ''}" data-action="gesture-inchat-${value}" aria-pressed="${inChat === value}">${words}</button>`;
    const line = inChat === 'leave'
        ? 'In Doom Scroll, with nothing left to close, Back tells you once to press it again, and the next press leaves SillyTavern.'
        : 'In Doom Scroll, with nothing left to close, Back does nothing, so you stay in the chat. After eight presses in a row without touching the screen, the browser leaves anyway.';
    return `<p class="dwe-setting-about"><strong>In the chat</strong></p>
        <p class="dwe-setting-status dwe-setting-inchat" role="status">${esc(line)}</p>
        <div class="dwe-actions">${way('stay', 'Do nothing')}${way('leave', 'Warn, then leave')}</div>`;
}

/**
 * @param {{ knock: boolean, swipes: boolean, back?: boolean, inChat?: 'stay'|'leave' }} view  which are on, and what Back does in Doom Scroll
 */
export function gesturesSetting({ knock, swipes, back = true, inChat = 'stay' }) {
    const tap = knock
        ? 'On. In Doom Scroll, three quick taps on one spot slide everything but the chat away: SillyTavern\'s top bar, the chapter\'s bar, Cast View and the D button. Three more, Back or Escape bring it all back. On every other screen, and over SillyTavern\'s own, three taps open the D button\'s menu, even while the D button is switched off. Taps on a button, a link or a text box don\'t count.'
        : 'Switched off. Tapping the screen three times does nothing. The D button opens its menu as before.';
    const swipe = swipes
        ? 'On. In a chapter on a phone, a swipe from left to right anywhere on the chat brings Cast View in from the left, filling the screen, to scroll through. A swipe from right to left brings the Atlas in from the right. Swipe back the other way, or press ✕, to go back to the chat.'
        : 'Switched off. Swiping sideways on a chapter\'s chat does nothing. Cast View stays as the row above the message box.';
    const backLine = back
        ? 'On. On a phone, Back closes whatever is open (a menu, a side page, a panel, a form), or else takes you to the chat you are playing, in Doom Scroll. On SillyTavern\'s own screen it closes SillyTavern\'s drawer or popup, then brings Doom Scroll back. With no chat open it goes up one screen, on up to Worlds, and there asks you to press Back again to leave. The first Back after the page loads, before you have touched it, still leaves: the browser allows nothing else.'
        : 'Switched off. Back on a phone leaves SillyTavern, as the browser does by itself.';
    return `<section class="dwe-setting dwe-setting-knock">
        <h2 class="dwe-h2">Triple tap</h2>
        <p class="dwe-setting-about">For a phone or any touch screen. A mouse does not do it: three clicks select words there.</p>
        <p class="dwe-setting-status${knock ? ' dwe-setting-good' : ''}" role="status">${esc(tap)}</p>
        <div class="dwe-actions">${toggle('gesture-knock', knock)}</div>
    </section>
    <section class="dwe-setting dwe-setting-swipes">
        <h2 class="dwe-h2">Swipes in a chapter</h2>
        <p class="dwe-setting-status${swipes ? ' dwe-setting-good' : ''}" role="status">${esc(swipe)}</p>
        <div class="dwe-actions">${toggle('gesture-swipes', swipes)}</div>
    </section>
    <section class="dwe-setting dwe-setting-back">
        <h2 class="dwe-h2">Back button</h2>
        <p class="dwe-setting-about">For a phone or any touch screen. A mouse and a desk's Back button are left as they are.</p>
        <p class="dwe-setting-status${back ? ' dwe-setting-good' : ''}" role="status">${esc(backLine)}</p>
        <div class="dwe-actions">${toggle('gesture-back', back)}</div>
        ${back ? inChatPart(inChat) : ''}
    </section>`;
}
