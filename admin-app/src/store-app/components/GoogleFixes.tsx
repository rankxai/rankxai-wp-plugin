import { useState } from 'react';
import { APP_PATHS } from '@/lib/shopify-app/app-routes-core';
import { GOOGLE_BRAND_MAX, GOOGLE_BULK_NOTE, GOOGLE_CHOICES, acceptedChoice, GOOGLE_CHOICE_KEYS, GOOGLE_CHOICE_LABEL, GOOGLE_FIELD_LABEL, GOOGLE_TEXT_MAX, type GoogleChoiceKey, type GoogleValues, type GoogleVariantKey, type Suggestion, } from '@/lib/store-app/google-fields-core';
import { api, toastSuccess } from '../api';
import { toastWrite } from '../write-toasts';
import { fmtCount } from '../format';
import { AdminLink, ErrorBanner, act, useLoad, usePageError, type PageError } from '../kit';
import { useStore } from '../subscription-context';
import { StatusBadge } from './Status';
import type { ModalHandle, WriteResult } from './FixModals';
import * as UI from '../ui';
interface GoogleView {
    product: {
        id: string;
        title: string | null;
        vendor: string | null;
        categoryId: string | null;
        categoryName: string | null;
    };
    channelInstalled: boolean | null;
    apparel: boolean;
    sizeRequired: boolean;
    customProduct: boolean;
    complete: boolean;
    colourOption: string | null;
    sizeOption: string | null;
    variants: Array<{
        id: string;
        title: string;
        barcode: string | null;
        values: GoogleValues;
        colour: string | null;
        size: string | null;
    }>;
    missing: {
        apparel: GoogleVariantKey[];
        identifierVariants: number;
    };
    suggestions: Partial<Record<'age_group' | 'gender', Suggestion>>;
    vendorCollections: string[] | null;
    brand?: {
        value: string | null;
        suggestion: string | null;
    };
    googleIssues?: Array<{
        issue: string;
        blocks: boolean;
        countries: string;
        link: string | null;
        fix: string | null;
        variant: string | null;
        fields: string[];
    }>;
    merchantCenterStatus?: string | null;
}
const MC_STATUS: Record<string, string> = {
    approved: 'Approved',
    partially_approved: 'Approved in some countries',
    expiring: 'Expiring: Google needs it sent again',
    pending: 'Waiting for Google’s review',
    disapproved: 'Not approved',
    not_synced: 'Not sent to Google yet',
};
const ISSUE_FIX_HINT: Record<string, string> = {
    google_details: ' Set it here.',
    barcode: ' Add the barcode on this product’s page.',
    description: ' Improve the description on this product’s page.',
};
function GoogleReasons({ view, channel }: {
    view: GoogleView;
    channel: string;
}) {
    const issues = view.googleIssues ?? [];
    const status = view.merchantCenterStatus ? MC_STATUS[view.merchantCenterStatus] ?? null : null;
    if (issues.length === 0 && !status)
        return null;
    return (<UI.Banner tone={issues.some((i) => i.blocks) ? 'critical' : issues.length > 0 ? 'warning' : 'info'} heading={issues.length > 0 ? 'What Google reported' : undefined}>
      <UI.Stack gap="small-200">
        {status ? <UI.Text>{`In Merchant Center: ${status}.`}</UI.Text> : null}
        {issues.slice(0, 6).map((i, n) => (<UI.Text key={n}>
            {`${i.issue}${i.variant ? ` (${i.variant})` : ''}. ${i.blocks ? 'Stops it showing' : 'Limits it'} in ${i.countries}.${ISSUE_FIX_HINT[i.fix ?? ''] ?? ''}`}{' '}
            {i.link ? <UI.Link href={i.link} target="_blank">Google’s help</UI.Link> : null}
          </UI.Text>))}
        {issues.length > 6 ? <UI.Text color="subdued">{`And ${fmtCount(issues.length - 6, 'more', 'more')}, in ${channel}.`}</UI.Text> : null}
        {issues.length > 0 ? <UI.Text color="subdued">{`From ${channel}’s last sync. A reason clears after the details are sent and Google reviews the product again.`}</UI.Text> : null}
      </UI.Stack>
    </UI.Banner>);
}
const variantName = (title: string): string => (title === 'Default Title' ? 'this product' : title);
function evidenceLine(s: Suggestion, collection: string): string {
    const shown = GOOGLE_CHOICE_LABEL[s.value]?.replace(/ \(.*\)$/, '') ?? s.value;
    switch (s.source) {
        case 'attribute':
            return `Suggested: ${shown}, from its ${s.name ?? 'detail'} (${s.text}).`;
        case 'tag':
            return `Suggested: ${shown}, from the tag “${s.text}”.`;
        case 'collection':
            return `Suggested: ${shown}, from the ${collection} “${s.text}”.`;
        case 'product_type':
            return `Suggested: ${shown}, from its product type “${s.text}”.`;
    }
}
function currentLine(view: GoogleView, key: GoogleVariantKey): string {
    const vals = view.variants.map((v) => (v.values[key] ?? '').trim());
    const set = vals.filter((v) => v !== '');
    if (set.length === 0)
        return 'Not set';
    const distinct = [...new Set(set)];
    const line = set.length < vals.length ? `Set on ${fmtCount(set.length, 'variant', 'variants')} of ${vals.length}` : distinct.length === 1 ? `Now ${distinct[0]}` : 'Different on each variant';
    const refused = (GOOGLE_CHOICE_KEYS as readonly string[]).includes(key) ? distinct.find((v) => acceptedChoice(key as GoogleChoiceKey, v) === null) : undefined;
    return refused ? `${line}. “${refused}” is not one of Google’s values: choose one and tick “Replace details that are already set”.` : line;
}
function ChoiceSelect({ field, value, onChange, disabled }: {
    field: GoogleChoiceKey;
    value: string;
    onChange: (v: string) => void;
    disabled: boolean;
}) {
    return (<UI.Select label={GOOGLE_FIELD_LABEL[field]} value={value} disabled={disabled || undefined} onChange={(e) => onChange(e.currentTarget.value)}>
      <UI.Option value="">{field === 'condition' ? 'Leave as it is (Google assumes new)' : 'Choose'}</UI.Option>
      {GOOGLE_CHOICES[field].map((v) => (<UI.Option key={v} value={v}>
          {GOOGLE_CHOICE_LABEL[v] ?? v}
        </UI.Option>))}
    </UI.Select>);
}
export function GoogleDetailsModal({ modal, product, onSaved }: {
    modal: ModalHandle;
    product: {
        productId: string;
        title: string | null;
    } | null;
    onSaved?: (r: WriteResult) => void;
}) {
    return (<UI.Modal id={modal.id} heading={product ? `Google details for ${product.title ?? 'this product'}` : 'Google details'} size="large">
      {product ? <GoogleDetailsBody key={product.productId} productId={product.productId} label={product.title ?? 'a product'} onSaved={onSaved}/> : null}
      <UI.Button slot="secondary-actions" commandFor={modal.id} command="--hide">
        Close
      </UI.Button>
    </UI.Modal>);
}
function GoogleDetailsBody({ productId, label, onSaved }: {
    productId: string;
    label: string;
    onSaved?: (r: WriteResult) => void;
}) {
    const { words } = useStore();
    const load = useLoad<GoogleView>(`catalogue/google-fields?productId=${encodeURIComponent(productId)}`);
    const [error, setError] = usePageError();
    const [choices, setChoices] = useState<Partial<Record<GoogleChoiceKey, string>> | null>(null);
    const [mpn, setMpn] = useState<Record<string, string>>({});
    const [copyOptions, setCopyOptions] = useState(true);
    const [replace, setReplace] = useState(false);
    const [brandInput, setBrandInput] = useState<string | null>(null);
    const [busy, setBusy] = useState<'save' | 'undo' | null>(null);
    const [saved, setSaved] = useState<WriteResult | null>(null);
    const view = load.data;
    if (!view)
        return load.error ? <ErrorBanner error={load.error}/> : <UI.Text color="subdued">Reading this product’s Google details…</UI.Text>;
    const initial: Partial<Record<GoogleChoiceKey, string>> = {};
    for (const key of ['age_group', 'gender'] as const) {
        const s = view.suggestions[key];
        if (s?.prefill && view.variants.every((v) => !(v.values[key] ?? '').trim()))
            initial[key] = s.value;
    }
    const values = choices ?? initial;
    const needMpn = view.variants.filter((v) => !v.barcode);
    const hasOptions = !!view.colourOption || !!view.sizeOption;
    const anySet = !!view.brand?.value || view.variants.some((v) => GOOGLE_CHOICE_KEYS.some((k) => (v.values[k] ?? '').trim()) || (v.values.mpn ?? '').trim() || (v.values.color ?? '').trim() || (v.values.size ?? '').trim());
    const brandValue = view.brand ? (brandInput ?? view.brand.value ?? view.brand.suggestion ?? '') : '';
    const brandChanged = !!view.brand && brandValue.trim() !== '' && brandValue.trim() !== (view.brand.value ?? '');
    const nothingChosen = Object.values(values).every((v) => !v) && Object.values(mpn).every((v) => !v.trim()) && !(copyOptions && hasOptions) && !brandChanged;
    async function save() {
        const body = { productId, label, values, mpn, copyOptions: copyOptions && hasOptions, replace, ...(brandChanged ? { brand: brandValue.trim() } : {}) };
        const r = await act(() => api<WriteResult>('fixes/google-fields', { method: 'POST', body }), (b) => setBusy(b ? 'save' : null), setError);
        if (r.ok && r.data) {
            setSaved(r.data);
            toastWrite(r.data.verified, 'Saved and confirmed in your store', 'Saved');
            if (!r.data.stillMissing?.length)
                onSaved?.(r.data);
        }
    }
    async function undo() {
        if (!saved?.changeId)
            return;
        const r = await act(() => api(`changes/${saved.changeId}/undo`, { method: 'POST' }), (b) => setBusy(b ? 'undo' : null), setError);
        if (r.ok) {
            setSaved(null);
            toastSuccess('Change undone');
            await load.reload();
        }
    }
    if (saved) {
        return (<UI.Stack gap="base">
        <ErrorBanner error={error} onDismiss={error ? () => setError(null) : undefined}/>
        <UI.Stack direction="inline" gap="small-200" alignItems="center">
          <StatusBadge status={saved.verified ? 'saved' : 'saved_unconfirmed'}/>
          {saved.changeId ? (<UI.Button variant="tertiary" disabled={busy !== null || undefined} loading={busy === 'undo' || undefined} onClick={() => void undo()}>
              Undo
            </UI.Button>) : null}
        </UI.Stack>
        <UI.Paragraph>{saved.message}</UI.Paragraph>
        <UI.Text color="subdued">
          You can also undo it from <UI.Link href={APP_PATHS.changes}>Changes</UI.Link>. Google’s own review status is in {words.googleChannel}:{' '}
          <AdminLink path={words.googleChannelPath}>{`Open ${words.googleChannel}`}</AdminLink>
        </UI.Text>
      </UI.Stack>);
    }
    return (<UI.Stack gap="base">
      <ErrorBanner error={error} onDismiss={error ? () => setError(null) : undefined}/>
      <UI.Text color="subdued">
        {view.googleIssues && view.missing.apparel.length > 0
            ? `Google asked for: ${view.missing.apparel.map((k) => GOOGLE_FIELD_LABEL[k]).join(', ')}. Values are saved in your store in Google’s own words, which ${words.googleChannel} sends to Google.`
            : view.apparel && !view.googleIssues
                ? `${view.product.categoryName?.split(' > ').pop() ?? 'This category'}: Google asks for the age group, gender and colour${view.sizeRequired ? ', and the size' : ''}. Values are saved in your store in Google’s own words, which ${words.googleChannel} sends to Google.`
                : `Values are saved in your store in Google’s own words, which ${words.googleChannel} sends to Google.`}
      </UI.Text>
      <GoogleReasons view={view} channel={words.googleChannel}/>
      {view.channelInstalled === false ? (<UI.Banner tone="info">{`${words.googleChannel} is not installed, so nothing sends these details to Google yet. They are kept in your store for when it is, and most feed apps read them too.`}</UI.Banner>) : null}
      {!view.complete ? <UI.Banner tone="warning">{`This product has more variants than one read holds here. Set its Google details in ${words.googleChannel}, so none is missed.`}</UI.Banner> : null}

      {(['age_group', 'gender', 'condition'] as const).map((key) => (<UI.Stack key={key} gap="small-100">
          <ChoiceSelect field={key} value={values[key] ?? ''} disabled={busy !== null || !view.complete} onChange={(v) => setChoices({ ...values, [key]: v })}/>
          <UI.Text color="subdued">{currentLine(view, key)}</UI.Text>
          {key !== 'condition' && view.suggestions[key] ? (<UI.Stack direction="inline" gap="small-200" alignItems="center">
              <UI.Text color="subdued">{evidenceLine(view.suggestions[key]!, words.collection)}</UI.Text>
              {!view.suggestions[key]!.prefill && values[key] !== view.suggestions[key]!.value ? (<UI.Button variant="tertiary" disabled={busy !== null || !view.complete || undefined} onClick={() => setChoices({ ...values, [key]: view.suggestions[key]!.value })} accessibilityLabel={`Use ${GOOGLE_CHOICE_LABEL[view.suggestions[key]!.value] ?? view.suggestions[key]!.value} for ${GOOGLE_FIELD_LABEL[key]}`}>
                  Use it
                </UI.Button>) : null}
            </UI.Stack>) : null}
          {key === 'condition' ? <UI.Text color="subdued">Only for used or refurbished goods.</UI.Text> : null}
        </UI.Stack>))}

      {view.brand ? (<UI.Stack gap="small-100">
          <UI.TextField label="Brand Google receives" maxLength={GOOGLE_BRAND_MAX} value={brandValue} disabled={busy !== null || !view.complete || undefined} onInput={(e) => setBrandInput(e.currentTarget.value)}/>
          <UI.Text color="subdued">
            {view.brand.value
                ? `Now ${view.brand.value}.${brandChanged ? ' Tick “Replace details that are already set” to change it.' : ''}`
                : view.brand.suggestion && brandValue === view.brand.suggestion
                    ? `Not set. Filled with your store’s brand for this product, ${view.brand.suggestion}.`
                    : 'Not set. Google uses the brand with the part number when a product has no barcode.'}
          </UI.Text>
        </UI.Stack>) : null}

      {hasOptions ? (<UI.Stack gap="small-100">
          <UI.Checkbox label="Copy each variant’s colour and size from its options" checked={copyOptions || undefined} disabled={busy !== null || !view.complete || undefined} onChange={(e) => setCopyOptions(e.currentTarget.checked === true)}/>
          <UI.Text color="subdued">
            {view.variants.slice(0, 4).map((v) => [variantName(v.title), [view.colourOption && v.colour ? `colour ${v.colour}` : null, view.sizeOption && v.size ? `size ${v.size}` : null].filter(Boolean).join(', ')].join(': ')).join(' · ')}
            {view.variants.length > 4 ? ` · and ${fmtCount(view.variants.length - 4, 'more variant', 'more variants')}` : ''}
          </UI.Text>
          
          {view.apparel && (!view.colourOption || (view.sizeRequired && !view.sizeOption)) ? (<UI.Text color="subdued">{`This product has no ${!view.colourOption ? 'Colour' : 'Size'} option to copy from. Set its ${!view.colourOption ? 'colour' : 'size'} in ${words.googleChannel}.`}</UI.Text>) : null}
        </UI.Stack>) : view.apparel ? (<UI.Text color="subdued">{`This product has no Colour or Size option to copy from. Set its colour${view.sizeRequired ? ' and size' : ''} in ${words.googleChannel}.`}</UI.Text>) : null}

      {needMpn.length > 0 ? (<UI.Stack gap="small-200">
          <UI.Text type="strong">Part numbers (MPN)</UI.Text>
          <UI.Text color="subdued">
            {view.product.vendor
                ? 'A product without a barcode can use its brand and the manufacturer’s part number instead. Only for parts that have one: never make one up.'
                : 'A product without a barcode can use its brand and the manufacturer’s part number instead. This product has no brand yet, so Google needs that too.'}
          </UI.Text>
          {needMpn.map((v) => (<UI.TextField key={v.id} label={`MPN for ${variantName(v.title)}`} maxLength={GOOGLE_TEXT_MAX.mpn} value={mpn[v.id] ?? v.values.mpn ?? ''} disabled={busy !== null || !view.complete || undefined} onInput={(e) => { const value = e.currentTarget.value; setMpn((all) => ({ ...all, [v.id]: value })); }}/>))}
        </UI.Stack>) : null}

      {anySet ? (<UI.Checkbox label="Replace details that are already set" checked={replace || undefined} disabled={busy !== null || undefined} onChange={(e) => setReplace(e.currentTarget.checked === true)} details="Without this, a detail that already has a value keeps it. Colour and size copied from options only fill empty ones."/>) : null}
      <UI.Stack direction="inline" gap="small-200" alignItems="center">
        <UI.Button variant="primary" disabled={nothingChosen || busy !== null || !view.complete || undefined} loading={busy === 'save' || undefined} onClick={() => void save()}>
          Save in your store
        </UI.Button>
        <UI.Text color="subdued">Free. Read back from your store, and you can undo it.</UI.Text>
      </UI.Stack>
    </UI.Stack>);
}
export interface GoogleBulkChoice {
    values: Partial<Record<GoogleChoiceKey, string>>;
    copyOptions: boolean;
    replace: boolean;
}
export function GoogleBulkModal({ modal, count, busy, onApply, error = null, onDismissError, version = 0 }: {
    modal: ModalHandle;
    count: number;
    busy: boolean;
    onApply: (choice: GoogleBulkChoice) => void;
    error?: PageError | null;
    onDismissError?: () => void;
    version?: number;
}) {
    const [values, setValues] = useState<Partial<Record<GoogleChoiceKey, string>>>({});
    const [copyOptions, setCopyOptions] = useState(true);
    const [replace, setReplace] = useState(false);
    const [seen, setSeen] = useState(version);
    if (seen !== version) {
        setSeen(version);
        setValues({});
        setCopyOptions(true);
        setReplace(false);
    }
    const chosen = Object.values(values).some((v) => !!v) || copyOptions;
    return (<UI.Modal id={modal.id} heading={`Google details for ${fmtCount(count, 'product', 'products')}`}>
      <UI.Stack gap="base">
        <ErrorBanner error={error} onDismiss={error ? onDismissError : undefined}/>
        <UI.Text color="subdued">The values you choose are saved on every selected product, in Google’s own words. Choose only what is true of all of them.</UI.Text>
        {GOOGLE_CHOICE_KEYS.map((key) => (<ChoiceSelect key={key} field={key} value={values[key] ?? ''} disabled={busy} onChange={(v) => setValues((all) => ({ ...all, [key]: v }))}/>))}
        <UI.Checkbox label="Copy each variant’s colour and size from its options" checked={copyOptions || undefined} disabled={busy || undefined} onChange={(e) => setCopyOptions(e.currentTarget.checked === true)}/>
        <UI.Checkbox label="Replace details that are already set" checked={replace || undefined} disabled={busy || undefined} onChange={(e) => setReplace(e.currentTarget.checked === true)} details="Without this, a product that already has a value keeps it, and is listed as left as it was. Colour and size copied from options only fill empty ones."/>
        <UI.Banner tone="info">{GOOGLE_BULK_NOTE}</UI.Banner>
      </UI.Stack>
      <UI.Button slot="primary-action" variant="primary" disabled={!chosen || busy || undefined} loading={busy || undefined} onClick={() => onApply({ values, copyOptions, replace })}>
        {`Save on ${fmtCount(count, 'product', 'products')}`}
      </UI.Button>
      <UI.Button slot="secondary-actions" commandFor={modal.id} command="--hide">
        Close
      </UI.Button>
    </UI.Modal>);
}
export function BrandModal({ modal, product, onSaved }: {
    modal: ModalHandle;
    product: {
        productId: string;
        title: string | null;
    } | null;
    onSaved?: (r: WriteResult) => void;
}) {
    return (<UI.Modal id={modal.id} heading={product ? `Brand for ${product.title ?? 'this product'}` : 'Brand'}>
      {product ? <BrandBody key={product.productId} productId={product.productId} label={product.title ?? 'a product'} onSaved={onSaved}/> : null}
      <UI.Button slot="secondary-actions" commandFor={modal.id} command="--hide">
        Close
      </UI.Button>
    </UI.Modal>);
}
function BrandBody({ productId, label, onSaved }: {
    productId: string;
    label: string;
    onSaved?: (r: WriteResult) => void;
}) {
    const { words } = useStore();
    const load = useLoad<GoogleView>(`catalogue/google-fields?productId=${encodeURIComponent(productId)}`);
    const [vendor, setVendor] = useState('');
    const [busy, setBusy] = useState<'save' | 'undo' | null>(null);
    const [saved, setSaved] = useState<WriteResult | null>(null);
    const [error, setError] = usePageError();
    const view = load.data;
    if (!view)
        return load.error ? <ErrorBanner error={load.error}/> : <UI.Text color="subdued">Reading the product…</UI.Text>;
    async function save() {
        const r = await act(() => api<WriteResult>('fixes/brand', { method: 'POST', body: { productId, vendor, label } }), (b) => setBusy(b ? 'save' : null), setError);
        if (r.ok && r.data) {
            setSaved(r.data);
            toastWrite(r.data.verified, 'Saved and confirmed in your store', 'Saved');
            onSaved?.(r.data);
        }
    }
    if (view.product.vendor && !saved) {
        return <UI.Paragraph>{`This product’s brand is already “${view.product.vendor}”. Change it on the product’s page if it is wrong.`}</UI.Paragraph>;
    }
    return (<UI.Stack gap="base">
      <ErrorBanner error={error} onDismiss={error ? () => setError(null) : undefined}/>
      {saved ? (<UI.Stack gap="small-200">
          <StatusBadge status={saved.verified ? 'saved' : 'saved_unconfirmed'}/>
          <UI.Paragraph>{saved.message}</UI.Paragraph>
        </UI.Stack>) : (<>
          <UI.Text color="subdued">The brand (vendor) is what shoppers and Google see as the maker. For your own products, use your own brand name.</UI.Text>
          
          <UI.Text color="subdued">Once saved, the brand cannot be emptied again: an empty brand is filled with your store’s name. You can change it on the product’s page.</UI.Text>
          {view.vendorCollections && view.vendorCollections.length > 0 ? (<UI.Banner tone="info">{`A brand can move a product into or out of automated ${words.collections} whose rules use it: ${view.vendorCollections.slice(0, 5).join(', ')}${view.vendorCollections.length > 5 ? ` and ${view.vendorCollections.length - 5} more` : ''}.`}</UI.Banner>) : null}
          <UI.TextField label="Brand" maxLength={255} value={vendor} disabled={busy !== null || undefined} onInput={(e) => setVendor(e.currentTarget.value)}/>
          <UI.Stack direction="inline">
            <UI.Button variant="primary" disabled={!vendor.trim() || busy !== null || undefined} loading={busy === 'save' || undefined} onClick={() => void save()}>
              Save in your store
            </UI.Button>
          </UI.Stack>
        </>)}
    </UI.Stack>);
}
