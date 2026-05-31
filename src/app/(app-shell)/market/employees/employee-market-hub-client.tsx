'use client';

import { useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/ui';
import { GlyphEmployeeMarket } from '@/components/icons/shell-nav';
import { useLanguage } from '@/lib/i18n/language-context';
import EmployeesMarketPage from '@/app/(app-shell)/market/employees/market-employees-page-client';
import MyAgentPageClient from '@/app/(app-shell)/my-agent/my-agent-page-client';
import type { MarketEmployeesInitialPayload } from '@/app/(app-shell)/market/employees/load-market-employees-initial';
import type { MyAgentInitialPayload } from '@/app/(app-shell)/my-agent/load-my-agent-initial';

const TAB_MY_AGENT = 'my-agent';
const PATH = '/capability-market/employees';

function parseTab(raw: string | null): 'browse' | 'my-agent' {
  return raw === TAB_MY_AGENT ? 'my-agent' : 'browse';
}

type Props = {
  marketInitial: MarketEmployeesInitialPayload;
  myAgentInitial: MyAgentInitialPayload;
};

export function EmployeeMarketHubClient({ marketInitial, myAgentInitial }: Props) {
  const { t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = useMemo(() => parseTab(searchParams.get('tab')), [searchParams]);

  const setTab = useCallback(
    (next: 'browse' | 'my-agent') => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === 'browse') {
        params.delete('tab');
      } else {
        params.set('tab', TAB_MY_AGENT);
      }
      const q = params.toString();
      router.replace(q ? `${PATH}?${q}` : PATH);
    },
    [router, searchParams],
  );

  const subtitle =
    tab === 'my-agent'
      ? t('market.employees.hubSubtitleMyAgent')
      : t('market.employees.hubSubtitleBrowse');

  /** Match shell nav: icon does not change when switching Browse / Profiles & keys. */
  const headerIcon = (
    <GlyphEmployeeMarket className="h-7 w-7 shrink-0 text-cyan-300" aria-hidden />
  );

  const tabBase =
    'inline-flex items-center border-b-2 px-1 py-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-nb-accent';
  const tabInactive = 'border-transparent text-nb-text-muted hover:text-nb-text';
  const tabActive = 'border-nb-accent text-nb-text';

  return (
    <main className="space-y-6">
      <PageHeader variant="plain" title={t('market.employees.title')} subtitle={subtitle} icon={headerIcon} />

      <div
        role="tablist"
        aria-label={t('market.employees.title')}
        className="-mb-px flex flex-wrap gap-5 border-b border-nb-border-subtle"
      >
        <button
          type="button"
          role="tab"
          id="employee-market-tab-browse"
          aria-controls="employee-market-panel"
          aria-selected={tab === 'browse'}
          className={`${tabBase} ${tab === 'browse' ? tabActive : tabInactive}`}
          onClick={() => setTab('browse')}
        >
          {t('market.employees.tabBrowse')}
        </button>
        <button
          type="button"
          role="tab"
          id="employee-market-tab-my-agent"
          aria-controls="employee-market-panel"
          aria-selected={tab === 'my-agent'}
          className={`${tabBase} ${tab === 'my-agent' ? tabActive : tabInactive}`}
          onClick={() => setTab('my-agent')}
        >
          {t('market.employees.tabMyAgent')}
        </button>
      </div>

      <div id="employee-market-panel" role="tabpanel" aria-labelledby={tab === 'browse' ? 'employee-market-tab-browse' : 'employee-market-tab-my-agent'}>
        {tab === 'browse' ? (
          <EmployeesMarketPage initialData={marketInitial} variant="embedded" />
        ) : (
          <MyAgentPageClient initialData={myAgentInitial} embedded />
        )}
      </div>
    </main>
  );
}
