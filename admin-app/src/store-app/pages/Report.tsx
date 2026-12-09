import { useEffect } from 'react';
import { APP_PATHS, aiVisibilityHref } from '@/lib/shopify-app/app-routes-core';
import type { Report } from '@/lib/shopify-app/report-core';
import { BackLink, ErrorBanner, formatDate, settled, useLoad } from '../kit';
import { SkeletonSection } from '../components/Status';
import { askAfterReport } from '../write-toasts';
import * as UI from '../ui';
const PRINT_CSS = `.rx-part { display: contents; }
@media print {
  .rx-noprint { display: none !important; }
  .rx-part { display: block; break-inside: avoid; page-break-inside: avoid; }
}`;
const LIST_MAX = 10;
export function ReportPage() {
    const load = useLoad<{
        report: Report;
        storeDomain: string;
    }>('report');
    const r = load.data?.report ?? null;
    useEffect(() => {
        if (r)
            askAfterReport(r.improved);
    }, [r]);
    return (<UI.Page heading="Results report" inlineSize="large">
      <style>{PRINT_CSS}</style>
      <div className="rx-noprint">
        <BackLink href={APP_PATHS.settings} label="Settings"/>
      </div>
      <ErrorBanner error={load.error}/>
      {!settled(load) ? <SkeletonSection lines={8} label="Putting the report together"/> : null}
      {r ? (<>
          <div className="rx-part">
            <UI.Section>
              <UI.Stack gap="small-200">
                <UI.Text type="strong">{`${load.data!.storeDomain}: ${formatDate(r.from)} to ${formatDate(r.to)}, against the 28 days before`}</UI.Text>
                <UI.Text color="subdued">{r.caveat}</UI.Text>
                <div className="rx-noprint">
                  <UI.Stack direction="inline">
                    <UI.Button onClick={() => window.print()}>
                      Save as PDF
                    </UI.Button>
                  </UI.Stack>
                </div>
              </UI.Stack>
            </UI.Section>
          </div>

          <div className="rx-part">
            <UI.Section heading="Changes made">
              {r.changes.state === 'unavailable' ? (<UI.Paragraph>Your changes could not be read just now.</UI.Paragraph>) : r.changes.total === 0 ? (<UI.Paragraph>No changes were saved to your store from RankX AI in these 28 days.</UI.Paragraph>) : (<UI.Stack gap="small-200">
                  <UI.Paragraph>{`${r.changes.total.toLocaleString('en-GB')} ${r.changes.total === 1 ? 'change' : 'changes'} saved to your store, not counting any you undid:`}</UI.Paragraph>
                  <UI.UnorderedList>
                    {r.changes.lines.map((l) => (<UI.ListItem key={l}>{l}</UI.ListItem>))}
                  </UI.UnorderedList>
                </UI.Stack>)}
            </UI.Section>
          </div>

          <div className="rx-part">
            <UI.Section heading="Products in AI shopping">
              <UI.Paragraph>{r.products.sentence}</UI.Paragraph>
            </UI.Section>
          </div>

          <div className="rx-part">
            <UI.Section heading="Shopper questions">
              <UI.Stack gap="small-200">
                <UI.Paragraph>{r.questions.sentence}</UI.Paragraph>
                {r.questions.state === 'compared' && r.questions.won.length > 0 ? (<QuestionList heading="Now shown" items={r.questions.won.map((w) => w.question)}/>) : null}
                {r.questions.state === 'compared' && r.questions.lost.length > 0 ? (<QuestionList heading="No longer shown" items={r.questions.lost.map((l) => (l.shownInstead ? `${l.question} (shown instead: ${l.shownInstead})` : l.question))}/>) : null}
              </UI.Stack>
            </UI.Section>
          </div>

          <div className="rx-part">
            <UI.Section heading="AI orders">
              <UI.Stack gap="small-200">
                <UI.Paragraph>{r.orders.sentence}</UI.Paragraph>
                {r.orders.state === 'none' ? (<div className="rx-noprint">
                    <UI.Link href={aiVisibilityHref('orders')}>See your AI orders</UI.Link>
                  </div>) : null}
              </UI.Stack>
            </UI.Section>
          </div>

          <div className="rx-part">
            <UI.Section>
              <UI.Text color="subdued">{r.caveat}</UI.Text>
            </UI.Section>
          </div>
        </>) : null}
    </UI.Page>);
}
function QuestionList({ heading, items }: {
    heading: string;
    items: string[];
}) {
    return (<UI.Stack gap="small-100">
      <UI.Text type="strong">{heading}</UI.Text>
      <UI.UnorderedList>
        {items.slice(0, LIST_MAX).map((q) => (<UI.ListItem key={q}>{q}</UI.ListItem>))}
      </UI.UnorderedList>
      {items.length > LIST_MAX ? <UI.Text color="subdued">{`and ${(items.length - LIST_MAX).toLocaleString('en-GB')} more`}</UI.Text> : null}
    </UI.Stack>);
}
