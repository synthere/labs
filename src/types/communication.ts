// ============================================================
// Communication Protocol Types
// Requirements: 2.1, 2.2, 2.3, 2.4, 2.5
// ============================================================

export interface TaskAssignmentMessage {
  taskId: string;
  initiatorId: string;
  receiverId: string;
  taskDescription: string;
  deadline: Date;
  acceptanceCriteria: string;
}

export interface DeliveryMessage {
  taskId: string;
  deliveryContent: string;
  deliveryTime: Date;
  selfEvaluation: string;
  /**
   * 修订序号：首次交付为 1，被拒后再次交付递增。缺省在校验中按 1 处理。
   * 用于人均「平均修改轮次」与快照聚合（见 ai-employee-metrics 规格）。
   */
  revisionRound?: number;
}

export interface FeedbackMessage {
  taskId: string;
  feedbackContent: string;
  revisionSuggestions: string;
  acceptanceStatus: 'accepted' | 'rejected';
  /**
   * 协作方结构化评分 1–5；可选，未提供表示未打分。
   */
  peerRating?: number;
}

export type TaskMessage =
  | TaskAssignmentMessage
  | DeliveryMessage
  | FeedbackMessage;

export interface ValidationResult {
  valid: boolean;
  errors?: string[];
}

export interface SendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface MessageFilter {
  senderId?: string;
  receiverId?: string;
  messageType?: 'assignment' | 'delivery' | 'feedback';
  dateRange?: { from: Date; to: Date };
}

export interface TaskMessageRecord {
  id: string;
  taskId: string;
  messageType: 'assignment' | 'delivery' | 'feedback';
  senderId: string;
  receiverId: string;
  payload: TaskAssignmentMessage | DeliveryMessage | FeedbackMessage;
  validationStatus: 'valid' | 'invalid';
  createdAt: Date;
}
