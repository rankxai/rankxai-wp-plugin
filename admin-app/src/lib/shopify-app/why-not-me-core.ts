import { GAP_COPY, GAP_META, type GapCode } from './catalogue-copy';
import { meaningWords } from '@/lib/shopping/catalogue-relevance';
export const WHY_NOT_ME_MIN_DRAWS = 3;
export const WHY_NOT_ME_WINNERS = 3;
export interface WnmCheck {
    id: string;
    surface: string;
    surfaceLabel: string;
    checkedAt: string;
    carouselPresent: boolean | null;
}
export interface WnmCard {
    checkId: string;
    title: string;
    seller: string | null;
    priceMinor: number | null;
    currency: string | null;
    ratingValue: number | null;
    ratingVotes: number | null;
    position: number | null;
    isAd: boolean;
    isOwnStore: boolean;
}
export interface WnmProduct {
    ref: string | null;
    title: string;
    priceMinor: number | null;
    currency: string | null;
    ratingValue: number | null;
    ratingCount: number | null;
    imageCount: number | null;
    category: string | null;
    descriptionWords: number | null;
    gaps: GapCode[] | null;
}
export interface WnmRow {
    key: 'price' | 'rating' | 'barcode' | 'category' | 'details' | 'images' | 'description';
    label: string;
    yours: string;
    theirs: string;
    differs: boolean;
    fixCodes: GapCode[];
}
export interface WnmWinner {
    title: string;
    seller: string | null;
    surfaceLabel: string;
    price: string | null;
    rating: string | null;
}
export type WhyNotMe = {
    verdict: 'not_enough';
    draws: number;
    minimum: number;
    sentence: string;
} | {
    verdict: 'shown';
    draws: number;
    shownIn: number;
    sentence: string;
} | {
    verdict: 'not_shown';
    draws: number;
    sentence: string;
    product: {
        title: string;
        ref: string | null;
    } | null;
    winners: WnmWinner[];
    rows: WnmRow[];
    fixes: Array<{
        code: GapCode;
        title: string;
    }>;
};
function money(minor: number | null, currency: string | null): string | null {
    if (minor === null || !currency)
        return null;
    try {
        return new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 2 }).format(minor / 100);
    }
    catch {
        return `${(minor / 100).toFixed(2)} ${currency}`;
    }
}
function rating(value: number | null, votes: number | null): string | null {
    if (value === null)
        return null;
    return votes ? `${value.toFixed(1)} (${votes.toLocaleString('en-GB')} ${votes === 1 ? 'review' : 'reviews'})` : value.toFixed(1);
}
export function matchQuestionProduct<T extends {
    title: string;
}>(question: string, products: readonly T[]): T | null {
    const q = new Set(meaningWords(question));
    let best: {
        p: T;
        score: number;
    } | null = null;
    for (const p of products) {
        const score = meaningWords(p.title).filter((w) => q.has(w)).length;
        if (score > 0 && (!best || score > best.score))
            best = { p, score };
    }
    return best?.p ?? null;
}
const has = (gaps: readonly GapCode[] | null, codes: readonly GapCode[]) => (gaps ?? []).filter((g) => codes.includes(g));
export function buildWhyNotMe(input: {
    question: string;
    checks: readonly WnmCheck[];
    cards: readonly WnmCard[];
    products: readonly WnmProduct[];
}): WhyNotMe {
    const withProducts = input.checks.filter((c) => c.carouselPresent === true).sort((a, b) => b.checkedAt.localeCompare(a.checkedAt));
    const draws = withProducts.length;
    const cardsOf = (id: string) => input.cards.filter((c) => c.checkId === id && !c.isAd);
    const shownIn = withProducts.filter((c) => cardsOf(c.id).some((x) => x.isOwnStore)).length;
    if (shownIn > 0) {
        return {
            verdict: 'shown',
            draws,
            shownIn,
            sentence: `Your store was shown in ${shownIn} of the last ${draws} ${draws === 1 ? 'answer' : 'answers'} with products in them.`,
        };
    }
    if (draws < WHY_NOT_ME_MIN_DRAWS) {
        return {
            verdict: 'not_enough',
            draws,
            minimum: WHY_NOT_ME_MIN_DRAWS,
            sentence: `Not enough checks to say: ${draws} ${draws === 1 ? 'answer has' : 'answers have'} shown products for this question, and we compare from ${WHY_NOT_ME_MIN_DRAWS}. The same question can get a different answer each time it is asked.`,
        };
    }
    const label = new Map(withProducts.map((c) => [c.id, c.surfaceLabel]));
    const winners: Array<WnmCard & {
        surfaceLabel: string;
    }> = [];
    const sellers = new Set<string>();
    for (const c of withProducts) {
        for (const card of cardsOf(c.id).sort((a, b) => (a.position ?? 99) - (b.position ?? 99))) {
            const key = (card.seller ?? card.title).toLowerCase();
            if (sellers.has(key))
                continue;
            sellers.add(key);
            winners.push({ ...card, surfaceLabel: label.get(c.id) ?? '' });
            if (winners.length >= WHY_NOT_ME_WINNERS)
                break;
        }
        if (winners.length >= WHY_NOT_ME_WINNERS)
            break;
    }
    const product = matchQuestionProduct(input.question, input.products);
    const rows: WnmRow[] = [];
    if (product) {
        const same = winners.filter((w) => w.priceMinor !== null && w.currency === product.currency).map((w) => w.priceMinor!);
        const yours = money(product.priceMinor, product.currency);
        if (yours && same.length > 0) {
            const lo = Math.min(...same);
            const hi = Math.max(...same);
            rows.push({
                key: 'price',
                label: 'Price',
                yours,
                theirs: lo === hi ? money(lo, product.currency)! : `${money(lo, product.currency)} to ${money(hi, product.currency)}`,
                differs: product.priceMinor! > hi,
                fixCodes: [],
            });
        }
        const rated = winners.filter((w) => w.ratingValue !== null);
        rows.push({
            key: 'rating',
            label: 'Reviews',
            yours: rating(product.ratingValue, product.ratingCount) ?? 'None shown',
            theirs: rated.length === 0 ? 'None shown' : `${rated.length} of ${winners.length} show a rating`,
            differs: product.ratingValue === null && rated.length > 0,
            fixCodes: [],
        });
        const gtin = has(product.gaps, ['gtin_missing', 'gtin_invalid', 'gtin_duplicate']);
        rows.push({ key: 'barcode', label: 'Barcode', yours: gtin.length ? GAP_COPY[gtin[0]!].title : product.gaps === null ? 'Not checked yet' : 'Set', theirs: 'Not shown in answers', differs: gtin.length > 0, fixCodes: gtin });
        const cat = has(product.gaps, ['no_category', 'category_too_broad', 'category_archived']);
        rows.push({ key: 'category', label: 'Category', yours: cat.length ? GAP_COPY[cat[0]!].title : product.category ?? (product.gaps === null ? 'Not checked yet' : 'Set'), theirs: 'Not shown in answers', differs: cat.length > 0, fixCodes: cat });
        const det = has(product.gaps, ['attributes_missing']);
        rows.push({ key: 'details', label: 'Category details', yours: det.length ? GAP_COPY.attributes_missing.title : product.gaps === null ? 'Not checked yet' : 'Filled', theirs: 'Not shown in answers', differs: det.length > 0, fixCodes: det });
        const img = has(product.gaps, ['no_image', 'image_too_small']);
        rows.push({ key: 'images', label: 'Images', yours: img.length ? GAP_COPY[img[0]!].title : product.imageCount !== null ? `${product.imageCount}` : 'Not checked yet', theirs: 'Not shown in answers', differs: img.length > 0, fixCodes: img });
        const desc = has(product.gaps, ['description_short']);
        rows.push({ key: 'description', label: 'Description', yours: product.descriptionWords !== null ? `${product.descriptionWords.toLocaleString('en-GB')} words` : 'Not checked yet', theirs: 'Not shown in answers', differs: desc.length > 0, fixCodes: desc });
    }
    const fixes = [...(product?.gaps ?? [])]
        .filter((c, i, a) => a.indexOf(c) === i && c !== 'gtin_unchecked')
        .sort((a, b) => GAP_META[b].severity - GAP_META[a].severity)
        .map((code) => ({ code, title: GAP_COPY[code].title }));
    const differences = rows.filter((r) => r.differs).length;
    return {
        verdict: 'not_shown',
        draws,
        product: product ? { title: product.title, ref: product.ref } : null,
        winners: winners.map((w) => ({ title: w.title, seller: w.seller, surfaceLabel: w.surfaceLabel, price: money(w.priceMinor, w.currency), rating: rating(w.ratingValue, w.ratingVotes) })),
        rows,
        fixes,
        sentence: !product
            ? `Your store was not shown in the last ${draws} answers with products in them, and none of the products you monitor matches this question.`
            : `Your store was not shown in the last ${draws} answers with products in them. Observed side by side, ${differences === 0 ? 'nothing we can compare sets your product apart from the ones shown' : `${differences} ${differences === 1 ? 'difference stands' : 'differences stand'} out`}.`,
    };
}
