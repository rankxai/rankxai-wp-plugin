export type CreditOutlook = {
    kind: 'covers';
    nextCreditDate: string;
} | {
    kind: 'runs_out';
    runsOutOn: string;
    daysBefore: number;
    nextCreditDate: string;
} | {
    kind: 'empty';
    nextCreditDate: string;
} | {
    kind: 'unknown';
};
const DAY_MS = 86400000;
export interface CreditOutlookInput {
    available: number | null;
    perMonth: number | null;
    nextCreditDate: string | null;
    spendable: boolean;
    now: Date;
    runs?: readonly ScheduledRun[];
}
export interface ScheduledRun {
    firstAt: string;
    everyDays: number;
    cost: number;
}
export function creditOutlook(i: CreditOutlookInput): CreditOutlook {
    if (!i.spendable || i.available === null || i.perMonth === null || !i.nextCreditDate)
        return { kind: 'unknown' };
    const next = Date.parse(i.nextCreditDate);
    const now = i.now.getTime();
    if (!Number.isFinite(next) || next <= now || !Number.isFinite(i.available) || !Number.isFinite(i.perMonth))
        return { kind: 'unknown' };
    const nextCreditDate = new Date(next).toISOString();
    if (i.perMonth <= 0)
        return { kind: 'covers', nextCreditDate };
    if (i.available <= 0)
        return { kind: 'empty', nextCreditDate };
    if (i.runs)
        return outlookFromRuns(i.runs, i.available, now, next, nextCreditDate);
    const perDay = i.perMonth / 30;
    const runsOut = now + (i.available / perDay) * DAY_MS;
    if (runsOut >= next)
        return { kind: 'covers', nextCreditDate };
    return { kind: 'runs_out', runsOutOn: new Date(runsOut).toISOString(), daysBefore: Math.max(1, Math.ceil((next - runsOut) / DAY_MS)), nextCreditDate };
}
function outlookFromRuns(runs: readonly ScheduledRun[], available: number, now: number, next: number, nextCreditDate: string): CreditOutlook {
    const events: Array<{
        at: number;
        cost: number;
    }> = [];
    for (const r of runs) {
        const first = Date.parse(r.firstAt);
        if (!Number.isFinite(first) || !(r.everyDays > 0) || !(r.cost > 0))
            continue;
        for (let at = Math.max(first, now); at < next && events.length < 1000; at += r.everyDays * DAY_MS)
            events.push({ at, cost: r.cost });
    }
    events.sort((a, b) => a.at - b.at);
    let left = available;
    for (const e of events) {
        if (e.cost > left) {
            return { kind: 'runs_out', runsOutOn: new Date(e.at).toISOString(), daysBefore: Math.max(1, Math.ceil((next - e.at) / DAY_MS)), nextCreditDate };
        }
        left -= e.cost;
    }
    return { kind: 'covers', nextCreditDate };
}
export function creditOutlookSentence(o: CreditOutlook, fmtDate: (iso: string) => string): string | null {
    switch (o.kind) {
        case 'covers':
            return `At your check schedule, your credits last until more arrive on ${fmtDate(o.nextCreditDate)}.`;
        case 'runs_out':
            return `At your check schedule, your credits run out around ${fmtDate(o.runsOutOn)}, ${o.daysBefore === 1 ? '1 day' : `${o.daysBefore} days`} before more arrive on ${fmtDate(o.nextCreditDate)}. Scheduled checks wait until then.`;
        case 'empty':
            return `Your credits have run out, so scheduled checks wait until more arrive on ${fmtDate(o.nextCreditDate)}.`;
        case 'unknown':
            return null;
    }
}
export function outlookIsWarning(o: CreditOutlook): boolean {
    return o.kind === 'runs_out' || o.kind === 'empty';
}
export function effectiveDays(chosen: number, floorDays: number): number {
    return Math.max(chosen, floorDays);
}
export function outlookNextCreditDate(wallet: {
    plan: {
        renewalDate: string | null;
    };
    trial: {
        status: string;
        end: string | null;
    } | null;
} | null): string | null {
    if (!wallet)
        return null;
    if (wallet.plan.renewalDate)
        return wallet.plan.renewalDate;
    return wallet.trial?.status === 'trial' ? wallet.trial.end : null;
}
export function outlookMayShow(account: {
    cancelAtPeriodEnd: boolean;
    scheduledFree: boolean;
} | null, cardKind: string | null): boolean {
    if (!account || account.cancelAtPeriodEnd || account.scheduledFree)
        return false;
    return cardKind === 'trial' || cardKind === 'active';
}
