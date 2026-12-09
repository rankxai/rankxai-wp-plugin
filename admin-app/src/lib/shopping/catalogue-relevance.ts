const STOP = new Set([
    'a', 'an', 'and', 'any', 'are', 'as', 'at', 'be', 'best', 'buy', 'by', 'can', 'do', 'does', 'for', 'from', 'get', 'good',
    'great', 'have', 'how', 'i', 'if', 'in', 'is', 'it', 'its', 'me', 'most', 'my', 'need', 'new', 'of', 'on', 'one', 'or',
    'should', 'so', 'some', 'than', 'that', 'the', 'their', 'there', 'these', 'this', 'to', 'top', 'under', 'up', 'use', 'vs',
    'want', 'what', 'when', 'where', 'which', 'who', 'why', 'will', 'with', 'worth', 'would', 'you', 'your',
]);
export function meaningWords(text: string): string[] {
    return [...new Set(text
            .toLowerCase()
            .normalize('NFD')
            .replace(/\p{M}/gu, '')
            .split(/[^\p{L}\p{N}]+/u)
            .filter((w) => w.length > 1 && !/^\d+$/.test(w) && !STOP.has(w))
            .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)))];
}
export function categoryLeaf(category: string | null | undefined): string | null {
    if (!category)
        return null;
    const parts = category.split('>').map((p) => p.trim()).filter(Boolean);
    return parts.length > 0 ? parts[parts.length - 1]! : null;
}
export function catalogueVocabulary(items: ReadonlyArray<{
    title: string | null;
    category?: string | null;
}>): Set<string> {
    const out = new Set<string>();
    for (const i of items) {
        for (const w of meaningWords(i.title ?? ''))
            out.add(w);
        const leaf = categoryLeaf(i.category);
        if (leaf)
            for (const w of meaningWords(leaf))
                out.add(w);
    }
    return out;
}
export function relatesToCatalogue(text: string, vocabulary: ReadonlySet<string>): boolean {
    if (vocabulary.size === 0)
        return true;
    return meaningWords(text).some((w) => vocabulary.has(w));
}
