'use client';
import { useCallback, useMemo, useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
import { Alert, Badge, Button, Card, Input, Label, PageHeader, Select, Skeleton, DataTable, DetailSidePanel, EditModal, } from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import { CANONICAL_CAPABILITY_TAGS } from '@/constants/capability-tags';
import type { EmployeesInitialPayload } from './load-employees-initial';
interface OrgOption {
    id: string;
    name: string;
}
interface EmployeeRow {
    id: string;
    unique_identifier: string;
    role_name: string;
    status: string;
    source_type: string;
    capability_tags: string[];
    capability_descriptors: string[];
    model_config: Record<string, unknown> | null;
    created_at: string;
}
function getExternalAdapterType(modelConfig: Record<string, unknown> | null): 'a2a' | 'openclaw' | 'deerflow' | 'nanobot' | 'copaw' {
    if (!modelConfig) {
        return 'a2a';
    }
    const adapterType = typeof modelConfig.adapterType === 'string' ? modelConfig.adapterType.toLowerCase().trim() : '';
    if (adapterType === 'openclaw' ||
        adapterType === 'deerflow' ||
        adapterType === 'nanobot' ||
        adapterType === 'copaw') {
        return adapterType;
    }
    return 'a2a';
}
export type OrganizationEmployeesWorkspaceProps = {
    initialData: NonNullable<EmployeesInitialPayload>;
    showEmployeesPageHeader?: boolean;
};
export function OrganizationEmployeesWorkspace({ initialData, showEmployeesPageHeader = true, }: OrganizationEmployeesWorkspaceProps) {
    const { t } = useLanguage();
    const locale = 'en-US';
    const organizations = useMemo(() => (initialData.organizations ?? []) as OrgOption[], [initialData]);
    const statusLabel = useMemo(() => ({
        active: t('dashboard.org.statusActive'),
        inactive: t('dashboard.org.statusInactive'),
        free: t('dashboard.org.statusFree'),
    }) as Record<string, string>, [t]);
    const sourceLabel = useMemo(() => ({
        'market-agent': t('dashboard.org.marketAgent'),
        'platform-built': t('dashboard.org.platformBuilt'),
    }) as Record<string, string>, [t]);
    const statusOptions = useMemo(() => [
        { value: 'active', label: t('dashboard.org.statusActive') },
        { value: 'inactive', label: t('dashboard.org.statusInactive') },
        { value: 'free', label: t('dashboard.org.statusFree') },
    ], [t]);
    const [selectedOrg, setSelectedOrg] = useState(initialData.selectedOrganizationId ?? '');
    const [employees, setEmployees] = useState<EmployeeRow[]>(() => (initialData.employees ?? []).map((row) => ({
        ...row,
        capability_descriptors: row.capability_descriptors ?? [],
    })));
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);
    const [showAdd, setShowAdd] = useState(false);
    const [addId, setAddId] = useState('');
    const [addRoleCustomRequirements, setAddRoleCustomRequirements] = useState('');
    const [addCanonicalTags, setAddCanonicalTags] = useState<string[]>([]);
    const [addDescriptorsText, setAddDescriptorsText] = useState('');
    const [addModelProvider, setAddModelProvider] = useState('gpt');
    const [addSystemPrompt, setAddSystemPrompt] = useState('');
    const [adding, setAdding] = useState(false);
    const [selectedEmployee, setSelectedEmployee] = useState<EmployeeRow | null>(null);
    const [editEmployee, setEditEmployee] = useState<EmployeeRow | null>(null);
    const [editStatus, setEditStatus] = useState('');
    const [editCanonicalTags, setEditCanonicalTags] = useState<string[]>([]);
    const [editPreservedTags, setEditPreservedTags] = useState<string[]>([]);
    const [editDescriptorsText, setEditDescriptorsText] = useState('');
    const [editModelProvider, setEditModelProvider] = useState('');
    const [editSystemPrompt, setEditSystemPrompt] = useState('');
    const [saving, setSaving] = useState(false);
    const [editError, setEditError] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const selectedOrgName = useMemo(() => organizations.find((organization) => organization.id === selectedOrg)?.name ?? '', [organizations, selectedOrg]);
    const loadEmployees = useCallback(async (orgId: string) => {
        const response = await fetch(`/api/organization-employees?organizationId=${encodeURIComponent(orgId)}`, {
            credentials: 'same-origin',
        });
        const json = (await response.json()) as {
            error?: string;
            employees?: Array<Record<string, unknown>>;
        };
        if (!response.ok || !json.employees) {
            setMessage({
                type: 'error',
                text: t('dashboard.employees.loadFailedPrefix') + (json.error ?? response.statusText),
            });
            return;
        }
        setEmployees(json.employees.map((employee) => ({
            id: employee.id as string,
            unique_identifier: employee.unique_identifier as string,
            status: employee.status as string,
            source_type: employee.source_type as string,
            capability_tags: (employee.capability_tags as string[]) ?? [],
            capability_descriptors: Array.isArray(employee.capability_descriptors)
                ? (employee.capability_descriptors as string[])
                : [],
            model_config: employee.model_config as Record<string, unknown> | null,
            created_at: employee.created_at as string,
            role_name: (employee.roles as {
                name?: string;
            } | null)?.name ?? t('common.unknownRole'),
        })));
    }, [t]);
    async function handleOrgChange(orgId: string) {
        setSelectedOrg(orgId);
        setEmployees([]);
        setShowAdd(false);
        setSelectedEmployee(null);
        setEditEmployee(null);
        setMessage(null);
        setLoading(true);
        try {
            await loadEmployees(orgId);
        }
        catch (error) {
            setMessage({
                type: 'error',
                text: error instanceof Error ? error.message : String(error),
            });
        }
        finally {
            setLoading(false);
        }
    }
    async function handleAdd(e: FormEvent) {
        e.preventDefault();
        if (!addId.trim() || !addRoleCustomRequirements.trim() || !selectedOrg)
            return;
        if (addCanonicalTags.length === 0) {
            setMessage({ type: 'error', text: t('dashboard.employees.pickCanonicalRequired') });
            return;
        }
        setAdding(true);
        setMessage(null);
        const capabilityTags = [...addCanonicalTags].sort();
        const descriptorLines = addDescriptorsText
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
        const modelConfig = { modelProvider: addModelProvider, systemPrompt: addSystemPrompt || undefined };
        const res = await fetch('/api/organization-employees', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({
                organizationId: selectedOrg,
                uniqueIdentifier: addId.trim(),
                roleCustomRequirements: addRoleCustomRequirements.trim(),
                sourceType: 'platform-built',
                capabilityTags,
                capabilityDescriptors: descriptorLines,
                modelConfig: modelConfig ?? undefined,
                status: 'active',
            }),
        });
        const json = (await res.json()) as {
            error?: string;
            ok?: boolean;
            tagWarnings?: string[];
        };
        setAdding(false);
        if (!res.ok || !json.ok) {
            setMessage({
                type: 'error',
                text: t('dashboard.employees.addFailedPrefix') + (json.error ?? res.statusText),
            });
            return;
        }
        const warnParts = [...new Set(json.tagWarnings ?? [])];
        const successText = warnParts.length > 0
            ? `${t('dashboard.employees.employeeAdded')} (${warnParts.join('; ')})`
            : t('dashboard.employees.employeeAdded');
        setMessage({ type: 'success', text: successText });
        setAddId('');
        setAddRoleCustomRequirements('');
        setAddCanonicalTags([]);
        setAddDescriptorsText('');
        setAddSystemPrompt('');
        setShowAdd(false);
        await loadEmployees(selectedOrg);
    }
    const canonicalTagSet = useMemo(() => new Set<string>(CANONICAL_CAPABILITY_TAGS), []);
    function openEditModal(employee: EmployeeRow) {
        setEditEmployee(employee);
        setEditStatus(employee.status);
        const canonical = employee.capability_tags.filter((tag) => canonicalTagSet.has(tag));
        const nonCanonical = employee.capability_tags.filter((tag) => !canonicalTagSet.has(tag));
        setEditCanonicalTags(canonical);
        setEditPreservedTags(nonCanonical);
        setEditDescriptorsText(employee.capability_descriptors.join('\n'));
        setEditModelProvider((employee.model_config as Record<string, string>)?.modelProvider ?? 'gpt');
        setEditSystemPrompt((employee.model_config as Record<string, string>)?.systemPrompt ?? '');
        setEditError(null);
    }
    async function handleSaveEdit() {
        if (!editEmployee)
            return;
        const capabilityTags = [...new Set([...editCanonicalTags, ...editPreservedTags])].sort();
        if (editEmployee.source_type === 'platform-built' && capabilityTags.length === 0) {
            setEditError(t('dashboard.employees.pickCanonicalRequired'));
            return;
        }
        setSaving(true);
        setEditError(null);
        const descriptorLines = editDescriptorsText
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
        const modelConfig = editEmployee.source_type === 'platform-built'
            ? { modelProvider: editModelProvider, systemPrompt: editSystemPrompt || undefined }
            : editEmployee.model_config;
        const response = await fetch('/api/organization-employees', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({
                organizationId: selectedOrg,
                employeeId: editEmployee.id,
                status: editStatus,
                capabilityTags,
                capabilityDescriptors: descriptorLines,
                modelConfig: modelConfig ?? undefined,
            }),
        });
        const json = (await response.json()) as {
            ok?: boolean;
            error?: string;
        };
        setSaving(false);
        if (!response.ok || !json.ok) {
            setEditError(t('dashboard.employees.saveFailedPrefix') + (json.error ?? response.statusText));
            return;
        }
        setEditEmployee(null);
        setMessage({ type: 'success', text: t('dashboard.employees.employeeUpdated') });
        await loadEmployees(selectedOrg);
    }
    async function handleDelete(empId: string) {
        if (!window.confirm(t('common.confirmDeleteEmployee')))
            return;
        setDeletingId(empId);
        setMessage(null);
        const response = await fetch('/api/organization-employees', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({
                organizationId: selectedOrg,
                employeeId: empId,
            }),
        });
        const json = (await response.json()) as {
            ok?: boolean;
            error?: string;
        };
        setDeletingId(null);
        if (!response.ok || !json.ok) {
            setMessage({
                type: 'error',
                text: t('dashboard.employees.deleteFailedPrefix') + (json.error ?? response.statusText),
            });
            return;
        }
        setEmployees((prev) => prev.filter((employee) => employee.id !== empId));
        if (selectedEmployee?.id === empId)
            setSelectedEmployee(null);
        if (editEmployee?.id === empId)
            setEditEmployee(null);
        setMessage({ type: 'success', text: t('dashboard.employees.employeeDeleted') });
    }
    const columns: DataTableColumn<EmployeeRow>[] = useMemo(() => [
        {
            key: 'identifier',
            header: t('dashboard.employees.identifier'),
            render: (row) => (<span className="truncate text-sm font-medium text-nb-text">{row.unique_identifier}</span>),
        },
        {
            key: 'role',
            header: t('dashboard.employees.role'),
            render: (row) => <span className="text-sm text-nb-text">{row.role_name}</span>,
        },
        {
            key: 'status',
            header: t('dashboard.org.tableStatus'),
            render: (row) => (<Badge variant={row.status === 'active' ? 'success' : row.status === 'inactive' ? 'muted' : 'warning'}>

            {statusLabel[row.status] ?? row.status}

          </Badge>),
        },
        {
            key: 'sourceType',
            header: t('dashboard.employees.employeesPageSourceLabel'),
            render: (row) => (<span className="text-sm text-nb-text">{sourceLabel[row.source_type] ?? row.source_type}</span>),
        },
        {
            key: 'capabilityTags',
            header: t('dashboard.employees.capabilityTags'),
            render: (row) => (<div className="flex flex-wrap gap-1">

            {row.capability_tags.slice(0, 3).map((tag) => (<span key={tag} className="rounded bg-nb-border-subtle px-2 py-0.5 text-xs text-nb-accent">

                {tag}

              </span>))}

            {row.capability_tags.length > 3 && (<span className="text-xs text-nb-text-muted">+{row.capability_tags.length - 3}</span>)}

          </div>),
        },
        {
            key: 'createdAt',
            header: t('dashboard.employees.createdAt'),
            render: (row) => (<span className="text-sm text-nb-text">{new Date(row.created_at).toLocaleString(locale)}</span>),
        },
    ], [locale, sourceLabel, statusLabel, t]);
    if (loading) {
        return (<div className="space-y-4">

        <Skeleton className="h-8 w-56"/>

        <Skeleton className="h-24 w-full"/>

        <Skeleton className="h-24 w-full"/>

      </div>);
    }
    const headerActions = (<div className="flex items-center gap-3">

            {organizations.length > 1 && (<Select value={selectedOrg} onChange={(e) => void handleOrgChange(e.target.value)} className="w-auto max-w-xs" aria-label={t('dashboard.employees.selectOrg')}>

                {organizations.map((organization) => (<option key={organization.id} value={organization.id}>

                    {organization.name}

                  </option>))}

              </Select>)}

            {organizations.length === 1 && (<span className="text-sm text-nb-text-muted">{selectedOrgName || organizations[0].name}</span>)}

            {selectedOrg && !showAdd && (<Button variant="primary" size="md" onClick={() => {
                    setShowAdd(true);
                    setAddId('');
                    setAddRoleCustomRequirements('');
                    setAddCanonicalTags([]);
                    setAddDescriptorsText('');
                    setAddSystemPrompt('');
                }}>

                {t('dashboard.employees.addEmployee')}

              </Button>)}

          </div>);
    return (<div className="space-y-6">

      {showEmployeesPageHeader ? (<PageHeader variant="plain" title={t('dashboard.employees.title')} subtitle={t('dashboard.employees.subtitle')} actions={headerActions}/>) : selectedOrg ? (<div className="flex flex-wrap items-center justify-end gap-3">

            {headerActions}

          </div>) : null}



      {message && (<Alert variant={message.type === 'success' ? 'success' : 'error'} className="mb-6">

          {message.text}

        </Alert>)}



      {selectedOrg && (<div className="grid gap-4 md:grid-cols-3">

          <Card padding="md">

            <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

              {'Employees'}

            </div>

            <div className="mt-3 text-2xl font-semibold text-nb-text">{employees.length}</div>

          </Card>

          <Card padding="md">

            <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

              {'Active'}

            </div>

            <div className="mt-3 text-2xl font-semibold text-nb-text">

              {employees.filter((item) => item.status === 'active').length}

            </div>

          </Card>

          <Card padding="md">

            <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">

              {'Market agents'}

            </div>

            <div className="mt-3 text-2xl font-semibold text-nb-text">

              {employees.filter((item) => item.source_type === 'market-agent').length}

            </div>

          </Card>

        </div>)}



      {organizations.length === 0 && (<Card padding="lg">

          <p className="text-center text-sm text-nb-text-muted">{t('dashboard.employees.createOrgFirst')}</p>

        </Card>)}



      {showAdd && selectedOrg && (<Card className="mb-6" padding="md">

          <div className="mb-4 flex items-center justify-between">

            <h2 className="text-sm font-semibold text-nb-text">
              <UserPlus className="mr-2 inline h-4 w-4 text-emerald-300" aria-hidden />
              {t('dashboard.employees.addNewTitle')}
            </h2>

            <button type="button" onClick={() => setShowAdd(false)} className="text-xs text-nb-text-muted hover:text-nb-text-muted">

              {t('common.cancel')}

            </button>

          </div>

          <form onSubmit={handleAdd} className="space-y-4">

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">

              <div className="space-y-2">

                <Label>{t('dashboard.employees.identifier')}</Label>

                <Input type="text" value={addId} onChange={(e) => setAddId(e.target.value)} placeholder={t('dashboard.employees.identifierPhShort')} required/>

              </div>

              <div className="space-y-2">

                <Label>{t('dashboard.employees.sourceType')}</Label>

                <Input type="text" value={t('dashboard.org.platformBuilt')} readOnly/>

                <p className="text-xs text-nb-text-muted">{t('dashboard.employees.marketOnboardingHint')}</p>

              </div>

              <div className="space-y-2 sm:col-span-2 lg:col-span-3">

                <Label>{t('dashboard.employees.capabilityTags')}</Label>

                <p className="text-xs text-nb-text-muted">{t('dashboard.employees.capabilityCategoriesHint')}</p>

                <div className="flex flex-wrap gap-2">

                  {CANONICAL_CAPABILITY_TAGS.map((tag) => {
                    const on = addCanonicalTags.includes(tag);
                    return (<button key={tag} type="button" onClick={() => {
                            setAddCanonicalTags((prev) => (prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]));
                        }} className={`rounded px-2 py-1 text-xs font-medium transition ${on ? 'bg-nb-sidebar-item-active text-white' : 'bg-nb-border-subtle text-nb-text'}`}>

                        {tag}

                      </button>);
                })}

                </div>

              </div>

              <div className="space-y-2 sm:col-span-2 lg:col-span-3">

                <Label>{t('dashboard.employees.capabilityDescriptorsLabel')}</Label>

                <textarea value={addDescriptorsText} onChange={(e) => setAddDescriptorsText(e.target.value)} placeholder={t('dashboard.employees.capabilityDescriptorsHint')} rows={3} className="block w-full rounded-[var(--radius-md)] border border-nb-border-subtle bg-nb-bg px-3 py-2 text-sm text-nb-text placeholder:text-nb-text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-nb-accent"/>

                <p className="text-xs text-nb-text-muted">{t('dashboard.employees.capabilityDescriptorsHint')}</p>

              </div>

            </div>

            <div className="space-y-2">

              <Label>{t('dashboard.employees.roleCustomRequirements')}</Label>

              <textarea value={addRoleCustomRequirements} onChange={(e) => setAddRoleCustomRequirements(e.target.value)} placeholder={t('dashboard.employees.roleCustomRequirementsPh')} required rows={4} className="block w-full rounded-[var(--radius-md)] border border-nb-border-subtle bg-nb-bg px-3 py-2 text-sm text-nb-text placeholder:text-nb-text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-nb-accent"/>

              <p className="text-xs text-nb-text-muted">{t('dashboard.employees.roleCustomRequirementsHint')}</p>

            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

              <div className="space-y-2">

                <Label>{t('dashboard.employees.modelProvider')}</Label>

                <Select value={addModelProvider} onChange={(e) => setAddModelProvider(e.target.value)}>

                  <option value="gpt">GPT</option>

                  <option value="claude">Claude</option>

                  <option value="gemini">Gemini</option>

                  <option value="deepseek">DeepSeek</option>

                </Select>

              </div>

              <div className="space-y-2">

                <Label>{t('dashboard.employees.systemPromptOptional')}</Label>

                <Input type="text" value={addSystemPrompt} onChange={(e) => setAddSystemPrompt(e.target.value)} placeholder={t('dashboard.employees.systemPromptPh')}/>

              </div>

            </div>

            <Button type="submit" variant="primary" size="md" disabled={adding || !addId.trim() || !addRoleCustomRequirements.trim() || addCanonicalTags.length === 0} loading={adding}>

              {adding ? t('common.adding') : t('common.add')}

            </Button>

          </form>

        </Card>)}



      {selectedOrg && (<DataTable<EmployeeRow> columns={columns} data={employees} rowKey={(row) => row.id} selectedRowKey={selectedEmployee?.id ?? null} onRowClick={(row) => setSelectedEmployee(row)} emptyTitle={t('dashboard.employees.emptyList')}/>)}



      <DetailSidePanel open={selectedEmployee !== null} title={t('dashboard.employees.detail')} onClose={() => setSelectedEmployee(null)} ariaLabel={t('dashboard.employees.detail')} actions={<div className="flex gap-2">

            <Button variant="primary" size="md" onClick={() => {
                if (selectedEmployee)
                    openEditModal(selectedEmployee);
            }}>

              {t('dashboard.employees.edit')}

            </Button>

            <Button variant="secondary" size="md" onClick={() => {
                if (selectedEmployee)
                    void handleDelete(selectedEmployee.id);
            }} disabled={deletingId === selectedEmployee?.id} loading={deletingId === selectedEmployee?.id}>

              {deletingId === selectedEmployee?.id ? t('common.deleting') : t('common.delete')}

            </Button>

          </div>}>

        {selectedEmployee && (<div className="space-y-4 text-sm">

            <div>

              <span className="text-xs text-nb-text-muted">{t('dashboard.employees.identifier')}</span>

              <p className="text-nb-text">{selectedEmployee.unique_identifier}</p>

            </div>

            <div>

              <span className="text-xs text-nb-text-muted">{t('dashboard.employees.role')}</span>

              <p className="text-nb-text">{selectedEmployee.role_name}</p>

            </div>

            <div>

              <span className="text-xs text-nb-text-muted">{t('dashboard.org.tableStatus')}</span>

              <p className="text-nb-text">

                <Badge variant={selectedEmployee.status === 'active'
                ? 'success'
                : selectedEmployee.status === 'inactive'
                    ? 'muted'
                    : 'warning'}>

                  {statusLabel[selectedEmployee.status] ?? selectedEmployee.status}

                </Badge>

              </p>

            </div>

            <div>

              <span className="text-xs text-nb-text-muted">

                {t('dashboard.employees.employeesPageSourceLabel')}

              </span>

              <p className="text-nb-text">{sourceLabel[selectedEmployee.source_type] ?? selectedEmployee.source_type}</p>

            </div>

            <div>

              <span className="text-xs text-nb-text-muted">{t('dashboard.employees.capabilityTags')}</span>

              <div className="mt-1 flex flex-wrap gap-1">

                {selectedEmployee.capability_tags.length > 0 ? (selectedEmployee.capability_tags.map((tag) => (<span key={tag} className="rounded bg-nb-border-subtle px-2 py-0.5 text-xs text-nb-accent">

                      {tag}

                    </span>))) : (<span className="text-nb-text-muted">{t('common.none')}</span>)}

              </div>

            </div>

            <div>

              <span className="text-xs text-nb-text-muted">{t('dashboard.employees.capabilityDescriptorsLabel')}</span>

              <div className="mt-1 flex flex-wrap gap-1">

                {selectedEmployee.capability_descriptors.length > 0 ? (selectedEmployee.capability_descriptors.map((line, index) => (<span key={`d-${index}-${line.slice(0, 24)}`} className="rounded bg-nb-border-subtle px-2 py-0.5 text-xs text-nb-text">

                      {line}

                    </span>))) : (<span className="text-nb-text-muted">{t('common.none')}</span>)}

              </div>

            </div>



            {selectedEmployee.source_type === 'platform-built' && selectedEmployee.model_config && (<>

                <div>

                  <span className="text-xs text-nb-text-muted">{t('dashboard.employees.modelProvider')}</span>

                  <p className="text-nb-text">

                    {(selectedEmployee.model_config as Record<string, string>).modelProvider ?? t('common.notSet')}

                  </p>

                </div>

                <div>

                  <span className="text-xs text-nb-text-muted">{t('dashboard.employees.systemPromptLabel')}</span>

                  <p className="break-words text-nb-text">

                    {(selectedEmployee.model_config as Record<string, string>).systemPrompt || t('common.notSet')}

                  </p>

                </div>

              </>)}

            {selectedEmployee.source_type === 'market-agent' && selectedEmployee.model_config && (<>

                <div>

                  <span className="text-xs text-nb-text-muted">{t('dashboard.employees.marketAgentAdapterType')}</span>

                  <p className="text-nb-text">

                    {(() => {
                    const adapterType = getExternalAdapterType(selectedEmployee.model_config as Record<string, unknown>);
                    if (adapterType === 'openclaw')
                        return t('dashboard.employees.adapterOpenClaw');
                    if (adapterType === 'deerflow')
                        return t('dashboard.employees.adapterDeerFlow');
                    if (adapterType === 'nanobot')
                        return 'nanobot';
                    if (adapterType === 'copaw')
                        return 'copaw';
                    return t('dashboard.employees.adapterA2a');
                })()}

                  </p>

                </div>

                <div>

                  <span className="text-xs text-nb-text-muted">Endpoint</span>

                  <p className="text-xs text-nb-text">{t('dashboard.employees.marketAgentInboundOnly')}</p>

                </div>

                <div>

                  <span className="text-xs text-nb-text-muted">

                    {(() => {
                    const adapterType = getExternalAdapterType(selectedEmployee.model_config as Record<string, unknown>);
                    if (adapterType === 'openclaw')
                        return t('dashboard.employees.openclawAgentId');
                    if (adapterType === 'deerflow')
                        return t('dashboard.employees.deerflowAssistantId');
                    if (adapterType === 'nanobot')
                        return 'nanobotTenantId';
                    if (adapterType === 'copaw')
                        return 'copawTenantId';
                    return t('dashboard.employees.agentCardPath');
                })()}

                  </span>

                  <p className="break-all text-nb-text">

                    {(() => {
                    const cfg = selectedEmployee.model_config as Record<string, string>;
                    const adapterType = getExternalAdapterType(selectedEmployee.model_config as Record<string, unknown>);
                    if (adapterType === 'openclaw')
                        return cfg.openclawAgentId || 'main';
                    if (adapterType === 'deerflow')
                        return cfg.deerflowAssistantId || 'lead_agent';
                    if (adapterType === 'nanobot')
                        return cfg.nanobotTenantId || 'optional';
                    if (adapterType === 'copaw')
                        return cfg.copawTenantId || 'optional';
                    return cfg.agentCardPath || t('dashboard.employees.agentCardPathPh');
                })()}

                  </p>

                </div>

                <div>

                  <span className="text-xs text-nb-text-muted">{t('dashboard.employees.apiKey')}</span>

                  <p className="text-nb-text">

                    {(selectedEmployee.model_config as Record<string, unknown>).hasApiKey === true
                    ? '••••••••'
                    : t('common.notSet')}

                  </p>

                </div>

                <div>

                  <span className="text-xs text-nb-text-muted">{t('dashboard.employees.authHeader')}</span>

                  <p className="text-nb-text">

                    {(selectedEmployee.model_config as Record<string, string>).authHeader || 'Authorization'}

                  </p>

                </div>

              </>)}

            <div>

              <span className="text-xs text-nb-text-muted">{t('dashboard.employees.createdAt')}</span>

              <p className="text-nb-text">{new Date(selectedEmployee.created_at).toLocaleString(locale)}</p>

            </div>

          </div>)}

      </DetailSidePanel>



      <EditModal open={editEmployee !== null} title={t('dashboard.employees.edit')} onClose={() => {
            setEditEmployee(null);
            setEditError(null);
        }} onSubmit={() => void handleSaveEdit()} loading={saving}>

        {editEmployee && (<div className="space-y-4">

            {editError && <Alert variant="error">{editError}</Alert>}

            <div className="space-y-2">

              <Label>{t('dashboard.org.tableStatus')}</Label>

              <Select value={editStatus} onChange={(e) => setEditStatus(e.target.value)}>

                {statusOptions.map((statusOption) => (<option key={statusOption.value} value={statusOption.value}>

                    {statusOption.label}

                  </option>))}

              </Select>

            </div>

            <div className="space-y-2">

              <Label>{t('dashboard.employees.capabilityTags')}</Label>

              <p className="text-xs text-nb-text-muted">{t('dashboard.employees.capabilityCategoriesHint')}</p>

              <div className="flex flex-wrap gap-2">

                {CANONICAL_CAPABILITY_TAGS.map((tag) => {
                    const on = editCanonicalTags.includes(tag);
                    return (<button key={tag} type="button" onClick={() => {
                            setEditCanonicalTags((prev) => (prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]));
                        }} className={`rounded px-2 py-1 text-xs font-medium transition ${on ? 'bg-nb-sidebar-item-active text-white' : 'bg-nb-border-subtle text-nb-text'}`}>

                        {tag}

                      </button>);
                })}

              </div>

            </div>

            <div className="space-y-2">

              <Label>{t('dashboard.employees.capabilityDescriptorsLabel')}</Label>

              <textarea value={editDescriptorsText} onChange={(e) => setEditDescriptorsText(e.target.value)} rows={3} className="block w-full rounded-[var(--radius-md)] border border-nb-border-subtle bg-nb-bg px-3 py-2 text-sm text-nb-text placeholder:text-nb-text-muted focus:border-transparent focus:outline-none focus:ring-2 focus:ring-nb-accent"/>

              <p className="text-xs text-nb-text-muted">{t('dashboard.employees.capabilityDescriptorsHint')}</p>

            </div>

            {editEmployee.source_type === 'platform-built' && (<>

                <div className="space-y-2">

                  <Label>{t('dashboard.employees.modelProvider')}</Label>

                  <Select value={editModelProvider} onChange={(e) => setEditModelProvider(e.target.value)}>

                    <option value="gpt">GPT</option>

                    <option value="claude">Claude</option>

                    <option value="gemini">Gemini</option>

                    <option value="deepseek">DeepSeek</option>

                  </Select>

                </div>

                <div className="space-y-2">

                  <Label>{t('dashboard.employees.editSystemPrompt')}</Label>

                  <Input type="text" value={editSystemPrompt} onChange={(e) => setEditSystemPrompt(e.target.value)} placeholder={t('dashboard.employees.systemPromptPh')}/>

                </div>

              </>)}

          </div>)}

      </EditModal>

    </div>);
}
