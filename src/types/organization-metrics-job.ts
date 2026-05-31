export type OrganizationMetricsJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export interface OrganizationMetricsJob {
  id: string;
  organizationId: string;
  requestedByUserId: string;
  status: OrganizationMetricsJobStatus;
  attemptCount: number;
  maxAttempts: number;
  lastError?: string;
  queuedAt: string;
  startedAt?: string;
  finishedAt?: string;
  createdAt: string;
  updatedAt: string;
}
