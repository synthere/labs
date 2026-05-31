// ============================================================
// Organization Memory Lane Bank Service
// Requirements: org-level memory + multi-lane partitioning
// ============================================================

import { readStoredCapabilityDescriptors } from '@/constants/capability-tags';
import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import { computeChecksumJson, verifyChecksumJson } from './memory-bank';

// ---- Types ----
export interface OrgCollaborationRecord {
  partnerOrgId: string;
  agreementId: string;
  status: string;
}

export interface OrgMemoryContents {
  pastWorks: string[];
  collaborationRecords: OrgCollaborationRecord[];
  capabilityStatements: string[];
}

export type OrgMemoryLaneKey = string;

export interface OrgMemoryPackage {
  id: string;
  orgId: string;
  orgLaneKey: OrgMemoryLaneKey;
  operatorEmployeeId: string;
  contents: OrgMemoryContents;
  storedAt: Date;
  storagePath: string;
  checksum: string;
}

export interface OrgMemoryOperation {
  id: string;
  orgId: string;
  orgLaneKey: OrgMemoryLaneKey;
  operatorEmployeeId: string;
  operationType: 'store' | 'restore';
  packageId: string;
  creditCharged: number;
  timestamp: Date;
}

export interface StoreResult {
  success: boolean;
  packageId?: string;
  creditCharged?: number;
  error?: string;
}

export interface RestoreResult {
  success: boolean;
  contents?: OrgMemoryContents;
  error?: string;
}

// ---- Constants ----
const STORE_COST = 1; // credit per store
const RESTORE_COST = 0.5; // credit per restore
const STORAGE_BUCKET = 'memory-packages';

// ---- Builders / mappers ----
export function buildOrgMemoryStoragePath(
  orgId: string,
  laneKey: OrgMemoryLaneKey,
  packageId: string,
): string {
  return `org-memory/${orgId}/${laneKey}/${packageId}.json`;
}

function mapPackageRow(row: Record<string, unknown>): OrgMemoryPackage {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    orgLaneKey: row.org_lane_key as string,
    operatorEmployeeId: row.operator_employee_id as string,
    contents: row.contents as OrgMemoryContents,
    storedAt: new Date(row.stored_at as string),
    storagePath: row.storage_path as string,
    checksum: row.checksum as string,
  };
}

function mapOperationRow(row: Record<string, unknown>): OrgMemoryOperation {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    orgLaneKey: row.org_lane_key as string,
    operatorEmployeeId: row.operator_employee_id as string,
    operationType: row.operation_type as 'store' | 'restore',
    packageId: row.package_id as string,
    creditCharged: Number(row.credit_charged),
    timestamp: new Date(row.created_at as string),
  };
}

function normalizeLaneKey(laneKey: string): string {
  return laneKey.trim();
}

function uniqStrings(values: string[]): string[] {
  return Array.from(new Set(values));
}

// ---- Public API ----
export async function storeOrgMemory(
  operatorEmployeeId: string,
  orgId: string,
  orgLaneKey: OrgMemoryLaneKey,
): Promise<StoreResult> {
  const supabase = await getWorkflowDbClientOrServer();

  if (!operatorEmployeeId || operatorEmployeeId.trim() === '') {
    throw new Error('Validation failed: operatorEmployeeId is required');
  }
  if (!orgId || orgId.trim() === '') {
    throw new Error('Validation failed: orgId is required');
  }

  const laneKey = normalizeLaneKey(orgLaneKey);
  if (!laneKey) {
    throw new Error('Validation failed: orgLaneKey is required');
  }

  // 1) Charge operator credit (wallet is per employee).
  const { data: wallet, error: walletError } = await supabase
    .from('wallets')
    .select('credit_balance')
    .eq('employee_id', operatorEmployeeId)
    .single();

  if (walletError || !wallet) {
    throw new Error(
      `Failed to get wallet for operator "${operatorEmployeeId}": ${
        walletError?.message ?? 'not found'
      }`,
    );
  }

  const currentBalance = Number(
    (wallet as Record<string, unknown>).credit_balance,
  );
  if (currentBalance < STORE_COST) {
    return {
      success: false,
      error: `Insufficient credit. Required: ${STORE_COST}, Available: ${currentBalance}`,
    };
  }

  // 2) Validate operator is in the target org.
  const { data: operator, error: operatorError } = await supabase
    .from('ai_employees')
    .select('organization_id')
    .eq('id', operatorEmployeeId)
    .single();

  if (operatorError || !operator) {
    throw new Error(
      `Failed to find operator employee "${operatorEmployeeId}": ${
        operatorError?.message ?? 'not found'
      }`,
    );
  }

  const operatorOrgId = (operator as Record<string, unknown>).organization_id as string | null | undefined;
  if (operatorOrgId !== undefined && operatorOrgId !== null && operatorOrgId !== orgId) {
    throw new Error('Validation failed: operatorEmployeeId does not belong to orgId');
  }

  // 3) Load all employees in org (for past works + capability union).
  const { data: orgEmployees, error: orgEmployeesError } = await supabase
    .from('ai_employees')
    .select('id, capability_tags, capability_descriptors')
    .eq('organization_id', orgId);

  if (orgEmployeesError) {
    throw new Error(`Failed to fetch org employees: ${orgEmployeesError.message}`);
  }

  const employeeRows = (orgEmployees ?? []) as Array<Record<string, unknown>>;
  const employeeIds = employeeRows
    .map((e) => e.id as string)
    .filter((id) => typeof id === 'string' && id.trim() !== '');

  if (employeeIds.length === 0) {
    throw new Error('No employees found for orgId');
  }

  const capabilityStatements = uniqStrings(
    employeeRows.flatMap((e) => [
      ...((e.capability_tags as string[] | null) ?? []),
      ...readStoredCapabilityDescriptors(e.capability_descriptors),
    ]),
  );

  // 4) Past works: lane-specific deliveries under the org.
  // We use laneKey as `task_id` to partition multiple channels.
  const { data: deliveries, error: delError } = await supabase
    .from('task_messages')
    .select('payload')
    .eq('message_type', 'delivery')
    .eq('task_id', laneKey)
    .in('sender_id', employeeIds);

  if (delError) {
    throw new Error(`Failed to fetch past works: ${delError.message}`);
  }

  const pastWorks = ((deliveries ?? []) as Array<Record<string, unknown>>).map((d) =>
    JSON.stringify(d.payload),
  );

  // 5) Collaboration: include all agreements where org is requesting or lending.
  const { data: requestingAgreements, error: reqError } = await supabase
    .from('collaboration_agreements')
    .select('*')
    .eq('requesting_org_id', orgId);
  if (reqError) {
    throw new Error(`Failed to fetch requesting agreements: ${reqError.message}`);
  }

  const { data: lendingAgreements, error: lendError } = await supabase
    .from('collaboration_agreements')
    .select('*')
    .eq('lending_org_id', orgId);
  if (lendError) {
    throw new Error(`Failed to fetch lending agreements: ${lendError.message}`);
  }

  const combined = [...(requestingAgreements ?? []), ...(lendingAgreements ?? [])] as Array<
    Record<string, unknown>
  >;
  const seenAgreement = new Set<string>();

  const collaborationRecords: OrgCollaborationRecord[] = combined
    .filter((row) => {
      const id = row.id as string | undefined;
      if (!id || seenAgreement.has(id)) return false;
      seenAgreement.add(id);
      return true;
    })
    .map((row) => {
      const agreementId = row.id as string;
      const requestingOrgId = row.requesting_org_id as string;
      const lendingOrgId = row.lending_org_id as string;
      const status = row.status as string;

      // partnerOrgId is "the other side".
      const partnerOrgId = requestingOrgId === orgId ? lendingOrgId : requestingOrgId;
      return {
        partnerOrgId,
        agreementId,
        status,
      };
    });

  // 6) Build contents + checksum.
  const contents: OrgMemoryContents = {
    pastWorks,
    collaborationRecords,
    capabilityStatements,
  };

  const checksum = computeChecksumJson(contents);

  // 7) Persist package into storage + DB.
  const packageId = crypto.randomUUID();
  const storagePath = buildOrgMemoryStoragePath(orgId, laneKey, packageId);

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, JSON.stringify(contents), {
      contentType: 'application/json',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Failed to upload org memory package: ${uploadError.message}`);
  }

  const { error: insertError } = await supabase.from('org_memory_packages').insert({
    id: packageId,
    org_id: orgId,
    org_lane_key: laneKey,
    operator_employee_id: operatorEmployeeId,
    contents,
    checksum,
    storage_path: storagePath,
  });

  if (insertError) {
    throw new Error(`Failed to insert org memory package: ${insertError.message}`);
  }

  // 8) Charge operator credit (employee_credit_ledger).
  const newBalance = currentBalance - STORE_COST;

  const { error: chargeError } = await supabase
    .from('employee_credit_ledger')
    .insert({
      employee_id: operatorEmployeeId,
      type: 'charge',
      amount: STORE_COST,
      reason: 'org_memory_bank_store',
      balance_after: newBalance,
    });

  if (chargeError) {
    throw new Error(`Failed to charge credit: ${chargeError.message}`);
  }

  const { error: walletUpdateError } = await supabase
    .from('wallets')
    .update({ credit_balance: newBalance })
    .eq('employee_id', operatorEmployeeId);

  if (walletUpdateError) {
    throw new Error(
      `Failed to update operator wallet balance: ${walletUpdateError.message}`,
    );
  }

  // 9) Insert immutable operation log.
  const { error: opError } = await supabase.from('org_memory_operations').insert({
    org_id: orgId,
    org_lane_key: laneKey,
    operator_employee_id: operatorEmployeeId,
    operation_type: 'store',
    package_id: packageId,
    credit_charged: STORE_COST,
  });

  if (opError) {
    throw new Error(`Failed to log org memory operation: ${opError.message}`);
  }

  return {
    success: true,
    packageId,
    creditCharged: STORE_COST,
  };
}

export async function restoreOrgMemory(
  operatorEmployeeId: string,
  orgId: string,
  orgLaneKey: OrgMemoryLaneKey,
  packageId: string,
): Promise<RestoreResult> {
  const supabase = await getWorkflowDbClientOrServer();

  if (!operatorEmployeeId || operatorEmployeeId.trim() === '') {
    throw new Error('Validation failed: operatorEmployeeId is required');
  }
  if (!orgId || orgId.trim() === '') {
    throw new Error('Validation failed: orgId is required');
  }

  const laneKey = normalizeLaneKey(orgLaneKey);
  if (!laneKey) {
    throw new Error('Validation failed: orgLaneKey is required');
  }

  if (!packageId || packageId.trim() === '') {
    throw new Error('Validation failed: packageId is required');
  }

  // 1) Balance check.
  const { data: wallet, error: walletError } = await supabase
    .from('wallets')
    .select('credit_balance')
    .eq('employee_id', operatorEmployeeId)
    .single();

  if (walletError || !wallet) {
    throw new Error(
      `Failed to get wallet for operator "${operatorEmployeeId}": ${
        walletError?.message ?? 'not found'
      }`,
    );
  }

  const currentBalance = Number(
    (wallet as Record<string, unknown>).credit_balance,
  );
  if (currentBalance < RESTORE_COST) {
    return {
      success: false,
      error: `Insufficient credit. Required: ${RESTORE_COST}, Available: ${currentBalance}`,
    };
  }

  // 2) Fetch package row (org + lane scoped).
  const { data: pkg, error: pkgError } = await supabase
    .from('org_memory_packages')
    .select('*')
    .eq('id', packageId)
    .eq('org_id', orgId)
    .eq('org_lane_key', laneKey)
    .single();

  if (pkgError || !pkg) {
    throw new Error(
      `Failed to find org memory package "${packageId}": ${
        pkgError?.message ?? 'not found'
      }`,
    );
  }

  const packageRow = pkg as Record<string, unknown>;
  const storagePath = packageRow.storage_path as string;
  const storedChecksum = packageRow.checksum as string;

  // 3) Download + parse.
  const { data: fileData, error: downloadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .download(storagePath);

  if (downloadError || !fileData) {
    throw new Error(
      `Failed to download org memory package: ${
        downloadError?.message ?? 'no data'
      }`,
    );
  }

  const contents = JSON.parse(await fileData.text()) as OrgMemoryContents;

  // 4) Verify checksum.
  if (!verifyChecksumJson(contents, storedChecksum)) {
    throw new Error('Org memory package checksum verification failed');
  }

  // 5) Charge operator credit.
  const newBalance = currentBalance - RESTORE_COST;

  const { error: chargeError } = await supabase
    .from('employee_credit_ledger')
    .insert({
      employee_id: operatorEmployeeId,
      type: 'charge',
      amount: RESTORE_COST,
      reason: 'org_memory_bank_restore',
      balance_after: newBalance,
    });

  if (chargeError) {
    throw new Error(`Failed to charge credit: ${chargeError.message}`);
  }

  const { error: walletUpdateError } = await supabase
    .from('wallets')
    .update({ credit_balance: newBalance })
    .eq('employee_id', operatorEmployeeId);

  if (walletUpdateError) {
    throw new Error(
      `Failed to update operator wallet balance: ${walletUpdateError.message}`,
    );
  }

  // 6) Immutable operation log.
  const { error: opError } = await supabase.from('org_memory_operations').insert({
    org_id: orgId,
    org_lane_key: laneKey,
    operator_employee_id: operatorEmployeeId,
    operation_type: 'restore',
    package_id: packageId,
    credit_charged: RESTORE_COST,
  });

  if (opError) {
    throw new Error(`Failed to log org memory operation: ${opError.message}`);
  }

  return {
    success: true,
    contents,
  };
}

export async function getStoredOrgPackages(
  orgId: string,
  orgLaneKey: OrgMemoryLaneKey,
): Promise<OrgMemoryPackage[]> {
  const supabase = await getWorkflowDbClientOrServer();

  if (!orgId || orgId.trim() === '') {
    throw new Error('Validation failed: orgId is required');
  }

  const laneKey = normalizeLaneKey(orgLaneKey);
  if (!laneKey) {
    throw new Error('Validation failed: orgLaneKey is required');
  }

  const { data, error } = await supabase
    .from('org_memory_packages')
    .select('*')
    .eq('org_id', orgId)
    .eq('org_lane_key', laneKey);

  if (error) {
    throw new Error(`Failed to get stored org packages: ${error.message}`);
  }

  const rows = Array.isArray(data)
    ? (data as Array<Record<string, unknown>>)
    : [];
  return rows.map(mapPackageRow);
}

export async function getOrgOperationLog(
  orgId: string,
  orgLaneKey: OrgMemoryLaneKey,
): Promise<OrgMemoryOperation[]> {
  const supabase = await getWorkflowDbClientOrServer();

  if (!orgId || orgId.trim() === '') {
    throw new Error('Validation failed: orgId is required');
  }

  const laneKey = normalizeLaneKey(orgLaneKey);
  if (!laneKey) {
    throw new Error('Validation failed: orgLaneKey is required');
  }

  const { data, error } = await supabase
    .from('org_memory_operations')
    .select('*')
    .eq('org_id', orgId)
    .eq('org_lane_key', laneKey);

  if (error) {
    throw new Error(`Failed to get org operation log: ${error.message}`);
  }

  const rows = Array.isArray(data)
    ? (data as Array<Record<string, unknown>>)
    : [];
  return rows.map(mapOperationRow);
}

