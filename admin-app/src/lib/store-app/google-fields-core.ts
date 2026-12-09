export const GOOGLE_NAMESPACE = 'mm-google-shopping';
export const GOOGLE_VARIANT_KEYS = ['age_group', 'gender', 'condition', 'mpn', 'color', 'size'] as const;
export type GoogleVariantKey = (typeof GOOGLE_VARIANT_KEYS)[number];
export const GOOGLE_CUSTOM_PRODUCT_KEY = 'custom_product';
export const GOOGLE_CHOICES = {
    age_group: ['newborn', 'infant', 'toddler', 'kids', 'adult'],
    gender: ['male', 'female', 'unisex'],
    condition: ['new', 'refurbished', 'used'],
} as const;
export type GoogleChoiceKey = keyof typeof GOOGLE_CHOICES;
export const GOOGLE_CHOICE_KEYS = Object.keys(GOOGLE_CHOICES) as GoogleChoiceKey[];
export const GOOGLE_FIELD_LABEL: Record<GoogleVariantKey, string> = {
    age_group: 'Age group',
    gender: 'Gender',
    condition: 'Condition',
    mpn: 'MPN (part number)',
    color: 'Colour',
    size: 'Size',
};
export const GOOGLE_CHOICE_LABEL: Record<string, string> = {
    newborn: 'Newborn (up to 3 months)',
    infant: 'Infant (3 to 12 months)',
    toddler: 'Toddler (1 to 5 years)',
    kids: 'Kids (5 to 13 years)',
    adult: 'Adult (teens and older)',
    male: 'Male',
    female: 'Female',
    unisex: 'Unisex',
    new: 'New',
    refurbished: 'Refurbished',
    used: 'Used',
};
export const GOOGLE_TEXT_MAX: Record<'mpn' | 'color' | 'size', number> = { mpn: 70, color: 100, size: 100 };
export interface GoogleFieldHome {
    googleAttribute: string;
    level: 'variant' | 'product';
    shopify: {
        namespace: string;
        key: string;
        type: string;
    } | null;
    woocommerce: {
        meta: string;
    } | null;
}
export const GOOGLE_FIELD_HOMES: Record<GoogleVariantKey | 'custom_product' | 'brand', GoogleFieldHome> = {
    age_group: { googleAttribute: 'age_group', level: 'variant', shopify: { namespace: GOOGLE_NAMESPACE, key: 'age_group', type: 'single_line_text_field' }, woocommerce: { meta: '_wc_gla_ageGroup' } },
    gender: { googleAttribute: 'gender', level: 'variant', shopify: { namespace: GOOGLE_NAMESPACE, key: 'gender', type: 'single_line_text_field' }, woocommerce: { meta: '_wc_gla_gender' } },
    condition: { googleAttribute: 'condition', level: 'variant', shopify: { namespace: GOOGLE_NAMESPACE, key: 'condition', type: 'single_line_text_field' }, woocommerce: { meta: '_wc_gla_condition' } },
    mpn: { googleAttribute: 'mpn', level: 'variant', shopify: { namespace: GOOGLE_NAMESPACE, key: 'mpn', type: 'single_line_text_field' }, woocommerce: { meta: '_wc_gla_mpn' } },
    color: { googleAttribute: 'color', level: 'variant', shopify: { namespace: GOOGLE_NAMESPACE, key: 'color', type: 'single_line_text_field' }, woocommerce: { meta: '_wc_gla_color' } },
    size: { googleAttribute: 'size', level: 'variant', shopify: { namespace: GOOGLE_NAMESPACE, key: 'size', type: 'single_line_text_field' }, woocommerce: { meta: '_wc_gla_size' } },
    custom_product: { googleAttribute: 'identifier_exists', level: 'product', shopify: { namespace: GOOGLE_NAMESPACE, key: GOOGLE_CUSTOM_PRODUCT_KEY, type: 'boolean' }, woocommerce: null },
    brand: { googleAttribute: 'brand', level: 'product', shopify: null, woocommerce: { meta: '_wc_gla_brand' } },
};
export const GOOGLE_BRAND_MAX = 70;
export const GOOGLE_OBJECT_ID = /^(?:gid:\/\/shopify\/ProductVariant\/\d+|woo:\/\/product\/[1-9]\d{0,18})$/;
export type GoogleCellKey = GoogleVariantKey | 'brand';
export const GOOGLE_CELL_LABEL: Record<GoogleCellKey, string> = { ...GOOGLE_FIELD_LABEL, brand: 'Brand' };
export type GoogleValues = Partial<Record<GoogleVariantKey, string>>;
export function acceptedChoice(key: GoogleChoiceKey, raw: string | null | undefined): string | null {
    const v = (raw ?? '').trim().toLowerCase();
    return (GOOGLE_CHOICES[key] as readonly string[]).includes(v) ? v : null;
}
export function hasGoogleValue(values: GoogleValues | undefined, key: GoogleVariantKey): boolean {
    const raw = values?.[key];
    if (raw === undefined || raw.trim() === '')
        return false;
    return key === 'age_group' || key === 'gender' || key === 'condition' ? acceptedChoice(key, raw) !== null : true;
}
const APPAREL = /^gid:\/\/shopify\/TaxonomyCategory\/aa(?:$|-)/;
const SIZED = /^gid:\/\/shopify\/TaxonomyCategory\/aa-(?:1|8)(?:$|-)/;
export function isApparelCategory(categoryId: string | null | undefined): boolean {
    return !!categoryId && APPAREL.test(categoryId);
}
export function needsSize(categoryId: string | null | undefined): boolean {
    return !!categoryId && SIZED.test(categoryId);
}
export function requiredApparelFields(categoryId: string | null | undefined): GoogleVariantKey[] {
    if (!isApparelCategory(categoryId))
        return [];
    return needsSize(categoryId) ? ['age_group', 'gender', 'color', 'size'] : ['age_group', 'gender', 'color'];
}
export interface GoogleVariantState {
    hasGtin: boolean;
    values: GoogleValues;
}
export function variantsWithoutIdentifier(input: {
    brand: string | null;
    customProduct: boolean;
    variants: readonly GoogleVariantState[];
}): number {
    if (input.customProduct)
        return 0;
    const brand = !!input.brand && input.brand.trim() !== '';
    return input.variants.filter((v) => !v.hasGtin && !(brand && hasGoogleValue(v.values, 'mpn'))).length;
}
export function missingApparelFields(input: {
    categoryId: string | null | undefined;
    variants: readonly GoogleVariantState[];
}): GoogleVariantKey[] {
    const required = requiredApparelFields(input.categoryId);
    if (required.length === 0 || input.variants.length === 0)
        return [];
    return required.filter((k) => input.variants.some((v) => !hasGoogleValue(v.values, k)));
}
export function apparelMissingAfter(input: {
    categoryId: string | null | undefined;
    variants: ReadonlyArray<{
        id: string;
        barcode: string | null;
        values: GoogleValues;
    }>;
}, cells: ReadonlyArray<{
    variantId: string;
    key: GoogleCellKey;
    value: string;
}>): GoogleVariantKey[] {
    return missingFieldsAfter(requiredApparelFields(input.categoryId), input.variants, cells);
}
export function missingFieldsAfter(required: readonly GoogleVariantKey[], variants: ReadonlyArray<{
    id: string;
    values: GoogleValues;
}>, cells: ReadonlyArray<{
    variantId: string;
    key: GoogleCellKey;
    value: string;
}>): GoogleVariantKey[] {
    if (required.length === 0 || variants.length === 0)
        return [];
    const set = new Map<string, GoogleValues>();
    for (const c of cells)
        if (c.key !== 'brand')
            set.set(c.variantId, { ...(set.get(c.variantId) ?? {}), [c.key]: c.value });
    return required.filter((k) => variants.some((v) => !hasGoogleValue({ ...v.values, ...(set.get(v.id) ?? {}) }, k)));
}
export type EvidenceSource = 'attribute' | 'tag' | 'collection' | 'product_type';
export interface Suggestion {
    value: string;
    source: EvidenceSource;
    text: string;
    name?: string;
    prefill: boolean;
}
export interface ProductEvidence {
    attributes: {
        targetGender: string[];
        ageGroup: string[];
    };
    attributeWords?: {
        targetGender: string;
        ageGroup: string;
    };
    tags: string[];
    collections: string[];
    productType: string | null;
}
const TAXONOMY_GENDER: Record<string, string> = { female: 'female', male: 'male', unisex: 'unisex' };
const TAXONOMY_AGE: Record<string, string> = {
    adults: 'adult',
    teens: 'adult',
    kids: 'kids',
    toddlers: 'toddler',
    '1-2 years': 'toddler',
    '6-12 months': 'infant',
    newborn: 'newborn',
};
const GENDER_WORDS: Record<string, string> = {
    women: 'female', woman: 'female', womens: 'female', ladies: 'female', lady: 'female', female: 'female', girls: 'female', girl: 'female',
    men: 'male', man: 'male', mens: 'male', gents: 'male', male: 'male', boys: 'male', boy: 'male',
    unisex: 'unisex',
};
const UNCLEAR = '?';
const AGE_WORDS: Record<string, string> = {
    adult: 'adult', adults: 'adult',
    kids: 'kids', kid: 'kids', children: 'kids', childrens: 'kids', child: 'kids', youth: 'kids', boys: 'kids', girls: 'kids',
    toddler: 'toddler', toddlers: 'toddler',
    infant: 'infant', infants: 'infant',
    newborn: 'newborn', newborns: 'newborn',
    baby: UNCLEAR, babies: UNCLEAR, babys: UNCLEAR,
    junior: UNCLEAR, juniors: UNCLEAR,
};
export function evidenceWords(text: string): string[] {
    return text
        .toLowerCase()
        .replace(/[’‘`]/g, "'")
        .replace(/[‐‑–]/g, '-')
        .split(/[^a-z0-9'-]+/)
        .map((w) => w.replace(/^[-']+|-+$/g, ''))
        .map((w) => w.replace(/'s$|s'$|'$/, (m) => (m === "s'" ? 's' : '')).replace(/'/g, ''))
        .filter((w) => w !== '');
}
function wordValue(text: string, dict: Record<string, string>): string | null {
    const found = new Set(evidenceWords(text).map((w) => dict[w]).filter((v): v is string => !!v));
    if (found.has(UNCLEAR))
        return UNCLEAR;
    return found.size === 1 ? [...found][0]! : null;
}
function firstEvidence(e: ProductEvidence, dict: Record<string, string>, attr: {
    name: string;
    values: string[];
    map: Record<string, string>;
    words: boolean;
}): Suggestion | null {
    const mapped = attr.values.map((v) => attr.map[v.trim().toLowerCase()] ?? (attr.words ? wordValue(v, dict) : null));
    if (mapped.includes(UNCLEAR))
        return null;
    const fromAttr = [...new Set(mapped.filter((v): v is string => !!v))];
    if ((attr.name === 'Target gender' || attr.map === TAXONOMY_GENDER) && fromAttr.includes('female') && fromAttr.includes('male')) {
        return { value: 'unisex', source: 'attribute', name: attr.name, text: attr.values.join(', '), prefill: true };
    }
    if (fromAttr.length === 1)
        return { value: fromAttr[0]!, source: 'attribute', name: attr.name, text: attr.values.join(', '), prefill: true };
    if (fromAttr.length > 1)
        return null;
    const lists: Array<[
        EvidenceSource,
        string[]
    ]> = [
        ['tag', e.tags],
        ['collection', e.collections],
        ['product_type', e.productType ? [e.productType] : []],
    ];
    for (const [source, texts] of lists) {
        const hits = texts.map((t) => ({ t, v: wordValue(t, dict) })).filter((h): h is {
            t: string;
            v: string;
        } => h.v !== null);
        const values = new Set(hits.map((h) => h.v));
        if (values.has(UNCLEAR) || values.size > 1)
            return null;
        if (values.size === 1)
            return { value: hits[0]!.v, source, text: hits[0]!.t, prefill: false };
    }
    return null;
}
export function suggestGoogleFields(e: ProductEvidence): Partial<Record<'age_group' | 'gender', Suggestion>> {
    const out: Partial<Record<'age_group' | 'gender', Suggestion>> = {};
    const words = !!e.attributeWords;
    const gender = firstEvidence(e, GENDER_WORDS, { name: e.attributeWords?.targetGender ?? 'Target gender', values: e.attributes.targetGender, map: TAXONOMY_GENDER, words });
    if (gender)
        out.gender = gender;
    const age = firstEvidence(e, AGE_WORDS, { name: e.attributeWords?.ageGroup ?? 'Age group', values: e.attributes.ageGroup, map: TAXONOMY_AGE, words });
    if (age)
        out.age_group = age;
    return out;
}
const COLOUR_WORDS = new Set(['color', 'colour', 'colors', 'colours', 'couleur', 'couleurs', 'farbe', 'farben', 'kleur', 'colore', 'colori', 'cor', 'cores', 'färg', 'farve', 'farge', 'kolor', 'väri', 'カラー', '色']);
const SIZE_WORDS = new Set(['size', 'sizes', 'taille', 'tailles', 'größe', 'groesse', 'grösse', 'talla', 'tallas', 'maat', 'taglia', 'tamanho', 'storlek', 'størrelse', 'rozmiar', 'koko', 'サイズ']);
const NOT_GARMENT = new Set(['pack', 'bundle', 'quantity', 'qty', 'frame', 'wheel', 'bed', 'screen', 'file']);
const COMPOUND = { color: /(farbe|färg|farve|farge)$/, size: /(größe|groesse|grösse|storlek|størrelse)$/ };
function optionWords(name: string): string[] {
    return name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w !== '');
}
export function optionForField(optionNames: readonly string[], field: 'color' | 'size'): string | null {
    const words = field === 'color' ? COLOUR_WORDS : SIZE_WORDS;
    const exact = optionNames.find((n) => { const w = optionWords(n); return w.length === 1 && words.has(w[0]!); });
    if (exact)
        return exact;
    return optionNames.find((n) => {
        const w = optionWords(n);
        if (w.some((x) => NOT_GARMENT.has(x)))
            return false;
        return w.some((x) => words.has(x) || COMPOUND[field].test(x));
    }) ?? null;
}
export interface GoogleFieldsRequest {
    values: Partial<Record<GoogleChoiceKey, string>>;
    mpn: Record<string, string>;
    copyOptions: boolean;
    replace: boolean;
    brand?: string;
}
export interface PlannedVariant {
    id: string;
    options: Record<string, string>;
    values: GoogleValues;
}
export interface GoogleCell {
    variantId: string;
    key: GoogleCellKey;
    value: string;
}
export interface GoogleWritePlan {
    cells: GoogleCell[];
    kept: Array<{
        variantId: string;
        key: GoogleCellKey;
        current: string;
        wanted: string;
    }>;
}
export function planGoogleWrite(req: GoogleFieldsRequest, variants: readonly PlannedVariant[], optionNames: readonly string[], product?: {
    id: string;
    brand: string | null;
}): GoogleWritePlan {
    const cells: GoogleCell[] = [];
    const kept: GoogleWritePlan['kept'] = [];
    const colourOption = optionForField(optionNames, 'color');
    const sizeOption = optionForField(optionNames, 'size');
    const want = (variantId: string, current: Partial<Record<GoogleCellKey, string>>, key: GoogleCellKey, raw: string | undefined, mayReplace = req.replace) => {
        const value = (raw ?? '').trim();
        if (value === '')
            return;
        const now = (current[key] ?? '').trim();
        if (now === value)
            return;
        if (now !== '' && !mayReplace) {
            kept.push({ variantId, key, current: now, wanted: value });
            return;
        }
        cells.push({ variantId, key, value });
    };
    for (const v of variants) {
        for (const key of GOOGLE_CHOICE_KEYS) {
            const raw = req.values[key];
            if (raw !== undefined)
                want(v.id, v.values, key, acceptedChoice(key, raw) ?? undefined);
        }
        if (req.mpn[v.id] !== undefined)
            want(v.id, v.values, 'mpn', req.mpn[v.id]!.slice(0, GOOGLE_TEXT_MAX.mpn));
        if (req.copyOptions) {
            if (colourOption)
                want(v.id, v.values, 'color', v.options[colourOption]?.slice(0, GOOGLE_TEXT_MAX.color), false);
            if (sizeOption)
                want(v.id, v.values, 'size', v.options[sizeOption]?.slice(0, GOOGLE_TEXT_MAX.size), false);
        }
    }
    if (product && req.brand !== undefined)
        want(product.id, { brand: product.brand ?? '' }, 'brand', req.brand.slice(0, GOOGLE_BRAND_MAX));
    return { cells, kept };
}
export function parseGoogleFieldsRequest(raw: Record<string, unknown>, opts: {
    allowBrand?: boolean;
} = {}): GoogleFieldsRequest | null {
    const values: Partial<Record<GoogleChoiceKey, string>> = {};
    const rawValues = raw.values && typeof raw.values === 'object' ? (raw.values as Record<string, unknown>) : {};
    for (const key of GOOGLE_CHOICE_KEYS) {
        const v = rawValues[key];
        if (v === undefined || v === null || v === '')
            continue;
        if (typeof v !== 'string' || acceptedChoice(key, v) === null)
            return null;
        values[key] = acceptedChoice(key, v)!;
    }
    const mpn: Record<string, string> = {};
    const rawMpn = raw.mpn && typeof raw.mpn === 'object' ? (raw.mpn as Record<string, unknown>) : {};
    for (const [id, v] of Object.entries(rawMpn)) {
        if (!GOOGLE_OBJECT_ID.test(id) || typeof v !== 'string')
            return null;
        if (v.trim() === '')
            continue;
        if (v.trim().length > GOOGLE_TEXT_MAX.mpn)
            return null;
        mpn[id] = v.trim();
    }
    const copyOptions = raw.copyOptions === true;
    let brand: string | undefined;
    if (opts.allowBrand && raw.brand !== undefined && raw.brand !== null && raw.brand !== '') {
        if (typeof raw.brand !== 'string' || raw.brand.trim().length > GOOGLE_BRAND_MAX)
            return null;
        if (raw.brand.trim() !== '')
            brand = raw.brand.trim();
    }
    if (Object.keys(values).length === 0 && Object.keys(mpn).length === 0 && !copyOptions && brand === undefined)
        return null;
    return { values, mpn, copyOptions, replace: raw.replace === true, ...(brand !== undefined ? { brand } : {}) };
}
export type GoogleCellState = Record<string, string>;
export const cellKey = (variantId: string, key: GoogleCellKey): string => `${variantId}|${key}`;
export function parseCellKey(k: string): {
    variantId: string;
    key: GoogleCellKey;
} | null {
    const bar = k.lastIndexOf('|');
    if (bar < 0)
        return null;
    const id = k.slice(0, bar);
    const key = k.slice(bar + 1);
    if (!GOOGLE_OBJECT_ID.test(id))
        return null;
    if (key === 'brand')
        return id.startsWith('woo://') ? { variantId: id, key: 'brand' } : null;
    if (!(GOOGLE_VARIANT_KEYS as readonly string[]).includes(key))
        return null;
    return { variantId: id, key: key as GoogleVariantKey };
}
export function canonicalCells(state: GoogleCellState): string {
    return JSON.stringify(Object.fromEntries(Object.entries(state).sort(([a], [b]) => a.localeCompare(b))));
}
export function parseCellState(json: string | null | undefined): GoogleCellState | null {
    if (!json)
        return null;
    try {
        const v = JSON.parse(json) as unknown;
        if (!v || typeof v !== 'object' || Array.isArray(v))
            return null;
        const out: GoogleCellState = {};
        for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
            if (!parseCellKey(k) || typeof val !== 'string')
                return null;
            out[k] = val;
        }
        return Object.keys(out).length > 0 ? out : null;
    }
    catch {
        return null;
    }
}
export function describeCells(cells: readonly GoogleCell[]): string {
    const byKey = new Map<GoogleCellKey, Set<string>>();
    for (const c of cells)
        byKey.set(c.key, (byKey.get(c.key) ?? new Set<string>()).add(c.value));
    const parts: string[] = [];
    for (const key of [...GOOGLE_VARIANT_KEYS, 'brand'] as const) {
        const vals = byKey.get(key);
        if (!vals)
            continue;
        const one = [...vals][0]!;
        const shown = (GOOGLE_CHOICE_KEYS as readonly string[]).includes(key) ? (GOOGLE_CHOICE_LABEL[one] ?? one) : one;
        const variants = new Set(cells.filter((c) => c.key === key).map((c) => c.variantId)).size;
        parts.push(vals.size === 1 ? `${GOOGLE_CELL_LABEL[key]}: ${shown}` : `${GOOGLE_CELL_LABEL[key]}: set on ${variants} variants`);
    }
    return parts.join('. ');
}
export const GOOGLE_SAVED_NOTE = 'Google’s channel sends the details on its next sync, and Google reviews changed products, usually within 3 to 5 business days.';
export const GOOGLE_BULK_NOTE = 'Google reviews every product whose details change, so saving many at once puts all of them through Google’s review again.';
