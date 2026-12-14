/**
 * The characters' part of "Copy from DES" (src/desCopyRun.js runs it):
 * adds the characters, then copies each one's portrait and mood pictures
 * into Dooms World Engine's own files. Everything it needs is passed in,
 * so it runs under Node in tests.
 *
 * It can be stopped at any point (a closed tab, a locked phone) and run
 * again: characters already added are kept as they are, and the ones
 * still marked `pending` get their pictures on the next run.
 *
 * A campaign's version of a character is brought the same way: added
 * first, then its picture copied. DES keeps one set of mood pictures for
 * a character whatever the campaign, so a version starts with the
 * character's own, and a version whose picture is the very one Base has
 * points at the same file here: versions share pictures until one
 * changes its own.
 */

import { importInto } from './desImport.js';
import { updateCharacter, findCharacter, portraitFileName, expressionFileName, expressionLabel } from './library.js';

/** Where DES keeps a picture, without the mark it adds to get past caches: two addresses that differ only by it are one file. */
const fileOf = (address) => { const a = String(address || ''); if (a.startsWith('data:')) return a; const q = a.search(/[?#]/); return q === -1 ? a : a.slice(0, q); };

const SAVE_EVERY = 5;

/**
 * @param {object} deps
 * @param {object} deps.found        what readDes returned
 * @param {object} deps.characters   the library store
 * @param {(address: string) => Promise<{type: string, base64: string}>} deps.loadPicture  a picture from where DES keeps it
 * @param {(name: string) => Promise<Array<{label: string, address: string}>>} deps.listSprites  DES's mood pictures for a name
 * @param {(progress: {done: number, total: number, name: string}) => void} [deps.onProgress]
 * @param {object} [deps.links]    which campaign each DES campaign's versions go to (src/desImport.js planImport)
 * @param {object[]} [deps.places] every campaign there is (src/versions.js placesIn)
 * @returns {Promise<{library: object, added: number, versions: number, colours: number, loras: number, pictures: number, expressions: number, missed: string[]}>}
 */
export async function runDesImport({ found, characters, loadPicture, listSprites, onProgress = () => {}, links = {}, places = [], now = () => Date.now(), random = Math.random, log = console }) {
    const first = importInto(await characters.load(), found, { now: now(), random, links, places });
    let library = await characters.save(first.library);
    const byKey = new Map(found.characters.map(c => [c.key, c]));
    const owed = (c) => c.imported.pending || c.versions.some(v => v.imported && v.imported.pending);
    const todo = library.characters.filter(c => c.imported && c.imported.from === 'des' && owed(c));
    const summary = { added: first.added.length, versions: first.plan.versions.length, colours: first.plan.colours.length, loras: first.plan.loras.length, pictures: 0, expressions: 0, missed: [] };
    let stamp = now();
    let sinceSave = 0;

    for (let i = 0; i < todo.length; i++) {
        const c = todo[i];
        const source = byKey.get(c.imported.key);
        onProgress({ done: i, total: todo.length, name: c.name });
        const fields = { imported: { ...c.imported, pending: false } };
        let missed = false;
        const basePending = c.imported.pending;

        if (basePending && source && source.picture && !c.portrait) {
            try {
                const pic = await loadPicture(source.picture);
                const file = portraitFileName(c.id, pic.type, ++stamp);
                if (!file) throw new Error('Unsupported picture type');
                await characters.savePortrait(file, pic.base64);
                fields.portrait = file;
                summary.pictures++;
            } catch (err) {
                log.warn(`[Dooms World Engine] portrait of ${c.name} not copied`, err);
                missed = true;
            }
        }

        if (basePending && source) {
            let sprites = [];
            try { sprites = await listSprites(source.name); } catch (err) { log.warn(`[Dooms World Engine] mood pictures of ${c.name} not listed`, err); missed = true; }
            const expressions = { ...c.expressions };
            for (const sprite of Array.isArray(sprites) ? sprites : []) {
                const label = expressionLabel(sprite && sprite.label);
                if (!label || expressions[label] || !sprite.address) continue;
                try {
                    const pic = await loadPicture(sprite.address);
                    const file = expressionFileName(c.id, label, pic.type, ++stamp);
                    if (!file) throw new Error('Unsupported picture type');
                    await characters.savePortrait(file, pic.base64);
                    expressions[label] = file;
                    summary.expressions++;
                } catch (err) {
                    log.warn(`[Dooms World Engine] ${label} picture of ${c.name} not copied`, err);
                    missed = true;
                }
            }
            fields.expressions = expressions;
        }

        // Each campaign's version still owed its pictures.
        const portrait = fields.portrait || c.portrait;
        const moods = fields.expressions || c.expressions;
        fields.versions = [];
        for (const v of c.versions) {
            if (!v.imported || !v.imported.pending) { fields.versions.push(v); continue; }
            const from = source ? (source.versions || []).find(x => x.campaign === v.imported.campaign) : null;
            const next = { ...v, expressions: Object.keys(v.expressions).length ? v.expressions : { ...moods }, imported: { ...v.imported, pending: false } };
            if (from && from.picture && !v.portrait) {
                if (portrait && fileOf(from.picture) === fileOf(source.picture)) next.portrait = portrait;
                else {
                    try {
                        const pic = await loadPicture(from.picture);
                        const file = portraitFileName(c.id, pic.type, ++stamp);
                        if (!file) throw new Error('Unsupported picture type');
                        await characters.savePortrait(file, pic.base64);
                        next.portrait = file;
                        summary.pictures++;
                    } catch (err) {
                        log.warn(`[Dooms World Engine] portrait of ${c.name} for ${v.imported.name || 'a campaign'} not copied`, err);
                        missed = true;
                    }
                }
            }
            fields.versions.push(next);
        }

        if (missed) summary.missed.push(c.name);
        const before = findCharacter(library, c.id);
        library = updateCharacter(library, c.id, fields, before ? before.updatedAt : now());
        if (++sinceSave >= SAVE_EVERY) { library = await characters.save(library); sinceSave = 0; }
    }

    library = await characters.save(library);
    onProgress({ done: todo.length, total: todo.length, name: '' });
    return { library, ...summary };
}
