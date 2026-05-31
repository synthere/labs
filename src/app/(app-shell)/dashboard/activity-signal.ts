/**
 * @file activity-signal.ts
 * @brief Shared types for the merged dashboard activity card and page client.
 */

import type { WorkflowDisplayVariant } from './workflow-display';

export type ActivityKind = 'workflow' | 'creditImport' | 'orchestrationTask';

export type DashboardActivitySignal = {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  orgLine: string;
  /** ISO time for sort order (not shown in UI). */
  timestamp: string;
  badge: string;
  variant: WorkflowDisplayVariant;
  href: string;
};
