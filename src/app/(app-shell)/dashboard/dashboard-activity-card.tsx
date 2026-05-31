'use client';

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { Activity, Wallet, Workflow } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import type { DashboardWorkflowStatusBucket } from './load-dashboard-initial';
import type { DashboardActivitySignal } from './activity-signal';
import { getWorkflowBarColor } from './workflow-display';

/** Desktop dual-column: chart area and list scroll area share this height (px). */
const ACTIVITY_DUAL_BODY_HEIGHT_MD = 272;

type Props = {
  workflowStatusCounts: DashboardWorkflowStatusBucket[];
  activitySignals: DashboardActivitySignal[];
  hasAnySignals: boolean;
};

export default function DashboardActivityCard({
  workflowStatusCounts,
  activitySignals,
  hasAnySignals,
}: Props) {
  const { t, msg, localeTag } = useLanguage();

  const workflowStateLabel = useMemo(() => {
    const dash = msg.dashboard as Record<string, unknown>;
    return (dash.workflowStates as Record<string, string>) ?? {};
  }, [msg]);

  const compactNumberFormatter = useMemo(
    () =>
      new Intl.NumberFormat(localeTag, {
        notation: 'compact',
        maximumFractionDigits: 1,
      }),
    [localeTag]
  );

  const workflowChartData = useMemo(
    () =>
      workflowStatusCounts.map((bucket) => ({
        name: workflowStateLabel[bucket.state] ?? bucket.state,
        count: bucket.count,
        state: bucket.state,
      })),
    [workflowStateLabel, workflowStatusCounts]
  );

  const workflowTotal = workflowChartData.reduce((sum, item) => sum + item.count, 0);
  const hasChart = workflowChartData.length > 0;

  const chartTotalCaption: ReactNode = (
    <div className="flex shrink-0 justify-end pb-1.5">
      <div className="text-right">
        <div className="text-lg font-semibold tabular-nums leading-none tracking-tight text-nb-text md:text-xl">
          {compactNumberFormatter.format(workflowTotal)}
        </div>
        <div className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-nb-text-muted">
          {t('dashboard.overview.chartWorkflowTotalHint')}
        </div>
      </div>
    </div>
  );

  const chartFrame = (boxClass: string): ReactNode => (
    <div className={boxClass}>
      {chartTotalCaption}
      <div className="min-h-0 w-full flex-1">{chartSvg}</div>
    </div>
  );

  const chartSvg: ReactNode = (
    <ResponsiveContainer
      width="100%"
      height="100%"
      className="outline-none [&_.recharts-surface]:outline-none [&_.recharts-wrapper]:outline-none [&_rect]:outline-none"
    >
      <BarChart data={workflowChartData} barCategoryGap={14} style={{ outline: 'none' }}>
        <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.08)" />
        <XAxis
          dataKey="name"
          tick={{ fontSize: 10, fill: '#94A3B8' }}
          tickMargin={4}
          interval={0}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fontSize: 10, fill: '#94A3B8' }}
          axisLine={false}
          tickLine={false}
          width={28}
        />
        <Tooltip
          cursor={{ fill: 'rgba(255, 255, 255, 0.05)', stroke: 'transparent', strokeWidth: 0 }}
          contentStyle={{
            background: '#101622',
            border: '1px solid #253143',
            borderRadius: 10,
            fontSize: 12,
          }}
        />
        <Bar
          dataKey="count"
          radius={[4, 4, 0, 0]}
          barSize={14}
          maxBarSize={18}
          activeBar={false}
        >
          {workflowChartData.map((item) => (
            <Cell key={item.name} fill={getWorkflowBarColor(item.state)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );

  const listRows: ReactNode = (
    <ul className="divide-y divide-white/[0.04]">
      {activitySignals.map((signal) => (
        <li key={signal.id}>
          <Link
            href={signal.href}
            className="flex items-center gap-3 py-2.5 transition-colors hover:bg-white/[0.02]"
          >
            <div
              className={`flex shrink-0 items-center justify-center ${
                signal.kind === 'creditImport' ? 'text-emerald-300' : 'text-cyan-300'
              }`}
            >
              {signal.kind === 'creditImport' ? (
                <Wallet className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <Workflow className="h-3.5 w-3.5" aria-hidden />
              )}
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
              <Badge variant={signal.variant} className="shrink-0">
                {signal.badge}
              </Badge>
              <p className="min-w-0 flex-1 truncate text-sm tracking-tight">
                <span className="font-medium text-nb-text">{signal.title}</span>
                <span className="text-nb-text-muted"> · {signal.detail}</span>
                <span className="text-nb-text-muted/70"> · {signal.orgLine}</span>
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );

  const listColumnHead: ReactNode = (
    <p className="px-5 pt-3 text-[10px] font-medium uppercase tracking-[0.12em] text-nb-text-muted md:pt-4">
      {t('dashboard.overview.activityListColumnSubtitle')}
    </p>
  );

  const chartBlock: ReactNode = (
    <div>
      <p className="px-5 pt-3 text-[10px] font-medium uppercase tracking-[0.12em] text-nb-text-muted md:pt-4">
        {t('dashboard.overview.activityChartColumnSubtitle')}
      </p>
      <div className="px-5 pb-3 md:pb-4">
        {chartFrame('flex h-[240px] w-full flex-col md:h-[280px]')}
      </div>
    </div>
  );

  const listBlock: ReactNode = (
    <div>
      {listColumnHead}
      <div className="px-5 pb-3">{listRows}</div>
    </div>
  );

  let body: ReactNode;
  if (!hasChart && !hasAnySignals) {
    body = (
      <p className="px-5 py-12 text-center text-sm text-nb-text-muted">
        {t('dashboard.overview.activityFeedEmpty')}
      </p>
    );
  } else if (!hasAnySignals) {
    body = chartBlock;
  } else if (!hasChart) {
    body = listBlock;
  } else {
    body = (
      <div
        className="grid grid-cols-1 md:grid-cols-3 md:items-stretch"
        style={
          { '--activity-dual-h': `${ACTIVITY_DUAL_BODY_HEIGHT_MD}px` } as CSSProperties
        }
      >
        <div className="flex min-h-0 flex-col md:col-span-1">
          <p className="px-5 pt-3 text-[10px] font-medium uppercase tracking-[0.12em] text-nb-text-muted md:pt-4">
            {t('dashboard.overview.activityChartColumnSubtitle')}
          </p>
          <div className="flex min-h-0 flex-1 flex-col px-5 pb-3 md:pb-4">
            {chartFrame('flex h-[240px] w-full flex-col md:h-[var(--activity-dual-h)] md:min-h-0')}
          </div>
        </div>
        <div className="flex min-h-0 flex-col border-t border-nb-border-subtle md:col-span-2 md:border-l md:border-t-0">
          {listColumnHead}
          <div className="flex min-h-0 flex-1 flex-col px-5 pb-3 md:pb-4">
            <div className="min-h-0 w-full flex-1 overflow-x-hidden overflow-y-auto md:h-[var(--activity-dual-h)] md:flex-none md:overflow-y-auto">
              {listRows}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Card padding="none" className="border-transparent">
      <div className="px-5 py-4">
        <h2 className="text-base font-semibold tracking-tight text-nb-text">
          <Activity className="mr-2 inline h-4 w-4 text-nb-text-muted" aria-hidden />
          {t('dashboard.overview.activitySectionTitle')}
        </h2>
        <p className="mt-1 text-xs text-nb-text-muted">
          {t('dashboard.overview.activityCombinedSubtitle')}
        </p>
      </div>

      {body}
    </Card>
  );
}
