'use client';

import Link from 'next/link';
import { Button, Card } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';

type OnboardingStepSuccessProps = {
  onBack: () => void;
  onGoToWorkspace: () => void;
};

export default function OnboardingStepSuccess({
  onBack,
  onGoToWorkspace,
}: OnboardingStepSuccessProps) {
  const { t } = useLanguage();

  return (
    <Card padding="lg">
      <div className="flex flex-col items-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-100 text-green-600">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="mt-4 text-lg font-semibold text-nb-text">{t('dashboard.onboarding.successTitle')}</h2>
        <p className="mt-2 text-sm text-nb-text-muted">{t('dashboard.onboarding.successDescription')}</p>
      </div>

      <div className="mt-6 space-y-3">
        <Link
          href="/dashboard/employees"
          className="block rounded-[var(--radius-md)] bg-[#060608] p-4 transition-colors hover:bg-white/[0.08]"
        >
          <span className="text-sm font-medium text-nb-text">{t('dashboard.onboarding.nextActionEmployeesTitle')}</span>
          <p className="mt-1 text-xs text-nb-text-muted">{t('dashboard.onboarding.nextActionEmployeesDesc')}</p>
        </Link>
        <Link
          href="/dashboard/organization"
          className="block rounded-[var(--radius-md)] bg-[#060608] p-4 transition-colors hover:bg-white/[0.08]"
        >
          <span className="text-sm font-medium text-nb-text">{t('dashboard.onboarding.nextActionCharterTitle')}</span>
          <p className="mt-1 text-xs text-nb-text-muted">{t('dashboard.onboarding.nextActionCharterDesc')}</p>
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <Button variant="secondary" size="md" type="button" onClick={onBack}>
          {t('dashboard.onboarding.back')}
        </Button>
        <Button variant="primary" size="md" type="button" onClick={onGoToWorkspace}>
          {t('dashboard.onboarding.goToWorkspace')}
        </Button>
      </div>
    </Card>
  );
}
