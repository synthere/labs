export type OrchestrationGraphJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export interface OrchestrationGraphJob {
  id: string;
  organizationId: string;
  requestedByUserId: string;
  status: OrchestrationGraphJobStatus;
  attemptCount: number;
  maxAttempts: number;
  lastError?: string;
  orchestrationGraphId?: string;
  queuedAt: string;
  startedAt?: string;
  finishedAt?: string;
  createdAt: string;
  updatedAt: string;
}
