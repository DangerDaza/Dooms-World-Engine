/**
 * Stats: the stat list (attributes, each with its skills) and a
 * character's sheet on it. Pure.
 *
 * The list is kept once, with the character library, so a character's
 * sheet means the same thing in every world. Attributes and skills have
 * ids; a character's sheet points at those, so renaming one keeps
 * everyone's scores.
 *
 *   attribute: { id: 'attr_…', name, abbr, skills: [{ id: 'sk_…', name }], from }
 *   sheet:     { scores: { [attributeId]: 1..30 }, skills: [skillId], saves: [attributeId] }
 *
 * A score of 10 is the middle and isn't stored. `skills` are the skills a
 * character is practised in; `saves` the attributes they resist well with.
 */

import { newId } from './model.js';

export const MIN_SCORE = 1;
export const MAX_SCORE = 30;
export const DEFAULT_SCORE = 10;
export const MAX_ATTRIBUTES = 20;
export const MAX_SKILLS = 24;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const line = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const ATTR = /^attr_[a-z0-9]{4,32}$/;
const SKILL = /^sk_[a-z0-9]{4,32}$/;

/** The bonus a score gives a roll: 10 is +0, every two points is one more. */
export const modifier = (score) => Math.floor((score - 10) / 2);
export const formatModifier = (m) => (m >= 0 ? `+${m}` : `−${-m}`);

export function clampScore(v) {
    const n = typeof v === 'string' && v.trim() ? Number(v) : v;
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    return Math.min(MAX_SCORE, Math.max(MIN_SCORE, Math.round(n)));
}

function normalizeSkillList(list) {
    const out = [];
    const ids = new Set();
    const names = new Set();
    for (const s of Array.isArray(list) ? list : []) {
        if (!isObj(s) || !SKILL.test(s.id) || ids.has(s.id)) continue;
        const name = line(s.name, 32);
        if (!name || names.has(name.toLowerCase())) continue;
        ids.add(s.id);
        names.add(name.toLowerCase());
        out.push({ id: s.id, name });
        if (out.length >= MAX_SKILLS) break;
    }
    return out;
}

export function normalizeAttribute(raw) {
    if (!isObj(raw) || !ATTR.test(raw.id)) return null;
    const name = line(raw.name, 32);
    if (!name) return null;
    return {
        id: raw.id,
        name,
        abbr: (line(raw.abbr, 5) || name.slice(0, 3)).toUpperCase(),
        skills: normalizeSkillList(raw.skills),
        from: line(raw.from, 80),    // where an imported attribute came from, so a second import finds it again
    };
}

export function normalizeAttributes(list) {
    const out = [];
    const seen = new Set();
    for (const a of Array.isArray(list) ? list : []) {
        const n = normalizeAttribute(a);
        if (!n || seen.has(n.id)) continue;
        seen.add(n.id);
        out.push(n);
        if (out.length >= MAX_ATTRIBUTES) break;
    }
    return out;
}

/** A character's sheet, made safe. Ids are kept whatever the list holds; pruneSheet drops the dead ones. */
export function normalizeSheet(raw) {
    const r = isObj(raw) ? raw : {};
    const scores = {};
    for (const [id, v] of Object.entries(isObj(r.scores) ? r.scores : {})) {
        const s = clampScore(v);
        if (ATTR.test(id) && s !== null && s !== DEFAULT_SCORE) scores[id] = s;
    }
    const ids = (list, re) => [...new Set((Array.isArray(list) ? list : []).filter(x => typeof x === 'string' && re.test(x)))].sort();
    return { scores, skills: ids(r.skills, SKILL), saves: ids(r.saves, ATTR) };
}

export const scoreOf = (sheet, attributeId) => (sheet && sheet.scores && sheet.scores[attributeId]) || DEFAULT_SCORE;
export const isBlankSheet = (sheet) => !sheet || (!Object.keys(sheet.scores).length && !sheet.skills.length && !sheet.saves.length);

/** The sheet with everything that points at a removed attribute or skill taken out. */
export function pruneSheet(sheet, attributes) {
    const attrs = new Set(attributes.map(a => a.id));
    const skills = new Set(attributes.flatMap(a => a.skills.map(s => s.id)));
    return normalizeSheet({
        scores: Object.fromEntries(Object.entries(sheet.scores).filter(([id]) => attrs.has(id))),
        skills: sheet.skills.filter(id => skills.has(id)),
        saves: sheet.saves.filter(id => attrs.has(id)),
    });
}

/**
 * Skills typed as "Stealth, Sleight of hand": the same skill keeps its id
 * (matched by name, whatever the case), a new name gets a new one.
 */
export function skillsFromText(textValue, existing = [], random = Math.random) {
    const out = [];
    const seen = new Set();
    for (const part of String(textValue || '').split(',')) {
        const name = line(part, 32);
        if (!name || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        const old = existing.find(s => s.name.toLowerCase() === name.toLowerCase());
        out.push({ id: old ? old.id : newId('sk', random), name });
        if (out.length >= MAX_SKILLS) break;
    }
    return out;
}

/**
 * The stat list from the editor's rows: [{ id, name, abbr, skills (text), remove }].
 * A row with an id changes that attribute; without one it adds an attribute;
 * `remove` or an empty name takes it out.
 */
export function attributesFromRows(current, rows, random = Math.random) {
    const out = [];
    for (const row of Array.isArray(rows) ? rows : []) {
        const old = current.find(a => a.id === row.id) || null;
        if (row.remove || !line(row.name, 32)) continue;
        out.push({
            id: old ? old.id : newId('attr', random),
            name: row.name,
            abbr: row.abbr,
            skills: skillsFromText(row.skills, old ? old.skills : [], random),
            from: old ? old.from : '',
        });
    }
    return normalizeAttributes(out);
}

/** A familiar starting list. */
export const CLASSIC_SIX = Object.freeze([
    { name: 'Strength', abbr: 'STR', skills: 'Athletics' },
    { name: 'Dexterity', abbr: 'DEX', skills: 'Acrobatics, Sleight of hand, Stealth' },
    { name: 'Constitution', abbr: 'CON', skills: '' },
    { name: 'Intelligence', abbr: 'INT', skills: 'Arcana, History, Investigation, Nature, Religion' },
    { name: 'Wisdom', abbr: 'WIS', skills: 'Animal handling, Insight, Medicine, Perception, Survival' },
    { name: 'Charisma', abbr: 'CHA', skills: 'Deception, Intimidation, Performance, Persuasion' },
]);
