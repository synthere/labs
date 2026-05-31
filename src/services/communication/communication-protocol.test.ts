// ============================================================
// CommunicationProtocolService — Unit Tests
// Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6
// ============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type {
  TaskAssignmentMessage,
  DeliveryMessage,
  FeedbackMessage,
} from '@/types/communication';

// ---- Chainable Supabase mock ----

let queryResult: { data: unknown; error: unknown } = { data: null, error: null };

function createChain(): Record<string, unknown> {
  const chain: Record<string, unknown> = {};
  const methods = ['select', 'insert', 'eq', 'gte', 'lte', 'order', 'limit'];
  for (const m of methods) {
    chain[m] = vi.fn((...args: unknown[]) => {
      void args;
      return chain;
    });
  }
  chain['single'] = vi.fn(() => queryResult);
  // Make the chain itself thenable so `await query` resolves to queryResult
  chain['then'] = (resolve: (v: unknown) => void) => resolve(queryResult);
  return chain;
}

const mockChain = createChain();
const mockFrom = vi.fn((...args: unknown[]) => {
  void args;
  return mockChain;
});

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: vi.fn().mockResolvedValue({ from: (...args: unknown[]) => mockFrom(...args) }),
}));

// Import AFTER mock setup
import {
  validateMessage,
  serializeMessage,
  deserializeMessage,
  isTaskAssignmentMessage,
  isDeliveryMessage,
  isFeedbackMessage,
  sendTaskAssignment,
  sendDelivery,
  sendFeedback,
  getMessagesByTask,
  getMessageHistory,
} from './communication-protocol';

// ---- Helpers ----

function validAssignment(): TaskAssignmentMessage {
  return {
    taskId: 'task-1',
    initiatorId: 'ai-planner',
    receiverId: 'ai-writer',
    taskDescription: 'Write an article about AI',
    deadline: new Date('2025-06-01T00:00:00Z'),
    acceptanceCriteria: '800-1200 words, popular science style',
  };
}

function validDelivery(): DeliveryMessage {
  return {
    taskId: 'task-1',
    deliveryContent: 'Here is the article content...',
    deliveryTime: new Date('2025-05-28T12:00:00Z'),
    selfEvaluation: 'Covers all key points, 950 words',
    revisionRound: 1,
  };
}

function validFeedback(): FeedbackMessage {
  return {
    taskId: 'task-1',
    feedbackContent: 'Good work, minor revisions needed',
    revisionSuggestions: 'Add more examples in section 2',
    acceptanceStatus: 'accepted',
    peerRating: 4,
  };
}

// ---- Type Guard Tests ----

describe('Type Guards', () => {
  it('isTaskAssignmentMessage identifies assignment messages', () => {
    expect(isTaskAssignmentMessage(validAssignment())).toBe(true);
    expect(isTaskAssignmentMessage(validDelivery())).toBe(false);
    expect(isTaskAssignmentMessage(validFeedback())).toBe(false);
  });

  it('isDeliveryMessage identifies delivery messages', () => {
    expect(isDeliveryMessage(validDelivery())).toBe(true);
    expect(isDeliveryMessage(validAssignment())).toBe(false);
    expect(isDeliveryMessage(validFeedback())).toBe(false);
  });

  it('isFeedbackMessage identifies feedback messages', () => {
    expect(isFeedbackMessage(validFeedback())).toBe(true);
    expect(isFeedbackMessage(validAssignment())).toBe(false);
    expect(isFeedbackMessage(validDelivery())).toBe(false);
  });
});

// ---- validateMessage Tests ----

describe('validateMessage', () => {
  describe('TaskAssignmentMessage', () => {
    it('should pass for a valid assignment message', () => {
      expect(validateMessage(validAssignment())).toEqual({ valid: true });
    });

    it('should fail when taskId is missing', () => {
      const msg = { ...validAssignment(), taskId: undefined } as unknown as TaskAssignmentMessage;
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain("TaskAssignmentMessage: missing required field 'taskId'");
    });

    it('should fail when initiatorId is empty string', () => {
      const msg = { ...validAssignment(), initiatorId: '  ' };
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain("TaskAssignmentMessage: field 'initiatorId' must not be empty");
    });

    it('should fail when receiverId is missing', () => {
      const msg = { ...validAssignment(), receiverId: undefined } as unknown as TaskAssignmentMessage;
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('receiverId'))).toBe(true);
    });

    it('should fail when deadline is missing', () => {
      const msg = { ...validAssignment(), deadline: undefined } as unknown as TaskAssignmentMessage;
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('deadline'))).toBe(true);
    });

    it('should fail when acceptanceCriteria is empty', () => {
      const msg = { ...validAssignment(), acceptanceCriteria: '' };
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('acceptanceCriteria'))).toBe(true);
    });

    it('should collect multiple errors at once', () => {
      const msg = {
        ...validAssignment(),
        taskId: undefined,
        initiatorId: '',
        receiverId: undefined,
      } as unknown as TaskAssignmentMessage;
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe('DeliveryMessage', () => {
    it('should pass for a valid delivery message', () => {
      expect(validateMessage(validDelivery())).toEqual({ valid: true });
    });

    it('should fail when deliveryContent is missing', () => {
      const msg = { ...validDelivery(), deliveryContent: undefined } as unknown as DeliveryMessage;
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('deliveryContent'))).toBe(true);
    });

    it('should fail when selfEvaluation is empty', () => {
      const msg = { ...validDelivery(), selfEvaluation: '' };
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('selfEvaluation'))).toBe(true);
    });

    it('should fail when deliveryTime is missing', () => {
      const msg = { ...validDelivery(), deliveryTime: undefined } as unknown as DeliveryMessage;
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('deliveryTime'))).toBe(true);
    });

    it('should fail when revisionRound is less than 1', () => {
      const msg = { ...validDelivery(), revisionRound: 0 };
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('revisionRound'))).toBe(true);
    });

    it('should fail when revisionRound is not an integer', () => {
      const msg = { ...validDelivery(), revisionRound: 1.5 };
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('revisionRound'))).toBe(true);
    });
  });

  describe('FeedbackMessage', () => {
    it('should pass for a valid feedback message with accepted status', () => {
      expect(validateMessage(validFeedback())).toEqual({ valid: true });
    });

    it('should pass for a valid feedback message with rejected status', () => {
      const msg = { ...validFeedback(), acceptanceStatus: 'rejected' as const };
      expect(validateMessage(msg)).toEqual({ valid: true });
    });

    it('should fail when feedbackContent is missing', () => {
      const msg = { ...validFeedback(), feedbackContent: undefined } as unknown as FeedbackMessage;
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('feedbackContent'))).toBe(true);
    });

    it('should fail when revisionSuggestions is empty', () => {
      const msg = { ...validFeedback(), revisionSuggestions: '' };
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('revisionSuggestions'))).toBe(true);
    });

    it('should fail when acceptanceStatus is invalid value', () => {
      const msg = { ...validFeedback(), acceptanceStatus: 'pending' as 'accepted' | 'rejected' };
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('acceptanceStatus'))).toBe(true);
    });

    it('should fail when acceptanceStatus is missing', () => {
      const msg = { ...validFeedback(), acceptanceStatus: undefined } as unknown as FeedbackMessage;
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('acceptanceStatus'))).toBe(true);
    });

    it('should fail when peerRating is out of range', () => {
      const msg = { ...validFeedback(), peerRating: 6 };
      const result = validateMessage(msg);
      expect(result.valid).toBe(false);
      expect(result.errors!.some(e => e.includes('peerRating'))).toBe(true);
    });

    it('should pass when peerRating is omitted', () => {
      const rest = { ...validFeedback() } as { peerRating?: number } & FeedbackMessage;
      delete rest.peerRating;
      expect(validateMessage(rest as FeedbackMessage)).toEqual({ valid: true });
    });
  });
});

// ---- Serialization / Deserialization Tests ----

describe('serializeMessage / deserializeMessage', () => {
  it('should round-trip a TaskAssignmentMessage preserving Date objects', () => {
    const original = validAssignment();
    const json = serializeMessage(original);
    const restored = deserializeMessage(json) as TaskAssignmentMessage;

    expect(restored.taskId).toBe(original.taskId);
    expect(restored.initiatorId).toBe(original.initiatorId);
    expect(restored.receiverId).toBe(original.receiverId);
    expect(restored.taskDescription).toBe(original.taskDescription);
    expect(restored.deadline).toBeInstanceOf(Date);
    expect(restored.deadline.getTime()).toBe(original.deadline.getTime());
    expect(restored.acceptanceCriteria).toBe(original.acceptanceCriteria);
  });

  it('should round-trip a DeliveryMessage preserving Date objects', () => {
    const original = validDelivery();
    const json = serializeMessage(original);
    const restored = deserializeMessage(json) as DeliveryMessage;

    expect(restored.taskId).toBe(original.taskId);
    expect(restored.deliveryContent).toBe(original.deliveryContent);
    expect(restored.deliveryTime).toBeInstanceOf(Date);
    expect(restored.deliveryTime.getTime()).toBe(original.deliveryTime.getTime());
    expect(restored.selfEvaluation).toBe(original.selfEvaluation);
    expect(restored.revisionRound).toBe(original.revisionRound);
  });

  it('should round-trip a FeedbackMessage (no Date fields)', () => {
    const original = validFeedback();
    const json = serializeMessage(original);
    const restored = deserializeMessage(json) as FeedbackMessage;
    expect(restored).toEqual(original);
  });

  it('serialized output should be valid JSON', () => {
    const json = serializeMessage(validAssignment());
    expect(() => JSON.parse(json)).not.toThrow();
  });

  it('deserialized message should still pass validation', () => {
    const original = validAssignment();
    const restored = deserializeMessage(serializeMessage(original));
    expect(validateMessage(restored)).toEqual({ valid: true });
  });
});


// ---- sendTaskAssignment Tests ----

describe('sendTaskAssignment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return success with messageId when valid', async () => {
    queryResult = { data: { id: 'msg-uuid-1' }, error: null };
    const result = await sendTaskAssignment(validAssignment());

    expect(result).toEqual({ success: true, messageId: 'msg-uuid-1' });
    expect(mockFrom).toHaveBeenCalledWith('task_messages');
    expect(mockChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        task_id: 'task-1',
        message_type: 'assignment',
        sender_id: 'ai-planner',
        receiver_id: 'ai-writer',
        validation_status: 'valid',
      }),
    );
  });

  it('should return error when validation fails', async () => {
    const msg = { ...validAssignment(), taskId: undefined } as unknown as TaskAssignmentMessage;
    const result = await sendTaskAssignment(msg);

    expect(result.success).toBe(false);
    expect(result.error).toContain('taskId');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('should return error when DB insert fails', async () => {
    queryResult = { data: null, error: { message: 'DB connection error' } };
    const result = await sendTaskAssignment(validAssignment());

    expect(result).toEqual({ success: false, error: 'DB connection error' });
  });
});

// ---- sendDelivery Tests ----

describe('sendDelivery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return success when valid and assignment exists', async () => {
    // First call: lookup assignment (via .single()), second call: insert (via .single())
    let callCount = 0;
    (mockChain.single as ReturnType<typeof vi.fn>).mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        return { data: { sender_id: 'ai-planner', receiver_id: 'ai-writer' }, error: null };
      }
      return { data: { id: 'msg-uuid-2' }, error: null };
    });

    const result = await sendDelivery(validDelivery());

    expect(result).toEqual({ success: true, messageId: 'msg-uuid-2' });
    expect(mockChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        message_type: 'delivery',
        sender_id: 'ai-writer',
        receiver_id: 'ai-planner',
      }),
    );
  });

  it('should return error when validation fails', async () => {
    const msg = { ...validDelivery(), deliveryContent: undefined } as unknown as DeliveryMessage;
    const result = await sendDelivery(msg);

    expect(result.success).toBe(false);
    expect(result.error).toContain('deliveryContent');
  });

  it('should return error when assignment lookup fails', async () => {
    (mockChain.single as ReturnType<typeof vi.fn>).mockReturnValueOnce({
      data: null,
      error: { message: 'not found' },
    });

    const result = await sendDelivery(validDelivery());

    expect(result.success).toBe(false);
    expect(result.error).toContain("Could not find assignment for task 'task-1'");
  });
});

// ---- sendFeedback Tests ----

describe('sendFeedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return success when valid and assignment exists', async () => {
    let callCount = 0;
    (mockChain.single as ReturnType<typeof vi.fn>).mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        return { data: { sender_id: 'ai-planner', receiver_id: 'ai-writer' }, error: null };
      }
      return { data: { id: 'msg-uuid-3' }, error: null };
    });

    const result = await sendFeedback(validFeedback());

    expect(result).toEqual({ success: true, messageId: 'msg-uuid-3' });
    expect(mockChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        message_type: 'feedback',
        sender_id: 'ai-planner',
        receiver_id: 'ai-writer',
      }),
    );
  });

  it('should return error when validation fails', async () => {
    const msg = { ...validFeedback(), feedbackContent: undefined } as unknown as FeedbackMessage;
    const result = await sendFeedback(msg);

    expect(result.success).toBe(false);
    expect(result.error).toContain('feedbackContent');
  });
});

// ---- getMessagesByTask Tests ----

describe('getMessagesByTask', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should return mapped records for a task', async () => {
    queryResult = {
      data: [
        {
          id: 'r1',
          task_id: 'task-1',
          message_type: 'assignment',
          sender_id: 'ai-planner',
          receiver_id: 'ai-writer',
          payload: validAssignment(),
          validation_status: 'valid',
          created_at: '2025-05-27T00:00:00Z',
        },
      ],
      error: null,
    };

    const records = await getMessagesByTask('task-1');

    expect(records).toHaveLength(1);
    expect(records[0].taskId).toBe('task-1');
    expect(records[0].messageType).toBe('assignment');
    expect(records[0].senderId).toBe('ai-planner');
    expect(records[0].createdAt).toBeInstanceOf(Date);
    expect(mockChain.eq).toHaveBeenCalledWith('task_id', 'task-1');
  });

  it('should return empty array when no messages found', async () => {
    queryResult = { data: [], error: null };
    const records = await getMessagesByTask('task-nonexistent');
    expect(records).toEqual([]);
  });

  it('should throw when DB query fails', async () => {
    queryResult = { data: null, error: { message: 'timeout' } };
    await expect(getMessagesByTask('task-1')).rejects.toThrow('Failed to fetch messages');
  });
});

// ---- getMessageHistory Tests ----

describe('getMessageHistory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should apply senderId filter', async () => {
    queryResult = { data: [], error: null };
    await getMessageHistory({ senderId: 'ai-planner' });
    expect(mockChain.eq).toHaveBeenCalledWith('sender_id', 'ai-planner');
  });

  it('should apply receiverId filter', async () => {
    queryResult = { data: [], error: null };
    await getMessageHistory({ receiverId: 'ai-writer' });
    expect(mockChain.eq).toHaveBeenCalledWith('receiver_id', 'ai-writer');
  });

  it('should apply messageType filter', async () => {
    queryResult = { data: [], error: null };
    await getMessageHistory({ messageType: 'delivery' });
    expect(mockChain.eq).toHaveBeenCalledWith('message_type', 'delivery');
  });

  it('should apply dateRange filter', async () => {
    queryResult = { data: [], error: null };
    const from = new Date('2025-01-01');
    const to = new Date('2025-12-31');
    await getMessageHistory({ dateRange: { from, to } });
    expect(mockChain.gte).toHaveBeenCalledWith('created_at', from.toISOString());
    expect(mockChain.lte).toHaveBeenCalledWith('created_at', to.toISOString());
  });

  it('should throw when DB query fails', async () => {
    queryResult = { data: null, error: { message: 'connection lost' } };
    await expect(getMessageHistory({})).rejects.toThrow('Failed to fetch message history');
  });
});
