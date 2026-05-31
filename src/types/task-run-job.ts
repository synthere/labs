export type TaskRunJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export type TaskRunResultType =
  | 'market_agent_enqueued'
  | 'platform_agent_output'
  | 'runtime_fallback_artifact';

export interface TaskRunJobResult {
  success: boolean;
  executionTaskId: string;
  status: 'completed' | 'failed';
  resultType?: TaskRunResultType;
  artifactRef?: string;
  executionTraceId?: string;
  completedBy?: string;
  outputJson?: Record<string, unknown>;
  error?: string;
}

export interface TaskRunJob {
  id: string;
  executionTaskId: string;
  organizationId: string;
  requestedByUserId: string;
  status: TaskRunJobStatus;
  attemptCount: number;
  maxAttempts: number;
  lastError?: string;
  resultJson?: TaskRunJobResult;
  queuedAt: string;
  startedAt?: string;
  finishedAt?: string;
  createdAt: string;
  updatedAt: string;
}
