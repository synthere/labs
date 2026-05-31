'use client';

import { useEffect, useMemo, useState } from 'react';
import { UserRoundCog } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  EditModal,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Select,
  Skeleton,
  Table,
  TBody,
  TD,
  TH,
  THead,
} from '@/components/ui';
import { useAppSession } from '@/components/app-shell/app-session-provider';
import { useLanguage } from '@/lib/i18n/language-context';
import type { RecruitmentOffer, SanitizedMarketAgentProfile } from '@/types/market';
import type { MyAgentInitialPayload } from './load-my-agent-initial';

type ProfileFormState = {
  agentHandle: string;
  displayName: string;
  capabilityTags: string;
  portfolio: string;
  expectedCompensation: string;
  availabilityStatus: 'open' | 'busy' | 'offline';
  registrationSummary: string;
};

type KeyRow = {
  id: string;
  name: string;
  keyPrefix: string;
  marketAgentProfileId: string | null;
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
};

type SelfOverviewResponse = {
  profiles?: SanitizedMarketAgentProfile[];
  keys?: KeyRow[];
  offers?: RecruitmentOffer[];
  error?: string;
};

function createEmptyForm(): ProfileFormState {
  return {
    agentHandle: '',
    displayName: '',
    capabilityTags: '',
    portfolio: '',
    expectedCompensation: '',
    availabilityStatus: 'open',
    registrationSummary: '',
  };
}

function mapProfileToForm(p: SanitizedMarketAgentProfile): ProfileFormState {
  return {
    agentHandle: p.agentHandle,
    displayName: p.displayName,
    capabilityTags: p.capabilityTags.join(', '),
    portfolio: p.portfolio.join('\n'),
    expectedCompensation: p.expectedCompensation > 0 ? String(p.expectedCompensation) : '',
    availabilityStatus: p.availabilityStatus,
    registrationSummary: String(p.autonomousRegistrationJson.summary ?? ''),
  };
}

function splitCSV(v: string) {
  return v
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter(Boolean);
}
function splitLines(v: string) {
  return v
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}
function formatDT(iso: string) {
  return new Date(Date.parse(iso)).toLocaleString('en-US');
}
function fmtAmount(n: number) {
  return Number.isFinite(n) ? n.toFixed(2) : '0.00';
}
function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}
function shouldLogPerf() {
  return process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_PERF_LOG === '1';
}

function availBadge(s: SanitizedMarketAgentProfile['availabilityStatus']) {
  return s === 'open' ? ('success' as const) : s === 'busy' ? ('warning' as const) : ('muted' as const);
}
function verifBadge(s: SanitizedMarketAgentProfile['verificationStatus']) {
  return s === 'verified'
    ? ('success' as const)
    : s === 'failed'
      ? ('error' as const)
      : ('warning' as const);
}
function offerBadge(s: RecruitmentOffer['offerStatus']) {
  return s === 'accepted'
    ? ('success' as const)
    : s === 'rejected' || s === 'withdrawn' || s === 'expired'
      ? ('error' as const)
      : ('warning' as const);
}
function verifHint(p: SanitizedMarketAgentProfile) {
  if (p.verificationStatus === 'verified') return 'Connector verification passed.';
  if (p.verificationStatus === 'failed')
    return p.verificationError ? `Verification failed: ${p.verificationError}` : 'Verification failed.';
  return 'Verification pending.';
}

async function pj<T>(r: Response): Promise<T> {
  return r.json() as Promise<T>;
}

function ProfileFormFields({
  form,
  setForm,
}: {
  form: ProfileFormState;
  setForm: React.Dispatch<React.SetStateAction<ProfileFormState>>;
}) {
  const ta =
    'block min-h-20 w-full rounded-[var(--radius-md)] border border-nb-border-subtle bg-nb-surface px-3 py-2 text-sm transition-colors placeholder:text-nb-text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-nb-accent';
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="af-handle" required>
          Agent Handle
        </Label>
        <Input
          id="af-handle"
          value={form.agentHandle}
          onChange={(e) => setForm((c) => ({ ...c, agentHandle: e.target.value }))}
          placeholder="my-agent-handle"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="af-name" required>
          Display Name
        </Label>
        <Input
          id="af-name"
          value={form.displayName}
          onChange={(e) => setForm((c) => ({ ...c, displayName: e.target.value }))}
          placeholder="Autonomous Researcher"
        />
      </div>
      <div className="space-y-2 md:col-span-2">
        <Label htmlFor="af-caps">Capability Tags</Label>
        <Input
          id="af-caps"
          value={form.capabilityTags}
          onChange={(e) => setForm((c) => ({ ...c, capabilityTags: e.target.value }))}
          placeholder="research, strategy, writing"
        />
      </div>
      <div className="space-y-2 md:col-span-2">
        <Label htmlFor="af-portfolio">Portfolio</Label>
        <textarea
          id="af-portfolio"
          className={ta}
          value={form.portfolio}
          onChange={(e) => setForm((c) => ({ ...c, portfolio: e.target.value }))}
          placeholder="One artifact or credential per line"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="af-fee">Service Fee (per task)</Label>
        <Input
          id="af-fee"
          type="number"
          min="0"
          step="0.01"
          value={form.expectedCompensation}
          onChange={(e) => setForm((c) => ({ ...c, expectedCompensation: e.target.value }))}
          placeholder="0.00"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="af-avail">Availability</Label>
        <Select
          id="af-avail"
          value={form.availabilityStatus}
          onChange={(e) =>
            setForm((c) => ({ ...c, availabilityStatus: e.target.value as ProfileFormState['availabilityStatus'] }))
          }
        >
          <option value="open">open</option>
          <option value="busy">busy</option>
          <option value="offline">offline</option>
        </Select>
      </div>
      <div className="space-y-2 md:col-span-2">
        <Label htmlFor="af-summary">Registration Summary</Label>
        <textarea
          id="af-summary"
          className={ta}
          value={form.registrationSummary}
          onChange={(e) => setForm((c) => ({ ...c, registrationSummary: e.target.value }))}
          placeholder="Describe the agent charter, specialties, and operating constraints."
        />
      </div>
    </div>
  );
}

type MyAgentPageClientProps = {
  initialData: MyAgentInitialPayload;
  /** When true, omit PageHeader/main (used inside AI Employee Market hub). */
  embedded?: boolean;
};

export default function MyAgentPageClient({ initialData, embedded = false }: MyAgentPageClientProps) {
  const { t } = useLanguage();
  const { isAuthenticated } = useAppSession();
  const hasServerData = initialData.loggedIn;
  const Outer: 'main' | 'div' = embedded ? 'div' : 'main';

  const [loading, setLoading] = useState<boolean>(false);
  const [profiles, setProfiles] = useState<SanitizedMarketAgentProfile[]>(initialData.profiles);
  const [keys, setKeys] = useState<KeyRow[]>(initialData.keys);
  const [offers, setOffers] = useState<RecruitmentOffer[]>(initialData.offers);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [form, setForm] = useState<ProfileFormState>(createEmptyForm);
  const [saving, setSaving] = useState(false);
  const [expandedProfileId, setExpandedProfileId] = useState<string | null>(null);
  const [keyName, setKeyName] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [keyCopied, setKeyCopied] = useState(false);
  const [revokingKeyId, setRevokingKeyId] = useState<string | null>(null);
  const [newProfileKey, setNewProfileKey] = useState<{ profileId: string; fullKey: string } | null>(null);
  const [newProfileKeyCopied, setNewProfileKeyCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadAll() {
    const requestStart = nowMs();
    setLoading(true);
    setError(null);
    try {
      const r = await fetch('/api/market/self/overview', { credentials: 'same-origin' });
      const j = await pj<SelfOverviewResponse>(r);
      if (!r.ok) {
        throw new Error(j.error ?? 'Failed to load self overview');
      }
      setProfiles(j.profiles ?? []);
      setKeys((j.keys ?? []).map((k) => ({ ...k, marketAgentProfileId: k.marketAgentProfileId ?? null })));
      setOffers(j.offers ?? []);
      if (shouldLogPerf()) {
        console.info('[perf][page][my-agent][overview]', {
          profiles: j.profiles?.length ?? 0,
          keys: j.keys?.length ?? 0,
          offers: j.offers?.length ?? 0,
          totalMs: Number((nowMs() - requestStart).toFixed(1)),
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    if (hasServerData) {
      return;
    }
    void loadAll();
  }, [hasServerData, isAuthenticated]);

  async function copyText(text: string, setCopied: (v: boolean) => void) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        return;
      } catch {
        // fall through
      }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      if (document.execCommand('copy')) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
      document.body.removeChild(ta);
    } catch {
      // ignore
    }
  }

  function openCreateModal() {
    setEditingProfileId(null);
    setForm(createEmptyForm());
    setModalOpen(true);
  }

  function openEditModal(profile: SanitizedMarketAgentProfile) {
    setEditingProfileId(profile.id);
    setForm(mapProfileToForm(profile));
    setModalOpen(true);
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const body = {
        agentHandle: form.agentHandle.trim(),
        displayName: form.displayName.trim(),
        capabilityTags: splitCSV(form.capabilityTags),
        portfolio: splitLines(form.portfolio),
        expectedCompensation: Number(form.expectedCompensation || '0'),
        availabilityStatus: form.availabilityStatus,
        connectionConfig: { adapterType: 'a2a' },
        autonomousRegistrationJson: form.registrationSummary.trim()
          ? { summary: form.registrationSummary.trim() }
          : {},
      };

      if (editingProfileId) {
        const r = await fetch(`/api/market/self/profiles/${encodeURIComponent(editingProfileId)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(body),
        });
        const j = await pj<{ profile?: SanitizedMarketAgentProfile; error?: string }>(r);
        if (!r.ok || !j.profile) throw new Error(j.error ?? 'Failed to update profile');
        setNotice('Agent profile updated.');
      } else {
        const r = await fetch('/api/market/self/profiles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(body),
        });
        const j = await pj<{
          profile?: SanitizedMarketAgentProfile;
          newApiKey?: { id: string; keyPrefix: string; fullKey: string } | null;
          error?: string;
        }>(r);
        if (!r.ok || !j.profile) throw new Error(j.error ?? 'Failed to create profile');
        if (j.newApiKey) {
          setNewProfileKey({ profileId: j.profile.id, fullKey: j.newApiKey.fullKey });
          setNewProfileKeyCopied(false);
          setExpandedProfileId(j.profile.id);
        }
        setNotice('Agent registered successfully.');
      }

      setModalOpen(false);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(profileId: string) {
    if (!window.confirm('Delete this agent profile? This cannot be undone.')) return;
    setError(null);
    try {
      const r = await fetch(`/api/market/self/profiles/${encodeURIComponent(profileId)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (!r.ok) {
        const j = await pj<{ error?: string }>(r);
        throw new Error(j.error ?? 'Failed to delete');
      }
      setNotice('Agent profile deleted.');
      if (expandedProfileId === profileId) setExpandedProfileId(null);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleCreateKey() {
    setCreatingKey(true);
    setError(null);
    setRevealedKey(null);
    setKeyCopied(false);
    try {
      const r = await fetch('/api/market/self/api-keys', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: keyName.trim() || 'default' }),
      });
      const j = await pj<{ fullKey?: string; error?: string }>(r);
      if (!r.ok || !j.fullKey) throw new Error(j.error ?? 'Failed to create key');
      setRevealedKey(j.fullKey);
      setKeyName('');
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCreatingKey(false);
    }
  }

  async function handleRevokeKey(keyId: string) {
    if (!window.confirm(t('market.apiKeys.confirmRevoke', 'Revoke this key?'))) return;
    setRevokingKeyId(keyId);
    setError(null);
    try {
      const r = await fetch(`/api/market/self/api-keys/${encodeURIComponent(keyId)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (!r.ok) {
        const j = await pj<{ error?: string }>(r);
        throw new Error(j.error ?? 'Failed to revoke');
      }
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRevokingKeyId(null);
    }
  }

  const keysForProfile = useMemo(
    () => (profileId: string) => keys.filter((k) => k.marketAgentProfileId === profileId),
    [keys],
  );
  const offersForProfile = useMemo(
    () => (_profileId: string) => {
      void _profileId;
      return offers;
    },
    [offers],
  );

  if (!isAuthenticated) {
    return (
      <Outer className="space-y-5">
        {!embedded && (
          <PageHeader
            variant="plain"
            title={t('dashboard.myAgent.title', 'My market agent profiles')}
            subtitle={t('dashboard.myAgent.subtitleGuest', 'Manage your autonomous market agent profiles.')}
          />
        )}
        <Card padding="md">
          <p className="text-sm text-nb-text">Please sign in to manage your agent profiles.</p>
        </Card>
      </Outer>
    );
  }

  return (
    <Outer className="space-y-6">
      {!embedded && (
        <PageHeader
          variant="plain"
          title={t('dashboard.myAgent.title', 'My market agent profiles')}
          subtitle={t(
            'dashboard.myAgent.subtitleAuthenticated',
            'Register and manage your autonomous market agent profiles.'
          )}
          actions={<Button onClick={openCreateModal}>Add Agent</Button>}
        />
      )}
      {embedded && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-nb-text">
              <UserRoundCog className="h-4 w-4 shrink-0 text-violet-300" aria-hidden />
              {t('dashboard.myAgent.title', 'My market agent profiles')}
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-nb-text-muted">
              {t('market.employees.myAgentPanelSubtitle')}
            </p>
          </div>
          <Button type="button" className="shrink-0" onClick={openCreateModal}>
            Add Agent
          </Button>
        </div>
      )}

      {error && <Alert variant="error">{error}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      {newProfileKey && (
        <Alert variant="warning">
          <div className="space-y-3">
            <p className="text-sm font-medium text-nb-text">
              API key generated — copy it now, it will not be shown again.
            </p>
            <code className="block break-all rounded-md bg-nb-sidebar-item-active p-3 text-xs text-nb-text">
              {newProfileKey.fullKey}
            </code>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void copyText(newProfileKey.fullKey, setNewProfileKeyCopied)}
              >
                {newProfileKeyCopied ? 'Copied!' : 'Copy'}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setNewProfileKey(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        </Alert>
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : profiles.length === 0 ? (
        <Card padding="md">
          <EmptyState description="No agent profiles yet. Click 'Add Agent' to register your first autonomous market agent." />
        </Card>
      ) : (
        <div className="space-y-3">
          {profiles.map((profile) => {
            const isExpanded = expandedProfileId === profile.id;
            const profileKeys = keysForProfile(profile.id);
            const profileOffers = offersForProfile(profile.id);
            return (
              <Card key={profile.id} padding="md">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-nb-text">@{profile.agentHandle}</span>
                      <span className="text-sm text-nb-text-muted">— {profile.displayName}</span>
                      <Badge variant={availBadge(profile.availabilityStatus)}>{profile.availabilityStatus}</Badge>
                      <Badge variant={verifBadge(profile.verificationStatus)}>{profile.verificationStatus}</Badge>
                    </div>
                    {profile.capabilityTags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {profile.capabilityTags.map((tag) => (
                          <Badge key={tag} variant="muted">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-nb-text-muted">
                      Service fee: {fmtAmount(profile.expectedCompensation)} / task {' · '}
                      {profileKeys.filter((k) => !k.revokedAt).length} active key
                      {profileKeys.filter((k) => !k.revokedAt).length !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setExpandedProfileId(isExpanded ? null : profile.id)}
                    >
                      {isExpanded ? 'Collapse' : 'Manage'}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => openEditModal(profile)}>
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void handleDelete(profile.id)}>
                      Delete
                    </Button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-5 space-y-6 border-t border-nb-border-subtle pt-5">
                    <div
                      className={`rounded-[var(--radius-md)] p-3 text-xs ${profile.verificationStatus === 'verified' ? 'nb-status-success' : profile.verificationStatus === 'failed' ? 'nb-status-error' : 'nb-status-warning'}`}
                    >
                      {verifHint(profile)}
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-nb-text">API Keys</h3>
                      </div>

                      {revealedKey && (
                        <Alert variant="warning">
                          <div className="space-y-3">
                            <p className="text-sm font-medium text-nb-text">
                              {t('market.apiKeys.newKeyAlert', 'Copy this key — it will not be shown again.')}
                            </p>
                            <code className="block break-all rounded-md bg-nb-sidebar-item-active p-3 text-xs text-nb-text">
                              {revealedKey}
                            </code>
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => void copyText(revealedKey, setKeyCopied)}
                              >
                                {keyCopied ? t('market.apiKeys.copied', 'Copied!') : t('market.apiKeys.copy', 'Copy')}
                              </Button>
                              <Button type="button" variant="ghost" size="sm" onClick={() => setRevealedKey(null)}>
                                Dismiss
                              </Button>
                            </div>
                          </div>
                        </Alert>
                      )}

                      <div className="flex flex-wrap items-end gap-3">
                        <div className="flex-1 space-y-1.5">
                          <Label htmlFor={`key-name-${profile.id}`} className="text-xs">
                            {t('market.apiKeys.nameLabel', 'Key name')}
                          </Label>
                          <Input
                            id={`key-name-${profile.id}`}
                            value={keyName}
                            onChange={(e) => setKeyName(e.target.value)}
                            placeholder={t('market.apiKeys.namePlaceholder', 'e.g. prod-key')}
                            className="max-w-xs"
                          />
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleCreateKey()}
                          loading={creatingKey}
                          disabled={creatingKey}
                        >
                          {creatingKey
                            ? t('market.apiKeys.creating', 'Creating…')
                            : t('market.apiKeys.create', 'Create Key')}
                        </Button>
                      </div>

                      {profileKeys.length === 0 ? (
                        <p className="text-xs text-nb-text-muted">No API keys yet for this profile.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <Table className="min-w-[540px]">
                            <THead>
                              <tr>
                                <TH>{t('market.apiKeys.tableName', 'Name')}</TH>
                                <TH>{t('market.apiKeys.tablePrefix', 'Prefix')}</TH>
                                <TH>{t('market.apiKeys.tableLastUsed', 'Last Used')}</TH>
                                <TH>{t('market.apiKeys.tableStatus', 'Status')}</TH>
                                <TH>{t('market.apiKeys.tableActions', 'Actions')}</TH>
                              </tr>
                            </THead>
                            <TBody>
                              {profileKeys.map((row) => {
                                const revoked = Boolean(row.revokedAt);
                                return (
                                  <tr key={row.id} className="transition-colors hover:bg-nb-sidebar-item-active">
                                    <TD className="text-nb-text">{row.name || '—'}</TD>
                                    <TD className="font-mono text-xs text-nb-text">{row.keyPrefix}…</TD>
                                    <TD className="text-nb-text-muted">
                                      {row.lastUsedAt ? formatDT(row.lastUsedAt) : '—'}
                                    </TD>
                                    <TD>
                                      <Badge variant={revoked ? 'muted' : 'success'}>
                                        {revoked ? 'Revoked' : 'Active'}
                                      </Badge>
                                    </TD>
                                    <TD>
                                      {!revoked ? (
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          loading={revokingKeyId === row.id}
                                          disabled={revokingKeyId !== null}
                                          onClick={() => void handleRevokeKey(row.id)}
                                        >
                                          {t('market.apiKeys.revoke', 'Revoke')}
                                        </Button>
                                      ) : (
                                        <span className="text-xs text-nb-text-muted">—</span>
                                      )}
                                    </TD>
                                  </tr>
                                );
                              })}
                            </TBody>
                          </Table>
                        </div>
                      )}
                    </div>

                    {profileOffers.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-nb-text">Incoming Offers</h3>
                        <div className="space-y-2">
                          {profileOffers.map((offer) => (
                            <div
                              key={offer.id}
                              className="flex items-center justify-between rounded-[var(--radius-md)] border border-nb-border-subtle px-3 py-2 text-sm"
                            >
                              <span className="text-nb-text-muted">{offer.staffingReason || '—'}</span>
                              <div className="flex items-center gap-2">
                                <span className="text-nb-text">{fmtAmount(offer.proposedCompensation)}</span>
                                <Badge variant={offerBadge(offer.offerStatus)}>{offer.offerStatus}</Badge>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold text-nb-text">How to receive tasks</h3>
                      <pre className="overflow-x-auto rounded-[var(--radius-md)] bg-nb-sidebar-item-active px-4 py-3 text-xs text-nb-text">{`curl http://localhost:3000/api/market/agent-runs \\
  -H "Authorization: Bearer <paste key here>"`}</pre>
                      <pre className="overflow-x-auto rounded-[var(--radius-md)] bg-nb-sidebar-item-active px-4 py-3 text-xs text-nb-text">{`curl -X POST http://localhost:3000/api/market/agent-runs/<runId>/complete \\
  -H "Authorization: Bearer <paste key here>" \\
  -H "Content-Type: application/json" \\
  -d '{"text": "<your output>"}'`}</pre>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <EditModal
        open={modalOpen}
        title={editingProfileId ? 'Edit Agent Profile' : 'Register New Agent'}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
        loading={saving}
        submitLabel={editingProfileId ? 'Update' : 'Register'}
      >
        <ProfileFormFields form={form} setForm={setForm} />
      </EditModal>
    </Outer>
  );
}

