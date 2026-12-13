/**
 * Raw sound as a file a browser can play. Pure.
 *
 * Some services answer with bare samples (16-bit, little-endian, one
 * channel) and no word of what they are; a browser plays that only once
 * it has a WAV file's 44 bytes of header in front. Also makes the short
 * silence the page plays on a tap, so that later sound is allowed
 * (src/voiceSound.js).
 */

const text = (view, at, s) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };

/**
 * @param {Uint8Array} samples  16-bit little-endian samples, one channel
 * @param {number} [rate]       samples a second
 * @returns {Uint8Array} a whole WAV file
 */
export function wavOf(samples, rate = 24000) {
    const data = samples instanceof Uint8Array ? samples : new Uint8Array(samples || 0);
    const size = data.length - (data.length % 2);    // half a sample at the end is no sample
    const out = new Uint8Array(44 + size);
    const view = new DataView(out.buffer);
    text(view, 0, 'RIFF');
    view.setUint32(4, 36 + size, true);
    text(view, 8, 'WAVE');
    text(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);            // plain samples
    view.setUint16(22, 1, true);            // one channel
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 2, true);     // bytes a second
    view.setUint16(32, 2, true);            // bytes a sample
    view.setUint16(34, 16, true);           // bits a sample
    text(view, 36, 'data');
    view.setUint32(40, size, true);
    out.set(data.subarray(0, size), 44);
    return out;
}

/** A moment of silence, as a WAV file. */
export const silence = (ms = 60, rate = 8000) => wavOf(new Uint8Array(Math.max(2, Math.round(rate * ms / 1000) * 2)), rate);

const starts = (bytes, ...codes) => codes.every((c, i) => bytes[i] === c);

/**
 * Whether these bytes already say what kind of sound file they are (WAV,
 * a tagged MP3, Ogg, FLAC), whatever label they travelled under. Anything else
 * from a service that was asked for bare samples is bare samples.
 */
export function namesItself(bytes) {
    if (!bytes || bytes.length < 4) return false;
    return starts(bytes, 0x52, 0x49, 0x46, 0x46)     // RIFF (WAV)
        || starts(bytes, 0x49, 0x44, 0x33)           // ID3 (an MP3 with a tag; one without starts like a quiet sample, so it can't be told)
        || starts(bytes, 0x4f, 0x67, 0x67, 0x53)     // OggS
        || starts(bytes, 0x66, 0x4c, 0x61, 0x43);    // fLaC
}
