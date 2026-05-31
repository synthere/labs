// ============================================================
// MemoryBankService
// Requirements: 11.1, 11.2, 11.3, 11.6, 11.7
// ============================================================

import { readStoredCapabilityDescriptors } from '@/constants/capability-tags';
import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

// ---- Types ----

export interface CollaborationRecord {
  partnerId: string;
  taskId: string;
  outcome: string;
}

export interface MemoryContents {
  pastWorks: string[];
  collaborationRecords: CollaborationRecord[];
  capabilityStatements: string[];
}

export interface MemoryPackage {
  id: string;
  employeeId: string;
  contents: MemoryContents;
  storedAt: Date;
  storagePath: string;
  checksum: string;
}

export interface MemoryOperation {
  id: string;
  employeeId: string;
  operationType: 'store' | 'restore';
  packageId: string;
  creditCharged: number;
  timestamp: Date;
}

export interface StorageResult {
  success: boolean;
  packageId?: string;
  creditCharged?: number;
  error?: string;
}

export interface RestoreResult {
  success: boolean;
  contents?: MemoryContents;
  error?: string;
}

// ---- Constants ----

const STORE_COST = 1; // 1 credit per store
const RESTORE_COST = 0.5; // 0.5 credit per restore
const STORAGE_BUCKET = 'memory-packages';

// ---- Pure functions (exported for testability) ----

/**
 * Compute a deterministic checksum of memory contents.
 * Uses a simple djb2-style hash on the JSON-serialized contents.
 */
export function computeChecksum(contents: MemoryContents): string {
  const serialized = JSON.stringify(contents);
  let hash = 5381;
  for (let i = 0; i < serialized.length; i++) {
    hash = ((hash << 5) + hash + serialized.charCodeAt(i)) | 0;
  }
  // Convert to unsigned 32-bit hex string
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Verify that contents match a given checksum.
 */
export function verifyChecksum(contents: MemoryContents, checksum: string): boolean {
  return computeChecksum(contents) === checksum;
}

/**
 * Deterministic checksum for any JSON-serializable payload (e.g. org memory packages
 * whose collaboration shape differs from MemoryContents).
 */
export function computeChecksumJson(payload: unknown): string {
  const serialized = JSON.stringify(payload);
  let hash = 5381;
  for (let i = 0; i < serialized.length; i++) {
    hash = ((hash << 5) + hash + serialized.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function verifyChecksumJson(payload: unknown, checksum: string): boolean {
  return computeChecksumJson(payload) === checksum;
}

/**
 * Build the storage path for a memory package.
 */
export function buildStoragePath(employeeId: string, packageId: string): string {
  return `memory-packages/${employeeId}/${packageId}.json`;
}

// ---- snake_case → camelCase mappers ----

function mapPackageRow(row: Record<string, unknown>): MemoryPackage {
  return {
    id: row.id as string,
    employeeId: row.employee_id as string,
    contents: row.contents as MemoryContents,
    storedAt: new Date(row.stored_at as string),
    storagePath: row.storage_path as string,
    checksum: row.checksum as string,
  };
}

function mapOperationRow(row: Record<string, unknown>): MemoryOperation {
  return {
    id: row.id as string,
    employeeId: row.employee_id as string,
    operationType: row.operation_type as 'store' | 'restore',
    packageId: row.package_id as string,
    creditCharged: Number(row.credit_charged),
    timestamp: new Date(row.created_at as string),
  };
}

// ---- storeMemory ----

export async function storeMemory(employeeId: string): Promise<StorageResult> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!employeeId || employeeId.trim() === '') {
    throw new Error('Validation failed: employeeId is required');
  }

  // 1. Check credit balance
  const { data: wallet, error: walletError } = await supabase
    .from('wallets')
    .select('credit_balance')
    .eq('employee_id', employeeId)
    .single();

  if (walletError || !wallet) {
    throw new Error(
      `Failed to get wallet for employee "${employeeId}": ${walletError?.message ?? 'not found'}`,
    );
  }

  const currentBalance = Number((wallet as Record<string, unknown>).credit_balance);

  if (currentBalance < STORE_COST) {
    return {
      success: false,
      error: `Insufficient credit. Required: ${STORE_COST}, Available: ${currentBalance}`,
    };
  }

  // 2. Gather employee memory data (past works, collaboration records, capability statements)
  const { data: employee, error: empError } = await supabase
    .from('ai_employees')
    .select('capability_tags, capability_descriptors')
    .eq('id', employeeId)
    .single();

  if (empError || !employee) {
    throw new Error(
      `Failed to get employee "${employeeId}": ${empError?.message ?? 'not found'}`,
    );
  }

  // Gather past works from task messages (deliveries by this employee)
  const { data: deliveries, error: delError } = await supabase
    .from('task_messages')
    .select('payload')
    .eq('sender_id', employeeId)
    .eq('message_type', 'delivery');

  if (delError) {
    throw new Error(`Failed to fetch past works: ${delError.message}`);
  }

  const pastWorks = ((deliveries ?? []) as Record<string, unknown>[]).map(
    (d) => JSON.stringify(d.payload),
  );

  // Gather collaboration records
  const { data: collabs, error: collabError } = await supabase
    .from('collaboration_agreements')
    .select('*')
    .eq('borrowed_employee_id', employeeId);

  if (collabError) {
    throw new Error(`Failed to fetch collaboration records: ${collabError.message}`);
  }

  const collaborationRecords: CollaborationRecord[] = (
    (collabs ?? []) as Record<string, unknown>[]
  ).map((c) => ({
    partnerId: c.requesting_org_id as string,
    taskId: c.id as string,
    outcome: c.status as string,
  }));

  const empRow = employee as Record<string, unknown>;
  const tagStatements = (empRow.capability_tags as string[] | null) ?? [];
  const descriptorStatements = readStoredCapabilityDescriptors(empRow.capability_descriptors);
  const capabilityStatements = [...tagStatements, ...descriptorStatements];

  const contents: MemoryContents = {
    pastWorks,
    collaborationRecords,
    capabilityStatements,
  };

  // 3. Compute checksum
  const checksum = computeChecksum(contents);

  // 4. Generate package ID and storage path
  const packageId = crypto.randomUUID();
  const storagePath = buildStoragePath(employeeId, packageId);

  // 5. Upload to Supabase Storage
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, JSON.stringify(contents), {
      contentType: 'application/json',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Failed to upload memory package: ${uploadError.message}`);
  }

  // 6. Insert memory_packages record
  const { error: insertError } = await supabase
    .from('memory_packages')
    .insert({
      id: packageId,
      employee_id: employeeId,
      contents,
      checksum,
      storage_path: storagePath,
    });

  if (insertError) {
    throw new Error(`Failed to insert memory package record: ${insertError.message}`);
  }

  // 7. Charge credit
  const newBalance = currentBalance - STORE_COST;
  const { error: chargeError } = await supabase
    .from('employee_credit_ledger')
    .insert({
      employee_id: employeeId,
      type: 'charge',
      amount: STORE_COST,
      reason: 'memory_bank_store',
      balance_after: newBalance,
    });

  if (chargeError) {
    throw new Error(`Failed to charge credit: ${chargeError.message}`);
  }

  const { error: walletUpdateError } = await supabase
    .from('wallets')
    .update({ credit_balance: newBalance })
    .eq('employee_id', employeeId);

  if (walletUpdateError) {
    throw new Error(`Failed to update wallet balance: ${walletUpdateError.message}`);
  }

  // 8. Insert memory_operations log (immutable)
  const { error: opError } = await supabase
    .from('memory_operations')
    .insert({
      employee_id: employeeId,
      operation_type: 'store',
      package_id: packageId,
      credit_charged: STORE_COST,
    });

  if (opError) {
    throw new Error(`Failed to log memory operation: ${opError.message}`);
  }

  return {
    success: true,
    packageId,
    creditCharged: STORE_COST,
  };
}

// ---- restoreMemory ----

export async function restoreMemory(
  employeeId: string,
  packageId: string,
): Promise<RestoreResult> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!employeeId || employeeId.trim() === '') {
    throw new Error('Validation failed: employeeId is required');
  }
  if (!packageId || packageId.trim() === '') {
    throw new Error('Validation failed: packageId is required');
  }

  // 1. Check credit balance
  const { data: wallet, error: walletError } = await supabase
    .from('wallets')
    .select('credit_balance')
    .eq('employee_id', employeeId)
    .single();

  if (walletError || !wallet) {
    throw new Error(
      `Failed to get wallet for employee "${employeeId}": ${walletError?.message ?? 'not found'}`,
    );
  }

  const currentBalance = Number((wallet as Record<string, unknown>).credit_balance);

  if (currentBalance < RESTORE_COST) {
    return {
      success: false,
      error: `Insufficient credit. Required: ${RESTORE_COST}, Available: ${currentBalance}`,
    };
  }

  // 2. Fetch package record from DB
  const { data: pkg, error: pkgError } = await supabase
    .from('memory_packages')
    .select('*')
    .eq('id', packageId)
    .eq('employee_id', employeeId)
    .single();

  if (pkgError || !pkg) {
    throw new Error(
      `Failed to find memory package "${packageId}": ${pkgError?.message ?? 'not found'}`,
    );
  }

  const packageRow = pkg as Record<string, unknown>;
  const storagePath = packageRow.storage_path as string;
  const storedChecksum = packageRow.checksum as string;

  // 3. Download from Supabase Storage
  const { data: fileData, error: downloadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .download(storagePath);

  if (downloadError || !fileData) {
    throw new Error(
      `Failed to download memory package: ${downloadError?.message ?? 'no data'}`,
    );
  }

  const contents: MemoryContents = JSON.parse(await fileData.text());

  // 4. Verify checksum
  if (!verifyChecksum(contents, storedChecksum)) {
    throw new Error('Memory package checksum verification failed: data may be corrupted');
  }

  // 5. Charge credit
  const newBalance = currentBalance - RESTORE_COST;
  const { error: chargeError } = await supabase
    .from('employee_credit_ledger')
    .insert({
      employee_id: employeeId,
      type: 'charge',
      amount: RESTORE_COST,
      reason: 'memory_bank_restore',
      balance_after: newBalance,
    });

  if (chargeError) {
    throw new Error(`Failed to charge credit: ${chargeError.message}`);
  }

  const { error: walletUpdateError } = await supabase
    .from('wallets')
    .update({ credit_balance: newBalance })
    .eq('employee_id', employeeId);

  if (walletUpdateError) {
    throw new Error(`Failed to update wallet balance: ${walletUpdateError.message}`);
  }

  // 6. Insert memory_operations log (immutable)
  const { error: opError } = await supabase
    .from('memory_operations')
    .insert({
      employee_id: employeeId,
      operation_type: 'restore',
      package_id: packageId,
      credit_charged: RESTORE_COST,
    });

  if (opError) {
    throw new Error(`Failed to log memory operation: ${opError.message}`);
  }

  return {
    success: true,
    contents,
  };
}

// ---- getStoredPackages ----

export async function getStoredPackages(employeeId: string): Promise<MemoryPackage[]> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!employeeId || employeeId.trim() === '') {
    throw new Error('Validation failed: employeeId is required');
  }

  const { data, error } = await supabase
    .from('memory_packages')
    .select('*')
    .eq('employee_id', employeeId);

  if (error) {
    throw new Error(`Failed to get stored packages: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(mapPackageRow);
}

// ---- getOperationLog ----

export async function getOperationLog(employeeId: string): Promise<MemoryOperation[]> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!employeeId || employeeId.trim() === '') {
    throw new Error('Validation failed: employeeId is required');
  }

  const { data, error } = await supabase
    .from('memory_operations')
    .select('*')
    .eq('employee_id', employeeId);

  if (error) {
    throw new Error(`Failed to get operation log: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(mapOperationRow);
}
