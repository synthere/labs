'use client';
import { useEffect, useState } from 'react';
import { FileSignature, ListChecks } from 'lucide-react';
import { Alert, Badge, Button, Card, DataTable, Input, Label } from '@/components/ui';
import { GoalIcon, InitiativeIcon, RiskIcon, AssumptionIcon } from '@/components/icons/strategic-plan-icons';
import { useLanguage } from '@/lib/i18n/language-context';
import type { OrchestrationGraphSnapshot } from '@/types/orchestration-graph';
import type { CharterVersion, OrganizationCharterSnapshot, StrategicPlan, StrategicPlanAssumption, StrategicPlanGoal, StrategicPlanInitiative, StrategicPlanRisk, } from '@/types/organization-charter';

type CharterFormState = {
  vision: string;
  mission: string;
  domain: string;
  constraints: string;
  budgetPolicy: string;
  successMetrics: string;
  governancePolicy: string;
};

type Props = {
  organizationId: string;
  fallbackDomain?: string;
  fallbackGovernanceNotes?: string;
};

const EMPTY_FORM: CharterFormState = {
  vision: '',
  mission: '',
  domain: '',
  constraints: '',
  budgetPolicy: '',
  successMetrics: '',
  governancePolicy: '',
};

function readNotes(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    if (Object.keys(obj).length === 0) {
      return '';
    }
    const notes = obj.notes;
    if (typeof notes === 'string') return notes;
    return JSON.stringify(value, null, 2);
  }
  return JSON.stringify(value, null, 2);
}

function buildCharterFormState(
  version: CharterVersion | null,
  fallbackDomain?: string,
  fallbackGovernanceNotes?: string,
): CharterFormState {
  if (!version) {
    return {
      ...EMPTY_FORM,
      domain: fallbackDomain ?? '',
      constraints: fallbackGovernanceNotes ?? '',
      governancePolicy: fallbackGovernanceNotes ?? '',
    };
  }
  return {
    vision: version.vision,
    mission: version.mission,
    domain: version.domain || fallbackDomain || '',
    constraints: readNotes(version.constraintsJson),
    budgetPolicy: readNotes(version.budgetPolicyJson),
    successMetrics: readNotes(version.successMetricsJson),
    governancePolicy: readNotes(version.governancePolicyJson),
  };
}

function CharterReadonlyField({ label, value }: { label: string; value: string }) {
  const trimmed = value.trim();
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-nb-text">{label}</p>
      <div
        className="min-h-[2.5rem] whitespace-pre-wrap rounded-[var(--radius-md)] border border-solid border-white/[0.06] bg-nb-surface/40 px-3 py-2 text-sm text-nb-text"
        aria-label={trimmed === '' ? `${label} (empty)` : undefined}
      >
        {trimmed !== '' ? value : null}
      </div>
    </div>
  );
}

function formatPlanList<T extends { title: string }>(items: T[]): T[] {
  return Array.isArray(items) ? items : [];
}

function strategicPlanBadgeVariant(status: StrategicPlan['status']): 'default' | 'success' | 'warning' | 'error' | 'muted' {
  switch (status) {
    case 'approved': return 'success';
    case 'pending_approval': return 'warning';
    case 'rejected': return 'error';
    case 'superseded':
    case 'archived': return 'muted';
    default: return 'default';
  }
}

const textareaClass =
  'block w-full rounded-[var(--radius-md)] border border-solid border-white/[0.09] bg-nb-surface px-3 py-2 text-sm text-nb-text placeholder:text-nb-text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-nb-accent transition-colors';

function FieldGroup({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="border-b border-solid border-white/[0.06] pb-2">
        <h3 className="text-sm font-semibold text-nb-text">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-nb-text-muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}

function CollapsibleSection({
  icon,
  title,
  count,
  defaultOpen = false,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className="group rounded-[var(--radius-md)] border border-solid border-white/[0.06] bg-nb-surface/60"
    >
      <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm font-semibold text-nb-text marker:hidden">
        <span className="flex items-center gap-1.5">
          {icon}
          {title}
          {typeof count === 'number' && (
            <Badge variant="muted">{count}</Badge>
          )}
        </span>
        <span className="text-[11px] text-nb-text-muted transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="border-t border-solid border-white/[0.06] px-3 py-3">{children}</div>
    </details>
  );
}

export function OrganizationCharterPanel({ organizationId, fallbackDomain, fallbackGovernanceNotes }: Props) {
  const { t } = useLanguage();
  const locale = 'en-US';
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [regeneratingFromRejection, setRegeneratingFromRejection] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [planningHorizon, setPlanningHorizon] = useState('30d');
  const [rejectionReason, setRejectionReason] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [charter, setCharter] = useState<OrganizationCharterSnapshot | null>(null);
  const [strategicPlan, setStrategicPlan] = useState<StrategicPlan | null>(null);
  const [form, setForm] = useState<CharterFormState>({
    ...EMPTY_FORM,
    domain: fallbackDomain ?? '',
    constraints: fallbackGovernanceNotes ?? '',
    governancePolicy: fallbackGovernanceNotes ?? '',
  });
  const [isEditingCharter, setIsEditingCharter] = useState(false);

  useEffect(() => {
    let active = true;
    async function load(silent = false) {
      if (!silent) setLoading(true);
      try {
        const [charterRes, planRes] = await Promise.all([
          fetch(`/api/organizations/${encodeURIComponent(organizationId)}/charter`, { credentials: 'same-origin' }),
          fetch(`/api/organizations/${encodeURIComponent(organizationId)}/strategic-plan`, { credentials: 'same-origin' }),
        ]);
        const charterJson = (await charterRes.json()) as { charter?: OrganizationCharterSnapshot | null; error?: string };
        const planJson = (await planRes.json()) as { strategicPlan?: StrategicPlan | null; error?: string };
        if (!active) return;
        if (!charterRes.ok) throw new Error(charterJson.error ?? charterRes.statusText);
        if (!planRes.ok) throw new Error(planJson.error ?? planRes.statusText);
        setCharter(charterJson.charter ?? null);
        setStrategicPlan(planJson.strategicPlan ?? null);
        setForm(
          buildCharterFormState(
            charterJson.charter?.currentVersion ?? null,
            fallbackDomain,
            fallbackGovernanceNotes,
          ),
        );
        setIsEditingCharter(false);
      } catch (error) {
        if (!active) return;
        setMessage({ type: 'error', text: error instanceof Error ? error.message : String(error) });
      } finally {
        if (active && !silent) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [organizationId, fallbackDomain, fallbackGovernanceNotes]);

  function updateField(field: keyof CharterFormState, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleCancelCharterEdit() {
    setForm(buildCharterFormState(charter?.currentVersion ?? null, fallbackDomain, fallbackGovernanceNotes));
    setIsEditingCharter(false);
  }

  async function handleSaveCharter() {
    setSaving(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/charter`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ ...form, generateStrategicPlan: true, outputLocale: 'en', planningHorizon }),
      });
      const json = (await response.json()) as {
        charter?: OrganizationCharterSnapshot;
        strategicPlan?: StrategicPlan | null;
        generatedStrategicPlan?: boolean;
        artifactError?: string | null;
        error?: string;
      };
      if (!response.ok || !json.charter) throw new Error(json.error ?? response.statusText);
      setCharter(json.charter);
      setForm(
        buildCharterFormState(
          json.charter.currentVersion ?? null,
          fallbackDomain,
          fallbackGovernanceNotes,
        ),
      );
      setIsEditingCharter(false);
      if (json.strategicPlan) { setStrategicPlan(json.strategicPlan); setRejectionReason(''); }
      if (json.artifactError) {
        setMessage({ type: 'success', text: `${t('dashboard.orgWorkspace.charter.msgSaveArtifactFailPrefix')}${json.artifactError}` });
      } else if (json.generatedStrategicPlan) {
        setMessage({ type: 'success', text: t('dashboard.orgWorkspace.charter.msgSaveWithPlan') });
      } else {
        setMessage({ type: 'success', text: t('dashboard.orgWorkspace.charter.msgSaveOnly') });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setSaving(false);
    }
  }

  async function handleRegenerateFromRejection() {
    if (!strategicPlan || strategicPlan.status !== 'rejected') return;
    setRegeneratingFromRejection(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/charter`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ ...form, generateStrategicPlan: true, outputLocale: 'en', planningHorizon, regenerateFromRejectedPlanId: strategicPlan.id }),
      });
      const json = (await response.json()) as {
        charter?: OrganizationCharterSnapshot;
        strategicPlan?: StrategicPlan | null;
        generatedStrategicPlan?: boolean;
        artifactError?: string | null;
        error?: string;
      };
      if (!response.ok || !json.charter) throw new Error(json.error ?? response.statusText);
      setCharter(json.charter);
      setForm(
        buildCharterFormState(
          json.charter.currentVersion ?? null,
          fallbackDomain,
          fallbackGovernanceNotes,
        ),
      );
      setIsEditingCharter(false);
      if (json.strategicPlan) { setStrategicPlan(json.strategicPlan); setRejectionReason(''); }
      if (json.artifactError) {
        setMessage({ type: 'error', text: `${t('dashboard.orgWorkspace.charter.msgSaveArtifactFailPrefix')}${json.artifactError}` });
      } else if (json.generatedStrategicPlan) {
        setMessage({ type: 'success', text: t('dashboard.orgWorkspace.charter.msgRegenerateFromRejectionOk') });
      } else {
        setMessage({ type: 'error', text: t('dashboard.orgWorkspace.charter.msgNoStrategicPlanInResponse') });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setRegeneratingFromRejection(false);
    }
  }

  async function handleApprovePlan() {
    if (!strategicPlan) return;
    setApproving(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/strategic-plan/${encodeURIComponent(strategicPlan.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ decision: 'approve' }),
      });
      const json = (await response.json()) as {
        strategicPlan?: StrategicPlan;
        orchestrationGraph?: OrchestrationGraphSnapshot | null;
        orchestrationGraphError?: string;
        error?: string;
      };
      if (!response.ok || !json.strategicPlan) throw new Error(json.error ?? response.statusText);
      setStrategicPlan(json.strategicPlan);
      setRejectionReason('');
      window.dispatchEvent(new CustomEvent('organization-artifacts-regenerated', {
        detail: { organizationId, orchestrationGraph: json.orchestrationGraph ?? undefined },
      }));
      if (json.orchestrationGraphError) {
        setMessage({ type: 'success', text: `${t('dashboard.orgWorkspace.charter.msgPlanApprovedGraphFailed')}${json.orchestrationGraphError}` });
      } else {
        setMessage({ type: 'success', text: t('dashboard.orgWorkspace.charter.msgPlanApproved') });
      }
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setApproving(false);
    }
  }

  async function handleRejectPlan() {
    if (!strategicPlan) return;
    setRejecting(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/strategic-plan/${encodeURIComponent(strategicPlan.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ decision: 'reject', reason: rejectionReason }),
      });
      const json = (await response.json()) as { strategicPlan?: StrategicPlan; error?: string };
      if (!response.ok || !json.strategicPlan) throw new Error(json.error ?? response.statusText);
      setStrategicPlan(json.strategicPlan);
      setMessage({ type: 'success', text: t('dashboard.orgWorkspace.charter.msgPlanRejected') });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setRejecting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-nb-text">
            <FileSignature className="mr-2 inline h-4 w-4 text-cyan-300" aria-hidden />
            {t('dashboard.orgWorkspace.charter.title')}
          </h2>
          <p className="mt-1 text-sm text-nb-text-muted">{t('dashboard.orgWorkspace.charter.intro')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {charter?.currentVersion && (
            <Badge variant="success">v{charter.currentVersion.versionNumber}</Badge>
          )}
          {charter?.charter && (
            <Badge variant="muted">{charter.charter.status}</Badge>
          )}
        </div>
      </div>

      {message && (
        <Alert variant={message.type === 'success' ? 'success' : 'error'}>{message.text}</Alert>
      )}

      {loading ? (
        <p className="text-sm text-nb-text-muted">{t('dashboard.orgWorkspace.charter.loadingData')}</p>
      ) : (
        <>
          {/* Status overview */}
          <div className="grid gap-3 sm:grid-cols-2">
            <Card padding="sm">
              <p className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">Charter version</p>
              <p className="mt-2 text-xl font-semibold text-nb-text">
                {charter?.currentVersion ? `v${charter.currentVersion.versionNumber}` : '—'}
              </p>
              <p className="mt-1 text-xs text-nb-text-muted">Active charter revision</p>
            </Card>
            <Card padding="sm">
              <p className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">Strategic plan</p>
              <div className="mt-2">
                {strategicPlan
                  ? <Badge variant={strategicPlanBadgeVariant(strategicPlan.status)}>{strategicPlan.status}</Badge>
                  : <p className="text-xl font-semibold text-nb-text">—</p>}
              </div>
              <p className="mt-1 text-xs text-nb-text-muted">
                {strategicPlan
                  ? `${t('dashboard.orgWorkspace.charter.planGeneratedAtLabel')} ${new Date(strategicPlan.generatedAt).toLocaleDateString(locale)}`
                  : 'No strategic draft yet'}
              </p>
            </Card>
          </div>

          {/* Charter form */}
          <Card padding="md">
            <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
              {!isEditingCharter ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsEditingCharter(true)}
                >
                  {t('dashboard.orgWorkspace.charter.btnEditCharter')}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCancelCharterEdit}
                  disabled={saving || regeneratingFromRejection}
                >
                  {t('dashboard.orgWorkspace.charter.btnCancelEdit')}
                </Button>
              )}
            </div>

            {!charter?.currentVersion && !isEditingCharter && (
              <p className="mb-4 text-sm text-nb-text-muted">
                {t('dashboard.orgWorkspace.charter.noCharterReadonlyHint')}
              </p>
            )}

            <div className="space-y-8">
              {/* Group 1: Core positioning */}
              <FieldGroup
                title={t('dashboard.orgWorkspace.charter.sectionCorePositioning')}
                description={t('dashboard.orgWorkspace.charter.sectionCorePositioningDesc')}
              >
                {isEditingCharter ? (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="charter-vision">{t('dashboard.orgWorkspace.charter.labelVision')}</Label>
                      <textarea
                        id="charter-vision"
                        value={form.vision}
                        onChange={(e) => updateField('vision', e.target.value)}
                        rows={3}
                        className={textareaClass}
                        placeholder={t('dashboard.orgWorkspace.charter.phVision')}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="charter-mission">{t('dashboard.orgWorkspace.charter.labelMission')}</Label>
                      <textarea
                        id="charter-mission"
                        value={form.mission}
                        onChange={(e) => updateField('mission', e.target.value)}
                        rows={3}
                        className={textareaClass}
                        placeholder={t('dashboard.orgWorkspace.charter.phMission')}
                      />
                    </div>
                    <div className="space-y-2 lg:col-span-2">
                      <Label htmlFor="charter-domain">{t('dashboard.orgWorkspace.charter.labelDomain')}</Label>
                      <Input
                        id="charter-domain"
                        type="text"
                        value={form.domain}
                        onChange={(e) => updateField('domain', e.target.value)}
                        placeholder={t('dashboard.orgWorkspace.charter.phDomain')}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <CharterReadonlyField
                      label={t('dashboard.orgWorkspace.charter.labelVision')}
                      value={form.vision}
                    />
                    <CharterReadonlyField
                      label={t('dashboard.orgWorkspace.charter.labelMission')}
                      value={form.mission}
                    />
                    <div className="lg:col-span-2">
                      <CharterReadonlyField
                        label={t('dashboard.orgWorkspace.charter.labelDomain')}
                        value={form.domain}
                      />
                    </div>
                  </div>
                )}
              </FieldGroup>

              {/* Group 2: Operational strategy */}
              <FieldGroup
                title={t('dashboard.orgWorkspace.charter.sectionOperationalStrategy')}
                description={t('dashboard.orgWorkspace.charter.sectionOperationalStrategyDesc')}
              >
                {isEditingCharter ? (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="charter-constraints">{t('dashboard.orgWorkspace.charter.labelConstraints')}</Label>
                      <textarea
                        id="charter-constraints"
                        value={form.constraints}
                        onChange={(e) => updateField('constraints', e.target.value)}
                        rows={3}
                        className={textareaClass}
                        placeholder={t('dashboard.orgWorkspace.charter.phConstraints')}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="charter-budget">{t('dashboard.orgWorkspace.charter.labelBudgetPolicy')}</Label>
                      <textarea
                        id="charter-budget"
                        value={form.budgetPolicy}
                        onChange={(e) => updateField('budgetPolicy', e.target.value)}
                        rows={3}
                        className={textareaClass}
                        placeholder={t('dashboard.orgWorkspace.charter.phBudgetPolicy')}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <CharterReadonlyField
                      label={t('dashboard.orgWorkspace.charter.labelConstraints')}
                      value={form.constraints}
                    />
                    <CharterReadonlyField
                      label={t('dashboard.orgWorkspace.charter.labelBudgetPolicy')}
                      value={form.budgetPolicy}
                    />
                  </div>
                )}
              </FieldGroup>

              {/* Group 3: Metrics & governance */}
              <FieldGroup
                title={t('dashboard.orgWorkspace.charter.sectionMetricsGovernance')}
                description={t('dashboard.orgWorkspace.charter.sectionMetricsGovernanceDesc')}
              >
                {isEditingCharter ? (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="charter-metrics">{t('dashboard.orgWorkspace.charter.labelSuccessMetrics')}</Label>
                      <textarea
                        id="charter-metrics"
                        value={form.successMetrics}
                        onChange={(e) => updateField('successMetrics', e.target.value)}
                        rows={3}
                        className={textareaClass}
                        placeholder={t('dashboard.orgWorkspace.charter.phSuccessMetrics')}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="charter-governance">{t('dashboard.orgWorkspace.charter.labelGovernancePolicy')}</Label>
                      <textarea
                        id="charter-governance"
                        value={form.governancePolicy}
                        onChange={(e) => updateField('governancePolicy', e.target.value)}
                        rows={3}
                        className={textareaClass}
                        placeholder={t('dashboard.orgWorkspace.charter.phGovernancePolicy')}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <CharterReadonlyField
                      label={t('dashboard.orgWorkspace.charter.labelSuccessMetrics')}
                      value={form.successMetrics}
                    />
                    <CharterReadonlyField
                      label={t('dashboard.orgWorkspace.charter.labelGovernancePolicy')}
                      value={form.governancePolicy}
                    />
                  </div>
                )}
              </FieldGroup>
            </div>

            {isEditingCharter && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-solid border-white/[0.06] pt-5">
                <div className="flex items-center gap-2">
                  <Label htmlFor="charter-horizon" className="text-xs text-nb-text-muted">
                    {t('dashboard.orgWorkspace.charter.labelPlanningHorizon')}
                  </Label>
                  <Input
                    id="charter-horizon"
                    type="text"
                    value={planningHorizon}
                    onChange={(e) => setPlanningHorizon(e.target.value)}
                    className="w-20 text-sm"
                    aria-label={t('dashboard.orgWorkspace.charter.labelPlanningHorizon')}
                  />
                  <span className="text-[11px] text-nb-text-muted">
                    {t('dashboard.orgWorkspace.charter.planningHorizonHint')}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={handleSaveCharter}
                  disabled={saving || regeneratingFromRejection}
                  loading={saving}
                >
                  {saving
                    ? t('dashboard.orgWorkspace.charter.btnSavingCharter')
                    : t('dashboard.orgWorkspace.charter.btnSaveCharter')}
                </Button>
              </div>
            )}
          </Card>

          {/* Strategic plan section */}
          {!strategicPlan ? (
            <p className="text-sm text-nb-text-muted">{t('dashboard.orgWorkspace.charter.planEmpty')}</p>
          ) : (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-nb-text">
                <ListChecks className="mr-2 inline h-4 w-4 text-emerald-300" aria-hidden />
                {t('dashboard.orgWorkspace.charter.planTitle')}
              </h2>

              {/* Plan summary card */}
              <Card padding="md">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={strategicPlanBadgeVariant(strategicPlan.status)}>
                      {strategicPlan.status}
                    </Badge>
                    {strategicPlan.approvedAt && (
                      <span className="text-xs text-nb-text-muted">
                        {t('dashboard.orgWorkspace.charter.approvedAtLabel')}{' '}
                        {new Date(strategicPlan.approvedAt).toLocaleString(locale)}
                      </span>
                    )}
                    {strategicPlan.rejectedAt && (
                      <span className="text-xs text-nb-text-muted">
                        {t('dashboard.orgWorkspace.charter.rejectedAtLabel')}{' '}
                        {new Date(strategicPlan.rejectedAt).toLocaleString(locale)}
                      </span>
                    )}
                  </div>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-nb-text">{strategicPlan.summary}</p>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-solid border-white/[0.06] pt-4 md:grid-cols-4">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-nb-text-muted">
                      {t('dashboard.orgWorkspace.charter.planHorizonLabel')}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-nb-text">{strategicPlan.planningHorizon}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-nb-text-muted">
                      {t('dashboard.orgWorkspace.charter.planGeneratedAtLabel')}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-nb-text">
                      {new Date(strategicPlan.generatedAt).toLocaleDateString(locale)}
                    </p>
                  </div>
                  {(strategicPlan.planningProvider || strategicPlan.planningModel) && (
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-nb-text-muted">
                        {t('dashboard.orgWorkspace.charter.plannerModelLabel')}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-nb-text">
                        {[strategicPlan.planningProvider, strategicPlan.planningModel].filter(Boolean).join(' / ')}
                      </p>
                    </div>
                  )}
                  {strategicPlan.rejectionReason && (
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-nb-text-muted">Rejection reason</p>
                      <p className="mt-0.5 text-sm text-nb-text-muted">{strategicPlan.rejectionReason}</p>
                    </div>
                  )}
                </div>
              </Card>

              {/* Rejected state */}
              {strategicPlan.status === 'rejected' && (
                <Alert variant="error">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm">{t('dashboard.orgWorkspace.charter.msgPlanRejected')}</p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleRegenerateFromRejection}
                      disabled={saving || regeneratingFromRejection}
                      loading={regeneratingFromRejection}
                    >
                      {regeneratingFromRejection
                        ? t('dashboard.orgWorkspace.charter.btnRegeneratingFromRejection')
                        : t('dashboard.orgWorkspace.charter.btnRegenerateFromRejection')}
                    </Button>
                  </div>
                </Alert>
              )}

              {/* Pending approval state */}
              {strategicPlan.status === 'pending_approval' && (
                <Alert variant="warning">
                  <p className="text-xs font-semibold uppercase tracking-wider">
                    {t('dashboard.orgWorkspace.charter.approvalBannerTitle')}
                  </p>
                  <p className="mt-1 text-sm">{t('dashboard.orgWorkspace.charter.approvalBannerBody')}</p>
                  <div className="mt-3 space-y-2">
                    <Label htmlFor="rejection-notes">
                      {t('dashboard.orgWorkspace.charter.labelRejectionNotes')}
                    </Label>
                    <textarea
                      id="rejection-notes"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      rows={2}
                      className={textareaClass}
                      placeholder={t('dashboard.orgWorkspace.charter.phRejectionNotes')}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={handleApprovePlan}
                      disabled={approving || rejecting}
                      loading={approving}
                    >
                      {approving
                        ? t('dashboard.orgWorkspace.charter.btnApproving')
                        : t('dashboard.orgWorkspace.charter.btnApprove')}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleRejectPlan}
                      disabled={approving || rejecting}
                      loading={rejecting}
                    >
                      {rejecting
                        ? t('dashboard.orgWorkspace.charter.btnRejecting')
                        : t('dashboard.orgWorkspace.charter.btnRejectDraft')}
                    </Button>
                  </div>
                </Alert>
              )}

              {/* Plan details (accordion; Goals open by default, others collapsed with count badges) */}
              <div className="space-y-3">
                <CollapsibleSection
                  icon={<GoalIcon />}
                  title={t('dashboard.orgWorkspace.charter.planListGoals')}
                  count={formatPlanList<StrategicPlanGoal>(strategicPlan.goals).length}
                  defaultOpen
                >
                  {formatPlanList<StrategicPlanGoal>(strategicPlan.goals).length === 0 ? (
                    <p className="text-xs text-nb-text-muted">{t('dashboard.orgWorkspace.charter.planListNoItems')}</p>
                  ) : (
                    <DataTable
                      columns={[
                        { key: 'title', header: 'Goal', render: (r: StrategicPlanGoal) => <span className="font-medium">{r.title}</span> },
                        { key: 'intent', header: 'Intent', render: (r: StrategicPlanGoal) => <span className="text-nb-text-muted">{r.intent}</span> },
                        { key: 'metric', header: 'Metric', render: (r: StrategicPlanGoal) => <span className="text-nb-text-muted">{r.metric || '—'}</span> },
                      ]}
                      data={formatPlanList<StrategicPlanGoal>(strategicPlan.goals)}
                      rowKey={(r) => r.title}
                    />
                  )}
                </CollapsibleSection>

                <CollapsibleSection
                  icon={<InitiativeIcon />}
                  title={t('dashboard.orgWorkspace.charter.planListInitiatives')}
                  count={formatPlanList<StrategicPlanInitiative>(strategicPlan.initiatives).length}
                >
                  {formatPlanList<StrategicPlanInitiative>(strategicPlan.initiatives).length === 0 ? (
                    <p className="text-xs text-nb-text-muted">{t('dashboard.orgWorkspace.charter.planListNoItems')}</p>
                  ) : (
                    <DataTable
                      columns={[
                        { key: 'title', header: 'Initiative', render: (r: StrategicPlanInitiative) => <span className="font-medium">{r.title}</span> },
                        { key: 'rationale', header: 'Rationale', render: (r: StrategicPlanInitiative) => <span className="text-nb-text-muted">{r.rationale}</span> },
                        { key: 'horizon', header: 'Horizon', render: (r: StrategicPlanInitiative) => <Badge variant="muted">{r.horizon || '—'}</Badge> },
                      ]}
                      data={formatPlanList<StrategicPlanInitiative>(strategicPlan.initiatives)}
                      rowKey={(r) => r.title}
                    />
                  )}
                </CollapsibleSection>

                <div className="grid gap-3 xl:grid-cols-2">
                  <CollapsibleSection
                    icon={<RiskIcon />}
                    title={t('dashboard.orgWorkspace.charter.planListRisks')}
                    count={formatPlanList<StrategicPlanRisk>(strategicPlan.risks).length}
                  >
                    {formatPlanList<StrategicPlanRisk>(strategicPlan.risks).length === 0 ? (
                      <p className="text-xs text-nb-text-muted">{t('dashboard.orgWorkspace.charter.planListNoItems')}</p>
                    ) : (
                      <ul className="space-y-2">
                        {formatPlanList<StrategicPlanRisk>(strategicPlan.risks).map((risk, i) => (
                          <li key={`risk-${i}`} className="rounded-[var(--radius-md)] border border-solid border-white/[0.06] px-3 py-2">
                            <p className="text-sm font-medium text-nb-text">{risk.title}</p>
                            {risk.mitigation && (
                              <p className="mt-0.5 text-xs text-nb-text-muted">{risk.mitigation}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </CollapsibleSection>
                  <CollapsibleSection
                    icon={<AssumptionIcon />}
                    title={t('dashboard.orgWorkspace.charter.planListAssumptions')}
                    count={formatPlanList<StrategicPlanAssumption>(strategicPlan.assumptions).length}
                  >
                    {formatPlanList<StrategicPlanAssumption>(strategicPlan.assumptions).length === 0 ? (
                      <p className="text-xs text-nb-text-muted">{t('dashboard.orgWorkspace.charter.planListNoItems')}</p>
                    ) : (
                      <ul className="space-y-2">
                        {formatPlanList<StrategicPlanAssumption>(strategicPlan.assumptions).map((a, i) => (
                          <li key={`assum-${i}`} className="rounded-[var(--radius-md)] border border-solid border-white/[0.06] px-3 py-2">
                            <p className="text-sm font-medium text-nb-text">{a.title}</p>
                            {a.note && (
                              <p className="mt-0.5 text-xs text-nb-text-muted">{a.note}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </CollapsibleSection>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
