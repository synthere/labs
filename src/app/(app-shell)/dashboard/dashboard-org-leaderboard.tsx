'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, Building2, Trophy } from 'lucide-react';
import { Card } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import type { DashboardOrgLeaderboardItem } from './load-dashboard-initial';

const TOP_LIMIT = 5;

type Props = {
  items: DashboardOrgLeaderboardItem[];
};

export default function DashboardOrgLeaderboard({ items }: Props) {
  const { t, localeTag } = useLanguage();

  const compactNumberFormatter = useMemo(
    () =>
      new Intl.NumberFormat(localeTag, {
        notation: 'compact',
        maximumFractionDigits: 1,
      }),
    [localeTag],
  );

  const visibleItems = useMemo(
    () =>
      [...items]
        .sort((a, b) => {
          if (b.started7d !== a.started7d) {
            return b.started7d - a.started7d;
          }
          return a.orgName.localeCompare(b.orgName);
        })
        .slice(0, TOP_LIMIT),
    [items],
  );

  return (
    <Card padding="none">
      <div className="flex items-end justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-nb-text">
            <Trophy className="mr-2 inline h-4 w-4 text-amber-300" aria-hidden />
            {t('dashboard.overview.leaderboardTitle')}
          </h2>
          <p className="mt-1 text-xs text-nb-text-muted">
            {t('dashboard.overview.leaderboardSubtitle')}
          </p>
        </div>
        <Link
          href="/dashboard/organization"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-nb-text-muted transition-colors hover:text-nb-text"
        >
          {t('common.viewAll')}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>

      {visibleItems.length === 0 ? (
        <p className="px-5 py-12 text-center text-sm text-nb-text-muted">
          {t('dashboard.overview.leaderboardEmpty')}
        </p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-[10px] font-medium uppercase tracking-[0.12em] text-nb-text-muted">
              <th className="px-5 py-2.5 font-medium">
                {t('dashboard.overview.leaderboardOrganizationHeader')}
              </th>
              <th className="px-3 py-2.5 text-right font-medium">
                {t('dashboard.overview.leaderboardActivityHeader')}
              </th>
              <th className="w-12 px-5 py-2.5" aria-hidden />
            </tr>
          </thead>
          <tbody>
            {visibleItems.map((item, index) => {
              const rankToneClass =
                index === 0
                  ? 'text-amber-300'
                  : index === 1
                    ? 'text-nb-text'
                    : 'text-nb-text-muted';
              const isActive = item.status === 'active';
              const orgIconClass = isActive ? 'text-emerald-300' : 'text-nb-text-muted/60';
              return (
                <tr
                  key={item.organizationId}
                  className="group border-b border-nb-border-subtle/60 transition-colors last:border-b-0 hover:bg-white/[0.02]"
                >
                  <td className="px-5 py-2.5">
                    <Link
                      href={`/dashboard/organization/${item.organizationId}`}
                      className="flex items-center gap-3"
                    >
                      <span
                        className={[
                          'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.02] text-[11px] font-medium tabular-nums',
                          rankToneClass,
                        ].join(' ')}
                      >
                        {index + 1}
                      </span>
                      <Building2
                        className={`h-3.5 w-3.5 shrink-0 ${orgIconClass}`}
                        aria-label={isActive ? 'active' : 'inactive'}
                      />
                      <span className="truncate text-sm font-medium tracking-tight text-nb-text">
                        {item.orgName.trim() || item.organizationId.slice(0, 8)}
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <span className="block text-sm font-semibold tabular-nums leading-none text-nb-text">
                      {compactNumberFormatter.format(item.started7d)}
                    </span>
                    <span className="mt-1 block text-[10px] tabular-nums text-nb-text-muted">
                      {compactNumberFormatter.format(item.openBacklogNow)}
                      {' '}
                      {t('dashboard.overview.leaderboardBacklogSuffix')}
                    </span>
                  </td>
                  <td className="px-5 py-2.5 text-right">
                    <Link
                      href={`/dashboard/organization/${item.organizationId}`}
                      aria-label={t('dashboard.overview.leaderboardCta')}
                      className="inline-flex items-center justify-center text-nb-text-muted transition-colors hover:text-nb-text"
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}
