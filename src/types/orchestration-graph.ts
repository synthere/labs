export type OrchestrationGraphStatus = 'draft' | 'active' | 'completed' | 'archived';
export type OrchestrationTaskStatus =
  | 'pending'
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'blocked';
export type OrchestrationTaskType = 'analysis' | 'planning' | 'execution' | 'governance';
export type OrchestrationTaskExecutorKind =
  | 'charter_review'
  | 'content_pipeline_bind'
  | 'content_pipeline_stage'
  | 'content_pipeline_run'
  | 'orchestration_graph_design'
  | 'governance_review'
  | 'research_pipeline'
  | 'analysis_pipeline'
  | 'staffing_pipeline'
  | 'tool_creation_pipeline';

export type ExecutionTaskResultType =
  | 'market_agent_enqueued'
  | 'platform_agent_output'
  | 'runtime_fallback_artifact';

export interface ExecutionTaskResultEnvelope {
  resultType: ExecutionTaskResultType;
  artifactRef: string;
  executionTraceId: string;
  completedBy: string;
  completedAt: string;
}

export interface OrchestrationGraph {
  id: string;
  organizationId: string;
  strategicPlanId: string;
  sourceExecutionPlanRevisionId?: string;
  status: OrchestrationGraphStatus;
  graphVersion: number;
  summary: string;
  generatedByEmployeeId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrchestrationTask {
  id: string;
  orchestrationGraphId: string;
  taskKey: string;
  taskType: OrchestrationTaskType;
  executorKind: OrchestrationTaskExecutorKind;
  workflowRunJobId?: string;
  title: string;
  goal: string;
  priority: string;
  status: OrchestrationTaskStatus;
  inputJson: Record<string, unknown>;
  outputJson: Record<string, unknown>;
  terminationConditionJson: Record<string, unknown>;
  ownerPolicyJson: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAssignment {
  id: string;
  taskId: string;
  assigneeType: 'ai_employee' | 'external_agent' | 'system';
  assigneeId?: string;
  selectionReason: string;
  capabilityScore: number;
  costScore: number;
  reliabilityScore: number;
  fallbackPolicyJson: Record<string, unknown>;
  createdAt: string;
}

export interface OrchestrationTaskNode extends OrchestrationTask {
  dependencies: string[];
  assignments: TaskAssignment[];
}

export interface OrchestrationGraphSnapshot {
  graph: OrchestrationGraph;
  tasks: OrchestrationTaskNode[];
}

/** Workflow rows referenced by an orchestration graph (API payload). */
export interface OrchestrationWorkflowSummary {
  id: string;
  workflowType: string | null;
  currentState: string;
  createdAt: string;
}

export interface OrchestrationGraphWithWorkflowsPayload {
  orchestrationGraph: OrchestrationGraphSnapshot | null;
  workflows: OrchestrationWorkflowSummary[];
}
