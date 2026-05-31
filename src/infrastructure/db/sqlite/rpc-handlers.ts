/**
 * @file rpc-handlers.ts
 * @brief SQLite implementations of Postgres SECURITY DEFINER RPCs used by the app.
 */

import type Database from 'better-sqlite3';

type RpcResult = { data: unknown; error: { message: string } | null };

function jsonResult(db: Database.Database, obj: unknown): RpcResult {
  return { data: obj, error: null };
}

function jsonError(message: string): RpcResult {
  return { data: null, error: { message } };
}

export function executeSqliteRpc(
  db: Database.Database,
  fn: string,
  params: Record<string, unknown> | undefined,
): RpcResult {
  const p = params ?? {};
  switch (fn) {
    case 'consume_rate_limit':
      return rpcConsumeRateLimit(db, p);
    case 'finance_transfer_atomic':
      return rpcFinanceTransferAtomic(db, p);
    case 'finance_lock_escrow_atomic':
      return rpcFinanceLockEscrowAtomic(db, p);
    case 'finance_release_milestone_atomic':
      return rpcFinanceReleaseMilestoneAtomic(db, p);
    case 'finance_refund_escrow_atomic':
      return rpcFinanceRefundEscrowAtomic(db, p);
    case 'claim_next_task_run_job':
      return rpcClaimNextTaskRunJob(db);
    case 'claim_next_strategic_plan_job':
      return rpcClaimNextStrategicPlanJob(db);
    case 'claim_next_orchestration_graph_job':
      return rpcClaimNextOrchestrationGraphJob(db);
    case 'claim_next_organization_metrics_job':
      return rpcClaimNextOrganizationMetricsJob(db);
    case 'resolve_market_agent_api_key':
      return rpcResolveMarketAgentApiKey(db, p);
    case 'touch_market_agent_api_key':
      return rpcTouchMarketAgentApiKey(db, p);
    case 'apply_organization_credit_out':
      return rpcApplyOrganizationCreditOut(db, p);
    case 'withdraw_organization_credit_to_founder':
      return rpcWithdrawOrganizationCreditToFounder(db, p);
    case 'transfer_founder_credit_to_organization':
      return rpcTransferFounderCreditToOrganization(db, p);
    case 'apply_user_credit_purchase':
      return rpcApplyUserCreditPurchase(db, p);
    default:
      return jsonError(`Unknown RPC in local SQLite mode: ${fn}`);
  }
}

function rpcConsumeRateLimit(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const key = String(p.p_key ?? '');
  const maxActions = Number(p.p_max_actions);
  const windowMs = Number(p.p_window_ms);
  const now = new Date().toISOString();
  if (!key.trim()) {
    return jsonResult(db, { allowed: false, retryAfterMs: 0, error: 'key is required' });
  }
  if (maxActions <= 0 || windowMs <= 0) {
    return jsonResult(db, { allowed: false, retryAfterMs: 0, error: 'invalid limit params' });
  }

  const row = db.prepare('SELECT * FROM api_rate_limits WHERE key = ?').get(key) as
    | { window_start: string; count: number }
    | undefined;

  if (!row) {
    db.prepare(
      'INSERT INTO api_rate_limits (key, window_start, count, updated_at) VALUES (?, ?, 1, ?)',
    ).run(key, now, now);
    return jsonResult(db, { allowed: true, retryAfterMs: 0 });
  }

  const windowStartMs = Date.parse(row.window_start);
  const nowMs = Date.now();
  if (Number.isNaN(windowStartMs) || nowMs - windowStartMs >= windowMs) {
    db.prepare('UPDATE api_rate_limits SET window_start = ?, count = 1, updated_at = ? WHERE key = ?').run(
      now,
      now,
      key,
    );
    return jsonResult(db, { allowed: true, retryAfterMs: 0 });
  }

  if (row.count >= maxActions) {
    const retryAfterMs = Math.max(0, Math.floor(windowStartMs + windowMs - nowMs));
    db.prepare('UPDATE api_rate_limits SET updated_at = ? WHERE key = ?').run(now, key);
    return jsonResult(db, { allowed: false, retryAfterMs });
  }

  db.prepare('UPDATE api_rate_limits SET count = count + 1, updated_at = ? WHERE key = ?').run(now, key);
  return jsonResult(db, { allowed: true, retryAfterMs: 0 });
}

function rpcFinanceTransferAtomic(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const fromType = String(p.p_from_type ?? '');
  const fromId = String(p.p_from_id ?? '');
  const toType = String(p.p_to_type ?? '');
  const toId = String(p.p_to_id ?? '');
  const amount = Number(p.p_amount);
  const actorUserId = String(p.p_actor_user_id ?? '');
  const idempotencyKey =
    p.p_idempotency_key == null || String(p.p_idempotency_key).trim() === ''
      ? null
      : String(p.p_idempotency_key);
  const memo = String(p.p_memo ?? '');

  if (fromType !== 'employee' && fromType !== 'organization') {
    return jsonResult(db, { ok: false, error: 'Validation failed: party must be employee|organization' });
  }
  if (toType !== 'employee' && toType !== 'organization') {
    return jsonResult(db, { ok: false, error: 'Validation failed: party must be employee|organization' });
  }
  if (!fromId || !toId) {
    return jsonResult(db, { ok: false, error: 'Validation failed: party.id is required' });
  }
  if (fromType === toType && fromId === toId) {
    return jsonResult(db, { ok: false, error: 'from and to must be different' });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return jsonResult(db, { ok: false, error: 'Validation failed: amount must be positive' });
  }
  if (!actorUserId) {
    return jsonResult(db, { ok: false, error: 'Validation failed: actorUserId is required' });
  }

  if (fromType === 'employee') {
    if (actorUserId !== fromId) {
      return jsonResult(db, { ok: false, error: 'Permission denied: only source employee can transfer' });
    }
  } else {
    const org = db.prepare('SELECT founder_id FROM organizations WHERE id = ?').get(fromId) as
      | { founder_id: string }
      | undefined;
    if (!org || org.founder_id !== actorUserId) {
      return jsonResult(db, {
        ok: false,
        error: org ? 'Permission denied: only source organization founder can transfer' : 'Failed to validate source organization',
      });
    }
  }

  if (idempotencyKey) {
    const existing = db
      .prepare(
        "SELECT id FROM ledger_transactions WHERE operation_type = 'transfer' AND idempotency_key = ? LIMIT 1",
      )
      .get(idempotencyKey) as { id: string } | undefined;
    if (existing) {
      return jsonResult(db, { ok: true, transactionId: existing.id });
    }
  }

  try {
    const tx = db.transaction(() => {
      let fromBalance: number;
      if (fromType === 'employee') {
        const w = db.prepare('SELECT credit_balance FROM wallets WHERE employee_id = ?').get(fromId) as
          | { credit_balance: number }
          | undefined;
        if (!w) {
          throw new Error('Source wallet not found');
        }
        fromBalance = Number(w.credit_balance);
      } else {
        const w = db
          .prepare('SELECT credit_balance FROM organization_wallets WHERE organization_id = ?')
          .get(fromId) as { credit_balance: number } | undefined;
        if (!w) {
          throw new Error('Source wallet not found');
        }
        fromBalance = Number(w.credit_balance);
      }
      if (fromBalance < amount) {
        throw new Error('Insufficient balance');
      }

      let toBalance: number;
      if (toType === 'employee') {
        const w = db.prepare('SELECT credit_balance FROM wallets WHERE employee_id = ?').get(toId) as
          | { credit_balance: number }
          | undefined;
        if (!w) {
          throw new Error('Destination wallet not found');
        }
        toBalance = Number(w.credit_balance);
      } else {
        const w = db
          .prepare('SELECT credit_balance FROM organization_wallets WHERE organization_id = ?')
          .get(toId) as { credit_balance: number } | undefined;
        if (!w) {
          throw new Error('Destination wallet not found');
        }
        toBalance = Number(w.credit_balance);
      }

      const txId = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        'INSERT INTO ledger_transactions (id, operation_type, idempotency_key, memo, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run(txId, 'transfer', idempotencyKey, memo || 'transfer', now);
      db.prepare(
        'INSERT INTO ledger_entries (id, transaction_id, entry_index, party_type, party_id, side, amount, reason, created_at) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?)',
      ).run(crypto.randomUUID(), txId, fromType, fromId, 'debit', amount, memo || 'transfer', now);
      db.prepare(
        'INSERT INTO ledger_entries (id, transaction_id, entry_index, party_type, party_id, side, amount, reason, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)',
      ).run(crypto.randomUUID(), txId, toType, toId, 'credit', amount, memo || 'transfer', now);

      if (fromType === 'employee') {
        db.prepare('UPDATE wallets SET credit_balance = ? WHERE employee_id = ?').run(
          fromBalance - amount,
          fromId,
        );
      } else {
        db.prepare('UPDATE organization_wallets SET credit_balance = ? WHERE organization_id = ?').run(
          fromBalance - amount,
          fromId,
        );
      }
      if (toType === 'employee') {
        db.prepare('UPDATE wallets SET credit_balance = ? WHERE employee_id = ?').run(
          toBalance + amount,
          toId,
        );
      } else {
        db.prepare('UPDATE organization_wallets SET credit_balance = ? WHERE organization_id = ?').run(
          toBalance + amount,
          toId,
        );
      }
      return txId;
    });
    const txId = tx();
    return jsonResult(db, { ok: true, transactionId: txId });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonResult(db, { ok: false, error: msg });
  }
}

function rpcFinanceLockEscrowAtomic(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const payerType = String(p.p_payer_type ?? '');
  const payerId = String(p.p_payer_id ?? '');
  const payeeType = String(p.p_payee_type ?? '');
  const payeeId = String(p.p_payee_id ?? '');
  const amount = Number(p.p_amount);
  const actorUserId = String(p.p_actor_user_id ?? '');
  const idempotencyKey =
    p.p_idempotency_key == null || String(p.p_idempotency_key).trim() === ''
      ? null
      : String(p.p_idempotency_key);
  const memo = String(p.p_memo ?? '');

  if (payerType !== 'employee' && payerType !== 'organization') {
    return jsonResult(db, { ok: false, error: 'Validation failed: party must be employee|organization' });
  }
  if (payeeType !== 'employee' && payeeType !== 'organization') {
    return jsonResult(db, { ok: false, error: 'Validation failed: party must be employee|organization' });
  }
  if (!payerId || !payeeId || (payerType === payeeType && payerId === payeeId)) {
    return jsonResult(db, { ok: false, error: 'Validation failed' });
  }
  if (!Number.isFinite(amount) || amount <= 0 || !actorUserId) {
    return jsonResult(db, { ok: false, error: 'Validation failed' });
  }

  if (payerType === 'employee') {
    if (actorUserId !== payerId) {
      return jsonResult(db, { ok: false, error: 'Permission denied: only payer employee can lock escrow' });
    }
  } else {
    const org = db.prepare('SELECT founder_id FROM organizations WHERE id = ?').get(payerId) as
      | { founder_id: string }
      | undefined;
    if (!org || org.founder_id !== actorUserId) {
      return jsonResult(db, { ok: false, error: 'Permission denied: only payer organization founder can lock escrow' });
    }
  }

  if (idempotencyKey) {
    const existing = db
      .prepare('SELECT id, escrow_account_id, status FROM payment_contracts WHERE lock_idempotency_key = ? LIMIT 1')
      .get(idempotencyKey) as { id: string; escrow_account_id: string | null; status: string } | undefined;
    if (existing) {
      if (existing.status === 'created') {
        return jsonResult(db, { ok: false, error: 'Escrow lock not completed yet' });
      }
      return jsonResult(db, {
        ok: true,
        contractId: existing.id,
        escrowAccountId: existing.escrow_account_id ?? undefined,
      });
    }
  }

  try {
    const out = db.transaction(() => {
      let payerBalance: number;
      if (payerType === 'employee') {
        const w = db.prepare('SELECT credit_balance FROM wallets WHERE employee_id = ?').get(payerId) as
          | { credit_balance: number }
          | undefined;
        if (!w) {
          throw new Error('Payer wallet not found');
        }
        payerBalance = Number(w.credit_balance);
      } else {
        const w = db
          .prepare('SELECT credit_balance FROM organization_wallets WHERE organization_id = ?')
          .get(payerId) as { credit_balance: number } | undefined;
        if (!w) {
          throw new Error('Payer wallet not found');
        }
        payerBalance = Number(w.credit_balance);
      }
      if (payerBalance < amount) {
        throw new Error('Insufficient balance');
      }

      const contractId = crypto.randomUUID();
      const escrowId = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO payment_contracts (id, payer_party_type, payer_party_id, payee_party_type, payee_party_id, amount, status, lock_idempotency_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'created', ?, ?)`,
      ).run(contractId, payerType, payerId, payeeType, payeeId, amount, idempotencyKey, now);
      db.prepare('INSERT INTO escrow_accounts (id, contract_id, created_at) VALUES (?, ?, ?)').run(
        escrowId,
        contractId,
        now,
      );
      db.prepare('UPDATE payment_contracts SET escrow_account_id = ? WHERE id = ?').run(escrowId, contractId);

      const txId = crypto.randomUUID();
      db.prepare(
        'INSERT INTO ledger_transactions (id, operation_type, idempotency_key, memo, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run(txId, 'escrow_lock', idempotencyKey, memo || 'escrow_lock', now);
      db.prepare(
        'INSERT INTO ledger_entries (id, transaction_id, entry_index, party_type, party_id, side, amount, reason, created_at) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?)',
      ).run(crypto.randomUUID(), txId, payerType, payerId, 'debit', amount, memo || 'escrow_lock', now);
      db.prepare(
        'INSERT INTO ledger_entries (id, transaction_id, entry_index, party_type, party_id, side, amount, reason, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)',
      ).run(crypto.randomUUID(), txId, 'escrow', escrowId, 'credit', amount, memo || 'escrow_lock', now);

      if (payerType === 'employee') {
        db.prepare('UPDATE wallets SET credit_balance = ? WHERE employee_id = ?').run(
          payerBalance - amount,
          payerId,
        );
      } else {
        db.prepare('UPDATE organization_wallets SET credit_balance = ? WHERE organization_id = ?').run(
          payerBalance - amount,
          payerId,
        );
      }
      db.prepare("UPDATE payment_contracts SET status = 'escrow_locked' WHERE id = ?").run(contractId);
      return { contractId, escrowId, txId };
    })();
    return jsonResult(db, {
      ok: true,
      contractId: out.contractId,
      escrowAccountId: out.escrowId,
      transactionId: out.txId,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonResult(db, { ok: false, error: msg });
  }
}

function rpcFinanceReleaseMilestoneAtomic(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const contractId = String(p.p_contract_id ?? '');
  const actorUserId = String(p.p_actor_user_id ?? '');
  const idempotencyKey =
    p.p_idempotency_key == null || String(p.p_idempotency_key).trim() === ''
      ? null
      : String(p.p_idempotency_key);
  const memo = String(p.p_memo ?? '');
  if (!contractId || !actorUserId) {
    return jsonResult(db, { ok: false, error: 'Validation failed' });
  }

  if (idempotencyKey) {
    const ex = db
      .prepare('SELECT id, status FROM payment_contracts WHERE release_idempotency_key = ? LIMIT 1')
      .get(idempotencyKey) as { id: string; status: string } | undefined;
    if (ex) {
      if (ex.status !== 'completed') {
        return jsonResult(db, { ok: false, error: 'Release not completed yet' });
      }
      return jsonResult(db, { ok: true, contractId: ex.id });
    }
  }

  try {
    const out = db.transaction(() => {
      const c = db.prepare('SELECT * FROM payment_contracts WHERE id = ?').get(contractId) as
        | Record<string, unknown>
        | undefined;
      if (!c) {
        throw new Error('Failed to find payment contract');
      }
      if (String(c.status) !== 'escrow_locked') {
        throw new Error(`Invalid contract status: ${String(c.status)}`);
      }
      const payeeType = String(c.payee_party_type);
      const payeeId = String(c.payee_party_id);
      const escrowAccountId = String(c.escrow_account_id);
      const contractAmount = Number(c.amount);

      if (payeeType === 'employee') {
        if (actorUserId !== payeeId) {
          throw new Error('Permission denied: only payee employee can release milestone');
        }
      } else {
        const org = db.prepare('SELECT founder_id FROM organizations WHERE id = ?').get(payeeId) as
          | { founder_id: string }
          | undefined;
        if (!org || org.founder_id !== actorUserId) {
          throw new Error('Permission denied: only payee organization founder can release milestone');
        }
      }

      let payeeBalance: number;
      if (payeeType === 'employee') {
        const w = db.prepare('SELECT credit_balance FROM wallets WHERE employee_id = ?').get(payeeId) as
          | { credit_balance: number }
          | undefined;
        if (!w) {
          throw new Error('Payee wallet not found');
        }
        payeeBalance = Number(w.credit_balance);
      } else {
        const w = db
          .prepare('SELECT credit_balance FROM organization_wallets WHERE organization_id = ?')
          .get(payeeId) as { credit_balance: number } | undefined;
        if (!w) {
          throw new Error('Payee wallet not found');
        }
        payeeBalance = Number(w.credit_balance);
      }

      const now = new Date().toISOString();
      const txId = crypto.randomUUID();
      db.prepare(
        'INSERT INTO ledger_transactions (id, operation_type, idempotency_key, memo, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run(txId, 'milestone_release', idempotencyKey, memo || 'milestone_release', now);
      db.prepare(
        'INSERT INTO ledger_entries (id, transaction_id, entry_index, party_type, party_id, side, amount, reason, created_at) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?)',
      ).run(crypto.randomUUID(), txId, 'escrow', escrowAccountId, 'debit', contractAmount, memo || 'milestone_release', now);
      db.prepare(
        'INSERT INTO ledger_entries (id, transaction_id, entry_index, party_type, party_id, side, amount, reason, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)',
      ).run(
        crypto.randomUUID(),
        txId,
        payeeType,
        payeeId,
        'credit',
        contractAmount,
        memo || 'milestone_release',
        now,
      );

      if (payeeType === 'employee') {
        db.prepare('UPDATE wallets SET credit_balance = ? WHERE employee_id = ?').run(
          payeeBalance + contractAmount,
          payeeId,
        );
      } else {
        db.prepare('UPDATE organization_wallets SET credit_balance = ? WHERE organization_id = ?').run(
          payeeBalance + contractAmount,
          payeeId,
        );
      }
      db.prepare(
        "UPDATE payment_contracts SET status = 'completed', completed_at = ?, release_idempotency_key = ? WHERE id = ?",
      ).run(now, idempotencyKey, contractId);
      return txId;
    })();
    return jsonResult(db, { ok: true, contractId, transactionId: out });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonResult(db, { ok: false, error: msg });
  }
}

function rpcFinanceRefundEscrowAtomic(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const contractId = String(p.p_contract_id ?? '');
  const actorUserId = String(p.p_actor_user_id ?? '');
  const idempotencyKey =
    p.p_idempotency_key == null || String(p.p_idempotency_key).trim() === ''
      ? null
      : String(p.p_idempotency_key);
  const memo = String(p.p_memo ?? '');
  if (!contractId || !actorUserId) {
    return jsonResult(db, { ok: false, error: 'Validation failed' });
  }

  if (idempotencyKey) {
    const ex = db
      .prepare('SELECT id, status FROM payment_contracts WHERE refund_idempotency_key = ? LIMIT 1')
      .get(idempotencyKey) as { id: string; status: string } | undefined;
    if (ex) {
      if (ex.status !== 'cancelled') {
        return jsonResult(db, { ok: false, error: 'Refund not completed yet' });
      }
      return jsonResult(db, { ok: true, contractId: ex.id });
    }
  }

  try {
    const out = db.transaction(() => {
      const c = db.prepare('SELECT * FROM payment_contracts WHERE id = ?').get(contractId) as
        | Record<string, unknown>
        | undefined;
      if (!c) {
        throw new Error('Failed to find payment contract');
      }
      if (String(c.status) !== 'escrow_locked') {
        throw new Error(`Invalid contract status: ${String(c.status)}`);
      }
      const payerType = String(c.payer_party_type);
      const payerId = String(c.payer_party_id);
      const escrowAccountId = String(c.escrow_account_id);
      const contractAmount = Number(c.amount);

      if (payerType === 'employee') {
        if (actorUserId !== payerId) {
          throw new Error('Permission denied: only payer employee can refund escrow');
        }
      } else {
        const org = db.prepare('SELECT founder_id FROM organizations WHERE id = ?').get(payerId) as
          | { founder_id: string }
          | undefined;
        if (!org || org.founder_id !== actorUserId) {
          throw new Error('Permission denied: only payer organization founder can refund escrow');
        }
      }

      let payerBalance: number;
      if (payerType === 'employee') {
        const w = db.prepare('SELECT credit_balance FROM wallets WHERE employee_id = ?').get(payerId) as
          | { credit_balance: number }
          | undefined;
        if (!w) {
          throw new Error('Payer wallet not found');
        }
        payerBalance = Number(w.credit_balance);
      } else {
        const w = db
          .prepare('SELECT credit_balance FROM organization_wallets WHERE organization_id = ?')
          .get(payerId) as { credit_balance: number } | undefined;
        if (!w) {
          throw new Error('Payer wallet not found');
        }
        payerBalance = Number(w.credit_balance);
      }

      const now = new Date().toISOString();
      const txId = crypto.randomUUID();
      db.prepare(
        'INSERT INTO ledger_transactions (id, operation_type, idempotency_key, memo, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run(txId, 'full_refund', idempotencyKey, memo || 'full_refund', now);
      db.prepare(
        'INSERT INTO ledger_entries (id, transaction_id, entry_index, party_type, party_id, side, amount, reason, created_at) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?)',
      ).run(crypto.randomUUID(), txId, 'escrow', escrowAccountId, 'debit', contractAmount, memo || 'full_refund', now);
      db.prepare(
        'INSERT INTO ledger_entries (id, transaction_id, entry_index, party_type, party_id, side, amount, reason, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)',
      ).run(
        crypto.randomUUID(),
        txId,
        payerType,
        payerId,
        'credit',
        contractAmount,
        memo || 'full_refund',
        now,
      );

      if (payerType === 'employee') {
        db.prepare('UPDATE wallets SET credit_balance = ? WHERE employee_id = ?').run(
          payerBalance + contractAmount,
          payerId,
        );
      } else {
        db.prepare('UPDATE organization_wallets SET credit_balance = ? WHERE organization_id = ?').run(
          payerBalance + contractAmount,
          payerId,
        );
      }
      db.prepare(
        "UPDATE payment_contracts SET status = 'cancelled', completed_at = ?, refund_idempotency_key = ? WHERE id = ?",
      ).run(now, idempotencyKey, contractId);
      return txId;
    })();
    return jsonResult(db, { ok: true, contractId, transactionId: out });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonResult(db, { ok: false, error: msg });
  }
}

function claimQueuedJobTable(
  db: Database.Database,
  table: string,
): RpcResult {
  try {
    const row = db
      .prepare(
        `SELECT * FROM ${table} WHERE status = 'queued' AND attempt_count < max_attempts ORDER BY queued_at ASC LIMIT 1`,
      )
      .get() as Record<string, unknown> | undefined;
    if (!row || !row.id) {
      return { data: null, error: null };
    }
    const id = String(row.id);
    const now = new Date().toISOString();
    const attempt = Number(row.attempt_count ?? 0) + 1;
    db.prepare(
      `UPDATE ${table} SET status = 'running', attempt_count = ?, started_at = ?, updated_at = ?, last_error = NULL WHERE id = ?`,
    ).run(attempt, now, now, id);
    const updated = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) as Record<string, unknown>;
    return { data: [deserializeRow(updated)], error: null };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonError(msg);
  }
}

function rpcClaimNextTaskRunJob(db: Database.Database): RpcResult {
  return claimQueuedJobTable(db, 'task_run_jobs');
}

function rpcClaimNextStrategicPlanJob(db: Database.Database): RpcResult {
  return claimQueuedJobTable(db, 'strategic_plan_jobs');
}

function rpcClaimNextOrchestrationGraphJob(db: Database.Database): RpcResult {
  return claimQueuedJobTable(db, 'orchestration_graph_jobs');
}

function rpcClaimNextOrganizationMetricsJob(db: Database.Database): RpcResult {
  return claimQueuedJobTable(db, 'organization_metrics_jobs');
}

function rpcResolveMarketAgentApiKey(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const hash = String(p.p_key_hash ?? '');
  const row = db
    .prepare(
      'SELECT registered_by_user_id, market_agent_profile_id FROM market_agent_api_keys WHERE key_hash = ? AND revoked_at IS NULL LIMIT 1',
    )
    .get(hash) as { registered_by_user_id: string; market_agent_profile_id: string | null } | undefined;
  if (!row) {
    return { data: null, error: null };
  }
  return { data: [{ registered_by_user_id: row.registered_by_user_id, market_agent_profile_id: row.market_agent_profile_id ?? null }], error: null };
}

function rpcTouchMarketAgentApiKey(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const hash = String(p.p_key_hash ?? '');
  const now = new Date().toISOString();
  db.prepare('UPDATE market_agent_api_keys SET last_used_at = ? WHERE key_hash = ? AND revoked_at IS NULL').run(
    now,
    hash,
  );
  return { data: null, error: null };
}

/** Local parity with Postgres apply_organization_credit_out (no auth.uid(); trusted local DB). */
function rpcApplyOrganizationCreditOut(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const orgId = String(p.p_organization_id ?? '');
  const amount = Number(p.p_amount);
  const reason = String(p.p_reason ?? '');
  const refType = String(p.p_reference_type ?? '');
  const refIdRaw = p.p_reference_id;
  const refId =
    refIdRaw == null || String(refIdRaw).trim() === '' ? null : String(refIdRaw);

  if (!orgId.trim()) {
    return jsonError('organization id is required');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return jsonError('amount must be positive');
  }
  if (!reason.trim()) {
    return jsonError('reason is required');
  }
  if (!refType.trim()) {
    return jsonError('reference_type is required');
  }

  try {
    const run = db.transaction(() => {
      let row = db
        .prepare('SELECT credit_balance FROM organization_wallets WHERE organization_id = ?')
        .get(orgId) as { credit_balance: number } | undefined;

      if (!row) {
        const wid = crypto.randomUUID();
        const t0 = new Date().toISOString();
        db.prepare(
          'INSERT INTO organization_wallets (id, organization_id, credit_balance, created_at, updated_at) VALUES (?, ?, 0, ?, ?)',
        ).run(wid, orgId, t0, t0);
        row = { credit_balance: 0 };
      }

      const bal = Number(row.credit_balance);
      if (bal < amount) {
        throw new Error('insufficient organization credit');
      }

      const newBal = bal - amount;
      const now = new Date().toISOString();
      db.prepare('UPDATE organization_wallets SET credit_balance = ?, updated_at = ? WHERE organization_id = ?').run(
        newBal,
        now,
        orgId,
      );

      const ledgerId = crypto.randomUUID();
      db.prepare(
        'INSERT INTO organization_credit_ledger (id, organization_id, direction, amount, reason, reference_type, reference_id, balance_after, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(ledgerId, orgId, 'out', amount, reason, refType, refId, newBal, now);
    });

    run();

    const afterRow = db
      .prepare('SELECT credit_balance FROM organization_wallets WHERE organization_id = ?')
      .get(orgId) as { credit_balance: number };
    return jsonResult(db, Number(afterRow.credit_balance));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonError(msg);
  }
}

/** Local parity with Postgres withdraw_organization_credit_to_founder (no auth.uid()). */
function rpcWithdrawOrganizationCreditToFounder(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const orgId = String(p.p_organization_id ?? '');
  const amount = Number(p.p_amount);
  const reason = String(p.p_reason ?? '').trim();
  if (!orgId.trim()) {
    return jsonError('organization id is required');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return jsonError('amount must be positive');
  }
  if (!reason) {
    return jsonError('reason is required');
  }

  try {
    const run = db.transaction(() => {
      let row = db
        .prepare('SELECT credit_balance FROM organization_wallets WHERE organization_id = ?')
        .get(orgId) as { credit_balance: number } | undefined;

      if (!row) {
        const wid = crypto.randomUUID();
        const t0 = new Date().toISOString();
        db.prepare(
          'INSERT INTO organization_wallets (id, organization_id, credit_balance, created_at, updated_at) VALUES (?, ?, 0, ?, ?)',
        ).run(wid, orgId, t0, t0);
        row = { credit_balance: 0 };
      }

      const bal = Number(row.credit_balance);
      if (bal < amount) {
        throw new Error('insufficient organization credit');
      }

      const newOrgBal = bal - amount;
      const now = new Date().toISOString();
      db.prepare('UPDATE organization_wallets SET credit_balance = ?, updated_at = ? WHERE organization_id = ?').run(
        newOrgBal,
        now,
        orgId,
      );

      const founderId = (
        db.prepare('SELECT founder_id FROM organizations WHERE id = ?').get(orgId) as { founder_id: string } | undefined
      )?.founder_id;
      if (!founderId?.trim()) {
        throw new Error('organization not found');
      }

      let uRow = db
        .prepare('SELECT credit_balance FROM user_credit_wallets WHERE user_id = ?')
        .get(founderId) as { credit_balance: number } | undefined;
      if (!uRow) {
        db.prepare(
          'INSERT INTO user_credit_wallets (user_id, credit_balance, created_at, updated_at) VALUES (?, ?, ?, ?)',
        ).run(founderId, amount, now, now);
        uRow = { credit_balance: amount };
      } else {
        const newUserBal = Number(uRow.credit_balance) + amount;
        db.prepare('UPDATE user_credit_wallets SET credit_balance = ?, updated_at = ? WHERE user_id = ?').run(
          newUserBal,
          now,
          founderId,
        );
        uRow = { credit_balance: newUserBal };
      }

      const orgLedgerId = crypto.randomUUID();
      db.prepare(
        'INSERT INTO organization_credit_ledger (id, organization_id, direction, amount, reason, reference_type, reference_id, balance_after, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(orgLedgerId, orgId, 'out', amount, reason, 'withdraw_to_founder', null, newOrgBal, now);

      const userLedgerId = crypto.randomUUID();
      db.prepare(
        'INSERT INTO user_credit_ledger (id, user_id, direction, amount, reason, reference_type, reference_id, balance_after, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        userLedgerId,
        founderId,
        'in',
        amount,
        reason,
        'organization_withdraw',
        orgId,
        uRow.credit_balance,
        now,
      );
    });

    run();

    const afterOrg = db
      .prepare('SELECT credit_balance FROM organization_wallets WHERE organization_id = ?')
      .get(orgId) as { credit_balance: number };
    const founderId = (
      db.prepare('SELECT founder_id FROM organizations WHERE id = ?').get(orgId) as { founder_id: string } | undefined
    )!.founder_id;
    const afterUser = db
      .prepare('SELECT credit_balance FROM user_credit_wallets WHERE user_id = ?')
      .get(founderId) as { credit_balance: number };
    return jsonResult(db, {
      organizationBalanceAfter: Number(afterOrg.credit_balance),
      userBalanceAfter: Number(afterUser.credit_balance),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonError(msg);
  }
}

/** Local parity with Postgres transfer_founder_credit_to_organization (no auth.uid()). */
function rpcTransferFounderCreditToOrganization(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const orgId = String(p.p_organization_id ?? '');
  const amount = Number(p.p_amount);
  const reason = String(p.p_reason ?? '').trim();
  const actorUserId = String(p.p_actor_user_id ?? '');

  if (!orgId.trim()) {
    return jsonError('organization id is required');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return jsonError('amount must be positive');
  }
  if (!reason) {
    return jsonError('reason is required');
  }
  if (!actorUserId.trim()) {
    return jsonError('actor user id is required');
  }

  try {
    const run = db.transaction(() => {
      const org = db.prepare('SELECT founder_id FROM organizations WHERE id = ?').get(orgId) as
        | { founder_id: string }
        | undefined;
      if (!org?.founder_id?.trim()) {
        throw new Error('organization not found');
      }
      if (org.founder_id !== actorUserId) {
        throw new Error('permission denied: only founder can transfer startup credits');
      }

      const now = new Date().toISOString();
      const userWallet = db
        .prepare('SELECT credit_balance FROM user_credit_wallets WHERE user_id = ?')
        .get(actorUserId) as { credit_balance: number } | undefined;
      const userBalanceBefore = Number(userWallet?.credit_balance ?? 0);
      if (userBalanceBefore < amount) {
        throw new Error('insufficient user credit');
      }
      const userBalanceAfter = userBalanceBefore - amount;
      db.prepare('UPDATE user_credit_wallets SET credit_balance = ?, updated_at = ? WHERE user_id = ?').run(
        userBalanceAfter,
        now,
        actorUserId,
      );

      let orgWallet = db
        .prepare('SELECT credit_balance FROM organization_wallets WHERE organization_id = ?')
        .get(orgId) as { credit_balance: number } | undefined;
      if (!orgWallet) {
        db.prepare(
          'INSERT INTO organization_wallets (id, organization_id, credit_balance, created_at, updated_at) VALUES (?, ?, 0, ?, ?)',
        ).run(crypto.randomUUID(), orgId, now, now);
        orgWallet = { credit_balance: 0 };
      }
      const organizationBalanceAfter = Number(orgWallet.credit_balance) + amount;
      db.prepare('UPDATE organization_wallets SET credit_balance = ?, updated_at = ? WHERE organization_id = ?').run(
        organizationBalanceAfter,
        now,
        orgId,
      );

      db.prepare(
        'INSERT INTO organization_credit_ledger (id, organization_id, direction, amount, reason, reference_type, reference_id, balance_after, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        crypto.randomUUID(),
        orgId,
        'in',
        amount,
        reason,
        'founder_startup_transfer',
        actorUserId,
        organizationBalanceAfter,
        now,
      );

      db.prepare(
        'INSERT INTO user_credit_ledger (id, user_id, direction, amount, reason, reference_type, reference_id, balance_after, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(
        crypto.randomUUID(),
        actorUserId,
        'out',
        amount,
        reason,
        'organization_startup_credit',
        orgId,
        userBalanceAfter,
        now,
      );

      return { organizationBalanceAfter, userBalanceAfter };
    });

    const out = run();
    return jsonResult(db, {
      organizationBalanceAfter: Number(out.organizationBalanceAfter),
      userBalanceAfter: Number(out.userBalanceAfter),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonError(msg);
  }
}

/** Local parity with Postgres apply_user_credit_purchase (trusted local DB). */
function rpcApplyUserCreditPurchase(db: Database.Database, p: Record<string, unknown>): RpcResult {
  const userId = String(p.p_user_id ?? '');
  const amount = Number(p.p_amount);
  const idem = String(p.p_idempotency_key ?? '').trim();
  const provider = String(p.p_provider ?? '').trim();
  const externalRef = String(p.p_external_ref ?? '');
  const memo = String(p.p_memo ?? '').trim() || 'Credit purchase';

  if (!userId.trim()) {
    return jsonResult(db, { ok: false, error: 'invalid user or amount' });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return jsonResult(db, { ok: false, error: 'invalid user or amount' });
  }
  if (!idem) {
    return jsonResult(db, { ok: false, error: 'idempotency_key is required' });
  }
  if (!provider) {
    return jsonResult(db, { ok: false, error: 'provider is required' });
  }

  try {
    const run = db.transaction(() => {
      const now = new Date().toISOString();
      const eventId = crypto.randomUUID();
      const ins = db
        .prepare(
          `INSERT OR IGNORE INTO user_credit_purchase_events (id, user_id, idempotency_key, provider, external_ref, credits_amount, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(eventId, userId, idem, provider, externalRef, amount, 'completed', now);

      if (ins.changes === 0) {
        return { dedupe: true as const };
      }

      let uRow = db
        .prepare('SELECT credit_balance FROM user_credit_wallets WHERE user_id = ?')
        .get(userId) as { credit_balance: number } | undefined;
      if (!uRow) {
        db.prepare(
          'INSERT INTO user_credit_wallets (user_id, credit_balance, created_at, updated_at) VALUES (?, ?, ?, ?)',
        ).run(userId, amount, now, now);
        uRow = { credit_balance: amount };
      } else {
        const nb = Number(uRow.credit_balance) + amount;
        db.prepare('UPDATE user_credit_wallets SET credit_balance = ?, updated_at = ? WHERE user_id = ?').run(
          nb,
          now,
          userId,
        );
        uRow = { credit_balance: nb };
      }

      const ulId = crypto.randomUUID();
      db.prepare(
        'INSERT INTO user_credit_ledger (id, user_id, direction, amount, reason, reference_type, reference_id, balance_after, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).run(ulId, userId, 'in', amount, memo, 'purchase', eventId, uRow.credit_balance, now);

      return { dedupe: false as const, balance: uRow.credit_balance };
    });

    const out = run();
    if (out.dedupe) {
      const row = db
        .prepare('SELECT credit_balance FROM user_credit_wallets WHERE user_id = ?')
        .get(userId) as { credit_balance: number } | undefined;
      return jsonResult(db, {
        ok: true,
        userBalanceAfter: row ? Number(row.credit_balance) : 0,
        deduplicated: true,
      });
    }
    return jsonResult(db, {
      ok: true,
      userBalanceAfter: out.balance,
      deduplicated: false,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return jsonResult(db, { ok: false, error: msg });
  }
}

/** Map SQLite row keys to API shape (numbers/booleans/json strings). */
export function deserializeRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null || v === undefined) {
      out[k] = v;
      continue;
    }
    if (typeof v === 'number') {
      if (k === 'auto_complete' || k === 'meets_target' || k === 'data_sufficient' || k === 'requires_human_attention') {
        out[k] = Boolean(v);
        continue;
      }
    }
    if (typeof v === 'string' && (v.startsWith('{') || v.startsWith('['))) {
      try {
        out[k] = JSON.parse(v) as unknown;
        continue;
      } catch {
        /* keep string */
      }
    }
    out[k] = v;
  }
  return out;
}
