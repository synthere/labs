export type GovernanceEventSeverity = 'info' | 'warning' | 'high' | 'critical';
export type GovernanceEventStatus =
  | 'open'
  | 'internal_reviewing'
  | 'internal_resolved'
  | 'escalated_to_founder'
  | 'acknowledged'
  | 'resolved'
  | 'dismissed';

export interface GovernanceEvent {
  id: string;
  organizationId: string;
  sourceType: string;
  sourceId?: string;
  severity: GovernanceEventSeverity;
  status: GovernanceEventStatus;
  eventType: string;
  title: string;
  reason: string;
  suggestedAction: string;
  detailsJson: Record<string, unknown>;
  requiresHumanAttention: boolean;
  createdByUserId?: string;
  resolvedByUserId?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}
