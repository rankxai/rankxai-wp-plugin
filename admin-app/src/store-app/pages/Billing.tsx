import { creditOutlookSentence, outlookIsWarning } from '@/lib/shopify-app/credit-outlook-core';
import { useState } from 'react';
import { PRICES_IN_USD_NOTE, usdPerMonth } from '@/lib/shopify-app/subscription-copy-core';
import { api } from '../api';
import { host } from '../host';
import { APP_PATHS } from '@/lib/shopify-app/app-routes-core';
import { usePlan, useStore } from '../subscription-context';
import { fmtNumber, fmtCount } from '../format';
import { BackLink, ErrorBanner, PagePrimaryAction, formatDate, useLoad } from '../kit';
import { SkeletonSection } from '../components/Status';
import { PageColumns } from '../components/PageColumns';
import * as UI from '../ui';
const money = usdPerMonth;
interface PlanSchedule {
    frequency: string;
    days: number;
    plans: Array<{
        planCode: string;
        monthlyCredits: number | null;
        fullSchedule: number | null;
        liveMonthlyCredits: number | null;
    }>;
    devStoreCap: number | null;
}
export function BillingPage() {
    const schedule = useLoad<PlanSchedule>('plan/schedule');
    const { plan, error, planPageUrl, reload } = usePlan();
    const topPlanName = plan?.plans.slice().sort((a, b) => (b.priceMonthlyCents ?? 0) - (a.priceMonthlyCents ?? 0))[0]?.name ?? null;
    const onTopPlan = !!plan?.account?.planName && plan.account.planName === topPlanName;
    const { platform, words } = useStore();
    const [retrying, setRetrying] = useState(false);
    if (!plan) {
        return (<UI.Page heading="Plan" inlineSize="large">
        <BackLink href={APP_PATHS.settings} label="Settings"/>
        {error ? (<UI.Stack gap="base">
            <ErrorBanner error={error}/>
            <UI.Stack direction="inline" gap="small-200">
              <UI.Button loading={retrying || undefined} onClick={() => {
                    setRetrying(true);
                    void reload().finally(() => setRetrying(false));
                }}>
                Try again
              </UI.Button>
              {planPageUrl ? <UI.Button onClick={() => host.openPlanPage(planPageUrl)}>Open your plan page</UI.Button> : null}
            </UI.Stack>
          </UI.Stack>) : (<SkeletonSection lines={3} label="Loading your plan"/>)}
      </UI.Page>);
    }
    const action = plan.card.action;
    const open = (url: string) => {
        host.openPlanPage(url);
        if (platform === 'shopify')
            void api('funnel/plan-page', { method: 'POST', keepalive: true });
    };
    const change = action ?? (plan.account?.planPageUrl ? { label: 'Change plan', url: plan.account.planPageUrl } : null);
    const current = plan.plans.find((p) => p.name === plan.account?.planName) ?? null;
    return (<UI.Page heading="Plan" inlineSize="large">
      <BackLink href={APP_PATHS.settings} label="Settings"/>
      {change ? (<PagePrimaryAction onClick={() => open(change.url)}>{change.label}</PagePrimaryAction>) : null}
      
      <PageColumns main={<>
            <UI.Section heading="Credits">
              {plan.credits ? (<UI.Stack gap="small-200">
                  
                  {plan.credits.available === null ? (<UI.Text type="strong">Credits could not be read just now</UI.Text>) : (<UI.Stack direction="inline" gap="small-200" alignItems="baseline">
                      <UI.Heading fontSize="large-300" accessibilityRole="presentation">
                        {fmtNumber(plan.credits.available)}
                      </UI.Heading>
                      <UI.Text color="subdued">{plan.credits.paused ? (plan.credits.available === 1 ? 'credit, paused' : 'credits, paused') : plan.credits.available === 1 ? 'credit available' : 'credits available'}</UI.Text>
                      {plan.credits.low && !plan.credits.paused && plan.card.kind !== 'choose' && plan.card.kind !== 'free' ? <UI.Badge tone="caution">Running low</UI.Badge> : null}
                    </UI.Stack>)}
                  
                  {plan.credits.paused && plan.credits.available !== null ? (<UI.Text color="subdued">
                      {plan.account?.status === 'paused'
                        ? words.billingIssue
                        : 'Credits are spent only while you are on a paid plan.'}
                    </UI.Text>) : null}
                  
                  {plan.credits.monthly ? (<UI.Text>
                      {plan.account?.status === 'trial' ? 'After your free trial, your plan adds ' : 'Your plan adds '}
                      {fmtNumber(plan.credits.monthly)} credits each month
                      {plan.credits.nextCreditDate ? `, next on ${formatDate(plan.credits.nextCreditDate)}` : ''}.
                    </UI.Text>) : null}
                  
                  {plan.credits.outlook && creditOutlookSentence(plan.credits.outlook, formatDate) ? (<UI.Text type={outlookIsWarning(plan.credits.outlook) ? 'strong' : undefined}>{creditOutlookSentence(plan.credits.outlook, formatDate)}</UI.Text>) : null}
                  
                  {plan.credits.asWork.length > 0 && plan.card.kind !== 'choose' && plan.card.kind !== 'free' ? (<UI.UnorderedList>
                      {plan.credits.asWork.map((w) => (<UI.ListItem key={w}>{w}</UI.ListItem>))}
                    </UI.UnorderedList>) : null}
                  
                  {plan.credits.low && !plan.credits.paused && plan.card.kind !== 'choose' && plan.card.kind !== 'free' ? (<UI.Text>{`Running low until ${plan.credits.nextCreditDate ? formatDate(plan.credits.nextCreditDate) : 'your next monthly credits'}.${onTopPlan ? '' : ' A bigger plan adds more each month.'}`}</UI.Text>) : null}
                  {plan.trialNote ? <UI.Text>{plan.trialNote}</UI.Text> : null}
                  {plan.firstCheck && firstCheckRecent(plan.firstCheck.grantedAt) ? (<UI.Text color="subdued">
                      {plan.firstCheck.credits
                        ? `Your first check (${fmtCount(plan.firstCheck.credits, 'credit', 'credits')}) was covered by RankX AI on ${formatDate(plan.firstCheck.grantedAt)}.`
                        : plan.firstCheck.line}
                    </UI.Text>) : null}
                </UI.Stack>) : (<UI.Paragraph>Credits could not be read just now.</UI.Paragraph>)}
            </UI.Section>

            <UI.Section heading="Plans">
              <UI.Table variant="auto">
                <UI.TableHeaderRow>
                  <UI.TableHeader listSlot="primary">Plan</UI.TableHeader>
                  <UI.TableHeader listSlot="secondary">Price</UI.TableHeader>
                  <UI.TableHeader listSlot="labeled">Products monitored</UI.TableHeader>
                  <UI.TableHeader listSlot="labeled">Questions per kind</UI.TableHeader>
                  <UI.TableHeader listSlot="labeled">Credits a month</UI.TableHeader>
                  <UI.TableHeader listSlot="labeled">{schedule.data ? `Every question checked ${schedule.data.frequency} uses` : 'Every question checked uses'}</UI.TableHeader>
                </UI.TableHeaderRow>
                <UI.TableBody>
                  
                  {platform === 'shopify' ? (<UI.TableRow>
                      <UI.TableCell>Free</UI.TableCell>
                      <UI.TableCell>$0</UI.TableCell>
                      <UI.TableCell>None</UI.TableCell>
                      <UI.TableCell>None</UI.TableCell>
                      <UI.TableCell>None</UI.TableCell>
                      <UI.TableCell>Not checked</UI.TableCell>
                    </UI.TableRow>) : null}
                  {plan.plans
                .slice()
                .sort((a, b) => (a.priceMonthlyCents ?? 0) - (b.priceMonthlyCents ?? 0))
                .map((p) => (<UI.TableRow key={p.planCode}>
                        <UI.TableCell>{plan.account?.planName === p.name ? <UI.Stack direction="inline" gap="small-200" alignItems="center"><UI.Text>{p.name}</UI.Text><UI.Badge tone="success">Your plan</UI.Badge></UI.Stack> : p.name}</UI.TableCell>
                        <UI.TableCell>{money(p.priceMonthlyCents)}</UI.TableCell>
                        <UI.TableCell>{p.maxProducts !== null ? fmtNumber(p.maxProducts) : 'Unlimited'}</UI.TableCell>
                        <UI.TableCell>{p.maxQuestions !== null ? fmtNumber(p.maxQuestions) : 'Unlimited'}</UI.TableCell>
                        <UI.TableCell>{scheduleCell(schedule.data, p.planCode, 'monthlyCredits')}</UI.TableCell>
                        <UI.TableCell>{scheduleCell(schedule.data, p.planCode, 'fullSchedule')}</UI.TableCell>
                      </UI.TableRow>))}
                </UI.TableBody>
              </UI.Table>
              
              <UI.Stack gap="small-200">
                {platform === 'shopify' ? <UI.Text color="subdued">{PRICES_IN_USD_NOTE}</UI.Text> : null}
                {schedule.data?.devStoreCap ? (<UI.Text color="subdued">
                    {`This is a development store, so each plan adds at most ${fmtCount(schedule.data.devStoreCap, 'credit', 'credits')} a month here. On a live store a plan adds its full allowance: ${plan.plans
                    .slice()
                    .sort((a, b) => (a.priceMonthlyCents ?? 0) - (b.priceMonthlyCents ?? 0))
                    .map((p) => {
                    const live = schedule.data?.plans.find((r) => r.planCode === p.planCode)?.liveMonthlyCredits;
                    return live ? `${p.name} ${fmtNumber(live)}` : null;
                })
                    .filter(Boolean)
                    .join(', ')}.`}
                  </UI.Text>) : null}
                <UI.Text color="subdued">
                  {platform === 'shopify'
                ? 'Free checks your products for what AI shopping needs and fixes them, one at a time or many at once. Paid plans also monitor products and track AI Shopping and AI answer questions (the limit applies to each kind), and include every feature. Checking uses credits; how often is your choice in Settings, and checking less often uses fewer. '
                : 'Plans differ in how many products RankX AI monitors and how many AI Shopping and AI answer questions it tracks (the limit applies to each kind). '}
                  {words.billing}
                </UI.Text>
              </UI.Stack>
            </UI.Section>
          </>} side={<>
            <UI.Section heading={plan.card.title}>
              <UI.Paragraph>{plan.card.body.replace('{date}', formatDate(plan.card.date))}</UI.Paragraph>
            </UI.Section>

            <UI.Section heading="What you are using">
              <UI.Stack gap="small-200">
                <UsageLine label="Products monitored" used={plan.usage.products} max={current?.maxProducts ?? null}/>
                <UsageLine label="AI Shopping questions" used={plan.usage.shoppingQuestions} max={current?.maxQuestions ?? null}/>
                <UsageLine label="AI answer questions" used={plan.usage.brandQuestions} max={current?.maxQuestions ?? null}/>
                {[plan.locks.products, plan.locks.shoppingQuestions, plan.locks.brandQuestions].filter(Boolean).map((l, i) => (<UI.Text key={i} color="subdued">
                    {l!.reason}
                  </UI.Text>))}
              </UI.Stack>
            </UI.Section>
          </>}/>
    </UI.Page>);
}
function UsageLine({ label, used, max }: {
    label: string;
    used: number;
    max: number | null;
}) {
    return (<UI.Stack gap="small-100">
      <UI.Stack direction="inline" justifyContent="space-between" gap="small-200">
        <UI.Text>{label}</UI.Text>
        <UI.Text color="subdued">{max !== null ? `${fmtNumber(used)} of ${fmtNumber(max)}` : fmtNumber(used)}</UI.Text>
      </UI.Stack>
      {max !== null && max > 0 ? <UI.Progress value={Math.min(used, max)} max={max} accessibilityLabel={`${label}: ${used} of ${max}`}/> : null}
    </UI.Stack>);
}
function firstCheckRecent(grantedAt: string): boolean {
    const t = Date.parse(grantedAt);
    return Number.isFinite(t) && Date.now() - t < 30 * 24 * 60 * 60 * 1000;
}
function scheduleCell(s: PlanSchedule | null, planCode: string, field: 'monthlyCredits' | 'fullSchedule'): string {
    const row = s?.plans.find((p) => p.planCode === planCode);
    const n = row?.[field] ?? null;
    if (n === null)
        return '–';
    return field === 'fullSchedule' ? `About ${fmtCount(n, 'credit', 'credits')}` : fmtCount(n, 'credit', 'credits');
}
