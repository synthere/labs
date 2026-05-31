'use client';

import { Alert, Button, Card, Input, Label } from '@/components/ui';

import { useLanguage } from '@/lib/i18n/language-context';
import { CharterBriefGenerator } from '@/components/organization/charter/charter-brief-generator';
import type { CharterFormState } from './onboarding-charter-types';

type OnboardingStepCharterProps = {
  charter: CharterFormState;
  onUpdateCharter: <K extends keyof CharterFormState>(field: K, value: string) => void;
  onReplaceCharter?: (fields: CharterFormState) => void;
  onBack: () => void;
  onSubmit: () => void;
  submitting: boolean;
  charterRequiredFilled: boolean;
  submitError?: string | null;
};

const textareaClass =
  'block w-full rounded-[var(--radius-md)] border border-nb-border-subtle px-3 py-2 text-sm placeholder:text-nb-text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-nb-accent';

export default function OnboardingStepCharter({
  charter,
  onUpdateCharter,
  onReplaceCharter,
  onBack,
  onSubmit,
  submitting,
  charterRequiredFilled,
  submitError,
}: OnboardingStepCharterProps) {
  const { t } = useLanguage();

  function applyGeneratedCharter(fields: CharterFormState) {
    if (onReplaceCharter) {
      onReplaceCharter(fields);
    } else {
      (Object.keys(fields) as Array<keyof CharterFormState>).forEach((key) => {
        onUpdateCharter(key, fields[key]);
      });
    }
  }

  return (
    <Card padding="lg">
      <h2 className="text-xs font-medium text-nb-text">{t('dashboard.onboarding.step2Title')}</h2>
      <p className="mt-2 text-xs text-nb-text-muted">{t('dashboard.onboarding.step2Body')}</p>
      <div className="mt-6 space-y-6">
        <CharterBriefGenerator onGenerated={applyGeneratedCharter} collapsible={false} />

        <>
          <div className="flex items-center justify-between border-t border-nb-border-subtle pt-5">
            <div>
              <h3 className="text-sm font-semibold text-nb-text">Review & edit</h3>
              <p className="mt-0.5 text-xs text-nb-text-muted">
                You can edit these fields directly, with or without generating an AI draft above.
              </p>
            </div>
          </div>

            <fieldset className="space-y-4">
              <div>
                <legend className="text-sm font-semibold text-nb-text">
                  {t('dashboard.onboarding.groupCorePositioning')}
                </legend>
                <p className="mt-1 text-xs text-nb-text-muted">
                  {t('dashboard.onboarding.groupCorePositioningDesc')}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{t('dashboard.onboarding.charterVision')}</Label>
                <Input
                  value={charter.vision}
                  onChange={(e) => onUpdateCharter('vision', e.target.value)}
                  placeholder={t('dashboard.onboarding.charterVisionPh')}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>{t('dashboard.onboarding.charterMission')}</Label>
                <Input
                  value={charter.mission}
                  onChange={(e) => onUpdateCharter('mission', e.target.value)}
                  placeholder={t('dashboard.onboarding.charterMissionPh')}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>{t('dashboard.onboarding.charterDomain')}</Label>
                <Input
                  value={charter.domain}
                  onChange={(e) => onUpdateCharter('domain', e.target.value)}
                  placeholder={t('dashboard.onboarding.charterDomainPh')}
                  required
                />
              </div>
            </fieldset>

            <fieldset className="space-y-4 border-t pt-6">
              <div>
                <legend className="text-sm font-semibold text-nb-text">
                  {t('dashboard.onboarding.groupOperationalStrategy')}
                </legend>
                <p className="mt-1 text-xs text-nb-text-muted">
                  {t('dashboard.onboarding.groupOperationalStrategyDesc')}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{t('dashboard.onboarding.charterConstraints')}</Label>
                <textarea
                  value={charter.constraints}
                  onChange={(e) => onUpdateCharter('constraints', e.target.value)}
                  rows={3}
                  className={textareaClass}
                  placeholder={t('dashboard.onboarding.charterConstraintsPh')}
                />
              </div>
              <div className="space-y-2">
                <Label>{t('dashboard.onboarding.charterBudgetPolicy')}</Label>
                <textarea
                  value={charter.budgetPolicy}
                  onChange={(e) => onUpdateCharter('budgetPolicy', e.target.value)}
                  rows={3}
                  className={textareaClass}
                  placeholder={t('dashboard.onboarding.charterBudgetPolicyPh')}
                />
              </div>
            </fieldset>

            <fieldset className="space-y-4 border-t pt-6">
              <div>
                <legend className="text-sm font-semibold text-nb-text">
                  {t('dashboard.onboarding.groupMetricsGovernance')}
                </legend>
                <p className="mt-1 text-xs text-nb-text-muted">
                  {t('dashboard.onboarding.groupMetricsGovernanceDesc')}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{t('dashboard.onboarding.charterSuccessMetrics')}</Label>
                <textarea
                  value={charter.successMetrics}
                  onChange={(e) => onUpdateCharter('successMetrics', e.target.value)}
                  rows={3}
                  className={textareaClass}
                  placeholder={t('dashboard.onboarding.charterSuccessMetricsPh')}
                />
              </div>
              <div className="space-y-2">
                <Label>{t('dashboard.onboarding.charterGovernancePolicy')}</Label>
                <textarea
                  value={charter.governancePolicy}
                  onChange={(e) => onUpdateCharter('governancePolicy', e.target.value)}
                  rows={3}
                  className={textareaClass}
                  placeholder={t('dashboard.onboarding.charterGovernancePolicyPh')}
                />
              </div>
            </fieldset>
        </>

        {submitError && (
          <Alert variant="error">{submitError}</Alert>
        )}

        <div className="space-y-2">
          {!charterRequiredFilled && (
            <p className="text-xs text-nb-text-muted">
              Vision, Mission, and Domain must all be non-empty before continuing.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="md" type="button" onClick={onBack} disabled={submitting}>
              {t('dashboard.onboarding.back')}
            </Button>
            <Button
              variant="primary"
              size="md"
              type="button"
              onClick={onSubmit}
              disabled={submitting || !charterRequiredFilled}
              loading={submitting}
            >
              {submitting
                ? t('dashboard.onboarding.submitting', t('dashboard.onboarding.next'))
                : t('dashboard.onboarding.next')}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
