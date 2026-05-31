'use client';
import { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { Card } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import { OrganizationActivityTimeline } from '@/components/organization/organization-activity-timeline';
import { OrganizationOrchestrationGraphPanel } from '@/components/organization/organization-orchestration-graph-panel';
import { OrganizationMetricsPanel } from '@/components/organization/organization-metrics-panel';
import type { OrganizationDashboardMetrics, OrganizationMetricsResponse, } from '@/types/organization-metrics';
type Props = {
    organizationId: string;
};
export function OrganizationExecutionSection({ organizationId }: Props) {
    const { t } = useLanguage();
    const locale = 'en-US';
    const [metrics, setMetrics] = useState<OrganizationDashboardMetrics | null>(null);
    const [snapshotUpdatedAt, setSnapshotUpdatedAt] = useState<string | null>(null);
    useEffect(() => {
        let active = true;
        void fetch(`/api/organizations/metrics?orgIds=${encodeURIComponent(organizationId)}`, {
            credentials: 'same-origin',
        })
            .then(async (res) => {
            if (!res.ok || !active) {
                return;
            }
            const json = (await res.json()) as OrganizationMetricsResponse;
            setMetrics(json.metrics[0] ?? null);
            setSnapshotUpdatedAt(json.snapshotUpdatedAtByOrgId?.[organizationId] ?? null);
        })
            .catch(() => {
            if (active) {
                setMetrics(null);
                setSnapshotUpdatedAt(null);
            }
        });
        return () => {
            active = false;
        };
    }, [organizationId]);
    return (<div className="space-y-6">


      <div className="grid gap-4 md:grid-cols-3">


        <Card padding="md">


          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">


            {'Activity score'}


          </div>


          <div className="mt-3 text-2xl font-semibold text-nb-text">


            {metrics ? metrics.activityScore.toFixed(1) : '--'}


          </div>


        </Card>


        <Card padding="md">


          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">


            {'Task diversity'}


          </div>


          <div className="mt-3 text-2xl font-semibold text-nb-text">


            {metrics ? `${(metrics.taskDiversityIndex * 100).toFixed(1)}%` : '--'}


          </div>


        </Card>


        <Card padding="md">


          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">


            {'Metrics snapshot'}


          </div>


          <div className="mt-3 text-lg font-semibold text-nb-text">


            {snapshotUpdatedAt ? new Date(snapshotUpdatedAt).toLocaleString(locale) : '--'}


          </div>


        </Card>


      </div>





      <div>


        <div className="mb-3">


          <h2 className="text-lg font-semibold text-nb-text">


            <Gauge className="mr-2 inline h-4 w-4 text-sky-300" aria-hidden />
            {t('dashboard.org.organizationHealthTitle')}


          </h2>


          <p className="mt-1 text-xs text-nb-text-muted">


            {t('dashboard.org.organizationHealthSubtitle')}


          </p>


        </div>


        <OrganizationMetricsPanel metrics={metrics} labels={{
            empty: t('dashboard.org.organizationHealthEmpty'),
            activityScore: t('dashboard.org.activityScore'),
            taskDiversityIndex: t('dashboard.org.taskDiversityIndex'),
            governanceClosureRate: t('dashboard.org.governanceClosureRate'),
        }}/>


      </div>





      <OrganizationOrchestrationGraphPanel organizationId={organizationId}/>





      <OrganizationActivityTimeline organizationId={organizationId} metricsSnapshotUpdatedAt={snapshotUpdatedAt}/>


    </div>);
}
