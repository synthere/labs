import type { WorkflowState } from '@/types/workflow';

const TERMINAL_STATES: WorkflowState[] = ['completed', 'cancelled'];

const STATE_TRANSITIONS: Record<WorkflowState, WorkflowState[]> = {
  pending: ['topic_selection', 'in_progress'],
  in_progress: ['awaiting_agent', 'review', 'writing', 'visual_creation'],
  awaiting_agent: ['in_progress'],
  awaiting_external_agent: ['topic_selection', 'writing', 'visual_creation', 'in_progress'],
  topic_selection: ['writing', 'awaiting_external_agent'],
  writing: ['visual_creation', 'awaiting_external_agent', 'review'],
  visual_creation: ['review', 'awaiting_external_agent'],
  review: ['revision', 'approved'],
  revision: ['writing', 'in_progress'],
  approved: ['completed'],
  completed: [],
  cancelled: [],
};

export function getValidTransitions(state: WorkflowState): WorkflowState[] {
  return STATE_TRANSITIONS[state] ?? [];
}

export function getPreviousState(state: WorkflowState): WorkflowState | null {
  const reverseMap: Partial<Record<WorkflowState, WorkflowState>> = {
    in_progress: 'pending',
    awaiting_agent: 'in_progress',
    awaiting_external_agent: 'topic_selection',
    topic_selection: 'pending',
    writing: 'topic_selection',
    visual_creation: 'writing',
    review: 'visual_creation',
    revision: 'review',
    approved: 'review',
  };
  return reverseMap[state] ?? null;
}

export function isValidTransition(from: WorkflowState, to: WorkflowState): boolean {
  // Any non-terminal state can transition to cancelled
  if (to === 'cancelled' && !TERMINAL_STATES.includes(from)) {
    return true;
  }
  return getValidTransitions(from).includes(to);
}

export function getNextState(current: WorkflowState): WorkflowState | null {
  const transitions = getValidTransitions(current);
  if (transitions.length === 0) {
    return null;
  }
  if (current === 'review') {
    return 'approved';
  }
  return transitions[0];
}
