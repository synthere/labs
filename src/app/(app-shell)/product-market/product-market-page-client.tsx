'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  Card,
  DataTable,
  type DataTableColumn,
  DetailSidePanel,
  Input,
  Label,
  PageHeader,
  Select,
} from '@/components/ui';
import { useAppSession } from '@/components/app-shell/app-session-provider';
import { useLanguage } from '@/lib/i18n/language-context';
import { PRIMARY_ACTION_LINK_BASE } from '@/lib/ui/primary-action-link-classes';
import type { ProductLaunchStatus, ProductListing, ProductListingStatus } from '@/types/product-listing';
import type { ProductMarketInitialPayload } from './product-market-types';

type ProductMarketPageClientProps = {
  initialData: ProductMarketInitialPayload;
};

type CreateFormState = {
  organizationId: string;
  title: string;
  summary: string;
  status: ProductListingStatus;
  launchStatus: ProductLaunchStatus;
  tags: string;
  externalUrl: string;
};

const launchStatusBadgeText: Record<ProductLaunchStatus, string> = {
  idea: 'Idea',
  beta: 'Beta',
  ga: 'GA',
  sunset: 'Sunset',
};

const launchStatusBadgeVariant: Record<ProductLaunchStatus, 'muted' | 'warning' | 'success' | 'error'> = {
  idea: 'muted',
  beta: 'warning',
  ga: 'success',
  sunset: 'error',
};

function parseTagInput(value: string): string[] {
  return value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function ProductMarketPageClient({ initialData }: ProductMarketPageClientProps) {
  const { t } = useLanguage();
  const { isAuthenticated } = useAppSession();
  const [search, setSearch] = useState('');
  const [launchFilter, setLaunchFilter] = useState<'all' | ProductLaunchStatus>('all');
  const [selected, setSelected] = useState<ProductListing | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [form, setForm] = useState<CreateFormState>({
    organizationId: initialData.organizations[0]?.id ?? '',
    title: '',
    summary: '',
    status: 'draft',
    launchStatus: 'idea',
    tags: '',
    externalUrl: '',
  });
  const [rows, setRows] = useState<ProductListing[]>(initialData.listings);

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      if (launchFilter !== 'all' && row.launchStatus !== launchFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        row.summary.toLowerCase().includes(q) ||
        (row.organizationName ?? '').toLowerCase().includes(q) ||
        row.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [launchFilter, rows, search]);

  const betaCount = rows.filter((item) => item.launchStatus === 'beta').length;
  const gaCount = rows.filter((item) => item.launchStatus === 'ga').length;

  const columns: DataTableColumn<ProductListing>[] = [
    {
      key: 'title',
      header: t('market.product.table.product', 'Product'),
      render: (row) => (
        <div className="space-y-1">
          <div className="font-medium text-nb-text">{row.title}</div>
          <div className="line-clamp-2 text-xs text-nb-text-muted">{row.summary || '—'}</div>
        </div>
      ),
    },
    {
      key: 'organization',
      header: t('market.product.table.organization', 'Organization'),
      render: (row) => row.organizationName ?? '—',
    },
    {
      key: 'launchStatus',
      header: t('market.product.table.launchStatus', 'Launch'),
      render: (row) => (
        <Badge variant={launchStatusBadgeVariant[row.launchStatus]}>
          {t(`market.product.launchStatus.${row.launchStatus}`, launchStatusBadgeText[row.launchStatus])}
        </Badge>
      ),
    },
    {
      key: 'tags',
      header: t('market.product.table.tags', 'Tags'),
      render: (row) =>
        row.tags.length > 0 ? (
          <span className="inline-flex flex-wrap gap-1">
            {row.tags.slice(0, 3).map((tag) => (
              <Badge key={tag} variant="muted">
                {tag}
              </Badge>
            ))}
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'updatedAt',
      header: t('market.product.table.updatedAt', 'Updated'),
      render: (row) => new Date(row.updatedAt).toLocaleDateString(),
    },
  ];

  const handleCreate = async () => {
    setSubmitError('');
    setSubmitSuccess('');
    if (!form.organizationId || !form.title.trim()) {
      setSubmitError(t('market.product.create.validation', 'Organization and title are required.'));
      return;
    }

    try {
      setSubmitting(true);
      const response = await fetch('/api/market/product-listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          organizationId: form.organizationId,
          title: form.title,
          summary: form.summary,
          status: form.status,
          launchStatus: form.launchStatus,
          tags: parseTagInput(form.tags),
          externalUrl: form.externalUrl.trim() || undefined,
        }),
      });
      const payload = (await response.json()) as { listing?: ProductListing; error?: string };
      if (!response.ok || !payload.listing) {
        setSubmitError(payload.error ?? t('market.product.create.failed', 'Failed to create product listing.'));
        return;
      }

      setRows((prev) => [payload.listing as ProductListing, ...prev]);
      setSubmitSuccess(t('market.product.create.success', 'Product listing created.'));
      setForm((prev) => ({ ...prev, title: '', summary: '', tags: '', externalUrl: '' }));
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : String(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        variant="plain"
        title={t('market.product.title', 'Product Market')}
        subtitle={t('market.product.subtitle', 'Catalog, listings, and operating signals.')}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card padding="md">
          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">
            {t('market.product.kpi.total', 'Published products')}
          </div>
          <div className="mt-2 text-2xl font-semibold text-nb-text">{rows.length}</div>
        </Card>
        <Card padding="md">
          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">
            {t('market.product.kpi.beta', 'In beta')}
          </div>
          <div className="mt-2 text-2xl font-semibold text-nb-text">{betaCount}</div>
        </Card>
        <Card padding="md">
          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">
            {t('market.product.kpi.ga', 'GA')}
          </div>
          <div className="mt-2 text-2xl font-semibold text-nb-text">{gaCount}</div>
        </Card>
      </div>

      <Card padding="md">
        <div className="grid gap-3 md:grid-cols-[1fr_180px]">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('market.product.searchPlaceholder', 'Search by product, organization, summary, or tags')}
          />
          <Select
            value={launchFilter}
            onChange={(event) => setLaunchFilter(event.target.value as 'all' | ProductLaunchStatus)}
          >
            <option value="all">{t('market.product.filters.allLaunch', 'All launch stages')}</option>
            <option value="idea">{t('market.product.launchStatus.idea', 'Idea')}</option>
            <option value="beta">{t('market.product.launchStatus.beta', 'Beta')}</option>
            <option value="ga">{t('market.product.launchStatus.ga', 'GA')}</option>
            <option value="sunset">{t('market.product.launchStatus.sunset', 'Sunset')}</option>
          </Select>
        </div>

        <div className="mt-4">
          <DataTable
            columns={columns}
            data={filteredRows}
            rowKey={(row) => row.id}
            selectedRowKey={selected?.id ?? null}
            onRowClick={setSelected}
            emptyTitle={t('market.product.emptyTitle', 'No product listings')}
            emptyDescription={t('market.product.emptyDescription', 'No published products match current filters.')}
          />
        </div>
      </Card>

      {isAuthenticated && initialData.organizations.length > 0 ? (
        <Card padding="md">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-nb-text">
              {t('market.product.create.title', 'Publish a product')}
            </h2>
            <p className="text-sm text-nb-text-muted">
              {t(
                'market.product.create.subtitle',
                'Create a listing under one of your organizations. You can publish immediately or keep it as draft.',
              )}
            </p>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <Label>{t('market.product.create.organization', 'Organization')}</Label>
              <Select
                value={form.organizationId}
                onChange={(event) => setForm((prev) => ({ ...prev, organizationId: event.target.value }))}
              >
                {initialData.organizations.map((organization) => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t('market.product.create.titleLabel', 'Title')}</Label>
              <Input
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                placeholder={t('market.product.create.titlePlaceholder', 'Enter product title')}
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label>{t('market.product.create.summary', 'Summary')}</Label>
              <Input
                value={form.summary}
                onChange={(event) => setForm((prev) => ({ ...prev, summary: event.target.value }))}
                placeholder={t('market.product.create.summaryPlaceholder', 'Short description for the market')}
              />
            </div>
            <div className="space-y-2">
              <Label>{t('market.product.create.launchStatus', 'Launch status')}</Label>
              <Select
                value={form.launchStatus}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, launchStatus: event.target.value as ProductLaunchStatus }))
                }
              >
                <option value="idea">{t('market.product.launchStatus.idea', 'Idea')}</option>
                <option value="beta">{t('market.product.launchStatus.beta', 'Beta')}</option>
                <option value="ga">{t('market.product.launchStatus.ga', 'GA')}</option>
                <option value="sunset">{t('market.product.launchStatus.sunset', 'Sunset')}</option>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t('market.product.create.status', 'Listing status')}</Label>
              <Select
                value={form.status}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, status: event.target.value as ProductListingStatus }))
                }
              >
                <option value="draft">{t('market.product.status.draft', 'Draft')}</option>
                <option value="published">{t('market.product.status.published', 'Published')}</option>
                <option value="archived">{t('market.product.status.archived', 'Archived')}</option>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{t('market.product.create.tags', 'Tags')}</Label>
              <Input
                value={form.tags}
                onChange={(event) => setForm((prev) => ({ ...prev, tags: event.target.value }))}
                placeholder={t('market.product.create.tagsPlaceholder', 'content, workflow, analytics')}
              />
            </div>
            <div className="space-y-2">
              <Label>{t('market.product.create.externalUrl', 'External URL')}</Label>
              <Input
                value={form.externalUrl}
                onChange={(event) => setForm((prev) => ({ ...prev, externalUrl: event.target.value }))}
                placeholder="https://"
              />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Button onClick={handleCreate} loading={submitting}>
              {t('market.product.create.submit', 'Create listing')}
            </Button>
            {submitError ? <span className="text-sm text-red-400">{submitError}</span> : null}
            {submitSuccess ? <span className="text-sm text-emerald-400">{submitSuccess}</span> : null}
          </div>
        </Card>
      ) : null}

      <DetailSidePanel
        open={Boolean(selected)}
        title={selected?.title ?? t('market.product.detail.titleFallback', 'Product details')}
        onClose={() => setSelected(null)}
      >
        {selected ? (
          <div className="space-y-4 text-sm text-nb-text-muted">
            <div>
              <div className="text-xs uppercase tracking-[0.08em]">{t('market.product.table.organization', 'Organization')}</div>
              <div className="mt-1 text-nb-text">{selected.organizationName ?? '—'}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-[0.08em]">{t('market.product.table.launchStatus', 'Launch')}</div>
              <div className="mt-1">
                <Badge variant={launchStatusBadgeVariant[selected.launchStatus]}>
                  {t(
                    `market.product.launchStatus.${selected.launchStatus}`,
                    launchStatusBadgeText[selected.launchStatus],
                  )}
                </Badge>
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-[0.08em]">{t('market.product.detail.summary', 'Summary')}</div>
              <p className="mt-1 whitespace-pre-wrap text-nb-text">{selected.summary || '—'}</p>
            </div>
            <div>
              <div className="text-xs uppercase tracking-[0.08em]">{t('market.product.table.tags', 'Tags')}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {selected.tags.length > 0
                  ? selected.tags.map((tag) => (
                      <Badge key={tag} variant="muted">
                        {tag}
                      </Badge>
                    ))
                  : '—'}
              </div>
            </div>
            {selected.externalUrl ? (
              <div>
                <div className="text-xs uppercase tracking-[0.08em]">
                  {t('market.product.detail.externalUrl', 'External URL')}
                </div>
                <Link
                  className={`${PRIMARY_ACTION_LINK_BASE} mt-2 inline-flex`}
                  href={selected.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('market.product.detail.visit', 'Visit')}
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}
      </DetailSidePanel>
    </div>
  );
}
