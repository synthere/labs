export type OrganizationCharterStatus = 'draft' | 'active' | 'archived';
export type StrategicPlanStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'superseded'
  | 'archived';

export interface CharterPolicyDocument {
  [key: string]: unknown;
}

export interface OrganizationCharter {
  id: string;
  organizationId: string;
  currentVersionId?: string;
  status: OrganizationCharterStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CharterVersion {
  id: string;
  charterId: string;
  versionNumber: number;
  vision: string;
  mission: string;
  domain: string;
  constraintsJson: CharterPolicyDocument;
  budgetPolicyJson: CharterPolicyDocument;
  successMetricsJson: CharterPolicyDocument;
  governancePolicyJson: CharterPolicyDocument;
  createdBy: string;
  effectiveFrom: string;
  createdAt: string;
}

export interface OrganizationCharterSnapshot {
  charter: OrganizationCharter;
  currentVersion: CharterVersion | null;
}

export interface StrategicPlanGoal {
  title: string;
  intent: string;
  metric?: string;
}

export interface StrategicPlanInitiative {
  title: string;
  rationale: string;
  horizon?: string;
}

export interface StrategicPlanRisk {
  title: string;
  mitigation?: string;
}

export interface StrategicPlanAssumption {
  title: string;
  note?: string;
}

export interface StrategicPlan {
  id: string;
  organizationId: string;
  charterVersionId: string;
  planningHorizon: string;
  status: StrategicPlanStatus;
  summary: string;
  goals: StrategicPlanGoal[];
  initiatives: StrategicPlanInitiative[];
  risks: StrategicPlanRisk[];
  assumptions: StrategicPlanAssumption[];
  generatedByEmployeeId?: string;
  planningProvider?: string;
  planningModel?: string;
  approvalRequestedAt?: string;
  approvedByUserId?: string;
  approvedAt?: string;
  rejectedByUserId?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  generatedAt: string;
  updatedAt: string;
}
