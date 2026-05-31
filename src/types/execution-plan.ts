import type { OrchestrationTaskExecutorKind, OrchestrationTaskType } from './orchestration-graph';
import type { AssignmentPolicyDocument } from './workflow-execution';

export type ExecutionPlanJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export interface ExecutionPlanCompiledTask {
  taskKey: string;
  taskType: OrchestrationTaskType;
  executorKind: OrchestrationTaskExecutorKind;
  title: string;
  goal: string;
  priority: string;
  inputJson?: Record<string, unknown>;
  terminationConditionJson?: Record<string, unknown>;
  ownerPolicyJson?: AssignmentPolicyDocument;
  dependencies?: string[];
}

export interface ExecutionPlanningDecision extends Record<string, unknown> {
  compilerMode?: string;
  accepted?: boolean;
  compiledTasks?: ExecutionPlanCompiledTask[];
}

export interface ExecutionPlanningTrace {
  inputSnapshot: Record<string, unknown>;
  deliberation: Record<string, unknown>;
  critic: Record<string, unknown>;
  finalDecision: ExecutionPlanningDecision;
}

export interface ExecutionPlanJob {
  id: string;
  organizationId: string;
  strategicPlanId: string;
  strategicPlanJobId?: string;
  status: ExecutionPlanJobStatus;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExecutionPlan {
  id: string;
  organizationId: string;
  strategicPlanId: string;
  status: 'draft' | 'approved' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface ExecutionPlanRevision {
  id: string;
  executionPlanId: string;
  revisionNumber: number;
  planningTrace: ExecutionPlanningTrace;
  compiledGraphId?: string;
  createdAt: string;
}
