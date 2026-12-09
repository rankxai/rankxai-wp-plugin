export interface ScanCounts {
    products: number;
    eligibility: {
        catalog: {
            clear: number;
        };
        google: {
            clear: number;
        };
    };
}
import type { WonLost } from './won-lost-core';
export const REPORT_PERIOD_DAYS = 28;
export const REPORT_PERIOD_MS = REPORT_PERIOD_DAYS * 24 * 3600000;
const DAY_MS = 24 * 3600000;
export const REPORT_CAVEAT = 'These are what we observed before and after your changes. AI answers vary from one time to the next, so they show what changed, not why.';
export const KIND_WORDS: Readonly<Record<string, {
    one: string;
    many: string;
}>> = {
    seo: { one: 'search title or description', many: 'search titles and descriptions' },
    alt_text: { one: 'image description (alt text)', many: 'image descriptions (alt text)' },
    redirect: { one: 'redirect', many: 'redirects' },
    description: { one: 'product description', many: 'product descriptions' },
    short_description: { one: 'short description', many: 'short descriptions' },
    category: { one: 'product category', many: 'product categories' },
    gtin: { one: 'barcode', many: 'barcodes' },
    visibility: { one: 'product shown to search engines', many: 'products shown to search engines' },
    search_engine_visibility: { one: 'product shown to search engines', many: 'products shown to search engines' },
    shop_visibility: { one: 'product listed in your shop', many: 'products listed in your shop' },
    attribute: { one: 'product detail', many: 'product details' },
    brand: { one: 'brand', many: 'brands' },
    structured_brand: { one: 'brand for search results', many: 'brands for search results' },
    image_filename: { one: 'image file name', many: 'image file names' },
    image_add: { one: 'image added', many: 'images added' },
    article_publish: { one: 'blog article published', many: 'blog articles published' },
};
export const ARTICLE_PUBLISHED = 'article_publish';
export interface ReportChange {
    kind: string;
    createdAt: string;
    status: string;
    undoneAt: string | null;
}
export type OrdersRead = {
    state: 'read';
    orders: ReadonlyArray<{
        createdAt: string;
        via: 'inside' | 'visit' | 'paid';
    }>;
    since: Date;
    complete: boolean;
} | {
    state: 'not_granted' | 'not_approved' | 'unavailable';
};
export interface ReportInput {
    now: Date;
    changes: readonly ReportChange[] | null;
    scanNow: {
        summary: ScanCounts;
        at: string;
    } | null;
    scanThen: {
        summary: ScanCounts;
        at: string;
    } | null;
    wonLost: WonLost | null;
    orders: OrdersRead;
}
export interface Report {
    from: string;
    to: string;
    previousFrom: string;
    caveat: string;
    changes: {
        state: 'read';
        total: number;
        lines: string[];
    } | {
        state: 'unavailable';
    };
    products: {
        state: 'compared';
        now: number;
        then: number;
        total: number;
        sentence: string;
    } | {
        state: 'now_only';
        now: number;
        total: number;
        sentence: string;
    } | {
        state: 'none';
        sentence: string;
    };
    questions: {
        state: 'compared';
        compared: number;
        won: WonLost['won'];
        lost: WonLost['lost'];
        sentence: string;
    } | {
        state: 'none';
        sentence: string;
    };
    orders: {
        state: 'compared';
        visit: {
            now: number;
            before: number;
        };
        inside: {
            now: number;
            before: number;
        };
        sentence: string;
        partial: boolean;
    } | {
        state: 'none';
        sentence: string;
    };
    improved: boolean;
}
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
export function canBeShown(s: ScanCounts): number {
    return Math.min(s.eligibility.catalog.clear, s.eligibility.google.clear);
}
export function changesThisPeriod(changes: readonly ReportChange[], now: Date): {
    total: number;
    lines: string[];
} {
    const from = now.getTime() - REPORT_PERIOD_MS;
    const counts = new Map<string, {
        w: {
            one: string;
            many: string;
        };
        n: number;
    }>();
    for (const c of changes) {
        const at = Date.parse(c.createdAt);
        if (!(at >= from && at <= now.getTime()))
            continue;
        if (c.undoneAt || (c.status !== 'applied' && c.status !== 'applied_unverified'))
            continue;
        const w = KIND_WORDS[c.kind] ?? { one: 'other change', many: 'other changes' };
        const hit = counts.get(w.many) ?? counts.set(w.many, { w, n: 0 }).get(w.many)!;
        hit.n++;
    }
    const rows = [...counts.values()];
    const total = rows.reduce((a, r) => a + r.n, 0);
    const lines = rows.sort((a, b) => b.n - a.n || a.w.many.localeCompare(b.w.many)).map((r) => plural(r.n, r.w.one, r.w.many));
    return { total, lines };
}
export function ordersByPeriod(orders: ReadonlyArray<{
    createdAt: string;
    via: 'inside' | 'visit' | 'paid';
}>, now: Date): {
    visit: {
        now: number;
        before: number;
    };
    inside: {
        now: number;
        before: number;
    };
} {
    const t = now.getTime();
    const out = { visit: { now: 0, before: 0 }, inside: { now: 0, before: 0 } };
    for (const o of orders) {
        if (o.via === 'paid')
            continue;
        const age = t - Date.parse(o.createdAt);
        const bucket = age >= 0 && age < REPORT_PERIOD_MS ? 'now' : age >= REPORT_PERIOD_MS && age < 2 * REPORT_PERIOD_MS ? 'before' : null;
        if (bucket)
            out[o.via][bucket]++;
    }
    return out;
}
function compareWords(now: number, then: number, daysAgo: number): string {
    const when = `${daysAgo} days earlier`;
    if (now > then)
        return `${(now - then).toLocaleString('en-GB')} more than ${when}`;
    if (now < then)
        return `${(then - now).toLocaleString('en-GB')} fewer than ${when}`;
    return `the same as ${when}`;
}
export function buildReport(input: ReportInput): Report {
    const t = input.now.getTime();
    let improved = false;
    const changes: Report['changes'] = input.changes ? { state: 'read', ...changesThisPeriod(input.changes, input.now) } : { state: 'unavailable' };
    let products: Report['products'];
    if (!input.scanNow) {
        products = { state: 'none', sentence: 'No product check has finished yet.' };
    }
    else {
        const now = canBeShown(input.scanNow.summary);
        const total = input.scanNow.summary.products;
        if (input.scanThen) {
            const then = canBeShown(input.scanThen.summary);
            if (now > then)
                improved = true;
            const daysAgo = Math.max(REPORT_PERIOD_DAYS, Math.round((t - Date.parse(input.scanThen.at)) / DAY_MS));
            products = { state: 'compared', now, then, total, sentence: `${now.toLocaleString('en-GB')} of ${plural(total, 'product', 'products')} can be shown in AI shopping answers on ChatGPT and Google: ${compareWords(now, then, daysAgo)}.` };
        }
        else {
            products = { state: 'now_only', now, total, sentence: `${now.toLocaleString('en-GB')} of ${plural(total, 'product', 'products')} can be shown in AI shopping answers on ChatGPT and Google. There is no product check from 28 days earlier to compare with yet.` };
        }
    }
    let questions: Report['questions'];
    if (!input.wonLost) {
        questions = { state: 'none', sentence: 'Your shopper questions could not be read just now.' };
    }
    else if (input.wonLost.compared === 0 && input.wonLost.won.length === 0 && input.wonLost.lost.length === 0) {
        questions = { state: 'none', sentence: 'No shopper question had enough answers in both periods to compare yet. Each needs at least two answers that showed products in each period.' };
    }
    else {
        const w = input.wonLost;
        if (w.won.length > 0)
            improved = true;
        const parts = w.won.length || w.lost.length
            ? [
                w.won.length ? `Your store is now shown for ${plural(w.won.length, 'shopper question', 'shopper questions')} where it was not shown in the 28 days before.` : null,
                w.lost.length ? `It is no longer shown for ${plural(w.lost.length, 'shopper question', 'shopper questions')} where it was shown before.` : null,
            ]
            : [`Where your store was shown did not change across the ${plural(w.compared, 'shopper question', 'shopper questions')} with enough answers in both periods.`];
        questions = { state: 'compared', compared: w.compared, won: w.won, lost: w.lost, sentence: parts.filter(Boolean).join(' ') };
    }
    let orders: Report['orders'];
    const o = input.orders;
    if (o.state !== 'read') {
        orders = {
            state: 'none',
            sentence: o.state === 'unavailable'
                ? 'Your orders could not be read just now.'
                : o.state === 'not_approved'
                    ? 'AI orders are counted once Shopify lets RankX AI read order details. There is nothing for you to do.'
                    : 'AI orders are counted once you allow RankX AI to read your orders, on the AI orders page.',
        };
    }
    else if (o.since.getTime() > t - 2 * REPORT_PERIOD_MS) {
        orders = { state: 'none', sentence: 'Your orders could not be read back far enough to compare the two periods.' };
    }
    else {
        const p = ordersByPeriod(o.orders, input.now);
        if (o.complete && p.visit.now + p.inside.now > p.visit.before + p.inside.before)
            improved = true;
        const sentence = [
            `${plural(p.visit.now, 'order', 'orders')} after a visit from an AI assistant (${p.visit.before.toLocaleString('en-GB')} in the 28 days before).`,
            `${plural(p.inside.now, 'order', 'orders')} bought inside an AI assistant (${p.inside.before.toLocaleString('en-GB')} before).`,
            o.complete ? null : 'Your store has more orders than we read at once, so these counts are partial.',
        ].filter(Boolean).join(' ');
        orders = { state: 'compared', visit: p.visit, inside: p.inside, sentence, partial: !o.complete };
    }
    return {
        from: new Date(t - REPORT_PERIOD_MS).toISOString(),
        to: input.now.toISOString(),
        previousFrom: new Date(t - 2 * REPORT_PERIOD_MS).toISOString(),
        caveat: REPORT_CAVEAT,
        changes,
        products,
        questions,
        orders,
        improved,
    };
}
