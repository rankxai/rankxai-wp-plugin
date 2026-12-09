import { useState } from 'react';
import { APP_PATHS } from '@/lib/shopify-app/app-routes-core';
import { HELP_MESSAGE_MAX, referenceIn } from '@/lib/shopify-app/help-core';
import { api } from '../api';
import { BackLink, ErrorBanner, act, fieldError, settled, useLoad, usePageError } from '../kit';
import { SkeletonSection } from '../components/Status';
import { SUPPORT_EMAIL } from './support-email';
import * as UI from '../ui';
const ANSWERS: ReadonlyArray<{
    q: string;
    a: string;
    link?: {
        href: string;
        label: string;
    };
}> = [
    {
        q: 'What does a credit buy?',
        a: 'Credits pay for work done with AI: checking a shopper question on an AI assistant, or writing a description, an article or an image. Saving a fix to your store is free, and every button that uses credits shows its price before you press it.',
        link: { href: APP_PATHS.plan, label: 'See your credits and plan' },
    },
    {
        q: 'Why is a product not shown in AI shopping?',
        a: 'Products lists what stops each product from being shown, such as a store password, a product that is not published, or a missing category, with the fix for each.',
        link: { href: APP_PATHS.products, label: 'Open Products' },
    },
    {
        q: 'Can I undo a change?',
        a: 'Settings › Changes lists every change RankX AI made to your store, with Undo to put back what was there before.',
        link: { href: APP_PATHS.changes, label: 'Open Changes' },
    },
    {
        q: 'How often are my questions checked?',
        a: 'As often as you choose in Settings, under "How often we check your questions". Each check uses credits, so checking less often uses fewer.',
        link: { href: APP_PATHS.settings, label: 'Open Settings' },
    },
    {
        q: 'How do I change or cancel my plan?',
        a: 'Open your plan page and choose another plan or the Free plan, or uninstall the app. Billing stops when the plan ends.',
        link: { href: APP_PATHS.plan, label: 'Open your plan' },
    },
];
export function HelpPage({ reference, from }: {
    reference: string | null;
    from: string | null;
}) {
    const help = useLoad<{
        email: string | null;
        supportEmail: string;
    }>('help');
    return (<UI.Page heading="Help" inlineSize="large">
      <BackLink href={APP_PATHS.settings} label="Settings"/>
      <UI.Section heading="Common questions">
        <UI.Stack gap="base">
          {ANSWERS.map((x) => (<UI.Stack key={x.q} gap="small-200">
              <UI.Text type="strong">{x.q}</UI.Text>
              <UI.Text>{x.a}</UI.Text>
              {x.link ? <UI.Link href={x.link.href}>{x.link.label}</UI.Link> : null}
            </UI.Stack>))}
        </UI.Stack>
      </UI.Section>
      {!settled(help) ? (<SkeletonSection lines={5} label="Loading the message form"/>) : (<ContactForm initialEmail={help.data?.email ?? ''} reference={reference} from={from}/>)}
    </UI.Page>);
}
function ContactForm({ initialEmail, reference, from }: {
    initialEmail: string;
    reference: string | null;
    from: string | null;
}) {
    const [email, setEmail] = useState(initialEmail);
    const [message, setMessage] = useState('');
    const [ref, setRef] = useState(reference ?? '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = usePageError();
    const [sentTo, setSentTo] = useState<string | null>(null);
    async function send() {
        setSentTo(null);
        const r = await act(() => api<{
            sent: boolean;
            replyTo: string;
        }>('help/message', { method: 'POST', body: { email, message, reference: ref, page: from } }), setBusy, setError);
        if (r.ok && r.data?.sent) {
            setSentTo(r.data.replyTo);
            setMessage('');
        }
        else if (!r.ok && r.error && !ref) {
            const failed = referenceIn(r.error);
            if (failed)
                setRef(failed);
        }
    }
    return (<UI.Section heading="Write to us">
      <UI.Stack gap="base">
        <ErrorBanner error={error} onDismiss={error ? () => setError(null) : undefined}/>
        {sentTo ? (<UI.Stack direction="inline" gap="small-200" alignItems="center">
            <UI.Badge tone="success">Sent</UI.Badge>
            <UI.Text>{`We reply to ${sentTo}.`}</UI.Text>
          </UI.Stack>) : (<UI.Text color="subdued">{`Your message goes to ${SUPPORT_EMAIL} with your store’s name, your plan and the page you were on, so we can look at the right thing.`}</UI.Text>)}
        <UI.TextField label="Your email" value={email} maxLength={254} error={fieldError(error, 'email')} onInput={(e) => setEmail(e.currentTarget.value)}/>
        <UI.TextArea label="What happened?" value={message} rows={6} maxLength={HELP_MESSAGE_MAX} placeholder="What you were doing, and what you saw" error={fieldError(error, 'message')} onInput={(e) => setMessage(e.currentTarget.value)}/>
        <UI.TextField label="Error reference (optional)" value={ref} maxLength={32} details="Shown at the end of an error message, for example 3fa9c01b2d4e." onInput={(e) => setRef(e.currentTarget.value)}/>
        <UI.Stack direction="inline">
          <UI.Button variant="primary" loading={busy || undefined} disabled={busy || !message.trim() || !email.trim() || undefined} onClick={() => void send()}>
            Send message
          </UI.Button>
        </UI.Stack>
      </UI.Stack>
    </UI.Section>);
}
