export const WON_LOST_MIN_DRAWS = 2;
export const WEEK_MS = 7 * 24 * 3600000;
export interface WlCheck {
    id: string;
    promptId: string;
    checkedAt: string;
    carouselPresent: boolean | null;
}
export interface WlCard {
    checkId: string;
    seller: string | null;
    title: string;
    position: number | null;
    isAd: boolean;
    isOwnStore: boolean;
}
export interface WonLost {
    won: Array<{
        promptId: string;
        question: string;
        shownIn: number;
        draws: number;
    }>;
    lost: Array<{
        promptId: string;
        question: string;
        draws: number;
        shownInstead: string | null;
    }>;
    compared: number;
}
export function buildWonLost(input: {
    now: Date;
    questions: ReadonlyMap<string, string>;
    checks: readonly WlCheck[];
    cards: readonly WlCard[];
    periodMs?: number;
}): WonLost {
    const nowMs = input.now.getTime();
    const period = input.periodMs ?? WEEK_MS;
    const cardsBy = new Map<string, WlCard[]>();
    for (const c of input.cards)
        if (!c.isAd)
            (cardsBy.get(c.checkId) ?? cardsBy.set(c.checkId, []).get(c.checkId)!).push(c);
    const week = (c: WlCheck): 'this' | 'last' | null => {
        const age = nowMs - Date.parse(c.checkedAt);
        return age >= 0 && age < period ? 'this' : age >= period && age < 2 * period ? 'last' : null;
    };
    type Tally = {
        draws: number;
        shown: number;
        firsts: Map<string, number>;
    };
    const blank = (): Tally => ({ draws: 0, shown: 0, firsts: new Map() });
    const per = new Map<string, {
        this: Tally;
        last: Tally;
    }>();
    for (const c of input.checks) {
        const w = week(c);
        if (!w || c.carouselPresent !== true || !input.questions.has(c.promptId))
            continue;
        const t = (per.get(c.promptId) ?? per.set(c.promptId, { this: blank(), last: blank() }).get(c.promptId)!)[w];
        const cards = cardsBy.get(c.id) ?? [];
        t.draws++;
        if (cards.some((x) => x.isOwnStore))
            t.shown++;
        const first = [...cards].filter((x) => !x.isOwnStore).sort((a, b) => (a.position ?? 99) - (b.position ?? 99))[0];
        const name = first?.seller?.trim();
        if (name)
            t.firsts.set(name, (t.firsts.get(name) ?? 0) + 1);
    }
    const out: WonLost = { won: [], lost: [], compared: 0 };
    for (const [promptId, t] of per) {
        const question = input.questions.get(promptId)!;
        if (t.this.draws >= WON_LOST_MIN_DRAWS && t.last.draws >= WON_LOST_MIN_DRAWS)
            out.compared++;
        if (t.this.shown > 0 && t.last.shown === 0 && t.last.draws >= WON_LOST_MIN_DRAWS) {
            out.won.push({ promptId, question, shownIn: t.this.shown, draws: t.this.draws });
        }
        else if (t.last.shown > 0 && t.this.shown === 0 && t.this.draws >= WON_LOST_MIN_DRAWS) {
            const top = [...t.this.firsts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
            out.lost.push({ promptId, question, draws: t.this.draws, shownInstead: top ? top[0] : null });
        }
    }
    out.won.sort((a, b) => a.question.localeCompare(b.question));
    out.lost.sort((a, b) => a.question.localeCompare(b.question));
    return out;
}
export function wonLostLines(w: WonLost, max = 5): string[] {
    if (w.won.length === 0 && w.lost.length === 0)
        return [];
    const lines: string[] = [];
    for (const x of w.won.slice(0, max))
        lines.push(`Shown again: "${x.question}" (in ${x.shownIn} of ${x.draws} answers this week, none last week).`);
    for (const x of w.lost.slice(0, max)) {
        lines.push(`Not shown this week: "${x.question}" (0 of ${x.draws} answers, shown last week).${x.shownInstead ? ` ${x.shownInstead} was shown first most often.` : ''}`);
    }
    const rest = Math.max(0, w.won.length - max) + Math.max(0, w.lost.length - max);
    if (rest)
        lines.push(`${rest} more in the app.`);
    return lines;
}
