'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, PageHeader } from '@/components/ui';
import StepBar from '@/components/ui/StepBar';
import { useLanguage } from '@/lib/i18n/language-context';
import type { CharterFormState } from './onboarding/onboarding-charter-types';
import OnboardingStepBasic from './onboarding/onboarding-step-basic';
import OnboardingStepCharter from './onboarding/onboarding-step-charter';
import OnboardingStepSuccess from './onboarding/onboarding-step-success';


const EMPTY_CHARTER: CharterFormState = {
  vision: '',
  mission: '',
  domain: '',
  constraints: '',
  budgetPolicy: '',
  successMetrics: '',
  governancePolicy: '',
};

export function buildCharterPayload(charter: CharterFormState) {
  return {
    vision: charter.vision.trim(),
    mission: charter.mission.trim(),
    domain: charter.domain.trim(),
    constraintsJson: { notes: charter.constraints.trim() },
    budgetPolicyJson: { notes: charter.budgetPolicy.trim() },
    successMetricsJson: { notes: charter.successMetrics.trim() },
    governancePolicyJson: { notes: charter.governancePolicy.trim() },
  };
}

export function OrganizationOnboardingWizard() {
  const { t } = useLanguage();
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [orgName, setOrgName] = useState('');
  const [startupCredits, setStartupCredits] = useState('');
  const [charter, setCharter] = useState<CharterFormState>(EMPTY_CHARTER);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [availableCredits, setAvailableCredits] = useState<number | null>(null);
  const [creditsLoading, setCreditsLoading] = useState(true);
  const [creditsError, setCreditsError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setCreditsLoading(true);
    void (async () => {
      try {
        const res = await fetch('/api/users/self/credit-wallet', { credentials: 'same-origin' });
        const json = (await res.json()) as { creditBalance?: number; error?: string };
        if (!active) return;
        if (res.ok && typeof json.creditBalance === 'number') {
          setAvailableCredits(json.creditBalance);
          setCreditsError(null);
        } else {
          setCreditsError(json.error ?? `Could not load your credit balance (${res.status})`);
        }
      } catch (err) {
        if (!active) return;
        setCreditsError(err instanceof Error ? err.message : String(err));
      } finally {
        if (active) setCreditsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  function updateCharter<K extends keyof CharterFormState>(field: K, value: string) {
    setCharter((prev) => ({ ...prev, [field]: value }));
  }

  function parseStartupCreditsInput(): number | null {
    if (startupCredits.trim() === '') {
      return 0;
    }
    const amount = Number(startupCredits);
    if (!Number.isFinite(amount) || amount < 0) {
      return null;
    }
    return amount;
  }

  function handleNextFromStep1() {
    if (!orgName.trim()) {
      return;
    }
    const parsedAmount = parseStartupCreditsInput();
    if (parsedAmount === null) {
      setMessage({ type: 'error', text: t('dashboard.onboarding.startupCreditsInvalid') });
      return;
    }
    if (typeof availableCredits === 'number' && parsedAmount > availableCredits) {
      setMessage({
        type: 'error',
        text: `Startup credits (${parsedAmount.toLocaleString()}) exceed your available balance (${availableCredits.toLocaleString()}). Lower the amount, or set it to 0 — you can fund the organization later.`,
      });
      return;
    }
    setMessage(null);
    setStep(2);
  }

  async function handleSubmitOrgAndCharter() {
    if (!orgName.trim()) {
      return;
    }
    const parsedStartupCredits = parseStartupCreditsInput();
    if (parsedStartupCredits === null) {
      setMessage({ type: 'error', text: t('dashboard.onboarding.startupCreditsInvalid') });
      return;
    }
    setSubmitting(true);
    setMessage(null);
    try {
      const orgRes = await fetch('/api/organizations', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: orgName.trim(),
          startupCredits: parsedStartupCredits,
        }),
      });
      const orgJson = (await orgRes.json()) as { organization?: { id: string }; error?: string };
      if (!orgRes.ok || !orgJson.organization?.id) {
        const rawError = orgJson.error ?? orgRes.statusText;
        const friendly = rawError.toLowerCase().includes('insufficient')
          ? `Your personal credit balance is lower than the startup amount you chose${
              typeof availableCredits === 'number'
                ? ` (available: ${availableCredits.toLocaleString()})`
                : ''
            }. Go back to step 1 and lower the startup credits (or set them to 0 — you can fund the organization later).`
          : rawError;
        setMessage({ type: 'error', text: friendly });
        return;
      }
      const newOrgId = orgJson.organization.id;

      const charterRes = await fetch(`/api/organizations/${newOrgId}/charter`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildCharterPayload(charter)),
      });
      const charterJson = (await charterRes.json()) as { error?: string };
      if (!charterRes.ok) {
        setMessage({ type: 'error', text: charterJson.error ?? charterRes.statusText });
        return;
      }

      setStep(3);
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setSubmitting(false);
    }
  }

  const charterRequiredFilled =
    charter.vision.trim() !== '' && charter.mission.trim() !== '' && charter.domain.trim() !== '';

  return (
    <div>
      <PageHeader
        title={t('dashboard.onboarding.title')}
        subtitle={t('dashboard.onboarding.subtitle')}
        note={t('dashboard.onboarding.note')}
        actions={
          <Link
            href="/dashboard/organization"
            className="inline-flex items-center justify-center rounded-[var(--radius-lg)] bg-[#060608] px-3 py-2 text-sm font-medium text-nb-text-muted transition-colors hover:bg-white/[0.08] hover:text-nb-text"
          >
            {t('dashboard.onboarding.goToDashboard')}
          </Link>
        }
      />

      <Alert variant="warning" className="mb-6">
        {t('dashboard.onboarding.ethicalNotice')}
      </Alert>

      {message && (
        <Alert variant={message.type === 'success' ? 'success' : 'error'} className="mb-6">
          {message.text}
        </Alert>
      )}

      <div className="mb-6">
        <StepBar
          steps={[
            { number: 1, title: t('dashboard.onboarding.step1Title') },
            { number: 2, title: t('dashboard.onboarding.step2Title') },
            { number: 3, title: t('dashboard.onboarding.step3Title') },
          ]}
          currentStep={step}
        />
      </div>

      {step === 1 && (
        <OnboardingStepBasic
          orgName={orgName}
          startupCredits={startupCredits}
          onOrgNameChange={setOrgName}
          onStartupCreditsChange={setStartupCredits}
          onNext={handleNextFromStep1}
          disabled={!orgName.trim() || creditsLoading}
          availableCredits={availableCredits}
          creditsLoading={creditsLoading}
          creditsError={creditsError}
        />
      )}

      {step === 2 && (
        <OnboardingStepCharter
          charter={charter}
          onUpdateCharter={updateCharter}
          onReplaceCharter={(fields) => setCharter(fields)}
          onBack={() => setStep(1)}
          onSubmit={() => void handleSubmitOrgAndCharter()}
          submitting={submitting}
          charterRequiredFilled={charterRequiredFilled}
          submitError={message?.type === 'error' ? message.text : null}
        />
      )}

      {step === 3 && (
        <OnboardingStepSuccess onBack={() => setStep(2)} onGoToWorkspace={() => router.push('/dashboard/organization')} />
      )}
    </div>
  );
}
