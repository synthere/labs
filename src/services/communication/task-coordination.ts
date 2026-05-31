// ============================================================
// Task Coordination Facade
// Strengthens AI-employee task collaboration without new DB tables.
// Delegates persistence to communication-protocol (task_messages).
//
// Identity:
// - `actorUserId` comes from `supabase.auth.getUser().id`.
// - Task messages use `ai_employees.id` as sender_id / receiver_id / initiatorId.
// - API layer resolves user -> employee mapping before calling this facade.
// - Assignment: only the initiator may send.
// - Delivery: only the assignee (latest assignment receiver) may send.
// - Feedback: only the initiator (latest assignment sender) may send.
// ============================================================

import { getWorkflowDbClientOrServer } from '@/lib/supabase/workflow-db-context';
import type {
  DeliveryMessage,
  FeedbackMessage,
  TaskAssignmentMessage,
} from '@/types/communication';
import {
  sendDelivery,
  sendFeedback,
  sendTaskAssignment,
} from './communication-protocol';
import { publish } from '@/services/messaging/service-bus';

/** When true, successful assignment triggers `publish('task_assigned', ...)`. */
export const TASK_COORD_PUBLISH_TASK_ASSIGNED = true;

export interface CoordinateResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

async function fetchLatestAssignmentRow(
  taskId: string,
): Promise<{ senderId: string; receiverId: string } | null> {
  const supabase = await getWorkflowDbClientOrServer();
  const { data, error } = await supabase
    .from('task_messages')
    .select('sender_id, receiver_id')
    .eq('task_id', taskId)
    .eq('message_type', 'assignment')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    senderId: data.sender_id as string,
    receiverId: data.receiver_id as string,
  };
}

/**
 * Send task assignment; only the initiator may act.
 */
export async function coordinateTaskAssignment(
  actorEmployeeId: string,
  message: TaskAssignmentMessage,
): Promise<CoordinateResult> {
  if (!actorEmployeeId || actorEmployeeId.trim() === '') {
    return { success: false, error: 'Validation failed: actorEmployeeId is required' };
  }

  if (actorEmployeeId !== message.initiatorId) {
    return {
      success: false,
      error: 'Permission denied: actor must match initiatorId',
    };
  }

  const result = await sendTaskAssignment(message);
  if (!result.success) {
    return result;
  }

  if (
    TASK_COORD_PUBLISH_TASK_ASSIGNED &&
    result.messageId !== undefined &&
    result.messageId !== ''
  ) {
    await publish('task_assigned', {
      actorId: message.initiatorId,
      entityId: message.taskId,
      taskId: message.taskId,
      initiatorId: message.initiatorId,
      receiverId: message.receiverId,
      messageId: result.messageId,
    });
  }

  return result;
}

/**
 * Send delivery; only the assignee (executor) from the latest assignment may act.
 */
export async function coordinateTaskDelivery(
  actorEmployeeId: string,
  message: DeliveryMessage,
): Promise<CoordinateResult> {
  if (!actorEmployeeId || actorEmployeeId.trim() === '') {
    return { success: false, error: 'Validation failed: actorEmployeeId is required' };
  }

  const assignment = await fetchLatestAssignmentRow(message.taskId);
  if (!assignment) {
    return {
      success: false,
      error: `Could not find assignment for task '${message.taskId}'`,
    };
  }

  if (actorEmployeeId !== assignment.receiverId) {
    return {
      success: false,
      error: 'Permission denied: actor must be the assignee (executor)',
    };
  }

  return sendDelivery(message);
}

/**
 * Send feedback; only the initiator from the latest assignment may act.
 */
export async function coordinateTaskFeedback(
  actorEmployeeId: string,
  message: FeedbackMessage,
): Promise<CoordinateResult> {
  if (!actorEmployeeId || actorEmployeeId.trim() === '') {
    return { success: false, error: 'Validation failed: actorEmployeeId is required' };
  }

  const assignment = await fetchLatestAssignmentRow(message.taskId);
  if (!assignment) {
    return {
      success: false,
      error: `Could not find assignment for task '${message.taskId}'`,
    };
  }

  if (actorEmployeeId !== assignment.senderId) {
    return {
      success: false,
      error: 'Permission denied: actor must be the initiator',
    };
  }

  return sendFeedback(message);
}
