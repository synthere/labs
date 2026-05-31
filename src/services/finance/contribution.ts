// ============================================================
// ContributionService
// Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

// ---- Types ----

export interface ParticipationInput {
  taskId: string;
  employeeId: string;
  organizationId: string;
  participationType: 'initiator' | 'executor' | 'reviewer' | 'visual_contributor';
  timestamp: Date;
}

export interface CoefficientConfig {
  participationType: string;
  coefficient: number;
}

export interface ParticipationSummary {
  participationType: string;
  count: number;
  totalCoefficient: number;
}

export interface EmployeeContribution {
  employeeId: string;
  totalCoefficient: number;
  participationBreakdown: ParticipationSummary[];
}

export interface DateRange {
  start: Date;
  end: Date;
}

export interface ContributionReport {
  orgId: string;
  period: DateRange;
  employees: EmployeeContribution[];
}

export interface ParticipationRecord {
  id: string;
  taskId: string;
  employeeId: string;
  organizationId: string;
  participationType: string;
  coefficient: number;
  recordedAt: Date;
}

// ---- snake_case → camelCase mappers ----

function mapParticipationRow(row: Record<string, unknown>): ParticipationRecord {
  return {
    id: row.id as string,
    taskId: row.task_id as string,
    employeeId: row.employee_id as string,
    organizationId: row.organization_id as string,
    participationType: row.participation_type as string,
    coefficient: Number(row.coefficient),
    recordedAt: new Date(row.recorded_at as string),
  };
}

function mapCoefficientRow(row: Record<string, unknown>): CoefficientConfig {
  return {
    participationType: row.participation_type as string,
    coefficient: Number(row.coefficient),
  };
}

// ---- Pure function: computeEmployeeTotals ----

export function computeEmployeeTotals(
  records: ParticipationRecord[],
): EmployeeContribution[] {
  const byEmployee = new Map<
    string,
    Map<string, { count: number; totalCoefficient: number }>
  >();

  for (const rec of records) {
    if (!byEmployee.has(rec.employeeId)) {
      byEmployee.set(rec.employeeId, new Map());
    }
    const typeMap = byEmployee.get(rec.employeeId)!;
    if (!typeMap.has(rec.participationType)) {
      typeMap.set(rec.participationType, { count: 0, totalCoefficient: 0 });
    }
    const entry = typeMap.get(rec.participationType)!;
    entry.count += 1;
    entry.totalCoefficient += rec.coefficient;
  }

  const results: EmployeeContribution[] = [];
  for (const [employeeId, typeMap] of byEmployee) {
    let totalCoefficient = 0;
    const participationBreakdown: ParticipationSummary[] = [];
    for (const [participationType, entry] of typeMap) {
      totalCoefficient += entry.totalCoefficient;
      participationBreakdown.push({
        participationType,
        count: entry.count,
        totalCoefficient: entry.totalCoefficient,
      });
    }
    results.push({ employeeId, totalCoefficient, participationBreakdown });
  }

  return results;
}

// ---- recordParticipation ----

export async function recordParticipation(input: ParticipationInput): Promise<void> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!input.taskId || input.taskId.trim() === '') {
    throw new Error('Validation failed: taskId is required');
  }
  if (!input.employeeId || input.employeeId.trim() === '') {
    throw new Error('Validation failed: employeeId is required');
  }
  if (!input.organizationId || input.organizationId.trim() === '') {
    throw new Error('Validation failed: organizationId is required');
  }
  if (!input.participationType) {
    throw new Error('Validation failed: participationType is required');
  }

  // Look up coefficient from coefficient_configs
  const { data: configData, error: configError } = await supabase
    .from('coefficient_configs')
    .select('coefficient')
    .eq('participation_type', input.participationType)
    .single();

  if (configError || !configData) {
    throw new Error(
      `Failed to find coefficient for participation type "${input.participationType}": ${configError?.message ?? 'not found'}`,
    );
  }

  const coefficient = Number((configData as Record<string, unknown>).coefficient);

  const { error } = await supabase
    .from('participation_records')
    .insert({
      task_id: input.taskId,
      employee_id: input.employeeId,
      organization_id: input.organizationId,
      participation_type: input.participationType,
      coefficient,
      recorded_at: input.timestamp.toISOString(),
    });

  if (error) {
    throw new Error(`Failed to record participation: ${error.message}`);
  }
}

// ---- setCoefficient / getCoefficients ----

export async function setCoefficient(
  participationType: string,
  coefficient: number,
): Promise<void> {
  const supabase = await getWorkflowDbClientOrServer();
  if (!participationType || participationType.trim() === '') {
    throw new Error('Validation failed: participationType is required');
  }
  if (typeof coefficient !== 'number' || coefficient < 0) {
    throw new Error('Validation failed: coefficient must be a non-negative number');
  }

  const { error } = await supabase
    .from('coefficient_configs')
    .upsert(
      {
        participation_type: participationType,
        coefficient,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'participation_type' },
    );

  if (error) {
    throw new Error(`Failed to set coefficient: ${error.message}`);
  }
}

export async function getCoefficients(): Promise<CoefficientConfig[]> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('coefficient_configs')
    .select('participation_type, coefficient');

  if (error) {
    throw new Error(`Failed to get coefficients: ${error.message}`);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(mapCoefficientRow);
}

// ---- calculateTotals ----

export async function calculateTotals(
  orgId: string,
  period: DateRange,
): Promise<EmployeeContribution[]> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('participation_records')
    .select('*')
    .eq('organization_id', orgId)
    .gte('recorded_at', period.start.toISOString())
    .lte('recorded_at', period.end.toISOString());

  if (error) {
    throw new Error(`Failed to fetch participation records: ${error.message}`);
  }

  const records = ((data ?? []) as Record<string, unknown>[]).map(mapParticipationRow);
  return computeEmployeeTotals(records);
}

// ---- getContributionReport ----

export async function getContributionReport(
  orgId: string,
  period: DateRange,
): Promise<ContributionReport> {
  const employees = await calculateTotals(orgId, period);
  return { orgId, period, employees };
}

// ---- recalculate ----

export async function recalculate(
  orgId: string,
  period: DateRange,
): Promise<void> {
  // Recalculate totals — this re-fetches all records and recomputes.
  // In a production system this might update a cached totals table;
  // here we simply verify the calculation succeeds.
  await calculateTotals(orgId, period);
}
