import { useState } from 'react';
import { searchHref } from '@/lib/shopify-app/app-routes-core';
import { productNum } from '@/lib/shopify-app/product-view-core';
import { BULK_ALT_MAX, BULK_NOTES_MAX, BULK_UPGRADE_MAX, bulkCost, bulkStartSentence, pickAltTargets, type AltTarget, type BulkStartSummary, } from '@/lib/shopify-app/bulk-content-core';
import { api, toastSuccess } from '../api';
import { usePlan } from '../subscription-context';
import { fmtCount, fmtNumber } from '../format';
import { PricedButton, act, type PageError } from '../kit';
import { BatchProgress, useBatch } from './BatchProgress';
import * as UI from '../ui';
interface Chosen {
    productId: string;
    title: string | null;
}
export function DescriptionBulk({ chosen, offer, setError, onStarted }: {
    chosen: Chosen[];
    offer: {
        price: number | null;
        hasPlan: boolean | null;
    };
    setError: (e: PageError | null) => void;
    onStarted: () => void;
}) {
    const { plan, ready: planReady, reload: reloadPlan } = usePlan();
    const [notes, setNotes] = useState('');
    const [busy, setBusy] = useState(false);
    const [summary, setSummary] = useState<BulkStartSummary | null>(null);
    const nums = chosen.map((p) => productNum(p.productId)).filter((n): n is string => !!n);
    const tooMany = nums.length > BULK_UPGRADE_MAX;
    async function start() {
        if (nums.length === 0 || tooMany)
            return;
        const r = await act(() => api<{
            summary: BulkStartSummary;
        }>('content/upgrades/bulk', { method: 'POST', body: { type: 'product', nums, ownerNotes: notes.trim() || null } }), setBusy, setError);
        void reloadPlan();
        if (r.ok && r.data) {
            setSummary(r.data.summary);
            onStarted();
        }
    }
    return planReady ? (<UI.Stack gap="small-300">
      <UI.Text type="strong">Write descriptions with AI</UI.Text>
      <UI.Text color="subdued">
        Each description is written from the product’s own details and your store’s facts. You review every one before it
        is saved, and you can undo them all together.
      </UI.Text>
      <UI.TextArea label="How should they read? (optional)" details="Written once and used for every product in this run, so the descriptions read the same way." value={notes} rows={2} maxLength={BULK_NOTES_MAX} placeholder="Friendly and plain. Mention the material and care. No exclamation marks." onInput={(e) => setNotes(e.currentTarget.value)}/>
      <UI.Stack direction="inline">
        
        {nums.length === 0 || tooMany ? (<UI.Button variant="primary" disabled>
            Write descriptions
          </UI.Button>) : (<PricedButton writesText variant="primary" label={`Write ${fmtCount(nums.length, 'description', 'descriptions')}`} credits={offer.hasPlan === null ? null : bulkCost(nums.length, offer.price)} lock={plan?.locks.access ?? null} busy={busy} onClick={() => void start()}/>)}
      </UI.Stack>
      {nums.length === 0 ? <UI.Text color="subdued">Select the products to write descriptions for.</UI.Text> : null}
      {tooMany ? <UI.Text color="subdued">{`One run writes up to ${fmtNumber(BULK_UPGRADE_MAX)} descriptions. Select fewer, then do the rest.`}</UI.Text> : null}
      {offer.price !== null && nums.length > 0 && !tooMany ? (<UI.Text color="subdued">{`${fmtNumber(offer.price)} credits a product. A product that needs nothing is skipped and not charged.`}</UI.Text>) : null}
      {summary ? (<UI.Banner tone={summary.started + summary.existing > 0 ? 'info' : 'warning'}>
          <UI.Stack gap="small-200">
            <UI.Text>{bulkStartSentence(summary)}</UI.Text>
            {summary.started + summary.existing > 0 ? <UI.Link href={searchHref('content')}>Review them in SEO › Content</UI.Link> : null}
          </UI.Stack>
        </UI.Banner>) : null}
    </UI.Stack>) : null;
}
interface ImagesRead {
    images: Array<{
        fileId: string;
        url: string | null;
        alt: string | null;
        issues: Array<{
            code: string;
        }>;
    }>;
    prices: {
        writeAlt: number | null;
    };
}
type Row = AltTarget & {
    text: string;
    written: boolean;
};
const savable = (rows: Row[]) => rows.filter((r) => r.text.trim() && r.text.trim() !== (r.currentAlt ?? '').trim());
export function AltBulk({ chosen, setError, onChanged }: {
    chosen: Chosen[];
    setError: (e: PageError | null) => void;
    onChanged: () => void;
}) {
    const { plan, ready: planReady, reload: reloadPlan } = usePlan();
    const [phase, setPhase] = useState<'idle' | 'reading' | 'found' | 'writing' | 'review'>('idle');
    const [rows, setRows] = useState<Row[]>([]);
    const [more, setMore] = useState(0);
    const [unread, setUnread] = useState(0);
    const [price, setPrice] = useState<number | null>(null);
    const [progress, setProgress] = useState(0);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const batch = useBatch((_s, kind) => {
        setSaved(kind === 'apply');
        onChanged();
    });
    async function find() {
        setPhase('reading');
        setError(null);
        const read: Array<{
            productId: string;
            title: string | null;
            images: ImagesRead['images'];
        }> = [];
        let failed = 0;
        let p: number | null = null;
        for (const c of chosen) {
            const r = await api<ImagesRead>(`catalogue/images?productId=${encodeURIComponent(c.productId)}`);
            if (r.ok && r.data) {
                read.push({ productId: c.productId, title: c.title, images: r.data.images });
                p ??= r.data.prices.writeAlt;
            }
            else
                failed++;
        }
        const picked = pickAltTargets(read);
        setRows(picked.targets.map((t) => ({ ...t, text: t.currentAlt ?? '', written: false })));
        setMore(picked.more);
        setUnread(failed);
        setPrice(p);
        setPhase('found');
    }
    async function write() {
        setPhase('writing');
        setProgress(0);
        for (let i = 0; i < rows.length; i++) {
            const row = rows[i]!;
            if (row.written)
                continue;
            const r = await act(() => api<{
                suggestion: string;
            }>('fixes/image/alt-suggest', { method: 'POST', body: { fileId: row.fileId, productId: row.productId } }), () => undefined, setError);
            if (!r.ok || !r.data)
                break;
            const text = r.data.suggestion;
            setRows((all) => all.map((x, j) => (j === i ? { ...x, text, written: true } : x)));
            setProgress(i + 1);
        }
        void reloadPlan();
        setPhase('review');
    }
    async function saveAll() {
        const items = savable(rows).map((r) => ({
            kind: 'alt_text', fileId: r.fileId, alt: r.text.trim(), expectAlt: r.currentAlt, label: r.productTitle ?? 'a product',
        }));
        if (items.length === 0)
            return;
        const r = await act(() => api('fixes/apply', { method: 'POST', body: { items } }), setSaving, setError);
        if (r.ok && batch.begin(r.data, 'apply'))
            toastSuccess('Saving');
    }
    if (chosen.length === 0)
        return <UI.Text color="subdued">Select products to write their images’ alt text together.</UI.Text>;
    const toWrite = rows.filter((r) => !r.written).length;
    return (<UI.Stack gap="small-300">
      <UI.Text type="strong">Write alt text for the selected products’ images</UI.Text>
      {phase === 'idle' || phase === 'reading' ? (<UI.Stack direction="inline">
          <UI.Button loading={phase === 'reading' || undefined} onClick={() => void find()}>
            {`Find the images in ${fmtCount(chosen.length, 'product', 'products')}`}
          </UI.Button>
        </UI.Stack>) : null}
      {phase !== 'idle' && phase !== 'reading' ? (<UI.Stack gap="small-200">
          <UI.Text color="subdued">
            {rows.length === 0
                ? 'None of these products’ images needs alt text now.'
                : `${fmtCount(rows.length, 'image needs', 'images need')} alt text.${more ? ` ${fmtCount(more, 'more waits', 'more wait')} for the next run (up to ${BULK_ALT_MAX} at a time).` : ''}`}
            {unread ? ` The images of ${fmtCount(unread, 'product', 'products')} could not be read just now.` : ''}
          </UI.Text>
          {phase === 'found' && rows.length > 0 && planReady ? (<UI.Stack direction="inline">
              <PricedButton writesText variant="primary" label={`Write ${fmtCount(toWrite, 'alt text', 'alt texts')} with AI`} credits={bulkCost(toWrite, price)} lock={plan?.locks.access ?? null} busy={false} onClick={() => void write()}/>
            </UI.Stack>) : null}
          {phase === 'writing' ? <UI.Progress value={progress} max={rows.length} accessibilityLabel={`${progress} of ${rows.length} written`}/> : null}
          {rows.length > 0 && (phase === 'review' || phase === 'writing') ? (<UI.Stack gap="base">
              <UI.Table variant="auto">
                <UI.TableHeaderRow>
                  <UI.TableHeader listSlot="primary">Image</UI.TableHeader>
                  <UI.TableHeader listSlot="secondary">Alt text</UI.TableHeader>
                </UI.TableHeaderRow>
                <UI.TableBody>
                  {rows.map((r, i) => (<UI.TableRow key={r.fileId}>
                      <UI.TableCell>
                        <UI.Stack direction="inline" gap="small-200" alignItems="center">
                          {r.url ? <UI.Thumbnail src={r.url} alt={r.currentAlt ?? ''} size="small"/> : <UI.Thumbnail alt="" size="small"/>}
                          <UI.Text>{r.productTitle ?? 'A product'}</UI.Text>
                        </UI.Stack>
                      </UI.TableCell>
                      <UI.TableCell>
                        <UI.TextField label={`Alt text for image ${i + 1}`} labelAccessibilityVisibility="exclusive" value={r.text} maxLength={512} placeholder={r.written ? '' : 'Not written yet'} onInput={(e) => { const v = e.currentTarget.value; setRows((all) => all.map((x, j) => (j === i ? { ...x, text: v } : x))); }}/>
                      </UI.TableCell>
                    </UI.TableRow>))}
                </UI.TableBody>
              </UI.Table>
              {phase === 'review' && !saved ? (<UI.Stack direction="inline" gap="base" alignItems="center">
                  <UI.Button variant="primary" disabled={savable(rows).length === 0 || saving || batch.state?.status === 'running' || undefined} loading={saving || undefined} onClick={() => void saveAll()}>
                    {`Save all (${fmtNumber(savable(rows).length)})`}
                  </UI.Button>
                  <UI.Text color="subdued">Nothing is saved until you choose Save all. Each one is read back from your store.</UI.Text>
                </UI.Stack>) : null}
            </UI.Stack>) : null}
          <BatchProgress handle={batch} setError={setError}/>
        </UI.Stack>) : null}
    </UI.Stack>);
}
