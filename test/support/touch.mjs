/**
 * A finger for tests that need one: touch events sent through the browser
 * itself (not made up in the page), so its own scrolling, its late clicks
 * and its touch-action rules all take part. For a page opened with
 * `hasTouch: true`. Chromium only.
 */

/**
 * @param {import('playwright').Page} page
 * @returns {Promise<{ drag: Function, lift: Function, tap: Function, knock: Function }>}
 */
export async function makeFinger(page) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });

    /**
     * Put down at one place and moved to another in steps, where it rests a moment before it lifts (left
     * down with `hold`). The rest matters: a finger lifted while still moving fast is a fling, and for
     * about half a second after one the browser itself sends no click for a tap, as it does when a tap
     * stops a list that is still rolling. `rest: 0` is that fling.
     */
    async function drag(x0, y0, x1, y1, { steps = 10, ms = 22, hold = false, rest = 140 } = {}) {
        await send('touchStart', [{ x: x0, y: y0, id: 1 }]);
        for (let i = 1; i <= steps; i++) {
            await page.waitForTimeout(ms);
            await send('touchMove', [{ x: Math.round(x0 + (x1 - x0) * i / steps), y: Math.round(y0 + (y1 - y0) * i / steps), id: 1 }]);
        }
        if (hold) return;
        if (rest) await page.waitForTimeout(rest);
        await send('touchEnd', []);
    }

    /** Lifts a finger that `drag` left down. */
    const lift = () => send('touchEnd', []);

    /** One tap, the finger down for `held` ms. */
    async function tap(x, y, { held = 30 } = {}) {
        await send('touchStart', [{ x, y, id: 1 }]);
        await page.waitForTimeout(held);
        await send('touchEnd', []);
    }

    /** Three quick taps on one spot. */
    async function knock(x, y) {
        for (let i = 0; i < 3; i++) { await tap(x, y); if (i < 2) await page.waitForTimeout(70); }
    }

    return { drag, lift, tap, knock };
}
