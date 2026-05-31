// ============================================================
// Communication Protocol Service
// Requirements: 2.1, 2.2, 2.3, 2.4, 2.5
// ============================================================

import type {
  TaskAssignmentMessage,
  DeliveryMessage,
  FeedbackMessage,
  TaskMessage,
  ValidationResult,
  SendResult,
  MessageFilter,
  TaskMessageRecord,
} from '@/types/communication';
import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';

// ---- Type Guards ----

export function isTaskAssignmentMessage(
  msg: TaskMessage,
): msg is TaskAssignmentMessage {
  return 'initiatorId' in msg && 'receiverId' in msg && 'taskDescription' in msg;
}

export function isDeliveryMessage(msg: TaskMessage): msg is DeliveryMessage {
  return 'deliveryContent' in msg && 'deliveryTime' in msg && 'selfEvaluation' in msg;
}

export function isFeedbackMessage(msg: TaskMessage): msg is FeedbackMessage {
  return 'feedbackContent' in msg && 'revisionSuggestions' in msg && 'acceptanceStatus' in msg;
}

// ---- Validation ----

const TASK_ASSIGNMENT_REQUIRED_FIELDS: (keyof TaskAssignmentMessage)[] = [
  'taskId',
  'initiatorId',
  'receiverId',
  'taskDescription',
  'deadline',
  'acceptanceCriteria',
];

const DELIVERY_REQUIRED_FIELDS: (keyof DeliveryMessage)[] = [
  'taskId',
  'deliveryContent',
  'deliveryTime',
  'selfEvaluation',
];

const FEEDBACK_REQUIRED_FIELDS: (keyof FeedbackMessage)[] = [
  'taskId',
  'feedbackContent',
  'revisionSuggestions',
  'acceptanceStatus',
];

function validateRequiredFields<T extends Record<string, unknown>>(
  msg: T,
  fields: (keyof T)[],
  typeName: string,
): string[] {
  const errors: string[] = [];
  for (const field of fields) {
    const value = msg[field];
    if (value === undefined || value === null) {
      errors.push(`${typeName}: missing required field '${String(field)}'`);
    } else if (typeof value === 'string' && value.trim() === '') {
      errors.push(`${typeName}: field '${String(field)}' must not be empty`);
    }
  }
  return errors;
}

/**
 * Validates a TaskMessage based on its detected type.
 * Returns { valid: true } when all required fields are present and non-empty,
 * or { valid: false, errors: [...] } with descriptive error messages.
 */
export function validateMessage(message: TaskMessage): ValidationResult {
  if (!message || typeof message !== 'object') {
    return { valid: false, errors: ['Message must be a non-null object'] };
  }

  if (isTaskAssignmentMessage(message)) {
    const errors = validateRequiredFields(
      message as unknown as Record<string, unknown>,
      TASK_ASSIGNMENT_REQUIRED_FIELDS as string[],
      'TaskAssignmentMessage',
    );
    // deadline must be a Date (or parseable)
    if (message.deadline !== undefined && message.deadline !== null) {
      const d = message.deadline instanceof Date ? message.deadline : new Date(message.deadline as unknown as string);
      if (isNaN(d.getTime())) {
        errors.push("TaskAssignmentMessage: field 'deadline' must be a valid date");
      }
    }
    return errors.length === 0 ? { valid: true } : { valid: false, errors };
  }

  if (isDeliveryMessage(message)) {
    const errors = validateRequiredFields(
      message as unknown as Record<string, unknown>,
      DELIVERY_REQUIRED_FIELDS as string[],
      'DeliveryMessage',
    );
    if (message.deliveryTime !== undefined && message.deliveryTime !== null) {
      const d = message.deliveryTime instanceof Date ? message.deliveryTime : new Date(message.deliveryTime as unknown as string);
      if (isNaN(d.getTime())) {
        errors.push("DeliveryMessage: field 'deliveryTime' must be a valid date");
      }
    }
    if (message.revisionRound !== undefined && message.revisionRound !== null) {
      const rr = message.revisionRound;
      if (typeof rr !== 'number' || !Number.isInteger(rr) || rr < 1) {
        errors.push(
          "DeliveryMessage: field 'revisionRound' must be an integer >= 1 when provided",
        );
      }
    }
    return errors.length === 0 ? { valid: true } : { valid: false, errors };
  }

  if (isFeedbackMessage(message)) {
    const errors = validateRequiredFields(
      message as unknown as Record<string, unknown>,
      FEEDBACK_REQUIRED_FIELDS as string[],
      'FeedbackMessage',
    );
    // acceptanceStatus must be 'accepted' or 'rejected'
    if (
      message.acceptanceStatus !== undefined &&
      message.acceptanceStatus !== null &&
      message.acceptanceStatus !== 'accepted' &&
      message.acceptanceStatus !== 'rejected'
    ) {
      errors.push(
        "FeedbackMessage: field 'acceptanceStatus' must be 'accepted' or 'rejected'",
      );
    }
    if (message.peerRating !== undefined && message.peerRating !== null) {
      const pr = message.peerRating;
      if (typeof pr !== 'number' || !Number.isInteger(pr) || pr < 1 || pr > 5) {
        errors.push(
          "FeedbackMessage: field 'peerRating' must be an integer from 1 to 5 when provided",
        );
      }
    }
    return errors.length === 0 ? { valid: true } : { valid: false, errors };
  }

  return {
    valid: false,
    errors: ['Unknown message type: could not determine message type from fields'],
  };
}

// ---- Serialization / Deserialization ----

/**
 * Serializes a TaskMessage to a JSON string, wrapping Date values
 * so they can be restored on deserialization.
 *
 * Note: Date.prototype.toJSON runs before the replacer, so we
 * pre-process the object to wrap Date instances manually.
 */
export function serializeMessage(message: TaskMessage): string {
  const wrapped = wrapDates(message);
  return JSON.stringify(wrapped);
}

/**
 * Deserializes a JSON string back to a TaskMessage, restoring Date objects.
 */
export function deserializeMessage(json: string): TaskMessage {
  return JSON.parse(json, (_key, value) => {
    if (
      value &&
      typeof value === 'object' &&
      value.__type === 'Date' &&
      typeof value.value === 'string'
    ) {
      return new Date(value.value);
    }
    return value;
  }) as TaskMessage;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function wrapDates(obj: Record<string, any>): Record<string, any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val instanceof Date) {
      result[key] = { __type: 'Date', value: val.toISOString() };
    } else {
      result[key] = val;
    }
  }
  return result;
}

// ---- Message Sending & Persistence (Requirements: 2.4, 2.5, 2.6) ----

/**
 * Sends a task assignment message. Validates the message, then persists it
 * to the task_messages table with message_type='assignment'.
 */
export async function sendTaskAssignment(
  message: TaskAssignmentMessage,
): Promise<SendResult> {
  const supabase = await getWorkflowDbClientOrServer();
  const validation = validateMessage(message);
  if (!validation.valid) {
    return { success: false, error: validation.errors!.join('; ') };
  }

  const { data, error } = await supabase
    .from('task_messages')
    .insert({
      task_id: message.taskId,
      message_type: 'assignment',
      sender_id: message.initiatorId,
      receiver_id: message.receiverId,
      payload: message as unknown as Record<string, unknown>,
      validation_status: 'valid',
    })
    .select('id')
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, messageId: data.id };
}

/**
 * Sends a delivery message. Validates the message, then persists it
 * to the task_messages table with message_type='delivery'.
 * Looks up the original assignment to determine sender/receiver.
 */
export async function sendDelivery(
  message: DeliveryMessage,
): Promise<SendResult> {
  const supabase = await getWorkflowDbClientOrServer();
  const validation = validateMessage(message);
  if (!validation.valid) {
    return { success: false, error: validation.errors!.join('; ') };
  }

  // Look up the original assignment to get sender/receiver context
  const { data: assignment, error: lookupError } = await supabase
    .from('task_messages')
    .select('sender_id, receiver_id')
    .eq('task_id', message.taskId)
    .eq('message_type', 'assignment')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (lookupError || !assignment) {
    return {
      success: false,
      error: `Could not find assignment for task '${message.taskId}'`,
    };
  }

  // Delivery goes from the original receiver (executor) back to the initiator
  const { data, error } = await supabase
    .from('task_messages')
    .insert({
      task_id: message.taskId,
      message_type: 'delivery',
      sender_id: assignment.receiver_id,
      receiver_id: assignment.sender_id,
      payload: message as unknown as Record<string, unknown>,
      validation_status: 'valid',
    })
    .select('id')
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, messageId: data.id };
}

/**
 * Sends a feedback message. Validates the message, then persists it
 * to the task_messages table with message_type='feedback'.
 * Looks up the original assignment to determine sender/receiver.
 */
export async function sendFeedback(
  message: FeedbackMessage,
): Promise<SendResult> {
  const supabase = await getWorkflowDbClientOrServer();
  const validation = validateMessage(message);
  if (!validation.valid) {
    return { success: false, error: validation.errors!.join('; ') };
  }

  // Look up the original assignment to get sender/receiver context
  const { data: assignment, error: lookupError } = await supabase
    .from('task_messages')
    .select('sender_id, receiver_id')
    .eq('task_id', message.taskId)
    .eq('message_type', 'assignment')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (lookupError || !assignment) {
    return {
      success: false,
      error: `Could not find assignment for task '${message.taskId}'`,
    };
  }

  // Feedback goes from the initiator back to the executor
  const { data, error } = await supabase
    .from('task_messages')
    .insert({
      task_id: message.taskId,
      message_type: 'feedback',
      sender_id: assignment.sender_id,
      receiver_id: assignment.receiver_id,
      payload: message as unknown as Record<string, unknown>,
      validation_status: 'valid',
    })
    .select('id')
    .single();

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true, messageId: data.id };
}

// ---- Message Query (Requirement: 2.6) ----

/**
 * Retrieves all messages for a given task, ordered by creation time.
 */
export async function getMessagesByTask(
  taskId: string,
): Promise<TaskMessageRecord[]> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('task_messages')
    .select('*')
    .eq('task_id', taskId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch messages for task '${taskId}': ${error.message}`);
  }

  return (data ?? []).map(mapRowToRecord);
}

/**
 * Retrieves messages matching optional filters (senderId, receiverId,
 * messageType, dateRange).
 */
export async function getMessageHistory(
  filters: MessageFilter,
): Promise<TaskMessageRecord[]> {
  const supabase = await getWorkflowDbClientOrServer();
  let query = supabase
    .from('task_messages')
    .select('*');

  if (filters.senderId) {
    query = query.eq('sender_id', filters.senderId);
  }
  if (filters.receiverId) {
    query = query.eq('receiver_id', filters.receiverId);
  }
  if (filters.messageType) {
    query = query.eq('message_type', filters.messageType);
  }
  if (filters.dateRange) {
    query = query
      .gte('created_at', filters.dateRange.from.toISOString())
      .lte('created_at', filters.dateRange.to.toISOString());
  }

  query = query.order('created_at', { ascending: true });

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to fetch message history: ${error.message}`);
  }

  return (data ?? []).map(mapRowToRecord);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRowToRecord(row: any): TaskMessageRecord {
  return {
    id: row.id,
    taskId: row.task_id,
    messageType: row.message_type,
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    payload: row.payload,
    validationStatus: row.validation_status,
    createdAt: new Date(row.created_at),
  };
}
