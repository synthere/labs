'use client';
import { useCallback, useEffect, useState } from 'react';
import { Gavel } from 'lucide-react';
import { Badge, Button, Input, Label, Select } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import type { GovernanceEvent } from '@/types/governance-event';
type Props = {
    organizationId: string;
};
function severityVariant(severity: GovernanceEvent['severity']): 'default' | 'success' | 'warning' | 'error' | 'muted' {
    switch (severity) {
        case 'critical':
        case 'high':
            return 'error';
        case 'warning':
            return 'warning';
        case 'info':
            return 'default';
        default:
            return 'muted';
    }
}
function statusVariant(status: GovernanceEvent['status']): 'default' | 'success' | 'warning' | 'error' | 'muted' {
    switch (status) {
        case 'resolved':
            return 'success';
        case 'dismissed':
            return 'muted';
        case 'acknowledged':
            return 'warning';
        default:
            return 'default';
    }
}
export function OrganizationGovernancePanel({ organizationId }: Props) {
    const { t } = useLanguage();
    const locale = 'en-US';
    const [events, setEvents] = useState<GovernanceEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [resolvingId, setResolvingId] = useState<string | null>(null);
    const [dismissingId, setDismissingId] = useState<string | null>(null);
    const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
    const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
    const [creating, setCreating] = useState(false);
    const [message, setMessage] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);
    const [title, setTitle] = useState('');
    const [reason, setReason] = useState('');
    const [severity, setSeverity] = useState<GovernanceEvent['severity']>('warning');
    const loadEvents = useCallback(async (silent = false) => {
        if (!silent) {
            setLoading(true);
        }
        try {
            const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/governance-events`, {
                credentials: 'same-origin',
            });
            const json = (await response.json()) as {
                events?: GovernanceEvent[];
                error?: string;
            };
            if (!response.ok) {
                throw new Error(json.error ?? response.statusText);
            }
            setEvents(json.events ?? []);
        }
        catch (error) {
            const text = error instanceof Error ? error.message : String(error);
            setMessage({ type: 'error', text });
        }
        finally {
            if (!silent) {
                setLoading(false);
            }
        }
    }, [organizationId]);
    useEffect(() => {
        void loadEvents();
        // 仅页面可见时轮询，降低后台压力；频率从 15s 降至 30s
        const intervalId = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                void loadEvents(true);
            }
        }, 30000);
        return () => {
            window.clearInterval(intervalId);
        };
    }, [loadEvents]);
    async function handleAction(eventId: string, status: 'resolved' | 'dismissed') {
        if (status === 'resolved') setResolvingId(eventId);
        else setDismissingId(eventId);
        setMessage(null);
        try {
            const resolutionNote = resolutionNotes[eventId]?.trim() || undefined;
            const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/governance-events/${encodeURIComponent(eventId)}/resolve`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ status, resolutionNote }),
            });
            const json = (await response.json()) as { error?: string };
            if (!response.ok) throw new Error(json.error ?? response.statusText);
            setExpandedEventId(null);
            setResolutionNotes((prev) => { const next = { ...prev }; delete next[eventId]; return next; });
            await loadEvents();
            setMessage({ type: 'success', text: status === 'resolved' ? t('dashboard.orgWorkspace.governance.msgResolved') : 'Event dismissed.' });
        } catch (error) {
            setMessage({ type: 'error', text: error instanceof Error ? error.message : String(error) });
        } finally {
            setResolvingId(null);
            setDismissingId(null);
        }
    }
    async function handleCreateManualEvent() {
        setCreating(true);
        setMessage(null);
        try {
            const response = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/governance-events`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({
                    sourceType: 'manual',
                    severity,
                    eventType: 'manual.governance_event',
                    title: title || t('dashboard.orgWorkspace.governance.defaultEventTitle'),
                    reason: reason || t('dashboard.orgWorkspace.governance.defaultEventReason'),
                    suggestedAction: t('dashboard.orgWorkspace.governance.defaultSuggestedAction'),
                }),
            });
            const json = (await response.json()) as {
                error?: string;
            };
            if (!response.ok) {
                throw new Error(json.error ?? response.statusText);
            }
            setTitle('');
            setReason('');
            await loadEvents();
            setMessage({ type: 'success', text: t('dashboard.orgWorkspace.governance.msgCreated') });
        }
        catch (error) {
            const text = error instanceof Error ? error.message : String(error);
            setMessage({ type: 'error', text });
        }
        finally {
            setCreating(false);
        }
    }
    const openCount = events.filter((event) => event.status === 'open').length;
    const highPriorityCount = events.filter((event) => event.severity === 'high' || event.severity === 'critical').length;
    const resolvedCount = events.filter((event) => event.status === 'resolved').length;
    return (<div>

      <div className="flex flex-col gap-4">

        <div>

          <h3 className="text-sm font-semibold text-nb-text">
            <Gavel className="mr-2 inline h-4 w-4 text-amber-300" aria-hidden />
            {t('dashboard.orgWorkspace.governance.title')}
          </h3>

          <p className="mt-1 text-sm text-nb-text-muted">{t('dashboard.orgWorkspace.governance.intro')}</p>

        </div>



        {message && (<p className={`text-xs ${message.type === 'success' ? 'nb-tone-success' : 'nb-action-danger'}`}>

            {message.text}

          </p>)}



        <div className="grid gap-4 md:grid-cols-3">

          <div className="rounded-[var(--radius-md)] px-4 py-3">

            <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

              {'Open events'}

            </div>

            <div className="mt-2 text-2xl font-semibold text-nb-text">{openCount}</div>

          </div>

          <div className="rounded-[var(--radius-md)] px-4 py-3">

            <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

              {'High priority'}

            </div>

            <div className="mt-2 text-2xl font-semibold text-nb-text">{highPriorityCount}</div>

          </div>

          <div className="rounded-[var(--radius-md)] px-4 py-3">

            <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

              {'Resolved'}

            </div>

            <div className="mt-2 text-2xl font-semibold text-nb-text">{resolvedCount}</div>

          </div>

        </div>



        <div>

          <div className="mb-3">

            <h4 className="text-sm font-semibold text-nb-text">

              {'Raise governance event'}

            </h4>

            <p className="mt-1 text-sm text-nb-text-muted">

              {'Use this to record manual governance events not covered by automated workflows.'}

            </p>

          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">

            <div className="space-y-2">

              <Label>{t('dashboard.orgWorkspace.governance.labelTitle')}</Label>

              <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('dashboard.orgWorkspace.governance.phTitle')}/>

            </div>

            <div className="space-y-2 lg:col-span-2">

              <Label>{t('dashboard.orgWorkspace.governance.labelReason')}</Label>

              <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder={t('dashboard.orgWorkspace.governance.phReason')}/>

            </div>

          </div>



          <div className="mt-3 flex flex-wrap items-center gap-3">

            <Select value={severity} onChange={(event) => setSeverity(event.target.value as GovernanceEvent['severity'])} className="w-auto min-w-[9rem]">

              <option value="info">info</option>

              <option value="warning">warning</option>

              <option value="high">high</option>

              <option value="critical">critical</option>

            </Select>

            <Button type="button" variant="secondary" size="md" onClick={handleCreateManualEvent} disabled={creating} loading={creating}>

              {creating ? t('dashboard.orgWorkspace.governance.btnCreating') : t('dashboard.orgWorkspace.governance.btnRaise')}

            </Button>

          </div>

        </div>



        {loading ? (<p className="text-xs text-nb-text-muted">{t('dashboard.orgWorkspace.governance.loading')}</p>) : events.length === 0 ? (<p className="text-xs text-nb-text-muted">{t('dashboard.orgWorkspace.governance.empty')}</p>) : (<div className="space-y-3">

            {events.map((event) => (<div key={event.id} className="rounded-lg border border-nb-border-subtle p-4">

                <div className="flex flex-wrap items-start justify-between gap-3">

                  <div>

                    <div className="flex flex-wrap items-center gap-2">

                      <p className="text-sm font-semibold text-nb-text">{event.title}</p>

                      <Badge variant={severityVariant(event.severity)}>{event.severity}</Badge>

                      <Badge variant={statusVariant(event.status)}>{event.status}</Badge>

                    </div>

                    <p className="mt-1 text-xs text-nb-text-muted">{event.reason}</p>

                  </div>

                  {(event.status === 'open' || event.status === 'escalated_to_founder' || event.status === 'acknowledged') && (
                    <Button
                      type="button"
                      variant={expandedEventId === event.id ? 'ghost' : 'secondary'}
                      size="sm"
                      onClick={() => setExpandedEventId(expandedEventId === event.id ? null : event.id)}
                    >
                      {expandedEventId === event.id ? 'Cancel' : 'Respond'}
                    </Button>
                  )}

                </div>

                <div className="mt-3 text-xs text-nb-text-muted">

                  <span className="font-medium text-nb-text">{t('dashboard.orgWorkspace.governance.metaType')}:</span>{' '}

                  {event.eventType}

                  {' · '}

                  <span className="font-medium text-nb-text">{t('dashboard.orgWorkspace.governance.metaSource')}:</span>{' '}

                  {event.sourceType}

                  {event.sourceId && (
                    <>
                      {' · '}
                      <span className="font-medium text-nb-text">Task:</span>{' '}
                      <span className="font-mono">{event.sourceId.slice(0, 8)}…</span>
                    </>
                  )}

                  {' · '}

                  <span className="font-medium text-nb-text">{t('dashboard.orgWorkspace.governance.metaCreated')}:</span>{' '}

                  {new Date(event.createdAt).toLocaleString(locale)}

                </div>

                {event.suggestedAction && (<p className="mt-2 text-xs text-nb-accent">

                    {t('dashboard.orgWorkspace.governance.suggestedActionPrefix')} {event.suggestedAction}

                  </p>)}

                {expandedEventId === event.id && (
                  <div className="mt-3 space-y-3 border-t border-nb-border-subtle pt-3">
                    <div className="space-y-1.5">
                      <Label htmlFor={`note-${event.id}`} className="text-xs">Resolution note (optional)</Label>
                      <textarea
                        id={`note-${event.id}`}
                        rows={2}
                        value={resolutionNotes[event.id] ?? ''}
                        onChange={(e) => setResolutionNotes((prev) => ({ ...prev, [event.id]: e.target.value }))}
                        placeholder="Describe how this was addressed or why it is dismissed…"
                        className="block w-full rounded-[var(--radius-md)] border border-nb-border-subtle bg-nb-surface px-3 py-2 text-xs text-nb-text placeholder:text-nb-text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-nb-accent"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => handleAction(event.id, 'resolved')}
                        disabled={resolvingId === event.id || dismissingId === event.id}
                        loading={resolvingId === event.id}
                      >
                        {resolvingId === event.id ? t('dashboard.orgWorkspace.governance.btnResolving') : t('dashboard.orgWorkspace.governance.btnResolve')}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleAction(event.id, 'dismissed')}
                        disabled={resolvingId === event.id || dismissingId === event.id}
                        loading={dismissingId === event.id}
                      >
                        {dismissingId === event.id ? 'Dismissing…' : 'Dismiss'}
                      </Button>
                    </div>
                  </div>
                )}

              </div>))}

          </div>)}

      </div>

    </div>);
}
