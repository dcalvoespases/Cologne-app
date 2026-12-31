// Refills catalog/market.json from the brands' own online shops: `npm run catalog`.
// Only shops that openly publish their product list, only facts (name, notes, size, price, links), never their texts.
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CATALOG_FILE, HOUSES_FILE, MARKET_FILE, RELEASES_FILE, type Cologne, type Season } from './db.ts';
import { normalize, slugify } from './text.ts';

/**
 * `only`: "perfumes" when the shop sells little else, "strict" when most of what it sells is not perfume.
 * `copies`: the house says itself that it makes its own versions of known perfumes.
 */
export interface Shop { host: string; brand: string; only?: 'perfumes' | 'strict'; copies?: boolean }
export interface Product {
  title: string; handle: string; product_type?: string; tags?: string[]; body_html?: string | null; created_at?: string;
  variants?: { title: string; price: string }[]; images?: { src: string }[];
}

// Note, the accord it adds to, and how shops write it (English, French, Italian, Spanish, German; no accents).
const NOTES: [string, string, RegExp][] = ([
  ['Bergamot', 'citrus', 'bergamot[aeto]*'], ['Lemon', 'citrus', 'lemons?|citron|limone|limon|zitrone'], ['Lime', 'citrus', 'limes?|lima'],
  ['Mandarin', 'citrus', 'mandarin[aeo]?|tangerine|clementine'], ['Orange', 'citrus', '(blood |sweet |bitter )?oranges?|arancia|naranja'], ['Grapefruit', 'citrus', 'grapefruit|pamplemousse|pompelmo|pomelo'],
  ['Yuzu', 'citrus', 'yuzu'], ['Petitgrain', 'citrus', 'petit ?grain'], ['Neroli', 'floral', 'neroli'], ['Orange Blossom', 'floral', 'orange (blossom|flower)s?|fleurs? d ?oranger|fiori? d arancio|azahar|orangenblute'],
  ['Apple', 'fruity', 'apples?|pomme|mela|manzana'], ['Pear', 'fruity', 'pears?|poire|pera'], ['Peach', 'fruity', 'peach|peche|pesca|melocoton'], ['Apricot', 'fruity', 'apricot|abricot|osmanthus apricot'],
  ['Plum', 'fruity', 'plums?|prune|prugna|ciruela'], ['Pineapple', 'fruity', 'pineapple|ananas|pina'], ['Raspberry', 'fruity', 'raspberr(y|ies)|framboise|lampone|frambuesa'], ['Strawberry', 'fruity', 'strawberr(y|ies)|fraise|fragola|fresa'],
  ['Blackcurrant', 'fruity', 'black ?currants?|cassis|ribes nero|grosella negra'], ['Cherry', 'fruity', 'cherr(y|ies)|cerise|ciliegia|cereza'], ['Blackberry', 'fruity', 'blackberr(y|ies)|mure|mora'], ['Lychee', 'fruity', 'lychee|litchi'],
  ['Mango', 'fruity', 'mango|mangue'], ['Passion Fruit', 'fruity', 'passion ?fruit|fruit de la passion|maracuja'], ['Melon', 'fruity', 'melon'], ['Fig', 'green', 'figs?|figue|fico|higo|fig leaf'], ['Pomegranate', 'fruity', 'pomegranate|grenade'],
  ['Coconut', 'coconut', 'coconut|noix de coco|cocco|coco'], ['Rhubarb', 'fruity', 'rhubarb[e]?'], ['Banana', 'fruity', 'banana'],
  ['Lavender', 'lavender', 'lavender|lavandin|lavande|lavanda|lavendel'], ['Rosemary', 'aromatic', 'rosemary|romarin|rosmarino|romero'], ['Sage', 'aromatic', '(clary )?sage|sauge|salvia'], ['Basil', 'aromatic', 'basil|basilic|basilico'],
  ['Mint', 'aromatic', '(pepper|spear)?mint|menthe|menta|minze'], ['Thyme', 'aromatic', 'thyme?|timo|tomillo'], ['Juniper', 'aromatic', 'juniper( berr(y|ies))?|genievre|ginepro|enebro'], ['Artemisia', 'aromatic', 'artemisia|armoise|wormwood'],
  ['Eucalyptus', 'aromatic', 'eucalyptus'], ['Tea', 'green', '(green |black |white )?tea|the vert|te verde'], ['Absinthe', 'aromatic', 'absinthe'], ['Anise', 'aromatic', '(star )?anise|badiane'],
  ['Pepper', 'warm spicy', '(black |white |red )?pepper|poivre( noir)?|pepe nero|pimienta( negra)?|pfeffer'], ['Pink Pepper', 'fresh spicy', 'pink pepper(corns?)?|baies? roses?|poivre rose|pepe rosa|pimienta rosa'], ['Cardamom', 'warm spicy', 'cardamom[e]?|cardamomo|kardamom'],
  ['Cinnamon', 'cinnamon', 'cinnamon|cannelle|cannella|canela|zimt'], ['Nutmeg', 'warm spicy', 'nutmeg|muscade|noce moscata|nuez moscada'], ['Clove', 'warm spicy', 'cloves?|girofle|chiodi di garofano|clavo'], ['Ginger', 'fresh spicy', 'ginger|gingembre|zenzero|jengibre|ingwer'],
  ['Saffron', 'warm spicy', 'saffron|safran|zafferano|azafran'], ['Cumin', 'cumin', 'cumin'], ['Coriander', 'fresh spicy', 'coriander|coriandre|coriandolo'],
  ['Rose', 'floral', '(turkish |bulgarian |damask |damascena |taif )?roses?|rosa'], ['Jasmine', 'floral', 'jasmine?( sambac)?|jasmin|gelsomino|jazmin'], ['Iris', 'iris', 'iris|orris( root)?'], ['Violet', 'violet', 'violet(te|ta)?s?|violet leaf|veilchen'],
  ['Tuberose', 'floral', 'tuberose|tubereuse|tuberosa|nardo'], ['Ylang-Ylang', 'floral', 'ylang( ylang)?'], ['Geranium', 'floral', 'geranium|geranio'], ['Lily of the Valley', 'floral', 'lily of the valley|muguet|mughetto'], ['Peony', 'floral', 'peon(y|ies)|pivoine|peonia'],
  ['Magnolia', 'floral', 'magnolia'], ['Gardenia', 'floral', 'gardenia'], ['Freesia', 'floral', 'freesia'], ['Osmanthus', 'floral', 'osmanthus'], ['Heliotrope', 'powdery', 'heliotropes?|heliotropin'], ['Mimosa', 'powdery', 'mimosa'], ['Orchid', 'floral', 'orchid(ee|ea)?'],
  ['Carnation', 'floral', 'carnation|oeillet'], ['Lily', 'floral', 'lil(y|ies)|lys|giglio'], ['Chamomile', 'aromatic', 'chamomile|camomille'],
  ['Cedar', 'woody', '(virginia |atlas )?cedar( ?wood)?|cedre|cedro|zeder'], ['Sandalwood', 'woody', 'sandal ?wood|sandal|santal|sandalo|sandelholz'], ['Vetiver', 'vetiver', 'veti(v|w)er'], ['Patchouli', 'patchouli', 'patchouli|pachuli|patschuli'],
  ['Oud', 'oud', 'oudh?|agarwood|aoud'], ['Guaiac Wood', 'woody', 'gu?aiac( ?wood)?|bois de gaiac|guaiaco'], ['Cypress', 'woody', 'cypress|cypres|cipresso'], ['Pine', 'woody', 'pine( needles?)?|pin'], ['Fir Balsam', 'woody', 'fir( balsam)?|sapin'],
  ['Birch', 'smoky', 'birch|bouleau|betulla'], ['Cashmere Wood', 'woody', 'cashmere( ?wood)?|cashmeran'], ['Oakmoss', 'mossy', 'oak ?moss|mousse de chene|muschio di quercia|moss|musgo'], ['Papyrus', 'woody', 'papyrus'], ['Driftwood', 'woody', 'drift ?wood'], ['Ebony', 'woody', 'ebony'],
  ['Amber', 'amber', 'amber( ?wood)?|ambre|ambra|ambar'], ['Ambergris', 'amber', 'ambergris|ambre gris|ambra grigia|ambar gris|ambrox(an|ide)?'], ['Labdanum', 'amber', 'labdanum|ciste|cistus|rockrose'], ['Benzoin', 'amber', 'benzoin|benjoin|benzoino'],
  ['Musk', 'musky', '(white )?musks?|muscs?( blancs?)?|muschio( bianco)?|almizcle( blanco)?|moschus'], ['Ambrette', 'musky', 'ambrette'], ['Incense', 'incense', 'incense|olibanum|frankincense|encens|incenso|incienso|weihrauch'], ['Myrrh', 'incense', 'myrrh?e?|mirra'], ['Opoponax', 'incense', 'opoponax'],
  ['Elemi', 'incense', 'elemi'], ['Styrax', 'leather', 'styrax'], ['Leather', 'leather', 'leather|cuir|cuoio|cuero|pelle|suede|daim|leder'], ['Tobacco', 'tobacco', 'tobacco|tabac|tabacco|tabaco|tabak'], ['Castoreum', 'animalic', 'castoreum'], ['Civet', 'animalic', 'civet'],
  ['Vanilla', 'vanilla', 'vanill[ae]|vaniglia|vainilla'], ['Tonka Bean', 'vanilla', 'tonka( beans?)?|feve tonka|fava tonka|haba tonka'], ['Caramel', 'sweet', 'caramel(lo|o)?|toffee'], ['Chocolate', 'sweet', '(dark |milk )?chocolate?|cioccolato'], ['Cocoa', 'sweet', 'cocoa|cacao'], ['Praline', 'sweet', 'pralin[ae]?'],
  ['Honey', 'honey', 'honey|miel|miele'], ['Marshmallow', 'sweet', 'marshmallow|guimauve'], ['Sugar', 'sweet', '(brown )?sugar|sucre|zucchero|cotton candy|candy'], ['Milk', 'sweet', 'milk|lait|latte'], ['Almond', 'almond', 'almonds?|amande|mandorla|almendra'], ['Pistachio', 'almond', 'pistachio|pistache|pistacchio'],
  ['Coffee', 'coffee', 'coffee|cafe|caffe|espresso'], ['Rum', 'boozy', 'rh?um|ron'], ['Whiskey', 'boozy', 'whisk(e)?y|bourbon'], ['Cognac', 'boozy', 'cognac'], ['Gin', 'boozy', 'gin'],
  ['Sea Notes', 'aquatic', 'sea (notes?|breeze|air|water|spray)|marine( notes?)?|ocean(ic)?|aquatic|notes? marines?|note marine|notas marinas'], ['Sea Salt', 'salty', '(sea )?salt|sel marin|sale marino|sal marina'], ['Seaweed', 'aquatic', 'seaweed|algues?'], ['Water Lily', 'aquatic', 'water ?lily|lotus'],
  ['Cucumber', 'green', 'cucumber|concombre'], ['Galbanum', 'green', 'galbanum'], ['Bamboo', 'green', 'bamboo|bambou'], ['Grass', 'green', '(cut )?grass|green (notes?|leaves)'], ['Aldehydes', 'fresh', 'aldehyd(es?|ic)'], ['Smoke', 'smoky', 'smok(e|y)|fumee'], ['Gunpowder', 'smoky', 'gun ?powder'], ['Hay', 'earthy', 'hay|foin'],
] as [string, string, string][]).map(([n, a, r]) => [n, a, new RegExp(`\\b(?:${r})\\b`, 'g')]);

const SEASONS_OF: Record<string, Partial<Record<Season, number>>> = {
  ...Object.fromEntries([
    ...['citrus', 'aquatic', 'salty', 'coconut', 'fresh'].map((a) => [a, { summer: 2, spring: 1 }]),
    ...['green', 'floral', 'aromatic', 'lavender', 'fruity', 'violet', 'iris', 'powdery', 'fresh spicy'].map((a) => [a, { spring: 2, summer: 1 }]),
    ...['woody', 'vetiver', 'patchouli', 'mossy', 'earthy', 'leather', 'smoky', 'cumin'].map((a) => [a, { autumn: 2, winter: 1 }]),
    ...['oud', 'amber', 'vanilla', 'warm spicy', 'cinnamon', 'sweet', 'tobacco', 'incense', 'boozy', 'coffee', 'honey', 'almond', 'animalic'].map((a) => [a, { winter: 2, autumn: 1.5 }]),
  ]),
};

// Words that make a product something else than a bottle of perfume.
export const NOT = new RegExp(`\\b(${[
  'candle|candela|bougie|vela|kerze|duftkerze|wax|melts?|incense|encens|bakhoor|bukhoor|bakhour|dokhoon|dukhoon|muattar|burner|matches|lighter',
  'samples?|echantillons?|campion[ei]|muestras?|probe|tester|testers|vials?|decant|discovery|decouverte|scoperta|sampler|trial|blotters?',
  'sets?|sett?e?|kits?|coffrets?|cofanetto|box|duo|trio|quartet|bundles?|packs?|combo|collection box|wardrobe|library|advent|calendar|gifts?|cadeau|regalo|geschenk\\w*|cards?|carte|voucher|subscription|gwp|free|hamper|pouch|pochette|case|etui|holder|tray|stand|funnel|cap|atomi[sz]ers?|engraving|gravure|personali[sz]\\w+|ribbon',
  'soaps?|savon|sapone|jabon|seife|wash|shower|douche|doccia|duschgel|gel|bath|bain|bagno|bubble|lotions?|lait corps|creams?|creme|crema|balms?|baume|balsam(o)? (corpo|dopobarba)|deo|deos|deodorants?|deodorante|desodorante|antiperspirant|powder|talc|poudre|scrub|exfoliant|butter|oils?|huile|olio|aceite|attars?|ittar|cpo|roll|rollerball|solid|solide|sanitizers?|hydrating|serum|moisturi[sz]er|sunscreen|spf|toner|mask|lipstick|lip|nail|brush|comb|razor|blade|towel|wipes?|laundry|detergent',
  'diffusers?|diffuseur|diffusore|difusor|raumduft|mikado|reeds?|refills?|refillable|recharges?|ricarica|recambio|nachfull\\w*|mist|mists|brumes?|bruma|hair|cheveux|capelli|haar\\w*|hand|home|room|interior|interieur|ambian[cz]e|ambiente|ambient|linen|pillow|car|auto|freshener|pura|body|corps|corpo|corporal|beard|barbe|shampoo|conditioner|shav\\w+|shave|aftershave|after|dopobarba|pre shave|pomade',
  'travel|voyage|viaggio|viaje|miniatures?|minis?|purse|pocket|t ?shirt|tee|tote|booster|primer|pens?|kugel|duftkugel|sniff|scent (map|stone)|custom|your|buch|livre|libro|\\w+pack|combos|x ?\\d|\\d+ ?x|\\d+mlx\\d|hoodie|book|poster|print|workshop|masterclass|experience|consultation|wholesale|donation|insurance|shipping|protection|protect|test|do not|b2b|hidden|copy|jewel\\w*|necklace|bracelet|ring|scarf|bag|mug|vase|decorative|objet|stopper|bottle only|empty|postcard|enveloppe|keychain|miniaturenset|giftset|gifting|hatbox|backgammon|chandelier|magnum|programme|sleeve|leather goods|supplement|tisan\\w+|infus\\w+|notebook',
].join('|')})\\b`);
export const IS = /\b(eau|edp|edt|edc|parfums?|perfumes?|profumo|profumi|colognes?|colonia|extraits?|extracto|estratto|fragrances?|fragranza|duft|scents?)\b/;
const IS_STRICT = /\b(eau (de|du) (parfum|toilette|cologne)|eau fraiche|edp|edt|edc|colognes?|colonia|extraits?|extrait de parfum|parfum(?! d)|perfumes?|profumo|agua de colonia|eau de)\b/;

export const STRENGTH: [string, RegExp][] = [
  ['Extrait', /\b(extraits?|parfum extract|perfume extract|estratto|extracto|pure (parfum|perfume))\b/], ['EDP', /\b(eaux? de parfums?|eau de perfume|edp|acqua di profumo|agua de perfume)\b/],
  ['EDT', /\b(eaux? de toilettes?|edt)\b/], ['EDC', /\b(eaux? de colognes?|edc|acqua di colonia|agua de colonia)\b/],
];

const plain = (html: string) => normalize(html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&#?\w+;/g, ' '));
const TIERS = {
  top: /\b((top|head|opening) (notes?|accords?)|top|notes? de tete|tete|note di testa|testa|notas? de salida|salida|kopfnoten?)\b/,
  heart: /\b((heart|middle|mid|core) (notes?|accords?)|heart|middle|notes? de coeur|coeur|note di cuore|cuore|notas? de corazon|corazon|herznoten?)\b/,
  base: /\b((base|bottom|dry ?down) (notes?|accords?)|base|notes? de fond|fond|note di fondo|fondo|notas? de fondo|basisnoten?)\b/,
};

const notesIn = (text: string) => NOTES
  .map(([name, , re]) => ({ name, at: text.search(re) }))
  .filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.name)
  // "Pink Pepper" also reads as "Pepper", "Orange Blossom" as "Orange".
  .filter((n, _, all) => !all.some((o) => o !== n && (o.endsWith(` ${n}`) || o.startsWith(`${n} `) || (n === 'Lily' && o === 'Lily of the Valley'))));

/** The smell word a note belongs to; null when the table doesn't know it or its words point to different smells ("Tea Rose"). */
export function smellOf(note: string): string | null {
  const names = notesIn(normalize(note));
  const smells = new Set(NOTES.filter(([name]) => names.includes(name)).map(([, smell]) => smell));
  return smells.size === 1 ? [...smells][0] : null;
}

/** Top, heart and base notes, only when the shop lists them as such. */
export function pyramid(text: string): Pick<Cologne, 'top' | 'heart' | 'base'> {
  const none = { top: [], heart: [], base: [] };
  // The headings must come in order; a later "top" or "base" in a sentence doesn't count.
  for (let from = text.search(TIERS.top); from >= 0;) {
    const rest = text.slice(from);
    const h = rest.search(TIERS.heart), b = rest.search(TIERS.base);
    if (h > 0 && b > h && h < 400 && b - h < 400) {
      const p = { top: notesIn(rest.slice(0, h)), heart: notesIn(rest.slice(h, b)), base: notesIn(rest.slice(b, b + 160)) };
      if (p.top.length && p.heart.length && p.base.length) return p;
    }
    const next = text.slice(from + 3).search(TIERS.top);
    from = next < 0 ? -1 : from + 3 + next;
  }
  return none;
}

function accordsIn(text: string): string[] {
  const n = new Map<string, number>();
  for (const [, accord, re] of NOTES) if (text.search(re) >= 0) n.set(accord, (n.get(accord) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([a]) => a);
}

function seasonsFor(accords: string[]): Season[] {
  const n: Record<Season, number> = { winter: 0, spring: 0, summer: 0, autumn: 0 };
  accords.forEach((a, i) => { for (const [s, w] of Object.entries(SEASONS_OF[a] ?? {})) n[s as Season] += w / (i + 1); });
  const best = Math.max(...Object.values(n));
  return (Object.entries(n) as [Season, number][]).filter(([, w]) => w > 0 && w >= best * 0.5).sort((a, b) => b[1] - a[1]).map(([s]) => s);
}

const mlIn = (s: string) => {
  const ml = s.match(/(\d{1,3}(?:[.,]\d)?)\s*ml\b/i), oz = s.match(/(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:fl\.?\s*)?oz\b/i);
  const n = ml ? Number(ml[1].replace(',', '.')) : oz ? Number(oz[1].replace(',', '.')) * 29.57 : 0;
  // 3.4 oz is sold as 100 ml: go to the usual size next to it.
  const usual = [15, 20, 30, 50, 60, 75, 80, 90, 100, 105, 110, 120, 125, 150, 200, 250].find((u) => Math.abs(u - n) <= u * 0.025);
  return ml ? Math.round(n) : usual ?? Math.round(n);
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The perfume's own name: without brand, size, strength and shop chatter. */
export function cleanName(title: string, brand: string): string {
  let s = title.normalize('NFC').replace(/<[^>]+>/g, '').replace(/[®™©℠]|&amp;/g, (m) => (m === '&amp;' ? '&' : '')).replace(/[“”"«»]/g, '').replace(/[\u0590-\u06ff\u3000-\u9fff\uac00-\ud7af]+/g, ' ');
  s = s.split(/\s[|•]\s|\s*\|\s*|\s\/\s/)[0];
  s = s.replace(/[([][^)\]]*[)\]]/g, ' ');
  s = s.replace(/\b\d{1,3}([.,]\d{1,2})?\s*(ml|fl\.?\s*oz\.?|o\.?z\.?|g)(?![a-z])\.?/gi, ' ');
  s = s.replace(/\b(inspired by|similar to|our version of|compare to|impression of)\b.*$/i, ' ');
  s = s.replace(/\b((natural|vaporisateur|luxury)\s+)?(eaux?\s+de\s+(parfum|perfume|toilette|cologne)|extraits?\s+(de|of)\s+(parfum|perfume)|(parfum|perfume)\s+extract|acqua di (profumo|colonia)|agua de (perfume|colonia)|e\.?d\.?[pt]\.?)(\s+(natural\s+)?(spray|intense(?=\s*$)))?\b/gi, (m) => (/intense$/i.test(m) ? ' Intense' : ' '));
  s = s.replace(/\s*[-–—,:]?\s*\bfor\s+(unisex|all|(men|him)\s+(and|&)\s+(women|her)|(women|her)\s+(and|&)\s+(men|him))\b\s*$/i, ' ');
  s = s.replace(/\s+((long[- ]lasting|luxury)\s+)*(perfume|cologne|fragrance)\s+for\s+(men|women|him|her)\b.*$/i, ' ');
  s = s.replace(/\s*[-–—,]?\s*\b(deluxe bottle|(vaporisateur\s+)?rechargeable|vaporisateur|handblown|quickdraw|new bottle design|to be discontinued|pre-?order|vorteilspack)\b/gi, ' ');
  s = s.replace(/^\s*(il\s+)?profumo\s+(?=\p{Lu})/iu, '');
  s = s.replace(new RegExp(`^\\s*${esc(brand)}(?=\\W|$)|\\s*[-–—,]?\\s*\\bby\\s+${esc(brand)}\\b.*$|\\s*[-–—]\\s*${esc(brand)}\\s*$`, 'i'), ' ');
  for (let before = ''; before !== s;) {
    before = s;
    s = s.replace(/\s+/g, ' ').trim().replace(/^[-–—,:/+.&]+\s*|\s*[-–—,:/+&]+$/g, '').replace(/(?<=\S)\s+(perfumes?|parfum|extract|profumo|fragrances?|cologne|spray|unisex|vapo|new|\d\.\d|\d{5,})$/i, '');
  }
  if (s === s.toUpperCase() || s === s.toLowerCase()) s = s.toLowerCase().replace(/(^|[\s\-–/&(.])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/(?<=\s)(De|Du|Of|The|And|La|Le|Di|D')(?=\s)/g, (m) => m.toLowerCase());
  return s.replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix|Xi|Xii)\b/g, (m) => m.toUpperCase());
}

export const genderOf = (text: string) => {
  const m = /\b(men|mens|man|him|homme|hommes|uomo|hombre|male|masculine|masculin|herren|gentlemen)\b/.test(text), w = /\b(women|womens|woman|her|femme|femmes|donna|mujer|female|feminine|feminin|damen|ladies)\b/.test(text);
  return /\b(unisex|gender ?(less|free|neutral)|mixte)\b/.test(text) || (m && w) ? 'unisex' : m ? 'masculine' : w ? 'feminine' : null;
};

type Entry = Partial<Cologne> & { inspiredBy?: string; created?: string };

/** The perfumes among a shop's products; the same perfume in several sizes becomes one. `rate`: euros per unit of the shop's money. */
export function perfumes(shop: Shop, products: Product[], rate: number): Entry[] {
  const found = new Map<string, Entry>();
  // A new size or a relisting is not a new perfume: the oldest product with that name in its title gives the date.
  const listed = products.filter((p) => p.created_at).map((p) => ({ title: ` ${normalize(p.title)} `, day: p.created_at!.slice(0, 10) })).sort((a, b) => a.day.localeCompare(b.day));
  for (const p of products) {
    const label = normalize(`${p.title} ${p.product_type ?? ''}`);
    const labelWithoutBrand = label.replace(normalize(shop.brand), ' ');
    const text = plain(p.body_html ?? '');
    const tags = normalize((p.tags ?? []).join(' '));
    const variants = (p.variants ?? []).map((v) => ({ ml: mlIn(v.title) || mlIn(p.title), price: Number(v.price) * rate })).filter((v) => v.price > 0);
    const known = shop.only === 'perfumes' || (shop.only === 'strict' ? IS_STRICT : IS).test(labelWithoutBrand) || (shop.only === 'strict' && IS.test(normalize(p.product_type ?? '')))
      || (!shop.only && IS_STRICT.test(`${(p.variants ?? []).map((v) => normalize(v.title)).join(' ')} ${text.slice(0, 600)}`));
    if (!known || NOT.test(labelWithoutBrand) || !p.images?.length) continue;
    const full = variants.filter((v) => !v.ml || v.ml >= 28);
    // No price at all means "ask your shop", which is fine; too cheap means it isn't a bottle.
    if (variants.length ? !full.length || Math.max(...full.map((v) => v.price)) < 5 : shop.only !== 'perfumes') continue;
    const name = cleanName(p.title, shop.brand);
    // Series are not one perfume; a title in another alphabet leaves only a stray number behind.
    if (!normalize(name) || name.length > 60 || /(collection|series|selection|edit)$/i.test(name) || (/[\u0600-\u06ff]/.test(p.title) && !/\p{Script=Latin}{3}/u.test(name))) continue;

    const about = `${label} ${(p.variants ?? []).map((v) => normalize(v.title)).join(' ')}`;
    const concentration = (STRENGTH.find(([, re]) => re.test(about)) ?? STRENGTH.find(([, re]) => re.test(`${tags} ${text}`)))?.[0] ?? null;
    const id = slugify(`${shop.brand} ${name}`);
    const sizes = full.map((v) => v.ml).filter((x) => x > 0);
    const old = found.get(id);
    if (old) { old.sizes = [...new Set([...old.sizes!, ...sizes])].sort((a, b) => a - b); continue; }
    // The bottle most shops show a price for: the one closest to 100 ml.
    const main: (typeof full)[number] | undefined = full.toSorted((a, b) => Math.abs((a.ml || 100) - 100) - Math.abs((b.ml || 100) - 100))[0];
    const { top, heart, base } = pyramid(text);
    const accords = accordsIn(`${top.length ? [...top, ...heart, ...base].join(' ').toLowerCase() : `${normalize(p.title)} ${tags} ${text}`}`);
    const src = new URL(p.images[0].src);
    src.searchParams.set('width', '600');
    const inspired = (p.body_html ?? '').replace(/<[^>]+>/g, ' ').match(/inspired by:?\s+([^.|\n(]{3,60})/i)?.[1];
    found.set(id, {
      id, name, brand: shop.brand, concentration, gender: genderOf(`${label} ${tags}`) ?? genderOf(text),
      kind: shop.copies ? 'clone' : 'original', accords, top, heart, base, seasons: seasonsFor(accords),
      notesSource: top.length ? 'brand' : 'curated',
      price: main ? Math.round(main.price) : null, size: main?.ml || null, sizes: [...new Set(sizes)].sort((a, b) => a - b),
      officialUrl: `https://${shop.host}/products/${p.handle}`, imageUrl: src.href, ...(inspired && { inspiredBy: inspired }), created: listed.find((l) => l.title.includes(` ${normalize(name)} `))?.day ?? p.created_at?.slice(0, 10),
    });
  }
  return [...found.values()];
}

/** "Aventus by Creed" -> the id of Aventus, when the name and the house are both there. */
export function originalOf(inspired: string, pool: Partial<Cologne>[]): string | null {
  const said = ` ${normalize(inspired)} `;
  return pool
    .filter((c) => said.includes(` ${normalize(c.name!)} `) && (said.includes(` ${normalize(c.brand!)} `) || (normalize(c.name!).length >= 8 && said.trim().startsWith(normalize(c.name!)))))
    .sort((a, b) => b.name!.length - a.name!.length)[0]?.id ?? null;
}

/**
 * The newest perfumes, at most two of each house. Several listed by one house on the same day are a shop being filled, not a launch,
 * and copies, women's perfumes and damaged stock are not what the News page is for.
 */
export function newest(entries: Entry[], count = 40): { id: string; date: string }[] {
  const sameDay = Object.groupBy(entries, (c) => `${c.brand} ${c.created}`);
  const ofHouse = new Map<string, number>();
  return entries
    .filter((c) => c.created && c.kind === 'original' && c.gender !== 'feminine' && !/imparfait/i.test(c.name!) && sameDay[`${c.brand} ${c.created}`]!.length <= 3)
    .sort((a, b) => b.created!.localeCompare(a.created!) || a.id!.localeCompare(b.id!))
    .filter((c) => { const n = ofHouse.get(c.brand!) ?? 0; ofHouse.set(c.brand!, n + 1); return n < 2; })
    .slice(0, count).map((c) => ({ id: c.id!, date: c.created! }));
}

const HEADERS = { 'user-agent': 'CologneApp/1.0 (personal, non-commercial)' };
const WEEK = 7 * 86400 * 1000;

async function productsOf(host: string, dir: string): Promise<{ currency: string; products: Product[] }> {
  const file = join(dir, `${host}.json`);
  try { if (Date.now() - statSync(file).mtimeMs < WEEK) return JSON.parse(readFileSync(file, 'utf8')); } catch { /* not fetched yet */ }
  const get = async (path: string) => {
    const res = await fetch(`https://${host}${path}`, { headers: HEADERS, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`${res.status}`);
    return res.json();
  };
  const { currency } = await get('/meta.json');
  const products: Product[] = [];
  for (let page = 1; page <= 20; page++) {
    const part = (await get(`/products.json?limit=250&page=${page}`)).products as Product[];
    products.push(...part);
    if (part.length < 250) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  writeFileSync(file, JSON.stringify({ currency, products }));
  return { currency, products };
}

/** Euros per unit of each currency, from the European Central Bank; Gulf currencies are fixed to the dollar. */
async function rates(): Promise<Record<string, number>> {
  const xml = await (await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml')).text();
  const out: Record<string, number> = { EUR: 1 };
  for (const [, cur, r] of xml.matchAll(/currency='(\w+)' rate='([\d.]+)'/g)) out[cur] = 1 / Number(r);
  for (const [cur, perUsd] of Object.entries({ AED: 3.6725, SAR: 3.75, BHD: 0.376, OMR: 0.3845, QAR: 3.64 })) out[cur] = out.USD / perUsd;
  return out;
}

if (import.meta.main) {
  const root = join(import.meta.dirname, '..');
  const dir = resolve(process.env.DATA_DIR ?? join(root, 'data'), 'shops');
  mkdirSync(dir, { recursive: true });
  const shops: Shop[] = JSON.parse(readFileSync(join(root, 'catalog', 'shops.json'), 'utf8'));
  const curated: Partial<Cologne>[] = JSON.parse(readFileSync(CATALOG_FILE, 'utf8'));
  const euro = await rates();
  const all = new Map<string, Entry>();
  const queue = [...shops];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let shop = queue.shift(); shop; shop = queue.shift()) {
      try {
        const { currency, products } = await productsOf(shop.host, dir);
        if (!euro[currency]) throw new Error(`no rate for ${currency}`);
        const list = perfumes(shop, products, euro[currency]);
        for (const c of list) all.set(c.id!, all.get(c.id!) ?? c);
        console.log(`${shop.brand}: ${list.length}`);
      } catch (e) {
        console.error(`${shop.brand}: skipped (${(e as Error).message})`);
      }
    }
  }));
  // "Tres Nuit Pour Homme" and "Tres Nuit" are one bottle.
  const same = (c: Partial<Cologne>) => normalize(`${c.brand} ${c.name}`).replace(/ (eau de (parfum|toilette)|edp|edt|parfum)$/, '').replace(/ (pour homme|for (men|him)|man|men)$/, '');
  const houses: Partial<Cologne>[] = JSON.parse(readFileSync(HOUSES_FILE, 'utf8'));
  const known = [...curated, ...houses];
  const have = new Set(known.map(same)), ids = new Set(known.map((c) => c.id));
  const market = [...all.values()].filter((c) => !have.has(same(c)) && !ids.has(c.id)).sort((a, b) => a.id!.localeCompare(b.id!));
  const originals = [...known, ...market].filter((c) => c.kind !== 'clone');
  for (const c of market) {
    const id = c.inspiredBy && originalOf(c.inspiredBy, originals.filter((o) => o.brand !== c.brand));
    if (id) Object.assign(c, { kind: 'clone', cloneOf: id });
    delete c.inspiredBy;
  }
  writeFileSync(RELEASES_FILE, `[\n${newest(market).map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
  for (const c of market) delete c.created;
  // One per line, so a refresh shows what changed.
  writeFileSync(MARKET_FILE, `[\n${market.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
  console.log(`${market.length} perfumes from ${new Set(market.map((c) => c.brand)).size} brands`);
}
