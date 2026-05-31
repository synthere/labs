// ============================================================
// Workflow Types
// Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.7, 6.8
// ============================================================

export type WorkflowState =
  | 'pending'
  | 'in_progress'
  | 'awaiting_agent'
  | 'awaiting_external_agent'
  | 'topic_selection'
  | 'writing'
  | 'visual_creation'
  | 'review'
  | 'revision'
  | 'approved'
  | 'completed'
  | 'cancelled';

/** Optional link from a workflow instance to the strategic plan / initiative that spawned it. */
export interface StrategicWorkflowBinding {
  strategicPlanId: string;
  planningHorizon: string;
  initiativeIndex: number | null;
  initiativeTitle?: string;
  initiativeHorizon?: string | null;
}

export interface WorkflowConfig {
  targetPlatforms: ('xiaohongshu' | 'zhihu' | 'wechat')[];
  articleWordRange: { min: number; max: number };
  imageCount: { min: number; max: number };
  strategicBinding?: StrategicWorkflowBinding;
}

export interface TopicCandidate {
  title: string;
  source: string;
  popularityAnalysis: string;
}

export interface Workflow {
  id: string;
  organizationId: string;
  currentState: WorkflowState;
  config: WorkflowConfig;
  selectedTopic?: TopicCandidate;
  createdAt: Date;
  completedAt?: Date;
}

export interface Deliverable {
  actorId: string;
  content: string;
}

export const DEFAULT_WORKFLOW_CONFIG: WorkflowConfig = {
  targetPlatforms: ['xiaohongshu', 'zhihu', 'wechat'],
  articleWordRange: { min: 800, max: 1200 },
  imageCount: { min: 3, max: 5 },
};

