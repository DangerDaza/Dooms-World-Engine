/**
 * The one prompt registry. Every piece of text Dooms World Engine adds to
 * a prompt is an entry here, with a key, a label and where it goes, so
 * one place writes them all, one place clears them all, and an inspector
 * can list them. Pure: entries build text from the chapter in play.
 *
 * `where`: 'prompt' (with the character card, before the chat) or 'chat'
 * (inside the chat history at `depth` messages from the end).
 */

const lines = (...parts) => parts.filter(p => p && String(p).trim()).join('\n');

function section(label, rec, nameKey = 'name') {
    if (!rec) return '';
    const name = rec[nameKey] || '';
    return lines(`${label}: ${name}`.trim(), rec.about || '');
}

function playersBlock(players) {
    if (!players.length) return '';
    return lines('Player characters, played by the user:', ...players.map(p => {
        const head = p.pronouns ? `${p.name} (${p.pronouns})` : p.name;
        return `- ${head}${p.description ? `: ${p.description.replace(/\n+/g, ' ')}` : ''}`;
    }));
}

export const REGISTRY = Object.freeze([
    {
        key: 'dwe-narrator',
        label: 'Narrator and setting',
        where: 'prompt',
        depth: 0,
        build: ({ world, campaign, story, chapter, players }) => lines(
            'You are the narrator of an ongoing roleplay. Describe the world and voice every character in it except the player characters, who are played by the user. Never write the player characters\' actions, words or thoughts.',
            '',
            section('World', world),
            section('Campaign', campaign),
            section('Story', story),
            chapter && chapter.title ? `Chapter: ${chapter.title}` : '',
            '',
            playersBlock(players),
        ).replace(/\n{3,}/g, '\n\n').trim(),
    },
]);

/** Every entry's text for the chapter in play; '' for each when no chapter is (so it's cleared). */
export function buildPrompts(play, registry = REGISTRY) {
    return registry.map(e => ({ key: e.key, label: e.label, where: e.where, depth: e.depth, text: play ? e.build(play) : '' }));
}
