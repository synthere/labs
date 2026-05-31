// ============================================================
// Organization Types
// Requirements: 1.1, 1.2
// ============================================================

import { DistributionRatio } from './finance';

export interface Organization {
  id: string;
  name: string;
  founderId: string;
  contentFocus: string;
  styleGuidelines: string;
  ethicalBoundaries: string;
  distributionRatio: DistributionRatio;
  createdAt: Date;
  status: 'active' | 'inactive';
}
