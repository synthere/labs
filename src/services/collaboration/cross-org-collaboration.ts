// ============================================================
// CrossOrgCollaborationService
// Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type { CollaborationAgreement, SecondmentInput } from '@/types/collaboration';

// ---- snake_case → camelCase mapper ----

function mapAgreementRow(row: Record<string, unknown>): CollaborationAgreement {
  return {
    id: row.id as string,
    requestingOrgId: row.requesting_org_id as string,
    lendingOrgId: row.lending_org_id as string,
    borrowedEmployeeId: row.borrowed_employee_id as string,
    startDate: new Date(row.start_date as string),
    endDate: row.end_date ? new Date(row.end_date as string) : undefined,
    revenueSharingRatio: row.revenue_sharing_ratio as { requestingOrg: number; lendingOrg: number },
    status: row.status as CollaborationAgreement['status'],
    createdAt: new Date(row.created_at as string),
  };
}

// ---- Validation ----

function validateSecondmentInput(input: SecondmentInput): string[] {
  const errors: string[] = [];
  if (!input.requestingOrgId || input.requestingOrgId.trim() === '') {
    errors.push('requestingOrgId is required');
  }
  if (!input.lendingOrgId || input.lendingOrgId.trim() === '') {
    errors.push('lendingOrgId is required');
  }
  if (input.requestingOrgId === input.lendingOrgId) {
    errors.push('requestingOrgId and lendingOrgId must be different');
  }
  if (!input.borrowedEmployeeId || input.borrowedEmployeeId.trim() === '') {
    errors.push('borrowedEmployeeId is required');
  }
  if (!input.startDate) {
    errors.push('startDate is required');
  }
  if (!input.revenueSharingRatio) {
    errors.push('revenueSharingRatio is required');
  } else {
    const { requestingOrg, lendingOrg } = input.revenueSharingRatio;
    if (typeof requestingOrg !== 'number' || typeof lendingOrg !== 'number') {
      errors.push('revenueSharingRatio values must be numbers');
    } else if (Math.abs(requestingOrg + lendingOrg - 100) > 1e-9) {
      errors.push('revenueSharingRatio must sum to 100');
    }
  }
  return errors;
}

// ---- Pure functions (exported for testability) ----

/**
 * Check if a collaboration agreement is currently active and within its date range.
 */
export function isSecondmentActive(agreement: CollaborationAgreement, now: Date = new Date()): boolean {
  if (agreement.status !== 'active') return false;
  if (now < agreement.startDate) return false;
  if (agreement.endDate && now > agreement.endDate) return false;
  return true;
}

/**
 * Check if access should be revoked for a given agreement.
 * Access should be revoked when:
 * - The agreement status is 'completed' or 'cancelled'
 * - The agreement has an endDate and the current time is past it
 */
export function shouldRevokeAccess(agreement: CollaborationAgreement, now: Date = new Date()): boolean {
  if (agreement.status === 'completed' || agreement.status === 'cancelled') return true;
  if (agreement.status === 'active' && agreement.endDate && now > agreement.endDate) return true;
  return false;
}

// ---- Service methods ----

/**
 * Create a secondment request (status='pending').
 * Requirements: 8.1
 */
export async function requestSecondment(input: SecondmentInput): Promise<CollaborationAgreement> {
  const supabase = await getWorkflowDbClientOrServer();
  const errors = validateSecondmentInput(input);
  if (errors.length > 0) {
    throw new Error(`Validation failed: ${errors.join('; ')}`);
  }

  const { data, error } = await supabase
    .from('collaboration_agreements')
    .insert({
      requesting_org_id: input.requestingOrgId,
      lending_org_id: input.lendingOrgId,
      borrowed_employee_id: input.borrowedEmployeeId,
      start_date: input.startDate.toISOString(),
      end_date: input.endDate ? input.endDate.toISOString() : null,
      revenue_sharing_ratio: input.revenueSharingRatio,
      status: 'pending',
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to create secondment request: ${error?.message ?? 'unknown error'}`);
  }

  return mapAgreementRow(data as Record<string, unknown>);
}

/**
 * Approve a secondment request: set status='active', grant temporary access.
 * Requirements: 8.2
 */
export async function approveSecondment(agreementId: string): Promise<CollaborationAgreement> {
  const supabase = await getWorkflowDbClientOrServer();
  // 1. Fetch the agreement
  const { data: existing, error: fetchError } = await supabase
    .from('collaboration_agreements')
    .select('*')
    .eq('id', agreementId)
    .single();

  if (fetchError || !existing) {
    throw new Error(`Agreement not found: ${fetchError?.message ?? 'not found'}`);
  }

  const agreement = mapAgreementRow(existing as Record<string, unknown>);

  if (agreement.status !== 'pending') {
    throw new Error(`Cannot approve agreement with status '${agreement.status}'; must be 'pending'`);
  }

  // 2. Update status to active
  const { data, error } = await supabase
    .from('collaboration_agreements')
    .update({ status: 'active' })
    .eq('id', agreementId)
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to approve secondment: ${error?.message ?? 'unknown error'}`);
  }

  return mapAgreementRow(data as Record<string, unknown>);
}

/**
 * Reject a secondment request: set status='cancelled'.
 * Requirements: 8.1
 */
export async function rejectSecondment(agreementId: string): Promise<CollaborationAgreement> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data: existing, error: fetchError } = await supabase
    .from('collaboration_agreements')
    .select('*')
    .eq('id', agreementId)
    .single();

  if (fetchError || !existing) {
    throw new Error(`Agreement not found: ${fetchError?.message ?? 'not found'}`);
  }

  const agreement = mapAgreementRow(existing as Record<string, unknown>);

  if (agreement.status !== 'pending') {
    throw new Error(`Cannot reject agreement with status '${agreement.status}'; must be 'pending'`);
  }

  const { data, error } = await supabase
    .from('collaboration_agreements')
    .update({ status: 'cancelled' })
    .eq('id', agreementId)
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to reject secondment: ${error?.message ?? 'unknown error'}`);
  }

  return mapAgreementRow(data as Record<string, unknown>);
}

/**
 * Complete a secondment: revoke access, set status='completed'.
 * Requirements: 8.5
 */
export async function completeSecondment(agreementId: string): Promise<CollaborationAgreement> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data: existing, error: fetchError } = await supabase
    .from('collaboration_agreements')
    .select('*')
    .eq('id', agreementId)
    .single();

  if (fetchError || !existing) {
    throw new Error(`Agreement not found: ${fetchError?.message ?? 'not found'}`);
  }

  const agreement = mapAgreementRow(existing as Record<string, unknown>);

  if (agreement.status !== 'active') {
    throw new Error(`Cannot complete agreement with status '${agreement.status}'; must be 'active'`);
  }

  const { data, error } = await supabase
    .from('collaboration_agreements')
    .update({ status: 'completed' })
    .eq('id', agreementId)
    .select()
    .single();

  if (error || !data) {
    throw new Error(`Failed to complete secondment: ${error?.message ?? 'unknown error'}`);
  }

  return mapAgreementRow(data as Record<string, unknown>);
}

/**
 * Check if an employee has an active secondment granting temporary access to an org.
 * Requirements: 8.2
 */
export async function hasTemporaryAccess(employeeId: string, orgId: string): Promise<boolean> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('collaboration_agreements')
    .select('*')
    .eq('borrowed_employee_id', employeeId)
    .eq('requesting_org_id', orgId)
    .eq('status', 'active');

  if (error) {
    throw new Error(`Failed to check temporary access: ${error.message}`);
  }

  if (!data || data.length === 0) return false;

  const now = new Date();
  return data.some((row: Record<string, unknown>) => {
    const agreement = mapAgreementRow(row);
    return isSecondmentActive(agreement, now);
  });
}

/**
 * Get all active secondments for an organization (as requesting or lending).
 * Requirements: 8.3
 */
export async function getActiveSecondments(orgId: string): Promise<CollaborationAgreement[]> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('collaboration_agreements')
    .select('*')
    .eq('status', 'active')
    .or(`requesting_org_id.eq.${orgId},lending_org_id.eq.${orgId}`);

  if (error) {
    throw new Error(`Failed to fetch active secondments: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(mapAgreementRow);
}

// ---- Cross-organization revenue distribution ----

/**
 * Pure function: compute each org's share of collaboration revenue.
 * requestingOrgShare = totalRevenue * ratio.requestingOrg / 100
 * lendingOrgShare    = totalRevenue * ratio.lendingOrg / 100
 * Requirements: 8.4
 */
export function computeCollaborationShares(
  totalRevenue: number,
  ratio: { requestingOrg: number; lendingOrg: number },
): { requestingOrgShare: number; lendingOrgShare: number } {
  const requestingOrgShare = Math.round(totalRevenue * ratio.requestingOrg) / 100;
  const lendingOrgShare = Math.round(totalRevenue * ratio.lendingOrg) / 100;
  return { requestingOrgShare, lendingOrgShare };
}

/**
 * Distribute cross-org collaboration revenue by the agreement's pre-agreed ratio.
 * Inserts a revenue_distributions record for each org.
 * Requirements: 8.4, 8.6
 */
export async function distributeCollaborationRevenue(
  agreementId: string,
  totalRevenue: number,
): Promise<{
  agreementId: string;
  totalRevenue: number;
  requestingOrgShare: number;
  lendingOrgShare: number;
  requestingOrgId: string;
  lendingOrgId: string;
}> {
  const supabase = await getWorkflowDbClientOrServer();
  if (typeof totalRevenue !== 'number' || totalRevenue <= 0) {
    throw new Error('Validation failed: totalRevenue must be a positive number');
  }

  // 1. Fetch the collaboration agreement
  const { data: agrData, error: agrError } = await supabase
    .from('collaboration_agreements')
    .select('*')
    .eq('id', agreementId)
    .single();

  if (agrError || !agrData) {
    throw new Error(`Agreement not found: ${agrError?.message ?? 'not found'}`);
  }

  const agreement = mapAgreementRow(agrData as Record<string, unknown>);

  if (agreement.status !== 'active') {
    throw new Error(`Cannot distribute revenue for agreement with status '${agreement.status}'; must be 'active'`);
  }

  // 2. Compute shares
  const { requestingOrgShare, lendingOrgShare } = computeCollaborationShares(
    totalRevenue,
    agreement.revenueSharingRatio,
  );

  // 3. Record revenue distribution for requesting org
  const { error: reqInsertError } = await supabase
    .from('revenue_records')
    .insert({
      organization_id: agreement.requestingOrgId,
      amount: requestingOrgShare,
      source_description: `Cross-org collaboration revenue (agreement: ${agreementId})`,
      imported_by: `collaboration:${agreementId}`,
    });

  if (reqInsertError) {
    throw new Error(`Failed to record requesting org revenue: ${reqInsertError.message}`);
  }

  // 4. Record revenue distribution for lending org
  const { error: lendInsertError } = await supabase
    .from('revenue_records')
    .insert({
      organization_id: agreement.lendingOrgId,
      amount: lendingOrgShare,
      source_description: `Cross-org collaboration revenue (agreement: ${agreementId})`,
      imported_by: `collaboration:${agreementId}`,
    });

  if (lendInsertError) {
    throw new Error(`Failed to record lending org revenue: ${lendInsertError.message}`);
  }

  return {
    agreementId,
    totalRevenue,
    requestingOrgShare,
    lendingOrgShare,
    requestingOrgId: agreement.requestingOrgId,
    lendingOrgId: agreement.lendingOrgId,
  };
}

// Export validation helper and mapper for testing
export { validateSecondmentInput, mapAgreementRow };
