'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { Badge, Card, Skeleton } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import type { GovernanceEvent, GovernanceEventSeverity } from '@/types/governance-event';

type TimelineItem =
  | {
      kind: 'governance';
      id: string;
      at: string;
      title: string;
      detail: string;
      severity: GovernanceEventSeverity;
      status: string;
    }
  | {
      kind: 'metrics';
      id: string;
      at: string;
      title: string;
      detail: string;
    };

function severityVariant(
  severity: GovernanceEventSeverity,
): 'default' | 'success' | 'warning' | 'error' | 'muted' {
  switch (severity) {
    case 'info':
      return 'muted';
    case 'warning':
      return 'warning';
    case 'high':
      return 'error';
    case 'critical':
      return 'error';
    default:
      return 'default';
  }
}

export type OrganizationActivityTimelineProps = {
  organizationId: string;
  metricsSnapshotUpdatedAt?: string | null;
};

export function OrganizationActivityTimeline({
  organizationId,
  metricsSnapshotUpdatedAt,
}: OrganizationActivityTimelineProps) {
  const { t } = useLanguage();
  const [items, setItems] = useState<TimelineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const id = organizationId.trim();
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/organizations/${encodeURIComponent(id)}/governance-events?limit=50`,
        { credentials: 'same-origin' },
      );
      if (!res.ok) {
        const errJson = (await res.json()) as { error?: string };
        setError(errJson.error ?? res.statusText);
        setItems([]);
        return;
      }
      const json = (await res.json()) as { events?: GovernanceEvent[] };
      const events = json.events ?? [];
      const govItems: TimelineItem[] = events.map((ev) => ({
        kind: 'governance',
        id: ev.id,
        at: ev.createdAt,
        title: ev.title,
        detail: ev.reason || ev.suggestedAction || ev.eventType,
        severity: ev.severity,
        status: ev.status,
      }));

      const metricItems: TimelineItem[] = [];
      if (metricsSnapshotUpdatedAt) {
        metricItems.push({
          kind: 'metrics',
          id: `metrics-snapshot-${id}`,
          at: metricsSnapshotUpdatedAt,
          title: t('dashboard.org.activityMetricsSnapshot'),
          detail: new Date(metricsSnapshotUpdatedAt).toLocaleString(),
        });
      }

      const merged = [...govItems, ...metricItems].sort(
        (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
      );
      setItems(merged);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [organizationId, metricsSnapshotUpdatedAt, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const empty = useMemo(() => !loading && items.length === 0 && !error, [loading, items.length, error]);

  return (
    <Card padding="md" className="border-nb-border-subtle bg-nb-border-subtle/40">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-nb-text">
          <History className="mr-2 inline h-4 w-4 text-nb-text-muted" aria-hidden />
          {t('dashboard.org.activityTitle')}
        </h3>
        <p className="mt-1 text-xs text-nb-text-muted">{t('dashboard.org.activitySubtitle')}</p>
      </div>

      {loading && (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )}

      {error && (
        <p className="text-xs text-nb-text-muted">
          {t('dashboard.org.activityLoadFailed')}: {error}
        </p>
      )}

      {empty && <p className="text-xs text-nb-text-muted">{t('dashboard.org.activityEmpty')}</p>}

      {!loading && !error && items.length > 0 && (
        <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {items.map((row) => (
            <li
              key={`${row.kind}-${row.id}`}
              className="rounded-lg border border-nb-border-subtle bg-nb-bg px-3 py-2.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-nb-text-muted">
                  {new Date(row.at).toLocaleString()}
                </span>
                {row.kind === 'governance' ? (
                  <>
                    <Badge variant={severityVariant(row.severity)}>{row.severity}</Badge>
                    <Badge variant="muted">{row.status}</Badge>
                    <span className="text-[11px] uppercase tracking-wide text-nb-text-muted">
                      {t('dashboard.org.activityGovernance')}
                    </span>
                  </>
                ) : (
                  <Badge variant="success">{t('dashboard.org.activityMetricsSnapshot')}</Badge>
                )}
              </div>
              <p className="mt-1 text-sm font-medium text-nb-text">{row.title}</p>
              <p className="mt-0.5 text-xs text-nb-text-muted line-clamp-3">{row.detail}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
