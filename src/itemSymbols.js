/**
 * The symbols an item can carry: small line drawings, by id. Pure.
 *
 * Like the campaign symbols (src/icons.js), every one was drawn for Dooms
 * World Engine on a 24 by 24 grid and none is taken from an icon set, so
 * they are covered by this repository's own licence and nothing else; keep
 * it that way when adding one. Some of the campaign symbols are also an
 * item's (a sword is a sword): those are borrowed from that list by id and
 * not drawn twice.
 *
 * An item keeps only the id (its `icon`), or '' to have one picked from its
 * name (`symbolFor`). Never reuse or rename an id: an item whose id this
 * list no longer has is shown with the one its name picks.
 */

import { esc } from './html.js';
import { ICONS } from './icons.js';

const dot = (x, y, r = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const borrowed = new Map(ICONS.map(i => [i.id, i]));
/** A campaign symbol that is also an item's, under the same id. */
const from = (id, label) => ({ id, label: label || borrowed.get(id).label, body: borrowed.get(id).body });

/** In the order the picker shows them: the plain ones, money, food and drink, light and rope, arms, what is worn, tools, papers, and the far future. */
export const ITEM_SYMBOLS = Object.freeze([
    { id: 'item', label: 'Item', body: `<path d="M3.5 12.5v-9h9l8 8-9 9z"/>${dot(8, 8, 1.2)}` },
    { id: 'pack', label: 'Pack', body: '<path d="M6.5 9.5a5.5 5.5 0 0 1 11 0V19a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2z"/><path d="M9.5 4.6V3h5v1.6M9 13.5h6v4H9zM6.5 12h-2v5h2M17.5 12h2v5h-2"/>' },
    { id: 'crate', label: 'Crate', body: '<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5l8.5 4 8.5-4M12 11.5v9"/>' },
    from('briefcase', 'Case'),

    { id: 'coins', label: 'Coins', body: '<ellipse cx="9" cy="7.5" rx="5.5" ry="2.5"/><path d="M3.5 7.5v4c0 1.2 1.8 2.2 4.3 2.4M3.5 11.5v4c0 1.2 1.8 2.2 4.3 2.4M14.5 7.5v2.3"/><ellipse cx="15" cy="13.5" rx="5.5" ry="2.5"/><path d="M9.5 13.5v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4"/>' },
    { id: 'pouch', label: 'Pouch', body: '<path d="M9 7.5C5.5 10 4 13.5 4 16.5 4 19.5 6.5 21 12 21s8-1.5 8-4.5c0-3-1.5-6.5-5-9z"/><path d="M9 7.5h6M9.5 7.5L8 3.5h8l-1.5 4"/>' },
    from('gem'),
    { id: 'ring', label: 'Ring', body: '<circle cx="12" cy="14.5" r="6"/><path d="M9.6 9L8 6l2-2.5h4L16 6l-1.6 3"/>' },
    { id: 'amulet', label: 'Amulet', body: '<path d="M5 3.5c0 6 3 9.5 7 10 4-.5 7-4 7-10"/><path d="M12 13.5l3 3.5-3 3.5-3-3.5z"/>' },
    from('crown'),

    { id: 'bread', label: 'Bread', body: '<path d="M4 11.5c0-3 3-5 8-5s8 2 8 5c0 1.2-.7 2-1.5 2.4V18a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-4.1C4.7 13.5 4 12.7 4 11.5z"/><path d="M9 10.5l1.2 2M12.4 10l1.2 2M15.8 10.5l1 1.8"/>' },
    { id: 'apple', label: 'Fruit', body: '<path d="M12 8c-1.5-1.5-3.3-1.7-4.8-1C5 8 4 10.3 4.5 13.5c.5 3.6 2.7 7 5 7 1 0 1.6-.5 2.5-.5s1.5.5 2.5.5c2.3 0 4.5-3.4 5-7 .5-3.2-.5-5.5-2.7-6.5-1.5-.7-3.3-.5-4.8 1z"/><path d="M12 8c0-2 .8-3.6 2.5-4.5"/>' },
    { id: 'meat', label: 'Meat', body: '<circle cx="14.5" cy="9.5" r="5.5"/><path d="M10.6 13.4l-3.3 3.3"/><circle cx="5.7" cy="16.8" r="1.5"/><circle cx="7.2" cy="18.3" r="1.5"/>' },
    { id: 'mug', label: 'Mug', body: '<path d="M5 7h10v11.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M15 9.5h2a2.5 2.5 0 0 1 2.5 2.5v2a2.5 2.5 0 0 1-2.5 2.5h-2M8.5 11v6M11.5 11v6"/><path d="M5 7c0-1.9 1.3-3.5 3-3.5.8 0 1.5.3 2 .9.5-.6 1.2-.9 2-.9 1.7 0 3 1.6 3 3.5"/>' },
    { id: 'bottle', label: 'Bottle', body: '<path d="M10 2.5h4M10.5 2.5v5L8 11v9a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-9l-2.5-3.5v-5"/><path d="M8 13.5h8M8 17.5h8"/>' },
    from('chalice', 'Cup'),
    from('potion'),
    { id: 'leaf', label: 'Herb', body: '<path d="M19.5 4.5c-8-.5-13.5 3-13.5 9 0 1.5.4 2.8 1 4 6 .5 13-3 12.5-13z"/><path d="M4 20.5c2-5 5.5-8.5 10.5-11"/>' },
    { id: 'smoke', label: 'Smoke', body: '<rect x="3" y="15.5" width="15" height="3" rx=".5"/><path d="M13.5 15.5v3M20.5 15.5v3M19 12.5c0-1.8 1.5-1.8 1.5-3.6S19 7.2 19 5.5"/>' },

    { id: 'torch', label: 'Torch', body: '<path d="M9.5 11h5l-1.2 10h-2.6z"/><path d="M12 2.5c2 2 3.5 3.6 3.5 5.5a3.5 3.5 0 0 1-7 0c0-1.2.5-2.2 1.3-3 .2 1 .6 1.5 1.2 1.8-.1-1.6.2-3 1-4.3z"/>' },
    { id: 'lantern', label: 'Lantern', body: '<path d="M8 8.5h8l1 9.5H7z"/><path d="M9 8.5a3 3 0 0 1 6 0M6.5 18h11v2.5h-11zM12 5.5v-2M10 3.5h4"/><path d="M12 11.5c1 1 1.5 1.7 1.5 2.5a1.5 1.5 0 0 1-3 0c0-.8.5-1.5 1.5-2.5z"/>' },
    from('candle'),
    from('flame'),
    { id: 'rope', label: 'Rope', body: '<ellipse cx="12" cy="8.5" rx="7" ry="3.5"/><path d="M5 8.5v6c0 1.9 3.1 3.5 7 3.5s7-1.6 7-3.5v-6M5 11.5c0 1.9 3.1 3.5 7 3.5s7-1.6 7-3.5M17 17c1.5 1 2.5 2.2 2.5 4"/>' },
    from('tent', 'Camp gear'),

    from('sword'),
    { id: 'dagger', label: 'Dagger', body: '<path d="M12 2.5l2.5 5V14h-5V7.5z"/><path d="M7.5 14h9M12 14v5.3"/><circle cx="12" cy="20.3" r="1"/>' },
    { id: 'axe', label: 'Axe', body: '<path d="M8.5 3v18"/><path d="M8.5 7.5h4c1.5-.5 2.8-1.7 4-3.5 2.5 3 2.5 7.5 0 10.5-1.2-1.8-2.5-3-4-3.5h-4"/>' },
    from('bow'),
    { id: 'arrow', label: 'Arrows', body: '<path d="M4 20L19.5 4.5M14.5 4.5h5v5M4 16.5V20h3.5M6.5 14v3.5H10"/>' },
    from('shield'),
    { id: 'pistol', label: 'Pistol', body: '<path d="M3 7.5h17.5V11H13l-1.2 2.5H9.2l-1.7 6h-4l1.6-6.5H3z"/><path d="M10 13.5c.2 1.3 1 2 2.3 2M17.5 7.5V6"/>' },
    { id: 'rifle', label: 'Long gun', body: '<path d="M2.5 11.5L8 10h13.5v2h-9l-1 3.5h-2l.5-3H8l-5.5 4z"/><path d="M17.5 10V8.5M13 10V8.8h3"/>' },
    { id: 'rounds', label: 'Rounds', body: '<path d="M5 12c0-3.5 1-6 2.5-7.5C9 6 10 8.5 10 12M5 12h5v8.5H5zM14 12c0-3.5 1-6 2.5-7.5C18 6 19 8.5 19 12M14 12h5v8.5h-5zM4 20.5h7M13 20.5h7"/>' },
    { id: 'bomb', label: 'Explosive', body: '<circle cx="10.5" cy="14" r="6.5"/><path d="M15 9.5l2-2M17 7.5c.3-1.8 1.5-2.9 3.5-3"/>' },
    from('wand', 'Magic'),

    { id: 'shirt', label: 'Clothes', body: '<path d="M8.5 3.5L3 7l2.5 4 2-1.2v10.7h9V9.8l2 1.2L21 7l-5.5-3.5c-.5 1.6-1.8 2.5-3.5 2.5s-3-.9-3.5-2.5z"/>' },
    { id: 'boots', label: 'Boots', body: '<path d="M8 3.5h6V13c2.5.6 5.5 1.6 6 4.5v3H8z"/><path d="M8 17.5h12M8 7h6"/>' },
    { id: 'helm', label: 'Helmet', body: '<path d="M5 20.5V11a7 7 0 0 1 14 0v9.5h-5.5V15H16v-3.5H8V15h2.5v5.5z"/>' },
    from('mask'),
    { id: 'glasses', label: 'Glasses', body: '<circle cx="7" cy="14" r="3.5"/><circle cx="17" cy="14" r="3.5"/><path d="M10.5 14c.8-1 2.2-1 3 0M3.5 13.5L5 7M20.5 13.5L19 7"/>' },

    from('key'),
    { id: 'hammer', label: 'Hammer', body: '<rect x="4.5" y="4.5" width="12" height="5.5" rx="1"/><path d="M16.5 6h1.5a2 2 0 0 1 2 2v1.5M10.5 10v10.5"/>' },
    { id: 'wrench', label: 'Wrench', body: '<path d="M17.34 4.39A4.5 4.5 0 0 0 11.44 10.44L5.25 16.63a1.5 1.5 0 0 0 2.12 2.12l6.19-6.19a4.5 4.5 0 0 0 6.05-5.9L16.84 9.42 14.58 7.16z"/>' },
    { id: 'shovel', label: 'Shovel', body: '<path d="M12 3v10M9.5 3h5"/><path d="M8.5 13h7v3c0 2.5-1.5 4.5-3.5 5.5-2-1-3.5-3-3.5-5.5z"/>' },
    from('magnifier', 'Lens'),
    from('compass'),
    from('hourglass', 'Timepiece'),
    from('music', 'Instrument'),
    from('dice'),
    { id: 'bone', label: 'Bone', body: '<path d="M9.5 16.5l7-7M7.5 14.5l7-7"/><path d="M14.5 7.5a2.3 2.3 0 1 1 3.3-1.3 2.3 2.3 0 1 1-1.3 3.3"/><path d="M9.5 16.5a2.3 2.3 0 1 1-3.3 1.3 2.3 2.3 0 1 1 1.3-3.3"/>' },
    from('skull'),
    from('paw', 'Animal'),

    from('map'),
    from('scroll'),
    from('book'),
    { id: 'paper', label: 'Paper', body: '<path d="M6 3h8.5L18 6.5V21H6z"/><path d="M14.5 3v3.5H18M9 11h6M9 14h6M9 17h4"/>' },
    { id: 'letter', label: 'Letter', body: '<rect x="3" y="5.5" width="18" height="13" rx="1.5"/><path d="M3.5 6.5l8.5 7 8.5-7"/>' },
    from('quill'),

    { id: 'medkit', label: 'Medicine', body: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M12 10.5v6M9 13.5h6"/>' },
    { id: 'pill', label: 'Pills', body: '<rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/>' },
    { id: 'syringe', label: 'Syringe', body: '<path d="M17.5 3.5l3 3M19 5l-3 3M14.5 6.5l3 3-8 8h-3v-3zM6.5 17.5l-3 3M11 10l1.5 1.5M9 12l1.5 1.5"/>' },
    { id: 'phone', label: 'Phone', body: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M10.5 18.5h3"/>' },
    { id: 'card', label: 'Card', body: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3 9.5h18M6.5 14.5h4"/>' },
    { id: 'disk', label: 'Data', body: '<path d="M4.5 4.5h12l3 3v12h-15z"/><path d="M8 4.5v5h7v-5M7.5 19.5v-6h9v6"/>' },
    { id: 'battery', label: 'Battery', body: '<rect x="3" y="7.5" width="16" height="9" rx="1.5"/><path d="M19 10.5h2v3h-2M6.5 10.5v3M9.5 10.5v3"/>' },
    from('chip'),
    from('gear', 'Part'),
    from('bolt', 'Power'),
]);

/** What an item shows when nothing fits its name. */
export const DEFAULT_ITEM_SYMBOL = 'item';
/** The symbol of the Items button and of a pack. */
export const PACK_SYMBOL = 'pack';

const BY_ID = new Map(ITEM_SYMBOLS.map(i => [i.id, i]));

export const hasItemSymbol = (id) => BY_ID.has(id);

/**
 * Which symbol a name picks: the first line whose word is in the name.
 * The order matters where a name could go two ways: "healing potion" is a
 * potion before it is medicine, and "lantern oil" is a lantern.
 */
const RULES = [
    ['coins', /\b(?:coins?|gold|silver|copper|crowns?|credits?|eddies|eurodollars?|dollars?|cash|money|gp|sp|cp|shillings?|pennies|penny|ducats?|marks|creds?|caps|bills|banknotes?)\b/],
    ['pouch', /\b(?:pouch(?:es)?|purse|wallet|coin ?bag|sack)\b/],
    ['key', /\b(?:keys?|keyring|lockpicks?|picks)\b/],
    ['card', /\b(?:key ?cards?|cards?|id|badge|pass|passes|license|licence|ticket|tickets|permit)\b/],
    ['potion', /\b(?:potions?|elixirs?|tonics?|philtres?|draughts?|vials?|flasks?|antidotes?|poisons?|venom)\b/],
    ['syringe', /\b(?:syringes?|stims?|stimpaks?|injectors?|inhalers?|hypos?|needles?)\b/],
    ['pill', /\b(?:pills?|tablets?|capsules?|painkillers?|meds|drugs?)\b/],
    ['medkit', /\b(?:med ?kits?|medi ?kits?|first aid|bandages?|medicine|salves?|ointments?|healing|gauze|splints?)\b/],
    ['lantern', /\b(?:lanterns?|lamps?|flashlights?|glow ?sticks?)\b/],
    ['torch', /\b(?:torch(?:es)?|brands?)\b/],
    ['candle', /\b(?:candles?|tapers?)\b/],
    ['flame', /\b(?:matches|matchbox|lighters?|tinder(?:box)?|flint|firewood|kindling|oil)\b/],
    ['smoke', /\b(?:cigarettes?|cigs?|cigars?|smokes?|tobacco|pipes?|vapes?)\b/],
    ['rope', /\b(?:ropes?|cords?|twine|chains?|cables?|wires?|string|grappl\w*|nets?|lasso)\b/],
    ['rounds', /\b(?:rounds|ammo|ammunition|bullets?|shells?|cartridges?|magazines?|mags?|clips?|slugs)\b/],
    ['arrow', /\b(?:arrows?|bolts?|quivers?|darts?|javelins?)\b/],
    ['bow', /\b(?:bows?|longbows?|shortbows?|crossbows?|slings?|slingshots?)\b/],
    ['rifle', /\b(?:rifles?|shotguns?|muskets?|carbines?|smgs?|launchers?|blunderbuss)\b/],
    ['pistol', /\b(?:pistols?|revolvers?|handguns?|guns?|blasters?|sidearms?|tasers?|iron)\b/],
    ['bomb', /\b(?:bombs?|grenades?|explosives?|dynamite|mines?|charges?|powder ?kegs?|c4)\b/],
    ['dagger', /\b(?:daggers?|kni(?:fe|ves)|dirks?|shivs?|stilettos?|blades?|razors?|scalpels?|switchblades?)\b/],
    ['axe', /\b(?:axes?|hatchets?|tomahawks?|cleavers?|pickaxes?|halberds?)\b/],
    ['hammer', /\b(?:hammers?|mallets?|mauls?|maces?|clubs?|cudgels?|batons?|bats?)\b/],
    ['sword', /\b(?:swords?|sabres?|sabers?|rapiers?|katanas?|scimitars?|longswords?|shortswords?|greatswords?|cutlass(?:es)?|machetes?|spears?|lances?|pikes?|glaives?)\b/],
    ['shield', /\b(?:shields?|bucklers?|armou?r|breastplates?|cuirass|chain ?mail|mail|plate|vests?|kevlar|pauldrons?|greaves|bracers?)\b/],
    ['helm', /\b(?:helms?|helmets?|hats?|caps?|hoods?|coifs?)\b/],
    ['boots', /\b(?:boots?|shoes?|sandals?|slippers?|sneakers?|heels)\b/],
    ['glasses', /\b(?:glasses|spectacles|goggles|shades|sunglasses|monocles?|binoculars|optics)\b/],
    ['mask', /\b(?:masks?|veils?|disguises?|respirators?)\b/],
    ['shirt', /\b(?:shirts?|cloaks?|coats?|jackets?|robes?|tunics?|dress(?:es)?|clothes|clothing|trousers|pants|gloves?|gauntlets?|scar(?:f|ves)|capes?|uniforms?|outfits?|suits?|belts?|skirts?|gowns?|socks?|garb|leathers|jeans)\b/],
    ['ring', /\b(?:rings?|signets?|bands?)\b/],
    ['amulet', /\b(?:amulets?|necklaces?|pendants?|lockets?|talismans?|charms?|medallions?|chokers?|brooch(?:es)?|earrings?|bracelets?|beads|rosary)\b/],
    ['crown', /\b(?:crowns?|tiaras?|circlets?|diadems?)\b/],
    ['gem', /\b(?:gems?|jewels?|diamonds?|rub(?:y|ies)|emeralds?|sapphires?|pearls?|crystals?|opals?|amethysts?|gemstones?|ore|nuggets?|ingots?|shards?)\b/],
    ['wand', /\b(?:wands?|staffs?|staves|rods?|runes?|orbs?|sceptres?|scepters?|reagents?|spell\w*|arcane|enchanted|magic\w*)\b/],
    ['map', /\b(?:maps?|charts?|atlas(?:es)?|blueprints?|plans|schematics?)\b/],
    ['scroll', /\b(?:scrolls?|parchments?|deeds?|contracts?|writs?|warrants?|decrees?)\b/],
    ['letter', /\b(?:letters?|envelopes?|invitations?|postcards?|mail|missives?|telegrams?)\b/],
    ['book', /\b(?:books?|tomes?|journals?|diar(?:y|ies)|ledgers?|grimoires?|manuals?|notebooks?|codex|bibles?|novels?|spellbooks?|almanacs?)\b/],
    ['quill', /\b(?:quills?|pens?|pencils?|ink|inkwells?|chalk|charcoal|feathers?)\b/],
    ['paper', /\b(?:papers?|notes?|documents?|files?|photos?|photographs?|pictures?|reports?|receipts?|pages?|lists?|sketch(?:es)?|flyers?|posters?|dossiers?|records?)\b/],
    ['phone', /\b(?:phones?|smartphones?|cell(?:phone)?s?|mobiles?|comms?|communicators?|radios?|walkie\w*|agents?|holo\w*|tablets|datapads?|pagers?)\b/],
    ['disk', /\b(?:disks?|discs?|drives?|data\w*|usb|tapes?|cassettes?|cds?|dvds?|floppy|recordings?|footage)\b/],
    ['chip', /\b(?:chips?|implants?|cyber\w*|circuits?|processors?|modules?|mods?|decks?|microchips?|sensors?)\b/],
    ['battery', /\b(?:batter(?:y|ies)|cells?|power ?packs?|fuel|chargers?|energy)\b/],
    ['bolt', /\b(?:generators?|capacitors?|coils?|sparks?)\b/],
    ['wrench', /\b(?:wrench(?:es)?|spanners?|tools?|toolkits?|tool ?box(?:es)?|pliers|screwdrivers?|crowbars?|multitools?|kits?|drills?|saws?|tongs)\b/],
    ['shovel', /\b(?:shovels?|spades?|trowels?|hoes?|rakes?)\b/],
    ['gear', /\b(?:gears?|cogs?|parts?|scrap|components?|springs?|bolts|nuts|screws?|nails?|junk|salvage|machinery)\b/],
    ['magnifier', /\b(?:magnifying|lens(?:es)?|loupes?|spyglass(?:es)?|telescopes?|scopes?)\b/],
    ['compass', /\b(?:compass(?:es)?|sextants?|astrolabes?)\b/],
    ['hourglass', /\b(?:hourglass(?:es)?|watch(?:es)?|clocks?|timers?|pocket ?watch(?:es)?|chronometers?)\b/],
    ['music', /\b(?:lutes?|flutes?|harps?|drums?|guitars?|violins?|fiddles?|horns?|whistles?|harmonicas?|instruments?|bells?|ocarinas?|lyres?|bagpipes?)\b/],
    ['dice', /\b(?:dice|die|cards|deck of cards|playing cards|games?|tokens?|chess)\b/],
    ['mug', /\b(?:mugs?|tankards?|ales?|beers?|meads?|coffees?|teas?|steins?|pints?|ciders?|lagers?|stouts?)\b/],
    ['chalice', /\b(?:chalices?|goblets?|cups?|grails?|glass(?:es)?|bowls?)\b/],
    ['bottle', /\b(?:bottles?|wines?|whisk(?:y|ey)|rum|vodka|gin|brandy|sake|liquor|spirits?|water ?skins?|waterskins?|canteens?|jugs?|jars?|water|milk|juice|soda|cans?|drinks?|booze|moonshine|tequila|champagne)\b/],
    ['bread', /\b(?:bread|loaf|loaves|rations?|biscuits?|hardtack|cakes?|pies?|pastr(?:y|ies)|buns?|rolls?|crackers?|cookies?|sandwich(?:es)?|food|meals?|provisions?|noodles?|rice|cheese|porridge|stew|soup|snacks?|chocolate|candy|sweets?|burgers?|pizza|tacos?|burritos?|dumplings?)\b/],
    ['apple', /\b(?:apples?|fruits?|berr(?:y|ies)|pears?|oranges?|plums?|grapes?|peach(?:es)?|lemons?|melons?|bananas?|figs?|dates|cherr(?:y|ies)|vegetables?|carrots?|potato(?:es)?|turnips?|onions?|nuts)\b/],
    ['meat', /\b(?:meats?|jerky|steaks?|hams?|sausages?|bacon|chicken|drumsticks?|venison|fish|eggs?|pork|beef|mutton|ribs?|rabbit|game)\b/],
    ['leaf', /\b(?:herbs?|lea(?:f|ves)|flowers?|roots?|moss|seeds?|mushrooms?|weeds?|petals?|plants?|roses?|lil(?:y|ies)|blossoms?|sprigs?|bark|spices?|salt|pepper|tea leaves|fungus|vines?)\b/],
    ['bone', /\b(?:bones?|fangs?|teeth|tooth|tusks?|claws?|antlers?|horn|ivory|scales?|hides?|pelts?|furs?|skins?|leather|feather)\b/],
    ['skull', /\b(?:skulls?|heads?|trophy|trophies|remains|corpses?)\b/],
    ['paw', /\b(?:pets?|dogs?|cats?|horses?|mules?|ponies|pony|hounds?|rats?|birds?|ravens?|falcons?|familiars?|mounts?)\b/],
    ['tent', /\b(?:tents?|bedrolls?|blankets?|sleeping bags?|tarps?|camping|bedding|pillows?)\b/],
    ['crate', /\b(?:crates?|box(?:es)?|chests?|parcels?|packages?|barrels?|kegs?|caskets?|containers?|cargo|bundles?|trunks?|lockbox(?:es)?|strongbox(?:es)?|tins?)\b/],
    ['briefcase', /\b(?:briefcases?|suitcases?|cases?|luggage|satchels?|duffels?|handbags?|attach[eé]s?)\b/],
    ['pack', /\b(?:packs?|backpacks?|bags?|rucksacks?|knapsacks?|haversacks?)\b/],
];

/** The id of the symbol an item's name picks. */
export function symbolFor(name) {
    const words = String(name ?? '').toLowerCase();
    for (const [id, rule] of RULES) if (rule.test(words)) return id;
    return DEFAULT_ITEM_SYMBOL;
}

/** The id of the symbol a stack shows: the one picked for it, else the one its name picks. */
export const symbolOfStack = (stack) => (stack && BY_ID.has(stack.icon) ? stack.icon : symbolFor(stack && stack.name));

/** A symbol as an inline drawing. It says nothing to a screen reader: the name beside it does. */
export function itemSymbolSvg(id, cls = 'dwe-items-symbol') {
    const symbol = BY_ID.get(id) || BY_ID.get(DEFAULT_ITEM_SYMBOL);
    return `<svg class="${esc(cls)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${symbol.body}</svg>`;
}
