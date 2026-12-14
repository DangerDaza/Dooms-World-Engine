/**
 * Turning a picked image file into a portrait: at most 1024 pixels on the
 * long side, as WebP where the browser can write it (PNG otherwise).
 * Browser only. A scene picture is kept the same way, at a larger size
 * (index.js), and uses the `width` and `height` answered with it.
 */

export const MAX_SIDE = 1024;

export async function fileToPortrait(file, maxSide = MAX_SIDE) {
    if (!file || !/^image\//.test(file.type)) throw new Error('That file is not a picture');
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    if (bitmap.close) bitmap.close();
    const url = canvas.toDataURL('image/webp', 0.9);
    const m = /^data:(image\/[a-z]+);base64,(.*)$/.exec(url);
    if (!m) throw new Error('The picture could not be read');
    return { type: m[1], base64: m[2], width: w, height: h };
}
