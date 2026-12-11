/**
 * Running the import from DES: adds the characters, then copies each
 * one's portrait and mood pictures into Dooms World Engine's own files.
 * Everything it needs is passed in, so it runs under Node in tests.
 *
 * It can be stopped at any point (a closed tab, a locked phone) and run
 * again: characters already added are kept as they are, and the ones
 * still marked `pending` get their pictures on the next run.
 */

import { importInto } from './desImport.js';
import { updateCharacter, findCharacter, portraitFileName, expressionFileName, expressionLabel } from './library.js';

const SAVE_EVERY = 5;

/**
 * @param {object} deps
 * @param {object} deps.found        what readDes returned
 * @param {object} deps.characters   the library store
 * @param {(address: string) => Promise<{type: string, base64: string}>} deps.loadPicture  a picture from where DES keeps it
 * @param {(name: string) => Promise<Array<{label: string, address: string}>>} deps.listSprites  DES's mood pictures for a name
 * @param {(progress: {done: number, total: number, name: string}) => void} [deps.onProgress]
 * @returns {Promise<{library: object, added: number, colours: number, pictures: number, expressions: number, missed: string[]}>}
 */
export async function runDesImport({ found, characters, loadPicture, listSprites, onProgress = () => {}, now = () => Date.now(), random = Math.random, log = console }) {
    const first = importInto(await characters.load(), found, { now: now(), random });
    let library = await characters.save(first.library);
    const byKey = new Map(found.characters.map(c => [c.key, c]));
    const todo = library.characters.filter(c => c.imported && c.imported.from === 'des' && c.imported.pending);
    const summary = { added: first.added.length, colours: first.plan.colours.length, pictures: 0, expressions: 0, missed: [] };
    let stamp = now();
    let sinceSave = 0;

    for (let i = 0; i < todo.length; i++) {
        const c = todo[i];
        const source = byKey.get(c.imported.key);
        onProgress({ done: i, total: todo.length, name: c.name });
        const fields = { imported: { ...c.imported, pending: false } };
        let missed = false;

        if (source && source.picture && !c.portrait) {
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

        if (source) {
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

        if (missed) summary.missed.push(c.name);
        const before = findCharacter(library, c.id);
        library = updateCharacter(library, c.id, fields, before ? before.updatedAt : now());
        if (++sinceSave >= SAVE_EVERY) { library = await characters.save(library); sinceSave = 0; }
    }

    library = await characters.save(library);
    onProgress({ done: todo.length, total: todo.length, name: '' });
    return { library, ...summary };
}
