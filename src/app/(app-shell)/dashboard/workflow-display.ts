/**
 * @file workflow-display.ts
 * @brief Display helpers shared between dashboard overview and chart components.
 */

export type WorkflowDisplayVariant = 'default' | 'success' | 'warning' | 'error' | 'muted';

export function getWorkflowVariant(state: string): WorkflowDisplayVariant {
  if (state === 'completed' || state === 'approved' || state === 'succeeded') {
    return 'success';
  }
  if (state === 'queued' || state === 'pending' || state === 'running') {
    return 'warning';
  }
  if (state === 'failed' || state === 'blocked') {
    return 'error';
  }
  if (state === 'cancelled') {
    return 'muted';
  }
  return 'default';
}

export function formatWorkflowType(value: string): string {
  return value
    .split(/[_-]/g)
    .filter(Boolean)
    .map((segment) => segment[0]?.toUpperCase() + segment.slice(1))
    .join(' ');
}

const WORKFLOW_VARIANT_BAR_COLOR: Record<WorkflowDisplayVariant, string> = {
  success: '#22C55E',
  warning: '#F59E0B',
  error: '#EF4444',
  muted: '#94A3B8',
  default: '#3B82F6',
};

export function getWorkflowBarColor(state: string): string {
  return WORKFLOW_VARIANT_BAR_COLOR[getWorkflowVariant(state)];
}
