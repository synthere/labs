'use client';

import { Alert, Button, Card, Input, Label } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';

type OnboardingStepBasicProps = {
  orgName: string;
  startupCredits: string;
  onOrgNameChange: (value: string) => void;
  onStartupCreditsChange: (value: string) => void;
  onNext: () => void;
  disabled: boolean;
  availableCredits?: number | null;
  creditsLoading?: boolean;
  creditsError?: string | null;
};

export default function OnboardingStepBasic({
  orgName,
  startupCredits,
  onOrgNameChange,
  onStartupCreditsChange,
  onNext,
  disabled,
  availableCredits,
  creditsLoading = false,
  creditsError = null,
}: OnboardingStepBasicProps) {
  const { t } = useLanguage();

  const startupCreditsNum = Number(startupCredits);
  const hasNumericEntry =
    startupCredits.trim() !== '' && Number.isFinite(startupCreditsNum);
  const exceedsBalance =
    typeof availableCredits === 'number' &&
    hasNumericEntry &&
    startupCreditsNum > availableCredits;

  return (
    <Card padding="lg">
      <h2 className="text-xs font-medium text-nb-text">{t('dashboard.onboarding.step1Title')}</h2>
      <p className="mt-2 text-xs text-nb-text-muted">{t('dashboard.onboarding.step1Body')}</p>
      <div className="mt-6 space-y-3">
        <div className="space-y-2">
          <Label>{t('dashboard.org.orgNamePlaceholder')}</Label>
          <Input
            value={orgName}
            onChange={(e) => onOrgNameChange(e.target.value)}
            placeholder={t('dashboard.org.orgNamePlaceholder')}
            required
          />
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label>{t('dashboard.onboarding.startupCreditsLabel')}</Label>
            {creditsLoading ? (
              <span className="text-[11px] text-nb-text-muted">Loading your balance…</span>
            ) : typeof availableCredits === 'number' ? (
              <button
                type="button"
                className="text-[11px] text-nb-text-muted underline-offset-2 hover:text-nb-text hover:underline"
                onClick={() => onStartupCreditsChange(String(availableCredits))}
                title="Use all available credits"
              >
                Available: {availableCredits.toLocaleString()} · use max
              </button>
            ) : null}
          </div>
          <Input
            type="number"
            min={0}
            step="0.01"
            max={typeof availableCredits === 'number' ? availableCredits : undefined}
            value={startupCredits}
            onChange={(e) => onStartupCreditsChange(e.target.value)}
            placeholder={t('dashboard.onboarding.startupCreditsPlaceholder')}
          />
          <p className="text-xs text-nb-text-muted">{t('dashboard.onboarding.startupCreditsHint')}</p>
          {exceedsBalance && (
            <p className="text-xs text-nb-danger">
              Exceeds your available balance ({availableCredits!.toLocaleString()}). Lower the amount to continue.
            </p>
          )}
        </div>
        {creditsError && (
          <Alert variant="warning">
            Could not load your credit balance: {creditsError}. You can still continue with an amount of 0, or retry after refreshing the page.
          </Alert>
        )}
        <Button
          variant="primary"
          size="md"
          onClick={onNext}
          disabled={disabled || exceedsBalance}
          loading={creditsLoading}
        >
          {exceedsBalance
            ? 'Insufficient credit'
            : creditsLoading
              ? 'Checking balance…'
              : t('dashboard.onboarding.next')}
        </Button>
      </div>
    </Card>
  );
}
