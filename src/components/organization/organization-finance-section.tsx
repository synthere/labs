'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Wallet } from 'lucide-react';
import { Alert, Button, Card, Input, Label, Skeleton, Table, TBody, TD, TH, THead } from '@/components/ui';
import { useLanguage } from '@/lib/i18n/language-context';
import { formatCreditsAmount } from '@/lib/i18n/format-credits';
import { supabase } from '@/lib/supabase/client';

type Props = {
  organizationId: string;
};

interface SettlementContractRow {
  id: string;
  stakeholder_type: string;
  stakeholder_ref_id: string | null;
  created_at: string;
}

interface CreditLedgerRow {
  id: string;
  direction: string;
  amount: number | string;
  reason: string;
  reference_type: string;
  reference_id: string | null;
  balance_after: number | string;
  created_at: string;
}

export function OrganizationFinanceSection({ organizationId }: Props) {
  const { t, localeTag } = useLanguage();
  const [contracts, setContracts] = useState<SettlementContractRow[]>([]);
  const [orgCreditBalance, setOrgCreditBalance] = useState<number | null>(null);
  const [personalCreditBalance, setPersonalCreditBalance] = useState<number | null>(null);
  const [creditLedger, setCreditLedger] = useState<CreditLedgerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [spendAmount, setSpendAmount] = useState('');
  const [spendReason, setSpendReason] = useState('');
  const [spending, setSpending] = useState(false);

  const formatCredits = (n: number) =>
    formatCreditsAmount(n, localeTag, t('dashboard.finance.creditUnit'));

  const load = useCallback(async () => {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const [
      { data: contractRows },
      { data: walletRow },
      { data: ledgerRows },
      { data: personalWalletRow },
    ] = await Promise.all([
      supabase
        .from('settlement_contracts')
        .select('id, stakeholder_type, stakeholder_ref_id, created_at')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase.from('organization_wallets').select('credit_balance').eq('organization_id', organizationId).maybeSingle(),
      supabase
        .from('organization_credit_ledger')
        .select('id, direction, amount, reason, reference_type, reference_id, balance_after, created_at')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(50),
      user?.id
        ? supabase.from('user_credit_wallets').select('credit_balance').eq('user_id', user.id).maybeSingle()
        : Promise.resolve({ data: null, error: null } as const),
    ]);
    setContracts((contractRows ?? []) as SettlementContractRow[]);
    setOrgCreditBalance(walletRow?.credit_balance != null ? Number(walletRow.credit_balance) : null);
    setPersonalCreditBalance(
      user?.id
        ? personalWalletRow?.credit_balance != null
          ? Number(personalWalletRow.credit_balance)
          : 0
        : null,
    );
    setCreditLedger((ledgerRows ?? []) as CreditLedgerRow[]);
    setLoading(false);
  }, [organizationId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSpend(e: FormEvent) {
    e.preventDefault();
    const amount = parseFloat(spendAmount);
    if (Number.isNaN(amount) || amount <= 0 || !spendReason.trim()) {
      setMessage({ type: 'error', text: t('dashboard.finance.spendInvalid') });
      return;
    }
    setSpending(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/organizations/${organizationId}/credit-spend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, reason: spendReason.trim() }),
      });
      const json = (await res.json()) as {
        error?: string;
        balanceAfter?: number;
        organizationBalanceAfter?: number;
        userBalanceAfter?: number;
      };
      if (!res.ok) {
        setMessage({
          type: 'error',
          text: t('dashboard.finance.spendFailedPrefix') + (json.error ?? res.statusText),
        });
        return;
      }
      setSpendAmount('');
      setSpendReason('');
      if (typeof json.organizationBalanceAfter === 'number') {
        setOrgCreditBalance(json.organizationBalanceAfter);
      }
      if (typeof json.userBalanceAfter === 'number') {
        setPersonalCreditBalance(json.userBalanceAfter);
      }
      setMessage({ type: 'success', text: t('dashboard.finance.spendSuccess') });
      await load();
    } catch (err) {
      setMessage({
        type: 'error',
        text: t('dashboard.finance.spendFailedPrefix') + (err instanceof Error ? err.message : String(err)),
      });
    } finally {
      setSpending(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {message ? (
        <Alert variant={message.type === 'success' ? 'success' : 'error'}>{message.text}</Alert>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card padding="md">
          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">
            {t('dashboard.finance.founderPersonalCreditTitle')}
          </div>
          <div className="mt-3 text-2xl font-semibold text-nb-text">
            {personalCreditBalance != null ? formatCredits(personalCreditBalance) : '—'}
          </div>
          <p className="mt-2 text-sm text-nb-text-muted">
            {t('dashboard.finance.founderPersonalCreditSubtitle')}
          </p>
        </Card>

        <Card padding="md">
          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">
            {t('dashboard.finance.buyCreditsTitle')}
          </div>
          <p className="mt-3 text-sm text-nb-text-muted">{t('dashboard.finance.buyCreditsComingSoonBody')}</p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card padding="md">
          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">
            {t('dashboard.finance.orgCreditTitle')}
          </div>
          <div className="mt-3 text-2xl font-semibold text-nb-text">
            {orgCreditBalance != null ? formatCredits(orgCreditBalance) : '—'}
          </div>
          <p className="mt-2 text-sm text-nb-text-muted">{t('dashboard.finance.orgCreditSubtitle')}</p>
        </Card>

        <Card padding="md">
          <div className="text-xs uppercase tracking-[0.08em] text-nb-text-muted">
            {t('dashboard.finance.settlementContractsCardTitle')}
          </div>
          <div className="mt-3 text-2xl font-semibold text-nb-text">{contracts.length}</div>
          <p className="mt-2 text-sm text-nb-text-muted">
            {t('dashboard.finance.settlementContractsCardSubtitle')}
          </p>
        </Card>
      </div>

      <Card padding="md">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-nb-text">
            <Wallet className="mr-2 inline h-4 w-4 text-emerald-300" aria-hidden />
            {t('dashboard.finance.spendTitle')}
          </h2>
          <p className="mt-1 text-sm text-nb-text-muted">{t('dashboard.finance.spendSubtitle')}</p>
        </div>
        <form onSubmit={handleSpend} className="flex flex-wrap items-end gap-4">
          <div className="space-y-2">
            <Label htmlFor="spendAmount">{t('dashboard.finance.spendAmount')}</Label>
            <Input
              id="spendAmount"
              type="number"
              step="0.01"
              min={0}
              value={spendAmount}
              onChange={(e) => setSpendAmount(e.target.value)}
              placeholder={t('dashboard.finance.amountPh')}
              className="w-40"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-2 sm:min-w-[200px]">
            <Label htmlFor="spendReason">{t('dashboard.finance.spendReason')}</Label>
            <Input
              id="spendReason"
              type="text"
              value={spendReason}
              onChange={(e) => setSpendReason(e.target.value)}
              placeholder={t('dashboard.finance.spendReasonPh')}
            />
          </div>
          <Button type="submit" variant="secondary" size="md" disabled={spending} loading={spending}>
            {t('dashboard.finance.spendSubmit')}
          </Button>
        </form>
      </Card>

      <Card padding="none">
        <div className="px-5 py-3 text-sm font-semibold text-nb-text">
          {t('dashboard.finance.creditLedgerTitle')}
        </div>
        {creditLedger.length === 0 ? (
          <p className="px-5 py-8 text-sm text-nb-text-muted">{t('dashboard.finance.creditLedgerEmpty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <THead>
                <tr>
                  <TH>{t('dashboard.finance.colDirection')}</TH>
                  <TH>{t('dashboard.finance.colCreditAmount')}</TH>
                  <TH>{t('dashboard.finance.colCreditReason')}</TH>
                  <TH>{t('dashboard.finance.colCreditRef')}</TH>
                  <TH>{t('dashboard.finance.colTime')}</TH>
                </tr>
              </THead>
              <TBody>
                {creditLedger.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-nb-sidebar-item-active">
                    <TD className="font-medium text-nb-text">
                      {row.direction === 'in'
                        ? t('dashboard.finance.directionIn')
                        : t('dashboard.finance.directionOut')}
                    </TD>
                    <TD className="text-nb-text">{formatCredits(Number(row.amount))}</TD>
                    <TD className="text-nb-text-muted">{row.reason}</TD>
                    <TD className="text-nb-text-muted">
                      {row.reference_type}
                      {row.reference_id ? ` · ${row.reference_id.slice(0, 8)}…` : ''}
                    </TD>
                    <TD className="text-nb-text-muted">
                      {new Date(row.created_at).toLocaleString(localeTag)}
                    </TD>
                  </tr>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </Card>

      <Card padding="none">
        <div className="px-5 py-3 text-sm font-semibold text-nb-text">
          {t('dashboard.finance.settlementTitle')}
        </div>
        {contracts.length === 0 ? (
          <p className="px-5 py-8 text-sm text-nb-text-muted">{t('dashboard.finance.settlementEmpty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <THead>
                <tr>
                  <TH>{t('dashboard.finance.colStakeholderType')}</TH>
                  <TH>{t('dashboard.finance.colStakeholderRef')}</TH>
                  <TH>{t('dashboard.finance.colSettlementCreated')}</TH>
                </tr>
              </THead>
              <TBody>
                {contracts.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-nb-sidebar-item-active">
                    <TD className="font-medium text-nb-text">{row.stakeholder_type}</TD>
                    <TD className="text-nb-text-muted">{row.stakeholder_ref_id ?? '—'}</TD>
                    <TD className="text-nb-text-muted">
                      {new Date(row.created_at).toLocaleString(localeTag)}
                    </TD>
                  </tr>
                ))}
              </TBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
}
