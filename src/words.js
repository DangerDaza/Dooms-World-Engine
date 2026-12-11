/** Small wordings the screens share. Pure. */

/** "1 story", "3 stories". */
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How long ago something changed, in words; '' when it never has. */
export function when(ms, now) {
    if (!ms) return '';
    const days = Math.floor((now - ms) / 86400000);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 30) return `${days} days ago`;
    return new Date(ms).toLocaleDateString();
}
