'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertOctagon, MessageSquare } from 'lucide-react';
import { Alert, Button, Card, ConfirmDialog, Label, } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import { supabase } from '@/lib/supabase/client';
import { updateOrganizationSettingsUseCase } from '@/application/organization/update-organization-settings';
type Props = {
    organizationId: string;
};
type ChannelInstallation = {
    id: string;
    provider: string;
    externalTeamId: string;
    status: string;
};
const ORGANIZATION_OVERVIEW_PATH = '/dashboard/organization';
export function OrganizationSettingsSection({ organizationId }: Props) {
    const { t } = useLanguage();
    const router = useRouter();
    const [organizationName, setOrganizationName] = useState('');
    const [ethicalBoundaries, setEthicalBoundaries] = useState('');
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [message, setMessage] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);
    const [channelInstalls, setChannelInstalls] = useState<ChannelInstallation[]>([]);
    const [bindCode, setBindCode] = useState<{
        code: string;
        expiresAt: string;
    } | null>(null);
    const [loadingChannels, setLoadingChannels] = useState(false);
    const [generatingCode, setGeneratingCode] = useState(false);
    const [revokingInstId, setRevokingInstId] = useState<string | null>(null);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const discordInviteUrl = useMemo(() => {
        const clientId = process.env.NEXT_PUBLIC_DISCORD_APPLICATION_ID;
        if (!clientId) {
            return null;
        }
        return `https://discord.com/api/oauth2/authorize?client_id=${encodeURIComponent(clientId)}&permissions=2147485696&scope=bot%20applications.commands`;
    }, []);
    const loadChannels = useCallback(async () => {
        setLoadingChannels(true);
        try {
            const res = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/channels`, {
                credentials: 'same-origin',
            });
            if (!res.ok) {
                setChannelInstalls([]);
                return;
            }
            const json = (await res.json()) as {
                installations?: ChannelInstallation[];
            };
            setChannelInstalls((json.installations ?? []).filter((item) => item.status === 'active'));
        }
        finally {
            setLoadingChannels(false);
        }
    }, [organizationId]);
    useEffect(() => {
        let active = true;
        void supabase
            .from('organizations')
            .select('name, ethical_boundaries')
            .eq('id', organizationId)
            .maybeSingle()
            .then(({ data }) => {
            if (!active) {
                return;
            }
            const row = data as Record<string, unknown> | null;
            setOrganizationName(String(row?.name ?? ''));
            setEthicalBoundaries(String(row?.ethical_boundaries ?? ''));
        });
        void loadChannels();
        return () => {
            active = false;
        };
    }, [loadChannels, organizationId]);
    async function handleSave() {
        setSaving(true);
        setMessage(null);
        try {
            await updateOrganizationSettingsUseCase({
                supabase,
                organizationId,
                settings: {
                    ethicalBoundaries,
                },
            });
            setMessage({ type: 'success', text: t('dashboard.org.settingsSaved') });
        }
        catch (error) {
            const text = error instanceof Error ? error.message : String(error);
            setMessage({ type: 'error', text: t('dashboard.org.saveFailedPrefix') + text });
        }
        finally {
            setSaving(false);
        }
    }
    async function handleGenerateBindCode() {
        setGeneratingCode(true);
        setMessage(null);
        try {
            const res = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/channel-link`, {
                method: 'POST',
                credentials: 'same-origin',
            });
            const json = (await res.json()) as {
                code?: string;
                expiresAt?: string;
                error?: string;
            };
            if (!res.ok || !json.code || !json.expiresAt) {
                setMessage({ type: 'error', text: json.error ?? res.statusText });
                return;
            }
            setBindCode({ code: json.code, expiresAt: json.expiresAt });
            setMessage({ type: 'success', text: t('dashboard.org.discordBindCodeGenerated') });
        }
        finally {
            setGeneratingCode(false);
        }
    }
    async function handleRevokeChannel(installationId: string) {
        setRevokingInstId(installationId);
        setMessage(null);
        const res = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}/channels/${encodeURIComponent(installationId)}`, {
            method: 'DELETE',
            credentials: 'same-origin',
        });
        setRevokingInstId(null);
        if (!res.ok) {
            const errJson = (await res.json()) as {
                error?: string;
            };
            setMessage({ type: 'error', text: errJson.error ?? res.statusText });
            return;
        }
        await loadChannels();
        setMessage({ type: 'success', text: t('dashboard.org.discordUnbound') });
    }
    function handleDeleteOrganization() {
        setShowDeleteDialog(true);
    }
    function navigateToOrganizationOverview() {
        router.replace(ORGANIZATION_OVERVIEW_PATH);
        router.refresh();
        window.setTimeout(() => {
            if (window.location.pathname !== ORGANIZATION_OVERVIEW_PATH) {
                window.location.assign(ORGANIZATION_OVERVIEW_PATH);
            }
        }, 150);
    }
    async function handleConfirmDelete() {
        setDeleting(true);
        setMessage(null);
        setShowDeleteDialog(false);
        try {
            const res = await fetch(`/api/organizations/${encodeURIComponent(organizationId)}`, {
                method: 'DELETE',
                credentials: 'same-origin',
            });
            if (!res.ok) {
                let errorMsg = res.statusText;
                try {
                    const json = (await res.json()) as {
                        error?: string;
                    };
                    if (json.error)
                        errorMsg = json.error;
                }
                catch {
                    // response body is not JSON, use statusText
                }
                throw new Error(errorMsg);
            }
            navigateToOrganizationOverview();
            return;
        }
        catch (error) {
            const text = error instanceof Error ? error.message : String(error);
            setMessage({
                type: 'error',
                text: `${t('common.delete')} ${'failed: '}${text}`,
            });
            setDeleting(false);
        }
    }
    return (<div className="space-y-6">


      {message ? (<Alert variant={message.type === 'success' ? 'success' : 'error'}>


          {message.text}


        </Alert>) : null}





      <Card padding="md">


        <div className="space-y-2">


          <Label>{t('dashboard.org.ethicalBoundaries')}</Label>


          <textarea value={ethicalBoundaries} onChange={(e) => setEthicalBoundaries(e.target.value)} rows={4} className="block w-full rounded-[var(--radius-md)] border border-nb-border-subtle px-3 py-2 text-sm placeholder:text-nb-text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-nb-accent" placeholder={t('dashboard.org.ethicalPh')}/>


        </div>


        <Button variant="primary" size="md" className="mt-4" onClick={handleSave} disabled={saving} loading={saving}>


          {saving ? t('common.saving') : t('dashboard.org.saveSettings')}


        </Button>


      </Card>





      <Card padding="md">


        <h2 className="mb-2 text-sm font-semibold text-nb-text">


          <MessageSquare className="mr-2 inline h-4 w-4 text-indigo-300" aria-hidden />{t('dashboard.org.discordSectionTitle')}


        </h2>


        <p className="mb-4 text-xs text-nb-text-muted">{t('dashboard.org.discordSectionHint')}</p>





        {discordInviteUrl ? (<p className="mb-3 text-xs">


            <a href={discordInviteUrl} target="_blank" rel="noopener noreferrer" className="text-nb-accent underline hover:text-nb-accent-hover">


              {t('dashboard.org.discordInviteBot')}


            </a>


          </p>) : null}





        <div className="mb-4 flex flex-wrap items-center gap-2">


          <Button type="button" variant="secondary" size="sm" onClick={handleGenerateBindCode} disabled={generatingCode} loading={generatingCode}>


            {t('dashboard.org.discordGenerateCode')}


          </Button>


          {bindCode ? (<span className="font-mono text-sm font-medium text-nb-text">{bindCode.code}</span>) : null}


        </div>





        {bindCode ? (<p className="mb-4 text-xs text-nb-text-muted">


            {t('dashboard.org.discordCodeExpires')} {new Date(bindCode.expiresAt).toLocaleString()}


          </p>) : null}





        {loadingChannels ? (<p className="text-xs text-nb-text-muted">{t('common.loading')}</p>) : channelInstalls.length === 0 ? (<p className="text-xs text-nb-text-muted">{t('dashboard.org.discordNoBindings')}</p>) : (<ul className="space-y-2 text-sm">


            {channelInstalls.map((channel) => (<li key={channel.id} className="flex items-center justify-between rounded-md border border-nb-border-subtle px-3 py-2">


                <span className="text-nb-text">


                  {channel.provider} · {channel.externalTeamId.slice(0, 12)}…


                </span>


                <button type="button" onClick={() => handleRevokeChannel(channel.id)} disabled={revokingInstId === channel.id} className="nb-action-danger rounded-[var(--radius-md)] px-2 py-1 text-xs disabled:opacity-50">


                  {revokingInstId === channel.id
                    ? t('common.deleting')
                    : t('dashboard.org.discordUnbind')}


                </button>


              </li>))}


          </ul>)}


      </Card>





      <Card className="border-red-200 bg-red-50/40 dark:border-red-900/60 dark:bg-red-950/10" padding="md">


        <h2 className="mb-2 text-sm font-semibold text-red-700 dark:text-red-300">


          <AlertOctagon className="mr-2 inline h-4 w-4 text-rose-400" aria-hidden />{'Danger Zone'}


        </h2>


        <p className="mb-4 text-xs text-red-600/80 dark:text-red-300/80">


          {'Deleting an organization cannot be undone. Make sure important data has been handled first.'}


        </p>


        <Button type="button" variant="secondary" size="md" onClick={handleDeleteOrganization} disabled={deleting} loading={deleting}>


          {deleting ? t('common.deleting') : t('common.delete')}


        </Button>


      </Card>





      <ConfirmDialog open={showDeleteDialog} title={'Confirm Delete Organization'} description={`Delete organization "${organizationName || organizationId}"? This action cannot be undone.`} confirmLabel={'Delete'} cancelLabel={'Cancel'} onConfirm={handleConfirmDelete} onCancel={() => setShowDeleteDialog(false)} loading={deleting}/>


    </div>);
}
