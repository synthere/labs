'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  FileSignature,
  Gauge,
  Gavel,
  HeartPulse,
  ListTodo,
  ShieldAlert,
  UserPlus,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import type {
  OrgCommandAlerts,
  OrgTodayAction,
  OrgTodayActionKind,
} from '@/app/(app-shell)/dashboard/organization/[organizationId]/load-org-overview';

type Props = {
  organizationId: string;
  alerts: OrgCommandAlerts;
  todayActions: OrgTodayAction[];
  charterCompletion: { filled: number; total: number } | null;
  activeEmployeeCount: number;
  governanceClosureRate: number | null;
  weeklyRevenue: number;
};

type AlertCellTone = 'error' | 'warning' | 'success' | 'muted';

type AlertCell = {
  key: 'failed' | 'offers' | 'governance';
  label: string;
  count: number;
  icon: LucideIcon;
  tone: AlertCellTone;
  href: string;
};

const ALERT_TONE_CLASS: Record<AlertCellTone, { icon: string }> = {
  error: { icon: 'text-red-300' },
  warning: { icon: 'text-amber-300' },
  success: { icon: 'text-emerald-300' },
  muted: { icon: 'text-nb-text-muted' },
};

const ACTION_ICON: Record<OrgTodayActionKind, LucideIcon> = {
  failedTask: ShieldAlert,
  openRequest: UserPlus,
  governance: Gavel,
};

const ACTION_VARIANT: Record<OrgTodayActionKind, 'error' | 'warning' | 'default'> = {
  failedTask: 'error',
  openRequest: 'warning',
  governance: 'warning',
};

export function OrganizationCommandCenter({
  organizationId,
  alerts,
  todayActions,
  charterCompletion,
  activeEmployeeCount,
  governanceClosureRate,
  weeklyRevenue,
}: Props) {
  const { t, localeTag } = useLanguage();
  const basePath = `/dashboard/organization/${organizationId}`;

  const compactNumberFormatter = useMemo(
    () =>
      new Intl.NumberFormat(localeTag, {
        notation: 'compact',
        maximumFractionDigits: 1,
      }),
    [localeTag],
  );

  const alertCells: AlertCell[] = [
    {
      key: 'failed',
      label: t('dashboard.orgCommand.failedTasksLabel'),
      count: alerts.failedTasks7d,
      icon: ShieldAlert,
      tone: alerts.failedTasks7d > 0 ? 'error' : 'success',
      href: `${basePath}/execution`,
    },
    {
      key: 'offers',
      label: t('dashboard.orgCommand.pendingOffersLabel'),
      count: alerts.pendingOffers,
      icon: UserPlus,
      tone: alerts.pendingOffers > 0 ? 'warning' : 'success',
      href: `/dashboard/organization/staffing?organizationId=${organizationId}`,
    },
    {
      key: 'governance',
      label: t('dashboard.orgCommand.openGovernanceLabel'),
      count: alerts.openGovernanceEvents,
      icon: Gavel,
      tone: alerts.openGovernanceEvents > 0 ? 'warning' : 'success',
      href: `${basePath}/governance`,
    },
  ];

  const totalAlerts =
    alerts.failedTasks7d + alerts.pendingOffers + alerts.openGovernanceEvents;

  const charterValue = charterCompletion
    ? `${charterCompletion.filled}/${charterCompletion.total}`
    : '—';
  const governanceValue =
    governanceClosureRate === null || !Number.isFinite(governanceClosureRate)
      ? '—'
      : `${(governanceClosureRate * 100).toFixed(1)}%`;
  const creditUnit = t('dashboard.finance.creditUnit', 'Cr');

  const healthCells: Array<{
    key: string;
    label: string;
    value: string;
    icon: LucideIcon;
    iconClass: string;
  }> = [
    {
      key: 'charter',
      label: t('dashboard.orgOverview.charterCompletion'),
      value: charterValue,
      icon: FileSignature,
      iconClass: 'text-cyan-300',
    },
    {
      key: 'employees',
      label: t('dashboard.orgOverview.activeExecution'),
      value: compactNumberFormatter.format(activeEmployeeCount),
      icon: Bot,
      iconClass: 'text-emerald-300',
    },
    {
      key: 'governance',
      label: t('dashboard.orgOverview.governanceClosure'),
      value: governanceValue,
      icon: HeartPulse,
      iconClass: 'text-sky-300',
    },
    {
      key: 'revenue',
      label: t('dashboard.orgOverview.weeklyRevenue'),
      value: `${compactNumberFormatter.format(weeklyRevenue)} ${creditUnit}`,
      icon: Wallet,
      iconClass: 'text-violet-300',
    },
  ];

  return (
    <div className="space-y-5">
      <Card padding="none">
        <div className="flex flex-col gap-1 px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-nb-text">
              <AlertTriangle className="mr-2 inline h-4 w-4 text-amber-300" aria-hidden />
              {t('dashboard.orgCommand.alertsTitle')}
            </h2>
            {totalAlerts === 0 ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                {t('dashboard.orgCommand.alertsAllClear')}
              </span>
            ) : null}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-3">
          {alertCells.map((cell) => {
            const tone = ALERT_TONE_CLASS[cell.tone];
            const Icon = cell.icon;
            return (
              <Link
                key={cell.key}
                href={cell.href}
                className="group flex items-start gap-3 rounded-[var(--radius-xl)] px-4 py-3 transition-colors hover:bg-white/[0.04]"
              >
                <Icon className={`h-5 w-5 shrink-0 ${tone.icon}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-nb-text-muted">
                    {cell.label}
                  </p>
                  <p className="mt-1.5 text-2xl font-semibold tabular-nums text-nb-text">
                    {compactNumberFormatter.format(cell.count)}
                  </p>
                </div>
                <ArrowRight
                  className="mt-1 h-4 w-4 shrink-0 text-nb-text-muted transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            );
          })}
        </div>
      </Card>

      <Card padding="none">
        <div className="flex items-end justify-between gap-3 px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-nb-text">
              <ListTodo className="mr-2 inline h-4 w-4 text-cyan-300" aria-hidden />
              {t('dashboard.orgCommand.actionsTitle')}
            </h2>
            <p className="mt-1 text-xs text-nb-text-muted">
              {t('dashboard.orgCommand.actionsSubtitle')}
            </p>
          </div>
        </div>
        {todayActions.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-nb-text-muted">
            {t('dashboard.orgCommand.actionsEmpty')}
          </p>
        ) : (
          <ul className="divide-y divide-nb-border-subtle/60">
            {todayActions.map((action) => {
              const Icon = ACTION_ICON[action.kind];
              const variant = ACTION_VARIANT[action.kind];
              const kindLabel =
                action.kind === 'failedTask'
                  ? t('dashboard.orgCommand.kindFailedTask')
                  : action.kind === 'governance'
                    ? t('dashboard.orgCommand.kindGovernance')
                    : t('dashboard.orgCommand.kindOpenRequest');
              const ctaLabel =
                action.kind === 'failedTask'
                  ? t('dashboard.orgCommand.resolveInExecution')
                  : action.kind === 'governance'
                    ? t('dashboard.orgCommand.resolveInGovernance')
                    : t('dashboard.orgCommand.resolveInStaffing');
              return (
                <li key={action.id}>
                  <Link
                    href={action.href}
                    className="flex items-start gap-3 px-5 py-4 transition-colors hover:bg-white/[0.02]"
                  >
                    <div
                      className={[
                        'mt-0.5 flex shrink-0 items-center justify-center',
                        action.kind === 'failedTask'
                          ? 'text-red-300'
                          : action.kind === 'governance'
                            ? 'text-amber-300'
                            : 'text-cyan-300',
                      ].join(' ')}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={variant}>{kindLabel}</Badge>
                        <p className="truncate text-sm font-medium text-nb-text">
                          {action.title || action.id.slice(0, 8)}
                        </p>
                      </div>
                      {action.detail ? (
                        <p className="mt-1 truncate text-sm text-nb-text-muted">{action.detail}</p>
                      ) : null}
                    </div>
                    <div className="hidden shrink-0 text-right text-xs text-nb-text-muted sm:block">
                      <span className="inline-flex items-center gap-1 text-nb-accent">
                        {ctaLabel}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      </span>
                      {action.createdAt ? (
                        <div className="mt-1">
                          {new Date(action.createdAt).toLocaleString(localeTag, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card padding="none">
        <div className="px-5 py-4">
          <h2 className="text-lg font-semibold text-nb-text">
            <Gauge className="mr-2 inline h-4 w-4 text-sky-300" aria-hidden />
            {t('dashboard.orgCommand.healthTitle')}
          </h2>
          <p className="mt-1 text-xs text-nb-text-muted">
            {t('dashboard.orgCommand.healthSubtitle')}
          </p>
        </div>
        <div className="grid grid-cols-2 divide-y divide-nb-border-subtle md:grid-cols-4 md:divide-x md:divide-y-0">
          {healthCells.map((cell) => {
            const Icon = cell.icon;
            return (
              <div key={cell.key} className="p-5">
                <div className="flex items-start gap-3">
                  <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${cell.iconClass}`} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-nb-text-muted">
                      {cell.label}
                    </p>
                    <p className="mt-2 text-3xl font-semibold tabular-nums leading-tight tracking-tight text-nb-text">
                      {cell.value}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
