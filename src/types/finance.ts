// ============================================================
// Finance Types
// Requirements: 4.1, 4.2, 4.3, 4.7
// ============================================================

export interface RevenueRecord {
  id: string;
  organizationId: string;
  amount: number;
  sourceDescription: string;
  importedBy: string;
  importTimestamp: Date;
}

export interface RevenueImportInput {
  organizationId: string;
  amount: number;
  sourceDescription: string;
  importedBy: string;
}

export interface DistributionRatio {
  humanFounderPercent: number;
  aiEmployeePercent: number;
}

export type StakeholderType = 'founder' | 'capital_provider' | 'ai_employee' | 'market_agent' | 'treasury';

export interface Stakeholder {
  id: string;
  type: StakeholderType;
  referenceId?: string;
  displayName: string;
}

export interface SettlementContract {
  contractId: string;
  stakeholderId: string;
  termsJson: Record<string, unknown>;
}

export interface AllocationPolicyRule {
  stakeholderType: StakeholderType;
  percent: number;
  condition?: string;
}

export interface AllocationPolicy {
  policyId: string;
  version: string;
  rules: AllocationPolicyRule[];
}

export interface StakeholderAllocation {
  stakeholderId: string;
  stakeholderType: StakeholderType;
  allocatedAmount: number;
  rationale: string;
  contractId?: string;
}

export interface DistributionPlan {
  id: string;
  revenueId: string;
  totalAmount: number;
  humanShare: number;
  aiShare: number;
  employeeAllocations: EmployeeAllocation[];
  stakeholderAllocations?: StakeholderAllocation[];
  allocationPolicy?: AllocationPolicy;
}

export interface EmployeeAllocation {
  employeeId: string;
  contributionCoefficient: number;
  allocatedAmount: number;
}

export interface DistributionRecord {
  id: string;
  revenueRecordId: string;
  totalAmount: number;
  humanShare: number;
  aiShare: number;
  ratioApplied: DistributionRatio;
  employeeAllocations: EmployeeAllocation[];
  stakeholderAllocations?: StakeholderAllocation[];
  allocationPolicy?: AllocationPolicy;
  settlementContracts?: SettlementContract[];
  executedAt: Date;
}
