// ============================================================
// Service Bus — Event-Based Service Integration Layer
// Requirements: 全局 (Global service wiring)
// ============================================================

import { recordAudit } from '@/services/platform/audit-log';
import type { AuditCategory } from '@/services/platform/audit-log';

// ---- Types ----

export type ServiceEvent =
  | 'task_completed'
  | 'task_assigned'
  | 'workflow_advanced'
  | 'workflow_completed'
  | 'revenue_imported'
  | 'collaboration_started'
  | 'collaboration_ended'
  | 'memory_stored'
  | 'recruitment_completed';

export interface ServiceEventPayload {
  event: ServiceEvent;
  data: Record<string, unknown>;
  timestamp: Date;
}

export type EventHandler = (payload: ServiceEventPayload) => Promise<void>;

const VALID_EVENTS: ReadonlySet<string> = new Set<ServiceEvent>([
  'task_completed',
  'task_assigned',
  'workflow_advanced',
  'workflow_completed',
  'revenue_imported',
  'collaboration_started',
  'collaboration_ended',
  'memory_stored',
  'recruitment_completed',
]);

// ---- Module-level subscription store ----

const subscriptions = new Map<ServiceEvent, Set<EventHandler>>();
let s_isWired = false;
let s_cleanupWiring: (() => void) | null = null;

// ---- Pure functions ----

/**
 * Create a typed event payload with the current timestamp.
 */
export function createEventPayload(
  event: ServiceEvent,
  data: Record<string, unknown>,
): ServiceEventPayload {
  return { event, data, timestamp: new Date() };
}

/**
 * Type guard: check whether a string is a valid ServiceEvent.
 */
export function isValidEvent(event: string): event is ServiceEvent {
  return VALID_EVENTS.has(event);
}

// ---- Event bus functions (in-memory) ----

/**
 * Subscribe to a service event. Returns an unsubscribe function.
 */
export function subscribe(
  event: ServiceEvent,
  handler: EventHandler,
): () => void {
  if (!subscriptions.has(event)) {
    subscriptions.set(event, new Set());
  }
  subscriptions.get(event)!.add(handler);

  return () => {
    const handlers = subscriptions.get(event);
    if (handlers) {
      handlers.delete(handler);
      if (handlers.size === 0) {
        subscriptions.delete(event);
      }
    }
  };
}

/**
 * Publish an event to all subscribers.
 */
export async function publish(
  event: ServiceEvent,
  data: Record<string, unknown>,
): Promise<void> {
  const payload = createEventPayload(event, data);
  const handlers = subscriptions.get(event);
  if (!handlers || handlers.size === 0) return;

  const promises = Array.from(handlers).map((handler) => handler(payload));
  await Promise.all(promises);
}

/**
 * Ensure default cross-service subscriptions are installed once per process.
 */
export function ensureServiceBusWired(): void {
  if (s_isWired) {
    return;
  }
  s_cleanupWiring = wireServices();
  s_isWired = true;
}

/**
 * Get the number of subscribers for a given event.
 */
export function getSubscriberCount(event: ServiceEvent): number {
  return subscriptions.get(event)?.size ?? 0;
}

/**
 * Clear all subscriptions (useful for testing).
 */
export function clearAllSubscriptions(): void {
  subscriptions.clear();
  if (s_cleanupWiring) {
    s_cleanupWiring();
    s_cleanupWiring = null;
  }
  s_isWired = false;
}

// ---- Integration wiring ----

/**
 * Wire all services together via the event bus.
 * Returns a cleanup function that removes all subscriptions created here.
 */
export function wireServices(): () => void {
  const unsubscribers: (() => void)[] = [];

  // Map events to audit categories and actions
  const eventAuditMap: Record<ServiceEvent, { category: AuditCategory; action: string; entityType: string }> = {
    task_completed: { category: 'workflow', action: 'task_completed', entityType: 'task' },
    task_assigned: { category: 'task_message', action: 'task_assigned', entityType: 'task' },
    workflow_advanced: { category: 'workflow', action: 'workflow_advanced', entityType: 'workflow' },
    workflow_completed: { category: 'workflow', action: 'workflow_completed', entityType: 'workflow' },
    revenue_imported: { category: 'workflow', action: 'revenue_imported', entityType: 'revenue' },
    collaboration_started: { category: 'cross_org_collaboration', action: 'collaboration_started', entityType: 'collaboration' },
    collaboration_ended: { category: 'cross_org_collaboration', action: 'collaboration_ended', entityType: 'collaboration' },
    memory_stored: { category: 'memory_bank', action: 'memory_stored', entityType: 'memory_package' },
    recruitment_completed: { category: 'recruitment', action: 'recruitment_completed', entityType: 'recruitment' },
  };

  for (const [event, audit] of Object.entries(eventAuditMap) as [ServiceEvent, typeof eventAuditMap[ServiceEvent]][]) {
    const unsub = subscribe(event, async (payload) => {
      const actorId = (payload.data.actorId as string) || 'system';
      const entityId = (payload.data.entityId as string) || 'unknown';
      await recordAudit(
        audit.category,
        audit.action,
        actorId,
        entityId,
        audit.entityType,
        payload.data,
      );
    });
    unsubscribers.push(unsub);
  }

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}
