export const SUPPORT_INBOX = 'support@rankxai.com';
export const HELP_MESSAGE_MAX = 2000;
export const HELP_PER_HOUR = 5;
const EMAIL_MAX = 254;
const PAGE_MAX = 200;
const ADDRESS_RE = /^[^\s@,;<>"]+@[^\s@,;<>".]+\.[^\s@,;<>"]+$/;
const REFERENCE_RE = /^[0-9a-f]{6,32}$/;
export interface HelpMessage {
    email: string;
    message: string;
    reference: string | null;
    page: string | null;
}
export type HelpRead = {
    ok: true;
    value: HelpMessage;
} | {
    ok: false;
    field: 'email' | 'message';
    message: string;
};
function clean(text: string): string {
    return text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
}
export function readHelpMessage(body: Record<string, unknown>): HelpRead {
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    if (!email || email.length > EMAIL_MAX || !ADDRESS_RE.test(email))
        return { ok: false, field: 'email', message: 'Enter an email address we can reply to.' };
    const message = typeof body.message === 'string' ? clean(body.message).trim() : '';
    if (!message)
        return { ok: false, field: 'message', message: 'Tell us what happened.' };
    if (message.length > HELP_MESSAGE_MAX)
        return { ok: false, field: 'message', message: `Keep it to ${HELP_MESSAGE_MAX.toLocaleString('en-GB')} characters.` };
    const ref = typeof body.reference === 'string' ? body.reference.trim().toLowerCase() : '';
    const page = typeof body.page === 'string' ? body.page.trim() : '';
    return {
        ok: true,
        value: {
            email,
            message,
            reference: REFERENCE_RE.test(ref) ? ref : null,
            page: page.startsWith('/shopify') && page.length <= PAGE_MAX && !/[\s<>"]/.test(page) ? page : null,
        },
    };
}
export interface HelpContext {
    storeName: string | null;
    storeDomain: string;
    planName: string | null;
    planStatus: string | null;
    devStore: boolean;
    requestId: string;
    build: string | null;
}
export function helpEmail(m: HelpMessage, c: HelpContext): {
    subject: string;
    text: string;
} {
    const one = (s: string) => s.replace(/[\r\n]+/g, ' ').trim();
    const lines = [
        'A merchant wrote from the RankX AI app in their store admin. Reply to this email to answer them.',
        '',
        `Store: ${one(c.storeName ?? c.storeDomain)} (${c.storeDomain})${c.devStore ? ', a development store' : ''}`,
        `Plan: ${c.planName ? one(c.planName) : 'none'}${c.planStatus ? ` (${c.planStatus})` : ''}`,
        `Page: ${m.page ?? 'not given'}`,
        `Error reference: ${m.reference ?? 'none'}`,
        `Request: ${c.requestId}`,
        `App build: ${c.build ?? 'unknown'}`,
        `Reply to: ${m.email}`,
        '',
        'Their message:',
        '',
        m.message,
    ];
    return { subject: one(`Help request from ${c.storeDomain}`).slice(0, 200), text: lines.join('\n') };
}
export function referenceIn(message: string): string | null {
    const m = /Reference: ([0-9a-f]{6,32})\.\s*$/.exec(message);
    return m ? m[1]! : null;
}
export function helpHref(base: string, reference: string | null, from: string | null): string {
    const q = new URLSearchParams();
    if (reference)
        q.set('ref', reference);
    if (from)
        q.set('from', from);
    const s = q.toString();
    return s ? `${base}?${s}` : base;
}
