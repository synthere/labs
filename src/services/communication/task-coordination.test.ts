// ============================================================
// Task Coordination — Unit Tests
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockFrom = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: mockFrom }),
}));

const sendTaskAssignment = vi.hoisted(() => vi.fn());
const sendDelivery = vi.hoisted(() => vi.fn());
const sendFeedback = vi.hoisted(() => vi.fn());

vi.mock('@/services/communication/communication-protocol', () => ({
  sendTaskAssignment,
  sendDelivery,
  sendFeedback,
}));

const publish = vi.hoisted(() => vi.fn());
vi.mock('@/services/messaging/service-bus', () => ({
  publish,
}));

import {
  coordinateTaskAssignment,
  coordinateTaskDelivery,
  coordinateTaskFeedback,
  TASK_COORD_PUBLISH_TASK_ASSIGNED,
} from './task-coordination';

function buildAssignmentChain(result: { data?: unknown; error?: unknown }): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn().mockImplementation(self);
  chain.eq = vi.fn().mockImplementation(self);
  chain.order = vi.fn().mockImplementation(self);
  chain.limit = vi.fn().mockImplementation(self);
  chain.maybeSingle = vi.fn().mockReturnValue(Promise.resolve(result));
  return chain;
}

describe('coordinateTaskAssignment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects when actor is not initiator', async () => {
    const msg = {
      taskId: 't1',
      initiatorId: 'e-init',
      receiverId: 'e-recv',
      taskDescription: 'desc',
      deadline: new Date('2025-01-01'),
      acceptanceCriteria: 'crit',
    };

    const result = await coordinateTaskAssignment('other-user', msg);
    expect(result.success).toBe(false);
    expect(result.error).toContain('initiator');
    expect(sendTaskAssignment).not.toHaveBeenCalled();
  });

  it('delegates to sendTaskAssignment when actor matches initiator', async () => {
    sendTaskAssignment.mockResolvedValueOnce({ success: true, messageId: 'mid-1' });

    const msg = {
      taskId: 't1',
      initiatorId: 'e-init',
      receiverId: 'e-recv',
      taskDescription: 'desc',
      deadline: new Date('2025-01-01'),
      acceptanceCriteria: 'crit',
    };

    const result = await coordinateTaskAssignment('e-init', msg);
    expect(result.success).toBe(true);
    expect(result.messageId).toBe('mid-1');
    expect(sendTaskAssignment).toHaveBeenCalledWith(msg);
    expect(publish).toHaveBeenCalledWith(
      'task_assigned',
      expect.objectContaining({
        taskId: 't1',
        initiatorId: 'e-init',
        receiverId: 'e-recv',
        messageId: 'mid-1',
      }),
    );
  });
});

describe('TASK_COORD_PUBLISH_TASK_ASSIGNED', () => {
  it('is true so assignments can trigger subscribers (agents/workers)', () => {
    expect(TASK_COORD_PUBLISH_TASK_ASSIGNED).toBe(true);
  });
});

describe('coordinateTaskDelivery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects when actor is not assignee', async () => {
    mockFrom.mockReturnValueOnce(
      buildAssignmentChain({
        data: { sender_id: 'init', receiver_id: 'exec' },
        error: null,
      }),
    );

    const msg = {
      taskId: 't1',
      deliveryContent: 'c',
      deliveryTime: new Date(),
      selfEvaluation: 'ok',
    };

    const result = await coordinateTaskDelivery('wrong', msg);
    expect(result.success).toBe(false);
    expect(result.error).toContain('assignee');
    expect(sendDelivery).not.toHaveBeenCalled();
  });

  it('delegates to sendDelivery when actor is assignee', async () => {
    mockFrom.mockReturnValueOnce(
      buildAssignmentChain({
        data: { sender_id: 'init', receiver_id: 'exec' },
        error: null,
      }),
    );
    sendDelivery.mockResolvedValueOnce({ success: true, messageId: 'd1' });

    const msg = {
      taskId: 't1',
      deliveryContent: 'c',
      deliveryTime: new Date(),
      selfEvaluation: 'ok',
    };

    const result = await coordinateTaskDelivery('exec', msg);
    expect(result.success).toBe(true);
    expect(result.messageId).toBe('d1');
    expect(sendDelivery).toHaveBeenCalledWith(msg);
  });
});

describe('coordinateTaskFeedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects when actor is not initiator', async () => {
    mockFrom.mockReturnValueOnce(
      buildAssignmentChain({
        data: { sender_id: 'init', receiver_id: 'exec' },
        error: null,
      }),
    );

    const msg = {
      taskId: 't1',
      feedbackContent: 'f',
      revisionSuggestions: 'r',
      acceptanceStatus: 'accepted' as const,
    };

    const result = await coordinateTaskFeedback('exec', msg);
    expect(result.success).toBe(false);
    expect(result.error).toContain('initiator');
    expect(sendFeedback).not.toHaveBeenCalled();
  });

  it('delegates to sendFeedback when actor is initiator', async () => {
    mockFrom.mockReturnValueOnce(
      buildAssignmentChain({
        data: { sender_id: 'init', receiver_id: 'exec' },
        error: null,
      }),
    );
    sendFeedback.mockResolvedValueOnce({ success: true, messageId: 'f1' });

    const msg = {
      taskId: 't1',
      feedbackContent: 'f',
      revisionSuggestions: 'r',
      acceptanceStatus: 'rejected' as const,
    };

    const result = await coordinateTaskFeedback('init', msg);
    expect(result.success).toBe(true);
    expect(result.messageId).toBe('f1');
    expect(sendFeedback).toHaveBeenCalledWith(msg);
  });
});
