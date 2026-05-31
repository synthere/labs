'use client';

import { useMemo, type ReactNode } from 'react';
import { Bot, Building2, Coins, type LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import type { DashboardAggStats } from './load-dashboard-initial';

type Props = {
  stats: DashboardAggStats;
  organizationsCount: number;
};

const kpiCardClass = 'h-full border-white/[0.06]';

function cellShell(children: ReactNode) {
  return (
    <div className="min-w-0 lg:border-l lg:border-white/[0.06] lg:pl-3 first:lg:border-l-0 first:lg:pl-0">
      {children}
    </div>
  );
}

function KpiStatCard({
  label,
  valueText,
  icon: Icon,
}: {
  label: string;
  valueText: string;
  icon: LucideIcon;
}) {
  return (
    <Card padding="none" className={kpiCardClass}>
      <div className="flex h-full flex-col gap-2.5 px-5 py-4">
        <div className="flex items-center gap-2 text-nb-text-muted/90">
          <Icon className="h-4 w-4 shrink-0" aria-hidden />
          <p className="text-[11px] font-medium uppercase tracking-[0.12em]">{label}</p>
        </div>
        <p className="text-3xl font-semibold tabular-nums leading-none tracking-tight text-nb-text md:text-4xl">
          {valueText}
        </p>
      </div>
    </Card>
  );
}

export default function DashboardKpiRibbon({ stats, organizationsCount }: Props) {
  const { t, localeTag } = useLanguage();
  const creditUnit = t('dashboard.finance.creditUnit');

  const compactNumberFormatter = useMemo(
    () =>
      new Intl.NumberFormat(localeTag, {
        notation: 'compact',
        maximumFractionDigits: 1,
      }),
    [localeTag],
  );

  const integerFormatter = useMemo(
    () =>
      new Intl.NumberFormat(localeTag, {
        maximumFractionDigits: 0,
      }),
    [localeTag],
  );

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-0 lg:gap-y-3">
      {cellShell(
        <KpiStatCard
          label={t('dashboard.overview.statOrganizations')}
          valueText={compactNumberFormatter.format(organizationsCount)}
          icon={Building2}
        />,
      )}
      {cellShell(
        <KpiStatCard
          label={t('dashboard.overview.statAiEmployees')}
          valueText={compactNumberFormatter.format(stats.totalEmployees)}
          icon={Bot}
        />,
      )}
      {cellShell(
        <Card padding="none" className={kpiCardClass}>
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 border-b border-white/[0.06] px-5 pb-2.5 pt-3.5 text-nb-text-muted/90">
              <Coins className="h-4 w-4 shrink-0" aria-hidden />
              <p className="text-[11px] font-medium uppercase tracking-[0.12em]">
                {t('dashboard.overview.statCreditsGroupTitle')}
                <span className="font-medium normal-case text-nb-text-muted/55"> · {creditUnit}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2.5 px-5 py-3 sm:items-center sm:py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-3xl font-semibold tabular-nums leading-none tracking-tight text-nb-text md:text-4xl">
                  {integerFormatter.format(stats.totalCreditsBalance)}
                </p>
                <p className="mt-1.5 text-[10px] uppercase tracking-[0.12em] text-nb-text-muted">
                  {t('dashboard.overview.statCreditsBalance')}
                </p>
                <p className="mt-1 max-w-[min(100%,20rem)] text-[9px] leading-snug text-nb-text-muted/60 md:text-[10px]">
                  {t('dashboard.overview.statCreditsBalanceScopeHint')}
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-2 text-right sm:border-l sm:border-white/[0.06] sm:pl-5">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.12em] text-emerald-400/75 md:text-[10px]">
                    {t('dashboard.overview.statCreditsInflows')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums leading-none text-emerald-300 md:text-base">
                    {integerFormatter.format(stats.creditsLedgerInTotal)}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] uppercase tracking-[0.12em] text-rose-400/75 md:text-[10px]">
                    {t('dashboard.overview.statCreditsOutflows')}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums leading-none text-rose-300 md:text-base">
                    {integerFormatter.format(stats.creditsLedgerOutTotal)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Card>,
      )}
    </div>
  );
}
