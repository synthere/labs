// ============================================================
// Service Bus — Unit Tests
// Requirements: 全局 (Global service wiring)
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---- Mock audit-log (which imports supabase) ----

const mockRecordAudit = vi.hoisted(() => vi.fn());

vi.mock('@/services/platform/audit-log', () => ({
  recordAudit: mockRecordAudit,
}));

import {
  createEventPayload,
  isValidEvent,
  subscribe,
  publish,
  getSubscriberCount,
  clearAllSubscriptions,
  wireServices,
} from './service-bus';
import type { ServiceEvent, ServiceEventPayload } from './service-bus';

// ============================================================
// Pure function tests: createEventPayload
// ============================================================

describe('createEventPayload', () => {
  it('should create a payload with the given event and data', () => {
    const before = new Date();
    const payload = createEventPayload('task_completed', { taskId: 't1' });
    const after = new Date();

    expect(payload.event).toBe('task_completed');
    expect(payload.data).toEqual({ taskId: 't1' });
    expect(payload.timestamp.getTime()).toBeGreaterThanOrEqual(before.getTime());
    expect(payload.timestamp.getTime()).toBeLessThanOrEqual(after.getTime());
  });

  it('should accept empty data object', () => {
    const payload = createEventPayload('revenue_imported', {});
    expect(payload.event).toBe('revenue_imported');
    expect(payload.data).toEqual({});
  });
});

// ============================================================
// Pure function tests: isValidEvent
// ============================================================

describe('isValidEvent', () => {
  const validEvents: ServiceEvent[] = [
    'task_completed',
    'task_assigned',
    'workflow_advanced',
    'workflow_completed',
    'revenue_imported',
    'collaboration_started',
    'collaboration_ended',
    'memory_stored',
    'recruitment_completed',
  ];

  it.each(validEvents)('should return true for valid event "%s"', (event) => {
    expect(isValidEvent(event)).toBe(true);
  });

  it('should return false for invalid event strings', () => {
    expect(isValidEvent('invalid_event')).toBe(false);
    expect(isValidEvent('')).toBe(false);
    expect(isValidEvent('TASK_COMPLETED')).toBe(false);
  });
});

// ============================================================
// Event bus: subscribe / publish / getSubscriberCount / clear
// ============================================================

describe('Event Bus', () => {
  beforeEach(() => {
    clearAllSubscriptions();
    vi.clearAllMocks();
  });

  describe('subscribe', () => {
    it('should register a handler and increase subscriber count', () => {
      expect(getSubscriberCount('task_completed')).toBe(0);
      subscribe('task_completed', async () => {});
      expect(getSubscriberCount('task_completed')).toBe(1);
    });

    it('should allow multiple handlers for the same event', () => {
      subscribe('task_assigned', async () => {});
      subscribe('task_assigned', async () => {});
      expect(getSubscriberCount('task_assigned')).toBe(2);
    });

    it('should return an unsubscribe function that removes the handler', () => {
      const unsub = subscribe('memory_stored', async () => {});
      expect(getSubscriberCount('memory_stored')).toBe(1);
      unsub();
      expect(getSubscriberCount('memory_stored')).toBe(0);
    });

    it('should only remove the specific handler on unsubscribe', () => {
      const handler1 = async () => {};
      const handler2 = async () => {};
      const unsub1 = subscribe('revenue_imported', handler1);
      subscribe('revenue_imported', handler2);
      expect(getSubscriberCount('revenue_imported')).toBe(2);
      unsub1();
      expect(getSubscriberCount('revenue_imported')).toBe(1);
    });
  });

  describe('publish', () => {
    it('should call all subscribed handlers with the payload', async () => {
      const handler1 = vi.fn().mockResolvedValue(undefined);
      const handler2 = vi.fn().mockResolvedValue(undefined);
      subscribe('task_completed', handler1);
      subscribe('task_completed', handler2);

      await publish('task_completed', { taskId: 't1' });

      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(1);

      const payload1: ServiceEventPayload = handler1.mock.calls[0][0];
      expect(payload1.event).toBe('task_completed');
      expect(payload1.data).toEqual({ taskId: 't1' });
      expect(payload1.timestamp).toBeInstanceOf(Date);
    });

    it('should not throw when publishing to an event with no subscribers', async () => {
      await expect(publish('workflow_advanced', {})).resolves.toBeUndefined();
    });

    it('should not call handlers for other events', async () => {
      const handler = vi.fn().mockResolvedValue(undefined);
      subscribe('task_completed', handler);

      await publish('task_assigned', { taskId: 't2' });

      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe('getSubscriberCount', () => {
    it('should return 0 for events with no subscribers', () => {
      expect(getSubscriberCount('collaboration_started')).toBe(0);
    });
  });

  describe('clearAllSubscriptions', () => {
    it('should remove all subscriptions for all events', () => {
      subscribe('task_completed', async () => {});
      subscribe('task_assigned', async () => {});
      subscribe('memory_stored', async () => {});

      clearAllSubscriptions();

      expect(getSubscriberCount('task_completed')).toBe(0);
      expect(getSubscriberCount('task_assigned')).toBe(0);
      expect(getSubscriberCount('memory_stored')).toBe(0);
    });
  });
});

// ============================================================
// wireServices
// ============================================================

describe('wireServices', () => {
  beforeEach(() => {
    clearAllSubscriptions();
    vi.clearAllMocks();
    mockRecordAudit.mockResolvedValue({
      id: 'audit-1',
      category: 'workflow',
      action: 'test',
      actorId: 'system',
      entityId: 'e1',
      entityType: 'task',
      details: {},
      timestamp: new Date(),
    });
  });

  it('should subscribe to all 9 service events', () => {
    const cleanup = wireServices();

    const allEvents: ServiceEvent[] = [
      'task_completed',
      'task_assigned',
      'workflow_advanced',
      'workflow_completed',
      'revenue_imported',
      'collaboration_started',
      'collaboration_ended',
      'memory_stored',
      'recruitment_completed',
    ];

    for (const event of allEvents) {
      expect(getSubscriberCount(event)).toBe(1);
    }

    cleanup();
  });

  it('should call recordAudit on task_completed with correct category', async () => {
    const cleanup = wireServices();

    await publish('task_completed', {
      actorId: 'emp-1',
      entityId: 'task-1',
      onTime: true,
    });

    expect(mockRecordAudit).toHaveBeenCalledWith(
      'workflow',
      'task_completed',
      'emp-1',
      'task-1',
      'task',
      expect.objectContaining({ actorId: 'emp-1', entityId: 'task-1', onTime: true }),
    );

    cleanup();
  });

  it('should call recordAudit on task_assigned with task_message category', async () => {
    const cleanup = wireServices();

    await publish('task_assigned', {
      actorId: 'initiator-1',
      entityId: 'task-2',
    });

    expect(mockRecordAudit).toHaveBeenCalledWith(
      'task_message',
      'task_assigned',
      'initiator-1',
      'task-2',
      'task',
      expect.any(Object),
    );

    cleanup();
  });

  it('should call recordAudit on collaboration_started with cross_org category', async () => {
    const cleanup = wireServices();

    await publish('collaboration_started', {
      actorId: 'org-1',
      entityId: 'collab-1',
    });

    expect(mockRecordAudit).toHaveBeenCalledWith(
      'cross_org_collaboration',
      'collaboration_started',
      'org-1',
      'collab-1',
      'collaboration',
      expect.any(Object),
    );

    cleanup();
  });

  it('should call recordAudit on memory_stored with memory_bank category', async () => {
    const cleanup = wireServices();

    await publish('memory_stored', {
      actorId: 'emp-2',
      entityId: 'pkg-1',
    });

    expect(mockRecordAudit).toHaveBeenCalledWith(
      'memory_bank',
      'memory_stored',
      'emp-2',
      'pkg-1',
      'memory_package',
      expect.any(Object),
    );

    cleanup();
  });

  it('should call recordAudit on recruitment_completed with recruitment category', async () => {
    const cleanup = wireServices();

    await publish('recruitment_completed', {
      actorId: 'recruiter-ai',
      entityId: 'app-1',
    });

    expect(mockRecordAudit).toHaveBeenCalledWith(
      'recruitment',
      'recruitment_completed',
      'recruiter-ai',
      'app-1',
      'recruitment',
      expect.any(Object),
    );

    cleanup();
  });

  it('should use "system" as default actorId when not provided', async () => {
    const cleanup = wireServices();

    await publish('workflow_completed', { entityId: 'workflow-1' });

    expect(mockRecordAudit).toHaveBeenCalledWith(
      'workflow',
      'workflow_completed',
      'system',
      'workflow-1',
      'workflow',
      expect.any(Object),
    );

    cleanup();
  });

  it('should use "unknown" as default entityId when not provided', async () => {
    const cleanup = wireServices();

    await publish('revenue_imported', { actorId: 'founder-1' });

    expect(mockRecordAudit).toHaveBeenCalledWith(
      'workflow',
      'revenue_imported',
      'founder-1',
      'unknown',
      'revenue',
      expect.any(Object),
    );

    cleanup();
  });

  it('cleanup should remove all wired subscriptions', () => {
    const cleanup = wireServices();

    const allEvents: ServiceEvent[] = [
      'task_completed',
      'task_assigned',
      'workflow_advanced',
      'workflow_completed',
      'revenue_imported',
      'collaboration_started',
      'collaboration_ended',
      'memory_stored',
      'recruitment_completed',
    ];

    // Verify subscriptions exist
    for (const event of allEvents) {
      expect(getSubscriberCount(event)).toBe(1);
    }

    cleanup();

    // Verify all removed
    for (const event of allEvents) {
      expect(getSubscriberCount(event)).toBe(0);
    }
  });
});
