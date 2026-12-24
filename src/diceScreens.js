/**
 * Dice on the page: a roll's box in Doom Scroll, the picker and the waiting
 * roll by the message box, and the Dice section of Settings. Pure: data
 * in, markup out. dice.css draws them.
 *
 * A roll's box, where its tag sits in a message:
 *
 *     <div class="dwe-roll dwe-roll-fail" style="--dwe-char:#7fb4ff">
 *         <span class="dwe-roll-die">…<b>14</b></span>
 *         <div class="dwe-roll-main">who and what · the sum · what was at stake</div>
 *         <span class="dwe-roll-out">Failed</span>
 *     </div>
 */

import { esc } from './html.js';
import { formatModifier } from './stats.js';
import { readRoll, numbersOf, titleOf, againstOf, bonusOf, difficultyTable, sheetBonus, EDGES, OFTEN, MAX_DC, MIN_DC, MAX_PROFICIENCY, CHECK, SAVE } from './dice.js';

/** A d20 seen face on, drawn for this project. `currentColor`, so the theme colours it. */
export const DIE = '<svg class="dwe-die" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M12 2 20.7 7v10L12 22 3.3 17V7z"/><path class="dwe-die-faces" d="M12 6.8 17.6 16H6.4zM12 6.8 3.3 7M12 6.8 20.7 7M6.4 16 3.3 7M6.4 16 3.3 17M6.4 16 12 22M17.6 16 20.7 7M17.6 16 20.7 17M17.6 16 12 22M12 2v4.8"/></svg>';
/** The same die's outline alone, to hold the number a roll came up with. */
const DIE_OUTLINE = '<svg class="dwe-die" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><path d="M12 2 20.7 7v10L12 22 3.3 17V7z"/></svg>';

const NOTES = {
    'no-sheet': (who) => `${who} has no sheet in the Workshop, so nothing was added.`,
    'no-stat': (who, f) => (f.stat ? `"${f.stat}" is not on the stat list, so nothing was added.` : 'No stat was named, so nothing was added.'),
};

/** "Passed", "Failed", or the natural that decided it. */
export function outcomeWord(fields) {
    const n = numbersOf(fields);
    if (n.crit) return n.passed ? 'Natural 20' : 'Natural 1';
    return n.passed ? 'Passed' : 'Failed';
}

/**
 * A roll's box, from its tag as the message holds it.
 * @param {string} tag
 * @param {object} [opt]
 * @param {object} [opt.cast]       src/cast.js, for the roller's name and colour
 * @param {boolean} [opt.streaming] the message is still being written: a call in it is about to be rolled
 * @returns {string}  '' when the text isn't a roll's tag
 */
export function rollHtml(tag, { cast = null, streaming = false } = {}) {
    const roll = readRoll(tag);
    if (!roll) return '';
    const f = roll.fields;
    const look = cast && f.who ? cast.lookOf({ name: f.who }) : null;
    const who = (look && look.name) || f.who || 'Someone';
    const style = look ? ` style="${esc(`--dwe-char:${look.color}`)}"` : '';
    const title = titleOf(roll.kind, f);
    const head = `<div class="dwe-roll-head"><span class="dwe-roll-who">${esc(who)}</span><span class="dwe-roll-what">${esc(title)}</span></div>`;
    const why = f.why ? `<span class="dwe-roll-why">${esc(f.why)}</span>` : '';
    if (!roll.rolled) {
        const state = streaming ? 'Rolling…' : 'Not rolled';
        return `<div class="dwe-roll dwe-roll-wait${streaming ? ' dwe-roll-rolling' : ''}"${style} role="group" aria-label="${esc(`${who}: ${title}. ${state}`)}">
            <span class="dwe-roll-die" aria-hidden="true">${DIE}</span>
            <div class="dwe-roll-main">${head}<div class="dwe-roll-sum">${state}</div>${why ? `<div class="dwe-roll-notes">${why}</div>` : ''}</div>
        </div>`;
    }
    const n = numbersOf(f);
    const out = outcomeWord(f);
    const added = n.prof ? `${formatModifier(n.mod)} ${esc(f.stat || 'stat')}, ${formatModifier(n.prof)} practised` : '';
    const notes = [
        n.dice.length > 1 ? `<span>${f.edge === 'advantage' ? 'Advantage' : 'Disadvantage'}: the ${f.edge === 'advantage' ? 'higher' : 'lower'} of ${n.dice.join(' and ')}</span>` : '',
        added ? `<span>${added}</span>` : '',
        why,
        NOTES[f.note] ? `<span class="dwe-roll-warn">${esc(NOTES[f.note](who, f))}</span>` : '',
        n.was ? `<span class="dwe-roll-warn">Set by you. The die first showed ${n.was}.</span>` : '',
    ].filter(Boolean).join('');
    const cls = `dwe-roll ${n.passed ? 'dwe-roll-pass' : 'dwe-roll-fail'}${n.crit ? ' dwe-roll-crit' : ''}`;
    return `<div class="${cls}"${style} role="group" aria-label="${esc(`${who}: ${title}. ${out}`)}">
        <span class="dwe-roll-die" aria-hidden="true">${DIE_OUTLINE}<b>${n.kept}</b></span>
        <div class="dwe-roll-main">${head}<div class="dwe-roll-sum">d20 <b>${n.kept}</b> ${esc(bonusOf(f))} = <b>${n.total}</b> <span class="dwe-roll-vs">vs ${esc(againstOf(f))}</span></div>${notes ? `<div class="dwe-roll-notes">${notes}</div>` : ''}</div>
        <span class="dwe-roll-out">${out}</span>
    </div>`;
}

/** A roll's tag as a note tag (NOTE_TAGS in src/speech.js): its box, where the tag stood in the message. */
export const rollNote = (note, { cast = null, streaming = false } = {}) => rollHtml(note.raw, { cast, streaming });

// ─── By the message box ─────────────────────────────────────────────────────

/** The die button that sits by the message box. `waiting`: a roll is set to ride on the next message. */
export const dieButton = (waiting = false) => `<button type="button" class="dwe-btn dwe-dice-open${waiting ? ' dwe-dice-set' : ''}" data-action="dice-open" aria-label="${waiting ? 'Change the roll that is waiting' : 'Roll a check'}" title="${waiting ? 'Change the roll that is waiting' : 'Roll a check'}">${DIE}</button>`;

const option = (name, value, label, chosen, extra = '') => `<label class="dwe-dice-opt"><input type="radio" name="${name}" value="${esc(value)}" data-action="dice-pick"${chosen ? ' checked' : ''}><span>${label}${extra}</span></label>`;
const group = (legend, body) => `<fieldset class="dwe-dice-group"><legend>${legend}</legend><div class="dwe-dice-opts">${body}</div></fieldset>`;

/**
 * What a pick comes to, for showing it before it is rolled:
 * { who, attribute, skill, kind, word, mod, prof } or null when it can't be rolled.
 */
export function readPick(pick, { players, attributes, rules }) {
    const who = players.find(p => p.id === pick.who) || players[0] || null;
    const attribute = attributes.find(a => a.id === pick.attributeId) || attributes[0] || null;
    if (!who || !attribute) return null;
    const save = pick.how === SAVE;
    const skill = save ? null : attribute.skills.find(s => s.id === pick.how) || null;
    const table = difficultyTable(rules);
    const word = table.find(d => d.id === pick.difficulty) || table.find(d => d.id === rules.usual);
    return { who, attribute, skill, kind: save ? SAVE : CHECK, word, edge: EDGES.includes(pick.edge) ? pick.edge : '', why: String(pick.why || ''), ...sheetBonus(who, attribute, { skillId: skill ? skill.id : '', save, rules }) };
}

/** A pick in a few words: "Jack: Dexterity (Stealth) check, Hard". */
export function pickLine(read, { named = true } = {}) {
    const title = titleOf(read.kind, { stat: read.attribute.name, skill: read.skill ? read.skill.name : '' });
    return `${named ? `${read.who.name}: ` : ''}${title}, ${read.word.label}${read.edge ? `, with ${read.edge}` : ''}`;
}

/**
 * The picker: who rolls, on what, how hard it is.
 * @param {object} pick   { who, attributeId, how ('' plain, a skill's id, or 'save'), difficulty, edge, why, more (the fold is open) }
 * @param {object} table  { players, attributes, rules }
 */
export function pickerHtml(pick, table) {
    const { players, attributes, rules } = table;
    const close = '<button type="button" class="dwe-close dwe-dice-close" data-action="dice-cancel" aria-label="Close" title="Close">✕</button>';
    if (!attributes.length) {
        return `<div class="dwe-dice-pick"><div class="dwe-dice-pick-head"><h2 class="dwe-h2">Roll a check</h2>${close}</div>
            <p class="dwe-item-meta">There are no stats to roll on yet. Add some under Characters, then Stats, and give your characters their scores. They will show here.</p></div>`;
    }
    const read = readPick(pick, table);
    const bonus = (attribute, how) => { const b = sheetBonus(read.who, attribute, { skillId: how === SAVE ? '' : how, save: how === SAVE, rules }); return b.mod + b.prof; };
    const who = players.length > 1 ? group('Who rolls', players.map(p => option('who', p.id, esc(p.name), p.id === read.who.id)).join('')) : '';
    const stats = group('On what', attributes.map(a => option('attributeId', a.id, esc(a.abbr), a.id === read.attribute.id, ` <b>${formatModifier(bonus(a, ''))}</b>`)).join(''));
    const practisedSave = read.who.stats.saves.includes(read.attribute.id);
    const hows = group('How', [
        option('how', '', 'Plain roll', read.kind === CHECK && !read.skill),
        ...read.attribute.skills.map(s => option('how', s.id, esc(s.name), !!read.skill && read.skill.id === s.id, read.who.stats.skills.includes(s.id) ? ' <i class="dwe-dice-dot" title="Practised">●</i>' : '')),
        option('how', SAVE, 'Saving throw', read.kind === SAVE, practisedSave ? ' <i class="dwe-dice-dot" title="Resists well">●</i>' : ''),
    ].join(''));
    const levels = group('How hard', difficultyTable(rules).map(d => option('difficulty', d.id, esc(d.label), d.id === read.word.id, ` <b>${d.dc}</b>`)).join(''));
    const edges = group('Edge', [option('edge', '', 'None', !read.edge), option('edge', 'advantage', 'Advantage', read.edge === 'advantage'), option('edge', 'disadvantage', 'Disadvantage', read.edge === 'disadvantage')].join(''));
    const total = read.mod + read.prof;
    const sum = `${esc(read.who.name)} rolls a d20 ${esc(formatModifier(total))}${read.edge ? ` with ${read.edge}` : ''} against ${read.word.dc}.${read.prof ? ` ${esc(formatModifier(read.mod))} ${esc(read.attribute.name)}, ${esc(formatModifier(read.prof))} practised.` : ''}`;
    return `<form class="dwe-dice-pick" data-action="dice-ready" aria-label="Roll a check">
        <div class="dwe-dice-pick-head"><h2 class="dwe-h2">Roll a check</h2>${close}</div>
        <div class="dwe-dice-pick-body">
            ${who}${stats}${hows}${levels}
            <details class="dwe-dice-more"${read.edge || read.why || pick.more ? ' open' : ''}><summary>More</summary>
                ${edges}
                <label class="dwe-dice-why"><span>What could go wrong (optional)</span><input class="dwe-input" type="text" name="why" maxlength="200" autocomplete="off" value="${esc(read.why)}"></label>
            </details>
        </div>
        <div class="dwe-dice-pick-foot">
            <p class="dwe-dice-sum" role="status">${sum}</p>
            <div class="dwe-actions"><button type="submit" class="dwe-btn dwe-btn-main">Roll when I send</button><button type="button" class="dwe-btn" data-action="dice-cancel">Cancel</button></div>
        </div>
    </form>`;
}

/** The roll that is set to ride on the next message. */
export function waitingHtml(pick, table) {
    const read = readPick(pick, table);
    if (!read) return '';
    return `<div class="dwe-dice-wait" role="status">
        <span class="dwe-dice-wait-die" aria-hidden="true">${DIE}</span>
        <span class="dwe-dice-wait-text"><strong>${esc(pickLine(read, { named: table.players.length > 1 }))}</strong><span class="dwe-item-meta">Rolls when you send your message.</span></span>
        <button type="button" class="dwe-btn" data-action="dice-open">Change</button>
        <button type="button" class="dwe-tool dwe-dice-drop" data-action="dice-drop" aria-label="Drop this roll" title="Drop this roll">✕</button>
    </div>`;
}

// ─── Settings ───────────────────────────────────────────────────────────────

const toggle = (action, on) => `<button type="button" class="dwe-btn" data-action="${action}">${on ? 'Switch off' : 'Switch on'}</button>`;
const choice = (action, label, chosen) => `<button type="button" class="dwe-btn dwe-dice-choice${chosen ? ' dwe-dice-chosen' : ''}" data-action="${action}" aria-pressed="${chosen}">${label}</button>`;
const stepper = (key, label, value, min, max) => `<div class="dwe-dice-step"><span class="dwe-dice-step-name">${label}</span>
    <button type="button" class="dwe-btn" data-action="dice-less-${key}" aria-label="${label}: one less"${value <= min ? ' disabled' : ''}>−</button>
    <output class="dwe-dice-step-value" aria-label="${label}">${value}</output>
    <button type="button" class="dwe-btn" data-action="dice-more-${key}" aria-label="${label}: one more"${value >= max ? ' disabled' : ''}>+</button></div>`;
const rule = (title, about, tools) => `<div class="dwe-dice-rule"><div class="dwe-dice-rule-text"><strong>${title}</strong><span class="dwe-item-meta">${about}</span></div><div class="dwe-actions">${tools}</div></div>`;

/**
 * The Dice section of Settings.
 * @param {{ rules: object, stats: number | null }} view  the rules (src/dice.js) and how many stats the library has (null when not known)
 */
export function diceBlock({ rules, stats = null }) {
    const status = rules.on
        ? 'On. A chapter has a die button by its message box, and rolls show in Doom Scroll. A roll is a d20 plus what the character\'s Workshop sheet adds, against a difficulty. The dice decide; the narrator only plays the result out.'
        : 'Switched off. Nothing is rolled, and the narrator is told nothing about dice. Rolls already in a chapter still show.';
    const none = rules.on && stats === 0
        ? '<p class="dwe-setting-status">There are no stats to roll on yet. Add some under Characters, then Stats.</p>'
        : '';
    const more = !rules.on ? '' : `<div class="dwe-dice-rules">
        ${rule('The narrator calls for rolls', rules.narrator
        ? 'On. When an attempt could fail and failing would matter, the narrator may call for a check or a saving throw. It is rolled at once, where it was called.'
        : 'Off. Only your own rolls, from the die button, are made.', toggle('dice-narrator', rules.narrator))}
        ${!rules.narrator ? '' : rule('For other characters too', rules.others
        ? 'On. Anyone in the scene can be called on, and rolls on their own Workshop sheet.'
        : 'Off. Only the player characters are called on.', toggle('dice-others', rules.others))}
        ${!rules.narrator ? '' : rule('How often', 'Sparingly keeps rolls for when the stakes are real.', choice('dice-often-sparingly', 'Sparingly', rules.often === OFTEN[0]) + choice('dice-often-freely', 'Whenever it could fail', rules.often === OFTEN[1]))}
        ${!rules.narrator ? '' : rule('After the narrator\'s roll', rules.carryOn
        ? 'The narrator carries on by itself and plays the result out in the same reply. This asks the model one more time for each roll.'
        : 'The reply stops at the roll. The result is played out when you send your next message, or press Continue.', choice('dice-carry-on', 'Carry on at once', rules.carryOn) + choice('dice-carry-wait', 'Wait for me', !rules.carryOn))}
        ${rule('Natural 20 and natural 1', rules.crits
        ? 'On. A 20 on the die always succeeds and a 1 always fails, whatever the total.'
        : 'Off. Only the total decides.', toggle('dice-crits', rules.crits))}
        <div class="dwe-dice-numbers">
            <h3 class="dwe-dice-h3">The numbers</h3>
            ${stepper('proficiency', 'Practised adds', rules.proficiency, 0, MAX_PROFICIENCY)}
            ${difficultyTable(rules).map(d => stepper(d.id, d.label, d.dc, MIN_DC, MAX_DC)).join('')}
        </div>
        ${rule('Usual difficulty', 'What your own roll starts on, and what is used when the narrator names none.', difficultyTable(rules).map(d => choice(`dice-usual-${d.id}`, d.label, d.id === rules.usual)).join(''))}
    </div>`;
    return `<section class="dwe-setting dwe-dice-setting">
        <h2 class="dwe-h2">Dice</h2>
        <p class="dwe-setting-status${rules.on ? ' dwe-setting-good' : ''}" role="status">${esc(status)}</p>${none}
        <div class="dwe-actions">${toggle('dice-on', rules.on)}</div>
        ${more}
    </section>`;
}
