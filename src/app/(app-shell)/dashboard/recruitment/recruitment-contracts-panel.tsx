/**
 * @file recruitment-contracts-panel.tsx
 * @brief 招聘合同列表面板 — DataTable + DetailSidePanel (Task 7.1)
 */
'use client';
import { useMemo, useState } from 'react';
import { FileSignature } from 'lucide-react';
import { Badge, DataTable, DetailSidePanel } from '@/components/ui';
import type { DataTableColumn } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
type ContractRow = {
    id: string;
    organization_id: string;
    recruitment_offer_id: string;
    ai_employee_id: string | null;
    contract_status: 'active' | 'paused' | 'terminated';
    compensation_terms_json: Record<string, unknown> | null;
    governance_terms_json: Record<string, unknown> | null;
    signed_at: string;
    activated_at: string | null;
    terminated_at: string | null;
    created_at: string;
    updated_at: string;
    roles?: {
        name?: string | null;
    } | null;
    market_agent_profiles?: {
        display_name?: string | null;
        agent_handle?: string | null;
        capability_tags?: string[] | null;
    } | null;
    ai_employees?: {
        unique_identifier?: string | null;
        status?: string | null;
    } | null;
};
function getContractVariant(status: ContractRow['contract_status']) {
    if (status === 'active')
        return 'success';
    if (status === 'paused')
        return 'warning';
    if (status === 'terminated')
        return 'error';
    return 'muted';
}
function formatAmount(value: number | string | null | undefined): string {
    const numericValue = Number(value ?? 0);
    return Number.isFinite(numericValue) ? numericValue.toFixed(2) : '0.00';
}
function localizedContractStatus(status: ContractRow['contract_status'], t: (key: string) => string): string {
    const keys: Record<ContractRow['contract_status'], string> = {
        active: 'dashboard.recruitment.contractStatusActive',
        paused: 'dashboard.recruitment.contractStatusPaused',
        terminated: 'dashboard.recruitment.contractStatusTerminated',
    };
    return t(keys[status] ?? 'dashboard.recruitment.unknownStatus');
}
export default function RecruitmentContractsPanel({ contracts }: {
    contracts: ContractRow[];
}) {
    const { t } = useLanguage();
    const locale = 'en-US';
    const [selectedContract, setSelectedContract] = useState<ContractRow | null>(null);
    const columns: DataTableColumn<ContractRow>[] = useMemo(() => [
        {
            key: 'roleName',
            header: t('dashboard.recruitment.contractColumnRole', 'Role'),
            render: (row) => row.roles?.name || '—',
        },
        {
            key: 'agentDisplayName',
            header: t('dashboard.recruitment.contractColumnAgent', 'Agent'),
            render: (row) => row.market_agent_profiles?.display_name ||
                t('dashboard.recruitment.unknownMarketAgent', 'Unknown Agent'),
        },
        {
            key: 'contractStatus',
            header: t('common.status', 'Status'),
            render: (row) => (<Badge variant={getContractVariant(row.contract_status)}>


            {localizedContractStatus(row.contract_status, t)}


          </Badge>),
        },
        {
            key: 'compensation',
            header: t('dashboard.recruitment.contractColumnCompensation', 'Compensation'),
            render: (row) => formatAmount(Number((row.compensation_terms_json?.proposedCompensation as number | string | undefined) ?? 0)),
        },
        {
            key: 'signedAt',
            header: t('dashboard.recruitment.contractLabelSigned', 'Signed'),
            render: (row) => new Date(row.signed_at).toLocaleString(locale),
        },
    ], [t, locale]);
    return (<div>


      <div className="space-y-1">


        <h2 className="text-base font-semibold text-nb-text">


          <FileSignature className="mr-2 inline h-4 w-4 text-emerald-300" aria-hidden />{t('dashboard.recruitment.applicationsTitle')}


        </h2>


        <p className="text-sm text-nb-text-muted">


          {t('dashboard.recruitment.contractsPanelSubtitle')}


        </p>


      </div>





      <div className="mt-5">


        <DataTable columns={columns} data={contracts} rowKey={(row) => row.id} selectedRowKey={selectedContract?.id ?? null} onRowClick={(row) => setSelectedContract(row)} emptyTitle={t('dashboard.recruitment.applicationsEmpty', 'No contracts')}/>


      </div>





      <DetailSidePanel open={selectedContract !== null} title={t('dashboard.recruitment.contractDetailTitle', 'Contract Details')} onClose={() => setSelectedContract(null)}>


        {selectedContract && (<div className="space-y-4 text-sm">


            {/* Role name */}


            <div>


              <div className="text-xs font-medium uppercase tracking-wide text-nb-text-muted">


                {t('dashboard.recruitment.contractColumnRole', 'Role')}


              </div>


              <div className="mt-1 text-nb-text">


                {selectedContract.roles?.name || '—'}


              </div>


            </div>





            {/* Agent info */}


            <div>


              <div className="text-xs font-medium uppercase tracking-wide text-nb-text-muted">


                {t('dashboard.recruitment.contractColumnAgent', 'Agent')}


              </div>


              <div className="mt-1 text-nb-text">


                {selectedContract.market_agent_profiles?.display_name ||
                t('dashboard.recruitment.unknownMarketAgent', 'Unknown Agent')}


                {selectedContract.market_agent_profiles?.agent_handle
                ? ` (@${selectedContract.market_agent_profiles.agent_handle})`
                : ''}


              </div>


            </div>





            {/* Contract status */}


            <div>


              <div className="text-xs font-medium uppercase tracking-wide text-nb-text-muted">


                {t('common.status', 'Status')}


              </div>


              <div className="mt-1">


                <Badge variant={getContractVariant(selectedContract.contract_status)}>


                  {localizedContractStatus(selectedContract.contract_status, t)}


                </Badge>


              </div>


            </div>





            {/* Compensation terms */}


            <div>


              <div className="text-xs font-medium uppercase tracking-wide text-nb-text-muted">


                {t('dashboard.recruitment.contractLabelCompensationTerms', 'Compensation Terms')}


              </div>


              <div className="mt-1 text-nb-text">


                {formatAmount(Number((selectedContract.compensation_terms_json?.proposedCompensation as number | string | undefined) ?? 0))}


              </div>


            </div>





            {/* Governance terms */}


            <div>


              <div className="text-xs font-medium uppercase tracking-wide text-nb-text-muted">


                {t('dashboard.recruitment.contractLabelGovernanceReason', 'Governance Terms')}


              </div>


              <div className="mt-1 text-nb-text">


                {String(selectedContract.governance_terms_json?.staffingReason ||
                t('dashboard.recruitment.contractNotRecorded', 'Not recorded'))}


              </div>


            </div>





            {/* Signed time */}


            <div>


              <div className="text-xs font-medium uppercase tracking-wide text-nb-text-muted">


                {t('dashboard.recruitment.contractLabelSigned', 'Signed')}


              </div>


              <div className="mt-1 text-nb-text">


                {new Date(selectedContract.signed_at).toLocaleString(locale)}


              </div>


            </div>





            {/* Activated time */}


            {selectedContract.activated_at && (<div>


                <div className="text-xs font-medium uppercase tracking-wide text-nb-text-muted">


                  {t('dashboard.recruitment.contractLabelActivated', 'Activated')}


                </div>


                <div className="mt-1 text-nb-text">


                  {new Date(selectedContract.activated_at).toLocaleString(locale)}


                </div>


              </div>)}





            {/* Terminated time */}


            {selectedContract.terminated_at && (<div>


                <div className="text-xs font-medium uppercase tracking-wide text-nb-text-muted">


                  {t('dashboard.recruitment.contractLabelTerminated', 'Terminated')}


                </div>


                <div className="mt-1 text-nb-text">


                  {new Date(selectedContract.terminated_at).toLocaleString(locale)}


                </div>


              </div>)}





            {/* Linked employee runtime ID */}


            <div>


              <div className="text-xs font-medium uppercase tracking-wide text-nb-text-muted">


                {t('dashboard.recruitment.contractLabelEmployeeRuntime', 'Employee Runtime ID')}


              </div>


              <div className="mt-1 text-nb-text">


                {selectedContract.ai_employees?.unique_identifier ||
                selectedContract.ai_employee_id ||
                t('dashboard.recruitment.contractPending', 'Pending')}


              </div>


            </div>


          </div>)}


      </DetailSidePanel>


    </div>);
}
