export type StrategicPlanJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export interface StrategicPlanJob {
  id: string;
  organizationId: string;
  requestedByUserId: string;
  planningHorizon: string;
  /** Prompt/output language for the planner (`zh` | `en`). */
  outputLocale: string;
  generatedByEmployeeId?: string;
  status: StrategicPlanJobStatus;
  attemptCount: number;
  maxAttempts: number;
  lastError?: string;
  strategicPlanId?: string;
  queuedAt: string;
  startedAt?: string;
  finishedAt?: string;
  createdAt: string;
  updatedAt: string;
}
