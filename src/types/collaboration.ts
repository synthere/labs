// ============================================================
// Collaboration Types
// Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6
// ============================================================

export interface CollaborationAgreement {
  id: string;
  requestingOrgId: string;
  lendingOrgId: string;
  borrowedEmployeeId: string;
  startDate: Date;
  endDate?: Date;
  revenueSharingRatio: { requestingOrg: number; lendingOrg: number };
  status: 'pending' | 'active' | 'completed' | 'cancelled';
  createdAt: Date;
}

export interface SecondmentInput {
  requestingOrgId: string;
  lendingOrgId: string;
  borrowedEmployeeId: string;
  startDate: Date;
  endDate?: Date;
  revenueSharingRatio: { requestingOrg: number; lendingOrg: number };
}
