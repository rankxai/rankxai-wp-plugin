export const BULK_UPGRADE_MAX = 20;
export const BULK_UPGRADE_DEADLINE_MS = 60000;
export const BULK_ALT_MAX = 20;
export const BULK_NOTES_MAX = 1500;
export type BulkWrite = 'description' | 'alt';
export function bulkWriteFor(code: string): BulkWrite | null {
    if (code === 'description_short')
        return 'description';
    if (code === 'alt_text_missing')
        return 'alt';
    return null;
}
export type BulkItemOutcome = {
    kind: 'started';
    upgradeId: string;
} | {
    kind: 'existing';
    upgradeId: string;
} | {
    kind: 'nothing_to_fix';
} | {
    kind: 'not_found';
} | {
    kind: 'failed';
    message: string;
};
export interface BulkStartSummary {
    started: number;
    existing: number;
    nothingToFix: number;
    notFound: number;
    failed: number;
    notStarted: number;
    stoppedBy: 'credits' | 'time' | null;
    upgradeIds: string[];
}
export function summariseBulkStart(outcomes: readonly BulkItemOutcome[], asked: number, stoppedBy: 'credits' | 'time' | null): BulkStartSummary {
    const count = (k: BulkItemOutcome['kind']) => outcomes.filter((o) => o.kind === k).length;
    return {
        started: count('started'),
        existing: count('existing'),
        nothingToFix: count('nothing_to_fix'),
        notFound: count('not_found'),
        failed: count('failed'),
        notStarted: Math.max(0, asked - outcomes.length),
        stoppedBy,
        upgradeIds: outcomes.flatMap((o) => (o.kind === 'started' || o.kind === 'existing' ? [o.upgradeId] : [])),
    };
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export function bulkStartSentence(s: BulkStartSummary): string {
    const parts: string[] = [];
    const writing = s.started + s.existing;
    parts.push(writing === 0
        ? 'No description was started.'
        : `Writing ${plural(writing, 'description', 'descriptions')}${s.existing ? ` (${s.existing} already being written)` : ''}. Each takes about 15 seconds. Review them in SEO › Content, then apply them; nothing changes on your store until you do.`);
    if (s.nothingToFix)
        parts.push(`${plural(s.nothingToFix, 'product needs', 'products need')} nothing an upgrade would fix, so ${s.nothingToFix === 1 ? 'it was' : 'they were'} skipped and not charged.`);
    if (s.notFound)
        parts.push(`${plural(s.notFound, 'product is', 'products are')} no longer in your store.`);
    if (s.failed)
        parts.push(`${plural(s.failed, 'product', 'products')} could not be started just now and ${s.failed === 1 ? 'was' : 'were'} not charged.`);
    if (s.notStarted) {
        parts.push(s.stoppedBy === 'credits'
            ? `${plural(s.notStarted, 'product was', 'products were')} not started because your credits ran out. Nothing was charged for ${s.notStarted === 1 ? 'it' : 'them'}.`
            : `${plural(s.notStarted, 'product was', 'products were')} not started in time. Select ${s.notStarted === 1 ? 'it' : 'them'} again to continue.`);
    }
    return parts.join(' ');
}
export function bulkCost(count: number, price: number | null): number | null {
    return price === null ? null : count * price;
}
export interface AltTarget {
    productId: string;
    productTitle: string | null;
    fileId: string;
    url: string | null;
    currentAlt: string | null;
}
export function pickAltTargets(products: ReadonlyArray<{
    productId: string;
    title: string | null;
    images: ReadonlyArray<{
        fileId: string;
        url: string | null;
        alt: string | null;
        issues: ReadonlyArray<{
            code: string;
        }>;
    }>;
}>, max = BULK_ALT_MAX): {
    targets: AltTarget[];
    more: number;
} {
    const all: AltTarget[] = [];
    for (const p of products) {
        for (const img of p.images) {
            if (img.issues.some((i) => i.code.startsWith('alt_')))
                all.push({ productId: p.productId, productTitle: p.title, fileId: img.fileId, url: img.url, currentAlt: img.alt });
        }
    }
    return { targets: all.slice(0, max), more: Math.max(0, all.length - max) };
}
